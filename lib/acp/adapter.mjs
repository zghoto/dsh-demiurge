// Generic ACP executable agents exposed as DSH model routes.
//
// This is deliberately a thin client, not a port of T3code's orchestration
// engine: one configured executable owns its session, model, tools, and
// permissions. DSH supplies the conversation route and displays semantic ACP
// updates. Tool calls stay inside the child and are mirrored as activity.

import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { ChunkQueue } from '../codex/span.mjs'
import { buildInjection, extractDynamicSystemPrompt, handoffBudget, imageBlocksOf, turnInput, stripReminders, HandoffArchive } from '../codex/handoff.mjs'
import { captureGitSnapshot } from '../shared/git-snapshot.mjs'
import { readProjectMemorySummary } from '../workspace-graph/memory.mjs'
import { AcpMapper } from './mapper.mjs'
import { turnFailureText } from '../account-quota.mjs'

const DEFAULT_CONTEXT_WINDOW = 258_400
const DEFAULT_IDLE_SHUTDOWN_MS = 600_000
const STARTUP_TIMEOUT_MS = 30_000
// One settings-page test prompt: enough for a cold agent to answer, short enough
// to stay a check instead of a turn.
const CHECK_PROMPT_TIMEOUT_MS = 45_000
// `account/usage_stats` is one account fetch, not a session handshake, but the
// agent may start cold and gather the numbers first; the badge is not worth
// blocking a turn.
const ACCOUNT_USAGE_TIMEOUT_MS = 20_000
// How long an agent's "no such method" is trusted. An upgrade can bring the
// method, so the verdict expires instead of lasting for the whole run.
const ACCOUNT_USAGE_MISSING_TTL_MS = 60 * 60_000
// One JSON-RPC prompt frame carries every image, so a single oversized one is
// dropped rather than risking the turn.
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
// ACP agents only reveal their model list inside `session/new`, so reading a
// catalog costs one short-lived process. Cache it so opening the composer does
// not restart the agent every time.
const CATALOG_TTL_MS = 5 * 60_000
// An agent that keeps streaming after its turn ended would otherwise fill the
// ledger with one line per chunk; the first few say everything a diagnosis needs.
const OUTSIDE_TURN_RECORD_CAP = 20
// An agent that hands work to a subagent and waits for it resolves its prompt
// while one of its tool calls is still running. The turn stays open until that
// work ends, so DSH does not report it as finished while the agent is busy; the
// quiet window and the cap stop a silent agent from holding it forever.
const DEFERRED_QUIET_MS = 3_000
const DEFERRED_MAX_MS = 120_000
const DEFERRED_POLL_MS = 500
// A background subagent closes its tool call the moment it is launched, so the
// turn is held for as long as the agent reports work in flight — not for the
// short window an open tool call gets. The cap only stops an agent that never
// reports back from holding a turn forever.
const DELEGATION_HOLD_MAX_MS = 30 * 60_000
const DELEGATION_POLL_MS = 2_000
const DELEGATION_HOLD_NOTE = '子智能体仍在运行，本轮保持打开；结果回来会直接显示在本轮。'
// Work the agent launched in the background closes its tool call at once and
// reports later, as updates on the same session. The turn stays open for that
// report; an agent that never reports gives the hold up after the idle window.
const BACKGROUND_IDLE_MAX_MS = 90_000
const BACKGROUND_HOLD_MAX_MS = 10 * 60_000
const BACKGROUND_HOLD_NOTE = '后台任务仍在运行，本轮保持打开；结果回来会直接显示在本轮。'
// An agent can also resolve its prompt with every tool call closed and only
// then report back. The turn watches for that for this long after the prompt
// resolves; anything that arrives keeps it open under the deferred rules.
const DEFAULT_SETTLE_GRACE_MS = 1_000
// Updates that arrive after the turn really ended are kept for the next turn on
// the same session, so nothing the agent said on its own is lost.
const LATE_UPDATE_CAP = 200
const LATE_UPDATE_BYTES = 64 * 1024
// Messages steered into a running turn, remembered so the step the Host runs for
// its own copy does not ask the agent to answer them a second time.
const STEER_MEMORY = 20
const STEERED_NOTE = '（这条消息已在上一轮插队送达，agent 已经回答过）'
// A vendor extension can expose the subagents an agent delegated work to, each
// with its own session and transcript. Agents that do not advertise it are read
// from their delegation tool calls instead.
const DELEGATION_METHODS = {
  get: 'mcode/session/delegation/get',
  transcript: 'mcode/session/delegation/transcript',
}
const DELEGATION_NOTIFICATION = 'mcode/session/delegation_update'
// Extension notifications only reach a client that says it understands them.
const DELEGATION_EXTENSION = { version: 1, notifications: true }
const DELEGATION_CAP = 50
const DELEGATION_SESSION_CAP = 50
const DELEGATION_ACTIVITY_CAP = 20
const DELEGATION_TEXT_CAP = 2_000
const DELEGATION_NOTE_CAP = 600
const DELEGATION_TRANSCRIPT_LIMIT = 200

/**
 * The credit multiplier an agent puts in a model description, if any. Qoder
 * writes "Reasoning · Vision · New · 0.30x Credit"; other agents do not, and a
 * missing multiplier must not turn into a badge.
 */
export function creditBadgeOf(description) {
  if (typeof description !== 'string') return null
  const match = /(\d+(?:\.\d+)?)\s*x\s*credit/i.exec(description)
  if (match === null) return null
  const value = Number(match[1])
  if (!Number.isFinite(value)) return null
  return `${value.toFixed(2)}x`
}

/** What one ACP tool kind means to the person reading the approval card. */
const TOOL_KIND_VERBS = {
  execute: '运行命令',
  edit: '修改文件',
  delete: '删除文件',
  move: '移动文件',
  read: '读取文件',
  search: '搜索内容',
  fetch: '访问网络',
  think: '思考',
  switch_mode: '切换模式',
}
const DEFAULT_VERB = '执行操作'

/** Kinds that change the machine: a read-only session refuses them outright. */
const MUTATING_KINDS = new Set(['execute', 'edit', 'delete', 'move'])
/** Kinds a read-only session grants without asking, as the host's own tools run. */
const READ_ONLY_KINDS = new Set(['read', 'search', 'think'])

/**
 * Agent mode ids per DSH permission level, best match first. Qoder names them
 * `yolo` / `acceptEdits` / `dontAsk`; MiniMax Code keeps the same three levels
 * in a `permissionMode` config option.
 */
const MODE_IDS = {
  bypass: ['yolo', 'bypassPermissions', 'bypass_permissions', 'bypass-permissions'],
  edits: ['acceptEdits', 'accept_edits', 'accept-edits', 'auto'],
  refuse: ['dontAsk', 'dont_ask', 'dont-ask', 'default'],
}

/**
 * The permission level an agent must run at for one session, or null when the
 * host states none. Full access is the only level that grants everything: the
 * sandbox must be unrestricted *and* the host must not ask for approvals.
 */
export function permissionLevelOf(permission) {
  const sandbox = permission?.sandbox
  if (typeof sandbox !== 'string') return null
  if (sandbox === 'danger-full-access') return permission?.approval === 'never' ? 'bypass' : null
  if (sandbox === 'read-only') return 'refuse'
  if (sandbox === 'workspace-write') return 'edits'
  return null
}

const MAX_VALUE_CHARS = 800

function clip(text) {
  const value = String(text)
  return value.length > MAX_VALUE_CHARS
    ? `${value.slice(0, MAX_VALUE_CHARS)}…（已截断，原文 ${value.length} 字符）`
    : value
}

/** Raw input keys worth a label of their own, in the order a reader wants them. */
const KNOWN_FIELDS = [
  ['命令', ['command', 'cmd', 'commandLine', 'command_line', 'script', 'shell']],
  ['说明', ['description', 'explanation', 'reason', 'purpose', 'summary']],
  ['文件', ['file_path', 'filePath', 'path', 'notebook_path', 'target_file', 'filename']],
  ['目录', ['directory', 'dir', 'cwd']],
  ['地址', ['url', 'uri', 'endpoint']],
  ['匹配', ['pattern', 'query', 'glob', 'regex']],
  ['原内容', ['old_string', 'oldString', 'old_text', 'oldText']],
  ['新内容', ['new_string', 'newString', 'new_text', 'newText', 'content', 'text']],
]

