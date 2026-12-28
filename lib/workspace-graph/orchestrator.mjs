// Bounded closed-loop orchestration engine for Workspace Graph v2.1.
//
// Supports the complete lifecycle:
//   Lead Decision Node (`decision`)
//     → `ws_propose_plan` (approval drawer in `semi_auto` / instant in `full_auto` / manual wiring)
//     → Parallel Worker Nodes (`implementer` / `researcher` / `tester`, optional Worktree, reuseNodeId rework)
//     → Explicit Handoff (`ws_submit_handoff`) + `pending_handoff` turn-end safety net
//     → Fan-in Join Barrier (`on_all_upstream`) aggregates all workers before waking Reviewer
//     → Reviewer Node (`reviewer`) submits `approve` / `request_changes`
//     → Bounded Feedback Edge (`kind: 'feedback'`, guarded by `maxRounds` & `maxLoops`) wakes Lead Decision Node
//     → Lead Decision Node converges (`ws_finish_run`) or triggers targeted rework.

import { execFile } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { classifyFailure } from '../shared/failure-classify.mjs'
import { compileEdgeContext } from './context-compiler.mjs'
import {
  resolvePlaybookTarget,
  updatePlaybookStatus,
  writeHandoffRecord,
  writeRunPlaybooks,
} from './playbook.mjs'
import { promoteToProjectMemory } from './memory.mjs'
import { mergeRoutingPolicies, plannedNodeId, resolveRoleRoute, sessionIdFromNodeId, sessionNodeId } from './store.mjs'
import { clip, ensureSessionNodeId } from './utils.mjs'

const DEFAULT_VERIFY_TIMEOUT_MS = 60_000

/**
 * Execute a worker's declared `verifyCommand` directly on the host so Fan-in
 * and Review receive ground-truth exit codes and output instead of trusting
 * model self-reports.
 */
function runHostVerifyCommand(command, cwd, timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const startAt = Date.now()
    const isWin = process.platform === 'win32'
    const bin = isWin ? (process.env.ComSpec || 'cmd.exe') : '/bin/sh'
    const args = isWin ? ['/d', '/s', '/c', command] : ['-c', command]
    execFile(bin, args, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 512 * 1024,
      windowsHide: true,
    }, (error, stdout, stderr) => {
      const combined = `${stdout || ''}${stderr ? `\n${stderr}` : ''}`.trim()
      const exitCode = error ? (typeof error.code === 'number' ? error.code : 1) : 0
      resolve({
        command,
        passed: !error && exitCode === 0,
        exitCode,
        timedOut: Boolean(error?.killed),
        durationMs: Date.now() - startAt,
        output: clip(combined, 1500),
      })
    })
  })
}

export const DEFAULT_MAX_ROUNDS = 3
export const DEFAULT_MAX_AUTO_NODES = 5

const ALLOWED_WORKER_ROLES = new Set(['implementer', 'researcher', 'tester'])
// A worker slot may also be a nested sub-lead (`decision`) that spawns its own child closed loop.
const WORKER_OR_SUBLEAD_ROLES = new Set([...ALLOWED_WORKER_ROLES, 'decision'])
/** Hard cap on closed-loop nesting depth (top-level = 0, child = 1, grandchild = 2). */
export const MAX_NEST_DEPTH = 2
const DEFAULT_CHILD_MAX_ROUNDS = 2

/** Extract the last balanced JSON object substring from arbitrary text, or null. */
function extractBalancedJsonObject(src) {
  const s = String(src ?? '')
  for (let start = s.indexOf('{'); start >= 0; start = s.indexOf('{', start + 1)) {
    let depth = 0
    let inStr = false
    let escaped = false
    for (let i = start; i < s.length; i += 1) {
      const ch = s[i]
      if (inStr) {
        if (escaped) { escaped = false; continue }
        if (ch === '\\') { escaped = true; continue }
        if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') { inStr = true; continue }
      if (ch === '{') depth += 1
      else if (ch === '}') {
        depth -= 1
        if (depth === 0) {
          const candidate = s.slice(start, i + 1)
          try {
            const parsed = JSON.parse(candidate)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
          } catch { /* keep scanning */ }
          break
        }
      }
    }
  }
  return null
}

/**
 * Fault-tolerant extraction of the last fenced JSON block tagged with `tag`
 * (e.g. `ws-handoff`, `ws-plan`). Supports:
 *   1. Closed ``` or ~~~ fences;
 *   2. Unclosed / truncated fences (extracts balanced JSON object after header);
 *   3. Bare trailing JSON object for `ws-handoff` when it carries valid `status` + `summary`.
 */
export function extractFenceJson(text, tag) {
  const src = String(text ?? '')
  if (!src || !tag) return null
  const escapedTag = String(tag).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  // 1. Standard closed ``` or ~~~ fence
  const closedRe = new RegExp('(?:```|~~~)' + escapedTag + '\\s*\\r?\\n([\\s\\S]*?)(?:```|~~~)', 'gi')
  let lastClosed = null
  let match
  while ((match = closedRe.exec(src)) !== null) {
    lastClosed = match[1]?.trim() || null
  }
  if (lastClosed) {
    try {
      const parsed = JSON.parse(lastClosed)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    } catch {
      const salvaged = extractBalancedJsonObject(lastClosed)
      if (salvaged) return salvaged
    }
  }

  // 2. Unclosed / truncated fence header
  const openRe = new RegExp('(?:```|~~~)' + escapedTag + '\\s*\\r?\\n([\\s\\S]*)$', 'i')
  const openMatch = openRe.exec(src)
  if (openMatch && openMatch[1]) {
    const salvaged = extractBalancedJsonObject(openMatch[1])
    if (salvaged) return salvaged
  }

  // 3. Bare trailing JSON fallback for `ws-handoff`
  if (tag === 'ws-handoff') {
    const tail = src.slice(-2400).trim()
    const lastBrace = tail.lastIndexOf('}')
    if (lastBrace >= 0) {
      const firstBrace = tail.lastIndexOf('{', lastBrace)
      if (firstBrace >= 0) {
        const parsed = extractBalancedJsonObject(tail.slice(Math.max(0, tail.lastIndexOf('\n', firstBrace)), lastBrace + 1))
        if (parsed && typeof parsed.summary === 'string' && ['done', 'blocked', 'needs_revision', 'waiting_input'].includes(parsed.status)) {
          return parsed
        }
      }
    }
  }
  return null
}

export function buildHandoffInstruction({ taskId = null, playbookPath = null, handoffFilePath = null, provider = 'dsh' } = {}) {
  const lines = []
  if (playbookPath) lines.push(`执行手册路径：\`${playbookPath}\`${taskId ? `（任务 ID：${taskId}）` : ''}。`)
  const isNativeDsh = !provider || String(provider).trim() === 'dsh'
  if (isNativeDsh) {
    lines.push('（完成后请直接调用 `ws_submit_handoff` 提交结构化交接；若缺少上游输入可传 `status: "waiting_input"`。）')
    return lines.join('\n')
  }
  lines.push(
    '（注意：完成分配任务后——即使本轮是「待命 / 无需改动 / 跳过」状态，或者缺少上游输入需要等待——也务必提交结构化交接：',
    '  1. 若可用工具中有 `ws_submit_handoff`，请直接调用（等待上游输入可传 `status: "waiting_input"`）；',
  )
  if (handoffFilePath) {
    lines.push(`  2. 若当前智能体（如 Codex / ACP）没有 \`ws_submit_handoff\` 工具，请将 JSON（含 \`status\`, \`summary\`, \`artifacts\`）写入文件：\`${handoffFilePath}\`；`)
  }
  lines.push('  3. 或在本轮回复末尾输出 ```ws-handoff\\n{"status":"done","summary":"...","artifacts":[]}\\n``` 代码块。）')
  return lines.join('\n')
}

export const UNLIMITED_MAX_ROUNDS_HARD_CAP = 20
export const MAX_STAGNANT_ROUNDS = 2

/**
 * Pure detector for missing upstream `dependsOn` taskIds referenced by live
 * nodes in `run` (e.g. after a user deletes a corrupt or accidental node).
 */
export function detectMissingDependencies(graph, run) {
  if (!graph?.nodes || !run) return []
  const presentRefs = new Set()
  const liveMembers = []
  const expectedSet = new Set(run.roundTracker?.expectedWorkerIds || [])
  for (const n of Object.values(graph.nodes)) {
    if (!n || n.hiddenOnCanvas) continue
    const inRun = expectedSet.has(n.id) || (run.groupId && n.groupId === run.groupId)
    if (!inRun) continue
    liveMembers.push(n)
    presentRefs.add(n.id)
    if (n.currentTaskId) presentRefs.add(String(n.currentTaskId))
    if (n.tempId) presentRefs.add(String(n.tempId))
  }
  const missingByDep = new Map()
  for (const n of liveMembers) {
    if (!Array.isArray(n.dependsOn)) continue
    for (const dep of n.dependsOn) {
      const key = String(dep ?? '').trim()
      if (!key || presentRefs.has(key)) continue
      if (!missingByDep.has(key)) missingByDep.set(key, [])
      const label = n.currentTaskId || n.title || n.id
      if (!missingByDep.get(key).includes(label)) missingByDep.get(key).push(label)
    }
  }
  return [...missingByDep.entries()].map(([taskId, waiters]) => ({
    taskId,
    waiters,
    spec: run.taskRegistry?.[taskId] || null,
  }))
}

/**
 * Summarize structured review verdicts & issues for one run so the canvas can
 * render a live Review Issues Panel and allow one-click ignore-warn finish.
 */
export function summarizeRunReviews(graph, run) {
  if (!graph?.nodes || !run) return null
  const revIds = new Set(run.roundTracker?.reviewerNodeIds || [])
  for (const n of Object.values(graph.nodes)) {
    if (!n || n.hiddenOnCanvas || n.kind === 'planned-node') continue
    if (n.role === 'reviewer' && ((run.groupId && n.groupId === run.groupId) || revIds.has(n.id))) {
      revIds.add(n.id)
    }
  }
  if (revIds.size === 0) return null

  const issues = []
  let latestVerdict = null
  let latestSummary = ''
  let latestAt = 0
  let latestReviewerId = null
  let blockerCount = 0
  let warnCount = 0
  let infoCount = 0

  for (const rid of revIds) {
    const revNode = graph.nodes[rid]
    const ho = revNode?.lastHandoff
    if (!revNode || !ho) continue
    const submittedAt = Number(ho.submittedAt) || 0
    if (submittedAt >= latestAt) {
      latestAt = submittedAt
      latestVerdict = ho.verdict || null
      latestSummary = String(ho.summary || '')
      latestReviewerId = revNode.id
    }
    const revTitle = revNode.alias || revNode.title || revNode.id
    for (const raw of (Array.isArray(ho.issues) ? ho.issues : [])) {
      const item = typeof raw === 'string' ? { detail: raw } : (raw || {})
      const sevRaw = String(item.severity || 'warn').toLowerCase()
      const severity = sevRaw === 'blocker' || sevRaw === 'error' || sevRaw === 'critical'
        ? 'blocker'
        : (sevRaw === 'info' || sevRaw === 'nit' ? 'info' : 'warn')
      if (severity === 'blocker') blockerCount += 1
      else if (severity === 'warn') warnCount += 1
      else infoCount += 1
      const rawTarget = String(item.targetNodeId || '').trim()
      const targetKey = rawTarget ? (graph.nodes[rawTarget] ? rawTarget : (graph.nodes[`sess:${rawTarget}`] ? `sess:${rawTarget}` : null)) : null
      const targetNode = targetKey ? graph.nodes[targetKey] : null
      issues.push({
        index: issues.length + 1,
        severity,
        detail: clip(String(item.detail || item.message || item.summary || JSON.stringify(item)), 420),
        targetNodeId: targetNode?.id || null,
        targetTitle: targetNode ? (targetNode.alias || targetNode.title || targetNode.currentTaskId || targetNode.id) : (rawTarget || null),
        reviewerNodeId: revNode.id,
        reviewerTitle: revTitle,
      })
    }
  }

  if (!latestVerdict && issues.length === 0) return null
  return {
    verdict: latestVerdict,
    summary: clip(latestSummary, 500),
    reviewerNodeId: latestReviewerId,
    submittedAt: latestAt || null,
    blockerCount,
    warnCount,
    infoCount,
    totalIssues: issues.length,
    issues,
  }
}

function normalizeIssuesFingerprint(issues = []) {
  if (!Array.isArray(issues) || issues.length === 0) return ''
  return issues
    .map((it) => {
      const text = typeof it === 'string'
        ? it
        : `${it?.file || ''}:${it?.detail || it?.message || it?.summary || JSON.stringify(it)}`
      return String(text).toLowerCase().replace(/\s+/g, ' ').replace(/[^\p{L}\p{N}:/._-]/gu, '').slice(0, 120)
    })
    .filter(Boolean)
    .sort()
    .join('|')
}

function applyRoutingDefault(provider, model, reasoningEffort, policyEntry) {
  const hasExplicitProvider = typeof provider === 'string' && provider.trim().length > 0 && provider.trim() !== 'dsh'
  const hasExplicitModel = typeof model === 'string' && model.trim().length > 0
  const hasExplicitEffort = typeof reasoningEffort === 'string' && reasoningEffort.trim().length > 0
  if (hasExplicitProvider || hasExplicitModel) {
    return {
      provider: typeof provider === 'string' && provider.trim() ? provider.trim() : 'dsh',
      model: hasExplicitModel ? model.trim() : null,
      reasoningEffort: hasExplicitEffort ? reasoningEffort.trim() : (
        policyEntry && typeof policyEntry.reasoningEffort === 'string' && policyEntry.reasoningEffort.trim()
          && (policyEntry.provider || 'dsh') === (provider?.trim() || 'dsh')
          && (policyEntry.model || null) === (hasExplicitModel ? model.trim() : null)
          ? policyEntry.reasoningEffort.trim()
          : null
      ),
    }
  }
  if (policyEntry && typeof policyEntry === 'object') {
    return {
      provider: typeof policyEntry.provider === 'string' && policyEntry.provider.trim() ? policyEntry.provider.trim() : 'dsh',
      model: typeof policyEntry.model === 'string' && policyEntry.model.trim() ? policyEntry.model.trim() : null,
      reasoningEffort: typeof policyEntry.reasoningEffort === 'string' && policyEntry.reasoningEffort.trim()
        ? policyEntry.reasoningEffort.trim()
        : null,
    }
  }
  return { provider: 'dsh', model: null, reasoningEffort: null }
}

const RUN_OVERRIDE_ROLES = ['decision', 'architect', 'implementer', 'researcher', 'tester', 'reviewer', 'general']

/**
 * Sanitize optional per-creation temporary overrides (`runOverrides`).
 * Only explicitly overridden fields are kept; unset/blank fields inherit global/project defaults.
 */
export function sanitizeRunOverrides(raw) {
  if (!raw || typeof raw !== 'object') return null
  const out = {}
  if (['manual', 'semi_auto', 'full_auto'].includes(raw.automationMode)) {
    out.automationMode = raw.automationMode
  }
  if (['lead_direct', 'auto_by_scale', 'always_reviewer'].includes(raw.reviewPolicy)) {
    out.reviewPolicy = raw.reviewPolicy
  }
  if (raw.maxParallel !== undefined && raw.maxParallel !== null && raw.maxParallel !== '') {
    const n = Math.round(Number(raw.maxParallel))
    if (Number.isFinite(n) && n >= 1) out.maxParallel = Math.max(1, Math.min(8, n))
  }
  if (raw.maxRounds !== undefined && raw.maxRounds !== null && raw.maxRounds !== '') {
    const n = Math.round(Number(raw.maxRounds))
    if (Number.isFinite(n) && n === 0) out.maxRounds = 0
    else if (Number.isFinite(n) && n >= 1) out.maxRounds = Math.max(1, Math.min(10, n))
  }
  if (raw.maxAutoNodes !== undefined && raw.maxAutoNodes !== null && raw.maxAutoNodes !== '') {
    const n = Math.round(Number(raw.maxAutoNodes))
    if (Number.isFinite(n) && n >= 1) out.maxAutoNodes = Math.max(1, Math.min(12, n))
  }
  if (raw.defaultIsolation === 'shared' || raw.defaultIsolation === 'worktree') {
    out.defaultIsolation = raw.defaultIsolation
  }
  if (raw.autoNudgeLimit !== undefined && raw.autoNudgeLimit !== null && raw.autoNudgeLimit !== '') {
    const n = Math.round(Number(raw.autoNudgeLimit))
    if (Number.isFinite(n) && n >= 0) out.autoNudgeLimit = Math.max(0, Math.min(2, n))
  }
  if (raw.routingPolicy && typeof raw.routingPolicy === 'object') {
    const rp = {}
    for (const roleKey of RUN_OVERRIDE_ROLES) {
      const slot = raw.routingPolicy[roleKey]
      if (!slot || typeof slot !== 'object') continue
      const prov = typeof slot.provider === 'string' ? slot.provider.trim() : ''
      if (!prov) continue
      rp[roleKey] = {
        provider: prov,
        model: typeof slot.model === 'string' && slot.model.trim() ? slot.model.trim() : null,
        reasoningEffort: typeof slot.reasoningEffort === 'string' && slot.reasoningEffort.trim() ? slot.reasoningEffort.trim() : null,
      }
    }
    if (Object.keys(rp).length > 0) out.routingPolicy = rp
  }
  return Object.keys(out).length > 0 ? out : null
}

/** Merge global -> project -> per-run temporary routing & review policy without mutating global/project settings. */
export function mergeRunRoutingPolicy(globalPolicy, graphPolicy, runOverrides = null) {
  const base = mergeRoutingPolicies(globalPolicy, graphPolicy)
  if (!runOverrides || typeof runOverrides !== 'object') return base
  const next = { ...base }
  if (runOverrides.routingPolicy && typeof runOverrides.routingPolicy === 'object') {
    for (const roleKey of RUN_OVERRIDE_ROLES) {
      if (runOverrides.routingPolicy[roleKey]) {
        next[roleKey] = { ...runOverrides.routingPolicy[roleKey] }
      }
    }
  }
  if (['lead_direct', 'auto_by_scale', 'always_reviewer'].includes(runOverrides.reviewPolicy)) {
    next.reviewPolicy = runOverrides.reviewPolicy
    next.reviewPolicyExplicit = true
  }
  return next
}

function sanitizeWorkers(workers = [], workspaceId, routingPolicy = null, defaultIsolation = 'shared') {
  const fallbackIso = defaultIsolation === 'worktree' ? 'worktree' : 'shared'
  return (Array.isArray(workers) ? workers : []).slice(0, 8).map((w, idx) => {
    const role = WORKER_OR_SUBLEAD_ROLES.has(w?.role) ? w.role : 'implementer'
    const rolePolicy = resolveRoleRoute(routingPolicy, role)
    const route = applyRoutingDefault(w?.provider, w?.model, w?.reasoningEffort, rolePolicy)
    const tempId = String(w?.tempId || `W${idx + 1}`)
    const taskId = String(w?.taskId || tempId).trim() || tempId
    const toStrList = (arr, limit = 16) => (Array.isArray(arr) ? arr.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, limit) : [])
    const iso = w?.isolation === 'worktree' ? 'worktree' : (w?.isolation === 'shared' ? 'shared' : fallbackIso)
    return {
      tempId,
      taskId,
      reuseNodeId: w?.reuseNodeId ? ensureSessionNodeId(w.reuseNodeId) : null,
      title: clip(w?.title || `执行任务 ${idx + 1}`, 60),
      role,
      targetWorkspaceId: w?.targetWorkspaceId ? String(w.targetWorkspaceId) : workspaceId,
      provider: route.provider,
      model: route.model,
      reasoningEffort: route.reasoningEffort,
      isolation: iso,
      prompt: String(w?.prompt ?? '').trim() || clip(w?.title || '执行任务', 200),
      contextMode: w?.contextMode === 'full' ? 'full' : 'brief',
      dependsOn: toStrList(w?.dependsOn, 12),
      startMode: w?.startMode === 'wait_deps' ? 'wait_deps' : 'immediate',
      scopeFiles: toStrList(w?.scopeFiles, 20),
      steps: toStrList(w?.steps, 20),
      forbidden: toStrList(w?.forbidden, 16),
      verifyCommand: typeof w?.verifyCommand === 'string' && w.verifyCommand.trim() ? w.verifyCommand.trim() : null,
      doneCriteria: toStrList(w?.doneCriteria, 16),
      playbookPath: typeof w?.playbookPath === 'string' && w.playbookPath.trim() ? w.playbookPath.trim() : null,
      handoffFilePath: typeof w?.handoffFilePath === 'string' && w.handoffFilePath.trim() ? w.handoffFilePath.trim() : null,
    }
  })
}

function resolveEffectiveReviewer({ reviewer, workers, policy, globalCfg }) {
  const sanitized = sanitizeReviewer(reviewer, policy)
  const makeDefault = () => sanitizeReviewer({
    title: '审查节点',
    criteria: '请严格审查全部上游执行节点的产出与改动，验证是否满足目标要求并给出 approve 或 request_changes 裁决。',
  }, policy)

  const hasPolicy = Boolean(policy?.reviewPolicyExplicit) || Boolean(globalCfg?.defaultReviewPolicyExplicit)
  const reviewPolicy = policy?.reviewPolicyExplicit
    ? policy.reviewPolicy
    : (globalCfg?.defaultReviewPolicy || policy?.reviewPolicy || 'lead_direct')
  const threshold = Number(policy?.autoReviewScaleThreshold ?? globalCfg?.autoReviewScaleThreshold ?? 3) || 3

  if (!hasPolicy) {
    // Preserve backward compatibility when caller explicitly passes a reviewer object.
    return sanitized
  }
  if (reviewPolicy === 'lead_direct') return null
  if (reviewPolicy === 'auto_by_scale') {
    return workers.length >= threshold ? (sanitized ?? makeDefault()) : null
  }
  if (reviewPolicy === 'always_reviewer') {
    return sanitized ?? makeDefault()
  }
  return sanitized
}

