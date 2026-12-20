// Pure MCP configuration adapters. No filesystem, process environment, or logging:
// callers supply file text plus { home, DSH_HOME, DSH_PROFILE, env } and own IO.
//
// Unified entry: { id, spec: { type, command?, args?, env?, cwd?, url?, headers?, enabled? } }
// read returns { id, spec, enabled }[]; write returns text and throws McpSyncError.

import { resolve } from 'node:path'

export const TARGETS = ['dsh', 'codex', 'claude', 'zcode', 'qoder', 'minimax', 'agy', 'opencode']
const DSH_PLUGIN = '@deepseek-ai/dsh-mcp-client'
// Profiles converted on 2026-12-13 carry `@deepseek-ai/dsh-mcp-manager/server`
// rows instead: the Connectors UI governs those, and a row keeps the same fields
// plus its own `disabled` switch.
const DSH_MANAGER_PLUGIN = '@deepseek-ai/dsh-mcp-manager/server'
const DSH_PLUGINS = new Set([DSH_PLUGIN, DSH_MANAGER_PLUGIN])
// A tagged or anchored value is code, not data: it cannot be copied into another
// agent or handed to a session, so such a row is not a unified entry.
const YAML_TAG = /(?:^|\s)!!\S+|(?:^|\s)[&*][A-Za-z_]/
const CORE_FIELDS = ['command', 'args', 'env', 'cwd', 'url', 'headers']

export class McpSyncError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'McpSyncError'
    this.code = code
  }
}

const fail = (code, message) => { throw new McpSyncError(code, message) }
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key)
const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function contextEnv(context) {
  const direct = {}
  for (const key of ['DSH_HOME', 'DSH_PROFILE', 'DSH_PROFILE_DIR', 'CODEX_HOME', 'ZCODE_CONFIG_DIR', 'QODER_CONFIG_DIR', 'QODERCN_CONFIG_DIR', 'QODER_EDITION', 'MINIMAX_DATA_DIR', 'MAVIS_DATA_DIR', 'AGY_CONFIG_DIR', 'XDG_CONFIG_HOME', 'OPENCODE_CONFIG']) {
    if (nonEmpty(context?.[key])) direct[key] = context[key]
  }
  return { ...direct, ...(isObject(context?.env) ? context.env : {}), ...(isObject(context?.agentEnv) ? context.agentEnv : {}) }
}

function contextHome(context) {
  if (!nonEmpty(context?.home)) fail('INVALID_CONTEXT', 'context.home is required')
  return context.home
}

function envPath(env, name, fallback) {
  return nonEmpty(env[name]) ? env[name] : fallback
}

/** Resolve every target without touching the filesystem. */
export function describeTargets(context = {}) {
  const home = contextHome(context)
  const env = contextEnv(context)
  const dshHome = envPath(env, 'DSH_HOME', resolve(home, '.dsh'))
  const profile = envPath(env, 'DSH_PROFILE', 'web')
  const profileDir = envPath(env, 'DSH_PROFILE_DIR', '')
  const dshPath = profileDir.length > 0
    ? (/\.ya?ml$/i.test(profileDir) ? resolve(profileDir) : resolve(profileDir, 'cordis.patch.yml'))
    : /\.ya?ml$/i.test(profile) || /^[/\\]|^[A-Za-z]:[/\\]/.test(profile)
      ? resolve(profile)
      : resolve(dshHome, 'profiles', profile, 'cordis.patch.yml')
  const qoderEdition = nonEmpty(context.qoderEdition) ? context.qoderEdition : envPath(env, 'QODER_EDITION', 'global')
  const qoderCn = ['cn', 'qodercn', 'qoder-cn'].includes(qoderEdition.toLowerCase())
  const xdgConfig = envPath(env, 'XDG_CONFIG_HOME', resolve(home, '.config'))
  return {
    dsh: { path: dshPath, format: 'cordis-yaml', env: ['DSH_HOME', 'DSH_PROFILE'] },
    codex: { path: resolve(envPath(env, 'CODEX_HOME', resolve(home, '.codex')), 'config.toml'), format: 'toml', env: ['CODEX_HOME'] },
    claude: { path: resolve(home, '.claude.json'), format: 'json', env: [] },
    zcode: { path: resolve(envPath(env, 'ZCODE_CONFIG_DIR', resolve(home, '.zcode')), 'cli', 'config.json'), format: 'json', env: ['ZCODE_CONFIG_DIR'] },
    qoder: {
      path: resolve(envPath(env, qoderCn ? 'QODERCN_CONFIG_DIR' : 'QODER_CONFIG_DIR', resolve(home, qoderCn ? '.qoder-cn' : '.qoder')), 'settings.json'),
      format: 'jsonc',
      env: [qoderCn ? 'QODERCN_CONFIG_DIR' : 'QODER_CONFIG_DIR', 'QODER_EDITION'],
    },
    minimax: { path: resolve(envPath(env, 'MINIMAX_DATA_DIR', envPath(env, 'MAVIS_DATA_DIR', resolve(home, '.minimax'))), 'mcp.json'), format: 'json', env: ['MINIMAX_DATA_DIR', 'MAVIS_DATA_DIR'] },
    agy: { path: resolve(envPath(env, 'AGY_CONFIG_DIR', resolve(home, '.gemini', 'config')), 'mcp_config.json'), format: 'json', env: ['AGY_CONFIG_DIR'] },
    opencode: { path: resolve(envPath(env, 'OPENCODE_CONFIG', resolve(xdgConfig, 'opencode', 'opencode.json'))), format: 'jsonc', env: ['XDG_CONFIG_HOME', 'OPENCODE_CONFIG'] },
  }
}

