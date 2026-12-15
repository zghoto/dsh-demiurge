// Session-level MCP injection. The settings page picks server variants and the
// plugin hands them to an agent when it creates a session, so no agent
// configuration file is written. Secrets never leave this process: the browser
// names a variant key, and the definition is converted here for the protocol
// the agent speaks.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { hashOf, readMcpSnapshot } from './manager.mjs'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

// Every target a session can be injected for. DSH is absent: its own MCP
// configuration is the source, never something handed back to itself.
export const INJECT_TARGETS = ['codex', 'claude', 'zcode', 'qoder', 'qoder-cn', 'minimax', 'agy', 'opencode']

const executableOf = (command) => basename(String(command ?? '')).replace(/\.(exe|cmd|ps1|bat)$/i, '').toLowerCase()
const idIs = (agent, ...ids) => ids.includes(String(agent?.id ?? '').toLowerCase())

// Which target one configured agent belongs to. The match stays narrow: a wrong
// hit would hand another agent's servers to this one.
const MATCHERS = {
  claude: (agent) => idIs(agent, 'claude', 'claude-code') || executableOf(agent?.command).includes('claude'),
  zcode: (agent) => idIs(agent, 'zcode') || executableOf(agent?.command).includes('zcode'),
  qoder: (agent) => idIs(agent, 'qoder') || executableOf(agent?.command) === 'qoder',
  'qoder-cn': (agent) => idIs(agent, 'qoder-cn', 'qodercn') || /qoderclicn|qoder[-_]?cn/.test(executableOf(agent?.command)),
  minimax: (agent) => idIs(agent, 'minimax', 'minimax-code', 'mcode') || /^(mcode|minimax)/.test(executableOf(agent?.command)),
  agy: (agent) => idIs(agent, 'agy', 'antigravity') || /^(agy|antigravity)/.test(executableOf(agent?.command)),
  opencode: (agent) => idIs(agent, 'opencode') || executableOf(agent?.command).includes('opencode'),
}

/** The target one configured agent belongs to, or null when it is none of them. */
export function targetOfAgent(agent) {
  for (const target of Object.keys(MATCHERS)) if (MATCHERS[target](agent)) return target
  return null
}

/** Which targets this configuration actually starts, and through which agent. */
export function injectTargets(config) {
  const agents = Array.isArray(config?.agents) ? config.agents : []
  const targets = {}
  for (const target of INJECT_TARGETS) targets[target] = { applicable: false, agentId: null }
  if (config?.codexEnabled !== false) targets.codex = { applicable: true, agentId: null }
  for (const agent of agents) {
    if (agent?.enabled === false) continue
    const target = targetOfAgent(agent)
    if (target && !targets[target].applicable) targets[target] = { applicable: true, agentId: String(agent.id) }
  }
  return targets
}

/** What the settings page ticked, per target. A missing or broken file reads as nothing. */
export function readInjectState(file) {
  const targets = {}
  if (typeof file !== 'string' || file.length === 0) return { targets }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    for (const [target, keys] of Object.entries(isObject(parsed?.targets) ? parsed.targets : {})) {
      if (!INJECT_TARGETS.includes(target) || !Array.isArray(keys)) continue
      const selected = [...new Set(keys.filter((key) => typeof key === 'string' && key.length > 0))].sort()
      if (selected.length > 0) targets[target] = selected
    }
  } catch {
    // A selection that cannot be read only costs the injection, never a session.
  }
  return { targets }
}

