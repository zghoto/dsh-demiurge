// Adapter integration test: drives a full turn against the fake app-server.
//
//   node scripts/test-adapter.mjs
//
// The real `@deepseek-ai/dsh-llm` is resolved by the host at runtime, so this
// test injects a stand-in module with the same surface. That keeps the test
// runnable outside DSH and costs no Codex quota.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))

// ── host stand-in ──────────────────────────────────────────────────────────
// `LlmAdapter` is an abstract class whose only abstract member is `stream`;
// `LlmError` is a HarnessError carrying a `failure`. Both are reproduced closely
// enough that a mistake in the adapter's use of them fails here.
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

// Resolve `@deepseek-ai/dsh-llm` to the stand-in for this process only. The
// loader is a data: URL, so the suite writes nothing into the plugin tree.
const loaderSource = `
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`
const loaderUrl = 'data:text/javascript;base64,' + Buffer.from(loaderSource).toString('base64')
register(loaderUrl, pathToFileURL(here + '/'))

const { CodexNativeAdapter, lastUserText, hasUserTurn, toFailure } = await import('../lib/codex/adapter.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

const fakeServer = join(here, 'fake-app-server.mjs')

/** Start the fake server and return an adapter wired to it. */
const makeAdapter = async (script, config = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-test-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const adapter = new CodexNativeAdapter({
    config: { providerId: 'codex-native', codexBin: process.execPath, ...config },
    ledger: new Ledger(ledgerFile),
    sessionCwd: () => dir,
  })
  // The fake server is a script, not the real CLI, so the argv is replaced.
  adapter.config.codexBin = process.execPath
  const originalEnsure = adapter.ensureProcess.bind(adapter)
  // Mirrors the real adapter: concurrent calls share one child, as they do in
  // production, so two fake servers never answer one session's two turns.
  adapter.ensureProcess = async (cwd) => {
    if (adapter.process?.alive) return adapter.process
    adapter.starting ??= (async () => {
      const { CodexProcess } = await import('../lib/codex/process.mjs')
      const proc = new CodexProcess({
        bin: process.execPath,
        args: [fakeServer, JSON.stringify(script)],
        cwd,
      })
      const result = await proc.start()
      adapter.process = proc
      adapter.codexHome = result?.codexHome ?? null
      return proc
    })()
    try {
      return await adapter.starting
    } finally {
      adapter.starting = null
    }
  }
  void originalEnsure
  return { adapter, ledgerFile, dir }
}

const collect = async (iterable) => {
  const chunks = []
  for await (const chunk of iterable) chunks.push(chunk)
  return chunks
}

const verify = (label, chunks) => {
  const starts = new Map()
  const ends = new Set()
  let finishAt = -1
  let usageAt = -1
  chunks.forEach((chunk, position) => {
    if (chunk.type === 'block-start') {
      check(label + ' index in order', chunk.index === starts.size, chunk)
      starts.set(chunk.index, chunk.blockType)
    } else if (chunk.type === 'block-end') {
      check(label + ' paired', starts.has(chunk.index) && !ends.has(chunk.index), chunk)
      ends.add(chunk.index)
    } else if (chunk.type === 'usage') {
      usageAt = position
    } else if (chunk.type === 'finish') {
      check(label + ' one finish', finishAt === -1, chunk)
      finishAt = position
    }
  })
  check(label + ' every block closed', starts.size === ends.size, { starts: starts.size, ends: ends.size })
  check(label + ' has finish', finishAt !== -1)
  check(label + ' nothing after finish', chunks.length === finishAt + 1, { length: chunks.length, finishAt })
  if (usageAt !== -1) check(label + ' usage before finish', usageAt < finishAt)
  return chunks[finishAt]
}

// ── catalog ────────────────────────────────────────────────────────────────

{
  const { adapter } = await makeAdapter({ mode: 'echo' })
  const info = adapter.providerInfo('codex-native')
  check('providerInfo id equals the route', info.id === 'codex-native', info)
  check('providerInfo name is non-empty', info.name.length > 0, info)

  const models = await adapter.listModels('codex-native')
  check('listModels uses the app-server catalog', models.length === 2 && models[0].id === 'gpt-6-luna', models)
  check('catalog display names are preserved', models[0].name === 'GPT-6 Luna', models)
  check('catalog input modalities are preserved', models[0].inputModalities.includes('image'), models)
  check('every model names its provider', models.every((m) => m.provider === 'codex-native'), models)
  check('model ids are unique', new Set(models.map((m) => m.id)).size === models.length, models)
  check('model names are non-empty', models.every((m) => m.name.length > 0), models)
  check('catalog-only inspection closes its process', adapter.process === null, adapter.process)

  const resolved = await adapter.resolveModel('codex-native', models[0].id)
  check('resolveModel id matches', resolved.id === models[0].id, resolved)
  check('resolveModel has a positive context window', resolved.context?.contextWindow > 0, resolved.context)
  check('resolveModel declares efforts', resolved.reasoning?.efforts.length > 0, resolved.reasoning)
  check('resolveModel uses catalog effort metadata', resolved.reasoning.efforts.some((effort) => effort.id === 'low')
    && resolved.reasoning.defaultEffort === 'low', resolved.reasoning)
  check('defaultEffort is one of the efforts', resolved.reasoning.efforts.some((e) => e.id === resolved.reasoning.defaultEffort))

  const prepared = await adapter.prepareCall('codex-native', models[0].id)
  check('prepareCall returns a model and a stream', typeof prepared.stream === 'function' && prepared.model.id === models[0].id)
  await adapter.dispose()
}

{
  const { adapter } = await makeAdapter({ mode: 'echo' }, { models: [{ id: 'custom-1', name: 'Custom One' }] })
  const models = await adapter.listModels('codex-native')
  check('configured models cannot replace the official catalog', models.length === 2 && models[0].id === 'gpt-6-luna', models)
  await adapter.dispose()
}

{
  const { adapter } = await makeAdapter({ mode: 'model-list-error' })
  let failure = null
  try { await adapter.listModels('codex-native') } catch (error) { failure = error }
  check('a failed model/list is explicit', failure?.code === 'INVALID_CONFIG', failure?.message)
  await adapter.dispose()
}

// ── abort before start ─────────────────────────────────────────────────────

{
  const { adapter } = await makeAdapter({ mode: 'echo' })
  const controller = new AbortController()
  controller.abort()
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
    signal: controller.signal,
  }))
  const finish = verify('aborted-before-start', chunks)
  check('aborted before start is aborted', finish?.reason.kind === 'aborted', finish?.reason)
  check('aborted before start spawned nothing', adapter.process === null)
  await adapter.dispose()
}

