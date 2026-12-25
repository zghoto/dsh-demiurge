// The `codex-native` LLM adapter: one DSH model call is one Codex turn on a
// real `codex app-server`, with the user's own `~/.codex` configuration.
//
//   DSH messages ──handoff──► thread/inject_items (history the model can see)
//   last user turn ──────────► turn/start
//   Codex notifications ─────► mapper ──► StreamChunk
//
// Host invariants this file is responsible for:
//   - one stream() call is exactly one provider attempt (no internal retry)
//   - `prepareCall` exists, because LlmRuntime calls it unconditionally
//   - `listModels` is non-empty, or the route is invisible in the selector
//   - the signal is honoured end to end, including before the turn starts
//   - a lost process fails the turn instead of hanging it

import { join } from 'node:path'
import { LlmAdapter, LlmError } from '@deepseek-ai/dsh-llm'
import { CodexProcess, resolveCodexBin } from './process.mjs'
import { CodexMapper } from './mapper.mjs'
import { ChunkQueue, driveSpan } from './span.mjs'
import { attachmentTokens, buildInjection, extractDynamicSystemPrompt, handoffBudget, imageBlocksOf, stripReminders, turnInput, HandoffArchive } from './handoff.mjs'
import { captureGitSnapshot } from '../shared/git-snapshot.mjs'
import { readProjectMemorySummary } from '../workspace-graph/memory.mjs'
import { Ledger } from './ledger.mjs'
import { ThreadStore } from './threads.mjs'
import { ApprovalStore } from './approval-store.mjs'
import { CodexApprovals, APPROVAL_METHODS } from './approval.mjs'

const DEFAULT_CONTEXT_WINDOW = 258_400
// A single turn's images travel as base64 in one JSON-RPC frame, so both the
// per-image and the per-turn ceiling stay well under the wire limit.
const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const MAX_TURN_IMAGE_BYTES = 12 * 1024 * 1024
// Reading rate limits starts a CLI, so the badge's poll reuses one answer for a
// while instead of spawning a process per request.
const RATE_LIMIT_TTL_MS = 5 * 60_000
const CATALOG_TTL_MS = 5 * 60_000
const DEFAULT_REASONING = {
  efforts: [
    { id: 'low', name: 'Low' },
    { id: 'medium', name: 'Medium' },
    { id: 'high', name: 'High' },
    { id: 'xhigh', name: 'Extra high' },
  ],
  defaultEffort: 'high',
}

export class CodexNativeAdapter extends LlmAdapter {
  /**
   * @param {object} options
   * @param {object} options.config
   * @param {Ledger} [options.ledger]
   * @param {(entry: object) => void} [options.onDiagnostic]
   * @param {(sessionId: string) => string|undefined} [options.sessionCwd]
   * @param {{ agentForSession?: (sessionId: string) => object|undefined, ask?: (request: object) => Promise<object>, permissionForSession?: (sessionId: string) => object|undefined, toolsForSession?: (sessionId: string, agent: object) => object|undefined }} [options.interaction]
   */
  constructor(options) {
    super()
    this.config = options.config
    this.ledger = options.ledger ?? new Ledger(null)
    this.onDiagnostic = options.onDiagnostic ?? (() => {})
    this.sessionCwd = options.sessionCwd ?? (() => undefined)
    // The Host's attachment store, read lazily: the service may mount after this
    // adapter does.
    this.attachments = options.attachments ?? (() => undefined)
    this.interaction = options.interaction ?? {}
    this.permissionForSession = this.interaction.permissionForSession ?? (() => undefined)
    this.providerId = options.config.providerId ?? 'codex-native'
    /** @type {Map<string, { threadId: string, delivered: Set<string>, toolKey?: string }>} */
    this.threads = new Map()
    /** @type {Map<string, number>} measured context occupancy per session */
    this.contextTokens = new Map()
    /** @type {Map<string, string>} last forwarded dynamic system prompt hash per session */
    this.forwardedSystemHashes = new Map()
    // Omitted history a later `handoff_read` (or external CLI file read) can still return.
    this.archive = new HandoffArchive({ cacheDir: options.config?.handoffCacheDir ? join(options.config.handoffCacheDir, 'codex') : null })
    this.threadStore = options.threadStore ?? new ThreadStore(options.config.threadStorePath ?? null)
    this.approvalStore = options.approvalStore ?? new ApprovalStore(options.config.approvalStorePath ?? null)
    this.rateLimits = null
    this.approvals = new CodexApprovals({
      ask: this.interaction.ask,
      agentForSession: this.interaction.agentForSession,
      store: this.approvalStore,
      ledger: this.ledger,
      onDiagnostic: this.onDiagnostic,
    })
    /** @type {CodexProcess|null} */
    this.process = null
    this.starting = null
    this.closing = null
    this.disposed = false
    this.activeCalls = 0
    /** @type {Map<string, number>} conversation turns in flight, per session */
    this.chatCalls = new Map()
    this.contextWindow = this.config.contextWindow ?? DEFAULT_CONTEXT_WINDOW
    // Per-model overrides from the settings page, read lazily so a live write
    // takes effect on the next turn.
    this.overridesFor = options.overridesFor ?? (() => ({}))
    // Thread-scoped MCP servers from the settings page, read per thread.
    this.mcpConfigFor = options.mcpConfigFor ?? (() => null)
    // Optional direct host dynamic system context reader (canvas role, memory, rules).
    this.dynamicSystemFor = options.dynamicSystemFor ?? null
    /** @type {Map<string, number>} */
    this.contextWindows = new Map()
    /** @type {Map<string, object>} */
    this.catalogModels = new Map()
    this.catalogLoadedAt = 0
    this.catalogPromise = null
  }

