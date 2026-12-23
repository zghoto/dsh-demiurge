// End-to-end test for loopback MCP server + stdio bridge + shared ws_* tool specs.

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { WorkspaceCatalog } from '../lib/workspace-graph/catalog.mjs'
import { WorkspaceGraphStore } from '../lib/workspace-graph/store.mjs'
import { WorkspaceGraphBridge } from '../lib/workspace-graph/bridge.mjs'
import { WorkspaceOrchestrator } from '../lib/workspace-graph/orchestrator.mjs'
import { createWorkspaceGraphToolSpecs } from '../lib/workspace-graph/tools.mjs'
import { WorkspaceGraphMcpServer, WS_MCP_SERVER_NAME } from '../lib/workspace-graph/mcp-server.mjs'

const wsId = 'ws-mcp-test'
const sent = []
let seq = 0

const mockCtx = {
  workspaceRegistry: {
    list: () => [{ id: wsId, path: '/tmp', title: 'McpProj', sessionIds: ['lead-mcp', 'w1-mcp'] }],
    get: (id) => ({ id, path: '/tmp', title: 'McpProj', sessionIds: ['lead-mcp', 'w1-mcp'] }),
    archivedSessionIds: [],
    pinnedSessionIds: [],
  },
  sessionQuery: {
    listSessions: async () => [
      { header: { id: 'lead-mcp', cwd: '/tmp', title: 'LeadMCP', updatedAt: 1000 }, live: true, persisted: true },
      { header: { id: 'w1-mcp', cwd: '/tmp', title: 'WorkerMCP', updatedAt: 1001 }, live: true, persisted: true },
    ],
    readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
  },
  sessionController: {
    create: async () => ({ sessionId: `mcp-s-${++seq}` }),
    selectModel: async () => {},
    resolveAgent: async (sessionId) => ({
      agent: {
        status: 'idle',
        inject: async (m) => { sent.push({ kind: 'inject', sessionId, text: m.content[0].text }) },
        followup: async (m) => { sent.push({ kind: 'followup', sessionId, text: m.content[0].text }) },
        steer: async (m) => { sent.push({ kind: 'steer', sessionId, text: m.content[0].text }) },
      },
    }),
  },
}

const store = new WorkspaceGraphStore({ dir: null })
store.syncLocalSessions(wsId, { title: 'McpProj', path: '/tmp' }, [
  { sessionId: 'lead-mcp', title: 'LeadMCP', provider: 'codex-native', updatedAt: 1000 },
  { sessionId: 'w1-mcp', title: 'WorkerMCP', provider: 'dsh', updatedAt: 1001 },
])
store.updateNodeMeta(wsId, 'sess:lead-mcp', { role: 'decision' })
store.updateNodeMeta(wsId, 'sess:w1-mcp', { role: 'implementer' })
store.connectEdge(wsId, { from: 'sess:lead-mcp', to: 'sess:w1-mcp', mode: 'brief', kind: 'delegate' })

const catalog = new WorkspaceCatalog({ ctx: mockCtx })
const bridge = new WorkspaceGraphBridge({ ctx: mockCtx, catalog, store })
const orchestrator = new WorkspaceOrchestrator({ store, catalog, bridge, liveCfg: () => ({ autoGeneratePlaybook: false }) })
orchestrator.startRun(wsId, { leadNodeId: 'lead-mcp', goal: 'MCP 全提供方测试', automationMode: 'manual', maxRounds: 3 })

const specs = createWorkspaceGraphToolSpecs({ catalog, store, bridge, orchestrator })
const mcp = new WorkspaceGraphMcpServer({ specs })

const rpcPost = async (url, token, sessionId, body) => fetch(url, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(sessionId ? { 'x-dsh-session-id': sessionId } : {}),
  },
  body: JSON.stringify(body),
})

