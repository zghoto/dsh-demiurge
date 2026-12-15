// Codex item/notification -> DSH StreamChunk mapping.
//
// Pure: no IO, no host services. The adapter feeds it notifications in arrival
// order and drains `take()` until the span closes. Everything the host requires
// of a chunk stream (block pairing, usage-before-finish, lossless JSON) is
// enforced here so `scripts/test-mapper.mjs` can prove it against the recorded
// probe frames without spending Codex quota.
//
// Frame shapes are documented in docs/probes/README.md; every field this reads
// is optional because the recorded Codex (0.174.0) is newer than the one the
// official provider bundles (0.153.4).

/** @typedef {import('@deepseek-ai/dsh-llm').StreamChunk} StreamChunk */

const TEXT = 'text'
const REASONING = 'reasoning'
const TOOL_CALL = 'tool-call'

/** `usage` must be lossless-JSON and satisfy the token meter's inequalities. */
const isCount = (n) => Number.isSafeInteger(n) && n >= 0

/**
 * One open content block. `index` is the host-facing stream index; `id` is the
 * Codex item id, which is what deltas are keyed by.
 */
class OpenBlock {
  constructor(index, blockType, itemId) {
    this.index = index
    this.blockType = blockType
    this.itemId = itemId
    this.text = ''
    this.callId = undefined
    this.name = undefined
    this.arguments = ''
  }
}

export class CodexMapper {
  /**
   * @param {object} [options]
   * @param {boolean} [options.mirrorTools] emit tool-call blocks for Codex-side tools (default true)
   * @param {(entry: object) => void} [options.onDiagnostic] non-model-facing observations
   */
  constructor(options = {}) {
    this.mirrorTools = options.mirrorTools !== false
    this.onDiagnostic = options.onDiagnostic ?? (() => {})
    // The thread's context occupancy, reported per turn. A handoff budget uses
    // the previous turn's figure: a measured native session compacting itself
    // needs no work reserve, an unmeasured one does.
    this.onContextTokens = options.onContextTokens ?? (() => {})
    this.contextTokens = 0
    this.out = []
    /** @type {Map<string, OpenBlock>} */
    this.open = new Map()
    this.nextIndex = 0
    this.closed = false
    this.finished = false
    this.turnId = null
    this.threadId = null
    /**
     * Per-response samples for the current turn. The recorded frames show `last`
     * is the latest *response's* usage, not the turn total: one turn with five
     * model calls emitted five growing samples. A turn's usage is therefore the
     * sum of its distinct samples, never the last one alone.
     * @type {Map<string, object>}
     */
    this.usageSamples = new Map()
    this.contextWindow = null
    this.emittedBlocks = 0
    this.rateLimit = null
    this.serverRequests = []
  }

  diagnostic(kind, detail) {
    this.onDiagnostic({ at: new Date().toISOString(), kind, ...detail })
  }

  push(chunk) {
    this.out.push(chunk)
  }

  /** @returns {StreamChunk[]} everything produced since the last call */
  take() {
    if (this.out.length === 0) return this.out
    const batch = this.out
    this.out = []
    return batch
  }

  get done() {
    return this.finished
  }

  // ── block state machine ──────────────────────────────────────────────────

  ensureBlock(itemId, blockType) {
    const existing = this.open.get(itemId)
    if (existing) return existing
    if (this.closed) return null
    const block = new OpenBlock(this.nextIndex++, blockType, itemId)
    this.open.set(itemId, block)
    this.push({ type: 'block-start', index: block.index, blockType })
    return block
  }

  closeBlock(itemId, block) {
    const open = this.open.get(itemId)
    if (!open) return
    this.open.delete(itemId)
    if (open.blockType === TEXT) {
      this.push({ type: 'block-end', index: open.index, block: { type: TEXT, text: block?.text ?? open.text } })
    } else if (open.blockType === REASONING) {
      const text = block?.text ?? open.text
      // An empty reasoning item carries no content; closing it as an empty
      // block would still be a paired block, but the recorded frames show
      // `summary` and `content` as empty arrays, so nothing is worth showing.
      if (text.length > 0) {
        this.push({ type: 'block-end', index: open.index, block: { type: REASONING, text } })
      } else {
        // Keep pairing intact: a block-start without a block-end is a hard
        // host invariant violation, so emit the empty block rather than drop it.
        this.push({ type: 'block-end', index: open.index, block: { type: REASONING, text: '' } })
      }
    } else if (open.blockType === TOOL_CALL) {
      this.push({
        type: 'block-end',
        index: open.index,
        block: {
          type: TOOL_CALL,
          id: open.callId,
          name: open.name ?? 'codex_tool',
          arguments: open.arguments,
        },
      })
    }
    this.emittedBlocks++
  }

