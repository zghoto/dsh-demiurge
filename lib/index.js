// dsh-demiurge: one conversation across providers.
//
// Registers the `codex-native` LLM route (a real `codex app-server` with the
// user's own `~/.codex`), plus the tools and commands that make switching
// between providers and delegating to one-shot backends explicit.

import { join } from 'node:path'
import { homedir } from 'node:os'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { delimiter, dirname, basename } from 'node:path'
import z from '@deepseek-ai/schemastery'
import { CodexNativeAdapter } from './codex/adapter.mjs'
import { AcpAdapter } from './acp/adapter.mjs'
import { Ledger } from './codex/ledger.mjs'
import { readMcpSnapshot, specForKey, syncMcpCell } from './mcp/manager.mjs'
import { createMcpToolsCache } from './mcp/tools.mjs'
import { acpServersFor, codexServersFor, injectTargets, readInjectState, writeInjectSelection } from './mcp/inject.mjs'
import { readModelCache, writeModelCache } from './model-cache.mjs'
import { buildInjection, handoffBudget } from './codex/handoff.mjs'
import { describeCodexBin, resolveCodexBin } from './codex/process.mjs'
import { watchHost } from './codex/host-monitor.mjs'
import { decorateAdapter, describeModels, overridesOf } from './model-overrides.mjs'
import { readMinimaxQuota, MINIMAX_WINDOWS } from './minimax-quota.mjs'
import { readOpencodeQuota, OPENCODE_PROVIDER_ID, OPENCODE_WINDOWS } from './opencode-quota.mjs'
import { usageWindowsOf } from './account-quota.mjs'
import { AGENT_TEMPLATES, agentSignatureOf, checkAgentInput, installCommandFor, loginCommandFor, openLoginTerminal, runAgentCheck, templateForAgent } from './acp/agent-check.mjs'
import { readAgentChecks, writeAgentCheck } from './acp/check-store.mjs'
import { checkUpdate } from './acp/updates.mjs'
import { GraphStore } from './graph/store.mjs'
import { projectGraph } from './graph/state.mjs'
import { GraphSseHub } from './graph/sse.mjs'
import { NodeRunner, rootSessionIdOf } from './graph/providers.mjs'
import { clampMaxParallel, GraphScheduler } from './graph/scheduler.mjs'
import { attachGraphObserver } from './graph/observer.mjs'
import { registerGraphRoutes } from './graph/routes.mjs'
import { registerGraphTools } from './graph/tools.mjs'
import { WorkspaceCatalog } from './workspace-graph/catalog.mjs'
import { WorkspaceGraphStore } from './workspace-graph/store.mjs'
import { WorkspaceGraphBridge } from './workspace-graph/bridge.mjs'
import { buildWorkspaceGraphSnapshot, registerWorkspaceGraphRoutes, WorkspaceGraphSseHub } from './workspace-graph/routes.mjs'
import { registerWorkspaceGraphTools } from './workspace-graph/tools.mjs'

/** Provider status for the settings page. `codex --version` once per five minutes. */
const versionCache = new Map()

/** MiniMax token-plan quota: the ACP agent exposes no method, so it comes from
 * the same HTTP calls the CLI's own usage panel makes. Cached briefly; every
 * failure mode resolves to `null`, which hides the badge instead of erroring. */
const MINIMAX_PROVIDER_ID = 'minimax-code'
const MINIMAX_QUOTA_TTL_MS = 300_000
let minimaxQuotaCache = { at: 0, snapshot: null }

async function minimaxQuotaSnapshot() {
  if (Date.now() - minimaxQuotaCache.at < MINIMAX_QUOTA_TTL_MS) return minimaxQuotaCache.snapshot
  const result = await readMinimaxQuota()
  const snapshot = result.status === 'available'
    ? {
        providerId: MINIMAX_PROVIDER_ID,
        ...result.planType === undefined ? {} : { planType: result.planType },
        ...result.primary ? { primary: { ...result.primary, windowDurationMins: MINIMAX_WINDOWS.primaryMins } } : {},
        ...result.secondary ? { secondary: { ...result.secondary, windowDurationMins: MINIMAX_WINDOWS.secondaryMins } } : {},
        updatedAt: new Date().toISOString(),
      }
    : null
  minimaxQuotaCache = { at: Date.now(), snapshot }
  return snapshot
}

/** OpenCode Go ("opg") plan: rolling 5h / weekly / monthly, `percent` = used. */
const OPENCODE_QUOTA_TTL_MS = 300_000
let opencodeQuotaCache = { at: 0, snapshot: null }

async function opencodeQuotaSnapshot() {
  if (Date.now() - opencodeQuotaCache.at < OPENCODE_QUOTA_TTL_MS) return opencodeQuotaCache.snapshot
  const result = await readOpencodeQuota()
  const window = (entry, windowDurationMins) => ({ ...entry, windowDurationMins })
  const snapshot = result.status === 'available'
    ? {
        providerId: OPENCODE_PROVIDER_ID,
        ...result.primary ? { primary: window(result.primary, OPENCODE_WINDOWS.primaryMins) } : {},
        ...result.secondary ? { secondary: window(result.secondary, OPENCODE_WINDOWS.secondaryMins) } : {},
        ...result.tertiary ? { tertiary: window(result.tertiary, OPENCODE_WINDOWS.tertiaryMins) } : {},
        updatedAt: new Date().toISOString(),
      }
    : null
  opencodeQuotaCache = { at: Date.now(), snapshot }
  return snapshot
}

async function codexStatus(cfg) {
  const home = cfg.codexHome ?? process.env.CODEX_HOME ?? join(homedir(), '.codex')
  return {
    version: await codexVersion(cfg.codexBin),
    authenticated: existsSync(join(home, 'auth.json')),
    home,
  }
}

function codexVersion(bin) {
  const key = typeof bin === 'object' && bin !== null ? JSON.stringify(bin) : String(bin ?? 'codex')
  const cached = versionCache.get(key)
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.value
  const value = new Promise((resolve) => {
    let settled = false
    const finish = (result) => { if (settled) return; settled = true; resolve(result ?? null) }
    try {
      const resolved = typeof bin === 'object' && bin !== null ? bin : resolveCodexBin(bin)
      if (!resolved) return finish(null)
      const child = spawn(resolved.command, [...(resolved.prefix ?? []), '--version'], {
        shell: resolved.shell === true,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      let text = ''
      child.stdout?.on('data', (chunk) => { text += String(chunk) })
      child.on('error', () => finish(null))
      child.on('exit', () => finish(text.trim().split(/\r?\n/)[0] || null))
      setTimeout(() => {
        try { child.kill() } catch { /* already gone */ }
        finish(text.trim().split(/\r?\n/)[0] || null)
      }, 3000)
    } catch {
      finish(null)
    }
  })
  versionCache.set(key, { at: Date.now(), value })
  return value
}

/**
 * Windows npm installs `.cmd` shims, and the sandboxed subprocess launcher
 * cannot execute one from a bare argv. Every npm shim ends by running node on a
 * JS entry under `%dp0%`; resolve that entry so the agent starts as node
 * directly instead of going through cmd.exe quoting the launcher does not
 * expose. Non-shims, other platforms and unusual shims keep the original argv.
 */
function shimEntry(program) {
  if (process.platform !== 'win32' || typeof program !== 'string' || program.length === 0) return null
  const shim = resolveShim(program)
  if (shim === null) return null
  let text
  try { text = readFileSync(shim, 'utf8') } catch { return null }
  const match = /"(%dp0%[^"]+\.(?:cjs|mjs|js))"/.exec(text)
  if (!match) return null
  return match[1].replace('%dp0%', dirname(shim)).replaceAll('\\', '/')
}

/**
 * A real node for the shim's JS entry. Electron's main process is not node, so
 * the fallback asks it to behave as one; a PATH `node.exe` is preferred because
 * it keeps `ELECTRON_RUN_AS_NODE` out of the agent's own environment.
 */
function nodeRuntime() {
  for (const directory of (process.env.PATH ?? '').split(delimiter).filter((entry) => entry.length > 0)) {
    const candidate = join(directory, 'node.exe')
    if (existsSync(candidate)) return { command: candidate, env: {} }
  }
  return {
    command: process.env.DSH_NODE_EXECUTABLE ?? process.execPath,
    env: { ELECTRON_RUN_AS_NODE: '1' },
  }
}

/** The `.cmd`/`.bat` npm generated for a bare command name, or null. */
function resolveShim(program) {
  if (/\.(cmd|bat)$/i.test(program)) return existsSync(program) ? program : null
  const directories = /[\\/]/.test(program)
    ? [dirname(program)]
    : (process.env.PATH ?? '').split(delimiter).filter((entry) => entry.length > 0)
  for (const directory of directories) {
    for (const extension of ['.cmd', '.bat']) {
      const candidate = join(directory, basename(program) + extension)
      if (existsSync(candidate)) return candidate
    }
  }
  return null
}

export const name = 'demiurge'
// Only `llm` is a hard dependency: the route is the plugin's reason to exist.
// Everything else is reached through `ctx.inject`, so a host without one of
// them still loads this plugin instead of failing the whole fiber.
export const inject = ['llm']

const DEFAULT_PROVIDER = 'codex-native'

const AgentModelSchema = z.object({
  id: z.string().min(1).required(),
  name: z.string().default(''),
  contextWindow: z.number().default(258_400),
  reasoningEfforts: z.array(z.string()).default([]),
})

