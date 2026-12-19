// Agent templates, readiness checks, and the login launcher: pure unit tests
// with injected command/probe fakes, so nothing is installed or billed.
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  AGENT_TEMPLATES,
  templateForAgent,
  deriveAgentStatus,
  runAgentCheck,
  isLoginError,
  resolveProgram,
  runCommand,
  openLoginTerminal,
  checkAgentInput,
  loginCommandFor,
  agentSignatureOf,
  probeMinimaxOAuth,
  loginStateFromStatusRun,
  accountSelectionOf,
} from '../lib/acp/agent-check.mjs'
import { MAX_AGENT_CHECKS, readAgentChecks, writeAgentCheck } from '../lib/acp/check-store.mjs'

let checks = 0
const check = (label, condition, detail) => {
  checks++
  if (!condition) throw new Error(`FAIL ${label}${detail === undefined ? '' : ` -> ${JSON.stringify(detail)}`}`)
}
const ok = (label, fn) => Promise.resolve().then(fn).then(() => { checks++; }, (error) => { throw new Error(`FAIL ${label}: ${error.stack ?? error}`) })

// ── template catalog ───────────────────────────────────────────────────────
for (const id of ['codex', 'codex-acp', 'claude-code', 'antigravity', 'kimi-code', 'minimax-code', 'grok-build', 'qoder-cli', 'qoder-cn']) {
  check(`catalog has ${id}`, AGENT_TEMPLATES.some((entry) => entry.id === id))
}
const minimax = AGENT_TEMPLATES.find((entry) => entry.id === 'minimax-code')
check('templates carry command and args', minimax.command === 'mcode' && minimax.args.join(' ') === 'acp', minimax)
check('MiniMax template carries install and login hints', typeof minimax.installUrl === 'string' && typeof minimax.loginCommand === 'string')
check('templates stay immutable', Object.isFrozen(minimax) && Object.isFrozen(minimax.args))
check('explicit template wins', templateForAgent({ template: 'antigravity', command: 'whatever', args: [] })?.id === 'antigravity')
check('pre-template configs match by command line',
  templateForAgent({ command: 'mcode', args: ['acp'] })?.id === 'minimax-code')
check('pre-template configs with an absolute command path still match',
  templateForAgent({ command: 'C:\\Program Files\\MiniMax\\mcode.cmd', args: ['acp'] })?.id === 'minimax-code')
check('edited commands fall back to no template',
  templateForAgent({ command: 'mcode', args: ['--other'] }) === null)
check('explicit template survives command edits',
  templateForAgent({ template: 'minimax-code', command: 'mcode-custom', args: ['x'] })?.id === 'minimax-code')
check('native Codex template is marked native',
  AGENT_TEMPLATES.find((entry) => entry.id === 'codex')?.kind === 'native')
check('login command comes from the template',
  loginCommandFor({ template: 'minimax-code', command: 'mcode' }) === 'mcode login')
check('custom agents have no login command', loginCommandFor({ command: 'my-agent', args: [] }) === null)

// ── input validation ───────────────────────────────────────────────────────
check('invalid agent payloads are rejected', checkAgentInput(null) === null && checkAgentInput({ id: 'x', command: '' }) === null && checkAgentInput({ id: '', command: 'x' }) === null)
{
  const parsed = checkAgentInput({ id: ' x ', name: 'X', command: ' mcode ', args: ['acp', 7], env: { A: '1', B: 2 }, template: 'minimax-code' })
  check('payload validation trims and keeps string fields',
    parsed.id === 'x' && parsed.command === 'mcode' && parsed.args.length === 1 && parsed.env.A === '1' && !('B' in parsed.env) && parsed.template === 'minimax-code', parsed)
}

