// Mapper contract test: replay capture-shaped fixtures and assert the host
// invariants the chunk stream must satisfy. Costs no Codex quota.
//
//   node scripts/test-mapper.mjs
//
// Invariants checked on every replay:
//   1. every block-start has exactly one block-end, indexes are 0..n-1 in order
//   2. usage precedes finish, and nothing follows finish
//   3. text deltas concatenate to the block-end text
//   4. tool-call arguments stay a JSON string; finish is never `tool-calls`
//   5. every chunk survives a lossless-JSON round trip
//   6. emitted usage satisfies the token meter's inequalities
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { CodexMapper, toTokenUsage, sumTokenUsage, classifyTurnError, stableJson } from '../lib/codex/mapper.mjs'

const here = dirname(fileURLToPath(import.meta.url))
// Self-contained capture-shaped fixtures live beside this test.
const probes = join(here, 'fixtures')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

const readFrames = (name) =>
  readFileSync(join(probes, name), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => { try { return JSON.parse(line) } catch { return null } })
    .filter(Boolean)

/** Split a capture into per-turn replays, since one capture holds several turns. */
const turnsOf = (frames) => {
  const turns = []
  let current = null
  for (const frame of frames) {
    if (frame.t !== 'notification') continue
    if (frame.method === 'turn/started') {
      current = { id: frame.params.turn?.id, frames: [] }
      turns.push(current)
    }
    if (current) current.frames.push(frame)
    if (frame.method === 'turn/completed') current = null
  }
  return turns.filter((turn) => turn.frames.some((f) => f.method === 'turn/completed'))
}

const lossless = (value) => {
  const seen = new WeakSet()
  const walk = (node) => {
    if (node === null) return
    const type = typeof node
    if (type === 'number') {
      if (!Number.isFinite(node)) return false
      if (Object.is(node, -0)) return false
      return true
    }
    if (type === 'string' || type === 'boolean') return true
    if (type !== 'object') return false
    if (seen.has(node)) return false
    seen.add(node)
    const proto = Object.getPrototypeOf(node)
    if (!Array.isArray(node) && proto !== Object.prototype && proto !== null) return false
    for (const [key, child] of Object.entries(node)) {
      if (child === undefined) return false
      if (!walk(child)) return false
    }
    return true
  }
  return walk(value)
}

const meterAccepts = (usage) => {
  const isCount = (n) => Number.isSafeInteger(n) && n >= 0
  if (!isCount(usage.inputTokens) || !isCount(usage.outputTokens)) return false
  if (usage.cacheReadTokens !== undefined && !isCount(usage.cacheReadTokens)) return false
  if (usage.cacheWriteTokens !== undefined && !isCount(usage.cacheWriteTokens)) return false
  if (usage.reasoningTokens !== undefined && (!isCount(usage.reasoningTokens) || usage.reasoningTokens > usage.outputTokens)) return false
  const knownPrompt = usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0)
  if (usage.totalTokens !== undefined) {
    if (!isCount(usage.totalTokens)) return false
    const exactPrompt = usage.totalTokens - usage.outputTokens
    if (!isCount(exactPrompt) || exactPrompt < knownPrompt) return false
    if (usage.cacheReadTokens !== undefined && usage.cacheWriteTokens !== undefined && exactPrompt !== knownPrompt) return false
    return true
  }
  return usage.cacheReadTokens !== undefined && usage.cacheWriteTokens !== undefined
}

