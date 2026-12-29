// Process/connection pool for the Unified MCP Hub gateway.
// Maintains at most ONE upstream connection per active server variant,
// with lazy startup, idle shutdown, exponential backoff, auth circuit-breaker,
// per-target visibility filtering, and safe credential redaction.

import { statSync } from 'node:fs'
import { readMcpSnapshot, specForKey } from './manager.mjs'
import {
  DEFAULT_HUB_CALL_TIMEOUT_MS,
  DEFAULT_HUB_IDLE_MS,
  hubToolName,
  readHubState,
} from './hub-store.mjs'
import { McpUpstreamClient, redactHubError } from './hub-client.mjs'

const BACKOFF_MS = [1000, 3000, 10_000, 30_000]
const MAX_CONSECUTIVE_FAILS = 3

const STRIP_SCHEMA_KEYS = new Set(['$schema', '$id', '$comment', '$vocabulary', 'examples'])

/**
 * Normalize an upstream MCP tool JSON Schema so strict validators (Gemini / agy / Codex)
 * never reject a turn with HTTP 400 due to missing `items` on arrays, union `type` arrays,
 * or non-standard metadata keywords.
 */
export function sanitizeMcpInputSchema(schema, isRoot = true) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    return isRoot ? { type: 'object', properties: {} } : { type: 'string' }
  }
  const out = {}
  for (const [k, v] of Object.entries(schema)) {
    if (STRIP_SCHEMA_KEYS.has(k) || v === undefined) continue
    out[k] = v
  }
  if (Array.isArray(out.type)) {
    const primary = out.type.find((t) => typeof t === 'string' && t !== 'null') || 'string'
    out.type = primary
  }
  if (isRoot) {
    out.type = 'object'
    if (!out.properties || typeof out.properties !== 'object' || Array.isArray(out.properties)) {
      out.properties = {}
    }
  }
  if (out.properties && typeof out.properties === 'object' && !Array.isArray(out.properties)) {
    const cleanProps = {}
    for (const [pk, pv] of Object.entries(out.properties)) {
      cleanProps[pk] = sanitizeMcpInputSchema(pv, false)
    }
    out.properties = cleanProps
  }
  if (out.type === 'array') {
    out.items = out.items && typeof out.items === 'object'
      ? sanitizeMcpInputSchema(out.items, false)
      : { type: 'string' }
  } else if (out.items && typeof out.items === 'object' && !Array.isArray(out.items)) {
    out.items = sanitizeMcpInputSchema(out.items, false)
  }
  if (Array.isArray(out.anyOf)) {
    out.anyOf = out.anyOf.map((sub) => sanitizeMcpInputSchema(sub, false))
  }
  if (Array.isArray(out.oneOf)) {
    out.oneOf = out.oneOf.map((sub) => sanitizeMcpInputSchema(sub, false))
  }
  if (Array.isArray(out.required)) {
    const propKeys = out.properties ? new Set(Object.keys(out.properties)) : null
    const cleanReq = [...new Set(out.required.filter((r) => typeof r === 'string' && (!propKeys || propKeys.has(r))))]
    if (cleanReq.length > 0) out.required = cleanReq
    else delete out.required
  }
  return out
}

function summarizeSpec(spec) {
  if (!spec || typeof spec !== 'object') return ''
  if (spec.type === 'stdio') return String(spec.command ?? '')
  try {
    const u = new URL(spec.url)
    return `${u.protocol}//${u.host}${u.pathname}`
  } catch {
    return String(spec.url ?? '')
  }
}

export class McpHubPool {
  /**
   * @param {object} options
   * @param {() => object} options.getConfig
   * @param {string} options.statePath
   * @param {string|null} [options.legacyInjectPath]
   * @param {(entry: object) => void} [options.onLedger]
   * @param {() => void} [options.onRegistryChange]
   */
  constructor({
    getConfig,
    statePath,
    legacyInjectPath = null,
    onLedger = () => {},
    onRegistryChange = () => {},
  }) {
    this.getConfig = getConfig
    this.statePath = statePath
    this.legacyInjectPath = legacyInjectPath
    this.onLedger = onLedger
    this.onRegistryChange = onRegistryChange

    /** @type {Map<string, { client: McpUpstreamClient|null, status: string, lastUsedAt: number, idleTimer: any, failCount: number, nextRetryAt: number, error: string|null, tools: object[], latencyMs: number|null }>} */
    this.pool = new Map()
    /** Per-key in-flight connection promise to prevent concurrent cold-start races. */
    this.connectingPromises = new Map()
    /** Short TTL cache for `buildCatalog()` keyed by state file mtimeMs. */
    this._catalogCache = null
    this._catalogCacheAt = 0
    this._catalogStateMtime = -1
  }

