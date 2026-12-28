// HTTP & SSE routes for Workspace Graph v2 under `/api/demiurge/ws-graph*`.
// Registered onto DSH's `connection.fetch` (inherits built-in connection auth).

import { computeEdgeSyncState } from './context-compiler.mjs'
import { summarizeUsageFromEvents } from './catalog.mjs'
import { buildObsidianUri, openDirectoryInOs } from '../shared/obsidian-detect.mjs'
import {
  listPlaybookFiles,
  migratePlaybookDirectory,
  readPlaybookFile,
  remapNodePlaybookPaths,
  resolvePlaybookTarget,
  savePlaybookFile,
} from './playbook.mjs'
import {
  checkInterruptedSessions,
  initProjectMemoryFiles,
  inspectProjectMemoryStatus,
  readProjectRootDoc,
  saveProjectRootDoc,
} from './memory.mjs'
import { detectMissingDependencies, sanitizeRunOverrides, summarizeRunReviews } from './orchestrator.mjs'
import { mergeRoutingPolicies, sessionIdFromNodeId } from './store.mjs'
import { WorkspaceTemplateStore, extractTemplateFromGraph } from './templates.mjs'
import { isObject } from './utils.mjs'

const NO_STORE = { 'cache-control': 'no-store' }
const MAX_JSON_BODY_BYTES = 1024 * 1024 // 1 MiB
const encoder = new TextEncoder()
const TELEMETRY_CACHE_TTL_MS = 12_000

function decorateRunForSnapshot(graph, r) {
  if (!r) return null
  const createdAt = Number(r.createdAt) || 0
  const endedAt = ['completed', 'stopped'].includes(r.status) ? (Number(r.updatedAt) || Date.now()) : Date.now()
  const elapsedMs = createdAt > 0 && endedAt >= createdAt ? (endedAt - createdAt) : 0
  return {
    ...r,
    elapsedMs,
    missingDeps: detectMissingDependencies(graph, r),
    reviewSummary: summarizeRunReviews(graph, r),
  }
}

/** In-memory cache of last observed live session metadata per sessionId so fastSnapshot never flickers. */
const LIVE_META_CACHE_LIMIT = 2000
const liveMetaCache = new Map()

function setLiveMetaLRU(sessionId, entry) {
  if (!sessionId) return
  if (liveMetaCache.has(sessionId)) liveMetaCache.delete(sessionId)
  liveMetaCache.set(sessionId, entry)
  while (liveMetaCache.size > LIVE_META_CACHE_LIMIT) {
    const oldestKey = liveMetaCache.keys().next().value
    if (oldestKey === undefined) break
    liveMetaCache.delete(oldestKey)
  }
}

function getLiveMetaLRU(sessionId) {
  if (!sessionId || !liveMetaCache.has(sessionId)) return null
  const val = liveMetaCache.get(sessionId)
  liveMetaCache.delete(sessionId)
  liveMetaCache.set(sessionId, val)
  return val
}

export function markSessionIdleLRU(sessionId) {
  if (!sessionId) return
  const prev = liveMetaCache.get(sessionId)
  if (!prev) return
  setLiveMetaLRU(sessionId, { ...prev, status: 'idle', updatedAt: Date.now() })
}

function sseFrame(event, data) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

async function readJsonBody(request) {
  try {
    const raw = await request.text()
    if (Buffer.byteLength(raw, 'utf8') > MAX_JSON_BODY_BYTES) {
      return { ok: false, tooLarge: true, value: null }
    }
    const parsed = raw.trim() ? JSON.parse(raw) : {}
    if (!isObject(parsed)) return { ok: false, value: null }
    return { ok: true, value: parsed }
  } catch {
    return { ok: false, value: null }
  }
}

function pickNodePatch(raw) {
  if (!isObject(raw)) return {}
  const keys = ['alias', 'role', 'permissionPreset', 'joinPolicy', 'startMode', 'orchestrationState', 'lastHandoff', 'isolation', 'worktreePath', 'groupId', 'collapsed', 'expandedTurns', 'lifecycle']
  const out = {}
  for (const k of keys) if (raw[k] !== undefined) out[k] = raw[k]
  return out
}

function pickGroupPatch(raw) {
  if (!isObject(raw)) return {}
  const keys = ['id', 'title', 'color', 'collapsed', 'parentGroupId', 'runId', 'depth']
  const out = {}
  for (const k of keys) if (raw[k] !== undefined) out[k] = raw[k]
  return out
}

function pickEdgePatch(raw) {
  if (!isObject(raw)) return {}
  const keys = ['mode', 'kind', 'trigger', 'maxLoops', 'resetLoopCount', 'autoSync', 'order', 'sourceTurns', 'curveOffset']
  const out = {}
  for (const k of keys) if (raw[k] !== undefined) out[k] = raw[k]
  return out
}

/** Lightweight SSE broadcaster keyed by `workspaceId`. */
export class WorkspaceGraphSseHub {
  constructor({ buildSnapshot, debounceMs = 180, heartbeatMs = 25_000 }) {
    this.buildSnapshot = buildSnapshot
    this.debounceMs = debounceMs
    this.heartbeatMs = heartbeatMs
    this.clients = new Map()
    this.timers = new Map()
    this.disposed = false
  }

