// Real-Codex approval check. The adapter asks a local stand-in answerer, which
// denies the request, so no file is written. The ledger must show the real
// server request and the host decision.
//
//   node scripts/e2e-approval.mjs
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

const dir = mkdtempSync(join(tmpdir(), 'e2e-approval-'))
const ledgerFile = join(dir, 'ledger.jsonl')
const asked = []
const adapter = new CodexNativeAdapter({
  config: {
    providerId: 'codex-native',
    codexBin: null,
    sandbox: 'read-only',
    approvalPolicy: 'on-request',
    threadStorePath: join(dir, 'threads.json'),
    approvalStorePath: join(dir, 'approvals.json'),
  },
  ledger: new Ledger(ledgerFile),
  sessionCwd: () => dir,
  interaction: {
    ask: async (request) => {
      asked.push(request)
      return { answers: [{ id: 'native-approval', selected: ['拒绝'] }] }
    },
  },
})

const chunks = []
for await (const chunk of adapter.stream({
  provider: 'codex-native',
  model: 'gpt-6-luna',
  sessionId: 'session-e2e-approval',
  messages: [{
    id: 'u1',
    role: 'user',
    content: [{ type: 'text', text: 'Use the shell to create a file named approval-test.txt containing APPROVAL_OK, then reply with the file contents. Do not use any other tool.' }],
  }],
})) chunks.push(chunk)
await adapter.dispose()

const finish = chunks.find((chunk) => chunk.type === 'finish')
check('the turn settles after a denied approval', finish?.reason.kind === 'stop' || finish?.reason.kind === 'aborted', finish?.reason)
check('the host approval card was requested', asked.length === 1, asked.length)
check('the approval used the native intent', asked[0]?.questions?.[0]?.intent?.kind === 'approval', asked[0]?.questions?.[0])
check('the denied write did not happen', !existsSync(join(dir, 'approval-test.txt')))

const ledger = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
const kinds = ledger.map((entry) => entry.kind)
check('the real server request was recorded', kinds.includes('approval-requested'), kinds)
check('the host decision was recorded', kinds.includes('approval'), kinds)
const request = ledger.find((entry) => entry.kind === 'approval-requested')
check('the real command payload was captured', typeof request?.detail === 'string' && request.detail.includes('approval-test.txt'), request)


console.log(JSON.stringify({
  chunks: chunks.length,
  finish: finish?.reason,
  asked: asked.length,
  method: request?.method ?? null,
  detail: request?.detail ?? null,
}, null, 2))

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('e2e-approval: all checks passed')
