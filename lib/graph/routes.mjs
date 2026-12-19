// HTTP and SSE routes for the visual delegation blueprint under
// `/api/backend-bridge/graph*`. Registered onto DSH's `connection.fetch`.

import { projectGraph } from './state.mjs'
import { clampMaxParallel } from './scheduler.mjs'

const NO_STORE = { 'cache-control': 'no-store' }

async function readJsonBody(request) {
  try {
    return { ok: true, value: await request.json() }
  } catch {
    return { ok: false, value: null }
  }
}

export function registerGraphRoutes({
  scope,
  connection,
  store,
  scheduler,
  sse,
  observer,
  agentForSession,
  name = 'demiurge',
}) {
  if (!connection?.fetch?.register) return

  const snapshotOf = (sessionId) => {
    observer?.syncAcpDelegations?.(sessionId)
    const graph = store.getOrCreate(sessionId)
    return projectGraph(graph, scheduler.runtimeView())
  }

  // GET /api/backend-bridge/graph?sessionId=...
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
      const sessionId = (url.searchParams.get('sessionId') ?? '').trim()
      if (!sessionId) return Response.json({ error: 'sessionId is required' }, { status: 400, headers: NO_STORE })
      return Response.json(snapshotOf(sessionId), { headers: NO_STORE })
    },
  }), `${name}: graph snapshot route`)

  // GET /api/backend-bridge/graph/stream?sessionId=...&sinceRev=...
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/stream',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
      const sessionId = (url.searchParams.get('sessionId') ?? '').trim()
      if (!sessionId) return Response.json({ error: 'sessionId is required' }, { status: 400, headers: NO_STORE })
      const sinceRev = Number(url.searchParams.get('sinceRev') ?? 0) || 0
      observer?.syncAcpDelegations?.(sessionId)
      return sse.subscribe(sessionId, { signal: request?.signal, sinceRev })
    },
  }), `${name}: graph stream route`)

  // POST /api/backend-bridge/graph/node
  // actions: add | update | move | archive | restore | dep-set | dep-remove | layout | version
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/node',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const sessionId = String(body.sessionId ?? '').trim()
      if (!sessionId) return Response.json({ error: 'sessionId is required' }, { status: 400, headers: NO_STORE })
      const action = String(body.action ?? 'add')
      try {
        let result = null
        if (action === 'add') {
          result = store.addNode(sessionId, body.node ?? body)
        } else if (action === 'update') {
          result = store.updateNode(sessionId, String(body.nodeId ?? ''), body.patch ?? body)
        } else if (action === 'move') {
          result = store.moveNode(sessionId, String(body.nodeId ?? ''), {
            parentId: body.parentId,
            order: body.order,
          })
        } else if (action === 'archive') {
          const nodeId = String(body.nodeId ?? '')
          await scheduler.stopNode(sessionId, nodeId).catch(() => {})
          result = store.archiveNode(sessionId, nodeId)
        } else if (action === 'restore') {
          result = store.restoreNode(sessionId, String(body.nodeId ?? ''))
        } else if (action === 'dep-set') {
          result = store.setDep(sessionId, String(body.nodeId ?? ''), String(body.from ?? ''), body.mode)
        } else if (action === 'dep-remove') {
          result = store.removeDep(sessionId, String(body.nodeId ?? ''), String(body.from ?? ''))
        } else if (action === 'layout') {
          store.setLayout(sessionId, body.layout)
          result = { layout: body.layout }
        } else if (action === 'version') {
          result = store.switchVersion(sessionId, String(body.nodeId ?? ''), Number(body.v))
        } else {
          return Response.json({ error: `unknown action "${action}"` }, { status: 400, headers: NO_STORE })
        }
        return Response.json({ ok: true, result, graph: snapshotOf(sessionId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: graph node route`)

  // POST /api/backend-bridge/graph/run
  // actions: start | stop | rerun | followup | frontier
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/run',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const sessionId = String(body.sessionId ?? '').trim()
      if (!sessionId) return Response.json({ error: 'sessionId is required' }, { status: 400, headers: NO_STORE })
      const action = String(body.action ?? 'start')
      const parentAgent = agentForSession?.(sessionId)
      try {
        let outcome
        if (action === 'start') {
          outcome = await scheduler.runNode(sessionId, String(body.nodeId ?? ''), {
            newVersion: false,
            force: body.force === true,
            parentAgent,
          })
        } else if (action === 'rerun') {
          outcome = await scheduler.runNode(sessionId, String(body.nodeId ?? ''), {
            newVersion: true,
            force: body.force === true,
            parentAgent,
          })
        } else if (action === 'followup') {
          const text = String(body.text ?? '').trim()
          if (!text) return Response.json({ error: 'text is required' }, { status: 400, headers: NO_STORE })
          outcome = await scheduler.runNode(sessionId, String(body.nodeId ?? ''), {
            followUpText: text,
            force: true,
            parentAgent,
          })
        } else if (action === 'stop') {
          outcome = await scheduler.stopNode(sessionId, String(body.nodeId ?? ''))
        } else if (action === 'frontier') {
          outcome = await scheduler.runFrontier(sessionId, {
            rootNodeId: typeof body.rootNodeId === 'string' && body.rootNodeId ? body.rootNodeId : 'N0',
            parentAgent,
          })
        } else {
          return Response.json({ error: `unknown run action "${action}"` }, { status: 400, headers: NO_STORE })
        }
        return Response.json({ ok: true, outcome, graph: snapshotOf(sessionId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: graph run route`)

  // POST /api/backend-bridge/graph/proposal
  // actions: confirm | retract
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/proposal',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const sessionId = String(body.sessionId ?? '').trim()
      const proposalId = String(body.proposalId ?? '').trim()
      if (!sessionId || !proposalId) {
        return Response.json({ error: 'sessionId and proposalId are required' }, { status: 400, headers: NO_STORE })
      }
      const action = String(body.action ?? 'confirm')
      try {
        if (action === 'retract') {
          const proposal = store.retractProposal(sessionId, proposalId)
          return Response.json({ ok: true, proposal, graph: snapshotOf(sessionId) }, { headers: NO_STORE })
        }
        const confirmed = store.confirmProposal(sessionId, proposalId, Array.isArray(body.ops) ? body.ops : null)
        let started = null
        if (body.runNow === true) {
          started = await scheduler.runFrontier(sessionId, { parentAgent: agentForSession?.(sessionId) })
        }
        return Response.json({ ok: true, ...confirmed, started, graph: snapshotOf(sessionId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: graph proposal route`)

  // POST /api/backend-bridge/graph/note
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/note',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const sessionId = String(body.sessionId ?? '').trim()
      if (!sessionId) return Response.json({ error: 'sessionId is required' }, { status: 400, headers: NO_STORE })
      try {
        const note = store.addNote(sessionId, {
          from: typeof body.from === 'string' && body.from ? body.from : 'N0',
          to: String(body.to ?? '').trim(),
          text: String(body.text ?? ''),
          wantReply: body.reply === true || body.wantReply === true,
        })
        const delivery = await scheduler.deliverNote(sessionId, note, agentForSession?.(sessionId))
        return Response.json({ ok: true, note, delivery, graph: snapshotOf(sessionId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: graph note route`)

  // POST /api/backend-bridge/graph/inbox
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/inbox',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: NO_STORE })
      const body = parsed.value ?? {}
      const sessionId = String(body.sessionId ?? '').trim()
      const inboxId = String(body.inboxId ?? '').trim()
      const answer = String(body.answer ?? '').trim()
      if (!sessionId || !inboxId || !answer) {
        return Response.json({ error: 'sessionId, inboxId, and answer are required' }, { status: 400, headers: NO_STORE })
      }
      try {
        const result = await scheduler.answerInboxAndResume(sessionId, inboxId, answer, agentForSession?.(sessionId))
        return Response.json({ ok: true, ...result, graph: snapshotOf(sessionId) }, { headers: NO_STORE })
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: NO_STORE })
      }
    },
  }), `${name}: graph inbox route`)

  // GET /api/backend-bridge/graph/output?sessionId=...&nodeId=...&v=...
  scope.effect(() => connection.fetch.register({
    path: '/api/backend-bridge/graph/output',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
      const sessionId = (url.searchParams.get('sessionId') ?? '').trim()
      const nodeId = (url.searchParams.get('nodeId') ?? '').trim()
      const v = Number(url.searchParams.get('v') ?? 0)
      if (!sessionId || !nodeId) {
        return Response.json({ error: 'sessionId and nodeId are required' }, { status: 400, headers: NO_STORE })
      }
      const graph = store.getOrCreate(sessionId)
      const node = graph.nodes[nodeId]
      if (!node) return Response.json({ error: `unknown node "${nodeId}"` }, { status: 404, headers: NO_STORE })
      const verNum = v > 0 ? v : (node.activeVersion || node.versions[node.versions.length - 1]?.v || 0)
      const ver = node.versions.find((entry) => entry.v === verNum) ?? null
      const output = ver ? store.readVersionOutput(sessionId, nodeId, ver.v) : ''
      return Response.json({
        ok: true,
        nodeId,
        v: ver?.v ?? 0,
        output,
        turns: ver?.turns ?? [],
        maxParallel: clampMaxParallel(scheduler.maxParallel),
      }, { headers: NO_STORE })
    },
  }), `${name}: graph output route`)
}
