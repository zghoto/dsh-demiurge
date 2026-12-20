// DSH message history -> Codex `thread/inject_items` items.
//
// Pure: no IO, no host services. The items are Responses API messages appended
// to the thread's model-visible history, so the model treats them as turns that
// already happened rather than as a document pasted in front of the prompt.
//
// Budget and trimming follow the handoff contract already proven in
// dsh/lib/v2/handoff.mjs; the item shapes follow the recorded probe frames
// (docs/probes/README.md §4).

export const DEFAULT_TOKEN_CAP = 16_000
export const DEFAULT_BYTE_CAP = 64_000
// T3 Code's allowance for the current turn's attachments: an image costs about
// 8k tokens once the provider expands it, any other attachment about 4k.
export const IMAGE_TOKEN_ALLOWANCE = 8_192
export const FILE_TOKEN_ALLOWANCE = 4_096
const BYTES_PER_TOKEN = 4
const PER_ITEM_OVERHEAD = 24
const MAX_OMITTED_IDS = 20

const byteLength = (text) => Buffer.byteLength(String(text ?? ''), 'utf8')

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/** Token allowance for one turn's attachments, priced like T3 Code. */
export function attachmentTokens({ images = 0, files = 0 } = {}) {
  return Math.max(0, images) * IMAGE_TOKEN_ALLOWANCE + Math.max(0, files) * FILE_TOKEN_ALLOWANCE
}

/**
 * Image blocks attached to the newest typed user message. Older images were
 * delivered in earlier turns of the same thread, and a handoff never replays
 * attachments, so only this turn's are worth forwarding.
 */
export function imageBlocksOf(messages) {
  const typed = (message) => message?.source === undefined || message.source?.kind === 'user'
  const last = [...(messages ?? [])].reverse().find((message) => message?.role === 'user' && typed(message))
  const content = last?.content
  if (!Array.isArray(content)) return []
  return content.filter((part) => part?.type === 'image' && part.attachment?.attachmentId)
}

/**
 * Bytes available for history after the model window, what the thread already
 * holds, and a work reserve. Zero means nothing fits; the caller reports the
 * failure instead of silently truncating.
 */
export function handoffBudget(input = {}) {
  const windowTokens = clamp(Number(input.windowTokens ?? 258_400) || 258_400, 1, 10_000_000)
  const usedTokens = Math.max(0, Number(input.usedTokens ?? 0) || 0)
  const currentBytes = Math.max(0, Number(input.currentBytes ?? 0) || 0)
  // Images and files in this turn's own message take window space before history
  // does, so they are subtracted here rather than discovered later.
  const attachedTokens = Math.max(0, Number(input.attachmentTokens ?? 0) || 0)
  const tokenCap = Math.max(0, Number(input.tokenCap ?? DEFAULT_TOKEN_CAP) || DEFAULT_TOKEN_CAP)
  const byteCap = Math.max(0, Number(input.byteCap ?? DEFAULT_BYTE_CAP) || DEFAULT_BYTE_CAP)
  // A native session that reported usage keeps compacting on its own, so it
  // needs room for one turn rather than a quarter of its window. Small windows
  // would otherwise reserve all of themselves for work.
  const measured = usedTokens > 0
  const workReserve = measured ? 0 : Math.min(Math.max(16_000, windowTokens / 4), windowTokens / 2)
  const freeTokens = Math.max(0, windowTokens - usedTokens - workReserve - attachedTokens)
  const freeBytes = freeTokens * BYTES_PER_TOKEN - currentBytes
  return Math.max(0, Math.min(byteCap, tokenCap * BYTES_PER_TOKEN, freeBytes))
}

/**
 * Drop host policy reminders. DSH appends them to user turns as
 * `<system-reminder>` blocks describing this session's own permission state;
 * replayed as history they read as standing instructions and the model then
 * refuses work it is actually allowed to request approval for.
 */
export const stripReminders = (text) =>
  String(text)
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    // An unbalanced block still carries host text; cut from the open tag on.
    .replace(/<system-reminder>[\s\S]*$/, '')

/** Extract the injectable text of one DSH message, or null when it carries none. */
function textOf(message) {
  const content = message?.content
  if (typeof content === 'string') return stripReminders(content)
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (typeof part === 'string') return part
      if (!part || typeof part !== 'object') return ''
      // Only user/assistant prose is injectable. Tool calls, tool results and
      // reasoning belong to a runtime Codex did not run, so replaying them would
      // describe tools the thread never called.
      if (part.type === 'text') return typeof part.text === 'string' ? part.text : ''
      return ''
    })
    .filter(Boolean)
    .map(stripReminders)
    .join('\n')
}

