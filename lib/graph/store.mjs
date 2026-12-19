// Per-session visual delegation blueprint store.
//
// Each root conversation owns one atomic JSON document under
// `$DSH_HOME/backend-bridge/graphs/<safeSessionId>.json`, with bulky node
// outputs stored separately under `<safeSessionId>/outputs/` so graph
// snapshots and SSE frames stay compact. Writes are debounced (300ms) and
// persisted via temp-file + atomic rename.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { wouldCycleDeps, wouldCycleParent } from './state.mjs'

export const GRAPH_SCHEMA_VERSION = 1
const MAX_NOTES = 200
const MAX_INBOX = 200
const MAX_EVENTS = 200
const MAX_TRANSCRIPT_ITEMS = 120
const SUMMARY_CHARS = 480
const DEBOUNCE_MS = 300

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clip = (value, max) => {
  const text = String(value ?? '').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Map an arbitrary sessionId onto a filesystem-safe basename. */
export function safeSessionFileName(sessionId) {
  const raw = String(sessionId ?? '').trim()
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 96)
  return cleaned.length > 0 ? cleaned : 'default'
}

function normalizeRoute(input = {}) {
  const src = isObject(input) ? input : {}
  const engine = ['dsh', 'codex-native', 'acp'].includes(src.engine)
    ? src.engine
    : (src.providerId === 'codex-native' ? 'codex-native' : src.providerId && src.providerId !== 'dsh' && src.providerId !== 'spawn' && src.providerId !== 'fork' ? 'acp' : 'dsh')
  return {
    engine,
    providerId: typeof src.providerId === 'string' && src.providerId.trim().length > 0
      ? src.providerId.trim()
      : (engine === 'codex-native' ? 'codex-native' : 'dsh'),
    model: typeof src.model === 'string' && src.model.trim().length > 0 ? src.model.trim() : null,
    reasoningEffort: typeof src.reasoningEffort === 'string' && src.reasoningEffort.trim().length > 0 ? src.reasoningEffort.trim() : null,
    inheritContext: src.inheritContext === true,
  }
}

function normalizeDep(dep, fallbackOrder = 0) {
  if (typeof dep === 'string') {
    const from = dep.trim()
    return from ? { from, mode: 'brief', order: fallbackOrder } : null
  }
  if (!isObject(dep) || typeof dep.from !== 'string' || dep.from.trim().length === 0) return null
  return {
    from: dep.from.trim(),
    mode: dep.mode === 'full' ? 'full' : 'brief',
    order: Number.isFinite(dep.order) ? Number(dep.order) : fallbackOrder,
  }
}

function createEmptyGraph(sessionId, title = '主对话') {
  const now = Date.now()
  return {
    version: GRAPH_SCHEMA_VERSION,
    rev: 1,
    sessionId,
    layout: 'vertical',
    nextNodeSeq: 1,
    nextProposalSeq: 1,
    nextNoteSeq: 1,
    nextInboxSeq: 1,
    createdAt: now,
    updatedAt: now,
    nodes: {
      N0: {
        id: 'N0',
        kind: 'root',
        title: clip(title || '主对话', 40),
        brief: '',
        prompt: '',
        parentId: null,
        order: 0,
        sessionId,
        route: { engine: 'dsh', providerId: 'dsh', model: null, reasoningEffort: null, inheritContext: false },
        deps: [],
        activeVersion: 0,
        versions: [],
        flag: 0,
        collapsed: false,
        archived: false,
        createdAt: now,
        updatedAt: now,
      },
    },
    proposals: {},
    notes: [],
    inbox: [],
    events: [],
  }
}

export class GraphStore {
  /**
   * @param {object} [options]
   * @param {string|null} [options.dir] directory for graph files; null keeps graphs in memory only
   * @param {number} [options.debounceMs]
   * @param {(sessionId: string, graph: object, reason: string) => void} [options.onChange]
   */
  constructor(options = {}) {
    this.dir = typeof options.dir === 'string' && options.dir.trim().length > 0 ? options.dir.trim() : null
    this.debounceMs = Number.isFinite(options.debounceMs) ? Math.max(0, options.debounceMs) : DEBOUNCE_MS
    this.onChange = typeof options.onChange === 'function' ? options.onChange : null
    this.graphs = new Map()
    this.saveTimers = new Map()
    this.dirty = new Set()
  }

