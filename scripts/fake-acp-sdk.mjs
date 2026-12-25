// Minimal ACP SDK stand-in for adapter tests. It speaks the same line-delimited
// JSON-RPC shape as @agentclientprotocol/sdk without pulling the host package
// into the standalone test process.
const encoder = new TextEncoder()
const decoder = new TextDecoder()

export const methods = {
  agent: {
    initialize: 'initialize',
    session: {
      new: 'session/new',
      prompt: 'session/prompt',
      cancel: 'session/cancel',
      setConfigOption: 'session/set_config_option',
      setMode: 'session/set_mode',
    },
  },
  client: {
    session: {
      update: 'session/update',
      requestPermission: 'session/request_permission',
    },
  },
}

export const PROTOCOL_VERSION = 1

export function createFakeAcpSdk() {
  return {
    methods,
    PROTOCOL_VERSION,
    ndJsonStream: (writable, readable) => ({ writable, readable }),
    client() {
      // One handler per method, like the real SDK: a vendor notification is
      // registered with its own params parser.
      const notificationHandlers = new Map()
      const requestHandlers = new Map()
      const app = {
        onNotification(method, handlerOrParams, handler) {
          notificationHandlers.set(method, handler ?? handlerOrParams)
          return app
        },
        onRequest(method, handlerOrParams, handler) {
          requestHandlers.set(method, handler ?? handlerOrParams)
          return app
        },
        connect(stream) {
          const writer = stream.writable.getWriter()
          const reader = stream.readable.getReader()
          let nextId = 1
          let buffer = ''
          const pending = new Map()
          const write = async (frame) => writer.write(encoder.encode(JSON.stringify(frame) + '\n'))
          const pump = (async () => {
            for (;;) {
              const { value, done } = await reader.read()
              if (done) return
              buffer += decoder.decode(value, { stream: true })
              let newline
              while ((newline = buffer.indexOf('\n')) >= 0) {
                const line = buffer.slice(0, newline)
                buffer = buffer.slice(newline + 1)
                if (!line.trim()) continue
                const frame = JSON.parse(line)
                if (frame.id !== undefined && (frame.result !== undefined || frame.error !== undefined)) {
                  const entry = pending.get(frame.id)
                  if (!entry) continue
                  pending.delete(frame.id)
                  clearTimeout(entry.timer)
                  if (frame.error) entry.reject(new Error(frame.error.message ?? 'ACP error'))
                  else entry.resolve(frame.result)
                  continue
                }
                if (frame.id !== undefined && frame.method) {
                  const onRequest = requestHandlers.get(frame.method)
                  if (!onRequest) {
                    await write({ jsonrpc: '2.0', id: frame.id, error: { code: -32601, message: `unsupported: ${frame.method}` } })
                    continue
                  }
                  try {
                    const result = await onRequest({ method: frame.method, params: frame.params ?? {} })
                    await write({ jsonrpc: '2.0', id: frame.id, result: result ?? {} })
                  } catch (error) {
                    await write({ jsonrpc: '2.0', id: frame.id, error: { code: -32603, message: String(error) } })
                  }
                  continue
                }
                if (frame.method) {
                  const onNotification = notificationHandlers.get(frame.method)
                  if (onNotification) await onNotification({ method: frame.method, params: frame.params ?? {} })
                }
              }
            }
          })()
          const agent = {
            request(method, params) {
              const id = nextId++
              return new Promise((resolve, reject) => {
                const timer = setTimeout(() => { pending.delete(id); reject(new Error(`ACP request timed out: ${method}`)) }, 5000)
                timer.unref?.()
                pending.set(id, { resolve, reject, timer })
                void write({ jsonrpc: '2.0', id, method, params }).catch(reject)
              })
            },
            notify(method, params) {
              return write({ jsonrpc: '2.0', method, params })
            },
          }
          pump.catch(() => {})
          return { agent }
        },
      }
      return app
    },
  }
}