// ── a failing turn ─────────────────────────────────────────────────────────

{
  const { adapter } = await makeAdapter({ mode: 'error' })
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
  }))
  const finish = verify('turn-start-error', chunks)
  check('turn/start failure is an error finish', finish?.reason.kind === 'error', finish?.reason)
  check('turn/start failure carries a code', typeof finish?.reason.failure?.code === 'string', finish?.reason)
  check('a failed call releases its process automatically', adapter.process === null && adapter.activeCalls === 0)
  await adapter.dispose()
}

{
  // A process that dies during the turn must fail, not hang.
  const { adapter } = await makeAdapter({ mode: 'die-on-turn' })
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
  }))
  const finish = verify('process-died', chunks)
  check('dead process fails the turn', finish?.reason.kind === 'error', finish?.reason)
  check('dead process is a transport failure', finish?.reason.failure?.code === 'TRANSPORT', finish?.reason.failure)
  await adapter.dispose()
}

// ── structured output ───────────────────────────────────────────────────────

{
  const outputSchema = {
    type: 'object',
    properties: { a: { type: 'string' } },
    required: ['a'],
    additionalProperties: false,
  }
  const { adapter, ledgerFile } = await makeAdapter({ mode: 'output-schema', expected: outputSchema })
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'output-schema',
    outputSchema,
    messages: [{ id: 'schema-u1', role: 'user', content: 'return structured output' }],
  }))
  const finish = verify('output-schema', chunks)
  const text = chunks.filter((c) => c.type === 'block-end' && c.block.type === 'text').map((c) => c.block.text).join('')
  check('outputSchema reaches turn/start unchanged', finish?.reason.kind === 'stop' && text === '{"a":"ok"}', { finish, text })
  const turn = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
    .find((entry) => entry.kind === 'turn-start')
  check('the requested schema is audited', JSON.stringify(turn?.outputSchema) === JSON.stringify(outputSchema), turn?.outputSchema)
  await adapter.dispose()
}

