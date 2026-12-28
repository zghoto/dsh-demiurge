// Host routes and Codex process lifetime, driven through the fake app-server
// so it costs no Codex quota.
//
//   node scripts/test-host.mjs
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-app-server.mjs')

const stubSource = `
export class LlmAdapter {
  providerInfo(provider) { return { id: provider, name: provider } }
  providerRetryPolicy() {}
  imageRequestPricing() {}
  imageRequestTarget(_p, _m, image) { return { width: image.width, height: image.height, maxBytes: image.bytes } }
  listModels() { return Promise.resolve([]) }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
  async prepareCall(provider, model, signal) {
    return { model: await this.resolveModel(provider, model, signal), stream: (o) => this.stream(o) }
  }
}
export class LlmError extends Error {
  constructor(message, code, options = {}) {
    super(message)
    this.name = 'LlmError'
    this.code = code
    this.failure = Object.freeze({ message, code, ...options.status === undefined ? {} : { status: options.status } })
  }
  static fromFailure(failure) { return new LlmError(failure.message, failure.code, failure) }
}
export const EMPTY_RESPONSE_CODE = 'EMPTY_RESPONSE'
export const LLM_FAILURE_CODES = {}
export function ToolCallId(id) { return id }
export function attributionHeaders() { return { 'user-agent': 'test' } }
`
const stubUrl = 'data:text/javascript;base64,' + Buffer.from(stubSource).toString('base64')
const schemaStubUrl = 'data:text/javascript;base64,' + Buffer.from(`
const schema = new Proxy(function () {}, {
  get(_target, key) { if (key === 'toJSON') return () => ({}); return schema },
  apply() { return schema },
})
const z = new Proxy({}, { get() { return () => schema } })
export default z
`).toString('base64')
const acpStubUrl = 'data:text/javascript;base64,' + Buffer.from('export {}').toString('base64')
const loaderSource = `
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  if (specifier === '@deepseek-ai/schemastery') return { url: ${JSON.stringify(schemaStubUrl)}, shortCircuit: true }
  if (specifier === '@agentclientprotocol/sdk') return { url: ${JSON.stringify(acpStubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`
register('data:text/javascript;base64,' + Buffer.from(loaderSource).toString('base64'), pathToFileURL(here + '/'))

const { CodexNativeAdapter } = await import('../lib/codex/adapter.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')
const { apply } = await import('../lib/index.js')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}
const collect = async (iterable) => {
  const chunks = []
  for await (const chunk of iterable) chunks.push(chunk)
  return chunks
}
const entries = (file) => existsSync(file)
  ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  : []

const makeAdapter = (dir, script, config = {}, hooks = {}) => {
  const agent = { id: 'session-tool' }
  const adapter = new CodexNativeAdapter({
    config: {
      providerId: 'codex-native',
      threadStorePath: join(dir, 'threads.json'),
      ...config,
    },
    ledger: new Ledger(join(dir, 'ledger.jsonl')),
    sessionCwd: () => dir,
    interaction: { agentForSession: () => agent },
    ...hooks.options,
  })
  adapter.ensureProcess = async (cwd) => {
    if (adapter.process?.alive) return adapter.process
    const { CodexProcess } = await import('../lib/codex/process.mjs')
    const proc = new CodexProcess({
      bin: process.execPath,
      args: [fakeServer, JSON.stringify(script)],
      cwd,
      experimentalApi: false,
    })
    await proc.start()
    // Lets a test see the exact request frames without touching the fake server.
    if (hooks.onRequest) {
      const request = proc.wire.request.bind(proc.wire)
      proc.wire.request = (method, params, timeout) => {
        hooks.onRequest(method, params)
        return request(method, params, timeout)
      }
    }
    adapter.process = proc
    return proc
  }
  return { adapter, agent }
}

const run = (adapter) => collect(adapter.stream({
  provider: 'codex-native',
  model: 'gpt-6-luna',
  sessionId: 'session-tool',
  messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'hello' }] }],
}))

