// Browser store for Workspace Graph v2 (`/api/demiurge/ws-graph*`).
// Subscribes via SSE keyed by `workspaceId` with exponential backoff reconnect.

const WSG_EMPTY = {
  status: 'idle',
  error: '',
  snapshot: null,
}

const WSG_SNAP_STORAGE_PREFIX = 'dshwg:snap:v1:'

function readCachedSnapshot(workspaceId) {
  if (!workspaceId || typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(`${WSG_SNAP_STORAGE_PREFIX}${workspaceId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && Array.isArray(parsed.nodes) ? parsed : null
  } catch {
    return null
  }
}

function writeCachedSnapshot(workspaceId, snapshot) {
  if (!workspaceId || !snapshot || typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(`${WSG_SNAP_STORAGE_PREFIX}${workspaceId}`, JSON.stringify(snapshot))
  } catch { /* quota exceeded or private mode */ }
}

const wsgStores = new Map()
let wsgProjectsCache = { at: 0, items: [] }
let wsgProjectsInFlight = null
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
  const { headers: customHeaders, ...rest } = opts
  const method = String(rest.method || 'GET').toUpperCase()
  const baseHeaders = method === 'GET' || method === 'HEAD'
    ? {}
    : { 'content-type': 'application/json' }
  const res = await window.fetch(url, {
    credentials: 'same-origin',
    ...rest,
    headers: { ...baseHeaders, ...(customHeaders ?? {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
  return data
}

export async function fetchWorkspaceProjects(force = false) {
  if (!force && wsgProjectsCache.items.length > 0 && Date.now() - wsgProjectsCache.at < 15_000) {
    return wsgProjectsCache.items
  }
  if (!force && wsgProjectsInFlight) return wsgProjectsInFlight
  const url = force ? '/api/demiurge/ws-graph/projects?force=1' : '/api/demiurge/ws-graph/projects'
  const promise = wsgFetchJson(url, { method: 'GET' }).then((data) => {
    const items = Array.isArray(data?.projects) ? data.projects : []
    wsgProjectsCache = { at: Date.now(), items }
    return items
  }).finally(() => {
    if (wsgProjectsInFlight === promise) wsgProjectsInFlight = null
  })
  if (!force) wsgProjectsInFlight = promise
  return promise
}

export async function fetchSessionTurns(sessionId) {
  const data = await wsgFetchJson(`/api/demiurge/ws-graph/turns?sessionId=${encodeURIComponent(sessionId)}`, { method: 'GET' })
  return Array.isArray(data?.turns) ? data.turns : []
}

export function getWorkspaceGraphStore(workspaceId) {
  const key = String(workspaceId ?? '').trim()
  let store = wsgStores.get(key)
  if (store) return store

  const cached = readCachedSnapshot(key)
  let state = cached
    ? { status: 'ready', error: '', snapshot: cached }
    : { ...WSG_EMPTY }
  const listeners = new Set()
  let es = null
  let reconnectTimer = null
  let reconnectDelay = 1200

  const emit = () => {
    for (const fn of [...listeners]) fn()
  }

  const applySnapshot = (snapshot, { force = false } = {}) => {
    if (!snapshot || typeof snapshot !== 'object') return
    if (!force && state.snapshot && Number(snapshot.rev) < Number(state.snapshot.rev)) return
    state = { status: 'ready', error: '', snapshot }
    writeCachedSnapshot(key, snapshot)
    emit()
  }

  const load = async () => {
    if (!key) return
    if (!state.snapshot) {
      state = { ...state, status: 'loading', error: '' }
      emit()
    }
    try {
      const snap = await wsgFetchJson(`/api/demiurge/ws-graph?workspaceId=${encodeURIComponent(key)}`, { method: 'GET' })
      applySnapshot(snap, { force: true })
    } catch (error) {
      if (!state.snapshot) {
        state = { ...state, status: 'error', error: String(error?.message ?? error) }
        emit()
      }
    }
  }

  const closeStream = () => {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
    if (es) { try { es.close() } catch { /* ignore */ } es = null }
  }

  const openStream = () => {
    if (!key || es || typeof EventSource === 'undefined') return
    const sinceRev = Number(state.snapshot?.rev ?? 0) || 0
    const url = `/api/demiurge/ws-graph/stream?workspaceId=${encodeURIComponent(key)}&sinceRev=${sinceRev}`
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

  const post = async (path, body, rollbackSnapshot = null) => {
    try {
      const data = await wsgFetchJson(path, {
        method: 'POST',
        body: JSON.stringify({ workspaceId: key, ...body }),
      })
      if (data?.snapshot) applySnapshot(data.snapshot)
      return data
    } catch (error) {
      if (rollbackSnapshot) {
        state = { ...state, snapshot: rollbackSnapshot }
        emit()
        void load()
      }
      throw error
    }
  }

  // Apply instant local snapshot mutations for zero-latency dragging, edge toggle & delete.
  const optimisticUpdate = (updater) => {
    if (!state.snapshot) return null
    const prev = state.snapshot
    const nextSnap = updater(prev)
    if (nextSnap) {
      state = { ...state, snapshot: nextSnap }
      emit()
      return prev
    }
    return null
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
      let prev = null
      if (payload?.action === 'move' && Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
        prev = optimisticUpdate((snap) => ({
          ...snap,
          nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, x: Math.round(payload.x), y: Math.round(payload.y), pinnedPosition: true } : n),
        }))
      } else if (payload?.action === 'hide') {
        prev = optimisticUpdate((snap) => ({
          ...snap,
          nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, hiddenOnCanvas: true } : n),
        }))
      } else if (payload?.action === 'archive-and-remove' || payload?.action === 'delete-and-remove') {
        prev = optimisticUpdate((snap) => ({
          ...snap,
          nodes: snap.nodes.filter((n) => n.id !== payload.nodeId),
          edges: snap.edges.filter((e) => e.from !== payload.nodeId && e.to !== payload.nodeId),
        }))
      }
      return post('/api/demiurge/ws-graph/node', payload, prev)
    },
    edgeAction: (payload) => {
      let prev = null
      if (payload?.action === 'disconnect') {
        prev = optimisticUpdate((snap) => ({
          ...snap,
          edges: snap.edges.filter((e) => !(e.from === payload.from && e.to === payload.to)),
        }))
      } else if (payload?.action === 'toggle-mode') {
        prev = optimisticUpdate((snap) => ({
          ...snap,
          edges: snap.edges.map((e) => {
            if (!(e.from === payload.from && e.to === payload.to)) return e
            const nextMode = payload.mode === 'full' || payload.mode === 'brief'
              ? payload.mode
              : (e.mode === 'full' ? 'brief' : 'full')
            return { ...e, mode: nextMode }
          }),
        }))
      } else if (payload?.action === 'update' && payload.patch && Object.prototype.hasOwnProperty.call(payload.patch, 'curveOffset')) {
        prev = optimisticUpdate((snap) => ({
          ...snap,
          edges: snap.edges.map((e) => (e.from === payload.from && e.to === payload.to)
            ? { ...e, curveOffset: payload.patch.curveOffset }
            : e),
        }))
      }
      return post('/api/demiurge/ws-graph/edge', payload, prev)
    },
    createSession: (payload) => post('/api/demiurge/ws-graph/session/create', payload),
    sendToSession: (payload) => post('/api/demiurge/ws-graph/session/send', payload),
    forkTurn: (payload) => post('/api/demiurge/ws-graph/turns/fork', payload),
    composeTurns: (payload) => post('/api/demiurge/ws-graph/turns/compose', payload),
    runAction: (payload) => post('/api/demiurge/ws-graph/run', payload),
    detectObsidian: async () => {
      const res = await fetch('/api/demiurge/obsidian-detect', { cache: 'no-store', credentials: 'same-origin' })
      if (!res.ok) return { installed: false, vaults: [] }
      return res.json()
    },
    readPlaybook: async (path = null) => {
      const qs = new URLSearchParams({ workspaceId: key })
      if (path) qs.set('path', path)
      const res = await fetch(`/api/demiurge/ws-graph/playbook?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    },
    savePlaybook: async (path, content) => {
      const res = await fetch('/api/demiurge/ws-graph/playbook', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ workspaceId: key, action: 'save', path, content }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    },
    updatePlaybookConfig: (config, opts = {}) => post('/api/demiurge/ws-graph/playbook', { action: 'config', config, migrate: opts.migrate !== false, removeSource: opts.removeSource === true }),
    openPlaybookDir: async () => {
      const res = await fetch('/api/demiurge/ws-graph/playbook', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ workspaceId: key, action: 'open-dir' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    },
    memoryAction: (payload) => post('/api/demiurge/ws-graph/memory', payload),
    fetchTelemetry: async ({ runId = null, force = false } = {}) => {
      const qs = new URLSearchParams({ workspaceId: key })
      if (runId) qs.set('runId', String(runId))
      if (force) qs.set('force', '1')
      const res = await fetch(`/api/demiurge/ws-graph/telemetry?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    },
    listTemplates: async () => {
      const res = await fetch('/api/demiurge/ws-graph/templates', { cache: 'no-store', credentials: 'same-origin' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    },
    templateAction: (payload) => post('/api/demiurge/ws-graph/templates', payload),
  }

  wsgStores.set(key, store)
  return store
}
