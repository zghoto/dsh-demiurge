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

import { compileEdgeContext } from './context-compiler.mjs'
import { plannedNodeId, sessionIdFromNodeId, sessionNodeId } from './store.mjs'
import { clip, ensureSessionNodeId } from './utils.mjs'

export const DEFAULT_MAX_ROUNDS = 3
export const DEFAULT_MAX_AUTO_NODES = 5

const ALLOWED_WORKER_ROLES = new Set(['implementer', 'researcher', 'tester'])

function applyRoutingDefault(provider, model, policyEntry) {
  const hasExplicitProvider = typeof provider === 'string' && provider.trim().length > 0 && provider.trim() !== 'dsh'
  const hasExplicitModel = typeof model === 'string' && model.trim().length > 0
  if (hasExplicitProvider || hasExplicitModel) {
    return {
      provider: typeof provider === 'string' && provider.trim() ? provider.trim() : 'dsh',
      model: hasExplicitModel ? model.trim() : null,
    }
  }
  if (policyEntry && typeof policyEntry === 'object') {
    return {
      provider: typeof policyEntry.provider === 'string' && policyEntry.provider.trim() ? policyEntry.provider.trim() : 'dsh',
      model: typeof policyEntry.model === 'string' && policyEntry.model.trim() ? policyEntry.model.trim() : null,
    }
  }
  return { provider: 'dsh', model: null }
}

function sanitizeWorkers(workers = [], workspaceId, routingPolicy = null) {
  return (Array.isArray(workers) ? workers : []).slice(0, 8).map((w, idx) => {
    const route = applyRoutingDefault(w?.provider, w?.model, routingPolicy?.worker)
    return {
      tempId: String(w?.tempId || `W${idx + 1}`),
      reuseNodeId: w?.reuseNodeId ? ensureSessionNodeId(w.reuseNodeId) : null,
      title: clip(w?.title || `执行任务 ${idx + 1}`, 60),
      role: ALLOWED_WORKER_ROLES.has(w?.role) ? w.role : 'implementer',
      targetWorkspaceId: w?.targetWorkspaceId ? String(w.targetWorkspaceId) : workspaceId,
      provider: route.provider,
      model: route.model,
      isolation: w?.isolation === 'worktree' ? 'worktree' : 'shared',
      prompt: String(w?.prompt ?? '').trim() || clip(w?.title || '执行任务', 200),
      contextMode: w?.contextMode === 'full' ? 'full' : 'brief',
    }
  })
}