  /** Close everything still open, in stream order. */
  closeAll() {
    for (const [itemId] of [...this.open]) this.closeBlock(itemId)
  }

  // ── notifications ────────────────────────────────────────────────────────

  /**
   * @param {string} method
   * @param {object} params
   */
  notification(method, params) {
    if (this.finished) {
      // The host forbids any chunk after `finish`. Anything later is a protocol
      // surprise worth recording, never worth emitting.
      this.diagnostic('chunk-after-finish', { method })
      return
    }
    const handler = HANDLERS[method]
    if (handler) {
      handler.call(this, params ?? {})
      return
    }
    this.diagnostic('unhandled-notification', { method })
  }

  onTurnStarted(params) {
    this.turnId = params.turn?.id ?? this.turnId
    this.threadId = params.threadId ?? this.threadId
  }

  onTurnCompleted(params) {
    const turn = params.turn ?? {}
    this.turnId = turn.id ?? this.turnId
    this.threadId = params.threadId ?? this.threadId
    this.closeAll()

    const status = turn.status
    if (status === 'failed') {
      this.emitUsage()
      this.finish({ kind: 'error', failure: classifyTurnError(turn.error) })
      return
    }
    if (status === 'interrupted') {
      this.emitUsage()
      this.finish({ kind: 'aborted', failure: { message: 'Codex turn was interrupted', code: 'ABORTED' } })
      return
    }
    if (this.emittedBlocks === 0) {
      // A terminal stop with no content would otherwise settle an empty
      // assistant message and silently end the turn.
      this.emitUsage()
      this.finish({ kind: 'error', failure: { message: 'Codex completed the turn with no content', code: 'EMPTY_RESPONSE' } })
      return
    }
    this.emitUsage()
    // Never `tool-calls`: Codex already executed its tools, so the host has no
    // result to hand back and `tools.execute` would fail on an unknown name.
    this.finish({ kind: 'stop' })
  }

  onItemStarted(params) {
    const item = params.item
    if (!item || typeof item.id !== 'string') return
    switch (item.type) {
      case 'agentMessage':
        this.ensureBlock(item.id, TEXT)
        break
      case 'reasoning':
        // Recorded frames carry empty summary/content; only open a block when a
        // delta actually arrives.
        break
      case 'mcpToolCall':
      case 'commandExecution':
      case 'fileChange':
      case 'dynamicToolCall':
      case 'collabAgentToolCall':
        // Nothing is emitted at start. A tool-call block here would be executed
        // by the host (see onItemCompleted), and a half-open block that never
        // closes would break the pairing invariant if the turn died mid-call.
        break
      case 'userMessage':
        // Codex echoes the prompt back; it is already in DSH history.
        break
      default:
        this.diagnostic('unhandled-item-started', { itemType: item.type })
    }
  }

  /**
   * Render one Codex-side tool call as a non-executable block.
   *
   * The host runs every `tool-call` block it finds in an assistant message
   * (`message.content.filter(b => b.type === 'tool-call')` → `tools.execute`),
   * whatever the finish reason says. Codex has already executed these tools and
   * holds their results, so a tool-call block would send the host after a tool
   * it does not have, fail with `unknown tool`, and loop the turn. A reasoning
   * block is collapsible, carries no execution, and keeps the activity visible.
   */
  reportToolBlock(item) {
    if (!this.mirrorTools) return
    const block = this.ensureBlock(item.id, REASONING)
    if (!block) return
    this.closeBlock(item.id, { text: describeToolCall(item) })
  }

