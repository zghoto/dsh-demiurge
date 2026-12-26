// Schema v2 atomic per-workspace graph store.
//
// Persists one JSON document per DSH workspace under:
//   `$DSH_HOME/demiurge/workspace-graphs/<safeWorkspaceId>.json`
//
// Never writes custom events into DSH's native session logs. Canvas coordinates
// are purely visual; edge `order` governs deterministic prompt compilation order.

import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { copyFile, mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { atomicWriteFileSync } from '../shared/fs-utils.mjs'
import { clip, isObject, safeGraphFileName } from './utils.mjs'

export const WS_GRAPH_SCHEMA_VERSION = 2
const DEBOUNCE_MS = 600
const MAX_HISTORY_RUNS = 20
const DEFAULT_NODE_W = 248
const DEFAULT_NODE_H = 128
const GRID_GAP_X = 300
const GRID_GAP_Y = 176
const GRID_COLS = 3

/** Stable nodeId for a real DSH session on any canvas. */
export function sessionNodeId(sessionId) {
  return `sess:${String(sessionId ?? '').trim()}`
}

/** Extract the raw DSH sessionId from a `sess:...` nodeId, or null. */
export function sessionIdFromNodeId(nodeId) {
  const raw = String(nodeId ?? '')
  return raw.startsWith('sess:') ? raw.slice(5) : null
}

/** Stable edgeId for a directed pair `(from, to)`. */
export function edgeIdOf(from, to) {
  return `${String(from).trim()}->${String(to).trim()}`
}

/** Return true if adding a forward edge `from -> to` would introduce a cycle.
 *  Bounded `feedback` edges are intentionally excluded from DAG acyclicity checks. */
export function wouldCreateEdgeCycle(edges = {}, from, to) {
  if (!from || !to) return false
  if (from === to) return true
  const adj = new Map()
  for (const edge of Object.values(edges)) {
    if (!edge?.from || !edge?.to || edge.kind === 'feedback') continue
    if (!adj.has(edge.from)) adj.set(edge.from, [])
    adj.get(edge.from).push(edge.to)
  }
  const stack = [to]
  const seen = new Set()
  while (stack.length > 0) {
    const cur = stack.pop()
    if (cur === from) return true
    if (seen.has(cur)) continue
    seen.add(cur)
    for (const next of adj.get(cur) ?? []) stack.push(next)
  }
  return false
}

export const ROUTING_ROLES = ['decision', 'architect', 'implementer', 'researcher', 'tester', 'reviewer', 'general']
const WORKER_FALLBACK_ROLES = new Set(['implementer', 'researcher', 'tester'])

function normalizeRouteChoice(entry) {
  if (!entry || typeof entry !== 'object') return { provider: 'dsh', model: null, reasoningEffort: null }
  const provider = typeof entry.provider === 'string' && entry.provider.trim() ? entry.provider.trim() : 'dsh'
  const model = typeof entry.model === 'string' && entry.model.trim() ? entry.model.trim() : null
  const reasoningEffort = typeof entry.reasoningEffort === 'string' && entry.reasoningEffort.trim()
    ? entry.reasoningEffort.trim()
    : null
  return { provider, model, reasoningEffort }
}

function isCustomRouteChoice(entry) {
  if (!entry || typeof entry !== 'object') return false
  const p = typeof entry.provider === 'string' && entry.provider.trim() ? entry.provider.trim() : 'dsh'
  const m = typeof entry.model === 'string' && entry.model.trim() ? entry.model.trim() : ''
  const r = typeof entry.reasoningEffort === 'string' && entry.reasoningEffort.trim() ? entry.reasoningEffort.trim() : ''
  return p !== 'dsh' || m.length > 0 || r.length > 0
}

/** Pick the effective route choice for a concrete canvas role, falling back to `worker` for execution roles. */
export function resolveRoleRoute(policy, role) {
  if (!policy || typeof policy !== 'object') return { provider: 'dsh', model: null, reasoningEffort: null }
  const direct = normalizeRouteChoice(policy[role])
  if (isCustomRouteChoice(direct)) return direct
  if (WORKER_FALLBACK_ROLES.has(role) && policy.worker) {
    const fallback = normalizeRouteChoice(policy.worker)
    if (isCustomRouteChoice(fallback)) return fallback
  }
  return direct
}

/** Merge global default routing policy with workspace-level overrides (explicit project override wins per role). */
export function mergeRoutingPolicies(globalPolicy, projectPolicy) {
  const g = normalizeRoutingPolicy(globalPolicy)
  const p = normalizeRoutingPolicy(projectPolicy)
  const merged = {
    maxAutoNodes: p.maxAutoNodes ?? g.maxAutoNodes ?? 5,
    reviewPolicy: p.reviewPolicyExplicit ? p.reviewPolicy : (g.reviewPolicy || p.reviewPolicy || 'lead_direct'),
    reviewPolicyExplicit: Boolean(p.reviewPolicyExplicit || g.reviewPolicyExplicit),
    autoReviewScaleThreshold: p.reviewPolicyExplicit ? p.autoReviewScaleThreshold : (g.autoReviewScaleThreshold ?? p.autoReviewScaleThreshold ?? 3),
    worker: isCustomRouteChoice(p.worker) ? p.worker : g.worker,
  }
  for (const role of ROUTING_ROLES) {
    const pSlot = p[role]
    if (isCustomRouteChoice(pSlot)) {
      merged[role] = pSlot
    } else if (WORKER_FALLBACK_ROLES.has(role) && isCustomRouteChoice(p.worker)) {
      merged[role] = p.worker
    } else if (isCustomRouteChoice(g[role])) {
      merged[role] = g[role]
    } else if (WORKER_FALLBACK_ROLES.has(role) && isCustomRouteChoice(g.worker)) {
      merged[role] = g.worker
    } else {
      merged[role] = normalizeRouteChoice()
    }
  }
  return merged
}

export const REVIEW_POLICIES = ['lead_direct', 'auto_by_scale', 'always_reviewer']
export const PLAYBOOK_MODES = ['inherit', 'workspace', 'custom', 'obsidian']

export function normalizeRoutingPolicy(policy) {
  const src = policy && typeof policy === 'object' ? policy : {}
  const maxRaw = Number(src.maxAutoNodes)
  const thresholdRaw = Number(src.autoReviewScaleThreshold)
  const explicit = REVIEW_POLICIES.includes(src.reviewPolicy) && src.reviewPolicyExplicit !== false
  const reviewPolicy = REVIEW_POLICIES.includes(src.reviewPolicy) ? src.reviewPolicy : 'lead_direct'
  const worker = normalizeRouteChoice(src.worker)
  return {
    decision: normalizeRouteChoice(src.decision),
    architect: normalizeRouteChoice(src.architect),
    implementer: normalizeRouteChoice(src.implementer),
    researcher: normalizeRouteChoice(src.researcher),
    tester: normalizeRouteChoice(src.tester),
    reviewer: normalizeRouteChoice(src.reviewer),
    general: normalizeRouteChoice(src.general),
    worker,
    maxAutoNodes: Number.isFinite(maxRaw) && maxRaw >= 1 ? Math.max(1, Math.min(12, Math.round(maxRaw))) : 5,
    reviewPolicy,
    reviewPolicyExplicit: explicit || Boolean(src.reviewPolicyExplicit),
    autoReviewScaleThreshold: Number.isFinite(thresholdRaw)
      ? Math.max(2, Math.min(8, Math.round(thresholdRaw)))
      : 3,
  }
}

export function normalizePlaybookConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {}
  const mode = PLAYBOOK_MODES.includes(src.mode) ? src.mode : 'inherit'
  const cleanStr = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  return {
    mode,
    customDir: cleanStr(src.customDir),
    obsidianVaultPath: cleanStr(src.obsidianVaultPath),
    obsidianSubdir: cleanStr(src.obsidianSubdir) || 'Demiurge',
    obsidianCompatFormat: typeof src.obsidianCompatFormat === 'boolean' ? src.obsidianCompatFormat : null,
  }
}

export function plannedNodeId(planId, tempId) {
  return `plan:${String(planId ?? '').trim()}:${String(tempId ?? '').trim()}`
}

function createEmptyWorkspaceGraph(workspaceId, { title = '', path = '' } = {}) {
  const now = Date.now()
  return {
    version: WS_GRAPH_SCHEMA_VERSION,
    rev: 1,
    workspaceId: String(workspaceId),
    workspacePath: String(path || ''),
    title: clip(title || workspaceId, 80),
    layoutMode: 'free',
    automationMode: 'semi_auto', // 'manual' | 'semi_auto' | 'full_auto'
    routingPolicy: normalizeRoutingPolicy(),
    playbookConfig: normalizePlaybookConfig(),
    activeRunId: null,
    activeRunIds: [],
    nextGroupSeq: 1,
    nextRunSeq: 1,
    nextPlanSeq: 1,
    topologySeq: 0,
    topologyEvents: [],
    createdAt: now,
    updatedAt: now,
    nodes: {},
    edges: {},
    groups: {},
    runs: {},
  }
}

export class WorkspaceGraphStore {
  /**
   * @param {object} [options]
   * @param {string|null} [options.dir] storage directory; null keeps in-memory only
   * @param {number} [options.debounceMs]
   * @param {(workspaceId: string, graph: object, reason: string) => void} [options.onChange]
   */
  constructor(options = {}) {
    this.dir = typeof options.dir === 'string' && options.dir.trim().length > 0 ? options.dir.trim() : null
    this.debounceMs = Number.isFinite(options.debounceMs) ? Math.max(0, options.debounceMs) : DEBOUNCE_MS
    this.onChange = typeof options.onChange === 'function' ? options.onChange : null
    this.graphs = new Map()
    this.saveTimers = new Map()
    this.writeQueues = new Map()
    this.saveSeq = new Map()
    this.dirty = new Set()
    this.hydratedFromDisk = false
  }

  _key(workspaceId) {
    return String(workspaceId ?? '').trim()
  }