  // ── catalog ──────────────────────────────────────────────────────────────

  providerInfo(provider) {
    // `id` must equal the route and `name` must be non-empty, or registration
    // fails with INVALID_ADAPTER.
    return { id: provider, name: 'Codex (native CLI)' }
  }

  async listModels(provider) {
    let models
    this.activeCalls += 1
    try {
      models = await this.loadCodexCatalog()
    } catch (error) {
      this.ledger.record({ kind: 'model-catalog-failed', error: error?.message ?? String(error) })
      throw new LlmError(`could not load the Codex model catalog: ${error?.message ?? String(error)}`, 'INVALID_CONFIG')
    } finally {
      this.activeCalls = Math.max(0, this.activeCalls - 1)
      // Catalog inspection must not leave a CLI resident on its own.
      if (this.activeCalls === 0) await this.closeProcess()
    }
    return models.map((model) => ({
      provider,
      id: model.id,
      // `model/list` reports no context window, so the effective value is the
      // plugin's own configured default unless an override supplies one.
      contextSource: 'plugin-default',
      name: model.displayName || model.model || model.id,
      ...model.description ? { description: model.description } : {},
      inputModalities: Array.isArray(model.inputModalities) && model.inputModalities.length > 0
        ? model.inputModalities
        : ['text'],
    }))
  }

  /** Fetch the same catalog the Codex picker uses, cached briefly across process restarts. */
  async loadCodexCatalog() {
    if (this.catalogModels.size > 0 && Date.now() - this.catalogLoadedAt < CATALOG_TTL_MS) {
      return [...this.catalogModels.values()]
    }
    if (this.catalogPromise) return this.catalogPromise
    this.catalogPromise = (async () => {
      const proc = await this.ensureProcess(this.sessionCwd('model-catalog') ?? process.cwd())
      const result = await proc.wire.request('model/list', {}, 30_000)
      const models = Array.isArray(result?.data)
        ? result.data.filter((model) => model && model.hidden !== true && typeof model.id === 'string' && model.id.length > 0)
        : []
      if (models.length === 0) throw new LlmError('codex app-server returned an empty model catalog', 'INVALID_CONFIG')
      this.catalogModels = new Map(models.map((model) => [model.id, model]))
      this.catalogLoadedAt = Date.now()
      this.ledger.record({ kind: 'model-catalog', count: models.length })
      return models
    })().finally(() => { this.catalogPromise = null })
    return this.catalogPromise
  }

  resolveModel(provider, model) {
    const window = this.contextWindows.get(`${provider}/${model}`) ?? this.contextWindow
    const catalog = this.catalogModels.get(model)
    const efforts = Array.isArray(catalog?.supportedReasoningEfforts) && catalog.supportedReasoningEfforts.length > 0
      ? catalog.supportedReasoningEfforts.map((effort) => ({
        id: effort.reasoningEffort,
        name: effort.reasoningEffort,
        ...effort.description ? { description: effort.description } : {},
      }))
      : DEFAULT_REASONING.efforts
    const defaultEffort = catalog?.defaultReasoningEffort ?? DEFAULT_REASONING.defaultEffort
    return Promise.resolve({
      provider,
      id: model,
      name: catalog?.displayName || catalog?.model || model,
      context: { contextWindow: window },
      // A mid-conversation system prompt is injected as a turn input, so the
      // host must keep it in history rather than only reading a leading one.
      systemPromptUpdate: 'in-history',
      reasoning: {
        efforts,
        defaultEffort: efforts.some((effort) => effort.id === defaultEffort) ? defaultEffort : efforts[0].id,
      },
    })
  }

  async prepareCall(provider, model, signal) {
    return {
      model: await this.resolveModel(provider, model, signal),
      stream: (options) => this.stream(options),
    }
  }

  // ── process lifecycle ────────────────────────────────────────────────────