  onItemCompleted(params) {
    const item = params.item
    if (!item || typeof item.id !== 'string') return
    switch (item.type) {
      case 'agentMessage': {
        // `item/completed` carries the authoritative full text; deltas are
        // incremental and their concatenation equals it in every recorded turn.
        const block = this.open.get(item.id)
        if (!block) {
          // No `item/started` was seen (replay, or a notification we dropped):
          // open and close in one go so the text is not lost.
          const opened = this.ensureBlock(item.id, TEXT)
          if (!opened) return
          this.closeBlock(item.id, { text: typeof item.text === 'string' ? item.text : '' })
          return
        }
        this.closeBlock(item.id, { text: typeof item.text === 'string' ? item.text : block.text })
        this.diagnostic('agent-message', { phase: item.phase ?? null, bytes: (item.text ?? '').length })
        break
      }
      case 'reasoning': {
        const text = reasoningTextOf(item)
        if (text.length === 0) return
        const block = this.ensureBlock(item.id, REASONING)
        if (!block) return
        this.closeBlock(item.id, { text })
        break
      }
      case 'mcpToolCall':
      case 'commandExecution':
      case 'fileChange':
      case 'dynamicToolCall':
      case 'collabAgentToolCall': {
        this.reportToolBlock(item)
        this.diagnostic('codex-tool', {
          name: toolNameOf(item),
          status: item.status ?? null,
          durationMs: item.durationMs ?? null,
          failed: item.error != null,
        })
        break
      }
      case 'userMessage':
        break
      default:
        this.diagnostic('unhandled-item-completed', { itemType: item.type })
    }
  }

  onAgentMessageDelta(params) {
    const itemId = params.itemId
    const delta = params.delta
    if (typeof itemId !== 'string' || typeof delta !== 'string' || delta.length === 0) return
    const block = this.ensureBlock(itemId, TEXT)
    if (!block) return
    block.text += delta
    this.push({ type: 'text-delta', index: block.index, text: delta })
  }

  onReasoningDelta(params) {
    const itemId = params.itemId ?? params.item?.id
    const delta = params.delta ?? params.text
    if (typeof itemId !== 'string' || typeof delta !== 'string' || delta.length === 0) return
    const block = this.ensureBlock(itemId, REASONING)
    if (!block) return
    block.text += delta
    this.push({ type: 'reasoning-delta', index: block.index, text: delta })
  }

  onTokenUsage(params) {
    const usage = params.tokenUsage
    if (!usage) return
    if (isCount(usage.modelContextWindow) && usage.modelContextWindow > 0) {
      this.contextWindow = usage.modelContextWindow
    }
    const total = usage.total?.totalTokens
    if (isCount(total) && total >= 0) {
      this.contextTokens = total
      this.onContextTokens(total)
    }
    const last = usage.last
    if (!last) return
    const sample = toTokenUsage(last)
    if (!sample) return
    // Keyed by the raw sample so a repeated notification (the recorded frames
    // contain one exact duplicate at turn end) is counted once.
    this.usageSamples.set(JSON.stringify(last), sample)
  }

  onRateLimits(params) {
    this.rateLimit = params
    const primary = params?.rateLimits?.primary ?? params?.primary
    if (primary && typeof primary.usedPercent === 'number' && primary.usedPercent >= 100) {
      this.diagnostic('quota-exhausted', { usedPercent: primary.usedPercent })
    }
  }

  // ── server requests (approvals) ──────────────────────────────────────────

  /**
   * A Codex server request arrived. The mapper never answers it; it records the
   * shape so the adapter can decide. Returning a value here would couple the
   * pure mapper to a live process.
   */
  serverRequest(method, params) {
    this.serverRequests.push({ method, params })
    this.diagnostic('server-request', { method })
  }

  // ── terminal ─────────────────────────────────────────────────────────────

  emitUsage() {
    if (this.usageSamples.size === 0) return
    const usage = sumTokenUsage([...this.usageSamples.values()])
    this.usageSamples.clear()
    // A sample the meter would reject is dropped rather than emitted as 0/0,
    // which would reset context accounting for the whole turn.
    if (usage) this.push({ type: 'usage', usage })
  }

  finish(reason) {
    if (this.finished) return
    this.finished = true
    this.closed = true
    this.push({ type: 'finish', reason })
  }

