// Unit & integration tests for Project Context Scoper (Dynamic Per-Project MCP & Skills Loading):
//   - Token estimation (CJK/Latin, 500-char catalog truncation, MCP tool schema estimation)
//   - Read-only cross-tool skill discovery (bundle + flat + symlink cycle defense)
//   - ScopeStore persistence, upward path matching (subdir/worktree), inherit/allowlist/denylist,
//     reserved nodeOverride slot, and DSH 0.4 `environments.mainDirectory` resolution
//   - Native `skills.registerProvider` overlay masking (`modelInvocable: false`) & coexistence with `dsh-skills-manager`
//   - Native `agent.ctx.tools.restrict({ deny })` hot-swap + mid-turn defer + protected tool guard (`run_code`, `ws_*`)
//   - End-to-end `/api/demiurge/context-scope` GET/POST route & token savings calculation

import assert from 'node:assert/strict'
import { register } from 'node:module'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const llmStubUrl = 'data:text/javascript;base64,' + Buffer.from(`
export class LlmAdapter {
  providerInfo(provider) { return { id: provider, name: provider } }
  listModels() { return Promise.resolve([]) }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
}
export class LlmError extends Error {}
export const EMPTY_RESPONSE_CODE = 'EMPTY_RESPONSE'
export const LLM_FAILURE_CODES = {}
export function ToolCallId(id) { return id }
export function attributionHeaders() { return {} }
`).toString('base64')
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
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(llmStubUrl)}, shortCircuit: true }
  if (specifier === '@deepseek-ai/schemastery') return { url: ${JSON.stringify(schemaStubUrl)}, shortCircuit: true }
  if (specifier === '@agentclientprotocol/sdk') return { url: ${JSON.stringify(acpStubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`
register('data:text/javascript;base64,' + Buffer.from(loaderSource).toString('base64'), pathToFileURL(`${here}/`))

const { apply } = await import('../lib/index.js')
const { estimateMcpServerTokens, estimateSkillCatalogTokens, estimateTokens, truncateCatalogDescription } = await import('../lib/context-scope/token-estimate.mjs')
const { discoverSkills, parseSkillFrontmatter, scanSkillRoot } = await import('../lib/context-scope/skill-discovery.mjs')
const { ContextScopeStore, evaluateMcpServerEnabled, evaluateSkillEnabled, resolveWorkspaceMainDir } = await import('../lib/context-scope/scope-store.mjs')
const { SkillScopeRuntime, buildSkillProviderCandidates } = await import('../lib/context-scope/skill-provider.mjs')
const { McpSessionScoper, collectKnownMcpServers, computeDeniedMcpToolsForCwd, filterExternalMcpServersForCwd } = await import('../lib/context-scope/mcp-scoper.mjs')

// 1. Token estimation & catalog description truncation
{
  assert.equal(estimateTokens(''), 0)
  assert.ok(estimateTokens('中文技能描述') >= 6)
  assert.ok(estimateTokens('hello world testing') >= 3)
  const longDesc = 'a'.repeat(600)
  const trunc = truncateCatalogDescription(longDesc)
  assert.equal(trunc.length, 500)
  assert.ok(trunc.endsWith('...'))
  assert.ok(estimateSkillCatalogTokens('doc-writing', '中文文档排版技能') > 10)
  assert.ok(estimateMcpServerTokens([{ name: 'search', description: 'Search docs', inputSchema: { type: 'object', properties: { q: { type: 'string' } } } }]) > 30)
}

// 2. Read-only discovery, frontmatter parsing & symlink cycle protection
{
  const root = mkdtempSync(join(tmpdir(), 'demiurge-scope-disc-'))
  const homeDir = join(root, 'home')
  const projDir = join(root, 'proj-a')
  const dshSkillDir = join(homeDir, '.dsh', 'skills', 'alpha-skill')
  const claudeSkillDir = join(homeDir, '.claude', 'skills', 'beta-claude')
  const projSkillDir = join(projDir, '.dsh', 'skills', 'gamma-proj')
  mkdirSync(dshSkillDir, { recursive: true })
  mkdirSync(claudeSkillDir, { recursive: true })
  mkdirSync(projSkillDir, { recursive: true })

  writeFileSync(join(dshSkillDir, 'SKILL.md'), '---\nname: alpha-skill\ndescription: "Global DSH skill"\n---\nAlpha body\n')
  writeFileSync(join(homeDir, '.dsh', 'skills', 'flat-note.md'), '---\ndescription: |\n  Multi-line flat skill\n---\nFlat body\n')
  writeFileSync(join(claudeSkillDir, 'SKILL.md'), '---\nname: beta-claude\ndescription: Claude external skill\n---\nBeta body\n')
  writeFileSync(join(projSkillDir, 'SKILL.md'), '---\nname: gamma-proj\ndescription: Project-only skill\n---\nGamma body\n')

  // Create a symlink cycle inside `.dsh/skills` to verify scan terminates safely.
  try {
    symlinkSync(join(homeDir, '.dsh', 'skills'), join(homeDir, '.dsh', 'skills', 'loop-link'))
  } catch { /* ignore on restricted platforms */ }

  const rawScan = scanSkillRoot(join(homeDir, '.dsh', 'skills'))
  assert.equal(rawScan.exists, true)
  assert.ok(rawScan.entries.some((e) => e.entryName === 'alpha-skill' && e.kind === 'bundle'))
  assert.ok(rawScan.entries.some((e) => e.entryName === 'flat-note' && e.kind === 'flat'))

  const fm = parseSkillFrontmatter('---\nname: demo\ndescription: >\n  line one\n  line two\n---\nBody text')
  assert.equal(fm.frontmatter.name, 'demo')
  assert.equal(fm.frontmatter.description, 'line one line two')
  assert.equal(fm.body, 'Body text')

  const disc = discoverSkills({ projectDir: projDir, home: homeDir, env: {} })
  const keys = new Set(disc.skills.map((s) => s.key))
  assert.ok(keys.has('user-dsh:alpha-skill'))
  assert.ok(keys.has('user-dsh:flat-note'))
  assert.ok(keys.has('claude:beta-claude'))
  assert.ok(keys.has('project-dsh:gamma-proj'))

  // 3. ScopeStore persistence, upward matching, DSH 0.4 workspace mainDirectory & skill provider masking
  const storePath = join(root, 'project-scopes.json')
  const st = new ContextScopeStore({ filePath: storePath })
  assert.equal(resolveWorkspaceMainDir({
    environments: { mainDirectory: (id) => (id === 'env-1' ? '/work/v4-proj' : '') },
  }, { id: 'ws-1', defaultEnvironmentId: 'env-1' }), '/work/v4-proj')

  // Default inherit: native user-dsh & project-dsh enabled, external claude disabled
  const alpha = disc.skills.find((s) => s.key === 'user-dsh:alpha-skill')
  const beta = disc.skills.find((s) => s.key === 'claude:beta-claude')
  assert.equal(evaluateSkillEnabled(alpha, { globalSkills: st.getState().global.skills }).enabled, true)
  assert.equal(evaluateSkillEnabled(beta, { globalSkills: st.getState().global.skills }).enabled, false)

  // Project A switches to allowlist keeping ONLY gamma-proj & beta-claude (masking native alpha-skill & flat-note!)
  st.updateProject(projDir, {
    workspaceId: 'ws-a',
    title: 'Project A',
    skills: { mode: 'allowlist', enabledSkillKeys: ['project-dsh:gamma-proj', 'claude:beta-claude'], disabledSkillKeys: [] },
    mcp: { mode: 'allowlist', enabledServerIds: ['dsh:context7'], disabledServerIds: [] },
  })
  // Upward subdir match works for nested folders / worktrees
  const matched = st.findProjectPolicyForCwd(join(projDir, 'packages', 'web'))
  assert.ok(matched && matched.policy.skills.mode === 'allowlist')

  // Reserved per-node override takes precedence over project policy
  const nodeOver = evaluateSkillEnabled(alpha, {
    globalSkills: st.getState().global.skills,
    projectPolicy: matched.policy,
    nodeOverride: { skills: { enabledSkillKeys: ['user-dsh:alpha-skill'] } },
  })
  assert.equal(nodeOver.enabled, true)

  // Skill provider candidates: disabled native skills MUST emit higher-priority `modelInvocable: false` overlays!
  const cands = buildSkillProviderCandidates({ scopeStore: st, cwd: projDir, home: homeDir, env: {} })
  const alphaOverlay = cands.find((c) => c.name === 'alpha-skill')
  assert.ok(alphaOverlay, 'disabled native skill must emit masking overlay')
  assert.equal(alphaOverlay.invocation.modelInvocable, false)
  assert.equal(alphaOverlay.invocation.userInvocable, false)
  assert.ok(alphaOverlay.rank < 400, 'masking overlay rank must outrank native user-dsh (400)')

  const betaCand = cands.find((c) => c.name === 'beta-claude')
  assert.ok(betaCand && betaCand.invocation.modelInvocable === true, 'enabled external claude skill must be provided')

  // Coexistence with `dsh-skills-manager`: no overlays emitted for unconfigured project (inherit),
  // but explicit project allowlist emits `rank - 2` overlays without colliding with `rank - 1`.
  const coexUnconfigured = buildSkillProviderCandidates({ scopeStore: st, cwd: join(root, 'other-proj'), externalManagerActive: true, home: homeDir, env: {} })
  assert.equal(coexUnconfigured.length, 0, 'coexistence mode must yield global toggles when project has no override')
  const coexConfigured = buildSkillProviderCandidates({ scopeStore: st, cwd: projDir, externalManagerActive: true, home: homeDir, env: {} })
  const alphaCoex = coexConfigured.find((c) => c.name === 'alpha-skill')
  assert.ok(alphaCoex && alphaCoex.rank === 398, 'coexistence project override must use rank - 2 (398)')

  // 4. MCP scoper: computeDeniedMcpToolsForCwd, protected tools guard & live hot-swap defer on running turns
  const servers = [
    { id: 'dsh:context7', name: 'context7', toolNames: ['mcp__context7__query_docs'] },
    { id: 'dsh:playwright', name: 'playwright', toolNames: ['mcp__playwright__navigate', 'run_code', 'ws_propose_plan'] },
    { id: 'hub:github:123', name: 'github', toolNames: ['github__list_issues'] },
  ]
  const denied = computeDeniedMcpToolsForCwd({ scopeStore: st, cwd: projDir, servers })
  assert.deepEqual(denied.deniedTools, ['github__list_issues', 'mcp__playwright__navigate'])
  assert.ok(!denied.deniedTools.includes('run_code'), 'must NEVER deny reserved run_code')
  assert.ok(!denied.deniedTools.includes('ws_propose_plan'), 'must NEVER deny canvas orchestration tools')

  const filteredExt = filterExternalMcpServersForCwd({
    scopeStore: st,
    cwd: projDir,
    entries: [{ key: 'github:123', id: 'github' }, { scopeId: 'dsh:context7', id: 'context7' }],
  })
  assert.deepEqual(filteredExt.map((x) => x.id), ['context7'])
  assert.equal(evaluateMcpServerEnabled('dsh:context7', { globalMcp: st.getState().global.mcp, projectPolicy: matched.policy }), true)
  assert.equal(evaluateMcpServerEnabled('dsh:playwright', { globalMcp: st.getState().global.mcp, projectPolicy: matched.policy }), false)

  // Live McpSessionScoper defers hot-swap while agent is mid-turn running, applies on `agent/turn-stopping`
  const listeners = new Map()
  const restrictCalls = []
  let disposedCount = 0
  const fakeAgent = {
    id: 'ag-1',
    cwd: projDir,
    status: 'idle',
    ctx: {
      tools: {
        restrict(filter) {
          restrictCalls.push([...filter.deny])
          return () => { disposedCount += 1 }
        },
      },
    },
  }
  const fakeHostCtx = {
    tools: {
      getAll: () => [
        { name: 'mcp__context7__query_docs', description: 'docs' },
        { name: 'mcp__playwright__navigate', description: 'nav' },
      ],
    },
    mcpManager: {
      list: () => [{ name: 'context7', status: 'connected' }, { name: 'playwright', status: 'connected' }],
    },
    on(event, fn) {
      listeners.set(event, fn)
      return () => { listeners.delete(event) }
    },
    effect(fn) { return fn() },
  }
  const scoper = new McpSessionScoper({ ctx: fakeHostCtx, scopeStore: st })
  scoper.attach()
  listeners.get('agent/created')({ agent: fakeAgent })
  assert.deepEqual(restrictCalls, [['mcp__playwright__navigate']])

  // DSH 0.4 `mcpManager.list()` returns status objects `{ state: ... }` instead of bare strings.
  const knownObjStatus = collectKnownMcpServers({
    ctx: {
      tools: { getAll: () => [{ name: 'mcp__c7__query', description: 'docs' }] },
      mcpManager: {
        list: () => [
          { name: 'c7', status: { state: 'connected' } },
          { name: 'off', status: { state: 'disabled' } },
          { name: 'broken', status: { state: 'failed', reason: 'load', lastError: 'boom' } },
        ],
      },
    },
  })
  const c7Entry = knownObjStatus.find((s) => s.id === 'dsh:c7')
  const offEntry = knownObjStatus.find((s) => s.id === 'dsh:off')
  const brokenEntry = knownObjStatus.find((s) => s.id === 'dsh:broken')
  assert.equal(c7Entry?.status, 'connected')
  assert.equal(c7Entry?.connected, true)
  assert.equal(offEntry?.status, 'disabled')
  assert.equal(offEntry?.connected, false)
  assert.equal(brokenEntry?.status, 'failed')
  assert.equal(brokenEntry?.connected, false)

  // DSH 0.4 `workingDirectory.get(agent.session)` resolves cwd for ordinary (non-canvas) sessions.
  const wdRestrictCalls = []
  const wdSession = { id: 'plain-chat', header: {} }
  const wdAgent = {
    id: 'plain-chat',
    status: 'idle',
    session: wdSession,
    ctx: {
      tools: {
        restrict(filter) {
          wdRestrictCalls.push([...filter.deny])
          return () => {}
        },
      },
    },
  }
  const wdListeners = new Map()
  const wdScoper = new McpSessionScoper({
    ctx: {
      workingDirectory: { get: (sess) => (sess === wdSession ? projDir : '') },
      tools: {
        getAll: () => [
          { name: 'mcp__context7__query_docs', description: 'docs' },
          { name: 'mcp__playwright__navigate', description: 'nav' },
        ],
      },
      mcpManager: {
        list: () => [
          { name: 'context7', status: { state: 'connected' } },
          { name: 'playwright', status: { state: 'connected' } },
        ],
      },
      on(event, fn) { wdListeners.set(event, fn); return () => wdListeners.delete(event) },
      effect(fn) { return fn() },
    },
    scopeStore: st,
  })
  wdScoper.attach()
  wdListeners.get('agent/created')({ agent: wdAgent })
  assert.deepEqual(wdRestrictCalls, [['mcp__playwright__navigate']], 'ordinary session must resolve cwd via workingDirectory.get(session)')
  wdScoper.dispose()

  // Coexistence detection via DSH 0.4 `pluginManager.listBundles()`
  const rtEnabled = new SkillScopeRuntime({
    ctx: {
      pluginManager: {
        listBundles: () => [{ name: '@michengai/dsh-skills-manager', enabled: true }],
      },
    },
    scopeStore: st,
  })
  assert.equal(rtEnabled.detectExternalSkillsManager(), true)
  const rtDisabled = new SkillScopeRuntime({
    ctx: {
      pluginManager: {
        listBundles: () => [{ name: '@michengai/dsh-skills-manager', enabled: false }],
      },
    },
    scopeStore: st,
  })
  assert.equal(rtDisabled.detectExternalSkillsManager(), false)

  // Mid-turn policy change is deferred until turn-stopping
  fakeAgent.status = 'running'
  st.updateProject(projDir, { mcp: { mode: 'allowlist', enabledServerIds: [], disabledServerIds: [] } })
  scoper.refreshAll({ deferIfRunning: true })
  assert.equal(restrictCalls.length, 1, 'running turn must defer restriction swap')
  fakeAgent.status = 'idle'
  listeners.get('agent/turn-stopping')({ agent: fakeAgent })
  assert.equal(disposedCount, 1, 'previous restriction must be disposed on swap')
  assert.deepEqual(restrictCalls[1], ['mcp__context7__query_docs', 'mcp__playwright__navigate'])
  scoper.dispose()

  rmSync(root, { recursive: true, force: true })
}

// 5. End-to-end `/api/demiurge/context-scope` HTTP route test
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-scope-route-'))
  const projDir = join(dir, 'my-proj')
  mkdirSync(join(projDir, '.dsh', 'skills', 'local-s'), { recursive: true })
  writeFileSync(join(projDir, '.dsh', 'skills', 'local-s', 'SKILL.md'), '---\nname: local-s\ndescription: Local test skill\n---\nBody\n')

  const routes = new Map()
  const effect = (fn) => (typeof fn === 'function' ? fn() : undefined)
  const ctx = {
    logger: { info() {}, debug() {} },
    llm: { listProviders: () => [], registerAdapter() { return () => {} } },
    workspaceRegistry: {
      list: () => [{ id: 'ws-route', title: 'MyProj', defaultEnvironmentId: 'env-r' }],
      get: (id) => (id === 'ws-route' ? { id: 'ws-route', title: 'MyProj', defaultEnvironmentId: 'env-r' } : undefined),
      environments: { mainDirectory: (id) => (id === 'env-r' ? projDir : '') },
    },
    tools: {
      getAll: () => [{ name: 'mcp__demo__ping', description: 'Ping demo server', inputSchema: { type: 'object', properties: {} } }],
    },
    mcpManager: {
      list: () => [{ name: 'demo', status: 'connected' }],
    },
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
    mcpHubPath: join(dir, 'mcp-hub.json'),
    projectScopesPath: join(dir, 'project-scopes.json'),
    workspaceGraphsDir: join(dir, 'workspace-graphs'),
    handoffCacheDir: join(dir, 'handoff-cache'),
  })

  const route = routes.get('/api/demiurge/context-scope')
  assert.ok(route && route.requestBody === 'buffered' && route.methods.includes('GET') && route.methods.includes('POST'))

  const initial = await (await route.fetch(new Request(`http://host/api/demiurge/context-scope?workspaceId=ws-route`))).json()
  assert.equal(initial.ok, true)
  assert.equal(initial.selectedProject?.path, projDir)
  assert.ok(initial.skills.some((s) => s.key === 'project-dsh:local-s' && s.enabled === true))
  assert.ok(initial.mcpServers.some((m) => m.id === 'dsh:demo' && m.enabled === true))

  // Switch project to empty allowlist -> both local-s & demo MCP become disabled & savedTokens > 0
  const updated = await (await route.fetch(new Request('http://host/api/demiurge/context-scope', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      action: 'update-project',
      workspaceId: 'ws-route',
      skills: { mode: 'allowlist', enabledSkillKeys: [], disabledSkillKeys: [] },
      mcp: { mode: 'allowlist', enabledServerIds: [], disabledServerIds: [] },
    }),
  }))).json()
  assert.equal(updated.ok, true)
  assert.equal(updated.tokenBudget.enabledSkillCount, 0)
  assert.equal(updated.tokenBudget.enabledMcpCount, 0)
  assert.ok(updated.tokenBudget.savedTokens > 0, 'disabling skills & MCP must report positive savedTokens')

  // Reset restores inherit mode
  const reset = await (await route.fetch(new Request('http://host/api/demiurge/context-scope', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'reset-project', workspaceId: 'ws-route' }),
  }))).json()
  assert.equal(reset.ok, true)
  assert.equal(reset.selectedProject.configured, false)
  assert.equal(reset.selectedProject.policy.skills.mode, 'inherit')

  rmSync(dir, { recursive: true, force: true })
}

console.log('context-scope: all checks passed')