function renderValue(value) {
  if (typeof value === 'string') return clip(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return clip(value.join(' '))
  try { return clip(JSON.stringify(value)) } catch { return clip(String(value)) }
}

/**
 * A permission request as the reader of the card needs it: what the agent wants
 * to do, then one labelled block per fact. The raw JSON payload is never shown.
 */
export function describeToolCall(tool = {}, subject = '外部智能体') {
  const kind = typeof tool.kind === 'string' ? tool.kind : ''
  const verb = TOOL_KIND_VERBS[kind] ?? DEFAULT_VERB
  const input = tool.rawInput && typeof tool.rawInput === 'object' && !Array.isArray(tool.rawInput)
    ? tool.rawInput
    : {}
  const sections = []
  const used = new Set()
  for (const [label, keys] of KNOWN_FIELDS) {
    const key = keys.find((candidate) => input[candidate] !== undefined && input[candidate] !== null && input[candidate] !== '')
    if (key === undefined) continue
    used.add(key)
    sections.push([label, renderValue(input[key])])
  }
  const timeoutKey = ['timeout', 'timeoutMs', 'timeout_ms'].find((key) => Number.isFinite(Number(input[key])))
  if (timeoutKey !== undefined) {
    used.add(timeoutKey)
    const value = Number(input[timeoutKey])
    sections.push(['超时', value >= 1000 ? `${Number((value / 1000).toFixed(1))} 秒` : String(value)])
  }
  for (const [key, value] of Object.entries(input)) {
    if (used.has(key) || value === null || value === undefined || value === '') continue
    sections.push([key, renderValue(value)])
  }
  const paths = (Array.isArray(tool.locations) ? tool.locations : [])
    .map((location) => location?.path)
    .filter((path) => typeof path === 'string' && path.length > 0)
  if (paths.length > 0 && !sections.some(([label]) => label === '文件')) sections.push(['文件', clip(paths.join('\n'))])
  for (const entry of Array.isArray(tool.content) ? tool.content : []) {
    if (entry?.type === 'diff') {
      const parts = []
      if (typeof entry.path === 'string' && entry.path.length > 0) parts.push(entry.path)
      if (typeof entry.oldText === 'string' && entry.oldText.length > 0) parts.push(`原内容\n${clip(entry.oldText)}`)
      if (typeof entry.newText === 'string' && entry.newText.length > 0) parts.push(`新内容\n${clip(entry.newText)}`)
      if (parts.length > 0) sections.push(['改动', parts.join('\n')])
    } else if (entry?.type === 'content' && typeof entry.content?.text === 'string' && entry.content.text.length > 0) {
      // The agent often echoes the command here; the reader needs it once.
      const text = clip(entry.content.text)
      if (!sections.some(([, value]) => value.includes(text))) sections.push(['内容', text])
    }
  }
  // The title is often the command itself; repeat it only when nothing else does.
  const title = typeof tool.title === 'string' ? tool.title.trim() : ''
  if (title.length > 0 && !sections.some(([, value]) => value.includes(title))) sections.push(['操作', clip(title)])
  return {
    question: `允许 ${subject} ${verb}？`,
    detail: sections.length > 0
      ? sections.map(([label, value]) => `${label}\n${value}`).join('\n\n')
      : `${subject}没有提供这次操作的细节。`,
  }
}

export class AcpAdapter extends LlmAdapter {
  constructor(options = {}) {
    super()
    this.sdk = options.sdk
    this.sdkReady = options.sdkReady ?? Promise.resolve(options.sdk)
    this.ledger = options.ledger ?? { record() {} }
    this.onDiagnostic = options.onDiagnostic ?? (() => {})
    this.sessionCwd = options.sessionCwd ?? (() => process.cwd())
    // The Host's attachment store, read lazily so a later mount still works.
    this.attachments = options.attachments ?? null
    this.spawn = options.spawn
    this.ask = options.ask
    this.agentForSession = options.agentForSession
    // The host's effective permission for a session: `{sandbox, approval}`.
    this.permissionForSession = options.permissionForSession ?? (() => undefined)
    this.idleShutdownMs = options.idleShutdownMs ?? DEFAULT_IDLE_SHUTDOWN_MS
    this.settleGraceMs = options.settleGraceMs ?? DEFAULT_SETTLE_GRACE_MS
    this.deferredQuietMs = options.deferredQuietMs ?? DEFERRED_QUIET_MS
    this.deferredPollMs = options.deferredPollMs ?? DEFERRED_POLL_MS
    this.backgroundIdleMs = options.backgroundIdleMs ?? BACKGROUND_IDLE_MAX_MS
    // Host state updates (currently the plan list) use this direct channel.
    // No host tool is advertised to the child.
    this.toolsForSession = options.toolsForSession ?? null
    // Servers the settings page injects into this agent's sessions.
    this.mcpServersFor = options.mcpServersFor ?? (() => [])
    // Per-model overrides from the settings page, read lazily: a live write must
    // reach the next turn without a plugin reload.
    this.overridesFor = options.overridesFor ?? (() => ({}))
    // Live plugin config snapshot reader (handoff budgets, state snapshot, dynamic system prompt).
    this.configFor = options.configFor ?? (() => ({}))
    // Optional direct host dynamic system context reader (canvas role, memory, rules).
    this.dynamicSystemFor = options.dynamicSystemFor ?? null
    // Omitted history a later `handoff_read` (or external CLI file read) can still return for ACP turns.
    this.archive = new HandoffArchive({ cacheDir: options.handoffCacheDir ? join(options.handoffCacheDir, 'acp') : null })
    /** @type {Map<string, string>} last forwarded dynamic system hash per session+agent key */
    this.forwardedSystemHashes = new Map()
    /** @type {Map<string, object>} */
    this.agents = new Map()
    /** @type {Map<string, object>} */
    this.sessions = new Map()
    /** @type {Map<string, Promise<object>>} */
    this.openingSessions = new Map()
    /** @type {Map<string, {at: number, models: object[], error: string|null}>} */
    this.catalogs = new Map()
    /** @type {Map<string, Promise<object>>} */
    this.catalogProbes = new Map()
    /** When a command line last answered "no such method" for account usage. */
    this.usageStatsVerdicts = new Map()
    /**
     * Subagents the agents delegated work to, per DSH session. They outlive the
     * ACP session that produced them, so a panel can still show them afterwards.
     * @type {Map<string, Map<string, object>>}
     */
    this.delegations = new Map()
    this.activeStreams = 0
    this.activeChatSessions = new Set()
    this.idleTimer = null
    this.disposed = false
  }

  /**
   * One history item an ACP handoff left out, for the `handoff_read` tool.
   * @param {string} sessionId
   * @param {string} itemId
   */
  readOmitted(sessionId, itemId) {
    return this.archive.read(sessionId, itemId)
  }

  /** Omitted ids still held for an ACP session, oldest first. @param {string} sessionId */
  omittedIds(sessionId) {
    return this.archive.ids(sessionId)
  }

  /** Replace the configured executable routes without changing adapter identity. */
  updateAgents(agents) {
    this.agents = new Map((agents ?? []).map((agent) => [agent.id, agent]))
  }

  providerInfo(provider) {
    return { id: provider, name: this.agents.get(provider)?.name || provider }
  }

  async listModels(provider) {
    const catalog = await this.catalogFor(this.agents.get(provider))
    return catalog.models.map((model) => ({
      provider,
      id: model.id,
      name: model.name || model.id,
      // Qoder puts the price multiplier and its capability flags in the model's
      // description ("Reasoning · Vision · New · 0.30x Credit"). Surface the
      // multiplier as the badge so the picker shows what a switch costs; the
      // rest stays prose in `description`. The Host's catalog reads a badge as
      // `{text, tone}` and drops anything else, so the shape has to be its own.
      ...creditBadgeOf(model.description) === null
        ? {}
        : { badge: { text: creditBadgeOf(model.description), tone: 'neutral' } },
      // The agent either advertises image prompts or it does not; it does not
      // report modalities per model, so the agent-level capability is the honest
      // signal. DSH refuses an attachment for a model without `image` here.
      inputModalities: catalog.imageInput ? ['text', 'image'] : ['text'],
      ...catalog.efforts.length > 0 ? {
        reasoning: {
          efforts: catalog.efforts.map((id) => ({ id, name: id })),
          defaultEffort: catalog.defaultEffort ?? catalog.efforts[0],
        },
      } : {},
    }))
  }

  /**
   * Models for one executable plus the controls that go with them: a live
   * session wins, then the cached `session/new` probe, then the configured list,
   * then a single `default` route. Never throws — the composer asks for this
   * before any turn exists, and a missing login must still leave the route
   * selectable.
   */
  async catalogFor(agent) {
    const blank = { models: [], efforts: [], defaultEffort: undefined, imageInput: false }
    if (!agent) return { ...blank, models: [{ id: 'default', name: 'Default' }] }
    for (const state of this.sessions.values()) {
      if (!state.dead && state.agentId === agent.id && state.models?.length > 0) {
        return {
          models: state.models,
          efforts: state.efforts ?? [],
          defaultEffort: state.defaultEffort,
          imageInput: state.imageInput === true,
        }
      }
    }
    const discovered = await this.discoverCatalog(agent)
    if (discovered.models?.length > 0) {
      return {
        models: discovered.models,
        efforts: discovered.efforts ?? [],
        defaultEffort: discovered.defaultEffort,
        imageInput: discovered.imageInput === true,
      }
    }
    const configured = agent.models?.length > 0
      ? agent.models.map((model) => ({ id: model.id, name: model.name ?? model.id }))
      : [{ id: 'default', name: 'Default' }]
    return { models: configured, efforts: discovered.efforts ?? [], defaultEffort: discovered.defaultEffort, imageInput: discovered.imageInput === true }
  }

  /**
   * Where the last catalog read for this route came from. `'current'` means the
   * agent advertised no list and only named the model it is already using —
   * what an account that lost its entitlement does — so the settings page can
   * say so instead of showing one unexplained row.
   */
  catalogSourceOf(provider) {
    const agent = this.agents.get(provider)
    if (agent === undefined) return null
    const entry = this.catalogs.get(catalogKeyOf(agent))
    return typeof entry?.source === 'string' ? entry.source : null
  }

  /**
   * Read an agent's advertised models by starting it once, creating one session
   * and closing the process again. Failures (a missing login, for example) are
   * cached too, so a broken agent is not respawned on every composer open.
   */
  async discoverCatalog(agent) {
    const key = catalogKeyOf(agent)
    const cached = this.catalogs.get(key)
    if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return cached
    // One probe per command line at a time: the composer asks several times in a
    // row and starting an agent per call would fork a fleet.
    const pending = this.catalogProbes.get(key)
    if (pending) return pending
    const probe = this.probeCatalog(agent, key, cached).finally(() => this.catalogProbes.delete(key))
    this.catalogProbes.set(key, probe)
    return probe
  }

  async probeCatalog(agent, key, cached) {
    const failed = (error) => {
      const entry = { at: Date.now(), models: cached?.models ?? [], source: cached?.source ?? null, error }
      this.catalogs.set(key, entry)
      this.onDiagnostic({ kind: 'acp-catalog-failed', provider: agent.id, error })
      return entry
    }
    if (!this.spawn) return failed('ACP runtime is unavailable')
    const sdk = await this.sdkReady
    if (!sdk) return failed('ACP SDK is unavailable')

    const graceMs = agent.disposeGraceMs ?? 3000
    const cwd = this.sessionCwd(undefined) ?? process.cwd()
    let child
    let stderrTail = ''
    try {
      child = this.spawn({
        argv: [agent.command, ...(agent.args ?? [])],
        cwd,
        stdio: { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' },
        graceMs,
        env: agent.env ?? {},
      })
      // stderr is the only channel an agent has for "not installed" or "not
      // signed in", so the tail of it becomes part of the failure text.
      child.stderr?.on?.('data', (chunk) => { stderrTail = (stderrTail + String(chunk)).slice(-400) })
      if (!child.stdin || !child.stdout) return failed('ACP subprocess did not expose protocol streams')
      // The stream handlers must exist before the first frame: the SDK fails the
      // connection on an inbound notification or request nobody answers.
      const app = sdk.client({ name: 'dsh-demiurge' })
        .onNotification(sdk.methods.client.session.update, () => Promise.resolve())
        .onRequest(sdk.methods.client.session.requestPermission, () => Promise.resolve({ outcome: { outcome: 'cancelled' } }))
      const connection = app.connect(sdk.ndJsonStream(
        NodeWritable.toWeb(child.stdin),
        NodeReadable.toWeb(child.stdout),
      ))
      const initialized = await withTimeout(connection.agent.request(sdk.methods.agent.initialize, {
        protocolVersion: sdk.PROTOCOL_VERSION,
        clientCapabilities: {},
      }), STARTUP_TIMEOUT_MS)
      const created = await withTimeout(connection.agent.request(sdk.methods.agent.session.new, {
        cwd,
        mcpServers: [],
      }), STARTUP_TIMEOUT_MS)
      const found = modelsOf(created)
      const efforts = effortIdsOf(created?.configOptions)
      const entry = {
        at: Date.now(),
        models: found.models,
        source: found.source,
        efforts: efforts.ids,
        defaultEffort: efforts.current,
        imageInput: initialized?.agentCapabilities?.promptCapabilities?.image === true,
        error: null,
      }
      this.catalogs.set(key, entry)
      this.ledger.record({ kind: 'acp-catalog', provider: agent.id, count: found.models.length, efforts: efforts.ids.length, imageInput: entry.imageInput })
      return entry
    } catch (error) {
      // An agent that dies during the handshake is the common failure (not
      // installed, not signed in), so the exit status goes into the ledger.
      const exit = child ? await Promise.race([child.done, sleep(200).then(() => undefined)]).catch(() => undefined) : undefined
      const code = typeof exit === 'object' && exit !== null ? exit.exitCode : exit
      const detail = stderrTail.trim().split(/\r?\n/).slice(-3).join(' | ')
      return failed(`${String(error?.message ?? error)}${code === undefined || code === null ? '' : ` (exit ${code})`}${detail ? ` :: ${detail}` : ''}`)
    } finally {
      if (child) await stopChild(child, graceMs)
    }
  }

  /**
   * The account's own usage (`account/usage_stats`, an ACP extension). The
   * composer badge asks before any session exists, so the route is spawned on
   * demand and closed again. Whether an agent has the method is a property of
   * its build, so one "method not found" is remembered per command line and a
   * route without the extension is not started again for every badge refresh.
   * `null` keeps the badge hidden; the caller caches the answer.
   */
  async accountUsage(agent) {
    if (!this.spawn || this.disposed) return null
    const sdk = await this.sdkReady
    if (!sdk) return null
    const key = catalogKeyOf(agent)
    const verdict = this.usageStatsVerdicts.get(key)
    if (verdict !== undefined && Date.now() - verdict < ACCOUNT_USAGE_MISSING_TTL_MS) return null
    const missing = () => {
      this.usageStatsVerdicts.set(key, Date.now())
      return null
    }
    // A session already open on this route answers from the agent's own cache;
    // a second process costs seconds. Its "no such method" counts for the
    // route; any other failure (a busy connection) falls through to a fresh one.
    for (const state of this.sessions.values()) {
      if (state.dead || state.agentId !== agent.id || !state.connection) continue
      try {
        return await withTimeout(state.connection.agent.request('account/usage_stats', {}), ACCOUNT_USAGE_TIMEOUT_MS)
      } catch (error) {
        if (isMethodMissing(error)) {
          this.ledger.record({ kind: 'acp-usage-stats-failed', provider: agent.id, error: String(error?.message ?? error).slice(0, 200) })
          return missing()
        }
      }
    }
    const graceMs = agent.disposeGraceMs ?? 3000
    const cwd = this.sessionCwd(undefined) ?? process.cwd()
    let child
    try {
      child = this.spawn({
        argv: [agent.command, ...(agent.args ?? [])],
        cwd,
        stdio: { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' },
        graceMs,
        env: agent.env ?? {},
      })
      if (!child.stdin || !child.stdout) return null
      const app = sdk.client({ name: 'dsh-demiurge' })
        .onNotification(sdk.methods.client.session.update, () => Promise.resolve())
        .onRequest(sdk.methods.client.session.requestPermission, () => Promise.resolve({ outcome: { outcome: 'cancelled' } }))
      const connection = app.connect(sdk.ndJsonStream(
        NodeWritable.toWeb(child.stdin),
        NodeReadable.toWeb(child.stdout),
      ))
      await withTimeout(connection.agent.request(sdk.methods.agent.initialize, {
        protocolVersion: sdk.PROTOCOL_VERSION,
        clientCapabilities: {},
      }), STARTUP_TIMEOUT_MS)
      return await withTimeout(connection.agent.request('account/usage_stats', {}), ACCOUNT_USAGE_TIMEOUT_MS)
    } catch (error) {
      // An agent without the extension is the normal case, not a defect.
      this.ledger.record({
        kind: 'acp-usage-stats-failed',
        provider: agent.id,
        error: String(error?.message ?? error).slice(0, 200),
      })
      return isMethodMissing(error) ? missing() : null
    } finally {
      if (child) await stopChild(child, graceMs)
    }
  }

  /**
   * Readiness probe for the settings page: start the agent once against a
   * throwaway cwd, open a temporary ACP session, and optionally send one tiny
   * prompt. Never registers a route or writes into the user's project.
   */
  async checkAgent(agent, { test = false, timeoutMs = CHECK_PROMPT_TIMEOUT_MS } = {}) {
    if (!this.spawn || this.disposed) return { ok: false, connected: false, error: 'ACP runtime is unavailable', models: 0 }
    const sdk = await this.sdkReady
    if (!sdk) return { ok: false, connected: false, error: 'ACP SDK is unavailable', models: 0 }
    const graceMs = agent.disposeGraceMs ?? 3000
    const dir = mkdtempSync(join(tmpdir(), 'dsh-demiurge-check-'))
    let child
    let stderrTail = ''
    let text = ''
    let connected = false
    let models = 0
    try {
      child = this.spawn({
        argv: [agent.command, ...(agent.args ?? [])],
        cwd: dir,
        stdio: { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' },
        graceMs,
        env: agent.env ?? {},
      })
      child.stderr?.on?.('data', (chunk) => { stderrTail = (stderrTail + String(chunk)).slice(-600) })
      if (!child.stdin || !child.stdout) return { ok: false, connected: false, error: 'ACP subprocess did not expose protocol streams', models: 0 }
      const app = sdk.client({ name: 'dsh-demiurge' })
        .onNotification(sdk.methods.client.session.update, ({ params }) => {
          const update = params?.update
          if (update?.sessionUpdate === 'agent_message_chunk' && typeof update.content?.text === 'string' && text.length < 2_000) {
            text += update.content.text
          }
          return Promise.resolve()
        })
        .onRequest(sdk.methods.client.session.requestPermission, () => Promise.resolve({ outcome: { outcome: 'cancelled' } }))
      const connection = app.connect(sdk.ndJsonStream(
        NodeWritable.toWeb(child.stdin),
        NodeReadable.toWeb(child.stdout),
      ))
      await withTimeout(connection.agent.request(sdk.methods.agent.initialize, {
        protocolVersion: sdk.PROTOCOL_VERSION,
        clientCapabilities: {},
      }), STARTUP_TIMEOUT_MS)
      const created = await withTimeout(connection.agent.request(sdk.methods.agent.session.new, {
        cwd: dir,
        mcpServers: [],
      }), STARTUP_TIMEOUT_MS)
      connected = true
      const found = modelsOf(created)
      models = found.models.length
      let result = { ok: true, connected: true, models, reply: null, stopReason: null, durationMs: null }
      if (test) {
        const startedAt = Date.now()
        const prompted = await withTimeout(connection.agent.request(sdk.methods.agent.session.prompt, {
          sessionId: created?.sessionId,
          prompt: [{ type: 'text', text: 'Reply with exactly: ok' }],
        }), timeoutMs)
        result = {
          ...result,
          reply: text.trim().length > 0 ? text.trim().slice(0, 300) : null,
          stopReason: prompted?.stopReason ?? null,
          durationMs: Date.now() - startedAt,
        }
      }
      return result
    } catch (error) {
      const exit = child ? await Promise.race([child.done, sleep(200).then(() => undefined)]).catch(() => undefined) : undefined
      const code = typeof exit === 'object' && exit !== null ? exit.exitCode : exit
      const detail = stderrTail.trim().split(/\r?\n/).slice(-3).join(' | ')
      return {
        ok: false,
        connected,
        models,
        error: `${String(error?.message ?? error)}${code === undefined || code === null ? '' : ` (exit ${code})`}${detail ? ` :: ${detail}` : ''}`,
      }
    } finally {
      if (child) await stopChild(child, graceMs)
      try { rmSync(dir, { recursive: true, force: true }) } catch { /* temp cleanup is best effort */ }
    }
  }

  async resolveModel(provider, model) {
    const agent = this.agents.get(provider)
    const entry = agent?.models?.find((candidate) => candidate.id === model)
    const catalog = await this.catalogFor(agent).catch(() => ({ models: [], efforts: [], imageInput: false }))
    const live = (catalog.models ?? []).find((candidate) => candidate.id === model)
    const efforts = catalog.efforts ?? []
    const staticEfforts = entry?.reasoningEfforts ?? agent?.reasoningEfforts ?? []
    const reasoningEfforts = efforts.length > 0 ? efforts : staticEfforts
    return {
      provider,
      id: model,
      name: live?.name || entry?.name || model,
      inputModalities: catalog.imageInput ? ['text', 'image'] : ['text'],
      context: { contextWindow: live?.contextWindow ?? entry?.contextWindow ?? agent?.contextWindow ?? DEFAULT_CONTEXT_WINDOW },
      ...reasoningEfforts.length > 0 ? {
        reasoning: {
          efforts: reasoningEfforts.map((id) => ({ id, name: id })),
          defaultEffort: catalog.defaultEffort ?? reasoningEfforts[0],
        },
      } : {},
    }
  }

  async prepareCall(provider, model, signal) {
    const agent = this.agents.get(provider)
    const resolved = await this.resolveModel(provider, model)
    return {
      model: resolved,
      stream: (options) => this.streamWithAgent(agent, options),
    }
  }

  async *stream(options) {
    yield* this.streamWithAgent(this.agents.get(options.provider), options)
  }

  async *streamWithAgent(agent, options) {
    if (!agent) {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: 'ACP agent is not configured', code: 'INVALID_REQUEST' } } }
      return
    }
    if (this.disposed) {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: 'ACP adapter was disposed', code: 'TRANSPORT' } } }
      return
    }
    const signal = options.signal
    if (signal?.aborted) {
      yield { type: 'finish', reason: { kind: 'aborted', failure: { message: 'aborted before the ACP turn started', code: 'ABORTED' } } }
      return
    }

    const sessionId = typeof options.sessionId === 'string' ? options.sessionId : `anon-${options.model}`
    const side = options.purpose !== undefined
      || this.activeChatSessions.has(sessionId)
      || !isChatRequest(options.messages)
    const sessionKey = side
      ? `${agent.id}:${sessionId}:side:${randomUUID()}`
      : `${agent.id}:${sessionId}`
    // The Host runs one more step for a message that was steered into the turn
    // that just ended. Asking the agent again would answer it twice.
    const steered = side ? null : takeSteered(this.sessions.get(sessionKey), options.messages)
    if (steered) {
      this.ledger.record({ kind: 'acp-steer-deduped', sessionId, provider: agent.id, messageId: steered.id })
      yield* noteChunks(STEERED_NOTE)
      return
    }

    this.cancelIdleClose()
    this.activeStreams++
    if (!side) this.activeChatSessions.add(sessionId)
    this.ledger.record({
      kind: 'acp-request',
      sessionId,
      provider: agent.id,
      side,
      purpose: options.purpose ?? null,
      messages: (options.messages ?? []).length,
    })
    let state
    let mapper
    let queue
    try {
      state = await this.ensureSession(agent, sessionId, sessionKey, signal, {
        model: options.model,
        reasoningEffort: options.reasoningEffort,
      })
      mapper = new AcpMapper()
      queue = new ChunkQueue()
      const current = state.current = { mapper, queue, signal, lastUpdateAt: Date.now(), holdTimer: null, background: [] }
      await this.configureSession(state, agent, options)
      if (signal?.aborted) {
        mapper.abort().forEach((chunk) => queue.push(chunk))
        queue.close()
        yield* queue
        return
      }
      this.replayLate(state, agent, sessionId, mapper, queue)
      const { prompt, kept } = await this.buildPrompt(agent, state, options, side)
      const startedAt = Date.now()
      const onAbort = () => {
        state.dead = true
        void state.connection.agent.notify(this.sdk.methods.agent.session.cancel, { sessionId: state.remoteSessionId }).catch(() => {})
        void this.closeSession(sessionKey, 'host-abort')
        mapper.abort().forEach((chunk) => queue.push(chunk))
        queue.close()
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      // `session/prompt` only resolves when the whole turn ends, so awaiting it
      // before reading the queue would hold every chunk until the agent is done.
      // The request runs in the background and the queue streams as it fills.
      const finalize = (result, resolvedAt) => {
        mapper.finish(result?.stopReason).forEach((chunk) => queue.push(chunk))
        queue.close()
        if (result?.stopReason !== 'refusal') {
          for (const id of kept) state.delivered.add(id)
          state.lastPromptUserId = lastUserMessage(options.messages ?? [])?.id ?? null
        }
        state.settledAt = Date.now()
        this.ledger.record({
          kind: 'acp-turn',
          sessionId,
          provider: agent.id,
          remoteSessionId: state.remoteSessionId,
          stopReason: result?.stopReason ?? 'unknown',
          durationMs: Date.now() - startedAt,
          heldMs: Date.now() - resolvedAt,
          openTools: openToolCalls(mapper),
        })
        // A subagent can finish long after the turn that started it; the panel
        // reads whatever the agent reports now.
        if (state.delegationMethods) void this.refreshDelegations(sessionId)
      }
      raceAbort(state.connection.agent.request(this.sdk.methods.agent.session.prompt, {
        sessionId: state.remoteSessionId,
        prompt,
      }), signal).then(
        (result) => {
          const resolvedAt = Date.now()
          const ended = result?.stopReason === 'end_turn'
          const open = ended ? openToolCalls(mapper) : []
          const grace = ended && Number.isFinite(this.settleGraceMs) && this.settleGraceMs > 0
            ? this.settleGraceMs
            : 0
          // A background subagent closes its tool call as soon as it is
          // launched, so the registry is the only thing that says the work is
          // still running. The turn stays open until the agent reports it done.
          const delegated = ended && this.hasRunningDelegation(sessionId)
          const background = ended && current.background.length > 0
          if (open.length === 0 && !delegated && !background && grace === 0) {
            finalize(result, resolvedAt)
            return
          }
          // The prompt resolved while a tool call is still running — work handed
          // to a subagent, for example. The agent keeps streaming into this
          // session, so the turn stays open until that work ends.
          if (open.length > 0) {
            this.ledger.record({ kind: 'acp-turn-deferred', sessionId, provider: agent.id, openTools: open })
          }
          if (delegated) {
            this.ledger.record({
              kind: 'acp-turn-held-for-subagent',
              sessionId,
              provider: agent.id,
              subagents: this.runningDelegations(sessionId),
            })
            mapper.note(DELEGATION_HOLD_NOTE).forEach((chunk) => queue.push(chunk))
          }
          if (background) {
            this.ledger.record({
              kind: 'acp-turn-held-for-background',
              sessionId,
              provider: agent.id,
              launches: current.background,
            })
            // A background subagent is already announced by the note above.
            if (!delegated) mapper.note(BACKGROUND_HOLD_NOTE).forEach((chunk) => queue.push(chunk))
          }
          let keptAlive = false
          let lastDelegationPoll = 0
          const check = () => {
            current.holdTimer = null
            if (queue.closed || mapper.done) return
            // A newer turn took the session over; this one can only end.
            if (state.current !== current) {
              finalize(result, resolvedAt)
              return
            }
            const now = Date.now()
            const toolsOpen = openToolCalls(mapper).length > 0
            // An update that arrives after the prompt resolved means the agent is
            // still working, so from here on the turn ends the way a deferred
            // one does: no open tool call and a quiet stretch.
            const late = current.lastUpdateAt > resolvedAt
            if (late && !keptAlive && open.length === 0 && !delegated) {
              keptAlive = true
              this.ledger.record({
                kind: 'acp-turn-kept-alive',
                sessionId,
                provider: agent.id,
                sinceResolveMs: now - resolvedAt,
              })
            }
            // The agent's own view of its subagents is the only thing that says a
            // background one finished, and not every agent pushes it.
            const holding = this.hasRunningDelegation(sessionId)
            if (holding && now - lastDelegationPoll >= DELEGATION_POLL_MS) {
              lastDelegationPoll = now
              void this.refreshDelegations(sessionId)
            }
            // An agent that cannot be asked about its subagents only says they
            // finished by speaking: once it has reported and gone quiet, the work
            // it left running is over.
            const channel = state.delegationMethods !== null
            const stillHolding = holding && (channel || !late)
            const quiet = now - current.lastUpdateAt >= this.deferredQuietMs
            const settled = late || open.length > 0 || stillHolding || background
              ? !toolsOpen && !stillHolding && quiet
                && (!background || late || now - resolvedAt >= this.backgroundIdleMs)
              : now - resolvedAt >= grace
            const cap = holding && channel
              ? DELEGATION_HOLD_MAX_MS
              : background ? BACKGROUND_HOLD_MAX_MS : DEFERRED_MAX_MS
            if (settled || now >= resolvedAt + cap) {
              this.closeBackgroundDelegations(state, late ? 'completed' : 'stopped')
              finalize(result, resolvedAt)
              return
            }
            current.holdTimer = setTimeout(check, this.deferredPollMs)
          }
          current.holdTimer = setTimeout(check, this.deferredPollMs)
        },
        (error) => {
          if (signal?.aborted) return
          this.ledger.record({
            kind: 'acp-turn-failed',
            sessionId,
            provider: agent.id,
            remoteSessionId: state.remoteSessionId,
            durationMs: Date.now() - startedAt,
            error: String(error?.message ?? error).slice(0, 300),
          })
          mapper.fail({ message: turnFailureText(error), code: 'ACP_FAILED' }).forEach((chunk) => queue.push(chunk))
          queue.close()
          state.settledAt = Date.now()
        },
      )
      try {
        yield* queue
      } finally {
        signal?.removeEventListener('abort', onAbort)
        if (current.holdTimer) clearTimeout(current.holdTimer)
        // A consumer that walks away mid-turn must not leave the agent running.
        if (!queue.closed) {
          void state.connection.agent.notify(this.sdk.methods.agent.session.cancel, { sessionId: state.remoteSessionId }).catch(() => {})
        }
      }
    } catch (error) {
      if (signal?.aborted) {
        yield { type: 'finish', reason: { kind: 'aborted', failure: { message: 'ACP turn was aborted', code: 'ABORTED' } } }
        return
      }
      const failure = { message: turnFailureText(error), code: error?.code ?? 'ACP_START_FAILED' }
      // The ledger keeps the agent's own words; only the transcript is reworded.
      this.ledger.record({ kind: 'acp-start-failed', sessionId, provider: agent.id, error: String(error?.message ?? error).slice(0, 300) })
      yield { type: 'finish', reason: { kind: 'error', failure } }
    } finally {
      if (state && state.current?.mapper === mapper) state.current = null
      if (!side) this.activeChatSessions.delete(sessionId)
      if (side) await this.closeSession(sessionKey, 'side-done')
      if (--this.activeStreams === 0) this.scheduleIdleClose()
    }
  }

  /**
   * Keep one update that arrived with no turn left to deliver it to. DSH cannot
   * start a turn by itself, so the buffer is what carries work the agent
   * finished on its own into the next turn on this session.
   */
  bufferLate(state, agent, sessionId, update) {
    if (!update || typeof update.sessionUpdate !== 'string') return
    const size = JSON.stringify(update).length
    if (state.late.length >= LATE_UPDATE_CAP || state.lateBytes + size > LATE_UPDATE_BYTES) {
      if (!state.lateCapped) {
        state.lateCapped = true
        this.ledger.record({ kind: 'acp-late-buffer-capped', sessionId, provider: agent.id, count: state.late.length })
      }
      return
    }
    state.late.push(update)
    state.lateBytes += size
  }

  /** Replay the buffered updates at the start of a turn, ahead of the new ones. */
  replayLate(state, agent, sessionId, mapper, queue) {
    const late = state.late
    if (late.length === 0) return
    state.late = []
    state.lateBytes = 0
    state.lateCapped = false
    const note = `[acp background] ${late.length} update${late.length === 1 ? '' : 's'} arrived after the previous turn ended`
    const chunks = mapper.update({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: note } })
    for (const update of late) chunks.push(...mapper.update(update))
    chunks.forEach((chunk) => queue.push(chunk))
    this.ledger.record({ kind: 'acp-late-replay', sessionId, provider: agent.id, count: late.length })
  }

  /**
   * Push one message into the turn this session is running right now.
   *
   * The Host holds a steer in `next-step` and only releases it when the running
   * step ends, so a steer sent mid-turn would otherwise arrive a whole turn
   * late — and, when the route changed meanwhile, in the wrong provider. The
   * agent's own extension delivers it immediately instead.
   *
   * @param {string} sessionId DSH session id
   * @param {string} text what the user typed
   * @param {string|null} [messageId] the Host's id for that message
   * @returns {Promise<boolean>} whether the agent accepted it
   */
  async steerLive(sessionId, text, messageId = null) {
    if (typeof sessionId !== 'string' || typeof text !== 'string' || text.trim().length === 0) return false
    for (const state of this.sessions.values()) {
      if (state.dead || state.sessionId !== sessionId || state.steerMethod === null) continue
      if (state.current === null) continue
      try {
        const result = await state.agent.request(state.steerMethod, {
          sessionId: state.remoteSessionId,
          text,
        })
        // The Host keeps its own copy for the next step. Remembering the message
        // keeps it out of that step's history, and the entry lets the step be
        // skipped outright once the agent has answered it inside this turn.
        if (typeof messageId === 'string') state.delivered.add(messageId)
        state.steered.push({ id: typeof messageId === 'string' ? messageId : null, text: stripReminders(text), answered: false })
        if (state.steered.length > STEER_MEMORY) state.steered.shift()
        this.ledger.record({
          kind: 'acp-steer',
          sessionId,
          provider: state.agentId,
          remoteSessionId: state.remoteSessionId,
          messageId: typeof messageId === 'string' ? messageId : null,
          mode: typeof result?.mode === 'string' ? result.mode : null,
        })
        return true
      } catch (error) {
        // The turn may already have ended, or the agent may not implement the
        // extension for this session. Either way the Host still has the message
        // queued for the next step, so a refusal is not a failure.
        this.ledger.record({
          kind: 'acp-steer-failed',
          sessionId,
          provider: state.agentId,
          error: String(error?.message ?? error).slice(0, 300),
        })
        return false
      }
    }
    return false
  }

  /** The delegation records of one DSH session, created on first use. */
  recordsFor(sessionId) {
    let records = this.delegations.get(sessionId)
    if (records) return records
    records = new Map()
    this.delegations.set(sessionId, records)
    if (this.delegations.size > DELEGATION_SESSION_CAP) {
      // Drop the session nobody touched longest; a panel only reads its own.
      let oldestKey = null
      let oldestAt = Number.POSITIVE_INFINITY
      for (const [key, entries] of this.delegations) {
        if (key === sessionId) continue
        const at = Math.max(0, ...[...entries.values()].map((record) => record.updatedAtMs))
        if (at < oldestAt) {
          oldestAt = at
          oldestKey = key
        }
      }
      if (oldestKey !== null) this.delegations.delete(oldestKey)
    }
    return records
  }

  /**
   * Remember one subagent, creating it on first sight. Returns the record and
   * whether its state moved, which is what the running turn reports.
   */
  rememberDelegation(state, key, patch) {
    const records = this.recordsFor(state.sessionId)
    let record = records.get(key)
    const before = record?.status ?? null
    if (!record) {
      record = {
        id: key,
        sessionId: state.sessionId,
        provider: state.agentId,
        providerName: state.agentName,
        agentName: null,
        task: null,
        prompt: null,
        status: 'running',
        background: false,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
        toolCallId: null,
        subSessionId: null,
        source: 'tool-call',
        transcript: 'unavailable',
        result: null,
        activity: [],
      }
      records.set(key, record)
      if (records.size > DELEGATION_CAP) {
        const oldest = [...records.values()].sort((left, right) => left.createdAtMs - right.createdAtMs)[0]
        records.delete(oldest.id)
      }
    }
    for (const [field, value] of Object.entries(patch)) {
      if (value === undefined || value === null) continue
      record[field] = value
    }
    if (!Number.isFinite(patch.updatedAtMs)) record.updatedAtMs = Date.now()
    const statusChanged = record.status !== before
    if (statusChanged) {
      this.ledger.record({
        kind: 'acp-delegation',
        sessionId: state.sessionId,
        provider: state.agentId,
        id: record.id,
        status: record.status,
        agentName: record.agentName,
        source: record.source,
      })
    }
    return { record, statusChanged }
  }

  /**
   * The tool call a snapshot member belongs to. Both sides report the same task
   * text, which is what links a launched delegation to the session it runs in.
   */
  matchDelegationTool(records, agentName, task) {
    let match = null
    for (const record of records.values()) {
      if (record.subSessionId !== null || record.source !== 'tool-call') continue
      if (task !== null && record.task !== task) continue
      if (agentName !== null && record.agentName !== null && record.agentName !== agentName) continue
      if (match === null || record.createdAtMs > match.createdAtMs) match = record
    }
    return match
  }

  /**
   * Follow one tool call: a delegation when the agent says so, otherwise work a
   * running subagent did on the same session.
   */
  trackDelegationTool(state, update) {
    const id = typeof update?.toolCallId === 'string' ? update.toolCallId : null
    if (id === null) return null
    const key = `tool:${id}`
    // A closing update often carries only the result, so a tool call already
    // known to be a delegation stays one.
    const known = this.delegations.get(state.sessionId)?.get(key) ?? null
    const found = delegationOf(update) ?? (known === null
      ? null
      : { agentName: known.agentName, task: known.task, prompt: known.prompt, background: known.background })
    if (found === null) {
      this.noteDelegationActivity(state, update)
      return null
    }
    const result = resultTextOf(update)
    const subSessionId = typeof update?.rawOutput?.details?.sub_session_id === 'string'
      ? update.rawOutput.details.sub_session_id
      : null
    const nextStatus = delegationStatusOf(update, found, result)
    if ((nextStatus === 'completed' || nextStatus === 'failed') && known?.childToolIds?.size > 0 && state.current?.mapper?.tools) {
      for (const cid of known.childToolIds) {
        const childTool = state.current.mapper.tools.get(cid)
        if (childTool && childTool.status !== 'completed' && childTool.status !== 'failed') {
          childTool.status = nextStatus
        }
      }
    }
    return this.rememberDelegation(state, key, {
      agentName: found.agentName,
      task: found.task,
      prompt: clipText(found.prompt),
      background: found.background,
      status: nextStatus,
      toolCallId: id,
      subSessionId,
      source: 'tool-call',
      transcript: subSessionId !== null && state.delegationMethods?.transcript ? 'available' : 'unavailable',
      result: clipText(result),
    })
  }

  /**
   * A subagent's own tool calls arrive on the parent session without a parent
   * id. With exactly one delegation running, the work is that one's.
   */
  noteDelegationActivity(state, update) {
    const records = this.delegations.get(state.sessionId)
    if (!records) return
    const open = [...records.values()].filter((record) => record.source === 'tool-call' && record.status === 'running')
    if (open.length !== 1) return
    const record = open[0]
    if (typeof update?.toolCallId === 'string') {
      if (!record.childToolIds) record.childToolIds = new Set()
      record.childToolIds.add(update.toolCallId)
    }
    if (record.activity.length >= DELEGATION_ACTIVITY_CAP) return
    record.activity.push({
      name: typeof update?.title === 'string' ? update.title : typeof update?.name === 'string' ? update.name : 'tool',
      status: typeof update?.status === 'string' ? update.status : null,
      at: Date.now(),
    })
  }

  /**
   * The agent's own view of the subagents it runs. It wins over the tool call:
   * a background delegation's tool call closes while the child keeps working.
   */
  applyDelegationSnapshot(state, snapshot, announce = false) {
    const members = Array.isArray(snapshot?.members) ? snapshot.members : []
    const records = this.recordsFor(state.sessionId)
    for (const member of members) {
      const subSessionId = typeof member?.sessionId === 'string' ? member.sessionId : null
      if (subSessionId === null) continue
      const agentName = typeof member?.agentName === 'string' ? member.agentName : null
      const task = typeof member?.task === 'string' ? member.task : null
      const existing = records.get(subSessionId)
        ?? [...records.values()].find((record) => record.subSessionId === subSessionId)
        ?? this.matchDelegationTool(records, agentName, task)
      if (existing && existing.id !== subSessionId) {
        records.delete(existing.id)
        existing.id = subSessionId
        records.set(subSessionId, existing)
      }
      const tracked = this.rememberDelegation(state, subSessionId, {
        agentName,
        task,
        status: normalizeDelegationStatus(member?.status),
        subSessionId,
        source: 'snapshot',
        transcript: state.delegationMethods?.transcript ? 'available' : 'unavailable',
        createdAtMs: Number.isFinite(member?.createdAtMs) ? member.createdAtMs : undefined,
        updatedAtMs: Number.isFinite(member?.updatedAtMs) ? member.updatedAtMs : undefined,
      })
      if (announce && tracked.statusChanged) this.announceDelegation(state, tracked.record)
    }
  }

  /** Draw a delegation's state inside the turn that is running, if one is. */
  announceDelegation(state, record) {
    const current = state.current
    if (!current || current.mapper.done || current.queue.closed) return
    current.lastUpdateAt = Date.now()
    current.mapper.note(subagentNote(state, record)).forEach((chunk) => current.queue.push(chunk))
  }

  /**
   * Keep the agent's own task list in the host's plan, so the list an agent
   * keeps for itself shows in DSH with the host's own visuals. One write per
   * change: agents resend the whole list for every item they touch.
   */
  queuePlan(state, update) {
    const todos = planTodosOf(update)
    if (todos === null) return
    const key = JSON.stringify(todos)
    if (state.planKey === key) return
    state.planKey = key
    state.planChain = state.planChain.then(() => this.writePlan(state, todos)).catch(() => {})
  }

  async writePlan(state, todos) {
    const agent = this.agentForSession?.(state.sessionId)
    const tools = agent ? this.toolsForSession?.(state.sessionId, agent) : null
    if (!agent || typeof tools?.execute !== 'function') return
    try {
      await tools.execute({
        calls: [{
          type: 'tool-call',
          id: `plan-${randomUUID()}`,
          name: 'todo_write',
          arguments: JSON.stringify({ todos }),
        }],
        agent,
        signal: state.current?.signal,
      })
      this.ledger.record({
        kind: 'acp-plan-synced',
        sessionId: state.sessionId,
        provider: state.agentId,
        count: todos.length,
      })
    } catch (error) {
      this.ledger.record({
        kind: 'acp-plan-failed',
        sessionId: state.sessionId,
        provider: state.agentId,
        error: String(error?.message ?? error).slice(0, 300),
      })
    }
  }

  /**
   * Close the background subagents an agent cannot be asked about. Without a
   * status channel nothing else would ever end them, and a record left running
   * keeps the session from ever closing.
   */
  closeBackgroundDelegations(state, status) {
    if (state.delegationMethods !== null) return
    const records = this.delegations.get(state.sessionId)
    if (!records) return
    for (const record of records.values()) {
      if (record.source !== 'tool-call' || record.background !== true) continue
      if (record.status !== 'running' && record.status !== 'pending') continue
      record.status = status
      record.updatedAtMs = Date.now()
      this.ledger.record({
        kind: 'acp-delegation',
        sessionId: state.sessionId,
        provider: state.agentId,
        id: record.id,
        status,
        source: 'hold-released',
      })
    }
  }

  /** Every subagent this session's agents delegated work to, oldest first. */
  delegationsOf(sessionId) {
    const records = this.delegations.get(sessionId)
    if (!records) return []
    return [...records.values()]
      .sort((left, right) => left.createdAtMs - right.createdAtMs)
      .map(publicDelegation)
  }

  /** Ask every resident agent for its current delegation snapshot. */
  async refreshDelegations(sessionId) {
    for (const state of this.sessions.values()) {
      if (state.dead || state.sessionId !== sessionId || !state.delegationMethods) continue
      try {
        const result = await withTimeout(state.agent.request(state.delegationMethods.get, {
          sessionId: state.remoteSessionId,
        }), STARTUP_TIMEOUT_MS)
        if (result?.snapshot) this.applyDelegationSnapshot(state, result.snapshot, true)
      } catch (error) {
        this.ledger.record({
          kind: 'acp-delegation-refresh-failed',
          sessionId,
          provider: state.agentId,
          error: String(error?.message ?? error).slice(0, 300),
        })
      }
    }
  }

  /** The resident ACP session of one agent for a DSH session, if it is still up. */
  liveStateFor(sessionId, provider) {
    for (const state of this.sessions.values()) {
      if (state.dead || state.sessionId !== sessionId || state.agentId !== provider) continue
      if (typeof state.remoteSessionId !== 'string') continue
      return state
    }
    return null
  }

  /**
   * A subagent's own transcript, when the agent exposes one. Read on demand: a
   * finished subagent can hold a long conversation.
   */
  async subagentTranscript(sessionId, id) {
    const record = this.delegations.get(sessionId)?.get(id)
    if (!record) return { available: false, reason: 'unknown-subagent' }
    if (record.transcript !== 'available' || typeof record.subSessionId !== 'string') {
      return { available: false, reason: 'agent-has-no-transcript' }
    }
    const state = this.liveStateFor(sessionId, record.provider)
    if (!state) return { available: false, reason: 'session-closed' }
    if (typeof state.delegationMethods?.transcript !== 'string' || !state.delegationMethods.transcript) {
      return { available: false, reason: 'agent-has-no-transcript' }
    }
    try {
      const result = await withTimeout(state.agent.request(state.delegationMethods.transcript, {
        sessionId: state.remoteSessionId,
        targetSessionId: record.subSessionId,
        limit: DELEGATION_TRANSCRIPT_LIMIT,
      }), STARTUP_TIMEOUT_MS)
      return {
        available: true,
        targetSessionId: record.subSessionId,
        updates: Array.isArray(result?.updates) ? result.updates : [],
        hasMore: result?.hasMore === true,
      }
    } catch (error) {
      this.ledger.record({
        kind: 'acp-delegation-transcript-failed',
        sessionId,
        provider: record.provider,
        id,
        error: String(error?.message ?? error).slice(0, 300),
      })
      return { available: false, reason: 'request-failed' }
    }
  }

  /** Whether an agent is still running a subagent for this session. */
  hasRunningDelegation(sessionId) {
    const records = this.delegations.get(sessionId)
    if (!records) return false
    for (const record of records.values()) {
      if (record.status === 'running' || record.status === 'pending') return true
    }
    return false
  }

  /** The subagents still working for one session, as the ledger names them. */
  runningDelegations(sessionId) {
    return [...(this.delegations.get(sessionId)?.values() ?? [])]
      .filter((record) => record.status === 'running' || record.status === 'pending')
      .map((record) => ({ id: record.id, agentName: record.agentName, status: record.status }))
  }

  async ensureSession(agent, sessionId, sessionKey, signal, turn = {}) {
    const argsKey = JSON.stringify(agent.args ?? [])
    const envKey = JSON.stringify(agent.env ?? {})
    const existing = this.sessions.get(sessionKey)
    if (existing && !existing.dead && existing.agentId === agent.id
      && existing.command === agent.command && existing.argsKey === argsKey && existing.envKey === envKey) return existing
    const pending = this.openingSessions.get(sessionKey)
    if (pending) {
      const opened = await raceAbort(pending, signal)
      if (opened && !opened.dead && opened.agentId === agent.id
        && opened.command === agent.command && opened.argsKey === argsKey && opened.envKey === envKey) return opened
    }
    const openPromise = this._openSession(agent, sessionId, sessionKey, signal, turn, argsKey, envKey)
    this.openingSessions.set(sessionKey, openPromise)
    try {
      return await openPromise
    } finally {
      if (this.openingSessions.get(sessionKey) === openPromise) {
        this.openingSessions.delete(sessionKey)
      }
    }
  }

  async _openSession(agent, sessionId, sessionKey, signal, turn, argsKey, envKey) {
    const existing = this.sessions.get(sessionKey)
    if (existing && !existing.dead && existing.agentId === agent.id
      && existing.command === agent.command && existing.argsKey === argsKey && existing.envKey === envKey) return existing
    if (existing) await this.closeSession(sessionKey, 'launch-changed')
    signal?.throwIfAborted()
    if (!this.spawn) throw new Error('ACP runtime is unavailable')
    const sdk = await this.sdkReady
    signal?.throwIfAborted()
    if (this.disposed) throw new Error('ACP adapter was disposed')
    if (!sdk) throw new Error('ACP SDK is unavailable')
    this.sdk = sdk

    const cwd = this.sessionCwd(sessionId) ?? process.cwd()
    const child = this.spawn({
      argv: [agent.command, ...(agent.args ?? [])],
      cwd,
      stdio: { stdin: 'pipe', stdout: 'pipe', stderr: 'inherit' },
      graceMs: agent.disposeGraceMs ?? 3000,
      env: agent.env ?? {},
    })
    if (!child.stdin || !child.stdout) {
      try { child.terminate?.() } catch { /* ignore */ }
      throw new Error('ACP subprocess did not expose protocol streams')
    }
    const state = {
      sessionId,
      cwd,
      agentId: agent.id,
      agentName: typeof agent.name === 'string' && agent.name.length > 0 ? agent.name : agent.id,
      command: agent.command,
      argsKey,
      envKey,
      graceMs: agent.disposeGraceMs ?? 3000,
      child,
      connection: null,
      agent: null,
      remoteSessionId: null,
      configOptions: [],
      models: [],
      modelSource: null,
      currentModelId: null,
      modes: [],
      currentModeId: null,
      permissionLevel: null,
      promptImages: false,
      imageInput: false,
      steerMethod: null,
      delegationMethods: null,
      efforts: [],
      defaultEffort: undefined,
      republished: false,
      delivered: new Set(),
      steered: [],
      current: null,
      settledAt: null,
      outsideTurnCount: 0,
      late: [],
      lateBytes: 0,
      lateCapped: false,
      planKey: null,
      planChain: Promise.resolve(),
      dead: false,
    }
    this.sessions.set(sessionKey, state)
    if (this.disposed) {
      await this.closeSession(sessionKey, 'disposed-mid-open')
      throw new Error('ACP adapter was disposed')
    }

    const app = this.sdk.client({ name: 'dsh-demiurge' })
      .onNotification(this.sdk.methods.client.session.update, ({ params }) => {
        if (params?.sessionId !== state.remoteSessionId) return Promise.resolve()
        const current = state.current
        const update = params?.update
        // An agent that republishes its configuration is talking about the
        // session, not about the turn: it must reach the state whether or not a
        // turn is open, and it is never content to replay later.
        if (update?.sessionUpdate === 'config_option_update') {
          this.applyConfigOptions(state, agent, update.configOptions)
          return Promise.resolve()
        }
        if (!current || current.mapper.done) {
          // The agent kept talking after its turn ended — a delegated subagent
          // reporting back, for example. The host's stream is already closed, so
          // this records what arrived, keeps it for the next turn, and counts as
          // activity: the agent is still working.
          if (state.outsideTurnCount < OUTSIDE_TURN_RECORD_CAP) {
            this.ledger.record({
              kind: 'acp-update-outside-turn',
              sessionId,
              provider: agent.id,
              update: typeof update?.sessionUpdate === 'string' ? update.sessionUpdate : null,
              toolCallId: typeof update?.toolCallId === 'string' ? update.toolCallId : null,
              status: typeof update?.status === 'string' ? update.status : null,
              title: typeof update?.title === 'string' ? update.title.slice(0, 120) : null,
              text: typeof update?.content?.text === 'string' ? update.content.text.slice(0, 120) : null,
              sinceTurnMs: state.settledAt === null ? null : Date.now() - state.settledAt,
            })
          } else if (state.outsideTurnCount === OUTSIDE_TURN_RECORD_CAP) {
            this.ledger.record({ kind: 'acp-update-outside-turn-capped', sessionId, provider: agent.id, count: state.outsideTurnCount + 1 })
          }
          state.outsideTurnCount += 1
          this.bufferLate(state, agent, sessionId, update)
          // A delegation that reports back with no turn left still belongs in
          // the panel; there is simply no card to draw it in.
          this.trackDelegationTool(state, update)
          if (this.activeStreams === 0) this.scheduleIdleClose()
          return Promise.resolve()
        }
        current.lastUpdateAt = Date.now()
        // The agent answering inside this turn is what makes a steered message
        // safe to skip when the Host repeats it in the next step.
        if (update?.sessionUpdate === 'agent_message_chunk') {
          for (const entry of state.steered) entry.answered = true
        }
        current.mapper.update(update).forEach((chunk) => current.queue.push(chunk))
        // A delegation is the agent's own business, not the host's tool call:
        // it is tracked here and reported as its own card in this turn.
        const tracked = this.trackDelegationTool(state, update)
        if (tracked?.statusChanged) this.announceDelegation(state, tracked.record)
        // Work the agent leaves running in the background closes its tool call at
        // once, so remembering the launch is what keeps the turn open for the
        // report that arrives after the prompt resolves.
        const launched = backgroundLaunchOf(update)
        if (launched !== null && !current.background.some((entry) => entry.key === launched.key)) {
          current.background.push(launched)
        }
        this.queuePlan(state, update)
        return Promise.resolve()
      })
      // Vendor notifications are not in the SDK's method table, so they need
      // their own params parser.
      .onNotification(DELEGATION_NOTIFICATION, (params) => params, ({ params }) => {
        if (params?.sessionId !== state.remoteSessionId) return Promise.resolve()
        this.applyDelegationSnapshot(state, params?.snapshot, true)
        return Promise.resolve()
      })
      .onRequest(this.sdk.methods.client.session.requestPermission, ({ params }) => this.handlePermission(state, params))

    state.connection = app.connect(this.sdk.ndJsonStream(
      NodeWritable.toWeb(child.stdin),
      NodeReadable.toWeb(child.stdout),
    ))
    state.agent = state.connection.agent
    child.done?.then(
      () => this.onChildExit(state),
      () => this.onChildExit(state),
    )

    try {
      const initialize = (clientCapabilities) => withTimeout(raceAbort(state.agent.request(this.sdk.methods.agent.initialize, {
        protocolVersion: this.sdk.PROTOCOL_VERSION,
        clientCapabilities,
      }), signal), STARTUP_TIMEOUT_MS)
      // Extension notifications only reach a client that declares the namespace.
      // An agent that rejects the unknown capability still has to work, so the
      // handshake is retried without it.
      let initialized
      try {
        initialized = await initialize({ _meta: { 'minimax-code/extensions': DELEGATION_EXTENSION } })
      } catch (error) {
        if (signal?.aborted) throw error
        this.ledger.record({
          kind: 'acp-extension-capability-rejected',
          sessionId,
          provider: agent.id,
          error: String(error?.message ?? error).slice(0, 300),
        })
        initialized = await initialize({})
      }
      // Only agents that advertise image prompts get image blocks; sending one to
      // a text-only agent makes the whole prompt fail.
      state.promptImages = initialized?.agentCapabilities?.promptCapabilities?.image === true
      // MiniMax Code advertises a vendor extension that pushes a message into the
      // turn already running. Without it a steer can only wait for the next step.
      const extensionMethods = initialized?._meta?.['minimax-code/extensions']?.methods
      const advertised = Array.isArray(extensionMethods) ? extensionMethods : []
      state.steerMethod = advertised.includes('mcode/session/steer') ? 'mcode/session/steer' : null
      // The same extension can expose the subagents the agent delegated work to,
      // each with its own session and transcript.
      state.delegationMethods = advertised.includes(DELEGATION_METHODS.get)
        ? {
          get: DELEGATION_METHODS.get,
          transcript: advertised.includes(DELEGATION_METHODS.transcript) ? DELEGATION_METHODS.transcript : null,
        }
        : null
      // Servers the settings page injects for this agent. The catalog probe above
      // stays empty, so reading a model list never starts MCP servers.
      const mcpServers = this.mcpServersFor(agent, initialized?.agentCapabilities?.mcpCapabilities ?? null, sessionId)
      const created = await withTimeout(raceAbort(state.agent.request(this.sdk.methods.agent.session.new, {
        cwd,
        mcpServers,
      }), signal), STARTUP_TIMEOUT_MS)
      signal?.throwIfAborted()
      if (typeof created?.sessionId !== 'string' || created.sessionId.length === 0) {
        throw new Error('ACP agent returned no session id')
      }
      state.remoteSessionId = created.sessionId
      state.configOptions = Array.isArray(created.configOptions) ? created.configOptions : []
      state.modes = (Array.isArray(created?.modes?.availableModes) ? created.modes.availableModes : [])
        .filter((mode) => typeof mode?.id === 'string' && mode.id.length > 0)
      state.currentModeId = typeof created?.modes?.currentModeId === 'string' ? created.modes.currentModeId : null
      const found = modelsOf(created)
      state.models = found.models
      state.modelSource = found.source
      state.currentModelId = typeof created?.models?.currentModelId === 'string' ? created.models.currentModelId : null
      const createdEfforts = effortIdsOf(state.configOptions)
      state.efforts = createdEfforts.ids
      state.defaultEffort = createdEfforts.current
      state.imageInput = state.promptImages
      if (this.disposed || state.dead) throw new Error('ACP adapter was disposed')
      this.ledger.record({
        kind: 'acp-session-start',
        sessionId,
        provider: agent.id,
        remoteSessionId: created.sessionId,
        // Session-scoped values the agent reports: a later `session/new` does
        // not inherit them, so this is what the next turn must re-apply.
        model: state.currentModelId,
        effort: state.defaultEffort,
        contextWindow: findOption(state.configOptions, (option) => option.id === 'contextWindow')?.currentValue ?? null,
      })
      return state
    } catch (error) {
      await this.closeSession(sessionKey, 'open-failed')
      throw error
    }
  }

  onChildExit(state) {
    state.dead = true
    const current = state.current
    if (!current) return
    current.mapper.fail({ message: 'ACP agent process exited before the turn completed', code: 'TRANSPORT' }).forEach((chunk) => current.queue.push(chunk))
    current.queue.close()
  }

  /** Effective context window: the override, else what the agent reported, else our default. */
  windowFor(provider, model, fallback) {
    const value = Number(this.overridesFor(provider)?.[model]?.contextWindow)
    if (Number.isFinite(value) && value > 0) return value
    return Number(fallback) > 0 ? Number(fallback) : DEFAULT_CONTEXT_WINDOW
  }

  /**
   * Push an overridden context window into the agent's own `contextWindow`
   * option. ACP has no standard field for it, so an agent that does not offer
   * the value keeps its own default and the ledger says which case happened.
   */
  async applyContextWindow(state, agent, options) {
    const wanted = Number(this.overridesFor(agent.id)?.[options.model]?.contextWindow)
    if (!Number.isFinite(wanted) || wanted <= 0) return
    const option = findOption(state.configOptions, (entry) => entry.id === 'contextWindow' || entry.category === 'model_config')
    if (!option) {
      this.ledger.record({ kind: 'context-not-applied', provider: agent.id, model: options.model, value: wanted, reason: 'agent-has-no-option' })
      return
    }
    const choices = flattenChoices(option)
    const selected = choices.find((choice) => String(choice.value) === String(wanted) || String(choice.name) === String(wanted))
    if (!selected) {
      this.ledger.record({ kind: 'context-not-applied', provider: agent.id, model: options.model, value: wanted, reason: 'not-offered', offered: choices.map((choice) => choice.value) })
      return
    }
    if (String(selected.value) === String(option.currentValue)) return
    const result = await withTimeout(raceAbort(state.agent.request(this.sdk.methods.agent.session.setConfigOption, {
      sessionId: state.remoteSessionId,
      configId: option.id,
      value: selected.value,
    }), options.signal), STARTUP_TIMEOUT_MS)
    state.configOptions = result?.configOptions ?? state.configOptions
    this.ledger.record({ kind: 'context-applied', provider: agent.id, model: options.model, value: wanted })
  }

  /**
   * Put the agent in the mode the host's permission picker asks for, so a
   * session that runs under Full access stops prompting for every tool. Read on
   * every turn: the picker can change while the session stays resident.
   */
  async applyPermission(state, signal) {
    const level = permissionLevelOf(this.permissionForSession(state.sessionId))
    if (level === null || level === state.permissionLevel) return
    const ids = MODE_IDS[level]
    const sameId = (left, right) => String(left).toLowerCase() === String(right).toLowerCase()
    // The permission config option is the agent's own approval switch, so it
    // wins over `modes`: on some agents those only choose between planning and
    // working, and matching an id there leaves approvals untouched.
    const option = findOption(state.configOptions, (entry) =>
      entry.category === '_permission' || entry.id === 'permissionMode')
    const choices = option ? flattenChoices(option) : []
    const selected = ids.map((id) => choices.find((choice) => sameId(choice.value ?? choice.name, id))).find(Boolean)
    try {
      if (option && selected) {
        if (!sameId(selected.value ?? selected.name, option.currentValue)) {
          const result = await withTimeout(raceAbort(state.agent.request(this.sdk.methods.agent.session.setConfigOption, {
            sessionId: state.remoteSessionId,
            configId: option.id,
            value: selected.value ?? selected.name,
          }), signal), STARTUP_TIMEOUT_MS)
          state.configOptions = result?.configOptions ?? state.configOptions
        }
        state.permissionLevel = level
        this.ledger.record({
          kind: 'acp-permission-mode',
          sessionId: state.sessionId,
          provider: state.agentId,
          level,
          via: 'session/set_config_option',
          configId: option.id,
          value: selected.value ?? selected.name,
        })
        return
      }
      const modeId = ids.find((id) => state.modes.some((mode) => sameId(mode.id, id)))
      if (modeId !== undefined) {
        if (!sameId(state.currentModeId, modeId)) {
          const result = await withTimeout(raceAbort(state.agent.request(
            this.sdk.methods.agent.session.setMode ?? 'session/set_mode',
            { sessionId: state.remoteSessionId, modeId },
          ), signal), STARTUP_TIMEOUT_MS)
          state.currentModeId = modeId
          if (Array.isArray(result?.configOptions)) state.configOptions = result.configOptions
        }
        state.permissionLevel = level
        this.ledger.record({
          kind: 'acp-permission-mode',
          sessionId: state.sessionId,
          provider: state.agentId,
          level,
          via: 'session/set_mode',
          modeId,
        })
        return
      }
      this.ledger.record({
        kind: 'acp-permission-mode-unavailable',
        sessionId: state.sessionId,
        provider: state.agentId,
        level,
        offered: [...state.modes.map((mode) => mode.id), ...choices.map((choice) => choice.value)],
      })
    } catch (error) {
      // A mode the agent refuses must not cost the turn: the permission handler
      // still answers every request from the host's own level.
      this.ledger.record({
        kind: 'acp-permission-mode-failed',
        sessionId: state.sessionId,
        provider: state.agentId,
        level,
        error: String(error?.message ?? error).slice(0, 300),
      })
    }
  }

  /**
   * An agent may republish its configuration mid-session — ZCode does once its
   * account snapshot lands, and the models it offers change with it. The push
   * carries the full option set, so it replaces what `session/new` advertised:
   * merging would keep models the agent can no longer switch to.
   */
  applyConfigOptions(state, agent, configOptions) {
    if (!Array.isArray(configOptions) || configOptions.length === 0) return
    const before = `${state.models.map((model) => model.id).join('\u0000')}\u0001${state.efforts.join('\u0000')}`
    state.configOptions = configOptions
    if (state.modelSource === 'config' || state.modelSource === null) {
      const found = modelsOf({ configOptions })
      if (found.models.length > 0) {
        state.models = found.models
        state.modelSource = found.source
      }
    }
    const efforts = effortIdsOf(state.configOptions)
    state.efforts = efforts.ids
    state.defaultEffort = efforts.current
    const after = `${state.models.map((model) => model.id).join('\u0000')}\u0001${state.efforts.join('\u0000')}`
    const changed = before !== after
    if (changed) state.republished = true
    this.ledger.record({
      kind: 'acp-config-republished',
      sessionId: state.sessionId,
      provider: agent.id,
      models: state.models.length,
      changed,
    })
  }

  async configureSession(state, agent, options) {
    await this.applyPermission(state, options.signal)
    await this.applyContextWindow(state, agent, options)
    // `source: 'current'` means the agent published only the model it is already
    // on (no list to choose from), so switching stays the agent's own business.
    // Its thinking control, however, is a real config option.
    if (state.modelSource === 'current') {
      await this.applyReasoning(state, options)
      return
    }
    // Agents that advertise `models` on `session/new` select with
    // `session/set_model`; the config-option path below is the older shape.
    if (state.modelSource === 'models') {
      if (options.model && options.model !== 'default') {
        const chosen = state.models.find((model) => model.id === options.model)
          ?? state.models.find((model) => model.name === options.model)
          // A session that still names a variant id from before the fold keeps
          // working: the row that variant belongs to is the one to use.
          ?? state.models.find((model) => model.variants
            && Object.values(model.variants).includes(options.model))
        if (!chosen) {
          const error = new Error(`ACP agent does not offer model "${options.model}"`)
          error.code = 'MODEL_UNAVAILABLE'
          throw error
        }
        // A folded row stands for one id per thinking level; the effort this turn
        // asks for decides which one the agent is actually told to use.
        const targetId = variantIdOf(chosen, options.reasoningEffort, state)
        if (targetId !== state.currentModelId) {
          const updated = await withTimeout(raceAbort(state.agent.request('session/set_model', {
            sessionId: state.remoteSessionId,
            modelId: targetId,
          }), options.signal), STARTUP_TIMEOUT_MS)
          state.currentModelId = updated?.models?.currentModelId ?? targetId
          if (Array.isArray(updated?.configOptions)) state.configOptions = updated.configOptions
        }
      }
      // The thinking control is a separate `thought_level` config option, so the
      // effort still applies after the model switch.
      await this.applyReasoning(state, options)
      return
    }
    const modelOption = findOption(state.configOptions, (option) => option.category === 'model' || option.id === 'model')
    if (modelOption) {
      const choices = flattenChoices(modelOption)
      const selected = choices.find((choice) => choice.value === options.model)
        ?? choices.find((choice) => choice.name === options.model)
      if (selected) {
        if (selected.value !== modelOption.currentValue) {
          const result = await withTimeout(raceAbort(state.agent.request(this.sdk.methods.agent.session.setConfigOption, {
            sessionId: state.remoteSessionId,
            configId: modelOption.id,
            value: selected.value,
          }), options.signal), STARTUP_TIMEOUT_MS)
          state.configOptions = result?.configOptions ?? state.configOptions
        }
      } else if (options.model && options.model !== 'default' && modelOption.currentValue !== options.model) {
        if (!state.republished) {
          const error = new Error(`ACP agent does not offer model "${options.model}"`)
          error.code = 'MODEL_UNAVAILABLE'
          throw error
        }
        // The agent republished its models under this session, so the host's id
        // can be one it no longer offers; its own current model keeps the turn.
        this.ledger.record({
          kind: 'acp-model-republished-fallback',
          sessionId: state.sessionId,
          provider: state.agentId,
          model: options.model,
          current: modelOption.currentValue,
        })
      }
    } else if (options.model && options.model !== 'default') {
      const error = new Error(`ACP agent does not expose model selection for "${options.model}"`)
      error.code = 'MODEL_UNAVAILABLE'
      throw error
    }
    await this.applyReasoning(state, options)
  }

  /**
   * Apply a reasoning effort. Agents expose it as a config option
   * (`thought_level` / `thinking`, or `reasoning_effort` by id), which is
   * independent of how the model itself is selected.
   */
  async applyReasoning(state, options) {
    if (!options.reasoningEffort) return
    // A fresh set_model response can re-advertise options; read the live set.
    const reasoningOption = findOption(state.configOptions, (option) =>
      option.category === 'thought_level' || option.category === 'thinking' || option.id === 'reasoning_effort')
    if (!reasoningOption) {
      const error = new Error(`ACP agent does not expose reasoning effort "${options.reasoningEffort}"`)
      error.code = 'MODEL_UNAVAILABLE'
      throw error
    }
    const choices = flattenChoices(reasoningOption)
    const selected = choices.find((choice) => choice.value === options.reasoningEffort)
      ?? choices.find((choice) => choice.name === options.reasoningEffort)
    if (selected && selected.value !== reasoningOption.currentValue) {
      const result = await withTimeout(raceAbort(state.agent.request(this.sdk.methods.agent.session.setConfigOption, {
        sessionId: state.remoteSessionId,
        configId: reasoningOption.id,
        value: selected.value,
      }), options.signal), STARTUP_TIMEOUT_MS)
      state.configOptions = result?.configOptions ?? state.configOptions
      const efforts = effortIdsOf(state.configOptions)
      state.efforts = efforts.ids
      state.defaultEffort = efforts.current
      // The option is session-scoped, so this is the only proof it took: a
      // TUI session the user opens separately starts from the CLI's own default.
      this.ledger.record({
        kind: 'acp-effort-applied',
        sessionId: state.sessionId,
        provider: state.agentId,
        remoteSessionId: state.remoteSessionId,
        effort: selected.value,
      })
    } else if (!selected && reasoningOption.currentValue !== options.reasoningEffort) {
      if (!state.republished) {
        const error = new Error(`ACP agent does not offer reasoning effort "${options.reasoningEffort}"`)
        error.code = 'MODEL_UNAVAILABLE'
        throw error
      }
      this.ledger.record({
        kind: 'acp-effort-republished-fallback',
        sessionId: state.sessionId,
        provider: state.agentId,
        effort: options.reasoningEffort,
        current: reasoningOption.currentValue,
      })
    }
  }

  markDeliveredAssistantHistory(state, messages) {
    if (!state.lastPromptUserId) return
    const start = messages.findIndex((message) => message?.id === state.lastPromptUserId)
    if (start < 0) return
    let end = messages.length
    for (let index = start + 1; index < messages.length; index++) {
      if (isTypedUser(messages[index])) { end = index; break }
    }
    for (let index = start + 1; index < end; index++) {
      const message = messages[index]
      if (message?.role === 'assistant' && typeof message.id === 'string') state.delivered.add(message.id)
    }
  }

  async buildPrompt(agent, state, options, side) {
    const messages = options.messages ?? []
    if (side) {
      return { prompt: await this.promptBlocks(hostPrompt(messages, options), options, state), kept: [] }
    }
    this.markDeliveredAssistantHistory(state, messages)
    // A resident session lives for as long as its agent does, and an id the
    // host no longer sends can never be selected again.
    const present = new Set(messages.map((message) => message?.id).filter((id) => typeof id === 'string'))
    for (const id of state.delivered) {
      if (!present.has(id)) state.delivered.delete(id)
    }
    const liveCfg = this.configFor() ?? {}
    const tokenCap = agent.handoffTokenCap ?? liveCfg.handoffTokenCap ?? 32_000
    const byteCap = agent.handoffByteCap ?? liveCfg.handoffByteCap ?? Math.max(64_000, tokenCap * 6)
    const budget = handoffBudget({
      windowTokens: this.windowFor(agent.id, options.model, agent.contextWindow),
      usedTokens: 0,
      tokenCap,
      byteCap,
    })
    const includeSnap = liveCfg.handoffStateSnapshot !== false
    const includeMem = liveCfg.projectMemoryEnabled !== false && liveCfg.handoffIncludeProjectMemory !== false
    const sessionDir = typeof this.sessionCwd === 'function' ? this.sessionCwd(state.sessionId) : null
    const gitSnapshot = includeSnap && sessionDir ? captureGitSnapshot(sessionDir) : null
    const projectMemory = includeMem && sessionDir ? readProjectMemorySummary(sessionDir, 1800) : null
    const injection = buildInjection(messages, budget, state.delivered, {
      readTool: 'handoff_read',
      omittedDir: this.archive.dirFor(state.sessionId),
      includeStateSnapshot: includeSnap,
      gitSnapshot,
      projectMemory,
    })
    this.archive.remember(state.sessionId, injection.omitted ?? [])
    const prompt = injection.items.map((item) => item.content.map((block) => block.text ?? '').join('\n'))
    const forwardDyn = liveCfg.forwardDynamicSystemPrompt !== false
    let dynSystem = forwardDyn ? extractDynamicSystemPrompt(options.system, messages) : null
    if (!dynSystem && forwardDyn && typeof this.dynamicSystemFor === 'function') {
      try {
        const direct = this.dynamicSystemFor(state.sessionId, state.cwd)
        if (typeof direct === 'string' && direct.trim()) {
          dynSystem = extractDynamicSystemPrompt(direct)
        }
      } catch { /* non-fatal */ }
    }
    const sysKey = `${state.sessionId}\0${agent.id}`
    const needDynSystem = Boolean(dynSystem && this.forwardedSystemHashes.get(sysKey) !== dynSystem.hash)
    const userText = lastUserText(messages)
    const live = turnInput(userText, injection)
    const currentMessage = lastUserMessage(messages)
    const currentIndex = currentMessage?.id
      ? injection.kept.findIndex((item) => item.id === currentMessage.id)
      : injection.kept.findLastIndex((item) => item.role === 'user' && item.text === userText)
    if (currentIndex >= 0) {
      const offset = prompt.length - injection.kept.length
      prompt[offset + currentIndex] = userText
    } else if (live.trim().length > 0) {
      prompt.push(live)
    }
    if (needDynSystem) {
      prompt.unshift(`[Host Dynamic System Context]\n${dynSystem.text}`)
      this.forwardedSystemHashes.set(sysKey, dynSystem.hash)
      if (this.forwardedSystemHashes.size > 500) {
        const oldestKey = this.forwardedSystemHashes.keys().next().value
        if (oldestKey !== undefined) this.forwardedSystemHashes.delete(oldestKey)
      }
    }
    return { prompt: await this.promptBlocks(prompt, options, state), kept: injection.kept.map((item) => item.id) }
  }

  /**
   * Text blocks plus, when the agent advertises image prompts, this turn's
   * images as ACP `{type:'image', data, mimeType}` blocks. An unreadable image is
   * dropped rather than failing the whole prompt.
   */
  async promptBlocks(texts, options, state) {
    const blocks = texts.map((text) => ({ type: 'text', text }))
    if (!state.promptImages || typeof this.attachments !== 'function') return blocks
    const store = this.attachments()
    if (!store?.readImage) return blocks
    for (const block of imageBlocksOf(options.messages ?? [])) {
      try {
        const stored = await store.readImage(block.attachment)
        const bytes = Buffer.from(stored?.data ?? [])
        if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) continue
        blocks.push({
          type: 'image',
          data: bytes.toString('base64'),
          mimeType: stored?.ref?.mediaType ?? block.attachment.mediaType ?? 'image/png',
        })
      } catch { /* unusable attachment: keep the text prompt */ }
    }
    return blocks
  }

  async handlePermission(state, params) {
    const options = Array.isArray(params?.options) ? params.options : []
    const allowOnce = options.find((option) => option.kind === 'allow_once')
    const allowAlways = options.find((option) => option.kind === 'allow_always')
    const reject = options.find((option) => option.kind === 'reject_once')
      ?? options.find((option) => option.kind === 'reject_always')
    if ((!allowOnce && !allowAlways) || !reject) return { outcome: { outcome: 'cancelled' } }
    const tool = params?.toolCall ?? {}
    const kind = typeof tool.kind === 'string' ? tool.kind : ''
    const level = permissionLevelOf(this.permissionForSession(state.sessionId))
    const settled = (option, decision, reason) => {
      this.ledger.record({
        kind: 'acp-permission-auto',
        sessionId: state.sessionId,
        provider: state.agentId,
        level,
        decision,
        reason,
        toolKind: kind || null,
      })
      return { outcome: { outcome: 'selected', optionId: option.optionId } }
    }
    // Full access already granted everything; a card here would contradict the
    // picker the user just set.
    if (level === 'bypass') return settled(allowAlways ?? allowOnce, 'allow', 'dsh-full-access')
    // Read-only refuses mutations the way the host's own tools do, and grants
    // reads without interrupting.
    if (level === 'refuse' && MUTATING_KINDS.has(kind)) return settled(reject, 'reject', 'dsh-read-only')
    if (level === 'refuse' && READ_ONLY_KINDS.has(kind)) return settled(allowOnce ?? allowAlways, 'allow', 'dsh-read-only')

    const approve = allowOnce ? '允许一次' : '本会话内允许'
    const { question, detail } = describeToolCall(tool, state.agentName)
    const card = {
      id: 'acp-permission',
      question,
      detail,
      header: '审批',
      options: [
        ...(allowOnce ? [{ label: '允许一次', description: '仅允许本次操作。' }] : []),
        ...(allowAlways ? [{ label: '本会话内允许', description: '本会话内不再询问这一类操作。' }] : []),
        ...(reject ? [{ label: '拒绝', description: '拒绝此操作。' }] : []),
      ],
      intent: {
        kind: 'approval',
        approve,
        reject: '拒绝',
        ...(allowAlways ? { always: '本会话内允许' } : {}),
        subject: { name: state.agentName },
        display: {
          question: { en: question, zh: question },
          detail: { en: detail, zh: detail },
          approve: { en: approve, zh: approve },
        },
      },
    }
    try {
      const answer = await this.ask?.({
        agent: this.agentForSession?.(state.sessionId),
        questions: [card],
        signal: state.current?.signal,
      })
      const selected = answer?.answers?.find((item) => item.id === 'acp-permission')?.selected?.[0]
      const option = selected === '本会话内允许' ? allowAlways : selected === '允许一次' ? allowOnce : reject
      return option ? { outcome: { outcome: 'selected', optionId: option.optionId } } : { outcome: { outcome: 'cancelled' } }
    } catch {
      return { outcome: { outcome: 'cancelled' } }
    }
  }

  scheduleIdleClose() {
    this.cancelIdleClose()
    if (this.disposed || !Number.isFinite(this.idleShutdownMs) || this.idleShutdownMs <= 0) return
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      if (this.activeStreams > 0 || this.disposed) return
      let skipped = false
      for (const [sessionKey, state] of [...this.sessions]) {
        // Output the agent produced on its own is still waiting for the next
        // turn; closing now would take that process down before it is replayed.
        if (state.late.length > 0) { skipped = true; continue }
        // A subagent is still working, and its transcript lives in this process.
        if (this.hasRunningDelegation(state.sessionId)) { skipped = true; continue }
        void this.closeSession(sessionKey, 'idle')
      }
      if (skipped && this.sessions.size > 0 && !this.disposed) {
        this.scheduleIdleClose()
      }
    }, this.idleShutdownMs)
    this.idleTimer.unref?.()
  }

  cancelIdleClose() {
    if (this.idleTimer === null) return
    clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  async closeSession(sessionId, reason = 'unknown') {
    const state = this.sessions.get(sessionId)
    if (!state) return
    this.sessions.delete(sessionId)
    this.forwardedSystemHashes.delete(`${state.sessionId}\0${state.agentId}`)
    state.dead = true
    state.current = null
    try { state.child.stdin?.end() } catch { /* already gone */ }
    const exited = await Promise.race([
      state.child.waitForExit?.(AbortSignal.timeout(state.graceMs)).then((value) => value === true || value === 0, () => false),
      sleep(state.graceMs).then(() => false),
    ])
    if (!exited) {
      try { state.child.terminate?.() } catch { /* already gone */ }
      await state.child.waitForExit?.().catch(() => {})
    }
    // Why the session ended matters: an agent mid-turn killed by a plugin
    // re-apply (a settings save, a config write) loses the whole run silently.
    this.ledger.record({ kind: 'acp-session-stop', sessionId, reason })
  }

  async dispose() {
    if (!this.disposed) {
      this.ledger.record({ kind: 'acp-adapter-dispose', activeStreams: this.activeStreams, sessions: this.sessions.size })
    }
    this.disposed = true
    this.cancelIdleClose()
    this.catalogs.clear()
    this.catalogProbes.clear()
    this.usageStatsVerdicts.clear()
    this.archive.clear()
    this.forwardedSystemHashes.clear()
    await Promise.allSettled([...this.sessions.keys()].map((sessionId) => this.closeSession(sessionId, 'dispose')))
  }
}

