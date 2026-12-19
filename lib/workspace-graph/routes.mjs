// HTTP & SSE routes for Workspace Graph v2 under `/api/backend-bridge/ws-graph*`.
// Registered onto DSH's `connection.fetch` (inherits built-in connection auth).

import { computeEdgeSyncState } from './context-compiler.mjs'
import { sessionIdFromNodeId } from './store.mjs'

const NO_STORE = { 'cache-control': 'no-store' }
const encoder = new TextEncoder()

function sseFrame(event, data) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

async function readJsonBody(request) {
  try {
    return { ok: true, value: await request.json() }
  } catch {
    return { ok: false, value: null }
  }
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

    const cleanup = () => {
      if (heartbeat) { clearInterval(heartbeat); heartbeat = null }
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
          try { controller.enqueue(chunk) } catch { cleanup() }
        }
        const close = () => {
          cleanup()
          try { controller.close() } catch { /* already closed */ }
        }
        subscriber = { send, close, lastRev: Number(sinceRev) || 0 }
        let set = this.clients.get(key)
        if (!set) { set = new Set(); this.clients.set(key, set) }
        set.add(subscriber)

        try {
          const snapshot = await this.buildSnapshot(key)
          if (snapshot && snapshot.rev > subscriber.lastRev) {
            subscriber.lastRev = snapshot.rev
            send(sseFrame('snapshot', snapshot))
          } else {
            send(sseFrame('ready', { workspaceId: key, rev: snapshot?.rev ?? 0 }))
          }
        } catch (error) {
          send(sseFrame('error', { message: String(error?.message ?? error) }))
        }

        heartbeat = setInterval(() => send(encoder.encode(': ping\n\n')), this.heartbeatMs)
        heartbeat?.unref?.()

        if (signal) {
          if (signal.aborted) close()
          else signal.addEventListener('abort', close, { once: true })
        }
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
export async function buildWorkspaceGraphSnapshot({ workspaceId, catalog, store, force = false }) {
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
    // Also backfill fresh title into stored external nodes that had a placeholder id.
    if (live?.title && node.title !== live.title && /^session-[0-9a-f]{4}$/i.test(String(node.title || ''))) {
      node.title = live.title
    }
    return {
      ...node,
      title: live?.title || node.title,
      sourceWorkspaceTitle: node.kind === 'external-session'
        ? (live?.workspaceTitle || node.sourceWorkspaceTitle)
        : (graph.title || node.sourceWorkspaceTitle),
      status: live?.status ?? (node.sessionId ? 'offline' : 'idle'),
      isLive: Boolean(live?.isLive),
      pinned: Boolean(live?.pinned),
      isSeeded: Boolean(live?.isSeeded),
      parentSession: live?.parentSession ?? null,
      liveUpdatedAt: live?.updatedAt ?? node.updatedAt ?? 0,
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

  return {
    version: graph.version,
    rev: graph.rev,
    workspaceId: graph.workspaceId,
    workspacePath: graph.workspacePath,
    title: graph.title,
    layoutMode: graph.layoutMode,
    updatedAt: graph.updatedAt,
    nodes,
    edges,
    groups,
    stats: {
      totalNodes: nodes.filter((n) => !n.hiddenOnCanvas).length,
      hiddenNodes: nodes.filter((n) => n.hiddenOnCanvas).length,
      externalNodes: nodes.filter((n) => !n.hiddenOnCanvas && n.kind === 'external-session').length,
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
  sse,
  name = 'demiurge',
}) {
  if (!connection?.fetch?.register) return

  const guard = (request) => {
    if (typeof connection.requestRejection === 'function') {
      const rej = connection.requestRejection(request)
      if (rej) return rej
    }
    return null
  }

  const snapshot = (workspaceId, force = false) => buildWorkspaceGraphSnapshot({ workspaceId, catalog, store, force })

  // Fast in-memory snapshot for pure topology mutations (move, hide, toggle-mode, disconnect)
  // so dragging nodes or deleting edges never stalls on disk/title scans.
  const fastSnapshot = (workspaceId) => {
    const graph = store.getOrCreate(workspaceId)
    const nodes = Object.values(graph.nodes).map((n) => ({
      ...n,
      status: n.status ?? (n.lifecycle === 'working' ? 'running' : 'idle'),
      provider: n.route?.providerId ?? 'dsh',
      model: n.route?.model ?? null,
    }))
    const edges = Object.values(graph.edges).map((e) => ({
      ...e,
      syncState: computeEdgeSyncState(e, graph.nodes[e.from]?.updatedAt ?? 0),
    }))
    const groups = Object.values(graph.groups)
    return {
      version: graph.version,
      rev: graph.rev,
      workspaceId: graph.workspaceId,
      workspacePath: graph.workspacePath,
      title: graph.title,
      layoutMode: graph.layoutMode,
      updatedAt: graph.updatedAt,
      nodes,
      edges,
      groups,
      stats: {
        totalNodes: nodes.filter((n) => !n.hiddenOnCanvas).length,
        hiddenNodes: nodes.filter((n) => n.hiddenOnCanvas).length,
        externalNodes: nodes.filter((n) => !n.hiddenOnCanvas && n.kind === 'external-session').length,
        edges: edges.length,
        staleEdges: edges.filter((e) => e.syncState === 'stale').length,
        running: nodes.filter((n) => !n.hiddenOnCanvas && n.status === 'running').length,
      },
    }
  }

  // GET /api/backend-bridge/ws-graph/projects
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/projects',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      try {
        const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
        const force = url.searchParams.get('force') === '1'
        const projects = await catalog.listProjectsWithSessions({ includeArchived: false, force })
        return Response.json({ projects }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 500, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph projects route`)

  // GET /api/backend-bridge/ws-graph?workspaceId=...
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
      const workspaceId = (url.searchParams.get('workspaceId') ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      try {
        return Response.json(await snapshot(workspaceId, url.searchParams.get('force') === '1'), { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 500, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph snapshot route`)

  // GET /api/backend-bridge/ws-graph/stream?workspaceId=...&sinceRev=...
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/stream',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
      const workspaceId = (url.searchParams.get('workspaceId') ?? '').trim()
      if (!workspaceId) return Response.json({ error: 'workspaceId is required' }, { status: 400, headers: NO_STORE })
      const sinceRev = Number(url.searchParams.get('sinceRev') ?? 0) || 0
      return sse.subscribe(workspaceId, { signal: request?.signal, sinceRev })
    },
  }), `${name}: ws-graph stream route`)

  // POST /api/backend-bridge/ws-graph/node
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/node',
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
        if (action === 'move') {
          result = store.moveNode(workspaceId, String(body.nodeId ?? ''), { x: Number(body.x), y: Number(body.y) })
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
            x: Number.isFinite(body.x) ? Number(body.x) : undefined,
            y: Number.isFinite(body.y) ? Number(body.y) : undefined,
          })
        } else if (action === 'hide') {
          result = store.setNodeHidden(workspaceId, String(body.nodeId ?? ''), true)
        } else if (action === 'restore') {
          result = store.setNodeHidden(workspaceId, String(body.nodeId ?? ''), false)
        } else if (action === 'update-meta') {
          result = store.updateNodeMeta(workspaceId, String(body.nodeId ?? ''), body.patch ?? body)
        } else if (action === 'auto-layout') {
          store.autoLayout(workspaceId, body.mode ?? 'dag-lr')
          result = { layoutMode: body.mode ?? 'dag-lr' }
        } else if (action === 'group-upsert') {
          result = store.upsertGroup(workspaceId, body.group ?? body)
        } else if (action === 'group-delete') {
          result = { deleted: store.deleteGroup(workspaceId, String(body.groupId ?? '')) }
        } else {
          return Response.json({ error: `unknown node action: ${action}` }, { status: 400, headers: NO_STORE })
        }
        sse.notify(workspaceId)
        return Response.json({ ok: true, result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph node route`)

  // POST /api/backend-bridge/ws-graph/edge
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/edge',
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
            autoSync: Boolean(body.autoSync),
            sourceTurns: body.sourceTurns ?? null,
          })
          result = edge
          if (body.injectNow === true) {
            result = await bridge.syncEdge(workspaceId, from, to, { wake: Boolean(body.wake) })
          }
        } else if (action === 'toggle-mode') {
          result = store.toggleEdgeMode(workspaceId, from, to, body.mode ?? null)
        } else if (action === 'update') {
          result = store.updateEdge(workspaceId, from, to, body.patch ?? body)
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
        sse.notify(workspaceId)
        return Response.json({ ok: true, result, snapshot: fastSnapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph edge route`)

  // POST /api/backend-bridge/ws-graph/session/create
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/session/create',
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
        const result = await bridge.createOrchestratedSessions({
          workspaceId,
          targetWorkspaceId: body.targetWorkspaceId || workspaceId,
          title: body.title || '',
          prompt: body.prompt || '',
          provider: body.provider || null,
          model: body.model || null,
          reasoningEffort: body.reasoningEffort || null,
          role: body.role || 'general',
          isolation: body.isolation === 'worktree' ? 'worktree' : 'shared',
          agentPreset: body.agentPreset || undefined,
          upstreamEdges: Array.isArray(body.upstreamEdges) ? body.upstreamEdges : [],
          fanOutRoutes: Array.isArray(body.fanOutRoutes) ? body.fanOutRoutes : null,
          groupId: body.groupId || null,
          x: Number.isFinite(body.x) ? Number(body.x) : null,
          y: Number.isFinite(body.y) ? Number(body.y) : null,
        })
        sse.notify(workspaceId)
        return Response.json({ ok: true, result, snapshot: await snapshot(workspaceId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ error: String(error?.message ?? error) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: ws-graph session create route`)

  // POST /api/backend-bridge/ws-graph/session/send (quick follow-up / steer from canvas)
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/session/send',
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

  // GET /api/backend-bridge/ws-graph/turns?sessionId=...
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/turns',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const rej = guard(request)
      if (rej) return rej
      const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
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

  // POST /api/backend-bridge/ws-graph/turns/fork
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/turns/fork',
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

  // POST /api/backend-bridge/ws-graph/turns/compose
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/ws-graph/turns/compose',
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
}