// A finished turn leaves no Codex process resident: nothing keeps a child
// alive between turns any more.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-host-turn-'))
  const { adapter } = makeAdapter(dir, { mode: 'full-turn' })
  const chunks = await run(adapter)
  check('the turn completes', chunks.find((chunk) => chunk.type === 'finish')?.reason.kind === 'stop',
    chunks.find((chunk) => chunk.type === 'finish')?.reason)
  check('no process stays resident after the turn', adapter.process === null)
  const ledger = entries(join(dir, 'ledger.jsonl'))
  check('the process stop is audited', ledger.some((entry) => entry.kind === 'process-stop'),
    ledger.map((entry) => entry.kind))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A host heap near its limit refuses the turn with a readable failure instead
// of letting V8 exit with code 134.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-heap-guard-'))
  const { adapter } = makeAdapter(dir, { mode: 'full-turn' }, { hostHeapGuardMb: 0 })
  await run(adapter)
  const before = entries(join(dir, 'ledger.jsonl'))
  check('the guard is off by default in this suite',
    !before.some((entry) => entry.kind === 'heap-guard-refused'), before.map((entry) => entry.kind))

  adapter.config.hostHeapGuardMb = 1
  const chunks = await run(adapter)
  const finish = chunks.find((chunk) => chunk.type === 'finish')
  check('an over-limit heap refuses the turn readably', finish?.reason.kind === 'error'
    && finish?.reason.failure?.code === 'RESOURCE_EXHAUSTED', finish?.reason)
  check('the refused turn started no process', adapter.process === null)
  const ledger = entries(join(dir, 'ledger.jsonl'))
  check('the refusal is audited', ledger.some((entry) => entry.kind === 'heap-guard-refused'),
    ledger.map((entry) => entry.kind))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// The Host half exposes its snapshots through the authenticated Fetch pipeline,
