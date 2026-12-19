// Incremental browser store for one session's visual delegation blueprint.
//
// Features:
//   - Native SSE subscription (`/api/backend-bridge/graph/stream`) with exponential
//     backoff reconnect & `sinceRev` resume; no high-frequency polling
//   - rAF-batched `DeltaBatcher` (inspired by Agent-Parliaments) so parallel
//     agent streaming updates flush at most once per animation frame
//   - Gesture-yield coordinator (inspired by dsh-talk-map): defers non-urgent
//     snapshot merges while the user is actively panning, zooming, or dragging
//   - Visibility-aware pause/resume so hidden tabs consume near-zero resources

const EMPTY_GRAPH_STATE = {
  status: 'idle',
  error: '',
  graph: null,
  streamPreviews: {},
  streamActivities: {},
  outputCache: {},
}

const graphStores = new Map()

// Shared passive gesture tracker: while the user is interacting with the canvas,
// snapshot merges wait until 240ms after the last pointer/wheel event.
let lastGestureAt = 0
let gestureInstalled = false
const gestureFlushers = new Set()
let gestureTimer = null

function markCanvasGesture() {
  lastGestureAt = Date.now()
  if (gestureTimer) clearTimeout(gestureTimer)
  gestureTimer = setTimeout(() => {
    gestureTimer = null
    for (const fn of [...gestureFlushers]) fn()
  }, 240)
}

function isGestureActive() {
  return Date.now() - lastGestureAt < 220
}

