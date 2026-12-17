// Pure MCP adapter checks. No filesystem, network, real credentials, or agent IO.
//
//   node scripts/test-mcp.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { ADAPTERS, TARGETS, adapterFor, describeTargets, normalizeSpec, readTarget, syncTarget, writeTarget } from '../lib/mcp/adapters.mjs'
import { acpServerFor, codexServerFor, injectTargets, targetOfAgent } from '../lib/mcp/inject.mjs'
import { detectDshProfileDir, readMcpSnapshot, specForKey } from '../lib/mcp/manager.mjs'

let checks = 0
const check = (label, fn) => {
  try {
    fn()
    checks++
  } catch (error) {
    console.error(`FAIL ${label}`)
    throw error
  }
}
const rejects = (label, code, fn, secret) => check(label, () => {
  assert.throws(fn, (error) => {
    assert.equal(error.code, code)
    if (secret) assert.ok(!error.message.includes(secret), 'error text must not contain a secret')
    return true
  })
})
const stdio = { type: 'stdio', command: 'node', args: ['server.js', '--flag'], env: { MODE: 'test' }, cwd: '/work', enabled: true }
const http = { type: 'http', url: 'https://example.test/mcp', headers: { Authorization: 'Bearer fixture-only' }, enabled: true }
const context = { home: '/home/test', env: {} }

check('all requested targets are registered', () => assert.deepEqual(TARGETS, ['dsh', 'codex', 'claude', 'zcode', 'qoder', 'minimax', 'agy', 'opencode']))
check('unknown targets fail explicitly', () => assert.throws(() => adapterFor('nope'), { code: 'UNKNOWN_TARGET' }))
check('path resolution honors agent environment without IO', () => {
  const paths = describeTargets({ home: 'C:\\Users\\test', env: { DSH_HOME: 'D:\\dsh', DSH_PROFILE: 'acp', CODEX_HOME: 'D:\\codex', XDG_CONFIG_HOME: 'D:\\cfg', MINIMAX_DATA_DIR: 'D:\\mini', QODER_EDITION: 'cn', QODERCN_CONFIG_DIR: 'D:\\qoder' } })
  assert.match(paths.dsh.path, /dsh[\\/]profiles[\\/]acp[\\/]cordis\.patch\.yml$/)
  assert.match(paths.codex.path, /codex[\\/]config\.toml$/)
  assert.match(paths.qoder.path, /qoder[\\/]settings\.json$/)
  assert.match(paths.minimax.path, /mini[\\/]mcp\.json$/)
  assert.match(paths.opencode.path, /cfg[\\/]opencode[\\/]opencode\.json$/)
  assert.match(describeTargets({ home: '/home/test', env: {} }).agy.path, /\.gemini[\\/]config[\\/]mcp_config\.json$/)
  assert.match(describeTargets({ home: '/home/test', DSH_HOME: '/dsh-direct', DSH_PROFILE: 'headless', env: {} }).dsh.path, /dsh-direct[\\/]profiles[\\/]headless[\\/]cordis\.patch\.yml$/)
  assert.match(describeTargets({ home: '/home/test', DSH_PROFILE: 'web', env: { DSH_PROFILE_DIR: join('/home/test', '.dsh', 'profiles', 'desktop') } }).dsh.path,
    /profiles[\\/]desktop[\\/]cordis\.patch\.yml$/, 'DSH_PROFILE_DIR wins over the old web default')
  assert.equal(Object.keys(paths).length, 8)
})