function normalizeSpec(input = {}) {
  if (!isObject(input)) fail('INVALID_SPEC', 'MCP spec must be an object')
  const type = input.type
  if (!['stdio', 'http', 'sse'].includes(type)) fail('INVALID_SPEC', 'MCP type must be stdio, http, or sse')
  const spec = { type }
  if (type === 'stdio') {
    if (!nonEmpty(input.command)) fail('INVALID_SPEC', 'stdio MCP requires command')
    spec.command = input.command
    if (hasOwn(input, 'args')) {
      if (!Array.isArray(input.args) || input.args.some((arg) => typeof arg !== 'string')) fail('INVALID_SPEC', 'args must be an array of strings')
      spec.args = [...input.args]
    }
    if (hasOwn(input, 'cwd')) {
      if (!nonEmpty(input.cwd)) fail('INVALID_SPEC', 'cwd must be a non-empty string')
      spec.cwd = input.cwd
    }
  } else {
    if (!nonEmpty(input.url)) fail('INVALID_SPEC', 'remote MCP requires url')
    spec.url = input.url
  }
  const mapField = (name) => {
    if (!hasOwn(input, name)) return
    const value = input[name]
    if (!isObject(value) || Object.values(value).some((item) => typeof item !== 'string')) fail('INVALID_SPEC', `${name} must map strings to strings`)
    spec[name] = { ...value }
  }
  if (type === 'stdio') mapField('env')
  else mapField('headers')
  if (hasOwn(input, 'enabled') && typeof input.enabled !== 'boolean') fail('INVALID_SPEC', 'enabled must be boolean')
  spec.enabled = input.enabled !== false
  return spec
}

function connectionOf(spec) {
  const copy = { ...spec }
  delete copy.enabled
  return copy
}

// ── JSONC with source spans ─────────────────────────────────────────────────

class JsoncParser {
  constructor(text) {
    this.text = text
    this.i = 0
  }
  error(message) {
    const before = this.text.slice(0, this.i)
    const line = before.split('\n').length
    const column = this.i - before.lastIndexOf('\n')
    fail('INVALID_JSONC', `${message} at line ${line}, column ${column}`)
  }
  skip() {
    while (this.i < this.text.length) {
      if (/\s/.test(this.text[this.i])) this.i++
      else if (this.text.startsWith('//', this.i)) {
        const end = this.text.indexOf('\n', this.i + 2)
        this.i = end < 0 ? this.text.length : end
      } else if (this.text.startsWith('/*', this.i)) {
        const end = this.text.indexOf('*/', this.i + 2)
        if (end < 0) this.error('unterminated comment')
        this.i = end + 2
      } else break
    }
  }
  parse() {
    this.skip()
    const node = this.value()
    this.skip()
    if (this.i !== this.text.length) this.error('unexpected trailing content')
    return node
  }
  value() {
    this.skip()
    const start = this.i
    const char = this.text[this.i]
    if (char === '{') return this.object()
    if (char === '[') return this.array()
    if (char === '"') return this.string()
    for (const [literal, value] of [['true', true], ['false', false], ['null', null]]) {
      if (this.text.startsWith(literal, this.i)) {
        this.i += literal.length
        return { value, start, end: this.i }
      }
    }
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(this.text.slice(this.i))
    if (match) {
      this.i += match[0].length
      return { value: Number(match[0]), start, end: this.i }
    }
    this.error('expected a value')
  }
  string() {
    const start = this.i
    this.i++
    while (this.i < this.text.length) {
      if (this.text[this.i] === '\\') this.i += 2
      else if (this.text[this.i++] === '"') {
        const raw = this.text.slice(start, this.i)
        try { return { value: JSON.parse(raw), start, end: this.i } } catch { this.error('invalid string') }
      }
    }
    this.error('unterminated string')
  }
  object() {
    const start = this.i++
    const properties = new Map()
    this.skip()
    while (this.text[this.i] !== '}') {
      if (this.i >= this.text.length) this.error('unterminated object')
      if (this.text[this.i] !== '"') this.error('object keys must be quoted')
      const key = this.string()
      if (properties.has(key.value)) this.error(`duplicate key '${key.value}'`)
      this.skip()
      if (this.text[this.i++] !== ':') this.error('expected colon')
      const child = this.value()
      child.keyStart = key.start
      child.keyEnd = key.end
      properties.set(key.value, child)
      this.skip()
      if (this.text[this.i] === ',') {
        this.i++
        this.skip()
      } else if (this.text[this.i] !== '}') this.error('expected comma or closing brace')
    }
    this.i++
    return { value: Object.fromEntries([...properties].map(([key, node]) => [key, node.value])), properties, start, end: this.i }
  }
  array() {
    const start = this.i++
    const items = []
    this.skip()
    while (this.text[this.i] !== ']') {
      if (this.i >= this.text.length) this.error('unterminated array')
      items.push(this.value())
      this.skip()
      if (this.text[this.i] === ',') {
        this.i++
        this.skip()
      } else if (this.text[this.i] !== ']') this.error('expected comma or closing bracket')
    }
    this.i++
    return { value: items.map((item) => item.value), items, start, end: this.i }
  }
}

function parseJsonc(text) {
  const source = String(text ?? '').replace(/^\uFEFF/, '')
  return source.trim() ? new JsoncParser(source).parse() : new JsoncParser('{}').parse()
}

function jsonTriviaEnd(text, index) {
  let i = index
  while (i < text.length) {
    if (/\s/.test(text[i])) i++
    else if (text.startsWith('//', i)) {
      const end = text.indexOf('\n', i + 2)
      i = end < 0 ? text.length : end
    } else if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
    } else break
  }
  return i
}

function jsonInsertProperty(text, object, key, value) {
  const rendered = `${JSON.stringify(key)}: ${JSON.stringify(value)}`
  let at
  let prefix = ''
  const children = [...object.properties.values()]
  if (children.length === 0) at = object.start + 1
  else {
    const last = children.at(-1)
    const i = jsonTriviaEnd(text, last.end)
    if (text[i] === ',') at = i + 1
    else {
      at = last.end
      prefix = ','
    }
  }
  return text.slice(0, at) + prefix + rendered + text.slice(at)
}

function jsonRemoveProperty(text, root, path, id) {
  let node = root
  for (const key of path) {
    if (!node.properties.has(key)) return text
    node = node.properties.get(key)
    if (!node.properties) fail('INVALID_JSONC', `configuration field '${key}' must be an object`)
  }
  const child = node.properties.get(id)
  if (!child) return text
  let start = child.keyStart
  let end = child.end
  let cursor = jsonTriviaEnd(text, end)
  if (text[cursor] === ',') end = cursor + 1
  else {
    cursor = start - 1
    while (cursor >= 0 && /\s/.test(text[cursor])) cursor--
    if (text[cursor] === ',') start = cursor
  }
  return text.slice(0, start) + text.slice(end)
}

