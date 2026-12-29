// dsh-demiurge: one conversation across providers.
//
// Registers the `codex-native` LLM route (a real `codex app-server` with the
// user's own `~/.codex`), plus the tools and commands that make switching
// between providers and delegating to one-shot backends explicit.

import { basename, delimiter, dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import z from '@deepseek-ai/schemastery'
import { getEnvCaseInsensitive, mergeEnv, tailFileLines } from './shared/fs-utils.mjs'
import { detectObsidian, openDirectoryInOs } from './shared/obsidian-detect.mjs'
import { buildSanitizedDiagnosticReport, clearLedgerLogs, readLedgerLogs } from './shared/log-viewer.mjs'
import { ContextScopeStore, evaluateMcpServerEnabled, evaluateSkillEnabled } from './context-scope/scope-store.mjs'
import { discoverSkills } from './context-scope/skill-discovery.mjs'
import { SkillScopeRuntime } from './context-scope/skill-provider.mjs'
import { McpSessionScoper, collectKnownMcpServers, filterExternalMcpServersForCwd } from './context-scope/mcp-scoper.mjs'
import { CodexNativeAdapter } from './codex/adapter.mjs'
import { AcpAdapter } from './acp/adapter.mjs'
import { Ledger } from './codex/ledger.mjs'
import { readMcpSnapshot, specForKey, syncMcpCell } from './mcp/manager.mjs'
import { createMcpToolsCache } from './mcp/tools.mjs'
import { acpServerFor, codexServerFor, injectTargets, readInjectState, targetOfAgent, writeInjectSelection } from './mcp/inject.mjs'
import { McpHubPool } from './mcp/hub-pool.mjs'
import { HubDshBridge } from './mcp/hub-dsh-bridge.mjs'
import { deleteCustomHubServer, updateHubServerConfig, updateHubServerTarget, upsertCustomHubServer } from './mcp/hub-store.mjs'
import { readModelCache, writeModelCache } from './model-cache.mjs'
import { buildInjection, handoffBudget } from './codex/handoff.mjs'
import { describeCodexBin, resolveCodexBin } from './codex/process.mjs'
import { watchHost } from './codex/host-monitor.mjs'
import { decorateAdapter, describeModels, overridesOf } from './model-overrides.mjs'
import { readMinimaxQuota, MINIMAX_WINDOWS } from './minimax-quota.mjs'
import { readOpencodeQuota, OPENCODE_PROVIDER_ID, OPENCODE_WINDOWS } from './opencode-quota.mjs'
import { usageWindowsOf } from './account-quota.mjs'
import { AGENT_TEMPLATES, agentSignatureOf, checkAgentInput, installCommandFor, isBundledCodexPath, loginCommandFor, openLoginTerminal, resolveProgram, runAgentCheck, templateForAgent, updateCommandFor } from './acp/agent-check.mjs'
import { migratePlaybookDirectory, remapNodePlaybookPaths, resolvePlaybookTarget } from './workspace-graph/playbook.mjs'
import { recordSessionTurnMemory } from './workspace-graph/memory.mjs'
import { readAgentChecks, writeAgentCheck } from './acp/check-store.mjs'
import { checkUpdate } from './acp/updates.mjs'
import { resolveService } from './workspace-graph/utils.mjs'
import { WorkspaceCatalog } from './workspace-graph/catalog.mjs'
import { WorkspaceGraphStore } from './workspace-graph/store.mjs'
import { createNativeUserMessage } from './workspace-graph/context-compiler.mjs'
import { WorkspaceGraphBridge } from './workspace-graph/bridge.mjs'
import { WorkspaceOrchestrator } from './workspace-graph/orchestrator.mjs'
import { buildWorkspaceGraphSnapshot, markSessionIdleLRU, registerWorkspaceGraphRoutes, WorkspaceGraphSseHub } from './workspace-graph/routes.mjs'
import { buildWorkspaceGraphSystemContext, createWorkspaceGraphToolSpecs, registerWorkspaceGraphTools } from './workspace-graph/tools.mjs'
import { HUB_MCP_SERVER_NAME, WorkspaceGraphMcpServer, WS_MCP_SERVER_NAME } from './workspace-graph/mcp-server.mjs'

/** Provider status for the settings page. `codex --version` once per five minutes. */
const versionCache = new Map()

/** MiniMax token-plan quota: the ACP agent exposes no method, so it comes from
 * the same HTTP calls the CLI's own usage panel makes. Cached briefly; every
 * failure mode resolves to `null`, which hides the badge instead of erroring. */
const MINIMAX_PROVIDER_ID = 'minimax-code'
const MINIMAX_QUOTA_TTL_MS = 300_000
let minimaxQuotaCache = { at: 0, snapshot: null }
let minimaxQuotaInFlight = null

async function minimaxQuotaSnapshot() {
  if (Date.now() - minimaxQuotaCache.at < MINIMAX_QUOTA_TTL_MS) return minimaxQuotaCache.snapshot
  if (minimaxQuotaInFlight) return minimaxQuotaInFlight
  minimaxQuotaInFlight = (async () => {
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
  })().finally(() => { minimaxQuotaInFlight = null })
  return minimaxQuotaInFlight
}

/** OpenCode Go ("opg") plan: rolling 5h / weekly / monthly, `percent` = used. */
const OPENCODE_QUOTA_TTL_MS = 300_000
let opencodeQuotaCache = { at: 0, snapshot: null }
let opencodeQuotaInFlight = null

async function opencodeQuotaSnapshot() {
  if (Date.now() - opencodeQuotaCache.at < OPENCODE_QUOTA_TTL_MS) return opencodeQuotaCache.snapshot
  if (opencodeQuotaInFlight) return opencodeQuotaInFlight
  opencodeQuotaInFlight = (async () => {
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
  })().finally(() => { opencodeQuotaInFlight = null })
  return opencodeQuotaInFlight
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
    let timer = null
    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve(result ?? null)
    }
    try {
      const resolved = typeof bin === 'object' && bin !== null ? bin : resolveCodexBin(bin)
      if (!resolved) return finish(null)
      const child = spawn(resolved.command, [...(resolved.prefix ?? []), '--version'], {
        shell: resolved.shell === true,
        windowsHide: true,
        env: resolved.env ? mergeEnv(process.env, resolved.env) : process.env,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      let text = ''
      child.stdout?.on('data', (chunk) => { text += String(chunk) })
      child.on('error', () => finish(null))
      child.on('exit', () => finish(text.trim().split(/\r?\n/)[0] || null))
      timer = setTimeout(() => {
        try { child.kill() } catch { /* already gone */ }
        finish(text.trim().split(/\r?\n/)[0] || null)
      }, 3000)
      timer.unref?.()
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
  const match = /"(%~?dp0%[^"]+\.(?:cjs|mjs|js))"/i.exec(text)
  if (!match) return null
  const dir = dirname(shim)
  return match[1].replace(/^%~?dp0%/i, () => dir).replaceAll('\\', '/')
}

/**
 * A real node for the shim's JS entry. Electron's main process is not node, so
 * the fallback asks it to behave as one; a PATH `node.exe` is preferred because
 * it keeps `ELECTRON_RUN_AS_NODE` out of the agent's own environment.
 */
function nodeRuntime() {
  const pathRaw = getEnvCaseInsensitive(process.env, 'PATH', 'win32') ?? ''
  for (const directory of pathRaw.split(delimiter).filter((entry) => entry.length > 0)) {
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
  const pathRaw = getEnvCaseInsensitive(process.env, 'PATH', 'win32') ?? ''
  if (/\.(cmd|bat)$/i.test(program)) {
    if (existsSync(program)) return program
    if (!/[\\/]/.test(program)) {
      for (const directory of pathRaw.split(delimiter).filter((entry) => entry.length > 0)) {
        const candidate = join(directory, program)
        if (existsSync(candidate)) return candidate
      }
    }
    return null
  }
  const directories = /[\\/]/.test(program)
    ? [dirname(program)]
    : pathRaw.split(delimiter).filter((entry) => entry.length > 0)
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
  // Markdown playbook storage & optional Obsidian integration (all volatile hot-reload).
  autoGeneratePlaybook: z.any().volatile(),
  playbookStorageMode: z.any().volatile(),
  playbookRelativeDir: z.any().volatile(),
  playbookBaseDir: z.any().volatile(),
  obsidianVaultPath: z.any().volatile(),
  obsidianSubdir: z.any().volatile(),
  obsidianCompatFormat: z.any().volatile(),
  // Canvas orchestration global defaults.
  defaultAutomationMode: z.any().volatile(),
  defaultReviewPolicy: z.any().volatile(),
  autoReviewScaleThreshold: z.any().volatile(),
  defaultRoutingPolicy: z.any().volatile(),
  defaultMaxRounds: z.any().volatile(),
  defaultMaxAutoNodes: z.any().volatile(),
  defaultIsolation: z.any().volatile(),
  autoNudgeLimit: z.any().volatile(),
  // Single-session handoff quality & project memory controls.
  handoffStateSnapshot: z.any().volatile(),
  forwardDynamicSystemPrompt: z.any().volatile(),
  handoffIncludeProjectMemory: z.any().volatile(),
  handoffByteCapAuto: z.any().volatile(),
  projectMemoryEnabled: z.any().volatile(),
  memoryAutoCapture: z.any().volatile(),
  useAgentsMdRules: z.any().volatile(),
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
  handoffTokenCap: z.any().volatile(),
  handoffByteCap: z.any().volatile(),
  mirrorTools: z.any(),
  // On by default. A live steer reaches the agent inside the running turn; the
  // Host keeps its copy in `next-step` and runs one more step for it, which the
  // adapter answers with a note instead of asking the agent again. Set false to
  // leave a steer where the Host put it, one step late.
  liveSteer: z.any().volatile(),
  sandbox: z.any(),
  approvalPolicy: z.any(),
  idleTimeoutMs: z.any().volatile(),
  turnTimeoutMs: z.any().volatile(),
  disposeGraceMs: z.any(),
  acpIdleShutdownMs: z.any().volatile(),
  // How long a turn watches for an agent that resolves its prompt and then
  // keeps talking. Anything that arrives in that window keeps the turn open.
  acpSettleGraceMs: z.any(),
  hostHeapGuardMb: z.any().volatile(),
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
  // Workspace orchestration canvas: max concurrent nodes (1..8, default 3), verify gate & storage dirs.
  graphMaxParallel: z.any().volatile(),
  autoRunVerifyCommand: z.any().volatile(),
  mcpHubPath: z.any(),
  projectScopesPath: z.any(),
  handoffCacheDir: z.any(),
  workspaceGraphsDir: z.any(),
  dshProfileDir: z.any(),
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
    accountAccess: read(config.accountAccess) !== false,
    contextWindow: config.contextWindow ?? 258_400,
    handoffTokenCap: (() => {
      const raw = read(config.handoffTokenCap)
      return Math.max(1000, Math.min(200_000, Math.round(Number(raw ?? 32_000) || 32_000)))
    })(),
    handoffByteCapAuto: read(config.handoffByteCapAuto) !== false,
    handoffByteCap: (() => {
      const tokenCap = Math.max(1000, Math.min(200_000, Math.round(Number(read(config.handoffTokenCap) ?? 32_000) || 32_000)))
      const auto = read(config.handoffByteCapAuto) !== false
      const rawByte = read(config.handoffByteCap)
      if (auto && (rawByte === undefined || rawByte === null)) return Math.max(64_000, tokenCap * 6)
      const parsed = Math.max(4000, Math.min(1_200_000, Math.round(Number(rawByte ?? tokenCap * 6) || tokenCap * 6)))
      return auto ? Math.max(parsed, tokenCap * 6) : parsed
    })(),
    handoffStateSnapshot: read(config.handoffStateSnapshot) !== false,
    forwardDynamicSystemPrompt: read(config.forwardDynamicSystemPrompt) !== false,
    handoffIncludeProjectMemory: read(config.handoffIncludeProjectMemory) !== false,
    projectMemoryEnabled: read(config.projectMemoryEnabled) !== false,
    memoryAutoCapture: ['changes_only', 'all_turns', 'off'].includes(read(config.memoryAutoCapture))
      ? read(config.memoryAutoCapture)
      : 'changes_only',
    useAgentsMdRules: read(config.useAgentsMdRules) !== false,
    autoGeneratePlaybook: read(config.autoGeneratePlaybook) !== false,
    playbookStorageMode: ['workspace', 'custom', 'obsidian'].includes(read(config.playbookStorageMode)) ? read(config.playbookStorageMode) : 'workspace',
    playbookRelativeDir: typeof read(config.playbookRelativeDir) === 'string' && read(config.playbookRelativeDir).trim() ? read(config.playbookRelativeDir).trim() : '.demiurge/orchestration',
    playbookBaseDir: typeof read(config.playbookBaseDir) === 'string' && read(config.playbookBaseDir).trim() ? read(config.playbookBaseDir).trim() : null,
    obsidianVaultPath: typeof read(config.obsidianVaultPath) === 'string' && read(config.obsidianVaultPath).trim() ? read(config.obsidianVaultPath).trim() : null,
    obsidianSubdir: typeof read(config.obsidianSubdir) === 'string' && read(config.obsidianSubdir).trim() ? read(config.obsidianSubdir).trim() : 'Demiurge',
    obsidianCompatFormat: typeof read(config.obsidianCompatFormat) === 'boolean' ? read(config.obsidianCompatFormat) : false,
    defaultAutomationMode: ['manual', 'semi_auto', 'full_auto'].includes(read(config.defaultAutomationMode)) ? read(config.defaultAutomationMode) : 'semi_auto',
    defaultReviewPolicy: ['lead_direct', 'auto_by_scale', 'always_reviewer'].includes(read(config.defaultReviewPolicy)) ? read(config.defaultReviewPolicy) : 'lead_direct',
    defaultReviewPolicyExplicit: ['lead_direct', 'auto_by_scale', 'always_reviewer'].includes(read(config.defaultReviewPolicy)),
    autoReviewScaleThreshold: Math.max(2, Math.min(8, Math.round(Number(read(config.autoReviewScaleThreshold) ?? 3) || 3))),
    defaultRoutingPolicy: read(config.defaultRoutingPolicy) && typeof read(config.defaultRoutingPolicy) === 'object' ? read(config.defaultRoutingPolicy) : null,
    defaultMaxRounds: Math.max(1, Math.min(10, Math.round(Number(read(config.defaultMaxRounds) ?? 3) || 3))),
    defaultMaxAutoNodes: Math.max(1, Math.min(12, Math.round(Number(read(config.defaultMaxAutoNodes) ?? 5) || 5))),
    defaultIsolation: read(config.defaultIsolation) === 'worktree' ? 'worktree' : 'shared',
    autoNudgeLimit: Math.max(0, Math.min(2, Math.round(Number(read(config.autoNudgeLimit) ?? 1)))),
    mirrorTools: config.mirrorTools !== false,
    liveSteer: read(config.liveSteer) !== false,
    sandbox: config.sandbox ?? null,
    // null follows ~/.codex; otherwise never | on-request | unless-trusted.
    approvalPolicy: config.approvalPolicy ?? null,
    idleTimeoutMs: Math.max(15_000, Math.min(1_800_000, Number(read(config.idleTimeoutMs) ?? 120_000) || 120_000)),
    turnTimeoutMs: Math.max(30_000, Math.min(3_600_000, Number(read(config.turnTimeoutMs) ?? 600_000) || 600_000)),
    disposeGraceMs: config.disposeGraceMs ?? 3000,
    acpIdleShutdownMs: Math.max(0, Number(read(config.acpIdleShutdownMs) ?? 600_000)),
    acpSettleGraceMs: config.acpSettleGraceMs ?? 1000,
    // Refuse a new Codex turn above this host heap usage instead of letting V8
    // hit a hard out-of-memory exit. 0 disables the guard.
    hostHeapGuardMb: Math.max(0, Number(read(config.hostHeapGuardMb) ?? 3072) || 0),
    // Host health sampling. 0 for hostHealthIntervalMs disables the sampler.
    hostHealthIntervalMs: config.hostHealthIntervalMs ?? 30_000,
    hostStallMs: config.hostStallMs ?? 500,
    hostHeapStepMb: config.hostHeapStepMb ?? 256,
    ledgerPath: config.ledgerPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'ledger.jsonl'),
    // Session -> Codex thread mapping. Without a file the mapping dies with the
    // process, and a restart silently starts a fresh Codex thread.
    threadStorePath: config.threadStorePath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'threads.json'),
    // Session-scoped native CLI approval grants. null uses
    // $DSH_HOME/demiurge/approvals.json.
    approvalStorePath: config.approvalStorePath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'approvals.json'),
    modelCachePath: config.modelCachePath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'models.json'),
    agentChecksPath: config.agentChecksPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'agent-checks.json'),
    agentAccountsDir: config.agentAccountsDir
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'accounts'),
    // Session-level MCP injection: which variants each agent's sessions get.
    mcpInjectPath: config.mcpInjectPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'mcp-inject.json'),
    // Unified MCP Hub state (auto-migrates legacy mcp-inject.json on first read).
    mcpHubPath: config.mcpHubPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'mcp-hub.json'),
    // Global & per-project MCP + Skill dynamic loading policies.
    projectScopesPath: config.projectScopesPath
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'project-scopes.json'),
    // Local read-only mirror of omitted handoff items so external CLIs can inspect them directly.
    handoffCacheDir: config.handoffCacheDir
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'handoff-cache'),
    // Workspace orchestration canvas concurrency (1..8, default 3) and storage directory.
    graphMaxParallel: Math.max(1, Math.min(8, Math.round(Number(read(config.graphMaxParallel) ?? 3) || 3))),
    autoRunVerifyCommand: read(config.autoRunVerifyCommand) === true,
    dshProfileDir: typeof config.dshProfileDir === 'string' && config.dshProfileDir.trim() ? config.dshProfileDir.trim() : undefined,
    backends: config.backends && typeof config.backends === 'object' ? config.backends : undefined,
    workspaceGraphsDir: config.workspaceGraphsDir
      ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'demiurge', 'workspace-graphs'),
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