  fileFor(sessionId) {
    if (!this.dir) return null
    return join(this.dir, `${safeSessionFileName(sessionId)}.json`)
  }

  outputFileFor(sessionId, nodeId, v) {
    if (!this.dir) return null
    const safeNode = String(nodeId).replace(/[^A-Za-z0-9._-]/g, '_')
    return join(this.dir, safeSessionFileName(sessionId), 'outputs', `${safeNode}-v${Number(v) || 1}.md`)
  }

  /** Load a graph from memory or disk, or initialize a fresh root graph. */
  getOrCreate(sessionId, { title } = {}) {
    const key = String(sessionId ?? '').trim()
    if (!key) throw new Error('sessionId is required')
    const cached = this.graphs.get(key)
    if (cached) return cached
    const file = this.fileFor(key)
    if (file && existsSync(file)) {
      try {
        const parsed = JSON.parse(readFileSync(file, 'utf8'))
        if (isObject(parsed) && isObject(parsed.nodes) && isObject(parsed.nodes.N0)) {
          const graph = this.hydrate(key, parsed)
          this.graphs.set(key, graph)
          return graph
        }
      } catch {
        // Corrupt file falls back to a fresh graph rather than breaking the session.
      }
    }
    const fresh = createEmptyGraph(key, title)
    this.graphs.set(key, fresh)
    return fresh
  }

  /** Return an already-loaded or on-disk graph without creating a new file. */
  peek(sessionId) {
    const key = String(sessionId ?? '').trim()
    if (!key) return null
    if (this.graphs.has(key)) return this.graphs.get(key)
    const file = this.fileFor(key)
    if (file && existsSync(file)) return this.getOrCreate(key)
    return null
  }

  hydrate(sessionId, raw) {
    const base = createEmptyGraph(sessionId)
    return {
      ...base,
      ...raw,
      version: GRAPH_SCHEMA_VERSION,
      sessionId,
      rev: Number.isInteger(raw.rev) && raw.rev > 0 ? raw.rev : 1,
      layout: raw.layout === 'horizontal' ? 'horizontal' : 'vertical',
      nextNodeSeq: Number.isInteger(raw.nextNodeSeq) && raw.nextNodeSeq > 0 ? raw.nextNodeSeq : 1,
      nextProposalSeq: Number.isInteger(raw.nextProposalSeq) && raw.nextProposalSeq > 0 ? raw.nextProposalSeq : 1,
      nextNoteSeq: Number.isInteger(raw.nextNoteSeq) && raw.nextNoteSeq > 0 ? raw.nextNoteSeq : 1,
      nextInboxSeq: Number.isInteger(raw.nextInboxSeq) && raw.nextInboxSeq > 0 ? raw.nextInboxSeq : 1,
      nodes: isObject(raw.nodes) ? raw.nodes : base.nodes,
      proposals: isObject(raw.proposals) ? raw.proposals : {},
      notes: Array.isArray(raw.notes) ? raw.notes.slice(-MAX_NOTES) : [],
      inbox: Array.isArray(raw.inbox) ? raw.inbox.slice(-MAX_INBOX) : [],
      events: Array.isArray(raw.events) ? raw.events.slice(-MAX_EVENTS) : [],
    }
  }

  touch(graph, reason, detail = null) {
    const now = Date.now()
    graph.rev += 1
    graph.updatedAt = now
    if (reason) {
      graph.events.push({ at: now, rev: graph.rev, kind: reason, ...(detail ? { detail } : {}) })
      if (graph.events.length > MAX_EVENTS) graph.events.splice(0, graph.events.length - MAX_EVENTS)
    }
    this.scheduleSave(graph.sessionId)
    try { this.onChange?.(graph.sessionId, graph, reason) } catch { /* observers must not break mutations */ }
    return graph
  }