// ── process release ────────────────────────────────────────────────────────

{
  const { adapter, dir } = await makeAdapter({ mode: 'concurrent-turns' })
  const proc = await adapter.ensureProcess(dir)
  const options = (sessionId) => ({
    provider: 'codex-native', model: 'gpt-6-luna', sessionId,
    messages: [{ id: `u-${sessionId}`, role: 'user', content: 'hello' }],
  })
  const first = collect(adapter.stream(options('first')))
  const second = collect(adapter.stream(options('second')))
  const a = await first
  check('finishing one session does not kill another', proc.alive && adapter.activeCalls === 1)
  const b = await second
  check('the last session stops the shared process', !proc.alive && adapter.process === null)
  for (const [label, chunks, threadId] of [['first', a, 'thread-fake-1'], ['second', b, 'thread-fake-2']]) {
    const finish = verify(`concurrent-${label}`, chunks)
    const text = chunks.filter((c) => c.type === 'block-end' && c.block.type === 'text').map((c) => c.block.text).join('')
    check(`${label} completes without crossed frames`, finish?.reason.kind === 'stop' && text === `answer ${threadId}`, { finish, text })
  }
  check('all notification subscriptions were removed', proc.wire.notificationHandlers.size === 0)
  await adapter.dispose()
}

{
  // The host fires its own requests on the same route while a turn runs; they
  // must not share the conversation thread, or one call streams the other's
  // answer.
  const { adapter } = await makeAdapter({ mode: 'concurrent-turns' })
  const chat = {
    provider: 'codex-native', model: 'gpt-6-luna', sessionId: 'shared',
    messages: [{ id: 'u-chat', role: 'user', source: { kind: 'user' }, content: 'write the file' }],
  }
  const side = {
    ...chat,
    messages: [{ id: 'u-title', role: 'user', source: { kind: 'session-title' }, content: 'Update the session title' }],
  }
  const [a, b] = await Promise.all([collect(adapter.stream(chat)), collect(adapter.stream(side))])
  const text = (chunks) => chunks.filter((c) => c.type === 'block-end' && c.block.type === 'text').map((c) => c.block.text).join('')
  check('a host side call keeps its own thread', text(a) === 'answer thread-fake-1' && text(b) === 'answer thread-fake-2', { chat: text(a), side: text(b) })
  await adapter.dispose()
}