function jsonContainer(text, root, path, id, native) {
  let node = root
  for (let index = 0; index < path.length; index++) {
    const key = path[index]
    if (!node.properties.has(key)) {
      let value = { [id]: native }
      for (const rest of path.slice(index + 1).reverse()) value = { [rest]: value }
      return { text: jsonInsertProperty(text, node, key, value), created: true }
    }
    node = node.properties.get(key)
    if (!node.properties) fail('INVALID_JSONC', `configuration field '${key}' must be an object`)
  }
  return { text, node, created: false }
}

function standardNative(spec) {
  const native = { type: spec.type }
  for (const field of CORE_FIELDS) if (hasOwn(spec, field)) native[field] = spec[field]
  return native
}

function decodeStandard(native) {
  if (!isObject(native)) fail('INVALID_ENTRY', 'MCP entry must be an object')
  const type = native.type === 'streamable-http' ? 'http' : native.type ?? (native.url ? 'http' : native.command ? 'stdio' : undefined)
  const input = { type }
  for (const field of CORE_FIELDS) if (hasOwn(native, field)) input[field] = native[field]
  if (hasOwn(native, 'transport')) input.type = native.transport === 'streamable-http' ? 'http' : native.transport
  if (hasOwn(native, 'enabled')) input.enabled = native.enabled
  if (hasOwn(native, 'disabled')) input.enabled = native.disabled !== true
  return normalizeSpec(input)
}

function jsonAdapter(path, decode = decodeStandard, encode = standardNative) {
  return {
    path,
    read(fileText) {
      const root = parseJsonc(fileText)
      if (!root.properties) fail('INVALID_JSONC', 'configuration root must be an object')
      let node = root
      for (const key of path) {
        if (!node.properties.has(key)) return []
        node = node.properties.get(key)
        if (!node.properties) fail('INVALID_JSONC', `configuration field '${key}' must be an object`)
      }
      const entries = []
      for (const [id, child] of node.properties) {
        try {
          const spec = decode(child.value)
          entries.push({ id, spec, enabled: spec.enabled })
        } catch (error) {
          if (error?.code === 'INVALID_JSONC') throw error
          // A native extension with an unknown transport is not a unified MCP entry.
        }
      }
      return entries
    },
    write(existingText, entry, context) {
      const { id, spec: input } = entry
      const spec = normalizeSpec(input)
      const rawSource = String(existingText ?? '')
      const bom = rawSource.startsWith('\uFEFF') ? '\uFEFF' : ''
      const source = bom ? rawSource.slice(1) : rawSource
      const text = source.trim() ? source : '{}'
      const root = parseJsonc(text)
      if (!root.properties) fail('INVALID_JSONC', 'configuration root must be an object')
      const container = jsonContainer(text, root, path, id, encode(spec))
      if (container.created) return bom + container.text
      const object = container.node
      const current = object.properties.get(id)
      if (current) {
        if (!current.properties) fail('INVALID_JSONC', `MCP entry '${id}' must be an object`)
        const previous = decode(current.value)
        if (same(connectionOf(previous), connectionOf(spec)) && previous.enabled === spec.enabled) return existingText
        if (!same(connectionOf(previous), connectionOf(spec)) && context?.overwrite !== true) fail('CONFLICT', `MCP id '${id}' already exists with a different definition`)
        const merged = { ...current.value }
        for (const key of ['type', 'transport', ...CORE_FIELDS, 'environment', 'serverUrl', 'enabled', 'disabled']) delete merged[key]
        Object.assign(merged, encode(spec))
        return bom + text.slice(0, current.start) + JSON.stringify(merged, null, 2) + text.slice(current.end)
      }
      return bom + jsonInsertProperty(text, object, id, encode(spec))
    },
  }
}

// ── TOML tables (Codex) ──────────────────────────────────────────────────────

function splitTomlKey(raw) {
  const parts = []
  let start = 0
  let quote = ''
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i]
    if (quote) {
      if (char === '\\' && quote === '"') i++
      else if (char === quote) quote = ''
    } else if (char === '"' || char === "'") quote = char
    else if (char === '.') { parts.push(raw.slice(start, i).trim()); start = i + 1 }
  }
  parts.push(raw.slice(start).trim())
  return parts.map((part) => {
    if (part.startsWith('"') || part.startsWith("'")) return parseTomlString(part)
    if (!/^[A-Za-z0-9_-]+$/.test(part)) fail('INVALID_TOML', 'invalid TOML key')
    return part
  })
}

function parseTomlString(raw) {
  if (raw.startsWith("'")) {
    if (raw.length < 2 || !raw.endsWith("'")) fail('INVALID_TOML', 'unterminated TOML string')
    return raw.slice(1, -1)
  }
  try { return JSON.parse(raw) } catch { fail('INVALID_TOML', 'invalid TOML string') }
}

function parseTomlValue(raw) {
  let i = 0
  const skip = () => {
    while (i < raw.length) {
      if (/\s/.test(raw[i])) i++
      else if (raw[i] === '#') { i = raw.length; break }
      else break
    }
  }
  const string = () => {
    const start = i
    const quote = raw[i++]
    while (i < raw.length) {
      if (raw[i] === '\\' && quote === '"') i += 2
      else if (raw[i++] === quote) return parseTomlString(raw.slice(start, i))
    }
    fail('INVALID_TOML', 'unterminated TOML string')
  }
  const value = () => {
    skip()
    if (raw[i] === '"' || raw[i] === "'") return string()
    if (raw[i] === '[') {
      i++
      const result = []
      skip()
      while (raw[i] !== ']') {
        result.push(value())
        skip()
        if (raw[i] === ',') { i++; skip() } else if (raw[i] !== ']') fail('INVALID_TOML', 'invalid TOML array')
      }
      i++
      return result
    }
    if (raw[i] === '{') {
      i++
      const result = {}
      skip()
      while (raw[i] !== '}') {
        const eqIndex = raw.indexOf('=', i)
        if (eqIndex < 0) fail('INVALID_TOML', 'invalid inline table: missing =')
        const key = splitTomlKey(raw.slice(i, eqIndex).trim())
        if (key.length !== 1) fail('INVALID_TOML', 'invalid inline table key')
        i = eqIndex + 1
        result[key[0]] = value()
        skip()
        if (raw[i] === ',') { i++; skip() } else if (raw[i] !== '}') fail('INVALID_TOML', 'invalid inline table')
      }
      i++
      return result
    }
    const token = raw.slice(i).match(/^[^\s,\]\}#]+/)?.[0]
    if (!token) fail('INVALID_TOML', 'expected TOML value')
    i += token.length
    if (token === 'true') return true
    if (token === 'false') return false
    if (/^[+-]?(?:\d[\d_]*\.?[\d_]*)(?:[eE][+-]?\d+)?$/.test(token)) return Number(token.replaceAll('_', ''))
    if (/^\d{4}-\d{2}-\d{2}(?:[Tt ].*)?$/.test(token) || /^\d{2}:\d{2}:\d{2}/.test(token)) fail('UNSUPPORTED_TOML', 'TOML datetime values cannot be rewritten safely')
    fail('INVALID_TOML', 'invalid TOML value')
  }
  const result = value()
  skip()
  if (i !== raw.length) fail('INVALID_TOML', 'unexpected TOML value content')
  return result
}