  scheduleSave(sessionId) {
    if (!this.dir) return
    this.dirty.add(sessionId)
    if (this.debounceMs === 0) {
      this.saveNow(sessionId)
      return
    }
    if (this.saveTimers.has(sessionId)) return
    const timer = setTimeout(() => {
      this.saveTimers.delete(sessionId)
      this.saveNow(sessionId)
    }, this.debounceMs)
    timer?.unref?.()
    this.saveTimers.set(sessionId, timer)
  }

  saveNow(sessionId) {
    if (!this.dir) return false
    const graph = this.graphs.get(sessionId)
    if (!graph) return false
    const file = this.fileFor(sessionId)
    try {
      mkdirSync(dirname(file), { recursive: true })
      const temporary = `${file}.${process.pid}.${Date.now()}.tmp`
      writeFileSync(temporary, `${JSON.stringify(graph, null, 2)}\n`, { mode: 0o600 })
      renameSync(temporary, file)
      this.dirty.delete(sessionId)
      return true
    } catch {
      return false
    }
  }

  flush() {
    for (const timer of this.saveTimers.values()) clearTimeout(timer)
    this.saveTimers.clear()
    for (const sessionId of [...this.dirty]) this.saveNow(sessionId)
  }

  // ── layout & nodes ────────────────────────────────────────────────────────

  setLayout(sessionId, layout) {
    const graph = this.getOrCreate(sessionId)
    const next = layout === 'horizontal' ? 'horizontal' : 'vertical'
    if (graph.layout === next) return graph
    graph.layout = next
    return this.touch(graph, 'layout-changed', { layout: next })
  }

  nextOrderForParent(graph, parentId) {
    let max = -1
    for (const node of Object.values(graph.nodes)) {
      if (node.archived || node.parentId !== parentId) continue
      if (Number.isFinite(node.order) && node.order > max) max = node.order
    }
    return max + 1
  }

  addNode(sessionId, input = {}) {
    const graph = this.getOrCreate(sessionId)
    const parentId = typeof input.parentId === 'string' && graph.nodes[input.parentId] && !graph.nodes[input.parentId].archived
      ? input.parentId
      : 'N0'
    const id = typeof input.id === 'string' && /^N\d+$/.test(input.id) && !graph.nodes[input.id]
      ? input.id
      : `N${graph.nextNodeSeq++}`
    const matchSeq = /^N(\d+)$/.exec(id)
    if (matchSeq) graph.nextNodeSeq = Math.max(graph.nextNodeSeq, Number(matchSeq[1]) + 1)

    const now = Date.now()
    const rawDeps = Array.isArray(input.deps) ? input.deps : []
    const deps = []
    const seenDeps = new Set()
    for (let i = 0; i < rawDeps.length; i++) {
      const dep = normalizeDep(rawDeps[i], i)
      if (!dep || dep.from === id || seenDeps.has(dep.from) || !graph.nodes[dep.from]) continue
      seenDeps.add(dep.from)
      deps.push(dep)
    }

    const node = {
      id,
      kind: input.kind === 'native-subagent' ? 'native-subagent' : 'task',
      title: clip(input.title || input.label || `任务 ${id}`, 40),
      brief: clip(input.brief || '', 120),
      prompt: typeof input.prompt === 'string' ? input.prompt.slice(0, 32_000) : '',
      parentId,
      order: Number.isFinite(input.order) ? Number(input.order) : this.nextOrderForParent(graph, parentId),
      route: normalizeRoute(input.route ?? {
        engine: input.engine,
        providerId: input.providerId ?? input.backend,
        model: input.model,
        reasoningEffort: input.reasoningEffort,
        inheritContext: input.inheritContext,
      }),
      deps,
      activeVersion: 0,
      versions: [],
      flag: [0, 1, 2].includes(input.flag) ? input.flag : 0,
      collapsed: input.collapsed === true,
      archived: false,
      nativeRef: isObject(input.nativeRef) ? input.nativeRef : null,
      createdAt: now,
      updatedAt: now,
    }
    graph.nodes[id] = node
    this.touch(graph, 'node-added', { nodeId: id, parentId })
    return node
  }

