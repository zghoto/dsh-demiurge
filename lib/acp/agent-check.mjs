// Optional readiness check for configured ACP agents: is the program there,
// which version is it, is a login state observable, and does one tiny ACP
// session (optionally one prompt) succeed? Everything here is read-only against
// the user's project and bounded by a timeout.
import { spawn as nodeSpawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { isAbsolute, join, resolve as resolvePath } from 'node:path'
import { AGENT_TEMPLATES, templateForAgent } from './templates.mjs'

export { AGENT_TEMPLATES, templateForAgent }

const COMMAND_TIMEOUT_MS = 12_000
// The kind of error a provider returns when the program is fine but the account
// is not signed in, lacks the plan, or its token/API key is missing.
const LOGIN_ERROR = /(not logged in|please (?:log|sign)[ -]?in|login required|authentication required|unauthenticated|unauthori[sz]ed|\b401\b|invalid api key|api key (?:is )?(?:missing|required|invalid)|missing (?:api )?key|sign[ -]?in required|请先登录|未登录|需要登录|登录(?:已)?(?:过期|失效))/i

export function isLoginError(text) {
  return typeof text === 'string' && LOGIN_ERROR.test(text)
}

export function clipText(value, max = 500) {
  const text = String(value ?? '').trim().replace(/\s+/g, ' ')
  return text.length > max ? text.slice(0, max - 1) + '…' : text
}

const isFile = (path) => {
  try { return statSync(path).isFile() } catch { return false }
}

/**
 * Resolve an executable the same way the user's shell would: paths with a
 * separator are checked directly; bare names walk PATH with PATHEXT on Windows.
 * A win32 `.cmd` npm shim counts as installed.
 */
export function resolveProgram(command, env = {}, { platform = process.platform, cwd = process.cwd() } = {}) {
  if (typeof command !== 'string') return null
  const name = command.trim()
  if (name.length === 0) return null
  const hasSeparator = /[\\/]/.test(name)
  if (hasSeparator) {
    const path = isAbsolute(name) ? name : resolvePath(cwd, name)
    return isFile(path) ? path : null
  }
  const pathValue = (env && typeof env.PATH === 'string' && env.PATH.length > 0 ? env.PATH : process.env.PATH) ?? ''
  const dirs = pathValue.split(platform === 'win32' ? ';' : ':').filter(Boolean)
  const exts = platform === 'win32'
    ? ((env && typeof env.PATHEXT === 'string' ? env.PATHEXT : process.env.PATHEXT) || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : ['']
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = join(dir, ext.length > 0 && !name.toLowerCase().endsWith(ext.toLowerCase()) ? name + ext : name)
      if (isFile(candidate)) return candidate
    }
  }
  return null
}

