// MCP tools/list probing against local stdio/HTTP fixtures. No external
// network, real credentials, or third-party MCP servers are used.
//
//   node scripts/test-mcp-tools.mjs
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createMcpToolsCache, probeMcpTools } from '../lib/mcp/tools.mjs'

let checks = 0
const check = (label, condition, detail) => {
  if (!condition) throw new Error(`FAIL ${label}${detail === undefined ? '' : ` -> ${JSON.stringify(detail)}`}`)
  checks++
}

const listen = (server) => new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}/mcp`))
})
const closeServer = (server) => new Promise((resolve) => {
  server.closeAllConnections?.()
  server.close(() => resolve())
})
const readBody = (request) => new Promise((resolve) => {
  let body = ''
  request.setEncoding('utf8')
  request.on('data', (chunk) => { body += chunk })
  request.on('end', () => resolve(body))
})

const fixtureDir = mkdtempSync(join(tmpdir(), 'demiurge-mcp-tools-'))
const fixture = join(fixtureDir, 'fixture-server.mjs')
writeFileSync(fixture, [
  "let buffer = ''",
  "process.stdin.setEncoding('utf8')",
  "const send = (message) => process.stdout.write(JSON.stringify(message) + '\\n')",
  "process.stdin.on('data', (chunk) => {",
  "  buffer += chunk",
  "  let newline",
  "  while ((newline = buffer.indexOf('\\n')) >= 0) {",
  "    const line = buffer.slice(0, newline).trim()",
  "    buffer = buffer.slice(newline + 1)",
  "    if (!line) continue",
  "    let message",
  "    try { message = JSON.parse(line) } catch { continue }",
  "    if (message.method === 'initialize') {",
  "      if (process.env.MCP_FIXTURE_HANG === '1') continue",
  "      if (process.env.MCP_FIXTURE_EXIT) process.exit(Number(process.env.MCP_FIXTURE_EXIT))",
  "      send({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1.0.0' } } })",
  "    } else if (message.method === 'notifications/initialized') {",
  "      continue",
  "    } else if (message.method === 'tools/list') {",
  "      if (process.env.MCP_FIXTURE_HANG === '1') continue",
  "      if (process.env.MCP_FIXTURE_SECRET) {",
  "        send({ jsonrpc: '2.0', id: message.id, error: { code: -32000, message: 'bad key ' + process.env.MCP_FIXTURE_SECRET } })",
  "        continue",
  "      }",
  "      if (!message.params?.cursor) send({ jsonrpc: '2.0', id: message.id, result: { tools: [{ name: 'alpha' }, { name: 'beta' }, { name: 'alpha' }], nextCursor: 'page-2' } })",
  "      else send({ jsonrpc: '2.0', id: message.id, result: { tools: [{ name: 'gamma' }] } })",
  "    }",
  "  }",
  "})",
  "process.stdin.on('end', () => process.exit(0))",
].join('\n'))

try {
  // ── stdio ─────────────────────────────────────────────────────────────────
  {
    const result = await probeMcpTools({ type: 'stdio', command: process.execPath, args: [fixture] }, { timeoutMs: 4000 })
    check('stdio probe initializes paginates and dedupes tools/list names',
      result.ok === true && result.transport === 'stdio'
      && JSON.stringify(result.tools) === JSON.stringify(['alpha', 'beta', 'gamma']), result)
  }
  {
    const secret = 'fixture-secret-token-12345'
    const result = await probeMcpTools({
      type: 'stdio', command: process.execPath, args: [fixture], env: { MCP_FIXTURE_SECRET: secret },
    }, { timeoutMs: 4000 })
    check('stdio RPC errors are reported without leaking environment secrets',
      result.ok === false && result.tools.length === 0
      && /bad key \*\*\*/.test(result.error) && !result.error.includes(secret), result)
  }
  {
    const started = Date.now()
    const result = await probeMcpTools({
      type: 'stdio', command: process.execPath, args: [fixture], env: { MCP_FIXTURE_HANG: '1' },
    }, { timeoutMs: 250 })
    check('a hung stdio server times out and is torn down',
      result.ok === false && /timed out after 250ms/.test(result.error)
      && Date.now() - started < 3000, { result, elapsed: Date.now() - started })
  }
  {
    const result = await probeMcpTools({
      type: 'stdio', command: process.execPath, args: [fixture], env: { MCP_FIXTURE_EXIT: '5' },
    }, { timeoutMs: 4000 })
    check('a stdio server that exits during initialize is reported by exit code',
      result.ok === false && /exited \(code 5\)/.test(result.error), result)
  }
  {
    const result = await probeMcpTools({
      type: 'stdio', command: 'dsh-demiurge-no-such-mcp-command-xyz', args: [],
    }, { timeoutMs: 2500 })
    check('a missing stdio executable fails without throwing',
      result.ok === false && /could not start MCP server/.test(result.error), result)
  }
  {
    const result = await probeMcpTools({ type: 'sse', url: 'http://127.0.0.1:1/events' }, { timeoutMs: 1000 })
    check('SSE definitions report unsupported detection instead of hanging',
      result.ok === false && /SSE is not supported/.test(result.error), result)
  }

  // ── HTTP Streamable JSON ──────────────────────────────────────────────────
  {
    const seen = []
    const server = createServer(async (request, response) => {
      const body = JSON.parse(await readBody(request) ?? '{}')
      seen.push({ method: body.method, headers: request.headers })
      if (body.method === 'initialize') {
        response.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 'fixture-session' })
        response.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} } } }))
        return
      }
      if (body.method === 'notifications/initialized') {
        response.writeHead(202)
        response.end()
        return
      }
      if (body.method === 'tools/list') {
        response.writeHead(200, { 'content-type': 'application/json' })
        if (request.headers['mcp-session-id'] !== 'fixture-session') {
          response.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, error: { code: -32001, message: 'missing session' } }))
          return
        }
        if (!body.params?.cursor) {
          response.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'http_one' }, { name: 'http_two' }], nextCursor: 'next' } }))
        } else {
          response.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'http_three' }] } }))
        }
      }
    })
    const url = await listen(server)
    try {
      const result = await probeMcpTools({
        type: 'http', url, headers: { Authorization: 'Bearer fixture-only-token' },
      }, { timeoutMs: 4000 })
      const toolCalls = seen.filter((entry) => entry.method === 'tools/list')
      check('HTTP probe initializes, carries session/protocol headers, and paginates tools',
        result.ok === true && JSON.stringify(result.tools) === JSON.stringify(['http_one', 'http_two', 'http_three'])
        && toolCalls.length === 2 && toolCalls.every((entry) => entry.headers['mcp-session-id'] === 'fixture-session')
        && seen.some((entry) => entry.method === 'notifications/initialized')
        && seen[0].headers['mcp-protocol-version'] === undefined, { result, seen })
    } finally { await closeServer(server) }
  }

  // ── HTTP Streamable SSE ───────────────────────────────────────────────────
  {
    const server = createServer(async (request, response) => {
      const body = JSON.parse(await readBody(request) ?? '{}')
      if (body.method === 'initialize') {
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} } } }))
        return
      }
      if (body.method === 'notifications/initialized') {
        response.writeHead(202)
        response.end()
        return
      }
      if (body.method === 'tools/list') {
        response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
        const frame = `event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { tools: [{ name: 'sse_alpha' }, { name: 'sse_beta' }] } })}\n\n`
        response.write(`data: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress', params: { progress: 1 } })}\n\n`)
        response.write(frame.slice(0, 23))
        response.write(frame.slice(23))
        response.end()
      }
    })
    const url = await listen(server)
    try {
      const result = await probeMcpTools({ type: 'http', url }, { timeoutMs: 4000 })
      check('HTTP SSE responses are parsed across chunks and notifications are ignored',
        result.ok === true && JSON.stringify(result.tools) === JSON.stringify(['sse_alpha', 'sse_beta']), result)
    } finally { await closeServer(server) }
  }

  // ── HTTP failures / redaction ─────────────────────────────────────────────
  {
    const secret = 'fixture-http-secret-987654'
    const server = createServer(async (request, response) => {
      await readBody(request)
      response.writeHead(401, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: `unauthorized ${secret}` }))
    })
    const url = await listen(server)
    try {
      const result = await probeMcpTools({ type: 'http', url, headers: { Authorization: `Bearer ${secret}` } }, { timeoutMs: 4000 })
      check('HTTP auth failures report the status code and no response secrets',
        result.ok === false && /HTTP 401/.test(result.error) && !result.error.includes(secret), result)
    } finally { await closeServer(server) }
  }
  {
    const server = createServer((_request, response) => response.end('{}'))
    const url = await listen(server)
    await closeServer(server)
    const result = await probeMcpTools({ type: 'http', url }, { timeoutMs: 2500 })
    check('an unreachable HTTP endpoint fails cleanly',
      result.ok === false && /could not reach MCP endpoint/.test(result.error), result)
  }

  // ── cache ─────────────────────────────────────────────────────────────────
  {
    let calls = 0
    let clock = 1000
    const cache = createMcpToolsCache({
      probe: async () => {
        calls++
        const failed = calls === 2
        return { ok: !failed, tools: failed ? [] : ['cached_tool'], transport: 'stdio', error: failed ? 'boom' : undefined }
      },
      now: () => clock,
      successTtlMs: 100,
      errorTtlMs: 40,
    })
    const first = await cache.probe('variant:1', { type: 'stdio' })
    const second = await cache.probe('variant:1', { type: 'stdio' })
    const callsAfterCacheHit = calls
    clock += 150
    const third = await cache.probe('variant:1', { type: 'stdio' })
    const callsAfterExpiry = calls
    const fourth = await cache.probe('variant:1', { type: 'stdio' }, { refresh: true })
    check('successful probes are cached, TTL expiry re-probes, and refresh bypasses the cache',
      first.ok === true && second.cached === true && callsAfterCacheHit === 1
      && third.ok === false && third.cached === false && callsAfterExpiry === 2
      && fourth.ok === true && fourth.cached === false && calls === 3, { first, second, third, fourth, calls })
  }
} finally {
  rmSync(fixtureDir, { recursive: true, force: true })
}

console.log(`mcp-tools: ${checks} checks passed`)
