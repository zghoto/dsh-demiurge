// Wire + process contract test. Drives a fake app-server child, so it costs no
// Codex quota and can exercise failure paths a real run cannot reach cheaply.
//
//   node scripts/test-wire.mjs
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { CodexWire, conservativeReply } from '../lib/codex/wire.mjs'
import { CodexProcess, resolveCodexBin, describeCodexBin } from '../lib/codex/process.mjs'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-app-server.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

// The fake server answers only after it has booted, and that takes as long as a
// loaded machine makes it take: every wait on its output polls the condition
// instead of sleeping a fixed time, so a slow spawn cannot fail a passing check.
const waitFor = async (condition, timeoutMs = 5000) => {
  const deadline = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  return true
}

const openWire = async (script) => {
  const child = spawn(process.execPath, [fakeServer, JSON.stringify(script)], { stdio: ['pipe', 'pipe', 'pipe'] })
  child.stderr.on('data', () => {})
  const diagnostics = []
  const wire = new CodexWire({
    stdin: child.stdin,
    lines: createInterface({ input: child.stdout }),
    onDiagnostic: (entry) => diagnostics.push(entry),
    onClose: () => {},
  })
  return { child, wire, diagnostics }
}

const closeAll = async (...children) => {
  for (const child of children) {
    try { child.stdin.end() } catch { /* gone */ }
    try { child.kill() } catch { /* gone */ }
  }
}

// ── request / response ─────────────────────────────────────────────────────

{
  const { child, wire } = await openWire({ mode: 'echo' })
  const result = await wire.request('initialize', { clientInfo: { name: 'test' } })
  check('initialize returns codexHome', result.codexHome === 'C:\\Users\\test\\.codex', result)
  check('initialize returns userAgent', typeof result.userAgent === 'string', result)
  await closeAll(child)
}

{
  // A JSON-RPC error must reject with its code, not resolve undefined.
  const { child, wire } = await openWire({ mode: 'error' })
  let caught = null
  try {
    await wire.request('turn/start', {}, 5000)
  } catch (error) {
    caught = error
  }
  check('error response rejects', caught !== null)
  check('error carries the JSON-RPC code', caught?.code === -32603, caught?.code)
  check('error carries the message', typeof caught?.message === 'string' && caught.message.length > 0, caught?.message)
  await closeAll(child)
}

{
  // A request the server never answers must time out rather than hang.
  const { child, wire } = await openWire({ mode: 'silent' })
  let caught = null
  const started = Date.now()
  try {
    await wire.request('thread/start', {}, 300)
  } catch (error) {
    caught = error
  }
  check('unanswered request times out', caught !== null && /did not answer/.test(caught.message), caught?.message)
  check('timeout is prompt', Date.now() - started < 3000, Date.now() - started)
  await closeAll(child)
}

// ── notifications ──────────────────────────────────────────────────────────

{
  const { child, wire } = await openWire({ mode: 'notify' })
  const seen = []
  wire.onNotification('item/agentMessage/delta', (params) => seen.push(params))
  wire.notify('go', {})
  await waitFor(() => seen.length > 0)
  check('notification reaches its handler', seen.length > 0, seen)
  check('notification params survive', seen[0]?.delta === 'hello', seen[0])
  await closeAll(child)
}

{
  // A handler that throws must not take down the stream.
  const { child, wire, diagnostics } = await openWire({ mode: 'notify' })
  wire.onNotification('item/agentMessage/delta', () => { throw new Error('handler bug') })
  wire.notify('go', {})
  await waitFor(() => diagnostics.some((d) => d.kind === 'notification-handler-threw'))
  check('throwing handler is diagnosed', diagnostics.some((d) => d.kind === 'notification-handler-threw'), diagnostics)
  check('stream survives a throwing handler', !wire.inputEnded)
  await closeAll(child)
}

// ── server requests: the failure mode that matters ─────────────────────────

{
  // An unknown method must be answered conservatively, never fail the run.
  const { child, wire, diagnostics } = await openWire({ mode: 'server-request', method: 'item/tool/call' })
  const replies = []
  wire.onServerRequest('item/commandExecution/requestApproval', () => ({ decision: 'accept' }))
  const originalAnswer = wire.answer.bind(wire)
  wire.answer = (id, result) => {
    replies.push(result)
    originalAnswer(id, result)
  }
  wire.notify('go', {})
  await waitFor(() => replies.length > 0)
  check('unknown server request is diagnosed', diagnostics.some((d) => d.kind === 'unsupported-server-request'), diagnostics)
  check('unknown server request is answered', replies.length > 0, replies)
  check('unknown reply grants nothing', replies[0]?.success === false, replies[0])
  check('connection stays usable', !wire.inputEnded)
  // The connection must still serve requests afterwards.
  const after = await wire.request('initialize', {}, 5000).catch((error) => ({ error: String(error) }))
  check('request works after an unknown server request', after?.codexHome !== undefined, after)
  await closeAll(child)
}

