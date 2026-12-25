// Quota-exhaustion paths of the native route. Every case runs against the fake
// app-server, so it costs no Codex quota.
//
//   node scripts/test-quota.mjs
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-app-server.mjs')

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
const loaderSource = `
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`
register('data:text/javascript;base64,' + Buffer.from(loaderSource).toString('base64'), pathToFileURL(here + '/'))

const { CodexNativeAdapter, toFailure } = await import('../lib/codex/adapter.mjs')
const { classifyTurnError } = await import('../lib/codex/mapper.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}
const collect = async (iterable) => {
  const chunks = []
  for await (const chunk of iterable) chunks.push(chunk)
  return chunks
}
const entries = (file) => readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))

const makeAdapter = (dir, script) => {
  const adapter = new CodexNativeAdapter({
    config: { providerId: 'codex-native', threadStorePath: join(dir, 'threads.json'), idleTimeoutMs: 500 },
    ledger: new Ledger(join(dir, 'ledger.jsonl')),
    sessionCwd: () => dir,
  })
  adapter.ensureProcess = async (cwd) => {
    if (adapter.process?.alive) return adapter.process
    const { CodexProcess } = await import('../lib/codex/process.mjs')
    const proc = new CodexProcess({ bin: process.execPath, args: [fakeServer, JSON.stringify(script)], cwd })
    await proc.start()
    adapter.process = proc
    return proc
  }
  return adapter
}

const run = (adapter, sessionId = 'session-quota') => collect(adapter.stream({
  provider: 'codex-native',
  model: 'gpt-6-luna',
  sessionId,
  messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'go' }] }],
}))

// A window at 100% is reported to the host and diagnosed as exhausted.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-quota-'))
  const adapter = makeAdapter(dir, {
    mode: 'quota',
    rateLimits: {
      limitId: 'codex',
      primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1796636847 },
      secondary: { usedPercent: 88, windowDurationMins: 10080, resetsAt: 1796898328 },
      planType: 'plus',
    },
  })
  const chunks = await run(adapter)
  const snapshot = adapter.quotaSnapshot()
  check('an exhausted window reaches the host snapshot', snapshot?.primary?.usedPercent === 100
    && snapshot?.secondary?.usedPercent === 88, snapshot)
  check('the snapshot names its provider', snapshot?.providerId === 'codex-native', snapshot)
  const ledger = entries(join(dir, 'ledger.jsonl'))
  check('the rate limits are audited', ledger.some((entry) => entry.kind === 'rate-limits'
    && entry.primary?.usedPercent === 100), ledger.map((entry) => entry.kind))
  check('exhaustion is diagnosed', ledger.some((entry) => entry.kind === 'quota-exhausted'), ledger.map((entry) => entry.kind))
  check('the turn itself still completes', chunks.find((chunk) => chunk.type === 'finish')?.reason.kind === 'stop')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A turn that fails on the account's usage limit must surface as QUOTA, not as
// a generic transport or request failure.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-quota-fail-'))
  const adapter = makeAdapter(dir, {
    mode: 'quota-fail',
    codexErrorInfo: 'usageLimitExceeded',
    message: 'You have exceeded your usage limit for this window.',
  })
  const chunks = await run(adapter, 'session-quota-fail')
  const finish = chunks.find((chunk) => chunk.type === 'finish')
  check('a usage-limit turn fails as QUOTA', finish?.reason.kind === 'error'
    && finish?.reason.failure?.code === 'QUOTA', finish?.reason)
  check('the failure keeps the provider message', /usage limit/i.test(finish?.reason.failure?.message ?? ''), finish?.reason)
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A malformed window must not poison the snapshot the badge reads.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-quota-bad-'))
  const adapter = makeAdapter(dir, {
    mode: 'quota',
    rateLimits: { limitId: 'codex', primary: { usedPercent: 'nope' }, secondary: null },
  })
  await run(adapter, 'session-quota-bad')
  const snapshot = adapter.quotaSnapshot()
  check('a non-numeric window is dropped', snapshot?.primary === null && snapshot?.secondary === null, snapshot)
  const ledger = entries(join(dir, 'ledger.jsonl'))
  check('a malformed window is not diagnosed as exhausted', !ledger.some((entry) => entry.kind === 'quota-exhausted'),
    ledger.map((entry) => entry.kind))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Pure classification, independent of any process.
{
  check('usageLimitExceeded maps to QUOTA', classifyTurnError({ message: 'x', codexErrorInfo: 'usageLimitExceeded' }).code === 'QUOTA')
  check('sessionBudgetExceeded maps to QUOTA', classifyTurnError({ message: 'x', codexErrorInfo: 'sessionBudgetExceeded' }).code === 'QUOTA')
  check('contextWindowExceeded is not QUOTA', classifyTurnError({ message: 'x', codexErrorInfo: 'contextWindowExceeded' }).code !== 'QUOTA')
  check('an object codexErrorInfo still resolves', classifyTurnError({ message: 'x', codexErrorInfo: { type: 'usageLimitExceeded' } }).code === 'QUOTA')
  check('an unknown info is not guessed as QUOTA', classifyTurnError({ message: 'x', codexErrorInfo: 'somethingNew' }).code === 'UNKNOWN')
  check('a missing message still yields a failure', classifyTurnError({}).message === 'Codex turn failed')
}

{
  check('toFailure reads a quota message', toFailure(new Error('rate limit reached'), 'TRANSPORT').code === 'QUOTA')
  check('toFailure reads a usage limit message', toFailure(new Error('usage limit exceeded'), 'TRANSPORT').code === 'QUOTA')
  check('toFailure leaves an unrelated failure alone', toFailure(new Error('bad request'), 'INVALID_REQUEST').code === 'INVALID_REQUEST')
}

if (failures > 0) process.exitCode = 1
else console.log('quota: ok')