/** Run one short command, collect bounded output, never reject. */
export function runCommand(argv, { env = {}, timeoutMs = COMMAND_TIMEOUT_MS, cwd = process.cwd(), platform = process.platform, spawnImpl = nodeSpawn } = {}) {
  return new Promise((done) => {
    let child
    let stdout = ''
    let stderr = ''
    let settled = false
    let timer
    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      done(result)
    }
    try {
      const command = String(argv[0] ?? '')
      const args = argv.slice(1).map(String)
      // On Windows bare commands are .cmd shims; let cmd.exe resolve and run
      // them. Build one shell line (rather than passing an args array with
      // `shell: true`) to avoid Node's shell-argument deprecation warning.
      const shell = platform === 'win32'
      const quote = (value) => value.length === 0 ? '""' : /^[A-Za-z0-9_./:\\=+-]+$/.test(value) ? value : `"${value.replace(/"/g, '\\"')}"`
      const launchArgs = shell ? [] : args
      const launchCommand = shell ? [quote(command), ...args.map(quote)].join(' ') : command
      child = spawnImpl(launchCommand, launchArgs, {
        cwd,
        env: { ...process.env, ...env },
        shell,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      finish({ code: null, stdout: '', stderr: '', timedOut: false, error: clipText(error?.message ?? error) })
      return
    }
    child.stdout?.on?.('data', (chunk) => { if (stdout.length < 12_000) stdout += String(chunk) })
    child.stderr?.on?.('data', (chunk) => { if (stderr.length < 12_000) stderr += String(chunk) })
    child.on?.('error', (error) => finish({ code: null, stdout, stderr, timedOut: false, error: clipText(error?.message ?? error) }))
    child.on?.('close', (code) => finish({ code: typeof code === 'number' ? code : null, stdout, stderr, timedOut: false, error: null }))
    timer = setTimeout(() => {
      try { child.kill?.() } catch { /* already gone */ }
      finish({ code: null, stdout, stderr, timedOut: true, error: `timed out after ${timeoutMs}ms` })
    }, timeoutMs)
  })
}

const firstLine = (text) => String(text ?? '').trim().split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? ''
const lastLine = (text) => {
  const lines = String(text ?? '').trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  return lines[lines.length - 1] ?? ''
}

/**
 * Map a check result to the state the settings page shows. The five states are
 * deliberately coarse; details (version, sign-in note, error text) travel next
 * to the state.
 */
export function deriveAgentStatus(check) {
  if (!check || typeof check !== 'object') return 'untested'
  if (check.program?.found === false) return 'not-installed'
  if (check.login?.state === 'no') return 'needs-login'
  if (check.test) {
    if (check.test.loginRequired) return 'needs-login'
    return check.test.state === 'passed' ? 'ready' : 'failed'
  }
  if (check.probe) {
    if (!check.probe.ok && isLoginError(check.probe.error)) return 'needs-login'
    return check.probe.ok ? 'ready' : 'failed'
  }
  return check.login?.state === 'yes' ? 'ready' : 'untested'
}

const versionOf = (text, code = 0) => {
  const raw = String(text ?? '')
  const match = /\bv?\d+(?:\.\d+)+[\w.-]*/i.exec(raw)
  // A failed version flag often prints help or an auth error, which is not a
  // version. Only trust a version-shaped token in that case.
  if (code !== 0) return match ? match[0] : null
  const line = firstLine(raw)
  if (line.length > 0 && line.length <= 100) return line
  return match ? match[0] : null
}

/**
 * Check one agent. `probe(agent, { test })` is the ACP handshake / minimal-prompt
 * hook supplied by the Host; without it only program, version and CLI-observable
 * sign-in state are reported.
 */
export async function runAgentCheck(agent, {
  test = false,
  resolve = resolveProgram,
  run = runCommand,
  probe = null,
  timeoutMs = COMMAND_TIMEOUT_MS,
} = {}) {
  const template = templateForAgent(agent)
  const env = agent?.env && typeof agent.env === 'object' ? agent.env : {}
  const command = typeof agent?.command === 'string' ? agent.command.trim() : ''
  const base = {
    at: new Date().toISOString(),
    agentId: agent?.id ?? null,
    template: template?.id ?? null,
    program: { found: false, version: null, command, resolved: null, error: null },
    login: { state: 'unknown', detail: '' },
    probe: null,
    test: null,
    status: 'untested',
  }
  let resolved = null
  try {
    resolved = command.length > 0 ? await resolve(command, env) : null
  } catch (error) {
    return { ...base, program: { ...base.program, error: clipText(error?.message ?? error) }, status: 'not-installed' }
  }
  if (!resolved) {
    return { ...base, program: { ...base.program, error: command.length > 0 ? `${command} was not found on PATH` : 'no executable configured' }, status: 'not-installed' }
  }

  const versionRun = await run([command, ...(template?.versionArgs ?? ['--version'])], { env, timeoutMs })
  const versionText = `${versionRun.stdout ?? ''}\n${versionRun.stderr ?? ''}`
  const version = versionOf(versionText, versionRun.code)
  const program = {
    found: true,
    version,
    command,
    resolved,
    error: versionRun.timedOut ? 'version check timed out' : versionRun.error ?? null,
  }

  let login = { state: 'unknown', detail: '' }
  if (Array.isArray(template?.statusArgs) && template.statusArgs.length > 0) {
    const statusRun = await run([command, ...template.statusArgs], { env, timeoutMs })
    const detail = clipText(lastLine(`${statusRun.stdout ?? ''}\n${statusRun.stderr ?? ''}`), 200)
    if (statusRun.code === 0) login = { state: 'yes', detail: detail || 'signed in' }
    else if (statusRun.code === 1) login = { state: 'no', detail: detail || 'not signed in' }
    else login = { state: 'unknown', detail: detail || statusRun.error || `status check exited ${statusRun.code ?? '?'}` }
  }

  let probeResult = null
  if (typeof probe === 'function') {
    try {
      probeResult = await probe(agent, { test })
    } catch (error) {
      probeResult = { ok: false, connected: false, error: clipText(error?.message ?? error) }
    }
  } else if (test) {
    probeResult = { ok: false, connected: false, error: 'ACP runtime is unavailable' }
  }
  if (probeResult && !probeResult.ok && login.state !== 'yes' && isLoginError(probeResult.error)) {
    login = { state: 'no', detail: clipText(probeResult.error, 200) }
  }
  const probeInfo = probeResult ? {
    ok: probeResult.ok === true,
    connected: probeResult.connected === true,
    error: probeResult.ok ? null : clipText(probeResult.error ?? 'ACP probe failed', 500),
    models: Number.isInteger(probeResult.models) ? probeResult.models : null,
  } : null

  let testResult = null
  if (test) {
    const ok = probeResult?.ok === true
    testResult = {
      state: ok ? 'passed' : 'failed',
      reply: ok && typeof probeResult.reply === 'string' && probeResult.reply.length > 0 ? clipText(probeResult.reply, 300) : null,
      error: ok ? null : clipText(probeResult?.error ?? 'test run failed', 500),
      loginRequired: !ok && isLoginError(String(probeResult?.error ?? '')),
      durationMs: Number.isFinite(probeResult?.durationMs) ? probeResult.durationMs : null,
      stopReason: probeResult?.stopReason ?? null,
    }
  }

  const check = { ...base, program, login, probe: probeInfo, test: testResult }
  check.status = deriveAgentStatus(check)
  return check
}

/** Validate the editable agent fields sent by the settings page for a check. */
export function checkAgentInput(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  const command = typeof raw.command === 'string' ? raw.command.trim() : ''
  if (id.length === 0 || id.length > 120 || command.length === 0 || command.length > 1_000) return null
  const args = Array.isArray(raw.args)
    ? raw.args.filter((entry) => typeof entry === 'string').slice(0, 100).map((entry) => entry.slice(0, 2_000))
    : []
  const env = {}
  if (raw.env && typeof raw.env === 'object' && !Array.isArray(raw.env)) {
    for (const [key, value] of Object.entries(raw.env).slice(0, 100)) {
      if (typeof key === 'string' && typeof value === 'string') env[key] = value.slice(0, 4_000)
    }
  }
  const template = typeof raw.template === 'string' && raw.template.length > 0 ? raw.template.slice(0, 120) : null
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 200) : id,
    command,
    args,
    env,
    template,
  }
}