import { Readable as NodeReadable, Writable as NodeWritable } from 'node:stream'

function raceAbort(promise, signal) {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error('aborted'))
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener('abort', onAbort)
      reject(signal.reason ?? new Error('aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => { signal.removeEventListener('abort', onAbort); resolve(value) },
      (error) => { signal.removeEventListener('abort', onAbort); reject(error) },
    )
  })
}

/** One catalog probe per command line: the args decide what an agent advertises. */
const catalogKeyOf = (agent) => `${agent.command}\u0000${JSON.stringify(agent.args ?? [])}`

/** An agent without an extension answers the standard "method not found". */
const isMethodMissing = (error) => error?.code === -32601 || /method not found/i.test(String(error?.message ?? error))

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`ACP startup timed out after ${ms}ms`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    timer.unref?.()
  })
}

/**
 * Values offered by the agent's thinking config option, plus its current value.
 * The option is a `thought_level` (MiniMax `thinkingEffort`) or `thinking`
 * select; agents without one expose no reasoning control at all.
 */
function effortIdsOf(configOptions) {
  const option = findOption(configOptions, (entry) => entry?.category === 'thought_level'
    || entry?.category === 'thinking' || entry?.id === 'reasoning_effort')
  if (!option) return { ids: [], current: undefined }
  const ids = []
  for (const choice of flattenChoices(option)) {
    const value = typeof choice?.value === 'string' ? choice.value : choice?.name
    if (typeof value === 'string' && value.length > 0 && !ids.includes(value)) ids.push(value)
  }
  return { ids, current: typeof option.currentValue === 'string' ? option.currentValue : ids[0] }
}