// The Host process does not inherit DSH_PROFILE from a user's shell, so the
// active profile is detected from env, argv (Desktop passes the profile
// directory) or cwd. This is what keeps DSH-sourced MCPs visible in Desktop.
{
  const home = mkdtempSync(join(tmpdir(), 'demiurge-dsh-profile-'))
  const profileDir = join(home, '.dsh', 'profiles', 'desktop')
  mkdirSync(profileDir, { recursive: true })
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '- insert:\n    - id: mcp-fixture\n      name: "@deepseek-ai/dsh-mcp-client"\n      config:\n        serverName: dsh-only-mcp\n        transport: http\n        url: "https://example.test/mcp"\n')
  try {
    check('active DSH profile is detected from a Desktop argv profile path without env',
      () => assert.equal(detectDshProfileDir({ env: {}, argv: ['electron', 'host.js', 'E:/install/dsh', profileDir, '--flag'], cwd: home, home }), resolve(profileDir)))
    check('DSH_PROFILE and --profile flags resolve to an existing profile directory',
      () => {
        assert.equal(detectDshProfileDir({ env: { DSH_PROFILE: 'desktop', DSH_HOME: join(home, '.dsh') }, argv: ['node', 'host.js'], cwd: home, home }), resolve(profileDir))
        assert.equal(detectDshProfileDir({ env: { DSH_HOME: join(home, '.dsh') }, argv: ['node', 'host.js', '--profile', 'desktop'], cwd: home, home }), resolve(profileDir))
      })
    check('a profile path passed to the Desktop host beats a stale shell DSH_PROFILE',
      () => assert.equal(detectDshProfileDir({
        env: { DSH_PROFILE: 'web', DSH_HOME: join(home, '.dsh') },
        argv: ['electron', 'host.js', profileDir],
        cwd: home,
        home,
      }), resolve(profileDir)))
    check('no profile markers yields no guess instead of a wrong default',
      () => assert.equal(detectDshProfileDir({ env: {}, argv: ['node', 'host.js', '--web'], cwd: home, home }), null))
    const snapshot = readMcpSnapshot({ agents: [], dshProfileDir: profileDir })
    const server = snapshot.servers.find((entry) => entry.id === 'dsh-only-mcp')
    check('an explicit DSH profile directory exposes DSH-sourced MCP variants',
      () => assert.ok(server?.sources?.some((source) => source.target === 'dsh' && source.enabled === true)))
    const variant = specForKey(snapshot, server.key)
    check('the raw spec is resolvable from a public variant key without crossing to the client',
      () => {
        assert.equal(variant?.spec?.type, 'http')
        assert.equal(variant?.spec?.url, 'https://example.test/mcp')
        assert.equal(variant?.id, 'dsh-only-mcp')
      })
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}

check('spec validation rejects missing transport fields', () => {
  assert.throws(() => normalizeSpec({ type: 'stdio' }), { code: 'INVALID_SPEC' })
  assert.throws(() => normalizeSpec({ type: 'http' }), { code: 'INVALID_SPEC' })
  assert.throws(() => normalizeSpec({ type: 'ws', url: 'https://example.test' }), { code: 'INVALID_SPEC' })
})

for (const target of ['claude', 'zcode', 'qoder', 'minimax']) {
  check(`${target} round-trips stdio and preserves unrelated JSON fields`, () => {
    const first = writeTarget(target, '', { id: 'local', spec: stdio }, context).text
    const parsed = readTarget(target, first, context)
    assert.deepEqual(parsed, [{ id: 'local', spec: stdio, enabled: true }])
    const withOther = first.replace('{', '{\n  "theme": "dark",')
    const second = writeTarget(target, withOther, { id: 'remote', spec: http }, context).text
    const root = JSON.parse(second)
    assert.equal(root.theme, 'dark')
    assert.equal(root.mcpServers ? root.mcpServers.local.command : root.mcp.servers.local.command, 'node')
    assert.equal(readTarget(target, second, context).length, 2)
  })
  check(`${target} round-trips HTTP and native enable state`, () => {
    const first = writeTarget(target, '{}', { id: 'remote', spec: http }, context).text
    assert.deepEqual(readTarget(target, first, context)[0].spec, http)
    const disabled = writeTarget(target, first, { id: 'remote', spec: { ...http, enabled: false } }, context).text
    if (target === 'claude') {
      assert.deepEqual(readTarget(target, disabled, context), [])
      return
    }
    const [entry] = readTarget(target, disabled, context)
    assert.equal(entry.enabled, false)
    assert.equal(entry.spec.enabled, false)
    const servers = target === 'zcode' ? JSON.parse(disabled).mcp.servers : JSON.parse(disabled).mcpServers
    if (target === 'qoder') assert.equal(servers.remote.disabled, true)
    else assert.equal(servers.remote.enabled, false)
  })
  check(`${target} same-name conflict preserves the original text`, () => {
    const original = writeTarget(target, '{}', { id: 'same', spec: stdio }, context).text
    rejects(`${target} conflict`, 'CONFLICT', () => writeTarget(target, original, { id: 'same', spec: http }, context))
    const updated = writeTarget(target, original, { id: 'same', spec: http }, { ...context, overwrite: true }).text
    assert.equal(readTarget(target, updated, context)[0].spec.type, 'http')
  })
}

