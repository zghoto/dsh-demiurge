// Persistent upstream MCP client for the Unified MCP Hub gateway.
// Zero npm dependencies: supports `stdio` (line-delimited JSON-RPC 2.0) and
// `http` (Streamable HTTP with Mcp-Session-Id & SSE response framing).
// Keeps credentials strictly inside the plugin process and redacts errors.

import { execFileSync, spawn as nodeSpawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import readline from 'node:readline'
import { resolveProgram } from '../acp/agent-check.mjs'
import { mergeEnv } from '../shared/fs-utils.mjs'

let cachedUnixPath = null

/**
 * Resolve a complete Unix login-shell `PATH` once per process so macOS/Linux GUI apps
 * (which inherit a minimal `/usr/bin:/bin` PATH) can still find `npx`, `uvx`, `node`, etc.
 */
export function getLoginShellPath() {
  if (process.platform === 'win32') return process.env.PATH || ''
  if (cachedUnixPath !== null) return cachedUnixPath
  const parts = []
  const add = (p) => {
    if (!p) return
    for (const seg of String(p).split(':')) {
      const clean = seg.trim()
      if (clean && !parts.includes(clean)) parts.push(clean)
    }
  }
  add(process.env.PATH)
  try {
    const shell = process.env.SHELL && existsSync(process.env.SHELL) ? process.env.SHELL : '/bin/zsh'
    const out = execFileSync(shell, ['-lc', 'printf %s "$PATH"'], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    add(out)
  } catch { /* fallback to standard directories */ }
  const home = homedir()
  const extraDirs = [
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
    '/usr/local/bin',
    join(home, '.local', 'bin'),
    join(home, '.volta', 'bin'),
    join(home, '.cargo', 'bin'),
    join(home, '.npm-global', 'bin'),
  ]
  for (const d of extraDirs) {
    if (existsSync(d)) add(d)
  }
  cachedUnixPath = parts.join(':')
  return cachedUnixPath
}

const PROTOCOL_VERSION = '2025-03-26'
const MAX_PAGES = 20
const MAX_TOOLS = 500
const DEFAULT_CONNECT_TIMEOUT_MS = 15_000
const DEFAULT_CALL_TIMEOUT_MS = 60_000

const PKG_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version || '0.12.0'
  } catch {
    return '0.12.0'
  }
})()

const CLIENT_INFO = { name: 'dsh-demiurge-hub', version: PKG_VERSION }