  invalidateCatalogCache() {
    this._catalogCache = null
    this._catalogCacheAt = 0
    this._catalogStateMtime = -1
  }

  _stateMtime() {
    if (!this.statePath) return 0
    try { return statSync(this.statePath).mtimeMs } catch { return 0 }
  }

  readState() {
    return readHubState(this.statePath, this.legacyInjectPath)
  }

  /**
   * Build the unified catalog of discovered + custom MCP servers merged with Hub state.
   * Secrets (env values, headers, auth tokens) never leave this method.
   */
  buildCatalog({ force = false } = {}) {
    const now = Date.now()
    const mtime = this._stateMtime()
    if (!force && this._catalogCache && mtime === this._catalogStateMtime && now - this._catalogCacheAt < 1500) {
      return this._catalogCache
    }
    const config = this.getConfig() ?? {}
    const state = this.readState()
    const snapshot = readMcpSnapshot(config)
    const items = []

    // 1. Discovered native config servers
    for (const server of snapshot.servers) {
      const rawSpec = specForKey(snapshot, server.key)?.spec ?? null
      const cfg = state.servers[server.key] ?? {
        enabled: true,
        hidden: false,
        targets: [],
        disabledTools: [],
        mode: 'hub',
        takeoverSource: false,
        timeoutMs: null,
        idleShutdownMs: null,
      }
      const rt = this.pool.get(server.key)
      items.push({
        key: server.key,
        id: server.id,
        hash: server.hash,
        isCustom: false,
        type: server.type,
        summary: server.summary,
        argCount: server.argCount ?? 0,
        envKeys: server.envKeys ?? [],
        headerKeys: server.headerKeys ?? [],
        sources: server.sources,
        cells: server.cells,
        config: cfg,
        runtime: {
          status: rt?.status ?? 'idle',
          toolCount: rt?.tools?.length ?? 0,
          tools: (rt?.tools ?? []).map((t) => ({ name: t.name, description: t.description })),
          latencyMs: rt?.latencyMs ?? null,
          error: rt?.error ?? null,
          lastUsedAt: rt?.lastUsedAt ?? null,
        },
        _spec: rawSpec,
      })
    }

    // 2. Custom Hub-only servers
    for (const [id, spec] of Object.entries(state.customServers)) {
      const key = `${id}:custom`
      const cfg = state.servers[key] ?? {
        enabled: true,
        hidden: false,
        targets: ['dsh'],
        disabledTools: [],
        mode: 'hub',
        takeoverSource: false,
        timeoutMs: null,
        idleShutdownMs: null,
      }
      const rt = this.pool.get(key)
      items.push({
        key,
        id,
        hash: 'custom',
        isCustom: true,
        type: spec.type,
        summary: summarizeSpec(spec),
        argCount: Array.isArray(spec.args) ? spec.args.length : 0,
        envKeys: spec.env ? Object.keys(spec.env).sort() : [],
        headerKeys: spec.headers ? Object.keys(spec.headers).sort() : [],
        sources: [{ target: 'hub', enabled: true }],
        cells: {},
        config: cfg,
        runtime: {
          status: rt?.status ?? 'idle',
          toolCount: rt?.tools?.length ?? 0,
          tools: (rt?.tools ?? []).map((t) => ({ name: t.name, description: t.description })),
          latencyMs: rt?.latencyMs ?? null,
          error: rt?.error ?? null,
          lastUsedAt: rt?.lastUsedAt ?? null,
        },
        _spec: spec,
      })
    }

    items.sort((a, b) => a.id.localeCompare(b.id) || a.key.localeCompare(b.key))
    const built = { state, snapshot, items }
    this._catalogCache = built
    this._catalogCacheAt = Date.now()
    this._catalogStateMtime = mtime
    return built
  }