  async ensureProcess(cwd) {
    if (this.closing) await this.closing
    if (this.disposed) throw new LlmError('backend bridge was disposed', 'TRANSPORT')
    if (this.process?.alive) return this.process
    if (this.starting) return this.starting
    this.threads.clear()
    this.forwardedSystemHashes.clear()
    const bin = resolveCodexBin(this.config.codexBin ?? null)
    if (!bin) {
      throw new LlmError(
        'codex executable not found; set codexBin to its absolute path or install the Codex CLI',
        'INVALID_CONFIG',
      )
    }
    const proc = new CodexProcess({
      bin,
      cwd: cwd ?? process.cwd(),
      extraArgs: this.config.codexArgs ?? [],
      codexHome: this.config.codexHome ?? null,
      env: this.config.codexEnv ?? {},
      experimentalApi: false,
      onDiagnostic: (entry) => this.onDiagnostic(entry),
    })
    this.starting = proc.start().then((result) => {
      this.process = proc
      this.starting = null
      this.ledger.record({ kind: 'process-start', codexHome: result?.codexHome ?? null })
      return proc
    }).catch((error) => {
      this.starting = null
      this.process = null
      throw error
    })
    return this.starting
  }

  /**
   * Release the resident Codex process when the host's own heap is near its
   * limit and nothing is running. A hard V8 OOM takes the whole host down with
   * code 134; an explicit refusal keeps the session and the error readable.
   * @returns {Promise<{ message: string, code: string }|null>} a failure to yield, or null
   */
  async guardHostMemory() {
    const limitMb = this.config.hostHeapGuardMb
    if (!Number.isFinite(limitMb) || limitMb <= 0) return null
    const used = () => process.memoryUsage().heapUsed / 1048576
    const before = used()
    if (before < limitMb) return null
    if (this.activeCalls === 0 && this.process) {
      this.ledger.record({ kind: 'heap-guard-release', heapUsedMb: Math.round(before), limitMb })
      await this.closeProcess()
    }
    const after = used()
    if (after < limitMb) return null
    this.ledger.record({ kind: 'heap-guard-refused', heapUsedMb: Math.round(after), limitMb })
    return {
      message: `The host heap is at ${Math.round(after)}MB (guard ${limitMb}MB); refusing to start a Codex turn to avoid an out-of-memory crash. Start a new session or restart the host.`,
      code: 'RESOURCE_EXHAUSTED',
    }
  }

  async closeProcess() {
    if (this.closing) return this.closing
    if (!this.process && this.starting) {
      try {
        await this.starting
      } catch {
        return
      }
    }
    const proc = this.process
    if (!proc) return
    this.process = null
    // Model metadata survives process restarts; only thread ownership does not.
    this.threads.clear()
    this.forwardedSystemHashes.clear()
    this.closing = proc.dispose(this.config.disposeGraceMs ?? 3000)
    try {
      await this.closing
      this.ledger.record({ kind: 'process-stop' })
    } finally {
      this.closing = null
    }
  }

  /**
   * One history item a handoff left out, for the `handoff_read` tool.
   * @param {string} sessionId
   * @param {string} itemId
   * @returns {{id: string, role: string, kind: string, text: string}|null}
   */
  readOmitted(sessionId, itemId) {
    return this.archive.read(sessionId, itemId)
  }

  /** Ids still held for a session, oldest first. @param {string} sessionId */
  omittedIds(sessionId) {
    return this.archive.ids(sessionId)
  }

  /** Effective context window for one model: the override, else the configured default. */
  windowFor(model) {
    const value = Number(this.overridesFor(this.providerId)?.[model]?.contextWindow)
    return Number.isFinite(value) && value > 0 ? value : this.contextWindow
  }

  /**
   * Image items for this turn, as `{type:'image', url}` next to the text.
   *
   * The wire shape was probed against CLI 0.174.0: `image` + `url` (a data URL)
   * starts a turn, while `local_image`/`image_url` are rejected with the host's
   * own variant list (`text|image|localImage|audio|localAudio|skill|mention`).
   * Files have no wire representation, so they stay ledger-only.
   */
  async imageInputs(options, sessionId) {
    const blocks = imageBlocksOf(options.messages ?? [])
    const images = { items: [], tokens: 0 }
    if (blocks.length === 0) return images
    const catalog = this.catalogModels.get(options.model)
      ?? [...this.catalogModels.values()].find((entry) => entry.model === options.model)
    const modalities = catalog?.inputModalities
    // Forwarding an image to a text-only model would fail the turn, so the
    // catalog decides rather than a guess.
    if (!Array.isArray(modalities) || !modalities.includes('image')) {
      this.ledger.record({ kind: 'images-not-forwarded', sessionId, count: blocks.length, reason: 'model-without-image-input', model: options.model ?? null })
      return images
    }
    const store = this.attachments?.()
    if (!store?.readImage) {
      this.ledger.record({ kind: 'images-not-forwarded', sessionId, count: blocks.length, reason: 'no-attachment-store' })
      return images
    }
    let totalBytes = 0
    for (const block of blocks) {
      try {
        const stored = await store.readImage(block.attachment)
        const bytes = Buffer.from(stored?.data ?? [])
        if (bytes.length === 0) throw new Error('the store returned no bytes')
        // One JSON-RPC frame carries every image, so the ceiling is per turn too.
        if (bytes.length > MAX_IMAGE_BYTES || totalBytes + bytes.length > MAX_TURN_IMAGE_BYTES) {
          this.ledger.record({ kind: 'images-not-forwarded', sessionId, count: 1, reason: 'image-too-large', bytes: bytes.length })
          continue
        }
        totalBytes += bytes.length
        const mediaType = stored?.ref?.mediaType ?? block.attachment.mediaType ?? 'image/png'
        images.items.push({ type: 'image', url: `data:${mediaType};base64,${bytes.toString('base64')}` })
      } catch (error) {
        this.ledger.record({ kind: 'images-not-forwarded', sessionId, count: 1, reason: 'unreadable', error: String(error?.message ?? error) })
      }
    }
    images.tokens = attachmentTokens({ images: images.items.length })
    if (images.items.length > 0) {
      this.ledger.record({ kind: 'image-forwarded', sessionId, count: images.items.length, bytes: totalBytes })
    }
    return images
  }

