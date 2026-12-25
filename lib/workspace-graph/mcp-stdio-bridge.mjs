// Minimal zero-dependency stdio -> HTTP JSON-RPC bridge for ACP CLIs that do
// not advertise native MCP HTTP transport (`mcpCapabilities.http !== true`).
// Reads one JSON-RPC message per line from stdin, forwards to the plugin's
// loopback-only MCP server, and writes responses back to stdout.

import readline from 'node:readline'

const url = String(process.env.DSH_WS_MCP_URL ?? '').trim()
const token = String(process.env.DSH_WS_MCP_TOKEN ?? '').trim()
const sessionId = String(process.env.DSH_WS_SESSION_ID ?? '').trim()
const target = String(process.env.DSH_WS_MCP_TARGET ?? '').trim()

if (!url || !token) {
  process.stderr.write('[dsh-orchestration-mcp] missing DSH_WS_MCP_URL or DSH_WS_MCP_TOKEN\n')
  process.exit(1)
}

const headers = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
  authorization: `Bearer ${token}`,
  ...(sessionId ? { 'x-dsh-session-id': sessionId } : {}),
  ...(target ? { 'x-dsh-target': target } : {}),
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })

const REQUEST_TIMEOUT_MS = 120_000
let inFlight = 0
let stdinClosed = false
const maybeExit = () => {
  if (stdinClosed && inFlight === 0) process.exit(0)
}

rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  let parsed = null
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    const err = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }
    process.stdout.write(`${JSON.stringify(err)}\n`)
    return
  }
  const hasId = parsed !== null && typeof parsed === 'object' && Object.prototype.hasOwnProperty.call(parsed, 'id') && parsed.id !== undefined
  inFlight += 1
  void (async () => {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: trimmed,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!hasId || res.status === 202 || res.status === 204) return
      const bodyText = await res.text()
      if (!bodyText.trim()) return
      process.stdout.write(`${bodyText.trim()}\n`)
    } catch (error) {
      if (!hasId) return
      const err = {
        jsonrpc: '2.0',
        id: parsed.id ?? null,
        error: { code: -32603, message: `MCP loopback bridge error: ${String(error?.message ?? error)}` },
      }
      process.stdout.write(`${JSON.stringify(err)}\n`)
    } finally {
      inFlight -= 1
      maybeExit()
    }
  })()
})

rl.on('close', () => {
  stdinClosed = true
  maybeExit()
})