  /** Public redacted status payload for the settings page. */
  publicStatus({ hubUrl = '' } = {}) {
    const { state, snapshot, items } = this.buildCatalog({ force: true })
    const activeConnections = [...this.pool.values()].filter((r) => r.status === 'connected').length
    const totalSharedTools = items.reduce((sum, item) => sum + (item.config.targets.length > 0 ? item.runtime.toolCount : 0), 0)
    return {
      hubUrl,
      idleShutdownMs: state.idleShutdownMs,
      callTimeoutMs: state.callTimeoutMs,
      activeConnections,
      totalSharedTools,
      targets: snapshot.targets,
      servers: items.map(({ _spec, ...pub }) => pub),
    }
  }

  /** Check whether an item should be routed through Hub for `target`. */
  isActiveForTarget(item, target) {
    if (!item || !item.config?.enabled || item.config?.hidden) return false
    if (item.config.mode === 'direct') return false
    if (!item.config.targets.includes(target)) return false
    // Skip source-self duplication unless user explicitly toggled takeoverSource.
    const isSourceSelf = !item.isCustom && item.sources.some((s) => s.target === target && s.enabled !== false)
    if (isSourceSelf && !item.config.takeoverSource) return false
    return true
  }

  /** Return all active Hub items assigned to `target`, ensuring at most one variant per serverId. */
  activeItemsForTarget(target) {
    const { items } = this.buildCatalog()
    const chosen = new Map()
    for (const item of items) {
      if (!this.isActiveForTarget(item, target)) continue
      if (!chosen.has(item.id)) {
        chosen.set(item.id, item)
      } else {
        // Prefer DSH or custom variant when two variants share a name.
        const prev = chosen.get(item.id)
        const preferNew = (item.isCustom && !prev.isCustom)
          || item.sources.some((s) => s.target === 'dsh')
        if (preferNew) chosen.set(item.id, item)
      }
    }
    return [...chosen.values()]
  }

  /** Whether `target` has at least one MCP routed through Hub. */
  hasHubServersForTarget(target) {
    return this.activeItemsForTarget(target).length > 0
  }

  /** Direct-mode fallback specs for `target` (e.g., host-bound `node_repl`). */
  directSpecsForTarget(target) {
    const { items } = this.buildCatalog()
    const specs = []
    const taken = new Set()
    for (const item of items) {
      if (!item.config?.enabled || item.config?.hidden || item.config.mode !== 'direct') continue
      if (!item.config.targets.includes(target)) continue
      if (!item._spec || taken.has(item.id)) continue
      const isSourceSelf = !item.isCustom && item.sources.some((s) => s.target === target && s.enabled !== false)
      if (isSourceSelf && !item.config.takeoverSource) continue
      taken.add(item.id)
      specs.push({ id: item.id, spec: item._spec })
    }
    return specs
  }

  _ensureRuntime(key) {
    let rt = this.pool.get(key)
    if (!rt) {
      rt = {
        client: null,
        status: 'idle',
        lastUsedAt: 0,
        idleTimer: null,
        failCount: 0,
        nextRetryAt: 0,
        error: null,
        tools: [],
        latencyMs: null,
      }
      this.pool.set(key, rt)
    }
    return rt
  }

  _scheduleIdle(key, rt, idleMs) {
    if (rt.idleTimer) {
      clearTimeout(rt.idleTimer)
      rt.idleTimer = null
    }
    if (!Number.isFinite(idleMs) || idleMs <= 0) return
    rt.idleTimer = setTimeout(() => {
      rt.idleTimer = null
      if (rt.client && Date.now() - rt.lastUsedAt >= idleMs - 100) {
        void this.disconnect(key)
      }
    }, idleMs)
    rt.idleTimer.unref?.()
  }