  subscribe(workspaceId, { signal, sinceRev = 0 } = {}) {
    const key = String(workspaceId ?? '').trim()
    let subscriber = null
    let heartbeat = null
    let closed = false
    let onAbort = null

    const cleanup = () => {
      if (closed) return
      closed = true
      if (heartbeat) { clearInterval(heartbeat); heartbeat = null }
      if (signal && onAbort) {
        try { signal.removeEventListener('abort', onAbort) } catch { /* ignore */ }
        onAbort = null
      }
      if (subscriber) {
        const set = this.clients.get(key)
        if (set) {
          set.delete(subscriber)
          if (set.size === 0) this.clients.delete(key)
        }
        subscriber = null
      }
    }

    const stream = new ReadableStream({
      start: async (controller) => {
        const send = (chunk) => {
          if (closed) return
          try { controller.enqueue(chunk) } catch { cleanup() }
        }
        const close = () => {
          cleanup()
          try { controller.close() } catch { /* already closed */ }
        }
        if (signal?.aborted) {
          close()
          return
        }
        onAbort = close
        signal?.addEventListener('abort', onAbort, { once: true })

        subscriber = { send, close, lastRev: Number(sinceRev) || 0 }
        let set = this.clients.get(key)
        if (!set) { set = new Set(); this.clients.set(key, set) }
        set.add(subscriber)

        try {
          const snapshot = await this.buildSnapshot(key)
          if (closed || !subscriber) return
          if (snapshot && snapshot.rev > subscriber.lastRev) {
            subscriber.lastRev = snapshot.rev
            send(sseFrame('snapshot', snapshot))
          } else {
            send(sseFrame('ready', { workspaceId: key, rev: snapshot?.rev ?? 0 }))
          }
        } catch (error) {
          if (closed) return
          send(sseFrame('error', { message: String(error?.message ?? error) }))
        }

        if (closed) return
        heartbeat = setInterval(() => send(encoder.encode(': ping\n\n')), this.heartbeatMs)
        heartbeat?.unref?.()
      },
      cancel: () => cleanup(),
    })

    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    })
  }

  notify(workspaceId) {
    if (this.disposed) return
    const key = String(workspaceId ?? '').trim()
    if (!this.clients.has(key)) return
    if (this.timers.has(key)) return
    const timer = setTimeout(() => {
      this.timers.delete(key)
      void this.flush(key)
    }, this.debounceMs)
    timer?.unref?.()
    this.timers.set(key, timer)
  }

  async flush(workspaceId) {
    const set = this.clients.get(workspaceId)
    if (!set || set.size === 0) return
    let snapshot
    try { snapshot = await this.buildSnapshot(workspaceId) } catch { return }
    if (!snapshot) return
    const payload = sseFrame('snapshot', snapshot)
    for (const sub of [...set]) {
      if (snapshot.rev <= sub.lastRev) continue
      sub.lastRev = snapshot.rev
      sub.send(payload)
    }
  }

  dispose() {
    this.disposed = true
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
    for (const set of this.clients.values()) {
      for (const sub of [...set]) sub.close()
    }
    this.clients.clear()
  }
}

/**
 * Build a live-enriched snapshot for one workspace graph, computing edge
 * `syncState` and attaching latest session status / turn preview.
 */
export async function buildWorkspaceGraphSnapshot({ workspaceId, catalog, store, liveCfg = () => ({}), force = false }) {
  const projects = await catalog.listProjectsWithSessions({ includeArchived: false, force })
  const project = projects.find((p) => p.workspaceId === workspaceId)
    ?? (workspaceId ? { workspaceId, title: workspaceId, path: '', sessions: [] } : null)
  if (!project) throw new Error('workspaceId is required')

  const graph = store.syncLocalSessions(
    workspaceId,
    { title: project.title, path: project.path },
    project.sessions,
  )

  // Map every known session across all projects for live metadata & freshness.
  const sessionById = new Map()
  for (const p of projects) {
    for (const s of p.sessions) {
      sessionById.set(s.sessionId, { ...s, workspaceTitle: p.title, workspaceId: p.workspaceId })
    }
  }

  const nodes = Object.values(graph.nodes).map((node) => {
    const live = node.sessionId ? sessionById.get(node.sessionId) : null
    if (live && node.sessionId) {
      setLiveMetaLRU(node.sessionId, {
        title: live.title,
        workspaceTitle: live.workspaceTitle,
        status: live.status,
        isLive: Boolean(live.isLive),
        pinned: Boolean(live.pinned),
        isSeeded: Boolean(live.isSeeded),
        parentSession: live.parentSession ?? null,
        updatedAt: live.updatedAt ?? 0,
        provider: live.provider ?? node.route?.providerId ?? 'dsh',
        model: live.model ?? node.route?.model ?? null,
      })
    }
    // Also backfill fresh title into stored external nodes that had a placeholder id.
    if (live?.title && node.title !== live.title && /^session-[0-9a-f]{4}$/i.test(String(node.title || ''))) {
      node.title = live.title
    }
    // Keep node.liveUpdatedAt in sync so fastSnapshot computes identical edge syncState.
    if (live?.updatedAt) {
      node.liveUpdatedAt = live.updatedAt
      node.updatedAt = live.updatedAt
    }
    if (node.kind === 'planned-node') {
      return {
        ...node,
        status: 'pending',
        isLive: false,
        pinned: false,
        isSeeded: false,
        parentSession: null,
        liveUpdatedAt: node.updatedAt ?? 0,
        provider: node.route?.providerId ?? 'dsh',
        model: node.route?.model ?? null,
      }
    }
    const liveStatus = live?.status ?? (node.sessionId ? 'offline' : 'idle')
    // Heal stale persisted `lifecycle: 'working'` left behind after a crash/restart.
    if (node.lifecycle === 'working' && liveStatus !== 'running' && liveStatus !== 'working' && liveStatus !== 'streaming') {
      node.lifecycle = 'idle'
    }
    return {
      ...node,
      title: live?.title || node.title,
      sourceWorkspaceTitle: node.kind === 'external-session'
        ? (live?.workspaceTitle || node.sourceWorkspaceTitle)
        : (graph.title || node.sourceWorkspaceTitle),
      status: liveStatus,
      isLive: Boolean(live?.isLive),
      pinned: Boolean(live?.pinned),
      isSeeded: Boolean(live?.isSeeded),
      parentSession: live?.parentSession ?? null,
      liveUpdatedAt: live?.updatedAt ?? node.liveUpdatedAt ?? node.updatedAt ?? 0,
      provider: live?.provider ?? node.route?.providerId ?? 'dsh',
      model: live?.model ?? node.route?.model ?? null,
    }
  })

  const edges = Object.values(graph.edges).map((edge) => {
    const fromSid = sessionIdFromNodeId(edge.from)
    const src = fromSid ? sessionById.get(fromSid) : null
    const srcUpdatedAt = src?.updatedAt ?? graph.nodes[edge.from]?.updatedAt ?? 0
    return {
      ...edge,
      syncState: computeEdgeSyncState(edge, srcUpdatedAt),
      sourceUpdatedAt: srcUpdatedAt,
    }
  })

  const groups = Object.values(graph.groups)
  const staleCount = edges.filter((e) => e.syncState === 'stale').length
  const runningCount = nodes.filter((n) => !n.hiddenOnCanvas && n.status === 'running').length
  const activeRunRaw = graph.activeRunId ? (graph.runs?.[graph.activeRunId] ?? null) : null
  const activeRunsRaw = store.getActiveRuns(graph.workspaceId)
  const activeRuns = activeRunsRaw.map((r) => decorateRunForSnapshot(graph, r))
  const activeRun = activeRunRaw ? (activeRuns.find((r) => r.id === activeRunRaw.id) ?? decorateRunForSnapshot(graph, activeRunRaw)) : null
  const currentCfg = liveCfg() ?? {}
  const playbookTarget = resolvePlaybookTarget({ graph, globalCfg: currentCfg })
  if (currentCfg.projectMemoryEnabled !== false && playbookTarget?.rootDir) {
    try { checkInterruptedSessions({ playbookRootDir: playbookTarget.rootDir, sessions: project.sessions }) } catch { /* ignore */ }
  }

  return {
    version: graph.version,
    rev: graph.rev,
    workspaceId: graph.workspaceId,
    workspacePath: graph.workspacePath,
    title: graph.title,
    layoutMode: graph.layoutMode,
    automationMode: graph.automationMode || 'semi_auto',
    routingPolicy: mergeRoutingPolicies(liveCfg()?.defaultRoutingPolicy, graph.routingPolicy),
    projectRoutingPolicy: graph.routingPolicy || null,
    playbookConfig: graph.playbookConfig || null,
    playbookTarget,
    projectMemoryStatus: inspectProjectMemoryStatus(graph.workspacePath),
    activeRun,
    activeRuns,
    updatedAt: graph.updatedAt,
    nodes,
    edges,
    groups,
    stats: {
      totalNodes: nodes.filter((n) => !n.hiddenOnCanvas).length,
      hiddenNodes: nodes.filter((n) => n.hiddenOnCanvas).length,
      externalNodes: nodes.filter((n) => !n.hiddenOnCanvas && n.kind === 'external-session').length,
      plannedNodes: nodes.filter((n) => !n.hiddenOnCanvas && n.kind === 'planned-node').length,
      edges: edges.length,
      staleEdges: staleCount,
      running: runningCount,
    },
  }
}