/** Tick or untick one variant for one target and persist it. */
export function writeInjectSelection(file, change) {
  const target = String(change?.target ?? '')
  const key = String(change?.key ?? '')
  if (typeof file !== 'string' || file.length === 0) throw new Error('no injection state file is configured')
  if (!INJECT_TARGETS.includes(target)) throw new Error('unknown MCP injection target')
  if (key.length === 0) throw new Error('an MCP variant key is required')
  const state = readInjectState(file)
  const selected = new Set(state.targets[target] ?? [])
  if (change?.enabled === true) selected.add(key)
  else selected.delete(key)
  const list = [...selected].sort()
  if (list.length > 0) state.targets[target] = list
  else delete state.targets[target]
  mkdirSync(dirname(file), { recursive: true })
  const temporary = file + '.' + process.pid + '.tmp'
  writeFileSync(temporary, JSON.stringify({ version: 1, targets: state.targets }, null, 2), { mode: 0o600 })
  renameSync(temporary, file)
  return { target, key, enabled: change?.enabled === true, selected: list }
}

/**
 * The definitions one target's selection names right now, at most one per server
 * name. A key no configuration carries any more is dropped: injecting a
 * definition the user never saw is worse than injecting nothing. When two
 * selected variants share a name, DSH's own definition wins.
 */
export function resolveInjectSpecs(config, selection, target) {
  const keys = selection?.targets?.[target] ?? []
  if (!Array.isArray(keys) || keys.length === 0) return []
  const snapshot = readMcpSnapshot(config)
  const byKey = new Map(snapshot.servers.map((server) => [server.key, server]))
  const rank = (key) => byKey.get(key)?.sources?.some((source) => source.target === 'dsh') ? 0 : 1
  const specs = []
  const taken = new Set()
  for (const key of [...keys].sort((left, right) => rank(left) - rank(right) || left.localeCompare(right))) {
    const server = byKey.get(key)
    if (!server || taken.has(server.id)) continue
    let spec = null
    for (const entries of snapshot.entries.values()) {
      const entry = entries.find((row) => row.id === server.id && hashOf(row.spec) === server.hash)
      if (entry) { spec = entry.spec; break }
    }
    if (!spec) continue
    taken.add(server.id)
    specs.push({ id: server.id, spec })
  }
  return specs
}

const pairs = (value) => Object.entries(isObject(value) ? value : {}).map(([name, item]) => ({ name, value: String(item) }))

/**
 * One ACP session/new server, or null when the agent cannot take it. Only the
 * transports the agent advertises are offered, and cwd has no place in the ACP
 * shape.
 */
export function acpServerFor(id, spec, capabilities) {
  const caps = isObject(capabilities) ? capabilities : {}
  if (spec?.type === 'stdio') {
    return { name: id, command: spec.command, args: spec.args ?? [], env: pairs(spec.env) }
  }
  if (spec?.type === 'http' && caps.http === true) {
    return { type: 'http', name: id, url: spec.url, headers: pairs(spec.headers) }
  }
  if (spec?.type === 'sse' && caps.sse === true) {
    return { type: 'sse', name: id, url: spec.url, headers: pairs(spec.headers) }
  }
  return null
}

/** One Codex mcp_servers entry, or null. Codex has no SSE transport. */
export function codexServerFor(spec) {
  if (spec?.type === 'stdio') {
    return {
      command: spec.command,
      args: spec.args ?? [],
      ...isObject(spec.env) ? { env: spec.env } : {},
      ...typeof spec.cwd === 'string' && spec.cwd ? { cwd: spec.cwd } : {},
    }
  }
  if (spec?.type === 'http') {
    return { url: spec.url, ...isObject(spec.headers) ? { http_headers: spec.headers } : {} }
  }
  return null
}

/** ACP session/new servers for one configured agent. */
export function acpServersFor(config, selection, agent, capabilities) {
  const target = targetOfAgent(agent)
  if (!target) return []
  const servers = []
  for (const { id, spec } of resolveInjectSpecs(config, selection, target)) {
    const server = acpServerFor(id, spec, capabilities)
    if (server) servers.push(server)
  }
  return servers
}

/** Codex thread overrides, or null when nothing is selected. */
export function codexServersFor(config, selection) {
  const servers = {}
  for (const { id, spec } of resolveInjectSpecs(config, selection, 'codex')) {
    const server = codexServerFor(spec)
    if (server) servers[id] = server
  }
  return Object.keys(servers).length > 0 ? { mcp_servers: servers } : null
}
