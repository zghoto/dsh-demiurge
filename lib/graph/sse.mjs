// Per-session SSE broadcaster for visual delegation graphs.
//
// Uses WHATWG ReadableStream so DSH's `connection.fetch.register` streams
// `text/event-stream` directly without gzip buffering. Structural updates are
// debounced (150ms) and deduplicated by `rev`; streaming text deltas are
// batched (80ms) per node so concurrent agents never flood the browser.

const SNAPSHOT_DEBOUNCE_MS = 150
const DELTA_BATCH_MS = 80
const HEARTBEAT_MS = 25_000

const encoder = new TextEncoder()

function sseFrame(event, data) {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

export class GraphSseHub {
  /**
   * @param {object} options
   * @param {(sessionId: string) => object} options.buildSnapshot
   * @param {number} [options.snapshotDebounceMs]
   * @param {number} [options.deltaBatchMs]
   * @param {number} [options.heartbeatMs]
   */
  constructor(options) {
    this.buildSnapshot = options.buildSnapshot
    this.snapshotDebounceMs = options.snapshotDebounceMs ?? SNAPSHOT_DEBOUNCE_MS
    this.deltaBatchMs = options.deltaBatchMs ?? DELTA_BATCH_MS
    this.heartbeatMs = options.heartbeatMs ?? HEARTBEAT_MS
    /** @type {Map<string, Set<{ send: (chunk: Uint8Array) => void, close: () => void, lastRev: number }>>} */
    this.clients = new Map()
    this.snapshotTimers = new Map()
    this.deltaQueues = new Map()
    this.deltaTimers = new Map()
    this.disposed = false
  }

  /** Number of active SSE subscribers for one session (or total when omitted). */
  subscriberCount(sessionId) {
    if (sessionId !== undefined) return this.clients.get(sessionId)?.size ?? 0
    let total = 0
    for (const set of this.clients.values()) total += set.size
    return total
  }

  /** Build a WHATWG Response streaming SSE frames for `sessionId`. */
  subscribe(sessionId, { signal, sinceRev = 0 } = {}) {
    const key = String(sessionId ?? '').trim()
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
      start: (controller) => {
        const send = (chunk) => {
          try {
            controller.enqueue(chunk)
          } catch {
            cleanup()
          }
        }
        const close = () => {
          cleanup()
          try { controller.close() } catch { /* already closed */ }
        }
        subscriber = { send, close, lastRev: Number(sinceRev) || 0 }
        let set = this.clients.get(key)
        if (!set) { set = new Set(); this.clients.set(key, set) }
        set.add(subscriber)

        // Push initial snapshot if newer than client's `sinceRev`.
        try {
          const snapshot = this.buildSnapshot(key)
          if (snapshot && snapshot.rev > subscriber.lastRev) {
            subscriber.lastRev = snapshot.rev
            send(sseFrame('snapshot', snapshot))
          } else {
            send(sseFrame('ready', { sessionId: key, rev: snapshot?.rev ?? 0 }))
          }
        } catch (error) {
          send(sseFrame('error', { message: String(error?.message ?? error) }))
        }

        heartbeat = setInterval(() => {
          send(encoder.encode(': ping\n\n'))
        }, this.heartbeatMs)
        heartbeat?.unref?.()

        if (signal) {
          if (signal.aborted) close()
          else signal.addEventListener('abort', close, { once: true })
        }
      },
      cancel: () => {
        cleanup()
      },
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

  /** Schedule a debounced snapshot push for all subscribers of `sessionId`. */
  notifyGraph(sessionId) {
    if (this.disposed) return
    const key = String(sessionId ?? '').trim()
    if (!this.clients.has(key)) return
    if (this.snapshotDebounceMs <= 0) {
      this.flushSnapshot(key)
      return
    }
    if (this.snapshotTimers.has(key)) return
    const timer = setTimeout(() => {
      this.snapshotTimers.delete(key)
      this.flushSnapshot(key)
    }, this.snapshotDebounceMs)
    this.snapshotTimers.set(key, timer)
  }

  flushSnapshot(sessionId) {
    const set = this.clients.get(sessionId)
    if (!set || set.size === 0) return
    let snapshot
    try { snapshot = this.buildSnapshot(sessionId) } catch { return }
    if (!snapshot) return
    const payload = sseFrame('snapshot', snapshot)
    for (const sub of [...set]) {
      if (snapshot.rev <= sub.lastRev) continue
      sub.lastRev = snapshot.rev
      sub.send(payload)
    }
  }

  /**
   * Coalesce high-frequency streaming text or tool-activity updates per node
   * and flush once per batch window.
   */
  emitDelta(sessionId, { nodeId, textDelta = '', preview = undefined, activity = undefined }) {
    if (this.disposed) return
    const key = String(sessionId ?? '').trim()
    if (!this.clients.has(key)) return
    let queue = this.deltaQueues.get(key)
    if (!queue) { queue = new Map(); this.deltaQueues.set(key, queue) }
    const existing = queue.get(nodeId) ?? { nodeId, textDelta: '', preview: undefined, activity: undefined }
    if (textDelta) existing.textDelta += textDelta
    if (preview !== undefined) existing.preview = preview
    if (activity !== undefined) existing.activity = activity
    queue.set(nodeId, existing)

    if (this.deltaBatchMs <= 0) {
      this.flushDeltas(key)
      return
    }
    if (this.deltaTimers.has(key)) return
    const timer = setTimeout(() => {
      this.deltaTimers.delete(key)
      this.flushDeltas(key)
    }, this.deltaBatchMs)
    this.deltaTimers.set(key, timer)
  }

  flushDeltas(sessionId) {
    const queue = this.deltaQueues.get(sessionId)
    this.deltaQueues.delete(sessionId)
    const set = this.clients.get(sessionId)
    if (!queue || queue.size === 0 || !set || set.size === 0) return
    const items = [...queue.values()]
    const payload = sseFrame('delta', { sessionId, items, at: Date.now() })
    for (const sub of [...set]) sub.send(payload)
  }

  dispose() {
    this.disposed = true
    for (const timer of this.snapshotTimers.values()) clearTimeout(timer)
    for (const timer of this.deltaTimers.values()) clearTimeout(timer)
    this.snapshotTimers.clear()
    this.deltaTimers.clear()
    this.deltaQueues.clear()
    for (const set of this.clients.values()) {
      for (const sub of [...set]) sub.close()
    }
    this.clients.clear()
  }
}
