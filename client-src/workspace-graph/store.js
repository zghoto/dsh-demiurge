// Browser store for Workspace Graph v2 (`/api/backend-bridge/ws-graph*`).
// Subscribes via SSE keyed by `workspaceId` with exponential backoff reconnect.

const WSG_EMPTY = {
  status: 'idle',
  error: '',
  snapshot: null,
}

const wsgStores = new Map()
let wsgProjectsCache = { at: 0, items: [] }
let wsgPreferredWorkspaceId = null
const wsgPrefListeners = new Set()

export function setPreferredWorkspaceId(workspaceId) {
  wsgPreferredWorkspaceId = workspaceId ? String(workspaceId) : null
  for (const fn of [...wsgPrefListeners]) fn()
}

export function getPreferredWorkspaceId() {
  return wsgPreferredWorkspaceId
}

export function subscribePreferredWorkspace(fn) {
  wsgPrefListeners.add(fn)
  return () => wsgPrefListeners.delete(fn)
}

async function wsgFetchJson(url, opts = {}) {
  const res = await window.fetch(url, {
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...(opts.headers ?? {}) },
    ...opts,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
  return data
}

export async function fetchWorkspaceProjects(force = false) {
  if (!force && wsgProjectsCache.items.length > 0 && Date.now() - wsgProjectsCache.at < 15_000) {
    return wsgProjectsCache.items
  }
  const url = force ? '/api/backend-bridge/ws-graph/projects?force=1' : '/api/backend-bridge/ws-graph/projects'
  const data = await wsgFetchJson(url, { method: 'GET' })
  const items = Array.isArray(data?.projects) ? data.projects : []
  wsgProjectsCache = { at: Date.now(), items }
  return items
}

export async function fetchSessionTurns(sessionId) {
  const data = await wsgFetchJson(`/api/backend-bridge/ws-graph/turns?sessionId=${encodeURIComponent(sessionId)}`, { method: 'GET' })
  return Array.isArray(data?.turns) ? data.turns : []
}

export function getWorkspaceGraphStore(workspaceId) {
  const key = String(workspaceId ?? '').trim()
  let store = wsgStores.get(key)
  if (store) return store

  let state = { ...WSG_EMPTY }
  const listeners = new Set()
  let es = null
  let reconnectTimer = null
  let reconnectDelay = 1200

  const emit = () => {
    for (const fn of [...listeners]) fn()
  }

  const applySnapshot = (snapshot) => {
    if (!snapshot || typeof snapshot !== 'object') return
    if (state.snapshot && Number(snapshot.rev) < Number(state.snapshot.rev)) return
    state = { status: 'ready', error: '', snapshot }
    emit()
  }

  const load = async () => {
    if (!key) return
    if (!state.snapshot) {
      state = { ...state, status: 'loading', error: '' }
      emit()
    }
    try {
      const snap = await wsgFetchJson(`/api/backend-bridge/ws-graph?workspaceId=${encodeURIComponent(key)}`, { method: 'GET' })
      applySnapshot(snap)
    } catch (error) {
      state = { ...state, status: 'error', error: String(error?.message ?? error) }
      emit()
    }
  }

  const closeStream = () => {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
    if (es) { try { es.close() } catch { /* ignore */ } es = null }
  }

  const openStream = () => {
    if (!key || es || typeof EventSource === 'undefined') return
    const sinceRev = Number(state.snapshot?.rev ?? 0) || 0
    const url = `/api/backend-bridge/ws-graph/stream?workspaceId=${encodeURIComponent(key)}&sinceRev=${sinceRev}`
    try {
      es = new EventSource(url, { withCredentials: true })
    } catch {
      return
    }
    es.addEventListener('snapshot', (event) => {
      reconnectDelay = 1200
      try { applySnapshot(JSON.parse(event.data)) } catch { /* ignore */ }
    })
    es.addEventListener('ready', () => { reconnectDelay = 1200 })
    es.onerror = () => {
      closeStream()
      if (listeners.size === 0) return
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null
        openStream()
      }, reconnectDelay)
      reconnectDelay = Math.min(12_000, Math.round(reconnectDelay * 1.7))
    }
  }

  const post = async (path, body) => {
    const data = await wsgFetchJson(path, {
      method: 'POST',
      body: JSON.stringify({ workspaceId: key, ...body }),
    })
    if (data?.snapshot) applySnapshot(data.snapshot)
    return data
  }

  // Apply instant local snapshot mutations for zero-latency dragging, edge toggle & delete.
  const optimisticUpdate = (updater) => {
    if (!state.snapshot) return
    const nextSnap = updater(state.snapshot)
    if (nextSnap) {
      state = { ...state, snapshot: nextSnap }
      emit()
    }
  }

  store = {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      if (listeners.size === 1) {
        void load()
        openStream()
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) closeStream()
      }
    },
    reload: load,
    optimisticUpdate,
    nodeAction: (payload) => {
      if (payload?.action === 'move' && Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
        optimisticUpdate((snap) => ({
          ...snap,
          nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, x: Math.round(payload.x), y: Math.round(payload.y), pinnedPosition: true } : n),
        }))
      } else if (payload?.action === 'hide') {
        optimisticUpdate((snap) => ({
          ...snap,
          nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, hiddenOnCanvas: true } : n),
        }))
      }
      return post('/api/backend-bridge/ws-graph/node', payload)
    },
    edgeAction: (payload) => {
      if (payload?.action === 'disconnect') {
        optimisticUpdate((snap) => ({
          ...snap,
          edges: snap.edges.filter((e) => !(e.from === payload.from && e.to === payload.to)),
        }))
      } else if (payload?.action === 'toggle-mode') {
        optimisticUpdate((snap) => ({
          ...snap,
          edges: snap.edges.map((e) => {
            if (!(e.from === payload.from && e.to === payload.to)) return e
            const nextMode = payload.mode === 'full' || payload.mode === 'brief'
              ? payload.mode
              : (e.mode === 'full' ? 'brief' : 'full')
            return { ...e, mode: nextMode }
          }),
        }))
      }
      return post('/api/backend-bridge/ws-graph/edge', payload)
    },
    createSession: (payload) => post('/api/backend-bridge/ws-graph/session/create', payload),
    sendToSession: (payload) => post('/api/backend-bridge/ws-graph/session/send', payload),
    forkTurn: (payload) => post('/api/backend-bridge/ws-graph/turns/fork', payload),
    composeTurns: (payload) => post('/api/backend-bridge/ws-graph/turns/compose', payload),
  }

  wsgStores.set(key, store)
  return store
}
