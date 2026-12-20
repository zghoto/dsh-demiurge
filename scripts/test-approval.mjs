// Approval mapping, session grants, and adapter integration. Uses the fake
// app-server, so it costs no Codex quota.
//
//   node scripts/test-approval.mjs
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-app-server.mjs')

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

const { CodexApprovals, approvalKey, buildApprovalQuestion, replyForChoice, APPROVAL_METHODS } = await import('../lib/codex/approval.mjs')
const { planElicitation } = await import('../lib/codex/elicitation.mjs')
const { ApprovalStore } = await import('../lib/codex/approval-store.mjs')
const { CodexNativeAdapter } = await import('../lib/codex/adapter.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')
const { CodexProcess } = await import('../lib/codex/process.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

const commandParams = {
  threadId: 'thread-1',
  turnId: 'turn-1',
  command: 'echo approval-test',
  cwd: 'C:\\work',
  reason: 'Exercise the approval bridge.',
  availableDecisions: ['accept', 'acceptForSession', 'decline', 'cancel'],
}

// ── persistent session grants ───────────────────────────────────────────────

{
  const dir = mkdtempSync(join(tmpdir(), 'approval-store-'))
  const file = join(dir, 'approvals.json')
  const store = new ApprovalStore(file)
  check('a new session has no grants', !store.isAllowed('s1', 'command:x'))
  store.allow('s1', 'command:x')
  store.allow('s1', 'command:x')
  check('grants are idempotent', store.keys('s1').length === 1)
  check('a new store reads persisted grants', new ApprovalStore(file).isAllowed('s1', 'command:x'))
  check('grants are session-scoped', !new ApprovalStore(file).isAllowed('s2', 'command:x'))
  new ApprovalStore(file).clear('s1')
  check('clear removes the session grants', new ApprovalStore(file).keys('s1').length === 0)
}

// ── pure mapping ────────────────────────────────────────────────────────────

{
  check('all supported methods are listed', APPROVAL_METHODS.includes('item/commandExecution/requestApproval') && APPROVAL_METHODS.includes('item/tool/requestUserInput'))
  const key = approvalKey('item/commandExecution/requestApproval', commandParams)
  check('command grants include the command', typeof key === 'string' && key.includes('echo approval-test'), key)
  check('command grants include cwd', approvalKey('item/commandExecution/requestApproval', { ...commandParams, cwd: 'C:\\other' }) !== key)
  check('file grants need a stable root', approvalKey('item/fileChange/requestApproval', { grantRoot: null }) === null)
  check('file grants use the root', approvalKey('item/fileChange/requestApproval', { grantRoot: 'C:\\work' }) === 'file:C:\\work')

  const question = buildApprovalQuestion('item/commandExecution/requestApproval', commandParams)
  check('approval uses the host approval intent', question?.intent?.kind === 'approval', question)
  check('approval offers a session grant', question?.options?.some((option) => option.label === '本会话内允许'), question)
  check('approval has detail', typeof question?.detail === 'string' && question.detail.includes('echo approval-test'), question)
  check('unsupported decisions do not prompt', buildApprovalQuestion('item/commandExecution/requestApproval', { ...commandParams, availableDecisions: ['decline'] }) === null)

  check('allow once maps to accept', replyForChoice('item/commandExecution/requestApproval', commandParams, '允许一次').decision === 'accept')
  check('allow session maps to acceptForSession', replyForChoice('item/commandExecution/requestApproval', commandParams, '本会话内允许').decision === 'acceptForSession')
  check('deny maps to decline', replyForChoice('item/commandExecution/requestApproval', commandParams, '拒绝').decision === 'decline')
  check('cancel is used when decline is unavailable', replyForChoice('item/commandExecution/requestApproval', { ...commandParams, availableDecisions: ['accept', 'cancel'] }, '拒绝').decision === 'cancel')
  check('permission grants preserve the requested scope', replyForChoice('item/permissions/requestApproval', { permissions: { network: true } }, '允许一次').scope === 'turn')
  check('permission session grants use session scope', replyForChoice('item/permissions/requestApproval', { permissions: { network: true }, availableDecisions: ['accept', 'acceptForSession', 'decline'] }, '本会话内允许').scope === 'session')
}

// ── host ask translation ────────────────────────────────────────────────────

{
  const dir = mkdtempSync(join(tmpdir(), 'approval-handler-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const store = new ApprovalStore(join(dir, 'approvals.json'))
  let asks = 0
  const approvals = new CodexApprovals({
    store,
    ledger,
    ask: async () => {
      asks++
      return { answers: [{ id: 'native-approval', selected: ['本会话内允许'] }] }
    },
  })
  const active = { sessionId: 's1', threadId: 'thread-1', signal: new AbortController().signal }
  const first = await approvals.handle('item/commandExecution/requestApproval', commandParams, {}, active)
  check('host choice reaches Codex', first.decision === 'acceptForSession', first)
  check('the host was asked once', asks === 1, asks)
  const second = await approvals.handle('item/commandExecution/requestApproval', commandParams, {}, active)
  check('a matching session grant skips the host', second.decision === 'acceptForSession' && asks === 1, { second, asks })
  const kinds = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('the grant is audited', kinds.includes('approval') && kinds.includes('approval-auto'), kinds)
}

{
  const dir = mkdtempSync(join(tmpdir(), 'approval-fail-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const approvals = new CodexApprovals({
    store: new ApprovalStore(null),
    ledger,
    ask: async () => { throw new Error('no answerer') },
  })
  const reply = await approvals.handle('item/fileChange/requestApproval', { grantRoot: 'C:\\work', availableDecisions: ['accept', 'decline'] }, {}, { sessionId: 's1', threadId: 't1' })
  check('a missing answerer fails closed', reply.decision === 'decline', reply)
  const kinds = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('a failed ask is audited', kinds.includes('approval-failed'), kinds)
}

{
  const dir = mkdtempSync(join(tmpdir(), 'user-input-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const approvals = new CodexApprovals({
    store: new ApprovalStore(null),
    ledger,
    ask: async (request) => ({
      answers: request.questions.map((question) => ({
        id: question.id,
        selected: question.options?.length ? [question.options[0].label] : [],
        ...question.options?.length ? {} : { custom: 'free text' },
      })),
    }),
  })
  const reply = await approvals.handle('item/tool/requestUserInput', {
    questions: [
      { id: 'q1', question: 'Choose', options: [{ label: 'A' }, { label: 'B' }] },
      { id: 'q2', question: 'Explain' },
    ],
  }, {}, { sessionId: 's1', threadId: 't1' })
  check('selected options map back', reply.answers.q1.answers[0] === 'A', reply)
  check('free text maps back', reply.answers.q2.answers[0] === 'free text', reply)
}

// ── MCP elicitation: schema in, typed content out ───────────────────────────

// Shaped like the MCP 2025-11-25 `ElicitRequestFormParams` schema, with one
// property per supported variant. No real payload has ever been captured, so
// this fixture is the only evidence the mapping has.
const formParams = {
  threadId: 'thread-1',
  turnId: null,
  serverName: 'demo',
  environmentId: null,
  mode: 'form',
  _meta: null,
  message: '请补充部署信息。',
  requestedSchema: {
    type: 'object',
    properties: {
      name: { type: 'string', title: '名称', minLength: 2, description: '服务名。' },
      replicas: { type: 'integer', title: '副本数', minimum: 1, maximum: 8 },
      region: { type: 'string', title: '区域', oneOf: [{ const: 'cn', title: '国内' }, { const: 'us', title: '海外' }] },
      flags: { type: 'array', title: '特性', items: { anyOf: [{ const: 'a', title: '甲' }, { const: 'b', title: '乙' }] } },
      notify: { type: 'boolean', title: '通知' },
    },
    required: ['name', 'replicas'],
  },
}

const formPlan = planElicitation(formParams)
check('one question per property plus a decision', formPlan.questions.length === 6, formPlan.questions.map((q) => q.id))
check('required fields are marked', formPlan.questions[0].header === '必填' && formPlan.questions[4].header === '选填', formPlan.questions.map((q) => q.header))
check('no read-back rule reaches the host', formPlan.questions.every((question) => typeof question.read !== 'function'))
check('an array property is multi-select', formPlan.questions[3].multiSelect === true)
check('the message rides as detail, not a question', formPlan.questions[0].detail.includes('请补充部署信息。'), formPlan.questions[0].detail)

const acceptAll = planElicitation(formParams).resolve({
  answers: [
    { id: 'field:name', selected: [], custom: 'api' },
    { id: 'field:replicas', selected: [], custom: '3' },
    { id: 'field:region', selected: ['国内'] },
    { id: 'field:flags', selected: ['甲', '乙'] },
    { id: 'field:notify', selected: ['否'] },
    { id: 'decision', selected: ['接受'] },
  ],
})
check('a full form is accepted', acceptAll.action === 'accept', acceptAll)
check('a string stays a string', acceptAll.content.name === 'api', acceptAll.content)
check('an integer is typed back', acceptAll.content.replicas === 3, acceptAll.content)
check('a titled option travels as its const', acceptAll.content.region === 'cn', acceptAll.content)
check('a multi-select travels as an array', JSON.stringify(acceptAll.content.flags) === '["a","b"]', acceptAll.content)
check('a boolean is a boolean', acceptAll.content.notify === false, acceptAll.content)

const missingRequired = planElicitation(formParams).resolve({
  answers: [{ id: 'field:name', selected: [], custom: 'api' }, { id: 'decision', selected: ['接受'] }],
})
check('a blank required field declines', missingRequired.action === 'decline' && missingRequired.content === null, missingRequired)

const declined = planElicitation(formParams).resolve({ answers: [{ id: 'decision', selected: ['拒绝'] }] })
check('refusing declines with no content', declined.action === 'decline' && declined.content === null, declined)

const skipped = planElicitation(formParams).resolve({ answers: [] })
check('a skipped decision is never permission', skipped.action === 'decline', skipped)

check('user verification declines without asking', planElicitation({ mode: 'openai/userVerification', title: 't', description: 'd', challenge: 'c' }).questions.length === 0)
check('user verification never accepts', planElicitation({ mode: 'openai/userVerification', title: 't', description: 'd', challenge: 'c' }).resolve({ answers: [{ id: 'x', selected: ['接受'] }] }).action === 'decline')
check('an unknown mode declines', planElicitation({ mode: 'nope' }).kind === 'unsupported')

const urlPlan = planElicitation({ mode: 'url', message: '授权', url: 'https://example.test/a', elicitationId: 'e1' })
check('a url question carries the link', urlPlan.questions[0].detail.includes('https://example.test/a'), urlPlan.questions[0])
check('a declined url declines', urlPlan.resolve({ answers: [{ id: 'url', selected: ['拒绝'] }] }).action === 'decline')
check('an opened url accepts', urlPlan.resolve({ answers: [{ id: 'url', selected: ['打开链接'] }] }).action === 'accept')

{
  const dir = mkdtempSync(join(tmpdir(), 'elicitation-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  let asked = null
  const approvals = new CodexApprovals({
    store: new ApprovalStore(null),
    ledger,
    ask: async (request) => {
      asked = request.questions
      return { answers: [{ id: 'field:name', selected: [], custom: 'api' }, { id: 'field:replicas', selected: [], custom: '3' }, { id: 'decision', selected: ['接受'] }] }
    },
  })
  const reply = await approvals.handle('mcpServer/elicitation/request', formParams, {}, { sessionId: 's1', threadId: 'thread-1', signal: new AbortController().signal })
  check('the handler returns typed content', reply.action === 'accept' && reply.content.replicas === 3, reply)
  check('the handler asks the host', Array.isArray(asked) && asked.length === 6, asked)
  const kinds = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('the elicitation is audited', kinds.includes('elicitation-requested') && kinds.includes('elicitation'), kinds)
  const records = readFileSync(join(dir, 'ledger.jsonl'), 'utf8')
  check('the ledger keeps no answers', !records.includes('"api"'), records)
}

{
  const dir = mkdtempSync(join(tmpdir(), 'elicitation-fail-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const approvals = new CodexApprovals({
    store: new ApprovalStore(null),
    ledger,
    ask: async () => { throw new Error('no answerer') },
  })
  const reply = await approvals.handle('mcpServer/elicitation/request', formParams, {}, { sessionId: 's1', threadId: 'thread-1', signal: new AbortController().signal })
  check('a failed elicitation ask fails closed', reply.action === 'decline' && reply.content === null, reply)
}

// ── adapter integration: a pending approval is not provider silence ──────────

const makeAdapter = (dir, script, ask) => {
  const adapter = new CodexNativeAdapter({
    config: {
      providerId: 'codex-native',
      codexBin: process.execPath,
      threadStorePath: join(dir, 'threads.json'),
      approvalStorePath: join(dir, 'approvals.json'),
      idleTimeoutMs: 120,
    },
    ledger: new Ledger(join(dir, 'ledger.jsonl')),
    sessionCwd: () => dir,
    interaction: { ask },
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
  const dir = mkdtempSync(join(tmpdir(), 'approval-e2e-'))
  let asks = 0
  const adapter = makeAdapter(dir, { mode: 'approval' }, async () => {
    asks++
    await new Promise((resolve) => setTimeout(resolve, 220))
    return { answers: [{ id: 'native-approval', selected: ['允许一次'] }] }
  })
  const startedAt = Date.now()
  const chunks = await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-approval',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'run the approval test' }] }],
  }))
  const elapsed = Date.now() - startedAt
  const finish = chunks.find((chunk) => chunk.type === 'finish')
  check('the approval turn completes', finish?.reason.kind === 'stop', finish?.reason)
  check('the host approval was requested', asks === 1, asks)
  check('a pending approval outlives the idle timeout', elapsed >= 150, elapsed)
  const kinds = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('the approval request was recorded', kinds.includes('approval-requested'), kinds)
  check('the approval was recorded', kinds.includes('approval'), kinds)
  check('the turn ended normally', kinds.includes('turn-end'), kinds)
  await adapter.dispose()
}

{
  // A form elicitation arrives with turnId null and must still reach the host
  // card, then travel back to the server as typed content.
  const dir = mkdtempSync(join(tmpdir(), 'elicitation-e2e-'))
  let asked = null
  const adapter = makeAdapter(dir, { mode: 'elicitation' }, async (request) => {
    asked = request.questions
    return {
      answers: [
        { id: 'field:name', selected: [], custom: 'api' },
        { id: 'field:replicas', selected: [], custom: '3' },
        { id: 'field:notify', selected: ['是'] },
        { id: 'decision', selected: ['接受'] },
      ],
    }
  })
  await collect(adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-elicitation',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'deploy it' }] }],
  }))
  check('a null-turn elicitation reaches the host card', Array.isArray(asked) && asked.length === 4, asked)
  check('the server message rides in the first detail', asked?.[0]?.detail?.includes('配置一下部署参数'), asked?.[0])
  const kinds = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('the elicitation round trip is audited', kinds.includes('elicitation-requested') && kinds.includes('elicitation'), kinds)
  check('the elicitation turn ended normally', kinds.includes('turn-end'), kinds)
  await adapter.dispose()
}

{
  // The same operation in the same session is auto-approved from the persisted
  // grant, so a second host process never asks again.
  const dir = mkdtempSync(join(tmpdir(), 'approval-e2e-'))
  const first = makeAdapter(dir, { mode: 'approval' }, async () => ({
    answers: [{ id: 'native-approval', selected: ['本会话内允许'] }],
  }))
  await collect(first.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-approval',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'run the approval test' }] }],
  }))
  await first.dispose()

  let askedAgain = false
  const second = makeAdapter(dir, { mode: 'approval' }, async () => {
    askedAgain = true
    return { answers: [{ id: 'native-approval', selected: ['拒绝'] }] }
  })
  const chunks = await collect(second.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-approval',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'run the approval test' }] }],
  }))
  await second.dispose()
  check('a persisted grant skips the second ask', !askedAgain, askedAgain)
  check('the auto-approved turn completes', chunks.find((chunk) => chunk.type === 'finish')?.reason.kind === 'stop')
  const kinds = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).kind)
  check('the auto approval is recorded', kinds.includes('approval-auto'), kinds)
}

{
  // Returning the stream while it is suspended on a text chunk must abort a
  // pending approval before cleanup waits for that approval to settle.
  const dir = mkdtempSync(join(tmpdir(), 'approval-return-'))
  let markAsked
  const asked = new Promise((resolve) => { markAsked = resolve })
  let aborted = false
  const adapter = makeAdapter(dir, { mode: 'approval', prefixText: 'working' }, (request) => new Promise((_resolve, reject) => {
    markAsked()
    request.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')) }, { once: true })
  }))
  const iterator = adapter.stream({
    provider: 'codex-native',
    model: 'gpt-6-luna',
    sessionId: 'session-approval-return',
    messages: [{ id: 'u1', role: 'user', content: [{ type: 'text', text: 'run the approval test' }] }],
  })[Symbol.asyncIterator]()
  let sawText = false
  while (!sawText) {
    const next = await iterator.next()
    if (next.done) break
    if (next.value.type === 'text-delta') sawText = true
  }
  await asked
  const returned = await Promise.race([
    iterator.return().then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 500)),
  ])
  check('early stream return aborts pending approval without deadlock', returned && aborted, { returned, aborted })
  await adapter.dispose()
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('approval: all checks passed')