check('JSONC comments and trailing commas survive a targeted write', () => {
  const original = '{\n  // user comment\n  "mcpServers": {"other": {"type": "stdio", "command": "keep"},},\n  "feature": true,\n}'
  const next = writeTarget('qoder', original, { id: 'new', spec: stdio }, context).text
  assert.ok(next.includes('// user comment'))
  assert.ok(next.includes('"feature": true'))
  assert.equal(readTarget('qoder', next, context).length, 2)
  const commented = '{"mcpServers":{"old":{"type":"stdio","command":"keep"} /* before comma */, /* trailing */}}'
  const inserted = writeTarget('qoder', commented, { id: 'new', spec: stdio }, context).text
  assert.equal(readTarget('qoder', inserted, context).length, 2)
  assert.throws(() => writeTarget('qoder', '{broken', { id: 'new', spec: stdio }, context), { code: 'INVALID_JSONC' })
})

check('Codex writes native MCP tables and preserves unrelated TOML bytes', () => {
  const original = '# keep this comment\nmodel = "example"\n\n[mcp_servers.other]\ncommand = "keep"\nenabled = false\n'
  const next = writeTarget('codex', original, { id: 'local', spec: stdio }, context).text
  assert.ok(next.startsWith(original))
  assert.ok(next.includes('[mcp_servers.local]'))
  assert.ok(!next.includes('type = "stdio"'))
  const entries = readTarget('codex', next, context)
  assert.deepEqual(entries.find((entry) => entry.id === 'local').spec, stdio)
  assert.equal(entries.find((entry) => entry.id === 'other').enabled, false)
  const remote = writeTarget('codex', next, { id: 'remote', spec: http }, context).text
  assert.ok(remote.includes('[mcp_servers.remote]'))
  assert.ok(remote.includes('[mcp_servers.remote.http_headers]'))
  assert.deepEqual(readTarget('codex', remote, context).find((entry) => entry.id === 'remote').spec, http)
})

check('Codex reads nested env tables and rejects conflicts without overwrite', () => {
  const original = '[mcp_servers.local]\ncommand = "node"\nenabled = false\n\n[mcp_servers.local.env]\nMODE = "test"\n'
  const [entry] = readTarget('codex', original, context)
  assert.equal(entry.spec.env.MODE, 'test')
  assert.equal(entry.enabled, false)
  rejects('codex conflict', 'CONFLICT', () => writeTarget('codex', original, { id: 'local', spec: stdio }, context))
  const changed = writeTarget('codex', original, { id: 'local', spec: { type: 'stdio', command: 'node', env: { MODE: 'test' }, enabled: false } }, context).text
  assert.equal(readTarget('codex', changed, context)[0].enabled, false)
})

check('Codex rejects unsupported SSE and malformed input safely', () => {
  rejects('codex SSE', 'UNSUPPORTED_TRANSPORT', () => writeTarget('codex', '', { id: 's', spec: { type: 'sse', url: 'https://example.test' } }, context))
  rejects('codex malformed', 'INVALID_TOML', () => writeTarget('codex', '[mcp_servers.bad\ncommand = "x"', { id: 's', spec: stdio }, context))
})

check('Codex detects inline same-name entries and refuses unsafe conversion', () => {
  const original = '[mcp_servers]\ninline = { command = "node" }\n'
  assert.equal(readTarget('codex', original, context)[0].id, 'inline')
  rejects('codex inline conflict', 'CONFLICT', () => writeTarget('codex', original, { id: 'inline', spec: http }, context))
  rejects('codex inline conversion', 'UNSUPPORTED_TOML', () => writeTarget('codex', original, { id: 'inline', spec: http }, { ...context, overwrite: true }))
  rejects('codex root assignment', 'UNSUPPORTED_TOML', () => writeTarget('codex', 'mcp_servers = { inline = { command = "node" } }', { id: 'new', spec: stdio }, context))
})