function sanitizeReviewer(reviewer, routingPolicy = null) {
  if (!reviewer || typeof reviewer !== 'object') return null
  const rolePolicy = resolveRoleRoute(routingPolicy, 'reviewer')
  const route = applyRoutingDefault(reviewer?.provider, reviewer?.model, reviewer?.reasoningEffort, rolePolicy)
  return {
    reuseNodeId: reviewer.reuseNodeId ? ensureSessionNodeId(reviewer.reuseNodeId) : null,
    title: clip(reviewer.title || '审查节点', 60),
    provider: route.provider,
    model: route.model,
    reasoningEffort: route.reasoningEffort,
    criteria: String(reviewer.criteria ?? '').trim() || '请严格审查全部上游执行节点的产出与改动，验证是否满足目标要求并给出 approve 或 request_changes 裁决。',
    contextMode: reviewer.contextMode === 'brief' ? 'brief' : 'full',
  }
}

function appendTimeline(run, { event, nodeId = null, detail = '' }) {
  if (!Array.isArray(run.timeline)) run.timeline = []
  run.timeline.push({
    at: Date.now(),
    round: run.round,
    event,
    ...(nodeId ? { nodeId } : {}),
    ...(detail ? { detail: clip(detail, 240) } : {}),
  })
  if (run.timeline.length > 120) run.timeline = run.timeline.slice(-120)
}

export class WorkspaceOrchestrator {
  /**
   * @param {object} options
   * @param {import('./store.mjs').WorkspaceGraphStore} options.store
   * @param {import('./catalog.mjs').WorkspaceCatalog} options.catalog
   * @param {import('./bridge.mjs').WorkspaceGraphBridge} options.bridge
   * @param {() => object} [options.liveCfg]
   * @param {(entry: object) => void} [options.onLedger]
   */
  constructor({ store, catalog, bridge, liveCfg = () => ({}), onLedger = () => {} }) {
    this.store = store
    this.catalog = catalog
    this.bridge = bridge
    this.liveCfg = liveCfg
    this.onLedger = onLedger
    /** Per-workspace async mutex chains to prevent concurrent plan/handoff races. */
    this.locks = new Map()
    /** Per-(nodeId, turn) auto-nudge budget map to avoid leaking counts across turns. */
    this._nudgesByTurn = new Map()
    /** In-flight guard so durable child->parent handoff replay never fires twice concurrently. */
    this._replayingParentHandoffs = new Set()
  }

  /** Serialize async orchestration mutations within one workspace. */
  async _withWorkspaceLock(workspaceId, fn) {
    const key = String(workspaceId ?? '').trim() || '__default__'
    const prev = this.locks.get(key) ?? Promise.resolve()
    let release
    const gate = new Promise((resolve) => { release = resolve })
    const chained = prev.then(() => gate)
    this.locks.set(key, chained)
    await prev
    try {
      return await fn()
    } finally {
      release()
      if (this.locks.get(key) === chained) this.locks.delete(key)
    }
  }

  /** All still-active descendant runs (children, grandchildren…) of `runId`. */
  _collectDescendantRuns(workspaceId, runId) {
    const out = []
    const seen = new Set([runId])
    const queue = [runId]
    while (queue.length > 0) {
      const pid = queue.shift()
      for (const child of this.store.findChildRuns(workspaceId, pid, { activeOnly: true })) {
        if (seen.has(child.id)) continue
        seen.add(child.id)
        out.push(child)
        queue.push(child.id)
      }
    }
    return out
  }

  /** Whether group `gid` is nested (at any depth) inside group `ancestorGid`. */
  _isDescendantGroup(graph, gid, ancestorGid) {
    let cur = graph.groups?.[gid]?.parentGroupId ?? null
    const seen = new Set()
    while (cur && !seen.has(cur)) {
      if (cur === ancestorGid) return true
      seen.add(cur)
      cur = graph.groups?.[cur]?.parentGroupId ?? null
    }
    return false
  }

  /** The still-active run whose pending/applied plan carries `planId` (falls back to the focus run). */
  _runForPlan(workspaceId, planId) {
    if (planId) {
      const hit = this.store.getActiveRuns(workspaceId).find((r) => r.activePlan?.id === planId)
      if (hit) return hit
    }
    return this.store.getActiveRun(workspaceId)
  }

  /** The active run currently awaiting plan approval (falls back to the focus run). */
  _runWithPendingPlan(workspaceId) {
    return this.store.getActiveRuns(workspaceId).find((r) => r.activePlan && r.activePlan.status === 'pending')
      ?? this.store.getActiveRun(workspaceId)
  }

  /**
   * Common bookkeeping once a run is closed (`completed` / `stopped`):
   * deregister it, stop still-active descendant runs, and (for completed child runs)
   * auto-submit a handoff for the sub-lead into the parent run so its fan-in barrier advances.
   */
  _afterRunClosed(workspaceId, run, { summary = '', completed = true } = {}) {
    for (const child of this._collectDescendantRuns(workspaceId, run.id)) {
      child.status = 'stopped'
      child.updatedAt = Date.now()
      appendTimeline(child, { event: 'run_stopped', detail: `父闭环 ${run.id} 已${completed ? '结案' : '急停'}，子闭环随之终止` })
      const childLead = this.store.getOrCreate(workspaceId).nodes[child.leadNodeId]
      if (childLead) childLead.orchestrationState = completed ? 'completed' : 'blocked'
      this.store.unregisterActiveRun(workspaceId, child.id)
    }
    this.store.unregisterActiveRun(workspaceId, run.id)
    if (completed && run.parentRunId && run.parentNodeId) {
      const parent = this.store.findRunById(workspaceId, run.parentRunId)
      if (parent && !['completed', 'stopped'].includes(parent.status)) {
        const handoffSummary = summary || `子闭环 ${run.id} 已收敛结案`
        // Persist pending parent handoff first so a crash/restart never strands the parent fan-in barrier.
        run.pendingParentHandoff = {
          parentRunId: run.parentRunId,
          nodeId: run.parentNodeId,
          summary: handoffSummary,
          createdAt: Date.now(),
        }
        appendTimeline(parent, { event: 'child_run_completed', nodeId: run.parentNodeId, detail: `子闭环 ${run.id} 已结案并自动回流` })
        this.store.touch(workspaceId, 'child-handoff-queued')
        void this.submitHandoff(workspaceId, {
          nodeId: run.parentNodeId,
          status: 'done',
          summary: handoffSummary,
        }).then(() => {
          delete run.pendingParentHandoff
          this.store.touch(workspaceId, 'child-handoff-delivered')
        }).catch((error) => {
          this.onLedger({ kind: 'ws-child-handoff-failed', workspaceId, runId: run.id, error: String(error?.message ?? error).slice(0, 200) })
        })
      }
    }
  }

  /** Start (or replace) a closed-loop orchestration run led by `leadNodeId`. */
  startRun(workspaceId, {
    leadNodeId,
    goal = '',
    automationMode = null,
    maxRounds = null,
    maxAutoNodes = null,
    parentRunId = null,
    overrides = null,
  }) {
    const graph = this.store.getOrCreate(workspaceId)
    const leadId = ensureSessionNodeId(leadNodeId)
    const leadNode = graph.nodes[leadId]
    if (!leadNode) throw new Error(`lead decision node "${leadId}" not found`)

    const parentRun = parentRunId ? this.store.findRunById(workspaceId, parentRunId) : null
    const depth = parentRun ? (Number(parentRun.depth) || 0) + 1 : 0
    if (depth > MAX_NEST_DEPTH) {
      throw new Error(`闭环嵌套深度已达上限（最多 ${MAX_NEST_DEPTH} 层子闭环），请改为在当前层直接拆分执行节点`)
    }
    // Restarting a lead that already owns an active run replaces (stops) the old one.
    const previous = this.store.findRunForLead(workspaceId, leadId)
    if (previous) {
      previous.status = 'stopped'
      previous.updatedAt = Date.now()
      appendTimeline(previous, { event: 'run_stopped', detail: '被同一主决策节点重新启动的新闭环取代' })
      this._afterRunClosed(workspaceId, previous, { completed: false })
    }

    // Ensure the lead node carries the `decision` role.
    if (leadNode.role !== 'decision') leadNode.role = 'decision'
    leadNode.orchestrationState = 'running'
    leadNode.hiddenOnCanvas = false

    // Reset feedback edge loop counters for this lead's fresh run only (never other runs' edges).
    for (const edge of Object.values(graph.edges)) {
      if (edge.kind === 'feedback' && edge.to === leadId) edge.loopCount = 0
    }

    const cleanOverrides = sanitizeRunOverrides(overrides ?? leadNode.runOverrides ?? parentRun?.overrides ?? null)
    const globalCfg = this.liveCfg() ?? {}
    const now = Date.now()
    const runId = `run-${graph.nextRunSeq++}`
    const explicitMode = ['manual', 'semi_auto', 'full_auto'].includes(automationMode) ? automationMode : null
    const overrideMode = cleanOverrides?.automationMode ?? null
    const mode = overrideMode || explicitMode || parentRun?.automationMode || graph.automationMode || globalCfg.defaultAutomationMode || 'semi_auto'
    // Temporary per-run override must NEVER mutate the project-wide `graph.automationMode`.
    if (!parentRun && explicitMode && !overrideMode) graph.automationMode = explicitMode

    const rawDefaultRounds = globalCfg.defaultMaxRounds
    const defaultRounds = rawDefaultRounds === 0 ? 0 : (Number(rawDefaultRounds) || DEFAULT_MAX_ROUNDS)
    const requestedRounds = cleanOverrides?.maxRounds ?? (maxRounds !== null && maxRounds !== undefined && maxRounds !== '' ? Number(maxRounds) : null)
    const effectiveMaxRounds = requestedRounds !== null && Number.isFinite(requestedRounds)
      ? requestedRounds
      : (parentRun
        ? (Number(parentRun.maxRounds) === 0 ? 0 : Math.min(DEFAULT_CHILD_MAX_ROUNDS, Number(parentRun.maxRounds) || DEFAULT_CHILD_MAX_ROUNDS))
        : defaultRounds)
    const normalizedMaxRounds = Number(effectiveMaxRounds) === 0
      ? 0
      : Math.max(1, Math.min(10, Math.round(Number(effectiveMaxRounds) || DEFAULT_MAX_ROUNDS)))
    const effectiveMaxAuto = cleanOverrides?.maxAutoNodes
      ?? maxAutoNodes
      ?? graph.routingPolicy?.maxAutoNodes
      ?? globalCfg.defaultMaxAutoNodes
      ?? DEFAULT_MAX_AUTO_NODES

    const run = {
      id: runId,
      workspaceId,
      leadNodeId: leadId,
      goal: clip(goal || leadNode.title || '闭环编排任务', 600),
      parentRunId: parentRun ? parentRun.id : null,
      parentNodeId: parentRun ? leadId : null,
      rootRunId: parentRun ? (parentRun.rootRunId || parentRun.id) : runId,
      depth,
      groupId: null,
      automationMode: mode,
      overrides: cleanOverrides,
      round: 1,
      maxRounds: normalizedMaxRounds,
      maxAutoNodes: Math.max(1, Math.min(12, Math.round(Number(effectiveMaxAuto) || DEFAULT_MAX_AUTO_NODES))),
      autoCreatedCount: 0,
      stagnantRounds: 0,
      lastReviewFingerprint: '',
      lastSeenTopologySeq: Number(graph.topologySeq) || 0,
      taskRegistry: {},
      status: 'planning',
      activePlan: null,
      roundTracker: {
        expectedWorkerIds: [],
        completedWorkerIds: [],
        blockedWorkerIds: [],
        reviewerNodeIds: [],
        triggeredTargets: [],
      },
      timeline: [],
      createdAt: now,
      updatedAt: now,
    }
    appendTimeline(run, { event: 'run_started', nodeId: leadId, detail: run.goal })

    if (!graph.runs) graph.runs = {}
    graph.runs[runId] = run
    this.store.registerActiveRun(workspaceId, runId, { focus: !parentRun })
    // If the user has already linked downstream real nodes onto this lead node, wire the
    // visible orange feedback loop + CanvasGroup immediately so the closed loop is clear on canvas.
    this._ensureClosedLoopWiring(workspaceId, graph, run, leadId)
    this.onLedger({ kind: 'ws-run-started', workspaceId, runId, leadNodeId: leadId, mode })
    this.store.touch(workspaceId, 'run-started')
    return run
  }

  /**
   * Ensure all manually-linked or dispatched downstream nodes form a visible,
   * executable closed loop back to `leadId` (orange `feedback` + `auto_wake` edges + group frame).
   */
  _ensureClosedLoopWiring(workspaceId, graph, run, leadId, seedNodeIds = null) {
    const leadNode = graph.nodes[leadId]
    if (!leadNode) return { workers: [], reviewers: [], feedbackWired: 0 }

    const visited = new Set([leadId])
    const queue = []
    if (Array.isArray(seedNodeIds) && seedNodeIds.length > 0) {
      for (const rawId of seedNodeIds) {
        const nid = ensureSessionNodeId(rawId)
        const n = graph.nodes[nid]
        if (n && n.kind !== 'planned-node' && !n.hiddenOnCanvas && !visited.has(nid)) {
          visited.add(nid)
          queue.push(nid)
        }
      }
    } else {
      for (const edge of Object.values(graph.edges)) {
        if (edge.from !== leadId || edge.kind === 'feedback') continue
        const n = graph.nodes[edge.to]
        if (n && n.kind !== 'planned-node' && !n.hiddenOnCanvas && !visited.has(edge.to)) {
          visited.add(edge.to)
          queue.push(edge.to)
        }
      }
    }

    const participants = []
    while (queue.length > 0) {
      const cur = queue.shift()
      participants.push(cur)
      // A nested sub-lead leads its own child loop: stop here so child workers are not
      // mistaken for this run's participants (they report to their own sub-lead).
      if (cur !== leadId && this.store.findRunForLead(workspaceId, cur)) continue
      for (const edge of Object.values(graph.edges)) {
        if (edge.from !== cur || edge.kind === 'feedback') continue
        const n = graph.nodes[edge.to]
        if (n && n.kind !== 'planned-node' && !n.hiddenOnCanvas && !visited.has(edge.to)) {
          visited.add(edge.to)
          queue.push(edge.to)
        }
      }
    }

    if (participants.length === 0) return { workers: [], reviewers: [], feedbackWired: 0 }

    const partSet = new Set(participants)
    const reviewers = participants.filter((id) => graph.nodes[id]?.role === 'reviewer')
    const workers = participants.filter((id) => graph.nodes[id]?.role !== 'reviewer')
    let feedbackWired = 0

    if (!run.roundTracker) {
      run.roundTracker = { expectedWorkerIds: [], completedWorkerIds: [], blockedWorkerIds: [], reviewerNodeIds: [], triggeredTargets: [] }
    }

    if (reviewers.length > 0) {
      // Wire worker -> reviewer (auto_wake) and reviewer -> lead (feedback + auto_wake)
      for (const revId of reviewers) {
        if (!run.roundTracker.reviewerNodeIds.includes(revId)) {
          run.roundTracker.reviewerNodeIds.push(revId)
        }
        const revNode = graph.nodes[revId]
        if (revNode && (!revNode.joinPolicy || revNode.joinPolicy === 'on_any')) {
          revNode.joinPolicy = 'on_all_upstream'
        }
        // Upgrade existing worker -> reviewer edges to auto_wake
        for (const edge of Object.values(graph.edges)) {
          if (edge.to === revId && partSet.has(edge.from) && edge.kind !== 'feedback') {
            this.store.connectEdge(workspaceId, {
              from: edge.from,
              to: revId,
              mode: edge.mode || 'full',
              kind: 'delegate',
              trigger: 'auto_wake',
            })
          }
        }
        this.store.connectEdge(workspaceId, {
          from: revId,
          to: leadId,
          mode: 'full',
          kind: 'feedback',
          trigger: 'auto_wake',
          maxLoops: run.maxRounds || DEFAULT_MAX_ROUNDS,
        })
        feedbackWired += 1
      }
    } else {
      // Lead-direct review: wire every terminal worker back to lead via orange feedback edge
      const terminalWorkers = workers.filter((wid) => {
        const hasForwardToOtherWorker = Object.values(graph.edges).some(
          (e) => e.from === wid && e.kind !== 'feedback' && partSet.has(e.to) && e.to !== leadId,
        )
        return !hasForwardToOtherWorker
      })
      const targetsToLoop = terminalWorkers.length > 0 ? terminalWorkers : workers
      for (const wid of targetsToLoop) {
        this.store.connectEdge(workspaceId, {
          from: wid,
          to: leadId,
          mode: 'full',
          kind: 'feedback',
          trigger: 'auto_wake',
          maxLoops: run.maxRounds || DEFAULT_MAX_ROUNDS,
        })
        feedbackWired += 1
      }
    }

    // Group the closed-loop members visually on canvas (nested child loops get a child frame).
    const isChild = Boolean(run.parentRunId)
    const parentRun = isChild ? this.store.findRunById(workspaceId, run.parentRunId) : null
    const prevLeadGroupId = leadNode.groupId || null
    const groupId = run.groupId || (isChild ? `grp-loop-${run.id}` : (leadNode.groupId || `grp-loop-${run.id}`))
    const groupTitle = `${clip(leadNode.alias || leadNode.title || '主决策', 22)} · ${isChild ? '子' : ''}闭环第 ${run.round || 1} 轮`
    const parentGroupId = isChild
      ? ((parentRun?.groupId || prevLeadGroupId) !== groupId ? (parentRun?.groupId || prevLeadGroupId) : null)
      : undefined
    this.store.upsertGroup(workspaceId, {
      id: groupId,
      title: groupTitle,
      color: 'accent',
      runId: run.id,
      depth: run.depth || 0,
      ...(parentGroupId !== undefined ? { parentGroupId } : {}),
    })
    run.groupId = groupId
    for (const memberId of [leadId, ...participants]) {
      const m = graph.nodes[memberId]
      if (!m) continue
      // A parent loop must not steal nodes that already live in one of its nested child frames.
      if (!isChild && m.groupId && m.groupId !== groupId && this._isDescendantGroup(graph, m.groupId, groupId)) continue
      m.groupId = groupId
    }
    return { workers, reviewers, feedbackWired }
  }

  /**
   * Manually trigger Fan-in aggregation and wake the Lead Decision node immediately
   * with all downstream outputs (useful when user wants to review now without waiting).
   */
  async forceFeedbackToLead(workspaceId, { runId = null, leadNodeId = null } = {}) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const run = runId
        ? this.store.findRunById(workspaceId, runId)
        : (leadNodeId ? this.store.findRunForLead(workspaceId, ensureSessionNodeId(leadNodeId)) : null)
          ?? this.store.getActiveRun(workspaceId)
      if (!run || !run.leadNodeId) throw new Error('当前项目没有活跃的闭环编排任务')
      const leadId = run.leadNodeId
      // Ensure feedback edges exist for manually linked nodes before waking lead.
      this._ensureClosedLoopWiring(workspaceId, graph, run, leadId, run.roundTracker?.expectedWorkerIds || null)