/** Text of one content part or block, including nested content arrays. */
function partText(part) {
  if (typeof part === 'string') return part
  if (!part || typeof part !== 'object') return ''
  if (typeof part.text === 'string') return part.text
  if (Array.isArray(part.content)) return part.content.map(partText).filter(Boolean).join('\n')
  return ''
}

/**
 * Tool activity as history. Codex never ran these calls, but what they did and
 * whether they failed is what the next model asks its questions about, so the
 * calls and their results are replayed as text (never as live tool blocks, which
 * the host would execute again).
 */
function activityOf(message, baseId) {
  const content = message?.content
  if (!Array.isArray(content)) return []
  const items = []
  const push = (text) => {
    if (text.replace(/\s+/g, '') === '') return
    items.push({ id: `${baseId}#tool${items.length}`, role: 'assistant', kind: 'activity', text })
  }
  for (const part of content) {
    if (!part || typeof part !== 'object') continue
    if (part.type === 'tool-call') {
      const name = typeof part.name === 'string' && part.name.length > 0 ? part.name : 'tool'
      let input = ''
      if (part.arguments !== undefined) {
        if (typeof part.arguments === 'string') {
          input = part.arguments
        } else {
          try { input = JSON.stringify(part.arguments) } catch { input = String(part.arguments) }
        }
      }
      push([`Tool: ${name}`, input ? `Input: ${input}` : ''].filter(Boolean).join('\n'))
      continue
    }
    if (part.type === 'tool-result') {
      const body = partText(part)
      if (body.length === 0 && part.isError !== true) continue
      push(`${part.isError === true ? 'Tool failed: ' : 'Tool output: '}${body}`)
    }
  }
  return items
}

function normalize(messages) {
  const items = []
  ;(Array.isArray(messages) ? messages : []).forEach((message, index) => {
    const role = message?.role
    const id = typeof message?.id === 'string' && message.id.length > 0 ? message.id : `msg-${index}`
    if (role === 'user' || role === 'assistant') {
      // A rendered system prompt is host policy, not a turn the user typed.
      if (message?.source?.kind !== 'system-prompt') {
        const text = textOf(message)
        if (text.trim().length > 0) items.push({ id, role, kind: 'turn', text, index })
      }
    }
    // Tool results ride on user-role messages (`source.kind: 'tool'`), so they
    // are collected independently of the prose above.
    items.push(...activityOf(message, id))
  })
  return items
}

/**
 * One Responses API item. `input_text` for user turns, `output_text` for
 * assistant turns, as the recorded probe confirmed.
 */
const itemOf = (role, text) => ({
  type: 'message',
  role,
  content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }],
})

/**
 * The prefix that tells the model these turns are history, not instructions.
 * Without it a replayed user turn reads as a fresh request, and a replayed tool
 * result reads as a tool it may call again.
 */
const historicalPrefix = (role, id, kind) =>
  `[Historical ${role}${kind === 'activity' ? '; tool' : ''}; item=${id}]\n`

/**
 * What the model is told about the handoff. `readTool` names a tool that can
 * return an omitted item. A child agent has no host tool channel, so it is left
 * unset there and the ids are text the model cannot act on beyond knowing
 * something was dropped.
 */
export function coverageText({ total, kept, omittedIds, readTool }) {
  const head = `Context coverage: ${kept}/${total} messages included.`
  if (omittedIds.length === 0) return head
  const shown = omittedIds.slice(0, MAX_OMITTED_IDS)
  const more = omittedIds.length > shown.length ? ' …' : ''
  const recover = readTool
    ? ` Recover an omitted item only when the request needs it, with ${readTool}({itemId:"<omitted item ID>"}).`
    : ''
  return `${head} Omitted ids: ${shown.join(', ')}${more}.${recover}`
}

/**
 * Priority order, matching T3 Code's selection: the newest question, the newest
 * answer, the oldest question, the newest tool outcome, then the remaining
 * conversation newest to oldest, then the remaining activity.
 */