function tomlLines(text) {
  const lines = []
  let offset = 0
  for (const raw of String(text ?? '').replace(/^\uFEFF/, '').split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    lines.push({ raw: line, start: offset, end: offset + raw.length + 1, indent: line.match(/^ */)[0].length })
    offset += raw.length + 1
  }
  return lines
}

function tomlSections(text) {
  const lines = tomlLines(text)
  const headers = []
  let multiline = ''
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].raw
    if (!multiline && /^\s*\[\[?[A-Za-z"']/.test(line) && !/^\s*\[.*\]\s*(?:#.*)?$/.test(line)) fail('INVALID_TOML', 'unterminated TOML table header')
    if (!multiline && /^\s*\[.*\]\s*(?:#.*)?$/.test(line)) {
      const match = /^\s*\[(\[?)(.*?)\]\]?\s*(?:#.*)?$/.exec(line)
      headers.push({ index, path: splitTomlKey(match[2]), array: match[1] === '[' })
      continue
    }
    let quote = multiline
    for (let i = 0; i < line.length; i++) {
      if (quote) {
        if (line.startsWith(quote, i)) { i += quote.length - 1; quote = '' } else if (quote[0] === '"' && line[i] === '\\') i++
      } else if (line.startsWith('"""', i) || line.startsWith("'''", i)) { quote = line.slice(i, i + 3); i += 2 }
      else if (line[i] === '#') break
      else if (line[i] === '"' || line[i] === "'") quote = line[i]
    }
    multiline = quote.length === 3 ? quote : ''
  }
  if (multiline) fail('INVALID_TOML', 'unterminated TOML string')
  return lines.map((line, index) => {
    const header = headers.find((item) => item.index === index)
    const next = headers.find((item) => item.index > index)
    return { ...line, header, end: next ? lines[next.index].start : text.length }
  }).filter((line) => line.header).map((line) => ({ ...line.header, start: line.start, end: line.end }))
}

function tomlAssignments(lines, section, text, end = section.end) {
  const assignments = []
  for (const line of lines) {
    if (line.start < section.start || line.start >= end || !line.raw.trim() || /^\s*#/.test(line.raw) || /^\s*\[/.test(line.raw)) continue
    let quote = ''
    let equals = -1
    for (let i = 0; i < line.raw.length; i++) {
      const char = line.raw[i]
      if (quote) {
        if (char === '\\' && quote === '"') i++
        else if (char === quote) quote = ''
      } else if (char === '"' || char === "'") quote = char
      else if (char === '=') { equals = i; break }
      else if (char === '#') break
    }
    if (equals < 0) continue
    let valueEnd = line.end
    let triple = ''
    let depth = 0
    for (let cursor = line.start + equals + 1; cursor < end; cursor++) {
      const char = text[cursor]
      if (triple) {
        if (text.startsWith(triple, cursor)) { cursor += 2; triple = '' }
        else if (triple[0] === '"' && char === '\\') cursor++
        continue
      }
      if (char === '#') {
        const newline = text.indexOf('\n', cursor)
        cursor = newline < 0 || newline >= end ? end : newline
        continue
      }
      if (text.startsWith('"""', cursor) || text.startsWith("'''", cursor)) { triple = text.slice(cursor, cursor + 3); cursor += 2; continue }
      if (char === '"' || char === "'") {
        cursor++
        while (cursor < end && text[cursor] !== char) { if (char === '"' && text[cursor] === '\\') cursor++; cursor++ }
        continue
      }
      if (char === '[' || char === '{') depth++
      else if (char === ']' || char === '}') depth--
      else if (char === '\n' && depth === 0) { valueEnd = cursor + 1; break }
    }
    assignments.push({
      key: splitTomlKey(line.raw.slice(0, equals).trim()),
      start: line.start + equals + 1,
      end: valueEnd,
      raw: text.slice(line.start + equals + 1, valueEnd),
    })
  }
  return assignments
}

function setPath(object, path, value) {
  let cursor = object
  for (const key of path.slice(0, -1)) {
    if (!hasOwn(cursor, key)) cursor[key] = {}
    if (!isObject(cursor[key])) fail('INVALID_TOML', 'conflicting TOML table')
    cursor = cursor[key]
  }
  const key = path.at(-1)
  if (hasOwn(cursor, key)) fail('INVALID_TOML', 'duplicate TOML key')
  cursor[key] = value
}

function tomlRootMcp(text, lines, sections) {
  const firstHeader = sections[0]?.start ?? text.length
  for (const assignment of tomlAssignments(lines, { start: 0, end: firstHeader }, text, firstHeader)) {
    if (same(assignment.key, ['mcp_servers'])) {
      const value = parseTomlValue(assignment.raw)
      if (!isObject(value)) fail('INVALID_TOML', 'mcp_servers must be a table')
      return value
    }
  }
  return null
}

function tomlInlineEntry(sections, lines, text, id) {
  const root = tomlRootMcp(text, lines, sections)
  if (root && hasOwn(root, id)) {
    if (!isObject(root[id])) fail('INVALID_TOML', `MCP entry '${id}' must be a table`)
    return { value: root[id], inline: true }
  }
  for (const section of sections.filter((item) => item.path.length === 1 && item.path[0] === 'mcp_servers')) {
    for (const assignment of tomlAssignments(lines, section, text)) {
      if (assignment.key.length === 1 && assignment.key[0] === id) {
        const value = parseTomlValue(assignment.raw)
        if (!isObject(value)) fail('INVALID_TOML', `MCP entry '${id}' must be a table`)
        return { value, inline: true }
      }
    }
  }
  return { value: null, inline: false }
}

function tomlEntry(sections, lines, text, id) {
  const matches = sections.filter((section) => section.path[0] === 'mcp_servers' && section.path[1] === id && section.path.length === 2)
  if (matches.length > 1) fail('INVALID_TOML', `duplicate MCP table '${id}'`)
  for (const section of sections) if (section.array && section.path[0] === 'mcp_servers') fail('UNSUPPORTED_TOML', 'MCP array tables cannot be edited safely')
  const target = matches[0]
  if (!target) return { ...tomlInlineEntry(sections, lines, text, id), sections: [] }
  const family = sections.filter((section) => section.path[0] === 'mcp_servers' && section.path[1] === id)
  const value = {}
  for (const section of family) {
    const child = family.find((candidate) => candidate.start > section.start && candidate.path.length > section.path.length && candidate.path.slice(0, section.path.length).join('\u0000') === section.path.join('\u0000'))
    const ownEnd = child?.start ?? section.end
    for (const assignment of tomlAssignments(lines, section, text, ownEnd)) {
      setPath(value, section.path.slice(2).concat(assignment.key), parseTomlValue(assignment.raw))
    }
  }
  return { value, inline: false, sections: family }
}

function codexSpec(value) {
  const input = { type: value.type === 'streamable-http' ? 'http' : value.type ?? (value.url ? 'http' : 'stdio') }
  for (const field of ['command', 'args', 'env', 'cwd', 'url']) if (hasOwn(value, field)) input[field] = value[field]
  if (hasOwn(value, 'http_headers')) input.headers = value.http_headers
  else if (hasOwn(value, 'headers')) input.headers = value.headers
  if (hasOwn(value, 'enabled')) input.enabled = value.enabled
  return normalizeSpec(input)
}

const tomlKey = (key) => /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key)
const tomlHeader = (path) => `[${path.map(tomlKey).join('.')}]`
function tomlValue(value) {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'boolean' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return `[${value.map(tomlValue).join(', ')}]`
  if (isObject(value)) return `{ ${Object.entries(value).map(([key, item]) => `${tomlKey(key)} = ${tomlValue(item)}`).join(', ')} }`
  fail('UNSUPPORTED_TOML', 'TOML value cannot be represented safely')
}

function tomlRender(path, value) {
  const lines = [tomlHeader(path)]
  const nested = []
  for (const [key, item] of Object.entries(value)) {
    if (isObject(item)) nested.push([key, item])
    else lines.push(`${tomlKey(key)} = ${tomlValue(item)}`)
  }
  for (const [key, item] of nested) lines.push('', ...tomlRender([...path, key], item))
  return lines
}

const codexAdapter = {
  path: 'config.toml',
  read(fileText) {
    const text = String(fileText ?? '').replace(/^\uFEFF/, '')
    if (!text.trim()) return []
    const lines = tomlLines(text)
    const sections = tomlSections(text)
    const ids = [...new Set(sections.filter((section) => section.path[0] === 'mcp_servers' && section.path.length >= 2).map((section) => section.path[1]))]
    const root = tomlRootMcp(text, lines, sections)
    if (root) ids.push(...Object.keys(root))
    for (const section of sections.filter((item) => item.path.length === 1 && item.path[0] === 'mcp_servers')) {
      for (const assignment of tomlAssignments(lines, section, text)) if (assignment.key.length === 1) ids.push(assignment.key[0])
    }
    const entries = []
    for (const id of ids) {
      const { value } = tomlEntry(sections, lines, text, id)
      if (!isObject(value)) continue
      try {
        const spec = codexSpec(value)
        entries.push({ id, spec, enabled: spec.enabled })
      } catch (error) {
        if (error?.code === 'INVALID_TOML') throw error
      }
    }
    return entries
  },
  write(existingText, entry, context) {
    const text = String(existingText ?? '').replace(/^\uFEFF/, '')
    const spec = normalizeSpec(entry.spec)
    if (spec.type === 'sse') fail('UNSUPPORTED_TRANSPORT', 'Codex MCP supports stdio and HTTP, not SSE')
    const lines = tomlLines(text)
    const sections = tomlSections(text)
    const found = tomlEntry(sections, lines, text, entry.id)
    if (found.value !== null) {
      const previous = codexSpec(found.value)
      if (same(connectionOf(previous), connectionOf(spec)) && previous.enabled === spec.enabled) return existingText
      if (!same(connectionOf(previous), connectionOf(spec)) && context?.overwrite !== true) fail('CONFLICT', `MCP id '${entry.id}' already exists with a different definition`)
      if (found.inline) fail('UNSUPPORTED_TOML', 'inline MCP tables cannot be converted safely; edit config.toml directly')
    }
    if (tomlRootMcp(text, lines, sections) !== null) fail('UNSUPPORTED_TOML', 'a root mcp_servers assignment prevents safe table edits')
    const native = {}
    if (spec.type === 'stdio') {
      for (const field of ['command', 'args', 'env', 'cwd']) if (hasOwn(spec, field)) native[field] = spec[field]
    } else {
      native.url = spec.url
      if (hasOwn(spec, 'headers')) native.http_headers = spec.headers
    }
    native.enabled = spec.enabled
    const merged = { ...(found.value ?? {}) }
    for (const key of ['command', 'args', 'env', 'cwd', 'url', 'headers', 'http_headers', 'enabled', 'type', 'transport']) delete merged[key]
    Object.assign(merged, native)
    const rendered = tomlRender(['mcp_servers', entry.id], merged).join('\n') + '\n'
    if (found.value === null) return text + (text && !text.endsWith('\n') ? '\n' : '') + rendered
    const family = found.sections
    const end = sections.find((section) => section.start > family[0].start && !(section.path[0] === 'mcp_servers' && section.path[1] === entry.id))?.start ?? text.length
    return text.slice(0, family[0].start) + rendered + text.slice(end)
  },
}

// ── DSH block YAML, edited by line ranges so unrelated !!js stays byte-identical ──

function yamlLines(text) {
  const lines = []
  let offset = 0
  for (const raw of String(text ?? '').replace(/^\uFEFF/, '').split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    lines.push({ raw: line, start: offset, end: offset + raw.length + 1, indent: line.match(/^ */)[0].length, content: line.trim() })
    offset += raw.length + 1
  }
  return lines
}

function yamlRootEntries(text) {
  const lines = yamlLines(text)
  const significant = lines.filter((line) => line.content && !line.content.startsWith('#') && line.content !== '---' && line.content !== '...')
  const starts = significant.filter((line) => line.indent === 0 && /^-(\s|$)/.test(line.content))
  for (const line of significant) {
    if (line.indent === 0 && !/^-(\s|$)/.test(line.content) && !/^\[\]\s*(?:#.*)?$/.test(line.content)) fail('UNSAFE_YAML', 'DSH profile must use a block-style YAML sequence')
  }
  if (starts.length && significant.some((line) => /^\[\]\s*(?:#.*)?$/.test(line.content))) fail('UNSAFE_YAML', 'DSH profile mixes flow and block sequences')
  const emptyFlow = significant.find((line) => /^\[\]\s*(?:#.*)?$/.test(line.content))
  const entries = starts.map((start, index) => ({ start: start.start, end: starts[index + 1]?.start ?? text.length, lines: lines.filter((line) => line.start >= start.start && line.start < (starts[index + 1]?.start ?? text.length)) }))
  return { lines, entries, emptyFlow }
}

function yamlDirectFields(block) {
  const first = block.lines.find((line) => line.content && !line.content.startsWith('#'))
  if (!first) return { fields: new Map(), indent: 2 }
  const dashed = /^-(\s|$)/.test(first.content)
  const indent = first.indent + (dashed ? 2 : 0)
  const fields = new Map()
  const ordered = []
  for (let index = 0; index < block.lines.length; index++) {
    const line = block.lines[index]
    if (!line.content || line.content.startsWith('#')) continue
    let body = line.content
    if (index === 0 && dashed && line.indent === first.indent) body = body.slice(1).trimStart()
    else if (line.indent !== indent) continue
    const match = /^([^:#][^:]*):(?:[ \t]*(.*))?$/.exec(body)
    if (!match) continue
    const key = match[1].trim()
    if (fields.has(key)) fail('UNSAFE_YAML', `duplicate YAML key '${key}'`)
    const field = { key, indent, line, raw: match[2] ?? '', index }
    fields.set(key, field)
    ordered.push(field)
  }
  ordered.forEach((field, index) => { field.end = ordered[index + 1]?.line.start ?? block.end })
  return { fields, indent }
}

function yamlWithoutComment(raw) {
  let quote = ''
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index]
    if (quote) {
      if (quote === '"' && char === '\\') index++
      else if (char === quote) {
        if (quote === "'" && raw[index + 1] === "'") index++
        else quote = ''
      }
    } else if (char === '"' || char === "'") quote = char
    else if (char === '#' && (index === 0 || /\s/.test(raw[index - 1]))) return raw.slice(0, index).trimEnd()
  }
  return raw.trimEnd()
}

function yamlInlineParts(raw) {
  const parts = []
  let start = 0
  let quote = ''
  let depth = 0
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index]
    if (quote) {
      if (quote === '"' && char === '\\') index++
      else if (char === quote) {
        if (quote === "'" && raw[index + 1] === "'") index++
        else quote = ''
      }
    } else if (char === '"' || char === "'") quote = char
    else if (char === '[' || char === '{') depth++
    else if (char === ']' || char === '}') depth--
    else if (char === ',' && depth === 0) { parts.push(raw.slice(start, index)); start = index + 1 }
  }
  parts.push(raw.slice(start))
  return parts
}

function yamlScalar(raw) {
  const value = yamlWithoutComment(raw).trim()
  if (!value) return null
  if (value.startsWith('"')) {
    try { return JSON.parse(value) } catch { fail('UNSAFE_YAML', 'invalid quoted YAML scalar') }
  }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replaceAll("''", "'")
  if (value === 'true') return true
  if (value === 'false') return false
  if (value === 'null' || value === '~') return null
  if (/^-?\d+$/.test(value)) return Number(value)
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim()
    if (!inner) return []
    return yamlInlineParts(inner).map((item) => yamlScalar(item.trim()))
  }
  return value
}

function yamlFieldValue(block, field) {
  if (!field) return undefined
  if (field.raw.trim()) return yamlScalar(field.raw)
  const child = block.lines.filter((line) => line.start >= field.line.end && line.start < field.end && line.content && !line.content.startsWith('#'))
  if (!child.length) return null
  const indent = child[0].indent
  const childBlock = { lines: child, end: field.end }
  if (/^-(\s|$)/.test(child[0].content)) {
    return child.filter((line) => line.indent === indent && /^-(\s|$)/.test(line.content)).map((line) => yamlScalar(line.content.slice(1).trim()))
  }
  const direct = yamlDirectFields(childBlock).fields
  return Object.fromEntries([...direct].map(([key, item]) => [key, yamlFieldValue(childBlock, item)]))
}

function dshPluginBlocks(text) {
  const root = yamlRootEntries(text)
  const blocks = []
  for (const entry of root.entries) {
    blocks.push(entry)
    const direct = yamlDirectFields(entry)
    const insert = direct.fields.get('insert')
    if (!insert) continue
    if (insert.raw.trim() && insert.raw.trim() !== '[]') fail('UNSAFE_YAML', 'DSH insert must be a block sequence')
    const children = entry.lines.filter((line) => line.start >= insert.line.end && line.start < insert.end && line.content && !line.content.startsWith('#'))
    if (!children.length) continue
    const indent = children[0].indent
    if (indent <= direct.indent) fail('UNSAFE_YAML', 'invalid DSH insert indentation')
    const starts = children.filter((line) => line.indent === indent && /^-(\s|$)/.test(line.content))
    for (let index = 0; index < starts.length; index++) {
      const start = starts[index].start
      const end = starts[index + 1]?.start ?? insert.end
      blocks.push({ start, end, lines: entry.lines.filter((line) => line.start >= start && line.start < end) })
    }
  }
  return { root, blocks }
}

function dshConfig(block) {
  const direct = yamlDirectFields(block)
  return { direct, config: yamlFieldValue(block, direct.fields.get('config')) }
}

function dshSpec(config) {
  if (!isObject(config)) fail('INVALID_ENTRY', 'DSH MCP config must be an object')
  const transport = config.transport === 'streamable-http' ? 'http' : config.transport
  const input = { type: transport ?? (config.url ? 'http' : 'stdio') }
  for (const field of CORE_FIELDS) if (hasOwn(config, field)) input[field] = config[field]
  return normalizeSpec(input)
}

function yamlRenderMap(name, value, indent) {
  const pad = ' '.repeat(indent)
  const lines = []
  for (const [key, item] of Object.entries(value)) {
    if (isObject(item)) {
      lines.push(`${pad}${key}:`, ...yamlRenderMap(key, item, indent + 2))
    } else if (Array.isArray(item)) {
      lines.push(`${pad}${key}:`)
      for (const arg of item) lines.push(`${pad}  - ${JSON.stringify(arg)}`)
    } else lines.push(`${pad}${key}: ${JSON.stringify(item)}`)
  }
  return lines
}

function applyLineEdits(text, edits) {
  for (const edit of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, edit.start) + edit.text + text.slice(edit.end)
  return text
}

const dshAdapter = {
  path: 'cordis.patch.yml',
  read(fileText) {
    const { blocks } = dshPluginBlocks(fileText)
    const entries = []
    const seen = new Set()
    for (const block of blocks) {
      const { direct, config } = dshConfig(block)
      if (!DSH_PLUGINS.has(yamlFieldValue(block, direct.fields.get('name'))) || !isObject(config)) continue
      const id = config.serverName
      if (!nonEmpty(id)) continue
      if (seen.has(id)) fail('CONFLICT', `duplicate DSH MCP id '${id}'`)
      seen.add(id)
      if (block.lines.some((line) => YAML_TAG.test(line.content))) continue
      try {
        const spec = dshSpec(config)
        spec.enabled = yamlFieldValue(block, direct.fields.get('disabled')) !== true
        entries.push({ id, spec, enabled: spec.enabled })
      } catch (error) {
        if (error?.code === 'UNSAFE_YAML') throw error
      }
    }
    return entries
  },
  write(existingText, entry, context) {
    const text = String(existingText ?? '').replace(/^\uFEFF/, '')
    const id = entry.id
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id ?? '')) fail('INVALID_ID', 'DSH MCP id must be 1-32 letters, digits, - or _')
    const spec = normalizeSpec(entry.spec)
    if (spec.type === 'sse') fail('UNSUPPORTED_TRANSPORT', 'DSH MCP supports stdio and Streamable HTTP, not SSE')
    const { root, blocks } = dshPluginBlocks(text)
    if (root.lines.some((line) => line.content === '---' || line.content === '...')) fail('UNSAFE_YAML', 'multi-document DSH profiles cannot be edited safely')
    const matches = blocks.filter((block) => {
      const { direct, config } = dshConfig(block)
      return DSH_PLUGINS.has(yamlFieldValue(block, direct.fields.get('name'))) && isObject(config) && config.serverName === id
    })
    if (matches.length > 1) fail('CONFLICT', `duplicate DSH MCP id '${id}'`)
    const block = matches[0]
    if (block) {
      const { direct, config } = dshConfig(block)
      const previous = dshSpec(config)
      previous.enabled = yamlFieldValue(block, direct.fields.get('disabled')) !== true
      const sameConnection = same(connectionOf(previous), connectionOf(spec))
      if (sameConnection && previous.enabled === spec.enabled) return existingText
      if (!sameConnection && context?.overwrite !== true) fail('CONFLICT', `MCP id '${id}' already exists with a different definition`)
      if (block.lines.some((line) => /(?:^|\s)!!js\b|(?:^|\s)[&*][A-Za-z_]/.test(line.content))) fail('UNSAFE_YAML', 'cannot safely edit a DSH MCP entry containing YAML tags, anchors, or aliases')
      const edits = []
      const disabled = direct.fields.get('disabled')
      if (spec.enabled) {
        if (disabled) edits.push({ start: disabled.line.start, end: disabled.end, text: '' })
      } else if (disabled) {
        edits.push({ start: disabled.line.start, end: disabled.line.end, text: `${' '.repeat(disabled.indent)}disabled: true\n` })
      } else {
        edits.push({ start: block.end, end: block.end, text: `${' '.repeat(direct.indent)}disabled: true\n` })
      }
      if (!sameConnection) {
        const field = direct.fields.get('config')
        if (!field) {
          edits.push({ start: block.end, end: block.end, text: `${' '.repeat(direct.indent)}config:\n${yamlRenderMap('config', { serverName: id, transport: spec.type === 'http' ? 'streamable-http' : 'stdio', ...Object.fromEntries(CORE_FIELDS.filter((key) => hasOwn(spec, key)).map((key) => [key, spec[key]])) }, direct.indent + 2).join('\n')}\n` })
        } else {
          if (field.raw.trim()) fail('UNSAFE_YAML', 'cannot safely edit a flow-style DSH MCP config')
          const child = block.lines.filter((line) => line.start >= field.line.end && line.start < field.end && line.content && !line.content.startsWith('#'))
          if (!child.length) fail('UNSAFE_YAML', 'invalid DSH MCP config block')
          const childIndent = child[0].indent
          const childBlock = { lines: child, end: field.end }
          const configFields = yamlDirectFields(childBlock).fields
          for (const key of ['serverName', 'transport', ...CORE_FIELDS]) {
            const old = configFields.get(key)
            if (old) edits.push({ start: old.line.start, end: old.end, text: '' })
          }
          const native = { serverName: id, transport: spec.type === 'http' ? 'streamable-http' : 'stdio', ...Object.fromEntries(CORE_FIELDS.filter((key) => hasOwn(spec, key)).map((key) => [key, spec[key]])) }
          edits.push({ start: field.end, end: field.end, text: yamlRenderMap('config', native, childIndent).join('\n') + '\n' })
        }
      }
      return applyLineEdits(text, edits)
    }
    const pluginId = `mcp-${id}`
    if (blocks.some((candidate) => yamlFieldValue(candidate, yamlDirectFields(candidate).fields.get('id')) === pluginId)) fail('CONFLICT', `DSH plugin id '${pluginId}' is already in use`)
    const native = { serverName: id, transport: spec.type === 'http' ? 'streamable-http' : 'stdio', ...Object.fromEntries(CORE_FIELDS.filter((key) => hasOwn(spec, key)).map((key) => [key, spec[key]])) }
    // A converted profile keeps its own shape: appending a retired row there
    // would create one the Connectors UI never lists.
    const pluginName = blocks.some((candidate) => yamlFieldValue(candidate, yamlDirectFields(candidate).fields.get('name')) === DSH_MANAGER_PLUGIN)
      ? DSH_MANAGER_PLUGIN
      : DSH_PLUGIN
    const rendered = `- insert:\n    - id: ${pluginId}\n      name: ${JSON.stringify(pluginName)}\n      config:\n${yamlRenderMap('config', native, 8).join('\n')}\n${spec.enabled ? '' : '      disabled: true\n'}`
    if (root.emptyFlow) {
      const line = root.lines.find((item) => item.start === root.emptyFlow.start)
      const bracketIdx = text.indexOf('[]', line.start)
      const replaceStart = bracketIdx >= 0 ? bracketIdx : line.start
      return text.slice(0, replaceStart) + rendered + text.slice(replaceStart + 2)
    }
    return text + (text && !text.endsWith('\n') ? '\n' : '') + rendered + '\n'
  },
}

// ── Native JSON shapes ───────────────────────────────────────────────────────

const withEnabled = (spec) => ({ ...standardNative(spec), enabled: spec.enabled })
const claudeAdapter = jsonAdapter(['mcpServers'])
const zcodeAdapter = jsonAdapter(['mcp', 'servers'], decodeStandard, withEnabled)
const minimaxAdapter = jsonAdapter(['mcpServers'], decodeStandard, withEnabled)
const qoderAdapter = jsonAdapter(['mcpServers'], decodeStandard, (spec) => ({ ...standardNative(spec), disabled: !spec.enabled }))
const agyAdapter = jsonAdapter(
  ['mcpServers'],
  (native) => {
    if (!isObject(native)) fail('INVALID_ENTRY', 'MCP entry must be an object')
    const input = { type: native.type === 'streamable-http' ? 'http' : native.type ?? (native.url ?? native.serverUrl ? 'http' : 'stdio') }
    for (const field of CORE_FIELDS) if (hasOwn(native, field)) input[field] = native[field]
    if (!hasOwn(input, 'url') && hasOwn(native, 'serverUrl')) input.url = native.serverUrl
    if (hasOwn(native, 'disabled')) input.enabled = native.disabled !== true
    return normalizeSpec(input)
  },
  (spec) => {
    if (spec.type === 'sse') fail('UNSUPPORTED_TRANSPORT', 'Antigravity MCP does not support SSE')
    const native = {}
    for (const field of CORE_FIELDS) if (hasOwn(spec, field)) native[field] = spec[field]
    native.disabled = !spec.enabled
    return native
  },
)
const opencodeAdapter = jsonAdapter(
  ['mcp'],
  (native) => {
    if (!isObject(native)) fail('INVALID_ENTRY', 'MCP entry must be an object')
    const input = { type: native.type === 'remote' ? 'http' : native.type === 'local' ? 'stdio' : native.type }
    if (input.type === 'stdio' && Array.isArray(native.command)) {
      input.command = native.command[0]
      if (native.command.length > 1) input.args = native.command.slice(1)
      for (const field of CORE_FIELDS) {
        if (field !== 'command' && field !== 'args' && hasOwn(native, field)) input[field] = native[field]
      }
    } else for (const field of CORE_FIELDS) if (hasOwn(native, field)) input[field] = native[field]
    if (hasOwn(native, 'environment')) input.env = native.environment
    if (hasOwn(native, 'enabled')) input.enabled = native.enabled
    return normalizeSpec(input)
  },
  (spec) => {
    if (spec.type === 'sse') fail('UNSUPPORTED_TRANSPORT', 'OpenCode remote MCP uses HTTP, not SSE')
    if (spec.type === 'stdio') {
      if (hasOwn(spec, 'cwd')) fail('UNSUPPORTED_FIELD', 'OpenCode local MCP has no cwd field')
      const native = { type: 'local', command: [spec.command, ...(spec.args ?? [])], enabled: spec.enabled }
      if (hasOwn(spec, 'env')) native.environment = spec.env
      return native
    }
    const native = { type: 'remote', url: spec.url, enabled: spec.enabled }
    if (hasOwn(spec, 'headers')) native.headers = spec.headers
    return native
  },
)

// Claude has no native disable flag: disabling means removing only that entry.
const claudeWithState = {
  ...claudeAdapter,
  write(existingText, entry, context) {
    if (normalizeSpec(entry.spec).enabled !== false) return claudeAdapter.write(existingText, entry, context)
    const rawSource = String(existingText ?? '')
    const bom = rawSource.startsWith('\uFEFF') ? '\uFEFF' : ''
    const text = bom ? rawSource.slice(1) : rawSource
    const root = parseJsonc(text)
    if (!root.properties) fail('INVALID_JSONC', 'configuration root must be an object')
    return bom + jsonRemoveProperty(text, root, ['mcpServers'], entry.id)
  },
}

export const ADAPTERS = { dsh: dshAdapter, codex: codexAdapter, claude: claudeWithState, zcode: zcodeAdapter, qoder: qoderAdapter, minimax: minimaxAdapter, agy: agyAdapter, opencode: opencodeAdapter }
export { normalizeSpec }

export function adapterFor(target) {
  if (!TARGETS.includes(target)) fail('UNKNOWN_TARGET', `unknown MCP target '${target}'`)
  return ADAPTERS[target]
}

export function readTarget(target, fileText, context = {}) {
  return adapterFor(target).read(fileText, context)
}

export function writeTarget(target, existingText, entry, context = {}) {
  const input = hasOwn(entry, 'enabled') ? { ...entry, spec: { ...entry.spec, enabled: entry.enabled } } : entry
  const text = adapterFor(target).write(existingText, input, context)
  return { target, text, changed: text !== existingText }
}

export function syncTarget(target, { existingText = '', id, spec, enabled, overwrite = false } = {}, context = {}) {
  try {
    return writeTarget(target, existingText, { id, spec, ...(enabled === undefined ? {} : { enabled }) }, { ...context, overwrite })
  } catch (error) {
    if (error?.code !== 'CONFLICT') throw error
    return { target, text: existingText, changed: false, conflict: { code: error.code, message: error.message } }
  }
}
