// ACP adapter integration test against a fake SDK and fake child process.
//
//   node scripts/test-acp.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-acp-server.mjs')
const { createFakeAcpSdk } = await import('./fake-acp-sdk.mjs')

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
    super(message); this.name = 'LlmError'; this.code = code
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
const schemaStubUrl = 'data:text/javascript;base64,' + Buffer.from(`
const schema = new Proxy(function () {}, {
  get(_target, key) { if (key === 'toJSON') return () => ({}); return schema },
  apply() { return schema },
})
const z = new Proxy({}, { get() { return () => schema } })
export default z
`).toString('base64')
const acpStubUrl = 'data:text/javascript;base64,' + Buffer.from('export {}').toString('base64')
register('data:text/javascript;base64,' + Buffer.from(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  if (specifier === '@deepseek-ai/schemastery') return { url: ${JSON.stringify(schemaStubUrl)}, shortCircuit: true }
  if (specifier === '@agentclientprotocol/sdk') return { url: ${JSON.stringify(acpStubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`).toString('base64'), pathToFileURL(here + '/'))

const { AcpAdapter, creditBadgeOf, describeToolCall, permissionLevelOf } = await import('../lib/acp/adapter.mjs')

// Qoder puts the price multiplier in the model description; it must become a
// badge, and a description without one must not invent a badge.
assert.equal(creditBadgeOf('Reasoning · Vision · New · 0.30x Credit'), '0.30x')
assert.equal(creditBadgeOf('Reasoning · Vision · 0.00x Credit'), '0.00x')
assert.equal(creditBadgeOf('0.5x credit'), '0.50x')
assert.equal(creditBadgeOf('plain model'), null)
assert.equal(creditBadgeOf(undefined), null)
const { AcpMapper } = await import('../lib/acp/mapper.mjs')
const { apply } = await import('../lib/index.js')
const { Ledger } = await import('../lib/codex/ledger.mjs')

const collect = async (iterable) => {
  const chunks = []
  for await (const chunk of iterable) chunks.push(chunk)
  return chunks
}
const textOf = (chunks) => chunks
  .filter((chunk) => chunk.type === 'block-end' && chunk.block?.type === 'text')
  .map((chunk) => chunk.block.text)
  .join('')
const reasoningOf = (chunks) => chunks
  .filter((chunk) => chunk.type === 'block-end' && chunk.block?.type === 'reasoning')
  .map((chunk) => chunk.block.text)
  .join('\n')
const readLog = (file) => readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))

const makeHandle = (env = {}) => {
  const child = spawn(process.execPath, [fakeServer], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  child.stderr.on('data', () => {})
  let exited = false
  const done = new Promise((resolve) => child.on('exit', (code) => { exited = true; resolve(code) }))
  return {
    stdin: child.stdin,
    stdout: child.stdout,
    done,
    waitForExit: () => done,
    terminate: () => child.kill(),
    get exited() { return exited },
  }
}

const makeAdapter = (dir, options = {}) => {
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const agent = {
    id: 'acp-one',
    name: 'ACP One',
    command: process.execPath,
    args: [fakeServer],
    env: options.env ?? {},
    models: [{ id: 'model-a', name: 'Model A', reasoningEfforts: ['low', 'high'] }],
  }
  const handles = []
  const adapter = new AcpAdapter({
    sdk: createFakeAcpSdk(),
    ledger,
    sessionCwd: () => dir,
    spawn: () => {
      const handle = makeHandle(agent.env)
      handles.push(handle)
      return handle
    },
    idleShutdownMs: 0,
    settleGraceMs: 0,
    deferredQuietMs: 120,
    deferredPollMs: 30,
    ...options.adapter,
  })
  adapter.updateAgents([agent])
  return { adapter, agent, ledger, handles }
}

const messages = (...texts) => texts.map((text, index) => ({
  id: `m${index}`,
  role: index % 2 === 0 ? 'user' : 'assistant',
  content: [{ type: 'text', text }],
}))

// An agent that resumes its answer after a tool call without the blank line the
// previous segment needed would otherwise run both paragraphs together, because
// one text block spans the whole turn.
{
  const say = (mapper, text) => mapper.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } })
  const tool = (mapper) => mapper.update({ sessionUpdate: 'tool_call', toolCallId: 't1', title: 'read', status: 'completed' })
  const run = (...steps) => {
    const mapper = new AcpMapper()
    const chunks = steps.flatMap((step) => step(mapper))
    chunks.push(...mapper.finish('end_turn'))
    const text = textOf(chunks)
    assert.equal(chunks.filter((chunk) => chunk.type === 'text-delta').map((chunk) => chunk.text).join(''), text,
      'the deltas carry exactly the text the block ends with')
    return text
  }
  assert.equal(run((m) => say(m, 'first'), tool, (m) => say(m, 'second')), 'first\n\nsecond')
  assert.equal(run((m) => say(m, 'first\n'), tool, (m) => say(m, 'second')), 'first\nsecond',
    'a boundary the agent broke itself is left alone')
  assert.equal(run((m) => say(m, 'first'), tool, (m) => say(m, '\nsecond')), 'first\nsecond')
  assert.equal(run(tool, (m) => say(m, 'first'), (m) => say(m, ' second')), 'first second',
    'text that was never interrupted is untouched')
  assert.equal(run((m) => say(m, 'first'), (m) => say(m, ' and more'), tool, (m) => say(m, 'second')),
    'first and more\n\nsecond')
}

// Text, reasoning, tool activity, model and effort selection all cross the
// adapter boundary; the child remains resident for the next turn.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile } })
  const chunks = await collect(adapter.stream({
    provider: 'acp-one',
    model: 'model-b',
    reasoningEffort: 'high',
    sessionId: 'session-acp',
    messages: messages('hello'),
  }))
  assert.equal(textOf(chunks), 'hello from acp')
  assert.match(reasoningOf(chunks), /thinking/)
  assert.match(reasoningOf(chunks), /\[acp tool\] echo tool · completed/)
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.equal(adapter.sessions.size, 1, 'the ACP session stays resident')

  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'model' && entry.params?.value === 'model-b'))
  assert.ok(log.some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'reasoning_effort' && entry.params?.value === 'high'))
  await adapter.dispose()
  assert.equal(adapter.sessions.size, 0)
  rmSync(dir, { recursive: true, force: true })
}

// The second turn sends only undelivered history to the existing ACP session.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-history-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile } })
  const firstChunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-history', messages: messages('first'),
  }))
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-history',
    messages: messages('first', 'first answer', 'second'),
  }))
  const prompts = readLog(logFile).filter((entry) => entry.method === 'session/prompt')
  assert.equal(prompts.length, 2)
  const second = prompts[1].params.prompt.map((block) => block.text).join('\n')
  assert.match(second, /second/)
  assert.equal(second.split('\n').filter((line) => line === 'second').length, 1, 'the live user turn is not duplicated')
  assert.doesNotMatch(second, /\[Historical user; item=m0\]/)
  assert.doesNotMatch(second, /\[Historical assistant; item=m1\]/, 'the ACP answer is not replayed as history')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Permission requests become DSH approval questions and the selected option id
// travels back to the child.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-permission-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_PERMISSION: '1' } })
  const asked = []
  adapter.ask = async (request) => {
    asked.push(request)
    return { answers: [{ id: 'acp-permission', selected: ['允许一次'] }] }
  }
  adapter.agentForSession = () => ({ id: 'session-permission' })
  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-permission', messages: messages('go'),
  }))
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.equal(asked.length, 1)
  assert.equal(asked[0].questions[0].intent.kind, 'approval')
  const response = readLog(logFile).find((entry) => entry.type === 'permission-response')
  assert.equal(response?.result?.outcome?.outcome, 'selected')
  assert.equal(response?.result?.outcome?.optionId, 'allow-once')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// The card a person reads: one labelled block per fact, never the raw payload.
{
  const described = describeToolCall({
    title: 'cd /repo && npm test',
    kind: 'execute',
    rawInput: { command: 'cd /repo && npm test', description: 'Run the suite', timeout: 60000, cwd: '/repo' },
  }, 'Qoder CLI CN')
  assert.equal(described.question, '允许 Qoder CLI CN 运行命令？')
  assert.match(described.detail, /^命令\ncd \/repo && npm test/m)
  assert.match(described.detail, /说明\nRun the suite/)
  assert.match(described.detail, /超时\n60 秒/)
  assert.doesNotMatch(described.detail, /[{}"]/, 'no raw JSON reaches the card')
  assert.equal(described.detail.split('cd /repo && npm test').length - 1, 1, 'the command is not repeated')

  const echoed = describeToolCall({
    kind: 'execute',
    rawInput: { command: 'node -e "console.log(1)"', description: 'Run a one-liner' },
    content: [{ type: 'content', content: { text: 'node -e "console.log(1)"' } }],
  })
  assert.equal(echoed.detail.split('node -e "console.log(1)"').length - 1, 1, 'an echoed command is not repeated')

  const edit = describeToolCall({
    kind: 'edit',
    rawInput: { file_path: 'src/a.ts', old_string: 'a', new_string: 'b' },
    content: [{ type: 'diff', path: 'src/a.ts', oldText: 'a', newText: 'b' }],
  })
  assert.equal(edit.question, '允许 外部智能体 修改文件？')
  assert.match(edit.detail, /文件\nsrc\/a\.ts/)
  assert.match(edit.detail, /改动/)

  assert.match(describeToolCall({ kind: 'other', rawInput: { thing: { nested: true } } }).detail, /thing\n\{"nested":true\}/)
  assert.match(describeToolCall({}).detail, /没有提供/)

  assert.equal(permissionLevelOf({ sandbox: 'danger-full-access', approval: 'never' }), 'bypass')
  assert.equal(permissionLevelOf({ sandbox: 'danger-full-access', approval: 'ask' }), null)
  assert.equal(permissionLevelOf({ sandbox: 'workspace-write', approval: 'ask' }), 'edits')
  assert.equal(permissionLevelOf({ sandbox: 'read-only', approval: 'ask' }), 'refuse')
  assert.equal(permissionLevelOf(undefined), null)
}

// Full access in DSH means the user already granted everything: the agent runs
// in its bypass mode and no card interrupts the turn.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-full-access-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_PERMISSION: '1', ACP_TEST_MODES: '1' } })
  adapter.permissionForSession = () => ({ sandbox: 'danger-full-access', approval: 'never' })
  let asked = 0
  adapter.ask = async () => { asked++; return { answers: [] } }
  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-full', messages: messages('go'),
  }))
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.equal(asked, 0, 'Full access must not interrupt with a card')
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_mode' && entry.params?.modeId === 'yolo'),
    'the agent runs in its bypass mode')
  assert.equal(log.find((entry) => entry.type === 'permission-response')?.result?.outcome?.optionId, 'allow-always')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Read-only refuses a mutation without a card, and grants a read the same way.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-read-only-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, {
    env: { ACP_TEST_LOG: logFile, ACP_TEST_PERMISSION: '1', ACP_TEST_MODES: '1', ACP_TEST_PERMISSION_KIND: 'edit' },
  })
  adapter.permissionForSession = () => ({ sandbox: 'read-only', approval: 'ask' })
  let asked = 0
  adapter.ask = async () => { asked++; return { answers: [] } }
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-read-only', messages: messages('go'),
  }))
  assert.equal(asked, 0, 'a mutation under read-only is refused without a card')
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_mode' && entry.params?.modeId === 'dontAsk'))
  assert.equal(log.find((entry) => entry.type === 'permission-response')?.result?.outcome?.optionId, 'reject')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Workspace write lets the agent approve its own edits and asks about the rest,
// with a card that names the agent and lists the facts.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-workspace-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, {
    env: {
      ACP_TEST_LOG: logFile,
      ACP_TEST_PERMISSION: '1',
      ACP_TEST_MODES: '1',
      ACP_TEST_PERMISSION_INPUT: JSON.stringify({ command: 'echo hi', description: 'Say hi', timeout: 60000 }),
    },
  })
  adapter.permissionForSession = () => ({ sandbox: 'workspace-write', approval: 'ask' })
  const asked = []
  adapter.ask = async (request) => { asked.push(request); return { answers: [{ id: 'acp-permission', selected: ['允许一次'] }] } }
  adapter.agentForSession = () => ({ id: 'session-workspace' })
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-workspace', messages: messages('go'),
  }))
  assert.equal(asked.length, 1)
  const card = asked[0].questions[0]
  assert.equal(card.question, '允许 ACP One 运行命令？')
  assert.match(card.detail, /^命令\necho hi/m)
  assert.match(card.detail, /说明\nSay hi/)
  assert.doesNotMatch(card.detail, /"command"/)
  assert.equal(card.intent.subject.name, 'ACP One')
  assert.ok(readLog(logFile).some((entry) => entry.method === 'session/set_mode' && entry.params?.modeId === 'acceptEdits'))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent without standard modes keeps the same levels in a config option.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-permission-option-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_MODES: 'option' } })
  adapter.permissionForSession = () => ({ sandbox: 'danger-full-access', approval: 'never' })
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'session-option', messages: messages('go'),
  }))
  assert.ok(readLog(logFile).some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'permissionMode' && entry.params?.value === 'bypassPermissions'))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Mapper contracts: one card per terminal tool update and complete ACP stop
// reason mapping.
{
  const mapper = new AcpMapper()
  mapper.update({ sessionUpdate: 'tool_call', toolCallId: 't1', title: 'one', kind: 'execute', status: 'pending' })
  assert.equal(mapper.update({ sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed' }).length, 3)
  assert.equal(mapper.update({ sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed', rawOutput: { ok: true } }).length, 0)
  const initialTerminal = new AcpMapper()
  assert.equal(initialTerminal.update({ sessionUpdate: 'tool_call', toolCallId: 't2', title: 'two', status: 'failed' }).length, 3)

  const refusal = new AcpMapper()
  refusal.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'no' } })
  assert.equal(refusal.finish('refusal').at(-1).reason.kind, 'stop')
  const maxTurns = new AcpMapper()
  maxTurns.update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'partial' } })
  assert.equal(maxTurns.finish('max_turn_requests').at(-1).reason.failure.code, 'ACP_MAX_TURNS')
}

// Switching ACP providers in one DSH session must not reuse the previous child.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-switch-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const adapter = new AcpAdapter({
    sdk: createFakeAcpSdk(), ledger, sessionCwd: () => dir,
    spawn: () => makeHandle(), idleShutdownMs: 0,
  })
  adapter.updateAgents(['one', 'two'].map((id) => ({
    id: `acp-${id}`, name: id, command: process.execPath, args: [fakeServer], env: {}, models: [{ id: 'model-a' }],
  })))
  for (const provider of ['acp-one', 'acp-two', 'acp-one']) {
    await collect(adapter.stream({ provider, model: 'model-a', sessionId: 'shared', messages: messages('hello') }))
  }
  const ledgerEntries = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  assert.equal(ledgerEntries.filter((entry) => entry.kind === 'acp-session-start').length, 2)
  assert.equal(adapter.sessions.size, 2)
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Host-only title/compaction calls run in their own ACP session and carry the
// one-shot system prompt; they never overwrite the chat session.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-side-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_DELAY_MS: '200' } })
  const chat = collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'shared', messages: messages('chat'),
  }))
  const side = collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'shared', purpose: 'session-title', system: 'TITLE_RULES',
    messages: [{ id: 'title-1', role: 'user', source: { kind: 'session-title' }, content: [{ type: 'text', text: 'title this' }] }],
  }))
  const [chatChunks, sideChunks] = await Promise.all([chat, side])
  assert.equal(chatChunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.equal(sideChunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  const prompts = readLog(logFile).filter((entry) => entry.method === 'session/prompt')
  assert.equal(prompts.length, 2)
  assert.equal(prompts.filter((entry) => entry.params.prompt.some((block) => block.text === 'TITLE_RULES')).length, 1)
  assert.equal(adapter.sessions.size, 1, 'the side session is closed immediately')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A refused user prompt is not marked delivered, so a later retry still sends it.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-refusal-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_STOP_REASON: 'refusal' } })
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'refusal', messages: messages('refused') }))
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'refusal', messages: messages('refused') }))
  const prompts = readLog(logFile).filter((entry) => entry.method === 'session/prompt')
  assert.equal(prompts.length, 2)
  assert.match(prompts[1].params.prompt.map((block) => block.text).join('\n'), /refused/)
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// reject_always is a valid ACP rejection option and must travel back by id.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-reject-always-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_PERMISSION: '1', ACP_TEST_REJECT_ALWAYS: '1' } })
  adapter.ask = async () => ({ answers: [{ id: 'acp-permission', selected: ['拒绝'] }] })
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'reject', messages: messages('go') }))
  const response = readLog(logFile).find((entry) => entry.type === 'permission-response')
  assert.equal(response?.result?.outcome?.optionId, 'reject-always')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A missing model is an explicit failure, not a silent fallback to the child
// process default.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-model-missing-'))
  const { adapter } = makeAdapter(dir)
  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'missing-model', sessionId: 'missing', messages: messages('go'),
  }))
  const finish = chunks.find((chunk) => chunk.type === 'finish')
  assert.equal(finish?.reason.kind, 'error')
  assert.equal(finish?.reason.failure?.code, 'MODEL_UNAVAILABLE')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An ACP agent that exposes no config options cannot honor a named model or
// effort; fail explicitly instead of silently running its default.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-no-config-'))
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_NO_CONFIG: '1' } })
  const named = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'no-config', messages: messages('go'),
  }))
  assert.equal(named.find((chunk) => chunk.type === 'finish')?.reason.failure?.code, 'MODEL_UNAVAILABLE')
  const effort = await collect(adapter.stream({
    provider: 'acp-one', model: 'default', reasoningEffort: 'high', sessionId: 'no-config-effort', messages: messages('go'),
  }))
  assert.equal(effort.find((chunk) => chunk.type === 'finish')?.reason.failure?.code, 'MODEL_UNAVAILABLE')
  const fixed = await collect(adapter.stream({
    provider: 'acp-one', model: 'default', sessionId: 'no-config-fixed', messages: messages('go'),
  }))
  assert.equal(fixed.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Abort while set_config_option is unresponsive must settle the stream.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-config-abort-'))
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_HANG_CONFIG: '1' } })
  const controller = new AbortController()
  const pending = collect(adapter.stream({
    provider: 'acp-one', model: 'model-b', sessionId: 'abort', messages: messages('go'), signal: controller.signal,
  }))
  setTimeout(() => controller.abort(), 100)
  const chunks = await pending
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'aborted')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An aborted turn invalidates its child so a late update from the old prompt
// cannot bleed into the next turn.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-abort-reuse-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile, ACP_TEST_DELAY_MS: '500' } })
  const controller = new AbortController()
  const first = collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'reuse', messages: messages('old'), signal: controller.signal,
  }))
  setTimeout(() => controller.abort(), 100)
  assert.equal((await first).find((chunk) => chunk.type === 'finish')?.reason.kind, 'aborted')
  assert.equal(adapter.sessions.size, 0)
  const second = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'reuse', messages: messages('new'),
  }))
  assert.equal(second.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  const starts = readLog(logFile).filter((entry) => entry.method === 'session/new')
  assert.equal(starts.length, 2)
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Host integration: configured executable agents become real provider routes,
// and volatile updates replace the route set without replacing the adapter.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-registration-'))
  const providers = new Map()
  const events = new Map()
  const register = (ids, value) => {
    for (const id of ids) providers.set(id, value)
    const handle = () => { for (const id of ids) providers.delete(id) }
    handle.replace = (nextIds) => {
      for (const id of ids) providers.delete(id)
      ids = nextIds
      for (const id of ids) providers.set(id, value)
    }
    return handle
  }
  const ctx = {
    logger: { info() {}, debug() {} },
    llm: {
      listProviders: () => [...providers.keys()].map((id) => ({ id })),
      registerAdapter: register,
    },
    on(event, handler) { events.set(event, handler); return () => {} },
    effect(fn) { return fn() },
    inject() {},
  }
  const agents = [{
    id: 'acp-one',
    name: 'ACP One',
    command: process.execPath,
    args: [fakeServer],
    env: {},
    models: [{ id: 'model-a', name: 'Model A' }],
    enabled: true,
  }, {
    id: 'codex-native',
    name: 'Conflict',
    command: process.execPath,
    args: [fakeServer],
    env: {},
    models: [{ id: 'model-a' }],
    enabled: true,
  }]
  const disposers = []
  const origEffect = ctx.effect
  ctx.effect = (fn, ...rest) => {
    const out = origEffect(fn, ...rest)
    if (typeof out === 'function') disposers.push(out)
    return out
  }
  apply(ctx, {
    providerId: 'codex-native',
    agents,
    ledgerPath: join(dir, 'ledger.jsonl'),
    threadStorePath: join(dir, 'threads.json'),
    approvalStorePath: join(dir, 'approvals.json'),
    modelCachePath: join(dir, 'models.json'),
    agentChecksPath: join(dir, 'agent-checks.json'),
    agentAccountsDir: join(dir, 'accounts'),
    mcpInjectPath: join(dir, 'mcp-inject.json'),
    mcpHubPath: join(dir, 'mcp-hub.json'),
    handoffCacheDir: join(dir, 'handoff-cache'),
    workspaceGraphsDir: join(dir, 'workspace-graphs'),
  })
  assert.ok(providers.has('codex-native'))
  assert.equal(providers.get('codex-native') instanceof AcpAdapter, false, 'the native route id is reserved')
  assert.ok(providers.has('acp-one'))
  assert.equal(await providers.get('acp-one').listModels('acp-one').then((models) => models[0].id), 'model-a')

  agents.push({ ...agents[0], id: 'acp-two', name: 'ACP Two' })
  events.get('loader/volatile-update')?.()
  assert.ok(providers.has('acp-two'))

  agents.splice(0, agents.length)
  events.get('loader/volatile-update')?.()
  assert.ok(!providers.has('acp-one'))
  assert.ok(!providers.has('acp-two'))
  assert.ok(providers.has('codex-native'))
  for (const d of disposers.reverse()) { try { await d() } catch { /* ignore */ } }
  rmSync(dir, { recursive: true, force: true })
}

// Agents that advertise `models` on `session/new` get their catalog from that
// response (one short-lived probe), and a chosen model goes out as
// A live steer reaches the agent inside the running turn, but only when the
// agent advertises its own steering extension. A refusal must stay a no-op, not
// an error: the Host still queues the message for the next step.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-steer-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_STEER: '1', ACP_TEST_LOG: logFile } })

  // No running turn for this id: nothing to steer into, and no request is sent.
  const accepted = await adapter.steerLive('session-steer', 'mid-turn question')
  assert.equal(accepted, false, 'an unknown session is not steered')

  // Blank text is not a message.
  assert.equal(await adapter.steerLive('session-steer', '   '), false, 'empty text is not steered')
  await adapter.dispose()
}

// An agent that does not advertise the extension must never receive the call.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-nosteer-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile } })
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'acp-2', messages: messages('hello') }))
  const accepted = await adapter.steerLive('acp-2', 'mid-turn question')
  assert.equal(accepted, false, 'an agent without the extension is not steered')
  const records = readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
  assert.equal(records.filter((entry) => entry.method === 'mcode/session/steer').length, 0,
    'no steer request is sent to an agent that never advertised it')
  await adapter.dispose()
}

// A message steered into the running turn is answered there. The Host still
// runs one more step for its own copy, and that step must not ask the agent the
// same question again.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-steer-dedupe-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter, handles } = makeAdapter(dir, {
    env: { ACP_TEST_LOG: logFile, ACP_TEST_STEER: '1', ACP_TEST_HOLD_PROMPT: '1' },
  })
  const chunks = []
  const pump = (async () => {
    for await (const chunk of adapter.stream({
      provider: 'acp-one', model: 'model-a', sessionId: 'steer', messages: messages('hello'),
    })) chunks.push(chunk)
  })()
  for (let attempt = 0; attempt < 50 && chunks.length === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.equal(await adapter.steerLive('steer', 'mid-turn question', 'm-steer'), true,
    'the running turn takes the steer')
  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9004, method: 'test/steer-answer', params: {} }) + '\n')
  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9005, method: 'test/release-prompt', params: {} }) + '\n')
  await pump
  assert.match(textOf(chunks), /steered answer/, 'the agent answers the steered message inside the turn')

  const again = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'steer',
    messages: [
      { id: 'm0', role: 'user', content: [{ type: 'text', text: 'hello' }] },
      { id: 'a0', role: 'assistant', content: [{ type: 'text', text: 'hello from acp' }] },
      { id: 'm-steer', role: 'user', content: [{ type: 'text', text: 'mid-turn question' }] },
    ],
  }))
  assert.match(textOf(again), /已在上一轮插队送达/, 'the repeated message is answered with a note, not by the agent')
  const sent = readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
  assert.equal(sent.filter((entry) => entry.method === 'session/prompt').length, 1,
    'the agent is not asked the same question twice')

  const next = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'steer',
    messages: [
      { id: 'm0', role: 'user', content: [{ type: 'text', text: 'hello' }] },
      { id: 'a0', role: 'assistant', content: [{ type: 'text', text: 'hello from acp' }] },
      { id: 'm-steer', role: 'user', content: [{ type: 'text', text: 'mid-turn question' }] },
      { id: 'a1', role: 'assistant', content: [{ type: 'text', text: 'steered answer' }] },
      { id: 'm2', role: 'user', content: [{ type: 'text', text: 'a new question' }] },
    ],
  }))
  assert.match(textOf(next), /hello from acp/, 'a question that was not steered still reaches the agent')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// `session/set_model` rather than a config option.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-models-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_MODELS: '1', ACP_TEST_LOG: logFile } })

  const catalog = await adapter.listModels('acp-one')
  assert.deepEqual(catalog.map((model) => model.id), ['fast', 'smart'], 'the probe reads the advertised models')
  assert.equal(catalog[0].name, 'Fast')
  // The multiplier only reaches the picker if the description survives the
  // probe; the badge itself is derived from it in `listModels`, in the shape the
  // Host's catalog reads (`{text, tone}` — a bare string is dropped).
  assert.deepEqual(catalog[0].badge, { text: '0.30x', tone: 'neutral' },
    'a price multiplier in the description becomes a Host-shaped badge')
  assert.equal(catalog[1].badge, undefined, 'a model without a multiplier gets no badge')
  const resolvedFast = await adapter.resolveModel('acp-one', 'fast')
  assert.equal(resolvedFast.context.contextWindow, 123_456, 'a vendor context limit becomes the official window')
  const resolvedSmart = await adapter.resolveModel('acp-one', 'smart')
  assert.notEqual(resolvedSmart.context.contextWindow, 123_456, 'a model without one keeps the default')

  const chunks = await collect(adapter.stream({
    provider: 'acp-one',
    model: 'smart',
    sessionId: 'session-models',
    messages: messages('hello'),
  }))
  assert.equal(textOf(chunks), 'hello from acp')
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_model' && entry.params?.modelId === 'smart'),
    'the selected model is applied with session/set_model')
  assert.ok(!log.some((entry) => entry.method === 'session/set_config_option'), 'no config-option fallback is used')

  const rejected = await collect(adapter.stream({
    provider: 'acp-one',
    model: 'nope',
    sessionId: 'session-models',
    messages: messages('hi'),
  }))
  assert.equal(rejected.find((chunk) => chunk.type === 'finish')?.reason.failure?.code, 'MODEL_UNAVAILABLE')

  // The probe is one process; once a live session exists the catalog comes from
  // it, so asking again must not start another agent.
  const spawnsBefore = readLog(logFile).filter((entry) => entry.method === 'initialize').length
  assert.equal(spawnsBefore, 2, 'one probe process plus the live session')
  assert.deepEqual((await adapter.listModels('acp-one')).map((model) => model.id), ['fast', 'smart'])
  await adapter.dispose()
  assert.equal(readLog(logFile).filter((entry) => entry.method === 'initialize').length, spawnsBefore,
    'a live session serves the catalog without another spawn')
  rmSync(dir, { recursive: true, force: true })
}

// An agent that publishes only its active model id (Qoder CLI) still shows one
// selectable entry, and the selection is left to the agent.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-current-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_MODELS: 'current', ACP_TEST_LOG: logFile } })
  assert.deepEqual((await adapter.listModels('acp-one')).map((model) => model.id), ['auto'])
  // The settings page needs to know why one row is the whole catalog.
  assert.equal(adapter.catalogSourceOf('acp-one'), 'current')
  const chunks = await collect(adapter.stream({ provider: 'acp-one', model: 'auto', sessionId: 'session-current', messages: messages('hi') }))
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.ok(!readLog(logFile).some((entry) => entry.method === 'session/set_model'))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that publishes no `models` block at all (ZCode) still lists what its
// model config option offers, and the choice goes out as `set_config_option`.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-config-models-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile } })

  assert.deepEqual((await adapter.listModels('acp-one')).map((model) => model.id), ['model-a', 'model-b'],
    'the model config option is the catalog when session/new carries no models block')
  assert.equal(adapter.catalogSourceOf('acp-one'), 'config', 'a config option list is not the "one model" case')

  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-b', sessionId: 'session-config-models', messages: messages('hi'),
  }))
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'model' && entry.params?.value === 'model-b'),
  'the selected model is applied with session/set_config_option')
  assert.ok(!log.some((entry) => entry.method === 'session/set_model'), 'no models block means no set_model')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that advertises image prompts receives this turn's images as ACP
// image blocks; a text-only agent receives only text.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-image-'))
  const logFile = join(dir, 'acp.jsonl')
  const png = Buffer.from('89504e470d0a1a0a', 'hex')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_IMAGES: '1', ACP_TEST_LOG: logFile } })
  adapter.attachments = () => ({ readImage: async (ref) => ({ data: new Uint8Array(png), ref }) })
  const imageTurn = {
    provider: 'acp-one',
    model: 'model-a',
    sessionId: 'session-image',
    messages: [{
      id: 'u1',
      role: 'user',
      source: { kind: 'user' },
      content: [
        { type: 'text', text: 'describe this' },
        { type: 'image', attachment: { attachmentId: 'att-1', mediaType: 'image/png', bytes: png.length, width: 1, height: 1 } },
      ],
    }],
  }
  await collect(adapter.stream(imageTurn))
  const prompt = readLog(logFile).find((entry) => entry.method === 'session/prompt')?.params?.prompt ?? []
  const image = prompt.find((block) => block?.type === 'image')
  assert.ok(image, 'the image block reaches session/prompt')
  assert.equal(image.mimeType, 'image/png')
  assert.equal(Buffer.from(image.data, 'base64').length, png.length)
  assert.ok(prompt.some((block) => block?.type === 'text' && block.text.includes('describe this')))
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that publishes a model list AND a thinking control must expose both:
// the composer needs `inputModalities` (or it refuses attachments) and
// `reasoning.efforts` (or it hides the effort picker), and the turn must apply
// the effort even though the model itself was chosen with `session/set_model`.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-controls-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_MODELS: '1', ACP_TEST_IMAGES: '1', ACP_TEST_LOG: logFile } })

  const catalog = await adapter.listModels('acp-one')
  assert.deepEqual(catalog.map((model) => model.id), ['fast', 'smart'])
  assert.ok(catalog[0].inputModalities.includes('image'), 'an image-capable agent declares image input')
  assert.deepEqual(catalog[0].reasoning?.efforts?.map((effort) => effort.id), ['low', 'high'])
  assert.equal(catalog[0].reasoning?.defaultEffort, 'low')

  const resolved = await adapter.resolveModel('acp-one', 'smart')
  assert.ok(resolved.inputModalities.includes('image'), 'resolveModel agrees with listModels')
  assert.deepEqual(resolved.reasoning?.efforts?.map((effort) => effort.id), ['low', 'high'])

  await collect(adapter.stream({
    provider: 'acp-one',
    model: 'smart',
    reasoningEffort: 'high',
    sessionId: 'session-controls',
    messages: messages('hello'),
  }))
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_model' && entry.params?.modelId === 'smart'))
  assert.ok(log.some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'reasoning_effort' && entry.params?.value === 'high'),
  'the effort is applied after the model switch')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Antigravity reports one model per thinking level and the same levels again as
// a `thought_level` option. The catalog folds to one row, and the effort a turn
// asks for decides which id the agent is actually told to use.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-variants-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_EFFORT_VARIANTS: '1', ACP_TEST_LOG: logFile } })

  const catalog = await adapter.listModels('acp-one')
  assert.deepEqual(catalog.map((model) => model.id), ['gemini-4-hydrogen', 'solo-high'],
    'the four level variants fold into one row, and a lone `-high` id keeps its own')
  assert.equal(catalog[0].name, 'Gemini 4 Hydrogen', 'the level label leaves the display name')
  assert.deepEqual(catalog[0].reasoning?.efforts?.map((effort) => effort.id),
    ['low', 'medium', 'high', 'xhigh'], 'the thinking control stays on the folded row')

  await collect(adapter.stream({
    provider: 'acp-one',
    model: 'gemini-4-hydrogen',
    reasoningEffort: 'xhigh',
    sessionId: 'session-variants',
    messages: messages('hello'),
  }))
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_model'
    && entry.params?.modelId === 'gemini-4-hydrogen-xhigh'),
  'the effort picks the variant id the agent is told to use')
  assert.ok(log.some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'reasoning_effort' && entry.params?.value === 'xhigh'),
  'and the thinking option is set to the same level, so the two cannot disagree')

  // A turn that names no effort keeps the level the agent is already on.
  await collect(adapter.stream({
    provider: 'acp-one',
    model: 'gemini-4-hydrogen',
    sessionId: 'session-variants',
    messages: messages('again'),
  }))
  assert.equal(readLog(logFile).filter((entry) => entry.method === 'session/set_model').length, 1,
    'the second turn does not move the model off the level it is on')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An overridden context window is pushed into the agent's own option instead of
// only changing the plugin's books.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-context-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_MODELS: '1', ACP_TEST_LOG: logFile } })
  adapter.overridesFor = () => ({ 'model-a': { contextWindow: 1_000_000 } })
  await collect(adapter.stream({
    provider: 'acp-one',
    model: 'model-a',
    sessionId: 'session-context',
    messages: messages('hello'),
  }))
  const log = readLog(logFile)
  assert.ok(log.some((entry) => entry.method === 'session/set_config_option'
    && entry.params?.configId === 'contextWindow' && String(entry.params?.value) === '1000000'),
  'the override reaches the agent as set_config_option')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Chunks reach the consumer while `session/prompt` is still pending: the agent
// sends its updates and then holds the turn open, so an adapter that awaited
// the request before reading its queue would yield nothing until the release.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-live-'))
  const env = { ACP_TEST_HOLD_PROMPT: '1' }
  const handle = makeHandle(env)
  const adapter = new AcpAdapter({
    sdk: createFakeAcpSdk(),
    ledger: new Ledger(join(dir, 'ledger.jsonl')),
    sessionCwd: () => dir,
    spawn: () => handle,
    idleShutdownMs: 0,
  })
  adapter.updateAgents([{
    id: 'acp-one', name: 'ACP One', command: process.execPath, args: [fakeServer], env, models: [{ id: 'model-a' }],
  }])
  const iterator = adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'live', messages: messages('hello'),
  })[Symbol.asyncIterator]()
  const first = await Promise.race([
    iterator.next(),
    new Promise((resolve) => setTimeout(() => resolve(null), 4000)),
  ])
  assert.ok(first?.value, 'a chunk is readable while the turn is still running')
  assert.match(first.value.type, /-delta$/, 'the first chunk is a live delta, not the terminal chunk')
  handle.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9001, method: 'test/release-prompt', params: {} }) + '\n')
  const chunks = [first.value]
  for (;;) {
    const next = await iterator.next()
    if (next.done) break
    chunks.push(next.value)
  }
  assert.equal(textOf(chunks), 'hello from acp')
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A turn whose prompt resolves while one of its tool calls is still running
// stays open until that work ends: an agent waiting for a subagent is not done.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-deferred-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter, handles } = makeAdapter(dir, { env: { ACP_TEST_OPEN_TOOL: '1' } })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const chunks = []
  const pump = (async () => {
    for await (const chunk of adapter.stream({
      provider: 'acp-one', model: 'model-a', sessionId: 'deferred', messages: messages('hello'),
    })) chunks.push(chunk)
  })()
  let deferred = null
  for (let attempt = 0; attempt < 100 && deferred === null; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    deferred = readLedger().find((entry) => entry.kind === 'acp-turn-deferred') ?? null
  }
  assert.ok(deferred, 'a turn that resolves with an open tool call is held open')
  assert.deepEqual(deferred.openTools, [{ id: 'tool-2', status: 'in_progress', name: 'subagent' }],
    'the ledger says which tool call the turn waits for')
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(chunks.some((chunk) => chunk.type === 'finish'), false, 'the turn is still open while the agent works')

  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9002, method: 'test/close-open-tool', params: {} }) + '\n')
  await pump
  const turn = readLedger().find((entry) => entry.kind === 'acp-turn')
  assert.deepEqual(turn.openTools, [], 'the held turn ends once the tool call closes')
  assert.ok(turn.heldMs > 0, 'the ledger says how long the turn was held')
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.match(reasoningOf(chunks), /subagent/, 'the delegated work is mirrored as activity')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Work the agent finished on its own after the turn ended is buffered and
// replayed at the start of the next turn on the same session.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-late-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter, handles } = makeAdapter(dir)
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'late', messages: messages('hello') }))

  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9003, method: 'test/late-update', params: {} }) + '\n')
  let late = null
  for (let attempt = 0; attempt < 50 && late === null; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    late = readLedger().find((entry) => entry.kind === 'acp-update-outside-turn') ?? null
  }
  assert.ok(late, 'an update that arrives after the turn ended is recorded')
  assert.equal(late.update, 'agent_message_chunk')
  assert.equal(late.text, 'the subagent finished')
  assert.ok(Number.isFinite(late.sinceTurnMs) && late.sinceTurnMs >= 0, 'the record says how late it was')

  const chunks = await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'late', messages: messages('again') }))
  assert.match(textOf(chunks), /the subagent finished/, 'the buffered update reaches the next turn')
  assert.match(reasoningOf(chunks), /\[acp background\] 1 update/, 'the next turn says where that content came from')
  assert.equal(readLedger().find((entry) => entry.kind === 'acp-late-replay')?.count, 1, 'the replay is on the ledger')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that resolves its prompt and only then reports back is still working:
// the turn watches for that, and an update in that window stays in this turn
// instead of landing in the next one's replay.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-grace-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter, handles } = makeAdapter(dir, {
    env: { ACP_TEST_HOLD_PROMPT: '1' },
    adapter: { settleGraceMs: 2000 },
  })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const chunks = []
  const pump = (async () => {
    for await (const chunk of adapter.stream({
      provider: 'acp-one', model: 'model-a', sessionId: 'grace', messages: messages('hello'),
    })) chunks.push(chunk)
  })()
  for (let attempt = 0; attempt < 50 && chunks.length === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9006, method: 'test/resolve-then-update', params: {} }) + '\n')
  await pump
  assert.match(textOf(chunks), /the subagent reported back/,
    'an update that arrives just after the prompt resolved stays in this turn')
  assert.ok(readLedger().find((entry) => entry.kind === 'acp-turn-kept-alive'),
    'the ledger says what kept the turn open')
  assert.equal(readLedger().some((entry) => entry.kind === 'acp-update-outside-turn'), false,
    'nothing was left outside the turn')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Output the agent produced on its own is not thrown away by the idle shutdown:
// a late update restarts the countdown, and the session stays until the next
// turn replays what it buffered.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-idle-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter, handles } = makeAdapter(dir, { adapter: { idleShutdownMs: 1000 } })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'idle', messages: messages('hello') }))

  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9007, method: 'test/late-update', params: {} }) + '\n')
  for (let attempt = 0; attempt < 50 && !readLedger().some((entry) => entry.kind === 'acp-update-outside-turn'); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  await new Promise((resolve) => setTimeout(resolve, 2000))
  assert.equal(adapter.sessions.size, 1, 'a session holding output for the next turn is not closed while idle')
  assert.equal(readLedger().some((entry) => entry.kind === 'acp-session-stop'), false, 'nothing was closed')

  const chunks = await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'idle', messages: messages('again') }))
  assert.match(textOf(chunks), /the subagent finished/, 'the next turn still gets the buffered output')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  assert.equal(adapter.sessions.size, 0, 'once the buffer is replayed the session closes as usual')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A host request carries the history the host prepared plus its own trailing
// instruction: it runs in its own session and is not budgeted like a handoff.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-host-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: logFile } })
  await collect(adapter.stream({ provider: 'acp-one', model: 'model-a', sessionId: 'host', messages: messages('hello') }))
  const history = Array.from({ length: 120 }, (_, index) => ({
    id: `h${index}`,
    role: index % 2 === 0 ? 'user' : 'assistant',
    content: [{ type: 'text', text: `turn ${index} ${'x'.repeat(800)}` }],
  }))
  const instruction = 'You MUST summarize the conversation above into a structured summary that will be given to another agent to resume the work.'
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'host',
    messages: [...history, { id: 'sum', role: 'user', content: [{ type: 'text', text: instruction }] }],
  }))
  const log = readLog(logFile)
  const prompt = log.filter((entry) => entry.method === 'session/prompt').at(-1).params.prompt.map((block) => block.text).join('\n')
  assert.equal((prompt.match(/turn \d+ /g) ?? []).length, 120, 'every turn reaches a host request')
  assert.ok(Buffer.byteLength(prompt) > 64_000, 'a host request is not budgeted like a handoff')
  assert.doesNotMatch(prompt, /Omitted ids/)
  assert.doesNotMatch(prompt, /Context coverage/)
  assert.ok(prompt.includes(instruction), 'the host instruction is not prefixed as history')
  assert.equal(log.filter((entry) => entry.method === 'session/new').length, 2, 'the host request runs in its own session')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A request with no typed user message at all is a host request too.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-hostonly-'))
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_LOG: join(dir, 'acp.jsonl') } })
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'host-only',
    messages: [{ id: 'a1', role: 'assistant', content: [{ type: 'text', text: 'an answer' }] }],
  }))
  assert.equal(adapter.sessions.size, 0, 'a host request closes its session when it is done')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that hands work to a subagent through a tool call: the registry says
// who created it, what it runs, and the work seen on the session meanwhile.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-delegation-'))
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_DELEGATION_TOOL: '1' } })
  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'delegation', messages: messages('go'),
  }))
  const records = adapter.delegationsOf('delegation')
  assert.equal(records.length, 1)
  const [record] = records
  assert.equal(record.provider, 'acp-one')
  assert.equal(record.providerName, 'ACP One')
  assert.equal(record.agentName, 'explore')
  assert.equal(record.task, 'read package.json')
  assert.equal(record.prompt, 'read package.json and report its name')
  assert.equal(record.status, 'completed')
  assert.equal(record.background, false)
  assert.equal(record.result, 'name: probe')
  assert.equal(record.subSessionId, 'sub-1')
  assert.equal(record.transcript, 'unavailable', 'an agent without the extension exposes no transcript')
  assert.deepEqual(record.activity.map((entry) => entry.name), ['read'], 'the subagent own tool call is attributed to it')
  assert.match(reasoningOf(chunks), /\[acp subagent\] ACP One → explore · running/)
  assert.match(reasoningOf(chunks), /\[acp subagent\] ACP One → explore · completed/)
  assert.deepEqual(adapter.delegationsOf('another-session'), [], 'another session has no subagents')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that exposes the subagents it runs: its own snapshot wins over the
// closed tool call, and the subagent's transcript is readable on demand.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-delegation-snapshot-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter, handles } = makeAdapter(dir, {
    env: { ACP_TEST_LOG: logFile, ACP_TEST_DELEGATION: '1', ACP_TEST_DELEGATION_TOOL: '1' },
  })
  const waitFor = async (predicate) => {
    for (let attempt = 0; attempt < 50 && !predicate(); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'snapshot', messages: messages('go'),
  }))
  await waitFor(() => adapter.delegationsOf('snapshot').some((record) => record.source === 'snapshot'))
  let records = adapter.delegationsOf('snapshot')
  assert.equal(records.length, 1, 'the tool call and the snapshot are one subagent')
  assert.equal(records[0].id, 'sub-1')
  assert.equal(records[0].status, 'running', 'the agent snapshot wins over the closed tool call')
  assert.equal(records[0].transcript, 'available')
  assert.equal(records[0].prompt, 'read package.json and report its name', 'the tool call still carries the prompt')
  assert.equal(adapter.hasRunningDelegation('snapshot'), true)

  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9010, method: 'test/delegation-update', params: { status: 'completed' } }) + '\n')
  await waitFor(() => adapter.delegationsOf('snapshot')[0]?.status === 'completed')
  assert.equal(adapter.delegationsOf('snapshot')[0].status, 'completed')
  assert.equal(adapter.hasRunningDelegation('snapshot'), false)

  const transcript = await adapter.subagentTranscript('snapshot', 'sub-1')
  assert.equal(transcript.available, true)
  assert.equal(transcript.updates.length, 3)
  const request = readLog(logFile).find((entry) => entry.type === 'transcript-request')
  assert.equal(request.params.targetSessionId, 'sub-1')
  assert.deepEqual(await adapter.subagentTranscript('snapshot', 'nope'), { available: false, reason: 'unknown-subagent' })
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// No host tool reaches the child: `session/new` carries no MCP server, not
// even to an agent that advertises the HTTP MCP transport.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-no-host-tools-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, {
    env: { ACP_TEST_LOG: logFile, ACP_TEST_MCP_HTTP: '1' },
    adapter: {
      agentForSession: (sessionId) => ({ id: sessionId }),
      toolsForSession: () => ({
        execute: async () => { throw new Error('the child must not reach a host tool') },
      }),
    },
  })
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'no-host-tools', messages: messages('hello'),
  }))
  const created = readLog(logFile).find((entry) => entry.method === 'session/new')
  assert.deepEqual(created.params.mcpServers, [], 'the child is offered no MCP server')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Servers the settings page injects reach session/new; the catalog probe still
// starts none.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-mcp-inject-'))
  const logFile = join(dir, 'acp.jsonl')
  const { adapter } = makeAdapter(dir, {
    env: { ACP_TEST_LOG: logFile, ACP_TEST_MCP_HTTP: '1' },
    adapter: {
      agentForSession: (sessionId) => ({ id: sessionId }),
      mcpServersFor: () => [{
        name: 'zotero', command: 'node', args: ['server.js'], env: [{ name: 'MODE', value: 'test' }],
      }],
    },
  })
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'mcp-inject', messages: messages('hello'),
  }))
  const created = readLog(logFile).find((entry) => entry.method === 'session/new')
  assert.deepEqual(created.params.mcpServers, [{
    name: 'zotero', command: 'node', args: ['server.js'], env: [{ name: 'MODE', value: 'test' }],
  }], 'the injected servers are handed to the session')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A background subagent closes its tool call the moment it is launched, so the
// turn stays open on the registry alone — and what the subagent reports back
// lands in the turn that started it instead of the next one.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-subagent-hold-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter, handles } = makeAdapter(dir, {
    env: { ACP_TEST_DELEGATION: '1', ACP_TEST_BACKGROUND_DELEGATION: '1' },
  })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const chunks = []
  const pump = (async () => {
    for await (const chunk of adapter.stream({
      provider: 'acp-one', model: 'model-a', sessionId: 'hold', messages: messages('go'),
    })) chunks.push(chunk)
  })()
  let held = null
  for (let attempt = 0; attempt < 100 && held === null; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    held = readLedger().find((entry) => entry.kind === 'acp-turn-held-for-subagent') ?? null
  }
  assert.ok(held, 'a turn that ends while a background subagent runs is held open')
  assert.deepEqual(held.subagents.map((entry) => entry.agentName), ['explore'])
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(chunks.some((chunk) => chunk.type === 'finish'), false, 'the turn is still open while the subagent works')
  assert.match(reasoningOf(chunks), /子智能体仍在运行/, 'the turn says why it is still open')

  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9020, method: 'test/delegation-update', params: { status: 'completed' } }) + '\n')
  await pump
  assert.match(reasoningOf(chunks), /\[acp subagent\] ACP One → explore · completed/,
    'the subagent result is announced inside the turn that started it')
  const turn = readLedger().find((entry) => entry.kind === 'acp-turn')
  assert.ok(turn.heldMs > 0, 'the ledger says how long the turn was held')
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.equal(readLedger().some((entry) => entry.kind === 'acp-update-outside-turn'), false,
    'nothing the subagent reported was left outside the turn')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// The agent's own task list reaches the host's plan, so DSH draws it the way it
// draws its own — and a list resent unchanged is written once.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-plan-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const executed = []
  const hostTools = {
    execute: async ({ calls, agent }) => {
      executed.push({ names: calls.map((call) => call.name), agentId: agent?.id, arguments: calls[0]?.arguments })
      return { results: calls.map((call) => ({ callId: call.id, result: { content: [{ type: 'text', text: 'ok' }] } })) }
    },
  }
  const { adapter } = makeAdapter(dir, {
    env: { ACP_TEST_LOG: join(dir, 'acp.jsonl'), ACP_TEST_PLAN: '1' },
    adapter: {
      agentForSession: (sessionId) => ({ id: sessionId }),
      toolsForSession: () => hostTools,
    },
  })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'plan', messages: messages('hello'),
  }))
  for (let attempt = 0; attempt < 50 && executed.length === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.equal(executed.length, 1, 'the same list twice is written once')
  assert.deepEqual(executed[0].names, ['todo_write'])
  assert.equal(executed[0].agentId, 'plan', 'the host writes the plan in this session\'s own agent')
  assert.deepEqual(JSON.parse(executed[0].arguments), {
    todos: [
      { content: 'alpha', status: 'pending' },
      { content: 'beta', status: 'in_progress' },
      { content: 'gamma', status: 'pending' },
      { content: 'delta', status: 'completed' },
    ],
  }, 'duplicates and blanks are dropped and a second in_progress item is demoted')
  assert.equal(readLedger().find((entry) => entry.kind === 'acp-plan-synced')?.count, 4)
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Work the agent leaves running in the background holds the turn open, and what
// it reports afterwards lands in the turn that started it.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-background-hold-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter, handles } = makeAdapter(dir, { env: { ACP_TEST_BACKGROUND_TOOL: '1' } })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const chunks = []
  const pump = (async () => {
    for await (const chunk of adapter.stream({
      provider: 'acp-one', model: 'model-a', sessionId: 'background', messages: messages('go'),
    })) chunks.push(chunk)
  })()
  let held = null
  for (let attempt = 0; attempt < 100 && held === null; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    held = readLedger().find((entry) => entry.kind === 'acp-turn-held-for-background') ?? null
  }
  assert.ok(held, 'a turn that ends while background work runs is held open')
  assert.equal(held.launches.length, 1)
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(chunks.some((chunk) => chunk.type === 'finish'), false, 'the turn is still open')
  assert.match(reasoningOf(chunks), /后台任务仍在运行/, 'the turn says why it is still open')

  handles[0].stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 9101, method: 'test/late-update', params: {} }) + '\n')
  await pump
  assert.match(textOf(chunks), /the subagent finished/, 'the report lands in the turn that started the work')
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.equal(readLedger().some((entry) => entry.kind === 'acp-update-outside-turn'), false,
    'nothing the background work reported was left outside the turn')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that never reports back does not hold the turn for ever.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-background-idle-'))
  const { adapter } = makeAdapter(dir, {
    env: { ACP_TEST_BACKGROUND_TOOL: '1' },
    adapter: { backgroundIdleMs: 200 },
  })
  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'idle', messages: messages('go'),
  }))
  assert.equal(chunks.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// A turn the agent itself refuses — a provider rejecting the request, say —
// never reaches `finalize`, so the ledger entry is the only thing that says
// which provider refused it and how long the turn ran.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-turn-failed-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter } = makeAdapter(dir, {
    env: {
      ACP_TEST_LOG: join(dir, 'acp.jsonl'),
      ACP_TEST_PROMPT_ERROR: '1',
      ACP_TEST_PROMPT_ERROR_MESSAGE: 'inference.remoteChatStream failed (403): Daily allowance exhausted.',
    },
  })
  const chunks = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'failed', messages: messages('hello'),
  }))
  const finish = chunks.find((chunk) => chunk.type === 'finish')
  assert.equal(finish?.reason.kind, 'error')
  assert.equal(finish?.reason.failure?.code, 'ACP_FAILED')
  const entries = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const failed = entries.find((entry) => entry.kind === 'acp-turn-failed')
  assert.equal(failed.provider, 'acp-one')
  assert.match(failed.error, /Daily allowance exhausted/)
  assert.equal(entries.some((entry) => entry.kind === 'acp-turn'), false,
    'a refused turn is not recorded as a finished one')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// An agent that republishes its configuration mid-turn replaces the models it
// advertised at `session/new`, and a host selection the agent no longer offers
// keeps the turn on the agent's own model instead of failing it.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-republish-'))
  const ledgerFile = join(dir, 'ledger.jsonl')
  const { adapter } = makeAdapter(dir, { env: { ACP_TEST_REPUBLISH: '1' } })
  const readLedger = () => readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const first = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'republish', messages: messages('go'),
  }))
  assert.equal(first.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  assert.deepEqual((await adapter.listModels('acp-one')).map((model) => model.id), ['account-model'],
    'the pushed list replaces the advertised one instead of merging with it')
  const second = await collect(adapter.stream({
    provider: 'acp-one', model: 'model-a', sessionId: 'republish', messages: messages('go', 'answer', 'again'),
  }))
  assert.equal(second.find((chunk) => chunk.type === 'finish')?.reason.kind, 'stop')
  const entries = readLedger()
  assert.equal(entries.find((entry) => entry.kind === 'acp-config-republished')?.changed, true)
  assert.equal(entries.find((entry) => entry.kind === 'acp-model-republished-fallback')?.current, 'account-model')
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

// Readiness probe used by the settings page: one throwaway ACP session; with
// `test` it sends one tiny prompt and returns what the model answered.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-acp-check-'))
  const { adapter, agent } = makeAdapter(dir)
  const detected = await adapter.checkAgent(agent)
  assert.equal(detected.ok, true)
  assert.equal(detected.connected, true)
  assert.ok(detected.models >= 1, 'a handshake reports how many models the agent advertises')
  assert.equal(detected.reply, null, 'a plain check sends no prompt')
  const tested = await adapter.checkAgent(agent, { test: true })
  assert.equal(tested.ok, true)
  assert.equal(tested.reply, 'hello from acp')
  assert.equal(tested.stopReason, 'end_turn')
  assert.ok(Number.isFinite(tested.durationMs))
  const broken = makeAdapter(dir, { adapter: { spawn: () => { throw new Error('spawn missing-agent ENOENT') } } }).adapter
  const missing = await broken.checkAgent({ ...agent, command: 'missing-agent', args: [] })
  assert.equal(missing.ok, false)
  assert.equal(missing.connected, false)
  assert.match(missing.error, /ENOENT/)
  await broken.dispose()
  await adapter.dispose()
  rmSync(dir, { recursive: true, force: true })
}

console.log('acp: ok')