  async dispose() {
    this.disposed = true
    this.archive.clear()
    this.forwardedSystemHashes.clear()
    await this.starting?.catch(() => {})
    await this.closeProcess()
    this.catalogModels.clear()
    this.catalogLoadedAt = 0
  }

  // ── one turn ─────────────────────────────────────────────────────────────

  /**
   * @param {import('@deepseek-ai/dsh-llm').GenerateOptions} options
   */
  async *stream(options) {
    const subscriptions = []
    const sessionId = typeof options.sessionId === 'string' ? options.sessionId : `anon-${options.model}`
    // The host fires its own requests (session title, compaction) on the same
    // route, sometimes while a turn is running. Two turns on one thread race:
    // each call can adopt the other's turn id and stream the other's answer.
    // Only a call carrying text a person typed may use the conversation thread.
    const chat = hasUserTurn(options.messages)
    const running = chat ? (this.chatCalls.get(sessionId) ?? 0) : 0
    const side = !chat || running > 0

    // The guard runs before this call joins the active set: releasing the
    // resident process is only safe while no other turn is using it.
    const refusal = await this.guardHostMemory()
    if (refusal) {
      yield { type: 'finish', reason: { kind: 'error', failure: refusal } }
      return
    }

    if (chat) this.chatCalls.set(sessionId, running + 1)
    this.activeCalls++
    try {
      yield* this.streamTurn(options, subscriptions, side)
    } finally {
      if (chat) {
        const left = (this.chatCalls.get(sessionId) ?? 1) - 1
        if (left > 0) this.chatCalls.set(sessionId, left)
        else this.chatCalls.delete(sessionId)
      }
      for (const unsubscribe of [...subscriptions].reverse()) await unsubscribe()
      if (--this.activeCalls > 0) return
      await this.closeProcess()
    }
  }

