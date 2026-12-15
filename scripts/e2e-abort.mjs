// Abort a real Codex turn from inside the adapter, then confirm the interrupt
// reaches Codex and the turn ends aborted with every block closed.
//
// The headless CLI cannot signal a turn, and SIGINT would kill the host before
// the adapter could react, so this drives the adapter directly.
//
//   node scripts/e2e-abort.mjs
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))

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
// The loader itself is a data: URL, so the script writes nothing into the plugin tree.
const loaderUrl = 'data:text/javascript;base64,' + Buffer.from(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`).toString('base64')
register(loaderUrl, pathToFileURL(here + '/'))

const { CodexNativeAdapter } = await import('../lib/codex/adapter.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

const dir = mkdtempSync(join(tmpdir(), 'e2e-abort-'))
const ledgerFile = join(dir, 'ledger.jsonl')
const adapter = new CodexNativeAdapter({
  config: { providerId: 'codex-native', codexBin: null },
  ledger: new Ledger(ledgerFile),
  sessionCwd: () => dir,
  onDiagnostic: () => {},
})

const controller = new AbortController()
const chunks = []
const iterator = adapter.stream({
  provider: 'codex-native',
  model: 'gpt-6-luna',
  sessionId: 'session-e2e-abort',
  messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'Write a very long 3000-word essay about the history of the steam engine, with many sections. Keep going until told to stop.' }] }],
  signal: controller.signal,
})[Symbol.asyncIterator]()

// Let the turn produce real output, then abort mid-stream.
let firstBlockAt = -1
for (;;) {
  const next = await iterator.next()
  if (next.done) break
  chunks.push(next.value)
  if (next.value.type === 'block-start' && firstBlockAt === -1) {
    firstBlockAt = chunks.length
    // A few more chunks so the abort lands mid-text, not at a boundary.
    setTimeout(() => controller.abort(), 1500)
  }
  if (chunks.length > 400) { controller.abort() }
}

await adapter.dispose()

const finish = chunks.find((chunk) => chunk.type === 'finish')
check('the turn ended', finish !== undefined)
check('the turn ended aborted', finish?.reason.kind === 'aborted', finish?.reason)
check('output was produced before the abort', firstBlockAt > 0, firstBlockAt)

const starts = chunks.filter((c) => c.type === 'block-start').length
const ends = chunks.filter((c) => c.type === 'block-end').length
check('every block closed', starts === ends, { starts, ends })
check('nothing follows the finish', chunks.indexOf(finish) === chunks.length - 1, chunks.slice(-2).map((c) => c.type))
check('no chunk after finish', chunks[chunks.length - 1] === finish)

const ledger = existsSync(ledgerFile)
  ? readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  : []
const kinds = ledger.map((entry) => entry.kind)
check('the interrupt was sent', kinds.includes('turn-interrupt'), kinds)
const interrupt = ledger.find((entry) => entry.kind === 'turn-interrupt')
check('the interrupt names the live turn', typeof interrupt?.turnId === 'string' && interrupt.turnId.length > 0, interrupt)
check('the turn-end was recorded', kinds.includes('turn-end'), kinds)


console.log(JSON.stringify({
  chunks: chunks.length,
  blocks: { starts, ends },
  finish: finish?.reason,
  interrupt: interrupt ?? null,
  textBytes: chunks.filter((c) => c.type === 'text-delta').reduce((n, c) => n + c.text.length, 0),
}, null, 2))

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('e2e-abort: all checks passed')