const verifyStream = (label, chunks) => {
  const starts = new Map()
  const ends = new Set()
  const deltas = new Map()
  let finishAt = -1
  let usageAt = -1

  chunks.forEach((chunk, position) => {
    check(label + ' chunk lossless', lossless(chunk), chunk)
    if (chunk.type === 'block-start') {
      check(label + ' index in order', chunk.index === starts.size, { got: chunk.index, want: starts.size })
      // The host executes every tool-call block it finds in an assistant
      // message, whatever the finish reason says, and these tools belong to
      // Codex. Emitting one would fail with `unknown tool` and loop the turn.
      check(label + ' never emits a tool-call block', chunk.blockType !== 'tool-call', chunk)
      starts.set(chunk.index, chunk.blockType)
    } else if (chunk.type === 'block-end') {
      check(label + ' block-end matches an open block', starts.has(chunk.index) && !ends.has(chunk.index), chunk)
      ends.add(chunk.index)
      const blockType = starts.get(chunk.index)
      if (blockType === 'text' || blockType === 'reasoning') {
        // Deltas are incremental; `block-end` is authoritative. A block that
        // opened and closed from a single `item/completed` has no deltas, so the
        // invariant is prefix, not equality.
        const joined = (deltas.get(chunk.index) ?? []).join('')
        check(label + ' deltas are a prefix of block text', chunk.block.text.startsWith(joined), { joined, text: chunk.block.text })
      }
      check(label + ' block-end is never a tool call', chunk.block.type !== 'tool-call', chunk.block)
    } else if (chunk.type === 'text-delta' || chunk.type === 'reasoning-delta') {
      const list = deltas.get(chunk.index) ?? []
      list.push(chunk.text)
      deltas.set(chunk.index, list)
    } else if (chunk.type === 'tool-call-delta') {
      check(label + ' never emits a tool-call delta', false, chunk)
    } else if (chunk.type === 'usage') {
      check(label + ' usage accepted by the meter', meterAccepts(chunk.usage), chunk.usage)
      usageAt = position
    } else if (chunk.type === 'finish') {
      check(label + ' single finish', finishAt === -1, chunk)
      finishAt = position
      check(label + ' finish is never tool-calls', chunk.reason.kind !== 'tool-calls', chunk.reason)
    }
  })

  check(label + ' has a finish', finishAt !== -1)
  check(label + ' every block closed', starts.size === ends.size, { started: starts.size, ended: ends.size })
  check(label + ' nothing after finish', chunks.length === finishAt + 1, { length: chunks.length, finishAt })
  if (usageAt !== -1) check(label + ' usage before finish', usageAt < finishAt, { usageAt, finishAt })
  return { starts, ends }
}

const replay = (frames) => {
  const diagnostics = []
  const mapper = new CodexMapper({ onDiagnostic: (entry) => diagnostics.push(entry) })
  const chunks = []
  for (const frame of frames) {
    mapper.notification(frame.method, frame.params)
    chunks.push(...mapper.take())
  }
  return { chunks, diagnostics, mapper }
}

// ── fixture replays ────────────────────────────────────────────────────────

for (const name of ['01-ephemeral-thread.jsonl', '02-inject-and-tools.jsonl']) {
  const turns = turnsOf(readFrames(name))
  check(name + ' has completed turns', turns.length > 0, turns.length)
  turns.forEach((turn, position) => {
    const label = `${name}#${position}`
    const { chunks, diagnostics } = replay(turn.frames)
    verifyStream(label, chunks)

    const finish = chunks.find((chunk) => chunk.type === 'finish')
    check(label + ' completed turn stops', finish?.reason.kind === 'stop', finish?.reason)
    check(label + ' no failure diagnostics', !diagnostics.some((d) => d.kind === 'chunk-after-finish'), diagnostics)

    const texts = chunks.filter((c) => c.type === 'block-end' && c.block.type === 'text').map((c) => c.block.text)
    check(label + ' produced text', texts.length > 0, texts)
  })
}

// ── the specific facts the fixtures prove ──────────────────────────────────