  async *streamTurn(options, subscriptions, side = false) {
    const signal = options.signal
    // The signal is checked before any work: a cancelled call must not spawn a
    // process or start a turn.
    if (signal?.aborted) {
      yield { type: 'finish', reason: { kind: 'aborted', failure: { message: 'aborted before the turn started', code: 'ABORTED' } } }
      return
    }

    const sessionId = typeof options.sessionId === 'string' ? options.sessionId : `anon-${options.model}`
    const cwd = this.sessionCwd(sessionId) ?? process.cwd()

    let proc
    try {
      proc = await this.ensureProcess(cwd)
    } catch (error) {
      yield { type: 'finish', reason: { kind: 'error', failure: toFailure(error, 'TRANSPORT') } }
      return
    }
    const wire = proc.wire
    if (!wire) {
      yield { type: 'finish', reason: { kind: 'error', failure: { message: 'codex app-server has no connection', code: 'TRANSPORT' } } }
      return
    }

    const mapper = new CodexMapper({
      mirrorTools: this.config.mirrorTools !== false,
      onContextTokens: (tokens) => this.contextTokens.set(sessionId, tokens),
      onDiagnostic: (entry) => {
        this.ledger.record(entry)
        this.onDiagnostic(entry)
      },
    })
    const queue = new ChunkQueue()
    const pendingApprovals = new Set()
    const track = (set, promise) => {
      set.add(promise)
      void promise.then(() => set.delete(promise), () => set.delete(promise))
      return promise
    }

    // Everything for this turn is routed by turnId, so a shared process serving
    // several sessions cannot cross frames between them.
    let threadId
    let turnId = null
    const route = (method, params) => {
      if (params?.threadId && params.threadId !== threadId) return
      if (turnId !== null && params?.turnId && params.turnId !== turnId) return
      if (method === 'turn/started' && turnId === null) turnId = params?.turn?.id ?? null
      if (method === 'account/rateLimits/updated') this.noteRateLimits(params)
      mapper.notification(method, params)
      for (const chunk of mapper.take()) queue.push(chunk)
    }
    const tracked = [
      'turn/started', 'turn/completed', 'item/started', 'item/completed',
      'item/agentMessage/delta', 'item/reasoning/summaryTextDelta', 'item/reasoning/textDelta',
      'thread/tokenUsage/updated', 'account/rateLimits/updated',
    ]
    for (const method of tracked) {
      subscriptions.push(wire.onNotification(method, (params) => route(method, params)))
    }

    // The host's permission picker governs this turn: the thread keeps sticky
    // settings, so both the thread call and the turn carry the current values.
    const permission = this.resolvePermission(sessionId, cwd)
    const agent = this.interaction.agentForSession?.(sessionId)

    try {
      threadId = side
        ? await this.startSideThread(proc, cwd, permission)
        : await this.ensureThread(proc, sessionId, cwd, options, permission)
    } catch (error) {
      yield { type: 'finish', reason: { kind: 'error', failure: toFailure(error, 'TRANSPORT') } }
      return
    }

    // Approval waits belong to this turn, not to the process. A private signal
    // lets a dead child cancel a pending human question even when the host has
    // not aborted the model call yet.
    const approvalController = new AbortController()
    const abortApproval = () => approvalController.abort(signal?.reason)
    if (signal?.aborted) abortApproval()
    else signal?.addEventListener('abort', abortApproval, { once: true })
    const active = {
      sessionId,
      threadId,
      get turnId() { return turnId },
      signal: approvalController.signal,
      agent,
    }
    for (const method of APPROVAL_METHODS) {
      subscriptions.push(wire.onServerRequest(method, (params, request) => {
        if (params?.threadId && params.threadId !== threadId) return undefined
        if (turnId !== null && params?.turnId && params.turnId !== turnId) return undefined
        return track(pendingApprovals, this.approvals.handle(method, params, request, active))
      }))
    }
    subscriptions.push(async () => {
      await Promise.allSettled([...pendingApprovals])
    })
    const onProcessExit = () => {
      abortApproval()
      if (!mapper.done) {
        mapper.fail({ message: 'codex app-server exited before the turn completed', code: 'TRANSPORT' })
        for (const chunk of mapper.take()) queue.push(chunk)
      }
      queue.close()
    }
    proc.child?.once('exit', onProcessExit)
    subscriptions.push(() => {
      signal?.removeEventListener('abort', abortApproval)
      proc.child?.removeListener('exit', onProcessExit)
      abortApproval()
    })

    // History first: injected items must reach the thread before the turn
    // starts, or the model answers without them. A side call carries its own
    // single prompt and must leave the conversation thread's history alone.
    const entry = this.threads.get(sessionId)
    const delivered = entry?.delivered ?? new Set()
    // Images belong to this turn's own message: they travel with `turn/start`,
    // not with the injected history, and their allowance comes off the top of the
    // history budget.
    const images = side ? { items: [], tokens: 0 } : await this.imageInputs(options, sessionId)
    const files = attachmentCount(options.messages ?? []) - imageBlocksOf(options.messages ?? []).length
    if (files > 0) {
      this.ledger.record({ kind: 'attachments-not-forwarded', sessionId, count: files, reason: 'no-file-part' })
    }
    let injection = { items: [], kept: [], omittedIds: [], coverage: '', strategy: 'full', bytes: 0 }
    try {
      if (!side) {
        const budget = handoffBudget({
          windowTokens: this.windowFor(options.model),
          attachmentTokens: images.tokens,
          // The previous turn's measured occupancy: a native session that
          // reports usage compacts itself, so it needs no work reserve.
          usedTokens: this.contextTokens.get(sessionId) ?? 0,
          tokenCap: this.config.handoffTokenCap,
          byteCap: this.config.handoffByteCap,
        })
        const includeSnap = this.config.handoffStateSnapshot !== false
        const includeMem = this.config.projectMemoryEnabled !== false && this.config.handoffIncludeProjectMemory !== false
        const gitSnapshot = includeSnap ? captureGitSnapshot(cwd) : null
        const projectMemory = includeMem ? readProjectMemorySummary(cwd, 1800) : null
        injection = buildInjection(options.messages ?? [], budget, delivered, {
          readTool: 'handoff_read',
          omittedDir: this.archive.dirFor(sessionId),
          includeStateSnapshot: includeSnap,
          gitSnapshot,
          projectMemory,
        })
        // Held even when nothing is injected: a retry must be able to answer for
        // ids the model already saw in an earlier coverage note.
        this.archive.remember(sessionId, injection.omitted ?? [])
        let dynSystem = this.config.forwardDynamicSystemPrompt !== false
          ? extractDynamicSystemPrompt(options.system, options.messages)
          : null
        if (!dynSystem && this.config.forwardDynamicSystemPrompt !== false && typeof this.dynamicSystemFor === 'function') {
          try {
            const direct = this.dynamicSystemFor(sessionId, cwd)
            if (typeof direct === 'string' && direct.trim()) {
              dynSystem = extractDynamicSystemPrompt(direct)
            }
          } catch { /* non-fatal */ }
        }
        const needDynSystem = Boolean(dynSystem && this.forwardedSystemHashes.get(sessionId) !== dynSystem.hash)
        const itemsToInject = needDynSystem
          ? [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: `[Host Dynamic System Context]\n${dynSystem.text}` }] }, ...injection.items]
          : injection.items
        if (itemsToInject.length > 0) {
          // Two-phase durable handoff: persist `pending` before RPC so a mid-flight crash
          // forces a clean new thread on next restart instead of risking duplicate/half history.
          this.threadStore.markPendingHandoff?.(sessionId)
          await wire.request('thread/inject_items', { threadId, items: itemsToInject })
          if (needDynSystem) {
            this.forwardedSystemHashes.set(sessionId, dynSystem.hash)
            if (this.forwardedSystemHashes.size > 500) {
              const oldestKey = this.forwardedSystemHashes.keys().next().value
              if (oldestKey !== undefined) this.forwardedSystemHashes.delete(oldestKey)
            }
          }
          for (const message of injection.kept) delivered.add(message.id)
          this.threadStore.markDelivered(sessionId, injection.kept.map((message) => message.id))
          this.ledger.record({
            kind: 'inject',
            sessionId,
            threadId,
            kept: injection.kept.length,
            omitted: injection.omittedIds.length,
            bytes: injection.bytes,
            strategy: injection.strategy,
            dynamicSystem: needDynSystem,
          })
        }
      }
    } catch (error) {
      // An injection whose outcome is unknown cannot be retried safely: the
      // thread may already hold the items, and a second attempt would duplicate
      // them. The turn fails and the thread is dropped so the next call starts
      // clean.
      this.threads.delete(sessionId)
      this.threadStore.delete(sessionId)
      this.contextTokens.delete(sessionId)
      this.forwardedSystemHashes.delete(sessionId)
      this.ledger.record({ kind: 'inject-failed', sessionId, threadId, error: String(error) })
      yield {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            message: `Codex history injection failed and cannot be retried safely: ${String(error)}`,
            code: 'INVALID_REQUEST',
          },
        },
      }
      return
    }

    const userText = lastUserText(options.messages ?? [])
    const input = [
      { type: 'text', text: turnInput(userText, injection), text_elements: [] },
      ...images.items,
    ]

    const turnParams = {
      threadId,
      input,
      ...options.model ? { model: options.model } : {},
      ...options.reasoningEffort ? { effort: options.reasoningEffort } : {},
      ...options.outputSchema === undefined ? {} : { outputSchema: options.outputSchema },
      ...permission.params,
    }

    let started
    try {
      started = await wire.request('turn/start', turnParams, this.config.turnTimeoutMs ?? 600_000)
    } catch (error) {
      yield { type: 'finish', reason: { kind: 'error', failure: toFailure(error, 'INVALID_REQUEST') } }
      return
    }
    const startedTurnId = started?.turn?.id ?? null
    if (startedTurnId) turnId = startedTurnId

    this.ledger.record({
      kind: 'turn-start',
      sessionId,
      threadId,
      turnId,
      model: options.model,
      injected: injection.kept.length,
      side,
      outputSchema: options.outputSchema ?? null,
      permission: { source: permission.source, ...permission.params },
    })

    const onAbort = () => {
      if (!turnId) return
      // Best effort: the terminal aborted chunk comes from the mapper regardless.
      this.ledger.record({ kind: 'turn-interrupt', sessionId, threadId, turnId })
      wire.request('turn/interrupt', { threadId, turnId }, 5_000).catch(() => {})
    }

    try {
      yield* driveSpan({
        mapper,
        queue,
        signal,
        onAbort,
        streamEnded: () => wire.inputEnded || !proc.alive,
        waiting: () => pendingApprovals.size > 0,
        idleTimeoutMs: this.config.idleTimeoutMs ?? 120_000,
      })
    } finally {
      if (mapper.contextWindow) this.contextWindows.set(`${options.provider ?? this.providerId}/${options.model}`, mapper.contextWindow)
      // Bound contextTokens map to avoid unbounded growth in long-running hosts.
      if (this.contextTokens.size > 500) {
        const oldestKey = this.contextTokens.keys().next().value
        if (oldestKey !== undefined) this.contextTokens.delete(oldestKey)
      }
      this.ledger.record({
        kind: 'turn-end',
        sessionId,
        threadId,
        turnId,
        blocks: mapper.emittedBlocks,
        finished: mapper.done,
      })
    }
  }

  noteRateLimits(params) {
    const limits = params?.rateLimits
    if (!limits || typeof limits !== 'object') return
    this.rateLimits = {
      providerId: this.providerId,
      primary: quotaWindow(limits.primary),
      secondary: quotaWindow(limits.secondary),
      planType: typeof limits.planType === 'string' ? limits.planType : null,
      updatedAt: new Date().toISOString(),
    }
    this.ledger.record({ kind: 'rate-limits', ...this.rateLimits })
  }

  quotaSnapshot() {
    return this.rateLimits
  }

  /**
   * Rate limits for the badge, fetched on demand.
   *
   * `account/rateLimits/updated` only arrives during a turn, so a Host that has
   * not run Codex yet has no snapshot at all. The composer polls this, so the
   * answer is cached and the probe process is closed again right after.
   */
  async refreshRateLimits() {
    const fresh = this.rateLimits !== null
      && Date.now() - Date.parse(this.rateLimits.updatedAt) < RATE_LIMIT_TTL_MS
    if (fresh) return this.rateLimits
    this.activeCalls += 1
    let proc
    try {
      proc = await this.ensureProcess(this.sessionCwd('quota') ?? process.cwd())
      const result = await proc.wire.request('account/rateLimits/read', {}, 15_000)
      this.noteRateLimits(result ?? undefined)
      return this.rateLimits
    } catch (error) {
      // Not signed in, or a CLI without the method: the badge simply stays absent.
      this.ledger.record({ kind: 'rate-limits-failed', error: String(error?.message ?? error) })
      return this.rateLimits
    } finally {
      this.activeCalls = Math.max(0, this.activeCalls - 1)
      if (this.activeCalls === 0) await this.closeProcess()
    }
  }

  /** The Codex approval/sandbox pair for one session's next turn. */
  resolvePermission(sessionId, cwd) {
    let host
    try {
      host = this.permissionForSession(sessionId)
    } catch {
      host = undefined
    }
    return codexPermission({ configured: this.config, host, cwd })
  }

  /**
   * @param {CodexProcess} proc
   * @param {string} sessionId
   * @param {string} cwd
   * @param {import('@deepseek-ai/dsh-llm').GenerateOptions} options
   * @param {{ params: object }} permission
   */
  async ensureThread(proc, sessionId, cwd, options, permission) {
    const wire = proc.wire
    const known = this.threads.get(sessionId)
    if (known) return known.threadId

    // Servers the settings page injects for this route. They are thread-scoped
    // overrides, so the user's own `config.toml` is never touched.
    const injected = this.mcpConfigFor(sessionId)
    const overrides = injected ? { config: injected } : {}
    if (injected) {
      this.ledger.record({ kind: 'mcp-inject', target: 'codex', count: Object.keys(injected.mcp_servers ?? {}).length })
    }

    // A mapping from a previous process: the thread lives on disk, so rejoin it
    // rather than starting over and losing the Codex-side history.
    // If a previous handoff crashed while `pending`, discard the uncertain thread
    // and start clean so the model never sees half-injected/duplicated history.
    const persisted = this.threadStore.get(sessionId)
    if (persisted?.handoffState === 'pending') {
      this.threadStore.delete(sessionId)
      this.ledger.record({ kind: 'thread-handoff-uncertain-reset', sessionId, threadId: persisted.threadId })
    } else if (persisted) {
      const resume = (params) => wire.request('thread/resume', {
        threadId: persisted.threadId,
        cwd,
        excludeTurns: true,
        ...permission.params,
        ...overrides,
        ...params,
      }, this.config.turnTimeoutMs ?? 60_000)
      try {
        let resumed
        try {
          // `path` disambiguates the lookup: by thread id alone Codex may prefer
          // in-memory history, which this fresh process does not have.
          resumed = await resume(persisted.path ? { path: persisted.path } : {})
        } catch (error) {
          // Some builds gate `path` behind the experimental API. The thread id
          // alone still resolves, so retry once before giving up the thread.
          if (!persisted.path || !/experimentalApi/.test(String(error))) throw error
          resumed = await resume({})
        }
        const threadId = resumed?.thread?.id ?? persisted.threadId
        this.threads.set(sessionId, { threadId, delivered: persisted.delivered })
        this.ledger.record({ kind: 'thread-resume', sessionId, threadId, path: persisted.path ?? null })
        return threadId
      } catch (error) {
        // The thread is gone (deleted, archived, or a different Codex home).
        // A new thread is correct here; the DSH side still holds the history and
        // will inject it again.
        this.threadStore.delete(sessionId)
        this.ledger.record({ kind: 'thread-resume-failed', sessionId, threadId: persisted.threadId, error: String(error) })
      }
    }

    const started = await wire.request('thread/start', {
      cwd,
      ...options.model ? { model: options.model } : {},
      // The thread's own permission must match the turn's: a thread created
      // under danger-full-access can otherwise keep answering without ever
      // prompting, whatever the picker says now.
      ...permission.params,
      ...overrides,
      // Never ephemeral: the thread must survive a DSH restart so `thread/resume`
      // can rejoin it.
      ephemeral: false,
    })
    const threadId = started?.thread?.id
    if (typeof threadId !== 'string' || threadId.length === 0) {
      throw new Error('codex thread/start returned no thread id')
    }
    const path = typeof started?.thread?.path === 'string' ? started.thread.path : undefined
    const delivered = new Set()
    this.threads.set(sessionId, { threadId, delivered })
    this.threadStore.set(sessionId, { threadId, path, delivered })
    this.ledger.record({ kind: 'thread-start', sessionId, threadId, cwd, path: path ?? null })
    return threadId
  }

  /**
   * A throwaway thread for a host side request, so it can neither race the
   * conversation thread's turn nor leave its prompt in that history.
   *
   * @param {CodexProcess} proc
   * @param {string} cwd
   * @param {{ params: object }} permission
   */
  async startSideThread(proc, cwd, permission) {
    const started = await proc.wire.request('thread/start', {
      cwd,
      ...permission.params,
      ephemeral: true,
    })
    const threadId = started?.thread?.id
    if (typeof threadId !== 'string' || threadId.length === 0) {
      throw new Error('codex thread/start returned no thread id')
    }
    return threadId
  }


}

