// Schema v2 atomic per-workspace graph store.
//
// Persists one JSON document per DSH workspace under:
//   `$DSH_HOME/backend-bridge/workspace-graphs/<safeWorkspaceId>.json`
//
// Never writes custom events into DSH's native session logs. Canvas coordinates
// are purely visual; edge `order` governs deterministic prompt compilation order.

import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { atomicWriteFileSync } from '../shared/fs-utils.mjs'
import { clip, isObject, safeGraphFileName } from './utils.mjs'

export const WS_GRAPH_SCHEMA_VERSION = 2
const DEBOUNCE_MS = 300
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

function normalizeRouteChoice(entry) {
  if (!entry || typeof entry !== 'object') return { provider: 'dsh', model: null }
  const provider = typeof entry.provider === 'string' && entry.provider.trim() ? entry.provider.trim() : 'dsh'
  const model = typeof entry.model === 'string' && entry.model.trim() ? entry.model.trim() : null
  return { provider, model }
}

export function normalizeRoutingPolicy(policy) {
  const src = policy && typeof policy === 'object' ? policy : {}
  const maxRaw = Number(src.maxAutoNodes)
  return {
    decision: normalizeRouteChoice(src.decision),
    worker: normalizeRouteChoice(src.worker),
    reviewer: normalizeRouteChoice(src.reviewer),
    maxAutoNodes: Number.isFinite(maxRaw) && maxRaw >= 1 ? Math.max(1, Math.min(12, Math.round(maxRaw))) : 5,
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
    activeRunId: null,
    nextGroupSeq: 1,
    nextRunSeq: 1,
    nextPlanSeq: 1,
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
    return graph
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
    // Trim historical runs to keep graph documents compact.
    const runEntries = Object.entries(graph.runs ?? {})
    if (runEntries.length > MAX_HISTORY_RUNS) {
      const sorted = runEntries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      for (const [rid] of sorted.slice(MAX_HISTORY_RUNS)) {
        if (rid !== graph.activeRunId) delete graph.runs[rid]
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
      this.saveNow(key)
    }, wait)
    timer?.unref?.()
    this.saveTimers.set(key, timer)
  }

  saveNow(workspaceId) {
    const key = this._key(workspaceId)
    const file = this.fileFor(key)
    const graph = this.graphs.get(key)
    if (!file || !graph) return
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

  /** Pick an unoccupied 2D grid coordinate that does not collide with any visible node. */
  nextFreeSlot(graph, extraOccupied = []) {
    const occupied = []
    for (const n of Object.values(graph.nodes ?? {})) {
      if (!n || n.hiddenOnCanvas) continue
      if (Number.isFinite(n.x) && Number.isFinite(n.y)) {
        occupied.push({ x: n.x, y: n.y })
      }
    }
    for (const pt of Array.isArray(extraOccupied) ? extraOccupied : []) {
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        occupied.push({ x: pt.x, y: pt.y })
      }
    }
    const PAD_X = DEFAULT_NODE_W + 28
    const PAD_Y = DEFAULT_NODE_H + 28
    const collides = (cx, cy) => occupied.some(
      (o) => Math.abs(o.x - cx) < PAD_X && Math.abs(o.y - cy) < PAD_Y,
    )
    const maxSlots = Math.max(24, (occupied.length + 4) * 3)
    for (let idx = 0; idx < maxSlots; idx += 1) {
      const col = idx % GRID_COLS
      const row = Math.floor(idx / GRID_COLS)
      const cx = 48 + col * GRID_GAP_X
      const cy = 48 + row * GRID_GAP_Y
      if (!collides(cx, cy)) return { x: cx, y: cy }
    }
    const maxY = occupied.reduce((m, o) => Math.max(m, o.y), 48)
    return { x: 48, y: maxY + GRID_GAP_Y }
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

  updateNodeMeta(workspaceId, nodeId, patch = {}) {
    const graph = this.getOrCreate(workspaceId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`node "${nodeId}" not found`)
    const allowedRoles = new Set(['general', 'decision', 'architect', 'implementer', 'reviewer', 'researcher', 'tester'])
    if (patch.alias !== undefined) node.alias = patch.alias ? clip(patch.alias, 60) : null
    if (typeof patch.role === 'string' && allowedRoles.has(patch.role)) {
      node.role = patch.role
      // Default reviewers to Fan-in barrier when user has not explicitly chosen a joinPolicy.
      if (patch.joinPolicy === undefined && patch.role === 'reviewer' && (!node.joinPolicy || node.joinPolicy === 'on_any')) {
        node.joinPolicy = 'on_all_upstream'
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
    this.touch(workspaceId, 'remove-external')
    return { removedNodeId: nid, removedEdges }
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
      joinPolicy: spec.role === 'reviewer' ? 'on_all_upstream' : (spec.joinPolicy || existing?.joinPolicy || 'on_any'),
      orchestrationState: 'awaiting_approval',
      lastHandoff: null,
      isolation: spec.isolation === 'worktree' ? 'worktree' : 'shared',
      worktreePath: null,
      prompt: String(spec.prompt ?? existing?.prompt ?? '').trim(),
      reviewCriteria: spec.reviewCriteria !== undefined ? String(spec.reviewCriteria ?? '').trim() : (existing?.reviewCriteria ?? ''),
      contextMode: spec.contextMode === 'full' ? 'full' : (spec.contextMode === 'brief' ? 'brief' : (existing?.contextMode ?? 'brief')),
      route: {
        providerId: String(spec.provider || existing?.route?.providerId || 'dsh').trim() || 'dsh',
        model: spec.model !== undefined ? (spec.model ? String(spec.model).trim() : null) : (existing?.route?.model ?? null),
        reasoningEffort: null,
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
    if (patch.provider !== undefined) {
      const p = String(patch.provider || 'dsh').trim() || 'dsh'
      node.route = { ...(node.route ?? {}), providerId: p }
    }
    if (patch.model !== undefined) {
      const m = patch.model && String(patch.model).trim() ? String(patch.model).trim() : null
      node.route = { ...(node.route ?? {}), model: m }
    }
    if (patch.isolation === 'shared' || patch.isolation === 'worktree') {
      node.isolation = patch.isolation
    }
    if (typeof patch.prompt === 'string') node.prompt = patch.prompt.trim()
    if (typeof patch.reviewCriteria === 'string') node.reviewCriteria = patch.reviewCriteria.trim()
    if (patch.contextMode === 'brief' || patch.contextMode === 'full') node.contextMode = patch.contextMode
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
    if (removedIds.length > 0) this.touch(workspaceId, 'clear-planned-nodes')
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

  disconnectEdge(workspaceId, from, to) {
    const graph = this.getOrCreate(workspaceId)
    const id = edgeIdOf(from, to)
    if (!graph.edges[id]) return false
    delete graph.edges[id]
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

    const indeg = new Map(visible.map((n) => [n.id, 0]))
    const out = new Map(visible.map((n) => [n.id, []]))
    for (const edge of Object.values(graph.edges)) {
      if (edge.kind === 'feedback' || !indeg.has(edge.from) || !indeg.has(edge.to)) continue
      indeg.set(edge.to, indeg.get(edge.to) + 1)
      out.get(edge.from).push(edge.to)
    }

    const level = new Map()
    const queue = visible.filter((n) => indeg.get(n.id) === 0).map((n) => n.id)
    for (const id of queue) level.set(id, 0)
    const remaining = new Map(indeg)
    let cursor = 0
    while (cursor < queue.length) {
      const id = queue[cursor++]
      const lv = level.get(id) ?? 0
      for (const next of out.get(id) ?? []) {
        level.set(next, Math.max(level.get(next) ?? 0, lv + 1))
        remaining.set(next, (remaining.get(next) ?? 1) - 1)
        if (remaining.get(next) === 0) queue.push(next)
      }
    }
    for (const n of visible) {
      if (!level.has(n.id)) level.set(n.id, 0)
    }

    const buckets = new Map()
    for (const n of visible) {
      const lv = level.get(n.id)
      if (!buckets.has(lv)) buckets.set(lv, [])
      buckets.get(lv).push(n)
    }

    const sortedLevels = [...buckets.keys()].sort((a, b) => a - b)
    for (const lv of sortedLevels) {
      const row = buckets.get(lv).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      row.forEach((node, idx) => {
        if (graph.layoutMode === 'dag-lr') {
          node.x = 56 + lv * (DEFAULT_NODE_W + 76)
          node.y = 56 + idx * (DEFAULT_NODE_H + 34)
        } else {
          node.x = 56 + idx * (DEFAULT_NODE_W + 52)
          node.y = 56 + lv * (DEFAULT_NODE_H + 56)
        }
        node.pinnedPosition = false
      })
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

  /** Locate the primary workspace graph + node + active run for a DSH sessionId.
   *  Prioritizes workspaces where this node participates in an active run,
   *  then the session's native workspace (`kind === 'session'`), then external refs. */
  findSessionNodeContext(sessionId) {
    this.ensureHydrated()
    const nid = sessionNodeId(sessionId)
    let best = null
    let bestScore = -1
    for (const [workspaceId, graph] of this.graphs.entries()) {
      const node = graph.nodes[nid]
      if (!node || node.hiddenOnCanvas) continue
      const activeRun = graph.activeRunId ? (graph.runs?.[graph.activeRunId] ?? null) : null
      let score = node.kind === 'session' ? 10 : 1
      if (activeRun && !['completed', 'stopped'].includes(activeRun.status)) {
        const inRun = activeRun.leadNodeId === nid
          || (activeRun.roundTracker?.expectedWorkerIds ?? []).includes(nid)
          || (activeRun.roundTracker?.reviewerNodeIds ?? []).includes(nid)
        if (inRun) score += 100
        else score += 5
      }
      if (score > bestScore) {
        bestScore = score
        best = { workspaceId, graph, node, activeRun }
      }
    }
    return best
  }

  /** Return the active orchestration run for one workspace, or null. */
  getActiveRun(workspaceId) {
    const graph = this.getOrCreate(workspaceId)
    if (!graph.activeRunId) return null
    return graph.runs?.[graph.activeRunId] ?? null
  }
}
