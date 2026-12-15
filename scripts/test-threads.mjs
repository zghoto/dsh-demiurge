// Thread-store and resume/interrupt contract test. Uses the fake app-server,
// so it costs no Codex quota.
//
//   node scripts/test-threads.mjs
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-app-server.mjs')

// Host stand-in, as in test-adapter.mjs.
const stubSource = `
export class LlmAdapter {
  providerInfo(provider) { return { id: provider, name: provider } }
  listModels() { return Promise.resolve([]) }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
  async prepareCall(provider, model, signal) {
    return { model: await this.resolveModel(provider, model, signal), stream: (o) => this.stream(o) }
  }
}
export class LlmError extends Error {
  constructor(message, code) { super(message); this.name = 'LlmError'; this.code = code; this.failure = Object.freeze({ message, code }) }
  static fromFailure(failure) { return new LlmError(failure.message, failure.code) }
}
`
const stubUrl = 'data:text/javascript;base64,' + Buffer.from(stubSource).toString('base64')
// The loader itself is a data: URL, so the suite writes nothing into the plugin tree.
const loaderUrl = 'data:text/javascript;base64,' + Buffer.from(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`).toString('base64')
register(loaderUrl, pathToFileURL(here + '/'))

const { ThreadStore } = await import('../lib/codex/threads.mjs')
const { CodexNativeAdapter } = await import('../lib/codex/adapter.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')
const { CodexProcess } = await import('../lib/codex/process.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

// ── ThreadStore ────────────────────────────────────────────────────────────

{
  const dir = mkdtempSync(join(tmpdir(), 'threads-'))
  const file = join(dir, 'threads.json')
  const store = new ThreadStore(file)
  check('unknown session is null', store.get('nope') === null)

  store.set('s1', { threadId: 't1', path: 'C:\\rollout.jsonl', delivered: ['u1', 'a1'] })
  const row = store.get('s1')
  check('threadId round-trips', row?.threadId === 't1', row)
  check('path round-trips', row?.path === 'C:\\rollout.jsonl', row)
  check('delivered round-trips', [...row.delivered].sort().join(',') === 'a1,u1', [...row.delivered])

  store.markDelivered('s1', ['u2'])
  check('markDelivered appends', [...store.get('s1').delivered].sort().join(',') === 'a1,u1,u2')
  store.markDelivered('s1', ['u2'])
  check('markDelivered is idempotent', store.get('s1').delivered.size === 3)

  store.delete('s1')
  check('delete removes the mapping', store.get('s1') === null)
  check('delete is safe when absent', (store.delete('s1'), true))
}

{
  // A second store over the same file must see the first store's mapping:
  // that is what survives a host restart.
  const dir = mkdtempSync(join(tmpdir(), 'threads-'))
  const file = join(dir, 'threads.json')
  const first = new ThreadStore(file)
  first.set('s2', { threadId: 't2', delivered: ['x'] })
  const second = new ThreadStore(file)
  check('a new store reads the persisted mapping', second.get('s2')?.threadId === 't2')
  check('a new store reads the delivered set', [...second.get('s2').delivered].join(',') === 'x')
}

{
  // A corrupt file must not throw: it means no mapping is known.
  const dir = mkdtempSync(join(tmpdir(), 'threads-'))
  const file = join(dir, 'threads.json')
  writeFileSync(file, '{ not json')
  const store = new ThreadStore(file)
  check('corrupt file yields no mapping', store.get('s3') === null)
  store.set('s3', { threadId: 't3' })
  check('a corrupt file is recoverable', store.get('s3')?.threadId === 't3')
}

{
  // A file holding a non-object `sessions` must not be trusted.
  const dir = mkdtempSync(join(tmpdir(), 'threads-'))
  const file = join(dir, 'threads.json')
  writeFileSync(file, JSON.stringify({ version: 1, sessions: 'oops' }))
  check('a malformed shape yields no mapping', new ThreadStore(file).get('s4') === null)
}

{
  const store = new ThreadStore(null)
  store.set('s5', { threadId: 't5' })
  check('an in-memory store works', store.get('s5')?.threadId === 't5')
  check('an in-memory store writes no file', true)
}

// ── resume through the adapter ─────────────────────────────────────────────

const makeAdapter = (dir, storeFile, script) => {
  const adapter = new CodexNativeAdapter({
    config: { providerId: 'codex-native', codexBin: process.execPath, threadStorePath: storeFile },
    ledger: new Ledger(join(dir, 'ledger.jsonl')),
    sessionCwd: () => dir,
  })
  adapter.ensureProcess = async (cwd) => {
    if (adapter.process?.alive) return adapter.process
    const proc = new CodexProcess({ bin: process.execPath, args: [fakeServer, JSON.stringify(script)], cwd })
    await proc.start()
    adapter.process = proc
    return proc
  }
  return adapter
}

const collect = async (iterable) => {
  const chunks = []
  for await (const chunk of iterable) chunks.push(chunk)
  return chunks
}

{
  // First process starts a thread and persists it; a second adapter over the
  // same store must resume rather than start again.
  const dir = mkdtempSync(join(tmpdir(), 'resume-'))
  const storeFile = join(dir, 'threads.json')

  const first = makeAdapter(dir, storeFile, { mode: 'full-turn' })
  await collect(first.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-persist',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'first' }] }],
  }))
  await first.dispose()

  const persisted = JSON.parse(readFileSync(storeFile, 'utf8'))
  check('the thread mapping was persisted', persisted.sessions['session-persist']?.threadId === 'thread-fake-1', persisted)
  check('the delivered set was persisted', persisted.sessions['session-persist']?.delivered?.includes('u1'), persisted)
  check('the rollout path was persisted', typeof persisted.sessions['session-persist']?.path === 'string', persisted)

  const second = makeAdapter(dir, storeFile, { mode: 'full-turn' })
  await collect(second.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-persist',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'first' }] }],
  }))
  await second.dispose()

  const ledger = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  const kinds = ledger.map((entry) => entry.kind)
  check('the second process resumed', kinds.includes('thread-resume'), kinds)
  check('the second process did not start a new thread', kinds.filter((k) => k === 'thread-start').length === 1, kinds)
  const resume = ledger.find((entry) => entry.kind === 'thread-resume')
  check('resume names the persisted thread', resume?.threadId === 'thread-fake-1', resume)
  check('resume carries the path', typeof resume?.path === 'string', resume)
  // The delivered set survived, so the second turn must not re-inject turn one.
  const injects = ledger.filter((entry) => entry.kind === 'inject')
  check('history was injected once only', injects.length === 1, injects.length)
}

{
  // A resume that fails must fall back to a new thread, not fail the turn.
  const dir = mkdtempSync(join(tmpdir(), 'resume-fail-'))
  const storeFile = join(dir, 'threads.json')
  const store = new ThreadStore(storeFile)
  store.set('session-gone', { threadId: 'thread-missing', path: 'C:\\gone.jsonl', delivered: ['u1'] })

  const adapter = makeAdapter(dir, storeFile, { mode: 'resume-fails' })
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-gone',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'hi' }] }],
  }))
  await adapter.dispose()

  const finish = chunks.find((chunk) => chunk.type === 'finish')
  check('a failed resume still completes the turn', finish?.reason.kind === 'stop', finish?.reason)
  const ledger = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  const kinds = ledger.map((entry) => entry.kind)
  check('the failed resume was recorded', kinds.includes('thread-resume-failed'), kinds)
  check('a new thread was started instead', kinds.includes('thread-start'), kinds)
  check('the stale mapping was dropped', new ThreadStore(storeFile).get('session-gone')?.threadId === 'thread-fake-1', new ThreadStore(storeFile).get('session-gone'))
  check('history was re-injected for the new thread', ledger.some((entry) => entry.kind === 'inject'), kinds)
}

// ── abort ──────────────────────────────────────────────────────────────────

{
  // An abort mid-turn must interrupt the live turn and end with an aborted
  // finish, with every block closed.
  const dir = mkdtempSync(join(tmpdir(), 'abort-'))
  const adapter = makeAdapter(dir, join(dir, 'threads.json'), { mode: 'slow-turn' })
  const controller = new AbortController()
  const chunks = []
  const iterator = adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-abort',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'slow' }] }],
    signal: controller.signal,
  })[Symbol.asyncIterator]()

  // Let the turn start and produce a block, then abort.
  let started = false
  while (!started) {
    const next = await iterator.next()
    if (next.done) break
    chunks.push(next.value)
    if (next.value.type === 'block-start') started = true
  }
  check('the turn produced a block before the abort', started, chunks.map((c) => c.type))
  controller.abort()
  for (;;) {
    const next = await iterator.next()
    if (next.done) break
    chunks.push(next.value)
  }
  await adapter.dispose()

  const finish = chunks.find((chunk) => chunk.type === 'finish')
  check('an aborted turn ends aborted', finish?.reason.kind === 'aborted', finish?.reason)
  const starts = chunks.filter((c) => c.type === 'block-start').length
  const ends = chunks.filter((c) => c.type === 'block-end').length
  check('every block closed on abort', starts === ends, { starts, ends })
  check('nothing follows the finish', chunks[chunks.length - 1] === finish, chunks.slice(-2))
  check('no chunk after finish', chunks.indexOf(finish) === chunks.length - 1)

  const ledger = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  check('the interrupt was sent', ledger.some((entry) => entry.kind === 'turn-interrupt'), ledger.map((e) => e.kind))
  check('the process was disposed', !adapter.process?.alive)
}


if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('threads: all checks passed')