check('OpenCode uses local/remote native shapes and preserves root MCP fields', () => {
  const { cwd, ...local } = stdio
  const original = '{"mcp":{"timeout":5000,"other":{"type":"local","command":["keep"]}},"theme":"dark"}'
  const first = writeTarget('opencode', original, { id: 'local', spec: local }, context).text
  const root = JSON.parse(first)
  assert.equal(root.theme, 'dark')
  assert.equal(root.mcp.timeout, 5000)
  assert.deepEqual(root.mcp.local.command, ['node', 'server.js', '--flag'])
  assert.deepEqual(root.mcp.local.environment, { MODE: 'test' })
  assert.deepEqual(readTarget('opencode', first, context).find((entry) => entry.id === 'local').spec, local)
  const remote = writeTarget('opencode', first, { id: 'remote', spec: { ...http, enabled: false } }, context).text
  assert.equal(JSON.parse(remote).mcp.remote.type, 'remote')
  assert.equal(JSON.parse(remote).mcp.remote.enabled, false)
  assert.deepEqual(readTarget('opencode', remote, context).find((entry) => entry.id === 'remote').spec, { ...http, enabled: false })
})

check('Antigravity uses disabled and legacy serverUrl on read', () => {
  const original = '{"mcpServers":{"legacy":{"serverUrl":"https://example.test/mcp","disabled":true,"timeout":3000}}}'
  const [entry] = readTarget('agy', original, context)
  assert.deepEqual(entry.spec, { type: 'http', url: 'https://example.test/mcp', enabled: false })
  const next = writeTarget('agy', original, { id: 'local', spec: stdio }, context).text
  const root = JSON.parse(next)
  assert.equal(root.mcpServers.local.disabled, false)
  assert.equal(root.mcpServers.legacy.timeout, 3000)
  rejects('agy SSE', 'UNSUPPORTED_TRANSPORT', () => writeTarget('agy', '{}', { id: 's', spec: { type: 'sse', url: 'https://example.test' } }, context))
})

const dshOriginal = `# profile comment\n- insert:\n    - id: mcp-native-js\n      name: "some-plugin"\n      config:\n        script: !!js |\n          export default () => ({})\n    - id: native-mcp\n      name: "@deepseek-ai/dsh-mcp-client"\n      config:\n        serverName: existing\n        transport: stdio\n        command: old\n        timeout: 1234\n- id: after\n  name: "after-plugin"\n  config:\n    keep: true\n`

check('DSH reads insert blocks and native disabled state', () => {
  const original = dshOriginal.replace('      config:\n        serverName: existing', '      disabled: true\n      config:\n        serverName: existing')
  const [entry] = readTarget('dsh', original, context)
  assert.equal(entry.id, 'existing')
  assert.equal(entry.spec.command, 'old')
  assert.equal(entry.enabled, false)
})

check('DSH appends a new block and preserves every unrelated byte including !!js', () => {
  const next = writeTarget('dsh', dshOriginal, { id: 'new', spec: http }, context).text
  assert.ok(next.startsWith(dshOriginal))
  assert.ok(next.includes('name: "@deepseek-ai/dsh-mcp-client"'))
  assert.ok(next.includes('transport: "streamable-http"'))
  assert.ok(next.includes('serverName: "new"'))
  assert.equal(readTarget('dsh', next, context).find((entry) => entry.id === 'new').spec.type, 'http')
})

check('DSH same-name conflict does not overwrite; explicit overwrite keeps extension fields', () => {
  rejects('dsh conflict', 'CONFLICT', () => writeTarget('dsh', dshOriginal, { id: 'existing', spec: http }, context))
  const next = writeTarget('dsh', dshOriginal, { id: 'existing', spec: http }, { ...context, overwrite: true }).text
  assert.ok(next.includes('timeout: 1234'))
  assert.ok(next.includes('script: !!js |'))
  assert.ok(!next.includes('command: old'))
  assert.equal(readTarget('dsh', next, context).find((entry) => entry.id === 'existing').spec.type, 'http')
})

check('DSH enable toggle changes only disabled and keeps connection text', () => {
  const disabled = writeTarget('dsh', dshOriginal, { id: 'existing', spec: { type: 'stdio', command: 'old', enabled: false } }, context).text
  assert.ok(disabled.includes('disabled: true'))
  assert.ok(disabled.includes('command: old'))
  const enabled = writeTarget('dsh', disabled, { id: 'existing', spec: { type: 'stdio', command: 'old', enabled: true } }, context).text
  assert.ok(!enabled.includes('disabled: true'))
  assert.equal(readTarget('dsh', enabled, context)[0].enabled, true)
})