{
  const { adapter, ledgerFile } = await makeAdapter({ mode: 'full-turn' })
  const options = {
    provider: 'codex-native', model: 'gpt-6-luna', sessionId: 'resume-after-exit',
    messages: [{ id: 'resume-u1', role: 'user', content: 'remember' }],
  }
  await collect(adapter.stream(options))
  const quota = adapter.quotaSnapshot()
  check('rate limit windows are normalized for the badge', quota?.primary?.usedPercent === 42
    && quota?.primary?.windowDurationMins === 300
    && typeof quota?.primary?.resetsAt === 'string'
    && quota?.secondary?.usedPercent === 61, quota)

  // A Host that has not run a turn yet has no snapshot at all, and the badge
  // would stay absent. The on-demand read fills it without a turn.
  {
    const cold = await makeAdapter({ mode: 'full-turn' })
    check('a cold adapter has no quota snapshot', cold.adapter.quotaSnapshot() === null)
    const read = await cold.adapter.refreshRateLimits()
    check('refreshRateLimits reads the account window on demand',
      read?.primary?.usedPercent === 55 && read?.secondary?.usedPercent === 61, read)
    check('the on-demand read is recorded once', readFileSync(cold.ledgerFile, 'utf8')
      .split('\n').filter(Boolean).map((line) => JSON.parse(line))
      .some((entry) => entry.kind === 'rate-limits' && entry.primary?.usedPercent === 55))
    const cached = await cold.adapter.refreshRateLimits()
    check('a second read reuses the cached answer', cached === read)
    await cold.adapter.dispose()
  }
  await collect(adapter.stream(options))
  const kinds = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('the next call resumes after automatic exit', kinds.filter((k) => k === 'thread-start').length === 1 && kinds.includes('thread-resume'), kinds)
  check('each completed call records process cleanup', kinds.filter((k) => k === 'process-stop').length === 2, kinds)
  await adapter.dispose()
}

{
  const { adapter, ledgerFile } = await makeAdapter({ mode: 'resume-path-gated' })
  const options = {
    provider: 'codex-native', model: 'gpt-6-luna', sessionId: 'resume-path-gated',
    messages: [{ id: 'gated-u1', role: 'user', content: 'remember' }],
  }
  await collect(adapter.stream(options))
  await collect(adapter.stream(options))
  const kinds = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('a gated resume path retries by thread id', kinds.includes('thread-resume') && kinds.filter((k) => k === 'thread-start').length === 1, kinds)
  await adapter.dispose()
}

{
  for (const abort of [true, false]) {
    const { adapter } = await makeAdapter({ mode: 'slow-turn' })
    const controller = new AbortController()
    const iterator = adapter.stream({
      provider: 'codex-native', model: 'gpt-6-luna', sessionId: 'stop-early',
      messages: [{ id: 'stop-u1', role: 'user', content: 'hello' }], signal: controller.signal,
    })[Symbol.asyncIterator]()
    const started = await iterator.next()
    check('a slow call opens a block', started.value?.type === 'block-start', started)
    const proc = adapter.process
    if (abort) {
      controller.abort()
      const chunks = await collect({ [Symbol.asyncIterator]: () => iterator })
      check('cancelled calls end aborted', chunks.some((c) => c.type === 'finish' && c.reason.kind === 'aborted'), chunks)
    } else {
      await iterator.return()
    }
    check('cancelled or abandoned calls release the process', adapter.process === null && !proc.alive)
    check('cancelled or abandoned calls release subscriptions', proc.wire.notificationHandlers.size === 0)
    await adapter.dispose()
  }
}

// ── helpers ────────────────────────────────────────────────────────────────