{
  // A known method uses its handler, and an async handler is awaited.
  const { child, wire } = await openWire({ mode: 'server-request', method: 'item/commandExecution/requestApproval' })
  const replies = []
  wire.onServerRequest('item/commandExecution/requestApproval', async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
    return { decision: 'acceptForSession' }
  })
  const originalAnswer = wire.answer.bind(wire)
  wire.answer = (id, result) => {
    replies.push(result)
    originalAnswer(id, result)
  }
  wire.notify('go', {})
  await waitFor(() => replies.length > 0)
  check('async handler reply is delivered', replies[0]?.decision === 'acceptForSession', replies)
  await closeAll(child)
}

{
  // Several turns share one process. A handler for another thread defers, and
  // the first handler that returns a concrete reply claims the request.
  const { child, wire } = await openWire({ mode: 'server-request', method: 'item/commandExecution/requestApproval' })
  const replies = []
  wire.onServerRequest('item/commandExecution/requestApproval', () => undefined)
  wire.onServerRequest('item/commandExecution/requestApproval', async () => ({ decision: 'accept' }))
  const originalAnswer = wire.answer.bind(wire)
  wire.answer = (id, result) => {
    replies.push(result)
    originalAnswer(id, result)
  }
  wire.notify('go', {})
  await waitFor(() => replies.length > 0)
  check('a deferred request reaches the next handler', replies[0]?.decision === 'accept', replies)
  check('a claimed request is answered once', replies.length === 1, replies)
  await closeAll(child)
}

{
  // A rejecting handler must still produce an answer, so Codex is not left waiting.
  const { child, wire, diagnostics } = await openWire({ mode: 'server-request', method: 'item/fileChange/requestApproval' })
  const replies = []
  wire.onServerRequest('item/fileChange/requestApproval', () => Promise.reject(new Error('policy said no')))
  const originalAnswer = wire.answer.bind(wire)
  wire.answer = (id, result) => {
    replies.push(result)
    originalAnswer(id, result)
  }
  wire.notify('go', {})
  await waitFor(() => replies.length > 0)
  check('rejected handler still answers', replies.length > 0, replies)
  check('rejected handler answers conservatively', replies[0]?.decision === 'decline', replies[0])
  check('rejection is diagnosed', diagnostics.some((d) => d.kind === 'server-request-rejected'), diagnostics)
  await closeAll(child)
}

// ── malformed input ────────────────────────────────────────────────────────

{
  const { child, wire, diagnostics } = await openWire({ mode: 'garbage' })
  wire.notify('go', {})
  await waitFor(() => diagnostics.some((d) => d.kind === 'unparsable-frame'))
  check('unparsable line is diagnosed', diagnostics.some((d) => d.kind === 'unparsable-frame'), diagnostics)
  check('unparsable line does not close the stream', !wire.inputEnded)
  await closeAll(child)
}

// ── process exit ───────────────────────────────────────────────────────────

{
  // A child that exits mid-request must reject pending callers, not hang.
  const { child, wire } = await openWire({ mode: 'exit' })
  let caught = null
  const pending = wire.request('thread/start', {}, 10_000).catch((error) => { caught = error })
  await new Promise((resolve) => setTimeout(resolve, 200))
  await pending
  check('exit rejects pending requests', caught !== null, caught)
  check('exit message names the stream', /closed its output stream/.test(caught?.message ?? ''), caught?.message)
  check('endedBeforeTerminal is true', wire.endedBeforeTerminal(false))
  check('endedBeforeTerminal is false after a terminal', wire.endedBeforeTerminal(true) === false)
  await closeAll(child)
}

{
  // After the stream ends, new requests must fail fast instead of burning the
  // caller's timeout. Two paths are both correct: rejected upfront when the
  // stream is already known dead, or queued and rejected the moment it ends.
  const { child, wire } = await openWire({ mode: 'exit' })
  // Not a race on the child's output: it exits when it reads a request, so this
  // only lets the connection settle first. Both rejection paths are accepted.
  await new Promise((resolve) => setTimeout(resolve, 300))
  let caught = null
  const started = Date.now()
  try {
    await wire.request('initialize', {}, 5000)
  } catch (error) {
    caught = error
  }
  const elapsed = Date.now() - started
  check('request after exit rejects', caught !== null, caught)
  check('request after exit does not wait for the timeout', elapsed < 1000, { elapsed })
  check(
    'request after exit names the dead stream',
    /not available|closed its output stream/.test(caught?.message ?? ''),
    caught?.message,
  )
  await closeAll(child)
}

// ── CodexProcess ───────────────────────────────────────────────────────────

{
  // The handshake runs once even under concurrent callers.
  const proc = new CodexProcess({
    bin: process.execPath,
    args: [fakeServer, JSON.stringify({ mode: 'echo' })],
    clientName: 'test',
  })
  const [a, b] = await Promise.all([proc.start(), proc.start()])
  check('concurrent start shares one handshake', a.codexHome === b.codexHome, { a: a.codexHome, b: b.codexHome })
  check('process reports alive', proc.alive)
  check('codexHome is captured', proc.codexHome === 'C:\\Users\\test\\.codex', proc.codexHome)
  await proc.dispose(500)
  check('dispose stops the child', !proc.alive)
}