/** The text of one user-role message, '' when it carries none. */
function userText(message) {
  const content = message?.content
  if (typeof content === 'string') return stripReminders(content)
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => (part?.type === 'text' && typeof part.text === 'string' ? part.text : ''))
    .filter(Boolean)
    .map(stripReminders)
    .join('\n')
}

/**
 * Non-text parts of the final typed user turn. The app-server turn accepts text
 * only, so these never reach Codex; the count exists so the drop is recorded
 * instead of silent.
 */
function attachmentCount(messages) {
  const last = [...(messages ?? [])].reverse().find((message) => message?.role === 'user' && isTyped(message))
  const content = last?.content
  if (!Array.isArray(content)) return 0
  return content.filter((part) => part?.type === 'image' || part?.type === 'file').length
}

/**
 * Whether a user-role message starts a real conversation turn: either typed by
 * a person (`source.kind === 'user'`), with no source, or delivered as an
 * agent/orchestration message (`source.kind === 'agent-message'`). Host notices,
 * time snapshots, model-switch notices, title requests, and compaction prompts
 * remain excluded so they stay on throwaway side threads.
 */
const isTyped = (message) => (
  message?.source === undefined
  || message.source?.kind === 'user'
  || message.source?.kind === 'agent-message'
)

/** Whether this call answers something a person typed, rather than a host request. */
export function hasUserTurn(messages) {
  return (messages ?? []).some((message) => message?.role === 'user' && isTyped(message) && userText(message).length > 0)
}

