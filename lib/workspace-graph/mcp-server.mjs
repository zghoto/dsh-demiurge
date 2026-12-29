// Loopback-only lightweight MCP server exposing all `ws_*` orchestration tools
// over standard MCP HTTP JSON-RPC 2.0 (plus an automatic stdio bridge fallback
// for ACP CLIs without HTTP MCP capability).
//
// Security:
// - Binds strictly to `127.0.0.1:0` (OS-assigned ephemeral port, never LAN-facing).
// - Protects every request with a random per-process Bearer token checked via `timingSafeEqual`.
// - Reuses the exact same tool definitions & permission checks as native DSH host tools.

import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { resolveProgram } from '../acp/agent-check.mjs'

export const WS_MCP_SERVER_NAME = 'dsh_orchestration'
export const HUB_MCP_SERVER_NAME = 'dsh_mcp_hub'
const MAX_BODY_BYTES = 2 * 1024 * 1024
const SUPPORTED_PROTOCOLS = ['2025-03-26', '2024-11-05']
const STDIO_BRIDGE_PATH = fileURLToPath(new URL('./mcp-stdio-bridge.mjs', import.meta.url))

function safeEqualToken(expected, received) {
  const a = Buffer.from(String(expected ?? ''), 'utf8')
  const b = Buffer.from(String(received ?? ''), 'utf8')
  if (a.length === 0 || a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let bytes = 0
    req.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function writeJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(body)
}

function resolveNodeRuntime() {
  try {
    const sysNode = resolveProgram('node')
    if (sysNode) return { command: sysNode, extraEnv: {} }
  } catch { /* fall back to current runtime */ }
  // When running inside Electron (DSH Desktop), `process.execPath` must set ELECTRON_RUN_AS_NODE=1
  // so it behaves as plain Node.js instead of launching a second GUI window.
  const isElectron = Boolean(process.versions?.electron)
  return {
    command: process.execPath,
    extraEnv: isElectron ? { ELECTRON_RUN_AS_NODE: '1' } : {},
  }
}

export class WorkspaceGraphMcpServer {
  /**
   * @param {object} options
   * @param {Array<{ name: string, description: string, parameters: object, execute: Function }>} options.specs
   * @param {(entry: object) => void} [options.onLedger]
   */
  constructor({ specs = [], hubPool = null, isHubServerAllowed = null, onLedger = () => {} } = {}) {
    this.specs = Array.isArray(specs) ? specs : []
    this.specByName = new Map(this.specs.map((s) => [s.name, s]))
    this.hubPool = hubPool
    this.isHubServerAllowed = typeof isHubServerAllowed === 'function' ? isHubServerAllowed : null
    this.onLedger = onLedger
    this.token = randomBytes(24).toString('hex')
    this.server = null
    this.port = 0
    this.url = ''
    this.hubUrl = ''
    this.started = false
    this.startPromise = null
  }

  /** Lazily bind the loopback HTTP listener once. */
  async start() {
    if (this.started && this.url) return this.url
    if (this.startPromise) return this.startPromise
    this.startPromise = new Promise((resolve, reject) => {
      const server = createServer((req, res) => {
        void this._handleRequest(req, res)
      })
      server.on('error', (error) => {
        this.onLedger({ kind: 'ws-mcp-server-error', error: String(error?.message ?? error).slice(0, 240) })
        if (!this.started) {
          this.startPromise = null
          reject(error)
        }
      })
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address()
        const port = typeof addr === 'object' && addr ? addr.port : 0
        this.server = server
        this.port = port
        this.url = `http://127.0.0.1:${port}/mcp`
        this.hubUrl = `http://127.0.0.1:${port}/mcp/hub`
        this.started = true
        // Do not hold Node process alive during graceful exit / tests.
        server.unref?.()
        this.onLedger({ kind: 'ws-mcp-server-started', port })
        resolve(this.url)
      })
    })
    return this.startPromise
  }

  /** Close the loopback listener cleanly on plugin dispose. */
  async close() {
    this.started = false
    this.url = ''
    this.hubUrl = ''
    this.port = 0
    this.startPromise = null
    const server = this.server
    this.server = null
    if (!server) return
    await new Promise((resolve) => {
      try {
        server.close(() => resolve())
      } catch {
        resolve()
      }
    })
  }

  /** Build a Codex `mcp_servers[WS_MCP_SERVER_NAME]` entry for one session (native HTTP transport). */
  codexEntry(sessionId = '') {
    if (!this.started || !this.url) return null
    const sid = String(sessionId ?? '').trim()
    return {
      url: this.url,
      http_headers: {
        Authorization: `Bearer ${this.token}`,
        ...(sid ? { 'X-DSH-Session-Id': sid } : {}),
      },
    }
  }

  /** Build an ACP `session/new` MCP server entry for one session (native HTTP if supported, else stdio bridge). */
  acpEntry(sessionId = '', capabilities = null) {
    if (!this.started || !this.url) return null
    const sid = String(sessionId ?? '').trim()
    if (capabilities && capabilities.http === true) {
      return {
        type: 'http',
        name: WS_MCP_SERVER_NAME,
        url: this.url,
        headers: [
          { name: 'Authorization', value: `Bearer ${this.token}` },
          ...(sid ? [{ name: 'X-DSH-Session-Id', value: sid }] : []),
        ],
      }
    }
    const runtime = resolveNodeRuntime()
    const env = [
      { name: 'DSH_WS_MCP_URL', value: this.url },
      { name: 'DSH_WS_MCP_TOKEN', value: this.token },
      ...(sid ? [{ name: 'DSH_WS_SESSION_ID', value: sid }] : []),
      ...Object.entries(runtime.extraEnv).map(([name, value]) => ({ name, value: String(value) })),
    ]
    return {
      name: WS_MCP_SERVER_NAME,
      command: runtime.command,
      args: [STDIO_BRIDGE_PATH],
      env,
    }
  }

  /** Build a Codex `mcp_servers[HUB_MCP_SERVER_NAME]` entry routed through `/mcp/hub`. */
  codexHubEntry(target = 'codex', sessionId = '') {
    if (!this.started || !this.hubUrl) return null
    const sid = String(sessionId ?? '').trim()
    return {
      url: this.hubUrl,
      http_headers: {
        Authorization: `Bearer ${this.token}`,
        'X-DSH-Target': String(target || 'codex'),
        ...(sid ? { 'X-DSH-Session-Id': sid } : {}),
      },
    }
  }

  /** Build an ACP `session/new` entry routed through `/mcp/hub` (native HTTP or stdio bridge). */
  acpHubEntry(target = 'acp', sessionId = '', capabilities = null) {
    if (!this.started || !this.hubUrl) return null
    const sid = String(sessionId ?? '').trim()
    const tgt = String(target || 'acp').trim()
    if (capabilities && capabilities.http === true) {
      return {
        type: 'http',
        name: HUB_MCP_SERVER_NAME,
        url: this.hubUrl,
        headers: [
          { name: 'Authorization', value: `Bearer ${this.token}` },
          { name: 'X-DSH-Target', value: tgt },
          ...(sid ? [{ name: 'X-DSH-Session-Id', value: sid }] : []),
        ],
      }
    }
    const runtime = resolveNodeRuntime()
    const env = [
      { name: 'DSH_WS_MCP_URL', value: this.hubUrl },
      { name: 'DSH_WS_MCP_TOKEN', value: this.token },
      { name: 'DSH_WS_MCP_TARGET', value: tgt },
      ...(sid ? [{ name: 'DSH_WS_SESSION_ID', value: sid }] : []),
      ...Object.entries(runtime.extraEnv).map(([name, value]) => ({ name, value: String(value) })),
    ]
    return {
      name: HUB_MCP_SERVER_NAME,
      command: runtime.command,
      args: [STDIO_BRIDGE_PATH],
      env,
    }
  }

  async _handleRequest(req, res) {
    try {
      const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (parsedUrl.pathname === '/health') {
        const hubStatus = this.hubPool?.publicStatus?.({ hubUrl: this.hubUrl })
        writeJson(res, 200, {
          ok: true,
          server: WS_MCP_SERVER_NAME,
          tools: this.specs.length,
          hub: hubStatus ? { activeConnections: hubStatus.activeConnections, sharedTools: hubStatus.totalSharedTools } : null,
        })
        return
      }
      const isHub = parsedUrl.pathname === '/mcp/hub'
      if (parsedUrl.pathname !== '/mcp' && !isHub) {
        writeJson(res, 404, { error: 'not found' })
        return
      }
      // Verify Bearer token on every MCP call.
      const authHeader = String(req.headers.authorization ?? '')
      const m = /^Bearer\s+(.+)$/i.exec(authHeader)
      if (!m || !safeEqualToken(this.token, m[1].trim())) {
        writeJson(res, 401, { error: 'unauthorized' })
        return
      }
      if (req.method === 'DELETE' || req.method === 'GET') {
        res.writeHead(405, { allow: 'POST' })
        res.end()
        return
      }
      if (req.method !== 'POST') {
        writeJson(res, 405, { error: 'method not allowed' })
        return
      }

      const rawBody = await readBody(req)
      let message = null
      try {
        message = JSON.parse(rawBody)
      } catch {
        writeJson(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
        return
      }

      const callerSessionId = String(req.headers['x-dsh-session-id'] ?? parsedUrl.searchParams.get('sid') ?? '').trim() || null
      const callerTarget = String(req.headers['x-dsh-target'] ?? parsedUrl.searchParams.get('target') ?? '').trim() || 'codex'
      const response = isHub
        ? await this._dispatchHubRpc(message, { target: callerTarget, callerSessionId })
        : await this._dispatchRpc(message, { callerSessionId })
      if (response === null) {
        res.writeHead(202)
        res.end()
        return
      }
      writeJson(res, 200, response)
    } catch (error) {
      writeJson(res, 500, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32603, message: String(error?.message ?? error) },
      })
    }
  }

  async _dispatchHubRpc(msg, { target = 'codex', callerSessionId = null } = {}) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } }
    }
    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined
    const method = msg.method
    const params = msg.params && typeof msg.params === 'object' ? msg.params : {}

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      return null
    }
    if (!hasId) return null

    if (method === 'initialize') {
      const requested = String(params.protocolVersion ?? '')
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : SUPPORTED_PROTOCOLS[0]
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: HUB_MCP_SERVER_NAME, version: '1.0.0' },
          instructions: 'DSH 统一 MCP Hub 网关：聚合用户在设置页勾选共享给当前智能体的外部 MCP 工具，工具名采用 <serverId>__<toolName> 命名空间。',
        },
      }
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id: msg.id, result: {} }
    }
    if (!this.hubPool) {
      return { jsonrpc: '2.0', id: msg.id, error: { code: -32603, message: 'MCP Hub pool is not initialized' } }
    }
    if (method === 'tools/list') {
      const filterServerKey = this.isHubServerAllowed
        ? (serverKey) => this.isHubServerAllowed(serverKey, callerSessionId)
        : null
      const tools = await this.hubPool.listToolsForTarget(target, { connectMissing: true, filterServerKey })
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema || { type: 'object', properties: {} },
          })),
        },
      }
    }
    if (method === 'tools/call') {
      const name = String(params.name ?? '')
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {}
      try {
        const result = await this.hubPool.callToolForTarget(target, name, args)
        const content = Array.isArray(result?.content) ? result.content : [{ type: 'text', text: String(result ?? '') }]
        this.onLedger({ kind: 'mcp-hub-rpc-call', target, tool: name, sessionId: callerSessionId, ok: !result?.isError })
        return {
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            content,
            ...(result?.isError ? { isError: true } : {}),
          },
        }
      } catch (error) {
        const errText = String(error?.message ?? error)
        this.onLedger({ kind: 'mcp-hub-rpc-call', target, tool: name, sessionId: callerSessionId, ok: false, error: errText.slice(0, 200) })
        return {
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            isError: true,
            content: [{ type: 'text', text: `MCP Hub 工具调用失败：${errText}` }],
          },
        }
      }
    }
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: `Method not found: ${method}` },
    }
  }

  async _dispatchRpc(msg, { callerSessionId = null } = {}) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } }
    }
    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id') && msg.id !== undefined
    const method = msg.method
    const params = msg.params && typeof msg.params === 'object' ? msg.params : {}

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      return null
    }
    if (!hasId) return null

    if (method === 'initialize') {
      const requested = String(params.protocolVersion ?? '')
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : SUPPORTED_PROTOCOLS[0]
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: WS_MCP_SERVER_NAME, version: '1.0.0' },
          instructions: 'DSH 项目编排画布工具集。主决策节点拆解任务、动态增加/重平衡连接节点、派发、读取关联会话、提交交接或结案时必须调用本 MCP 提供的 ws_* 工具；严禁改用内置 spawn_agent / subagent 或以「避免过度编排」为由跳过 ws_propose_plan 亲自包揽子任务。',
        },
      }
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id: msg.id, result: {} }
    }
    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          tools: this.specs.map((spec) => ({
            name: spec.name,
            description: spec.description,
            inputSchema: spec.parameters || { type: 'object', properties: {} },
          })),
        },
      }
    }
    if (method === 'tools/call') {
      const name = String(params.name ?? '')
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {}
      const spec = this.specByName.get(name)
      if (!spec) {
        return {
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            isError: true,
            content: [{ type: 'text', text: `错误：未知的编排工具 "${name}"` }],
          },
        }
      }
      try {
        const resultText = await spec.execute(args, { sessionId: callerSessionId })
        this.onLedger({ kind: 'ws-mcp-tool-call', tool: name, sessionId: callerSessionId, ok: true })
        return {
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            content: [{ type: 'text', text: String(resultText ?? '') }],
          },
        }
      } catch (error) {
        this.onLedger({ kind: 'ws-mcp-tool-call', tool: name, sessionId: callerSessionId, ok: false, error: String(error?.message ?? error).slice(0, 200) })
        return {
          jsonrpc: '2.0',
          id: msg.id,
          result: {
            isError: true,
            content: [{ type: 'text', text: `工具执行失败：${String(error?.message ?? error)}` }],
          },
        }
      }
    }
    return {
      jsonrpc: '2.0',
      id: msg.id,
      error: { code: -32601, message: `Method not found: ${method}` },
    }
  }
}
