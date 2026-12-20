// Read every agent's native MCP configuration and project one unified entry
// into another agent's format. Secrets never leave this module: the browser
// receives names, transports and redacted summaries only.
//
// Every target, DSH included, goes through its file adapter: the profile owns
// one `@deepseek-ai/dsh-mcp-client` row per server, and the adapter is the only
// writer that keeps `!!js` values, comments and unrelated rows byte-identical.

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { atomicWriteFileSync, mergeEnv } from '../shared/fs-utils.mjs'
import { adapterFor, describeTargets, syncTarget } from './adapters.mjs'

const LABELS = {
  dsh: 'DSH',
  codex: 'Codex',
  claude: 'Claude Code',
  zcode: 'ZCode',
  qoder: 'Qoder CLI',
  'qoder-cn': 'Qoder CLI CN',
  minimax: 'MiniMax',
  agy: 'Antigravity',
  opencode: 'OpenCode',
}
const ORDER = ['dsh', 'codex', 'claude', 'zcode', 'qoder', 'qoder-cn', 'minimax', 'agy', 'opencode']
const CONNECTION_FIELDS = ['command', 'args', 'env', 'cwd', 'url', 'headers']

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const connectionOf = (spec) => Object.fromEntries(CONNECTION_FIELDS.filter((key) => spec[key] !== undefined).map((key) => [key, spec[key]]))
export const hashOf = (spec) => createHash('sha256').update(JSON.stringify(connectionOf(spec))).digest('hex').slice(0, 16)
const adapterTargetOf = (target) => target === 'qoder-cn' ? 'qoder' : target
const hasText = (value) => typeof value === 'string' && value.trim().length > 0
const profileFile = (dir) => join(dir, 'cordis.patch.yml')

/**
 * Find the DSH profile this process is actually running. A DSH-spawned shell
 * gets DSH_PROFILE and DSH_HOME injected, but the Host process itself usually does
 * not, so process.argv (Desktop passes the profile directory) and cwd are
 * checked too. The default "web" profile must not shadow the active Desktop
 * profile, or every DSH-sourced MCP would disappear from the page.
 */
export function detectDshProfileDir({ env = process.env, argv = process.argv, cwd = process.cwd(), home = homedir() } = {}) {
  const dshHome = hasText(env?.DSH_HOME) ? env.DSH_HOME.trim() : join(home, '.dsh')
  const dirOf = (value) => {
    if (!hasText(value)) return null
    const text = value.trim().replace(/^"(.*)"$/, '$1')
    const candidate = /\.ya?ml$/i.test(text) ? dirname(resolve(cwd, text)) : resolve(cwd, text)
    try { return existsSync(profileFile(candidate)) ? candidate : null } catch { return null }
  }
  const candidates = []
  if (hasText(env?.DSH_PROFILE_DIR)) candidates.push(env.DSH_PROFILE_DIR.trim())
  for (let index = 1; index < (argv ?? []).length; index++) {
    const raw = String(argv[index] ?? '').trim().replace(/^"(.*)"$/, '$1')
    if (!raw) continue
    if (raw === '--profile' || raw === '-p') {
      const value = String(argv[index + 1] ?? '').trim()
      if (value) candidates.push(resolve(dshHome, 'profiles', value))
      index += 1
      continue
    }
    if (raw === '--profile-dir') {
      const value = String(argv[index + 1] ?? '').trim()
      if (value) candidates.push(value)
      index += 1
      continue
    }
    if (raw.startsWith('--profile=')) {
      candidates.push(resolve(dshHome, 'profiles', raw.slice('--profile='.length)))
      continue
    }
    if (raw.startsWith('--profile-dir=')) {
      candidates.push(raw.slice('--profile-dir='.length))
      continue
    }
    // Only absolute/path-looking arguments are checked for a profile file;
    // ordinary flags and package names cannot accidentally match.
    if (isAbsolute(raw) || /^\.{1,2}[/\\]/.test(raw)) candidates.push(raw)
  }
  // The profile directory/flags actually passed to this process outrank a
  // potentially stale DSH_PROFILE inherited from the launching shell.
  if (hasText(env?.DSH_PROFILE)) {
    const value = env.DSH_PROFILE.trim()
    candidates.push(/\.ya?ml$/i.test(value) || isAbsolute(value) ? value : resolve(dshHome, 'profiles', value))
  }
  if (hasText(cwd)) candidates.push(cwd)
  for (const candidate of candidates) {
    const found = dirOf(candidate)
    if (found) return found
  }
  return null
}