/**
 * The last user-authored text, which is what `turn/start` carries. The host
 * appends its own user-role notices after the typed message (model switches,
 * time context), so the typed one wins; a host-only prompt still falls back to
 * the last user-role text.
 */
export function lastUserText(messages) {
  let fallback = ''
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (message?.role !== 'user') continue
    const text = userText(message)
    if (text.length === 0) continue
    if (isTyped(message)) return text
    if (fallback.length === 0) fallback = text
  }
  return fallback
}

/**
 * Codex's approval/sandbox pair for one turn.
 *
 * An explicit plugin setting wins per field; otherwise the host's own
 * permission knobs are mirrored, so the picker in the composer governs the
 * native CLI too. With neither available the fields are omitted and
 * `~/.codex` decides.
 *
 * @param {object} input
 * @param {{ sandbox?: string, approvalPolicy?: string }} [input.configured]
 * @param {{ sandbox?: string, approval?: string }} [input.host]
 * @param {string} [input.cwd]
 */
export function codexPermission({ configured, host, cwd }) {
  const mode = configured?.sandbox ?? host?.sandbox
  const approval = configured?.approvalPolicy
    ?? (host?.approval === 'never' ? 'never' : host?.approval === 'ask' ? 'on-request' : undefined)
  const sandbox = mode === undefined ? undefined : sandboxPolicy(mode, cwd)
  return {
    source: configured?.sandbox || configured?.approvalPolicy ? 'config' : host ? 'host' : 'codex',
    params: {
      ...approval === undefined ? {} : { approvalPolicy: approval },
      ...sandbox === undefined ? {} : { sandboxPolicy: sandbox },
    },
  }
}