{
  check('lastUserText takes the last user turn', lastUserText([
    { role: 'user', content: [{ type: 'text', text: 'first' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'answer' }] },
    { role: 'user', content: [{ type: 'text', text: 'second' }] },
  ]) === 'second')
  check('lastUserText skips non-text parts', lastUserText([
    { role: 'user', content: [{ type: 'image', attachment: {} }, { type: 'text', text: 'caption' }] },
  ]) === 'caption')
  check('lastUserText accepts string content', lastUserText([{ role: 'user', content: 'plain' }]) === 'plain')
  check('lastUserText handles no user turn', lastUserText([{ role: 'assistant', content: 'x' }]) === '')
  check('lastUserText handles an empty list', lastUserText([]) === '')
  // The host appends its own user-role notices after the typed message.
  check('lastUserText prefers the typed turn over host notices', lastUserText([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'write the file' }] },
    { role: 'user', source: { kind: 'time-context' }, content: [{ type: 'text', text: '<system-reminder>\nTime sampled' }] },
    { role: 'user', source: { kind: 'model-selection' }, content: [{ type: 'text', text: '[model changed: a -> b]' }] },
  ]) === 'write the file')
  check('lastUserText falls back to a host-only prompt', lastUserText([
    { role: 'user', source: { kind: 'session-title' }, content: [{ type: 'text', text: 'Update the session title' }] },
  ]) === 'Update the session title')
  check('hasUserTurn sees a typed turn', hasUserTurn([{ role: 'user', source: { kind: 'user' }, content: 'hi' }]))
  check('hasUserTurn rejects host-only prompts', !hasUserTurn([
    { role: 'user', source: { kind: 'session-title' }, content: 'Update the session title' },
  ]))
  // A typed turn may carry a host reminder alongside it; only the typed text
  // may reach `turn/start`.
  check('lastUserText strips a reminder from the typed turn', lastUserText([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '<system-reminder>Current DSH file policy: danger-full-access</system-reminder>write the file' }] },
  ]) === 'write the file', lastUserText([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '<system-reminder>Current DSH file policy: danger-full-access</system-reminder>write the file' }] },
  ]))
  check('lastUserText strips a reminder from string content', lastUserText([
    { role: 'user', source: { kind: 'user' }, content: '<system-reminder>policy</system-reminder>typed' },
  ]) === 'typed')
  check('a reminder-only prompt leaves no live text', lastUserText([
    { role: 'user', source: { kind: 'user' }, content: '<system-reminder>policy</system-reminder>' },
  ]) === '')
}

{
  // An LlmError already carries a host-shaped failure; it must pass through
  // unchanged rather than being reclassified by message wording.
  const { LlmError } = await import('@deepseek-ai/dsh-llm')
  check('toFailure passes an LlmError failure through', toFailure(new LlmError('x', 'QUOTA'), 'UNKNOWN').code === 'QUOTA')
  check('toFailure keeps the LlmError message', toFailure(new LlmError('specific text', 'QUOTA'), 'UNKNOWN').message === 'specific text')
  check('toFailure classifies a dead transport', toFailure(new Error('codex app-server closed its output stream'), 'UNKNOWN').code === 'TRANSPORT')
  check('toFailure classifies a timeout', toFailure(new Error('codex app-server did not answer turn/start within 1ms'), 'UNKNOWN').code === 'TRANSPORT')
  check('toFailure classifies quota wording', toFailure(new Error('usage limit reached'), 'UNKNOWN').code === 'QUOTA')
  check('toFailure falls back', toFailure(new Error('something else'), 'INVALID_REQUEST').code === 'INVALID_REQUEST')
}

// ── ledger ─────────────────────────────────────────────────────────────────

{
  // `turn-error` fails only turn/start, so the adapter reaches the point where
  // it records the turn and then reports the failure.
  const { adapter, ledgerFile } = await makeAdapter({ mode: 'turn-error' })
  await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
  }))
  await adapter.dispose()
  check('ledger file exists', existsSync(ledgerFile), ledgerFile)
  if (existsSync(ledgerFile)) {
    const lines = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean)
    const kinds = lines.map((line) => JSON.parse(line).kind)
    check('ledger lines are JSON', lines.every((line) => { try { JSON.parse(line); return true } catch { return false } }), lines.length)
    check('ledger recorded the thread', kinds.includes('thread-start'), kinds)
    check('ledger entries are timestamped', lines.every((line) => typeof JSON.parse(line).at === 'string'))
  }
}