  /** Abort path: close blocks, then a terminal aborted finish. */
  abort(message = 'Codex turn was aborted') {
    if (this.finished) return
    this.closeAll()
    this.emitUsage()
    this.finish({ kind: 'aborted', failure: { message, code: 'ABORTED' } })
  }

  /** Failure path: flush what exists, then a terminal error finish. */
  fail(failure) {
    if (this.finished) return
    this.closeAll()
    this.emitUsage()
    this.finish({ kind: 'error', failure })
  }
}

const HANDLERS = {
  'turn/started': CodexMapper.prototype.onTurnStarted,
  'turn/completed': CodexMapper.prototype.onTurnCompleted,
  'item/started': CodexMapper.prototype.onItemStarted,
  'item/completed': CodexMapper.prototype.onItemCompleted,
  'item/agentMessage/delta': CodexMapper.prototype.onAgentMessageDelta,
  'item/reasoning/summaryTextDelta': CodexMapper.prototype.onReasoningDelta,
  'item/reasoning/textDelta': CodexMapper.prototype.onReasoningDelta,
  'thread/tokenUsage/updated': CodexMapper.prototype.onTokenUsage,
  'account/rateLimits/updated': CodexMapper.prototype.onRateLimits,
}

// ── helpers ────────────────────────────────────────────────────────────────

function toolNameOf(item) {
  if (item.type === 'mcpToolCall') {
    const server = typeof item.server === 'string' ? item.server : 'mcp'
    const tool = typeof item.tool === 'string' ? item.tool : 'tool'
    return `${server}.${tool}`
  }
  if (item.type === 'commandExecution') {
    const command = typeof item.command === 'string' ? item.command : ''
    return command.length > 0 ? `shell: ${command.slice(0, 80)}` : 'shell'
  }
  if (item.type === 'fileChange') return 'apply_patch'
  if (typeof item.tool === 'string') return item.tool
  return item.type
}

/**
 * One line describing a Codex tool call for the transcript. Kept short: it is
 * activity, not content the model should reason about.
 */
function describeToolCall(item) {
  const name = toolNameOf(item)
  const status = typeof item.status === 'string' ? item.status : 'unknown'
  const args = stableJson(toolArgumentsOf(item))
  const detail = args.length > 200 ? args.slice(0, 200) + '…' : args
  const duration = Number.isFinite(item.durationMs) ? ` · ${item.durationMs}ms` : ''
  const failed = item.error != null ? ' · failed' : ''
  return `[codex tool] ${name} · ${status}${duration}${failed}\n${detail}`
}

function toolArgumentsOf(item) {
  if (item.type === 'mcpToolCall') return item.arguments ?? {}
  if (item.type === 'commandExecution') {
    return { command: item.command ?? null, cwd: item.cwd ?? null }
  }
  if (item.type === 'fileChange') return { changes: item.changes ?? [] }
  return item.arguments ?? {}
}

/**
 * JSON.stringify with sorted keys, so the same arguments always render the same
 * string. The host keeps tool arguments as an opaque raw JSON string end to
 * end; only the mapper's own determinism is at stake here.
 */
export function stableJson(value) {
  if (value === undefined) return '{}'
  return JSON.stringify(value, (_key, v) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
  })
}

function reasoningTextOf(item) {
  const parts = []
  for (const list of [item.summary, item.content]) {
    if (!Array.isArray(list)) continue
    for (const entry of list) {
      if (typeof entry === 'string') parts.push(entry)
      else if (entry && typeof entry.text === 'string') parts.push(entry.text)
    }
  }
  if (typeof item.text === 'string') parts.push(item.text)
  return parts.join('')
}

/**
 * Codex counts are DISJOINT in the same sense DSH's are: `inputTokens` already
 * excludes the cached portion. The recorded frames show `cacheWriteInputTokens`
 * always 0, so both cache counters are always present and the meter's
 * "both-or-total" rule is satisfied by the equality branch.
 */
