// Line-delimited JSON-RPC over a child process's stdio.
//
// Four frame kinds arrive on stdout: responses to our requests, notifications,
// server->client requests, and (rarely) malformed lines. This layer knows none
// of Codex's semantics; it only routes frames and never lets an unexpected one
// kill the connection.
//
// The critical behaviour is `answer()`: the official provider fails the whole
// run on an unrecognised server request, so any MCP callback would take the
// conversation down. Here an unknown method gets a conservative reply and a
// diagnostic instead.

/** @typedef {{ id: number|string, method: string, params?: object }} ServerRequest */

export class CodexWire {
  /**
   * @param {object} io
   * @param {{ write(line: string): void, end(): void }} io.stdin
   * @param {AsyncIterable<string>} io.lines stdout, one JSON frame per line
   * @param {(entry: object) => void} [io.onDiagnostic]
   * @param {() => void} [io.onClose]
   */
  constructor(io) {
    this.stdin = io.stdin
    this.onDiagnostic = io.onDiagnostic ?? (() => {})
    this.onClose = io.onClose ?? (() => {})
    this.nextId = 1
    /** @type {Map<number, { method: string, resolve: Function, reject: Function, timer: any }>} */
    this.pending = new Map()
    /** @type {Map<string, Set<(params: object, request: ServerRequest) => unknown>>} */
    this.serverRequestHandlers = new Map()
    /** @type {Map<string, Set<(params: object) => void>>} */
    this.notificationHandlers = new Map()
    this.closed = false
    this.inputEnded = false
    this.pump(io.lines)
  }

  async pump(lines) {
    try {
      for await (const line of lines) {
        if (this.closed) return
        if (!line.trim()) continue
        let frame
        try {
          frame = JSON.parse(line)
        } catch {
          this.diagnostic('unparsable-frame', { bytes: line.length })
          continue
        }
        this.route(frame)
      }
    } finally {
      this.inputEnded = true
      // A process that stops speaking before its responses arrive must not
      // leave callers hanging forever.
      this.rejectAll(new Error('codex app-server closed its output stream'))
      this.onClose()
    }
  }

  route(frame) {
    const hasId = frame.id !== undefined && frame.id !== null
    if (hasId && (frame.result !== undefined || frame.error !== undefined)) {
      this.settle(frame)
      return
    }
    if (hasId && typeof frame.method === 'string') {
      void this.handleServerRequest(frame)
      return
    }
    if (typeof frame.method === 'string') {
      const handlers = this.notificationHandlers.get(frame.method)
      if (handlers?.size) {
        for (const handler of handlers) {
          try {
            handler(frame.params ?? {})
          } catch (error) {
            this.diagnostic('notification-handler-threw', { method: frame.method, error: String(error) })
          }
        }
      } else {
        this.diagnostic('unhandled-notification', { method: frame.method })
      }
      return
    }
    this.diagnostic('unroutable-frame', { keys: Object.keys(frame).slice(0, 8) })
  }

  settle(frame) {
    const entry = this.pending.get(frame.id)
    if (!entry) {
      this.diagnostic('unsolicited-response', { id: frame.id })
      return
    }
    this.pending.delete(frame.id)
    clearTimeout(entry.timer)
    if (frame.error) {
      const error = new Error(frame.error.message ?? 'codex app-server returned an error')
      error.code = frame.error.code
      error.data = frame.error.data
      entry.reject(error)
    } else {
      entry.resolve(frame.result)
    }
  }

  async handleServerRequest(frame) {
    const handlers = this.serverRequestHandlers.get(frame.method)
    const request = { id: frame.id, method: frame.method, params: frame.params ?? {} }
    if (!handlers?.size) {
      // Fail closed, never fail the connection: an unrecognised request means we
      // cannot grant it, but the turn can still finish without it.
      this.diagnostic('unsupported-server-request', { method: frame.method })
      this.answer(request.id, conservativeReply(frame.method))
      return
    }
    // One process can serve several threads. A handler returns undefined to
    // defer a request that belongs to another turn; the first concrete reply
    // claims it. Async approval waits are awaited before the next handler.
    for (const handler of [...handlers]) {
      let reply
      try {
        reply = handler(request.params, request)
        if (reply && typeof reply.then === 'function') reply = await reply
      } catch (error) {
        this.diagnostic('server-request-rejected', { method: frame.method, error: String(error) })
        continue
      }
      if (reply !== undefined) {
        this.answer(request.id, reply ?? {})
        return
      }
    }
    this.diagnostic('unsupported-server-request', { method: frame.method })
    this.answer(request.id, conservativeReply(frame.method))
  }

