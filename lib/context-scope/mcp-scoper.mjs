// DSH 0.4 native `agent.ctx.tools.restrict({ deny })` per-project MCP tool scoper
// + Codex/ACP external agent MCP server filter.
//
// Guarantees:
//   - Never denies `run_code`, built-in core tools, or Demiurge canvas tools (`ws_*`).
//   - Defers restriction hot-swaps for mid-turn `running` agents until `agent/turn-stopping`
//     to keep in-flight turns & LLM prompt caches clean.

import { resolveService } from '../workspace-graph/utils.mjs'
import { hubToolName } from '../mcp/hub-store.mjs'
import { evaluateMcpServerEnabled } from './scope-store.mjs'
import { estimateMcpServerTokens } from './token-estimate.mjs'

const PROTECTED_TOOL_RE = /^(?:run_code|ws_|demiurge_|delegate$)/i

function sanitizePrefix(name) {
  return String(name ?? '').replace(/[^A-Za-z0-9_-]/g, '_')
}

/**
 * Aggregate all MCP servers visible to the user across:
 *   1) DSH host native `mcpManager` servers (tools named `mcp__<server>__<tool>`)
 *   2) Demiurge Unified MCP Hub servers (`hub:<serverKey>`)
 */
export function collectKnownMcpServers({ ctx = null, hubPool = null, hubState = null } = {}) {
  const servers = []
  const seenIds = new Set()

  // 1. DSH host native `mcpManager` servers + their live registered tools in `ctx.tools`.
  const toolsSvc = ctx ? resolveService(ctx, 'tools') : null
  const allRegisteredTools = typeof toolsSvc?.getAll === 'function'
    ? (() => { try { return toolsSvc.getAll() || [] } catch { return [] } })()
    : []

  const mcpMgr = ctx ? resolveService(ctx, 'mcpManager') : null
  const nativeList = typeof mcpMgr?.list === 'function'
    ? (() => { try { return mcpMgr.list() || [] } catch { return [] } })()
    : []

  for (const item of nativeList) {
    const rawName = String(item?.name ?? item?.id ?? '').trim()
    if (!rawName) continue
    // Never allow scoping out Demiurge's own loopback orchestration MCP server.
    if (rawName === 'dsh-demiurge-ws' || rawName === 'dsh-demiurge-hub') continue
    const id = `dsh:${rawName}`
    if (seenIds.has(id)) continue
    seenIds.add(id)
    const cleanPrefix = `mcp__${sanitizePrefix(rawName)}__`
    const rawPrefix = `mcp__${rawName}__`
    const matchedTools = allRegisteredTools.filter((t) => {
      const tn = String(t?.name ?? '')
      return tn.startsWith(rawPrefix) || tn.startsWith(cleanPrefix)
    })
    const toolNames = matchedTools.map((t) => String(t.name)).sort()
    const approxTokens = estimateMcpServerTokens(matchedTools.length > 0 ? matchedTools : (Array.isArray(item?.tools) ? item.tools : []))
    const rawStatus = item?.status
    const statusState = typeof rawStatus === 'string'
      ? rawStatus
      : (typeof rawStatus?.state === 'string' && rawStatus.state.trim() ? rawStatus.state.trim() : 'unknown')
    servers.push({
      id,
      rawId: rawName,
      name: rawName,
      origin: 'dsh-native',
      originLabel: 'DSH 原生 MCP',
      connected: statusState === 'connected' || statusState === 'ready' || toolNames.length > 0,
      status: statusState,
      toolCount: toolNames.length || (Array.isArray(item?.tools) ? item.tools.length : 0),
      toolNames,
      approxTokens,
    })
  }

  // Fallback discovery: if any `mcp__<server>__<tool>` tools are registered directly in `ctx.tools`
  // without appearing in `mcpManager.list()`, group them by server prefix so they remain manageable.
  const extraNativeByServer = new Map()
  for (const t of allRegisteredTools) {
    const tn = String(t?.name ?? '')
    const m = tn.match(/^mcp__([^_]+(?:_[^_]+)*)__.+/)
    if (!m) continue
    const sName = m[1]
    if (sName === 'dsh-demiurge-ws' || sName === 'dsh-demiurge-hub') continue
    const id = `dsh:${sName}`
    if (seenIds.has(id)) continue
    if (!extraNativeByServer.has(id)) extraNativeByServer.set(id, { rawName: sName, tools: [] })
    extraNativeByServer.get(id).tools.push(t)
  }
  for (const [id, entry] of extraNativeByServer.entries()) {
    seenIds.add(id)
    const toolNames = entry.tools.map((t) => String(t.name)).sort()
    servers.push({
      id,
      rawId: entry.rawName,
      name: entry.rawName,
      origin: 'dsh-native',
      originLabel: 'DSH 原生 MCP',
      connected: true,
      status: 'connected',
      toolCount: toolNames.length,
      toolNames,
      approxTokens: estimateMcpServerTokens(entry.tools),
    })
  }

  // 2. Demiurge Unified MCP Hub servers
  const poolSnapshot = typeof hubPool?.statusSnapshot === 'function' ? hubPool.statusSnapshot() : null
  const stateObj = hubState ?? (typeof hubPool?.readState === 'function' ? hubPool.readState() : null)
  const serverEntries = stateObj?.servers && typeof stateObj.servers === 'object' ? Object.entries(stateObj.servers) : []
  const poolMap = new Map((poolSnapshot?.servers || []).map((s) => [s.key, s]))

  for (const [key, cfg] of serverEntries) {
    if (!cfg || cfg.hidden === true || cfg.enabled === false) continue
    const id = `hub:${key}`
    if (seenIds.has(id)) continue
    seenIds.add(id)
    const live = poolMap.get(key)
    const serverLabel = live?.id || key.split(':')[0] || key
    const disabledSet = new Set(Array.isArray(cfg.disabledTools) ? cfg.disabledTools : [])
    const cachedTools = Array.isArray(live?.tools) ? live.tools : []
    const exposedTools = cachedTools.filter((t) => !disabledSet.has(typeof t === 'string' ? t : t?.name))
    const toolNames = exposedTools.map((t) => hubToolName(serverLabel, typeof t === 'string' ? t : t?.name)).sort()
    servers.push({
      id,
      rawId: key,
      name: serverLabel,
      origin: 'hub',
      originLabel: 'MCP Hub 网关',
      connected: live?.status === 'connected',
      status: String(live?.status ?? 'idle'),
      targets: Array.isArray(cfg.targets) ? [...cfg.targets] : [],
      toolCount: toolNames.length || (Number(live?.toolCount) || 0),
      toolNames,
      approxTokens: estimateMcpServerTokens(exposedTools),
    })
  }

  return servers.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

/**
 * Pure computation of the exact tool names to pass to `agent.ctx.tools.restrict({ deny })`
 * for one `(cwd, scopeStore, servers)` tuple. Never returns protected tools (`run_code`, `ws_*`, etc.).
 */
export function computeDeniedMcpToolsForCwd({ scopeStore, cwd = null, servers = [], nodeOverride = null } = {}) {
  const state = scopeStore.getState()
  const matched = cwd ? scopeStore.findProjectPolicyForCwd(cwd) : null
  const projectPolicy = matched?.policy ?? null
  const denied = new Set()
  const deniedServerIds = []

  for (const srv of servers) {
    const enabled = evaluateMcpServerEnabled(srv.id, {
      globalMcp: state.global.mcp,
      projectPolicy,
      nodeOverride,
    })
    if (!enabled) {
      deniedServerIds.push(srv.id)
      for (const tn of (srv.toolNames || [])) {
        if (!tn || PROTECTED_TOOL_RE.test(tn)) continue
        denied.add(tn)
      }
    }
  }
  return { deniedTools: [...denied].sort(), deniedServerIds }
}

/**
 * Filter an external agent's (Codex / ACP) MCP server list by the project's scope policy.
 * Matches both `hub:<key>` and `dsh:<serverName>` entries cleanly.
 */
export function filterExternalMcpServersForCwd({ scopeStore, cwd = null, entries = [], nodeOverride = null } = {}) {
  const state = scopeStore.getState()
  const matched = cwd ? scopeStore.findProjectPolicyForCwd(cwd) : null
  const projectPolicy = matched?.policy ?? null
  return entries.filter((item) => {
    const id = item?.scopeId || (item?.key ? `hub:${item.key}` : (item?.id ? `dsh:${item.id}` : ''))
    if (!id) return true
    return evaluateMcpServerEnabled(id, {
      globalMcp: state.global.mcp,
      projectPolicy,
      nodeOverride,
    })
  })
}

export class McpSessionScoper {
  constructor({ ctx, scopeStore, hubPool = null, onLedger = () => {} }) {
    this.ctx = ctx
    this.scopeStore = scopeStore
    this.hubPool = hubPool
    this.onLedger = onLedger
    /** @type {Map<string, { agent: object, dispose: (() => void)|null, sig: string, pendingRefresh: boolean }>} */
    this.activeAgents = new Map()
    this._disposers = []
  }

  _cwdOf(agent) {
    try {
      const wd = resolveService(this.ctx, 'workingDirectory')
      if (agent?.session && typeof wd?.get === 'function') {
        const dir = wd.get(agent.session)
        if (typeof dir === 'string' && dir.trim()) return dir.trim()
      }
    } catch { /* fall back to session header */ }
    return agent?.session?.header?.cwd || agent?.cwd || null
  }

  _applyToAgent(agent, { deferIfRunning = false } = {}) {
    if (!agent?.id) return
    const record = this.activeAgents.get(agent.id) || { agent, dispose: null, sig: '', pendingRefresh: false }
    record.agent = agent
    this.activeAgents.set(agent.id, record)

    if (deferIfRunning && (agent.status === 'running' || agent.status === 'working' || agent.status === 'streaming')) {
      record.pendingRefresh = true
      return
    }
    record.pendingRefresh = false

    const tools = resolveService(agent.ctx, 'tools')
    if (!tools || typeof tools.restrict !== 'function') return

    const cwd = this._cwdOf(agent)
    const servers = collectKnownMcpServers({ ctx: this.ctx, hubPool: this.hubPool })
    const { deniedTools, deniedServerIds } = computeDeniedMcpToolsForCwd({
      scopeStore: this.scopeStore,
      cwd,
      servers,
    })
    const sig = deniedTools.join('|')
    if (sig === record.sig) return

    if (typeof record.dispose === 'function') {
      try { record.dispose() } catch { /* ignore */ }
      record.dispose = null
    }
    record.sig = sig
    if (deniedTools.length === 0) return

    try {
      const dispose = tools.restrict({ deny: deniedTools })
      record.dispose = typeof dispose === 'function' ? dispose : null
      this.onLedger({
        kind: 'context-scope-mcp-restricted',
        agentId: agent.id,
        deniedServerCount: deniedServerIds.length,
        deniedToolCount: deniedTools.length,
      })
    } catch (error) {
      record.sig = ''
      this.onLedger({
        kind: 'context-scope-mcp-restrict-failed',
        agentId: agent.id,
        error: String(error?.message ?? error).slice(0, 200),
      })
    }
  }

  _removeAgent(agent) {
    const id = agent?.id
    if (!id) return
    const rec = this.activeAgents.get(id)
    this.activeAgents.delete(id)
    if (typeof rec?.dispose === 'function') {
      try { rec.dispose() } catch { /* ignore */ }
    }
  }

  /** Re-evaluate all live agents after policy changes (deferring mid-turn running agents). */
  refreshAll({ deferIfRunning = true } = {}) {
    for (const rec of this.activeAgents.values()) {
      this._applyToAgent(rec.agent, { deferIfRunning })
    }
  }

  attach() {
    if (typeof this.ctx?.on !== 'function') return
    const setup = () => {
      const d1 = this.ctx.on('agent/created', ({ agent }) => this._applyToAgent(agent, { deferIfRunning: false }))
      const d2 = this.ctx.on('agent/disposed', ({ agent }) => this._removeAgent(agent))
      const d3 = this.ctx.on('agent/turn-stopping', ({ agent }) => {
        const rec = agent?.id ? this.activeAgents.get(agent.id) : null
        if (rec?.pendingRefresh) this._applyToAgent(agent, { deferIfRunning: false })
      })
      const agents = resolveService(this.ctx, 'agents')
      if (agents && typeof agents.list === 'function') {
        try {
          for (const a of agents.list()) this._applyToAgent(a, { deferIfRunning: true })
        } catch { /* ignore */ }
      }
      return () => {
        try { d1?.() } catch { /* ignore */ }
        try { d2?.() } catch { /* ignore */ }
        try { d3?.() } catch { /* ignore */ }
        for (const rec of this.activeAgents.values()) {
          try { rec.dispose?.() } catch { /* ignore */ }
        }
        this.activeAgents.clear()
      }
    }
    if (typeof this.ctx.effect === 'function') {
      this.ctx.effect(setup, 'demiurge: context-scope mcp session scoper')
    } else {
      this._disposers.push(setup())
    }
  }

  dispose() {
    for (const d of this._disposers) {
      try { d?.() } catch { /* ignore */ }
    }
    this._disposers = []
  }
}
