// End-to-end test for the Unified MCP Hub gateway:
// - Legacy `mcp-inject.json` migration
// - Single shared upstream `stdio` process across HTTP (`/mcp/hub`), stdio bridge, and DSH dynamic `tools.register`
// - Per-target visibility isolation & Bearer auth guard
// - Tool-level disabling & namespacing (`<serverId>__<toolName>`)
// - Error credential redaction & clean teardown

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import readline from 'node:readline'
import { hubToolName, readHubState, updateHubServerConfig, upsertCustomHubServer } from '../lib/mcp/hub-store.mjs'
import { redactHubError } from '../lib/mcp/hub-client.mjs'
import { McpHubPool } from '../lib/mcp/hub-pool.mjs'
import { HubDshBridge } from '../lib/mcp/hub-dsh-bridge.mjs'
import { HUB_MCP_SERVER_NAME, WorkspaceGraphMcpServer } from '../lib/workspace-graph/mcp-server.mjs'

const tmpDir = mkdtempSync(join(tmpdir(), 'dsh-mcp-hub-test-'))
const legacyPath = join(tmpDir, 'mcp-inject.json')
const hubStatePath = join(tmpDir, 'mcp-hub.json')
const spawnCountFile = join(tmpDir, 'spawn-count.txt')
const mockServerScript = join(tmpDir, 'mock-stdio-mcp.mjs')

writeFileSync(mockServerScript, `
import { appendFileSync } from 'node:fs'
import readline from 'node:readline'
appendFileSync(${JSON.stringify(spawnCountFile)}, '1\\n')
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const msg = JSON.parse(line)
  if (!Object.prototype.hasOwnProperty.call(msg, 'id')) return
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'mock', version: '1.0.0' } },
    }) + '\\n')
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        tools: [
          { name: 'echo', description: 'Echo text', inputSchema: { type: 'object', properties: { text: { type: 'string' } } } },
          { name: 'secret_op', description: 'Should be toggleable', inputSchema: { type: 'object', properties: {} } },
        ],
      },
    }) + '\\n')
  } else if (msg.method === 'tools/call') {
    if (msg.params?.name === 'echo') {
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: msg.id,
        result: { content: [{ type: 'text', text: 'ECHO:' + (msg.params?.arguments?.text ?? '') }] },
      }) + '\\n')
    } else {
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: msg.id,
        result: { isError: true, content: [{ type: 'text', text: 'denied' }] },
      }) + '\\n')
    }
  }
})
`)

// 1. Legacy migration
writeFileSync(legacyPath, JSON.stringify({
  version: 1,
  targets: { codex: ['legacy_srv:deadbeef'], claude: ['legacy_srv:deadbeef'] },
}))
const migrated = readHubState(hubStatePath, legacyPath)
assert.deepEqual(migrated.servers['legacy_srv:deadbeef']?.targets, ['claude', 'codex'])
assert.ok(existsSync(legacyPath), 'legacy file must be preserved as backup')

// 2. Secret redaction
const redacted = redactHubError('failed with token=supersecret123456 on api', { env: { API_TOKEN: 'supersecret123456' } })
assert.ok(!redacted.includes('supersecret123456'))
assert.ok(redacted.includes('***'))

// 3. Register one custom stdio MCP shared to `dsh` and `codex` (NOT `claude`)
const { key } = upsertCustomHubServer(hubStatePath, {
  id: 'demo',
  spec: { type: 'stdio', command: process.execPath, args: [mockServerScript], env: { DEMO_KEY: 'mysecretkey99' } },
  targets: ['dsh', 'codex', 'qoder'],
}, legacyPath)
assert.equal(hubToolName('demo', 'echo'), 'demo__echo')

const pool = new McpHubPool({
  getConfig: () => ({ agents: [], codexEnabled: false }),
  statePath: hubStatePath,
  legacyInjectPath: legacyPath,
})

const registeredTools = new Map()
const mockCtx = {
  tools: {
    register: (def) => {
      registeredTools.set(def.name, def)
      return () => { registeredTools.delete(def.name) }
    },
  },
}
const dshBridge = new HubDshBridge({ ctx: mockCtx, hubPool: pool })
dshBridge.attach()

const mcp = new WorkspaceGraphMcpServer({ specs: [], hubPool: pool })

const rpcPost = (target, token, body) => fetch(mcp.hubUrl, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(target ? { 'x-dsh-target': target } : {}),
  },
  body: JSON.stringify(body),
})