  updateNode(sessionId, nodeId, patch = {}) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`unknown node "${nodeId}"`)
    if (node.kind === 'root') {
      if (typeof patch.title === 'string' && patch.title.trim()) node.title = clip(patch.title, 40)
      if (typeof patch.collapsed === 'boolean') node.collapsed = patch.collapsed
      node.updatedAt = Date.now()
      this.touch(graph, 'node-updated', { nodeId })
      return node
    }
    if (typeof patch.title === 'string' && patch.title.trim().length > 0) node.title = clip(patch.title, 40)
    if (typeof patch.brief === 'string') node.brief = clip(patch.brief, 120)
    if (typeof patch.prompt === 'string') node.prompt = patch.prompt.slice(0, 32_000)
    if (isObject(patch.route)) node.route = normalizeRoute({ ...node.route, ...patch.route })
    if ([0, 1, 2].includes(patch.flag)) node.flag = patch.flag
    if (typeof patch.collapsed === 'boolean') node.collapsed = patch.collapsed
    if (Array.isArray(patch.deps)) {
      const nextDeps = []
      const seen = new Set()
      for (let i = 0; i < patch.deps.length; i++) {
        const dep = normalizeDep(patch.deps[i], i)
        if (!dep || dep.from === nodeId || seen.has(dep.from) || !graph.nodes[dep.from]) continue
        if (wouldCycleDeps(graph.nodes, nodeId, dep.from)) continue
        seen.add(dep.from)
        nextDeps.push(dep)
      }
      node.deps = nextDeps
    }
    node.updatedAt = Date.now()
    this.touch(graph, 'node-updated', { nodeId })
    return node
  }

  moveNode(sessionId, nodeId, { parentId, order } = {}) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node || node.kind === 'root') throw new Error(`cannot move node "${nodeId}"`)
    const targetParent = typeof parentId === 'string' && graph.nodes[parentId] && !graph.nodes[parentId].archived
      ? parentId
      : node.parentId
    if (wouldCycleParent(graph.nodes, nodeId, targetParent)) {
      throw new Error(`cannot move node "${nodeId}" under its own descendant "${targetParent}"`)
    }
    node.parentId = targetParent
    const siblings = Object.values(graph.nodes)
      .filter((entry) => !entry.archived && entry.id !== nodeId && entry.parentId === targetParent)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt)
    const clampedIndex = Number.isFinite(order)
      ? Math.max(0, Math.min(siblings.length, Math.round(order)))
      : siblings.length
    siblings.splice(clampedIndex, 0, node)
    siblings.forEach((entry, index) => { entry.order = index })
    node.updatedAt = Date.now()
    this.touch(graph, 'node-moved', { nodeId, parentId: targetParent, order: clampedIndex })
    return node
  }

  archiveNode(sessionId, nodeId) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node || node.kind === 'root') throw new Error(`cannot archive node "${nodeId}"`)
    const archived = []
    const walk = (id) => {
      const current = graph.nodes[id]
      if (!current || current.archived) return
      current.archived = true
      current.updatedAt = Date.now()
      archived.push(id)
      for (const child of Object.values(graph.nodes)) {
        if (child.parentId === id) walk(child.id)
      }
    }
    walk(nodeId)
    this.touch(graph, 'node-archived', { nodeId, archived })
    return archived
  }

  restoreNode(sessionId, nodeId) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`unknown node "${nodeId}"`)
    // If parent is archived, re-attach safely to N0.
    if (node.parentId && graph.nodes[node.parentId]?.archived) node.parentId = 'N0'
    node.archived = false
    node.order = this.nextOrderForParent(graph, node.parentId)
    node.updatedAt = Date.now()
    this.touch(graph, 'node-restored', { nodeId })
    return node
  }

  // ── DAG dependency edges ──────────────────────────────────────────────────

  setDep(sessionId, nodeId, from, mode = 'brief') {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node || node.kind === 'root') throw new Error(`invalid target node "${nodeId}"`)
    if (!graph.nodes[from] || graph.nodes[from].archived) throw new Error(`unknown source node "${from}"`)
    if (from === nodeId || wouldCycleDeps(graph.nodes, nodeId, from)) {
      throw new Error(`dependency "${from}" -> "${nodeId}" would create a cycle`)
    }
    const existing = node.deps.find((dep) => dep.from === from)
    const normalizedMode = mode === 'full' ? 'full' : 'brief'
    if (existing) {
      existing.mode = normalizedMode
    } else {
      node.deps.push({ from, mode: normalizedMode, order: node.deps.length })
    }
    node.updatedAt = Date.now()
    this.touch(graph, 'dep-updated', { nodeId, from, mode: normalizedMode })
    return node
  }

  removeDep(sessionId, nodeId, from) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`unknown node "${nodeId}"`)
    const before = node.deps.length
    node.deps = node.deps.filter((dep) => dep.from !== from).map((dep, index) => ({ ...dep, order: index }))
    if (node.deps.length !== before) {
      node.updatedAt = Date.now()
      this.touch(graph, 'dep-removed', { nodeId, from })
    }
    return node
  }

  // ── versions & outputs ────────────────────────────────────────────────────

  startVersion(sessionId, nodeId, { childSessionId = null, providerId = null, model = null, engine = null, prompt = null } = {}) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`unknown node "${nodeId}"`)
    const v = (node.versions[node.versions.length - 1]?.v ?? 0) + 1
    const entry = {
      v,
      childSessionId,
      engine: engine ?? node.route.engine,
      providerId: providerId ?? node.route.providerId,
      model: model ?? node.route.model,
      startedAt: Date.now(),
      endedAt: null,
      stopReason: null,
      error: null,
      summary: '',
      outputBytes: 0,
      hasOutput: false,
      turns: prompt ? [{ role: 'user', text: clip(prompt, 4000), at: Date.now() }] : [],
    }
    node.versions.push(entry)
    node.activeVersion = v
    node.updatedAt = Date.now()
    this.touch(graph, 'version-started', { nodeId, v, providerId: entry.providerId })
    return entry
  }

  appendTurn(sessionId, nodeId, v, turn) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    const version = node?.versions.find((entry) => entry.v === v)
    if (!version) return null
    if (!Array.isArray(version.turns)) version.turns = []
    version.turns.push({
      role: turn.role || 'assistant',
      text: clip(turn.text ?? '', 8000),
      at: Date.now(),
      ...(turn.kind ? { kind: turn.kind } : {}),
    })
    if (version.turns.length > MAX_TRANSCRIPT_ITEMS) {
      version.turns.splice(0, version.turns.length - MAX_TRANSCRIPT_ITEMS)
    }
    node.updatedAt = Date.now()
    this.touch(graph, 'version-turn', { nodeId, v, role: turn.role })
    return version
  }

  finishVersion(sessionId, nodeId, v, { stopReason = 'completed', output = '', error = null, childSessionId = undefined } = {}) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    const version = node?.versions.find((entry) => entry.v === v)
    if (!version) return null
    version.endedAt = Date.now()
    version.stopReason = stopReason
    version.error = error ? clip(error, 500) : null
    if (childSessionId !== undefined && childSessionId !== null) version.childSessionId = childSessionId
    const fullText = typeof output === 'string' ? output : ''
    if (fullText.length > 0) {
      version.summary = clip(fullText.replace(/\s+/g, ' '), SUMMARY_CHARS)
      version.outputBytes = Buffer.byteLength(fullText, 'utf8')
      version.hasOutput = true
      this.writeVersionOutput(sessionId, nodeId, v, fullText)
      if (!Array.isArray(version.turns)) version.turns = []
      const last = version.turns[version.turns.length - 1]
      if (!last || last.role !== 'assistant' || last.text !== clip(fullText, 8000)) {
        version.turns.push({ role: 'assistant', text: clip(fullText, 8000), at: version.endedAt })
        if (version.turns.length > MAX_TRANSCRIPT_ITEMS) {
          version.turns.splice(0, version.turns.length - MAX_TRANSCRIPT_ITEMS)
        }
      }
    }
    node.updatedAt = Date.now()
    this.touch(graph, 'version-finished', { nodeId, v, stopReason })
    return version
  }

  switchVersion(sessionId, nodeId, v) {
    const graph = this.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    if (!node) throw new Error(`unknown node "${nodeId}"`)
    if (!node.versions.some((entry) => entry.v === v)) throw new Error(`version v${v} not found`)
    node.activeVersion = v
    node.updatedAt = Date.now()
    this.touch(graph, 'version-switched', { nodeId, v })
    return node
  }

  writeVersionOutput(sessionId, nodeId, v, text) {
    const file = this.outputFileFor(sessionId, nodeId, v)
    if (!file) {
      // In-memory store (unit tests): stash on the version object via non-enumerable or map.
      this.memoryOutputs = this.memoryOutputs ?? new Map()
      this.memoryOutputs.set(`${sessionId}:${nodeId}:v${v}`, text)
      return
    }
    try {
      mkdirSync(dirname(file), { recursive: true })
      const temporary = `${file}.${process.pid}.tmp`
      writeFileSync(temporary, text, { mode: 0o600 })
      renameSync(temporary, file)
    } catch {
      this.memoryOutputs = this.memoryOutputs ?? new Map()
      this.memoryOutputs.set(`${sessionId}:${nodeId}:v${v}`, text)
    }
  }

  readVersionOutput(sessionId, nodeId, v) {
    const file = this.outputFileFor(sessionId, nodeId, v)
    if (file && existsSync(file)) {
      try { return readFileSync(file, 'utf8') } catch { /* fallback to memory */ }
    }
    const mem = this.memoryOutputs?.get(`${sessionId}:${nodeId}:v${v}`)
    if (typeof mem === 'string') return mem
    const graph = this.peek(sessionId)
    const version = graph?.nodes[nodeId]?.versions.find((entry) => entry.v === v)
    return version?.summary ?? ''
  }

  // ── proposals (gray preview cards) ────────────────────────────────────────

  createProposal(sessionId, { byNodeId = 'N0', title = '', ops = [] } = {}) {
    const graph = this.getOrCreate(sessionId)
    if (!Array.isArray(ops) || ops.length === 0) throw new Error('proposal requires at least one operation')
    const id = `F${graph.nextProposalSeq++}`
    const normalizedOps = ops.slice(0, 24).map((op, index) => {
      const action = ['add', 'update', 'remove'].includes(op?.action) ? op.action : 'add'
      return {
        key: typeof op?.key === 'string' && op.key.trim() ? op.key.trim() : `op_${index + 1}`,
        action,
        nodeId: typeof op?.nodeId === 'string' ? op.nodeId.trim() : null,
        parentId: typeof op?.parentId === 'string' && op.parentId.trim() ? op.parentId.trim() : 'N0',
        title: clip(op?.title || `子任务 ${index + 1}`, 40),
        brief: clip(op?.brief || '', 120),
        prompt: typeof op?.prompt === 'string' ? op.prompt.slice(0, 32_000) : '',
        route: normalizeRoute(op?.route ?? {
          engine: op?.engine,
          providerId: op?.providerId ?? op?.backend,
          model: op?.model,
          reasoningEffort: op?.reasoningEffort,
          inheritContext: op?.inheritContext,
        }),
        deps: Array.isArray(op?.deps) ? op.deps.map((d, i) => normalizeDep(d, i)).filter(Boolean) : [],
      }
    })
    const proposal = {
      id,
      byNodeId: graph.nodes[byNodeId] ? byNodeId : 'N0',
      title: clip(title || `协作方案 ${id}`, 60),
      status: 'pending',
      ops: normalizedOps,
      createdNodeIds: [],
      createdAt: Date.now(),
      resolvedAt: null,
    }
    graph.proposals[id] = proposal
    this.touch(graph, 'proposal-created', { proposalId: id, count: normalizedOps.length })
    return proposal
  }

  confirmProposal(sessionId, proposalId, editedOps = null) {
    const graph = this.getOrCreate(sessionId)
    const proposal = graph.proposals[proposalId]
    if (!proposal || proposal.status !== 'pending') throw new Error(`proposal "${proposalId}" is not pending`)
    const ops = Array.isArray(editedOps) && editedOps.length > 0 ? editedOps : proposal.ops
    const keyToNodeId = new Map()
    const createdNodeIds = []
    const touchedNodeIds = []

    // First pass: add/update/archive nodes without resolving symbolic cross-op deps yet.
    const deferredDeps = []
    for (const rawOp of ops) {
      const action = rawOp?.action ?? 'add'
      if (action === 'add') {
        const resolvedParent = keyToNodeId.get(rawOp.parentId) ?? rawOp.parentId
        const node = this.addNode(sessionId, {
          parentId: resolvedParent,
          title: rawOp.title,
          brief: rawOp.brief,
          prompt: rawOp.prompt,
          route: rawOp.route ?? {
            engine: rawOp.engine,
            providerId: rawOp.providerId ?? rawOp.backend,
            model: rawOp.model,
            reasoningEffort: rawOp.reasoningEffort,
            inheritContext: rawOp.inheritContext,
          },
          deps: [],
        })
        if (typeof rawOp.key === 'string' && rawOp.key.trim()) keyToNodeId.set(rawOp.key.trim(), node.id)
        createdNodeIds.push(node.id)
        touchedNodeIds.push(node.id)
        if (Array.isArray(rawOp.deps) && rawOp.deps.length > 0) {
          deferredDeps.push({ nodeId: node.id, deps: rawOp.deps })
        }
      } else if (action === 'update' && rawOp.nodeId && graph.nodes[rawOp.nodeId]) {
        this.updateNode(sessionId, rawOp.nodeId, {
          ...(rawOp.title ? { title: rawOp.title } : {}),
          ...(rawOp.brief !== undefined ? { brief: rawOp.brief } : {}),
          ...(rawOp.prompt !== undefined ? { prompt: rawOp.prompt } : {}),
          ...(rawOp.route ? { route: rawOp.route } : {}),
        })
        touchedNodeIds.push(rawOp.nodeId)
        if (Array.isArray(rawOp.deps)) deferredDeps.push({ nodeId: rawOp.nodeId, deps: rawOp.deps })
      } else if (action === 'remove' && rawOp.nodeId && graph.nodes[rawOp.nodeId] && rawOp.nodeId !== 'N0') {
        this.archiveNode(sessionId, rawOp.nodeId)
      }
    }

    // Second pass: resolve symbolic op keys in deps -> actual node IDs.
    for (const item of deferredDeps) {
      for (const rawDep of item.deps) {
        const dep = normalizeDep(rawDep)
        if (!dep) continue
        const fromId = keyToNodeId.get(dep.from) ?? dep.from
        if (fromId && fromId !== item.nodeId && graph.nodes[fromId] && !graph.nodes[fromId].archived) {
          try { this.setDep(sessionId, item.nodeId, fromId, dep.mode) } catch { /* ignore cyclic dep in proposal */ }
        }
      }
    }

    proposal.status = 'confirmed'
    proposal.resolvedAt = Date.now()
    proposal.createdNodeIds = createdNodeIds
    this.touch(graph, 'proposal-confirmed', { proposalId, createdNodeIds })
    return { proposal, createdNodeIds, touchedNodeIds }
  }

  retractProposal(sessionId, proposalId) {
    const graph = this.getOrCreate(sessionId)
    const proposal = graph.proposals[proposalId]
    if (!proposal || proposal.status !== 'pending') throw new Error(`proposal "${proposalId}" is not pending`)
    proposal.status = 'retracted'
    proposal.resolvedAt = Date.now()
    this.touch(graph, 'proposal-retracted', { proposalId })
    return proposal
  }

  // ── notes & inbox ─────────────────────────────────────────────────────────

  addNote(sessionId, { from = 'N0', to, text, wantReply = false } = {}) {
    const graph = this.getOrCreate(sessionId)
    if (!graph.nodes[to] || graph.nodes[to].archived) throw new Error(`target node "${to}" not found`)
    const body = clip(text, 2000)
    if (!body) throw new Error('note text is required')
    const note = {
      id: `P${graph.nextNoteSeq++}`,
      from: graph.nodes[from] ? from : 'N0',
      to,
      text: body,
      wantReply: wantReply === true,
      status: 'pending',
      replyText: null,
      createdAt: Date.now(),
      deliveredAt: null,
      repliedAt: null,
    }
    graph.notes.push(note)
    if (graph.notes.length > MAX_NOTES) graph.notes.splice(0, graph.notes.length - MAX_NOTES)
    this.touch(graph, 'note-created', { noteId: note.id, from: note.from, to: note.to })
    return note
  }

  updateNote(sessionId, noteId, patch = {}) {
    const graph = this.getOrCreate(sessionId)
    const note = graph.notes.find((entry) => entry.id === noteId)
    if (!note) return null
    if (typeof patch.status === 'string') note.status = patch.status
    if (typeof patch.replyText === 'string') note.replyText = clip(patch.replyText, 2000)
    if (patch.deliveredAt) note.deliveredAt = patch.deliveredAt
    if (patch.repliedAt) note.repliedAt = patch.repliedAt
    this.touch(graph, 'note-updated', { noteId, status: note.status })
    return note
  }

  addInbox(sessionId, { nodeId, kind = 'question', text } = {}) {
    const graph = this.getOrCreate(sessionId)
    if (!graph.nodes[nodeId]) throw new Error(`unknown node "${nodeId}"`)
    const body = clip(text, 2000)
    if (!body) return null
    // Avoid duplicating an identical pending inbox card for the same node.
    const dup = graph.inbox.find((entry) => entry.nodeId === nodeId && entry.status === 'pending' && entry.text === body)
    if (dup) return dup
    const item = {
      id: `Q${graph.nextInboxSeq++}`,
      nodeId,
      kind: ['question', 'decision', 'approval', 'review'].includes(kind) ? kind : 'question',
      text: body,
      status: 'pending',
      answer: null,
      createdAt: Date.now(),
      answeredAt: null,
    }
    graph.inbox.push(item)
    if (graph.inbox.length > MAX_INBOX) graph.inbox.splice(0, graph.inbox.length - MAX_INBOX)
    this.touch(graph, 'inbox-added', { inboxId: item.id, nodeId })
    return item
  }

  answerInbox(sessionId, inboxId, answer) {
    const graph = this.getOrCreate(sessionId)
    const item = graph.inbox.find((entry) => entry.id === inboxId)
    if (!item) throw new Error(`inbox item "${inboxId}" not found`)
    item.status = 'answered'
    item.answer = clip(answer, 4000)
    item.answeredAt = Date.now()
    this.touch(graph, 'inbox-answered', { inboxId, nodeId: item.nodeId })
    return item
  }

  // ── host / ACP native subagent mirror ─────────────────────────────────────

  findNodeByChildSession(sessionId, childSessionId) {
    const graph = this.peek(sessionId)
    if (!graph || !childSessionId) return null
    for (const node of Object.values(graph.nodes)) {
      if (node.nativeRef?.childSessionId === childSessionId) return node
      if (node.versions.some((ver) => ver.childSessionId === childSessionId)) return node
    }
    return null
  }

  upsertNativeSubagent(sessionId, { childSessionId, parentNodeId = 'N0', title, providerId = 'dsh', engine = 'dsh', status = 'running', summary = '', stopReason = null, source = 'host' } = {}) {
    if (!sessionId || !childSessionId) return null
    const graph = this.getOrCreate(sessionId)
    let node = this.findNodeByChildSession(sessionId, childSessionId)
    if (!node) {
      node = this.addNode(sessionId, {
        kind: 'native-subagent',
        parentId: graph.nodes[parentNodeId] ? parentNodeId : 'N0',
        title: title || providerId || '子代理',
        brief: source === 'acp' ? `ACP 内部子代理 (${providerId})` : `DSH 原生子代理 (${providerId})`,
        route: { engine, providerId, model: null, reasoningEffort: null, inheritContext: false },
        nativeRef: { childSessionId, source },
      })
      this.startVersion(sessionId, node.id, { childSessionId, providerId, engine })
    }
    const ver = node.versions[node.versions.length - 1]
    if (ver && status !== 'running' && status !== 'pending' && ver.endedAt === null) {
      this.finishVersion(sessionId, node.id, ver.v, {
        stopReason: stopReason ?? (status === 'failed' ? 'error' : status === 'stopped' ? 'aborted' : 'completed'),
        output: summary,
        childSessionId,
      })
    } else if (ver && summary && ver.summary !== clip(summary, SUMMARY_CHARS)) {
      ver.summary = clip(summary, SUMMARY_CHARS)
      this.touch(graph, 'native-subagent-updated', { nodeId: node.id })
    }
    return node
  }
}