{
  const frames = readFrames('02-inject-and-tools.jsonl')
  const turns = turnsOf(frames)

  // Turn 1 answered the injected codeword, so native history injection is
  // visible to the model through this mapping path.
  const first = replay(turns[0].frames)
  const answer = first.chunks.filter((c) => c.type === 'block-end' && c.block.type === 'text').map((c) => c.block.text).join('')
  check('turn 1 recalls the injected codeword', answer.includes('BANANA-7741'), answer)

  // Turn 2 used Codex's own MCP servers and a commentary phase.
  const second = replay(turns[1].frames)
  const phases = second.diagnostics.filter((d) => d.kind === 'agent-message').map((d) => d.phase)
  check('turn 2 keeps commentary', phases.includes('commentary'), phases)
  check('turn 2 keeps final_answer', phases.includes('final_answer'), phases)
  const toolNames = second.diagnostics.filter((d) => d.kind === 'codex-tool').map((d) => d.name)
  check('turn 2 mirrors stdio MCP', toolNames.some((n) => n.startsWith('pacer_progress.')), toolNames)
  check('turn 2 mirrors connector MCP', toolNames.some((n) => n.startsWith('codex_apps.')), toolNames)

  // `last` is per-response, so a turn's usage is the sum of its samples. The
  // recorded second turn emitted five distinct samples plus one exact duplicate.
  const usage = second.chunks.find((c) => c.type === 'usage')
  check('turn 2 emitted usage', usage !== undefined)
  if (usage) {
    const expected = 24660 + 26270 + 26945 + 28882 + 28992
    check('turn 2 usage sums distinct samples', usage.usage.totalTokens === expected, {
      got: usage.usage.totalTokens,
      expected,
    })
    check('turn 2 usage is meter-valid', meterAccepts(usage.usage), usage.usage)
  }

  // Reasoning items were empty in every recorded frame, so no reasoning block
  // should appear. Tool activity does appear, as reasoning blocks, because a
  // tool-call block would be executed by the host.
  const reasoningBlocks = second.chunks.filter((c) => c.type === 'block-end' && c.block.type === 'reasoning')
  check('no empty reasoning block', reasoningBlocks.every((c) => c.block.text.startsWith('[codex tool]')), reasoningBlocks)
  check('tool activity is reported', reasoningBlocks.length > 0, reasoningBlocks.length)
  check('no tool-call block reached the host', !second.chunks.some((c) => c.type === 'block-start' && c.blockType === 'tool-call'), second.chunks)
}

// ── synthetic edge cases the captures do not cover ─────────────────────────

{
  // A terminal stop with no content must be an error, not an empty message.
  const mapper = new CodexMapper()
  mapper.notification('turn/started', { turn: { id: 't1' } })
  mapper.notification('turn/completed', { turn: { id: 't1', status: 'completed' } })
  const chunks = mapper.take()
  verifyStream('empty-turn', chunks)
  check('empty turn is EMPTY_RESPONSE', chunks.at(-1).reason.failure?.code === 'EMPTY_RESPONSE', chunks.at(-1))
}

{
  // A failed turn must close open blocks, emit usage, then a terminal error.
  const mapper = new CodexMapper()
  mapper.notification('turn/started', { turn: { id: 't2' } })
  mapper.notification('item/started', { item: { type: 'agentMessage', id: 'm1' } })
  mapper.notification('item/agentMessage/delta', { itemId: 'm1', delta: 'partial' })
  mapper.notification('thread/tokenUsage/updated', {
    tokenUsage: { last: { inputTokens: 100, cachedInputTokens: 0, cacheWriteInputTokens: 0, outputTokens: 10, totalTokens: 110 }, total: {} },
  })
  mapper.notification('turn/completed', {
    turn: { id: 't2', status: 'failed', error: { message: 'boom', codexErrorInfo: 'usageLimitExceeded' } },
  })
  const chunks = mapper.take()
  verifyStream('failed-turn', chunks)
  check('failed turn is QUOTA', chunks.at(-1).reason.failure?.code === 'QUOTA', chunks.at(-1))
  check('failed turn kept the partial text', chunks.some((c) => c.type === 'block-end' && c.block.text === 'partial'), chunks)
  check('failed turn still reported usage', chunks.some((c) => c.type === 'usage'), chunks)
}

{
  // An interrupted turn is an abort, not an error.
  const mapper = new CodexMapper()
  mapper.notification('turn/completed', { turn: { id: 't3', status: 'interrupted' } })
  const chunks = mapper.take()
  verifyStream('interrupted-turn', chunks)
  check('interrupted turn is aborted', chunks.at(-1).reason.kind === 'aborted', chunks.at(-1))
}