/**
 * What an agent offers for model selection, from its `session/new` result:
 *  - `models`: a real list in `models.availableModels` (set with `session/set_model`)
 *  - `current`: only the active model id, no list (the agent keeps control)
 *  - `config`: no `models` block, but a model select in `configOptions` (set with
 *    `session/set_config_option`) — ZCode publishes its models only this way
 *  - `null`: nothing at all (the agent has no model control over ACP)
 */
function modelsOf(result) {
  const list = result?.models?.availableModels
  if (Array.isArray(list)) {
    const models = []
    for (const entry of list) {
      const id = typeof entry?.modelId === 'string' ? entry.modelId : ''
      if (!id) continue
      models.push({
        id,
        name: typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : id,
        // Keep the agent's own prose: Qoder reports the price multiplier there
        // ("Reasoning · Vision · New · 0.30x Credit") and nothing else carries it.
        ...typeof entry.description === 'string' && entry.description.length > 0
          ? { description: entry.description }
          : {},
        ...contextLimitOf(entry) === undefined
          ? { contextSource: 'plugin-default' }
          : { contextWindow: contextLimitOf(entry), contextSource: 'agent' },
      })
    }
    // One row per model, with the thinking-level duplicates folded away.
    if (models.length > 0) {
      return { models: mergeEffortVariants(models, effortIdsOf(result?.configOptions).ids), source: 'models' }
    }
  }
  const current = result?.models?.currentModelId
  if (typeof current === 'string' && current.length > 0) return { models: [{ id: current, name: current }], source: 'current' }
  const option = findOption(result?.configOptions, (entry) => entry?.category === 'model' || entry?.id === 'model')
  if (option) {
    const models = []
    for (const choice of flattenChoices(option)) {
      const id = typeof choice?.value === 'string' ? choice.value : ''
      if (!id || models.some((model) => model.id === id)) continue
      models.push({
        id,
        name: typeof choice.name === 'string' && choice.name.length > 0 ? choice.name : id,
        contextSource: 'plugin-default',
      })
    }
    if (models.length > 0) return { models, source: 'config' }
  }
  return { models: [], source: null }
}

