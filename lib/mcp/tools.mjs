// Short-lived MCP clients used only to answer "which tools does this server
// expose?". Each probe starts the configured stdio server (or talks to its
// Streamable HTTP endpoint), performs initialize + tools/list, and shuts the
// connection down. Results contain tool names, never arguments, env, headers
// or server stderr.

import { spawn as nodeSpawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolveProgram } from '../acp/agent-check.mjs'
import { mergeEnv } from '../shared/fs-utils.mjs'

export const MCP_PROBE_TIMEOUT_MS = 12_000
export const MCP_TOOLS_SUCCESS_TTL_MS = 5 * 60_000
export const MCP_TOOLS_ERROR_TTL_MS = 20_000

const PROTOCOL_VERSION = '2025-06-18'
const PKG_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version || '0.12.0'
  } catch {
    return '0.12.0'
  }
})()
const CLIENT_INFO = { name: 'dsh-demiurge', version: PKG_VERSION }
const MAX_PAGES = 20
const MAX_TOOLS = 1000
const MAX_NAME_CHARS = 200
const MAX_STDOUT_CHARS = 4_000_000
const MAX_RESPONSE_CHARS = 4_000_000

class ProbeError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ProbeError'
    this.code = code
  }
}

const textError = (code, message) => new ProbeError(code, message)
const clip = (value, max) => {
  const text = String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/** Remove values a misbehaving server could echo back (tokens/keys). */
function redactError(message, spec) {
  let text = String(message ?? '')
  const secrets = new Set()
  for (const value of Object.values(spec?.env ?? {})) if (typeof value === 'string' && value.length >= 6) secrets.add(value)
  for (const value of Object.values(spec?.headers ?? {})) if (typeof value === 'string' && value.length >= 6) secrets.add(value)
  for (const value of spec?.args ?? []) if (typeof value === 'string' && value.length >= 8) secrets.add(value)
  if (typeof spec?.url === 'string') {
    try {
      const url = new URL(spec.url)
      if (url.password) secrets.add(url.password)
      for (const value of url.searchParams.values()) if (value.length >= 6) secrets.add(value)
    } catch { /* not a URL; the probe reports the transport error */ }
  }
  for (const secret of [...secrets].sort((left, right) => right.length - left.length)) {
    text = text.split(secret).join('***')
  }
  return clip(text, 300)
}

function rpcError(error) {
  if (!error || typeof error !== 'object') return 'MCP server returned an error'
  const message = typeof error.message === 'string' && error.message.trim().length > 0
    ? error.message.trim()
    : 'MCP server returned an error'
  const code = Number.isFinite(error.code) ? ` (${error.code})` : ''
  return `${message}${code}`
}

function collectTools(result, names, seen) {
  if (!result || typeof result !== 'object' || !Array.isArray(result.tools)) {
    throw textError('INVALID_RESPONSE', 'MCP server returned an invalid tools/list result')
  }
  for (const tool of result.tools) {
    if (!tool || typeof tool !== 'object' || typeof tool.name !== 'string') continue
    const name = clip(tool.name, MAX_NAME_CHARS)
    if (name.length === 0 || seen.has(name)) continue
    seen.add(name)
    names.push(name)
    if (names.length >= MAX_TOOLS) break
  }
  return typeof result.nextCursor === 'string' && result.nextCursor.length > 0 ? result.nextCursor : null
}

function windowsQuote(value) {
  const text = String(value).replace(/[\r\n\0]/g, ' ')
  if (text.length === 0) return '""'
  return /^[A-Za-z0-9_./:\\=+-]+$/.test(text) ? text : `"${text.replace(/"/g, '""').replace(/%/g, '%%')}"`
}

function stdioLaunch(spec, { env, cwd, platform }) {
  const command = String(spec.command ?? '').trim()
  if (command.length === 0) throw textError('INVALID_SPEC', 'MCP stdio server has no command')
  const args = (Array.isArray(spec.args) ? spec.args : []).map(String)
  const resolved = resolveProgram(command, env, { cwd, platform }) ?? command
  if (platform === 'win32' && /\.(cmd|bat)$/i.test(resolved)) {
    // npm/.cmd shims must go through cmd.exe. Build one shell line so Node
    // does not emit the deprecated shell-args warning.
    return { command: [resolved, ...args].map(windowsQuote).join(' '), args: [], shell: true }
  }
  return { command: resolved, args, shell: false }
}

function safeErrorMessage(error, timeoutMs) {
  if (error?.code === 'TIMEOUT' || /timed out/i.test(String(error?.message ?? ''))) {
    return `timed out after ${timeoutMs}ms`
  }
  if (error?.code === 'ENOENT') return 'could not start MCP server'
  return clip(error?.message ?? error ?? 'MCP probe failed', 300)
}

function timeoutError(timeoutMs) {
  return textError('TIMEOUT', `timed out after ${timeoutMs}ms`)
}

async function probeStdio(spec, { timeoutMs = MCP_PROBE_TIMEOUT_MS, env = process.env, cwd = process.cwd(), spawnImpl = nodeSpawn, platform = process.platform } = {}) {
  const mergedEnv = mergeEnv(env, spec.env ?? {}, platform)
  const workdir = typeof spec.cwd === 'string' && spec.cwd.trim().length > 0 ? spec.cwd : cwd
  let child = null
  let launch = null
  try { launch = stdioLaunch(spec, { env: mergedEnv, cwd: workdir, platform }) } catch (error) {
    return { ok: false, tools: [], transport: 'stdio', error: safeErrorMessage(error, timeoutMs) }
  }
  try {
    child = spawnImpl(launch.command, launch.args, {
      cwd: workdir,
      env: mergedEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      shell: launch.shell === true,
    })
  } catch (error) {
    return { ok: false, tools: [], transport: 'stdio', error: safeErrorMessage(error, timeoutMs) }
  }
  if (!child?.stdin || !child?.stdout) {
    try { child?.kill?.() } catch { /* already gone */ }
    return { ok: false, tools: [], transport: 'stdio', error: 'MCP server did not expose stdio pipes' }
  }

  const pending = new Map()
  let nextId = 1
  let buffer = ''
  let stdoutChars = 0
  let closed = false
  let exitInfo = null
  let spawnError = null
  let notifyExit = null
  const exited = new Promise((resolve) => { notifyExit = resolve })

  const rejectPending = (error) => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer)
      entry.reject(error)
    }
    pending.clear()
  }

  const send = (message) => {
    if (closed || !child.stdin?.writable) throw textError('SERVER_EXITED', 'MCP server is not running')
    child.stdin.write(`${JSON.stringify(message)}\n`)
  }

  const replyToServer = (message) => {
    if (!message || typeof message !== 'object' || typeof message.method !== 'string') return false
    if (message.id === undefined || message.id === null) return true
    try {
      if (message.method === 'ping') send({ jsonrpc: '2.0', id: message.id, result: {} })
      else send({ jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Method not supported' } })
    } catch { /* the server is already going away */ }
    return true
  }

  const handlePayload = (payload) => {
    if (Array.isArray(payload)) { for (const item of payload) handlePayload(item); return }
    if (!payload || typeof payload !== 'object') return
    if (payload.id !== undefined && payload.id !== null && ('result' in payload || 'error' in payload)) {
      const entry = pending.get(payload.id)
      if (!entry) return
      pending.delete(payload.id)
      clearTimeout(entry.timer)
      if (payload.error) entry.reject(textError('RPC_ERROR', rpcError(payload.error)))
      else entry.resolve(payload.result)
      return
    }
    replyToServer(payload)
  }

  const onLine = (line) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return
    try { handlePayload(JSON.parse(trimmed)) } catch { /* logs or malformed frames are ignored */ }
  }

  child.stdout.setEncoding?.('utf8')
  child.stderr?.setEncoding?.('utf8')
  child.stdout.on('data', (chunk) => {
    stdoutChars += String(chunk).length
    if (stdoutChars > MAX_STDOUT_CHARS) {
      rejectPending(textError('INVALID_RESPONSE', 'MCP server returned too much output'))
      return
    }
    buffer += String(chunk)
    let newline
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline)
      buffer = buffer.slice(newline + 1)
      onLine(line)
    }
  })
  child.stderr?.resume?.()
  child.on?.('error', (error) => {
    spawnError = error
    rejectPending(textError('LAUNCH_FAILED', 'could not start MCP server'))
    notifyExit?.()
  })
  child.on?.('exit', (code, signal) => {
    exitInfo = { code, signal }
    if (!closed) {
      rejectPending(textError('SERVER_EXITED', code !== null && code !== undefined
        ? `MCP server exited (code ${code})`
        : 'MCP server exited'))
    }
    notifyExit?.()
  })

  const request = (method, params, deadline) => new Promise((resolve, reject) => {
    if (closed || spawnError || exitInfo) {
      reject(textError('SERVER_EXITED', 'MCP server exited'))
      return
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      reject(timeoutError(timeoutMs))
      return
    }
    const id = nextId++
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(timeoutError(timeoutMs))
    }, remaining)
    pending.set(id, { resolve, reject, timer })
    try { send({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }) } catch (error) {
      clearTimeout(timer)
      pending.delete(id)
      reject(error)
    }
  })

  const close = async () => {
    closed = true
    rejectPending(textError('SERVER_EXITED', 'MCP probe finished'))
    try { child.stdin?.end() } catch { /* already closed */ }
    const wait = (ms) => Promise.race([exited, new Promise((resolve) => {
      const t = setTimeout(resolve, ms)
      t.unref?.()
    })])
    await wait(250)
    if (exitInfo === null && spawnError === null) {
      if (platform === 'win32' && typeof child.pid === 'number') {
        try {
          const killer = nodeSpawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
          killer.on?.('error', () => {})
          killer.unref?.()
        } catch { /* best effort */ }
        try { child.kill?.() } catch { /* already gone */ }
        await wait(200)
      } else {
        try { child.kill?.('SIGTERM') } catch { /* already gone */ }
        await wait(150)
        if (exitInfo === null) {
          try { child.kill?.('SIGKILL') } catch { /* already gone */ }
        }
      }
    }
  }

  const deadline = Date.now() + timeoutMs
  try {
    const init = await request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: CLIENT_INFO,
    }, deadline)
    if (!init || typeof init !== 'object') throw textError('INVALID_RESPONSE', 'MCP server returned an invalid initialize result')
    try { send({ jsonrpc: '2.0', method: 'notifications/initialized' }) } catch { /* the next request reports the exit */ }
    const names = []
    const seen = new Set()
    let cursor = null
    for (let page = 0; page < MAX_PAGES && names.length < MAX_TOOLS; page++) {
      const result = await request('tools/list', cursor ? { cursor } : {}, deadline)
      const next = collectTools(result, names, seen)
      if (!next) break
      cursor = next
    }
    return { ok: true, tools: names, transport: 'stdio' }
  } catch (error) {
    return { ok: false, tools: [], transport: 'stdio', error: redactError(safeErrorMessage(error, timeoutMs), spec) }
  } finally {
    await close()
  }
}