  /** Ensure one upstream server is connected and return its runtime record. */
  async ensureConnected(key, { force = false } = {}) {
    if (!force && this.connectingPromises.has(key)) {
      return this.connectingPromises.get(key)
    }
    const { state, items } = this.buildCatalog()
    const item = items.find((row) => row.key === key)
    if (!item || !item._spec) throw new Error(`MCP server "${key}" not found`)

    const rt = this._ensureRuntime(key)
    if (!force && rt.client?.connected) {
      rt.lastUsedAt = Date.now()
      this._scheduleIdle(key, rt, item.config.idleShutdownMs ?? state.idleShutdownMs ?? DEFAULT_HUB_IDLE_MS)
      return { item, rt }
    }
    if (!force && rt.status === 'auth_required') {
      throw new Error(rt.error || 'authentication required')
    }
    if (!force && rt.nextRetryAt > Date.now()) {
      throw new Error(rt.error || 'MCP upstream is cooling down after failure')
    }

    const connectTask = (async () => {
      if (rt.client) {
        await rt.client.close().catch(() => {})
        rt.client = null
      }

      rt.status = 'connecting'
      rt.error = null
      const client = new McpUpstreamClient({
        id: item.id,
        key,
        spec: item._spec,
        callTimeoutMs: item.config.timeoutMs ?? state.callTimeoutMs ?? DEFAULT_HUB_CALL_TIMEOUT_MS,
        onToolsChanged: () => {
          void client.refreshTools().then((tools) => {
            rt.tools = tools
            this.onRegistryChange()
          }).catch(() => {})
        },
        onDisconnect: (msg) => {
          if (rt.client === client) {
            rt.client = null
            rt.status = 'error'
            rt.error = msg
            this.onLedger({ kind: 'mcp-hub-disconnect', key, error: msg })
          }
        },
      })

      try {
        await client.connect()
        rt.client = client
        rt.status = 'connected'
        rt.tools = client.tools
        rt.latencyMs = client.lastLatencyMs
        rt.failCount = 0
        rt.nextRetryAt = 0
        rt.error = null
        rt.lastUsedAt = Date.now()
        this._scheduleIdle(key, rt, item.config.idleShutdownMs ?? state.idleShutdownMs ?? DEFAULT_HUB_IDLE_MS)
        this.onLedger({ kind: 'mcp-hub-connected', key, tools: rt.tools.length, latencyMs: rt.latencyMs })
        this.onRegistryChange()
        return { item, rt }
      } catch (error) {
        const msg = redactHubError(error?.message ?? error, item._spec)
        const isAuth = error?.code === 'AUTH_REQUIRED' || /authentication required|401|403/i.test(msg)
        rt.client = null
        rt.error = msg
        if (isAuth) {
          rt.status = 'auth_required'
          rt.nextRetryAt = Number.MAX_SAFE_INTEGER
        } else {
          rt.failCount += 1
          rt.status = 'error'
          const delay = BACKOFF_MS[Math.min(rt.failCount - 1, BACKOFF_MS.length - 1)]
          rt.nextRetryAt = Date.now() + (rt.failCount >= MAX_CONSECUTIVE_FAILS ? 60_000 : delay)
        }
        this.onLedger({ kind: 'mcp-hub-connect-failed', key, status: rt.status, error: msg })
        throw new Error(msg)
      }
    })().finally(() => {
      if (this.connectingPromises.get(key) === connectTask) {
        this.connectingPromises.delete(key)
      }
    })
    this.connectingPromises.set(key, connectTask)
    return connectTask
  }

  /**
   * List namespaced tools visible to `target`. Uses cached schemas when available
   * and lazily connects uncached active servers when `connectMissing` is true.
   */
  async listToolsForTarget(target, { connectMissing = true, filterServerKey = null } = {}) {
    const active = this.activeItemsForTarget(target).filter(
      (item) => (typeof filterServerKey === 'function' ? filterServerKey(item.key) : true),
    )
    const tools = []
    for (const item of active) {
      const rt = this._ensureRuntime(item.key)
      let rawTools = rt.tools
      if (connectMissing && (!rawTools || rawTools.length === 0) && rt.status !== 'auth_required' && rt.nextRetryAt <= Date.now()) {
        try {
          const res = await this.ensureConnected(item.key)
          rawTools = res.rt.tools
        } catch {
          rawTools = []
        }
      }
      const disabled = new Set(item.config.disabledTools ?? [])
      for (const t of rawTools ?? []) {
        if (disabled.has(t.name)) continue
        tools.push({
          name: hubToolName(item.id, t.name),
          originalName: t.name,
          serverId: item.id,
          serverKey: item.key,
          description: `[${item.id}] ${t.description || t.name}`.trim(),
          inputSchema: sanitizeMcpInputSchema(t.inputSchema, true),
        })
      }
    }
    return tools
  }