function targetContext(config, target) {
  const overrides = {}
  const agents = Array.isArray(config?.agents) ? config.agents : []
  if (target === 'codex') {
    if (typeof config?.codexHome === 'string' && config.codexHome) overrides.CODEX_HOME = config.codexHome
    if (isObject(config?.codexEnv)) Object.assign(overrides, config.codexEnv)
  }
  if (target === 'zcode') {
    const agent = agents.find((entry) => entry?.id === 'zcode' || /zcode/i.test(String(entry?.command ?? '')))
    if (isObject(agent?.env)) Object.assign(overrides, agent.env)
  }
  if (target === 'qoder-cn') overrides.QODER_EDITION = 'cn'
  const env = mergeEnv(process.env ?? {}, overrides)
  if (target === 'zcode' && env.ZCODE_HOME && !env.ZCODE_CONFIG_DIR) env.ZCODE_CONFIG_DIR = env.ZCODE_HOME
  if (target === 'dsh') {
    if (typeof config?.dshProfileDir === 'string' && config.dshProfileDir.trim().length > 0) {
      env.DSH_PROFILE_DIR = config.dshProfileDir.trim()
    } else {
      const detected = detectDshProfileDir({ env, argv: process.argv, cwd: process.cwd(), home: homedir() })
      if (detected) env.DSH_PROFILE_DIR = detected
    }
  }
  return { home: homedir(), env, qoderEdition: target === 'qoder-cn' ? 'cn' : 'global' }
}

function targetPath(context, target) {
  return describeTargets(context)[adapterTargetOf(target)].path
}

function readText(path) {
  try { return readFileSync(path, 'utf8').replace(/^\uFEFF/, '') } catch (error) {
    if (error?.code === 'ENOENT') return ''
    throw error
  }
}

// Stat-validated per-file parsed entries cache to avoid re-parsing unchanged
// TOML/YAML/JSONC configs on every MCP snapshot or session start.
const parsedFileCache = new Map()

function readParsedTarget(target, path, context) {
  let st = null
  try {
    st = statSync(path)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      parsedFileCache.delete(`${target}:${path}`)
      return adapterFor(adapterTargetOf(target)).read('', context)
    }
    throw error
  }
  const cacheKey = `${target}:${path}`
  const hit = parsedFileCache.get(cacheKey)
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
    return hit.entries
  }
  const entries = adapterFor(adapterTargetOf(target)).read(readText(path), context)
  if (parsedFileCache.size > 64) parsedFileCache.clear()
  parsedFileCache.set(cacheKey, { mtimeMs: st.mtimeMs, size: st.size, entries })
  return entries
}

function writeText(path, text) {
  atomicWriteFileSync(path, text, { mode: 0o600, preserveMode: true })
  for (const key of parsedFileCache.keys()) {
    if (key.endsWith(`:${path}`)) parsedFileCache.delete(key)
  }
}

function summaryOf(spec) {
  if (spec.type === 'stdio') return spec.command
  try {
    const url = new URL(spec.url)
    return `${url.protocol}//${url.host}${url.pathname}`
  } catch {
    return spec.url
  }
}

function publicSpec(spec) {
  return {
    type: spec.type,
    summary: summaryOf(spec),
    ...Array.isArray(spec.args) ? { argCount: spec.args.length } : {},
    ...isObject(spec.env) ? { envKeys: Object.keys(spec.env).sort() } : {},
    ...isObject(spec.headers) ? { headerKeys: Object.keys(spec.headers).sort() } : {},
  }
}