function unwrapRpc(payload, id) {
  const messages = Array.isArray(payload) ? payload : [payload]
  for (const message of messages) {
    if (!message || typeof message !== 'object' || message.id === undefined || message.id === null) continue
    if (String(message.id) !== String(id)) continue
    if (message.error) throw textError('RPC_ERROR', rpcError(message.error))
    if ('result' in message) return message.result
  }
  throw textError('INVALID_RESPONSE', 'MCP endpoint returned an invalid response')
}

function sseData(block) {
  const data = []
  for (const line of String(block).split(/\r?\n/)) {
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  return data.length > 0 ? data.join('\n') : null
}

function responseHeader(response, name) {
  const headers = response?.headers
  if (typeof headers?.get === 'function') return headers.get(name)
  if (headers && typeof headers === 'object') return headers[name] ?? headers[name.toLowerCase()] ?? null
  return null
}

async function readSseResponse(response, id) {
  const body = response.body
  if (!body || typeof body.getReader !== 'function') {
    const text = await response.text()
    if (text.length > MAX_RESPONSE_CHARS) throw textError('INVALID_RESPONSE', 'MCP endpoint response is too large')
    for (const block of String(text).split(/\r?\n\r?\n/)) {
      const data = sseData(block)
      if (!data) continue
      let payload
      try { payload = JSON.parse(data) } catch { continue }
      try { return unwrapRpc(payload, id) } catch (error) { if (error?.code === 'RPC_ERROR') throw error }
    }
    throw textError('INVALID_RESPONSE', 'MCP endpoint returned an invalid event stream')
  }
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      if (buffer.length > MAX_RESPONSE_CHARS) throw textError('INVALID_RESPONSE', 'MCP endpoint response is too large')
      let delimiter
      while ((delimiter = /\r?\n\r?\n/.exec(buffer)) !== null) {
        const block = buffer.slice(0, delimiter.index)
        buffer = buffer.slice(delimiter.index + delimiter[0].length)
        const data = sseData(block)
        if (!data || data === '[DONE]') continue
        let payload
        try { payload = JSON.parse(data) } catch { continue }
        const messages = Array.isArray(payload) ? payload : [payload]
        for (const message of messages) {
          if (!message || typeof message !== 'object' || message.id === undefined || String(message.id) !== String(id)) continue
          if (message.error) throw textError('RPC_ERROR', rpcError(message.error))
          if ('result' in message) return message.result
        }
      }
    }
    throw textError('INVALID_RESPONSE', 'MCP event stream ended without a result')
  } finally {
    try { await reader.cancel() } catch { /* stream already closed */ }
  }
}