{
  // Anything after finish is recorded, never emitted.
  const diagnostics = []
  const mapper = new CodexMapper({ onDiagnostic: (entry) => diagnostics.push(entry) })
  mapper.notification('turn/completed', { turn: { id: 't4', status: 'completed' } })
  mapper.take()
  mapper.notification('item/agentMessage/delta', { itemId: 'late', delta: 'x' })
  check('no chunk after finish', mapper.take().length === 0)
  check('late chunk is diagnosed', diagnostics.some((d) => d.kind === 'late-notification' || d.kind === 'chunk-after-finish'), diagnostics)
}

{
  // Reasoning deltas open and close a block when content does arrive.
  const mapper = new CodexMapper()
  mapper.notification('turn/started', { turn: { id: 't5' } })
  mapper.notification('item/reasoning/summaryTextDelta', { itemId: 'r1', delta: 'thinking ' })
  mapper.notification('item/reasoning/textDelta', { itemId: 'r1', delta: 'harder' })
  mapper.notification('item/completed', { item: { type: 'agentMessage', id: 'm5', text: 'done' } })
  mapper.notification('turn/completed', { turn: { id: 't5', status: 'completed' } })
  const chunks = mapper.take()
  verifyStream('reasoning-turn', chunks)
  const reasoning = chunks.find((c) => c.type === 'block-end' && c.block.type === 'reasoning')
  check('reasoning text accumulates', reasoning?.block.text === 'thinking harder', reasoning)
}

{
  // An agentMessage that completes without a prior `item/started` still appears.
  const mapper = new CodexMapper()
  mapper.notification('turn/started', { turn: { id: 't6' } })
  mapper.notification('item/completed', { item: { type: 'agentMessage', id: 'm6', text: 'recovered', phase: 'final_answer' } })
  mapper.notification('turn/completed', { turn: { id: 't6', status: 'completed' } })
  const chunks = mapper.take()
  verifyStream('recovered-turn', chunks)
  check('recovered text is present', chunks.some((c) => c.type === 'block-end' && c.block.text === 'recovered'), chunks)
}

{
  // mirrorTools:false suppresses tool activity entirely.
  const mapper = new CodexMapper({ mirrorTools: false })
  mapper.notification('turn/started', { turn: { id: 't7' } })
  mapper.notification('item/started', { item: { type: 'mcpToolCall', id: 'e1', server: 's', tool: 't', arguments: {} } })
  mapper.notification('item/completed', { item: { type: 'mcpToolCall', id: 'e1', server: 's', tool: 't', status: 'completed' } })
  mapper.notification('item/completed', { item: { type: 'agentMessage', id: 'm7', text: 'ok' } })
  mapper.notification('turn/completed', { turn: { id: 't7', status: 'completed' } })
  const chunks = mapper.take()
  verifyStream('no-mirror-turn', chunks)
  const reasoning = chunks.filter((c) => c.type === 'block-end' && c.block.type === 'reasoning')
  check('mirroring off emits no tool block', reasoning.length === 0, chunks)
}

{
  // Tool activity is visible but never executable: the host would run a
  // tool-call block against a tool it does not have.
  const mapper = new CodexMapper()
  mapper.notification('turn/started', { turn: { id: 't8' } })
  mapper.notification('item/started', { item: { type: 'mcpToolCall', id: 'e2', server: 'pacer_progress', tool: 'report_progress', arguments: { percent: 10 }, status: 'inProgress', result: null } })
  mapper.notification('item/completed', { item: { type: 'mcpToolCall', id: 'e2', server: 'pacer_progress', tool: 'report_progress', arguments: { percent: 10 }, status: 'completed', result: { content: [] }, durationMs: 3 } })
  mapper.notification('item/completed', { item: { type: 'agentMessage', id: 'm8', text: 'done' } })
  mapper.notification('turn/completed', { turn: { id: 't8', status: 'completed' } })
  const chunks = mapper.take()
  verifyStream('tool-activity-turn', chunks)
  const reasoning = chunks.filter((c) => c.type === 'block-end' && c.block.type === 'reasoning')
  check('tool activity appears as a reasoning block', reasoning.length === 1, chunks)
  check('tool activity names the tool', reasoning[0]?.block.text.includes('pacer_progress.report_progress'), reasoning[0])
  check('tool activity carries arguments', reasoning[0]?.block.text.includes('percent'), reasoning[0])
  check('tool activity reports status', reasoning[0]?.block.text.includes('completed'), reasoning[0])
  check('tool activity reports duration', reasoning[0]?.block.text.includes('3ms'), reasoning[0])
}