  /** Route a namespaced `tools/call` from `target` to its owning upstream client. */
  async callToolForTarget(target, exposedName, args = {}, options = {}) {
    const active = this.activeItemsForTarget(target)
    const invokeMatched = async (item, match) => {
      const { rt: liveRt } = await this.ensureConnected(item.key)
      const result = await liveRt.client.callTool(match.name, args, {
        timeoutMs: item.config.timeoutMs ?? this.readState().callTimeoutMs ?? DEFAULT_HUB_CALL_TIMEOUT_MS,
        signal: options.signal ?? null,
      })
      liveRt.lastUsedAt = Date.now()
      liveRt.latencyMs = liveRt.client.lastLatencyMs
      this.onLedger({ kind: 'mcp-hub-call', target, server: item.id, tool: match.name, ok: !result?.isError })
      return result
    }

    for (const item of active) {
      const rt = this.pool.get(item.key)
      const disabled = new Set(item.config.disabledTools ?? [])
      const candidates = rt?.tools ?? []
      const match = candidates.find((t) => !disabled.has(t.name) && hubToolName(item.id, t.name) === exposedName)
      if (match) return invokeMatched(item, match)
    }

    // Cold-start fallback: if tool cache is empty (e.g. after idle shutdown or restart),
    // match server by namespaced prefix `<cleanServerId>__` and connect on demand.
    const cleanPrefix = (serverId) => `${String(serverId ?? '').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || 'mcp'}__`
    for (const item of active) {
      const rt = this.pool.get(item.key)
      if ((rt?.tools?.length ?? 0) > 0) continue
      if (!String(exposedName ?? '').startsWith(cleanPrefix(item.id))) continue
      try {
        const { rt: liveRt } = await this.ensureConnected(item.key)
        const disabled = new Set(item.config.disabledTools ?? [])
        const match = (liveRt.tools ?? []).find((t) => !disabled.has(t.name) && hubToolName(item.id, t.name) === exposedName)
        if (match) return invokeMatched(item, match)
      } catch {
        // Continue checking other matching servers if any.
      }
    }
    throw new Error(`tool "${exposedName}" is not available for target "${target}"`)
  }

  async disconnect(key) {
    const rt = this.pool.get(key)
    if (!rt) return
    if (rt.idleTimer) {
      clearTimeout(rt.idleTimer)
      rt.idleTimer = null
    }
    if (rt.client) {
      const c = rt.client
      rt.client = null
      await c.close().catch(() => {})
    }
    if (rt.status === 'connected' || rt.status === 'connecting') {
      rt.status = 'idle'
    }
    this.onRegistryChange()
  }

  async connectAll() {
    const { items } = this.buildCatalog()
    const targets = []
    let skippedHidden = 0
    for (const item of items) {
      if (item.config?.hidden) {
        skippedHidden += 1
        continue
      }
      if (!item.config?.enabled || !item._spec) continue
      targets.push(item)
    }
    const settled = await Promise.allSettled(targets.map((item) => this.ensureConnected(item.key)))
    const failed = []
    let connected = 0
    settled.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        connected += 1
      } else {
        const item = targets[idx]
        failed.push({
          key: item.key,
          id: item.id,
          error: String(res.reason?.message ?? res.reason).slice(0, 200),
        })
      }
    })
    return {
      attempted: targets.length,
      connected,
      skippedHidden,
      failed,
    }
  }

  async disconnectAll() {
    const keys = [...this.pool.keys()]
    await Promise.allSettled(keys.map((k) => this.disconnect(k)))
  }

  async resetAndConnect(key) {
    const rt = this._ensureRuntime(key)
    rt.failCount = 0
    rt.nextRetryAt = 0
    rt.status = 'idle'
    rt.error = null
    return this.ensureConnected(key, { force: true })
  }

  async close() {
    await this.disconnectAll()
    this.pool.clear()
  }
}