function selectionOrder(items) {
  const order = []
  const seen = new Set()
  const push = (index) => {
    if (index >= 0 && !seen.has(index)) {
      seen.add(index)
      order.push(index)
    }
  }
  const isTurn = (item) => item.kind !== 'activity'
  const lastTurn = (role) => {
    for (let i = items.length - 1; i >= 0; i -= 1) if (items[i].role === role && isTurn(items[i])) return i
    return -1
  }
  const firstTurn = (role) => items.findIndex((item) => item.role === role && isTurn(item))
  push(lastTurn('user'))
  push(lastTurn('assistant'))
  push(firstTurn('user'))
  for (let i = items.length - 1; i >= 0; i -= 1) if (!isTurn(items[i])) { push(i); break }
  for (let i = items.length - 1; i >= 0; i -= 1) if (isTurn(items[i])) push(i)
  for (let i = items.length - 1; i >= 0; i -= 1) push(i)
  return order
}

// Tool output is the bulk of a handoff and the least useful part of it verbatim.
// Keep the head (what the command was and how it started) and the tail (the
// verdict, the error, the last rows), drop the middle, and say how much went.
// Prose turns are never truncated: a shortened instruction is a changed one.
const TOOL_HEAD_CHARS = 500
const TOOL_TAIL_CHARS = 1500
const TOOL_TRUNCATE_OVERHEAD = 200

/** The text actually sent for one item; the archive keeps the original. */
export function renderedText(item) {
  if (item?.kind !== 'activity') return String(item?.text ?? '')
  const text = String(item.text ?? '')
  const limit = TOOL_HEAD_CHARS + TOOL_TAIL_CHARS
  if (text.length <= limit + TOOL_TRUNCATE_OVERHEAD) return text
  const omitted = text.length - limit
  return `${text.slice(0, TOOL_HEAD_CHARS)}\n[truncated ${omitted} chars]\n${text.slice(-TOOL_TAIL_CHARS)}`
}

const renderedCost = (item) => byteLength(historicalPrefix(item.role, item.id, item.kind) + renderedText(item)) + PER_ITEM_OVERHEAD

/**
 * Pick the messages that fit and describe what was left out.
 * @param {object[]} messages DSH request messages
 * @param {number} budgetBytes
 * @param {Set<string>} [delivered] item ids already injected into this thread
 * @param {{readTool?: string|null}} [options] name a tool that can return omitted items
 */
export function selectHistory(messages, budgetBytes, delivered, options = {}) {
  const seen = delivered instanceof Set ? delivered : new Set(delivered ?? [])
  const readTool = options?.readTool ?? null
  const all = normalize(messages)
  const items = all.filter((item) => !seen.has(item.id))
  const total = all.length
  const budget = Math.max(0, Number(budgetBytes ?? 0) || 0)
  const alreadyDelivered = total - items.length

  if (all.length === 0) {
    // No history at all: nothing to inject and nothing to explain.
    return { kept: [], omittedIds: [], omitted: [], coverage: '', strategy: 'full', bytes: 0, budget }
  }

  if (items.length === 0) {
    const coverage = coverageText({ total, kept: alreadyDelivered, omittedIds: [], readTool })
    // Nothing left to deliver is the best case, not a degraded one: `full` when
    // the thread already holds everything, `coverage-only` only when history
    // exists but nothing was ever delivered.
    const strategy = alreadyDelivered > 0 ? 'full' : 'coverage-only'
    return { kept: [], omittedIds: [], omitted: [], coverage, strategy, bytes: byteLength(coverage), budget }
  }

  const reserve = byteLength(coverageText({ total, kept: 0, omittedIds: items.map((m) => m.id), readTool }))
  const room = Math.max(0, budget - reserve)
  const kept = new Set()
  let spent = 0
  for (const position of selectionOrder(items)) {
    const item = items[position]
    const cost = renderedCost(item)
    // A message that does not fit is dropped whole; a partial message would
    // change what the model believes was said.
    if (spent + cost > room) continue
    kept.add(item.id)
    spent += cost
  }
  // Keyed by id, not array position: the ledger above already removed some
  // messages, so a position in `items` is not a position in the input.
  const keptItems = items.filter((m) => kept.has(m.id))
  const omitted = items.filter((m) => !kept.has(m.id))
  const omittedIds = omitted.map((m) => m.id)
  const coverage = coverageText({ total, kept: alreadyDelivered + keptItems.length, omittedIds, readTool })
  const text = keptItems.map((m) => historicalPrefix(m.role, m.id, m.kind) + renderedText(m)).join('')
  const strategy = keptItems.length === 0 ? 'coverage-only' : omittedIds.length ? 'trimmed' : 'full'
  return {
    kept: keptItems,
    omittedIds,
    // The texts are kept so a later `handoff_read` can return them; only their
    // ids reach the model.
    omitted: omitted.map(({ id, role, kind, text: body }) => ({ id, role, kind, text: body })),
    coverage,
    strategy,
    bytes: byteLength(text) + byteLength(coverage),
    budget,
  }
}
/**
 * Build the `items` array for `thread/inject_items`.
 *
 * The coverage note always leads, so a trimmed handoff still tells the model
 * that earlier turns exist. It is a user-role item because the protocol only
 * accepts user and assistant turns.
 *
 * @param {object[]} messages
 * @param {number} budgetBytes
 * @param {Set<string>} [delivered]
 * @param {{readTool?: string|null}} [options]
 * @returns {{items: object[], kept: object[], omittedIds: string[], omitted: object[], coverage: string, strategy: string, bytes: number}}
 */