      const feedbackEdges = Object.values(graph.edges).filter(
        (e) => e.to === leadId && e.kind === 'feedback' && graph.nodes[e.from] && !graph.nodes[e.from].hiddenOnCanvas,
      )
      if (feedbackEdges.length === 0) {
        throw new Error('未找到可回流到主决策的下游节点，请先在画布上连接执行节点')
      }
      // Prefer a completed upstream node as trigger seed; fallback to first feedback source.
      const completedEdge = feedbackEdges.find((e) => graph.nodes[e.from]?.orchestrationState === 'completed') || feedbackEdges[0]
      if (run.roundTracker && Array.isArray(run.roundTracker.triggeredTargets)) {
        const key = `${run.round ?? 0}:feedback:${leadId}`
        run.roundTracker.triggeredTargets = run.roundTracker.triggeredTargets.filter((k) => k !== key)
      }
      const triggered = await this._evaluateDownstreamLocked(workspaceId, completedEdge.from, { forceWake: true })
      return { run, triggered }
    })
  }

  /** Ensure an active run exists for a decision node before accepting a proposal. */
  ensureRunForLead(workspaceId, leadNodeId, goal = '') {
    const leadId = ensureSessionNodeId(leadNodeId)
    const own = this.store.findRunForLead(workspaceId, leadId)
    if (own) return own
    // A node tracked as a worker of another active run becomes the lead of a nested child loop.
    const parent = this.store.findOwningRunForNode(workspaceId, leadId)
    if (parent) return this.startRun(workspaceId, { leadNodeId: leadId, goal, parentRunId: parent.id })
    return this.startRun(workspaceId, { leadNodeId: leadId, goal })
  }

  /** Pause, resume, adjust maxRounds, finish, or emergency-stop one run (defaults to the focused run). */
  controlRun(workspaceId, action, { maxRounds = null, runId = null, summary = '', extraNote = '' } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const run = runId ? this.store.findRunById(workspaceId, runId) : this.store.getActiveRun(workspaceId)
    if (!run) throw new Error('当前项目没有活跃的闭环编排任务')

    const syncFeedbackMaxLoops = () => {
      for (const edge of Object.values(graph.edges)) {
        if (edge.kind === 'feedback' && edge.to === run.leadNodeId) {
          edge.maxLoops = run.maxRounds === 0 ? 0 : Math.max(Number(edge.maxLoops) || 0, run.maxRounds)
        }
      }
    }

    if (action === 'stop') {
      const onlyRun = this.store.getActiveRuns(workspaceId).length <= 1
      const descendants = this._collectDescendantRuns(workspaceId, run.id)
      run.status = 'stopped'
      if (onlyRun) this.store.clearPlannedNodes(workspaceId)
      else {
        for (const r of [run, ...descendants]) {
          if (r.activePlan?.id) this.store.clearPlannedNodes(workspaceId, r.activePlan.id)
        }
      }
      appendTimeline(run, { event: 'run_stopped', detail: '用户急停，已阻断全部后续自动流转并清理未审批草稿节点' })
      this._afterRunClosed(workspaceId, run, { completed: false })
    } else if (action === 'pause') {
      if (run.status === 'completed' || run.status === 'stopped') {
        throw new Error('当前编排任务已结束，无法暂停')
      }
      run.status = 'paused'
      appendTimeline(run, { event: 'run_paused', detail: '已暂停自动流转' })
    } else if (action === 'set-max-rounds') {
      if (run.status === 'completed' || run.status === 'stopped') {
        throw new Error('当前编排任务已结束，无法修改轮次上限')
      }
      const parsed = Number(maxRounds)
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error('maxRounds 必须为 0（不限）或 1~10 的整数')
      }
      run.maxRounds = parsed === 0 ? 0 : Math.max(1, Math.min(10, Math.round(parsed)))
      run.stagnantRounds = 0
      syncFeedbackMaxLoops()
      appendTimeline(run, { event: 'max_rounds_updated', detail: `已调整最大轮次上限为 ${run.maxRounds === 0 ? '不限 (∞)' : `${run.maxRounds} 轮`}` })
    } else if (action === 'resume') {
      if (run.status === 'completed') {
        throw new Error('已结案的编排任务不能直接恢复，请启动新闭环')
      }
      if (maxRounds !== null && maxRounds !== undefined && Number.isFinite(Number(maxRounds))) {
        const parsed = Number(maxRounds)
        if (parsed === 0) run.maxRounds = 0
        else if (parsed > run.maxRounds) run.maxRounds = Math.min(10, Math.round(parsed))
      }
      if (run.maxRounds > 0 && run.round >= run.maxRounds) {
        run.maxRounds = Math.min(10, run.round + 1)
      }
      run.stagnantRounds = 0
      const cleanNote = clip(String(extraNote ?? '').trim(), 800)
      if (cleanNote) run.pendingResumeNote = cleanNote
      syncFeedbackMaxLoops()
      run.status = run.activePlan?.status === 'pending' ? 'awaiting_approval' : 'executing'
      appendTimeline(run, {
        event: 'run_resumed',
        detail: `恢复编排（最大轮次 ${run.maxRounds === 0 ? '不限' : run.maxRounds}${cleanNote ? ` · 附带指令：${clip(cleanNote, 48)}` : ''}）`,
      })
    } else if (action === 'finish') {
      const finalText = clip(String(summary ?? '').trim() || '用户手动结案', 2000)
      run.status = 'completed'
      run.finalSummary = finalText
      const lead = graph.nodes[run.leadNodeId]
      if (lead) lead.orchestrationState = 'completed'
      this.store.ackTopologyForRun(workspaceId, run.id)
      appendTimeline(run, { event: 'run_completed', nodeId: run.leadNodeId, detail: clip(finalText, 160) })
      this._afterRunClosed(workspaceId, run, { completed: true, summary: finalText })
    } else {
      throw new Error(`unknown run control action "${action}"`)
    }
    run.updatedAt = Date.now()
    this.onLedger({ kind: `ws-run-${action}`, workspaceId, runId: run.id, status: run.status })
    this.store.touch(workspaceId, `run-${action}`)
    return run
  }

  /**
   * After `controlRun(..., 'resume')`, automatically replay any downstream or
   * feedback transition that was halted by pause / circuit-breaker:
   *  1) Drain queued workers if concurrency slots are free;
   *  2) If a reviewer (or all workers when no reviewer) already completed in this
   *     round and its feedback edge to lead hasn't woken lead yet, wake lead now;
   *  3) If all workers completed while a reviewer is still waiting_upstream, wake reviewer.
   */
  async resumePendingFlow(workspaceId, { runId = null } = {}) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const run = runId ? this.store.findRunById(workspaceId, runId) : this.store.getActiveRun(workspaceId)
      if (!run || run.status !== 'executing') return { run, triggered: [], dequeued: [] }

      const dequeued = await this._drainQueueLocked(workspaceId)
      const tracker = run.roundTracker || {}
      const leadId = run.leadNodeId
      const reviewerIds = (tracker.reviewerNodeIds || []).filter((id) => graph.nodes[id] && !graph.nodes[id].hiddenOnCanvas && graph.nodes[id].kind !== 'planned-node')
      const workerIds = (tracker.expectedWorkerIds || []).filter((id) => graph.nodes[id] && !graph.nodes[id].hiddenOnCanvas && graph.nodes[id].kind !== 'planned-node')

      // Case 1: Reviewer already completed in this round (e.g. halted by maxRounds circuit breaker) -> replay feedback to lead
      const completedReviewer = reviewerIds.find((id) => graph.nodes[id]?.orchestrationState === 'completed')
      if (completedReviewer && leadId) {
        const fbEdge = Object.values(graph.edges).find((e) => e.from === completedReviewer && e.to === leadId && e.kind === 'feedback')
        if (fbEdge) {
          const dedupeKey = `${run.round ?? 0}:feedback:${leadId}`
          if (Array.isArray(tracker.triggeredTargets)) {
            tracker.triggeredTargets = tracker.triggeredTargets.filter((k) => k !== dedupeKey)
          }
          const triggered = await this._evaluateDownstreamLocked(workspaceId, completedReviewer)
          return { run, triggered, dequeued }
        }
      }

      // Case 2: All workers completed -> wake waiting reviewer, or replay direct worker feedback to lead
      if (workerIds.length > 0 && workerIds.every((id) => graph.nodes[id]?.orchestrationState === 'completed')) {
        const waitingReviewer = reviewerIds.find((id) => graph.nodes[id]?.orchestrationState === 'waiting_upstream')
        if (waitingReviewer) {
          const triggered = await this._evaluateDownstreamLocked(workspaceId, workerIds[workerIds.length - 1])
          return { run, triggered, dequeued }
        }
        const directFbWorker = workerIds.find((id) => Object.values(graph.edges).some((e) => e.from === id && e.to === leadId && e.kind === 'feedback'))
        if (directFbWorker && leadId) {
          const dedupeKey = `${run.round ?? 0}:feedback:${leadId}`
          if (Array.isArray(tracker.triggeredTargets)) {
            tracker.triggeredTargets = tracker.triggeredTargets.filter((k) => k !== dedupeKey)
          }
          const triggered = await this._evaluateDownstreamLocked(workspaceId, directFbWorker)
          return { run, triggered, dequeued }
        }
      }

      return { run, triggered: [], dequeued }
    })
  }

  /**
   * One-click in-place node rebuild: spawns a brand-new clean session inheriting
   * the old node's position, role, group, taskId, playbook, permissions, and ALL
   * incoming/outgoing edges, updates active run references, and optionally archives
   * the old session natively.
   */
  async rebuildNode(workspaceId, {
    nodeId,
    prompt = '',
    provider = null,
    model = null,
    reasoningEffort = null,
    archiveOld = true,
    startNow = false,
  } = {}) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const oldId = String(nodeId ?? '').trim()
      const oldNode = graph.nodes[oldId]
      if (!oldNode || oldNode.kind === 'planned-node') {
        throw new Error(`无法重建节点 "${oldId}"（不存在或为草稿节点）`)
      }

      const incomingEdges = Object.values(graph.edges)
        .filter((e) => e && e.to === oldId && e.from !== oldId)
        .map((e) => ({ ...e }))
      const outgoingEdges = Object.values(graph.edges)
        .filter((e) => e && e.from === oldId && e.to !== oldId)
        .map((e) => ({ ...e }))

      const effProvider = (typeof provider === 'string' && provider.trim()) ? provider.trim() : (oldNode.route?.providerId || 'dsh')
      const effModel = model !== undefined && model !== null && String(model).trim()
        ? String(model).trim()
        : (oldNode.route?.model || null)
      const effEffort = reasoningEffort !== undefined && reasoningEffort !== null && String(reasoningEffort).trim()
        ? String(reasoningEffort).trim()
        : (oldNode.route?.reasoningEffort || null)

      const owningRun = this.store.findOwningRunForNode(workspaceId, oldId)
        ?? this.store.findRunForLead(workspaceId, oldId)
        ?? this.store.getActiveRun(workspaceId)
      const savedSpec = oldNode.currentTaskId ? owningRun?.taskRegistry?.[oldNode.currentTaskId] : null
      let initialPrompt = String(prompt ?? '').trim()
      if (!initialPrompt && startNow) {
        initialPrompt = String(oldNode.pendingStartPrompt || savedSpec?.prompt || '').trim()
        if (!initialPrompt && oldNode.playbookPath && existsSync(oldNode.playbookPath)) {
          try { initialPrompt = readFileSync(oldNode.playbookPath, 'utf8').slice(0, 6000) } catch { /* ignore */ }
        }
        if (initialPrompt && ALLOWED_WORKER_ROLES.has(oldNode.role)) {
          const handoffSuffix = buildHandoffInstruction({
            taskId: oldNode.currentTaskId,
            playbookPath: oldNode.playbookPath,
            handoffFilePath: oldNode.handoffFilePath,
            provider: effProvider,
          })
          initialPrompt = `${initialPrompt}\n\n${handoffSuffix}`
        }
      }

      const created = await this.bridge.createOrchestratedSessions({
        workspaceId,
        targetWorkspaceId: oldNode.sourceWorkspaceId || workspaceId,
        title: oldNode.alias || oldNode.title || '重建节点',
        prompt: startNow ? initialPrompt : '',
        provider: effProvider,
        model: effModel,
        reasoningEffort: effEffort,
        role: oldNode.role || 'general',
        permissionPreset: oldNode.permissionPreset ?? null,
        isolation: oldNode.isolation === 'worktree' ? 'worktree' : 'shared',
        groupId: oldNode.groupId || null,
        upstreamEdges: [],
        x: oldNode.x,
        y: oldNode.y,
      })
      const first = created?.sessions?.[0]
      if (!first?.nodeId) throw new Error('重建会话失败：未能创建新节点')
      const newId = first.nodeId
      const newNode = graph.nodes[newId]
      if (newNode) {
        newNode.alias = oldNode.alias || null
        newNode.title = oldNode.title || newNode.title
        newNode.x = oldNode.x
        newNode.y = oldNode.y
        newNode.pinnedPosition = Boolean(oldNode.pinnedPosition)
        newNode.groupId = oldNode.groupId || null
        newNode.role = oldNode.role || 'general'
        newNode.joinPolicy = oldNode.joinPolicy || (newNode.role === 'reviewer' ? 'on_all_upstream' : 'on_any')
        newNode.currentTaskId = oldNode.currentTaskId || null
        newNode.dependsOn = Array.isArray(oldNode.dependsOn) ? [...oldNode.dependsOn] : []
        newNode.startMode = oldNode.startMode || 'immediate'
        newNode.scopeFiles = Array.isArray(oldNode.scopeFiles) ? [...oldNode.scopeFiles] : []
        newNode.verifyCommand = oldNode.verifyCommand || null
        newNode.playbookPath = oldNode.playbookPath || null
        newNode.handoffFilePath = oldNode.handoffFilePath || null
        newNode.reviewCriteria = oldNode.reviewCriteria || null
        newNode.lastHandoff = null
        newNode.autoNudgeCount = 0
        if (startNow && initialPrompt) {
          newNode.orchestrationState = 'running'
          newNode.dispatchedAt = Date.now()
          newNode.pendingStartPrompt = null
        } else {
          newNode.orchestrationState = oldNode.orchestrationState === 'waiting_upstream' ? 'waiting_upstream' : 'idle'
          newNode.pendingStartPrompt = initialPrompt || oldNode.pendingStartPrompt || null
        }
      }

      // Migrate all active/paused run pointers from oldId -> newId before removing oldId.
      for (const r of Object.values(graph.runs || {})) {
        if (!r) continue
        if (r.leadNodeId === oldId) r.leadNodeId = newId
        if (r.parentNodeId === oldId) r.parentNodeId = newId
        const tr = r.roundTracker
        if (tr) {
          if (Array.isArray(tr.expectedWorkerIds)) {
            tr.expectedWorkerIds = tr.expectedWorkerIds.map((id) => (id === oldId ? newId : id))
          }
          if (Array.isArray(tr.reviewerNodeIds)) {
            tr.reviewerNodeIds = tr.reviewerNodeIds.map((id) => (id === oldId ? newId : id))
          }
          if (Array.isArray(tr.completedWorkerIds)) {
            tr.completedWorkerIds = tr.completedWorkerIds.filter((id) => id !== oldId)
          }
          if (Array.isArray(tr.blockedWorkerIds)) {
            tr.blockedWorkerIds = tr.blockedWorkerIds.filter((id) => id !== oldId)
          }
          if (Array.isArray(tr.triggeredTargets)) {
            tr.triggeredTargets = tr.triggeredTargets.filter((k) => !k.endsWith(`:${oldId}`))
          }
        }
      }

      // Remove old node cleanly (archive native DSH session when requested) without triggering orphan run stop.
      if (archiveOld && oldNode.sessionId && typeof this.bridge?.archiveNodeNative === 'function') {
        try {
          await this.bridge.archiveNodeNative(workspaceId, { nodeId: oldId, stopActivity: true })
        } catch {
          this.store.removeNode(workspaceId, oldId)
        }
      } else {
        this.store.removeNode(workspaceId, oldId)
      }

      // Restore all incoming & outgoing edges onto newId.
      for (const e of incomingEdges) {
        if (!graph.nodes[e.from]) continue
        try {
          this.store.connectEdge(workspaceId, {
            from: e.from,
            to: newId,
            mode: e.mode,
            kind: e.kind,
            trigger: e.trigger,
            autoSync: e.autoSync,
            maxLoops: e.maxLoops,
            actor: 'orchestrator',
          })
        } catch { /* ignore invalid edge */ }
      }
      for (const e of outgoingEdges) {
        if (!graph.nodes[e.to]) continue
        try {
          this.store.connectEdge(workspaceId, {
            from: newId,
            to: e.to,
            mode: e.mode,
            kind: e.kind,
            trigger: e.trigger,
            autoSync: e.autoSync,
            maxLoops: e.maxLoops,
            actor: 'orchestrator',
          })
        } catch { /* ignore invalid edge */ }
      }

      if (owningRun) {
        appendTimeline(owningRun, {
          event: 'node_rebuilt',
          nodeId: newId,
          detail: `已原地重建节点「${newNode?.alias || newNode?.title || newId}」（保留全部上下游连线与手册）`,
        })
        owningRun.updatedAt = Date.now()
      }
      this.onLedger({ kind: 'ws-node-rebuilt', workspaceId, oldNodeId: oldId, newNodeId: newId, startNow: Boolean(startNow) })
      this.store.touch(workspaceId, 'node-rebuilt')
      return { oldNodeId: oldId, newNodeId: newId, sessionId: first.sessionId, run: owningRun }
    })
  }

  /**
   * Instantiate a saved topology template on the canvas (creating real sessions,
   * wiring all template edges, placing inside one group frame, and optionally
   * starting a closed-loop run on the template's decision lead node).
   */
  async applyTemplate(workspaceId, template, {
    goal = '',
    startClosedLoop = true,
    anchorX = null,
    anchorY = null,
  } = {}) {
    return this._withWorkspaceLock(workspaceId, async () => {
      if (!template || !Array.isArray(template.nodes) || template.nodes.length === 0) {
        throw new Error('模板无效或不包含节点')
      }
      const graph = this.store.getOrCreate(workspaceId)
      const visible = Object.values(graph.nodes).filter((n) => n && !n.hiddenOnCanvas)
      const baseX = Number.isFinite(anchorX)
        ? Math.round(Number(anchorX))
        : (visible.length === 0 ? 72 : Math.round(Math.min(...visible.map((n) => Number(n.x) || 0))))
      const baseY = Number.isFinite(anchorY)
        ? Math.round(Number(anchorY))
        : (visible.length === 0 ? 72 : Math.round(Math.max(...visible.map((n) => (Number(n.y) || 0) + 190)) + 96))

      const group = this.store.upsertGroup(workspaceId, {
        title: clip(goal ? `${goal} · ${template.name}` : template.name, 40),
        color: 'accent',
      })

      const nodeIdByKey = new Map()
      const createdNodeIds = []
      let leadNodeId = null

      for (const spec of template.nodes) {
        const res = await this.bridge.createOrchestratedSessions({
          workspaceId,
          targetWorkspaceId: workspaceId,
          title: spec.title,
          prompt: '',
          provider: spec.provider || 'dsh',
          model: spec.model || null,
          reasoningEffort: spec.reasoningEffort || null,
          role: spec.role || 'general',
          permissionPreset: spec.permissionPreset ?? null,
          isolation: spec.isolation === 'worktree' ? 'worktree' : 'shared',
          groupId: group.id,
          upstreamEdges: [],
          x: baseX + (Number(spec.dx) || 0),
          y: baseY + (Number(spec.dy) || 0),
        })
        const first = res?.sessions?.[0]
        if (!first?.nodeId) continue
        const nid = first.nodeId
        const node = graph.nodes[nid]
        if (node) {
          node.groupId = group.id
          node.currentTaskId = spec.taskId || null
          node.joinPolicy = spec.joinPolicy || (spec.role === 'reviewer' ? 'on_all_upstream' : 'on_any')
          node.pinnedPosition = true
        }
        nodeIdByKey.set(spec.key, nid)
        createdNodeIds.push(nid)
        if (!leadNodeId && spec.role === 'decision') leadNodeId = nid
      }

      for (const e of (template.edges || [])) {
        const fromId = nodeIdByKey.get(e.fromKey)
        const toId = nodeIdByKey.get(e.toKey)
        if (!fromId || !toId || fromId === toId) continue
        try {
          this.store.connectEdge(workspaceId, {
            from: fromId,
            to: toId,
            kind: e.kind || 'context',
            mode: e.mode === 'full' ? 'full' : 'brief',
            trigger: e.trigger === 'auto_wake' ? 'auto_wake' : 'manual',
            maxLoops: template.maxRounds ?? 3,
            actor: 'orchestrator',
          })
        } catch { /* ignore cycle/invalid edge */ }
      }

      let run = null
      if (startClosedLoop && leadNodeId) {
        run = this.startRun(workspaceId, {
          leadNodeId,
          goal: clip(String(goal || '').trim() || `模板：${template.name}`, 600),
          automationMode: template.automationMode || 'semi_auto',
          maxRounds: template.maxRounds ?? 3,
        })
        run.groupId = group.id
        group.runId = run.id
        const workerIds = createdNodeIds.filter((id) => id !== leadNodeId && graph.nodes[id]?.role !== 'reviewer')
        const reviewerIds = createdNodeIds.filter((id) => graph.nodes[id]?.role === 'reviewer')
        run.roundTracker.expectedWorkerIds = workerIds
        run.roundTracker.reviewerNodeIds = reviewerIds
        const cleanGoal = String(goal || '').trim()
        if (cleanGoal && graph.nodes[leadNodeId]?.sessionId) {
          await this.bridge.deliverMessage(
            graph.nodes[leadNodeId].sessionId,
            cleanGoal,
            { mode: 'wake', form: 'delegate', summary: `模板「${template.name}」启动任务` },
          )
        }
      }

      this.onLedger({ kind: 'ws-template-applied', workspaceId, templateId: template.id, createdCount: createdNodeIds.length, runId: run?.id ?? null })
      this.store.touch(workspaceId, 'template-applied')
      return { templateId: template.id, groupId: group.id, createdNodeIds, leadNodeId, run }
    })
  }

  /**
   * Called by the Lead Decision node (`ws_propose_plan`) to propose a structured
   * batch of worker sessions + optional reviewer + feedback loop.
   * - In `full_auto` mode (and within `maxAutoNodes`), approves & executes immediately.
   * - In `semi_auto` / `manual` mode, surfaces an approval proposal on the canvas.
   */
  async proposePlan(workspaceId, {
    proposedByNodeId,
    rationale = '',
    workers = [],
    reviewer = null,
    mode = 'replace',
    keepNodeIds = null,
    detachNodeIds = [],
  }) {
    if (mode === 'rebalance') {
      return this.rebalanceWorkers(workspaceId, {
        leadNodeId: proposedByNodeId,
        keepNodeIds,
        detachNodeIds,
        rationale,
      }).then((res) => ({ ...res, mode: 'rebalance', autoApplied: true, plannedNodeIds: [], created: [] }))
    }
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const leadId = ensureSessionNodeId(proposedByNodeId)
      const run = this.ensureRunForLead(workspaceId, leadId, rationale)
      if (run.status === 'stopped' || run.status === 'paused') {
        throw new Error(`当前闭环编排处于 ${run.status} 状态，请先恢复或重新启动后再提交规划`)
      }
      if (run.leadNodeId && leadId && run.leadNodeId !== leadId) {
        throw new Error(`仅主决策节点 (${run.leadNodeId}) 可向当前活跃编排提交规划`)
      }
      if (!Array.isArray(workers) || workers.length === 0) {
        throw new Error('规划至少需要包含 1 个执行节点')
      }

      const rawMode = mode === 'append' ? 'append' : 'replace'
      const globalCfg = this.liveCfg() ?? {}
      const policy = mergeRunRoutingPolicy(globalCfg.defaultRoutingPolicy, graph.routingPolicy, run.overrides)
      const defaultIso = run.overrides?.defaultIsolation || globalCfg.defaultIsolation || 'shared'
      let sanitizedWorkers = sanitizeWorkers(workers, workspaceId, policy, defaultIso)
      const warnings = []

      // Drop stale/non-existent `reuseNodeId` references (e.g. `sess:plan:plan-1:REV`) so drafts
      // never become broken ghost rework cards.
      const cleanReuseRef = (item, label) => {
        if (!item?.reuseNodeId) return
        const target = graph.nodes[item.reuseNodeId]
        if (!target || target.hiddenOnCanvas) {
          warnings.push(`已忽略不存在的 reuseNodeId「${item.reuseNodeId}」（${label}）`)
          item.reuseNodeId = null
        }
      }
      for (const w of sanitizedWorkers) cleanReuseRef(w, w.title)

      // Nesting guard: beyond the depth cap a `decision` slot degrades to a plain implementer.
      if ((Number(run.depth) || 0) >= MAX_NEST_DEPTH) {
        for (const w of sanitizedWorkers) if (w.role === 'decision') w.role = 'implementer'
      }

      // Single-node recovery safeguard: if the lead submits `mode: "replace"` while some workers
      // point (by `reuseNodeId` OR by matching `currentTaskId` in this group/run) at already-alive
      // active nodes and others are brand-new, auto-downgrade to `append` so surviving nodes &
      // their group frame stay untouched instead of duplicating the whole group!
      let planMode = rawMode
      let autoRecoveredFromReplace = false
      if (rawMode === 'replace') {
        const liveGroupId = (!run.parentRunId && graph.nodes[leadId]?.groupId && graph.groups[graph.nodes[leadId].groupId])
          ? graph.nodes[leadId].groupId
          : (run.groupId && graph.groups[run.groupId] ? run.groupId : null)
        const liveByTaskId = new Map()
        for (const n of Object.values(graph.nodes || {})) {
          if (!n || n.hiddenOnCanvas || n.kind === 'planned-node') continue
          if (!['waiting_upstream', 'running', 'queued'].includes(n.orchestrationState)) continue
          const sameLoop = (liveGroupId && n.groupId === liveGroupId) || (run.roundTracker?.expectedWorkerIds || []).includes(n.id)
          if (!sameLoop) continue
          if (n.currentTaskId) liveByTaskId.set(String(n.currentTaskId), n)
        }
        const survivingMatches = []
        const missingOrNew = []
        for (const w of sanitizedWorkers) {
          const byId = w.reuseNodeId ? graph.nodes[w.reuseNodeId] : null
          const aliveById = byId && !byId.hiddenOnCanvas && byId.kind !== 'planned-node'
            && ['waiting_upstream', 'running', 'queued'].includes(byId.orchestrationState)
          const aliveByTask = !w.reuseNodeId && w.taskId ? liveByTaskId.get(String(w.taskId)) : null
          if (aliveById || aliveByTask) {
            survivingMatches.push(w)
          } else {
            missingOrNew.push(w)
          }
        }
        if (survivingMatches.length > 0 && missingOrNew.length > 0) {
          planMode = 'append'
          autoRecoveredFromReplace = true
          sanitizedWorkers = missingOrNew
          warnings.push(`检测到 ${survivingMatches.length} 个存活节点仍在等待/运行，已自动转为单点恢复模式（保留原组框与存活节点，仅补回 ${missingOrNew.map((w) => w.taskId || w.title).join('、')} 并自动重连下游依赖）`)
        }
      }

      // In `append` mode, reuse the existing reviewer if this run already has one attached.
      const existingReviewerIds = (run.roundTracker?.reviewerNodeIds || []).filter((id) => graph.nodes[id] && !graph.nodes[id].hiddenOnCanvas)
      let sanitizedReviewer = planMode === 'append' && existingReviewerIds.length > 0
        ? null
        : resolveEffectiveReviewer({ reviewer, workers: sanitizedWorkers, policy, globalCfg })
      if (sanitizedReviewer) cleanReuseRef(sanitizedReviewer, sanitizedReviewer.title)
      if (autoRecoveredFromReplace && sanitizedReviewer && !sanitizedReviewer.reuseNodeId) {
        // Also check if this group already has a live reviewer node on canvas.
        const groupRev = run.groupId
          ? Object.values(graph.nodes).find((n) => n && !n.hiddenOnCanvas && n.kind !== 'planned-node' && n.groupId === run.groupId && n.role === 'reviewer')
          : null
        if (groupRev) sanitizedReviewer = null
      }

      const proposal = {
        id: `plan-${graph.nextPlanSeq++}`,
        runId: run.id,
        mode: planMode,
        proposedByNodeId: leadId,
        rationale: clip(rationale, 600),
        workers: sanitizedWorkers,
        reviewer: sanitizedReviewer,
        playbookTarget: null,
        overviewPath: null,
        status: 'pending',
        createdAt: Date.now(),
      }

      // Generate Markdown playbooks by default (plugin-managed inside project workspace, or optional Obsidian Vault).
      if (globalCfg.autoGeneratePlaybook !== false) {
        try {
          const target = resolvePlaybookTarget({ graph, globalCfg })
          if (target?.rootDir) {
            const pb = writeRunPlaybooks({ target, run, proposal })
            proposal.playbookTarget = target
            proposal.overviewPath = pb.overviewPath
            for (const w of proposal.workers) {
              const info = pb.workerFiles[w.tempId] || pb.workerFiles[w.taskId]
              if (info) {
                w.taskId = info.taskId
                w.playbookPath = info.filePath
                w.handoffFilePath = info.handoffFilePath
              }
            }
          }
        } catch (error) {
          this.onLedger({ kind: 'ws-playbook-write-failed', workspaceId, error: String(error?.message ?? error).slice(0, 240) })
        }
      }

      // Persist worker task specs so deleted/corrupt nodes can be restored in 1 click without the lead.
      if (!run.taskRegistry || typeof run.taskRegistry !== 'object') run.taskRegistry = {}
      for (const w of proposal.workers) {
        const key = String(w.taskId || w.tempId || '').trim()
        if (!key) continue
        run.taskRegistry[key] = {
          tempId: w.tempId,
          taskId: key,
          title: w.title,
          role: w.role,
          provider: w.provider || 'dsh',
          model: w.model ?? null,
          reasoningEffort: w.reasoningEffort ?? null,
          isolation: w.isolation || 'shared',
          permissionPreset: w.permissionPreset ?? null,
          prompt: w.prompt || '',
          contextMode: w.contextMode || 'brief',
          dependsOn: Array.isArray(w.dependsOn) ? [...w.dependsOn] : [],
          startMode: w.startMode || 'immediate',
          scopeFiles: Array.isArray(w.scopeFiles) ? [...w.scopeFiles] : [],
          steps: Array.isArray(w.steps) ? [...w.steps] : [],
          forbidden: Array.isArray(w.forbidden) ? [...w.forbidden] : [],
          verifyCommand: w.verifyCommand ?? null,
          playbookPath: w.playbookPath ?? null,
          handoffFilePath: w.handoffFilePath ?? null,
        }
      }

      // In `replace` mode, clear stale draft cards; in `append` mode, preserve all running nodes & existing drafts.
      const hadActiveWorkers = (run.roundTracker?.expectedWorkerIds || []).some((id) => graph.nodes[id] && graph.nodes[id].kind !== 'planned-node')
      if (planMode === 'replace') {
        this.store.clearPlannedNodes(workspaceId)
      }

      run.activePlan = proposal
      if (planMode !== 'append' || !hadActiveWorkers) {
        run.status = 'awaiting_approval'
      }
      run.updatedAt = Date.now()
      this.store.ackTopologyForRun(workspaceId, run.id)
      appendTimeline(run, {
        event: planMode === 'append' ? 'plan_expanded' : 'plan_proposed',
        nodeId: leadId,
        detail: `${planMode === 'append' ? '动态增补 ' : ''}${sanitizedWorkers.length} 个执行节点${sanitizedReviewer ? ' + 1 个审查节点' : ''}`,
      })
      this.store.touch(workspaceId, planMode === 'append' ? 'plan-expanded' : 'plan-proposed')

      const newWorkerCount = sanitizedWorkers.filter((w) => !w.reuseNodeId).length
      const newReviewerCount = sanitizedReviewer && !sanitizedReviewer.reuseNodeId ? 1 : 0
      const newCreateCount = newWorkerCount + newReviewerCount
      const priorAutoCount = Number(run.autoCreatedCount) || 0
      const totalAfterCreate = priorAutoCount + newCreateCount
      const effectiveMaxAuto = Number(run.maxAutoNodes ?? policy?.maxAutoNodes ?? DEFAULT_MAX_AUTO_NODES)
      if (run.automationMode === 'full_auto' && totalAfterCreate <= effectiveMaxAuto) {
        const applied = await this._approvePlanLocked(workspaceId, { proposalId: proposal.id })
        return { proposal: applied.proposal, run: applied.run, autoApplied: true, mode: planMode, created: applied.created, plannedNodeIds: [] }
      }

      // In `semi_auto` (审批建点) or over-limit `full_auto`, materialize editable draft cards
      // directly on the canvas so the user can inspect, tweak models, and approve node-by-node.
      const plannedNodeIds = this._materializeDraftCardsOnCanvas(workspaceId, run, proposal)

      return {
        proposal,
        run,
        autoApplied: false,
        mode: planMode,
        autoRecoveredFromReplace,
        warnings,
        plannedNodeIds,
        reason: warnings.length > 0
          ? warnings.join('；')
          : (run.automationMode === 'full_auto' && totalAfterCreate > effectiveMaxAuto
            ? `累计自动新建节点数 (${priorAutoCount} + ${newCreateCount} = ${totalAfterCreate}) 超过安全上限 (${effectiveMaxAuto})，已在画布生成待审批草稿卡片`
            : (planMode === 'append'
              ? '已在画布下方增补待审批草稿卡片，保留正在运行的既有节点，可逐个审批启动'
              : '已在画布生成待审批草稿卡片，可逐个修改模型/指令并点击「批准并执行」')),
      }
    })
  }

  /** Build a lookup map from taskId / tempId / nodeId -> nodeId for cross-batch DAG dependencies. */
  _buildExistingNodeRefMap(graph, run) {
    const map = new Map()
    const ids = new Set([
      ...(run?.roundTracker?.expectedWorkerIds || []),
      ...(run?.roundTracker?.completedWorkerIds || []),
    ])
    for (const id of ids) {
      const n = graph.nodes[id]
      if (!n || n.hiddenOnCanvas) continue
      map.set(n.id, n.id)
      if (n.currentTaskId) map.set(n.currentTaskId, n.id)
      if (n.tempId) map.set(n.tempId, n.id)
    }
    return map
  }

  /** Compute a clean vertical anchor Y directly below all existing active/linked workers of this lead node. */
  _computeAppendAnchorY(graph, run, leadId, leadY) {
    const candidateIds = new Set(run?.roundTracker?.expectedWorkerIds || [])
    for (const edge of Object.values(graph.edges || {})) {
      if (edge.from === leadId && edge.kind !== 'feedback') {
        candidateIds.add(edge.to)
      }
    }
    const existingYs = []
    for (const id of candidateIds) {
      const n = graph.nodes[id]
      if (n && !n.hiddenOnCanvas && Number.isFinite(n.y)) existingYs.push(n.y)
    }
    return existingYs.length > 0 ? Math.max(...existingYs) + 208 : leadY
  }

  /** Find a canvas position guaranteed not to overlap any existing visible node or freshly placed slot. */
  _pickNonOverlappingPos(graph, preferredX, preferredY, placedSlots = []) {
    const minW = 296
    const minH = 196
    const collides = (cx, cy) => {
      for (const n of Object.values(graph.nodes ?? {})) {
        if (!n || n.hiddenOnCanvas || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
        if (Math.abs(n.x - cx) < minW && Math.abs(n.y - cy) < minH) return true
      }
      return placedSlots.some((p) => Math.abs(p.x - cx) < minW && Math.abs(p.y - cy) < minH)
    }
    if (!collides(preferredX, preferredY)) {
      const pt = { x: Math.round(preferredX), y: Math.round(preferredY) }
      placedSlots.push(pt)
      return pt
    }
    // Search downward first to preserve column alignment, then try alternating columns to the right.
    for (let col = 0; col < 3; col += 1) {
      const cx = preferredX + col * 340
      let cy = preferredY
      for (let step = 0; step < 24; step += 1) {
        if (!collides(cx, cy)) {
          const pt = { x: Math.round(cx), y: Math.round(cy) }
          placedSlots.push(pt)
          return pt
        }
        cy += 204
      }
    }
    const fallback = this.store.nextFreeSlot(graph, placedSlots)
    const pt = { x: Math.round(fallback.x), y: Math.round(fallback.y) }
    placedSlots.push(pt)
    return pt
  }

  /**
   * Dynamically rebalance active connected workers in the current closed-loop run
   * WITHOUT deleting or archiving any session! Detached sessions stay intact on canvas
   * with their full history so they can be re-connected whenever needed again.
   */
  async rebalanceWorkers(workspaceId, {
    leadNodeId,
    keepNodeIds = null,
    detachNodeIds = [],
    rationale = '',
  } = {}) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const leadId = ensureSessionNodeId(leadNodeId)
      const run = this.ensureRunForLead(workspaceId, leadId, rationale)
      if (!run.roundTracker) {
        run.roundTracker = { expectedWorkerIds: [], completedWorkerIds: [], blockedWorkerIds: [], reviewerNodeIds: [], triggeredTargets: [] }
      }
      const refMap = this._buildExistingNodeRefMap(graph, run)
      const resolveId = (raw) => {
        const s = String(raw ?? '').trim()
        if (!s) return null
        if (refMap.has(s)) return refMap.get(s)
        const asSess = ensureSessionNodeId(s)
        if (graph.nodes[asSess]) return asSess
        if (graph.nodes[s]) return s
        // Allow matching by node title/alias as a convenience for LLM callers.
        const byTitle = Object.values(graph.nodes).find((n) => n && !n.hiddenOnCanvas && (n.title === s || n.alias === s))
        return byTitle?.id || null
      }

      // Collect every currently connected or tracked worker of this lead.
      const currentWorkerSet = new Set(run.roundTracker.expectedWorkerIds || [])
      for (const edge of Object.values(graph.edges || {})) {
        if (edge.from === leadId && edge.kind !== 'feedback' && graph.nodes[edge.to]?.role !== 'reviewer') {
          currentWorkerSet.add(edge.to)
        }
        if (edge.to === leadId && edge.kind === 'feedback' && graph.nodes[edge.from]?.role !== 'reviewer') {
          currentWorkerSet.add(edge.from)
        }
      }
      currentWorkerSet.delete(leadId)

      let keepSet = null
      let detachSet = new Set()
      if (Array.isArray(keepNodeIds)) {
        keepSet = new Set(keepNodeIds.map(resolveId).filter((id) => id && id !== leadId && graph.nodes[id]))
        for (const wid of currentWorkerSet) {
          if (!keepSet.has(wid)) detachSet.add(wid)
        }
        for (const raw of detachNodeIds) {
          const rid = resolveId(raw)
          if (rid && rid !== leadId && !keepSet.has(rid)) detachSet.add(rid)
        }
      } else {
        for (const raw of detachNodeIds) {
          const rid = resolveId(raw)
          if (rid && rid !== leadId) detachSet.add(rid)
        }
        keepSet = new Set([...currentWorkerSet].filter((id) => !detachSet.has(id)))
      }

      const reviewerIds = (run.roundTracker.reviewerNodeIds || []).filter((id) => graph.nodes[id] && !graph.nodes[id].hiddenOnCanvas)
      const detached = []
      const kept = []

      // 1. Detach excess workers from the active loop (KEEP their real sessions & history intact!).
      for (const wid of detachSet) {
        const wNode = graph.nodes[wid]
        if (!wNode) continue
        // Disconnect active delegate & feedback edges to lead / reviewers so canvas clearly shows only active connections.
        this.store.disconnectEdge(workspaceId, leadId, wid)
        this.store.disconnectEdge(workspaceId, wid, leadId)
        for (const revId of reviewerIds) {
          this.store.disconnectEdge(workspaceId, wid, revId)
        }
        if (wNode.orchestrationState !== 'completed') {
          wNode.orchestrationState = 'idle'
        }
        if (wNode.groupId === graph.nodes[leadId]?.groupId) {
          wNode.groupId = null
        }
        detached.push({ nodeId: wid, title: wNode.alias || wNode.title })
      }

      // 2. Ensure kept workers are wired cleanly into lead (+ reviewer if any, otherwise direct orange feedback).
      const leadGroupId = graph.nodes[leadId]?.groupId || null
      for (const wid of keepSet) {
        const wNode = graph.nodes[wid]
        if (!wNode) continue
        wNode.hiddenOnCanvas = false
        if (leadGroupId) wNode.groupId = leadGroupId
        this.store.connectEdge(workspaceId, {
          from: leadId,
          to: wid,
          mode: wNode.contextMode === 'full' ? 'full' : 'brief',
          kind: 'delegate',
          trigger: 'manual',
        })
        if (reviewerIds.length > 0) {
          for (const revId of reviewerIds) {
            this.store.connectEdge(workspaceId, {
              from: wid,
              to: revId,
              mode: graph.nodes[revId]?.contextMode === 'brief' ? 'brief' : 'full',
              kind: 'delegate',
              trigger: 'auto_wake',
            })
          }
        } else {
          this.store.connectEdge(workspaceId, {
            from: wid,
            to: leadId,
            mode: 'brief',
            kind: 'feedback',
            trigger: 'auto_wake',
            maxLoops: run.maxRounds || DEFAULT_MAX_ROUNDS,
          })
        }
        kept.push({ nodeId: wid, title: wNode.alias || wNode.title })
      }

      const leadNode = graph.nodes[leadId]
      if (leadNode && keepSet.size > 1 && reviewerIds.length === 0) {
        leadNode.joinPolicy = 'on_all_upstream'
      }

      run.roundTracker.expectedWorkerIds = [...keepSet]
      run.roundTracker.completedWorkerIds = (run.roundTracker.completedWorkerIds || []).filter((id) => keepSet.has(id))
      run.roundTracker.blockedWorkerIds = (run.roundTracker.blockedWorkerIds || []).filter((id) => keepSet.has(id))
      run.roundTracker.triggeredTargets = (run.roundTracker.triggeredTargets || []).filter(
        (k) => !k.endsWith(`:feedback:${leadId}`) && !reviewerIds.some((rid) => k.endsWith(`:${rid}`)),
      )
      run.updatedAt = Date.now()
      this.store.ackTopologyForRun(workspaceId, run.id)
      appendTimeline(run, {
        event: 'workers_rebalanced',
        nodeId: leadId,
        detail: `已调整本轮活跃连接为 ${kept.length} 个节点（保留 ${detached.length} 个已暂离节点会话不删除）${rationale ? `：${clip(rationale, 80)}` : ''}`,
      })
      this.store.touch(workspaceId, 'workers-rebalanced')
      return { run, kept, detached }
    })
  }

  /**
   * Re-attach surviving downstream nodes whose `dependsOn` references this node's
   * `currentTaskId` / `tempId` (used when recovering a deleted/corrupt upstream node).
   */
  _rewireMissingDepsToNode(workspaceId, graph, run, targetNode) {
    if (!targetNode) return []
    const refs = new Set([targetNode.currentTaskId, targetNode.tempId].filter(Boolean))
    if (refs.size === 0) return []
    const groupId = targetNode.groupId || run?.groupId || null
    const expectedSet = new Set(run?.roundTracker?.expectedWorkerIds || [])
    const rewired = []
    for (const candidate of Object.values(graph.nodes || {})) {
      if (!candidate || candidate.hiddenOnCanvas || candidate.id === targetNode.id) continue
      if (!Array.isArray(candidate.dependsOn) || candidate.dependsOn.length === 0) continue
      const inSameLoop = expectedSet.has(candidate.id) || (groupId && candidate.groupId === groupId)
      if (!inSameLoop) continue
      if (!candidate.dependsOn.some((dep) => refs.has(String(dep)))) continue
      this.store.connectEdge(workspaceId, {
        from: targetNode.id,
        to: candidate.id,
        mode: 'brief',
        kind: 'delegate',
        trigger: 'auto_wake',
      })
      if (candidate.orchestrationState === 'waiting_upstream') {
        candidate.joinPolicy = 'on_all_upstream'
      }
      rewired.push(candidate.id)
    }
    return rewired
  }

  /** Detect missing upstream `dependsOn` nodes for a run. */
  detectMissingDependencies(workspaceId, run) {
    const graph = this.store.getOrCreate(workspaceId)
    return detectMissingDependencies(graph, run)
  }

  /**
   * One-click zero-token recovery for a deleted/corrupt upstream node using the
   * saved `run.taskRegistry[taskId]` spec (falling back to the playbook file or a stub).
   */
  async recoverMissingNode(workspaceId, { runId = null, taskId }) {
    const key = String(taskId ?? '').trim()
    if (!key) throw new Error('taskId is required')
    const graph = this.store.getOrCreate(workspaceId)
    const run = runId ? this.store.findRunById(workspaceId, runId) : this.store.getActiveRun(workspaceId)
    if (!run || ['completed', 'stopped'].includes(run.status)) {
      throw new Error('当前没有可恢复的活跃闭环编排任务')
    }
    const saved = run.taskRegistry?.[key] || null
    let fallbackPrompt = saved?.prompt || ''
    if (!fallbackPrompt && saved?.playbookPath && existsSync(saved.playbookPath)) {
      try { fallbackPrompt = readFileSync(saved.playbookPath, 'utf8').slice(0, 6000) } catch { /* ignore */ }
    }
    if (!fallbackPrompt) {
      fallbackPrompt = `请恢复并完成任务「${key}」（原上游节点已移除，完成后请调用 ws_submit_handoff 以自动唤醒下游节点）。`
    }
    const prevStatus = run.status
    if (run.status === 'paused') run.status = 'executing'
    try {
      const res = await this.proposePlan(workspaceId, {
        proposedByNodeId: run.leadNodeId,
        mode: 'append',
        rationale: `一键恢复缺失节点「${key}」`,
        workers: [{
          tempId: key,
          taskId: key,
          title: saved?.title ? (saved.title.startsWith('【恢复】') ? saved.title : `【恢复】${saved.title}`) : `【恢复】${key}`,
          role: saved?.role || 'implementer',
          provider: saved?.provider || 'dsh',
          model: saved?.model ?? null,
          reasoningEffort: saved?.reasoningEffort ?? null,
          isolation: saved?.isolation || 'shared',
          permissionPreset: saved?.permissionPreset ?? null,
          prompt: fallbackPrompt,
          contextMode: saved?.contextMode || 'brief',
          dependsOn: Array.isArray(saved?.dependsOn) ? saved.dependsOn : [],
          startMode: saved?.startMode || 'immediate',
          scopeFiles: Array.isArray(saved?.scopeFiles) ? saved.scopeFiles : [],
          steps: Array.isArray(saved?.steps) ? saved.steps : [],
          forbidden: Array.isArray(saved?.forbidden) ? saved.forbidden : [],
          verifyCommand: saved?.verifyCommand ?? null,
        }],
      })
      // Keep original playbook path if the saved spec already pointed to an existing file.
      if (saved?.playbookPath && existsSync(saved.playbookPath)) {
        for (const nid of res.plannedNodeIds || []) {
          const n = graph.nodes[nid]
          if (n && !n.playbookPath) n.playbookPath = saved.playbookPath
        }
      }
      return res
    } catch (error) {
      if (prevStatus === 'paused') run.status = prevStatus
      throw error
    }
  }

  /**
   * Resolve the single canonical group frame for a run:
   *   - Child loops (`parentRunId`) stick to their own `run.groupId`.
   *   - Root loops ALWAYS prefer `leadNode.groupId` first so nodes never split
   *     into a second empty/duplicate frame when `run.groupId` drifts stale.
   */
  _resolveRunGroup(graph, run, leadNode) {
    if (run.parentRunId) {
      if (run.groupId && graph.groups[run.groupId]) return graph.groups[run.groupId]
      return null
    }
    if (leadNode?.groupId && graph.groups[leadNode.groupId]) return graph.groups[leadNode.groupId]
    if (run.groupId && graph.groups[run.groupId]) return graph.groups[run.groupId]
    return null
  }

  /** Place editable `planned-node` draft cards + preview edges on the canvas for a pending proposal. */
  _materializeDraftCardsOnCanvas(workspaceId, run, proposal) {
    const graph = this.store.getOrCreate(workspaceId)
    const isAppend = proposal.mode === 'append'
    const leadNode = graph.nodes[run.leadNodeId]
    const existingGroup = this._resolveRunGroup(graph, run, leadNode)
    let group
    if (existingGroup) {
      group = existingGroup
    } else {
      const parentRun = run.parentRunId ? this.store.findRunById(workspaceId, run.parentRunId) : null
      group = this.store.upsertGroup(workspaceId, {
        title: `${clip(run.goal, 22)} · ${run.parentRunId ? '子闭环' : ''}第${run.round}轮`,
        runId: run.id,
        depth: run.depth || 0,
        ...(parentRun ? { parentGroupId: parentRun.groupId || null } : {}),
      })
    }
    run.groupId = group.id
    // A nested sub-lead moves into its own child frame (which itself nests inside the parent frame).
    if (leadNode && (!leadNode.groupId || run.parentRunId)) leadNode.groupId = group.id

    const leadX = leadNode?.x ?? 56
    const leadY = leadNode?.y ?? 56
    // In append mode, anchor new drafts cleanly below ALL existing linked/active workers.
    const anchorY = isAppend ? this._computeAppendAnchorY(graph, run, run.leadNodeId, leadY) : leadY

    const workerDraftIds = []
    const plannedNodeIds = []
    const placedSlots = []

    const draftIdByRef = isAppend ? this._buildExistingNodeRefMap(graph, run) : new Map()
    for (let i = 0; i < proposal.workers.length; i += 1) {
      const w = proposal.workers[i]
      const draftId = plannedNodeId(proposal.id, w.tempId)
      draftIdByRef.set(w.tempId, draftId)
      if (w.taskId) draftIdByRef.set(w.taskId, draftId)
      const targetWs = this.catalog.getWorkspace(w.targetWorkspaceId || workspaceId)
      const pos = this._pickNonOverlappingPos(graph, leadX + 404, anchorY + i * 204, placedSlots)
      this.store.upsertPlannedNode(workspaceId, {
        id: draftId,
        planId: proposal.id,
        tempId: w.tempId,
        currentTaskId: w.taskId || w.tempId,
        playbookPath: w.playbookPath || null,
        handoffFilePath: w.handoffFilePath || null,
        dependsOn: w.dependsOn || [],
        startMode: w.startMode || 'immediate',
        reuseNodeId: w.reuseNodeId,
        targetWorkspaceId: w.targetWorkspaceId || workspaceId,
        targetWorkspaceTitle: targetWs?.title || w.targetWorkspaceId || graph.title || workspaceId,
        title: w.title,
        role: w.role,
        provider: w.provider,
        model: w.model,
        reasoningEffort: w.reasoningEffort || null,
        isolation: w.isolation,
        prompt: w.prompt,
        contextMode: w.contextMode,
        groupId: group.id,
        x: pos.x,
        y: pos.y,
      })
      this.store.connectEdge(workspaceId, {
        from: run.leadNodeId,
        to: draftId,
        mode: w.contextMode === 'full' ? 'full' : 'brief',
        kind: 'delegate',
        trigger: 'manual',
      })
      workerDraftIds.push(draftId)
      plannedNodeIds.push(draftId)
    }

    // Wire DAG `dependsOn` edges between worker draft cards (and existing round workers in append mode).
    const hasDownstreamDep = new Set()
    for (const w of proposal.workers) {
      const toDraft = draftIdByRef.get(w.tempId)
      if (!toDraft || !Array.isArray(w.dependsOn)) continue
      for (const depRef of w.dependsOn) {
        const fromRef = draftIdByRef.get(depRef)
        if (!fromRef || fromRef === toDraft) continue
        this.store.connectEdge(workspaceId, {
          from: fromRef,
          to: toDraft,
          mode: 'brief',
          kind: 'delegate',
          trigger: 'auto_wake',
        })
        hasDownstreamDep.add(fromRef)
      }
    }
    // Single-node recovery: automatically rewire surviving nodes whose `dependsOn`
    // points to any newly restored draft's `taskId` / `tempId` (e.g. `core` -> `cli`/`web`/`qa`).
    if (isAppend) {
      for (const wDraftId of workerDraftIds) {
        const rewired = this._rewireMissingDepsToNode(workspaceId, graph, run, graph.nodes[wDraftId])
        if (rewired.length > 0) hasDownstreamDep.add(wDraftId)
      }
    }
    const terminalWorkerDraftIds = workerDraftIds.filter((id) => !hasDownstreamDep.has(id))
    const sinkSources = terminalWorkerDraftIds.length > 0 ? terminalWorkerDraftIds : workerDraftIds

    const existingReviewerIds = isAppend
      ? (run.roundTracker?.reviewerNodeIds || []).filter((id) => graph.nodes[id] && !graph.nodes[id].hiddenOnCanvas)
      : []

    let reviewerDraftId = null
    if (isAppend && existingReviewerIds.length > 0) {
      // Attach newly appended drafts into the existing reviewer barrier.
      for (const revId of existingReviewerIds) {
        const revNode = graph.nodes[revId]
        for (const wDraftId of sinkSources) {
          this.store.connectEdge(workspaceId, {
            from: wDraftId,
            to: revId,
            mode: revNode?.contextMode === 'brief' ? 'brief' : 'full',
            kind: 'delegate',
            trigger: 'auto_wake',
          })
        }
      }
    } else if (proposal.reviewer) {
      const rev = proposal.reviewer
      reviewerDraftId = plannedNodeId(proposal.id, 'REV')
      const revPos = this._pickNonOverlappingPos(
        graph,
        leadX + 808,
        leadY + Math.max(0, Math.round((proposal.workers.length - 1) * 96)),
        placedSlots,
      )
      this.store.upsertPlannedNode(workspaceId, {
        id: reviewerDraftId,
        planId: proposal.id,
        tempId: 'REV',
        reuseNodeId: rev.reuseNodeId,
        targetWorkspaceId: workspaceId,
        targetWorkspaceTitle: graph.title || workspaceId,
        title: rev.title || '审查节点',
        role: 'reviewer',
        provider: rev.provider,
        model: rev.model,
        reasoningEffort: rev.reasoningEffort || null,
        isolation: 'shared',
        prompt: rev.criteria,
        reviewCriteria: rev.criteria,
        contextMode: rev.contextMode,
        groupId: group.id,
        x: revPos.x,
        y: revPos.y,
      })
      for (const wDraftId of sinkSources) {
        this.store.connectEdge(workspaceId, {
          from: wDraftId,
          to: reviewerDraftId,
          mode: rev.contextMode === 'brief' ? 'brief' : 'full',
          kind: 'delegate',
          trigger: 'auto_wake',
        })
      }
      this.store.connectEdge(workspaceId, {
        from: reviewerDraftId,
        to: run.leadNodeId,
        mode: 'brief',
        kind: 'feedback',
        trigger: 'auto_wake',
        maxLoops: run.maxRounds,
      })
      plannedNodeIds.push(reviewerDraftId)
    } else {
      for (const wDraftId of sinkSources) {
        this.store.connectEdge(workspaceId, {
          from: wDraftId,
          to: run.leadNodeId,
          mode: 'brief',
          kind: 'feedback',
          trigger: 'auto_wake',
          maxLoops: run.maxRounds,
        })
      }
    }

    if (isAppend && run.roundTracker) {
      const nextExpected = [...(run.roundTracker.expectedWorkerIds || [])]
      for (const id of workerDraftIds) {
        if (!nextExpected.includes(id)) nextExpected.push(id)
      }
      run.roundTracker.expectedWorkerIds = nextExpected
      if (reviewerDraftId && !run.roundTracker.reviewerNodeIds.includes(reviewerDraftId)) {
        run.roundTracker.reviewerNodeIds.push(reviewerDraftId)
      }
      // Clear stale feedback/reviewer dedupe keys so the expanded batch can wake the barrier when done.
      run.roundTracker.triggeredTargets = (run.roundTracker.triggeredTargets || []).filter(
        (k) => !k.endsWith(`:feedback:${run.leadNodeId}`) && !existingReviewerIds.some((rid) => k.endsWith(`:${rid}`)),
      )
    } else {
      run.roundTracker = {
        expectedWorkerIds: [...workerDraftIds],
        completedWorkerIds: [],
        blockedWorkerIds: [],
        reviewerNodeIds: reviewerDraftId ? [reviewerDraftId] : [],
        triggeredTargets: [],
      }
    }
    this.store.touch(workspaceId, 'draft-cards-materialized')
    return plannedNodeIds
  }

  /** Reject a pending plan proposal and clear its draft cards. */
  rejectPlan(workspaceId, { reason = '' } = {}) {
    const run = this._runWithPendingPlan(workspaceId)
    if (!run?.activePlan) throw new Error('当前没有待审批的规划草案')
    this.store.clearPlannedNodes(workspaceId, run.activePlan.id)
    run.activePlan.status = 'rejected'
    run.status = 'paused'
    run.updatedAt = Date.now()
    appendTimeline(run, { event: 'plan_rejected', detail: reason || '用户已拒绝规划' })
    this.store.touch(workspaceId, 'plan-rejected')
    return run
  }

  /** Edit a single draft card on the canvas and keep `run.activePlan` in sync. */
  updatePlannedNode(workspaceId, { nodeId, patch = {} }) {
    const node = this.store.updatePlannedNode(workspaceId, nodeId, patch)
    const run = this._runForPlan(workspaceId, node.planId)
    if (run?.activePlan && run.activePlan.id === node.planId) {
      if (node.tempId === 'REV' && run.activePlan.reviewer) {
        run.activePlan.reviewer = {
          ...run.activePlan.reviewer,
          title: node.title,
          provider: node.route?.providerId || 'dsh',
          model: node.route?.model ?? null,
          permissionPreset: node.permissionPreset ?? null,
          criteria: node.reviewCriteria || node.prompt,
          contextMode: node.contextMode,
        }
      } else {
        run.activePlan.workers = (run.activePlan.workers || []).map((w) => (
          w.tempId === node.tempId
            ? {
                ...w,
                title: node.title,
                role: node.role,
                permissionPreset: node.permissionPreset ?? null,
                provider: node.route?.providerId || 'dsh',
                model: node.route?.model ?? null,
                isolation: node.isolation,
                prompt: node.prompt,
                contextMode: node.contextMode,
              }
            : w
        ))
      }
      run.updatedAt = Date.now()
      this.store.touch(workspaceId, 'plan-draft-edited')
    }
    return node
  }

  /** Reject/remove one single draft card from the canvas without discarding the rest of the plan. */
  rejectPlannedNode(workspaceId, { nodeId, reason = '' }) {
    const graph = this.store.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node || node.kind !== 'planned-node') throw new Error(`planned node "${nid}" not found`)
    const run = this._runForPlan(workspaceId, node.planId)
    const isReviewer = node.role === 'reviewer' || node.tempId === 'REV'

    this.store.removePlannedNode(workspaceId, nid)

    if (run?.activePlan && run.activePlan.id === node.planId) {
      if (isReviewer) {
        run.activePlan.reviewer = null
      } else {
        run.activePlan.workers = (run.activePlan.workers || []).filter((w) => w.tempId !== node.tempId)
      }
      if (run.roundTracker) {
        run.roundTracker.expectedWorkerIds = (run.roundTracker.expectedWorkerIds || []).filter((id) => id !== nid)
        run.roundTracker.reviewerNodeIds = (run.roundTracker.reviewerNodeIds || []).filter((id) => id !== nid)
      }
      appendTimeline(run, { event: 'draft_node_rejected', nodeId: nid, detail: reason || `已跳过草稿节点「${node.title}」` })
      const remainingDrafts = Object.values(graph.nodes).filter((n) => n?.kind === 'planned-node' && n.planId === node.planId)
      if (remainingDrafts.length === 0) {
        const hasLiveWorkers = (run.roundTracker?.expectedWorkerIds || []).some((id) => graph.nodes[id]?.sessionId)
        run.activePlan.status = hasLiveWorkers ? 'applied' : 'rejected'
        run.status = hasLiveWorkers ? 'executing' : 'paused'
      }
      run.updatedAt = Date.now()
      this.store.touch(workspaceId, 'draft-node-rejected')
    }
    return { removedNodeId: nid, run }
  }

  /** Approve and materialize ONE single `planned-node` draft card into a real DSH session on the canvas. */
  async approvePlannedNode(workspaceId, { nodeId }) {
    return this._withWorkspaceLock(workspaceId, () => this._approvePlannedNodeLocked(workspaceId, nodeId))
  }

  async _approvePlannedNodeLocked(workspaceId, nodeId) {
    const graph = this.store.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const draft = graph.nodes[nid]
    if (!draft || draft.kind !== 'planned-node') {
      throw new Error(`planned node "${nid}" not found`)
    }
    const run = this._runForPlan(workspaceId, draft.planId)
    if (!run || ['completed', 'stopped'].includes(run.status)) {
      throw new Error('当前没有活跃的闭环编排任务')
    }
    if (!run.roundTracker) {
      run.roundTracker = { expectedWorkerIds: [], completedWorkerIds: [], blockedWorkerIds: [], reviewerNodeIds: [], triggeredTargets: [] }
    }
    const tracker = run.roundTracker
    const isReviewer = draft.role === 'reviewer' || draft.tempId === 'REV'

    let realNodeId = null
    let reused = false
    let wakeNow = false

    const existingReuse = draft.reuseNodeId ? graph.nodes[draft.reuseNodeId] : null
    if (existingReuse && existingReuse.sessionId) {
      // Targeted rework: remove draft card and schedule/wake the reused real session node.
      reused = true
      realNodeId = existingReuse.id
      this.store.removePlannedNode(workspaceId, nid)
      existingReuse.role = draft.role || existingReuse.role || 'implementer'
      existingReuse.lastHandoff = null
      existingReuse.hiddenOnCanvas = false
      existingReuse.currentTaskId = draft.currentTaskId || existingReuse.currentTaskId || null
      existingReuse.playbookPath = draft.playbookPath || existingReuse.playbookPath || null
      existingReuse.handoffFilePath = draft.handoffFilePath || existingReuse.handoffFilePath || null
      existingReuse.dependsOn = Array.isArray(draft.dependsOn) ? [...draft.dependsOn] : (existingReuse.dependsOn || [])
      existingReuse.startMode = draft.startMode || 'immediate'
      existingReuse.autoNudgeCount = 0
      tracker.completedWorkerIds = (tracker.completedWorkerIds || []).filter((id) => id !== realNodeId)
      tracker.blockedWorkerIds = (tracker.blockedWorkerIds || []).filter((id) => id !== realNodeId)

      if (isReviewer) {
        existingReuse.joinPolicy = 'on_all_upstream'
        existingReuse.reviewCriteria = draft.reviewCriteria || draft.prompt
        existingReuse.orchestrationState = 'waiting_upstream'
        for (const wId of tracker.expectedWorkerIds) {
          if (graph.nodes[wId]) {
            this.store.connectEdge(workspaceId, {
              from: wId,
              to: realNodeId,
              mode: draft.contextMode === 'brief' ? 'brief' : 'full',
              kind: 'delegate',
              trigger: 'auto_wake',
            })
          }
        }
        this.store.connectEdge(workspaceId, {
          from: realNodeId,
          to: run.leadNodeId,
          mode: 'brief',
          kind: 'feedback',
          trigger: 'auto_wake',
          maxLoops: run.maxRounds,
        })
      } else {
        const effProvider = existingReuse.route?.providerId || draft.route?.providerId || 'dsh'
        const handoffSuffix = buildHandoffInstruction({
          taskId: existingReuse.currentTaskId || draft.tempId,
          playbookPath: existingReuse.playbookPath,
          handoffFilePath: existingReuse.handoffFilePath,
          provider: effProvider,
        })
        const reworkPrompt = `[主决策节点 · 第 ${run.round} 轮返工指令]\n${draft.prompt}\n\n${handoffSuffix}`
        this.store.connectEdge(workspaceId, {
          from: run.leadNodeId,
          to: realNodeId,
          mode: draft.contextMode === 'full' ? 'full' : 'brief',
          kind: 'delegate',
          trigger: 'manual',
        })
        // Honor `wait_deps` & `dependsOn` even when approving a reused rework card one-by-one!
        const waitForDeps = draft.startMode === 'wait_deps' && Array.isArray(draft.dependsOn) && draft.dependsOn.length > 0
        const refMap = this._buildExistingNodeRefMap(graph, run)
        const pendingDeps = waitForDeps
          ? draft.dependsOn.filter((depRef) => {
            const depId = refMap.get(depRef)
            if (!depId) return true
            const depNode = graph.nodes[depId]
            if (!depNode || depNode.kind === 'planned-node') return true
            return depNode.orchestrationState !== 'completed'
          })
          : []
        const maxParallel = Math.max(1, Math.min(8, Math.round(Number(run.overrides?.maxParallel ?? this.liveCfg()?.graphMaxParallel ?? 3) || 3)))
        const runningWorkers = Object.values(graph.nodes).filter(
          (n) => n && n.id !== realNodeId && n.kind !== 'planned-node' && n.orchestrationState === 'running' && ALLOWED_WORKER_ROLES.has(n.role),
        ).length
        const shouldQueue = pendingDeps.length === 0 && runningWorkers >= maxParallel
        if (waitForDeps) {
          for (const depRef of draft.dependsOn) {
            const depId = refMap.get(depRef)
            if (depId && depId !== realNodeId) {
              this.store.connectEdge(workspaceId, {
                from: depId,
                to: realNodeId,
                mode: 'brief',
                kind: 'delegate',
                trigger: 'auto_wake',
              })
            }
          }
        }
        if (pendingDeps.length > 0) {
          existingReuse.orchestrationState = 'waiting_upstream'
          existingReuse.joinPolicy = 'on_all_upstream'
          existingReuse.pendingStartPrompt = reworkPrompt
        } else if (shouldQueue) {
          existingReuse.orchestrationState = 'queued'
          existingReuse.pendingStartPrompt = reworkPrompt
        } else {
          existingReuse.orchestrationState = 'running'
          existingReuse.dispatchedAt = Date.now()
          existingReuse.pendingStartPrompt = null
          await this.bridge.deliverMessage(
            existingReuse.sessionId,
            reworkPrompt,
            { mode: 'wake', form: 'delegate', summary: `第${run.round}轮返工` },
          )
        }
      }
    } else {
      const targetWsId = draft.sourceWorkspaceId || workspaceId
      const handoffSuffix = buildHandoffInstruction({
        taskId: draft.currentTaskId || draft.tempId,
        playbookPath: draft.playbookPath,
        handoffFilePath: draft.handoffFilePath,
        provider: draft.route?.providerId || 'dsh',
      })
      const maxParallel = Math.max(1, Math.min(8, Math.round(Number(run.overrides?.maxParallel ?? this.liveCfg()?.graphMaxParallel ?? 3) || 3)))
      const runningWorkers = Object.values(graph.nodes).filter(
        (n) => n && n.kind !== 'planned-node' && n.orchestrationState === 'running' && ALLOWED_WORKER_ROLES.has(n.role),
      ).length
      const waitForDeps = !isReviewer && draft.startMode === 'wait_deps' && Array.isArray(draft.dependsOn) && draft.dependsOn.length > 0
      const refMap = this._buildExistingNodeRefMap(graph, run)
      const allDepsDone = waitForDeps && draft.dependsOn.every((depRef) => {
        const depId = refMap.get(depRef)
        return depId && graph.nodes[depId]?.orchestrationState === 'completed'
      })
      const effectiveWaitForDeps = waitForDeps && !allDepsDone
      const shouldQueue = !isReviewer && !effectiveWaitForDeps && runningWorkers >= maxParallel
      const fullWorkerPrompt = `${draft.prompt}\n\n${handoffSuffix}`
      const promptText = (isReviewer || effectiveWaitForDeps || shouldQueue) ? '' : fullWorkerPrompt

      const res = await this.bridge.createOrchestratedSessions({
        workspaceId,
        targetWorkspaceId: isReviewer ? workspaceId : targetWsId,
        title: draft.title,
        prompt: promptText,
        provider: draft.route?.providerId || 'dsh',
        model: draft.route?.model || null,
        reasoningEffort: draft.route?.reasoningEffort || null,
        role: isReviewer ? 'reviewer' : (draft.role || 'implementer'),
        permissionPreset: draft.permissionPreset ?? null,
        isolation: isReviewer ? 'shared' : (draft.isolation === 'worktree' ? 'worktree' : 'shared'),
        groupId: draft.groupId || null,
        upstreamEdges: isReviewer ? [] : [{ from: run.leadNodeId, mode: draft.contextMode === 'full' ? 'full' : 'brief', injectContext: false }],
        x: draft.x,
        y: draft.y,
      })
      const first = res.sessions[0]
      if (!first) throw new Error('未能创建真实会话节点')
      realNodeId = first.nodeId
      const promoted = this.store.promotePlannedNode(workspaceId, nid, realNodeId)
      if (promoted) {
        promoted.lastHandoff = null
        promoted.autoNudgeCount = 0
        if (!isReviewer) {
          this._rewireMissingDepsToNode(workspaceId, graph, run, promoted)
        }
        if (isReviewer) {
          promoted.role = 'reviewer'
          promoted.joinPolicy = 'on_all_upstream'
          promoted.orchestrationState = 'waiting_upstream'
          promoted.reviewCriteria = draft.reviewCriteria || draft.prompt
        } else if (effectiveWaitForDeps) {
          promoted.joinPolicy = 'on_all_upstream'
          promoted.orchestrationState = 'waiting_upstream'
          promoted.pendingStartPrompt = fullWorkerPrompt
        } else if (shouldQueue) {
          promoted.orchestrationState = 'queued'
          promoted.pendingStartPrompt = fullWorkerPrompt
        } else {
          promoted.orchestrationState = 'running'
          promoted.dispatchedAt = Date.now()
          promoted.pendingStartPrompt = null
        }
        if (promoted.playbookPath) {
          try { updatePlaybookStatus(promoted.playbookPath, { status: promoted.orchestrationState, nodeId: promoted.id }) } catch { /* ignore */ }
        }
      }
    }

    // Update tracker IDs from draftId -> realNodeId.
    if (isReviewer) {
      tracker.reviewerNodeIds = tracker.reviewerNodeIds.filter((id) => id !== nid)
      if (!tracker.reviewerNodeIds.includes(realNodeId)) tracker.reviewerNodeIds.push(realNodeId)
      // If every active worker is already completed, wake the newly approved reviewer right away.
      const workers = tracker.expectedWorkerIds.filter((id) => graph.nodes[id])
      const allDone = workers.length > 0 && workers.every((id) => graph.nodes[id].kind !== 'planned-node' && graph.nodes[id].orchestrationState === 'completed')
      if (allDone) {
        wakeNow = true
        await this._evaluateDownstreamLocked(workspaceId, workers[workers.length - 1], { forceWake: true })
      }
    } else {
      tracker.expectedWorkerIds = tracker.expectedWorkerIds.map((id) => (id === nid ? realNodeId : id))
      if (!tracker.expectedWorkerIds.includes(realNodeId)) tracker.expectedWorkerIds.push(realNodeId)
      // Ensure non-reviewer nodes still connected to a real reviewer have auto_wake preserved.
      const realReviewerIds = tracker.reviewerNodeIds.filter((id) => graph.nodes[id] && graph.nodes[id].kind !== 'planned-node')
      for (const revId of realReviewerIds) {
        this.store.connectEdge(workspaceId, {
          from: realNodeId,
          to: revId,
          mode: graph.nodes[revId].contextMode === 'brief' ? 'brief' : 'full',
          kind: 'delegate',
          trigger: 'auto_wake',
        })
      }
    }

    // Record `approvedNodeId` on the active plan so a subsequent "Approve all" never duplicates
    // a node that the user already approved individually.
    if (run.activePlan?.id === draft.planId) {
      if (isReviewer && run.activePlan.reviewer) {
        run.activePlan.reviewer.approvedNodeId = realNodeId
      } else if (Array.isArray(run.activePlan.workers)) {
        for (const w of run.activePlan.workers) {
          if (w.tempId === draft.tempId) w.approvedNodeId = realNodeId
        }
      }
    }

    const remainingDrafts = Object.values(graph.nodes).filter((n) => n?.kind === 'planned-node' && n.planId === draft.planId)
    if (remainingDrafts.length === 0 && run.activePlan?.id === draft.planId) {
      run.activePlan.status = 'applied'
      run.status = wakeNow ? 'reviewing' : 'executing'
    } else if (run.status === 'awaiting_approval') {
      run.status = 'executing'
    }
    run.updatedAt = Date.now()
    appendTimeline(run, {
      event: reused ? 'draft_node_reused' : 'draft_node_approved',
      nodeId: realNodeId,
      detail: `${isReviewer ? '审查节点' : '执行节点'}「${draft.title}」已批准${wakeNow ? '并立即触发审查' : '启动'}`,
    })
    this.onLedger({ kind: 'ws-draft-node-approved', workspaceId, runId: run.id, draftId: nid, realNodeId, isReviewer, reused })
    this.store.touch(workspaceId, 'draft-node-approved')
    return {
      draftId: nid,
      nodeId: realNodeId,
      isReviewer,
      reused,
      status: graph.nodes[realNodeId]?.orchestrationState ?? null,
      remainingDrafts: remainingDrafts.length,
      run,
    }
  }

  /**
   * Manual mode dispatcher (`ws_dispatch_existing`): sends tasks directly to
   * user-created downstream nodes already linked on the canvas, creating ZERO new nodes.
   */
  async dispatchExisting(workspaceId, { leadNodeId, targets = [] }) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const leadId = ensureSessionNodeId(leadNodeId)
      const leadNode = graph.nodes[leadId]
      if (!leadNode) throw new Error(`lead node "${leadId}" not found`)
      if (!Array.isArray(targets) || targets.length === 0) {
        throw new Error('targets 不能为空')
      }
      const run = this.ensureRunForLead(workspaceId, leadId, leadNode.title)
      if (!run.roundTracker) {
        run.roundTracker = { expectedWorkerIds: [], completedWorkerIds: [], blockedWorkerIds: [], reviewerNodeIds: [], triggeredTargets: [] }
      }
      const dispatched = []
      for (const item of targets) {
        const targetId = ensureSessionNodeId(item?.nodeId)
        const target = graph.nodes[targetId]
        const taskPrompt = String(item?.prompt ?? '').trim()
        if (!target || target.kind === 'planned-node' || !target.sessionId || !taskPrompt) continue
        // Ensure a visual delegate edge exists from lead -> target.
        this.store.connectEdge(workspaceId, {
          from: leadId,
          to: targetId,
          mode: 'brief',
          kind: 'delegate',
          trigger: 'manual',
        })
        await this.bridge.deliverMessage(
          target.sessionId,
          `[主决策节点 · 手动派发任务]\n${taskPrompt}\n\n完成后请先调用工具 \`ws_submit_handoff\` 提交结果，收到返回后再简短确认（避免重复输出正文）。`,
          { mode: 'wake', form: 'delegate', summary: clip(taskPrompt, 48) },
        )
        target.orchestrationState = 'running'
        target.lastHandoff = null
        if (!run.roundTracker.expectedWorkerIds.includes(targetId)) {
          run.roundTracker.expectedWorkerIds.push(targetId)
        }
        run.roundTracker.completedWorkerIds = (run.roundTracker.completedWorkerIds || []).filter((id) => id !== targetId)
        run.roundTracker.blockedWorkerIds = (run.roundTracker.blockedWorkerIds || []).filter((id) => id !== targetId)
        dispatched.push({ nodeId: targetId, sessionId: target.sessionId, title: target.alias || target.title })
      }
      if (dispatched.length === 0) {
        throw new Error('未找到可派发的有效真实会话节点，请先在画布上创建节点并连线')
      }
      // Clear stale feedback dedupe keys so the freshly dispatched workers can wake lead upon completion.
      if (Array.isArray(run.roundTracker.triggeredTargets)) {
        run.roundTracker.triggeredTargets = run.roundTracker.triggeredTargets.filter((k) => !k.endsWith(`:feedback:${leadId}`))
      }
      // Wire orange feedback edges & group frame so the loop closes automatically when all workers finish.
      this._ensureClosedLoopWiring(workspaceId, graph, run, leadId, dispatched.map((d) => d.nodeId))
      run.status = 'executing'
      run.updatedAt = Date.now()
      this.store.ackTopologyForRun(workspaceId, run.id)
      appendTimeline(run, { event: 'manual_dispatched', nodeId: leadId, detail: `已向 ${dispatched.length} 个既有节点派发任务并自动挂载回流闭环` })
      this.store.touch(workspaceId, 'manual-dispatched')
      return { run, dispatched }
    })
  }

  /**
   * Approve (optionally with user-edited workers/reviewer) and materialize a
   * PlanProposal onto the workspace canvas:
   *   - Creates real DSH sessions (or reuses `reuseNodeId` for targeted rework)
   *   - Wires Lead -> Workers (`delegate`), Workers -> Reviewer (`delegate` + `auto_wake`),
   *     and Reviewer -> Lead (`feedback` + `auto_wake` + `maxLoops`)
   *   - Groups everything into one CanvasGroup and wakes the workers.
   */
  async approvePlan(workspaceId, options = {}) {
    return this._withWorkspaceLock(workspaceId, () => this._approvePlanLocked(workspaceId, options))
  }

  async _approvePlanLocked(workspaceId, { proposalId = null, workers: editedWorkers = null, reviewer: editedReviewer = undefined } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const run = (proposalId
      ? this.store.getActiveRuns(workspaceId).find((r) => r.activePlan?.id === proposalId)
      : null) ?? this._runWithPendingPlan(workspaceId)
    if (!run?.activePlan) throw new Error('当前没有待审批的规划草案')
    if (proposalId && run.activePlan.id !== proposalId) {
      throw new Error(`规划 ID 不匹配 (${proposalId})`)
    }
    const proposal = run.activePlan
    if (proposal.status !== 'pending') {
      throw new Error(`规划草案 ${proposal.id} 当前状态为 ${proposal.status}，无法重复批准`)
    }
    const globalCfg = this.liveCfg() ?? {}
    const effectivePolicy = mergeRunRoutingPolicy(globalCfg.defaultRoutingPolicy, graph.routingPolicy, run.overrides)
    const defaultIso = run.overrides?.defaultIsolation || globalCfg.defaultIsolation || 'shared'
    if (Array.isArray(editedWorkers) && editedWorkers.length > 0) {
      proposal.workers = sanitizeWorkers(editedWorkers, workspaceId, effectivePolicy, defaultIso)
    }
    if (editedReviewer !== undefined) {
      proposal.reviewer = sanitizeReviewer(editedReviewer, effectivePolicy)
    }
    if (!Array.isArray(proposal.workers) || proposal.workers.length === 0) {
      throw new Error('规划至少需要包含 1 个执行节点')
    }

    // Lock proposal state immediately to prevent double-submit or re-entry.
    proposal.status = 'applying'
    const isAppend = proposal.mode === 'append'
    // Clear only this proposal's draft cards so approving keeps unrelated existing nodes intact.
    this.store.clearPlannedNodes(workspaceId, proposal.id)
    this.store.touch(workspaceId, 'plan-applying')

    const leadNode = graph.nodes[run.leadNodeId]
    const hasNewNodes = proposal.workers.some((w) => !(w.approvedNodeId && graph.nodes[w.approvedNodeId]) && (!w.reuseNodeId || !graph.nodes[w.reuseNodeId]))
      || Boolean(proposal.reviewer && !(proposal.reviewer.approvedNodeId && graph.nodes[proposal.reviewer.approvedNodeId]) && (!proposal.reviewer.reuseNodeId || !graph.nodes[proposal.reviewer.reuseNodeId]))
    const existingGroup = this._resolveRunGroup(graph, run, leadNode)
    let group
    if (existingGroup) {
      group = existingGroup
    } else if (hasNewNodes) {
      const parentRun = run.parentRunId ? this.store.findRunById(workspaceId, run.parentRunId) : null
      group = this.store.upsertGroup(workspaceId, {
        title: `${clip(run.goal, 22)} · ${run.parentRunId ? '子闭环' : ''}第${run.round}轮`,
        runId: run.id,
        depth: run.depth || 0,
        ...(parentRun ? { parentGroupId: parentRun.groupId || null } : {}),
      })
    } else {
      group = null
    }
    if (group) run.groupId = group.id
    if (group && leadNode && (!leadNode.groupId || run.parentRunId)) leadNode.groupId = group.id

    const leadX = leadNode?.x ?? 60
    const leadY = leadNode?.y ?? 80
    const anchorY = isAppend ? this._computeAppendAnchorY(graph, run, run.leadNodeId, leadY) : leadY
    const placedSlots = []
    const workerNodeIds = []
    const workerNodeByRef = isAppend ? this._buildExistingNodeRefMap(graph, run) : new Map()
    const created = []
    const maxParallel = Math.max(1, Math.min(8, Math.round(Number(run.overrides?.maxParallel ?? this.liveCfg()?.graphMaxParallel ?? 3) || 3)))
    const countRunningWorkers = () => Object.values(graph.nodes).filter(
      (n) => n && n.kind !== 'planned-node' && n.orchestrationState === 'running' && ALLOWED_WORKER_ROLES.has(n.role),
    ).length

    try {
      // Track refs belonging to this proposal batch so a rework worker never mistakes a
      // same-batch upstream that is also being reworked as already completed.
      const batchRefSet = new Set()
      for (const w of proposal.workers) {
        if (w.tempId) batchRefSet.add(w.tempId)
        if (w.taskId) batchRefSet.add(w.taskId)
      }
      // 1. Materialize or reuse workers (respecting `graphMaxParallel` queue, `wait_deps` & prior single-node approvals)
      for (let i = 0; i < proposal.workers.length; i += 1) {
        const w = proposal.workers[i]
        // Skip workers already approved individually so "Approve all" never spawns duplicate orphans!
        if (w.approvedNodeId && graph.nodes[w.approvedNodeId] && !graph.nodes[w.approvedNodeId].hiddenOnCanvas) {
          workerNodeIds.push(w.approvedNodeId)
          workerNodeByRef.set(w.tempId, w.approvedNodeId)
          if (w.taskId) workerNodeByRef.set(w.taskId, w.approvedNodeId)
          created.push({ nodeId: w.approvedNodeId, sessionId: graph.nodes[w.approvedNodeId].sessionId, reused: true, skippedAlreadyApproved: true })
          continue
        }
        const handoffSuffix = buildHandoffInstruction({
          taskId: w.taskId,
          playbookPath: w.playbookPath,
          handoffFilePath: w.handoffFilePath,
          provider: w.provider || 'dsh',
        })
        const fullPrompt = `${w.prompt}\n\n${handoffSuffix}`
        const waitForDeps = w.startMode === 'wait_deps' && Array.isArray(w.dependsOn) && w.dependsOn.length > 0
        // In append mode or rework rounds, only treat a dependency as already done when it is
        // NOT waiting in this same batch (or is already recorded completed in this round's tracker).
        const allDepsAlreadyDone = waitForDeps && w.dependsOn.every((depRef) => {
          const refId = workerNodeByRef.get(depRef)
          if (!refId) return false
          if (run.roundTracker?.completedWorkerIds?.includes(refId)) return true
          return isAppend && !batchRefSet.has(depRef) && graph.nodes[refId]?.orchestrationState === 'completed'
        })
        const effectiveWaitForDeps = waitForDeps && !allDepsAlreadyDone
        const shouldQueue = !effectiveWaitForDeps && countRunningWorkers() >= maxParallel

        const existingReuse = w.reuseNodeId ? graph.nodes[w.reuseNodeId] : null
        if (existingReuse && existingReuse.sessionId) {
          // Targeted rework: reuse existing session with full history & worktree intact.
          existingReuse.role = w.role || existingReuse.role || 'implementer'
          existingReuse.lastHandoff = null
          existingReuse.hiddenOnCanvas = false
          existingReuse.currentTaskId = w.taskId || existingReuse.currentTaskId || null
          existingReuse.verifyCommand = w.verifyCommand || null
          existingReuse.scopeFiles = Array.isArray(w.scopeFiles) ? [...w.scopeFiles] : []
          existingReuse.playbookPath = w.playbookPath || existingReuse.playbookPath || null
          existingReuse.handoffFilePath = w.handoffFilePath || existingReuse.handoffFilePath || null
          existingReuse.dependsOn = Array.isArray(w.dependsOn) ? [...w.dependsOn] : []
          existingReuse.startMode = w.startMode || 'immediate'
          existingReuse.autoNudgeCount = 0
          workerNodeIds.push(existingReuse.id)
          workerNodeByRef.set(w.tempId, existingReuse.id)
          if (w.taskId) workerNodeByRef.set(w.taskId, existingReuse.id)

          this.store.connectEdge(workspaceId, {
            from: run.leadNodeId,
            to: existingReuse.id,
            mode: w.contextMode === 'full' ? 'full' : 'brief',
            kind: 'delegate',
            trigger: 'manual',
          })
          const reworkPrompt = `[主决策节点 · 第 ${run.round} 轮返工指令]\n${w.prompt}\n\n${handoffSuffix}`
          if (effectiveWaitForDeps) {
            existingReuse.orchestrationState = 'waiting_upstream'
            existingReuse.joinPolicy = 'on_all_upstream'
            existingReuse.pendingStartPrompt = reworkPrompt
          } else if (shouldQueue) {
            existingReuse.orchestrationState = 'queued'
            existingReuse.pendingStartPrompt = reworkPrompt
          } else {
            existingReuse.orchestrationState = 'running'
            existingReuse.dispatchedAt = Date.now()
            existingReuse.pendingStartPrompt = null
            try {
              const deliv = await this.bridge.deliverMessage(
                existingReuse.sessionId,
                reworkPrompt,
                { mode: 'wake', form: 'delegate', summary: `第${run.round}轮返工`, verifyCausalMs: 200 },
              )
              if (deliv?.immediateError) throw new Error(deliv.immediateError)
            } catch (error) {
              const cls = classifyFailure(error)
              const fallbacks = Array.isArray(w.fallbackRoutes) ? w.fallbackRoutes : []
              let recovered = false
              if (fallbacks.length > 0 && !cls.shouldResetSession && typeof this.bridge.selectNodeModel === 'function') {
                for (const fb of fallbacks) {
                  if (!fb || (!fb.provider && !fb.model)) continue
                  try {
                    await this.bridge.selectNodeModel(workspaceId, {
                      nodeId: existingReuse.id,
                      provider: fb.provider || 'dsh',
                      model: fb.model || null,
                      reasoningEffort: fb.reasoningEffort || null,
                    })
                    const retryDeliv = await this.bridge.deliverMessage(
                      existingReuse.sessionId,
                      reworkPrompt,
                      { mode: 'wake', form: 'delegate', summary: `第${run.round}轮返工(降级)`, verifyCausalMs: 200 },
                    )
                    if (!retryDeliv?.immediateError) {
                      recovered = true
                      appendTimeline(run, { event: 'worker_fallback_route', nodeId: existingReuse.id, detail: `原路由失败 (${cls.kind})，已自动降级到 ${fb.provider || 'dsh'}/${fb.model || '默认'}` })
                      break
                    }
                  } catch { /* try next fallback */ }
                }
              }
              if (!recovered) {
                existingReuse.orchestrationState = 'blocked'
                appendTimeline(run, { event: 'worker_dispatch_failed', nodeId: existingReuse.id, detail: `派发失败 [${cls.kind}]: ${clip(cls.message, 120)}` })
                this.onLedger({ kind: 'ws-worker-dispatch-failed', workspaceId, nodeId: existingReuse.id, failureKind: cls.kind, error: clip(cls.message, 200) })
              }
            }
            if (existingReuse.playbookPath) {
              try { updatePlaybookStatus(existingReuse.playbookPath, { status: 'running', nodeId: existingReuse.id }) } catch { /* ignore */ }
            }
          }
          created.push({ nodeId: existingReuse.id, sessionId: existingReuse.sessionId, reused: true, title: existingReuse.title, queued: shouldQueue })
        } else {
          const workerPos = this._pickNonOverlappingPos(graph, leadX + 404, anchorY + i * 204, placedSlots)
          const res = await this.bridge.createOrchestratedSessions({
            workspaceId,
            targetWorkspaceId: w.targetWorkspaceId || workspaceId,
            title: w.title,
            prompt: (effectiveWaitForDeps || shouldQueue) ? '' : fullPrompt,
            provider: w.provider || 'dsh',
            model: w.model || null,
            reasoningEffort: w.reasoningEffort || null,
            role: w.role || 'implementer',
            isolation: w.isolation === 'worktree' ? 'worktree' : 'shared',
            groupId: group?.id ?? null,
            upstreamEdges: [{ from: run.leadNodeId, mode: w.contextMode === 'full' ? 'full' : 'brief', injectContext: false }],
            x: workerPos.x,
            y: workerPos.y,
          })
          const first = res.sessions[0]
          if (first) {
            const wNode = graph.nodes[first.nodeId]
            if (wNode) {
              wNode.lastHandoff = null
              wNode.hiddenOnCanvas = false
              wNode.currentTaskId = w.taskId || null
              wNode.verifyCommand = w.verifyCommand || null
              wNode.scopeFiles = Array.isArray(w.scopeFiles) ? [...w.scopeFiles] : []
              wNode.playbookPath = w.playbookPath || null
              wNode.handoffFilePath = w.handoffFilePath || null
              wNode.dependsOn = Array.isArray(w.dependsOn) ? [...w.dependsOn] : []
              wNode.startMode = w.startMode || 'immediate'
              wNode.autoNudgeCount = 0
              if (effectiveWaitForDeps) {
                wNode.orchestrationState = 'waiting_upstream'
                wNode.joinPolicy = 'on_all_upstream'
                wNode.pendingStartPrompt = fullPrompt
              } else if (shouldQueue) {
                wNode.orchestrationState = 'queued'
                wNode.pendingStartPrompt = fullPrompt
              } else {
                wNode.orchestrationState = 'running'
                wNode.dispatchedAt = Date.now()
                wNode.pendingStartPrompt = null
              }
              if (wNode.playbookPath) {
                try { updatePlaybookStatus(wNode.playbookPath, { status: wNode.orchestrationState, nodeId: wNode.id }) } catch { /* ignore */ }
              }
            }
            workerNodeIds.push(first.nodeId)
            workerNodeByRef.set(w.tempId, first.nodeId)
            if (w.taskId) workerNodeByRef.set(w.taskId, first.nodeId)
            created.push({ ...first, reused: false, queued: shouldQueue })
          }
        }
      }

      // Wire worker-to-worker DAG edges from `dependsOn`
      const hasDownstreamWorkerDep = new Set()
      for (const w of proposal.workers) {
        const toId = workerNodeByRef.get(w.tempId)
        if (!toId || !Array.isArray(w.dependsOn)) continue
        for (const depRef of w.dependsOn) {
          const fromId = workerNodeByRef.get(depRef)
          if (!fromId || fromId === toId) continue
          this.store.connectEdge(workspaceId, {
            from: fromId,
            to: toId,
            mode: 'brief',
            kind: 'delegate',
            trigger: 'auto_wake',
          })
          const toNode = graph.nodes[toId]
          if (toNode) toNode.joinPolicy = 'on_all_upstream'
          hasDownstreamWorkerDep.add(fromId)
        }
      }
      if (isAppend) {
        for (const wId of workerNodeIds) {
          const rewired = this._rewireMissingDepsToNode(workspaceId, graph, run, graph.nodes[wId])
          if (rewired.length > 0) hasDownstreamWorkerDep.add(wId)
        }
      }
      const terminalWorkerIds = workerNodeIds.filter((id) => !hasDownstreamWorkerDep.has(id))
      const sinkWorkerIds = terminalWorkerIds.length > 0 ? terminalWorkerIds : workerNodeIds

      // 2. Materialize or reuse reviewer + Fan-in edges + bounded feedback loop back to Lead
      const reviewerNodeIds = isAppend ? [...(run.roundTracker?.reviewerNodeIds || [])].filter((id) => graph.nodes[id]) : []
      const workerSet = new Set(workerNodeIds)
      if (isAppend && reviewerNodeIds.length > 0) {
        // Attach newly appended terminal workers into the existing reviewer barrier without touching A/B/C!
        for (const revId of reviewerNodeIds) {
          const revNode = graph.nodes[revId]
          for (const wId of sinkWorkerIds) {
            this.store.connectEdge(workspaceId, {
              from: wId,
              to: revId,
              mode: revNode?.contextMode === 'brief' ? 'brief' : 'full',
              kind: 'delegate',
              trigger: 'auto_wake',
            })
          }
        }
      } else if (proposal.reviewer) {
        const rev = proposal.reviewer
        let revNode = (rev.approvedNodeId && graph.nodes[rev.approvedNodeId])
          ? graph.nodes[rev.approvedNodeId]
          : (rev.reuseNodeId ? graph.nodes[rev.reuseNodeId] : null)
        if (!revNode) {
          const revPos = this._pickNonOverlappingPos(
            graph,
            leadX + 808,
            leadY + Math.max(0, (workerNodeIds.length - 1) * 96),
            placedSlots,
          )
          const revRes = await this.bridge.createOrchestratedSessions({
            workspaceId,
            targetWorkspaceId: workspaceId,
            title: rev.title || '审查节点',
            prompt: '', // Do NOT wake reviewer yet — Fan-in barrier wakes it once all workers finish!
            provider: rev.provider || 'dsh',
            model: rev.model || null,
            reasoningEffort: rev.reasoningEffort || null,
            role: 'reviewer',
            isolation: 'shared',
            groupId: group?.id ?? null,
            upstreamEdges: [],
            x: revPos.x,
            y: revPos.y,
          })
          const firstRev = revRes.sessions[0]
          if (firstRev) revNode = graph.nodes[firstRev.nodeId]
        }
        if (revNode) {
          revNode.role = 'reviewer'
          revNode.joinPolicy = 'on_all_upstream'
          revNode.orchestrationState = 'waiting_upstream'
          revNode.lastHandoff = null
          revNode.hiddenOnCanvas = false
          revNode.reviewCriteria = rev.criteria
          if (!reviewerNodeIds.includes(revNode.id)) reviewerNodeIds.push(revNode.id)

          if (!isAppend) {
            // Demote stale previous-round auto_wake edges into this reviewer so rework doesn't stall on old workers.
            for (const existingEdge of Object.values(graph.edges)) {
              if (existingEdge.to === revNode.id && existingEdge.trigger === 'auto_wake' && !workerSet.has(existingEdge.from)) {
                existingEdge.trigger = 'manual'
              }
            }
          }

          // Wire every terminal round worker -> reviewer (auto_wake on barrier completion)
          for (const wId of sinkWorkerIds) {
            this.store.connectEdge(workspaceId, {
              from: wId,
              to: revNode.id,
              mode: rev.contextMode === 'brief' ? 'brief' : 'full',
              kind: 'delegate',
              trigger: 'auto_wake',
            })
          }
          // Wire bounded feedback loop: reviewer -> lead decision node
          this.store.connectEdge(workspaceId, {
            from: revNode.id,
            to: run.leadNodeId,
            mode: 'brief',
            kind: 'feedback',
            trigger: 'auto_wake',
            maxLoops: run.maxRounds,
          })
        }
      } else {
        // No separate reviewer: terminal workers report directly back to Lead via bounded feedback edges
        const totalWorkersCount = isAppend
          ? new Set([...(run.roundTracker?.expectedWorkerIds || []), ...sinkWorkerIds]).size
          : sinkWorkerIds.length
        if (leadNode && totalWorkersCount > 1) {
          leadNode.joinPolicy = 'on_all_upstream'
        }
        if (!isAppend) {
          for (const existingEdge of Object.values(graph.edges)) {
            if (existingEdge.to === run.leadNodeId && existingEdge.kind === 'feedback' && existingEdge.trigger === 'auto_wake' && !workerSet.has(existingEdge.from)) {
              existingEdge.trigger = 'manual'
            }
          }
        }
        for (const wId of sinkWorkerIds) {
          this.store.connectEdge(workspaceId, {
            from: wId,
            to: run.leadNodeId,
            mode: 'brief',
            kind: 'feedback',
            trigger: 'auto_wake',
            maxLoops: run.maxRounds,
          })
        }
      }

      const newlyCreatedCount = created.filter((c) => !c.reused).length
        + (proposal.reviewer && !proposal.reviewer.reuseNodeId && reviewerNodeIds.length > 0 && !isAppend ? 1 : 0)
      run.autoCreatedCount = (Number(run.autoCreatedCount) || 0) + newlyCreatedCount

      proposal.status = 'applied'
      run.status = 'executing'
      if (isAppend && run.roundTracker) {
        const mergedExpected = [...(run.roundTracker.expectedWorkerIds || [])]
        for (const id of workerNodeIds) {
          if (!mergedExpected.includes(id)) mergedExpected.push(id)
        }
        run.roundTracker.expectedWorkerIds = mergedExpected
        run.roundTracker.reviewerNodeIds = reviewerNodeIds
        // Clear previous feedback/reviewer dedupe keys so the expanded batch wakes Lead/Reviewer once all finish.
        run.roundTracker.triggeredTargets = (run.roundTracker.triggeredTargets || []).filter(
          (k) => !k.endsWith(`:feedback:${run.leadNodeId}`) && !reviewerNodeIds.some((rid) => k.endsWith(`:${rid}`)),
        )
      } else {
        run.roundTracker = {
          expectedWorkerIds: workerNodeIds,
          completedWorkerIds: [],
          blockedWorkerIds: [],
          reviewerNodeIds,
          triggeredTargets: [],
        }
      }
      run.updatedAt = Date.now()
      appendTimeline(run, {
        event: isAppend ? 'plan_appended' : 'plan_applied',
        nodeId: run.leadNodeId,
        detail: isAppend
          ? `已动态增补 ${workerNodeIds.length} 个执行节点（当前共 ${run.roundTracker.expectedWorkerIds.length} 个）`
          : `已启动 ${workerNodeIds.length} 个执行节点${reviewerNodeIds.length ? '，审查节点待汇聚' : ''}`,
      })
      this.onLedger({ kind: 'ws-plan-applied', workspaceId, runId: run.id, planId: proposal.id, workers: workerNodeIds.length, reviewers: reviewerNodeIds.length })
      this.store.touch(workspaceId, 'plan-applied')

      return { proposal, run, created, workerNodeIds, reviewerNodeIds }
    } catch (error) {
      proposal.status = 'failed'
      proposal.error = clip(error?.message ?? error, 240)
      if (group && created.length === 0) {
        this.store.deleteGroup(workspaceId, group.id)
      }
      run.status = 'paused'
      run.updatedAt = Date.now()
      appendTimeline(run, { event: 'plan_failed', nodeId: run.leadNodeId, detail: proposal.error })
      this.store.touch(workspaceId, 'plan-failed')
      throw error
    }
  }

  /**
   * Explicit completion & handoff protocol called by workers / reviewers
   * (`ws_submit_handoff`), or manually triggered by the user from a
   * `pending_handoff` node card.
   */
  async submitHandoff(workspaceId, {
    nodeId,
    status = 'done',
    verdict = null,
    summary = '',
    artifacts = [],
    issues = [],
    forceWake = false,
  }) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const nid = ensureSessionNodeId(nodeId)
      const node = graph.nodes[nid]
      if (!node) throw new Error(`node "${nid}" not found`)

      // A node is judged by the run that tracks it as a worker/reviewer (a nested sub-lead
      // reports upward to its parent run); fall back to the run it leads, then the focus run.
      const run = this.store.findOwningRunForNode(workspaceId, nid)
        ?? this.store.findRunForLead(workspaceId, nid)
        ?? this.store.getActiveRun(workspaceId)
      const handoff = {
        runId: run?.id ?? null,
        round: run?.round ?? 1,
        status: ['done', 'blocked', 'needs_revision', 'waiting_input'].includes(status) ? status : 'done',
        verdict: ['approve', 'request_changes'].includes(verdict) ? verdict : null,
        summary: clip(summary, 2000),
        artifacts: Array.isArray(artifacts) ? artifacts.map((a) => clip(a, 180)).slice(0, 30) : [],
        issues: Array.isArray(issues) ? issues.slice(0, 20) : [],
        verification: null,
        submittedAt: Date.now(),
      }

      // Host-level mechanical verification gate when `verifyCommand` was declared on this worker.
      // Guarded: in `full_auto` mode (no human plan approval), only run when explicitly opted in via `autoRunVerifyCommand`.
      const verifyCmd = typeof node.verifyCommand === 'string' ? node.verifyCommand.trim() : ''
      const verifyCwd = node.worktreePath || graph.workspacePath || ''
      const runMode = run?.automationMode || graph?.automationMode || 'semi_auto'
      const verifyAllowed = runMode !== 'full_auto' || this.liveCfg()?.autoRunVerifyCommand === true
      if (handoff.status === 'done' && verifyCmd && verifyAllowed && verifyCwd && existsSync(verifyCwd)) {
        const vr = await runHostVerifyCommand(verifyCmd, verifyCwd)
        handoff.verification = vr
        if (!vr.passed) {
          handoff.status = 'needs_revision'
          handoff.issues.push({
            severity: 'blocker',
            detail: `宿主自动校验命令未通过（exit=${vr.exitCode}${vr.timedOut ? ', timeout' : ''}）：\`${verifyCmd}\`${vr.output ? `\n${vr.output.slice(0, 600)}` : ''}`,
          })
          if (run) {
            appendTimeline(run, {
              event: 'verify_command_failed',
              nodeId: nid,
              detail: `校验命令失败 (exit=${vr.exitCode}): ${clip(verifyCmd, 80)}`,
            })
          }
          this.onLedger({ kind: 'ws-verify-command-failed', workspaceId, nodeId: nid, exitCode: vr.exitCode, durationMs: vr.durationMs })
        } else {
          if (run) {
            appendTimeline(run, {
              event: 'verify_command_passed',
              nodeId: nid,
              detail: `校验命令通过 (${vr.durationMs}ms): ${clip(verifyCmd, 80)}`,
            })
          }
          this.onLedger({ kind: 'ws-verify-command-passed', workspaceId, nodeId: nid, durationMs: vr.durationMs })
        }
      }

      node.lastHandoff = handoff
      if (handoff.status === 'blocked') node.orchestrationState = 'blocked'
      else if (handoff.status === 'waiting_input') node.orchestrationState = 'waiting_upstream'
      else {
        node.orchestrationState = 'completed'
        node.lifecycle = 'settled'
      }

      // Track consecutive stagnant review rounds for unlimited-round (`maxRounds === 0`) guard.
      if (run && node.role === 'reviewer' && handoff.verdict === 'request_changes') {
        const fp = normalizeIssuesFingerprint(handoff.issues)
        if (fp && fp === run.lastReviewFingerprint) {
          run.stagnantRounds = (Number(run.stagnantRounds) || 0) + 1
        } else {
          run.stagnantRounds = 0
        }
        run.lastReviewFingerprint = fp
      } else if (run && node.role === 'reviewer' && handoff.verdict === 'approve') {
        run.stagnantRounds = 0
        run.lastReviewFingerprint = ''
      }

      // Persist handoff record & update playbook status without touching user prose.
      if (node.handoffFilePath) {
        try {
          const target = resolvePlaybookTarget({ graph, globalCfg: this.liveCfg() ?? {} })
          writeHandoffRecord({
            rootDir: target?.rootDir || null,
            handoffFilePath: node.handoffFilePath,
            taskId: node.currentTaskId || node.id,
            handoff,
          })
          // Remember our own write mtime so `onSessionTurnEnd` never re-consumes a stale file.
          if (existsSync(node.handoffFilePath)) {
            node.lastHandoffFileMtimeMs = statSync(node.handoffFilePath).mtimeMs
          }
        } catch { /* non-fatal */ }
      }
      if (node.playbookPath) {
        try {
          updatePlaybookStatus(node.playbookPath, { status: node.orchestrationState, nodeId: nid })
        } catch { /* non-fatal */ }
      }

      if (run && !['completed', 'stopped'].includes(run.status)) {
        if (!run.roundTracker) {
          run.roundTracker = { expectedWorkerIds: [], completedWorkerIds: [], blockedWorkerIds: [], reviewerNodeIds: [], triggeredTargets: [] }
        }
        const tracker = run.roundTracker
        if (tracker.expectedWorkerIds.includes(nid)) {
          if (handoff.status === 'blocked') {
            if (!tracker.blockedWorkerIds.includes(nid)) tracker.blockedWorkerIds.push(nid)
            run.status = 'paused'
            run.updatedAt = Date.now()
            appendTimeline(run, { event: 'worker_blocked', nodeId: nid, detail: handoff.summary })
            this.store.touch(workspaceId, 'handoff-blocked')
            await this._drainQueueLocked(workspaceId)
            return { handoff, run, triggered: [] }
          }
          if (handoff.status === 'waiting_input') {
            appendTimeline(run, { event: 'worker_waiting_input', nodeId: nid, detail: clip(handoff.summary || '已完成独立部分，等待上游交付后自动续跑', 120) })
            run.updatedAt = Date.now()
            this.store.touch(workspaceId, 'handoff-waiting-input')
            await this._drainQueueLocked(workspaceId)
            return { handoff, run, triggered: [] }
          }
          tracker.blockedWorkerIds = tracker.blockedWorkerIds.filter((id) => id !== nid)
          if (!tracker.completedWorkerIds.includes(nid)) tracker.completedWorkerIds.push(nid)
        }
        appendTimeline(run, {
          event: node.role === 'reviewer' ? 'review_submitted' : 'handoff_submitted',
          nodeId: nid,
          detail: `${handoff.verdict ? `[${handoff.verdict}] ` : ''}${clip(handoff.summary, 120)}`,
        })
        run.updatedAt = Date.now()
      }

      this.onLedger({ kind: 'ws-handoff-submitted', workspaceId, nodeId: nid, status: handoff.status, verdict: handoff.verdict })
      this.store.touch(workspaceId, 'handoff-submitted')

      if (handoff.status === 'blocked' || handoff.status === 'waiting_input') {
        await this._drainQueueLocked(workspaceId)
        return { handoff, run, triggered: [] }
      }

      // Free concurrency slot for queued workers before/while waking downstream targets.
      await this._drainQueueLocked(workspaceId)

      // Evaluate all outgoing auto_wake edges (both forward delegate and bounded feedback).
      const triggered = await this._evaluateDownstreamLocked(workspaceId, nid, { forceWake })
      return { handoff, run, triggered }
    })
  }

  /**
   * Evaluate downstream targets reachable from `sourceNodeId` via `auto_wake` edges.
   * Honors Fan-in Join Barrier (`on_all_upstream`), automationMode, and `maxRounds` / `maxLoops` circuit breakers.
   */
  async evaluateDownstream(workspaceId, sourceNodeId, options = {}) {
    return this._withWorkspaceLock(workspaceId, () => this._evaluateDownstreamLocked(workspaceId, sourceNodeId, options))
  }

  async _evaluateDownstreamLocked(workspaceId, sourceNodeId, { forceWake = false } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const run = this.store.findOwningRunForNode(workspaceId, sourceNodeId)
      ?? this.store.findRunForLead(workspaceId, sourceNodeId)
      ?? this.store.getActiveRun(workspaceId)
    if (run && (run.status === 'stopped' || (run.status === 'paused' && !forceWake))) {
      return []
    }

    const outgoing = Object.values(graph.edges).filter(
      (e) => e.from === sourceNodeId && (e.trigger === 'auto_wake' || forceWake),
    )
    if (outgoing.length === 0) return []

    const triggered = []
    const mode = run?.automationMode ?? graph.automationMode ?? 'semi_auto'
    const tracker = run?.roundTracker ?? null
    if (tracker && !Array.isArray(tracker.triggeredTargets)) tracker.triggeredTargets = []

    for (const edge of outgoing) {
      const target = graph.nodes[edge.to]
      if (!target || !target.sessionId || target.hiddenOnCanvas) continue

      // Deduplicate repeated handoff triggers for the same (round, edgeKind, target) within one round.
      const dedupeKey = `${run?.round ?? 0}:${edge.kind}:${target.id}`
      if (!forceWake && tracker?.triggeredTargets?.includes(dedupeKey)) {
        triggered.push({ targetNodeId: target.id, edgeId: edge.id, status: 'already_triggered' })
        continue
      }

      // 1. Bounded feedback circuit breaker (supports `maxRounds === 0` unlimited with stagnation guard)
      if (edge.kind === 'feedback') {
        const isUnlimited = run && Number(run.maxRounds) === 0
        if (isUnlimited) {
          const stagnant = Number(run.stagnantRounds) || 0
          const hitStagnant = stagnant >= MAX_STAGNANT_ROUNDS
          const hitHardCap = (Number(run.round) || 1) >= UNLIMITED_MAX_ROUNDS_HARD_CAP
          if (!forceWake && (hitStagnant || hitHardCap)) {
            run.status = 'paused'
            run.updatedAt = Date.now()
            appendTimeline(run, {
              event: 'circuit_breaker_tripped',
              nodeId: target.id,
              detail: hitStagnant
                ? `无上限模式检测到连续 ${stagnant + 1} 轮审查问题无明显收敛，已自动暂停等待人工确认`
                : `无上限模式已达安全底线 ${UNLIMITED_MAX_ROUNDS_HARD_CAP} 轮，已自动暂停等待人工确认`,
            })
            this.store.touch(workspaceId, 'circuit-breaker')
            triggered.push({ targetNodeId: target.id, edgeId: edge.id, status: 'circuit_breaker_paused' })
            continue
          }
        } else {
          const maxLoops = Number(edge.maxLoops) || (run?.maxRounds ?? DEFAULT_MAX_ROUNDS)
          const curLoops = Number(edge.loopCount) || 0
          const overRunLimit = run && run.round >= run.maxRounds
          if (!forceWake && (curLoops >= maxLoops || overRunLimit)) {
            if (run) {
              run.status = 'paused'
              run.updatedAt = Date.now()
              appendTimeline(run, {
                event: 'circuit_breaker_tripped',
                nodeId: target.id,
                detail: `已达最大自动闭环轮次 (${run.round}/${run.maxRounds})，已自动暂停等待人工确认`,
              })
              this.store.touch(workspaceId, 'circuit-breaker')
            }
            triggered.push({ targetNodeId: target.id, edgeId: edge.id, status: 'circuit_breaker_paused' })
            continue
          }
        }
      }

      // 2. Fan-in Join Barrier check (`on_all_upstream`)
      const activeRoundWorkerSet = tracker?.expectedWorkerIds?.length > 0 ? new Set(tracker.expectedWorkerIds) : null
      const incomingAuto = Object.values(graph.edges)
        .filter((e) => {
          if (e.to !== target.id || e.kind !== edge.kind) return false
          if (e.trigger !== 'auto_wake' && e.from !== sourceNodeId) return false
          if (activeRoundWorkerSet && (tracker.reviewerNodeIds?.includes(target.id) || (edge.kind === 'feedback' && target.id === run?.leadNodeId && activeRoundWorkerSet.has(sourceNodeId)))) {
            return activeRoundWorkerSet.has(e.from)
          }
          return true
        })
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

      const isLeadFeedbackFanIn = edge.kind === 'feedback' && target.id === run?.leadNodeId && target.joinPolicy !== 'manual'
      const useBarrier = target.joinPolicy === 'on_all_upstream' || target.role === 'reviewer' || isLeadFeedbackFanIn
      if (!forceWake && useBarrier && incomingAuto.length > 1) {
        const pendingUpstreams = incomingAuto.filter((inEdge) => {
          const up = graph.nodes[inEdge.from]
          return up && !up.hiddenOnCanvas && up.orchestrationState !== 'completed'
        })
        if (pendingUpstreams.length > 0) {
          target.orchestrationState = 'waiting_upstream'
          this.store.touch(workspaceId, 'barrier-waiting')
          triggered.push({
            targetNodeId: target.id,
            edgeId: edge.id,
            status: 'waiting_upstream',
            done: incomingAuto.length - pendingUpstreams.length,
            total: incomingAuto.length,
          })
          continue
        }
      }

      // Claim target before awaiting surface reads / delivery so retries cannot double-wake.
      if (tracker && !tracker.triggeredTargets.includes(dedupeKey)) {
        tracker.triggeredTargets.push(dedupeKey)
      }

      // 3. Aggregate all upstream handoffs + compiled edge contexts into one clean prompt
      const sections = []
      const edgesToBundle = useBarrier && incomingAuto.length > 1 ? incomingAuto : [edge]
      for (const inEdge of edgesToBundle) {
        const upNode = graph.nodes[inEdge.from]
        const upSid = sessionIdFromNodeId(inEdge.from)
        if (!upNode || !upSid) continue
        const ho = upNode.lastHandoff
        const header = `### 上游节点：${upNode.alias || upNode.title}（角色：${upNode.role || 'general'}）`
        const parts = [header]
        if (ho) {
          if (ho.verdict) parts.push(`- **审查裁决**：\`${ho.verdict}\``)
          if (ho.summary) parts.push(`- **交接摘要**：${ho.summary}`)
          if (ho.artifacts?.length) parts.push(`- **涉及产物/文件**：${ho.artifacts.join(', ')}`)
          if (ho.issues?.length) {
            parts.push(`- **发现问题**：\n${ho.issues.map((it, idx) => `  ${idx + 1}. [${it.severity || 'warn'}]${it.targetNodeId ? ` (${it.targetNodeId})` : ''} ${it.detail || JSON.stringify(it)}`).join('\n')}`)
          }
        }
        const { events } = await this.catalog.readSurfaceEvents(upSid)
        const compiled = compileEdgeContext({
          edge: inEdge,
          events,
          meta: {
            sessionId: upSid,
            title: upNode.alias || upNode.title || upSid,
            workspaceTitle: upNode.sourceWorkspaceTitle || '',
          },
          cfg: this.liveCfg(),
        })
        parts.push(compiled.text)
        sections.push(parts.join('\n'))
        this.store.recordEdgeSync(workspaceId, inEdge.from, inEdge.to, {
          sourceUpdatedAt: upNode.updatedAt || Date.now(),
          hash: compiled.hash,
          bytes: compiled.bytes,
          mode: compiled.mode,
        })
      }

      const hasApproveVerdict = edgesToBundle.some((inEdge) => graph.nodes[inEdge.from]?.lastHandoff?.verdict === 'approve')
      const reworkHint = mode === 'manual'
        ? '如需局部返工请调用 `ws_dispatch_existing` 将返工指令派发给画布上的既有执行节点'
        : '如需局部返工请调用 `ws_propose_plan`（可填 `reuseNodeId` 复用原执行节点继续修改）'
      const instruction = edge.kind === 'feedback'
        ? (hasApproveVerdict
          ? `[闭环回流 · 审查已通过 (approve) · 第 ${(run?.round ?? 1)} 轮验收]\n以上审查节点已给出 \`approve\` 通过裁决。若你确认没有遗留风险，请立即调用 \`ws_finish_run({ summary: "..." })\` 正式结案，并在回复中向用户清晰汇报最终完成结果与关键产物；若仍有补充要求，${reworkHint}。`
          : `[闭环回流 · 第 ${(run?.round ?? 1) + 1} 轮决策]\n以上为下游审查/执行节点的回流报告。请评估是否满足最终目标：若全部通过请总结交付并调用 \`ws_finish_run\`；${reworkHint}。`)
        : target.role === 'reviewer'
          ? `[并行执行汇聚完成（共 ${edgesToBundle.length} 个上游节点）· 请开始审查]\n验收标准：${target.reviewCriteria || '检查所有上游产出的正确性与完整性。'}\n\n审查完成后请务必调用工具 \`ws_submit_handoff\`，明确给出 \`verdict\`（"approve" 或 "request_changes"）与问题清单。`
          : `[上游委派完成 · 请继续执行]\n${target.pendingStartPrompt ? `${target.pendingStartPrompt}\n\n` : ''}请基于以上上游交接结果继续完成你的任务，完成后按约定提交交接。`

      const resumeNote = edge.kind === 'feedback' && run?.pendingResumeNote
        ? `\n\n[用户恢复本轮时的补充指令]\n${run.pendingResumeNote}`
        : ''
      if (resumeNote && run) run.pendingResumeNote = null

      const payload = `${sections.join('\n\n')}\n\n${instruction}${resumeNote}`
      // In an active closed-loop run, feedback/reviewer edges explicitly configured as `auto_wake`
      // should wake the target even in manual mode (manual mode only disables auto-creating new nodes).
      const activeLoopAutoWake = Boolean(run && !['completed', 'stopped', 'paused'].includes(run.status) && edge.trigger === 'auto_wake' && (edge.kind === 'feedback' || target.role === 'reviewer'))
      const shouldWake = forceWake || mode !== 'manual' || activeLoopAutoWake

      try {
        await this.bridge.deliverMessage(target.sessionId, payload, {
          mode: shouldWake ? 'wake' : 'inject',
          form: edge.kind === 'feedback' ? 'feedback' : 'delegate',
          summary: edge.kind === 'feedback' ? '闭环回流报告' : '上游汇聚交接',
        })
        if (target.pendingStartPrompt) target.pendingStartPrompt = null
        if (shouldWake) target.dispatchedAt = Date.now()
      } catch (error) {
        // Release dedupe token if delivery failed so user can retry.
        if (tracker) tracker.triggeredTargets = tracker.triggeredTargets.filter((k) => k !== dedupeKey)
        throw error
      }

      if (edge.kind === 'feedback') {
        const curLoops = Number(edge.loopCount) || 0
        const isUnlimited = run && Number(run.maxRounds) === 0
        const maxLoops = isUnlimited ? 0 : (Number(edge.maxLoops) || (run?.maxRounds ?? DEFAULT_MAX_ROUNDS))
        if (isUnlimited || !forceWake || curLoops < maxLoops) {
          edge.loopCount = curLoops + 1
        }
        if (run) {
          if (isUnlimited || !forceWake || run.round < run.maxRounds) {
            run.round += 1
          }
          run.status = 'deciding'
        }
      } else if (run && target.role === 'reviewer') {
        run.status = 'reviewing'
      }

      target.orchestrationState = shouldWake ? 'running' : 'pending_handoff'
      if (run) {
        appendTimeline(run, {
          event: edge.kind === 'feedback' ? 'feedback_woke_lead' : 'downstream_woke',
          nodeId: target.id,
          detail: shouldWake ? `已自动唤醒（合并 ${edgesToBundle.length} 个上游）` : '已静默预装上下文，待手动唤醒',
        })
        run.updatedAt = Date.now()
      }
      this.onLedger({ kind: 'ws-downstream-triggered', workspaceId, targetNodeId: target.id, edgeKind: edge.kind, woke: shouldWake })
      this.store.touch(workspaceId, 'downstream-triggered')
      triggered.push({ targetNodeId: target.id, edgeId: edge.id, status: shouldWake ? 'woke' : 'injected' })
    }

    return triggered
  }

  /** Wake queued workers while below `graphMaxParallel`. */
  async _drainQueueLocked(workspaceId) {
    const graph = this.store.getOrCreate(workspaceId)
    const liveRuns = this.store.getActiveRuns(workspaceId)
    if (liveRuns.length > 0 && liveRuns.every((r) => ['completed', 'stopped', 'paused'].includes(r.status))) return []
    if (liveRuns.length === 0) {
      const last = this.store.getActiveRun(workspaceId)
      if (last && ['completed', 'stopped', 'paused'].includes(last.status)) return []
    }
    const defaultMaxParallel = Math.max(1, Math.min(8, Math.round(Number(this.liveCfg()?.graphMaxParallel ?? 3) || 3)))
    const countRunning = () => Object.values(graph.nodes).filter(
      (n) => n && n.kind !== 'planned-node' && n.orchestrationState === 'running' && ALLOWED_WORKER_ROLES.has(n.role),
    ).length
    const dequeued = []
    const queuedNodes = Object.values(graph.nodes).filter(
      (n) => n && n.kind !== 'planned-node' && n.orchestrationState === 'queued' && n.sessionId,
    )
    for (const qNode of queuedNodes) {
      const owningRun = this.store.findOwningRunForNode(workspaceId, qNode.id) ?? this.store.getActiveRun(workspaceId)
      const maxParallel = Math.max(1, Math.min(8, Math.round(Number(owningRun?.overrides?.maxParallel ?? defaultMaxParallel) || defaultMaxParallel)))
      if (countRunning() >= maxParallel) break
      const prompt = qNode.pendingStartPrompt || buildHandoffInstruction({
        taskId: qNode.currentTaskId,
        playbookPath: qNode.playbookPath,
        handoffFilePath: qNode.handoffFilePath,
        provider: qNode.route?.providerId || 'dsh',
      })
      qNode.orchestrationState = 'running'
      qNode.dispatchedAt = Date.now()
      qNode.pendingStartPrompt = null
      qNode.autoNudgeCount = 0
      try {
        await this.bridge.deliverMessage(qNode.sessionId, prompt, {
          mode: 'wake',
          form: 'delegate',
          summary: `出队启动 ${qNode.currentTaskId || qNode.title}`,
        })
        if (qNode.playbookPath) {
          try { updatePlaybookStatus(qNode.playbookPath, { status: 'running', nodeId: qNode.id }) } catch { /* ignore */ }
        }
        const run = this.store.findOwningRunForNode(workspaceId, qNode.id) ?? this.store.getActiveRun(workspaceId)
        if (run) {
          appendTimeline(run, { event: 'worker_dequeued', nodeId: qNode.id, detail: `并发槽位空出，已自动启动「${qNode.title}」` })
        }
        dequeued.push(qNode.id)
      } catch (error) {
        qNode.orchestrationState = 'queued'
        qNode.pendingStartPrompt = prompt
        this.onLedger({ kind: 'ws-dequeue-failed', workspaceId, nodeId: qNode.id, error: String(error?.message ?? error).slice(0, 200) })
      }
    }
    if (dequeued.length > 0) this.store.touch(workspaceId, 'workers-dequeued')
    return dequeued
  }

  /**
   * Called by the Lead Decision node (`ws_finish_run`) when the closed loop converges.
   */
  finishRun(workspaceId, { summary = '', leadNodeId = null, runId = null } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const leadKey = leadNodeId ? ensureSessionNodeId(leadNodeId) : null
    const run = (runId ? this.store.findRunById(workspaceId, runId) : null)
      ?? (leadKey ? this.store.findRunForLead(workspaceId, leadKey) : null)
      ?? (leadKey ? null : this.store.getActiveRun(workspaceId))
    if (!run) return null
    run.status = 'completed'
    run.finalSummary = clip(summary, 2000)
    run.updatedAt = Date.now()
    this.store.ackTopologyForRun(workspaceId, run.id)
    const lead = graph.nodes[leadNodeId || run.leadNodeId]
    if (lead) lead.orchestrationState = 'completed'
    appendTimeline(run, { event: 'run_completed', nodeId: run.leadNodeId, detail: clip(summary || '主决策节点已收敛结案', 160) })
    const cfg = this.liveCfg() ?? {}
    if (cfg.projectMemoryEnabled !== false && graph.workspacePath && summary) {
      try {
        const target = resolvePlaybookTarget({ graph, globalCfg: cfg })
        promoteToProjectMemory({
          workspacePath: graph.workspacePath,
          projectTitle: graph.title || workspaceId,
          playbookRootDir: target?.rootDir || null,
          summary,
          source: `闭环结案 ${run.id}`,
        })
      } catch { /* non-fatal */ }
    }
    this.store.touch(workspaceId, 'run-completed')
    this._afterRunClosed(workspaceId, run, { completed: true, summary: clip(summary, 600) })
    return run
  }

  /**
   * Safety net hooked into DSH turn end events (`agent/turn-stopping` / idle):
   *   1. Dual-track external CLI handoff: check `node.handoffFilePath` JSON first;
   *   2. Check fenced ```ws-handoff``` block in the last assistant reply;
   *   3. Auto-nudge up to `liveCfg().autoNudgeLimit` times (default 1) when enabled;
   *   4. Otherwise mark `pending_handoff` for one-click user confirmation on the canvas.
   *   Also recognizes fenced ```ws-plan``` blocks from an external Lead Decision node.
   */
  onSessionTurnEnd(sessionId, options = {}) {
    if (options.signal?.aborted === true) return null
    const ctxInfo = this.store.findSessionNodeContext(sessionId)
    if (!ctxInfo) return null
    const { workspaceId, node, activeRun, leadRun, owningRun } = ctxInfo
    const targetRun = owningRun ?? leadRun ?? activeRun
    if (!targetRun || ['completed', 'stopped', 'paused'].includes(targetRun.status)) return null

    const lastAssistantText = typeof options.lastAssistantText === 'string' ? options.lastAssistantText : ''

    // External Lead Decision node submitting a plan via fenced ```ws-plan``` block
    if (node.role === 'decision' && lastAssistantText) {
      const planPayload = extractFenceJson(lastAssistantText, 'ws-plan')
      if (planPayload && planPayload.mode === 'rebalance') {
        void this.rebalanceWorkers(workspaceId, {
          leadNodeId: node.id,
          keepNodeIds: planPayload.keepNodeIds ?? null,
          detachNodeIds: planPayload.detachNodeIds ?? [],
          rationale: planPayload.rationale || '',
        }).catch((error) => {
          this.onLedger({ kind: 'ws-fence-rebalance-failed', workspaceId, nodeId: node.id, error: String(error?.message ?? error).slice(0, 200) })
        })
        return { workspaceId, nodeId: node.id, status: 'workers_rebalanced_from_fence' }
      }
      if (planPayload && Array.isArray(planPayload.workers) && planPayload.workers.length > 0) {
        void this.proposePlan(workspaceId, {
          proposedByNodeId: node.id,
          rationale: planPayload.rationale || '',
          workers: planPayload.workers,
          reviewer: planPayload.reviewer ?? null,
          mode: planPayload.mode === 'append' ? 'append' : 'replace',
        }).catch((error) => {
          this.onLedger({ kind: 'ws-fence-plan-failed', workspaceId, nodeId: node.id, error: String(error?.message ?? error).slice(0, 200) })
        })
        return { workspaceId, nodeId: node.id, status: 'plan_proposed_from_fence' }
      }
    }

    if (node.orchestrationState === 'running' && (ALLOWED_WORKER_ROLES.has(node.role) || node.role === 'reviewer')) {
      // Tier 1: check handoff JSON file written by external CLI (Codex / ACP)
      if (node.handoffFilePath && existsSync(node.handoffFilePath)) {
        try {
          const st = statSync(node.handoffFilePath)
          const prevMtime = Number(node.lastHandoffFileMtimeMs) || 0
          const minMtime = (Number(node.dispatchedAt) || 0) - 2000
          const isNewerFile = st.mtimeMs > prevMtime && st.mtimeMs >= minMtime
          if (isNewerFile) {
            const parsed = JSON.parse(readFileSync(node.handoffFilePath, 'utf8'))
            if (parsed && typeof parsed === 'object' && (parsed.summary || parsed.status)) {
              node.lastHandoffFileMtimeMs = st.mtimeMs
              void this.submitHandoff(workspaceId, {
                nodeId: node.id,
                status: parsed.status || 'done',
                verdict: parsed.verdict ?? null,
                summary: String(parsed.summary || '通过交接文件自动提交'),
                artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
                issues: Array.isArray(parsed.issues) ? parsed.issues : [],
              }).catch((error) => {
                this.onLedger({ kind: 'ws-handoff-file-failed', workspaceId, nodeId: node.id, error: String(error?.message ?? error).slice(0, 200) })
              })
              return { workspaceId, nodeId: node.id, status: 'handoff_from_file' }
            }
          }
        } catch { /* ignore unreadable/partial JSON */ }
      }

      // Tier 2: check fenced ```ws-handoff``` block in assistant reply
      if (lastAssistantText) {
        const parsed = extractFenceJson(lastAssistantText, 'ws-handoff')
        if (parsed && (parsed.summary || parsed.status)) {
          void this.submitHandoff(workspaceId, {
            nodeId: node.id,
            status: parsed.status || 'done',
            verdict: parsed.verdict ?? null,
            summary: String(parsed.summary || '通过回复代码块自动提交'),
            artifacts: Array.isArray(parsed.artifacts) ? parsed.artifacts : [],
            issues: Array.isArray(parsed.issues) ? parsed.issues : [],
          }).catch((error) => {
            this.onLedger({ kind: 'ws-handoff-fence-failed', workspaceId, nodeId: node.id, error: String(error?.message ?? error).slice(0, 200) })
          })
          return { workspaceId, nodeId: node.id, status: 'handoff_from_fence' }
        }
      }

      // Tier 3: bounded Auto-nudge (per-turn budget, native in-turn `agent.steer` preferred)
      const rawNudge = targetRun?.overrides?.autoNudgeLimit ?? this.liveCfg()?.autoNudgeLimit ?? 1
      const nudgeLimit = Math.max(0, Math.min(2, Math.round(Number(rawNudge))))
      const turnKey = `${node.id}:${options.turn ?? node.dispatchedAt ?? 'current'}`
      const nudgeCount = Number(this._nudgesByTurn.get(turnKey) ?? 0)
      if (options.enableAutoNudge === true && nudgeCount < nudgeLimit && node.sessionId) {
        const nextCount = nudgeCount + 1
        this._nudgesByTurn.set(turnKey, nextCount)
        if (this._nudgesByTurn.size > 500) {
          const oldest = this._nudgesByTurn.keys().next().value
          if (oldest !== undefined) this._nudgesByTurn.delete(oldest)
        }
        node.autoNudgeCount = nextCount
        const reminder = buildHandoffInstruction({
          taskId: node.currentTaskId,
          playbookPath: node.playbookPath,
          handoffFilePath: node.handoffFilePath,
          provider: node.route?.providerId || 'dsh',
        })
        const nudgeText = `[系统轻提醒] 你上一轮已结束但尚未提交结构化交接。\n${reminder}`
        appendTimeline(targetRun, {
          event: 'auto_nudge_sent',
          nodeId: node.id,
          detail: `回合结束未检测到交接，已自动提醒第 ${nextCount}/${nudgeLimit} 次`,
        })
        this.store.touch(workspaceId, 'auto-nudge')
        if (typeof options.steer === 'function') {
          void Promise.resolve(options.steer(nudgeText)).catch((error) => {
            this.onLedger({ kind: 'ws-auto-nudge-failed', workspaceId, nodeId: node.id, via: 'steer', error: String(error?.message ?? error).slice(0, 200) })
          })
        } else {
          void this.bridge.deliverMessage(
            node.sessionId,
            nudgeText,
            { mode: 'wake', form: 'delegate', summary: '交接轻提醒' },
          ).catch((error) => {
            this.onLedger({ kind: 'ws-auto-nudge-failed', workspaceId, nodeId: node.id, via: 'deliver', error: String(error?.message ?? error).slice(0, 200) })
          })
        }
        return { workspaceId, nodeId: node.id, status: 'auto_nudged', count: nextCount }
      }

      node.orchestrationState = 'pending_handoff'
      appendTimeline(targetRun, {
        event: 'pending_handoff',
        nodeId: node.id,
        detail: '回合已结束但尚未提交交接信号，可在画布确认放行',
      })
      this.store.touch(workspaceId, 'pending-handoff')
      return { workspaceId, nodeId: node.id, status: 'pending_handoff' }
    }
    return null
  }

  /**
   * Watchdog sweep for one workspace:
   *  1) Promotes silently stalled `running` workers past `stallMs` to `pending_handoff`
   *     so a dead CLI never leaves a Fan-in barrier wedged forever;
   *  2) Auto-pauses zombie active runs untouched for > `staleRunMs` (default 6h).
   */
  reconcileStaleState(workspaceId, { now = Date.now(), stallMs = null, staleRunMs = 6 * 60 * 60 * 1000 } = {}) {
    const graph = this.store.graphs?.get(workspaceId)
    if (!graph) return { stalledNodes: [], pausedRuns: [] }
    const effectiveStallMs = Number.isFinite(stallMs) && stallMs > 0
      ? stallMs
      : Math.max(5 * 60_000, Number(this.liveCfg()?.turnTimeoutMs) || 10 * 60_000)

    const stalledNodes = []
    const pausedRuns = []
    const activeRuns = this.store.getActiveRuns(workspaceId)
    let dirty = false

    for (const run of activeRuns) {
      if (['completed', 'stopped', 'paused'].includes(run.status)) continue
      const lastTouch = Number(run.updatedAt || run.startedAt) || 0
      if (lastTouch > 0 && now - lastTouch > staleRunMs) {
        run.status = 'paused'
        run.staleSince = now
        run.updatedAt = now
        appendTimeline(run, {
          event: 'run_stale_paused',
          detail: `超过 ${Math.round(staleRunMs / 3600000)} 小时无进展，已自动降级为暂停`,
        })
        pausedRuns.push(run.id)
        dirty = true
        continue
      }

      const trackedIds = [
        ...(run.roundTracker?.expectedWorkerIds ?? []),
        ...(run.roundTracker?.reviewerNodeIds ?? []),
      ]
      for (const nid of trackedIds) {
        const node = graph.nodes[nid]
        if (!node || node.orchestrationState !== 'running') continue
        const dispatchedAt = Number(node.dispatchedAt) || 0
        if (dispatchedAt > 0 && now - dispatchedAt > effectiveStallMs) {
          node.orchestrationState = 'pending_handoff'
          appendTimeline(run, {
            event: 'worker_stalled',
            nodeId: nid,
            detail: `执行超过 ${Math.round(effectiveStallMs / 60000)} 分钟未收到交接，看门狗已转为待确认状态`,
          })
          stalledNodes.push(nid)
          dirty = true
        }
      }
    }

    if (dirty) {
      this.onLedger({ kind: 'ws-stale-reconciled', workspaceId, stalledNodes, pausedRuns })
      this.store.touch(workspaceId, 'stale-reconcile')
    }

    // Replay any durable pending child->parent handoffs left behind by a crash/restart.
    const replayedChildren = []
    for (const run of Object.values(graph.runs ?? {})) {
      const pending = run?.pendingParentHandoff
      if (!pending || !pending.nodeId || !pending.parentRunId) continue
      const replayKey = `${workspaceId}:${run.id}`
      if (this._replayingParentHandoffs.has(replayKey)) continue
      const parent = this.store.findRunById(workspaceId, pending.parentRunId)
      if (!parent || ['completed', 'stopped'].includes(parent.status)) {
        delete run.pendingParentHandoff
        continue
      }
      this._replayingParentHandoffs.add(replayKey)
      replayedChildren.push(run.id)
      void this.submitHandoff(workspaceId, {
        nodeId: pending.nodeId,
        status: 'done',
        summary: pending.summary || `子闭环 ${run.id} 已收敛结案`,
      }).then(() => {
        delete run.pendingParentHandoff
        this.store.touch(workspaceId, 'child-handoff-replayed')
      }).catch((error) => {
        this.onLedger({ kind: 'ws-child-handoff-replay-failed', workspaceId, runId: run.id, error: String(error?.message ?? error).slice(0, 200) })
      }).finally(() => {
        this._replayingParentHandoffs.delete(replayKey)
      })
    }

    return { stalledNodes, pausedRuns, replayedChildren }
  }

  /** Surgically stop one running worker/reviewer node without disturbing sibling branches. */
  async stopWorkerNode(workspaceId, nodeId) {
    return this._withWorkspaceLock(workspaceId, async () => {
      const graph = this.store.getOrCreate(workspaceId)
      const nid = ensureSessionNodeId(nodeId)
      const node = graph.nodes[nid]
      if (!node) throw new Error(`node "${nid}" not found`)
      let stopRes = { sessionId: node.sessionId || null, stopped: false }
      if (node.sessionId && typeof this.bridge?.stopSessionNode === 'function') {
        stopRes = await this.bridge.stopSessionNode(node.sessionId)
      }
      node.orchestrationState = 'blocked'
      const run = this.store.findOwningRunForNode(workspaceId, nid) ?? this.store.getActiveRun(workspaceId)
      if (run && !['completed', 'stopped'].includes(run.status)) {
        if (run.roundTracker && !run.roundTracker.blockedWorkerIds.includes(nid)) {
          run.roundTracker.blockedWorkerIds.push(nid)
        }
        appendTimeline(run, {
          event: 'worker_stopped_manually',
          nodeId: nid,
          detail: '用户手动中止该节点（同轮其他并行节点不受影响）',
        })
      }
      this.store.touch(workspaceId, 'worker-stopped')
      await this._drainQueueLocked(workspaceId)
      return { nodeId: nid, ...stopRes }
    })
  }

  /** Sweep all hydrated workspaces for stalled nodes, zombie runs & pending child handoffs. */
  reconcileAllStale(options = {}) {
    this.store.ensureHydrated?.()
    const out = []
    for (const wsId of this.store.graphs?.keys?.() ?? []) {
      const res = this.reconcileStaleState(wsId, options)
      if (res.stalledNodes.length > 0 || res.pausedRuns.length > 0 || (res.replayedChildren?.length ?? 0) > 0) {
        out.push({ workspaceId: wsId, ...res })
      }
    }
    return out
  }

  /** Classify a dispatch/runtime failure using the shared classifier. */
  classifyDispatchError(error) {
    return classifyFailure(error)
  }
}