  /**
   * @param {string} method
   * @param {(params: object, request: ServerRequest) => unknown} handler
   * @returns {() => void} disposer for exactly this handler
   */
  onServerRequest(method, handler) {
    let handlers = this.serverRequestHandlers.get(method)
    if (!handlers) this.serverRequestHandlers.set(method, handlers = new Set())
    handlers.add(handler)
    return () => {
      handlers.delete(handler)
      if (handlers.size === 0) this.serverRequestHandlers.delete(method)
    }
  }

  /** @param {string} method @param {(params: object) => void} handler */
  onNotification(method, handler) {
    let handlers = this.notificationHandlers.get(method)
    if (!handlers) this.notificationHandlers.set(method, handlers = new Set())
    handlers.add(handler)
    return () => {
      handlers.delete(handler)
      if (handlers.size === 0) this.notificationHandlers.delete(method)
    }
  }

  /**
   * @param {string} method
   * @param {object} [params]
   * @param {number} [timeoutMs]
   */
  request(method, params = {}, timeoutMs = 120_000) {
    if (this.closed || this.inputEnded) {
      // Both states can never produce a response, so queueing would only burn
      // the caller's timeout.
      return Promise.reject(new Error(`codex app-server is not available for ${method}`))
    }
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.delete(id)) return
        reject(new Error(`codex app-server did not answer ${method} within ${timeoutMs}ms`))
      }, timeoutMs)
      timer.unref?.()
      this.pending.set(id, { method, resolve, reject, timer })
      this.write({ jsonrpc: '2.0', id, method, params })
    })
  }

  /** @param {string} method @param {object} [params] */
  notify(method, params = {}) {
    this.write({ jsonrpc: '2.0', method, params })
  }

  /** Reply to a server->client request. */
  answer(id, result) {
    this.write({ jsonrpc: '2.0', id, result })
  }

  /** Reply to a server->client request with a JSON-RPC error. */
  answerError(id, message, code = -32603) {
    this.write({ jsonrpc: '2.0', id, error: { code, message } })
  }

  write(frame) {
    if (this.closed) return
    try {
      this.stdin.write(JSON.stringify(frame) + '\n')
    } catch (error) {
      this.diagnostic('write-failed', { error: String(error) })
    }
  }

  rejectAll(error) {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer)
      entry.reject(error)
    }
    this.pending.clear()
  }

  diagnostic(kind, detail) {
    this.onDiagnostic({ at: new Date().toISOString(), kind, ...detail })
  }

  /** True when stdout ended before a terminal notification was seen. */
  endedBeforeTerminal(terminalSeen) {
    return this.inputEnded && !terminalSeen
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.rejectAll(new Error('codex app-server connection was closed'))
    try {
      this.stdin.end()
    } catch {
      // The child may already be gone.
    }
  }
}

/**
 * The safest reply for a server request we do not implement: grant nothing.
 * Each shape is the one the protocol expects, so Codex can continue rather than
 * treating the answer as malformed.
 */
export function conservativeReply(method) {
  switch (method) {
    case 'item/commandExecution/requestApproval':
    case 'item/fileChange/requestApproval':
    case 'applyPatchApproval':
    case 'execCommandApproval':
      return { decision: 'decline' }
    case 'item/permissions/requestApproval':
      return { permissions: {}, scope: 'turn' }
    case 'item/tool/requestUserInput':
      return { answers: {} }
    case 'mcpServer/elicitation/request':
      return { action: 'decline', content: null, _meta: null }
    case 'item/tool/call':
      // The live 0.174.0 probe verified this response shape. With no handler,
      // fail explicitly rather than letting the model invent a tool result.
      return { success: false, contentItems: [] }
    default:
      return {}
  }
}