  fileFor(workspaceId) {
    if (!this.dir) return null
    const key = this._key(workspaceId)
    if (!key) return null
    return join(this.dir, `${safeGraphFileName(key)}.json`)
  }

  /** Calibrate sequence counters and clean dangling refs when hydrating a persisted graph. */
  _sanitizeLoadedGraph(key, parsed, meta) {
    const graph = {
      ...createEmptyWorkspaceGraph(key, meta),
      ...parsed,
      workspaceId: key,
      version: WS_GRAPH_SCHEMA_VERSION,
      edges: isObject(parsed.edges) ? parsed.edges : {},
      groups: isObject(parsed.groups) ? parsed.groups : {},
      runs: isObject(parsed.runs) ? parsed.runs : {},
      automationMode: ['manual', 'semi_auto', 'full_auto'].includes(parsed.automationMode)
        ? parsed.automationMode
        : 'semi_auto',
      routingPolicy: normalizeRoutingPolicy(parsed.routingPolicy),
      playbookConfig: normalizePlaybookConfig(parsed.playbookConfig),
    }
    const maxSeqFrom = (obj, prefix) => {
      let max = 0
      for (const id of Object.keys(obj ?? {})) {
        if (!id.startsWith(prefix)) continue
        const n = Number.parseInt(id.slice(prefix.length), 10)
        if (Number.isFinite(n) && n > max) max = n
      }
      return max
    }
    graph.nextGroupSeq = Math.max(Number(graph.nextGroupSeq) || 1, maxSeqFrom(graph.groups, 'grp-') + 1)
    graph.nextRunSeq = Math.max(Number(graph.nextRunSeq) || 1, maxSeqFrom(graph.runs, 'run-') + 1)
    let maxPlan = 0
    for (const run of Object.values(graph.runs)) {
      const pid = run?.activePlan?.id
      if (typeof pid === 'string' && pid.startsWith('plan-')) {
        const n = Number.parseInt(pid.slice(5), 10)
        if (Number.isFinite(n) && n > maxPlan) maxPlan = n
      }
    }
    graph.nextPlanSeq = Math.max(Number(graph.nextPlanSeq) || 1, maxPlan + 1)
    // Remove dangling edges referencing deleted nodes and dangling activeRunId.
    for (const [eid, edge] of Object.entries(graph.edges)) {
      if (!edge || !graph.nodes[edge.from] || !graph.nodes[edge.to]) {
        delete graph.edges[eid]
      }
    }
    if (graph.activeRunId && !graph.runs[graph.activeRunId]) {
      graph.activeRunId = null
    }
    // Migrate/normalize multi-run `activeRunIds[]` cleanly.
    const rawIds = Array.isArray(parsed.activeRunIds) ? parsed.activeRunIds : []
    const validIds = [...new Set([
      ...rawIds,
      ...(graph.activeRunId ? [graph.activeRunId] : []),
    ])].filter((rid) => {
      const r = graph.runs[rid]
      return r && !['completed', 'stopped'].includes(r.status)
    })
    graph.activeRunIds = validIds
    if (graph.activeRunId && !graph.runs[graph.activeRunId]) {
      graph.activeRunId = validIds[0] ?? null
    } else if (!graph.activeRunId && validIds.length > 0) {
      graph.activeRunId = validIds[0]
    }
    this._pruneOrphanRunsOnGraph(graph)
    graph.topologyEvents = Array.isArray(parsed.topologyEvents) ? parsed.topologyEvents.slice(-30) : []
    const maxTopoSeq = graph.topologyEvents.reduce((m, e) => Math.max(m, Number(e?.seq) || 0), 0)
    graph.topologySeq = Math.max(Number(parsed.topologySeq) || 0, maxTopoSeq)
    return graph
  }

  /** Record a structural topology change (never fired for pure x/y drags). */
  recordTopologyEvent(workspaceId, { kind, detail = '', nodeId = null, from = null, to = null, actor = 'user' } = {}) {
    if (!kind) return null
    const graph = this.getOrCreate(workspaceId)
    const seq = (Number(graph.topologySeq) || 0) + 1
    graph.topologySeq = seq
    if (!Array.isArray(graph.topologyEvents)) graph.topologyEvents = []
    const evt = {
      seq,
      at: Date.now(),
      kind: String(kind),
      actor: actor === 'orchestrator' ? 'orchestrator' : 'user',
      detail: clip(String(detail || ''), 160),
      ...(nodeId ? { nodeId: String(nodeId) } : {}),
      ...(from ? { from: String(from) } : {}),
      ...(to ? { to: String(to) } : {}),
    }
    graph.topologyEvents.push(evt)
    if (graph.topologyEvents.length > 30) {
      graph.topologyEvents = graph.topologyEvents.slice(-30)
    }
    return evt
  }

  /** Return topology events newer than `sinceSeq` (defaults to user-initiated structural changes). */
  getPendingTopologyEvents(workspaceId, sinceSeq = 0, { includeOrchestrator = false } = {}) {
    const graph = this.getOrCreate(workspaceId)
    const list = Array.isArray(graph.topologyEvents) ? graph.topologyEvents : []
    const floor = Number(sinceSeq) || 0
    return list.filter((e) => (Number(e?.seq) || 0) > floor && (includeOrchestrator || e.actor !== 'orchestrator'))
  }

  /** Advance a run's `lastSeenTopologySeq` cursor once the lead decision node has acted. */
  ackTopologyForRun(workspaceId, runId = null) {
    const graph = this.getOrCreate(workspaceId)
    const run = runId ? graph.runs?.[String(runId)] : this.getActiveRun(workspaceId)
    if (!run) return 0
    run.lastSeenTopologySeq = Number(graph.topologySeq) || 0
    return run.lastSeenTopologySeq
  }

  /**
   * Mark any active/paused/planning run whose lead node AND all member/draft nodes
   * have been deleted as `stopped`, and remove it from `activeRunIds`.
   */
  _pruneOrphanRunsOnGraph(graph) {
    if (!graph?.runs) return 0
    const runs = Object.values(graph.runs)
    const nodes = graph.nodes || {}
    const isAliveNode = (id) => Boolean(id && nodes[id] && !nodes[id].hiddenOnCanvas)
    let pruned = 0
    for (const r of runs) {
      if (!r || ['completed', 'stopped'].includes(r.status)) continue
      const leadAlive = isAliveNode(r.leadNodeId)
      if (leadAlive) continue
      const tracker = r.roundTracker || {}
      const hasLiveWorkers = (tracker.expectedWorkerIds || []).some(isAliveNode)
      const hasLiveReviewers = (tracker.reviewerNodeIds || []).some(isAliveNode)
      const planId = r.activePlan?.id || null
      const hasLiveDrafts = Boolean(planId && Object.values(nodes).some((n) => n?.kind === 'planned-node' && n.planId === planId && !n.hiddenOnCanvas))
      const hasLiveChildren = runs.some((c) => c && c.parentRunId === r.id && !['completed', 'stopped'].includes(c.status))
      if (!hasLiveWorkers && !hasLiveReviewers && !hasLiveDrafts && !hasLiveChildren) {
        r.status = 'stopped'
        r.updatedAt = Date.now()
        pruned += 1
      }
    }
    if (pruned > 0) {
      const nextActive = (Array.isArray(graph.activeRunIds) ? graph.activeRunIds : [])
        .filter((rid) => {
          const r = graph.runs[rid]
          return r && !['completed', 'stopped'].includes(r.status)
        })
      graph.activeRunIds = nextActive
      if (graph.activeRunId && (!graph.runs[graph.activeRunId] || ['completed', 'stopped'].includes(graph.runs[graph.activeRunId].status))) {
        graph.activeRunId = nextActive[0] ?? null
      }
    }
    return pruned
  }

  pruneOrphanRuns(workspaceId) {
    const graph = this.getOrCreate(workspaceId)
    return this._pruneOrphanRunsOnGraph(graph)
  }

  /** Lazily hydrate all persisted workspace graphs from disk once so cold-start lookups work. */
  ensureHydrated() {
    if (this.hydratedFromDisk || !this.dir) return
    this.hydratedFromDisk = true
    if (!existsSync(this.dir)) return
    let files
    try {
      files = readdirSync(this.dir)
    } catch {
      return
    }
    for (const name of files) {
      if (!name.endsWith('.json')) continue
      const fullPath = join(this.dir, name)
      try {
        const parsed = JSON.parse(readFileSync(fullPath, 'utf8'))
        const key = this._key(parsed?.workspaceId)
        if (!key || this.graphs.has(key) || !isObject(parsed?.nodes)) continue
        this.graphs.set(key, this._sanitizeLoadedGraph(key, parsed, {}))
      } catch { /* ignore unreadable files here; getOrCreate backs up corrupt ones */ }
    }
  }

  getOrCreate(workspaceId, meta = {}) {
    const key = this._key(workspaceId)
    if (!key) throw new Error('workspaceId is required')
    const cached = this.graphs.get(key)
    if (cached) {
      if (meta.title && cached.title !== meta.title) cached.title = clip(meta.title, 80)
      if (meta.path && !cached.workspacePath) cached.workspacePath = String(meta.path)
      return cached
    }
    const file = this.fileFor(key)
    if (file && existsSync(file)) {
      try {
        const parsed = JSON.parse(readFileSync(file, 'utf8'))
        if (isObject(parsed) && isObject(parsed.nodes)) {
          const graph = this._sanitizeLoadedGraph(key, parsed, meta)
          this.graphs.set(key, graph)
          return graph
        }
      } catch {
        // Back up corrupt file before falling back to a fresh graph so user data isn't silently lost.
        try {
          renameSync(file, `${file}.corrupt.${Date.now()}`)
        } catch { /* ignore */ }
      }
    }
    const graph = createEmptyWorkspaceGraph(key, meta)
    this.graphs.set(key, graph)
    return graph
  }