/**
 * Fold one model's thinking-level variants into a single row. Antigravity
 * reports the same model once per level (`gemini-4-hydrogen-high`, `-low`, ...)
 * and offers those levels again as a `thought_level` option, so the picker would
 * list four rows that differ only by something it already controls. Only a base
 * with at least two variants folds, and never when the base id is itself in the
 * list, so a model that merely ends in `-high` keeps its own id.
 */
function mergeEffortVariants(models, effortIds) {
  const levels = (effortIds ?? []).filter((id) => typeof id === 'string' && id.length > 0)
  if (levels.length === 0) return models
  const ids = new Set(models.map((model) => model.id))
  const groups = new Map()
  for (const model of models) {
    const level = levels.find((candidate) => model.id.endsWith(`-${candidate}`))
    if (!level) continue
    const base = model.id.slice(0, -(level.length + 1))
    if (base.length === 0 || ids.has(base)) continue
    const group = groups.get(base) ?? { base, variants: {}, models: [] }
    if (group.variants[level] === undefined) group.variants[level] = model.id
    group.models.push(model)
    groups.set(base, group)
  }
  const folded = new Map()
  for (const group of groups.values()) {
    if (Object.keys(group.variants).length < 2) continue
    for (const id of Object.values(group.variants)) folded.set(id, group)
  }
  if (folded.size === 0) return models
  const merged = []
  const emitted = new Set()
  for (const model of models) {
    const group = folded.get(model.id)
    if (!group) {
      merged.push(model)
      continue
    }
    if (emitted.has(group.base)) continue
    emitted.add(group.base)
    // The window an agent reports is per variant; keep the one it actually gave.
    const source = group.models.find((candidate) => candidate.contextWindow !== undefined) ?? group.models[0]
    merged.push({
      ...source,
      id: group.base,
      name: stripLevelLabel(source.name, levels) || group.base,
      variants: group.variants,
    })
  }
  return merged
}