export function registerWorkspaceGraphRoutes({
  scope,
  connection,
  catalog,
  store,
  bridge,
  orchestrator = null,
  templateStore = null,
  sse,
  liveCfg = () => ({}),
  name = 'demiurge',
}) {
  if (!connection?.fetch?.register) return
  const tplStore = templateStore ?? new WorkspaceTemplateStore()
  const telemetryCache = new Map()

  const guard = (request) => {
    if (typeof connection.requestRejection === 'function') {
      const rej = connection.requestRejection(request)
      if (rej) return rej
    }
    return null
  }

  const snapshot = (workspaceId, force = false) => buildWorkspaceGraphSnapshot({ workspaceId, catalog, store, liveCfg, force })

  // Fast in-memory snapshot for pure topology mutations (move, hide, toggle-mode, disconnect)
  // so dragging nodes or deleting edges never stalls on disk/title scans.
  const fastSnapshot = (workspaceId) => {
    const graph = store.getOrCreate(workspaceId)
    const nodes = Object.values(graph.nodes).map((n) => {
      if (n.kind === 'planned-node') {
        return {
          ...n,
          status: 'pending',
          isLive: false,
          pinned: false,
          isSeeded: false,
          parentSession: null,
          liveUpdatedAt: n.updatedAt ?? 0,
          provider: n.route?.providerId ?? 'dsh',
          model: n.route?.model ?? null,
        }
      }
      const live = n.sessionId ? getLiveMetaLRU(n.sessionId) : null
      return {
        ...n,
        title: live?.title || n.title,
        sourceWorkspaceTitle: n.kind === 'external-session'
          ? (live?.workspaceTitle || n.sourceWorkspaceTitle)
          : (graph.title || n.sourceWorkspaceTitle),
        status: live?.status ?? (n.lifecycle === 'working' ? 'running' : (n.sessionId ? 'offline' : 'idle')),
        isLive: Boolean(live?.isLive),
        pinned: Boolean(live?.pinned),
        isSeeded: Boolean(live?.isSeeded),
        parentSession: live?.parentSession ?? null,
        liveUpdatedAt: live?.updatedAt ?? n.liveUpdatedAt ?? n.updatedAt ?? 0,
        provider: live?.provider ?? n.route?.providerId ?? 'dsh',
        model: live?.model ?? n.route?.model ?? null,
      }
    })
    const edges = Object.values(graph.edges).map((e) => {
      const srcNode = graph.nodes[e.from]
      const srcLive = srcNode?.sessionId ? getLiveMetaLRU(srcNode.sessionId) : null
      const srcUpdatedAt = srcLive?.updatedAt ?? srcNode?.liveUpdatedAt ?? srcNode?.updatedAt ?? 0
      return {
        ...e,
        syncState: computeEdgeSyncState(e, srcUpdatedAt),
        sourceUpdatedAt: srcUpdatedAt,
      }
    })
    const groups = Object.values(graph.groups)
    const activeRunRaw = graph.activeRunId ? (graph.runs?.[graph.activeRunId] ?? null) : null
    const activeRunsRaw = store.getActiveRuns(graph.workspaceId)
    const activeRuns = activeRunsRaw.map((r) => decorateRunForSnapshot(graph, r))
    const activeRun = activeRunRaw ? (activeRuns.find((r) => r.id === activeRunRaw.id) ?? decorateRunForSnapshot(graph, activeRunRaw)) : null
    return {
      version: graph.version,
      rev: graph.rev,
      workspaceId: graph.workspaceId,
      workspacePath: graph.workspacePath,
      title: graph.title,
      layoutMode: graph.layoutMode,
      automationMode: graph.automationMode || 'semi_auto',
      routingPolicy: mergeRoutingPolicies(liveCfg()?.defaultRoutingPolicy, graph.routingPolicy),
      projectRoutingPolicy: graph.routingPolicy || null,
      playbookConfig: graph.playbookConfig || null,
      playbookTarget: resolvePlaybookTarget({ graph, globalCfg: liveCfg() ?? {} }),
      projectMemoryStatus: inspectProjectMemoryStatus(graph.workspacePath),
      activeRun,
      activeRuns,
      updatedAt: graph.updatedAt,
      nodes,
      edges,
      groups,
      stats: {
        totalNodes: nodes.filter((n) => !n.hiddenOnCanvas).length,
        hiddenNodes: nodes.filter((n) => n.hiddenOnCanvas).length,
        externalNodes: nodes.filter((n) => !n.hiddenOnCanvas && n.kind === 'external-session').length,
        plannedNodes: nodes.filter((n) => !n.hiddenOnCanvas && n.kind === 'planned-node').length,
        edges: edges.length,
        staleEdges: edges.filter((e) => e.syncState === 'stale').length,
        running: nodes.filter((n) => !n.hiddenOnCanvas && n.status === 'running').length,
      },
    }
  }

  // GET /api/demiurge/ws-graph/projects
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/projects',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      try {
        const url = new URL(request?.url ?? '/', 'http://demiurge.local')
        const force = url.searchParams.get('force') === '1'
        const projects = await catalog.listProjectsWithSessions({ includeArchived: false, force })
        return Response.json({ projects }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 500, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph projects route`)

  // GET /api/demiurge/ws-graph?workspaceId=...
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request?.url ?? '/', 'http://demiurge.local')
      const workspaceId = (url.searchParams.get('workspaceId') ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      try {
        return Response.json(await snapshot(workspaceId, url.searchParams.get('force') === '1'), { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 500, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph snapshot route`)

  // GET /api/demiurge/ws-graph/stream?workspaceId=...&sinceRev=...
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/stream',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request?.url ?? '/', 'http://demiurge.local')
      const workspaceId = (url.searchParams.get('workspaceId') ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const sinceRev = Number(url.searchParams.get('sinceRev') ?? 0) || 0
      return sse.subscribe(workspaceId, { signal: request?.signal, sinceRev })
    },
  }), `${name}: ws-graph stream route`)

  // POST /api/demiurge/ws-graph/node
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/node',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) {
        return Response.json({ error: parsed.tooLarge ? 'payload too large' : 'invalid JSON body' }, { status: parsed.tooLarge ? 413 : 400, headers: NO_STORE })
      }
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const action = String(body.action ?? '')
      try {
        let result = null
        if (action === 'move') {
          if (typeof body.x !== 'number' || typeof body.y !== 'number' || !Number.isFinite(body.x) || !Number.isFinite(body.y)) {
            return Response.json({ error: 'x and y must be finite numbers' }, { status: 400, headers: NO_STORE })
          }
          result = store.moveNode(workspaceId, String(body.nodeId ?? ''), { x: body.x, y: body.y })
        } else if (action === 'move-batch') {
          if (!Array.isArray(body.items) || body.items.length === 0) {
            return Response.json({ error: 'items must be a non-empty array' }, { status: 400, headers: NO_STORE })
          }
          result = store.moveNodesBatch(workspaceId, body.items)
        } else if (action === 'add-external') {
          const sid = String(body.sessionId ?? '').trim()
          const sum = await catalog.findSessionSummary(sid)
          result = store.addExternalSession(workspaceId, {
            sourceWorkspaceId: body.sourceWorkspaceId || sum?.workspaceId || workspaceId,
            sourceWorkspaceTitle: body.sourceWorkspaceTitle || sum?.workspaceTitle || 'External',
            sessionId: sid,
            title: body.title || sum?.title || sid.slice(0, 12),
            provider: sum?.provider || 'dsh',
            model: sum?.model || null,
            x: typeof body.x === 'number' && Number.isFinite(body.x) ? body.x : undefined,
            y: typeof body.y === 'number' && Number.isFinite(body.y) ? body.y : undefined,
          })
        } else if (action === 'hide') {
          result = store.setNodeHidden(workspaceId, String(body.nodeId ?? ''), true)
        } else if (action === 'restore') {
          result = store.setNodeHidden(workspaceId, String(body.nodeId ?? ''), false)
        } else if (action === 'remove-external') {
          result = store.removeExternalNode(workspaceId, String(body.nodeId ?? ''))
        } else if (action === 'inspect-remove') {
          const nid = String(body.nodeId ?? '')
          const g = store.getOrCreate(workspaceId)
          const node = g.nodes[nid]
          if (!node) throw new Error(`node "${nid}" not found`)
          const hasHistory = node.sessionId ? await bridge.hasSessionHistory(node.sessionId) : false
          result = {
            nodeId: nid,
            sessionId: node.sessionId || null,
            hasHistory,
            supportsNativeArchive: typeof bridge.workspaceRegistry?.archiveSession === 'function',
            supportsNativeDelete: Boolean(bridge.getNativeDeleteFn()),
          }
        } else if (action === 'archive-and-remove') {
          result = await bridge.archiveNodeNative(workspaceId, {
            nodeId: String(body.nodeId ?? ''),
            stopActivity: body.stopActivity !== false,
          })
          if (result?.sessionId) liveMetaCache.delete(result.sessionId)
        } else if (action === 'delete-and-remove') {
          result = await bridge.deleteNodeNative(workspaceId, {
            nodeId: String(body.nodeId ?? ''),
          })
          if (result?.sessionId) liveMetaCache.delete(result.sessionId)
        } else if (action === 'update-meta') {
          const nid = String(body.nodeId ?? '')
          const patch = pickNodePatch(body.patch ?? body)
          const existing = store.getOrCreate(workspaceId).nodes[nid]
          const prevPermissionPreset = existing?.permissionPreset ?? null
          result = store.updateNodeMeta(workspaceId, nid, patch)
          if (patch.permissionPreset !== undefined) {
            const permChanged = (result.permissionPreset ?? null) !== prevPermissionPreset
            if (permChanged && result.sessionId && typeof bridge.syncNodePermission === 'function') {
              await bridge.syncNodePermission(workspaceId, nid, { prevPermissionPreset }).catch(() => {})
            }
          }
        } else if (action === 'select-model') {
          result = await bridge.selectNodeModel(workspaceId, {
            nodeId: String(body.nodeId ?? ''),
            provider: body.provider || 'dsh',
            model: body.model ?? null,
            reasoningEffort: body.reasoningEffort !== undefined ? (body.reasoningEffort || null) : undefined,
          })
          if (result?.sessionId && liveMetaCache.has(result.sessionId)) {
            const cached = getLiveMetaLRU(result.sessionId)
            setLiveMetaLRU(result.sessionId, {
              ...cached,
              provider: result.provider,
              model: result.model,
              reasoningEffort: result.reasoningEffort ?? null,
            })
          }
        } else if (action === 'auto-layout') {
          store.autoLayout(workspaceId, body.mode ?? 'dag-lr')
          result = { layoutMode: body.mode ?? 'dag-lr' }
        } else if (action === 'group-upsert') {
          result = store.upsertGroup(workspaceId, pickGroupPatch(body.group ?? body))
        } else if (action === 'group-delete') {
          result = { deleted: store.deleteGroup(workspaceId, String(body.groupId ?? '')) }
        } else if (action === 'stop') {
          const nid = String(body.nodeId ?? '').trim()
          if (orchestrator && typeof orchestrator.stopWorkerNode === 'function') {
            result = await orchestrator.stopWorkerNode(workspaceId, nid)
          } else {
            const g = store.getOrCreate(workspaceId)
            const sid = g.nodes[nid]?.sessionId || nid.replace(/^sess:/, '')
            result = await bridge.stopSessionNode(sid)
          }
        } else if (action === 'rebuild') {
          if (!orchestrator || typeof orchestrator.rebuildNode !== 'function') {
            return Response.json({ error: '编排器未就绪，无法重建节点' }, { status: 400, headers: NO_STORE })
          }
          result = await orchestrator.rebuildNode(workspaceId, {
            nodeId: String(body.nodeId ?? ''),
            prompt: typeof body.prompt === 'string' ? body.prompt : '',
            provider: body.provider ?? null,
            model: body.model ?? null,
            reasoningEffort: body.reasoningEffort ?? null,
            archiveOld: body.archiveOld !== false,
            startNow: Boolean(body.startNow),
          })
          sse.notify(workspaceId)
        } else {
          return Response.json({ error: `unknown node action: ${action}` }, { status: 400, headers: NO_STORE })
        }
        return Response.json({ ok: true, result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph node route`)

  // POST /api/demiurge/ws-graph/edge
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/edge',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) {
        return Response.json({ error: parsed.tooLarge ? 'payload too large' : 'invalid JSON body' }, { status: parsed.tooLarge ? 413 : 400, headers: NO_STORE })
      }
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const action = String(body.action ?? '')
      const from = String(body.from ?? '').trim()
      const to = String(body.to ?? '').trim()
      try {
        let result = null
        if (action === 'connect') {
          const edge = store.connectEdge(workspaceId, {
            from,
            to,
            mode: body.mode === 'full' ? 'full' : 'brief',
            kind: body.kind ?? 'context',
            trigger: body.trigger ?? null,
            maxLoops: Number.isFinite(body.maxLoops) ? Number(body.maxLoops) : undefined,
            autoSync: Boolean(body.autoSync),
            sourceTurns: body.sourceTurns ?? null,
            actor: 'user',
          })
          result = edge
          if (body.injectNow === true) {
            result = await bridge.syncEdge(workspaceId, from, to, { wake: Boolean(body.wake) })
          }
        } else if (action === 'toggle-mode') {
          result = store.toggleEdgeMode(workspaceId, from, to, body.mode ?? null)
        } else if (action === 'update') {
          result = store.updateEdge(workspaceId, from, to, pickEdgePatch(body.patch ?? body))
        } else if (action === 'disconnect') {
          result = { disconnected: store.disconnectEdge(workspaceId, from, to) }
        } else if (action === 'sync') {
          result = await bridge.syncEdge(workspaceId, from, to, {
            wake: Boolean(body.wake),
            extraPrompt: typeof body.extraPrompt === 'string' ? body.extraPrompt : '',
          })
        } else if (action === 'preview') {
          result = await bridge.previewEdgeContext(workspaceId, from, to)
          return Response.json({ ok: true, preview: result }, { headers: NO_STORE })
        } else if (action === 'sync-all-stale') {
          const cur = await snapshot(workspaceId)
          const synced = []
          for (const e of cur.edges) {
            if (e.syncState === 'stale' || e.syncState === 'unsynced') {
              try {
                synced.push(await bridge.syncEdge(workspaceId, e.from, e.to, { wake: false }))
              } catch { /* keep syncing others */ }
            }
          }
          result = { count: synced.length }
        } else {
          return Response.json({ error: `unknown edge action: ${action}` }, { status: 400, headers: NO_STORE })
        }
        return Response.json({ ok: true, result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph edge route`)

  // POST /api/demiurge/ws-graph/session/create
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/session/create',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      try {
        let startedRun = null
        const wantClosedLoop = body.startClosedLoop === true && Boolean(orchestrator)
        const cleanOverrides = sanitizeRunOverrides(body.runOverrides)
        const result = await bridge.createOrchestratedSessions({
          workspaceId,
          targetWorkspaceId: body.targetWorkspaceId || workspaceId,
          title: body.title || '',
          prompt: body.prompt || '',
          provider: body.provider || null,
          model: body.model || null,
          reasoningEffort: body.reasoningEffort || null,
          role: body.role || 'general',
          permissionPreset: body.permissionPreset ?? null,
          isolation: body.isolation === 'worktree' ? 'worktree' : 'shared',
          agentPreset: body.agentPreset || undefined,
          upstreamEdges: Array.isArray(body.upstreamEdges) ? body.upstreamEdges : [],
          fanOutRoutes: Array.isArray(body.fanOutRoutes) ? body.fanOutRoutes : null,
          groupId: body.groupId || null,
          x: Number.isFinite(body.x) ? Number(body.x) : null,
          y: Number.isFinite(body.y) ? Number(body.y) : null,
          onNodeCreated: ({ node, index, displayTitle }) => {
            if (index !== 0) return
            if (cleanOverrides) node.runOverrides = cleanOverrides
            if (wantClosedLoop && !startedRun) {
              startedRun = orchestrator.startRun(workspaceId, {
                leadNodeId: node.id,
                goal: String(body.prompt || body.title || displayTitle || '').trim() || displayTitle,
                maxRounds: body.maxRounds,
                overrides: cleanOverrides,
              })
            }
          },
        })
        if (startedRun) result.run = startedRun
        if (!wantClosedLoop && Array.isArray(result?.sessions)) {
          for (const s of result.sessions) {
            if (!s?.nodeId) continue
            store.recordTopologyEvent(workspaceId, {
              kind: 'node_added',
              actor: 'user',
              nodeId: s.nodeId,
              detail: `手动新建节点「${s.title || s.nodeId}」· 角色=${body.role || 'general'}`,
            })
          }
        }
        sse.notify(workspaceId)
        return Response.json({ ok: true, result, snapshot: await snapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph session create route`)

  // POST /api/demiurge/ws-graph/session/send (quick follow-up / steer from canvas)
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/session/send',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const sessionId = String(body.sessionId ?? '').trim()
      const text = String(body.text ?? '').trim()
      if (!sessionId || !text) return Response.json({ error: 'sessionId and text are required' }, { status: 400, headers: NO_STORE })
      try {
        const delivery = await bridge.deliverMessage(sessionId, text, {
          mode: body.mode === 'inject' ? 'inject' : 'wake',
          form: 'canvas-prompt',
          summary: text.slice(0, 60),
        })
        if (body.workspaceId) sse.notify(String(body.workspaceId))
        return Response.json({ ok: true, delivery }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph session send route`)

  // GET /api/demiurge/ws-graph/turns?sessionId=...
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/turns',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request?.url ?? '/', 'http://demiurge.local')
      const sessionId = (url.searchParams.get('sessionId') ?? '').trim()
      if (!sessionId) return Response.json({ error: 'sessionId is required' }, { status: 400, headers: NO_STORE })
      try {
        const turns = await catalog.readSessionTurns(sessionId)
        return Response.json({ sessionId, turns }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 500, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph turns route`)

  // POST /api/demiurge/ws-graph/turns/fork
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/turns/fork',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      const sessionId = String(body.sessionId ?? '').trim()
      if (!workspaceId || !sessionId) return Response.json({ error: 'workspaceId and sessionId are required' }, { status: 400, headers: NO_STORE })
      try {
        const result = await bridge.forkFromTurn({
          workspaceId,
          sessionId,
          atSeq: Number.isFinite(body.atSeq) ? Number(body.atSeq) : undefined,
          title: body.title || '',
          initialPrompt: body.initialPrompt || '',
          provider: body.provider || null,
          model: body.model || null,
          reasoningEffort: body.reasoningEffort || null,
        })
        sse.notify(workspaceId)
        return Response.json({ ok: true, result, snapshot: await snapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph turns fork route`)

  // POST /api/demiurge/ws-graph/turns/compose
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/turns/compose',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      try {
        const result = await bridge.composeFromTurns({
          workspaceId,
          targetWorkspaceId: body.targetWorkspaceId || workspaceId,
          title: body.title || '',
          prompt: body.prompt || '',
          selections: Array.isArray(body.selections) ? body.selections : [],
          provider: body.provider || null,
          model: body.model || null,
          reasoningEffort: body.reasoningEffort || null,
          isolation: body.isolation === 'worktree' ? 'worktree' : 'shared',
        })
        sse.notify(workspaceId)
        return Response.json({ ok: true, result, snapshot: await snapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph turns compose route`)

  // POST /api/demiurge/ws-graph/run (closed-loop orchestration controls & plan approval)
  if (orchestrator) {
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/ws-graph/run',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const rej = guard(request)
        if (rej) return rej
        const parsed = await readJsonBody(request)
        if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
        const body = parsed.value ?? {}
        const workspaceId = String(body.workspaceId ?? '').trim()
        if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
        const action = String(body.action ?? '')
        try {
          let result = null
          if (action === 'start') {
            result = orchestrator.startRun(workspaceId, {
              leadNodeId: body.leadNodeId,
              goal: body.goal || '',
              automationMode: body.automationMode || null,
              maxRounds: body.maxRounds,
              maxAutoNodes: body.maxAutoNodes,
              parentRunId: body.parentRunId || null,
            })
          } else if (action === 'mode') {
            result = { automationMode: store.setAutomationMode(workspaceId, String(body.automationMode ?? 'semi_auto')) }
          } else if (action === 'routing-policy') {
            result = { routingPolicy: store.setRoutingPolicy(workspaceId, body.policy ?? body) }
          } else if (action === 'update-planned-node') {
            result = orchestrator.updatePlannedNode(workspaceId, {
              nodeId: body.nodeId,
              patch: isObject(body.patch) ? body.patch : body,
            })
          } else if (action === 'approve-node') {
            result = await orchestrator.approvePlannedNode(workspaceId, { nodeId: body.nodeId })
          } else if (action === 'reject-node') {
            result = orchestrator.rejectPlannedNode(workspaceId, { nodeId: body.nodeId, reason: body.reason || '' })
          } else if (action === 'dispatch-existing') {
            result = await orchestrator.dispatchExisting(workspaceId, {
              leadNodeId: body.leadNodeId,
              targets: Array.isArray(body.targets) ? body.targets : [],
            })
          } else if (action === 'pause' || action === 'resume' || action === 'stop' || action === 'finish' || action === 'set-max-rounds') {
            result = orchestrator.controlRun(workspaceId, action, {
              maxRounds: body.maxRounds,
              runId: body.runId || null,
              summary: typeof body.summary === 'string' ? body.summary : '',
              extraNote: typeof body.extraNote === 'string' ? body.extraNote : '',
            })
            if (action === 'resume' && result?.status === 'executing') {
              const resumed = await orchestrator.resumePendingFlow(workspaceId, { runId: result.id })
              result = { ...result, resumedTriggered: resumed.triggered, resumedDequeued: resumed.dequeued }
            }
          } else if (action === 'approve-plan') {
            result = await orchestrator.approvePlan(workspaceId, {
              proposalId: body.proposalId || null,
              workers: Array.isArray(body.workers) ? body.workers : null,
              reviewer: body.reviewer !== undefined ? body.reviewer : undefined,
            })
          } else if (action === 'reject-plan') {
            result = orchestrator.rejectPlan(workspaceId, { reason: body.reason || '' })
          } else if (action === 'force-feedback') {
            result = await orchestrator.forceFeedbackToLead(workspaceId, { runId: body.runId || null, leadNodeId: body.leadNodeId || null })
          } else if (action === 'recover-missing') {
            result = await orchestrator.recoverMissingNode(workspaceId, {
              runId: body.runId || null,
              taskId: body.taskId,
            })
          } else if (action === 'handoff') {
            result = await orchestrator.submitHandoff(workspaceId, {
              nodeId: body.nodeId,
              status: body.status || 'done',
              verdict: body.verdict || null,
              summary: body.summary || '（用户手动放行本轮回复作为阶段交接）',
              artifacts: Array.isArray(body.artifacts) ? body.artifacts : [],
              issues: Array.isArray(body.issues) ? body.issues : [],
              forceWake: body.forceWake === true,
            })
          } else {
            return Response.json({ error: `unknown run action: ${action}` }, { status: 400, headers: NO_STORE })
          }
          sse.notify(workspaceId)
          return Response.json({ ok: true, result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
        } catch (error) {
          return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
        }
      },
    }), `${name}: ws-graph run route`)
  }

  // GET & POST /api/demiurge/ws-graph/playbook (single registration: DSH forbids duplicate path)
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/playbook',
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const method = String(request?.method || 'GET').toUpperCase()
      if (method === 'GET') {
        const url = new URL(request?.url ?? '/', 'http://demiurge.local')
        const workspaceId = String(url.searchParams.get('workspaceId') ?? '').trim()
        if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
        const graph = store.getOrCreate(workspaceId)
        const target = resolvePlaybookTarget({ graph, globalCfg: liveCfg() ?? {} })
        const filePath = url.searchParams.get('path')
        try {
          if (!filePath) {
            return Response.json({
              ok: true,
              config: graph.playbookConfig || null,
              target,
              obsidianUri: target.rootDir ? buildObsidianUri(target.rootDir) : null,
              files: target.rootDir ? listPlaybookFiles(target.rootDir) : [],
            }, { headers: NO_STORE })
          }
          if (!target.rootDir) {
            return Response.json({ error: '当前项目未配置有效的手册保存目录' }, { status: 400, headers: NO_STORE })
          }
          const file = readPlaybookFile(target.rootDir, filePath)
          return Response.json({
            ok: true,
            target,
            file,
            obsidianUri: buildObsidianUri(file.path),
          }, { headers: NO_STORE })
        } catch (error) {
          return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
        }
      }
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const action = String(body.action ?? '')
      const graph = store.getOrCreate(workspaceId)
      try {
        if (action === 'config') {
          const globalCfg = liveCfg() ?? {}
          const prevTarget = resolvePlaybookTarget({ graph, globalCfg })
          const nextCfg = store.setPlaybookConfig(workspaceId, body.config ?? body)
          const target = resolvePlaybookTarget({ graph, globalCfg })
          let migration = null
          if (body.migrate !== false && prevTarget.rootDir && target.rootDir && prevTarget.rootDir !== target.rootDir) {
            migration = migratePlaybookDirectory({
              fromDir: prevTarget.rootDir,
              toDir: target.rootDir,
              removeSource: body.removeSource === true,
            })
            if (migration.migrated > 0 || migration.skipped > 0) {
              remapNodePlaybookPaths(graph, prevTarget.rootDir, target.rootDir)
              store.touch(workspaceId, 'playbook-migrated')
            }
          }
          sse.notify(workspaceId)
          return Response.json({
            ok: true,
            config: nextCfg,
            target,
            migration,
            obsidianUri: target.rootDir ? buildObsidianUri(target.rootDir) : null,
            snapshot: fastSnapshot(workspaceId),
          }, { headers: NO_STORE })
        }
        const target = resolvePlaybookTarget({ graph, globalCfg: liveCfg() ?? {} })
        if (action === 'save') {
          if (!target.rootDir) return Response.json({ error: '当前项目未配置有效的手册保存目录' }, { status: 400, headers: NO_STORE })
          const saved = savePlaybookFile(target.rootDir, body.path, body.content)
          return Response.json({ ok: true, saved, target }, { headers: NO_STORE })
        }
        if (action === 'open-dir') {
          if (!target.rootDir) return Response.json({ error: '当前项目未配置有效的手册保存目录' }, { status: 400, headers: NO_STORE })
          const opened = openDirectoryInOs(target.rootDir)
          return Response.json({
            ok: opened.ok,
            error: opened.error ?? null,
            rootDir: target.rootDir,
            obsidianUri: buildObsidianUri(target.rootDir),
          }, { status: opened.ok ? 200 : 400, headers: NO_STORE })
        }
        return Response.json({ error: `unknown playbook action: ${action}` }, { status: 400, headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph playbook route`)

  // POST /api/demiurge/ws-graph/memory (project root PROJECT_MEMORY.md & AGENTS.md management)
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/memory',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const workspaceId = String(body.workspaceId ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const graph = store.getOrCreate(workspaceId)
      const wsMeta = catalog.getWorkspace(workspaceId)
      const workspacePath = graph.workspacePath || wsMeta?.path || ''
      const action = String(body.action ?? 'status')
      try {
        if (action === 'status') {
          return Response.json({ ok: true, status: inspectProjectMemoryStatus(workspacePath) }, { headers: NO_STORE })
        }
        if (action === 'init') {
          const target = resolvePlaybookTarget({ graph, globalCfg: liveCfg() ?? {} })
          const result = initProjectMemoryFiles({
            workspacePath,
            projectTitle: graph.title || wsMeta?.title || workspaceId,
            playbookRootDir: target?.rootDir || null,
          })
          sse.notify(workspaceId)
          return Response.json({ ok: true, ...result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
        }
        if (action === 'read') {
          const kind = body.kind === 'agents' ? 'agents' : 'memory'
          const doc = readProjectRootDoc(workspacePath, kind)
          return Response.json({ ok: true, kind, doc }, { headers: NO_STORE })
        }
        if (action === 'save') {
          const kind = body.kind === 'agents' ? 'agents' : 'memory'
          const saved = saveProjectRootDoc(workspacePath, kind, body.content)
          sse.notify(workspaceId)
          return Response.json({ ok: true, kind, saved, status: inspectProjectMemoryStatus(workspacePath) }, { headers: NO_STORE })
        }
        return Response.json({ error: `unknown memory action: ${action}` }, { status: 400, headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph memory route`)

  // GET /api/demiurge/ws-graph/telemetry (lazy per-run / per-node duration & real token usage summary)
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/telemetry',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request.url)
      const workspaceId = String(url.searchParams.get('workspaceId') ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const runId = String(url.searchParams.get('runId') ?? '').trim() || null
      const force = url.searchParams.get('force') === '1'
      const cacheKey = `${workspaceId}::${runId || 'active'}`
      const cached = !force ? telemetryCache.get(cacheKey) : null
      if (cached && (Date.now() - cached.at) < TELEMETRY_CACHE_TTL_MS) {
        return Response.json({ ok: true, telemetry: cached.data, cached: true }, { headers: NO_STORE })
      }
      try {
        const graph = store.getOrCreate(workspaceId)
        const run = runId ? (graph.runs?.[runId] ?? null) : (graph.activeRunId ? (graph.runs?.[graph.activeRunId] ?? null) : null)
        const targetIds = new Set()
        if (run) {
          if (run.leadNodeId && graph.nodes[run.leadNodeId]) targetIds.add(run.leadNodeId)
          for (const id of (run.roundTracker?.expectedWorkerIds || [])) if (graph.nodes[id]) targetIds.add(id)
          for (const id of (run.roundTracker?.reviewerNodeIds || [])) if (graph.nodes[id]) targetIds.add(id)
          if (run.groupId) {
            for (const n of Object.values(graph.nodes)) {
              if (n && !n.hiddenOnCanvas && n.kind !== 'planned-node' && n.groupId === run.groupId) targetIds.add(n.id)
            }
          }
        }
        if (targetIds.size === 0) {
          for (const n of Object.values(graph.nodes)) {
            if (n && !n.hiddenOnCanvas && n.kind !== 'planned-node' && n.sessionId) targetIds.add(n.id)
          }
        }
        const rows = await Promise.all([...targetIds].map(async (nid) => {
          const n = graph.nodes[nid]
          if (!n?.sessionId) return null
          let usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0, cacheHitRate: null, turnCount: 0, durationMs: 0 }
          try {
            const { events } = await catalog.readSurfaceEvents(n.sessionId)
            usage = summarizeUsageFromEvents(events)
          } catch { /* non-fatal */ }
          return {
            nodeId: n.id,
            sessionId: n.sessionId,
            taskId: n.currentTaskId || null,
            title: n.alias || n.title || n.id,
            role: n.role || 'general',
            provider: n.route?.providerId || 'dsh',
            model: n.route?.model || null,
            ...usage,
          }
        }))
        const nodes = rows.filter(Boolean).sort((a, b) => (b.totalTokens - a.totalTokens) || (b.durationMs - a.durationMs))
        const totals = nodes.reduce((acc, r) => {
          acc.inputTokens += r.inputTokens
          acc.outputTokens += r.outputTokens
          acc.cacheReadTokens += r.cacheReadTokens
          acc.cacheWriteTokens += r.cacheWriteTokens
          acc.totalTokens += r.totalTokens
          acc.activeDurationMs += r.durationMs
          acc.turnCount += r.turnCount
          return acc
        }, { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0, activeDurationMs: 0, turnCount: 0 })
        const cacheDenom = totals.inputTokens + totals.cacheReadTokens
        totals.cacheHitRate = cacheDenom > 0 ? Math.round((totals.cacheReadTokens / cacheDenom) * 1000) / 10 : null
        const createdAt = Number(run?.createdAt) || 0
        const endedAt = run && ['completed', 'stopped'].includes(run.status) ? (Number(run.updatedAt) || Date.now()) : Date.now()
        const wallClockMs = createdAt > 0 && endedAt >= createdAt ? (endedAt - createdAt) : totals.activeDurationMs
        const data = {
          runId: run?.id ?? null,
          round: run?.round ?? 0,
          maxRounds: run?.maxRounds ?? 0,
          status: run?.status ?? null,
          wallClockMs,
          totals,
          nodes,
          computedAt: Date.now(),
        }
        telemetryCache.set(cacheKey, { at: Date.now(), data })
        if (telemetryCache.size > 40) {
          const oldest = telemetryCache.keys().next().value
          if (oldest !== undefined) telemetryCache.delete(oldest)
        }
        return Response.json({ ok: true, telemetry: data, cached: false }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph telemetry route`)

  // GET / POST /api/demiurge/ws-graph/templates (reusable multi-agent topology templates)
  scope.effect(() => connection.fetch.register({
    path: '/api/demiurge/ws-graph/templates',
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      if (request.method === 'GET') {
        return Response.json({ ok: true, templates: tplStore.list() }, { headers: NO_STORE })
      }
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const action = String(body.action ?? 'save-from-canvas')
      try {
        if (action === 'save-from-canvas') {
          const workspaceId = String(body.workspaceId ?? '').trim()
          if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
          const graph = store.getOrCreate(workspaceId)
          const extracted = extractTemplateFromGraph(graph, {
            name: body.name,
            description: body.description || '',
            runId: body.runId || null,
            onlyActiveGroup: body.onlyActiveGroup !== false,
          })
          const saved = tplStore.save(extracted)
          return Response.json({ ok: true, template: saved, templates: tplStore.list() }, { headers: NO_STORE })
        }
        if (action === 'save') {
          const saved = tplStore.save(body.template ?? body)
          return Response.json({ ok: true, template: saved, templates: tplStore.list() }, { headers: NO_STORE })
        }
        if (action === 'delete') {
          const deleted = tplStore.delete(body.templateId ?? body.id)
          return Response.json({ ok: true, deleted, templates: tplStore.list() }, { headers: NO_STORE })
        }
        if (action === 'apply') {
          const workspaceId = String(body.workspaceId ?? '').trim()
          if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
          if (!orchestrator || typeof orchestrator.applyTemplate !== 'function') {
            return Response.json({ error: '编排器未就绪，无法应用模板' }, { status: 400, headers: NO_STORE })
          }
          const tpl = tplStore.get(body.templateId ?? body.id)
          if (!tpl) return Response.json({ error: '未找到指定模板' }, { status: 404, headers: NO_STORE })
          const result = await orchestrator.applyTemplate(workspaceId, tpl, {
            goal: typeof body.goal === 'string' ? body.goal : '',
            startClosedLoop: body.startClosedLoop !== false,
            anchorX: Number.isFinite(body.anchorX) ? Number(body.anchorX) : null,
            anchorY: Number.isFinite(body.anchorY) ? Number(body.anchorY) : null,
          })
          sse.notify(workspaceId)
          return Response.json({ ok: true, result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
        }
        return Response.json({ error: `unknown template action: ${action}` }, { status: 400, headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph templates route`)
}