  touch(workspaceId, reason = 'update') {
    const key = this._key(workspaceId)
    const graph = this.graphs.get(key)
    if (!graph) return
    // Trim historical runs to keep graph documents compact, protecting ALL active runs (including nested).
    const runEntries = Object.entries(graph.runs ?? {})
    if (runEntries.length > MAX_HISTORY_RUNS) {
      const protectedIds = new Set([graph.activeRunId, ...(graph.activeRunIds ?? [])].filter(Boolean))
      const sorted = runEntries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      for (const [rid] of sorted.slice(MAX_HISTORY_RUNS)) {
        if (!protectedIds.has(rid)) delete graph.runs[rid]
      }
    }
    graph.rev = (Number(graph.rev) || 0) + 1
    graph.updatedAt = Date.now()
    this.scheduleSave(key)
    this.onChange?.(key, graph, reason)
  }

  scheduleSave(workspaceId, delayMs = null) {
    if (!this.dir) return
    const key = this._key(workspaceId)
    if (!key) return
    this.dirty.add(key)
    const wait = delayMs !== null ? delayMs : this.debounceMs
    if (wait === 0) {
      this.saveNow(key)
      return
    }
    if (this.saveTimers.has(key)) return
    const timer = setTimeout(() => {
      this.saveTimers.delete(key)
      void this.saveAsync(key)
    }, wait)
    timer?.unref?.()
    this.saveTimers.set(key, timer)
  }

  /** Non-blocking serialized atomic write with Windows rename retry & sequence guard. */
  saveAsync(workspaceId) {
    const key = this._key(workspaceId)
    const file = this.fileFor(key)
    const graph = this.graphs.get(key)
    if (!file || !graph) return Promise.resolve()
    const seq = (this.saveSeq.get(key) ?? 0) + 1
    this.saveSeq.set(key, seq)
    const payload = JSON.stringify(graph, null, 2)
    const prev = this.writeQueues.get(key) ?? Promise.resolve()
    const next = prev.catch(() => {}).then(async () => {
      if ((this.saveSeq.get(key) ?? 0) !== seq) return
      const tmp = `${file}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}`
      try {
        await mkdir(dirname(file), { recursive: true })
        await writeFile(tmp, payload, { encoding: 'utf8', mode: 0o600 })
        if ((this.saveSeq.get(key) ?? 0) !== seq) {
          try { await unlink(tmp) } catch { /* ignore */ }
          return
        }
        let renamed = false
        for (let attempt = 0; attempt < 5; attempt += 1) {
          try {
            await rename(tmp, file)
            renamed = true
            break
          } catch (err) {
            if (process.platform === 'win32' && ['EPERM', 'EBUSY', 'EACCES'].includes(err?.code) && attempt < 4) {
              await new Promise((r) => setTimeout(r, 25 * (attempt + 1)))
              continue
            }
            if (process.platform === 'win32' && ['EPERM', 'EBUSY', 'EACCES'].includes(err?.code)) {
              await copyFile(tmp, file)
              try { await unlink(tmp) } catch { /* ignore */ }
              renamed = true
              break
            }
            throw err
          }
        }
        if (renamed && (this.saveSeq.get(key) ?? 0) === seq) this.dirty.delete(key)
      } catch {
        try { await unlink(tmp) } catch { /* ignore */ }
        this.scheduleSave(key, Math.max(1200, this.debounceMs * 3))
      }
    })
    this.writeQueues.set(key, next)
    void next.finally(() => {
      if (this.writeQueues.get(key) === next) this.writeQueues.delete(key)
    })
    return next
  }

  saveNow(workspaceId) {
    const key = this._key(workspaceId)
    const file = this.fileFor(key)
    const graph = this.graphs.get(key)
    if (!file || !graph) return
    this.saveSeq.set(key, (this.saveSeq.get(key) ?? 0) + 1)
    try {
      atomicWriteFileSync(file, JSON.stringify(graph, null, 2))
      this.dirty.delete(key)
    } catch {
      // Best-effort persistence: reschedule with backoff so dirty state isn't stranded.
      this.scheduleSave(key, Math.max(1000, this.debounceMs * 4))
    }
  }

  flush() {
    for (const timer of this.saveTimers.values()) clearTimeout(timer)
    this.saveTimers.clear()
    for (const id of [...this.dirty]) this.saveNow(id)
  }

  /** Pick an unoccupied coordinate that clears every visible node AND every closed-loop group frame. */
  nextFreeSlot(graph, extraOccupied = []) {
    // Use conservative rendered card bounds so tall cards (with role/model/loop badges & action buttons) never overlap.
    const CARD_W = Math.max(DEFAULT_NODE_W, 288)
    const CARD_H = Math.max(DEFAULT_NODE_H, 184)
    const GAP_X = 48
    const GAP_Y = 56
    const GROUP_PAD_X = 36
    const GROUP_PAD_TOP = 84 // clears group title pill + top orange feedback arc
    const GROUP_PAD_BOTTOM = 72 // clears bottom orange feedback arc

    const rects = []
    const groupBounds = new Map()
    let maxBottom = 48

    for (const n of Object.values(graph.nodes ?? {})) {
      if (!n || n.hiddenOnCanvas) continue
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
      const r = { x1: n.x, y1: n.y, x2: n.x + CARD_W, y2: n.y + CARD_H }
      rects.push(r)
      if (r.y2 > maxBottom) maxBottom = r.y2
      if (n.groupId) {
        const gb = groupBounds.get(n.groupId)
        if (!gb) {
          groupBounds.set(n.groupId, { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 })
        } else {
          if (r.x1 < gb.x1) gb.x1 = r.x1
          if (r.y1 < gb.y1) gb.y1 = r.y1
          if (r.x2 > gb.x2) gb.x2 = r.x2
          if (r.y2 > gb.y2) gb.y2 = r.y2
        }
      }
    }
    for (const gb of groupBounds.values()) {
      const gr = {
        x1: gb.x1 - GROUP_PAD_X,
        y1: gb.y1 - GROUP_PAD_TOP,
        x2: gb.x2 + GROUP_PAD_X,
        y2: gb.y2 + GROUP_PAD_BOTTOM,
      }
      rects.push(gr)
      if (gr.y2 > maxBottom) maxBottom = gr.y2
    }
    for (const pt of Array.isArray(extraOccupied) ? extraOccupied : []) {
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        const r = { x1: pt.x, y1: pt.y, x2: pt.x + CARD_W, y2: pt.y + CARD_H }
        rects.push(r)
        if (r.y2 > maxBottom) maxBottom = r.y2
      }
    }

    if (rects.length === 0) return { x: 48, y: 48 }

    const overlaps = (cx, cy) => {
      const ax1 = cx - GAP_X / 2
      const ay1 = cy - GAP_Y / 2
      const ax2 = cx + CARD_W + GAP_X / 2
      const ay2 = cy + CARD_H + GAP_Y / 2
      return rects.some((r) => ax1 < r.x2 && ax2 > r.x1 && ay1 < r.y2 && ay2 > r.y1)
    }