/** Drop the trailing level an agent writes into a variant's display name. */
function stripLevelLabel(name, levels) {
  if (typeof name !== 'string') return name
  const match = /[(（]\s*([^)）]*?)\s*[)）]\s*$/.exec(name)
  const label = match?.[1]
  if (label === undefined) return name
  if (!levels.some((level) => level.toLowerCase() === label.toLowerCase())) return name
  return name.slice(0, match.index).trim()
}

/**
 * The id to send for one catalog row. A row folded from thinking-level variants
 * stands for several ids: the effort the turn asks for picks one, and an effort
 * the agent does not offer falls back to the level it is already on.
 */
function variantIdOf(model, effort, state) {
  const variants = model?.variants
  if (!variants || typeof variants !== 'object') return model?.id
  if (typeof effort === 'string' && variants[effort]) return variants[effort]
  const current = effortIdsOf(state?.configOptions ?? []).current
  if (typeof current === 'string' && variants[current]) return variants[current]
  return Object.values(variants)[0]
}

/**
 * Per-model context limit from the agent's own vendor metadata. MiniMax Code
 * reports `_meta['minimax-code/model'].contextLimit`; agents that report nothing
 * leave the caller on the configured default.
 */
function contextLimitOf(entry) {
  const meta = entry?._meta
  const stack = meta && typeof meta === 'object' ? [meta] : []
  while (stack.length > 0) {
    const node = stack.pop()
    if (!node || typeof node !== 'object') continue
    for (const [key, value] of Object.entries(node)) {
      if ((key === 'contextLimit' || key === 'contextWindow') && typeof value === 'number' && value > 0) return value
      if (value && typeof value === 'object') stack.push(value)
    }
  }
  return undefined
}