{
  // A failing handshake must not cache the rejection, so a retry can succeed.
  const proc = new CodexProcess({ bin: process.execPath, args: [fakeServer, JSON.stringify({ mode: 'refuse' })] })
  let first = null
  try {
    await proc.start()
  } catch (error) {
    first = error
  }
  check('failed handshake rejects', first !== null)
  check('failed handshake is not cached', proc.initialized === null)
  await proc.dispose(200)
}

{
  // resolveCodexBin returns what spawn needs without a shell: a command plus any
  // prefix arguments. A Windows `.cmd` shim must resolve to its JS entry.
  const node = resolveCodexBin(process.execPath)
  check('explicit path is the command', node?.command === process.execPath, node)
  check('explicit binary needs no prefix', node?.prefix.length === 0, node)
  check('explicit path needs no shell', node?.shell === undefined, node)
  check('missing explicit path is null', resolveCodexBin('C:\\definitely\\not\\here.exe') === null)
  check('empty string uses automatic discovery', describeCodexBin('') === describeCodexBin(null))
  const found = resolveCodexBin(null)
  const bundled = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'
  if (process.platform === 'darwin' && existsSync(bundled)) {
    const path = process.env.PATH
    try {
      process.env.PATH = ''
      check('macOS finds bundled Codex without PATH', describeCodexBin(null) === bundled)
      check('explicit binary wins over desktop', describeCodexBin(process.execPath) === process.execPath)
    } finally {
      if (path === undefined) delete process.env.PATH
      else process.env.PATH = path
    }
  }
  if (found) {
    check('PATH result has a command', typeof found.command === 'string' && found.command.length > 0, found)
    check('PATH result avoids a shell on this host', found.shell !== true || process.platform !== 'win32', found)
    if (found.prefix.length > 0) {
      check('prefix entry exists', existsSync(found.prefix[0]), found.prefix[0])
      check('prefix entry is a script', /\.(mjs|cjs|js)$/i.test(found.prefix[0]), found.prefix[0])
    }
  }
  check('describeCodexBin names the entry', (() => {
    const text = describeCodexBin(null)
    return found ? typeof text === 'string' && text.length > 0 : text === null
  })())
  check('describeCodexBin reports a missing binary', describeCodexBin('C:\\definitely\\not\\here.exe') === null)
}

if (process.platform === 'win32') {
  // Exercise the same npm-shim chain that used to open a second console.
  const root = mkdtempSync(join(tmpdir(), 'bridge shim '))
  try {
    const pkg = join(root, 'node_modules', '@openai', 'codex')
    const target = `${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}-pc-windows-msvc`
    const binary = join(pkg, 'vendor', target, 'bin', 'codex.exe')
    mkdirSync(dirname(binary), { recursive: true })
    mkdirSync(join(pkg, 'bin'), { recursive: true })
    const entry = join(pkg, 'bin', 'codex.js')
    const shim = join(root, 'codex.cmd')
    writeFileSync(shim, '@echo off')
    writeFileSync(entry, '')
    writeFileSync(binary, '')
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@openai/codex', bin: { codex: 'bin/codex.js' } }))
    for (const source of [shim, entry]) {
      const result = resolveCodexBin(source)
      check('npm launcher resolves to the native binary', result?.command === binary, result)
      check('native launch skips Node and shell', result?.prefix.length === 0 && !result?.shell, result)
    }
    rmSync(binary)
    const fallback = resolveCodexBin(shim)
    check('custom or incomplete installs retain the JS fallback', fallback?.command === process.execPath && fallback?.prefix[0] === entry, fallback)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

{
  // Finishing one session must unsubscribe only its own notification listener.
  const { child, wire } = await openWire({ mode: 'echo' })
  const seen = []
  const remove = wire.onNotification('sample', () => seen.push('first'))
  wire.onNotification('sample', () => seen.push('second'))
  wire.route({ method: 'sample', params: {} })
  remove()
  wire.route({ method: 'sample', params: {} })
  check('listeners are independent', seen.join(',') === 'first,second,second', seen)
  await closeAll(child)
}

// ── conservative replies ───────────────────────────────────────────────────

{
  check('command approval declines', conservativeReply('item/commandExecution/requestApproval').decision === 'decline')
  check('file approval declines', conservativeReply('item/fileChange/requestApproval').decision === 'decline')
  check('legacy approvals decline', conservativeReply('applyPatchApproval').decision === 'decline')
  check('permissions grant nothing', (() => {
    const reply = conservativeReply('item/permissions/requestApproval')
    return Object.keys(reply.permissions).length === 0 && reply.scope === 'turn'
  })())
  check('user input answers nothing', Object.keys(conservativeReply('item/tool/requestUserInput').answers).length === 0)
  check('elicitation declines', conservativeReply('mcpServer/elicitation/request').action === 'decline')
  check('tool call fails explicitly', conservativeReply('item/tool/call').success === false)
  check('unknown method returns an empty object', Object.keys(conservativeReply('something/new')).length === 0)
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('wire: all checks passed')