function sanitizeReviewer(reviewer, routingPolicy = null) {
  if (!reviewer || typeof reviewer !== 'object') return null
  const route = applyRoutingDefault(reviewer?.provider, reviewer?.model, routingPolicy?.reviewer)
  return {
    reuseNodeId: reviewer.reuseNodeId ? ensureSessionNodeId(reviewer.reuseNodeId) : null,
    title: clip(reviewer.title || '审查节点', 60),
    provider: route.provider,
    model: route.model,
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

  /** Start (or replace) a closed-loop orchestration run led by `leadNodeId`. */
  startRun(workspaceId, {
    leadNodeId,
    goal = '',
    automationMode = null,
    maxRounds = DEFAULT_MAX_ROUNDS,
    maxAutoNodes = DEFAULT_MAX_AUTO_NODES,
  }) {
    const graph = this.store.getOrCreate(workspaceId)
    const leadId = ensureSessionNodeId(leadNodeId)
    const leadNode = graph.nodes[leadId]
    if (!leadNode) throw new Error(`lead decision node "${leadId}" not found`)

    // Ensure the lead node carries the `decision` role.
    if (leadNode.role !== 'decision') leadNode.role = 'decision'
    leadNode.orchestrationState = 'running'
    leadNode.hiddenOnCanvas = false

    // Reset feedback edge loop counters for the fresh run.
    for (const edge of Object.values(graph.edges)) {
      if (edge.kind === 'feedback') edge.loopCount = 0
    }

    const now = Date.now()
    const runId = `run-${graph.nextRunSeq++}`
    const mode = ['manual', 'semi_auto', 'full_auto'].includes(automationMode)
      ? automationMode
      : (graph.automationMode || 'semi_auto')
    graph.automationMode = mode

    const run = {
      id: runId,
      workspaceId,
      leadNodeId: leadId,
      goal: clip(goal || leadNode.title || '闭环编排任务', 600),
      automationMode: mode,
      round: 1,
      maxRounds: Math.max(1, Math.min(10, Math.round(Number(maxRounds) || DEFAULT_MAX_ROUNDS))),
      maxAutoNodes: Math.max(1, Math.min(12, Math.round(Number(maxAutoNodes ?? graph.routingPolicy?.maxAutoNodes) || DEFAULT_MAX_AUTO_NODES))),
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
    graph.activeRunId = runId
    this.onLedger({ kind: 'ws-run-started', workspaceId, runId, leadNodeId: leadId, mode })
    this.store.touch(workspaceId, 'run-started')
    return run
  }

  /** Ensure an active run exists for a decision node before accepting a proposal. */
  ensureRunForLead(workspaceId, leadNodeId, goal = '') {
    const active = this.store.getActiveRun(workspaceId)
    if (active && !['completed', 'stopped'].includes(active.status)) {
      return active
    }
    return this.startRun(workspaceId, { leadNodeId, goal })
  }

  /** Pause, resume, or emergency-stop the active run. */
  controlRun(workspaceId, action, { maxRounds = null } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const run = this.store.getActiveRun(workspaceId)
    if (!run) throw new Error('当前项目没有活跃的闭环编排任务')

    if (action === 'stop') {
      run.status = 'stopped'
      this.store.clearPlannedNodes(workspaceId)
      appendTimeline(run, { event: 'run_stopped', detail: '用户急停，已阻断全部后续自动流转并清理未审批草稿节点' })
    } else if (action === 'pause') {
      if (run.status === 'completed' || run.status === 'stopped') {
        throw new Error('当前编排任务已结束，无法暂停')
      }
      run.status = 'paused'
      appendTimeline(run, { event: 'run_paused', detail: '已暂停自动流转' })
    } else if (action === 'resume') {
      if (run.status === 'completed') {
        throw new Error('已结案的编排任务不能直接恢复，请启动新闭环')
      }
      if (Number.isFinite(maxRounds) && maxRounds > run.maxRounds) {
        run.maxRounds = Math.min(10, Math.round(Number(maxRounds)))
      }
      if (run.round >= run.maxRounds) {
        run.maxRounds = Math.min(10, run.round + 1)
      }
      // Keep feedback edges' maxLoops aligned so resume doesn't immediately re-trip circuit breaker.
      for (const edge of Object.values(graph.edges)) {
        if (edge.kind === 'feedback') {
          edge.maxLoops = Math.max(Number(edge.maxLoops) || 0, run.maxRounds)
        }
      }
      run.status = run.activePlan?.status === 'pending' ? 'awaiting_approval' : 'executing'
      appendTimeline(run, { event: 'run_resumed', detail: `恢复编排（最大轮次 ${run.maxRounds}）` })
    } else if (action === 'finish') {
      run.status = 'completed'
      const lead = graph.nodes[run.leadNodeId]
      if (lead) lead.orchestrationState = 'completed'
      appendTimeline(run, { event: 'run_completed', nodeId: run.leadNodeId, detail: '手动结案' })
    } else {
      throw new Error(`unknown run control action "${action}"`)
    }
    run.updatedAt = Date.now()
    this.onLedger({ kind: `ws-run-${action}`, workspaceId, runId: run.id, status: run.status })
    this.store.touch(workspaceId, `run-${action}`)
    return run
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
  }) {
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

      const policy = graph.routingPolicy || null
      const sanitizedWorkers = sanitizeWorkers(workers, workspaceId, policy)
      const sanitizedReviewer = sanitizeReviewer(reviewer, policy)

      const proposal = {
        id: `plan-${graph.nextPlanSeq++}`,
        runId: run.id,
        proposedByNodeId: leadId,
        rationale: clip(rationale, 600),
        workers: sanitizedWorkers,
        reviewer: sanitizedReviewer,
        status: 'pending',
        createdAt: Date.now(),
      }

      // Clear any stale draft cards from an earlier unapproved proposal so the canvas stays clean.
      this.store.clearPlannedNodes(workspaceId)

      run.activePlan = proposal
      run.status = 'awaiting_approval'
      run.updatedAt = Date.now()
      appendTimeline(run, {
        event: 'plan_proposed',
        nodeId: leadId,
        detail: `${sanitizedWorkers.length} 个执行节点${sanitizedReviewer ? ' + 1 个审查节点' : ''}`,
      })
      this.store.touch(workspaceId, 'plan-proposed')

      const newWorkerCount = sanitizedWorkers.filter((w) => !w.reuseNodeId).length
      const newReviewerCount = sanitizedReviewer && !sanitizedReviewer.reuseNodeId ? 1 : 0
      const newCreateCount = newWorkerCount + newReviewerCount
      const effectiveMaxAuto = Number(run.maxAutoNodes ?? policy?.maxAutoNodes ?? DEFAULT_MAX_AUTO_NODES)
      if (run.automationMode === 'full_auto' && newCreateCount <= effectiveMaxAuto) {
        const applied = await this._approvePlanLocked(workspaceId, { proposalId: proposal.id })
        return { proposal: applied.proposal, run: applied.run, autoApplied: true, created: applied.created, plannedNodeIds: [] }
      }

      // In `semi_auto` (审批建点) or over-limit `full_auto`, materialize editable draft cards
      // directly on the canvas so the user can inspect, tweak models, and approve node-by-node.
      const plannedNodeIds = this._materializeDraftCardsOnCanvas(workspaceId, run, proposal)

      return {
        proposal,
        run,
        autoApplied: false,
        plannedNodeIds,
        reason: run.automationMode === 'full_auto' && newCreateCount > effectiveMaxAuto
          ? `新建节点数 (${newCreateCount}) 超过自动建点安全上限 (${effectiveMaxAuto})，已在画布生成草稿卡片等待逐个审批`
          : '已在画布生成待审批草稿卡片，可逐个修改模型/指令并点击「批准并执行」',
      }
    })
  }

  /** Place editable `planned-node` draft cards + preview edges on the canvas for a pending proposal. */
  _materializeDraftCardsOnCanvas(workspaceId, run, proposal) {
    const graph = this.store.getOrCreate(workspaceId)
    const leadNode = graph.nodes[run.leadNodeId]
    const group = this.store.upsertGroup(workspaceId, { title: `${clip(run.goal, 22)} · 第${run.round}轮` })
    if (leadNode && !leadNode.groupId) leadNode.groupId = group.id

    const leadX = leadNode?.x ?? 56
    const leadY = leadNode?.y ?? 56
    const workerDraftIds = []
    const plannedNodeIds = []
    const placedSlots = []

    const pickNonOverlappingPos = (preferredX, preferredY) => {
      const collides = (cx, cy) => {
        for (const n of Object.values(graph.nodes ?? {})) {
          if (!n || n.hiddenOnCanvas || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue
          if (Math.abs(n.x - cx) < 276 && Math.abs(n.y - cy) < 156) return true
        }
        return placedSlots.some((p) => Math.abs(p.x - cx) < 276 && Math.abs(p.y - cy) < 156)
      }
      if (!collides(preferredX, preferredY)) {
        placedSlots.push({ x: preferredX, y: preferredY })
        return { x: preferredX, y: preferredY }
      }
      let y = preferredY
      for (let step = 0; step < 20; step += 1) {
        y += 172
        if (!collides(preferredX, y)) {
          placedSlots.push({ x: preferredX, y })
          return { x: preferredX, y }
        }
      }
      return this.store.nextFreeSlot(graph, placedSlots)
    }

    for (let i = 0; i < proposal.workers.length; i += 1) {
      const w = proposal.workers[i]
      const draftId = plannedNodeId(proposal.id, w.tempId)
      const targetWs = this.catalog.getWorkspace(w.targetWorkspaceId || workspaceId)
      const pos = pickNonOverlappingPos(leadX + 336, leadY + i * 172)
      this.store.upsertPlannedNode(workspaceId, {
        id: draftId,
        planId: proposal.id,
        tempId: w.tempId,
        reuseNodeId: w.reuseNodeId,
        targetWorkspaceId: w.targetWorkspaceId || workspaceId,
        targetWorkspaceTitle: targetWs?.title || w.targetWorkspaceId || graph.title || workspaceId,
        title: w.title,
        role: w.role,
        provider: w.provider,
        model: w.model,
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

    let reviewerDraftId = null
    if (proposal.reviewer) {
      const rev = proposal.reviewer
      reviewerDraftId = plannedNodeId(proposal.id, 'REV')
      const revPos = pickNonOverlappingPos(
        leadX + 672,
        leadY + Math.max(0, Math.round((proposal.workers.length - 1) * 86)),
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
        isolation: 'shared',
        prompt: rev.criteria,
        reviewCriteria: rev.criteria,
        contextMode: rev.contextMode,
        groupId: group.id,
        x: revPos.x,
        y: revPos.y,
      })
      for (const wDraftId of workerDraftIds) {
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
      for (const wDraftId of workerDraftIds) {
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

    run.roundTracker = {
      expectedWorkerIds: [...workerDraftIds],
      completedWorkerIds: [],
      blockedWorkerIds: [],
      reviewerNodeIds: reviewerDraftId ? [reviewerDraftId] : [],
      triggeredTargets: [],
    }
    this.store.touch(workspaceId, 'draft-cards-materialized')
    return plannedNodeIds
  }

  /** Reject a pending plan proposal and clear its draft cards. */
  rejectPlan(workspaceId, { reason = '' } = {}) {
    const run = this.store.getActiveRun(workspaceId)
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
    const run = this.store.getActiveRun(workspaceId)
    if (run?.activePlan && run.activePlan.id === node.planId) {
      if (node.tempId === 'REV' && run.activePlan.reviewer) {
        run.activePlan.reviewer = {
          ...run.activePlan.reviewer,
          title: node.title,
          provider: node.route?.providerId || 'dsh',
          model: node.route?.model ?? null,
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
    const run = this.store.getActiveRun(workspaceId)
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
    const run = this.store.getActiveRun(workspaceId)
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
      // Targeted rework: remove draft card and wake the reused real session node.
      reused = true
      realNodeId = existingReuse.id
      this.store.removePlannedNode(workspaceId, nid)
      existingReuse.role = draft.role || existingReuse.role || 'implementer'
      existingReuse.lastHandoff = null
      existingReuse.hiddenOnCanvas = false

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
        existingReuse.orchestrationState = 'running'
        this.store.connectEdge(workspaceId, {
          from: run.leadNodeId,
          to: realNodeId,
          mode: draft.contextMode === 'full' ? 'full' : 'brief',
          kind: 'delegate',
          trigger: 'manual',
        })
        await this.bridge.deliverMessage(
          existingReuse.sessionId,
          `[主决策节点 · 第 ${run.round} 轮返工指令]\n${draft.prompt}\n\n完成后请调用工具 \`ws_submit_handoff\` 提交修改结果。`,
          { mode: 'wake', form: 'delegate', summary: `第${run.round}轮返工` },
        )
      }
    } else {
      const targetWsId = draft.sourceWorkspaceId || workspaceId
      const promptText = isReviewer
        ? '' // Wait for Fan-in barrier before waking reviewer.
        : `${draft.prompt}\n\n（注意：完成分配任务后——即使本轮是「待命 / 无需改动 / 跳过」状态——也务必调用工具 \`ws_submit_handoff\` 提交结构化结果，否则下游审查节点会一直等待汇聚。）`

      const res = await this.bridge.createOrchestratedSessions({
        workspaceId,
        targetWorkspaceId: isReviewer ? workspaceId : targetWsId,
        title: draft.title,
        prompt: promptText,
        provider: draft.route?.providerId || 'dsh',
        model: draft.route?.model || null,
        role: isReviewer ? 'reviewer' : (draft.role || 'implementer'),
        isolation: isReviewer ? 'shared' : (draft.isolation === 'worktree' ? 'worktree' : 'shared'),
        groupId: draft.groupId || null,
        upstreamEdges: isReviewer ? [] : [{ from: run.leadNodeId, mode: draft.contextMode === 'full' ? 'full' : 'brief' }],
        x: draft.x,
        y: draft.y,
      })
      const first = res.sessions[0]
      if (!first) throw new Error('未能创建真实会话节点')
      realNodeId = first.nodeId
      const promoted = this.store.promotePlannedNode(workspaceId, nid, realNodeId)
      if (promoted) {
        promoted.lastHandoff = null
        if (isReviewer) {
          promoted.role = 'reviewer'
          promoted.joinPolicy = 'on_all_upstream'
          promoted.orchestrationState = 'waiting_upstream'
          promoted.reviewCriteria = draft.reviewCriteria || draft.prompt
        } else {
          promoted.orchestrationState = 'running'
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
    return { draftId: nid, nodeId: realNodeId, isReviewer, reused, remainingDrafts: remainingDrafts.length, run }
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
          `[主决策节点 · 手动派发任务]\n${taskPrompt}\n\n完成后请调用工具 \`ws_submit_handoff\` 提交结果。`,
          { mode: 'wake', form: 'delegate', summary: clip(taskPrompt, 48) },
        )
        target.orchestrationState = 'running'
        target.lastHandoff = null
        if (!run.roundTracker.expectedWorkerIds.includes(targetId)) {
          run.roundTracker.expectedWorkerIds.push(targetId)
        }
        dispatched.push({ nodeId: targetId, sessionId: target.sessionId, title: target.alias || target.title })
      }
      if (dispatched.length === 0) {
        throw new Error('未找到可派发的有效真实会话节点，请先在画布上创建节点并连线')
      }
      run.status = 'executing'
      run.updatedAt = Date.now()
      appendTimeline(run, { event: 'manual_dispatched', nodeId: leadId, detail: `已向 ${dispatched.length} 个既有节点派发任务` })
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
    const run = this.store.getActiveRun(workspaceId)
    if (!run?.activePlan) throw new Error('当前没有待审批的规划草案')
    if (proposalId && run.activePlan.id !== proposalId) {
      throw new Error(`规划 ID 不匹配 (${proposalId})`)
    }
    const proposal = run.activePlan
    if (proposal.status !== 'pending') {
      throw new Error(`规划草案 ${proposal.id} 当前状态为 ${proposal.status}，无法重复批准`)
    }
    if (Array.isArray(editedWorkers) && editedWorkers.length > 0) {
      proposal.workers = sanitizeWorkers(editedWorkers, workspaceId, graph.routingPolicy)
    }
    if (editedReviewer !== undefined) {
      proposal.reviewer = sanitizeReviewer(editedReviewer, graph.routingPolicy)
    }
    if (!Array.isArray(proposal.workers) || proposal.workers.length === 0) {
      throw new Error('规划至少需要包含 1 个执行节点')
    }

    // Lock proposal state immediately to prevent double-submit or re-entry.
    proposal.status = 'applying'
    // Clear any draft cards so approving the whole plan cleanly replaces them with real sessions.
    this.store.clearPlannedNodes(workspaceId, proposal.id)
    this.store.touch(workspaceId, 'plan-applying')

    const leadNode = graph.nodes[run.leadNodeId]
    const hasNewNodes = proposal.workers.some((w) => !w.reuseNodeId || !graph.nodes[w.reuseNodeId])
      || Boolean(proposal.reviewer && (!proposal.reviewer.reuseNodeId || !graph.nodes[proposal.reviewer.reuseNodeId]))
    const group = hasNewNodes
      ? this.store.upsertGroup(workspaceId, { title: `${clip(run.goal, 22)} · 第${run.round}轮` })
      : null
    if (group && leadNode && !leadNode.groupId) leadNode.groupId = group.id

    const leadX = leadNode?.x ?? 60
    const leadY = leadNode?.y ?? 80
    const workerNodeIds = []
    const created = []

    try {
      // 1. Materialize or reuse workers
      for (let i = 0; i < proposal.workers.length; i += 1) {
        const w = proposal.workers[i]
        const existingReuse = w.reuseNodeId ? graph.nodes[w.reuseNodeId] : null
        if (existingReuse && existingReuse.sessionId) {
          // Targeted rework: reuse existing session with full history & worktree intact.
          existingReuse.role = w.role || existingReuse.role || 'implementer'
          existingReuse.orchestrationState = 'running'
          existingReuse.lastHandoff = null
          existingReuse.hiddenOnCanvas = false
          workerNodeIds.push(existingReuse.id)

          this.store.connectEdge(workspaceId, {
            from: run.leadNodeId,
            to: existingReuse.id,
            mode: w.contextMode === 'full' ? 'full' : 'brief',
            kind: 'delegate',
            trigger: 'manual',
          })
          await this.bridge.deliverMessage(
            existingReuse.sessionId,
            `[主决策节点 · 第 ${run.round} 轮返工指令]\n${w.prompt}\n\n完成后请调用工具 \`ws_submit_handoff\` 提交修改结果。`,
            { mode: 'wake', form: 'delegate', summary: `第${run.round}轮返工` },
          )
          created.push({ nodeId: existingReuse.id, sessionId: existingReuse.sessionId, reused: true, title: existingReuse.title })
        } else {
          const res = await this.bridge.createOrchestratedSessions({
            workspaceId,
            targetWorkspaceId: w.targetWorkspaceId || workspaceId,
            title: w.title,
            prompt: `${w.prompt}\n\n（注意：完成分配任务后——即使本轮是「待命 / 无需改动 / 跳过」状态——也务必调用工具 \`ws_submit_handoff\` 提交结构化结果，否则下游审查节点会一直等待汇聚。）`,
            provider: w.provider || 'dsh',
            model: w.model || null,
            role: w.role || 'implementer',
            isolation: w.isolation === 'worktree' ? 'worktree' : 'shared',
            groupId: group?.id ?? null,
            upstreamEdges: [{ from: run.leadNodeId, mode: w.contextMode === 'full' ? 'full' : 'brief' }],
            x: leadX + 330,
            y: leadY + i * 168,
          })
          const first = res.sessions[0]
          if (first) {
            const wNode = graph.nodes[first.nodeId]
            if (wNode) {
              wNode.orchestrationState = 'running'
              wNode.lastHandoff = null
              wNode.hiddenOnCanvas = false
            }
            workerNodeIds.push(first.nodeId)
            created.push({ ...first, reused: false })
          }
        }
      }

      // 2. Materialize or reuse reviewer + Fan-in edges + bounded feedback loop back to Lead
      const reviewerNodeIds = []
      const workerSet = new Set(workerNodeIds)
      if (proposal.reviewer) {
        const rev = proposal.reviewer
        let revNode = rev.reuseNodeId ? graph.nodes[rev.reuseNodeId] : null
        if (!revNode) {
          const revRes = await this.bridge.createOrchestratedSessions({
            workspaceId,
            targetWorkspaceId: workspaceId,
            title: rev.title || '审查节点',
            prompt: '', // Do NOT wake reviewer yet — Fan-in barrier wakes it once all workers finish!
            provider: rev.provider || 'dsh',
            model: rev.model || null,
            role: 'reviewer',
            isolation: 'shared',
            groupId: group?.id ?? null,
            upstreamEdges: [],
            x: leadX + 670,
            y: leadY + Math.max(0, (workerNodeIds.length - 1) * 84),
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
          reviewerNodeIds.push(revNode.id)

          // Demote stale previous-round auto_wake edges into this reviewer so rework doesn't stall on old workers.
          for (const existingEdge of Object.values(graph.edges)) {
            if (existingEdge.to === revNode.id && existingEdge.trigger === 'auto_wake' && !workerSet.has(existingEdge.from)) {
              existingEdge.trigger = 'manual'
            }
          }

          // Wire every active round worker -> reviewer (auto_wake on barrier completion)
          for (const wId of workerNodeIds) {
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
        // No separate reviewer: workers report directly back to Lead via bounded feedback edges
        if (leadNode && workerNodeIds.length > 1) {
          leadNode.joinPolicy = 'on_all_upstream'
        }
        for (const existingEdge of Object.values(graph.edges)) {
          if (existingEdge.to === run.leadNodeId && existingEdge.kind === 'feedback' && existingEdge.trigger === 'auto_wake' && !workerSet.has(existingEdge.from)) {
            existingEdge.trigger = 'manual'
          }
        }
        for (const wId of workerNodeIds) {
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

      proposal.status = 'applied'
      run.status = 'executing'
      run.roundTracker = {
        expectedWorkerIds: workerNodeIds,
        completedWorkerIds: [],
        blockedWorkerIds: [],
        reviewerNodeIds,
        triggeredTargets: [],
      }
      run.updatedAt = Date.now()
      appendTimeline(run, {
        event: 'plan_applied',
        nodeId: run.leadNodeId,
        detail: `已启动 ${workerNodeIds.length} 个执行节点${reviewerNodeIds.length ? '，审查节点待汇聚' : ''}`,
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

      const run = this.store.getActiveRun(workspaceId)
      const handoff = {
        runId: run?.id ?? null,
        round: run?.round ?? 1,
        status: ['done', 'blocked', 'needs_revision'].includes(status) ? status : 'done',
        verdict: ['approve', 'request_changes'].includes(verdict) ? verdict : null,
        summary: clip(summary, 2000),
        artifacts: Array.isArray(artifacts) ? artifacts.map((a) => clip(a, 180)).slice(0, 30) : [],
        issues: Array.isArray(issues) ? issues.slice(0, 20) : [],
        submittedAt: Date.now(),
      }

      node.lastHandoff = handoff
      node.orchestrationState = handoff.status === 'blocked' ? 'blocked' : 'completed'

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

      if (handoff.status === 'blocked') {
        return { handoff, run, triggered: [] }
      }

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
    const run = this.store.getActiveRun(workspaceId)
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

      // 1. Bounded feedback circuit breaker
      if (edge.kind === 'feedback') {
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

      const useBarrier = target.joinPolicy === 'on_all_upstream' || target.role === 'reviewer'
      if (useBarrier && incomingAuto.length > 1) {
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

      const instruction = edge.kind === 'feedback'
        ? `[闭环回流 · 第 ${(run?.round ?? 1) + 1} 轮决策]\n以上为下游审查/执行节点的回流报告。请评估是否满足最终目标：若全部通过请总结交付并调用 \`ws_finish_run\`；如需局部返工请调用 \`ws_propose_plan\`（可填 \`reuseNodeId\` 复用原执行节点继续修改）。`
        : target.role === 'reviewer'
          ? `[并行执行汇聚完成（共 ${edgesToBundle.length} 个上游节点）· 请开始审查]\n验收标准：${target.reviewCriteria || '检查所有上游产出的正确性与完整性。'}\n\n审查完成后请务必调用工具 \`ws_submit_handoff\`，明确给出 \`verdict\`（"approve" 或 "request_changes"）与问题清单。`
          : `[上游委派完成 · 请继续执行]\n请基于以上上游交接结果开展你的任务，完成后调用 \`ws_submit_handoff\` 提交结果。`

      const payload = `${sections.join('\n\n')}\n\n${instruction}`
      const shouldWake = forceWake || mode !== 'manual'

      try {
        await this.bridge.deliverMessage(target.sessionId, payload, {
          mode: shouldWake ? 'wake' : 'inject',
          form: edge.kind === 'feedback' ? 'feedback' : 'delegate',
          summary: edge.kind === 'feedback' ? '闭环回流报告' : '上游汇聚交接',
        })
      } catch (error) {
        // Release dedupe token if delivery failed so user can retry.
        if (tracker) tracker.triggeredTargets = tracker.triggeredTargets.filter((k) => k !== dedupeKey)
        throw error
      }

      if (edge.kind === 'feedback') {
        edge.loopCount = (Number(edge.loopCount) || 0) + 1
        if (run) {
          run.round += 1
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

  /** Called by the Lead Decision node (`ws_finish_run`) when the closed loop converges. */
  finishRun(workspaceId, { summary = '', leadNodeId = null } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const run = this.store.getActiveRun(workspaceId)
    if (!run) return null
    run.status = 'completed'
    run.finalSummary = clip(summary, 2000)
    run.updatedAt = Date.now()
    const lead = graph.nodes[leadNodeId || run.leadNodeId]
    if (lead) lead.orchestrationState = 'completed'
    appendTimeline(run, { event: 'run_completed', nodeId: run.leadNodeId, detail: clip(summary || '主决策节点已收敛结案', 160) })
    this.store.touch(workspaceId, 'run-completed')
    return run
  }

  /**
   * Safety net hooked into DSH `agent/turn-end`: if a worker/reviewer in an active
   * run finished a turn WITHOUT calling `ws_submit_handoff`, mark it `pending_handoff`
   * instead of blindly forwarding half-finished replies or questions.
   */
  onSessionTurnEnd(sessionId) {
    const ctxInfo = this.store.findSessionNodeContext(sessionId)
    if (!ctxInfo) return null
    const { workspaceId, node, activeRun } = ctxInfo
    if (!activeRun || ['completed', 'stopped', 'paused'].includes(activeRun.status)) return null
    if (node.orchestrationState === 'running' && (node.role === 'implementer' || node.role === 'researcher' || node.role === 'tester' || node.role === 'reviewer')) {
      node.orchestrationState = 'pending_handoff'
      appendTimeline(activeRun, {
        event: 'pending_handoff',
        nodeId: node.id,
        detail: '回合已结束但尚未提交交接信号，可在画布确认放行',
      })
      this.store.touch(workspaceId, 'pending-handoff')
      return { workspaceId, nodeId: node.id, status: 'pending_handoff' }
    }
    return null
  }
}