    const STEP_X = CARD_W + GAP_X
    const STEP_Y = CARD_H + GAP_Y
    const maxSlots = Math.max(24, (rects.length + 4) * 3)
    for (let idx = 0; idx < maxSlots; idx += 1) {
      const col = idx % GRID_COLS
      const row = Math.floor(idx / GRID_COLS)
      const cx = 48 + col * STEP_X
      const cy = 48 + row * STEP_Y
      if (!overlaps(cx, cy)) return { x: cx, y: cy }
    }
    return { x: 48, y: Math.round(maxBottom + GAP_Y + 32) }
  }

  /**
   * Synchronize a workspace's live/persisted DSH sessions onto its canvas graph
   * without clobbering user-dragged coordinates or cross-project references.
   */
  syncLocalSessions(workspaceId, projectMeta = {}, sessions = []) {
    const graph = this.getOrCreate(workspaceId, projectMeta)
    let changed = false
    const now = Date.now()

    for (const s of sessions) {
      if (!s?.sessionId) continue
      const nid = sessionNodeId(s.sessionId)
      const existing = graph.nodes[nid]
      if (!existing) {
        const pos = this.nextFreeSlot(graph)
        graph.nodes[nid] = {
          id: nid,
          kind: 'session',
          sessionId: s.sessionId,
          sourceWorkspaceId: workspaceId,
          sourceWorkspaceTitle: clip(projectMeta.title || s.workspaceTitle || workspaceId, 48),
          title: clip(s.title || s.sessionId.slice(0, 12), 80),
          alias: null,
          x: pos.x,
          y: pos.y,
          pinnedPosition: false,
          collapsed: false,
          expandedTurns: false,
          hiddenOnCanvas: false,
          groupId: null,
          role: 'general',
          joinPolicy: 'on_any',
          orchestrationState: 'idle',
          lastHandoff: null,
          isolation: 'shared',
          worktreePath: null,
          route: {
            providerId: s.provider || 'dsh',
            model: s.model ?? null,
            reasoningEffort: s.reasoningEffort ?? null,
          },
          lifecycle: s.status === 'running' ? 'working' : (s.pinned ? 'pinned' : 'active'),
          createdAt: s.createdAt || now,
          updatedAt: s.updatedAt || now,
        }
        changed = true
      } else {
        // Keep metadata fresh without overwriting user-pinned geometry or alias.
        if (s.title && existing.title !== clip(s.title, 80)) {
          existing.title = clip(s.title, 80)
          changed = true
        }
        if (s.provider && existing.route?.providerId !== s.provider) {
          existing.route = { ...(existing.route ?? {}), providerId: s.provider }
          changed = true
        }
        if (s.model !== undefined && existing.route?.model !== (s.model ?? null)) {
          existing.route = { ...(existing.route ?? {}), model: s.model ?? null }
          changed = true
        }
        const nextUpdated = s.updatedAt || existing.updatedAt
        if (nextUpdated !== existing.updatedAt) {
          existing.updatedAt = nextUpdated
          changed = true
        }
      }
    }

    if (changed) this.touch(workspaceId, 'sync-sessions')
    return graph
  }

  /** Add a session from another workspace as an `external-session` node. */
  addExternalSession(workspaceId, { sourceWorkspaceId, sourceWorkspaceTitle, sessionId, title, provider, model, x, y }) {
    const graph = this.getOrCreate(workspaceId)
    const sid = String(sessionId ?? '').trim()
    if (!sid) throw new Error('sessionId is required')
    const nid = sessionNodeId(sid)
    const existing = graph.nodes[nid]
    if (existing) {
      if (existing.hiddenOnCanvas) {
        existing.hiddenOnCanvas = false
        this.touch(workspaceId, 'restore-external')
      }
      return existing
    }
    const pos = Number.isFinite(x) && Number.isFinite(y)
      ? { x: Math.round(x), y: Math.round(y) }
      : this.nextFreeSlot(graph)
    const now = Date.now()
    const node = {
      id: nid,
      kind: String(sourceWorkspaceId) === String(workspaceId) ? 'session' : 'external-session',
      sessionId: sid,
      sourceWorkspaceId: String(sourceWorkspaceId ?? workspaceId),
      sourceWorkspaceTitle: clip(sourceWorkspaceTitle || sourceWorkspaceId || 'External', 48),
      title: clip(title || sid.slice(0, 12), 80),
      alias: null,
      x: pos.x,
      y: pos.y,
      pinnedPosition: Number.isFinite(x) && Number.isFinite(y),
      collapsed: false,
      expandedTurns: false,
      hiddenOnCanvas: false,
      groupId: null,
      role: 'general',
      joinPolicy: 'on_any',
      orchestrationState: 'idle',
      lastHandoff: null,
      isolation: 'shared',
      worktreePath: null,
      route: {
        providerId: provider || 'dsh',
        model: model ?? null,
        reasoningEffort: null,
      },
      lifecycle: 'active',
      createdAt: now,
      updatedAt: now,
    }
    graph.nodes[nid] = node
    this.recordTopologyEvent(workspaceId, {
      kind: 'node_added',
      actor: 'user',
      nodeId: nid,
      detail: `手动加入跨项目会话「${node.title}」(${node.sourceWorkspaceTitle})`,
    })
    this.touch(workspaceId, 'add-external')
    return node
  }

  moveNode(workspaceId, nodeId, { x, y }) {
    const graph = this.getOrCreate(workspaceId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`node "${nodeId}" not found`)
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('x and y must be finite numbers')
    node.x = Math.round(x)
    node.y = Math.round(y)
    node.pinnedPosition = true
    this.touch(workspaceId, 'move-node')
    return node
  }

  /** Move multiple nodes atomically in one save/SSE revision (used when dragging a closed-loop group frame). */
  moveNodesBatch(workspaceId, items = []) {
    const graph = this.getOrCreate(workspaceId)
    const updated = []
    for (const item of Array.isArray(items) ? items : []) {
      const node = graph.nodes[String(item?.nodeId ?? '').trim()]
      if (!node) continue
      if (typeof item?.x !== 'number' || typeof item?.y !== 'number' || !Number.isFinite(item.x) || !Number.isFinite(item.y)) continue
      node.x = Math.round(item.x)
      node.y = Math.round(item.y)
      node.pinnedPosition = true
      updated.push({ nodeId: node.id, x: node.x, y: node.y })
    }
    if (updated.length > 0) this.touch(workspaceId, 'move-nodes-batch')
    return { moved: updated.length, items: updated }
  }

  updateNodeMeta(workspaceId, nodeId, patch = {}) {
    const graph = this.getOrCreate(workspaceId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`node "${nodeId}" not found`)
    const allowedRoles = new Set(['general', 'decision', 'architect', 'implementer', 'reviewer', 'researcher', 'tester'])
    if (patch.alias !== undefined) node.alias = patch.alias ? clip(patch.alias, 60) : null
    const prevRole = node.role || 'general'
    if (typeof patch.role === 'string' && allowedRoles.has(patch.role)) {
      node.role = patch.role
      // Default reviewers to Fan-in barrier when user has not explicitly chosen a joinPolicy.
      if (patch.joinPolicy === undefined && patch.role === 'reviewer' && (!node.joinPolicy || node.joinPolicy === 'on_any')) {
        node.joinPolicy = 'on_all_upstream'
      }
      if (patch.role !== prevRole && patch._actor !== 'orchestrator') {
        this.recordTopologyEvent(workspaceId, {
          kind: 'role_changed',
          actor: 'user',
          nodeId,
          detail: `节点「${node.alias || node.title || nodeId}」角色变更：${prevRole} -> ${patch.role}`,
        })
      }
    }
    if (patch.permissionPreset !== undefined) {
      const val = typeof patch.permissionPreset === 'string' ? patch.permissionPreset.trim() : ''
      if (!val || val === 'auto') {
        node.permissionPreset = null
      } else if (['read-only', 'workspace-write', 'danger-full-access'].includes(val)) {
        node.permissionPreset = val
      }
    }
    if (['manual', 'on_any', 'on_all_upstream'].includes(patch.joinPolicy)) node.joinPolicy = patch.joinPolicy
    if (['idle', 'awaiting_approval', 'waiting_upstream', 'running', 'pending_handoff', 'completed', 'blocked'].includes(patch.orchestrationState)) {
      node.orchestrationState = patch.orchestrationState
    }
    if (patch.lastHandoff !== undefined) node.lastHandoff = patch.lastHandoff
    if (patch.isolation === 'shared' || patch.isolation === 'worktree') node.isolation = patch.isolation
    if (patch.worktreePath !== undefined) node.worktreePath = patch.worktreePath ? String(patch.worktreePath) : null
    if (patch.groupId !== undefined) {
      const gid = patch.groupId ? String(patch.groupId) : null
      node.groupId = gid && graph.groups?.[gid] ? gid : null
    }
    if (typeof patch.collapsed === 'boolean') node.collapsed = patch.collapsed
    if (typeof patch.expandedTurns === 'boolean') node.expandedTurns = patch.expandedTurns
    if (patch.lifecycle && ['pinned', 'active', 'working', 'settled'].includes(patch.lifecycle)) {
      node.lifecycle = patch.lifecycle
    }
    this.touch(workspaceId, 'update-meta')
    return node
  }

  setNodeHidden(workspaceId, nodeId, hidden) {
    const graph = this.getOrCreate(workspaceId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`node "${nodeId}" not found`)
    node.hiddenOnCanvas = Boolean(hidden)
    this.touch(workspaceId, hidden ? 'hide-node' : 'restore-node')
    return node
  }

  /**
   * Remove a cross-project (`external-session`) reference node and its incident
   * edges from THIS workspace's canvas only. Never touches the source workspace's
   * graph or the underlying DSH session.
   */
  removeExternalNode(workspaceId, nodeId) {
    const graph = this.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node) throw new Error(`node "${nid}" not found`)
    const isExternal = node.kind === 'external-session'
      || (node.sourceWorkspaceId && String(node.sourceWorkspaceId) !== String(workspaceId))
    if (!isExternal) {
      throw new Error('only cross-project external nodes can be removed from the canvas')
    }
    delete graph.nodes[nid]
    let removedEdges = 0
    for (const [eid, edge] of Object.entries(graph.edges)) {
      if (!edge || edge.from === nid || edge.to === nid) {
        delete graph.edges[eid]
        removedEdges += 1
      }
    }
    this.pruneEmptyGroups(workspaceId)
    this.touch(workspaceId, 'remove-external')
    return { removedNodeId: nid, removedEdges }
  }

  /** Remove any empty group frames that hold neither visible nodes nor child groups. */
  pruneEmptyGroups(workspaceId) {
    const graph = this.getOrCreate(workspaceId)
    const groups = graph.groups || {}
    let changed = true
    const removedIds = []
    while (changed) {
      changed = false
      const hasVisibleMember = new Set()
      for (const n of Object.values(graph.nodes || {})) {
        if (n && !n.hiddenOnCanvas && n.groupId) hasVisibleMember.add(n.groupId)
      }
      const hasChildGroup = new Set()
      for (const grp of Object.values(groups)) {
        if (grp?.parentGroupId && groups[grp.parentGroupId] && grp.parentGroupId !== grp.id) {
          hasChildGroup.add(grp.parentGroupId)
        }
      }
      for (const gid of Object.keys(groups)) {
        if (!hasVisibleMember.has(gid) && !hasChildGroup.has(gid)) {
          delete groups[gid]
          removedIds.push(gid)
          changed = true
        }
      }
    }
    if (removedIds.length > 0) {
      const removedSet = new Set(removedIds)
      for (const r of Object.values(graph.runs || {})) {
        if (r?.groupId && removedSet.has(r.groupId)) {
          const leadGroup = r.leadNodeId ? graph.nodes[r.leadNodeId]?.groupId : null
          r.groupId = leadGroup && groups[leadGroup] ? leadGroup : null
        }
      }
    }
    return removedIds
  }

  /** Remove any session node and its attached edges from this canvas graph (e.g. after native DSH archive/delete). */
  removeNode(workspaceId, nodeId) {
    const graph = this.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node) return { removedNodeId: nid, removed: false, removedEdges: 0 }
    const oldGroupId = node.groupId || null
    const removedLabel = node.alias || node.title || nid
    const removedTaskId = node.currentTaskId || null
    const removedRole = node.role || 'general'
    const wasDraft = node.kind === 'planned-node'
    delete graph.nodes[nid]
    let removedEdges = 0
    for (const [eid, edge] of Object.entries(graph.edges)) {
      if (!edge || edge.from === nid || edge.to === nid) {
        delete graph.edges[eid]
        removedEdges += 1
      }
    }
    if (!wasDraft) {
      this.recordTopologyEvent(workspaceId, {
        kind: 'node_removed',
        actor: 'user',
        nodeId: nid,
        detail: `移除了节点「${removedLabel}」${removedTaskId ? `(taskId=${removedTaskId})` : ''} · 角色=${removedRole}${removedEdges > 0 ? `（同时断开 ${removedEdges} 条连线）` : ''}`,
      })
    }
    // Clean up references in active run tracker so progress bars stay accurate.
    const allRuns = this.getActiveRuns(workspaceId)
    for (const r of allRuns) {
      if (!r?.roundTracker) continue
      const t = r.roundTracker
      if (Array.isArray(t.expectedWorkerIds)) t.expectedWorkerIds = t.expectedWorkerIds.filter((id) => id !== nid)
      if (Array.isArray(t.completedWorkerIds)) t.completedWorkerIds = t.completedWorkerIds.filter((id) => id !== nid)
      if (Array.isArray(t.blockedWorkerIds)) t.blockedWorkerIds = t.blockedWorkerIds.filter((id) => id !== nid)
      if (Array.isArray(t.reviewerNodeIds)) t.reviewerNodeIds = t.reviewerNodeIds.filter((id) => id !== nid)
    }
    this.pruneEmptyGroups(workspaceId)
    this.pruneOrphanRuns(workspaceId)
    this.touch(workspaceId, 'remove-node')
    return { removedNodeId: nid, removed: true, removedEdges }
  }

  /** Create or update a `planned-node` draft card on the canvas (no real session yet). */
  upsertPlannedNode(workspaceId, spec = {}) {
    const graph = this.getOrCreate(workspaceId)
    const id = String(spec.id || plannedNodeId(spec.planId, spec.tempId)).trim()
    if (!id || id === 'plan::') throw new Error('planned node id/planId/tempId required')
    const now = Date.now()
    const existing = graph.nodes[id]
    const pos = Number.isFinite(spec.x) && Number.isFinite(spec.y)
      ? { x: Math.round(spec.x), y: Math.round(spec.y) }
      : (existing ? { x: existing.x, y: existing.y } : this.nextFreeSlot(graph))
    const node = {
      id,
      kind: 'planned-node',
      sessionId: null,
      planId: String(spec.planId || existing?.planId || ''),
      tempId: String(spec.tempId || existing?.tempId || ''),
      reuseNodeId: spec.reuseNodeId ? String(spec.reuseNodeId) : (existing?.reuseNodeId ?? null),
      approvalStatus: spec.approvalStatus || existing?.approvalStatus || 'pending',
      sourceWorkspaceId: String(spec.targetWorkspaceId || existing?.sourceWorkspaceId || workspaceId),
      sourceWorkspaceTitle: clip(spec.targetWorkspaceTitle || existing?.sourceWorkspaceTitle || graph.title || workspaceId, 48),
      title: clip(spec.title || existing?.title || '待审批节点', 80),
      alias: null,
      x: pos.x,
      y: pos.y,
      pinnedPosition: Boolean(existing?.pinnedPosition),
      collapsed: false,
      expandedTurns: false,
      hiddenOnCanvas: false,
      groupId: spec.groupId !== undefined ? spec.groupId : (existing?.groupId ?? null),
      role: spec.role || existing?.role || 'implementer',
      permissionPreset: (() => {
        const raw = spec.permissionPreset !== undefined ? spec.permissionPreset : existing?.permissionPreset
        const val = typeof raw === 'string' ? raw.trim() : ''
        return ['read-only', 'workspace-write', 'danger-full-access'].includes(val) ? val : null
      })(),
      joinPolicy: spec.role === 'reviewer' ? 'on_all_upstream' : (spec.joinPolicy || existing?.joinPolicy || 'on_any'),
      orchestrationState: 'awaiting_approval',
      lastHandoff: null,
      isolation: spec.isolation === 'worktree' ? 'worktree' : 'shared',
      worktreePath: null,
      prompt: String(spec.prompt ?? existing?.prompt ?? '').trim(),
      reviewCriteria: spec.reviewCriteria !== undefined ? String(spec.reviewCriteria ?? '').trim() : (existing?.reviewCriteria ?? ''),
      currentTaskId: spec.currentTaskId ?? existing?.currentTaskId ?? null,
      playbookPath: spec.playbookPath ?? existing?.playbookPath ?? null,
      handoffFilePath: spec.handoffFilePath ?? existing?.handoffFilePath ?? null,
      dependsOn: Array.isArray(spec.dependsOn) ? spec.dependsOn.map(String) : (Array.isArray(existing?.dependsOn) ? existing.dependsOn : []),
      startMode: spec.startMode === 'wait_deps' ? 'wait_deps' : (existing?.startMode || 'immediate'),
      contextMode: spec.contextMode === 'full' ? 'full' : (spec.contextMode === 'brief' ? 'brief' : (existing?.contextMode ?? 'brief')),
      route: {
        providerId: String(spec.provider || existing?.route?.providerId || 'dsh').trim() || 'dsh',
        model: spec.model !== undefined ? (spec.model ? String(spec.model).trim() : null) : (existing?.route?.model ?? null),
        reasoningEffort: spec.reasoningEffort !== undefined
          ? (spec.reasoningEffort ? String(spec.reasoningEffort).trim() : null)
          : (existing?.route?.reasoningEffort ?? null),
      },
      lifecycle: 'active',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    graph.nodes[id] = node
    this.touch(workspaceId, 'upsert-planned-node')
    return node
  }

  /** Edit a pending draft card's settings on the canvas before approving it. */
  updatePlannedNode(workspaceId, nodeId, patch = {}) {
    const graph = this.getOrCreate(workspaceId)
    const node = graph.nodes[String(nodeId ?? '').trim()]
    if (!node || node.kind !== 'planned-node') {
      throw new Error(`planned node "${nodeId}" not found`)
    }
    if (typeof patch.title === 'string' && patch.title.trim()) node.title = clip(patch.title, 80)
    if (typeof patch.role === 'string' && ['implementer', 'researcher', 'tester', 'reviewer'].includes(patch.role)) {
      node.role = patch.role
      node.joinPolicy = patch.role === 'reviewer' ? 'on_all_upstream' : 'on_any'
    }
    if (patch.permissionPreset !== undefined) {
      const val = typeof patch.permissionPreset === 'string' ? patch.permissionPreset.trim() : ''
      if (!val || val === 'auto') node.permissionPreset = null
      else if (['read-only', 'workspace-write', 'danger-full-access'].includes(val)) node.permissionPreset = val
    }
    if (patch.provider !== undefined) {
      const p = String(patch.provider || 'dsh').trim() || 'dsh'
      node.route = { ...(node.route ?? {}), providerId: p }
    }
    if (patch.model !== undefined) {
      const m = patch.model && String(patch.model).trim() ? String(patch.model).trim() : null
      node.route = { ...(node.route ?? {}), model: m }
    }
    if (patch.reasoningEffort !== undefined) {
      const r = patch.reasoningEffort && String(patch.reasoningEffort).trim() ? String(patch.reasoningEffort).trim() : null
      node.route = { ...(node.route ?? {}), reasoningEffort: r }
    }
    if (patch.isolation === 'shared' || patch.isolation === 'worktree') {
      node.isolation = patch.isolation
    }
    if (typeof patch.prompt === 'string') node.prompt = patch.prompt.trim()
    if (typeof patch.reviewCriteria === 'string') node.reviewCriteria = patch.reviewCriteria.trim()
    if (patch.contextMode === 'brief' || patch.contextMode === 'full') node.contextMode = patch.contextMode
    if (patch.startMode === 'immediate' || patch.startMode === 'wait_deps') node.startMode = patch.startMode
    if (typeof patch.targetWorkspaceId === 'string' && patch.targetWorkspaceId.trim()) {
      node.sourceWorkspaceId = patch.targetWorkspaceId.trim()
    }
    if (typeof patch.targetWorkspaceTitle === 'string' && patch.targetWorkspaceTitle.trim()) {
      node.sourceWorkspaceTitle = clip(patch.targetWorkspaceTitle, 48)
    }
    node.updatedAt = Date.now()
    this.touch(workspaceId, 'update-planned-node')
    return node
  }

  /** Remove a draft card and all preview edges attached to it. */
  removePlannedNode(workspaceId, nodeId) {
    const graph = this.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node || node.kind !== 'planned-node') return { removed: false, removedEdges: 0 }
    delete graph.nodes[nid]
    let removedEdges = 0
    for (const [eid, edge] of Object.entries(graph.edges)) {
      if (!edge || edge.from === nid || edge.to === nid) {
        delete graph.edges[eid]
        removedEdges += 1
      }
    }
    this.pruneEmptyGroups(workspaceId)
    this.pruneOrphanRuns(workspaceId)
    this.touch(workspaceId, 'remove-planned-node')
    return { removed: true, removedEdges }
  }

  /** Remove all draft cards belonging to a given planId (or every plan if omitted). */
  clearPlannedNodes(workspaceId, planId = null) {
    const graph = this.getOrCreate(workspaceId)
    const removedIds = []
    for (const [nid, node] of Object.entries(graph.nodes)) {
      if (node?.kind !== 'planned-node') continue
      if (planId && node.planId !== planId) continue
      removedIds.push(nid)
    }
    for (const nid of removedIds) {
      delete graph.nodes[nid]
      for (const [eid, edge] of Object.entries(graph.edges)) {
        if (!edge || edge.from === nid || edge.to === nid) delete graph.edges[eid]
      }
    }
    if (removedIds.length > 0) {
      this.pruneEmptyGroups(workspaceId)
      this.pruneOrphanRuns(workspaceId)
      this.touch(workspaceId, 'clear-planned-nodes')
    }
    return removedIds
  }

  /**
   * Atomically upgrade a `planned-node` draft card into a real session node:
   * preserves coordinates/group/criteria and remaps every incident edge (including
   * edges pointing to still-pending reviewer draft cards).
   */
  promotePlannedNode(workspaceId, plannedId, realNodeId) {
    const graph = this.getOrCreate(workspaceId)
    const draft = graph.nodes[plannedId]
    const real = graph.nodes[realNodeId]
    if (!draft || !real) return real || null

    real.x = draft.x
    real.y = draft.y
    real.pinnedPosition = true
    if (draft.groupId) real.groupId = draft.groupId
    if (draft.role) real.role = draft.role
    if (draft.joinPolicy) real.joinPolicy = draft.joinPolicy
    if (draft.reviewCriteria) real.reviewCriteria = draft.reviewCriteria
    if (draft.currentTaskId) real.currentTaskId = draft.currentTaskId
    if (draft.playbookPath) real.playbookPath = draft.playbookPath
    if (draft.handoffFilePath) real.handoffFilePath = draft.handoffFilePath
    if (Array.isArray(draft.dependsOn) && draft.dependsOn.length > 0) real.dependsOn = [...draft.dependsOn]
    if (draft.startMode) real.startMode = draft.startMode
    real.hiddenOnCanvas = false

    const nextEdges = {}
    for (const edge of Object.values(graph.edges)) {
      if (!edge) continue
      const newFrom = edge.from === plannedId ? realNodeId : edge.from
      const newTo = edge.to === plannedId ? realNodeId : edge.to
      if (newFrom === newTo) continue
      const newId = edgeIdOf(newFrom, newTo)
      nextEdges[newId] = { ...edge, id: newId, from: newFrom, to: newTo }
    }
    graph.edges = nextEdges
    delete graph.nodes[plannedId]
    this.touch(workspaceId, 'promote-planned-node')
    return real
  }

  /** Return all outgoing active edges originating from `sourceSessionId`. */
  outgoingEdgesForSession(sourceSessionId) {
    this.ensureHydrated()
    const from = sessionNodeId(sourceSessionId)
    const list = []
    for (const [workspaceId, graph] of this.graphs.entries()) {
      if (graph.nodes[from]?.hiddenOnCanvas) continue
      for (const edge of Object.values(graph.edges)) {
        if (edge.from !== from) continue
        const toNode = graph.nodes[edge.to]
        if (!toNode || toNode.hiddenOnCanvas) continue
        list.push({ workspaceId, edge, toNode })
      }
    }
    return list.sort((a, b) => (a.edge.order ?? 0) - (b.edge.order ?? 0))
  }

  /** Update workspace-level role-based model routing policy. */
  setRoutingPolicy(workspaceId, policy) {
    const graph = this.getOrCreate(workspaceId)
    graph.routingPolicy = normalizeRoutingPolicy(policy)
    this.touch(workspaceId, 'set-routing-policy')
    return graph.routingPolicy
  }

  /** Update workspace-level markdown playbook storage configuration. */
  setPlaybookConfig(workspaceId, cfg) {
    const graph = this.getOrCreate(workspaceId)
    graph.playbookConfig = normalizePlaybookConfig(cfg)
    this.touch(workspaceId, 'set-playbook-config')
    return graph.playbookConfig
  }

  /** Create or update a directed edge (defaults to dashed `mode: 'brief'`).
   *  `kind: 'feedback'` creates a bounded feedback loop back to an ancestor node. */
  connectEdge(workspaceId, {
    from,
    to,
    mode = 'brief',
    kind = 'context',
    trigger = null,
    autoSync = false,
    maxLoops = 3,
    sourceTurns = null,
    forkAtSeq = null,
    actor = 'orchestrator',
  } = {}) {
    const graph = this.getOrCreate(workspaceId)
    const fromId = String(from ?? '').trim()
    const toId = String(to ?? '').trim()
    if (!fromId || !toId) throw new Error('from and to are required')
    if (fromId === toId) throw new Error('cannot connect a node to itself')
    if (!graph.nodes[fromId]) throw new Error(`source node "${fromId}" not found`)
    if (!graph.nodes[toId]) throw new Error(`target node "${toId}" not found`)

    const id = edgeIdOf(fromId, toId)
    const existing = graph.edges[id]
    const allowedKinds = ['context', 'delegate', 'fork', 'feedback']
    const nextKind = allowedKinds.includes(kind) ? kind : (existing?.kind ?? 'context')
    const nextAutoSync = typeof autoSync === 'boolean' ? autoSync : (existing?.autoSync ?? false)
    const nextTrigger = trigger === 'auto_wake' || trigger === 'manual'
      ? trigger
      : (existing?.trigger ?? (nextKind === 'feedback' ? 'auto_wake' : 'manual'))
    if (nextKind !== 'feedback' && (nextKind === 'delegate' || nextAutoSync)) {
      const otherEdges = existing
        ? Object.fromEntries(Object.entries(graph.edges).filter(([k]) => k !== id))
        : graph.edges
      if (wouldCreateEdgeCycle(otherEdges, fromId, toId)) {
        throw new Error('前向委派连线不能成环；如需从审查回流主决策，请使用「回流边 (feedback)」')
      }
    }

    const incomingCount = Object.values(graph.edges).filter((e) => e.to === toId).length
    const now = Date.now()
    const clampedMaxLoops = Math.max(1, Math.min(10, Math.round(Number(maxLoops) || 3)))
    const edge = existing ?? {
      id,
      from: fromId,
      to: toId,
      kind: nextKind,
      mode: mode === 'full' ? 'full' : 'brief',
      trigger: nextTrigger,
      maxLoops: clampedMaxLoops,
      loopCount: 0,
      order: incomingCount,
      autoSync: nextAutoSync,
      sourceTurns: Array.isArray(sourceTurns) && sourceTurns.length > 0 ? [...new Set(sourceTurns.map(Number).filter(Number.isFinite))].sort((a, b) => a - b) : null,
      forkAtSeq: Number.isFinite(forkAtSeq) ? Number(forkAtSeq) : null,
      lastSyncedAt: null,
      lastSyncedSourceUpdatedAt: null,
      lastContextHash: null,
      lastInjectedBytes: 0,
      createdAt: now,
      updatedAt: now,
    }
    if (existing) {
      if (mode === 'full' || mode === 'brief') edge.mode = mode
      if (kind && allowedKinds.includes(kind)) edge.kind = kind
      if (trigger === 'auto_wake' || trigger === 'manual') edge.trigger = trigger
      if (Number.isFinite(maxLoops)) edge.maxLoops = clampedMaxLoops
      if (typeof autoSync === 'boolean') edge.autoSync = autoSync
      if (sourceTurns !== undefined) {
        edge.sourceTurns = Array.isArray(sourceTurns) && sourceTurns.length > 0
          ? [...new Set(sourceTurns.map(Number).filter(Number.isFinite))].sort((a, b) => a - b)
          : null
      }
      edge.updatedAt = now
    }
    graph.edges[id] = edge
    if (!existing && actor === 'user') {
      const fTitle = graph.nodes[fromId]?.alias || graph.nodes[fromId]?.title || fromId
      const tTitle = graph.nodes[toId]?.alias || graph.nodes[toId]?.title || toId
      this.recordTopologyEvent(workspaceId, {
        kind: 'edge_connected',
        actor: 'user',
        from: fromId,
        to: toId,
        detail: `手动连线：「${fTitle}」->「${tTitle}」(${edge.kind}/${edge.mode})`,
      })
    }
    this.touch(workspaceId, 'connect-edge')
    return edge
  }

  /** Toggle (or explicitly set) an edge between dashed `brief` and solid `full`. */
  toggleEdgeMode(workspaceId, from, to, nextMode = null) {
    const graph = this.getOrCreate(workspaceId)
    const id = edgeIdOf(from, to)
    const edge = graph.edges[id]
    if (!edge) throw new Error(`edge "${id}" not found`)
    edge.mode = nextMode === 'full' || nextMode === 'brief'
      ? nextMode
      : (edge.mode === 'full' ? 'brief' : 'full')
    edge.updatedAt = Date.now()
    this.touch(workspaceId, 'toggle-edge-mode')
    return edge
  }

  updateEdge(workspaceId, from, to, patch = {}) {
    const graph = this.getOrCreate(workspaceId)
    const id = edgeIdOf(from, to)
    const edge = graph.edges[id]
    if (!edge) throw new Error(`edge "${id}" not found`)
    const candidateKind = (patch.kind && ['context', 'delegate', 'fork', 'feedback'].includes(patch.kind))
      ? patch.kind
      : edge.kind
    const candidateAutoSync = typeof patch.autoSync === 'boolean' ? patch.autoSync : edge.autoSync
    if (candidateKind !== 'feedback' && (candidateKind === 'delegate' || candidateAutoSync)) {
      const otherEdges = Object.fromEntries(Object.entries(graph.edges).filter(([k]) => k !== id))
      if (wouldCreateEdgeCycle(otherEdges, edge.from, edge.to)) {
        throw new Error('enabling forward delegate/autoSync on this edge would create a cycle')
      }
    }
    if (patch.mode === 'brief' || patch.mode === 'full') edge.mode = patch.mode
    edge.kind = candidateKind
    if (patch.trigger === 'manual' || patch.trigger === 'auto_wake') edge.trigger = patch.trigger
    if (Number.isFinite(patch.maxLoops)) edge.maxLoops = Math.max(1, Math.min(10, Math.round(Number(patch.maxLoops))))
    if (patch.resetLoopCount === true) edge.loopCount = 0
    edge.autoSync = candidateAutoSync
    if (Number.isFinite(patch.order)) edge.order = Number(patch.order)
    if (patch.sourceTurns !== undefined) {
      edge.sourceTurns = Array.isArray(patch.sourceTurns) && patch.sourceTurns.length > 0
        ? [...new Set(patch.sourceTurns.map(Number).filter(Number.isFinite))].sort((a, b) => a - b)
        : null
    }
    if (patch.curveOffset !== undefined) {
      if (patch.curveOffset === null) {
        edge.curveOffset = null
      } else if (patch.curveOffset && typeof patch.curveOffset === 'object') {
        const ox = Number(patch.curveOffset.x)
        const oy = Number(patch.curveOffset.y)
        if (Number.isFinite(ox) && Number.isFinite(oy)) {
          const next = {
            x: Math.max(-2000, Math.min(2000, Math.round(ox))),
            y: Math.max(-2000, Math.min(2000, Math.round(oy))),
          }
          if (['top', 'bottom', 'left', 'right'].includes(patch.curveOffset.side)) {
            next.side = patch.curveOffset.side
          }
          edge.curveOffset = next
        }
      }
    }
    edge.updatedAt = Date.now()
    this.touch(workspaceId, 'update-edge')
    return edge
  }

  recordEdgeSync(workspaceId, from, to, { sourceUpdatedAt = 0, hash = null, bytes = 0, mode = null } = {}) {
    const graph = this.getOrCreate(workspaceId)
    const id = edgeIdOf(from, to)
    const edge = graph.edges[id]
    if (!edge) return null
    edge.lastSyncedAt = Date.now()
    edge.lastSyncedSourceUpdatedAt = Number(sourceUpdatedAt) || Date.now()
    edge.lastContextHash = hash
    edge.lastInjectedBytes = Number(bytes) || 0
    edge.lastSyncedMode = mode === 'full' || mode === 'brief' ? mode : edge.mode
    edge.updatedAt = edge.lastSyncedAt
    this.touch(workspaceId, 'edge-synced')
    return edge
  }

  disconnectEdge(workspaceId, from, to, actor = 'user') {
    const graph = this.getOrCreate(workspaceId)
    const id = edgeIdOf(from, to)
    const existing = graph.edges[id]
    if (!existing) return false
    delete graph.edges[id]
    if (actor === 'user') {
      const fTitle = graph.nodes[existing.from]?.alias || graph.nodes[existing.from]?.title || existing.from
      const tTitle = graph.nodes[existing.to]?.alias || graph.nodes[existing.to]?.title || existing.to
      this.recordTopologyEvent(workspaceId, {
        kind: 'edge_disconnected',
        actor: 'user',
        from: existing.from,
        to: existing.to,
        detail: `手动断开连线：「${fTitle}」-x->「${tTitle}」(${existing.kind})`,
      })
    }
    this.touch(workspaceId, 'disconnect-edge')
    return true
  }

  /** Upsert or delete a T3-Code-style CanvasGroup. */
  upsertGroup(workspaceId, group = {}) {
    const graph = this.getOrCreate(workspaceId)
    const id = typeof group.id === 'string' && group.id.trim().length > 0
      ? group.id.trim()
      : `grp-${graph.nextGroupSeq++}`
    const existing = graph.groups[id]
    const now = Date.now()
    graph.groups[id] = {
      id,
      title: clip(group.title || existing?.title || '编排分组', 40),
      color: typeof group.color === 'string' && group.color.trim() ? group.color.trim() : (existing?.color ?? 'accent'),
      collapsed: typeof group.collapsed === 'boolean' ? group.collapsed : (existing?.collapsed ?? false),
      parentGroupId: group.parentGroupId !== undefined ? (group.parentGroupId ? String(group.parentGroupId) : null) : (existing?.parentGroupId ?? null),
      runId: group.runId !== undefined ? (group.runId ? String(group.runId) : null) : (existing?.runId ?? null),
      depth: Number.isFinite(group.depth) ? Math.max(0, Math.round(group.depth)) : (existing?.depth ?? 0),
      createdAt: existing?.createdAt ?? now,
    }
    this.touch(workspaceId, 'upsert-group')
    return graph.groups[id]
  }

  deleteGroup(workspaceId, groupId) {
    const graph = this.getOrCreate(workspaceId)
    if (!graph.groups[groupId]) return false
    delete graph.groups[groupId]
    for (const node of Object.values(graph.nodes)) {
      if (node.groupId === groupId) node.groupId = null
    }
    this.touch(workspaceId, 'delete-group')
    return true
  }

  /** Deterministic layered DAG layout that respects `dag-lr` or `dag-tb`. */
  autoLayout(workspaceId, mode = 'dag-lr') {
    const graph = this.getOrCreate(workspaceId)
    graph.layoutMode = mode === 'dag-tb' ? 'dag-tb' : 'dag-lr'
    const visible = Object.values(graph.nodes).filter((n) => !n.hiddenOnCanvas)
    if (visible.length === 0) return graph

    const COL_STEP_X = DEFAULT_NODE_W + 136
    const ROW_STEP_Y = DEFAULT_NODE_H + 56
    const BLOCK_GAP = 108
    const MARGIN_X = 56
    const MARGIN_Y = 56

    // 1. Partition visible nodes into strictly disjoint clusters so a group's
    //    bounding box NEVER swallows ungrouped ordinary nodes.
    const groupedMap = new Map()
    const ungrouped = []
    for (const n of visible) {
      if (n.groupId && graph.groups?.[n.groupId]) {
        if (!groupedMap.has(n.groupId)) groupedMap.set(n.groupId, [])
        groupedMap.get(n.groupId).push(n)
      } else {
        ungrouped.push(n)
      }
    }

    const clusters = []
    // Active run's group first, then other groups by createdAt.
    const activeLeadId = graph.activeRunId ? graph.runs?.[graph.activeRunId]?.leadNodeId : null
    const groupEntries = [...groupedMap.entries()].sort(([gidA, nodesA], [gidB, nodesB]) => {
      const aActive = activeLeadId && nodesA.some((n) => n.id === activeLeadId) ? 0 : 1
      const bActive = activeLeadId && nodesB.some((n) => n.id === activeLeadId) ? 0 : 1
      if (aActive !== bActive) return aActive - bActive
      return (graph.groups[gidA]?.createdAt || 0) - (graph.groups[gidB]?.createdAt || 0)
    })
    for (const [groupId, nodes] of groupEntries) {
      clusters.push({ kind: 'group', groupId, nodes })
    }

    // Partition ungrouped nodes by undirected connected components (edges within ungrouped only).
    const ungroupedById = new Map(ungrouped.map((n) => [n.id, n]))
    const adj = new Map(ungrouped.map((n) => [n.id, new Set()]))
    for (const edge of Object.values(graph.edges)) {
      if (ungroupedById.has(edge.from) && ungroupedById.has(edge.to)) {
        adj.get(edge.from).add(edge.to)
        adj.get(edge.to).add(edge.from)
      }
    }
    const visited = new Set()
    const isolated = []
    for (const n of ungrouped) {
      if (visited.has(n.id)) continue
      const comp = []
      const stack = [n.id]
      visited.add(n.id)
      while (stack.length > 0) {
        const cur = stack.pop()
        comp.push(ungroupedById.get(cur))
        for (const nb of adj.get(cur) ?? []) {
          if (!visited.has(nb)) { visited.add(nb); stack.push(nb) }
        }
      }
      if (comp.length >= 2) clusters.push({ kind: 'connected', nodes: comp })
      else isolated.push(comp[0])
    }
    if (isolated.length > 0) {
      clusters.push({ kind: 'isolated', nodes: isolated })
    }

    // 2. Layout each cluster inside its own isolated band along Y (dag-lr) or X (dag-tb).
    let cursorPrimary = MARGIN_Y
    let cursorCross = MARGIN_X

    const roleOrder = { decision: 0, architect: 1, implementer: 2, researcher: 3, tester: 4, reviewer: 5, general: 6 }

    for (const cluster of clusters) {
      if (cluster.kind === 'isolated') {
        const sorted = [...cluster.nodes].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        const cols = Math.min(3, sorted.length)
        const rows = Math.ceil(sorted.length / cols)
        sorted.forEach((node, idx) => {
          const col = idx % cols
          const row = Math.floor(idx / cols)
          if (graph.layoutMode === 'dag-lr') {
            node.x = MARGIN_X + col * (DEFAULT_NODE_W + 48)
            node.y = cursorPrimary + row * ROW_STEP_Y
          } else {
            node.x = cursorCross + col * (DEFAULT_NODE_W + 48)
            node.y = MARGIN_Y + row * ROW_STEP_Y
          }
          node.pinnedPosition = false
        })
        if (graph.layoutMode === 'dag-lr') {
          cursorPrimary += rows * ROW_STEP_Y + BLOCK_GAP - 40
        } else {
          cursorCross += cols * (DEFAULT_NODE_W + 48) + BLOCK_GAP
        }
        continue
      }

      // Topological layering strictly within this cluster (ignoring feedback edges).
      const memberSet = new Set(cluster.nodes.map((n) => n.id))
      const indeg = new Map(cluster.nodes.map((n) => [n.id, 0]))
      const out = new Map(cluster.nodes.map((n) => [n.id, []]))
      for (const edge of Object.values(graph.edges)) {
        if (edge.kind === 'feedback' || !memberSet.has(edge.from) || !memberSet.has(edge.to)) continue
        indeg.set(edge.to, indeg.get(edge.to) + 1)
        out.get(edge.from).push(edge.to)
      }

      const level = new Map()
      const queue = cluster.nodes
        .filter((n) => indeg.get(n.id) === 0)
        .sort((a, b) => (roleOrder[a.role || 'general'] ?? 6) - (roleOrder[b.role || 'general'] ?? 6) || (a.createdAt || 0) - (b.createdAt || 0))
        .map((n) => n.id)
      for (const id of queue) level.set(id, 0)
      const remaining = new Map(indeg)
      let qi = 0
      while (qi < queue.length) {
        const id = queue[qi++]
        const lv = level.get(id) ?? 0
        for (const next of out.get(id) ?? []) {
          level.set(next, Math.max(level.get(next) ?? 0, lv + 1))
          remaining.set(next, (remaining.get(next) ?? 1) - 1)
          if (remaining.get(next) === 0) queue.push(next)
        }
      }
      for (const n of cluster.nodes) {
        if (!level.has(n.id)) level.set(n.id, 0)
      }

      const buckets = new Map()
      for (const n of cluster.nodes) {
        const lv = level.get(n.id)
        if (!buckets.has(lv)) buckets.set(lv, [])
        buckets.get(lv).push(n)
      }
      const sortedLevels = [...buckets.keys()].sort((a, b) => a - b)
      const maxPerCol = Math.max(1, ...sortedLevels.map((lv) => buckets.get(lv).length))
      const blockSpanY = (maxPerCol - 1) * ROW_STEP_Y
      const blockSpanX = (maxPerCol - 1) * (DEFAULT_NODE_W + 52)

      for (const lv of sortedLevels) {
        const colNodes = buckets.get(lv).sort((a, b) => (roleOrder[a.role || 'general'] ?? 6) - (roleOrder[b.role || 'general'] ?? 6) || (a.createdAt || 0) - (b.createdAt || 0))
        const colSpanY = (colNodes.length - 1) * ROW_STEP_Y
        const colSpanX = (colNodes.length - 1) * (DEFAULT_NODE_W + 52)
        const offsetY = Math.round((blockSpanY - colSpanY) / 2)
        const offsetX = Math.round((blockSpanX - colSpanX) / 2)
        colNodes.forEach((node, idx) => {
          if (graph.layoutMode === 'dag-lr') {
            node.x = MARGIN_X + lv * COL_STEP_X
            node.y = cursorPrimary + offsetY + idx * ROW_STEP_Y
          } else {
            node.x = cursorCross + offsetX + idx * (DEFAULT_NODE_W + 52)
            node.y = MARGIN_Y + lv * (DEFAULT_NODE_H + 64)
          }
          node.pinnedPosition = false
        })
      }

      if (graph.layoutMode === 'dag-lr') {
        cursorPrimary += maxPerCol * ROW_STEP_Y + BLOCK_GAP - 40
      } else {
        cursorCross += maxPerCol * (DEFAULT_NODE_W + 52) + BLOCK_GAP
      }
    }

    // 3. Preserve left-to-right (or top-to-bottom) flow for cross-cluster edges
    //    without altering the isolated cluster band (Y in dag-lr / X in dag-tb).
    const crossEdges = Object.values(graph.edges).filter(
      (e) => e.kind !== 'feedback' && graph.nodes[e.from] && graph.nodes[e.to] && !graph.nodes[e.from].hiddenOnCanvas && !graph.nodes[e.to].hiddenOnCanvas,
    )
    for (let pass = 0; pass < visible.length && crossEdges.length > 0; pass += 1) {
      let moved = false
      for (const edge of crossEdges) {
        const fromNode = graph.nodes[edge.from]
        const toNode = graph.nodes[edge.to]
        if (fromNode.groupId === toNode.groupId) continue
        if (graph.layoutMode === 'dag-lr') {
          const minX = fromNode.x + COL_STEP_X
          if (toNode.x < minX) { toNode.x = minX; moved = true }
        } else {
          const minY = fromNode.y + DEFAULT_NODE_H + 64
          if (toNode.y < minY) { toNode.y = minY; moved = true }
        }
      }
      if (!moved) break
    }

    this.touch(workspaceId, 'auto-layout')
    return graph
  }

  /** Find all workspace graphs containing active edges originating from `sessionId`. */
  findDownstreamEdgesFromSession(sessionId) {
    this.ensureHydrated()
    const sourceNodeId = sessionNodeId(sessionId)
    const hits = []
    for (const [workspaceId, graph] of this.graphs.entries()) {
      const fromNode = graph.nodes[sourceNodeId]
      if (!fromNode || fromNode.hiddenOnCanvas) continue
      for (const edge of Object.values(graph.edges)) {
        if (edge.from !== sourceNodeId) continue
        const toNode = graph.nodes[edge.to]
        if (!toNode || toNode.hiddenOnCanvas) continue
        hits.push({ workspaceId, edge })
      }
    }
    return hits
  }

  /** Check whether targetSessionId is granted `full` read access to sourceSessionId on any canvas. */
  edgeModeBetween(sourceSessionId, targetSessionId) {
    this.ensureHydrated()
    const from = sessionNodeId(sourceSessionId)
    const to = sessionNodeId(targetSessionId)
    let best = null
    for (const graph of this.graphs.values()) {
      const edge = graph.edges[edgeIdOf(from, to)]
      if (!edge) continue
      if (graph.nodes[from]?.hiddenOnCanvas || graph.nodes[to]?.hiddenOnCanvas) continue
      if (edge.mode === 'full') return 'full'
      best = 'brief'
    }
    return best
  }

  /** Return all upstream active edges targeting `targetSessionId` across graphs. */
  incomingEdgesForSession(targetSessionId) {
    this.ensureHydrated()
    const to = sessionNodeId(targetSessionId)
    const list = []
    for (const [workspaceId, graph] of this.graphs.entries()) {
      if (graph.nodes[to]?.hiddenOnCanvas) continue
      for (const edge of Object.values(graph.edges)) {
        if (edge.to !== to) continue
        const fromNode = graph.nodes[edge.from]
        if (!fromNode || fromNode.hiddenOnCanvas) continue
        list.push({ workspaceId, edge, fromNode })
      }
    }
    return list.sort((a, b) => (a.edge.order ?? 0) - (b.edge.order ?? 0))
  }

  /** Set workspace-level automation mode ('manual' | 'semi_auto' | 'full_auto'). */
  setAutomationMode(workspaceId, mode) {
    if (!['manual', 'semi_auto', 'full_auto'].includes(mode)) {
      throw new Error(`invalid automationMode "${mode}"`)
    }
    const graph = this.getOrCreate(workspaceId)
    graph.automationMode = mode
    if (graph.activeRunId && graph.runs?.[graph.activeRunId]) {
      graph.runs[graph.activeRunId].automationMode = mode
      graph.runs[graph.activeRunId].updatedAt = Date.now()
    }
    this.touch(workspaceId, 'set-automation-mode')
    return mode
  }

  /** Locate the primary workspace graph + node + runs for a DSH sessionId.
   *  Supports nested nodes that are simultaneously a child run's `leadNodeId`
   *  and a parent run's worker (`owningRun`). */
  findSessionNodeContext(sessionId) {
    this.ensureHydrated()
    const nid = sessionNodeId(sessionId)
    let best = null
    let bestScore = -1
    for (const [workspaceId, graph] of this.graphs.entries()) {
      const node = graph.nodes[nid]
      if (!node || node.hiddenOnCanvas) continue
      const leadRun = this.findRunForLead(workspaceId, nid)
      const owningRun = this.findOwningRunForNode(workspaceId, nid)
      const activeRun = leadRun || owningRun || (graph.activeRunId ? (graph.runs?.[graph.activeRunId] ?? null) : null)
      let score = node.kind === 'session' ? 10 : 1
      if (leadRun) score += 120
      else if (owningRun) score += 100
      else if (activeRun && !['completed', 'stopped'].includes(activeRun.status)) score += 5
      if (score > bestScore) {
        bestScore = score
        best = { workspaceId, graph, node, activeRun, leadRun, owningRun }
      }
    }
    return best
  }

  /** Return all currently active (non-completed/stopped) runs in a workspace. */
  getActiveRuns(workspaceId) {
    const graph = this.getOrCreate(workspaceId)
    const ids = Array.isArray(graph.activeRunIds) ? [...graph.activeRunIds] : []
    if (graph.activeRunId && !ids.includes(graph.activeRunId)) ids.unshift(graph.activeRunId)
    return ids
      .map((rid) => graph.runs?.[rid])
      .filter((r) => r && !['completed', 'stopped'].includes(r.status))
  }

  /** Return a specific run by id, or null. */
  findRunById(workspaceId, runId) {
    if (!runId) return null
    const graph = this.getOrCreate(workspaceId)
    return graph.runs?.[String(runId)] ?? null
  }

  /** Return the active run led by `leadNodeId`, or null. */
  findRunForLead(workspaceId, leadNodeId) {
    const lid = String(leadNodeId ?? '').trim()
    if (!lid) return null
    const runs = this.getActiveRuns(workspaceId)
    return runs.find((r) => r.leadNodeId === lid) ?? null
  }

  /** Return the active run that tracks `nodeId` as a worker or reviewer, or null. */
  findOwningRunForNode(workspaceId, nodeId) {
    const nid = String(nodeId ?? '').trim()
    if (!nid) return null
    const runs = this.getActiveRuns(workspaceId)
    return runs.find((r) => (
      (r.roundTracker?.expectedWorkerIds ?? []).includes(nid)
      || (r.roundTracker?.reviewerNodeIds ?? []).includes(nid)
    )) ?? null
  }

  /** Return all child runs (active or optionally all) whose `parentRunId` matches. */
  findChildRuns(workspaceId, parentRunId, { activeOnly = true } = {}) {
    const pid = String(parentRunId ?? '').trim()
    if (!pid) return []
    const graph = this.getOrCreate(workspaceId)
    return Object.values(graph.runs ?? {}).filter((r) => (
      r && r.parentRunId === pid && (!activeOnly || !['completed', 'stopped'].includes(r.status))
    ))
  }

  /** Track a run id as active on this workspace graph. */
  registerActiveRun(workspaceId, runId, { focus = true } = {}) {
    const graph = this.getOrCreate(workspaceId)
    const rid = String(runId ?? '').trim()
    if (!rid || !graph.runs?.[rid]) return
    if (!Array.isArray(graph.activeRunIds)) graph.activeRunIds = []
    if (!graph.activeRunIds.includes(rid)) graph.activeRunIds.push(rid)
    if (focus || !graph.activeRunId) graph.activeRunId = rid
  }

  /** Remove a finished/stopped run id from `activeRunIds` and adjust focus `activeRunId` if needed. */
  unregisterActiveRun(workspaceId, runId) {
    const graph = this.getOrCreate(workspaceId)
    const rid = String(runId ?? '').trim()
    if (Array.isArray(graph.activeRunIds)) {
      graph.activeRunIds = graph.activeRunIds.filter((id) => id !== rid)
    }
    if (graph.activeRunId === rid) {
      const remaining = this.getActiveRuns(workspaceId)
      graph.activeRunId = remaining[0]?.id ?? rid
    }
  }

  /** Return the currently focused orchestration run for one workspace, or null. */
  getActiveRun(workspaceId) {
    const graph = this.getOrCreate(workspaceId)
    if (graph.activeRunId && graph.runs?.[graph.activeRunId]) return graph.runs[graph.activeRunId]
    const active = this.getActiveRuns(workspaceId)
    return active[0] ?? null
  }
}