const clip = (value, max = 300) => {
  const text = String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

export function redactHubError(message, spec) {
  let text = String(message ?? '')
  const secrets = new Set()
  for (const v of Object.values(spec?.env ?? {})) if (typeof v === 'string' && v.length >= 6) secrets.add(v)
  for (const v of Object.values(spec?.headers ?? {})) if (typeof v === 'string' && v.length >= 6) secrets.add(v)
  for (const v of spec?.args ?? []) if (typeof v === 'string' && v.length >= 8) secrets.add(v)
  if (typeof spec?.url === 'string') {
    try {
      const url = new URL(spec.url)
      if (url.password) secrets.add(url.password)
      for (const v of url.searchParams.values()) if (v.length >= 6) secrets.add(v)
    } catch { /* ignore */ }
  }
  for (const secret of [...secrets].sort((a, b) => b.length - a.length)) {
    text = text.split(secret).join('***')
  }
  return clip(text, 300)
}

function windowsQuote(value) {
  const text = String(value).replace(/[\r\n\0]/g, ' ')
  if (!/[ \t"^&|<>()%!]/.test(text)) return text
  return `"${text.replace(/"/g, '""').replace(/%/g, '%%')}"`
}

function parseSseMessages(bodyText) {
  const messages = []
  let dataLines = []
  const flush = () => {
    if (dataLines.length === 0) return
    const raw = dataLines.join('\n').trim()
    dataLines = []
    if (!raw || raw === '[DONE]') return
    try { messages.push(JSON.parse(raw)) } catch { /* ignore malformed event */ }
  }
  for (const line of String(bodyText ?? '').split(/\r?\n/)) {
    if (line === '') {
      flush()
      continue
    }
    if (line.startsWith(':')) continue
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart())
    }
  }
  flush()
  return messages
}

function rpcErrorMessage(err) {
  if (!err || typeof err !== 'object') return 'MCP upstream returned an error'
  const msg = typeof err.message === 'string' && err.message.trim() ? err.message.trim() : 'MCP upstream returned an error'
  return Number.isFinite(err.code) ? `${msg} (${err.code})` : msg
}

export class McpUpstreamClient {
  /**
   * @param {object} options
   * @param {string} options.id
   * @param {string} options.key
   * @param {object} options.spec
   * @param {number} [options.connectTimeoutMs]
   * @param {number} [options.callTimeoutMs]
   * @param {() => void} [options.onToolsChanged]
   * @param {(err: string) => void} [options.onDisconnect]
   */
  constructor({
    id,
    key,
    spec,
    connectTimeoutMs = DEFAULT_CONNECT_TIMEOUT_MS,
    callTimeoutMs = DEFAULT_CALL_TIMEOUT_MS,
    onToolsChanged = () => {},
    onDisconnect = () => {},
  }) {
    this.id = id
    this.key = key
    this.spec = spec
    this.connectTimeoutMs = connectTimeoutMs
    this.callTimeoutMs = callTimeoutMs
    this.onToolsChanged = onToolsChanged
    this.onDisconnect = onDisconnect

    this.connected = false
    this.connecting = null
    this.closed = false
    this.nextId = 1
    this.pending = new Map()
    this.child = null
    this.rl = null
    this.httpSessionId = null
    this.tools = []
    this.lastLatencyMs = null
  }

  async connect() {
    if (this.connected) return
    if (this.connecting) return this.connecting
    this.closed = false
    this.connecting = (async () => {
      const startAt = Date.now()
      if (this.spec?.type === 'stdio') {
        this._spawnStdio()
      } else if (this.spec?.type === 'http') {
        // Streamable HTTP connects lazily via initialize POST.
      } else {
        throw new Error(`unsupported MCP Hub transport "${this.spec?.type}" (switch this entry to direct mode)`)
      }
      await this._request('initialize', {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: CLIENT_INFO,
      }, this.connectTimeoutMs)
      await this._notify('notifications/initialized', {})
      this.connected = true
      this.lastLatencyMs = Date.now() - startAt
      this.tools = await this.refreshTools()
    })().catch(async (error) => {
      await this.close()
      throw new Error(redactHubError(error?.message ?? error, this.spec))
    }).finally(() => {
      this.connecting = null
    })
    return this.connecting
  }

  async refreshTools() {
    const tools = []
    const seen = new Set()
    let cursor = undefined
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await this._request('tools/list', cursor ? { cursor } : {}, this.connectTimeoutMs)
      if (!result || !Array.isArray(result.tools)) {
        throw new Error('MCP upstream returned invalid tools/list result')
      }
      for (const t of result.tools) {
        if (!t || typeof t !== 'object' || typeof t.name !== 'string') continue
        const name = t.name.trim()
        if (!name || seen.has(name)) continue
        seen.add(name)
        tools.push({
          name,
          description: typeof t.description === 'string' ? t.description : '',
          inputSchema: t.inputSchema && typeof t.inputSchema === 'object'
            ? t.inputSchema
            : { type: 'object', properties: {} },
        })
        if (tools.length >= MAX_TOOLS) break
      }
      cursor = typeof result.nextCursor === 'string' && result.nextCursor ? result.nextCursor : undefined
      if (!cursor || tools.length >= MAX_TOOLS) break
    }
    this.tools = tools
    return tools
  }

  async callTool(name, args = {}, { timeoutMs = null, signal = null } = {}) {
    await this.connect()
    const startAt = Date.now()
    const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : this.callTimeoutMs
    const result = await this._request('tools/call', {
      name: String(name),
      arguments: args && typeof args === 'object' ? args : {},
    }, effectiveTimeout, signal)
    this.lastLatencyMs = Date.now() - startAt
    return result
  }

  async close() {
    this.closed = true
    this.connected = false
    for (const [, waiter] of this.pending) {
      clearTimeout(waiter.timer)
      waiter.reject(new Error('MCP upstream closed'))
    }
    this.pending.clear()
    if (this.rl) {
      try { this.rl.close() } catch { /* ignore */ }
      this.rl = null
    }
    if (this.child) {
      const child = this.child
      this.child = null
      try {
        if (process.platform === 'win32' && child.pid) {
          const killer = nodeSpawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
          killer.on?.('error', () => {})
          killer.unref?.()
        } else if (child.pid) {
          const killGroup = (sig) => {
            try { process.kill(-child.pid, sig) } catch {
              try { child.kill(sig) } catch { /* ignore */ }
            }
          }
          killGroup('SIGTERM')
          const force = setTimeout(() => {
            if (child.exitCode === null) killGroup('SIGKILL')
          }, 1500)
          force.unref?.()
        }
      } catch { /* ignore */ }
    }
    this.httpSessionId = null
  }

  _spawnStdio() {
    const rawCmd = String(this.spec?.command ?? '').trim()
    if (!rawCmd) throw new Error('missing stdio command')
    const args = Array.isArray(this.spec?.args) ? this.spec.args.map((a) => String(a)) : []
    const baseEnv = process.platform !== 'win32'
      ? { ...(process.env ?? {}), PATH: getLoginShellPath() }
      : { ...(process.env ?? {}) }
    const env = mergeEnv(baseEnv, this.spec?.env ?? {})
    const cwd = typeof this.spec?.cwd === 'string' && this.spec.cwd.trim() ? this.spec.cwd.trim() : undefined
    let resolved = rawCmd
    try {
      const found = resolveProgram(rawCmd, env)
      if (found) resolved = found
    } catch { /* use rawCmd */ }

    const isWinShim = process.platform === 'win32' && /\.(cmd|bat)$/i.test(resolved)
    const child = isWinShim
      ? nodeSpawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', [resolved, ...args].map(windowsQuote).join(' ')], {
        cwd,
        env,
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
        windowsVerbatimArguments: true,
      })
      : nodeSpawn(resolved, args, {
        cwd,
        env,
        detached: process.platform !== 'win32',
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      })

    this.child = child
    this.rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity })
    this.rl.on('line', (line) => this._handleStdioLine(line))

    const onEnd = (reason) => {
      if (this.closed) return
      this.connected = false
      this.child = null
      const msg = redactHubError(reason, this.spec)
      for (const [, waiter] of this.pending) {
        clearTimeout(waiter.timer)
        waiter.reject(new Error(msg))
      }
      this.pending.clear()
      this.onDisconnect(msg)
    }
    child.once('error', (err) => onEnd(`failed to start MCP server: ${err?.message ?? err}`))
    child.once('exit', (code, sig) => onEnd(`MCP server exited (${code ?? sig ?? 'unknown'})`))
  }

  _handleStdioLine(line) {
    const trimmed = String(line ?? '').trim()
    if (!trimmed) return
    let msg = null
    try { msg = JSON.parse(trimmed) } catch { return }
    if (!msg || typeof msg !== 'object') return
    if (msg.method === 'notifications/tools/list_changed') {
      this.onToolsChanged()
      return
    }
    if (Object.prototype.hasOwnProperty.call(msg, 'id') && this.pending.has(msg.id)) {
      const waiter = this.pending.get(msg.id)
      this.pending.delete(msg.id)
      clearTimeout(waiter.timer)
      if (msg.error) waiter.reject(new Error(rpcErrorMessage(msg.error)))
      else waiter.resolve(msg.result)
    }
  }

  async _notify(method, params) {
    const payload = JSON.stringify({ jsonrpc: '2.0', method, params })
    if (this.spec?.type === 'stdio') {
      if (!this.child?.stdin?.writable) return
      this.child.stdin.write(`${payload}\n`)
      return
    }
    if (this.spec?.type === 'http') {
      try {
        await fetch(this.spec.url, {
          method: 'POST',
          headers: this._httpHeaders(),
          body: payload,
          signal: AbortSignal.timeout(5000),
        })
      } catch { /* non-fatal notification */ }
    }
  }

  _httpHeaders() {
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    }
    for (const [k, v] of Object.entries(this.spec?.headers ?? {})) {
      headers[k] = String(v)
    }
    if (this.httpSessionId) headers['mcp-session-id'] = this.httpSessionId
    return headers
  }

  _request(method, params, timeoutMs, signal = null) {
    const id = this.nextId++
    if (this.spec?.type === 'stdio') {
      return new Promise((resolve, reject) => {
        if (!this.child?.stdin?.writable) {
          reject(new Error('MCP stdio pipe is not writable'))
          return
        }
        let onAbort = null
        const cleanup = () => {
          clearTimeout(timer)
          if (signal && onAbort) signal.removeEventListener('abort', onAbort)
        }
        const timer = setTimeout(() => {
          this.pending.delete(id)
          cleanup()
          reject(new Error(`MCP request "${method}" timed out after ${timeoutMs}ms`))
        }, timeoutMs)
        timer.unref?.()
        if (signal) {
          if (signal.aborted) {
            cleanup()
            reject(new Error('MCP request aborted'))
            return
          }
          onAbort = () => {
            this.pending.delete(id)
            cleanup()
            try {
              this.child?.stdin?.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'client aborted' } })}\n`)
            } catch { /* ignore */ }
            reject(new Error('MCP request aborted'))
          }
          signal.addEventListener('abort', onAbort, { once: true })
        }
        this.pending.set(id, {
          resolve: (val) => { cleanup(); resolve(val) },
          reject: (err) => { cleanup(); reject(err) },
          timer,
        })
        this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
      })
    }
    if (this.spec?.type === 'http') {
      return this._httpRequest(id, method, params, timeoutMs, signal)
    }
    return Promise.reject(new Error(`unsupported transport: ${this.spec?.type}`))
  }

  async _httpRequest(id, method, params, timeoutMs, externalSignal = null) {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), timeoutMs)
    timer.unref?.()
    const onExtAbort = () => ac.abort()
    if (externalSignal) {
      if (externalSignal.aborted) ac.abort()
      else externalSignal.addEventListener('abort', onExtAbort, { once: true })
    }
    try {
      const res = await fetch(this.spec.url, {
        method: 'POST',
        headers: this._httpHeaders(),
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
        signal: ac.signal,
      })
      const sid = res.headers.get('mcp-session-id')
      if (sid) this.httpSessionId = sid
      if (res.status === 401 || res.status === 403) {
        const authErr = new Error(`authentication required (HTTP ${res.status})`)
        authErr.code = 'AUTH_REQUIRED'
        throw authErr
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from MCP upstream`)
      }
      const ct = String(res.headers.get('content-type') ?? '').toLowerCase()
      const text = await res.text()
      if (ct.includes('text/event-stream')) {
        const messages = parseSseMessages(text)
        const match = messages.find((m) => m && m.id === id)
        if (!match) throw new Error('MCP SSE response did not contain matching reply')
        if (match.error) throw new Error(rpcErrorMessage(match.error))
        return match.result
      }
      const parsed = JSON.parse(text)
      if (parsed?.error) throw new Error(rpcErrorMessage(parsed.error))
      return parsed?.result
    } catch (error) {
      if (error?.code === 'AUTH_REQUIRED') throw error
      if (error?.name === 'AbortError') {
        throw new Error(externalSignal?.aborted ? 'MCP request aborted' : `MCP request "${method}" timed out after ${timeoutMs}ms`)
      }
      throw new Error(redactHubError(error?.message ?? error, this.spec))
    } finally {
      clearTimeout(timer)
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort)
    }
  }
}