const AgentSchema = z.object({
  id: z.string().min(1).required(),
  name: z.string().min(1).required(),
  // Which common-agent template prefilled this route, for install/login hints.
  template: z.any(),
  command: z.string().min(1).required(),
  args: z.array(z.string()).default([]),
  env: z.dict(z.string()).default({}),
  models: z.array(AgentModelSchema).default([]),
  enabled: z.boolean().default(true),
  contextWindow: z.number().default(258_400),
  handoffTokenCap: z.number().default(16_000),
  handoffByteCap: z.number().default(64_000),
  disposeGraceMs: z.number().default(3000),
})

// Existing keys stay opaque so adding the settings page cannot strip the
// native route's configuration. The Codex launch fields and `agents` are
// volatile: the settings page can write them without reloading the plugin.
export const Config = z.object({
  providerId: z.any(),
  // The Codex route is an external CLI this plugin starts, so the settings page
  // may delete it like any other agent: false unregisters the route, and a later
  // write brings it back. Absent means enabled.
  codexEnabled: z.any().volatile(),
  codexBin: z.any().volatile(),
  displayName: z.any().volatile(),
  // Codex account/home knobs, editable from the settings page.
  codexHome: z.any().volatile(),
  codexArgs: z.any().volatile(),
  codexEnv: z.any().volatile(),
  accountAccess: z.any().volatile(),
  // providerId -> modelId -> { contextWindow?, image?, reasoningEfforts? }.
  // Absent or null means "follow the agent's own values". Only fields the route
  // can actually apply are honoured: `codex-native` exposes none, because its
  // `model/list` has no window and `turn/start` has no such knob.
  modelOverrides: z.any().volatile(),
  // providerId -> modelId[] the settings page switched off. A deactivated model
  // stays in the catalog and in the settings list, but the picker hides it.
  modelDisabled: z.any().volatile(),
  // providerId -> modelId[] in the order the settings page put them; models not
  // named here follow in catalog order.
  modelOrder: z.any().volatile(),
  // MCP server ids in the order the settings page put them; servers not named
  // here follow in backend order.
  mcpOrder: z.any().volatile(),
  contextWindow: z.any(),
  handoffTokenCap: z.any(),
  handoffByteCap: z.any(),
  mirrorTools: z.any(),
  // On by default. A live steer reaches the agent inside the running turn; the
  // Host keeps its copy in `next-step` and runs one more step for it, which the
  // adapter answers with a note instead of asking the agent again. Set false to
  // leave a steer where the Host put it, one step late.
  liveSteer: z.any(),
  sandbox: z.any(),
  approvalPolicy: z.any(),
  idleTimeoutMs: z.any(),
  turnTimeoutMs: z.any(),
  disposeGraceMs: z.any(),
  acpIdleShutdownMs: z.any(),
  // How long a turn watches for an agent that resolves its prompt and then
  // keeps talking. Anything that arrives in that window keeps the turn open.
  acpSettleGraceMs: z.any(),
  hostHeapGuardMb: z.any(),
  hostHealthIntervalMs: z.any(),
  hostStallMs: z.any(),
  hostHeapStepMb: z.any(),
  ledgerPath: z.any(),
  threadStorePath: z.any(),
  approvalStorePath: z.any(),
  // Where the settings page's last fetched model list per route is kept.
  modelCachePath: z.any(),
  // Last readiness check per ACP agent command line, so reopening the page
  // still shows what was checked.
  agentChecksPath: z.any(),
  // Per-account config directories for ACP CLIs that isolate accounts with
  // --config-dir (Qoder); one subdirectory per provider id.
  agentAccountsDir: z.any(),
  // Which MCP variants the settings page hands to each agent's sessions.
  mcpInjectPath: z.any(),
  // Optional override for the DSH profile whose MCP rows are read as a source.
  // Auto-detected from the running profile when absent.
  dshProfileDir: z.any(),
  // Visual delegation blueprint: max concurrent nodes (1..8, default 3) and storage dir.
  graphMaxParallel: z.any().volatile(),
  graphsDir: z.any(),
  backends: z.any(),
  agents: z.array(AgentSchema).default([]).volatile(),
})

function agentsOf(config) {
  const value = config?.agents
  if (Array.isArray(value)) return value
  if (value && typeof value.get === 'function') return value.get() ?? []
  return []
}

/** Resolved configuration with every default applied. */
function resolveConfig(config = {}) {
  const read = value => typeof value?.get === 'function' ? value.get() : value
  const bin = read(config.codexBin)
  const home = read(config.codexHome)
  const env = read(config.codexEnv)
  return {
    providerId: config.providerId ?? DEFAULT_PROVIDER,
    // A path must be a string. The settings projection can hand back an empty
    // object for an unset `any()` field, which is not a path and used to reach
    // the executable lookup as `{}`.
    codexEnabled: config.codexEnabled !== false,
    codexBin: typeof bin === 'string' ? bin.trim() || null : null,
    displayName: typeof config.displayName === 'string' && config.displayName.length > 0 ? config.displayName : 'Codex',
    // null writes no CODEX_HOME, so the user's own ~/.codex is inherited.
    codexHome: typeof home === 'string' && home.length > 0 ? home : null,
    // Extra args appended to `codex app-server`, and extra child environment.
    codexArgs: Array.isArray(config.codexArgs) ? config.codexArgs : [],
    codexEnv: env && typeof env === 'object' ? env : {},
    // Whether the composer reads this account's quota/plan from the CLI.
    accountAccess: config.accountAccess !== false,
    contextWindow: config.contextWindow ?? 258_400,
    handoffTokenCap: config.handoffTokenCap ?? 16_000,
    handoffByteCap: config.handoffByteCap ?? 64_000,
    mirrorTools: config.mirrorTools !== false,
    liveSteer: config.liveSteer !== false,
    sandbox: config.sandbox ?? null,
    // null follows ~/.codex; otherwise never | on-request | unless-trusted.
    approvalPolicy: config.approvalPolicy ?? null,
    idleTimeoutMs: config.idleTimeoutMs ?? 120_000,
    turnTimeoutMs: config.turnTimeoutMs ?? 600_000,
    disposeGraceMs: config.disposeGraceMs ?? 3000,
    acpIdleShutdownMs: config.acpIdleShutdownMs ?? 600_000,
    acpSettleGraceMs: config.acpSettleGraceMs ?? 1000,
    // Refuse a new Codex turn above this host heap usage instead of letting V8
    // hit a hard out-of-memory exit. 0 disables the guard.
    hostHeapGuardMb: config.hostHeapGuardMb ?? 3072,
    // Host health sampling. 0 for hostHealthIntervalMs disables the sampler.
    hostHealthIntervalMs: config.hostHealthIntervalMs ?? 30_000,
    hostStallMs: config.hostStallMs ?? 500,
    hostHeapStepMb: config.hostHeapStepMb ?? 256,
    ledgerPath: config.ledgerPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'ledger.jsonl'),
    // Session -> Codex thread mapping. Without a file the mapping dies with the
    // process, and a restart silently starts a fresh Codex thread.
    threadStorePath: config.threadStorePath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'threads.json'),
    // Session-scoped native CLI approval grants. null uses
    // $DSH_HOME/backend-bridge/approvals.json.
    approvalStorePath: config.approvalStorePath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'approvals.json'),
    modelCachePath: config.modelCachePath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'models.json'),
    agentChecksPath: config.agentChecksPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'agent-checks.json'),
    agentAccountsDir: config.agentAccountsDir
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'accounts'),
    // Session-level MCP injection: which variants each agent's sessions get.
    mcpInjectPath: config.mcpInjectPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'mcp-inject.json'),
    // Visual delegation blueprint concurrency (1..8, default 3) and per-session storage directory.
    graphMaxParallel: clampMaxParallel(read(config.graphMaxParallel) ?? 3),
    graphsDir: config.graphsDir
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'backend-bridge', 'graphs'),
    agents: agentsOf(config),
  }
}

/** Named routes, so `/backend codex` means something without typing provider ids. */
const DEFAULT_BACKENDS = {
  deepseek: { provider: 'deepseek-official', label: 'DeepSeek' },
  agy: { provider: 'antigravity', label: 'Antigravity' },
  codex: { provider: 'openai-codex', label: 'Codex (subscription HTTP)' },
  'codex-native': { provider: DEFAULT_PROVIDER, label: 'Codex (native CLI)' },
}