// and no longer serves a host tool list.
{
  let adapter = null
  const routes = new Map()
  const effect = (fn) => typeof fn === 'function' ? fn() : undefined
  const ctx = {
    logger: { info() {}, debug() {} },
    llm: {
      listProviders: () => adapter ? [{ id: 'codex-native' }] : [],
      registerAdapter(_providers, value) { adapter = value; return () => {} },
    },
    on() { return () => {} },
    effect,
    inject(names, callback) {
      if (names.length === 1 && names[0] === 'tools') callback(toolScope)
      if (names.length === 1 && names[0] === 'connection') callback(connectionScope)
    },
  }
  const toolScope = { tools: { execute() {} }, get(name) { return this[name] }, effect }
  // Simulate DSH 0.3's Cordis Service Proxy over HostConnectionService:
  // `authentication` is an own enumerable field mapped to the separate
  // `connection.authentication` sub-service, so spreading `{ ...connection }`
  // throws an undeclared-service error and aborts the entire inject scope.
  const rawConnTarget = {
    authentication: null,
    get fetch() {
      return { register(value) { routes.set(value.path, value); return () => {} } }
    },
  }
  const strictConnectionProxy = new Proxy(rawConnTarget, {
    get(target, prop, receiver) {
      if (prop === 'authentication') {
        throw new Error('undeclared Cordis service access: connection.authentication')
      }
      return Reflect.get(target, prop, receiver)
    },
  })
  const connectionScope = {
    connection: strictConnectionProxy,
    get(name) { return this[name] },
    effect,
  }
  const hostCheckDir = mkdtempSync(join(tmpdir(), 'demiurge-host-routes-'))
  const agentChecksPath = join(hostCheckDir, 'agent-checks.json')
  const agentAccountsDir = join(hostCheckDir, 'accounts')
  apply(ctx, {
    providerId: 'codex-native',
    modelDisabled: { 'qoder-cn': ['model-x'] },
    modelOrder: { 'qoder-cn': ['model-b', 'model-a'] },
    ledgerPath: join(hostCheckDir, 'ledger.jsonl'),
    threadStorePath: join(hostCheckDir, 'threads.json'),
    approvalStorePath: join(hostCheckDir, 'approvals.json'),
    modelCachePath: join(hostCheckDir, 'models.json'),
    agentChecksPath,
    agentAccountsDir,
    mcpInjectPath: join(hostCheckDir, 'mcp-inject.json'),
    mcpHubPath: join(hostCheckDir, 'mcp-hub.json'),
    handoffCacheDir: join(hostCheckDir, 'handoff-cache'),
    workspaceGraphsDir: join(hostCheckDir, 'workspace-graphs'),
  })
  const route = routes.get('/api/demiurge/quota')
  check('the quota route uses the authenticated connection fetch pipeline', route?.methods?.length === 1
    && route?.methods[0] === 'GET' && route?.requestBody === 'buffered', route)
  adapter.noteRateLimits({ rateLimits: { primary: { usedPercent: 55, windowDurationMins: 300, resetsAt: 1796636847 } } })
  const response = await route.fetch(new Request('http://host/api/demiurge/quota'))
  const snapshot = await response.json()
  check('the quota route serves the adapter snapshot', response.headers.get('cache-control') === 'no-store'
    && snapshot?.primary?.usedPercent === 55 && snapshot?.providerId === 'codex-native', snapshot)

  // The unified selector lists external executable agents; native DSH
  // providers come from the official model catalog instead.
  const agentsRoute = routes.get('/api/demiurge/agents')
  check('the agents route is registered beside the quota route', agentsRoute?.methods?.[0] === 'GET'
    && agentsRoute?.requestBody === 'buffered', [...routes.keys()])
  const agentsPayload = await (await agentsRoute.fetch(new Request('http://host/api/demiurge/agents'))).json()
  const listed = agentsPayload?.agents ?? []
  check('only external agents are listed', listed.length === 1 && listed[0].key === 'codex-native', listed)
  check('each listed agent names its provider and routability', listed.every((agent) =>
    typeof agent.provider === 'string' && typeof agent.routable === 'boolean' && Array.isArray(agent.models)), listed)
  check('an unavailable host catalog does not claim routability', listed.every((agent) => agent.routable === false), listed)
  check('an unavailable host catalog is reported as such, not as "unregistered"',
    agentsPayload?.catalog === false, agentsPayload)
  check('the native route is present for this plugin', listed.some((agent) =>
    agent.key === 'codex-native' && agent.provider === 'codex-native'), listed)
  check('the native provider id is reported for exclusion from the DSH host group',
    agentsPayload?.nativeProviderId === 'codex-native', agentsPayload)

  // Common agent templates and optional readiness checks are served beside
  // the provider list; detecting a missing binary needs no ACP runtime.
  const providersRoute = routes.get('/api/demiurge/providers')
  check('the providers route is registered as a buffered GET',
    providersRoute?.methods?.[0] === 'GET' && providersRoute?.requestBody === 'buffered', providersRoute)
  const providersPayload = await (await providersRoute.fetch(new Request('http://host/api/demiurge/providers'))).json()
  check('the providers payload carries installable agent templates',
    ['codex', 'codex-acp', 'claude-code', 'antigravity', 'kimi-code', 'minimax-code', 'grok-build'].every((id) =>
      providersPayload?.agentTemplates?.some((template) => template.id === id)),
    providersPayload?.agentTemplates?.map((template) => template.id))
  check('the Codex template is the native route, not an ACP row',
    providersPayload?.agentTemplates?.find((template) => template.id === 'codex')?.kind === 'native'
    && providersPayload?.agentTemplates?.find((template) => template.id === 'minimax-code')?.kind === 'acp',
    providersPayload?.agentTemplates)
  check('account-capable templates declare isolation and the host exposes the account root',
    providersPayload?.agentTemplates?.find((template) => template.id === 'minimax-code')?.account?.kind === 'profile'
    && providersPayload?.agentTemplates?.find((template) => template.id === 'qoder-cn')?.account?.kind === 'config-dir'
    && providersPayload?.agentTemplates?.find((template) => template.id === 'antigravity')?.account?.kind === 'isolated-home'
    && providersPayload?.agentTemplates?.find((template) => template.id === 'codex-acp')?.account?.kind === 'isolated-home'
    && providersPayload?.agentAccountsDir === agentAccountsDir,
    { accountsDir: providersPayload?.agentAccountsDir, expected: agentAccountsDir })
  check('the providers payload carries the persisted check map',
    providersPayload?.agentChecks && typeof providersPayload.agentChecks === 'object'
    && Object.keys(providersPayload.agentChecks).length === 0, providersPayload?.agentChecks)
  const detectRoute = routes.get('/api/demiurge/agent-detect')
  check('the optional detect route is a buffered POST',
    detectRoute?.methods?.[0] === 'POST' && detectRoute?.requestBody === 'buffered', [...routes.keys()])
  const detectBad = await detectRoute.fetch(new Request('http://host/api/demiurge/agent-detect', {
    method: 'POST',
    headers: { origin: 'dsh-app://desktop', 'content-type': 'application/json' },
    body: JSON.stringify({ agent: { id: 'x', command: '' } }),
  }))
  check('detect accepts Electron dsh-app:// origin and rejects an incomplete agent payload', detectBad.status === 400, detectBad.status)
  const detectCrossOrigin = await detectRoute.fetch(new Request('http://host/api/demiurge/agent-detect', {
    method: 'POST',
    headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ agent: { id: 'x', command: '' } }),
  }))
  check('detect rejects untrusted cross-origin POST with 403', detectCrossOrigin.status === 403, detectCrossOrigin.status)
  const update = await detectRoute.fetch(new Request('http://host/api/demiurge/agent-detect', {
    method: 'POST', body: JSON.stringify({ action: 'update', agent: { id: 'missing', template: 'minimax-code', command: 'demiurge-no-such-executable-xyz' } }),
  }))
  check('checking updates does not probe or test a missing CLI', (await update.json()).update.status === 'not-installed')
  const detectMissing = await detectRoute.fetch(new Request('http://host/api/demiurge/agent-detect', {
    method: 'POST',
    body: JSON.stringify({ agent: { id: 'missing', name: 'Missing', command: 'demiurge-no-such-executable-xyz', args: [], env: {}, template: null }, action: 'detect' }),
  }))
  const missingCheck = await detectMissing.json()
  check('detect reports a missing program without starting an ACP session',
    detectMissing.status === 200 && missingCheck?.check?.status === 'not-installed'
    && missingCheck?.check?.program?.found === false && typeof missingCheck?.signature === 'string', missingCheck)
  const providersAfterCheck = await (await providersRoute.fetch(
    new Request('http://host/api/demiurge/providers'))).json()
  check('a check is stored under its signature for the next settings open',
    providersAfterCheck?.agentChecks?.[missingCheck.signature]?.status === 'not-installed'
    && providersAfterCheck.agentChecks[missingCheck.signature].at === missingCheck.check.at,
    providersAfterCheck?.agentChecks)
  const updateRoute = routes.get('/api/demiurge/agent-update')
  check('the update route is a buffered POST',
    updateRoute?.methods?.[0] === 'POST' && updateRoute?.requestBody === 'buffered', [...routes.keys()])
  const updateBad = await updateRoute.fetch(new Request('http://host/api/demiurge/agent-update', {
    method: 'POST', body: JSON.stringify({ agent: { id: 'x', command: '' } }),
  }))
  check('update rejects an incomplete agent payload', updateBad.status === 400, updateBad.status)
  const updateUnknown = await updateRoute.fetch(new Request('http://host/api/demiurge/agent-update', {
    method: 'POST', body: JSON.stringify({ agent: { id: 'custom', command: 'my-agent', args: [], env: {} } }),
  }))
  check('update refuses a custom agent with no known update command',
    updateUnknown.status === 400 && /no update command/.test(String((await updateUnknown.json())?.error)),
    updateUnknown.status)

  const loginRoute = routes.get('/api/demiurge/agent-login')
  check('the login route is a buffered POST',
    loginRoute?.methods?.[0] === 'POST' && loginRoute?.requestBody === 'buffered', [...routes.keys()])
  const loginNone = await loginRoute.fetch(new Request('http://host/api/demiurge/agent-login', {
    method: 'POST', body: JSON.stringify({ agent: { id: 'custom', command: 'my-agent', args: [], env: {} } }),
  }))
  const loginNonePayload = await loginNone.json()
  check('login refuses a custom agent with no known login command',
    loginNone.status === 400 && /no login command/.test(String(loginNonePayload?.error)), loginNonePayload)

  // Tool mirroring is gone; MCP configuration sync takes its place.
  check('no host tool list is served any more', !routes.has('/api/demiurge/host-tools'),
    [...routes.keys()])
  check('the MCP read and sync routes are registered',
    routes.get('/api/demiurge/mcp')?.methods?.[0] === 'GET'
    && routes.get('/api/demiurge/mcp/sync')?.methods?.[0] === 'POST', [...routes.keys()])

  // The picker reads both the deactivated ids and the settings order in one call.
  const modelStateRoute = routes.get('/api/demiurge/models/disabled')
  const modelState = await (await modelStateRoute.fetch(
    new Request('http://host/api/demiurge/models/disabled'))).json()
  check('the model state route serves saved order beside deactivated ids',
    modelStateRoute?.methods?.[0] === 'GET'
    && modelState?.disabled?.['qoder-cn']?.[0] === 'model-x'
    && modelState?.order?.['qoder-cn']?.[0] === 'model-b'
    && modelState?.order?.['qoder-cn']?.[1] === 'model-a', modelState)
  rmSync(hostCheckDir, { recursive: true, force: true })
}

