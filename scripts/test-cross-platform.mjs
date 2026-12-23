// Regression & cross-platform unit tests covering Windows & macOS compatibility,
// atomic persistence, CRLF TOML / UTF-8 BOM JSONC edits, Qoder CLI MCP matching,
// closed-loop orchestrator concurrency/state-machine edge cases, and ws-graph tools guards.

import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  atomicWriteFileSync,
  expandHome,
  getEnvCaseInsensitive,
  lastPathSegment,
  mergeEnv,
  normalizePathKey,
  tailFileLines,
} from '../lib/shared/fs-utils.mjs'
import { safeGraphFileName } from '../lib/workspace-graph/utils.mjs'
import { adapterFor } from '../lib/mcp/adapters.mjs'
import { targetOfAgent } from '../lib/mcp/inject.mjs'
import { WorkspaceGraphStore, sessionNodeId } from '../lib/workspace-graph/store.mjs'
import { WorkspaceCatalog } from '../lib/workspace-graph/catalog.mjs'
import { WorkspaceGraphBridge } from '../lib/workspace-graph/bridge.mjs'
import { WorkspaceOrchestrator } from '../lib/workspace-graph/orchestrator.mjs'
import { registerWorkspaceGraphRoutes, WorkspaceGraphSseHub } from '../lib/workspace-graph/routes.mjs'
import { registerWorkspaceGraphTools } from '../lib/workspace-graph/tools.mjs'
import { resolveService } from '../lib/workspace-graph/utils.mjs'

const tmpRoot = mkdtempSync(join(tmpdir(), 'demiurge-xplat-'))