/**
 * Idempotent one-time migration from legacy `$DSH_HOME/backend-bridge/` to
 * `$DSH_HOME/demiurge/`. Copies state files & `workspace-graphs/` only when the
 * target does not yet exist; deliberately leaves legacy `accounts/` untouched
 * in place so existing multi-account CLI configs keep their login state.
 */
function migrateLegacyDataDir(dshHome) {
  const legacyRoot = join(dshHome, 'backend-bridge')
  const nextRoot = join(dshHome, 'demiurge')
  if (!existsSync(legacyRoot)) return
  try {
    mkdirSync(nextRoot, { recursive: true })
  } catch {
    return
  }
  const files = ['ledger.jsonl', 'threads.json', 'approvals.json', 'models.json', 'agent-checks.json', 'mcp-inject.json', 'mcp-hub.json']
  for (const rel of files) {
    const src = join(legacyRoot, rel)
    const dst = join(nextRoot, rel)
    if (existsSync(src) && !existsSync(dst)) {
      try { copyFileSync(src, dst) } catch { /* best-effort migration */ }
    }
  }
  const legacyGraphs = join(legacyRoot, 'workspace-graphs')
  const nextGraphs = join(nextRoot, 'workspace-graphs')
  if (existsSync(legacyGraphs) && !existsSync(nextGraphs)) {
    try { cpSync(legacyGraphs, nextGraphs, { recursive: true, errorOnExist: false }) } catch { /* best-effort migration */ }
  }
}