// The Host moved the model catalog from `sessionController.modelCatalog()` to
// `modelController.catalog()`; the selector has to read whichever one this Host
// registers, or every external route looks unregistered.
{
  const routesFor = (services) => {
    let adapter = null
    const routes = new Map()
    const effect = (fn) => typeof fn === 'function' ? fn() : undefined
    const ctx = {
      logger: { info() {}, debug() {} },
      llm: {
        listProviders: () => adapter ? [{ id: 'codex-native' }] : [],
        registerAdapter(_providers, value) { adapter = value; return () => {} },
      },
      on() { return () => {} },
      effect,
      inject() {},
      ...services,
    }
    // Only the connection scope matters here: it is where the routes live.
    ctx.inject = (names, callback) => {
      if (names.length === 1 && names[0] === 'connection') {
        callback({
          connection: { fetch: { register(value) { routes.set(value.path, value); return () => {} } } },
          get(name) { return this[name] },
          effect,
        })
      }
    }
    const catDir = mkdtempSync(join(tmpdir(), 'demiurge-host-cat-'))
    apply(ctx, {
      providerId: 'codex-native',
      ledgerPath: join(catDir, 'ledger.jsonl'),
      mcpHubPath: join(catDir, 'mcp-hub.json'),
      workspaceGraphsDir: join(catDir, 'workspace-graphs'),
      handoffCacheDir: join(catDir, 'handoff-cache'),
    })
    return routes
  }
  const readAgents = async (routes) => (await (await routes.get('/api/demiurge/agents')
    .fetch(new Request('http://host/api/demiurge/agents'))).json())
  const catalog = { groups: [{ id: 'codex-native', models: [{ id: 'gpt-test', name: 'GPT Test' }] }] }

  const live = await readAgents(routesFor({ modelController: { catalog: async () => catalog } }))
  check('the modelController catalog marks a registered route routable',
    (live.agents ?? []).every((agent) => agent.routable === true), live)
  check('the modelController catalog supplies the model list',
    live.agents?.[0]?.models?.[0]?.id === 'gpt-test', live)
  check('a readable catalog is reported to the client', live.catalog === true, live)

  const absent = await readAgents(routesFor({}))
  check('missing DSH 0.3 modelController reports catalog as unavailable', absent.catalog === false, absent)
}