async function probeHttp(spec, { timeoutMs = MCP_PROBE_TIMEOUT_MS, fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, tools: [], transport: 'http', error: 'fetch is unavailable' }
  }
  let url
  try { url = new URL(String(spec.url ?? '')) } catch {
    return { ok: false, tools: [], transport: 'http', error: 'MCP endpoint URL is invalid' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, tools: [], transport: 'http', error: 'MCP endpoint URL must use http or https' }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let sessionId = null
  let protocolVersion = PROTOCOL_VERSION
  const baseHeaders = {}
  for (const [key, value] of Object.entries(spec.headers ?? {})) baseHeaders[String(key).toLowerCase()] = String(value)

  const post = async (message, { expectResponse = true } = {}) => {
    const headers = {
      ...baseHeaders,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    }
    if (sessionId) headers['mcp-session-id'] = sessionId
    if (message.method !== 'initialize') headers['mcp-protocol-version'] = protocolVersion
    let response
    try {
      response = await fetchImpl(url.href, {
        method: 'POST',
        headers,
        body: JSON.stringify(message),
        signal: controller.signal,
        redirect: 'manual',
      })
    } catch (error) {
      if (controller.signal.aborted) throw timeoutError(timeoutMs)
      throw textError('HTTP_FAILED', 'could not reach MCP endpoint')
    }
    const sid = responseHeader(response, 'mcp-session-id')
    if (typeof sid === 'string' && sid.length > 0) sessionId = sid
    if (!expectResponse) {
      try { await response.body?.cancel?.() } catch { /* no body expected */ }
      if (!response.ok && response.status !== 202) throw textError('HTTP_ERROR', `MCP endpoint returned HTTP ${response.status}`)
      return null
    }
    if (!response.ok) {
      try { await response.body?.cancel?.() } catch { /* no body to drain */ }
      throw textError('HTTP_ERROR', `MCP endpoint returned HTTP ${response.status}`)
    }
    const contentType = String(responseHeader(response, 'content-type') ?? '').toLowerCase()
    const declaredLength = Number(responseHeader(response, 'content-length'))
    if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_CHARS) {
      throw textError('INVALID_RESPONSE', 'MCP endpoint response is too large')
    }
    if (contentType.includes('text/event-stream')) return await readSseResponse(response, message.id)
    if (contentType.includes('json')) {
      const text = await response.text()
      if (text.length > MAX_RESPONSE_CHARS) throw textError('INVALID_RESPONSE', 'MCP endpoint response is too large')
      return unwrapRpc(JSON.parse(text), message.id)
    }
    const text = await response.text()
    if (text.length > MAX_RESPONSE_CHARS) throw textError('INVALID_RESPONSE', 'MCP endpoint response is too large')
    try { return unwrapRpc(JSON.parse(text), message.id) } catch (error) {
      if (error?.code === 'RPC_ERROR') throw error
      for (const block of text.split(/\r?\n\r?\n/)) {
        const data = sseData(block)
        if (!data) continue
        try { return unwrapRpc(JSON.parse(data), message.id) } catch (inner) {
          if (inner?.code === 'RPC_ERROR') throw inner
        }
      }
      throw error
    }
  }

  try {
    const init = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO },
    })
    if (!init || typeof init !== 'object') throw textError('INVALID_RESPONSE', 'MCP endpoint returned an invalid initialize result')
    if (typeof init.protocolVersion === 'string' && init.protocolVersion.length > 0) protocolVersion = init.protocolVersion
    await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, { expectResponse: false })
    const names = []
    const seen = new Set()
    let cursor = null
    let id = 2
    for (let page = 0; page < MAX_PAGES && names.length < MAX_TOOLS; page++) {
      const result = await post({
        jsonrpc: '2.0',
        id: id++,
        method: 'tools/list',
        ...(cursor ? { params: { cursor } } : {}),
      })
      const next = collectTools(result, names, seen)
      if (!next) break
      cursor = next
    }
    return { ok: true, tools: names, transport: 'http' }
  } catch (error) {
    const reported = controller.signal.aborted ? timeoutError(timeoutMs) : error
    return { ok: false, tools: [], transport: 'http', error: redactError(safeErrorMessage(reported, timeoutMs), spec) }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Detect the tool names one parsed MCP definition exposes. Always resolves to
 * { ok, tools, transport, error? }; never rejects on transport/server failure.
 */
export async function probeMcpTools(spec, { timeoutMs = MCP_PROBE_TIMEOUT_MS, ...options } = {}) {
  if (!spec || typeof spec !== 'object') return { ok: false, tools: [], transport: 'unknown', error: 'invalid MCP definition' }
  if (spec.type === 'stdio') return probeStdio(spec, { ...options, timeoutMs })
  if (spec.type === 'http') return probeHttp(spec, { ...options, timeoutMs })
  if (spec.type === 'sse') {
    return { ok: false, tools: [], transport: 'sse', error: 'tool detection supports stdio and Streamable HTTP MCP servers; SSE is not supported' }
  }
  return { ok: false, tools: [], transport: String(spec.type ?? 'unknown'), error: 'unsupported MCP transport' }
}

/**
 * Small in-memory cache + in-flight dedupe for repeated tools/list probes.
 * Failures are cached briefly; an explicit refresh bypasses both caches.
 */
export function createMcpToolsCache({
  probe = probeMcpTools,
  now = () => Date.now(),
  successTtlMs = MCP_TOOLS_SUCCESS_TTL_MS,
  errorTtlMs = MCP_TOOLS_ERROR_TTL_MS,
} = {}) {
  const cache = new Map()
  const inflight = new Map()
  return {
    async probe(key, spec, { refresh = false, timeoutMs = MCP_PROBE_TIMEOUT_MS } = {}) {
      if (!refresh) {
        const entry = cache.get(key)
        if (entry && now() - entry.at < entry.ttl) return { ...entry.value, cached: true }
        const pending = inflight.get(key)
        if (pending) return pending
      }
      const task = (async () => {
        const result = await probe(spec, { timeoutMs })
        const value = { ...result, at: new Date(now()).toISOString() }
        cache.set(key, { at: now(), ttl: value.ok ? successTtlMs : errorTtlMs, value })
        return { ...value, cached: false }
      })()
      inflight.set(key, task)
      try { return await task } finally {
        if (inflight.get(key) === task) inflight.delete(key)
      }
    },
    clear() { cache.clear() },
  }
}
