// Persistent configuration store for the Unified MCP Hub gateway.
// Stores per-variant sharing targets, transport mode ('hub' | 'direct'),
// disabled tools, timeouts, and custom Hub-only MCP definitions.
// Automatically migrates legacy `mcp-inject.json` on first load without deleting it.

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { atomicWriteFileSync } from '../shared/fs-utils.mjs'
import { INJECT_TARGETS } from './inject.mjs'

export const HUB_TARGETS = ['dsh', ...INJECT_TARGETS]
export const DEFAULT_HUB_IDLE_MS = 10 * 60 * 1000
export const DEFAULT_HUB_CALL_TIMEOUT_MS = 60 * 1000

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function normalizeTargets(list) {
  if (!Array.isArray(list)) return []
  return [...new Set(list.filter((t) => typeof t === 'string' && HUB_TARGETS.includes(t)))].sort()
}

function normalizeStringList(list) {
  if (!Array.isArray(list)) return []
  return [...new Set(list.filter((s) => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim()))].sort()
}

function normalizePositiveMs(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) return fallback
  return Math.round(num)
}

function normalizeServerEntry(raw) {
  const src = isObject(raw) ? raw : {}
  const mode = src.mode === 'direct' ? 'direct' : 'hub'
  return {
    enabled: src.enabled !== false,
    hidden: src.hidden === true,
    targets: normalizeTargets(src.targets),
    disabledTools: normalizeStringList(src.disabledTools),
    mode,
    takeoverSource: src.takeoverSource === true,
    timeoutMs: normalizePositiveMs(src.timeoutMs, null),
    idleShutdownMs: normalizePositiveMs(src.idleShutdownMs, null),
  }
}

function normalizeCustomSpec(raw) {
  if (!isObject(raw)) return null
  const type = raw.type === 'http' ? 'http' : (raw.type === 'stdio' ? 'stdio' : '')
  if (!type) return null
  if (type === 'stdio') {
    const command = typeof raw.command === 'string' ? raw.command.trim() : ''
    if (!command) return null
    const args = Array.isArray(raw.args) ? raw.args.map((a) => String(a)) : []
    const env = isObject(raw.env)
      ? Object.fromEntries(Object.entries(raw.env).filter(([k]) => typeof k === 'string' && k.trim()).map(([k, v]) => [k.trim(), String(v ?? '')]))
      : undefined
    const cwd = typeof raw.cwd === 'string' && raw.cwd.trim() ? raw.cwd.trim() : undefined
    return { type: 'stdio', command, args, ...(env && Object.keys(env).length > 0 ? { env } : {}), ...(cwd ? { cwd } : {}) }
  }
  const url = typeof raw.url === 'string' ? raw.url.trim() : ''
  if (!url) return null
  const headers = isObject(raw.headers)
    ? Object.fromEntries(Object.entries(raw.headers).filter(([k]) => typeof k === 'string' && k.trim()).map(([k, v]) => [k.trim(), String(v ?? '')]))
    : undefined
  return { type, url, ...(headers && Object.keys(headers).length > 0 ? { headers } : {}) }
}

/** Deterministic namespaced tool name safe for LLM & MCP tool name validators. */
export function hubToolName(serverId, toolName) {
  const clean = (s, fb) => String(s ?? '').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '') || fb
  const sid = clean(serverId, 'mcp')
  const tid = clean(toolName, 'tool')
  const joined = `${sid}__${tid}`
  if (joined.length <= 64) return joined
  const digest = createHash('sha256').update(`${serverId}:${toolName}`).digest('hex').slice(0, 6)
  return `${joined.slice(0, 57)}_${digest}`
}

export function createEmptyHubState() {
  return {
    version: 1,
    mode: 'hub',
    idleShutdownMs: DEFAULT_HUB_IDLE_MS,
    callTimeoutMs: DEFAULT_HUB_CALL_TIMEOUT_MS,
    servers: {},
    customServers: {},
  }
}

export function normalizeHubState(parsed) {
  const base = createEmptyHubState()
  if (!isObject(parsed)) return base
  base.idleShutdownMs = normalizePositiveMs(parsed.idleShutdownMs, DEFAULT_HUB_IDLE_MS) ?? DEFAULT_HUB_IDLE_MS
  base.callTimeoutMs = normalizePositiveMs(parsed.callTimeoutMs, DEFAULT_HUB_CALL_TIMEOUT_MS) ?? DEFAULT_HUB_CALL_TIMEOUT_MS
  if (isObject(parsed.servers)) {
    for (const [key, entry] of Object.entries(parsed.servers)) {
      if (!key || typeof key !== 'string') continue
      base.servers[key] = normalizeServerEntry(entry)
    }
  }
  if (isObject(parsed.customServers)) {
    for (const [id, raw] of Object.entries(parsed.customServers)) {
      const cleanId = String(id ?? '').trim()
      if (!cleanId) continue
      const spec = normalizeCustomSpec(raw)
      if (spec) base.customServers[cleanId] = spec
    }
  }
  return base
}

/**
 * Migrate legacy `mcp-inject.json` ({ targets: { codex: [key, ...] } })
 * into the new Hub state schema without modifying or deleting the legacy file.
 */