// Session-level MCP injection: the route only accepts a target this plugin
// starts and a variant that still exists, and the selection survives a reload.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-mcp-inject-'))
  const routes = new Map()
  const effect = (fn) => typeof fn === 'function' ? fn() : undefined
  const ctx = {
    logger: { info() {}, debug() {} },
    llm: { listProviders: () => [], registerAdapter() { return () => {} } },
    on() { return () => {} },
    effect,
    inject(names, callback) {
      if (names.length === 1 && names[0] === 'connection') {
        callback({
          connection: { fetch: { register(value) { routes.set(value.path, value); return () => {} } } },
          get(name) { return this[name] },
          effect,
        })
      }
    },
  }
  apply(ctx, {
    providerId: 'codex-native',
    ledgerPath: join(dir, 'ledger.jsonl'),
    mcpInjectPath: join(dir, 'inject.json'),
    mcpHubPath: join(dir, 'mcp-hub.json'),
    workspaceGraphsDir: join(dir, 'workspace-graphs'),
    handoffCacheDir: join(dir, 'handoff-cache'),
  })
  const route = routes.get('/api/demiurge/mcp/inject')
  check('the injection route is registered', route?.methods?.[0] === 'POST', [...routes.keys()])

  const post = (body) => route.fetch(new Request('http://host/api/demiurge/mcp/inject', {
    method: 'POST',
    body: JSON.stringify(body),
  }))
  const refused = await post({ target: 'claude', key: 'anything:0000', enabled: true })
  check('a target the plugin does not start is refused', refused.status === 400, await refused.text())
  const stale = await post({ target: 'codex', key: 'nothing:0000', enabled: true })
  check('a variant that no longer exists is refused', stale.status === 400, await stale.text())

  const read = await (await routes.get('/api/demiurge/mcp')
    .fetch(new Request('http://host/api/demiurge/mcp'))).json()
  check('the read route reports which targets can be injected into',
    read?.inject?.targets?.codex?.applicable === true
    && read?.inject?.targets?.claude?.applicable === false
    && typeof read?.inject?.selected === 'object', read?.inject)

  const { readInjectState, writeInjectSelection } = await import('../lib/mcp/inject.mjs')
  const file = join(dir, 'inject.json')
  writeInjectSelection(file, { target: 'codex', key: 'zotero:aaa', enabled: true })
  writeInjectSelection(file, { target: 'agy', key: 'zotero:bbb', enabled: true })
  const dropped = writeInjectSelection(file, { target: 'agy', key: 'zotero:bbb', enabled: false })
  check('a selection is written, read back and can be dropped again',
    dropped.selected.length === 0
    && JSON.stringify(readInjectState(file).targets) === JSON.stringify({ codex: ['zotero:aaa'] }),
    readInjectState(file))
  writeFileSync(join(dir, 'broken.json'), '{not json')
  check('a missing or broken selection file reads as nothing',
    JSON.stringify(readInjectState(join(dir, 'missing.json')).targets) === '{}'
    && JSON.stringify(readInjectState(join(dir, 'broken.json')).targets) === '{}', null)
  rmSync(dir, { recursive: true, force: true })
}

