// Turn one Codex turn's event stream into an AsyncIterable<StreamChunk>.
//
// A span is one DSH model call. Notifications arrive asynchronously, so the
// queue converts them into a pull-based iterable; the mapper owns all semantic
// decisions and this file owns only lifetime: abort, failure, and the guarantee
// that the iterable always terminates.
//
// The queue carries the chunks themselves. Every path that produces chunks
// outside the notification stream (abort, idle timeout, a dead process) must
// flush the mapper into the queue before closing it, or those chunks are lost.

/** @typedef {import('@deepseek-ai/dsh-llm').StreamChunk} StreamChunk */

export class ChunkQueue {
  constructor() {
    /** @type {StreamChunk[]} */
    this.chunks = []
    this.head = 0
    this.wake = null
    this.closed = false
  }

  /** @param {StreamChunk} chunk */
  push(chunk) {
    if (this.closed) return
    this.chunks.push(chunk)
    const wake = this.wake
    this.wake = null
    wake?.()
  }

  close() {
    if (this.closed) return
    this.closed = true
    const wake = this.wake
    this.wake = null
    wake?.()
  }

  async *[Symbol.asyncIterator]() {
    while (true) {
      while (this.head < this.chunks.length) {
        const next = this.chunks[this.head]
        this.chunks[this.head] = undefined
        this.head += 1
        if (this.head >= 64 && this.head * 2 >= this.chunks.length) {
          this.chunks = this.chunks.slice(this.head)
          this.head = 0
        }
        yield next
      }
      if (this.head > 0) {
        this.chunks.length = 0
        this.head = 0
      }
      if (this.closed) return
      await new Promise((resolve) => { this.wake = resolve })
    }
  }
}

/**
 * Drive one turn to a terminal chunk.
 *
 * @param {object} input
 * @param {import('./mapper.mjs').CodexMapper} input.mapper
 * @param {ChunkQueue} input.queue
 * @param {AbortSignal} [input.signal]
 * @param {() => void} [input.onAbort] interrupt the live turn
 * @param {() => boolean} [input.streamEnded] true once the transport is gone
 * @param {() => boolean} [input.waiting] true while an approval/input or host tool call is pending
 * @param {number} [input.idleTimeoutMs] bound on silence from the provider
 * @returns {AsyncGenerator<StreamChunk>}
 */
export async function* driveSpan(input) {
  const { mapper, queue } = input
  const idleTimeoutMs = input.idleTimeoutMs ?? 120_000
  const flush = () => {
    for (const chunk of mapper.take()) queue.push(chunk)
  }

  if (input.signal?.aborted) {
    mapper.abort('Codex turn was aborted before it started')
    for (const chunk of mapper.take()) yield chunk
    return
  }

  let abortHandler = null
  if (input.signal) {
    abortHandler = () => {
      try { input.onAbort?.() } catch { /* the interrupt is best effort */ }
      mapper.abort()
      flush()
      queue.close()
    }
    input.signal.addEventListener('abort', abortHandler, { once: true })
  }

  let watchdog = null
  const armWatchdog = () => {
    if (watchdog) clearTimeout(watchdog)
    if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0) return
    watchdog = setTimeout(() => {
      // A human may need longer than the provider silence budget. While the
      // host is displaying an approval/input card or running a tool, silence is expected.
      if (input.waiting?.()) {
        armWatchdog()
        return
      }
      // A provider that stops speaking must not hang the turn; the host only
      // ever sees a terminal chunk.
      mapper.fail({ message: `Codex produced no output for ${idleTimeoutMs}ms`, code: 'TIMEOUT' })
      flush()
      queue.close()
    }, idleTimeoutMs)
    watchdog.unref?.()
  }

  try {
    armWatchdog()
    for await (const chunk of queue) {
      // Every drained chunk is proof the provider is alive.
      armWatchdog()
      yield chunk
      if (mapper.done) {
        // Closing is enough: the queue drains what is already buffered (the
        // finish chunk included) before its iterator returns. Breaking here
        // would discard the rest of the turn.
        queue.close()
        continue
      }
      if (input.streamEnded?.()) {
        // The process died mid-turn: nothing more will arrive, so the turn must
        // fail now rather than wait out the idle timeout.
        if (!mapper.done) {
          mapper.fail({ message: 'codex app-server exited before the turn completed', code: 'TRANSPORT' })
          flush()
        }
        queue.close()
      }
    }
    // Anything the mapper produced on the way out.
    for (const chunk of mapper.take()) yield chunk
    if (!mapper.done) {
      mapper.fail({ message: 'Codex turn ended without a terminal event', code: 'MALFORMED_RESPONSE' })
      for (const chunk of mapper.take()) yield chunk
    }
  } finally {
    if (watchdog) clearTimeout(watchdog)
    if (abortHandler && input.signal) input.signal.removeEventListener('abort', abortHandler)
    queue.close()
  }
}