export function buildInjection(messages, budgetBytes, delivered, options = {}) {
  const picked = selectHistory(messages, budgetBytes, delivered, options)
  const items = []
  if (picked.kept.length > 0) {
    items.push(itemOf('user', picked.coverage))
    for (const message of picked.kept) {
      items.push(itemOf(message.role, historicalPrefix(message.role, message.id, message.kind) + renderedText(message)))
    }
  }
  return {
    items,
    kept: picked.kept,
    omittedIds: picked.omittedIds,
    omitted: picked.omitted,
    coverage: picked.coverage,
    strategy: picked.strategy,
    bytes: picked.bytes,
  }
}

/**
 * Omitted history held for a later `handoff_read`. Bounded on both axes: a long
 * session cannot grow the host heap by switching providers repeatedly.
 */
export class HandoffArchive {
  /** @param {{maxItems?: number, maxChars?: number, maxSessions?: number}} [limits] */
  constructor(limits = {}) {
    this.maxItems = Math.max(1, Number(limits.maxItems ?? 400) || 400)
    this.maxChars = Math.max(1_000, Number(limits.maxChars ?? 32_000) || 32_000)
    this.maxSessions = Math.max(10, Number(limits.maxSessions ?? 200) || 200)
    /** @type {Map<string, Map<string, object>>} */
    this.bySession = new Map()
  }

  /** @param {string} sessionId @param {ReadonlyArray<object>} items */
  remember(sessionId, items) {
    if (!sessionId || !Array.isArray(items) || items.length === 0) return
    let held = this.bySession.get(sessionId)
    if (held) {
      this.bySession.delete(sessionId)
      this.bySession.set(sessionId, held)
    } else {
      held = new Map()
      this.bySession.set(sessionId, held)
      while (this.bySession.size > this.maxSessions) {
        const oldestSession = this.bySession.keys().next()
        if (oldestSession.done) break
        this.bySession.delete(oldestSession.value)
      }
    }
    for (const item of items) {
      if (typeof item?.id !== 'string' || item.id.length === 0) continue
      // Re-inserting moves the id to the end, so eviction stays least-recent-first.
      held.delete(item.id)
      held.set(item.id, {
        id: item.id,
        role: item.role,
        kind: item.kind,
        text: String(item.text ?? '').slice(0, this.maxChars),
      })
    }
    while (held.size > this.maxItems) {
      const oldest = held.keys().next()
      if (oldest.done) break
      held.delete(oldest.value)
    }
  }

  /** @param {string} sessionId @param {string} itemId */
  read(sessionId, itemId) {
    return this.bySession.get(sessionId)?.get(itemId) ?? null
  }

  /** Ids still held, oldest first. @param {string} sessionId */
  ids(sessionId) {
    return [...(this.bySession.get(sessionId)?.keys() ?? [])]
  }

  /** @param {string} sessionId */
  forget(sessionId) {
    this.bySession.delete(sessionId)
  }

  clear() {
    this.bySession.clear()
  }
}

/**
 * The one prompt text for `turn/start`, given what was injected.
 *
 * Injection and the live prompt are mutually exclusive carriers of history:
 * when items were injected, the prompt is the user's message alone; otherwise
 * the coverage note rides along so the model is not left believing the
 * conversation started just now.
 */
export function turnInput(userText, injection) {
  const text = String(userText ?? '')
  if (injection && injection.items.length > 0) return text
  const coverage = injection?.coverage
  if (!coverage) return text
  return `${coverage}\n\n${text}`
}

/**
 * Ids already delivered by an earlier injection, so a retry never repeats them.
 * @param {Iterable<string>} ledger
 * @param {Iterable<string>} itemIds
 */
export const alreadyDelivered = (ledger, itemIds) => {
  const seen = new Set(ledger ?? [])
  return [...(itemIds ?? [])].filter((id) => seen.has(id))
}
