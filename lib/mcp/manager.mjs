// Read every agent's native MCP configuration and project one unified entry
// into another agent's format. Secrets never leave this module: the browser
// receives names, transports and redacted summaries only.
//
// Every target, DSH included, goes through its file adapter: the profile owns
// one `@deepseek-ai/dsh-mcp-client` row per server, and the adapter is the only
// writer that keeps `!!js` values, comments and unrelated rows byte-identical.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname } from 'node:path'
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

function targetContext(config, target) {
  const env = { ...(process.env ?? {}) }
  const agents = Array.isArray(config?.agents) ? config.agents : []
  if (target === 'codex') {
    if (typeof config?.codexHome === 'string' && config.codexHome) env.CODEX_HOME = config.codexHome
    Object.assign(env, isObject(config?.codexEnv) ? config.codexEnv : {})
  }
  if (target === 'zcode') {
    const agent = agents.find((entry) => entry?.id === 'zcode' || /zcode/i.test(String(entry?.command ?? '')))
    Object.assign(env, isObject(agent?.env) ? agent.env : {})
    if (env.ZCODE_HOME && !env.ZCODE_CONFIG_DIR) env.ZCODE_CONFIG_DIR = env.ZCODE_HOME
  }
  if (target === 'qoder-cn') env.QODER_EDITION = 'cn'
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

function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  const temporary = `${path}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(temporary, text, { mode: 0o600 })
  renameSync(temporary, path)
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
      snapshot.entries.set(target, adapterFor(adapterTargetOf(target)).read(readText(path), context))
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