function ensureGestureListeners() {
  if (gestureInstalled || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
  gestureInstalled = true
  // Only mark gestures when pointer/wheel interacts with our canvas viewport.
  const onEvent = (event) => {
    if (event?.target?.closest?.('.dshbg-viewport')) markCanvasGesture()
  }
  window.addEventListener('wheel', onEvent, { passive: true })
  window.addEventListener('pointermove', (event) => {
    if (event.buttons > 0) onEvent(event)
  }, { passive: true })
}

export function getGraphStore(sessionId) {
  const key = String(sessionId ?? '').trim()
  let store = graphStores.get(key)
  if (store) return store

  let state = { ...EMPTY_GRAPH_STATE }
  const listeners = new Set()
  let es = null
  let reconnectTimer = null
  let reconnectDelay = 1000
  let pendingSnapshot = null
  let pendingDeltas = new Map()
  let rafId = null
  let visHandler = null

  const emit = () => {
    for (const listener of [...listeners]) listener()
  }

  const applySnapshot = (graph) => {
    if (!graph || typeof graph !== 'object') return
    if (state.graph && Number(graph.rev) < Number(state.graph.rev)) return
    // Clear stream previews for nodes that are no longer running.
    const nextPreviews = { ...state.streamPreviews }
    const nextActivities = { ...state.streamActivities }
    for (const node of graph.nodes ?? []) {
      if (node.status !== 'running') {
        delete nextPreviews[node.id]
        delete nextActivities[node.id]
      }
    }
    state = {
      ...state,
      status: 'ready',
      error: '',
      graph,
      streamPreviews: nextPreviews,
      streamActivities: nextActivities,
    }
    emit()
  }

  const flushDeferred = () => {
    if (pendingSnapshot && !isGestureActive()) {
      const snap = pendingSnapshot
      pendingSnapshot = null
      applySnapshot(snap)
    }
  }

  const scheduleDeltaFlush = () => {
    if (rafId !== null) return
    const run = () => {
      rafId = null
      if (pendingDeltas.size === 0) return
      const nextPreviews = { ...state.streamPreviews }
      const nextActivities = { ...state.streamActivities }
      for (const [nodeId, delta] of pendingDeltas.entries()) {
        if (typeof delta.preview === 'string') nextPreviews[nodeId] = delta.preview
        if (typeof delta.activity === 'string') nextActivities[nodeId] = delta.activity
      }
      pendingDeltas = new Map()
      state = { ...state, streamPreviews: nextPreviews, streamActivities: nextActivities }
      emit()
    }
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(run)
    } else {
      rafId = setTimeout(run, 16)
    }
  }

  const fetchSnapshot = async () => {
    if (!key || typeof window === 'undefined' || typeof window.fetch !== 'function') return
    if (state.status === 'idle') {
      state = { ...state, status: 'loading' }
      emit()
    }
    try {
      const response = await window.fetch(`/api/backend-bridge/graph?sessionId=${encodeURIComponent(key)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload = await response.json()
      applySnapshot(payload)
    } catch (error) {
      state = { ...state, status: state.graph ? 'ready' : 'error', error: String(error?.message ?? error) }
      emit()
    }
  }

  const closeStream = () => {
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
    if (es) { try { es.close() } catch { /* ignore */ } es = null }
  }

  const openStream = () => {
    if (!key || listeners.size === 0) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    if (typeof window === 'undefined' || typeof window.EventSource !== 'function') {
      void fetchSnapshot()
      return
    }
    closeStream()
    const sinceRev = state.graph?.rev ?? 0
    const url = `/api/backend-bridge/graph/stream?sessionId=${encodeURIComponent(key)}&sinceRev=${sinceRev}`
    const source = new window.EventSource(url, { withCredentials: true })
    es = source
    source.addEventListener('snapshot', (event) => {
      reconnectDelay = 1000
      try {
        const parsed = JSON.parse(event.data)
        if (isGestureActive()) pendingSnapshot = parsed
        else applySnapshot(parsed)
      } catch { /* ignore malformed frame */ }
    })
    source.addEventListener('delta', (event) => {
      try {
        const parsed = JSON.parse(event.data)
        for (const item of parsed?.items ?? []) {
          if (!item?.nodeId) continue
          const prev = pendingDeltas.get(item.nodeId) ?? {}
          pendingDeltas.set(item.nodeId, { ...prev, ...item })
        }
        scheduleDeltaFlush()
      } catch { /* ignore */ }
    })
    source.addEventListener('ready', () => {
      reconnectDelay = 1000
      if (!state.graph) void fetchSnapshot()
    })
    source.onerror = () => {
      if (es !== source) return
      closeStream()
      if (listeners.size === 0) return
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null
        openStream()
      }, reconnectDelay)
      reconnectDelay = Math.min(15_000, reconnectDelay * 2)
    }
  }

  const post = async (path, body) => {
    const response = await window.fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: key, ...body }),
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok || payload?.ok === false) {
      throw new Error(payload?.error || `HTTP ${response.status}`)
    }
    if (payload?.graph) applySnapshot(payload.graph)
    return payload
  }

  const loadOutput = async (nodeId, v) => {
    const cacheKey = `${nodeId}:v${v || 0}`
    const response = await window.fetch(
      `/api/backend-bridge/graph/output?sessionId=${encodeURIComponent(key)}&nodeId=${encodeURIComponent(nodeId)}&v=${Number(v) || 0}`,
      { cache: 'no-store', credentials: 'same-origin' },
    )
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload?.error || `HTTP ${response.status}`)
    state = {
      ...state,
      outputCache: { ...state.outputCache, [cacheKey]: payload },
    }
    emit()
    return payload
  }

  store = {
    getSnapshot: () => state,
    subscribe(listener) {
      ensureGestureListeners()
      listeners.add(listener)
      gestureFlushers.add(flushDeferred)
      if (listeners.size === 1) {
        if (!state.graph) void fetchSnapshot()
        openStream()
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          visHandler = () => {
            if (document.visibilityState === 'hidden') closeStream()
            else { void fetchSnapshot(); openStream() }
          }
          document.addEventListener('visibilitychange', visHandler)
        }
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          gestureFlushers.delete(flushDeferred)
          closeStream()
          if (visHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visHandler)
            visHandler = null
          }
        }
      }
    },
    refresh: fetchSnapshot,
    mutateNode: (body) => post('/api/backend-bridge/graph/node', body),
    run: (body) => post('/api/backend-bridge/graph/run', body),
    resolveProposal: (body) => post('/api/backend-bridge/graph/proposal', body),
    sendNote: (body) => post('/api/backend-bridge/graph/note', body),
    answerInbox: (body) => post('/api/backend-bridge/graph/inbox', body),
    loadOutput,
  }
  graphStores.set(key, store)
  return store
}