check('DSH refuses unsafe target YAML and duplicate plugin ids', () => {
  const unsafe = '- insert:\n    - id: x\n      name: "@deepseek-ai/dsh-mcp-client"\n      config:\n        serverName: x\n        transport: stdio\n        command: &cmd "node"\n'
  rejects('dsh unsafe target', 'UNSAFE_YAML', () => writeTarget('dsh', unsafe, { id: 'x', spec: http }, { ...context, overwrite: true }))
  rejects('dsh duplicate id', 'CONFLICT', () => writeTarget('dsh', dshOriginal, { id: 'native-js', spec: stdio }, context))
  assert.throws(() => writeTarget('dsh', 'not: a sequence', { id: 'x', spec: stdio }, context), { code: 'UNSAFE_YAML' })
})

check('DSH handles native empty flow profiles and rejects SSE', () => {
  const next = writeTarget('dsh', '# native\n[]\n', { id: 'x', spec: stdio }, context).text
  assert.ok(next.includes('# native'))
  assert.equal(readTarget('dsh', next, context)[0].id, 'x')
  rejects('dsh SSE', 'UNSUPPORTED_TRANSPORT', () => writeTarget('dsh', '', { id: 'x', spec: { type: 'sse', url: 'https://example.test' } }, context))
})

check('Claude disables by removing only the selected entry', () => {
  const first = writeTarget('claude', '{"theme":"dark","mcpServers":{"keep":{"type":"stdio","command":"keep"}}}', { id: 'drop', spec: stdio }, context).text
  const disabled = writeTarget('claude', first, { id: 'drop', spec: { ...stdio, enabled: false } }, context).text
  const root = JSON.parse(disabled)
  assert.equal(root.theme, 'dark')
  assert.equal(root.mcpServers.keep.command, 'keep')
  assert.ok(!('drop' in root.mcpServers))
})

check('validation errors do not leak secret values', () => {
  const secret = 'fixture-secret-value'
  rejects('invalid spec secret', 'INVALID_SPEC', () => writeTarget('claude', '{}', { id: 'x', spec: { type: 'stdio', command: 'node', env: { TOKEN: secret }, args: [42] } }, context), secret)
})

check('syncTarget is the convenience API and is idempotent', () => {
  const first = syncTarget('claude', { existingText: '{}', id: 'x', spec: stdio }, context)
  assert.equal(first.changed, true)
  const second = syncTarget('claude', { existingText: first.text, id: 'x', spec: stdio }, context)
  assert.equal(second.changed, false)
  assert.equal(second.text, first.text)
  assert.equal(ADAPTERS.claude, adapterFor('claude'))
})

check('syncTarget accepts top-level enabled and returns conflicts without writing', () => {
  const first = syncTarget('minimax', { existingText: '{}', id: 'x', spec: stdio, enabled: false }, context)
  assert.equal(readTarget('minimax', first.text, context)[0].enabled, false)
  const conflict = syncTarget('minimax', { existingText: first.text, id: 'x', spec: http }, context)
  assert.equal(conflict.changed, false)
  assert.equal(conflict.text, first.text)
  assert.equal(conflict.conflict.code, 'CONFLICT')
  assert.throws(() => syncTarget('minimax', { existingText: '{broken', id: 'x', spec: stdio }, context), { code: 'INVALID_JSONC' })
})

check('an agent maps to the target it belongs to', () => {
  assert.equal(targetOfAgent({ id: 'minimax-code', command: 'mcode' }), 'minimax')
  assert.equal(targetOfAgent({ id: 'qoder-cn', command: 'qoderclicn' }), 'qoder-cn')
  assert.equal(targetOfAgent({ id: 'agy', command: 'C:/Users/me/AppData/Local/agy/bin/agy.exe' }), 'agy')
  assert.equal(targetOfAgent({ id: 'zcode', command: 'zcode' }), 'zcode')
  assert.equal(targetOfAgent({ id: 'claude-code', command: 'claude' }), 'claude')
  assert.equal(targetOfAgent({ id: 'opencode', command: 'opencode' }), 'opencode')
  assert.equal(targetOfAgent({ id: 'qoder', command: 'qoder' }), 'qoder')
  assert.equal(targetOfAgent({ id: 'other', command: 'some-cli' }), null)
})