export function toTokenUsage(last) {
  if (!last) return null
  const inputTokens = last.inputTokens
  const outputTokens = last.outputTokens
  if (!isCount(inputTokens) || !isCount(outputTokens)) return null
  const cacheReadTokens = isCount(last.cachedInputTokens) ? last.cachedInputTokens : 0
  const cacheWriteTokens = isCount(last.cacheWriteInputTokens) ? last.cacheWriteInputTokens : 0
  const usage = {
    inputTokens: inputTokens - cacheReadTokens - cacheWriteTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
  }
  // `inputTokens` is the full prompt count in Codex; DSH wants the uncached
  // remainder. A negative remainder means the provider double-counted, so drop
  // the sample rather than emit a value the meter rejects.
  if (!isCount(usage.inputTokens)) return null
  if (isCount(last.reasoningOutputTokens) && last.reasoningOutputTokens <= outputTokens) {
    usage.reasoningTokens = last.reasoningOutputTokens
  }
  // exactPrompt must equal input+cacheRead+cacheWrite for the meter to keep the
  // sample, so only advertise a total when it is consistent.
  const prompt = usage.inputTokens + cacheReadTokens + cacheWriteTokens
  if (isCount(last.totalTokens) && last.totalTokens - outputTokens === prompt) {
    usage.totalTokens = last.totalTokens
  }
  return usage
}

/**
 * Sum per-response samples into one turn usage. Every component is re-checked
 * against the meter's rules, because a sum can leave the range a single sample
 * satisfied (notably `reasoningTokens <= outputTokens`).
 * @param {object[]} samples
 */
export function sumTokenUsage(samples) {
  if (samples.length === 0) return null
  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  let reasoningTokens = 0
  let sawReasoning = false
  let totalTokens = 0
  let sawTotal = true
  for (const sample of samples) {
    inputTokens += sample.inputTokens
    outputTokens += sample.outputTokens
    cacheReadTokens += sample.cacheReadTokens
    cacheWriteTokens += sample.cacheWriteTokens
    if (sample.reasoningTokens !== undefined) {
      sawReasoning = true
      reasoningTokens += sample.reasoningTokens
    }
    if (sample.totalTokens === undefined) sawTotal = false
    else totalTokens += sample.totalTokens
  }
  const prompt = inputTokens + cacheReadTokens + cacheWriteTokens
  const usage = { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }
  if (sawReasoning && reasoningTokens <= outputTokens) usage.reasoningTokens = reasoningTokens
  // With both cache counters present the meter demands exactPrompt === prompt,
  // so a summed total is only advertised when it still balances.
  if (sawTotal && totalTokens - outputTokens === prompt) usage.totalTokens = totalTokens
  if (![inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens].every(isCount)) return null
  return usage
}

/**
 * Codex failure -> DSH LlmFailure. The string-valued `codexErrorInfo` names are
 * the ones the official provider already classified; anything else is UNKNOWN
 * rather than a guess.
 */
export function classifyTurnError(error) {
  const message = typeof error?.message === 'string' && error.message.length > 0
    ? error.message
    : 'Codex turn failed'
  const info = error?.codexErrorInfo
  const name = typeof info === 'string' ? info : info?.type ?? info?.code ?? null
  switch (name) {
    case 'contextWindowExceeded':
      return { message, code: 'CONTEXT_WINDOW_EXCEEDED' }
    case 'sessionBudgetExceeded':
    case 'usageLimitExceeded':
      return { message, code: 'QUOTA' }
    case 'serverOverloaded':
    case 'internalServerError':
      return { message, code: 'SERVER' }
    case 'cyberPolicy':
    case 'misalignmentPolicyViolation':
    case 'unauthorized':
      return { message, code: 'INVALID_REQUEST' }
    case 'sandboxError':
      return { message, code: 'INVALID_REQUEST' }
    case 'badRequest':
    case 'threadRollbackFailed':
    case 'other':
      return { message, code: 'INVALID_RESPONSE' }
    case 'httpConnectionFailed':
    case 'responseStreamConnectionFailed':
    case 'responseStreamDisconnected':
    case 'responseTooManyFailedAttempts':
      return {
        message,
        code: 'TRANSPORT',
        ...Number.isInteger(info?.httpStatusCode) ? { status: info.httpStatusCode } : {},
      }
    case 'activeTurnNotSteerable':
      return { message, code: 'INVALID_REQUEST' }
    default:
      return { message, code: 'UNKNOWN' }
  }
}
