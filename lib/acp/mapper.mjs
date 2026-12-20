// ACP session/update -> DSH StreamChunk.
//
// ACP agents execute their own tools. Tool notifications are therefore mirrored
// as collapsible reasoning activity, never as `tool-call` blocks: DSH would
// execute those blocks again in the host.

/** @typedef {import('@deepseek-ai/dsh-llm').StreamChunk} StreamChunk */

export class AcpMapper {
  constructor() {
    this.nextIndex = 0
    this.open = new Map()
    this.text = ''
    this.reasoning = ''
    this.tools = new Map()
    this.reportedTools = new Set()
    this.interrupted = false
    this.emittedBlocks = 0
    this.toolSeq = 0
    this.done = false
  }

  /** @param {object} update @returns {StreamChunk[]} */
  update(update) {
    if (this.done || !update || typeof update.sessionUpdate !== 'string') return []
    switch (update.sessionUpdate) {
      case 'agent_message_chunk':
        return this.delta('text', update.content?.text)
      case 'agent_thought_chunk':
        return this.delta('reasoning', update.content?.text)
      case 'tool_call': {
        const key = update.toolCallId ?? `anon-tool-${++this.toolSeq}`
        const merged = { ...(this.tools.get(key) ?? {}), ...update, toolCallId: key }
        this.tools.set(key, merged)
        const chunks = this.reportTool(merged)
        this.slimTool(key, merged)
        return chunks
      }
      case 'tool_call_update': {
        const key = update.toolCallId ?? `anon-tool-${this.toolSeq || ++this.toolSeq}`
        const previous = this.tools.get(key) ?? {}
        const merged = { ...previous, ...update, toolCallId: key }
        this.tools.set(key, merged)
        const chunks = this.reportTool(merged)
        this.slimTool(key, merged)
        return chunks
      }
      default:
        return []
    }
  }

  reportTool(tool) {
    if (tool.status !== 'completed' && tool.status !== 'failed') return []
    if (this.reportedTools.has(tool.toolCallId)) return []
    this.reportedTools.add(tool.toolCallId)
    const name = tool.title || tool.kind || 'tool'
    const duration = Number.isFinite(tool.durationMs) ? ` · ${tool.durationMs}ms` : ''
    const detail = stableJson(tool.rawInput ?? tool.rawOutput ?? {})
    const clipped = detail.length > 2000 ? `${detail.slice(0, 2000)}…` : detail
    const block = { index: this.nextIndex++, text: '' }
    const text = `[acp tool] ${name} · ${tool.status}${duration}\n${clipped}`
    this.interrupted = true
    this.emittedBlocks += 1
    return [
      { type: 'block-start', index: block.index, blockType: 'reasoning' },
      { type: 'reasoning-delta', index: block.index, text },
      { type: 'block-end', index: block.index, block: { type: 'reasoning', text } },
    ]
  }

  /**
   * A closed tool call is never reported again, so its payload is dead weight:
   * only what `openToolCalls` reads survives the turn.
   */
  slimTool(toolCallId, tool) {
    if (!this.reportedTools.has(toolCallId)) return
    this.tools.set(toolCallId, {
      toolCallId: tool.toolCallId,
      status: tool.status,
      title: tool.title,
      kind: tool.kind,
    })
  }

  /** One standalone reasoning block for something the adapter reports itself. */
  note(text) {
    if (this.done || typeof text !== 'string' || text.length === 0) return []
    const block = { index: this.nextIndex++, text: '' }
    this.interrupted = true
    this.emittedBlocks += 1
    return [
      { type: 'block-start', index: block.index, blockType: 'reasoning' },
      { type: 'reasoning-delta', index: block.index, text },
      { type: 'block-end', index: block.index, block: { type: 'reasoning', text } },
    ]
  }

  /** @param {'text'|'reasoning'} kind @param {unknown} value @returns {StreamChunk[]} */
  delta(kind, value) {
    if (typeof value !== 'string' || value.length === 0) return []
    const block = this.openBlock(kind)
    if (kind !== 'text') {
      this.reasoning += value
      return [{ type: 'reasoning-delta', index: block.index, text: value }]
    }
    // One text block spans the whole turn, so an agent that resumes its answer
    // after a tool call without the blank line the previous segment needed would
    // run two paragraphs together.
    const gap = this.interrupted ? paragraphGap(this.text, value) : ''
    this.interrupted = false
    this.text += gap + value
    return [{ type: 'text-delta', index: block.index, text: gap + value }]
  }

  openBlock(kind) {
    const current = this.open.get(kind)
    if (current) return current
    const block = { index: this.nextIndex++, text: '' }
    this.open.set(kind, block)
    this.emittedBlocks += 1
    return block
  }

  closeOpen() {
    const chunks = []
    for (const kind of ['reasoning', 'text']) {
      const block = this.open.get(kind)
      if (!block) continue
      const text = kind === 'text' ? this.text : this.reasoning
      chunks.push({ type: 'block-end', index: block.index, block: { type: kind, text } })
      this.open.delete(kind)
    }
    return chunks
  }

  /** @param {string} stopReason @returns {StreamChunk[]} */
  finish(stopReason) {
    if (this.done) return []
    this.done = true
    const chunks = this.closeOpen()
    if (chunks.length === 0 && this.emittedBlocks === 0) {
      chunks.push({
        type: 'finish',
        reason: { kind: 'error', failure: { message: 'ACP agent completed without content', code: 'EMPTY_RESPONSE' } },
      })
      return chunks
    }
    switch (stopReason) {
      case 'end_turn':
      case 'refusal':
        chunks.push({ type: 'finish', reason: { kind: 'stop' } })
        break
      case 'max_tokens':
        chunks.push({ type: 'finish', reason: { kind: 'max-tokens' } })
        break
      case 'max_turn_requests':
        chunks.push({
          type: 'finish',
          reason: { kind: 'error', failure: { message: 'ACP agent exceeded its turn request limit', code: 'ACP_MAX_TURNS' } },
        })
        break
      case 'cancelled':
        chunks.push({ type: 'finish', reason: { kind: 'aborted', failure: { message: 'ACP turn was cancelled', code: 'ABORTED' } } })
        break
      default:
        chunks.push({
          type: 'finish',
          reason: { kind: 'error', failure: { message: `ACP agent stopped: ${stopReason}`, code: 'ACP_STOPPED' } },
        })
    }
    return chunks
  }

  /** @param {object} failure @returns {StreamChunk[]} */
  fail(failure) {
    if (this.done) return []
    this.done = true
    return [...this.closeOpen(), { type: 'finish', reason: { kind: 'error', failure } }]
  }

  abort() {
    if (this.done) return []
    this.done = true
    return [...this.closeOpen(), {
      type: 'finish',
      reason: { kind: 'aborted', failure: { message: 'ACP turn was aborted', code: 'ABORTED' } },
    }]
  }
}

/**
 * The separator two text segments need when an agent resumes its answer after
 * a tool call. A boundary that already carries a line break is the agent's own
 * choice and is left alone.
 */
function paragraphGap(before, after) {
  if (before.length === 0 || after.length === 0) return ''
  if (before.endsWith('\n') || after.startsWith('\n')) return ''
  return '\n\n'
}

function stableJson(value) {
  if (value === undefined) return '{}'
  try {
    return JSON.stringify(value, (_key, entry) => {
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry
      return Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]))
    })
  } catch {
    return String(value)
  }
}