check('only targets this configuration starts can be injected into', () => {
  const targets = injectTargets({
    codexEnabled: true,
    agents: [
      { id: 'minimax-code', command: 'mcode', enabled: true },
      { id: 'agy', command: 'agy.exe', enabled: false },
      { id: 'zcode', command: 'zcode' },
    ],
  })
  assert.equal(targets.codex.applicable, true)
  assert.equal(targets.minimax.applicable, true)
  assert.equal(targets.minimax.agentId, 'minimax-code')
  assert.equal(targets.zcode.applicable, true)
  assert.equal(targets.agy.applicable, false, 'a disabled agent is not started')
  assert.equal(targets.claude.applicable, false)
  assert.equal(targets.dsh, undefined, 'DSH is never an injection target')
  assert.equal(injectTargets({ codexEnabled: false, agents: [] }).codex.applicable, false)
})

check('ACP servers use the shape the protocol requires', () => {
  assert.deepEqual(acpServerFor('local', stdio, {}), {
    name: 'local', command: 'node', args: ['server.js', '--flag'], env: [{ name: 'MODE', value: 'test' }],
  })
  assert.deepEqual(acpServerFor('remote', http, { http: true }), {
    type: 'http', name: 'remote', url: 'https://example.test/mcp',
    headers: [{ name: 'Authorization', value: 'Bearer fixture-only' }],
  })
  assert.equal(acpServerFor('remote', http, {}), null, 'an agent without HTTP MCP gets no HTTP server')
  assert.equal(acpServerFor('remote', { type: 'sse', url: 'https://example.test/sse' }, { sse: true }).type, 'sse')
  assert.equal(acpServerFor('remote', { type: 'sse', url: 'https://example.test/sse' }, {}), null)
  assert.deepEqual(acpServerFor('bare', { type: 'stdio', command: 'node' }, {}).env, [])
})

check('Codex entries use its own keys and drop SSE', () => {
  assert.deepEqual(codexServerFor(stdio), {
    command: 'node', args: ['server.js', '--flag'], env: { MODE: 'test' }, cwd: '/work',
  })
  assert.deepEqual(codexServerFor(http), {
    url: 'https://example.test/mcp', http_headers: { Authorization: 'Bearer fixture-only' },
  })
  assert.equal(codexServerFor({ type: 'sse', url: 'https://example.test/sse' }), null)
})

const dshManager = `# migrated profile\n- insert:\n    - id: mcp-exa\n      name: "@deepseek-ai/dsh-mcp-manager/server"\n      config:\n        serverName: exa\n        transport: streamable-http\n        url: 'https://mcp.exa.ai/mcp'\n        toolCallTimeoutMs: 180000\n    - id: mcp-secret\n      name: "@deepseek-ai/dsh-mcp-manager/server"\n      config:\n        serverName: secret\n        transport: streamable-http\n        url: 'https://example.test/mcp'\n        headers:\n          x-api-key: !!js process.env.SECRET_KEY\n`

check('DSH reads migrated mcp-manager rows and leaves out values it cannot represent', () => {
  const entries = readTarget('dsh', dshManager, context)
  assert.deepEqual(entries.map((entry) => entry.id), ['exa'], 'a row carrying !!js is not a unified entry')
  assert.equal(entries[0].spec.type, 'http')
  assert.equal(entries[0].spec.url, 'https://mcp.exa.ai/mcp')
  assert.equal(entries[0].enabled, true)
})

check('DSH appends in the shape the profile already uses', () => {
  const next = writeTarget('dsh', dshManager, { id: 'new', spec: http }, context).text
  assert.ok(next.startsWith(dshManager), 'nothing before the appended row moves')
  assert.ok(next.includes('name: "@deepseek-ai/dsh-mcp-manager/server"'))
  assert.equal(readTarget('dsh', next, context).find((entry) => entry.id === 'new').spec.type, 'http')
})

check('DSH edits a migrated row and keeps its extension fields', () => {
  const next = writeTarget('dsh', dshManager, { id: 'exa', spec: { ...http, url: 'https://other.test/mcp' } }, { ...context, overwrite: true }).text
  assert.ok(next.includes('toolCallTimeoutMs: 180000'), 'unrelated fields survive')
  assert.equal(readTarget('dsh', next, context).find((entry) => entry.id === 'exa').spec.url, 'https://other.test/mcp')
})

console.log(`mcp: ${checks} checks passed`)