try {
  const url = await mcp.start()
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/)

  // 1. Auth guard rejects missing/bad tokens
  const unauth = await rpcPost(url, '', 'lead-mcp', { jsonrpc: '2.0', id: 1, method: 'ping' })
  assert.equal(unauth.status, 401)
  const badToken = await rpcPost(url, 'wrong-token', 'lead-mcp', { jsonrpc: '2.0', id: 1, method: 'ping' })
  assert.equal(badToken.status, 401)

  // 2. Initialize + notification + ping + tools/list
  const initRes = await rpcPost(url, mcp.token, 'lead-mcp', {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } },
  })
  assert.equal(initRes.status, 200)
  const initJson = await initRes.json()
  assert.equal(initJson.result.serverInfo.name, WS_MCP_SERVER_NAME)
  assert.ok(String(initJson.result.instructions ?? '').includes('ws_*'), 'initialize should include MCP instructions')

  const notifRes = await rpcPost(url, mcp.token, 'lead-mcp', { jsonrpc: '2.0', method: 'notifications/initialized' })
  assert.equal(notifRes.status, 202)

  const listJson = await (await rpcPost(url, mcp.token, 'lead-mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()
  const names = listJson.result.tools.map((t) => t.name)
  for (const expected of ['ws_list_sessions', 'ws_list_available_models', 'ws_read_session', 'ws_delegate_session', 'ws_dispatch_existing', 'ws_propose_plan', 'ws_submit_handoff', 'ws_finish_run', 'ws_update_project_memory']) {
    assert.ok(names.includes(expected), `missing MCP tool: ${expected}`)
  }

  // 3. Lead (external Codex) dispatches task synchronously via MCP
  const dispJson = await (await rpcPost(url, mcp.token, 'lead-mcp', {
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'ws_dispatch_existing', arguments: { targets: [{ nodeId: 'sess:w1-mcp', prompt: '回复 777' }] } },
  })).json()
  assert.ok(!dispJson.result.isError)
  assert.ok(dispJson.result.content[0].text.includes('WorkerMCP'))
  assert.equal(sent.filter((m) => m.sessionId === 'w1-mcp').length, 1)

  // 4. Worker permission guard: cannot call ws_finish_run or ws_propose_plan!
  const denyFinish = await (await rpcPost(url, mcp.token, 'w1-mcp', {
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'ws_finish_run', arguments: { summary: '越权结案' } },
  })).json()
  assert.ok(denyFinish.result.content[0].text.includes('拒绝结案'))

  // 5. Worker submits handoff via MCP -> wakes Lead via feedback loop!
  const hoJson = await (await rpcPost(url, mcp.token, 'w1-mcp', {
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'ws_submit_handoff', arguments: { status: 'done', summary: 'WorkerMCP replied 777' } },
  })).json()
  assert.ok(hoJson.result.content[0].text.includes('woke'))
  assert.equal(sent.filter((m) => m.sessionId === 'lead-mcp').length, 1)

  // 6. Codex entry & ACP HTTP entry shapes
  const codexEntry = mcp.codexEntry('lead-mcp')
  assert.equal(codexEntry.url, url)
  assert.equal(codexEntry.http_headers['X-DSH-Session-Id'], 'lead-mcp')
  const acpHttp = mcp.acpEntry('lead-mcp', { http: true })
  assert.equal(acpHttp.type, 'http')
  assert.equal(acpHttp.name, WS_MCP_SERVER_NAME)

  // 7. Real stdio bridge subprocess test (for ACP CLIs without HTTP MCP)
  const acpStdio = mcp.acpEntry('lead-mcp', { http: false })
  assert.equal(acpStdio.name, WS_MCP_SERVER_NAME)
  const envObj = { ...process.env }
  for (const pair of acpStdio.env) envObj[pair.name] = pair.value
  const child = spawn(acpStdio.command, acpStdio.args, { env: envObj, stdio: ['pipe', 'pipe', 'pipe'] })
  const rl = readline.createInterface({ input: child.stdout })
  const nextLine = () => new Promise((resolve) => rl.once('line', (line) => resolve(JSON.parse(line))))

  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'ping' })}\n`)
  const pong = await nextLine()
  assert.equal(pong.id, 10)

  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'ws_finish_run', arguments: { summary: 'MCP 全提供方端到端验收通过' } } })}\n`)
  const fin = await nextLine()
  assert.equal(fin.id, 11)
  assert.ok(fin.result.content[0].text.includes('已正式结案'))
  assert.equal(store.getActiveRun(wsId).status, 'completed')

  child.stdin.end()
  await new Promise((resolve) => child.once('exit', resolve))
  rl.close()

  console.log('ws-mcp: 7 checks passed')
} finally {
  await mcp.close()
}