{
  const command = '/Applications/Codex Test.app/Contents/Resources/codex-cli/bin/codex'
  const env = { CODEX_HOME: '/Users/Test Account/.codex' }
  const native = checkAgentInput({ id: 'codex-native', template: 'codex', command, env })
  check('native login quotes the bundled path', loginCommandFor(native, { platform: 'darwin' }) === `'${command}' login`)
  check('native login quotes Windows npm shims', loginCommandFor({ ...native, command: 'C:\\Program Files\\codex.cmd' },
    { platform: 'win32' }) === '"C:\\Program Files\\codex.cmd" login')
  check('native login accepts PATH', loginCommandFor({ ...native, command: 'codex' }) === 'codex login')
  for (const bad of ['codex && calc', 'C:\\%TEMP%\\codex.cmd', '/bad\nname/codex', '/bin/sh', '/tmp/$(echo x)/codex']) {
    const input = { ...native, command: bad }
    check('reject unsafe native commands', !checkAgentInput(input) && !loginCommandFor(input))
  }
  check('reject injected options and environment', !checkAgentInput({ ...native, args: ['--unsafe'] })
    && !checkAgentInput({ ...native, env: { ComSpec: 'unsafe' } }))
  const calls = []
  let signedIn = true
  let failed = false
  const options = {
    resolve: () => command,
    probe: () => assert.fail('native checks must not use ACP'),
    run: async ([bin, ...args], opts) => {
      assert.equal(bin, command)
      assert.deepEqual(opts.env, env)
      calls.push(args)
      if (args[0] === '--version') return { code: 0, stdout: 'codex-cli 0.167.0' }
      if (args[0] === 'login') return signedIn ? { code: 0, stderr: 'Logged in using ChatGPT' } : { code: 1, stderr: 'Not logged in' }
      return failed ? { code: null, timedOut: true, error: 'timed out' } : { code: 0, stdout: 'OK\n' }
    },
  }
  const detected = await runAgentCheck(native, options)
  assert.deepEqual(calls, [['--version'], ['login', 'status']])
  check('native detects without a prompt', detected.status === 'ready' && !detected.probe && !detected.test)
  options.test = true
  signedIn = false
  const out = await runAgentCheck(native, options)
  check('native skips signed-out test', out.status === 'needs-login' && !out.test && calls.length === 4)
  signedIn = true
  const passed = await runAgentCheck(native, options)
  check('native test uses read-only ephemeral exec', passed.status === 'ready' && !passed.probe && passed.test.reply === 'OK'
    && calls.at(-1).join(' ').startsWith('exec --sandbox read-only --ephemeral --skip-git-repo-check '))
  failed = true
  const error = await runAgentCheck(native, options)
  check('native timeout fails the test', error.status === 'failed' && error.test.error === 'timed out')
}

// ── login error classification ─────────────────────────────────────────────
check('auth errors are recognised',
  ['Please log in first', 'Authentication required', 'HTTP 401 Unauthorized', 'not logged in', '请先登录'].every(isLoginError))
check('ordinary failures are not auth errors', !isLoginError('handshake exploded') && !isLoginError('timed out'))