export function apply(ctx, config) {
  const cfg = resolveConfig(config)
  const ledger = new Ledger(cfg.ledgerPath)
  const log = (message) => ctx.logger?.info?.(`[${name}] ${message}`)
  // Read live: deleting or restoring the Codex route from the settings page has
  // to reach the next registration check without a restart.
  const codexEnabledNow = () => config?.codexEnabled !== false
  const liveCfg = () => ({
    ...cfg,
    agents: agentsOf(config),
    codexEnabled: codexEnabledNow(),
    graphMaxParallel: clampMaxParallel(
      typeof config?.graphMaxParallel?.get === 'function'
        ? config.graphMaxParallel.get()
        : (config?.graphMaxParallel ?? cfg.graphMaxParallel ?? 3),
    ),
  })
  // Native actions only use the saved executable and account, never a browser-supplied shell command.
  const nativeAgent = () => ({
    id: cfg.providerId, name: 'Codex', template: 'codex', args: [],
    command: cfg.codexBin || (process.platform === 'win32' ? 'codex' : describeCodexBin(null)) || 'codex',
    env: { CODEX_HOME: cfg.codexHome || cfg.codexEnv.CODEX_HOME },
  })
  const actionAgent = raw => raw?.template === 'codex'
    ? (raw.id === cfg.providerId ? checkAgentInput(nativeAgent()) : null) : checkAgentInput(raw)
  // Session-level MCP injection, read live so a settings-page change reaches the
  // next session without a restart. A failure only costs the injection.
  const injectSelection = () => readInjectState(cfg.mcpInjectPath)
  const mcpConfigFor = () => {
    try {
      return codexServersFor(liveCfg(), injectSelection())
    } catch (error) {
      ledger.record({ kind: 'mcp-inject-failed', target: 'codex', error: String(error?.message ?? error).slice(0, 300) })
      return null
    }
  }
  const mcpServersFor = (agent, capabilities) => {
    try {
      return acpServersFor(liveCfg(), injectSelection(), agent, capabilities)
    } catch (error) {
      ledger.record({ kind: 'mcp-inject-failed', provider: String(agent?.id ?? ''), error: String(error?.message ?? error).slice(0, 300) })
      return []
    }
  }
  // Stored per-model overrides, read live so a settings-page write applies to the
  // next catalog read and the next turn without a restart.
  const overridesFor = (provider) => overridesOf(config, provider)
  // Models the settings page deactivated, read live so a saved change reaches
  // the picker on its next open without a restart.
  const disabledModels = () => {
    const all = config?.modelDisabled
    if (!all || typeof all !== 'object') return {}
    const map = {}
    for (const [provider, ids] of Object.entries(all)) {
      if (!Array.isArray(ids)) continue
      const names = ids.filter((id) => typeof id === 'string' && id.length > 0)
      if (names.length > 0) map[provider] = names
    }
    return map
  }
  const modelOrder = () => {
    const all = config?.modelOrder
    if (!all || typeof all !== 'object') return {}
    const map = {}
    for (const [provider, ids] of Object.entries(all)) {
      if (!Array.isArray(ids)) continue
      const names = ids.filter((id) => typeof id === 'string' && id.length > 0)
      if (names.length > 0) map[provider] = names
    }
    return map
  }
  let hostTools = null

  // The host authenticates the answerer by the exact live Agent, so an
  // approval that reaches `ask` without one dies with NO_PROVIDER.
  const agentForSession = (sessionId) => {
    const agents = resolveService(ctx, 'agents')
    let agent
    try {
      agent = agents?.get?.(sessionId)
    } catch (error) {
      ledger.record({ kind: 'agent-lookup-failed', sessionId, error: String(error) })
    }
    if (agent) return agent
    const initiator = agents?.currentInitiator?.()
    ledger.record({ kind: 'agent-lookup', sessionId, service: Boolean(agents), initiatorId: initiator?.id })
    return initiator?.id === sessionId ? initiator : undefined
  }
  const ask = async (request) => {
    const questions = resolveService(ctx, 'userQuestions')
    const agent = request?.agent
    ledger.record({
      kind: 'ask',
      sessionId: agent?.id,
      agentSupplied: agent !== undefined,
      origin: agent?.session?.header?.origin,
      questions: (request?.questions ?? []).map((question) => question?.id),
      intent: request?.questions?.[0]?.intent?.kind,
      service: Boolean(questions?.ask),
    })
    if (!questions?.ask) throw new Error('DSH user questions are unavailable')
    try {
      return await questions.ask(request)
    } catch (error) {
      ledger.record({ kind: 'ask-failed', sessionId: agent?.id, code: error?.code, error: String(error) })
      throw error
    }
  }

  const sessionCwd = (sessionId) => {
    try {
      const effectiveId = rootSessionIdOf(sessionId) ?? sessionId
      const agents = resolveService(ctx, 'agents')
      const directories = resolveService(ctx, 'workingDirectory')
      const session = agents?.get?.(effectiveId)?.session
      return session ? directories?.get?.(session) : undefined
    } catch {
      return undefined
    }
  }

  // The host's effective permission for one session, from the two knobs the
  // composer picker writes: `sandbox/mode` and `approval/policy`.
  const permissionForSession = (sessionId) => {
    try {
      const effectiveId = rootSessionIdOf(sessionId) ?? sessionId
      const session = resolveService(ctx, 'agents')?.get?.(effectiveId)?.session
      if (!session) return undefined
      const approval = resolveService(ctx, 'approval')
      return {
        sandbox: resolveService(ctx, 'sandboxPolicy')?.resolve?.({ session })?.mode,
        approval: approval?.overrideOf?.(session) ?? approval?.config?.policy,
      }
    } catch {
      return undefined
    }
  }

  const adapter = new CodexNativeAdapter({
    config: cfg,
    ledger,
    // Thread-scoped MCP servers from the settings page, read per thread.
    mcpConfigFor,
    // The Host's attachment store: images in the current turn become data URLs on
    // the turn input. Read lazily so a later mount still works.
    attachments: () => resolveService(ctx, 'attachments'),
    // Per-model overrides from the settings page; read on every turn so a live
    // write reaches the next one.
    overridesFor,
    onDiagnostic: (entry) => {
      if (entry.kind === 'stderr' || entry.kind === 'process-exit') return
      ctx.logger?.debug?.(`[${name}] ${entry.kind} ${JSON.stringify(entry).slice(0, 400)}`)
    },
    // A session's own directory is what Codex must run in; without it the CLI
    // would work in the host process's directory instead.
    sessionCwd,
    interaction: {
      agentForSession,
      ask,
      // The native CLI follows the host's own permission knobs, so the picker
      // in the composer governs Codex too. `sandboxPolicy.resolve` folds the
      // session's `sandbox/mode` events over the deployment default;
      // `approval.overrideOf` does the same for `approval/policy`.
      permissionForSession,
    },
  })

  // Registering the Codex route is reversible: the settings page deletes it by
  // writing `codexEnabled: false`, which unregisters the route and stops the CLI,
  // and restores it by writing true again.
  let codexRegistration = null
  const syncCodexRoute = () => {
    const enabled = codexEnabledNow()
    if (enabled && codexRegistration === null) {
      codexRegistration = ctx.llm.registerAdapter([cfg.providerId], adapter)
      log(`registered provider route ${cfg.providerId}`)
    } else if (!enabled && codexRegistration !== null) {
      codexRegistration()
      codexRegistration = null
      void adapter.closeProcess?.()
      log(`unregistered provider route ${cfg.providerId}`)
    }
  }
  // A volatile settings write must reach the running route: the adapter keeps the
  // resolved config object and spawns from it, so refresh that object in place and
  // drop the process when a launch field moved. The next turn then spawns with the
  // new binary, home, args or environment.
  const applyCodexConfig = () => {
    const next = resolveConfig(config)
    const before = {
      bin: adapter.config.codexBin ?? null,
      home: adapter.config.codexHome ?? null,
      args: JSON.stringify(adapter.config.codexArgs ?? []),
      env: JSON.stringify(adapter.config.codexEnv ?? {}),
      display: adapter.config.displayName ?? 'Codex',
    }
    Object.assign(adapter.config, next)
    syncCodexRoute()
    const launchMoved = before.bin !== (next.codexBin ?? null)
      || before.home !== (next.codexHome ?? null)
      || before.args !== JSON.stringify(next.codexArgs ?? [])
      || before.env !== JSON.stringify(next.codexEnv ?? {})
    const displayMoved = before.display !== (next.displayName ?? 'Codex')
    if (!launchMoved && !displayMoved) return
    ledger.record({ kind: 'codex-config-applied', launch: launchMoved, display: displayMoved })
    if (launchMoved) void adapter.closeProcess?.()
  }
  ctx.on?.('loader/volatile-update', applyCodexConfig)

  // Generic ACP executables configured on the plugin's settings page. The
  // adapter identity stays stable; volatile config changes only replace its
  // route set and internal snapshots.
  const sdkReady = import('@agentclientprotocol/sdk').then((sdk) => sdk).catch((error) => {
    ledger.record({ kind: 'acp-sdk-unavailable', error: String(error) })
    return null
  })
  const acpAdapter = new AcpAdapter({
    sdkReady,
    ledger,
    onDiagnostic: (entry) => ledger.record(entry),
    sessionCwd,
    spawn: (spec) => {
      const subprocess = resolveService(ctx, 'subprocess')
      if (!subprocess?.spawn) throw new Error('DSH subprocess service is unavailable')
      // Most ACP agents are npm CLIs, which are `.cmd` shims on Windows and
      // cannot be started as a bare argv. Start node on the entry the shim
      // points at instead (see `shimEntry`).
      const entry = shimEntry(spec.argv[0])
      if (entry === null) return subprocess.spawn(spec)
      const runtime = nodeRuntime()
      return subprocess.spawn({
        ...spec,
        argv: [runtime.command, entry, ...spec.argv.slice(1)],
        env: { ...spec.env, ...runtime.env },
      })
    },
    ask,
    agentForSession,
    // Servers the settings page injects into this agent's sessions.
    mcpServersFor,
    // The agent must run at the level the composer picker shows, so Full access
    // stops the approval cards instead of only changing the host's own tools.
    permissionForSession,
    idleShutdownMs: cfg.acpIdleShutdownMs,
    settleGraceMs: cfg.acpSettleGraceMs,
    // Plan updates are host state, not a tool shared with the child. Keep this
    // direct channel without advertising any host tool to the agent.
    toolsForSession: (_sessionId, agent) => agent ? hostTools : null,
    // Images travel as ACP image blocks when the agent advertises them.
    attachments: () => resolveService(ctx, 'attachments'),
    overridesFor,
  })
  let acpRegistration = null
  let acpFacts = ''
  let acpIds = []
  const syncAcpAgents = () => {
    const configured = agentsOf(config).filter((agent) => agent.enabled !== false)
    const occupied = new Set([cfg.providerId, ...ctx.llm.listProviders().map((provider) => provider.id)])
    const accepted = []
    const seen = new Set()
    for (const agent of configured) {
      if (typeof agent.id !== 'string' || typeof agent.command !== 'string' || !agent.id || !agent.command) continue
      if (seen.has(agent.id)) {
        ledger.record({ kind: 'acp-provider-duplicate', provider: agent.id })
        continue
      }
      seen.add(agent.id)
      if (occupied.has(agent.id) && !acpIds.includes(agent.id)) {
        ledger.record({ kind: 'acp-provider-conflict', provider: agent.id })
        continue
      }
      accepted.push(agent)
    }
    acpAdapter.updateAgents(accepted)
    const facts = JSON.stringify(accepted.map((agent) => ({ id: agent.id, name: agent.name })))
    const ids = accepted.map((agent) => agent.id)
    if (!acpRegistration) {
      if (ids.length === 0) return
      acpRegistration = ctx.llm.registerAdapter(ids, acpAdapter)
    } else if (facts !== acpFacts) {
      acpRegistration.replace(ids)
    }
    acpFacts = facts
    acpIds = ids
  }
  ctx.on?.('loader/volatile-update', syncAcpAgents)
  syncAcpAgents()
  ctx.effect(() => () => {
    acpRegistration?.()
    void acpAdapter.dispose()
  }, `${name}: acp adapter`)
  ctx.inject(['settings'], (scope) => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))

  })

  // A hard out-of-memory exit kills the desktop host with code 134, so the
  // ledger keeps a time series of heap movement and event-loop stalls. Healthy
  // hosts record nothing.
  ctx.effect(() => watchHost(ledger, {
    intervalMs: cfg.hostHealthIntervalMs,
    stallMs: cfg.hostStallMs,
    heapStepMb: cfg.hostHeapStepMb,
  }), `${name}: host health`)

  syncCodexRoute()
  ctx.effect(() => () => {
    codexRegistration?.()
    codexRegistration = null
    void adapter.dispose()
  }, `${name}: adapter`)

  // ── visual delegation blueprint ──────────────────────────────────────────
  let graphSse = null
  let graphScheduler = null
  const graphStore = new GraphStore({
    dir: cfg.graphsDir,
    onChange: (sessionId) => { graphSse?.notifyGraph(sessionId) },
  })
  const graphRunner = new NodeRunner({
    liveCfg,
    codexAdapter: adapter,
    acpAdapter,
    getSubagents: () => resolveService(ctx, 'subagents'),
    agentForSession,
    defaultModelFor: (providerId) => defaultModelFor(ctx, providerId),
    onLedger: (entry) => ledger.record(entry),
  })
  graphSse = new GraphSseHub({
    buildSnapshot: (sessionId) => projectGraph(graphStore.getOrCreate(sessionId), graphScheduler.runtimeView()),
  })
  graphScheduler = new GraphScheduler({
    store: graphStore,
    runner: graphRunner,
    sse: graphSse,
    liveCfg,
    agentForSession,
    onLedger: (entry) => ledger.record(entry),
  })
  const graphObserver = attachGraphObserver({
    ctx,
    store: graphStore,
    sse: graphSse,
    runner: graphRunner,
    acpAdapter,
  })
  ctx.effect(() => () => {
    graphObserver.dispose()
    graphSse.dispose()
    void graphScheduler.dispose()
    graphStore.flush()
  }, `${name}: delegation blueprint`)

  // ── Workspace Graph v2 (project-scoped multi-agent session canvas) ──
  const wsGraphDir = cfg.graphsDir ? join(dirname(cfg.graphsDir), 'workspace-graphs') : join(homedir(), '.dsh', 'backend-bridge', 'workspace-graphs')
  const wsCatalog = new WorkspaceCatalog({ ctx, agentForSession })
  let wsGraphSse = null
  const wsGraphStore = new WorkspaceGraphStore({
    dir: wsGraphDir,
    onChange: (workspaceId) => { wsGraphSse?.notify(workspaceId) },
  })
  const wsGraphBridge = new WorkspaceGraphBridge({
    ctx,
    catalog: wsCatalog,
    store: wsGraphStore,
    liveCfg,
    onLedger: (entry) => ledger.record(entry),
  })
  wsGraphSse = new WorkspaceGraphSseHub({
    buildSnapshot: (workspaceId) => buildWorkspaceGraphSnapshot({ workspaceId, catalog: wsCatalog, store: wsGraphStore }),
  })
  registerWorkspaceGraphTools({
    ctx,
    catalog: wsCatalog,
    store: wsGraphStore,
    bridge: wsGraphBridge,
    liveCfg,
    name,
  })
  ctx.effect(() => {
    if (typeof ctx.on !== 'function') return undefined
    try {
      return ctx.on('agent/turn-end', ({ agent }) => {
        const sid = agent?.session?.id
        if (!sid) return
        wsCatalog.invalidateDigest(sid)
        const hits = wsGraphStore.findDownstreamEdgesFromSession(sid)
        if (hits.length === 0) return
        const touched = new Set()
        for (const { workspaceId, edge } of hits) {
          touched.add(workspaceId)
          if (edge.autoSync === true) {
            void wsGraphBridge.syncEdge(workspaceId, edge.from, edge.to, { wake: false }).catch(() => {})
          }
        }
        for (const workspaceId of touched) wsGraphSse?.notify(workspaceId)
      })
    } catch {
      return undefined
    }
  }, `${name}: ws-graph turn-end sync`)
  ctx.effect(() => () => {
    wsGraphSse?.dispose()
    wsGraphStore.flush()
  }, `${name}: workspace graph v2`)

  // A steer is held by the Host in `next-step` until the running step ends, so a
  // message typed mid-turn reaches an ACP agent a whole step late. When that
  // step's route is ours, hand it to the agent's own steering extension now.
  //
  // The Host ALSO keeps the message and runs one more step for it. The adapter
  // remembers what it steered and answers that step with a note, so the agent
  // is not asked the same question twice; `liveSteer: false` turns the whole
  // path off.
  ctx.effect(() => {
    if (cfg.liveSteer !== true || typeof ctx.on !== 'function') return undefined
    try {
      return ctx.on('agent/inbox/inserted', ({ agent, message }) => {
        try {
          const sessionId = agent?.session?.id
          if (typeof sessionId !== 'string') return
          // `next-turn` is an ordinary queued message, and a host-injected
          // message is not something the user typed.
          if (agent.inbox?.nextTurn?.some((pending) => pending.id === message?.id)) return
          if (message?.source !== undefined && message.source?.kind !== 'user') return
          const content = message?.content
          const text = typeof content === 'string'
            ? content
            : Array.isArray(content)
              ? content.filter((block) => block?.type === 'text' && typeof block.text === 'string')
                .map((block) => block.text).join('\n')
              : ''
          // Images stay out: the extension takes text only, and the Host still
          // delivers them with the next step.
          void acpAdapter.steerLive(sessionId, text, typeof message?.id === 'string' ? message.id : null)
        } catch (error) {
          ledger.record({ kind: 'acp-steer-hook-failed', error: String(error?.message ?? error).slice(0, 300) })
        }
      })
    } catch (error) {
      ledger.record({ kind: 'acp-steer-unavailable', error: String(error?.message ?? error).slice(0, 300) })
      return undefined
    }
  }, `${name}: live steer`)

  ctx.inject(['connection'], (scope) => {
    const connection = resolveService(scope, 'connection')
    if (!connection?.fetch?.register) return

    // Account usage a route reports through its own ACP extension
    // (`account/usage_stats`). Any agent that answers gets a badge; the answer is
    // cached for the same five minutes the other readers use, because every read
    // may start the agent.
    const ACP_QUOTA_TTL_MS = 300_000
    const acpQuotaCache = new Map()
    // The cache holds the promise, so asks that overlap while the agent is still
    // starting share one read.
    const acpQuotaSnapshot = (provider) => {
      const cached = acpQuotaCache.get(provider)
      if (cached !== undefined && Date.now() - cached.at < ACP_QUOTA_TTL_MS) return cached.read
      const read = (async () => {
        const agent = agentsOf(config).find((entry) => entry.id === provider)
        const usage = agent === undefined ? null : usageWindowsOf(await acpAdapter.accountUsage(agent))
        return usage === null ? null : {
          providerId: provider,
          ...usage.planType === null ? {} : { planType: usage.planType },
          primary: usage.windows[0],
          ...usage.windows[1] === undefined ? {} : { secondary: usage.windows[1] },
          ...usage.windows[2] === undefined ? {} : { tertiary: usage.windows[2] },
          updatedAt: new Date().toISOString(),
        }
      })().catch(() => null)
      acpQuotaCache.set(provider, { at: Date.now(), read })
      return read
    }

    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/quota',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
        const provider = url.searchParams.get('provider') || 'codex-native'
        // A subscription badge with no data is worse than none: fetch on demand.
        // Unknown providers answer `null`, so no other account's numbers leak in.
        let snapshot = null
        if (provider === MINIMAX_PROVIDER_ID) {
          snapshot = await minimaxQuotaSnapshot()
        } else if (provider === OPENCODE_PROVIDER_ID || provider === 'opencode-go' || provider === 'opencode') {
          snapshot = await opencodeQuotaSnapshot()
        } else if (provider === 'codex-native' && codexEnabledNow()) {
          snapshot = adapter.quotaSnapshot()
          if (snapshot === null && cfg.accountAccess !== false) {
            snapshot = await adapter.refreshRateLimits().catch(() => null)
          }
        } else if (acpIds.includes(provider)) {
          snapshot = await acpQuotaSnapshot(provider)
        }
        return Response.json(snapshot, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: quota route`)

    // A client half that dies takes every seat with it, and the browser console
    // is not always at hand. The client reports rejected registrations here so
    // they land in the ledger next to the Host records.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/client-error',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let payload = null
        try {
          payload = await request.json()
        } catch {
          payload = null
        }
        ledger.record({
          kind: 'client-error',
          seat: typeof payload?.seat === 'string' ? payload.seat.slice(0, 120) : null,
          message: typeof payload?.message === 'string' ? payload.message.slice(0, 600) : null,
          stack: typeof payload?.stack === 'string' ? payload.stack.slice(0, 1200) : null,
        })
        return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: client error route`)

    // Model overrides: one merge rule for turns, the composer catalog and the
    // settings page, applied where the Host reads the adapter.
    const codexModels = decorateAdapter(adapter, overridesFor)
    const acpModels = decorateAdapter(acpAdapter, overridesFor)

    // The composer switcher needs the configured names and whether each route
    // is actually registered on this host; the client cannot see either.
    // The client asks on every window focus, visibility change and picker open,
    // while the catalog behind it moves far slower than that.
    const AGENTS_TTL_MS = 3_000
    let agentsPayload = null
    let agentsPayloadAt = 0
    const buildAgentsPayload = async () => {
      const catalogResult = await readModelCatalog(ctx)
      const catalog = catalogResult.value
      const routable = new Set((catalog?.groups ?? []).map((group) => group.id))
      const liveAgents = agentsOf(config)
      const external = new Map(codexEnabledNow()
        ? [[cfg.providerId, { provider: cfg.providerId, label: 'Codex (native CLI)' }]]
        : [])
      for (const agent of liveAgents) {
        if (agent.enabled === false || agent.id === cfg.providerId || !acpIds.includes(agent.id)) continue
        external.set(agent.id, { provider: agent.id, label: agent.name || agent.id })
      }
      const agents = [...external.entries()].map(([key, entry]) => {
        const group = (catalog?.groups ?? []).find((candidate) => candidate.id === entry.provider)
        const configured = liveAgents.find((agent) => agent.id === entry.provider)
        const models = group?.models?.length
          ? group.models
          : configured?.models ?? []
        return {
          key,
          label: entry.label,
          provider: entry.provider,
          routable: catalogResult.ok && routable.has(entry.provider),
          models: models.map((model) => {
            // The Host's catalog carries a badge as `{text, tone}`; the
            // composer switcher only draws its text.
            const badge = typeof model.badge?.text === 'string' ? model.badge.text : undefined
            return {
              id: model.id,
              name: model.name || model.id,
              // Qoder's price multiplier and capability flags live in the
              // description; the picker shows the multiplier as a badge, so it
              // has to survive this projection like `reasoning` does.
              ...typeof model.description === 'string' ? { description: model.description } : {},
              ...badge === undefined ? {} : { badge },
              ...model.reasoning ? { reasoning: model.reasoning } : {},
              reasoningEfforts: model.reasoning?.efforts?.map((effort) => effort.id)
                ?? model.reasoningEfforts
                ?? [],
            }
          }),
        }
      })
      // `catalog: false` means the Host's model catalog could not be read at
      // all, which is not the same as a route being unregistered.
      return { agents, nativeProviderId: cfg.providerId, catalog: catalogResult.ok }
    }
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/agents',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        if (agentsPayload === null || Date.now() - agentsPayloadAt >= AGENTS_TTL_MS) {
          agentsPayload = await buildAgentsPayload()
          agentsPayloadAt = Date.now()
        }
        return Response.json(agentsPayload, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: agents route`)

    // Subagents an agent delegated work to: who created it, what state it is in,
    // and — for agents that expose one — its own transcript.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/subagents',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
        const sessionId = url.searchParams.get('sessionId') ?? ''
        const id = url.searchParams.get('id')
        const headers = { 'cache-control': 'no-store' }
        if (sessionId.length === 0) return Response.json({ subagents: [] }, { headers })
        if (id !== null) {
          return Response.json({ transcript: await acpAdapter.subagentTranscript(sessionId, id) }, { headers })
        }
        // The agent's own snapshot is the freshest state; ask before answering.
        await acpAdapter.refreshDelegations(sessionId)
        return Response.json({ subagents: acpAdapter.delegationsOf(sessionId) }, { headers })
      },
    }), `${name}: subagents route`)

    // Per-model numbers for the settings page: the official advertisement, the
    // stored override, and the effective value that turns and the composer use.
    // `provider` narrows it to one route, so the page's button fetches the route
    // it is showing instead of starting every agent; `cached=1` answers from the
    // last fetch, so a restart still shows the list without starting anything.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/models',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const headers = { 'cache-control': 'no-store' }
        const url = new URL(request?.url ?? '/', 'http://backend-bridge.local')
        const provider = url.searchParams.get('provider')
        const describeOne = async (id) => {
          if (id === cfg.providerId && codexEnabledNow()) {
            const [route] = await describeModels({ providers: [id], overridesFor, ...codexModels })
            return route ?? null
          }
          if (!acpIds.includes(id)) return null
          const [route] = await describeModels({ providers: [id], overridesFor, ...acpModels })
          // `source` says whether the agent advertised a list or only named the
          // model it is already using; the settings page explains the latter.
          return route ? { ...route, source: acpAdapter.catalogSourceOf(route.provider) } : null
        }
        if (provider !== null) {
          if (url.searchParams.get('cached') === '1') {
            const entry = readModelCache(cfg.modelCachePath, provider)
            return Response.json({
              providers: entry ? [entry.route] : [],
              cached: true,
              at: entry?.at ?? null,
            }, { headers })
          }
          const route = await describeOne(provider)
          if (route && !route.error) writeModelCache(cfg.modelCachePath, provider, route)
          return Response.json({
            providers: route ? [route] : [],
            cached: false,
            at: new Date().toISOString(),
          }, { headers })
        }
        const codex = codexEnabledNow()
          ? await describeModels({ providers: [cfg.providerId], overridesFor, ...codexModels })
          : []
        const acp = (await describeModels({ providers: [...acpIds], overridesFor, ...acpModels }))
          .map((route) => ({ ...route, source: acpAdapter.catalogSourceOf(route.provider) }))
        for (const route of [...codex, ...acp]) {
          if (!route.error) writeModelCache(cfg.modelCachePath, route.provider, route)
        }
        return Response.json({ providers: [...codex, ...acp] }, { headers })
      },
    }), `${name}: models route`)

    // Which models the settings page switched off. The picker reads this and
    // leaves the catalog itself untouched, so a model can be switched back on.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/models/disabled',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => Response.json({ disabled: disabledModels(), order: modelOrder() }, {
        headers: { 'cache-control': 'no-store' },
      }),
    }), `${name}: models disabled route`)

    // Settings-page view of every provider (T3 Code's Providers panel shape):
    // one row per route with the environment it runs in. Read-only and passive —
    // no session, no MCP server, no login flow.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/providers',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        const providers = [{
          id: cfg.providerId,
          kind: 'native',
          name: 'Codex',
          enabled: codexEnabledNow(),
          displayName: cfg.displayName ?? 'Codex',
          status: await codexStatus(cfg),
          environment: {
            bin: nativeAgent().command,
            home: cfg.codexHome ?? null,
            isolatedHome: null,
            args: cfg.codexArgs ?? [],
            env: cfg.codexEnv ?? {},
          },
          accountAccess: cfg.accountAccess,
          quota: adapter.quotaSnapshot(),
        }]
        for (const agent of agentsOf(config)) {
          providers.push({
            id: agent.id,
            kind: 'acp',
            name: agent.name || agent.id,
            template: templateForAgent(agent)?.id ?? null,
            enabled: agent.enabled !== false,
            displayName: agent.name || agent.id,
            status: {
              routable: acpIds.includes(agent.id),
              models: (agent.models ?? []).map((model) => ({ id: model.id, name: model.name || model.id })),
            },
            environment: {
              bin: agent.command,
              home: null,
              isolatedHome: null,
              args: agent.args ?? [],
              env: agent.env ?? {},
            },
            accountAccess: false,
          })
        }
        return Response.json({
          providers,
          nativeProviderId: cfg.providerId,
          agentTemplates: AGENT_TEMPLATES,
          agentChecks: readAgentChecks(cfg.agentChecksPath),
          agentAccountsDir: cfg.agentAccountsDir,
          graphMaxParallel: liveCfg().graphMaxParallel,
        }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: providers route`)

    registerGraphRoutes({
      scope,
      connection,
      store: graphStore,
      scheduler: graphScheduler,
      sse: graphSse,
      observer: graphObserver,
      agentForSession,
      name,
    })

    registerWorkspaceGraphRoutes({
      scope,
      connection,
      catalog: wsCatalog,
      store: wsGraphStore,
      bridge: wsGraphBridge,
      sse: wsGraphSse,
      name,
    })

    // Optional, on-demand readiness or version check. For ACP agents the
    // browser sends the staged fields so an unsaved edit can be checked; the
    // check runs against a throwaway cwd and never registers a route.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/agent-detect',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let change
        try {
          change = await request.json()
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const agent = actionAgent(change?.agent)
        if (!agent) {
          return Response.json({ error: 'invalid agent configuration' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const action = change?.action === 'test' ? 'test' : 'detect'
        try {
          if (change?.action === 'update') {
            return Response.json({ update: await checkUpdate(agent) }, { headers: { 'cache-control': 'no-store' } })
          }
          const check = await runAgentCheck(agent, {
            test: action === 'test',
            probe: (candidate, options) => acpAdapter.checkAgent(candidate, options),
          })
          const signature = agentSignatureOf(agent)
          writeAgentCheck(cfg.agentChecksPath, signature, check)
          return Response.json({ ok: true, check, signature }, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, {
            status: 500, headers: { 'cache-control': 'no-store' },
          })
        }
      },
    }), `${name}: agent detect route`)

    // Open the template's own login command in a terminal. Login stays in the
    // vendor CLI; the plugin never sees or stores the credentials.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/agent-login',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let change
        try {
          change = await request.json()
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const agent = actionAgent(change?.agent)
        if (!agent) {
          return Response.json({ error: 'invalid agent configuration' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const command = loginCommandFor(agent)
        if (command === null) {
          return Response.json({ error: 'no login command is known for this agent', hint: templateForAgent(agent)?.loginHint ?? '' }, {
            status: 400, headers: { 'cache-control': 'no-store' },
          })
        }
        // Sign in with the provider's own environment (isolated HOME or
        // CODEX_HOME), so the account that logs in is the account this card
        // will later use for ACP and status checks.
        const loginTemplate = templateForAgent(agent)
        if (loginTemplate?.account?.kind === 'isolated-home') {
          for (const key of loginTemplate.account.homeEnvKeys ?? []) {
            const dir = agent.env[key]
            if (typeof dir === 'string' && dir.trim().length > 0) {
              try { mkdirSync(dir.trim(), { recursive: true, mode: 0o700 }) } catch { /* CLI reports unusable homes */ }
            }
          }
        }
        const opened = await openLoginTerminal(command, {
          env: { ...process.env, ...agent.env },
          envOverrides: agent.env,
        })
        if (!opened.ok) {
          return Response.json({ error: opened.error || 'could not open a terminal', command }, {
            status: 502, headers: { 'cache-control': 'no-store' },
          })
        }
        return Response.json({ ok: true, command }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: agent login route`)

    // Open the template's own install command in a visible terminal. Only
    // template-defined commands are accepted; custom agents fall back to their
    // install guide URL or manual setup.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/agent-install',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let change
        try {
          change = await request.json()
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const agent = checkAgentInput(change?.agent)
        if (!agent) {
          return Response.json({ error: 'invalid agent configuration' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const command = installCommandFor(agent)
        if (command === null) {
          return Response.json({
            error: 'no install command is known for this agent',
            installUrl: templateForAgent(agent)?.installUrl ?? '',
          }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const opened = await openLoginTerminal(command, {
          env: { ...process.env, ...agent.env },
        })
        if (!opened.ok) {
          return Response.json({ error: opened.error || 'could not open a terminal', command }, {
            status: 502, headers: { 'cache-control': 'no-store' },
          })
        }
        return Response.json({ ok: true, command }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: agent install route`)

    // MCP configurations are read from each agent's native file. The browser
    // only sees redacted summaries; a sync names a source variant and the server
    // copies the secret-bearing definition without routing it through the client.
    const mcpToolsCache = createMcpToolsCache()
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/mcp',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        const snapshot = readMcpSnapshot(config)
        return Response.json({
          targets: snapshot.targets,
          servers: snapshot.servers,
          // Which targets the plugin starts, and what it injects into their sessions.
          inject: {
            targets: injectTargets(liveCfg()),
            selected: injectSelection().targets,
          },
        }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: mcp list route`)

    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/mcp/sync',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let change
        try {
          change = await request.json()
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        try {
          const result = syncMcpCell(config, change)
          return Response.json(result, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          const conflict = error?.code === 'CONFLICT'
          return Response.json({
            error: String(error?.message ?? error).slice(0, 300),
            ...conflict ? { conflict: { code: 'CONFLICT', message: String(error.message) } } : {},
          }, { status: conflict ? 409 : 400, headers: { 'cache-control': 'no-store' } })
        }
      },
    }), `${name}: mcp sync route`)

    // Session-level injection: the selection lives in the plugin, so no agent
    // configuration file is written. The browser names a variant key only.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/mcp/inject',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let change
        try {
          change = await request.json()
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        try {
          const target = String(change?.target ?? '')
          if (injectTargets(liveCfg())[target]?.applicable !== true) {
            throw new Error('this plugin does not start that agent, so nothing can be injected into it')
          }
          const key = String(change?.key ?? '')
          if (!readMcpSnapshot(config).servers.some((server) => server.key === key)) {
            throw new Error('source MCP definition no longer exists; refresh and retry')
          }
          const result = writeInjectSelection(cfg.mcpInjectPath, { target, key, enabled: change?.enabled === true })
          return Response.json(result, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          return Response.json({
            error: String(error?.message ?? error).slice(0, 300),
          }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
      },
    }), `${name}: mcp inject route`)

    // Tool discovery for the settings page: the browser names one or more
    // variant keys; the server resolves the raw definition itself, starts the
    // server briefly (or calls its HTTP endpoint), and returns tool names only.
    scope.effect(() => connection.fetch.register({
      path: '/api/backend-bridge/mcp/tools',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let change
        try {
          change = await request.json()
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const keys = Array.isArray(change?.keys)
          ? [...new Set(change.keys.filter((key) => typeof key === 'string' && key.length > 0))].slice(0, 8)
          : []
        if (keys.length === 0) {
          return Response.json({ error: 'at least one MCP variant key is required' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        let snapshot
        try {
          snapshot = readMcpSnapshot(config)
        } catch (error) {
          return Response.json({ ok: false, error: String(error?.message ?? error).slice(0, 300) }, {
            status: 500, headers: { 'cache-control': 'no-store' },
          })
        }
        let lastFailure = null
        for (const key of keys) {
          const variant = specForKey(snapshot, key)
          if (!variant) continue
          const result = await mcpToolsCache.probe(variant.key, variant.spec, { refresh: change?.refresh === true })
          const source = variant.sources?.find((entry) => entry.target === 'dsh')?.target
            ?? variant.sources?.find((entry) => entry.enabled)?.target
            ?? variant.sources?.[0]?.target
            ?? null
          if (result.ok) {
            return Response.json({
              ok: true,
              key: variant.key,
              id: variant.id,
              hash: variant.hash,
              source,
              transport: result.transport,
              tools: result.tools,
              count: result.tools.length,
              at: result.at,
              cached: result.cached === true,
            }, { headers: { 'cache-control': 'no-store' } })
          }
          lastFailure = {
            ok: false,
            key: variant.key,
            id: variant.id,
            hash: variant.hash,
            source,
            transport: result.transport,
            error: result.error,
            at: result.at,
            cached: result.cached === true,
          }
        }
        if (lastFailure) return Response.json(lastFailure, { headers: { 'cache-control': 'no-store' } })
        return Response.json({ ok: false, error: 'source MCP definition no longer exists; refresh and retry' }, {
          status: 404, headers: { 'cache-control': 'no-store' },
        })
      },
    }), `${name}: mcp tools route`)
  })

  // A probe, never an answerer: it records whether the host's user-questions
  // waterfall reaches this plugin at all, which separates an agentless
  // approval from one no Client claimed. Answering here would approve Codex
  // writes without the user, so it always delegates.
  ctx.effect(() => ctx.on?.('user-questions/request', (request, next) => {
    if (request?.questions?.[0]?.intent?.kind === 'approval') {
      ledger.record({
        kind: 'user-questions-request',
        agentId: request.agent?.id,
        agentless: request.agent === undefined,
        questions: request.questions.length,
      })
    }
    return next()
  }), `${name}: user-questions probe`)

  // ── tools ────────────────────────────────────────────────────────────────
  // Scoped injection, not a top-level `inject` list: a host missing one of
  // these services must still load the adapter route.

  ctx.inject(['tools'], (scope) => {
    hostTools = resolveService(scope, 'tools')
    registerGraphTools({
      scope,
      tools: hostTools,
      store: graphStore,
      scheduler: graphScheduler,
      runner: graphRunner,
      ledger,
      name,
    })
  })

  ctx.inject(['tools', 'sessionController'], (scope) => {
    const tools = resolveService(scope, 'tools')
    if (!tools) return
    const controller = resolveService(scope, 'sessionController') ?? resolveService(ctx, 'sessionController')

    scope.effect(() => tools.register({
      name: 'switch_backend',
      description:
        'Switch this conversation to another model route for the next turn. The session, its history and its tools stay as they are; '
        + 'only which model answers changes. Use it to move between DeepSeek, Antigravity and Codex inside one conversation.',
      parameters: {
        type: 'object',
        properties: {
          backend: {
            type: 'string',
            description: 'A configured backend name (deepseek, agy, codex, codex-native) or a raw provider id.',
          },
          model: { type: 'string', description: 'Model id for that provider. Omit to keep the provider default.' },
          reasoning_effort: { type: 'string', description: 'Optional effort id for that model.' },
        },
        required: ['backend'],
      },
      output: textOutput,
      async execute(args, exec) {
        const sessionId = exec?.agent?.id
        if (typeof sessionId !== 'string') throw new Error('switch_backend needs a live session')
        const target = resolveBackend(liveCfg(), args.backend)
        if (!target) {
          return `Unknown backend "${args.backend}". Known: ${Object.keys(backendsOf(liveCfg())).join(', ')}, or a provider id.`
        }
        const model = args.model ?? (await defaultModelFor(ctx, target.provider))
        if (!model) return `No model is available for provider "${target.provider}".`
        const result = await controller.selectModel({
          sessionId,
          provider: target.provider,
          model,
          ...args.reasoning_effort ? { reasoningEffort: args.reasoning_effort } : {},
        })
        ledger.record({ kind: 'switch', sessionId, backend: args.backend, provider: target.provider, model: result?.selected?.model ?? model })
        return `Next turn uses ${target.label} (${target.provider}/${result?.selected?.model ?? model}). The conversation and its history are unchanged.`
      },
    }), `${name}: switch_backend`)

    scope.effect(() => tools.register({
      name: 'backend_status',
      description: 'List the model routes this conversation can switch to, and which one is active.',
      parameters: { type: 'object', properties: {
        check_updates: { type: 'string', description: 'Check CLI versions for one configured provider id or all, without installing.' },
      } },
      output: textOutput,
      async execute(_args, exec) {
        if (_args?.check_updates) {
          const targets = [...(codexEnabledNow() ? [nativeAgent()] : []), ...agentsOf(config)]
          const results = []
          for (const agent of targets) {
            if (_args.check_updates === 'all' ? agent.enabled === false : agent.id !== _args.check_updates) continue
            results.push({ id: agent.id, ...await checkUpdate(agent) })
          }
          return JSON.stringify(results)
        }
        const sessionId = exec?.agent?.id
        const catalog = (await readModelCatalog(ctx)).value
        const routable = new Set((catalog?.groups ?? []).map((group) => group.id))
        const lines = Object.entries(backendsOf(liveCfg())).map(([key, entry]) => {
          const known = routable.size === 0 || routable.has(entry.provider)
          return `- ${key}: ${entry.provider}${known ? '' : ' (not registered on this host)'}`
        })
        const agents = resolveService(ctx, 'agents')
        const current = sessionId ? agents?.get?.(sessionId)?.model?.current?.() : undefined
        const head = current ? `Active route: ${current.provider}/${current.model}` : 'Active route: unknown'
        return [
          head,
          '',
          'Backends:',
          ...lines,
          '',
          `codex-native binary: ${describeCodexBin(cfg.codexBin) ?? 'not found (set codexBin)'}`,
        ].join('\n')
      },
    }), `${name}: backend_status`)

    // A provider handoff keeps background activity out of the injected history to
    // stay inside its budget; this returns one of those items on demand.
    scope.effect(() => tools.register({
      name: 'handoff_read',
      description:
        'Read one history item that a provider handoff omitted, by the item id listed in the injected '
        + 'coverage note. Use it only when the current request needs that older detail.',
      parameters: {
        type: 'object',
        properties: {
          itemId: { type: 'string', description: 'Omitted item id from the coverage note, for example "a3#tool1".' },
        },
        required: ['itemId'],
      },
      output: textOutput,
      async execute(args, exec) {
        const sessionId = exec?.agent?.id
        const itemId = typeof args?.itemId === 'string' ? args.itemId.trim() : ''
        if (!sessionId) return 'handoff_read needs a live conversation; this call has no session.'
        if (itemId.length === 0) return 'itemId is required, for example handoff_read({itemId:"a3#tool1"}).'
        const found = adapter.readOmitted(sessionId, itemId)
        if (found) {
          return `[Historical ${found.role}; ${found.kind}; item=${found.id}]\n${found.text}`
        }
        const held = adapter.omittedIds(sessionId)
        if (held.length === 0) {
          return `Nothing is held for "${itemId}": the last handoff omitted no items, or this session has not switched providers yet.`
        }
        const shown = held.slice(-20)
        return `No omitted item "${itemId}" is held. Known ids: ${shown.join(', ')}${held.length > shown.length ? ' …' : ''}.`
      },
    }), `${name}: handoff_read`)
  })

  ctx.inject(['tools', 'subagents'], (scope) => {
    const tools = resolveService(scope, 'tools')
    const subagents = resolveService(scope, 'subagents') ?? resolveService(ctx, 'subagents')
    if (!tools || !subagents) return

    scope.effect(() => tools.register({
      name: 'delegate',
      description:
        'Hand one self-contained task to another backend as a fresh child agent, with a budgeted summary of this conversation. '
        + 'The child cannot see this conversation directly, so state what it needs. The result comes back here.',
      parameters: {
        type: 'object',
        properties: {
          backend: {
            type: 'string',
            description: 'codex (Codex CLI), claude-code, dsh (in-process), codex-native, or any configured ACP provider id.',
          },
          task: { type: 'string', description: 'The complete instruction for the child.' },
          model: { type: 'string', description: 'Optional model id for the chosen backend.' },
          parentNodeId: { type: 'string', description: 'Optional parent blueprint node id (defaults to N0).' },
          dependsOn: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional upstream blueprint node ids this task waits on.',
          },
          context: {
            type: 'string',
            enum: ['full', 'recent', 'none'],
            description: 'How much of this conversation to summarise into the task. Default recent.',
          },
          name: { type: 'string', description: 'Optional stable name for the child.' },
        },
        required: ['backend', 'task'],
      },
      output: textOutput,
      async execute(args, exec) {
        const parent = exec?.agent
        if (!parent) throw new Error('delegate needs a live agent')
        const rootSessionId = graphRunner.resolveRootSession(parent.id) ?? parent.id
        const rawBackend = String(args.backend ?? '').trim()
        const isDemiurgeNative = rawBackend === cfg.providerId && codexEnabledNow()
        const isDemiurgeAcp = acpIds.includes(rawBackend)

        // All Demiurge-managed external routes (codex-native + ACP multi-account)
        // run as continuable blueprint nodes so users can inspect, follow up, and
        // pass notes right on the delegation graph.
        if (isDemiurgeNative || isDemiurgeAcp) {
          const deps = Array.isArray(args.dependsOn) ? args.dependsOn.map((from, i) => ({ from, mode: 'brief', order: i })) : []
          if ((args.context ?? 'recent') !== 'none' && !deps.some((d) => d.from === 'N0')) {
            deps.unshift({ from: 'N0', mode: args.context === 'full' ? 'full' : 'brief', order: -1 })
          }
          const node = graphStore.addNode(rootSessionId, {
            parentId: typeof args.parentNodeId === 'string' ? args.parentNodeId : 'N0',
            title: args.name || `${rawBackend} 任务`,
            brief: String(args.task).slice(0, 100),
            prompt: String(args.task),
            route: {
              engine: isDemiurgeNative ? 'codex-native' : 'acp',
              providerId: rawBackend,
              model: typeof args.model === 'string' && args.model.trim() ? args.model.trim() : null,
              inheritContext: (args.context ?? 'recent') !== 'none',
            },
            deps,
          })
          const outcome = await graphScheduler.runNode(rootSessionId, node.id, { parentAgent: parent })
          ledger.record({
            kind: 'delegate',
            backend: rawBackend,
            provider: rawBackend,
            nodeId: node.id,
            status: outcome.status,
          })
          return `Delegated to ${rawBackend} as blueprint node ${node.id} (${outcome.status}). Follow its progress or send follow-ups on the Delegation Blueprint canvas.`
        }

        const provider = delegateProviderOf(rawBackend)
        if (!provider) {
          const available = ['codex', 'claude-code', 'dsh', ...(codexEnabledNow() ? [cfg.providerId] : []), ...acpIds]
          return `Unknown delegation backend "${rawBackend}". Available: ${available.join(', ')}.`
        }
        const brief = buildBrief(cfg, parent, args.context ?? 'recent', args.task)
        const started = await subagents.startActivation({
          provider,
          label: `delegate:${rawBackend}`,
          ...args.name ? { name: args.name } : {},
          prompt: [{ type: 'text', text: brief.text }],
          parent,
          signal: exec.signal,
          delivery: 'parent',
        })
        // Mirror the delegated child into the session's visual blueprint too.
        if (started?.childId) {
          const node = graphStore.addNode(rootSessionId, {
            parentId: typeof args.parentNodeId === 'string' ? args.parentNodeId : 'N0',
            title: args.name || `${rawBackend} 委派`,
            brief: String(args.task).slice(0, 100),
            prompt: String(args.task),
            route: { engine: 'dsh', providerId: provider, model: args.model ?? null, inheritContext: (args.context ?? 'recent') !== 'none' },
            nativeRef: { childSessionId: started.childId, source: 'delegate' },
          })
          const ver = graphStore.startVersion(rootSessionId, node.id, { childSessionId: started.childId, providerId: provider, engine: 'dsh' })
          if (started.result && typeof started.result.then === 'function') {
            started.result.then((res) => {
              const out = typeof res?.lastAssistantMessage?.content === 'string'
                ? res.lastAssistantMessage.content
                : Array.isArray(res?.lastAssistantMessage?.content)
                  ? res.lastAssistantMessage.content.filter((b) => b?.type === 'text').map((b) => b.text).join('\n')
                  : ''
              graphStore.finishVersion(rootSessionId, node.id, ver.v, {
                stopReason: res?.stopReason ?? 'completed',
                output: out,
                childSessionId: started.childId,
              })
            }).catch((err) => {
              graphStore.finishVersion(rootSessionId, node.id, ver.v, {
                stopReason: 'error',
                error: String(err?.message ?? err),
                childSessionId: started.childId,
              })
            })
          }
        }
        ledger.record({
          kind: 'delegate',
          backend: rawBackend,
          provider,
          child: started?.name ?? null,
          briefBytes: brief.bytes,
          kept: brief.kept,
          omitted: brief.omitted,
        })
        return `Delegated to ${rawBackend} as "${started?.name ?? 'child'}". Its result will arrive in this conversation.`
      },
    }), `${name}: delegate`)
  })

  // ── commands ─────────────────────────────────────────────────────────────

  ctx.inject(['commands', 'sessionController'], (scope) => {
    const commands = resolveService(scope, 'commands')
    if (!commands) return
    const controller = resolveService(scope, 'sessionController') ?? resolveService(ctx, 'sessionController')

    scope.effect(() => commands.register({
      name: 'backend',
      description: 'Switch the model route for the next turn: /backend <name|provider> [model]',
      input: { hint: '<deepseek|agy|codex|codex-native|provider-id> [model]' },
      async handler(inv) {
        const [raw, model] = String(inv.rawInput ?? '').trim().split(/\s+/, 2)
        if (!raw) {
          return { kind: 'error', text: 'usage: /backend <name> [model] — try /backend agy' }
        }
        const sessionId = inv.agent?.id
        if (typeof sessionId !== 'string') return { kind: 'error', text: 'no live session' }
        const target = resolveBackend(liveCfg(), raw)
        if (!target) {
          return { kind: 'error', text: `unknown backend "${raw}"; known: ${Object.keys(backendsOf(liveCfg())).join(', ')}` }
        }
        try {
          const chosen = model ?? (await defaultModelFor(ctx, target.provider))
          if (!chosen) return { kind: 'error', text: `no model available for ${target.provider}` }
          const result = await controller.selectModel({ sessionId, provider: target.provider, model: chosen })
          ledger.record({ kind: 'switch', sessionId, backend: raw, provider: target.provider, model: result?.selected?.model ?? chosen })
          return { kind: 'success', text: `${target.label}: ${target.provider}/${result?.selected?.model ?? chosen}` }
        } catch (error) {
          return { kind: 'error', text: `switch failed: ${error?.message ?? String(error)}` }
        }
      },
    }), `${name}: /backend`)

    scope.effect(() => commands.register({
      name: 'backends',
      description: 'List the model routes this conversation can switch to',
      async handler(inv) {
        const catalog = (await readModelCatalog(ctx)).value
        const routable = new Set((catalog?.groups ?? []).map((group) => group.id))
        const current = inv.agent?.model?.current?.()
        const lines = Object.entries(backendsOf(liveCfg())).map(([key, entry]) => {
          const mark = current?.provider === entry.provider ? '*' : ' '
          const known = routable.size === 0 || routable.has(entry.provider)
          return `${mark} ${key.padEnd(13)} ${entry.provider}${known ? '' : '  (not registered)'}`
        })
        return {
          kind: 'success',
          text: [
            current ? `active: ${current.provider}/${current.model}` : 'active: unknown',
            ...lines,
            '',
            'codex-native binary: ' + (describeCodexBin(cfg.codexBin) ?? 'not found (set codexBin)'),
          ].join('\n'),
        }
      },
    }), `${name}: /backends`)

    scope.effect(() => commands.register({
      name: 'bridge-log',
      description: 'Show the most recent Demiurge ledger entries',
      input: { hint: '[count]' },
      async handler(inv) {
        const count = Math.min(50, Math.max(1, Number.parseInt(String(inv.rawInput ?? '10'), 10) || 10))
        const { readFileSync } = await import('node:fs')
        let text
        try {
          text = readFileSync(cfg.ledgerPath, 'utf8')
        } catch {
          return { kind: 'success', text: 'no ledger entries yet' }
        }
        const lines = text.split('\n').filter(Boolean).slice(-count)
        return { kind: 'success', text: lines.join('\n') || 'no ledger entries yet' }
      },
    }), `${name}: /bridge-log`)

    scope.effect(() => commands.register({
      name: 'backend-approvals',
      description: 'Show or clear this session’s native CLI approval grants',
      input: { hint: '[clear]' },
      async handler(inv) {
        const sessionId = inv.agent?.id
        if (typeof sessionId !== 'string') return { kind: 'error', text: 'no live session' }
        if (String(inv.rawInput ?? '').trim() === 'clear') {
          adapter.approvalStore.clear(sessionId)
          ledger.record({ kind: 'approval-clear', sessionId })
          return { kind: 'success', text: 'Cleared native CLI approval grants for this session.' }
        }
        const grants = adapter.approvalStore.keys(sessionId)
        return {
          kind: 'success',
          text: grants.length > 0
            ? `Native CLI approval grants for this session:\n${grants.map((grant) => `- ${grant}`).join('\n')}`
            : 'No native CLI approval grants for this session.',
        }
      },
    }), `${name}: /backend-approvals`)

    scope.effect(() => commands.register({
      name: 'backend-approval-policy',
      description: 'Show or change the native CLI approval policy and sandbox for future turns',
      input: { hint: '[host|never|on-request|unless-trusted] [read-only|workspace-write|danger-full-access]' },
      async handler(inv) {
        const [policy, sandbox] = String(inv.rawInput ?? '').trim().split(/\s+/, 2)
        if (!policy) {
          return {
            kind: 'success',
            text: [
              `Native CLI approval policy: ${cfg.approvalPolicy ?? 'follow the DSH permission picker'}`,
              `Native CLI sandbox: ${cfg.sandbox ?? 'follow the DSH permission picker'}`,
              'Usage: /backend-approval-policy host',
              '   or: /backend-approval-policy <never|on-request|unless-trusted> [read-only|workspace-write|danger-full-access]',
            ].join('\n'),
          }
        }
        if (policy === 'host') {
          cfg.approvalPolicy = null
          cfg.sandbox = null
          ledger.record({ kind: 'approval-policy', policy: 'host', sandbox: null })
          return { kind: 'success', text: 'Native CLI now follows the DSH permission picker for sandbox and approval policy.' }
        }
        if (!['never', 'on-request', 'unless-trusted'].includes(policy)) {
          return { kind: 'error', text: 'policy must be host, never, on-request, or unless-trusted' }
        }
        if (sandbox !== undefined && !['read-only', 'workspace-write', 'danger-full-access'].includes(sandbox)) {
          return { kind: 'error', text: 'sandbox must be read-only, workspace-write, or danger-full-access' }
        }
        cfg.approvalPolicy = policy
        if (sandbox !== undefined) cfg.sandbox = sandbox
        ledger.record({ kind: 'approval-policy', policy, sandbox: sandbox ?? cfg.sandbox ?? null })
        const warning = policy !== 'never' && cfg.sandbox === 'danger-full-access'
          ? ' Warning: danger-full-access may not prompt; choose read-only or workspace-write to see approval cards.'
          : ''
        return {
          kind: 'success',
          text: `Native CLI approval policy: ${policy}; sandbox: ${cfg.sandbox ?? 'follow the DSH permission picker'}.${warning} Run /backend-approval-policy host to follow the picker again.`,
        }
      },
    }), `${name}: /backend-approval-policy`)
  })
}

// ── helpers ────────────────────────────────────────────────────────────────

/**
 * A tool that answers with one line of prose. `render` is mandatory on a tool
 * output declaration, so it cannot be omitted: without it registration fails and
 * the tool simply never exists.
 */
const textOutput = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value) }],
}

/**
 * Read a service off a scope without assuming it was injected. A scoped context
 * exposes `get`; a bare object exposes the property. Either may be absent, and
 * a host without the service must not throw here.
 */
function resolveService(scope, name) {
  if (!scope) return null
  if (typeof scope.get === 'function') {
    try {
      return scope.get(name) || null
    } catch {
      return null
    }
  }
  try {
    return scope[name] || null
  } catch {
    return null
  }
}

/**
 * Read the Host's model catalog. Newer builds register `modelController` with
 * `catalog()`; older ones exposed the same data as
 * `sessionController.modelCatalog()`. A Host with neither reports a failure so
 * callers never claim routability they could not check.
 */
async function readModelCatalog(scope) {
  for (const controller of [resolveService(scope, 'modelController'), resolveService(scope, 'sessionController')]) {
    const read = controller?.catalog ?? controller?.modelCatalog
    if (typeof read !== 'function') continue
    try {
      return { ok: true, value: await read.call(controller) }
    } catch {
      return { ok: false, value: null }
    }
  }
  return { ok: false, value: null }
}

function backendsOf(cfg) {
  const extra = cfg.backends && typeof cfg.backends === 'object' ? cfg.backends : {}
  const agents = Object.fromEntries((cfg.agents ?? [])
    .filter((agent) => agent.enabled !== false)
    .map((agent) => [agent.id, { provider: agent.id, label: agent.name || agent.id }]))
  return {
    ...DEFAULT_BACKENDS,
    ...extra,
    ...agents,
    // A deleted Codex route is not a switch target.
    ...cfg.codexEnabled === false ? {} : { [cfg.providerId]: { provider: cfg.providerId, label: 'Codex (native CLI)' } },
  }
}

function resolveBackend(cfg, name) {
  if (typeof name !== 'string' || name.length === 0) return null
  const known = backendsOf(cfg)[name]
  if (known) return known
  // A raw provider id is accepted, so a route this plugin does not name is
  // still reachable.
  return { provider: name, label: name }
}

/** The first model a provider advertises, which is what a bare switch should use. */
async function defaultModelFor(ctx, provider) {
  try {
    const models = await ctx.llm.listModels(provider)
    return models?.[0]?.id ?? null
  } catch {
    return null
  }
}

/** One-shot delegation targets. Each is an external or in-process child. */
function delegateProviderOf(backend) {
  switch (backend) {
    case 'codex': return 'codex'
    case 'claude-code': return 'claude-code'
    case 'dsh': return 'spawn'
    default: return null
  }
}

/**
 * Render this conversation into a brief for a child that cannot see it.
 * `none` sends the task alone; the others budget the history, and a history
 * that does not fit is trimmed with its omissions named rather than cut
 * silently.
 */
function buildBrief(cfg, agent, mode, task) {
  if (mode === 'none') return { text: task, bytes: Buffer.byteLength(task), kept: 0, omitted: 0 }
  const session = agent?.session
  const messages = session?.deriveMessages?.() ?? []
  const budget = handoffBudget({
    windowTokens: cfg.contextWindow,
    tokenCap: cfg.handoffTokenCap,
    byteCap: cfg.handoffByteCap,
  })
  const injection = buildInjection(messages, mode === 'full' ? budget : Math.min(budget, 24_000))
  const text = injection.items.length > 0
    ? `${injection.items.map((item) => item.content[0].text).join('\n\n')}\n\nTask:\n${task}`
    : task
  return { text, bytes: Buffer.byteLength(text), kept: injection.kept.length, omitted: injection.omittedIds.length }
}