{
  // A full turn: thread/start succeeds, turn/start succeeds, notifications
  // stream, and the adapter emits a well-formed chunk sequence.
  const { adapter, ledgerFile } = await makeAdapter({ mode: 'full-turn' })
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    messages: [
      { id: 'u1', role: 'user', content: [{ type: 'text', text: 'earlier question' }] },
      { id: 'a1', role: 'assistant', content: [{ type: 'text', text: 'earlier answer' }] },
      { id: 'u2', role: 'user', content: [{ type: 'text', text: 'what now?' }] },
    ],
  }))
  const finish = verify('full-turn', chunks)
  check('full turn stops normally', finish?.reason.kind === 'stop', finish?.reason)
  const text = chunks.filter((c) => c.type === 'block-end' && c.block.type === 'text').map((c) => c.block.text).join('')
  check('full turn streams the answer', text.includes('hello from codex'), text)
  check('full turn reports usage', chunks.some((c) => c.type === 'usage'), chunks.map((c) => c.type))
  check('a completed call releases its process automatically', adapter.process === null && adapter.activeCalls === 0)
  check('closed processes leave no in-memory thread handles', adapter.threads.size === 0)
  await adapter.dispose()
  if (existsSync(ledgerFile)) {
    const kinds = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).kind)
    check('ledger recorded the injection', kinds.includes('inject'), kinds)
    check('ledger recorded the turn start', kinds.includes('turn-start'), kinds)
    check('ledger recorded the turn end', kinds.includes('turn-end'), kinds)
  }
}

{
  // The ledger writes through appendFileSync; a disabled one must never throw.
  const ledger = new Ledger(null)
  ledger.record({ kind: 'noop' })
  check('null ledger is inert', true)
}

// ── attachments ──────────────────────────────────────────────────────────────
{
  const png = Buffer.from('89504e470d0a1a0a', 'hex')
  const store = { readImage: async (ref) => ({ data: new Uint8Array(png), ref }) }
  const { adapter, ledgerFile } = await makeAdapter({ mode: 'full-turn' }, { attachments: () => store })
  // `makeAdapter` keeps extras on config; the real wiring passes the store as a
  // constructor option, so set the same seam here.
  adapter.attachments = () => store
  adapter.catalogModels.set('model-img', { id: 'model-img', model: 'model-img', inputModalities: ['text', 'image'] })
  adapter.catalogModels.set('model-text', { id: 'model-text', model: 'model-text', inputModalities: ['text'] })
  const entries = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const turn = (sessionId, model) => ({
    provider: 'codex-native',
    model,
    sessionId,
    messages: [{
      id: 'u1',
      role: 'user',
      source: { kind: 'user' },
      content: [
        { type: 'text', text: 'what is in this image' },
        { type: 'image', attachment: { attachmentId: 'att-1', mediaType: 'image/png', bytes: png.length, width: 1, height: 1 } },
      ],
    }],
  })

  const withImage = await collect(adapter.stream(turn('session-image', 'model-img')))
  check('a forwarded image does not fail the turn',
    withImage.some((chunk) => chunk.type === 'finish' && chunk.reason.kind === 'stop'),
    withImage.filter((chunk) => chunk.type === 'finish'))
  check('the forwarded image is recorded', entries().some((entry) => entry.kind === 'image-forwarded' && entry.count === 1))

  await collect(adapter.stream(turn('session-image-text', 'model-text')))
  check('a text-only model drops the image instead of failing',
    entries().some((entry) => entry.kind === 'images-not-forwarded' && entry.reason === 'model-without-image-input'))
  check('no image is forwarded twice', entries().filter((entry) => entry.kind === 'image-forwarded').length === 1)
  await adapter.dispose()
}

// Orchestration-delivered `agent-message` turns must run on the real conversation thread (not side).
{
  const delegated = [
    { role: 'user', source: { kind: 'agent-message', form: 'delegate', summary: 'task' }, content: [{ type: 'text', text: '协调 3 个助手' }] },
  ]
  check('agent-message counts as a real user turn on Codex', hasUserTurn(delegated) === true)
  check('agent-message text is extracted as turn input on Codex', lastUserText(delegated) === '协调 3 个助手')
  check('time-context notice stays excluded as a side request', hasUserTurn([
    { role: 'user', source: { kind: 'time-context' }, content: [{ type: 'text', text: 'Time sampled' }] },
  ]) === false)
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('adapter: all checks passed')