export function apply(ctx, config) {
  if (!config?.ledgerPath && !config?.workspaceGraphsDir && !config?.mcpHubPath) {
    migrateLegacyDataDir(process.env.DSH_HOME || join(homedir(), '.dsh'))
  }
  const cfg = resolveConfig(config)
  const ledger = new Ledger(cfg.ledgerPath)
  const log = (message) => ctx.logger?.info?.(`[${name}] ${message}`)
  // Read live: deleting or restoring the Codex route from the settings page has
  // to reach the next registration check without a restart.
  const codexEnabledNow = () => config?.codexEnabled !== false
  const liveCfg = () => {
    const resolved = resolveConfig(config)
    return {
      ...cfg,
      ...resolved,
      agents: agentsOf(config),
      codexEnabled: codexEnabledNow(),
    }
  }
  // Native actions only use the saved executable and account, never a browser-supplied shell command.
  const nativeAgent = () => {
    const codexHome = cfg.codexHome || cfg.codexEnv?.CODEX_HOME
    return {
      id: cfg.providerId, name: 'Codex', template: 'codex', args: [],
      command: cfg.codexBin || (process.platform === 'win32' ? 'codex' : describeCodexBin(null)) || 'codex',
      env: typeof codexHome === 'string' && codexHome.length > 0 ? { CODEX_HOME: codexHome } : {},
    }
  }
  const actionAgent = raw => raw?.template === 'codex'
    ? (raw.id === cfg.providerId ? checkAgentInput(nativeAgent()) : null) : checkAgentInput(raw)
  // Session-level MCP injection, read live so a settings-page change reaches the
  // next session without a restart. A failure only costs the injection.
  const injectSelection = () => readInjectState(cfg.mcpInjectPath)
  // Unified MCP Hub pool + dynamic DSH host tool registration bridge.
  // Loopback MCP server populated below once wsCatalog/wsGraphStore/wsOrchestrator exist.
  let wsMcpServer = null
  let wsDynamicSystemFor = () => ''
  let hubDshBridge = null
  const mcpHubPool = new McpHubPool({
    getConfig: liveCfg,
    statePath: cfg.mcpHubPath,
    legacyInjectPath: cfg.mcpInjectPath,
    onLedger: (entry) => ledger.record(entry),
    onRegistryChange: () => { void hubDshBridge?.sync({ connectMissing: false }) },
  })
  hubDshBridge = new HubDshBridge({
    ctx,
    hubPool: mcpHubPool,
    onLedger: (entry) => ledger.record(entry),
  })
  hubDshBridge.attach()
  ctx.effect(() => () => { void mcpHubPool.close() }, `${name}: mcp-hub pool`)

  let skillScopeRuntime = null
  let mcpSessionScoper = null
  const contextScopeStore = new ContextScopeStore({
    filePath: cfg.projectScopesPath,
    onChange: () => {
      skillScopeRuntime?.invalidateAll?.()
      mcpSessionScoper?.refreshAll?.({ deferIfRunning: true })
    },
  })
  skillScopeRuntime = new SkillScopeRuntime({
    ctx,
    scopeStore: contextScopeStore,
    onLedger: (entry) => ledger.record(entry),
  })
  mcpSessionScoper = new McpSessionScoper({
    ctx,
    scopeStore: contextScopeStore,
    hubPool: mcpHubPool,
    onLedger: (entry) => ledger.record(entry),
  })
  skillScopeRuntime.attach()
  mcpSessionScoper.attach()

  const resolveCwdForSession = (sessionId = '') => {
    const sid = String(sessionId ?? '').trim()
    if (!sid) return null
    try {
      const sessionsSvc = resolveService(ctx, 'sessions')
      const live = typeof sessionsSvc?.get === 'function' ? sessionsSvc.get(sid) : null
      if (live?.header?.cwd) return String(live.header.cwd)
    } catch { /* ignore */ }
    try {
      const nodeCtx = wsGraphStore?.findSessionNodeContext?.(sid)
      if (nodeCtx?.graph?.workspacePath) return String(nodeCtx.graph.workspacePath)
    } catch { /* ignore */ }
    return null
  }

  const mcpConfigFor = (sessionId = '') => {
    const servers = {}
    const cwd = resolveCwdForSession(sessionId)
    try {
      // Hub-managed direct-mode fallback entries for Codex (filtered by project context scope).
      const directEntries = filterExternalMcpServersForCwd({
        scopeStore: contextScopeStore,
        cwd,
        entries: mcpHubPool.directSpecsForTarget('codex'),
      })
      for (const { id, spec } of directEntries) {
        const entry = codexServerFor(spec)
        if (entry) servers[id] = entry
      }
      // Single unified Hub endpoint when at least one Hub-mode server is shared to Codex.
      if (mcpHubPool.hasHubServersForTarget('codex')) {
        const hubEntry = wsMcpServer?.codexHubEntry?.('codex', sessionId)
        if (hubEntry) servers[HUB_MCP_SERVER_NAME] = hubEntry
      }
    } catch (error) {
      ledger.record({ kind: 'mcp-hub-inject-failed', target: 'codex', error: String(error?.message ?? error).slice(0, 300) })
    }
    try {
      const wsEntry = wsMcpServer?.codexEntry?.(sessionId)
      if (wsEntry) servers[WS_MCP_SERVER_NAME] = wsEntry
    } catch (error) {
      ledger.record({ kind: 'ws-mcp-inject-failed', target: 'codex', error: String(error?.message ?? error).slice(0, 300) })
    }
    return Object.keys(servers).length > 0 ? { mcp_servers: servers } : null
  }
  const mcpServersFor = (agent, capabilities, sessionId = '') => {
    let list = []
    const target = targetOfAgent(agent)
    const cwd = resolveCwdForSession(sessionId)
    if (target) {
      try {
        const directEntries = filterExternalMcpServersForCwd({
          scopeStore: contextScopeStore,
          cwd,
          entries: mcpHubPool.directSpecsForTarget(target),
        })
        for (const { id, spec } of directEntries) {
          const entry = acpServerFor(id, spec, capabilities)
          if (entry && !list.some((item) => item?.name === id)) list.push(entry)
        }
        if (mcpHubPool.hasHubServersForTarget(target)) {
          const hubEntry = wsMcpServer?.acpHubEntry?.(target, sessionId, capabilities)
          if (hubEntry && !list.some((item) => item?.name === HUB_MCP_SERVER_NAME)) list.push(hubEntry)
        }
      } catch (error) {
        ledger.record({ kind: 'mcp-hub-inject-failed', provider: String(agent?.id ?? ''), error: String(error?.message ?? error).slice(0, 300) })
      }
    }
    try {
      const wsEntry = wsMcpServer?.acpEntry?.(sessionId, capabilities)
      if (wsEntry && !list.some((item) => item?.name === WS_MCP_SERVER_NAME)) {
        list = [...list, wsEntry]
      }
    } catch (error) {
      ledger.record({ kind: 'ws-mcp-inject-failed', provider: String(agent?.id ?? ''), error: String(error?.message ?? error).slice(0, 300) })
    }
    return list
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
      const agents = resolveService(ctx, 'agents')
      const directories = resolveService(ctx, 'workingDirectory')
      const session = agents?.get?.(sessionId)?.session
      return session ? directories?.get?.(session) : undefined
    } catch {
      return undefined
    }
  }

  // The host's effective permission for one session, from the two knobs the
  // composer picker writes: `sandbox/mode` and `approval/policy`.
  const permissionForSession = (sessionId) => {
    try {
      const session = resolveService(ctx, 'agents')?.get?.(sessionId)?.session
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
    // Direct canvas role / memory / rules context so Codex never loses host reminders.
    dynamicSystemFor: (sessionId, cwd) => wsDynamicSystemFor(sessionId, cwd),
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
    const deferred = launchMoved && Number(adapter.activeCalls) > 0
    ledger.record({ kind: 'codex-config-applied', launch: launchMoved, display: displayMoved, deferred })
    if (launchMoved && !deferred) void adapter.closeProcess?.()
    ctx.emit?.('llm/models-updated', cfg.providerId)
  }
  ctx.effect(() => ctx.on?.('loader/volatile-update', applyCodexConfig), `${name}: codex config watch`)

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
    configFor: liveCfg,
    dynamicSystemFor: (sessionId, cwd) => wsDynamicSystemFor(sessionId, cwd),
    handoffCacheDir: cfg.handoffCacheDir,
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
      for (const id of ids) ctx.emit?.('llm/models-updated', id)
    }
    acpFacts = facts
    acpIds = ids
  }
  ctx.effect(() => ctx.on?.('loader/volatile-update', syncAcpAgents), `${name}: acp config watch`)
  syncAcpAgents()
  // Decorate model adapters once at plugin apply time so connection reloads never double-wrap them.
  const codexModels = decorateAdapter(adapter, overridesFor)
  const acpModels = decorateAdapter(acpAdapter, overridesFor)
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

  // ── Workspace Graph v2 (project-scoped multi-agent session canvas) ──
  const wsGraphDir = cfg.workspaceGraphsDir
  // Pure read-only live agent lookup so canvas snapshots never write diagnostic entries to ledger.jsonl.
  const liveAgentLookup = (sessionId) => {
    try {
      return resolveService(ctx, 'agents')?.get?.(sessionId)
    } catch {
      return undefined
    }
  }
  const wsCatalog = new WorkspaceCatalog({ ctx, agentForSession: liveAgentLookup })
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
    defaultModelFor: (provider) => defaultModelFor(ctx, provider),
    onLedger: (entry) => ledger.record(entry),
  })
  const wsOrchestrator = new WorkspaceOrchestrator({
    store: wsGraphStore,
    catalog: wsCatalog,
    bridge: wsGraphBridge,
    liveCfg,
    onLedger: (entry) => ledger.record(entry),
  })
  wsGraphSse = new WorkspaceGraphSseHub({
    buildSnapshot: (workspaceId) => buildWorkspaceGraphSnapshot({ workspaceId, catalog: wsCatalog, store: wsGraphStore, liveCfg }),
  })
  // Helper shared by `/api/demiurge/agents` and `ws_list_available_models` tool.
  const buildAvailableModelsPayload = async () => {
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
      const cachedRoute = (!group?.models?.length && !configured?.models?.length)
        ? readModelCache(cfg.modelCachePath, entry.provider)?.route
        : null
      const models = group?.models?.length
        ? group.models
        : configured?.models?.length
          ? configured.models
          : (cachedRoute?.models ?? [])
      return {
        key,
        label: entry.label,
        provider: entry.provider,
        routable: catalogResult.ok && routable.has(entry.provider),
        models: models.map((model) => {
          const badge = typeof model.badge?.text === 'string' ? model.badge.text : undefined
          return {
            id: model.id,
            name: model.name || model.id,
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
    const externalProviderIds = new Set([cfg.providerId, ...external.keys()].filter(Boolean))
    const nativeGroups = (catalog?.groups ?? [])
      .filter((group) => group?.id && !externalProviderIds.has(group.id))
      .map((group) => ({
        id: group.id,
        name: group.name || group.id,
        models: (group.models ?? []).map((model) => ({
          id: model.id,
          name: model.name || model.id,
          ...model.reasoning ? { reasoning: model.reasoning } : {},
          reasoningEfforts: model.reasoning?.efforts?.map((effort) => effort.id)
            ?? model.reasoningEfforts
            ?? [],
        })),
      }))
      .filter((group) => group.models.length > 0)
    return { agents, nativeGroups, nativeProviderId: cfg.providerId, catalog: catalogResult.ok }
  }

  // Single Source of Truth for all `ws_*` tools: register both into DSH host
  // and into the loopback MCP server auto-injected into Codex Native / ACP sessions.
  const wsToolSpecs = createWorkspaceGraphToolSpecs({
    catalog: wsCatalog,
    store: wsGraphStore,
    bridge: wsGraphBridge,
    orchestrator: wsOrchestrator,
    liveCfg,
    listAvailableModels: buildAvailableModelsPayload,
  })
  wsMcpServer = new WorkspaceGraphMcpServer({
    specs: wsToolSpecs,
    hubPool: mcpHubPool,
    isHubServerAllowed: (serverKey, callerSessionId) => {
      const cwd = resolveCwdForSession(callerSessionId)
      const stateNow = contextScopeStore.getState()
      const matched = cwd ? contextScopeStore.findProjectPolicyForCwd(cwd) : null
      return evaluateMcpServerEnabled(`hub:${serverKey}`, {
        globalMcp: stateNow.global.mcp,
        projectPolicy: matched?.policy ?? null,
      })
    },
    onLedger: (entry) => ledger.record(entry),
  })
  void wsMcpServer.start().catch((error) => {
    ledger.record({ kind: 'ws-mcp-server-start-failed', error: String(error?.message ?? error).slice(0, 300) })
  })
  ctx.effect(() => () => { void wsMcpServer?.close() }, `${name}: ws-graph loopback mcp`)

  wsDynamicSystemFor = (sessionId, cwd = '') => buildWorkspaceGraphSystemContext({
    store: wsGraphStore,
    sid: sessionId,
    workspacePath: cwd,
    cfgNow: liveCfg() ?? {},
  })

  registerWorkspaceGraphTools({
    ctx,
    catalog: wsCatalog,
    store: wsGraphStore,
    bridge: wsGraphBridge,
    orchestrator: wsOrchestrator,
    liveCfg,
    listAvailableModels: buildAvailableModelsPayload,
    toolSpecs: wsToolSpecs,
    onLedger: (entry) => ledger.record(entry),
    name,
  })
  // Hook into DSH's real lifecycle events (`agent/turn-stopping` + `agent/status` -> 'idle').
  // Note: DSH 0.3.0-rc.4 has NO `agent/turn-end` event on the EventBus.
  const extractLastAssistantText = (agent) => {
    try {
      const msgs = agent?.session?.deriveMessages?.() ?? []
      for (let i = msgs.length - 1; i >= 0; i -= 1) {
        const m = msgs[i]
        if (m?.role !== 'assistant') continue
        if (typeof m.content === 'string') return m.content
        if (Array.isArray(m.content)) {
          const text = m.content.filter((p) => p?.type === 'text' && typeof p.text === 'string').map((p) => p.text).join('\n')
          if (text.trim()) return text
        }
      }
    } catch { /* ignore */ }
    return ''
  }
  const handleWsGraphTurnComplete = (sid, agent = null, hookOpts = {}) => {
    if (!sid) return
    if (hookOpts.signal?.aborted === true) return
    const lastAssistantText = extractLastAssistantText(agent)
    const steerFn = hookOpts.allowSteer && typeof agent?.steer === 'function'
      ? (text) => agent.steer(createNativeUserMessage(text, { sourceKind: 'agent-message', form: 'delegate', summary: '交接轻提醒' }))
      : null
    const pendingHit = wsOrchestrator.onSessionTurnEnd(sid, {
      enableAutoNudge: hookOpts.enableAutoNudge === true,
      lastAssistantText,
      turn: hookOpts.turn ?? null,
      signal: hookOpts.signal ?? null,
      steer: steerFn,
    })
    const hits = wsGraphStore.findDownstreamEdgesFromSession(sid)
    const knownCtx = pendingHit ? null : wsGraphStore.findSessionNodeContext(sid)
    // Auto-capture session changes into project memory (`sessions/<sid>.md` + `CHANGELOG.md`)
    // for EVERY session in the workspace — even outside the canvas.
    try {
      const cfgNow = liveCfg()
      if (cfgNow.projectMemoryEnabled !== false && cfgNow.memoryAutoCapture !== 'off') {
        const wsId = pendingHit?.workspaceId ?? knownCtx?.workspaceId ?? null
        const graph = wsId ? wsGraphStore.getOrCreate(wsId) : null
        const cwd = graph?.workspacePath || agent?.session?.cwd || sessionCwd(sid) || ''
        if (cwd) {
          const fakeGraph = graph ?? { workspaceId: wsId || 'local', workspacePath: cwd, title: basename(cwd), playbookConfig: { mode: 'inherit' } }
          const pbTarget = resolvePlaybookTarget({ graph: fakeGraph, globalCfg: cfgNow })
          if (pbTarget?.rootDir) {
            const curModel = agent?.model?.current?.()
            const msgs = agent?.session?.deriveMessages?.() ?? []
            const node = knownCtx?.node ?? (wsId ? wsGraphStore.getOrCreate(wsId).nodes?.[`sess:${sid}`] : null)
            recordSessionTurnMemory({
              workspacePath: cwd,
              playbookRootDir: pbTarget.rootDir,
              sessionId: sid,
              title: node?.alias || node?.title || agent?.session?.title || sid.slice(0, 12),
              provider: curModel?.provider || node?.route?.providerId || 'dsh',
              model: curModel?.model || node?.route?.model || null,
              role: node?.role || 'general',
              messages: msgs,
              handoff: node?.lastHandoff || null,
              captureMode: cfgNow.memoryAutoCapture || 'changes_only',
            })
          }
        }
      }
    } catch (error) {
      ledger.record({ kind: 'project-memory-capture-failed', sessionId: sid, error: String(error?.message ?? error).slice(0, 240) })
    }
    if (!pendingHit && hits.length === 0 && !knownCtx) return
    wsCatalog.invalidateSession(sid)
    markSessionIdleLRU(sid)
    if (knownCtx?.node && knownCtx.node.lifecycle === 'working') {
      knownCtx.node.lifecycle = 'settled'
    }
    if (pendingHit?.workspaceId) wsGraphSse?.notify(pendingHit.workspaceId)
    if (knownCtx?.workspaceId) wsGraphSse?.notify(knownCtx.workspaceId)
    if (hits.length === 0) return
    const touched = new Set()
    for (const { workspaceId, edge } of hits) {
      touched.add(workspaceId)
      if (edge.autoSync === true) {
        void wsGraphBridge.syncEdge(workspaceId, edge.from, edge.to, { wake: false }).catch(() => {})
      }
    }
    for (const workspaceId of touched) wsGraphSse?.notify(workspaceId)
  }
  ctx.effect(() => {
    if (typeof ctx.on !== 'function') return undefined
    const disposers = []
    const seenIdleBySession = new Map()
    try {
      const d1 = ctx.on('agent/turn-stopping', ({ agent, turn, signal }) => {
        if (signal?.aborted) return
        const sid = agent?.session?.id ?? agent?.id
        if (!sid) return
        seenIdleBySession.set(sid, Date.now())
        handleWsGraphTurnComplete(sid, agent, { enableAutoNudge: true, allowSteer: true, turn, signal })
      })
      if (typeof d1 === 'function') disposers.push(d1)
    } catch { /* ignore */ }
    try {
      const d2 = ctx.on('agent/status', ({ agent, status }) => {
        if (status !== 'idle') return
        const sid = agent?.session?.id ?? agent?.id
        if (!sid) return
        const last = seenIdleBySession.get(sid) ?? 0
        if (Date.now() - last < 400) return
        seenIdleBySession.set(sid, Date.now())
        handleWsGraphTurnComplete(sid, agent, { enableAutoNudge: false, allowSteer: false })
      })
      if (typeof d2 === 'function') disposers.push(d2)
    } catch { /* ignore */ }
    const watchdogTimer = setInterval(() => {
      try {
        const hits = wsOrchestrator.reconcileAllStale()
        for (const h of hits) wsGraphSse?.notify(h.workspaceId)
      } catch { /* ignore */ }
    }, 60_000)
    watchdogTimer.unref?.()
    disposers.push(() => clearInterval(watchdogTimer))
    return () => {
      for (const d of disposers) {
        try { d() } catch { /* ignore */ }
      }
      seenIdleBySession.clear()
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

  const isTrustedLocalOrigin = (request) => {
    const method = String(request?.method ?? 'GET').toUpperCase()
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true
    const headers = request?.headers
    if (!headers || typeof headers.get !== 'function') return true
    const origin = (headers.get('origin') || '').trim()
    if (!origin || origin === 'null') return true
    try {
      const parsed = new URL(origin)
      if (['app:', 'file:', 'dsh:', 'dsh-app:', 'capacitor:', 'chrome-extension:'].includes(parsed.protocol)) return true
      const host = parsed.hostname.toLowerCase()
      if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return true
      const reqHost = (headers.get('host') || '').trim().toLowerCase()
      if (reqHost && parsed.host.toLowerCase() === reqHost) return true
    } catch {
      return false
    }
    return false
  }

  ctx.inject(['connection'], (scope) => {
    const rawConnection = resolveService(scope, 'connection')
    const rawFetch = rawConnection?.fetch
    if (typeof rawFetch?.register !== 'function') return
    // Never spread (`{ ...rawConnection }`) a Cordis Service Proxy: DSH 0.3's
    // `HostConnectionService` exposes an own enumerable `authentication` field
    // backed by the separate `connection.authentication` sub-service, so object
    // spread trips Cordis's undeclared-dependency guard and aborts the entire
    // route-registration scope (causing every `/api/demiurge/*` route to 404).
    const rawRequestRejection = typeof rawConnection.requestRejection === 'function'
      ? (request) => rawConnection.requestRejection(request)
      : undefined
    const connection = {
      ...(rawRequestRejection ? { requestRejection: rawRequestRejection } : {}),
      fetch: {
        register: (route) => rawFetch.register({
          ...route,
          fetch: async (request, ...rest) => {
            if (!isTrustedLocalOrigin(request)) {
              return Response.json({ error: 'cross-origin write rejected' }, { status: 403, headers: { 'cache-control': 'no-store' } })
            }
            return route.fetch(request, ...rest)
          },
        }),
      },
    }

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
      path: '/api/demiurge/quota',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request?.url ?? '/', 'http://demiurge.local')
        const provider = url.searchParams.get('provider') || cfg.providerId
        // A subscription badge with no data is worse than none: fetch on demand.
        // Unknown providers answer `null`, so no other account's numbers leak in.
        let snapshot = null
        if (provider === MINIMAX_PROVIDER_ID) {
          snapshot = await minimaxQuotaSnapshot()
        } else if (provider === OPENCODE_PROVIDER_ID || provider === 'opencode-go' || provider === 'opencode') {
          snapshot = await opencodeQuotaSnapshot()
        } else if (provider === cfg.providerId && codexEnabledNow()) {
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
      path: '/api/demiurge/client-error',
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

    // Runtime log viewer & sanitized diagnostic export backed by `ledger.jsonl`.
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/logs',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const rej = typeof connection.requestRejection === 'function' ? connection.requestRejection(request) : null
        if (rej) return rej
        const noStore = { 'cache-control': 'no-store' }
        const readTimeline = (wsId) => {
          if (!wsId) return []
          try {
            const g = wsGraphStore.getOrCreate(wsId)
            const r = g.activeRunId ? g.runs?.[g.activeRunId] : null
            return Array.isArray(r?.timeline) ? r.timeline.slice(-60) : []
          } catch { return [] }
        }
        if (request.method === 'GET') {
          const url = new URL(request.url)
          const limit = Number(url.searchParams.get('limit') || 200)
          const level = url.searchParams.get('level') || 'all'
          const module = url.searchParams.get('module') || 'all'
          const query = url.searchParams.get('q') || ''
          const wsId = String(url.searchParams.get('workspaceId') || '').trim()
          const data = readLedgerLogs(cfg.ledgerPath, { limit, level, module, query })
          return Response.json({
            ok: true,
            ...data,
            timeline: readTimeline(wsId),
          }, { headers: noStore })
        }
        let body = {}
        try { body = (await request.json()) ?? {} } catch { body = {} }
        const action = String(body.action || 'export')
        const wsId = String(body.workspaceId || '').trim()
        try {
          if (action === 'export') {
            let pluginVersion = '0.12.0'
            try {
              const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
              if (pkg?.version) pluginVersion = String(pkg.version)
            } catch { /* ignore */ }
            const report = buildSanitizedDiagnosticReport({
              ledgerPath: cfg.ledgerPath,
              pluginVersion,
              recentTimeline: readTimeline(wsId),
            })
            return Response.json({ ok: true, report }, { headers: noStore })
          }
          if (action === 'open-dir') {
            if (!cfg.ledgerPath) return Response.json({ ok: false, error: '当前未配置日志文件' }, { status: 400, headers: noStore })
            mkdirSync(dirname(cfg.ledgerPath), { recursive: true })
            const opened = openDirectoryInOs(dirname(cfg.ledgerPath))
            return Response.json({ ok: opened.ok, error: opened.error ?? null, dir: dirname(cfg.ledgerPath) }, { status: opened.ok ? 200 : 400, headers: noStore })
          }
          if (action === 'clear') {
            clearLedgerLogs(cfg.ledgerPath)
            ledger.record({ kind: 'ledger-cleared', detail: '用户通过日志面板清空了历史日志' })
            const data = readLedgerLogs(cfg.ledgerPath, { limit: 100 })
            return Response.json({ ok: true, ...data }, { headers: noStore })
          }
          return Response.json({ ok: false, error: `unknown log action: ${action}` }, { status: 400, headers: noStore })
        } catch (error) {
          return Response.json({ ok: false, error: String(error?.message ?? error) }, { status: 400, headers: noStore })
        }
      },
    }), `${name}: logs route`)

    // Global & Per-Project MCP + Skill dynamic loading scoper (`/api/demiurge/context-scope`).
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/context-scope',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const rej = typeof connection.requestRejection === 'function' ? connection.requestRejection(request) : null
        if (rej) return rej
        const noStore = { 'cache-control': 'no-store' }

        const buildScopePayload = (rawProjectPath = '', rawWorkspaceId = '') => {
          const stateNow = contextScopeStore.getState()
          const workspaces = wsCatalog?.listWorkspaces?.() || []
          const projectMap = new Map()
          for (const ws of workspaces) {
            if (!ws?.path) continue
            const pKey = ws.path
            projectMap.set(pKey, {
              workspaceId: ws.workspaceId,
              path: ws.path,
              title: ws.title || basename(ws.path) || ws.workspaceId,
              configured: Boolean(contextScopeStore.getProjectPolicy(ws.path)),
            })
          }
          for (const [pKey, pPol] of Object.entries(stateNow.projects || {})) {
            if (![...projectMap.values()].some((x) => x.path.toLowerCase() === pKey.toLowerCase())) {
              projectMap.set(pKey, {
                workspaceId: pPol.workspaceId || null,
                path: pKey,
                title: pPol.title || basename(pKey) || pKey,
                configured: true,
              })
            }
          }
          const projects = [...projectMap.values()].sort((a, b) => a.title.localeCompare(b.title))

          let selectedPath = String(rawProjectPath || '').trim()
          let selectedWorkspaceId = String(rawWorkspaceId || '').trim() || null
          if (!selectedPath && selectedWorkspaceId) {
            const wsHit = workspaces.find((w) => w.workspaceId === selectedWorkspaceId)
            if (wsHit?.path) selectedPath = wsHit.path
          }
          if (selectedPath && !selectedWorkspaceId) {
            const wsHit = workspaces.find((w) => w.path === selectedPath)
            if (wsHit?.workspaceId) selectedWorkspaceId = wsHit.workspaceId
          }

          const matched = selectedPath ? contextScopeStore.findProjectPolicyForCwd(selectedPath) : null
          const projectPolicy = matched?.policy ?? null
          const discovered = discoverSkills({
            projectDir: selectedPath || null,
            customDirs: stateNow.global.skills.customDirs || [],
          })
          const skills = discovered.skills.map((s) => {
            const gRes = evaluateSkillEnabled(s, { globalSkills: stateNow.global.skills, projectPolicy: null })
            const effRes = evaluateSkillEnabled(s, { globalSkills: stateNow.global.skills, projectPolicy })
            return {
              ...s,
              globalEnabled: gRes.enabled,
              enabled: effRes.enabled,
              explicitProjectOverride: effRes.explicitProjectOverride,
            }
          })

          const rawMcps = collectKnownMcpServers({ ctx, hubPool: mcpHubPool })
          const mcpServers = rawMcps.map((srv) => {
            const globalEnabled = evaluateMcpServerEnabled(srv.id, { globalMcp: stateNow.global.mcp, projectPolicy: null })
            const enabled = evaluateMcpServerEnabled(srv.id, { globalMcp: stateNow.global.mcp, projectPolicy })
            return { ...srv, globalEnabled, enabled }
          })

          let totalSkillTokens = 0
          let enabledSkillTokens = 0
          let enabledSkillCount = 0
          for (const s of skills) {
            const tok = Number(s.catalogTokens) || 0
            totalSkillTokens += tok
            if (s.enabled) {
              enabledSkillTokens += tok
              enabledSkillCount += 1
            }
          }
          let totalMcpTokens = 0
          let enabledMcpTokens = 0
          let enabledMcpCount = 0
          for (const m of mcpServers) {
            const tok = Number(m.approxTokens) || 0
            totalMcpTokens += tok
            if (m.enabled) {
              enabledMcpTokens += tok
              enabledMcpCount += 1
            }
          }

          return {
            ok: true,
            externalManagerDetected: skillScopeRuntime.detectExternalSkillsManager(),
            projects,
            selectedProject: selectedPath ? {
              path: selectedPath,
              workspaceId: selectedWorkspaceId,
              title: projectMap.get(selectedPath)?.title || basename(selectedPath) || selectedPath,
              policy: projectPolicy ?? {
                workspaceId: selectedWorkspaceId,
                title: projectMap.get(selectedPath)?.title || basename(selectedPath) || selectedPath,
                skills: { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] },
                mcp: { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] },
              },
              configured: Boolean(projectPolicy),
            } : null,
            globalPolicy: stateNow.global,
            skillRoots: discovered.roots,
            skills,
            mcpServers,
            tokenBudget: {
              totalSkillTokens,
              enabledSkillTokens,
              savedSkillTokens: Math.max(0, totalSkillTokens - enabledSkillTokens),
              totalSkillCount: skills.length,
              enabledSkillCount,
              totalMcpTokens,
              enabledMcpTokens,
              savedMcpTokens: Math.max(0, totalMcpTokens - enabledMcpTokens),
              totalMcpCount: mcpServers.length,
              enabledMcpCount,
              totalTokens: totalSkillTokens + totalMcpTokens,
              enabledTokens: enabledSkillTokens + enabledMcpTokens,
              savedTokens: Math.max(0, (totalSkillTokens + totalMcpTokens) - (enabledSkillTokens + enabledMcpTokens)),
            },
          }
        }

        if (request.method === 'GET') {
          const url = new URL(request.url)
          return Response.json(
            buildScopePayload(url.searchParams.get('projectPath') || '', url.searchParams.get('workspaceId') || ''),
            { headers: noStore },
          )
        }
        let body = {}
        try { body = (await request.json()) ?? {} } catch { body = {} }
        const action = String(body.action || 'update-project')
        try {
          if (action === 'update-global') {
            contextScopeStore.updateGlobal({ skills: body.skills, mcp: body.mcp })
            ledger.record({ kind: 'context-scope-global-updated' })
            return Response.json(buildScopePayload(body.projectPath || '', body.workspaceId || ''), { headers: noStore })
          }
          if (action === 'update-project') {
            let projectPath = String(body.projectPath || '').trim()
            if (!projectPath && body.workspaceId) {
              const ws = wsCatalog?.getWorkspace?.(body.workspaceId)
              if (ws?.path) projectPath = ws.path
            }
            if (!projectPath) return Response.json({ ok: false, error: 'projectPath or workspaceId is required' }, { status: 400, headers: noStore })
            contextScopeStore.updateProject(projectPath, {
              workspaceId: body.workspaceId || null,
              title: body.title || '',
              skills: body.skills,
              mcp: body.mcp,
            })
            ledger.record({ kind: 'context-scope-project-updated', projectPath })
            return Response.json(buildScopePayload(projectPath, body.workspaceId || ''), { headers: noStore })
          }
          if (action === 'reset-project') {
            let projectPath = String(body.projectPath || '').trim()
            if (!projectPath && body.workspaceId) {
              const ws = wsCatalog?.getWorkspace?.(body.workspaceId)
              if (ws?.path) projectPath = ws.path
            }
            if (!projectPath) return Response.json({ ok: false, error: 'projectPath or workspaceId is required' }, { status: 400, headers: noStore })
            contextScopeStore.resetProject(projectPath)
            ledger.record({ kind: 'context-scope-project-reset', projectPath })
            return Response.json(buildScopePayload(projectPath, body.workspaceId || ''), { headers: noStore })
          }
          return Response.json({ ok: false, error: `unknown context-scope action: ${action}` }, { status: 400, headers: noStore })
        } catch (error) {
          return Response.json({ ok: false, error: String(error?.message ?? error) }, { status: 400, headers: noStore })
        }
      },
    }), `${name}: context-scope route`)

    // The composer switcher needs the configured names and whether each route
    // is actually registered on this host; the client cannot see either.
    // The client asks on every window focus, visibility change and picker open,
    // while the catalog behind it moves far slower than that.
    const AGENTS_TTL_MS = 3_000
    let agentsPayload = null
    let agentsPayloadAt = 0
    const buildAgentsPayload = buildAvailableModelsPayload
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/agents',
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
      path: '/api/demiurge/subagents',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const url = new URL(request?.url ?? '/', 'http://demiurge.local')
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
      path: '/api/demiurge/models',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const headers = { 'cache-control': 'no-store' }
        const url = new URL(request?.url ?? '/', 'http://demiurge.local')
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
      path: '/api/demiurge/models/disabled',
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
      path: '/api/demiurge/providers',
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
          preferences: (() => {
            const c = liveCfg()
            return {
              autoGeneratePlaybook: c.autoGeneratePlaybook,
              playbookStorageMode: c.playbookStorageMode,
              playbookRelativeDir: c.playbookRelativeDir,
              playbookBaseDir: c.playbookBaseDir,
              obsidianVaultPath: c.obsidianVaultPath,
              obsidianSubdir: c.obsidianSubdir,
              obsidianCompatFormat: c.obsidianCompatFormat,
              defaultAutomationMode: c.defaultAutomationMode,
              defaultReviewPolicy: c.defaultReviewPolicy,
              autoReviewScaleThreshold: c.autoReviewScaleThreshold,
              defaultRoutingPolicy: c.defaultRoutingPolicy,
              graphMaxParallel: c.graphMaxParallel,
              defaultMaxRounds: c.defaultMaxRounds,
              defaultMaxAutoNodes: c.defaultMaxAutoNodes,
              defaultIsolation: c.defaultIsolation,
              autoNudgeLimit: c.autoNudgeLimit,
              handoffTokenCap: c.handoffTokenCap,
              handoffByteCap: c.handoffByteCap,
              handoffByteCapAuto: c.handoffByteCapAuto,
              handoffStateSnapshot: c.handoffStateSnapshot,
              forwardDynamicSystemPrompt: c.forwardDynamicSystemPrompt,
              handoffIncludeProjectMemory: c.handoffIncludeProjectMemory,
              projectMemoryEnabled: c.projectMemoryEnabled,
              memoryAutoCapture: c.memoryAutoCapture,
              useAgentsMdRules: c.useAgentsMdRules,
              liveSteer: c.liveSteer,
              accountAccess: c.accountAccess,
              acpIdleShutdownMs: c.acpIdleShutdownMs,
              turnTimeoutMs: c.turnTimeoutMs,
              idleTimeoutMs: c.idleTimeoutMs,
              hostHeapGuardMb: c.hostHeapGuardMb,
            }
          })(),
        }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: providers route`)

    // GET /api/demiurge/obsidian-detect
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/obsidian-detect',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => {
        if (typeof connection.requestRejection === 'function') {
          const rej = connection.requestRejection(request)
          if (rej) return rej
        }
        return Response.json(detectObsidian(), { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: obsidian-detect route`)

    // POST /api/demiurge/playbook/migrate (migrate existing project playbooks when global storage changes)
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/playbook/migrate',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        if (typeof connection.requestRejection === 'function') {
          const rej = connection.requestRejection(request)
          if (rej) return rej
        }
        let body = {}
        try {
          const raw = await request.text()
          body = raw.trim() ? JSON.parse(raw) : {}
        } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const fromCfg = body?.from && typeof body.from === 'object' ? body.from : {}
        const toCfg = body?.to && typeof body.to === 'object' ? body.to : liveCfg()
        const removeSource = body?.removeSource === true
        wsGraphStore.ensureHydrated()
        let projectsMigrated = 0
        let filesMigrated = 0
        let filesSkipped = 0
        const conflicts = []
        const details = []
        for (const [workspaceId, graph] of wsGraphStore.graphs.entries()) {
          // Skip projects with an explicit non-inherit override.
          if (graph?.playbookConfig?.mode && graph.playbookConfig.mode !== 'inherit') continue
          const prevTarget = resolvePlaybookTarget({ graph, globalCfg: fromCfg })
          const nextTarget = resolvePlaybookTarget({ graph, globalCfg: toCfg })
          if (!prevTarget.rootDir || !nextTarget.rootDir || prevTarget.rootDir === nextTarget.rootDir) continue
          try {
            const res = migratePlaybookDirectory({
              fromDir: prevTarget.rootDir,
              toDir: nextTarget.rootDir,
              removeSource,
            })
            if (res.migrated > 0 || res.skipped > 0) {
              remapNodePlaybookPaths(graph, prevTarget.rootDir, nextTarget.rootDir)
              wsGraphStore.touch(workspaceId, 'playbook-global-migrated')
              projectsMigrated += 1
              filesMigrated += res.migrated
              filesSkipped += res.skipped
            }
            if (res.conflicts.length > 0) {
              conflicts.push(...res.conflicts.map((f) => `${graph.title || workspaceId}/${f}`))
            }
            details.push({ workspaceId, title: graph.title || workspaceId, ...res })
          } catch (error) {
            details.push({ workspaceId, title: graph.title || workspaceId, ok: false, error: String(error?.message ?? error) })
          }
        }
        return Response.json({
          ok: true,
          projectsMigrated,
          filesMigrated,
          filesSkipped,
          conflicts,
          details,
        }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: playbook migrate route`)

    registerWorkspaceGraphRoutes({
      scope,
      connection,
      catalog: wsCatalog,
      store: wsGraphStore,
      bridge: wsGraphBridge,
      orchestrator: wsOrchestrator,
      sse: wsGraphSse,
      liveCfg,
      name,
    })

    // Optional, on-demand readiness or version check. For ACP agents the
    // browser sends the staged fields so an unsaved edit can be checked; the
    // check runs against a throwaway cwd and never registers a route.
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/agent-detect',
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
      path: '/api/demiurge/agent-login',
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
      path: '/api/demiurge/agent-install',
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

    // Open the template's own update command in a visible terminal. Only
    // template-defined commands are accepted, bundled desktop CLIs are refused,
    // and isolated account home overrides are excluded so updates hit the real
    // CLI installation.
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/agent-update',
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
        const template = templateForAgent(agent)
        if (template?.id === 'codex') {
          const resolved = resolveProgram(agent.command, agent.env)
          if (resolved && isBundledCodexPath(resolved)) {
            return Response.json({
              error: 'Updates with the desktop app',
              bundled: true,
            }, { status: 400, headers: { 'cache-control': 'no-store' } })
          }
        }
        const command = updateCommandFor(agent)
        if (command === null) {
          return Response.json({
            error: 'no update command is known for this agent',
            installUrl: template?.installUrl ?? '',
          }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        const isolatedKeys = new Set(template?.account?.homeEnvKeys ?? [])
        const updateEnv = { ...process.env }
        for (const [key, value] of Object.entries(agent.env ?? {})) {
          if (!isolatedKeys.has(key) && key !== 'HOME' && key !== 'USERPROFILE' && key !== 'CODEX_HOME') {
            updateEnv[key] = value
          }
        }
        const opened = await openLoginTerminal(command, { env: updateEnv, title: 'Demiurge update' })
        if (!opened.ok) {
          return Response.json({ error: opened.error || 'could not open a terminal', command }, {
            status: 502, headers: { 'cache-control': 'no-store' },
          })
        }
        return Response.json({ ok: true, command }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: agent update route`)

    // MCP configurations are read from each agent's native file. The browser
    // only sees redacted summaries; a sync names a source variant and the server
    // Unified target-installation detector shared by MCP & MCP Hub routes.
    // Note: `resolveProgram()` returns an executable path string or null (never `{ found }`).
    const DEFAULT_TARGET_CMDS = {
      claude: 'claude',
      zcode: 'zcode',
      qoder: 'qodercli',
      'qoder-cn': 'qoderclicn',
      minimax: 'mcode',
      agy: 'agy',
      opencode: 'opencode',
    }
    const isTargetInstalled = (targetId, currentCfg, rawInjectTargets) => {
      if (targetId === 'dsh') return true
      if (targetId === 'codex') return Boolean(describeCodexBin(currentCfg.codexBin))
      const configuredAgents = Array.isArray(currentCfg.agents) ? currentCfg.agents : []
      const matchedAgentId = rawInjectTargets[targetId]?.agentId
      const matched = matchedAgentId
        ? configuredAgents.find((a) => String(a?.id ?? '') === matchedAgentId)
        : null
      if (matched?.command) {
        return Boolean(resolveProgram(matched.command, matched.env ?? {}))
      }
      const cmd = DEFAULT_TARGET_CMDS[targetId]
      return cmd ? Boolean(resolveProgram(cmd)) : false
    }

    // copies the secret-bearing definition without routing it through the client.
    const mcpToolsCache = createMcpToolsCache()
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        const currentCfg = liveCfg()
        const snapshot = readMcpSnapshot(config)
        const rawInjectTargets = injectTargets(currentCfg)
        const installedMap = {}
        const targets = snapshot.targets.map((target) => {
          const installed = isTargetInstalled(target.id, currentCfg, rawInjectTargets)
          installedMap[target.id] = installed
          return { ...target, installed }
        })
        const filteredInjectTargets = {}
        for (const [id, entry] of Object.entries(rawInjectTargets)) {
          const installed = Boolean(installedMap[id] ?? isTargetInstalled(id, currentCfg, rawInjectTargets))
          filteredInjectTargets[id] = { ...entry, installed, applicable: Boolean(entry?.applicable && installed) }
        }
        return Response.json({
          targets,
          servers: snapshot.servers,
          // Which targets are installed & started by this plugin.
          inject: {
            targets: filteredInjectTargets,
            selected: injectSelection().targets,
          },
        }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: mcp list route`)

    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp/sync',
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
      path: '/api/demiurge/mcp/inject',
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
      path: '/api/demiurge/mcp/tools',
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

    // Unified MCP Hub routes: single matrix status, per-target sharing, policy config,
    // runtime lifecycle controls, and custom Hub-only MCP definitions.
    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp/hub',
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: async () => {
        const currentCfg = liveCfg()
        const rawInjectTargets = injectTargets(currentCfg)
        const status = mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' })
        const targets = status.targets.map((t) => {
          const installed = isTargetInstalled(t.id, currentCfg, rawInjectTargets)
          return {
            ...t,
            installed,
            applicable: t.id === 'dsh' ? true : Boolean(rawInjectTargets[t.id]?.applicable && installed),
          }
        })
        return Response.json({
          ...status,
          targets,
          dshRegisteredTools: hubDshBridge?.registrations?.size ?? 0,
        }, { headers: { 'cache-control': 'no-store' } })
      },
    }), `${name}: mcp hub status route`)

    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp/hub/target',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let body
        try { body = await request.json() } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        try {
          const key = String(body?.key ?? '').trim()
          const target = String(body?.target ?? '').trim()
          const enabled = body?.enabled === true
          updateHubServerTarget(cfg.mcpHubPath, { key, target, enabled }, cfg.mcpInjectPath)
          mcpHubPool.invalidateCatalogCache()
          if (target === 'dsh') {
            if (enabled) await mcpHubPool.ensureConnected(key).catch(() => {})
            await hubDshBridge?.sync({ connectMissing: false })
          }
          return Response.json({
            ok: true,
            status: mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' }),
          }, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          return Response.json({ error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
      },
    }), `${name}: mcp hub target route`)

    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp/hub/config',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let body
        try { body = await request.json() } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        try {
          const key = String(body?.key ?? '').trim()
          const patch = body?.patch ?? {}
          updateHubServerConfig(cfg.mcpHubPath, { key, patch }, cfg.mcpInjectPath)
          mcpHubPool.invalidateCatalogCache()
          if (patch?.hidden === true || patch?.mode !== undefined || patch?.timeoutMs !== undefined || patch?.idleShutdownMs !== undefined) {
            await mcpHubPool.disconnect(key)
          }
          await hubDshBridge?.sync({ connectMissing: false })
          return Response.json({
            ok: true,
            status: mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' }),
          }, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          return Response.json({ error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
      },
    }), `${name}: mcp hub config route`)

    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp/hub/action',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let body
        try { body = await request.json() } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        try {
          const action = String(body?.action ?? '')
          const key = String(body?.key ?? '').trim()
          if (action === 'connect') {
            await mcpHubPool.ensureConnected(key)
          } else if (action === 'connect-all') {
            const result = await mcpHubPool.connectAll()
            await hubDshBridge?.sync({ connectMissing: false })
            return Response.json({
              ok: true,
              result,
              status: mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' }),
            }, { headers: { 'cache-control': 'no-store' } })
          } else if (action === 'retry') {
            await mcpHubPool.resetAndConnect(key)
          } else if (action === 'disconnect') {
            await mcpHubPool.disconnect(key)
          } else if (action === 'disconnect-all') {
            await mcpHubPool.disconnectAll()
          } else {
            return Response.json({ error: `unknown action: ${action}` }, { status: 400, headers: { 'cache-control': 'no-store' } })
          }
          await hubDshBridge?.sync({ connectMissing: false })
          return Response.json({
            ok: true,
            status: mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' }),
          }, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          return Response.json({
            ok: false,
            error: String(error?.message ?? error).slice(0, 300),
            status: mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' }),
          }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
      },
    }), `${name}: mcp hub action route`)

    scope.effect(() => connection.fetch.register({
      path: '/api/demiurge/mcp/hub/custom',
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let body
        try { body = await request.json() } catch {
          return Response.json({ error: 'invalid JSON body' }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
        try {
          if (body?.action === 'delete') {
            const id = String(body?.id ?? '').trim()
            await mcpHubPool.disconnect(`${id}:custom`)
            deleteCustomHubServer(cfg.mcpHubPath, id, cfg.mcpInjectPath)
            mcpHubPool.invalidateCatalogCache()
          } else {
            const saved = upsertCustomHubServer(cfg.mcpHubPath, {
              id: body?.id,
              spec: body?.spec,
              targets: Array.isArray(body?.targets) ? body.targets : undefined,
            }, cfg.mcpInjectPath)
            mcpHubPool.invalidateCatalogCache()
            await mcpHubPool.disconnect(saved.key)
          }
          await hubDshBridge?.sync({ connectMissing: false })
          return Response.json({
            ok: true,
            status: mcpHubPool.publicStatus({ hubUrl: wsMcpServer?.hubUrl || '' }),
          }, { headers: { 'cache-control': 'no-store' } })
        } catch (error) {
          return Response.json({ error: String(error?.message ?? error).slice(0, 300) }, { status: 400, headers: { 'cache-control': 'no-store' } })
        }
      },
    }), `${name}: mcp hub custom route`)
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
    scope.effect(() => () => { hostTools = null }, `${name}: host-tools cleanup`)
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
        const found = adapter.readOmitted(sessionId, itemId) ?? acpAdapter.readOmitted(sessionId, itemId)
        if (found) {
          return `[Historical ${found.role}; ${found.kind}; item=${found.id}]\n${found.text}`
        }
        const held = [...new Set([...adapter.omittedIds(sessionId), ...acpAdapter.omittedIds(sessionId)])]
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
            description: 'One-shot subagent backend: codex, claude-code, or dsh. (For multi-session project canvas orchestration, use ws_delegate_session.)',
          },
          task: { type: 'string', description: 'The complete instruction for the child.' },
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
        // Prevent canvas closed-loop sessions from bypassing visible orchestration cards via black-box subagents.
        const nodeCtx = typeof parent.id === 'string' ? wsGraphStore.findSessionNodeContext(parent.id) : null
        const activeRun = nodeCtx?.activeRun
        if (activeRun && !['completed', 'stopped'].includes(activeRun.status)) {
          return (
            `[Refused] Current session "${parent.id}" is inside active project-canvas orchestration run "${activeRun.id}" `
            + `(status: ${activeRun.status}). Do NOT use black-box delegate/subagent inside a canvas loop; `
            + `use ws_propose_plan (to create visible execution nodes on the canvas) or ws_dispatch_existing (in manual mode) instead.`
          )
        }
        const rawBackend = String(args.backend ?? '').trim()
        const provider = delegateProviderOf(rawBackend)
        if (!provider) {
          const available = ['codex', 'claude-code', 'dsh']
          const acpHints = Object.keys(backendsOf(liveCfg())).filter((key) => !available.includes(key))
          const hint = acpHints.length > 0
            ? ` Other configured routes (${acpHints.join(', ')}) can be used by switching models (/backend) or creating a canvas node via ws_delegate_session.`
            : ' Use ws_delegate_session for project-canvas orchestration.'
          return `Unknown delegation backend "${rawBackend}". Available one-shot backends: ${available.join(', ')}.${hint}`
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
      name: 'demiurge-log',
      description: 'Show the most recent Demiurge ledger entries',
      input: { hint: '[count]' },
      async handler(inv) {
        const count = Math.min(50, Math.max(1, Number.parseInt(String(inv.rawInput ?? '10'), 10) || 10))
        let lines
        try {
          lines = tailFileLines(cfg.ledgerPath, count)
        } catch {
          return { kind: 'success', text: 'no ledger entries yet' }
        }
        return { kind: 'success', text: lines.join('\n') || 'no ledger entries yet' }
      },
    }), `${name}: /demiurge-log`)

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
/**
 * Read the Host's model catalog from DSH 0.3 `modelController.catalog()`.
 */
async function readModelCatalog(scope) {
  const controller = resolveService(scope, 'modelController')
  if (typeof controller?.catalog !== 'function') return { ok: false, value: null }
  try {
    return { ok: true, value: await controller.catalog() }
  } catch {
    return { ok: false, value: null }
  }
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