try {
  // 1. Cross-platform env merge (Windows case-insensitive dedupe & undefined skip)
  {
    const winEnv = mergeEnv({ Path: 'C:\\Windows', ComSpec: 'C:\\Windows\\System32\\cmd.exe' }, { PATH: 'C:\\Node', CODEX_HOME: undefined }, 'win32')
    assert.equal(winEnv.PATH, 'C:\\Node')
    assert.equal('Path' in winEnv, false, 'Windows mergeEnv must not leave duplicate Path/PATH keys')
    assert.equal('CODEX_HOME' in winEnv, false, 'undefined overrides must never serialize to "undefined"')
    assert.equal(getEnvCaseInsensitive(winEnv, 'comspec', 'win32'), 'C:\\Windows\\System32\\cmd.exe')
  }

  // 2. Cross-platform path normalization (Windows drive case, \\?\ prefix, file:// URI, root `/`, trailing slash)
  {
    assert.equal(normalizePathKey('C:\\Users\\Alice\\Repo\\', 'win32'), 'c:/users/alice/repo')
    assert.equal(normalizePathKey('\\\\?\\C:\\Users\\Alice\\Repo', 'win32'), 'c:/users/alice/repo')
    assert.equal(normalizePathKey('c:/Users/Alice/Repo', 'win32'), 'c:/users/alice/repo')
    assert.equal(normalizePathKey('C:\\', 'win32'), 'c:/')
    assert.equal(normalizePathKey('/', 'darwin'), '/')
    assert.equal(normalizePathKey('file:///Users/alice/project/', 'darwin'), '/Users/alice/project')
    assert.equal(lastPathSegment('C:\\Users\\Alice\\Repo\\'), 'Repo')
    assert.equal(lastPathSegment('/Users/alice/project///'), 'project')
    assert.equal(expandHome('~/sub', { HOME: '/home/test' }), '/home/test/sub')
  }

  // 3. Windows reserved device names protection in safeGraphFileName
  {
    for (const reserved of ['CON', 'prn', 'AUX', 'nul', 'COM1', 'lpt9']) {
      const safe = safeGraphFileName(reserved)
      assert.ok(!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(safe), `reserved name must be escaped: ${reserved} -> ${safe}`)
    }
  }

  // 4. Atomic write & tailFileLines without loading huge files
  {
    const targetFile = join(tmpRoot, 'nested', 'state.json')
    atomicWriteFileSync(targetFile, '{"ok":true}\n')
    assert.equal(readFileSync(targetFile, 'utf8'), '{"ok":true}\n')
    const leftoverTmp = readdirSync(join(tmpRoot, 'nested')).filter((f) => f.includes('.tmp.'))
    assert.equal(leftoverTmp.length, 0, 'atomicWriteFileSync must not leave temp files behind')

    const logFile = join(tmpRoot, 'ledger.jsonl')
    const lines = Array.from({ length: 500 }, (_, i) => JSON.stringify({ seq: i + 1, pad: 'x'.repeat(200) }))
    writeFileSync(logFile, lines.join('\n') + '\n', 'utf8')
    const tailed = tailFileLines(logFile, 5, 4096)
    assert.equal(tailed.length, 5)
    assert.equal(JSON.parse(tailed[0]).seq, 496)
    assert.equal(JSON.parse(tailed[4]).seq, 500)
  }

  // 5. MCP adapters: Windows CRLF TOML & UTF-8 BOM JSONC preservation without corruption
  {
    const crlfToml = '[mcp_servers.alpha]\r\ncommand = "npx"\r\nargs = ["-y", "alpha"]\r\nenabled = true\r\n\r\n[mcp_servers.beta]\r\ncommand = "node"\r\nargs = ["b.js"]\r\nenabled = true\r\n'
    const codexAdapter = adapterFor('codex')
    const updatedToml = codexAdapter.write(crlfToml, {
      id: 'alpha',
      spec: { type: 'stdio', command: 'npx', args: ['-y', 'alpha-v2'], enabled: true },
    }, { overwrite: true })
    const parsedToml = codexAdapter.read(updatedToml, {})
    assert.equal(parsedToml.length, 2, 'CRLF TOML edit must keep both alpha and beta entries intact')
    assert.deepEqual(parsedToml.find((e) => e.id === 'beta')?.spec?.args, ['b.js'])

    const bomJson = '\uFEFF{\n  "mcpServers": {\n    "one": { "command": "npx", "args": ["one"] }\n  }\n}\n'
    const claudeAdapter = adapterFor('claude')
    const updatedJson = claudeAdapter.write(bomJson, {
      id: 'two',
      spec: { type: 'stdio', command: 'npx', args: ['two'], enabled: true },
    }, { overwrite: true })
    assert.ok(updatedJson.startsWith('\uFEFF'), 'UTF-8 BOM should be preserved cleanly')
    const parsedObj = JSON.parse(updatedJson.replace(/^\uFEFF/, ''))
    assert.equal(parsedObj.mcpServers.one.command, 'npx')
    assert.equal(parsedObj.mcpServers.two.command, 'npx')

    // Disable (remove) entry on BOM JSONC must not shift slice offsets
    const removedJson = claudeAdapter.write(updatedJson, {
      id: 'one',
      spec: { type: 'stdio', command: 'npx', args: ['one'], enabled: false },
    }, { overwrite: true })
    const afterRemove = JSON.parse(removedJson.replace(/^\uFEFF/, ''))
    assert.equal(afterRemove.mcpServers.one, undefined)
    assert.equal(afterRemove.mcpServers.two.command, 'npx')
  }

  // 6. MCP inject matcher for Qoder CLI (`qoder-cli` / `qodercli`) vs Qoder CN
  {
    assert.equal(targetOfAgent({ id: 'qoder-cli', command: 'qodercli' }), 'qoder')
    assert.equal(targetOfAgent({ id: 'qoder-cn', command: 'qoderclicn' }), 'qoder-cn')
    assert.equal(targetOfAgent({ id: 'custom-q', command: 'C:\\Tools\\qodercli.cmd' }), 'qoder')
  }

  // 7. WorkspaceGraphStore: disk persistence, corrupt backup, feedback-safe autoLayout, active-run priority lookup
  {
    const graphDir = join(tmpRoot, 'ws-graphs')
    const store1 = new WorkspaceGraphStore({ dir: graphDir, debounceMs: 0 })
    store1.syncLocalSessions('ws-a', { title: 'ProjA', path: '/a' }, [
      { sessionId: 'lead-a', title: 'Lead', provider: 'dsh', updatedAt: 100 },
      { sessionId: 'worker-a', title: 'Worker', provider: 'dsh', updatedAt: 101 },
      { sessionId: 'rev-a', title: 'Rev', provider: 'dsh', updatedAt: 102 },
    ])
    store1.connectEdge('ws-a', { from: sessionNodeId('lead-a'), to: sessionNodeId('worker-a'), kind: 'delegate' })
    store1.connectEdge('ws-a', { from: sessionNodeId('worker-a'), to: sessionNodeId('rev-a'), kind: 'delegate' })
    store1.connectEdge('ws-a', { from: sessionNodeId('rev-a'), to: sessionNodeId('lead-a'), kind: 'feedback', trigger: 'auto_wake' })
    store1.autoLayout('ws-a', 'dag-lr')
    const gA = store1.getOrCreate('ws-a')
    assert.ok(gA.nodes[sessionNodeId('lead-a')].x < gA.nodes[sessionNodeId('worker-a')].x, 'autoLayout must ignore feedback edges')
    assert.ok(gA.nodes[sessionNodeId('worker-a')].x < gA.nodes[sessionNodeId('rev-a')].x, 'autoLayout must lay out DAG columns')
    store1.flush()

    // Cold reload from disk hydrates automatically on findSessionNodeContext
    const store2 = new WorkspaceGraphStore({ dir: graphDir, debounceMs: 0 })
    const found = store2.findSessionNodeContext('worker-a')
    assert.equal(found?.workspaceId, 'ws-a', 'cold-start lookup must hydrate persisted graphs from disk')

    // Corrupt JSON file is backed up before fallback
    const corruptFile = store2.fileFor('ws-corrupt')
    writeFileSync(corruptFile, '{ not valid json', 'utf8')
    const recovered = store2.getOrCreate('ws-corrupt')
    assert.equal(recovered.workspaceId, 'ws-corrupt')
    const backups = readdirSync(graphDir).filter((f) => f.includes('.corrupt.'))
    assert.equal(backups.length, 1, 'corrupt graph JSON must be backed up before reset')
  }

  // 8. Orchestrator concurrency mutex, duplicate approvePlan rejection, maxAutoNodes guard, resume maxLoops sync
  {
    const delivered = []
    let sidSeq = 0
    const mockCtx = {
      workspaceRegistry: {
        list: () => [{ id: 'ws-orch', path: '/p', title: 'Orch', sessionIds: ['lead-x'] }],
        get: (id) => ({ id, path: '/p', title: 'Orch', sessionIds: ['lead-x'] }),
        archivedSessionIds: [],
        pinnedSessionIds: [],
      },
      sessionQuery: {
        listSessions: async () => [{ header: { id: 'lead-x', cwd: '/p', title: 'Lead', updatedAt: 1000 }, live: true }],
        readSurface: async (sid) => {
          // Introduce async delay to expose concurrent submitHandoff races if locking were absent.
          await new Promise((r) => setTimeout(r, 15))
          return {
            session: { id: sid },
            events: [
              { seq: 0, type: 'turn/start', data: { turn: 1 } },
              { seq: 1, type: 'user/message', data: { content: [{ type: 'text', text: `Q ${sid}` }], source: { kind: 'user' } } },
              { seq: 2, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: `A ${sid}` }] } } },
              { seq: 3, type: 'turn/end', data: { turn: 1, reason: 'completed' } },
            ],
          }
        },
      },
      sessionController: {
        create: async () => ({ sessionId: `gen-${++sidSeq}` }),
        selectModel: async () => {},
        resolveAgent: async (sessionId) => ({
          agent: {
            status: 'idle',
            inject: async (m) => delivered.push({ kind: 'inject', sessionId, text: m.content[0].text }),
            followup: async (m) => delivered.push({ kind: 'followup', sessionId, text: m.content[0].text }),
          },
        }),
      },
    }
    const store = new WorkspaceGraphStore({ dir: null })
    store.syncLocalSessions('ws-orch', { title: 'Orch', path: '/p' }, [
      { sessionId: 'lead-x', title: 'Lead', provider: 'dsh', updatedAt: 1000 },
    ])
    const catalog = new WorkspaceCatalog({ ctx: mockCtx })
    const bridge = new WorkspaceGraphBridge({ ctx: mockCtx, catalog, store })
    const orch = new WorkspaceOrchestrator({ store, catalog, bridge })

    // maxAutoNodes guard (2 workers + 1 reviewer = 3 > maxAutoNodes 2 -> must NOT auto-apply)
    orch.startRun('ws-orch', { leadNodeId: 'lead-x', goal: '并发与安全边界测试', automationMode: 'full_auto', maxRounds: 1, maxAutoNodes: 2 })
    const prop = await orch.proposePlan('ws-orch', {
      proposedByNodeId: 'lead-x',
      workers: [
        { title: 'W1', prompt: 'Do 1' },
        { title: 'W2', prompt: 'Do 2' },
      ],
      reviewer: { title: 'Rev', criteria: 'Check' },
    })
    assert.equal(prop.autoApplied, false, 'newCreateCount (2 workers + 1 reviewer = 3) must trip maxAutoNodes=2')

    const applied = await orch.approvePlan('ws-orch', { proposalId: prop.proposal.id })
    await assert.rejects(
      () => orch.approvePlan('ws-orch', { proposalId: prop.proposal.id }),
      /无法重复批准/,
      're-approving an applied plan must be rejected',
    )

    const [w1, w2] = applied.workerNodeIds
    const [rev] = applied.reviewerNodeIds
    const revSid = store.getOrCreate('ws-orch').nodes[rev].sessionId

    // Concurrent submitHandoff from W1 and W2 must wake Reviewer EXACTLY ONCE
    const revBefore = delivered.filter((d) => d.sessionId === revSid).length
    await Promise.all([
      orch.submitHandoff('ws-orch', { nodeId: w1, status: 'done', summary: 'W1 ok' }),
      orch.submitHandoff('ws-orch', { nodeId: w2, status: 'done', summary: 'W2 ok' }),
    ])
    const revAfter = delivered.filter((d) => d.sessionId === revSid).length
    assert.equal(revAfter - revBefore, 1, 'concurrent Fan-in handoffs must wake reviewer exactly once')

    // Circuit breaker at round 1/1 -> resume must also raise feedback edge maxLoops so next feedback succeeds
    const tripped = await orch.submitHandoff('ws-orch', { nodeId: rev, status: 'done', verdict: 'request_changes', summary: 'Fix' })
    assert.equal(tripped.triggered[0].status, 'circuit_breaker_paused')
    const resumed = orch.controlRun('ws-orch', 'resume')
    assert.equal(resumed.maxRounds, 2)
    const fbEdge = store.getOrCreate('ws-orch').edges[`${rev}->${sessionNodeId('lead-x')}`]
    assert.ok(fbEdge.maxLoops >= 2, 'resume must align feedback edge maxLoops with updated run.maxRounds')

    // Tools permission guardrails + strict DSH tools.register contract (`parameters` + `execute`, never `input`/`handler`)
    const registeredTools = new Map()
    const toolCtx = {
      effect: (fn) => fn(),
      inject: (deps, cb) => cb({
        effect: (fn) => fn(),
        get: (name) => (name === 'tools' ? {
          register: (def) => {
            assert.equal(typeof def.name, 'string', 'tool.name must be string')
            assert.equal(typeof def.execute, 'function', `${def.name} must define execute()`)
            assert.ok(def.parameters && typeof def.parameters === 'object', `${def.name} must define parameters schema`)
            assert.equal(def.input, undefined, `${def.name} must NOT use deprecated input`)
            assert.equal(def.handler, undefined, `${def.name} must NOT use deprecated handler`)
            registeredTools.set(def.name, def)
            return () => {}
          },
        } : undefined),
      }),
    }
    registerWorkspaceGraphTools({
      ctx: toolCtx,
      catalog,
      store,
      bridge,
      orchestrator: orch,
      liveCfg: () => ({}),
      listAvailableModels: async () => ({
        nativeGroups: [{ id: 'deepseek-official', name: 'DeepSeek', models: [{ id: 'deepseek-v4.1-flash-1214', name: 'Flash' }] }],
        agents: [{ provider: 'codex-native', label: 'Codex', routable: true, models: [{ id: 'gpt-6-luna', name: 'GPT-6 Luna' }] }],
      }),
    })
    assert.ok(registeredTools.has('ws_list_available_models'))
    assert.ok(registeredTools.has('ws_dispatch_existing'))
    assert.ok(registeredTools.has('ws_propose_plan'))

    const w1Sid = store.getOrCreate('ws-orch').nodes[w1].sessionId
    const modelsOut = await registeredTools.get('ws_list_available_models').execute({}, { agent: { id: w1Sid } })
    assert.match(modelsOut, /deepseek-v4\.1-flash-1214/)
    assert.match(modelsOut, /codex-native/)

    const readTool = registeredTools.get('ws_read_session')
    const deniedRead = await readTool.execute({ sessionId: 'unconnected-sess', mode: 'full' }, { agent: { id: w1Sid } })
    assert.match(deniedRead, /拒绝读取/)

    const finishTool = registeredTools.get('ws_finish_run')
    const deniedFinish = await finishTool.execute({ summary: 'worker trying to finish' }, { agent: { id: w1Sid } })
    assert.match(deniedFinish, /拒绝结案/)
  }

  // ── 9. DSH dynamic plugin strict inject-guard Proxy regression ──
  {
    const declared = new Set(['llm'])
    const allowedVerbs = new Set(['get', 'effect', 'inject', 'on', 'logger', 'fiber', 'then'])
    const routes = new Map()
    const services = {
      connection: {
        fetch: {
          register: (spec) => {
            if (!spec?.path) throw new Error('fetch route missing path')
            if (routes.has(spec.path)) {
              throw new Error(`duplicate fetch route path: ${spec.path} (DSH forbids duplicate (kind, path))`)
            }
            if (!spec.requestBody) {
              throw new Error(`missing requestBody for fetch route: ${spec.path}`)
            }
            routes.set(spec.path, spec)
            return () => {}
          },
        },
      },
      systemPrompt: { context: () => () => {} },
      tools: { register: () => () => {} },
      workspaceRegistry: {
        list: () => [{ id: 'ws-a', title: 'Alpha', path: '/a' }, { id: 'ws-b', title: 'Beta', path: '/b' }],
      },
      sessionQuery: {
        list: () => [],
        readSurface: async () => null,
        readSession: async () => ({ events: [] }),
      },
      sessionController: {
        create: async () => ({ sessionId: 's-1' }),
        selectModel: async () => {},
        resolveAgent: async () => ({ agent: { status: 'idle', inject: async () => {}, followup: async () => {} } }),
      },
      agents: { get: () => undefined },
    }
    const makeGuardedCtx = (extraDeclared = []) => {
      const scopeDeclared = new Set([...declared, ...extraDeclared])
      const disposers = []
      const base = {
        fiber: {},
        logger: { info() {}, debug() {}, warn() {} },
        get: (name) => services[name],
        on: () => () => {},
        effect: (fn) => {
          const d = fn()
          if (typeof d === 'function') disposers.push(d)
          return () => {}
        },
        _disposeAll: () => { for (const d of disposers) d() },
      }
      return new Proxy(base, {
        get(target, prop, receiver) {
          if (typeof prop === 'symbol' || allowedVerbs.has(prop) || prop === '_disposeAll') {
            return Reflect.get(target, prop, receiver)
          }
          if (scopeDeclared.has(prop)) return services[prop]
          throw new Error(`service "${String(prop)}" is not injected (DSH sandbox guard)`)
        },
      })
    }

    const strictCtx = makeGuardedCtx()
    // Direct uninjected property access must throw just like DSH's sandboxContext
    assert.throws(() => strictCtx.systemPrompt, /not injected/)
    // resolveService must use ctx.get() without ever triggering direct property read
    assert.equal(resolveService(strictCtx, 'systemPrompt'), services.systemPrompt)
    assert.equal(resolveService(strictCtx, 'workspaceRegistry'), services.workspaceRegistry)

    const strictStore = new WorkspaceGraphStore({ dir: null })
    const strictCatalog = new WorkspaceCatalog({ ctx: strictCtx })
    const strictBridge = new WorkspaceGraphBridge({ ctx: strictCtx, catalog: strictCatalog, store: strictStore })
    const strictOrch = new WorkspaceOrchestrator({ store: strictStore, catalog: strictCatalog, bridge: strictBridge })
    const strictSse = new WorkspaceGraphSseHub({ buildSnapshot: async () => null })

    // Register tools & routes under strict DSH inject guard
    registerWorkspaceGraphTools({
      ctx: strictCtx,
      catalog: strictCatalog,
      store: strictStore,
      bridge: strictBridge,
      orchestrator: strictOrch,
      liveCfg: () => ({}),
    })
    registerWorkspaceGraphRoutes({
      scope: makeGuardedCtx(['connection']),
      connection: services.connection,
      catalog: strictCatalog,
      store: strictStore,
      bridge: strictBridge,
      orchestrator: strictOrch,
      sse: strictSse,
    })

    assert.ok(routes.has('/api/backend-bridge/ws-graph/projects'), 'ws-graph projects route must be mounted')
    assert.ok(routes.has('/api/backend-bridge/ws-graph/node'), 'ws-graph node route must be mounted')
    assert.ok(routes.has('/api/backend-bridge/ws-graph/run'), 'ws-graph run route must be mounted')
    assert.ok(routes.has('/api/backend-bridge/ws-graph/playbook'), 'ws-graph playbook route must be mounted')
    assert.deepEqual(routes.get('/api/backend-bridge/ws-graph/playbook').methods, ['GET', 'POST'])

    const projectsRoute = routes.get('/api/backend-bridge/ws-graph/projects')
    const projectsRes = await projectsRoute.fetch(new Request('http://backend-bridge.local/api/backend-bridge/ws-graph/projects'))
    assert.equal(projectsRes.status, 200)
    const projectsJson = await projectsRes.json()
    assert.equal(projectsJson.projects.length, 2, 'cross-project list must return both workspaces')
    strictSse.dispose()
    strictCtx._disposeAll()
  }

  console.log('cross-platform & regression: all checks passed')
} finally {
  if (existsSync(tmpRoot)) rmSync(tmpRoot, { recursive: true, force: true })
}