try {
  await mcp.start()
  assert.match(mcp.hubUrl, /^http:\/\/127\.0\.0\.1:\d+\/mcp\/hub$/)

  // 4. Auth guard rejects missing/wrong token
  const unauth = await rpcPost('codex', '', { jsonrpc: '2.0', id: 1, method: 'ping' })
  assert.equal(unauth.status, 401)

  // 5. Codex HTTP lists and calls `demo__echo`
  const initJson = await (await rpcPost('codex', mcp.token, {
    jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } },
  })).json()
  assert.equal(initJson.result.serverInfo.name, HUB_MCP_SERVER_NAME)

  const codexList = await (await rpcPost('codex', mcp.token, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()
  assert.deepEqual(codexList.result.tools.map((t) => t.name), ['demo__echo', 'demo__secret_op'])

  const codexCall = await (await rpcPost('codex', mcp.token, {
    jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'demo__echo', arguments: { text: 'from-codex' } },
  })).json()
  assert.equal(codexCall.result.content[0].text, 'ECHO:from-codex')

  // 6. Unshared target (`claude`) sees ZERO tools and cannot call
  const claudeList = await (await rpcPost('claude', mcp.token, { jsonrpc: '2.0', id: 4, method: 'tools/list' })).json()
  assert.deepEqual(claudeList.result.tools, [])
  const claudeCall = await (await rpcPost('claude', mcp.token, {
    jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'demo__echo', arguments: { text: 'hack' } },
  })).json()
  assert.equal(claudeCall.result.isError, true)

  // 7. DSH dynamic bridge registers and invokes without config file edits
  await dshBridge.sync({ connectMissing: false })
  assert.ok(registeredTools.has('demo__echo'))
  const dshRes = await registeredTools.get('demo__echo').execute({ text: 'from-dsh' })
  assert.equal(dshRes, 'ECHO:from-dsh')

  // 8. Stdio bridge forwards DSH_WS_MCP_TARGET (`qoder`) cleanly
  const acpEntry = mcp.acpHubEntry('qoder', 'sess-1', { http: false })
  const envObj = Object.fromEntries(acpEntry.env.map((e) => [e.name, e.value]))
  const bridgeProc = spawn(acpEntry.command, acpEntry.args, { env: { ...process.env, ...envObj }, stdio: ['pipe', 'pipe', 'pipe'] })
  const bridgeReply = await new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: bridgeProc.stdout })
    rl.once('line', (line) => { rl.close(); resolve(JSON.parse(line)) })
    bridgeProc.once('error', reject)
    bridgeProc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'demo__echo', arguments: { text: 'from-acp' } } })}\n`)
  })
  bridgeProc.stdin.end()
  assert.equal(bridgeReply.result.content[0].text, 'ECHO:from-acp')

  // 9. Verify SINGLE upstream stdio process was spawned for ALL 3 consumers!
  const spawnCount = readFileSync(spawnCountFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).length
  assert.equal(spawnCount, 1, `expected exactly 1 upstream spawn, got ${spawnCount}`)

  // 10. Tool-level disabling immediately removes tool from DSH & HTTP
  updateHubServerConfig(hubStatePath, { key, patch: { disabledTools: ['secret_op'] } }, legacyPath)
  await dshBridge.sync({ connectMissing: false })
  assert.ok(!registeredTools.has('demo__secret_op'))
  const filteredList = await (await rpcPost('codex', mcp.token, { jsonrpc: '2.0', id: 10, method: 'tools/list' })).json()
  assert.deepEqual(filteredList.result.tools.map((t) => t.name), ['demo__echo'])

  // 11. Hiding excludes server from targets and connectAll skips hidden servers
  await pool.disconnect(key)
  updateHubServerConfig(hubStatePath, { key, patch: { hidden: true } }, legacyPath)
  await dshBridge.sync({ connectMissing: false })
  assert.ok(!registeredTools.has('demo__echo'))
  const hiddenList = await (await rpcPost('codex', mcp.token, { jsonrpc: '2.0', id: 11, method: 'tools/list' })).json()
  assert.deepEqual(hiddenList.result.tools, [])
  const skippedRes = await pool.connectAll()
  assert.equal(skippedRes.skippedHidden, 1)
  assert.notEqual(pool.pool.get(key)?.status, 'connected')

  // 12. Unhiding restores server and connectAll connects it
  updateHubServerConfig(hubStatePath, { key, patch: { hidden: false } }, legacyPath)
  const restoredRes = await pool.connectAll()
  assert.equal(restoredRes.skippedHidden, 0)
  assert.equal(pool.pool.get(key)?.status, 'connected')
  await dshBridge.sync({ connectMissing: false })
  assert.ok(registeredTools.has('demo__echo'))

  // 13. Concurrent cold-start ensureConnected shares a single in-flight connection & cold callToolForTarget auto-connects
  await pool.disconnect(key)
  pool.pool.delete(key)
  const beforeSpawns = readFileSync(spawnCountFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).length
  await Promise.all([pool.ensureConnected(key), pool.ensureConnected(key), pool.ensureConnected(key)])
  const afterConcurrentSpawns = readFileSync(spawnCountFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).length
  assert.equal(afterConcurrentSpawns - beforeSpawns, 1, 'concurrent ensureConnected must share one upstream spawn')

  await pool.disconnect(key)
  pool.pool.delete(key)
  const coldCallRes = await pool.callToolForTarget('codex', 'demo__echo', { text: 'cold-start' })
  assert.equal(coldCallRes.content[0].text, 'ECHO:cold-start')

  // 14. Unsupported `sse` custom spec is rejected cleanly at store layer
  assert.throws(() => upsertCustomHubServer(hubStatePath, {
    id: 'bad_sse',
    spec: { type: 'sse', url: 'https://example.com/sse' },
  }, legacyPath))

  console.log('mcp-hub: 14 checks passed')
} finally {
  dshBridge.disposeAll()
  await pool.close()
  await mcp.close()
  rmSync(tmpDir, { recursive: true, force: true })
}