export function migrateLegacyInjectFile(legacyFile) {
  const state = createEmptyHubState()
  if (typeof legacyFile !== 'string' || !legacyFile || !existsSync(legacyFile)) return { state, migrated: false }
  try {
    const parsed = JSON.parse(readFileSync(legacyFile, 'utf8'))
    const targetMap = isObject(parsed?.targets) ? parsed.targets : {}
    let count = 0
    for (const [target, keys] of Object.entries(targetMap)) {
      if (!INJECT_TARGETS.includes(target) || !Array.isArray(keys)) continue
      for (const key of keys) {
        if (typeof key !== 'string' || !key) continue
        const entry = state.servers[key] ?? normalizeServerEntry({ enabled: true, targets: [] })
        if (!entry.targets.includes(target)) {
          entry.targets.push(target)
          entry.targets.sort()
          count += 1
        }
        state.servers[key] = entry
      }
    }
    return { state, migrated: count > 0 }
  } catch {
    return { state, migrated: false }
  }
}

export function readHubState(file, legacyInjectFile = null) {
  if (typeof file !== 'string' || !file) return createEmptyHubState()
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      return normalizeHubState(parsed)
    } catch {
      return createEmptyHubState()
    }
  }
  if (legacyInjectFile) {
    const { state, migrated } = migrateLegacyInjectFile(legacyInjectFile)
    if (migrated) {
      try {
        atomicWriteFileSync(file, JSON.stringify(state, null, 2), { mode: 0o600 })
      } catch {
        // Non-fatal: return migrated state in memory.
      }
    }
    return state
  }
  return createEmptyHubState()
}

export function writeHubState(file, state) {
  if (typeof file !== 'string' || !file) throw new Error('no MCP Hub state file is configured')
  const normalized = normalizeHubState(state)
  atomicWriteFileSync(file, JSON.stringify(normalized, null, 2), { mode: 0o600 })
  return normalized
}

export function updateHubServerTarget(file, { key, target, enabled }, legacyInjectFile = null) {
  const cleanKey = String(key ?? '').trim()
  const cleanTarget = String(target ?? '').trim()
  if (!cleanKey) throw new Error('an MCP server key is required')
  if (!HUB_TARGETS.includes(cleanTarget)) throw new Error(`unknown MCP Hub target: ${cleanTarget}`)
  const state = readHubState(file, legacyInjectFile)
  const entry = state.servers[cleanKey] ?? normalizeServerEntry({ enabled: true, targets: [] })
  const set = new Set(entry.targets)
  if (enabled === true) set.add(cleanTarget)
  else set.delete(cleanTarget)
  entry.targets = [...set].sort()
  if (entry.targets.length > 0 && entry.enabled === false) entry.enabled = true
  state.servers[cleanKey] = entry
  return writeHubState(file, state)
}

export function updateHubServerConfig(file, { key, patch }, legacyInjectFile = null) {
  const cleanKey = String(key ?? '').trim()
  if (!cleanKey) throw new Error('an MCP server key is required')
  const state = readHubState(file, legacyInjectFile)
  const current = state.servers[cleanKey] ?? normalizeServerEntry({})
  const src = isObject(patch) ? patch : {}
  state.servers[cleanKey] = normalizeServerEntry({
    ...current,
    ...(src.enabled !== undefined ? { enabled: Boolean(src.enabled) } : {}),
    ...(src.hidden !== undefined ? { hidden: Boolean(src.hidden) } : {}),
    ...(src.targets !== undefined ? { targets: src.targets } : {}),
    ...(src.disabledTools !== undefined ? { disabledTools: src.disabledTools } : {}),
    ...(src.mode !== undefined ? { mode: src.mode } : {}),
    ...(src.takeoverSource !== undefined ? { takeoverSource: Boolean(src.takeoverSource) } : {}),
    ...(src.timeoutMs !== undefined ? { timeoutMs: src.timeoutMs } : {}),
    ...(src.idleShutdownMs !== undefined ? { idleShutdownMs: src.idleShutdownMs } : {}),
  })
  return writeHubState(file, state)
}

export function upsertCustomHubServer(file, { id, spec, targets = null }, legacyInjectFile = null) {
  const cleanId = String(id ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '_')
  if (!cleanId) throw new Error('a valid server id is required')
  const normalized = normalizeCustomSpec(spec)
  if (!normalized) throw new Error('a valid stdio command or http/sse url is required')
  const state = readHubState(file, legacyInjectFile)
  state.customServers[cleanId] = normalized
  const key = `${cleanId}:custom`
  if (!state.servers[key]) {
    state.servers[key] = normalizeServerEntry({
      enabled: true,
      targets: Array.isArray(targets) ? targets : ['dsh'],
      mode: 'hub',
    })
  } else if (Array.isArray(targets)) {
    state.servers[key].targets = normalizeTargets(targets)
  }
  return { state: writeHubState(file, state), key, id: cleanId }
}

export function deleteCustomHubServer(file, id, legacyInjectFile = null) {
  const cleanId = String(id ?? '').trim()
  const state = readHubState(file, legacyInjectFile)
  delete state.customServers[cleanId]
  delete state.servers[`${cleanId}:custom`]
  return writeHubState(file, state)
}