{
  // A tool call that starts but never completes must not leave an unclosed
  // block when the turn ends.
  const mapper = new CodexMapper()
  mapper.notification('turn/started', { turn: { id: 't9' } })
  mapper.notification('item/started', { item: { type: 'commandExecution', id: 'c9', command: 'ls', status: 'inProgress' } })
  mapper.notification('turn/completed', { turn: { id: 't9', status: 'completed' } })
  const chunks = mapper.take()
  verifyStream('unfinished-tool-turn', chunks)
}

// ── pure helpers ───────────────────────────────────────────────────────────

{
  check('toTokenUsage splits cached input', (() => {
    const usage = toTokenUsage({ inputTokens: 1000, cachedInputTokens: 400, cacheWriteInputTokens: 0, outputTokens: 50, totalTokens: 1050 })
    return usage.inputTokens === 600 && usage.cacheReadTokens === 400 && usage.totalTokens === 1050
  })())
  check('toTokenUsage rejects a negative remainder', toTokenUsage({ inputTokens: 100, cachedInputTokens: 400, cacheWriteInputTokens: 0, outputTokens: 1 }) === null)
  check('toTokenUsage rejects non-integers', toTokenUsage({ inputTokens: 1.5, outputTokens: 1 }) === null)
  check('sumTokenUsage drops an inconsistent total', (() => {
    const usage = sumTokenUsage([
      { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 15 },
      { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
    ])
    return usage.totalTokens === undefined && usage.inputTokens === 20
  })())
  check('sumTokenUsage keeps reasoning within output', (() => {
    // Per-sample reasoning may each be within its own output; the sum is too.
    const usage = sumTokenUsage([
      { inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 2 },
      { inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 1 },
    ])
    return usage.reasoningTokens === 3 && usage.outputTokens === 4
  })())
  check('sumTokenUsage keeps reasoning within summed output', (() => {
    const usage = sumTokenUsage([
      { inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 2 },
      { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0 },
    ])
    // 2 + 0 = 2 <= 3, so this one stays.
    return usage.reasoningTokens === 2
  })())
  check('sumTokenUsage drops reasoning above summed output', (() => {
    const usage = sumTokenUsage([
      { inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 4 },
      { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 1 },
    ])
    // 4 + 1 = 5 > 3, so reasoningTokens must be dropped.
    return usage.reasoningTokens === undefined && usage.outputTokens === 3
  })())
  check('stableJson is key-order independent', stableJson({ b: 1, a: 2 }) === stableJson({ a: 2, b: 1 }))
  check('stableJson handles undefined', stableJson(undefined) === '{}')
  check('classifyTurnError maps context overflow', classifyTurnError({ message: 'x', codexErrorInfo: 'contextWindowExceeded' }).code === 'CONTEXT_WINDOW_EXCEEDED')
  check('classifyTurnError maps transport with status', (() => {
    const failure = classifyTurnError({ message: 'x', codexErrorInfo: { type: 'httpConnectionFailed', httpStatusCode: 503 } })
    return failure.code === 'TRANSPORT' && failure.status === 503
  })())
  check('classifyTurnError defaults to UNKNOWN', classifyTurnError({ message: 'x' }).code === 'UNKNOWN')
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('mapper: all checks passed')
