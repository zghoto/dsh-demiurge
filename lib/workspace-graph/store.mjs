// Schema v2 atomic per-workspace graph store.
//
// Persists one JSON document per DSH workspace under:
//   `$DSH_HOME/backend-bridge/workspace-graphs/<safeWorkspaceId>.json`
//
// Never writes custom events into DSH's native session logs. Canvas coordinates
// are purely visual; edge `order` governs deterministic prompt compilation order.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { safeGraphFileName } from './catalog.mjs'

export const WS_GRAPH_SCHEMA_VERSION = 2
const DEBOUNCE_MS = 300
const DEFAULT_NODE_W = 248
const DEFAULT_NODE_H = 128
const GRID_GAP_X = 300
const GRID_GAP_Y = 176
const GRID_COLS = 3

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clip = (value, max = 80) => {
  const text = String(value ?? '').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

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

/** Return true if adding `from -> to` would introduce a directed cycle. */
export function wouldCreateEdgeCycle(edges = {}, from, to) {
  if (!from || !to) return false
  if (from === to) return true
  const adj = new Map()
  for (const edge of Object.values(edges)) {
    if (!edge?.from || !edge?.to) continue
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

function createEmptyWorkspaceGraph(workspaceId, { title = '', path = '' } = {}) {
  const now = Date.now()
  return {
    version: WS_GRAPH_SCHEMA_VERSION,
    rev: 1,
    workspaceId: String(workspaceId),
    workspacePath: String(path || ''),
    title: clip(title || workspaceId, 80),
    layoutMode: 'free',
    nextGroupSeq: 1,
    createdAt: now,
    updatedAt: now,
    nodes: {},
    edges: {},
    groups: {},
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
  }

  fileFor(workspaceId) {
    if (!this.dir) return null
    return join(this.dir, `${safeGraphFileName(workspaceId)}.json`)
  }

  getOrCreate(workspaceId, meta = {}) {
    const key = String(workspaceId ?? '').trim()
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
          const graph = {
            ...createEmptyWorkspaceGraph(key, meta),
            ...parsed,
            workspaceId: key,
            version: WS_GRAPH_SCHEMA_VERSION,
            edges: isObject(parsed.edges) ? parsed.edges : {},
            groups: isObject(parsed.groups) ? parsed.groups : {},
          }
          this.graphs.set(key, graph)
          return graph
        }
      } catch {
        // Corrupt file falls back cleanly to a fresh graph.
      }
    }
    const graph = createEmptyWorkspaceGraph(key, meta)
    this.graphs.set(key, graph)
    return graph
  }

  touch(workspaceId, reason = 'update') {
    const graph = this.graphs.get(workspaceId)
    if (!graph) return
    graph.rev = (Number(graph.rev) || 0) + 1
    graph.updatedAt = Date.now()
    this.scheduleSave(workspaceId)
    this.onChange?.(workspaceId, graph, reason)
  }

  scheduleSave(workspaceId) {
    if (!this.dir) return
    this.dirty.add(workspaceId)
    if (this.debounceMs === 0) {
      this.saveNow(workspaceId)
      return
    }
    if (this.saveTimers.has(workspaceId)) return
    const timer = setTimeout(() => {
      this.saveTimers.delete(workspaceId)
      this.saveNow(workspaceId)
    }, this.debounceMs)
    timer?.unref?.()
    this.saveTimers.set(workspaceId, timer)
  }

  saveNow(workspaceId) {
    const file = this.fileFor(workspaceId)
    const graph = this.graphs.get(workspaceId)
    if (!file || !graph) return
    try {
      mkdirSync(dirname(file), { recursive: true })
      const tmp = `${file}.tmp.${process.pid}.${Date.now()}`
      writeFileSync(tmp, JSON.stringify(graph, null, 2), 'utf8')
      renameSync(tmp, file)
      this.dirty.delete(workspaceId)
    } catch {
      // Best-effort persistence; next mutation retries.
    }
  }

  flush() {
    for (const timer of this.saveTimers.values()) clearTimeout(timer)
    this.saveTimers.clear()
    for (const id of [...this.dirty]) this.saveNow(id)
  }

  /** Pick an unoccupied grid coordinate for a newly synced session card. */
  nextFreeSlot(graph, existingCount = null) {
    const count = existingCount ?? Object.values(graph.nodes).filter((n) => !n.hiddenOnCanvas).length
    const col = count % GRID_COLS
    const row = Math.floor(count / GRID_COLS)
    return { x: 48 + col * GRID_GAP_X, y: 48 + row * GRID_GAP_Y }
  }

  /**
   * Synchronize a workspace's live/persisted DSH sessions onto its canvas graph
   * without clobbering user-dragged coordinates or cross-project references.
   */
  syncLocalSessions(workspaceId, projectMeta = {}, sessions = []) {
    const graph = this.getOrCreate(workspaceId, projectMeta)
    let changed = false
    const now = Date.now()
    const seenLocal = new Set()

    for (const s of sessions) {
      if (!s?.sessionId) continue
      const nid = sessionNodeId(s.sessionId)
      seenLocal.add(nid)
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
    const allowedRoles = new Set(['general', 'architect', 'implementer', 'reviewer', 'researcher', 'tester'])
    if (patch.alias !== undefined) node.alias = patch.alias ? clip(patch.alias, 60) : null
    if (typeof patch.role === 'string' && allowedRoles.has(patch.role)) node.role = patch.role
    if (patch.isolation === 'shared' || patch.isolation === 'worktree') node.isolation = patch.isolation
    if (patch.worktreePath !== undefined) node.worktreePath = patch.worktreePath ? String(patch.worktreePath) : null
    if (patch.groupId !== undefined) node.groupId = patch.groupId ? String(patch.groupId) : null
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

  /** Create or update a directed edge (defaults to dashed `mode: 'brief'`). */
  connectEdge(workspaceId, { from, to, mode = 'brief', kind = 'context', autoSync = false, sourceTurns = null, forkAtSeq = null } = {}) {
    const graph = this.getOrCreate(workspaceId)
    const fromId = String(from ?? '').trim()
    const toId = String(to ?? '').trim()
    if (!fromId || !toId) throw new Error('from and to are required')
    if (fromId === toId) throw new Error('cannot connect a node to itself')
    if (!graph.nodes[fromId]) throw new Error(`source node "${fromId}" not found`)
    if (!graph.nodes[toId]) throw new Error(`target node "${toId}" not found`)

    const id = edgeIdOf(fromId, toId)
    const existing = graph.edges[id]
    const nextKind = ['context', 'delegate', 'fork'].includes(kind) ? kind : (existing?.kind ?? 'context')
    const nextAutoSync = typeof autoSync === 'boolean' ? autoSync : (existing?.autoSync ?? false)
    if ((nextKind === 'delegate' || nextAutoSync) && !existing && wouldCreateEdgeCycle(graph.edges, fromId, toId)) {
      throw new Error('connecting these nodes would create a delegation/autoSync cycle')
    }

    const incomingCount = Object.values(graph.edges).filter((e) => e.to === toId).length
    const now = Date.now()
    const edge = existing ?? {
      id,
      from: fromId,
      to: toId,
      kind: nextKind,
      mode: mode === 'full' ? 'full' : 'brief',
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
      if (kind && ['context', 'delegate', 'fork'].includes(kind)) edge.kind = kind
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
    if (patch.mode === 'brief' || patch.mode === 'full') edge.mode = patch.mode
    if (patch.kind && ['context', 'delegate', 'fork'].includes(patch.kind)) edge.kind = patch.kind
    if (typeof patch.autoSync === 'boolean') {
      if (patch.autoSync && wouldCreateEdgeCycle(
        Object.fromEntries(Object.entries(graph.edges).filter(([k]) => k !== id)),
        edge.from,
        edge.to,
      )) {
        throw new Error('enabling autoSync on this edge would create a cycle')
      }
      edge.autoSync = patch.autoSync
    }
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
      if (!indeg.has(edge.from) || !indeg.has(edge.to)) continue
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

  /** Find all workspace graphs containing edges originating from `sessionId`. */
  findDownstreamEdgesFromSession(sessionId) {
    const sourceNodeId = sessionNodeId(sessionId)
    const hits = []
    for (const [workspaceId, graph] of this.graphs.entries()) {
      for (const edge of Object.values(graph.edges)) {
        if (edge.from === sourceNodeId) {
          hits.push({ workspaceId, edge })
        }
      }
    }
    return hits
  }

  /** Check whether targetSessionId is granted `full` read access to sourceSessionId on any canvas. */
  edgeModeBetween(sourceSessionId, targetSessionId) {
    const from = sessionNodeId(sourceSessionId)
    const to = sessionNodeId(targetSessionId)
    let best = null
    for (const graph of this.graphs.values()) {
      const edge = graph.edges[edgeIdOf(from, to)]
      if (!edge) continue
      if (edge.mode === 'full') return 'full'
      best = 'brief'
    }
    return best
  }

  /** Return all upstream edges targeting `targetSessionId` across loaded graphs. */
  incomingEdgesForSession(targetSessionId) {
    const to = sessionNodeId(targetSessionId)
    const list = []
    for (const [workspaceId, graph] of this.graphs.entries()) {
      for (const edge of Object.values(graph.edges)) {
        if (edge.to === to) {
          const fromNode = graph.nodes[edge.from]
          list.push({ workspaceId, edge, fromNode: fromNode ?? null })
        }
      }
    }
    return list.sort((a, b) => (a.edge.order ?? 0) - (b.edge.order ?? 0))
  }
}