/**
 * Tool calls the agent never closed before its prompt resolved. A turn that
 * hands work to a subagent and waits for it leaves one of these behind, and the
 * turn is over by then.
 */
function openToolCalls(mapper) {
  const open = []
  for (const tool of mapper.tools.values()) {
    if (tool.status === 'completed' || tool.status === 'failed') continue
    open.push({
      id: typeof tool.toolCallId === 'string' ? tool.toolCallId : null,
      status: typeof tool.status === 'string' ? tool.status : null,
      name: typeof tool.title === 'string' ? tool.title : typeof tool.kind === 'string' ? tool.kind : null,
    })
  }
  return open
}

/** The tool name an agent's own vendor metadata reports, whatever vendor wrote it. */
function vendorToolName(update) {
  const meta = update?._meta
  if (!meta || typeof meta !== 'object') return ''
  for (const value of Object.values(meta)) {
    if (!value || typeof value !== 'object') continue
    for (const key of ['toolName', 'tool', 'name']) {
      const candidate = value[key]
      if (typeof candidate === 'string' && candidate.length > 0) return candidate
    }
  }
  return ''
}

/** Tool names that mean "hand this to another agent", across the agents we drive. */
const DELEGATION_TOOL = /^(agent|task|delegate|subagent)/i
/** Input keys that name the subagent an agent was asked to run. */
const DELEGATION_AGENT_KEYS = ['subagent_type', 'subagentType', 'agent_name', 'agentName']
const DELEGATION_TASK_KEYS = ['description', 'task', 'subject', 'summary']