// The servers the settings page injects reach the thread as a config override,
// so the user's own config.toml is never touched.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-host-mcp-inject-'))
  const seen = []
  const { adapter } = makeAdapter(dir, { mode: 'full-turn' }, {}, {
    options: { mcpConfigFor: () => ({ mcp_servers: { zotero: { command: 'node', args: ['server.js'] } } }) },
    onRequest: (method, params) => seen.push({ method, params }),
  })
  await run(adapter)
  const started = seen.find((entry) => entry.method === 'thread/start')
  check('an injected server reaches thread/start as a config override',
    started?.params?.config?.mcp_servers?.zotero?.command === 'node', started?.params?.config)
  const ledger = entries(join(dir, 'ledger.jsonl'))
  check('the injection is audited by count, never by spec',
    ledger.some((entry) => entry.kind === 'mcp-inject' && entry.count === 1),
    ledger.map((entry) => entry.kind))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// MCP tool detection: the browser names variant keys; the route resolves the
// raw definition from a DSH profile, probes it, and returns names only.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-host-mcp-tools-'))
  const profileDir = join(dir, 'profile')
  mkdirSync(profileDir, { recursive: true })
  const fixture = join(dir, 'fixture.mjs')
  writeFileSync(fixture, [
    "let buffer = ''",
    "process.stdin.setEncoding('utf8')",
    "const send = (message) => process.stdout.write(JSON.stringify(message) + '\\n')",
    "process.stdin.on('data', (chunk) => {",
    "  buffer += chunk",
    "  let newline",
    "  while ((newline = buffer.indexOf('\\n')) >= 0) {",
    "    const line = buffer.slice(0, newline).trim()",
    "    buffer = buffer.slice(newline + 1)",
    "    if (!line) continue",
    "    let message",
    "    try { message = JSON.parse(line) } catch { continue }",
    "    if (message.method === 'initialize') send({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} } } })",
    "    else if (message.method === 'tools/list') send({ jsonrpc: '2.0', id: message.id, result: { tools: [{ name: 'fixture_tool_one' }, { name: 'fixture_tool_two' }] } })",
    "  }",
    "})",
    "process.stdin.on('end', () => process.exit(0))",
  ].join('\n'))
  writeFileSync(join(profileDir, 'cordis.patch.yml'), [
    '- insert:',
    '    - id: mcp-probe-fixture',
    '      name: "@deepseek-ai/dsh-mcp-client"',
    '      config:',
    '        serverName: probe-fixture',
    '        transport: stdio',
    `        command: ${JSON.stringify(process.execPath)}`,
    '        args:',
    `          - ${JSON.stringify(fixture)}`,
    '',
  ].join('\n'))
  const routes = new Map()
  const effect = (fn) => typeof fn === 'function' ? fn() : undefined
  const ctx = {
    logger: { info() {}, debug() {} },
    llm: { listProviders: () => [], registerAdapter() { return () => {} } },
    on() { return () => {} },
    effect,
    inject(names, callback) {
      if (names.length === 1 && names[0] === 'connection') {
        callback({
          connection: { fetch: { register(value) { routes.set(value.path, value); return () => {} } } },
          get(name) { return this[name] },
          effect,
        })
      }
    },
  }
  apply(ctx, {
    providerId: 'codex-native',
    dshProfileDir: profileDir,
    codexEnabled: false,
    ledgerPath: join(dir, 'ledger.jsonl'),
    mcpInjectPath: join(dir, 'inject.json'),
    mcpHubPath: join(dir, 'mcp-hub.json'),
    agentChecksPath: join(dir, 'checks.json'),
    workspaceGraphsDir: join(dir, 'workspace-graphs'),
    handoffCacheDir: join(dir, 'handoff-cache'),
  })
  const toolsRoute = routes.get('/api/demiurge/mcp/tools')
  check('the MCP tools route is registered as a buffered POST',
    toolsRoute?.methods?.[0] === 'POST' && toolsRoute?.requestBody === 'buffered', [...routes.keys()])
  const mcp = await (await routes.get('/api/demiurge/mcp')
    .fetch(new Request('http://host/api/demiurge/mcp'))).json()
  const server = mcp.servers.find((entry) => entry.id === 'probe-fixture')
  check('the configured DSH profile is read as a source in the host snapshot',
    server?.sources?.some((source) => source.target === 'dsh' && source.enabled === true), server)
  const postTools = (body) => toolsRoute.fetch(new Request('http://host/api/demiurge/mcp/tools', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
  const probed = await postTools({ keys: [server.key] })
  const probedPayload = await probed.json()
  check('the tools route resolves the key server-side and returns only tool names',
    probed.status === 200 && probedPayload.ok === true
    && JSON.stringify(probedPayload.tools) === JSON.stringify(['fixture_tool_one', 'fixture_tool_two'])
    && probedPayload.count === 2 && probedPayload.source === 'dsh' && probedPayload.key === server.key,
    probedPayload)
  const cached = await (await postTools({ keys: [server.key] })).json()
  check('repeated tool detection uses the server-side cache', cached.ok === true && cached.cached === true, cached)
  const badBody = await postTools('{not json')
  check('the tools route rejects invalid JSON', badBody.status === 400, await badBody.text())
  const emptyKeys = await postTools({ keys: [] })
  check('the tools route requires at least one variant key', emptyKeys.status === 400, await emptyKeys.text())
  const stale = await postTools({ keys: ['probe-fixture:0000000000000000'] })
  check('the tools route rejects a variant that no longer exists', stale.status === 404, await stale.text())
  rmSync(dir, { recursive: true, force: true })
}

// Runtime Logs & Diagnostics route (`/api/demiurge/logs`): filter by level/module, sanitized export & clear.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-logs-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const routes = new Map()
  const effect = (fn) => typeof fn === 'function' ? fn() : undefined
  const ctx = {
    logger: { info() {}, debug() {} },
    llm: { listProviders: () => [], registerAdapter() { return () => {} } },
    on() { return () => {} },
    effect,
    inject(names, callback) {
      if (names.length === 1 && names[0] === 'connection') {
        callback({
          connection: { fetch: { register(value) { routes.set(value.path, value); return () => {} } } },
          get(name) { return this[name] },
          effect,
        })
      }
    },
  }
  apply(ctx, {
    providerId: 'codex-native',
    ledgerPath: ledgerFile,
    mcpHubPath: join(dir, 'mcp-hub.json'),
    workspaceGraphsDir: join(dir, 'workspace-graphs'),
    handoffCacheDir: join(dir, 'handoff-cache'),
  })
  const clientErrRoute = routes.get('/api/demiurge/client-error')
  const logsRoute = routes.get('/api/demiurge/logs')
  check('the logs route is registered as buffered GET+POST',
    logsRoute?.requestBody === 'buffered' && logsRoute?.methods?.includes('GET') && logsRoute?.methods?.includes('POST'),
    logsRoute)

  // Seed one client error containing a mock secret token to verify redaction.
  await clientErrRoute.fetch(new Request('http://host/api/demiurge/client-error', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ seat: 'ws-canvas', message: 'boom Bearer secretToken123456 sk-abcdef123456' }),
  }))

  const errList = await (await logsRoute.fetch(new Request('http://host/api/demiurge/logs?level=error&module=client'))).json()
  check('logs route filters client error entries accurately',
    errList.ok === true && errList.counts.error >= 1 && errList.entries.some((e) => e.kind === 'client-error' && e.level === 'error' && e.module === 'client'),
    errList)

  const exported = await (await logsRoute.fetch(new Request('http://host/api/demiurge/logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'export' }),
  }))).json()
  check('diagnostic export redacts Bearer tokens and sk- keys',
    exported.ok === true && typeof exported.report === 'string'
    && !exported.report.includes('secretToken123456') && !exported.report.includes('sk-abcdef123456')
    && exported.report.includes('[REDACTED]'),
    exported)

  const cleared = await (await logsRoute.fetch(new Request('http://host/api/demiurge/logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'clear' }),
  }))).json()
  check('logs clear resets ledger and writes a clear marker',
    cleared.ok === true && cleared.counts.total === 1 && cleared.entries[0]?.kind === 'ledger-cleared',
    cleared)

  rmSync(dir, { recursive: true, force: true })
}

if (failures > 0) process.exitCode = 1
else console.log('host: ok')