/** Read all native configurations. Raw specs stay in the returned internal map. */
export function readMcpSnapshot(config) {
  const snapshot = { targets: [], servers: [], entries: new Map() }
  for (const target of ORDER) {
    const context = targetContext(config, target)
    const path = targetPath(context, target)
    const row = { id: target, label: LABELS[target], path, available: existsSync(dirname(path)) }
    snapshot.targets.push(row)
    if (!row.available) continue
    try {
      snapshot.entries.set(target, readParsedTarget(target, path, context))
    } catch (error) {
      row.available = false
      row.error = String(error?.message ?? error).slice(0, 300)
    }
  }

  const variants = new Map()
  for (const [target, entries] of snapshot.entries) {
    for (const entry of entries) {
      const hash = hashOf(entry.spec)
      const key = `${entry.id}:${hash}`
      const variant = variants.get(key) ?? { key, id: entry.id, hash, spec: entry.spec, sources: [] }
      variant.sources.push({ target, enabled: entry.enabled })
      variants.set(key, variant)
    }
  }
  for (const variant of variants.values()) {
    const cells = {}
    for (const target of ORDER) {
      const entries = snapshot.entries.get(target) ?? []
      const same = entries.find((entry) => entry.id === variant.id && hashOf(entry.spec) === variant.hash)
      if (same) cells[target] = { state: same.enabled ? 'enabled' : 'disabled' }
      else if (entries.some((entry) => entry.id === variant.id)) cells[target] = { state: 'conflict' }
      else if (!snapshot.targets.find((row) => row.id === target)?.available) cells[target] = { state: 'unavailable' }
      else cells[target] = { state: 'absent' }
    }
    snapshot.servers.push({
      key: variant.key,
      id: variant.id,
      hash: variant.hash,
      ...publicSpec(variant.spec),
      sources: variant.sources,
      cells,
    })
  }
  snapshot.servers.sort((left, right) => left.id.localeCompare(right.id) || left.hash.localeCompare(right.hash))
  return snapshot
}

/**
 * Resolve one public variant key to its raw spec. The browser only ever names
 * a key; the probe/sync routes re-read the configuration themselves.
 */
export function specForKey(snapshot, key) {
  const server = (snapshot?.servers ?? []).find((row) => row.key === key)
  if (!server) return null
  for (const entries of snapshot.entries.values()) {
    const entry = entries.find((row) => row.id === server.id && hashOf(row.spec) === server.hash)
    if (entry) return { key: server.key, id: server.id, hash: server.hash, spec: entry.spec, sources: server.sources }
  }
  return null
}

/** Apply one matrix cell. The client names a source variant, never its secret spec. */
export function syncMcpCell(config, change) {
  const target = String(change?.target ?? '')
  if (!ORDER.includes(target)) throw new Error('unknown MCP target')
  const id = String(change?.id ?? '')
  const hash = String(change?.hash ?? '')
  const enabled = change?.enabled === true
  const overwrite = change?.overwrite === true
  const snapshot = readMcpSnapshot(config)
  const targetInfo = snapshot.targets.find((row) => row.id === target)
  if (!targetInfo?.available) throw new Error(targetInfo?.error ?? 'target agent is not installed or its config directory is unavailable')

  const existing = (snapshot.entries.get(target) ?? []).find((entry) => entry.id === id)
  let spec
  if (enabled) {
    const raw = [...snapshot.entries.values()].flat().find((entry) => entry.id === id && hashOf(entry.spec) === hash)
    if (!raw) throw new Error('source MCP definition no longer exists; refresh and retry')
    spec = { ...raw.spec, enabled: true }
  } else {
    if (!existing) return { target, id, hash, changed: false }
    spec = { ...existing.spec, enabled: false }
  }
  if (existing && !overwrite && hashOf(existing.spec) !== hashOf(spec)) {
    return { target, id, hash, changed: false, conflict: { code: 'CONFLICT', message: 'target already has a different MCP with this name' } }
  }

  const context = targetContext(config, target)
  const result = syncTarget(adapterTargetOf(target), {
    existingText: readText(targetInfo.path),
    id,
    spec,
    enabled,
    overwrite,
  }, context)
  if (result.conflict) return { target, id, hash, changed: false, conflict: result.conflict }
  if (result.changed) writeText(targetInfo.path, result.text)
  return { target, id, hash, changed: true }
}