function firstString(input, keys) {
  for (const key of keys) {
    const value = input?.[key]
    if (typeof value === 'string' && value.length > 0) return value
  }
  return null
}

/**
 * What one tool call says about a subagent, or null when it is ordinary work.
 * Detection reads what the agent itself reported — its vendor metadata, the
 * keys in its input — so no agent id is hard-coded anywhere.
 */
/** A tool call the agent left running in the background, if this is its launch. */
function backgroundLaunchOf(update) {
  if (update?.sessionUpdate !== 'tool_call' && update?.sessionUpdate !== 'tool_call_update') return null
  const input = update?.rawInput
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  if (input.run_in_background !== true && input.runInBackground !== true) return null
  const toolCallId = typeof update.toolCallId === 'string' ? update.toolCallId : null
  const title = typeof update.title === 'string' ? update.title.slice(0, 120) : null
  return { key: toolCallId ?? title, toolCallId, title }
}

/**
 * The agent's own task list in the shape the host's `todo_write` takes: the
 * whole list, trimmed unique content, and one in_progress item unless the host
 * allows more. ACP `plan` entries and an agent's own todo tool call both fit.
 */
export function planTodosOf(update) {
  const entries = update?.sessionUpdate === 'plan'
    ? update.entries
    : Array.isArray(update?.rawInput?.todos) ? update.rawInput.todos : null
  if (!Array.isArray(entries)) return null
  const todos = []
  const seen = new Set()
  let active = false
  for (const entry of entries) {
    const content = typeof entry?.content === 'string' ? entry.content.trim() : ''
    if (content.length === 0 || seen.has(content)) continue
    seen.add(content)
    const status = entry?.status === 'completed' || entry?.status === 'in_progress' ? entry.status : 'pending'
    const fixed = status === 'in_progress' && active ? 'pending' : status
    if (fixed === 'in_progress') active = true
    todos.push({ content, status: fixed })
  }
  return todos.length > 0 ? todos : null
}

export function delegationOf(update) {
  const input = update?.rawInput
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const agentName = firstString(input, DELEGATION_AGENT_KEYS)
  const named = typeof update?.name === 'string' ? update.name : typeof update?.title === 'string' ? update.title : ''
  const toolName = vendorToolName(update) || named
  const prompt = firstString(input, ['prompt', 'objective'])
  if (agentName === null && !(DELEGATION_TOOL.test(toolName.trim()) && prompt !== null)) return null
  return {
    agentName,
    task: firstString(input, DELEGATION_TASK_KEYS) ?? (typeof update?.title === 'string' ? update.title : null),
    prompt,
    background: input.run_in_background === true || input.runInBackground === true,
  }
}

/** What a closed delegation tool call left behind, cleanest source first. */
function resultTextOf(update) {
  const details = update?.rawOutput?.details
  if (typeof details?.final_text === 'string' && details.final_text.length > 0) return details.final_text
  const parts = []
  for (const entry of Array.isArray(update?.content) ? update.content : []) {
    const text = entry?.type === 'content' ? entry.content?.text : entry?.text
    if (typeof text === 'string' && text.length > 0) parts.push(text)
  }
  if (parts.length > 0) return parts.join('\n')
  return typeof update?.rawOutput?.text === 'string' && update.rawOutput.text.length > 0
    ? update.rawOutput.text
    : null
}

/**
 * The state one delegation is in. A background delegation's tool call closes as
 * soon as the child is launched, so without a result the child is still running.
 */
function delegationStatusOf(update, found, result) {
  const status = typeof update?.status === 'string' ? update.status : ''
  if (status === 'failed') return 'failed'
  if (status === 'completed') return found.background && result === null ? 'running' : 'completed'
  return 'running'
}

function normalizeDelegationStatus(status) {
  switch (status) {
    case 'pending':
    case 'queued':
      return 'pending'
    case 'running':
    case 'in_progress':
      return 'running'
    case 'completed':
    case 'succeeded':
      return 'completed'
    case 'failed':
    case 'error':
      return 'failed'
    case 'stopped':
    case 'cancelled':
    case 'aborted':
      return 'stopped'
    default:
      return 'running'
  }
}

function clipText(value) {
  if (typeof value !== 'string') return null
  return value.length > DELEGATION_TEXT_CAP ? `${value.slice(0, DELEGATION_TEXT_CAP)}…` : value
}

/** What the client draws: one subagent, with the agent that created it. */
function publicDelegation(record) {
  return {
    id: record.id,
    sessionId: record.sessionId,
    provider: record.provider,
    providerName: record.providerName,
    agentName: record.agentName,
    task: record.task,
    prompt: record.prompt,
    status: record.status,
    background: record.background,
    createdAtMs: record.createdAtMs,
    updatedAtMs: record.updatedAtMs,
    toolCallId: record.toolCallId,
    subSessionId: record.subSessionId,
    source: record.source,
    transcript: record.transcript,
    result: record.result,
    activity: record.activity,
  }
}

/** The reasoning card a turn shows when a delegation starts or ends. */
function subagentNote(state, record) {
  const head = `[acp subagent] ${state.agentName} → ${record.agentName ?? 'subagent'} · ${record.status}${record.background ? ' · background' : ''}`
  const body = [record.task, record.result === null ? null : record.result.slice(0, DELEGATION_NOTE_CAP)]
    .filter((part) => typeof part === 'string' && part.length > 0)
    .join('\n')
  return body.length > 0 ? `${head}\n${body}` : head
}

/** Close a probe process the same way a session is closed: stdin, then grace, then terminate. */
async function stopChild(child, graceMs) {
  try { child.stdin?.end() } catch { /* already gone */ }
  const exited = await Promise.race([
    child.waitForExit?.(AbortSignal.timeout(graceMs)).then((value) => value === true, () => false),
    sleep(graceMs).then(() => false),
  ])
  if (exited) return
  try { child.terminate?.() } catch { /* already gone */ }
  await child.waitForExit?.().catch(() => {})
}

function findOption(options, predicate) {
  return (options ?? []).find(predicate)
}

function flattenChoices(option) {
  const result = []
  for (const entry of option?.options ?? []) {
    if (entry && typeof entry === 'object' && Array.isArray(entry.options)) result.push(...entry.options)
    else if (entry && typeof entry === 'object') result.push(entry)
  }
  return result
}

function isTypedUser(message) {
  return message?.role === 'user' && (
    message.source === undefined
    || message.source?.kind === 'user'
    || message.source?.kind === 'agent-message'
  )
}

/** Text of one message, host policy reminders removed. */
function messageText(message) {
  const content = message?.content
  if (typeof content === 'string') return stripReminders(content)
  if (!Array.isArray(content)) return ''
  return stripReminders(content.map((block) => block?.type === 'text' ? block.text ?? '' : '').filter(Boolean).join('\n'))
}

/** The last user-role message, whatever wrote it. */
function lastUserRole(messages) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === 'user') return messages[index]
  }
  return null
}

/**
 * The host's own trailing instructions. It marks nothing on the messages it
 * builds — a compaction request is the conversation plus one more user-role
 * message, exactly like a typed turn — so the instruction text is the only
 * thing that tells them apart.
 */
const HOST_INSTRUCTIONS = [
  'You MUST summarize the conversation above',
  'Update the existing checkpoint in the conversation above',
  'The previous response did not fill in the required summary template',
]

/**
 * Whether this call answers something a person just typed. A host request
 * either carries no typed message at all (a title request) or ends with one of
 * its own instructions (compaction).
 */
export function isChatRequest(messages) {
  const list = messages ?? []
  if (!list.some((message) => isTypedUser(message) && messageText(message).length > 0)) return false
  const last = lastUserRole(list)
  const text = last ? messageText(last) : ''
  return !HOST_INSTRUCTIONS.some((marker) => text.startsWith(marker))
}

/**
 * The prompt for a host request: the history the host already prepared, sent
 * whole, plus its own trailing instruction. Budgeting it like a handoff would
 * drop the turns the host wants summarized, and the coverage note would read
 * as part of the instruction.
 */
export function hostPrompt(messages, options = {}) {
  const injection = buildInjection(messages, Number.POSITIVE_INFINITY, new Set())
  const texts = injection.items.map((item) => item.content.map((block) => block.text ?? '').join('\n'))
  if (injection.items[0]?.content?.[0]?.text === injection.coverage) texts.shift()
  const last = lastUserRole(messages)
  const instruction = last ? messageText(last) : ''
  const index = typeof last?.id === 'string' ? injection.kept.findIndex((item) => item.id === last.id) : -1
  if (index >= 0) texts[index] = instruction
  else if (instruction.length > 0) texts.push(instruction)
  if (typeof options.system === 'string' && options.system.trim()) texts.unshift(options.system)
  return texts
}

function lastUserMessage(messages) {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (message?.role !== 'user') continue
    if (message.source === undefined || message.source?.kind === 'user' || message.source?.kind === 'agent-message') return message
  }
  return null
}

/**
 * The steered message this request only repeats, when the agent already
 * answered it inside the running turn. Ids come first; text is the fallback for
 * a host that re-ids the message when it builds the follow-up step. The entry
 * is consumed, so a later message with the same words is a new question.
 */
function takeSteered(state, messages) {
  if (!state || state.steered.length === 0) return null
  const message = lastUserMessage(messages)
  if (!message) return null
  const text = messageText(message)
  const byId = state.steered.findIndex((entry) => entry.answered && entry.id !== null && entry.id === message.id)
  const index = byId >= 0 ? byId : state.steered.findIndex((entry) => entry.answered && entry.text === text)
  if (index < 0) return null
  const [entry] = state.steered.splice(index, 1)
  return entry
}

/** One whole turn of chunks for a reply the plugin writes itself. */
function* noteChunks(text) {
  yield { type: 'block-start', index: 0, blockType: 'text' }
  yield { type: 'text-delta', index: 0, text }
  yield { type: 'block-end', index: 0, block: { type: 'text', text } }
  yield { type: 'finish', reason: { kind: 'stop' } }
}

function lastUserText(messages) {
  let fallback = ''
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (message?.role !== 'user') continue
    const content = message.content
    const text = typeof content === 'string'
      ? stripReminders(content)
      : Array.isArray(content)
        ? stripReminders(content.map((block) => block?.type === 'text' ? block.text ?? '' : '').filter(Boolean).join('\n'))
        : ''
    if (!text) continue
    if (message.source === undefined || message.source?.kind === 'user' || message.source?.kind === 'agent-message') return text
    if (!fallback) fallback = text
  }
  return fallback
}