/** The shell command a template prescribes for signing in, if any. */
export function loginCommandFor(agent) {
  const template = templateForAgent(agent)
  const command = typeof template?.loginCommand === 'string' ? template.loginCommand.trim() : ''
  return command.length > 0 ? command : null
}

/** Open a visible terminal on the user's desktop and run the login command. */
export function openLoginTerminal(command, { platform = process.platform, spawnImpl = nodeSpawn, env = process.env } = {}) {
  return new Promise((done) => {
    if (typeof command !== 'string' || command.trim().length === 0) {
      done({ ok: false, error: 'no login command' })
      return
    }
    let child
    let settled = false
    let timer
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      done(result)
    }
    try {
      if (platform === 'win32') {
        const shell = env.ComSpec || env.COMSPEC || 'cmd.exe'
        // Pass one verbatim command line: Node's default argument quoting would
        // escape the title quotes cmd.exe's `start` expects.
        child = spawnImpl(shell, [`/d /s /c "start "Demiurge login" cmd.exe /k ${command}"`], {
          detached: true, stdio: 'ignore', windowsHide: false, env,
          windowsVerbatimArguments: true,
        })
      } else if (platform === 'darwin') {
        child = spawnImpl('osascript', [
          '-e', 'tell application "Terminal" to activate',
          '-e', `tell application "Terminal" to do script ${JSON.stringify(command)}`,
        ], { detached: true, stdio: 'ignore', env })
      } else {
        child = spawnImpl('x-terminal-emulator', ['-e', 'sh', '-c', `${command}; printf '\\nPress Enter to close…'; read _`], {
          detached: true, stdio: 'ignore', env,
        })
      }
    } catch (error) {
      finish({ ok: false, error: clipText(error?.message ?? error, 300) })
      return
    }
    timer = setTimeout(() => finish({ ok: true }), 400)
    if (typeof child?.on !== 'function') {
      finish({ ok: true })
      return
    }
    child.on('error', (error) => finish({ ok: false, error: clipText(error?.message ?? error, 300) }))
    child.on('spawn', () => {
      try { child.unref?.() } catch { /* detached already */ }
      finish({ ok: true })
    })
  })
}