function sandboxPolicy(mode, cwd) {
  switch (mode) {
    case 'read-only': return { type: 'readOnly' }
    // The session directory is the writable boundary, as it is for DSH's own
    // file tools; the network stays off, matching the subscription provider.
    case 'workspace-write': return { type: 'workspaceWrite', writableRoots: cwd ? [cwd] : [], networkAccess: false }
    case 'danger-full-access': return { type: 'dangerFullAccess' }
    default: return undefined
  }
}

function quotaWindow(window) {
  if (!window || typeof window.usedPercent !== 'number' || !Number.isFinite(window.usedPercent)) return null
  const resetMs = Number.isFinite(window.resetsAt) ? window.resetsAt * 1000 : NaN
  return {
    usedPercent: Math.max(0, window.usedPercent),
    windowDurationMins: Number.isFinite(window.windowDurationMins) ? window.windowDurationMins : null,
    resetsAt: Number.isFinite(resetMs) ? new Date(resetMs).toISOString() : null,
  }
}

/** Normalise anything thrown into a host-shaped failure. */
export function toFailure(error, fallbackCode) {
  if (error instanceof LlmError) return error.failure
  const message = error?.message ?? String(error)
  if (/did not answer|closed its output stream|not available|exited/.test(message)) {
    return { message, code: 'TRANSPORT' }
  }
  if (/quota|rate limit|usage limit/i.test(message)) return { message, code: 'QUOTA' }
  return { message, code: fallbackCode }
}