// ── program resolution ─────────────────────────────────────────────────────
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-check-path-'))
  try {
    writeFileSync(join(dir, 'fake-agent.cmd'), '@echo off\r\n')
    const found = resolveProgram('fake-agent', { PATH: dir, PATHEXT: '.CMD' }, { platform: 'win32' })
    check('Windows PATH/PATHEXT lookup finds a .cmd shim', typeof found === 'string' && found.toLowerCase().endsWith('fake-agent.cmd'), found)
    check('missing commands resolve to null', resolveProgram('definitely-not-there', { PATH: dir }, { platform: 'win32' }) === null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// ── runCommand ─────────────────────────────────────────────────────────────
await ok('runCommand collects output from a real child', async () => {
  const out = await runCommand([process.execPath, '-e', "process.stdout.write('hello')"], { timeoutMs: 5_000 })
  check('real child stdout', out.code === 0 && out.stdout === 'hello', out)
  check('real child no error', out.error === null && out.timedOut === false, out)
})

// ── check results and status mapping ───────────────────────────────────────
const runner = (handler) => async (argv, opts) => {
  const result = await handler(argv, opts)
  return { code: 0, stdout: '', stderr: '', timedOut: false, error: null, ...result }
}
{
  const seen = []
  const agent = { id: 'minimax-code', template: 'minimax-code', command: 'mcode', args: ['acp'], env: {} }
  const emptyHome = mkdtempSync(join(tmpdir(), 'demiurge-check-empty-home-'))
  const checkResult = await runAgentCheck(agent, {
    resolve: () => '/fake/mcode',
    run: runner((argv) => { seen.push(argv); return { stdout: 'MiniMax Code 1.2.3\n' } }),
    probe: async (_agent, opts) => ({ ok: true, connected: true, models: 3, testRequested: opts.test }),
    homeDir: emptyHome,
  })
  rmSync(emptyHome, { recursive: true, force: true })
  check('program version is read from --version', seen.length === 1 && seen[0].join(' ') === 'mcode --version' && checkResult.program.version === 'MiniMax Code 1.2.3', { seen, version: checkResult.program.version })
  check('successful handshake is ready', checkResult.status === 'ready' && checkResult.probe.ok === true && checkResult.probe.models === 3, checkResult)
  check('unknown login state stays unknown', checkResult.login.state === 'unknown')
}
{
  const seen = []
  const agent = { id: 'agy', template: 'antigravity', command: 'agy', args: ['acp'], env: {} }
  const checkResult = await runAgentCheck(agent, {
    resolve: () => '/fake/agy',
    run: runner((argv) => {
      seen.push(argv)
      if (argv.includes('--status')) return { code: 1, stdout: '', stderr: 'not signed in\n' }
      return { stdout: 'agy 0.4.2\n' }
    }),
    probe: async () => ({ ok: true, connected: true, models: 2 }),
  })
  check('template statusArgs are used for sign-in state', seen.some((argv) => argv.join(' ') === 'agy login --status'), seen)
  check('exit 1 from login status means needs-login', checkResult.login.state === 'no' && checkResult.status === 'needs-login', checkResult)
  check('statusArgs do not replace the version read', seen[0].join(' ') === 'agy --version', seen)
}
{
  const agent = { id: 'x', command: '/fake/x', args: [], env: {} }
  const missing = await runAgentCheck(agent, { resolve: () => null, probe: async () => { throw new Error('should not run') } })
  check('missing program short-circuits the probe', missing.status === 'not-installed' && missing.program.found === false && missing.probe === null, missing)
}
{
  const agent = { id: 'x', command: '/fake/x', args: [], env: {} }
  const failed = await runAgentCheck(agent, {
    resolve: () => '/fake/x',
    run: runner(() => ({ stdout: 'x 1.0\n' })),
    probe: async () => ({ ok: false, connected: false, error: 'handshake exploded' }),
  })
  check('non-auth handshake failure is failed', failed.status === 'failed' && failed.login.state === 'unknown' && failed.probe.error === 'handshake exploded', failed)
}
{
  const agent = { id: 'x', command: '/fake/x', args: [], env: {} }
  const auth = await runAgentCheck(agent, {
    resolve: () => '/fake/x',
    run: runner(() => ({ stdout: 'x 1.0\n' })),
    probe: async () => ({ ok: false, connected: false, error: 'Please log in first' }),
  })
  check('auth handshake failure becomes needs-login', auth.status === 'needs-login' && auth.login.state === 'no', auth)
}

// ── test run ───────────────────────────────────────────────────────────────
{
  let calledWith = null
  const agent = { id: 'x', command: '/fake/x', args: [], env: {} }
  const passed = await runAgentCheck(agent, {
    test: true,
    resolve: () => '/fake/x',
    run: runner(() => ({ stdout: 'x 1.0\n' })),
    probe: async (_agent, opts) => { calledWith = opts.test; return { ok: true, connected: true, models: 1, reply: 'ok', stopReason: 'end_turn', durationMs: 42 } },
  })
  check('test action forwards test:true to the probe', calledWith === true)
  check('passed test is ready and keeps the reply', passed.status === 'ready' && passed.test.state === 'passed' && passed.test.reply === 'ok' && passed.test.durationMs === 42, passed)
}
{
  const failed = await runAgentCheck({ id: 'x', command: '/fake/x', args: [], env: {} }, {
    test: true,
    resolve: () => '/fake/x',
    run: runner(() => ({ stdout: 'x 1.0\n' })),
    probe: async () => ({ ok: false, connected: true, error: 'Authentication required: no API key' }),
  })
  check('test auth failure is needs-login',
    failed.status === 'needs-login' && failed.test.state === 'failed' && failed.test.loginRequired === true, failed)
}
{
  const failed = await runAgentCheck({ id: 'x', command: '/fake/x', args: [], env: {} }, {
    test: true,
    resolve: () => '/fake/x',
    run: runner(() => ({ stdout: 'x 1.0\n' })),
    probe: async () => ({ ok: false, connected: true, error: 'model not supported' }),
  })
  check('test model failure is failed', failed.status === 'failed' && failed.test.loginRequired === false, failed)
}
{
  const noProbe = await runAgentCheck({ id: 'x', command: '/fake/x', args: [], env: {} }, {
    test: true,
    resolve: () => '/fake/x',
    run: runner(() => ({ stdout: 'x 1.0\n' })),
  })
  check('test without an ACP runtime fails readably', noProbe.status === 'failed' && /unavailable/.test(noProbe.test.error), noProbe)
}
check('deriveAgentStatus is pure', deriveAgentStatus(null) === 'untested' && deriveAgentStatus({ program: { found: false } }) === 'not-installed')

// ── login launcher ─────────────────────────────────────────────────────────
{
  const calls = []
  const spawnImpl = (command, args, options) => {
    calls.push({ command, args, options })
    const child = new EventEmitter()
    child.unref = () => {}
    setImmediate(() => child.emit('spawn'))
    return child
  }
  const win = await openLoginTerminal('mcode login', { platform: 'win32', spawnImpl, env: { ComSpec: 'cmd.exe' } })
  check('Windows login opens cmd with the template login command',
    win.ok === true && calls[0].command === 'cmd.exe' && calls[0].args.join(' ').includes('mcode login'), calls[0])
  const mac = await openLoginTerminal('agy login', { platform: 'darwin', spawnImpl })
  check('macOS login uses Terminal via osascript',
    mac.ok === true && calls[1].command === 'osascript' && calls[1].args.join(' ').includes('agy login'), calls[1])
  const failSpawn = () => { const child = new EventEmitter(); child.unref = () => {}; setImmediate(() => child.emit('error', new Error('no terminal'))); return child }
  const failed = await openLoginTerminal('mcode login', { platform: 'linux', spawnImpl: failSpawn })
  check('terminal launch failures are reported', failed.ok === false && /no terminal/.test(failed.error), failed)
  const empty = await openLoginTerminal('', { spawnImpl })
  check('empty login command is rejected', empty.ok === false)
}


// ── check signatures and persisted store ──────────────────────────────────
check('check signatures normalise trim and environment order',
  agentSignatureOf({ template: '', command: ' mcode ', args: ['acp'], env: { B: '2', A: '1' } })
  === agentSignatureOf({ template: null, command: 'mcode', args: ['acp'], env: { A: '1', B: '2' } }))
check('check signatures change with each launch field',
  agentSignatureOf({ command: 'mcode' }) !== agentSignatureOf({ command: 'mcode', template: 'minimax-code' })
  && agentSignatureOf({ command: 'mcode', args: ['acp'] }) !== agentSignatureOf({ command: 'mcode', args: [] })
  && agentSignatureOf({ command: 'mcode', env: { A: '1' } }) !== agentSignatureOf({ command: 'mcode', env: { A: '2' } }))
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-check-store-'))
  try {
    const file = join(dir, 'nested', 'agent-checks.json')
    check('a missing check store reads as empty', Object.keys(readAgentChecks(file)).length === 0)
    check('a check is stored and read back', writeAgentCheck(file, 'sig-a', { status: 'ready', at: 't1' })
      && readAgentChecks(file)['sig-a']?.status === 'ready')
    writeAgentCheck(file, 'sig-a', { status: 'needs-login', at: 't2' })
    writeAgentCheck(file, 'sig-b', { status: 'not-installed', at: 't3' })
    const read = readAgentChecks(file)
    check('the latest result replaces the same signature', read['sig-a']?.status === 'needs-login' && read['sig-b']?.status === 'not-installed', read)
    for (let index = 0; index < MAX_AGENT_CHECKS + 4; index++) {
      writeAgentCheck(file, `many-${index}`, { status: 'ready', at: String(index) })
    }
    const capped = readAgentChecks(file)
    check('the store keeps at most MAX_AGENT_CHECKS entries',
      Object.keys(capped).length === MAX_AGENT_CHECKS && !('sig-a' in capped) && `many-${MAX_AGENT_CHECKS + 3}` in capped,
      Object.keys(capped).length)
    writeFileSync(file, '{ broken json', 'utf8')
    check('a corrupt store reads as empty instead of failing', Object.keys(readAgentChecks(file)).length === 0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// ── sign-in status: Qoder's JSON status command ───────────────────────────
{
  const seen = []
  const agent = { id: 'qoder-cn', template: 'qoder-cn', command: 'qoderclicn', args: ['--acp'], env: {} }
  const qoderRun = (statusJson, statusCode = 0) => runner((argv) => {
    seen.push(argv)
    if (argv.includes('status')) return { code: statusCode, stdout: statusJson, stderr: '' }
    return { code: 0, stdout: '1.1.113\n', stderr: '' }
  })
  const signedIn = await runAgentCheck(agent, {
    resolve: () => '/fake/qoderclicn',
    run: qoderRun('{"logged_in":true,"username":"alice","version":"1.1.113"}'),
    probe: async () => ({ ok: true, connected: true, models: 15 }),
  })
  check('Qoder status JSON reports who is signed in',
    signedIn.login.state === 'yes' && signedIn.login.detail === 'Signed in as alice' && signedIn.status === 'ready', signedIn)
  check('Qoder status command uses the JSON output flag',
    seen.some((argv) => argv.join(' ') === 'qoderclicn status --output json'), seen)
  check('Qoder templates use the status JSON probe',
    AGENT_TEMPLATES.filter((entry) => entry.id.startsWith('qoder-')).every((entry) => entry.statusArgs?.join(' ') === 'status --output json'))

  const signedOut = await runAgentCheck(agent, {
    resolve: () => '/fake/qoderclicn',
    run: qoderRun('{"logged_in":false,"version":"1.1.113"}'),
    probe: async () => ({ ok: true, connected: true, models: 15 }),
  })
  check('Qoder status JSON logged_in:false requires sign-in even when the ACP handshake works',
    signedOut.login.state === 'no' && signedOut.login.detail === 'not signed in' && signedOut.status === 'needs-login', signedOut)
}
check('JSON status also understands authenticated/username shapes',
  loginStateFromStatusRun({ code: 0, stdout: '{"authenticated":true,"username":"bob"}', stderr: '' }).state === 'yes'
  && loginStateFromStatusRun({ code: 0, stdout: '{"authenticated":true,"username":"bob"}', stderr: '' }).detail === 'Signed in as bob'
  && loginStateFromStatusRun({ code: 0, stdout: '{"logged_in":false,"message":"token expired"}', stderr: '' }).detail === 'token expired')
check('text status commands fall back to exit codes',
  loginStateFromStatusRun({ code: 0, stdout: 'Signed in as x\n', stderr: '' }).state === 'yes'
  && loginStateFromStatusRun({ code: 1, stdout: '', stderr: 'not signed in\n' }).state === 'no'
  && loginStateFromStatusRun({ code: null, stdout: '', stderr: '', error: 'timed out after 10ms' }).state === 'unknown')

// ── sign-in status: MiniMax's OAuth store ──────────────────────────────────
{
  const home = mkdtempSync(join(tmpdir(), 'demiurge-minimax-home-'))
  const writeState = (dataDir, region, state, buildEnv = 'prod') => {
    const dir = join(home, dataDir, 'auth', buildEnv, region, 'mcode-public')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'auth-state.json'), JSON.stringify({ schemaVersion: 2, storeKind: 'file', clientId: 'mcode-public', buildEnv, region, ...state }))
  }
  const writeRegion = (dataDir, region) => {
    const dir = join(home, dataDir, 'preferences')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'mcode-region.json'), JSON.stringify({ version: 1, regions: { prod: region } }))
  }
  try {
    const agent = { id: 'minimax-code', template: 'minimax-code', command: 'mcode', args: ['acp'], env: {} }
    check('MiniMax template uses the OAuth state probe',
      AGENT_TEMPLATES.find((entry) => entry.id === 'minimax-code')?.loginProbe === 'minimax-oauth')
    check('no MiniMax auth state means unknown', probeMinimaxOAuth(agent, { homeDir: home }).state === 'unknown')
    writeState('.minimax', 'cn', { status: 'authenticated', expiresAtMs: Date.now() + 3_600_000 })
    writeRegion('.minimax', 'cn')
    const signedIn = await runAgentCheck(agent, {
      resolve: () => '/fake/mcode',
      run: runner(() => ({ code: 0, stdout: '0.8.6\n' })),
      probe: async () => ({ ok: true, connected: true, models: 5 }),
      homeDir: home,
    })
    check('MiniMax authenticated auth-state reports signed in',
      signedIn.login.state === 'yes' && /MiniMax OAuth/.test(signedIn.login.detail) && signedIn.status === 'ready', signedIn)
    check('MiniMax direct probe reads the default profile', probeMinimaxOAuth(agent, { homeDir: home }).state === 'yes')

    writeState('.minimax-work', 'en', { status: 'authenticated', expiresAtMs: Date.now() + 3_600_000 })
    writeRegion('.minimax-work', 'en')
    const profileAgent = { ...agent, args: ['acp', '--profile', 'work'] }
    check('MiniMax --profile selects ~/.minimax-<name>', probeMinimaxOAuth(profileAgent, { homeDir: home }).state === 'yes')
    check('MiniMax --profile=<name> also selects its own store',
      probeMinimaxOAuth({ ...agent, args: ['acp', '--profile=work'] }, { homeDir: home }).state === 'yes')

    writeState('.minimax', 'cn', { status: 'authenticated', expiresAtMs: Date.now() - 1_000 })
    check('an expired MiniMax OAuth session needs sign-in',
      probeMinimaxOAuth(agent, { homeDir: home }).state === 'no'
      && /expired/.test(probeMinimaxOAuth(agent, { homeDir: home }).detail))
    writeState('.minimax', 'cn', { status: 'anonymous' })
    check('an anonymous MiniMax auth-state is signed out',
      probeMinimaxOAuth(agent, { homeDir: home }).state === 'no')
    writeState('.minimax', 'cn', { status: 'authorizing' })
    check('an in-progress MiniMax auth-state stays unknown',
      probeMinimaxOAuth(agent, { homeDir: home }).state === 'unknown')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}


// ── one provider = one account ─────────────────────────────────────────────
{
  const minimax = AGENT_TEMPLATES.find((entry) => entry.id === 'minimax-code')
  const qoder = AGENT_TEMPLATES.find((entry) => entry.id === 'qoder-cn')
  const agy = AGENT_TEMPLATES.find((entry) => entry.id === 'antigravity')
  const codexAcp = AGENT_TEMPLATES.find((entry) => entry.id === 'codex-acp')
  check('MiniMax and Qoder templates declare account isolation options',
    minimax?.account?.kind === 'profile' && minimax.account.option === '--profile'
    && qoder?.account?.kind === 'config-dir' && qoder.account.option === '--config-dir')
  check('templates without account isolation stay marked as shared',
    !AGENT_TEMPLATES.find((entry) => entry.id === 'claude-code')?.account
    && !AGENT_TEMPLATES.find((entry) => entry.id === 'kimi-code')?.account
    && !AGENT_TEMPLATES.find((entry) => entry.id === 'grok-build')?.account)
  check('Antigravity and Codex ACP declare isolated-home accounts',
    agy?.account?.kind === 'isolated-home' && agy.account.homeEnvKeys.join(',') === 'HOME,USERPROFILE'
    && agy.account.extraEnv?.AGY_CLI_FORCE_FILE_TOKEN_STORAGE === '1'
    && codexAcp?.account?.kind === 'isolated-home' && codexAcp.account.alwaysIsolated === true
    && codexAcp.account.homeEnvKeys.join(',') === 'CODEX_HOME'
    && codexAcp.statusCommand?.join(' ') === 'codex login status'
    && Object.isFrozen(agy.account.homeEnvKeys))
  check('old configs with an added account option still match their template',
    templateForAgent({ command: 'mcode', args: ['acp', '--profile', 'work'] })?.id === 'minimax-code'
    && templateForAgent({ command: 'qoderclicn', args: ['--config-dir', 'C:/acc', '--acp'] })?.id === 'qoder-cn'
    && templateForAgent({ command: 'qoderclicn', args: ['--config-dir=C:/acc', '--acp'] })?.id === 'qoder-cn')
  const profileAgent = { id: 'minimax-code-2', template: 'minimax-code', command: 'mcode', args: ['acp', '--profile', 'minimax-code-2'], env: {} }
  const qoderAgent = { id: 'qoder-cn-2', template: 'qoder-cn', command: 'qoderclicn', args: ['--config-dir', 'C:/Users/A B/.dsh/backend-bridge/accounts/qoder-cn-2', '--acp'], env: {} }
  check('MiniMax account option is parsed from arguments',
    JSON.stringify(accountSelectionOf(profileAgent)) === JSON.stringify({ kind: 'profile', option: '--profile', value: 'minimax-code-2' })
    && accountSelectionOf({ ...profileAgent, args: ['acp', '--profile=work'] })?.value === 'work'
    && accountSelectionOf({ ...profileAgent, args: ['acp'] }) === null)
  check('Qoder account option is parsed from arguments',
    accountSelectionOf(qoderAgent)?.value === 'C:/Users/A B/.dsh/backend-bridge/accounts/qoder-cn-2'
    && accountSelectionOf({ ...qoderAgent, args: ['--config-dir=C:/acc', '--acp'] })?.value === 'C:/acc')
  check('the default account has no selection option', accountSelectionOf({ command: 'mcode', args: ['acp'] }) === null)
  check('login for an isolated MiniMax account uses its own profile',
    loginCommandFor(profileAgent) === 'mcode login --profile minimax-code-2')
  check('login for an isolated Qoder account uses its own config directory',
    loginCommandFor(qoderAgent, { platform: 'win32' }) === 'qoderclicn --config-dir "C:/Users/A B/.dsh/backend-bridge/accounts/qoder-cn-2"'
    && loginCommandFor({ ...qoderAgent, args: ['--config-dir', 'C:/acc/qoder-cn-2', '--acp'] }, { platform: 'win32' }) === 'qoderclicn --config-dir C:/acc/qoder-cn-2')
  check('POSIX login quoting protects paths with spaces',
    loginCommandFor(qoderAgent, { platform: 'linux' }) === "qoderclicn --config-dir 'C:/Users/A B/.dsh/backend-bridge/accounts/qoder-cn-2'")
  check('default accounts keep the template login command unchanged',
    loginCommandFor({ template: 'minimax-code', command: 'mcode', args: ['acp'], env: {} }) === 'mcode login'
    && loginCommandFor({ template: 'qoder-cn', command: 'qoderclicn', args: ['--acp'], env: {} }) === 'qoderclicn')
  check('account signatures differ from the default account',
    agentSignatureOf({ command: 'mcode', args: ['acp'] }) !== agentSignatureOf({ command: 'mcode', args: ['acp', '--profile', 'minimax-code-2'] })
    && agentSignatureOf({ command: 'qoderclicn', args: ['--acp'] }) !== agentSignatureOf(qoderAgent))
  const agyAgent = {
    id: 'antigravity-2', template: 'antigravity', command: 'agy', args: ['acp'],
    env: { HOME: 'C:/acc/antigravity-2', USERPROFILE: 'C:/acc/antigravity-2', AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1' },
  }
  const codexAgent = { id: 'codex-acp', template: 'codex-acp', command: 'codex-acp', args: [], env: { CODEX_HOME: 'C:/acc/codex-acp' } }
  check('isolated-home account selection comes from the provider environment',
    accountSelectionOf(agyAgent)?.kind === 'isolated-home' && accountSelectionOf(agyAgent)?.value === 'C:/acc/antigravity-2'
    && accountSelectionOf(codexAgent)?.value === 'C:/acc/codex-acp'
    && accountSelectionOf({ ...codexAgent, env: {} }) === null
    && accountSelectionOf({ template: 'antigravity', command: 'agy', args: ['acp'], env: {} }) === null)
  check('isolated-home accounts have distinct signatures and plain login commands',
    agentSignatureOf(agyAgent) !== agentSignatureOf({ command: 'agy', args: ['acp'], env: {} })
    && agentSignatureOf(codexAgent) !== agentSignatureOf({ command: 'codex-acp', args: [], env: {} })
    && loginCommandFor(codexAgent) === 'codex login' && loginCommandFor(agyAgent) === 'agy login')
}
{
  // Status probing must target the same isolated account, not the default.
  const seen = []
  const qoderAgent = { id: 'qoder-cn-2', template: 'qoder-cn', command: 'qoderclicn', args: ['--config-dir', 'C:/acc/qoder-cn-2', '--acp'], env: {} }
  const out = await runAgentCheck(qoderAgent, {
    resolve: () => '/fake/qoderclicn',
    run: runner((argv) => {
      seen.push(argv)
      if (argv.includes('status')) return { stdout: '{"logged_in":false,"version":"1.1.113"}', stderr: '' }
      return { stdout: '1.1.113\n', stderr: '' }
    }),
    probe: async () => ({ ok: true, connected: true, models: 1 }),
  })
  check('Qoder status for an isolated account passes its config directory',
    seen.some((argv) => argv.join(' ') === 'qoderclicn --config-dir C:/acc/qoder-cn-2 status --output json'), seen)
  check('an unsigned isolated Qoder account reports needs-login despite a handshake',
    out.login.state === 'no' && out.status === 'needs-login', out)
}
{
  // A MiniMax profile account reads only its own profile's status file.
  const home = mkdtempSync(join(tmpdir(), 'demiurge-minimax-account-'))
  try {
    const dir = join(home, '.minimax-work', 'auth', 'prod', 'cn', 'mcode-public')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'auth-state.json'), JSON.stringify({
      schemaVersion: 2, status: 'authenticated', storeKind: 'file', clientId: 'mcode-public', buildEnv: 'prod', region: 'cn', expiresAtMs: Date.now() + 3_600_000,
    }))
    const profileAgent = { id: 'minimax-code-2', template: 'minimax-code', command: 'mcode', args: ['acp', '--profile', 'minimax-code-2'], env: {} }
    check('a MiniMax account without its own profile file is not the default account',
      probeMinimaxOAuth({ template: 'minimax-code', command: 'mcode', args: ['acp'], env: {} }, { homeDir: home }).state === 'unknown')
    check('MiniMax profile probing stays isolated per account name',
      probeMinimaxOAuth({ ...profileAgent, args: ['acp', '--profile', 'other'] }, { homeDir: home }).state === 'unknown')
    const workDir = join(home, '.minimax-minimax-code-2', 'auth', 'prod', 'cn', 'mcode-public')
    mkdirSync(workDir, { recursive: true })
    writeFileSync(join(workDir, 'auth-state.json'), JSON.stringify({
      schemaVersion: 2, status: 'authenticated', storeKind: 'file', clientId: 'mcode-public', buildEnv: 'prod', region: 'cn', expiresAtMs: Date.now() + 3_600_000,
    }))
    const checkResult = await runAgentCheck(profileAgent, {
      resolve: () => '/fake/mcode',
      run: runner(() => ({ stdout: '0.8.6\n' })),
      probe: async () => ({ ok: true, connected: true, models: 5 }),
      homeDir: home,
    })
    check('MiniMax isolated profile reports its own signed-in account',
      checkResult.login.state === 'yes' && checkResult.status === 'ready', checkResult)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
}
{
  // Codex ACP providers own a CODEX_HOME; login is checked through the Codex
  // CLI under that environment, never against the native default home.
  const env = { CODEX_HOME: 'C:/acc/codex-acp' }
  const agent = { id: 'codex-acp', template: 'codex-acp', command: 'codex-acp', args: [], env }
  const seen = []
  const makeRunner = (loggedIn) => async (argv, opts) => {
    seen.push({ argv, env: opts.env })
    const line = argv.join(' ')
    if (line === 'codex login status') {
      return loggedIn
        ? { code: 0, stdout: '', stderr: 'Logged in using ChatGPT\n' }
        : { code: 1, stdout: '', stderr: 'Not logged in\n' }
    }
    if (line === 'codex-acp --version') return { code: 0, stdout: '@agentclientprotocol/codex-acp 2.16.1\n', stderr: '' }
    return { code: 0, stdout: '', stderr: '' }
  }
  const signedOut = await runAgentCheck(agent, {
    resolve: () => '/fake/codex-acp',
    run: makeRunner(false),
    probe: async () => ({ ok: false, connected: false, error: 'Authentication required' }),
  })
  check('Codex ACP login status is read from the Codex CLI with the provider CODEX_HOME',
    seen.some((call) => call.argv.join(' ') === 'codex login status' && call.env.CODEX_HOME === 'C:/acc/codex-acp'),
    seen)
  check('an unsigned Codex ACP account is needs-login', signedOut.login.state === 'no' && signedOut.status === 'needs-login', signedOut)
  const signedIn = await runAgentCheck(agent, {
    resolve: () => '/fake/codex-acp',
    run: makeRunner(true),
    probe: async () => ({ ok: true, connected: true, models: 53 }),
  })
  check('a signed-in Codex ACP account is ready',
    signedIn.login.state === 'yes' && String(signedIn.program.version).includes('2.16.1') && signedIn.status === 'ready', signedIn)
}
{
  // Antigravity's isolated account runs its status probe under private HOME/USERPROFILE.
  const env = { HOME: 'C:/acc/antigravity-2', USERPROFILE: 'C:/acc/antigravity-2', AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1' }
  const agent = { id: 'antigravity-2', template: 'antigravity', command: 'agy', args: ['acp'], env }
  const seen = []
  const out = await runAgentCheck(agent, {
    resolve: () => '/fake/agy',
    run: async (argv, opts) => {
      seen.push({ argv, env: opts.env })
      if (argv.join(' ') === 'agy login --status') return { code: 1, stdout: '', stderr: 'Error: not signed in', timedOut: false, error: null }
      return { code: 0, stdout: '1.5.29\n', stderr: '', timedOut: false, error: null }
    },
    probe: async () => ({ ok: false, connected: false, error: 'Login required' }),
  })
  check('Antigravity status probe carries the isolated account environment',
    seen.some((call) => call.argv.join(' ') === 'agy login --status'
      && call.env.HOME === 'C:/acc/antigravity-2' && call.env.USERPROFILE === 'C:/acc/antigravity-2'
      && call.env.AGY_CLI_FORCE_FILE_TOKEN_STORAGE === '1'), seen)
  check('an unsigned isolated Antigravity account is needs-login', out.login.state === 'no' && out.status === 'needs-login', out)
}
{
  // Login terminals must inherit the provider's isolated environment.
  const calls = []
  const spawnImpl = (command, args, options) => {
    calls.push({ command, args, options })
    const child = new EventEmitter()
    child.unref = () => {}
    setImmediate(() => child.emit('spawn'))
    return child
  }
  const overrides = { CODEX_HOME: 'C:/acc/codex-acp' }
  const win = await openLoginTerminal('codex login', {
    platform: 'win32', spawnImpl, env: { ComSpec: 'cmd.exe', HOME: '/default' }, envOverrides: overrides,
  })
  check('Windows login passes account environment to the new terminal',
    win.ok === true && calls[0].options.env.CODEX_HOME === 'C:/acc/codex-acp'
    && calls[0].options.env.HOME === '/default' && !calls[0].args.join(' ').includes('CODEX_HOME'), calls[0])
  const linux = await openLoginTerminal('codex login', {
    platform: 'linux', spawnImpl, env: { HOME: '/default' },
    envOverrides: { HOME: '/home/a b/antigravity-2', AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1', 'BAD-KEY': 'x' },
  })
  const linuxArgs = calls[1].args.join(' ')
  check('POSIX login exports account environment inside the terminal command',
    linux.ok === true && calls[1].options.env.HOME === '/home/a b/antigravity-2'
    && linuxArgs.includes("env HOME='/home/a b/antigravity-2' AGY_CLI_FORCE_FILE_TOKEN_STORAGE='1' codex login")
    && !linuxArgs.includes('BAD-KEY'), calls[1])
}

console.log(`agent-check: ${checks} checks passed`)
