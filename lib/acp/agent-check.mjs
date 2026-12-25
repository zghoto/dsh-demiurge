// Optional readiness check for configured ACP agents: is the program there,
// which version is it, is a login state observable, and does one tiny ACP
// session (optionally one prompt) succeed? Everything here is read-only against
// the user's project and bounded by a timeout.
import { spawn as nodeSpawn } from 'node:child_process'
import { accessSync, constants, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, isAbsolute, join, resolve as resolvePath } from 'node:path'
import { getEnvCaseInsensitive, mergeEnv } from '../shared/fs-utils.mjs'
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

const envEntriesOf = (env) => env && typeof env === 'object' && !Array.isArray(env)
  ? Object.entries(env)
    .filter(([key, value]) => typeof key === 'string' && typeof value === 'string')
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  : []

/**
 * The identity a stored check is filed under: changing command, arguments,
 * environment or template makes the previous result no longer apply. The
 * settings page computes the same shape client-side.
 */
export function agentSignatureOf(agent) {
  return JSON.stringify({
    template: typeof agent?.template === 'string' && agent.template.length > 0 ? agent.template : null,
    command: typeof agent?.command === 'string' ? agent.command.trim() : '',
    args: Array.isArray(agent?.args) ? agent.args.map((value) => String(value)) : [],
    env: envEntriesOf(agent?.env),
  })
}

const isExecutableFile = (path, platform = process.platform) => {
  try {
    if (!statSync(path).isFile()) return false
    if (platform !== 'win32') accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

const expandHome = (value, homeDir = homedir()) => {
  if (value === '~') return homeDir
  if (value.startsWith('~/') || value.startsWith('~\\')) return join(homeDir, value.slice(2))
  return value
}

/**
 * Resolve an executable the same way the user's shell would: paths with a
 * separator are checked directly; bare names walk PATH with PATHEXT on Windows
 * and require execute permission (X_OK) on POSIX. A win32 `.cmd` npm shim counts
 * as installed.
 */
export function resolveProgram(command, env = {}, { platform = process.platform, cwd = process.cwd(), homeDir = homedir() } = {}) {
  if (typeof command !== 'string') return null
  const name = expandHome(command.trim(), homeDir)
  if (name.length === 0) return null
  const exts = platform === 'win32'
    ? (getEnvCaseInsensitive(env, 'PATHEXT', platform) || getEnvCaseInsensitive(process.env, 'PATHEXT', platform) || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : ['']
  const hasSeparator = /[\\/]/.test(name)
  if (hasSeparator) {
    const basePath = isAbsolute(name) ? name : resolvePath(cwd, name)
    if (isExecutableFile(basePath, platform)) return basePath
    if (platform === 'win32') {
      const lower = basePath.toLowerCase()
      const hasKnownExt = exts.some((ext) => ext.length > 0 && lower.endsWith(ext.toLowerCase()))
      if (!hasKnownExt) {
        for (const ext of exts) {
          const candidate = basePath + ext
          if (isExecutableFile(candidate, platform)) return candidate
        }
      }
    }
    return null
  }
  const pathValue = (getEnvCaseInsensitive(env, 'PATH', platform) || getEnvCaseInsensitive(process.env, 'PATH', platform)) ?? ''
  const dirs = pathValue.split(platform === 'win32' ? ';' : ':').filter(Boolean)
  for (const dir of dirs) {
    const lowerName = name.toLowerCase()
    const hasKnownExt = platform === 'win32' && exts.some((ext) => ext.length > 0 && lowerName.endsWith(ext.toLowerCase()))
    const tryExts = hasKnownExt ? [''] : exts
    for (const ext of tryExts) {
      const candidate = join(dir, ext.length > 0 ? name + ext : name)
      if (isExecutableFile(candidate, platform)) return candidate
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
      // On Windows, .exe binaries can be spawned directly without cmd.exe.
      // Only .cmd/.bat shims or bare names need cmd.exe resolution.
      const isDirectExe = platform === 'win32' && /\.exe$/i.test(command) && /[\\/]/.test(command)
      const shell = platform === 'win32' && !isDirectExe
      const quoteWinCmd = (value) => {
        const clean = value.replace(/[\r\n\0]/g, ' ')
        if (clean.length === 0) return '""'
        if (/^[A-Za-z0-9_./:\\=+-]+$/.test(clean)) return clean
        return `"${clean.replace(/"/g, '""').replace(/%/g, '%%')}"`
      }
      const launchArgs = shell ? [] : args
      const launchCommand = shell ? [quoteWinCmd(command), ...args.map(quoteWinCmd)].join(' ') : command
      child = spawnImpl(launchCommand, launchArgs, {
        cwd,
        env: mergeEnv(process.env, env, platform),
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
    timer.unref?.()
  })
}

const firstLine = (text) => String(text ?? '').trim().split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? ''
const lastLine = (text) => {
  const lines = String(text ?? '').trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  return lines[lines.length - 1] ?? ''
}

const minimaxStateResult = (state) => {
  if (state.status === 'authenticated') {
    if (typeof state.expiresAtMs === 'number' && Number.isFinite(state.expiresAtMs) && state.expiresAtMs <= Date.now()) {
      return { state: 'no', detail: 'MiniMax OAuth session expired' }
    }
    return { state: 'yes', detail: 'Signed in with MiniMax OAuth' }
  }
  if (state.status === 'anonymous' || state.status === 'logout_pending' || state.status === 'logging_out') {
    return { state: 'no', detail: 'MiniMax OAuth is not signed in' }
  }
  if (state.status === 'expired') return { state: 'no', detail: 'MiniMax OAuth session expired' }
  if (state.status === 'error') return { state: 'unknown', detail: 'MiniMax OAuth state is in error' }
  return { state: 'unknown', detail: `MiniMax OAuth status: ${state.status}` }
}

/**
 * MiniMax Code has no `login --status` flag, so read the status file its OAuth
 * store writes: <dataDir>/auth/<buildEnv>/<region>/mcode-public/auth-state.json.
 * `--profile <name>` selects ~/.minimax-<name>; the default is ~/.minimax.
 * Only the non-secret status file is read; tokens are never touched.
 */
export function probeMinimaxOAuth(agent, { homeDir = homedir() } = {}) {
  const args = Array.isArray(agent?.args) ? agent.args : []
  let profile = ''
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === '--profile') { profile = typeof args[index + 1] === 'string' ? args[index + 1] : ''; break }
    if (typeof arg === 'string' && arg.startsWith('--profile=')) { profile = arg.slice('--profile='.length); break }
  }
  const profileName = profile.trim()
  if (profileName.length > 0 && !/^[A-Za-z0-9._-]+$/.test(profileName)) return { state: 'unknown', detail: '' }
  const dataDir = join(homeDir, profileName.length > 0 && profileName !== 'default' ? `.minimax-${profileName}` : '.minimax')
  const authRoot = join(dataDir, 'auth')
  let buildEnvs
  try {
    buildEnvs = readdirSync(authRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  } catch {
    return { state: 'unknown', detail: '' }
  }
  let preferredEnv = 'prod'
  let preferredRegion = null
  try {
    const preference = JSON.parse(readFileSync(join(dataDir, 'preferences', 'mcode-region.json'), 'utf8'))
    const regions = preference?.regions
    if (regions && typeof regions === 'object') {
      if (typeof regions.prod === 'string') {
        preferredEnv = 'prod'
        preferredRegion = regions.prod
      } else {
        const first = Object.entries(regions).find(([, value]) => typeof value === 'string')
        if (first) { preferredEnv = first[0]; preferredRegion = first[1] }
      }
    }
  } catch { /* region preference is optional */ }
  const candidates = []
  for (const buildEnv of buildEnvs) {
    let regions
    try {
      regions = readdirSync(join(authRoot, buildEnv), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
    } catch { continue }
    for (const region of regions) {
      let state
      try {
        state = JSON.parse(readFileSync(join(authRoot, buildEnv, region, 'mcode-public', 'auth-state.json'), 'utf8'))
      } catch { continue }
      if (!state || typeof state !== 'object' || typeof state.status !== 'string') continue
      candidates.push({
        ...minimaxStateResult(state),
        preferred: preferredRegion !== null && buildEnv === preferredEnv && region === preferredRegion,
      })
    }
  }
  if (candidates.length === 0) return { state: 'unknown', detail: '' }
  const pick = candidates.find((entry) => entry.preferred && entry.state === 'yes')
    ?? candidates.find((entry) => entry.preferred && entry.state === 'no')
    ?? candidates.find((entry) => entry.state === 'yes')
    ?? candidates.find((entry) => entry.state === 'no')
    ?? candidates.find((entry) => entry.preferred)
    ?? candidates[0]
  return { state: pick.state, detail: pick.detail }
}

/**
 * Interpret one `status` command run. Qoder's `status --output json` reports
 * `logged_in` plus a username; text-only CLIs fall back to exit 0 / exit 1.
 */
export function loginStateFromStatusRun(statusRun) {
  const output = `${statusRun?.stdout ?? ''}\n${statusRun?.stderr ?? ''}`.trim()
  let parsed = null
  const start = output.indexOf('{')
  const end = output.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try { parsed = JSON.parse(output.slice(start, end + 1)) } catch { parsed = null }
  }
  if (parsed && typeof parsed === 'object') {
    const flag = [parsed.logged_in, parsed.loggedIn, parsed.authenticated, parsed.isAuthenticated, parsed.signed_in].find((value) => typeof value === 'boolean')
    if (typeof flag === 'boolean') {
      if (flag) {
        const who = [parsed.username, parsed.email, parsed.user, parsed.account, parsed.name].find((value) => typeof value === 'string' && value.trim().length > 0)
        return { state: 'yes', detail: who ? `Signed in as ${who.trim()}` : 'signed in' }
      }
      return {
        state: 'no',
        detail: typeof parsed.message === 'string' && parsed.message.trim().length > 0 ? clipText(parsed.message, 200) : 'not signed in',
      }
    }
  }
  const detail = clipText(lastLine(output), 200)
  if (statusRun?.code === 0) return { state: 'yes', detail: detail || 'signed in' }
  if (statusRun?.code === 1) return { state: 'no', detail: detail || 'not signed in' }
  return { state: 'unknown', detail: detail || statusRun?.error || `status check exited ${statusRun?.code ?? '?'}` }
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
 * The account-selecting option a template put in the agent's own arguments
 * (`--profile name` or `--config-dir dir`). A provider without one uses the
 * CLI's default account. Users can add or edit the option in the arguments
 * field, so parsing it here keeps login, status and hints on the same account.
 */
export function accountSelectionOf(agent, template = templateForAgent(agent)) {
  const spec = template?.account
  if (spec?.kind === 'isolated-home') {
    const env = agent?.env && typeof agent.env === 'object' ? agent.env : {}
    const key = (spec.homeEnvKeys ?? []).find((entry) => typeof env[entry] === 'string' && env[entry].trim().length > 0)
    return key ? { kind: spec.kind, envKey: key, value: env[key].trim() } : null
  }
  const option = spec?.option
  if (typeof option !== 'string' || option.length === 0) return null
  const args = Array.isArray(agent?.args) ? agent.args.map((value) => String(value)) : []
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === option) {
      const value = args[index + 1]
      if (typeof value === 'string' && value.trim().length > 0 && !value.trim().startsWith('-')) {
        return { kind: spec.kind, option, value: value.trim() }
      }
      return null
    }
    if (arg.startsWith(`${option}=`)) {
      const value = arg.slice(option.length + 1).trim()
      if (value.length > 0 && !value.startsWith('-')) return { kind: spec.kind, option, value }
    }
  }
  return null
}

const SAFE_LOGIN_ARG = /^[A-Za-z0-9_@%+=:,./\\-]+$/

// The login terminal uses a shell (twice on Windows). Never accept a command line.
function nativeCodexCommand(command) {
  return typeof command === 'string' && !/[\x00-\x1f"%!?&|<>^;$`]/.test(command)
    && /^(?:(?:[a-z]:)?[\\/](?:[^\\/]+[\\/])*)?codex(?:\.(?:exe|cmd|bat))?$/i.test(command)
}

/** Quote an account name/path for the shell that opens the login terminal. */
function quoteLoginArg(value, platform) {
  const text = String(value).replace(/[\r\n]/g, ' ')
  if (SAFE_LOGIN_ARG.test(text)) return text
  if (platform === 'win32') return `"${text.replace(/"/g, '')}"`
  return `'${text.replace(/'/g, "'\\''")}'`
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
  homeDir = homedir(),
} = {}) {
  const template = templateForAgent(agent)
  const env = agent?.env && typeof agent.env === 'object' ? agent.env : {}
  const command = typeof agent?.command === 'string' ? agent.command.trim() : ''
  const native = template?.id === 'codex'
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
    resolved = command.length > 0 && (!native || nativeCodexCommand(command)) ? await resolve(command, env) : null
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
  if (Array.isArray(template?.statusCommand) && template.statusCommand.length > 0) {
    // Codex ACP signs in through the Codex CLI, not through the adapter, so
    // ask the CLI for login status under the provider's own environment.
    const statusRun = await run([...template.statusCommand], { env, timeoutMs })
    login = loginStateFromStatusRun(statusRun)
  } else if (Array.isArray(template?.statusArgs) && template.statusArgs.length > 0) {
    const selection = accountSelectionOf(agent, template)
    const accountArgs = selection?.option ? [selection.option, selection.value] : []
    const statusRun = await run([command, ...accountArgs, ...template.statusArgs], { env, timeoutMs })
    login = loginStateFromStatusRun(statusRun)
  } else if (template?.loginProbe === 'minimax-oauth') {
    login = probeMinimaxOAuth(agent, { homeDir })
  }

  let probeResult = null
  if (native) {
    if (test !== true || login.state !== 'yes') {
      const check = { ...base, program, login }
      return { ...check, status: deriveAgentStatus(check) }
    }
    const start = Date.now()
    const result = await run([command, 'exec', '--sandbox', 'read-only', '--ephemeral', '--skip-git-repo-check',
      'Reply only OK. Do not use tools.'], { env, timeoutMs: 60_000 })
    const reply = lastLine(result.stdout)
    probeResult = {
      ok: result.code === 0 && Boolean(reply) && !result.timedOut && !result.error,
      reply, durationMs: Date.now() - start,
      error: result.error || lastLine(result.stderr) || 'Codex exec returned no reply',
    }
  } else if (typeof probe === 'function') {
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
  const probeInfo = !native && probeResult ? {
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
  if (template === 'codex') {
    if (!nativeCodexCommand(command) || args.length || Object.keys(env).some(key => key !== 'CODEX_HOME')) return null
    if (/[\0\r\n]/.test(env.CODEX_HOME ?? '')) return null
  }
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 200) : id,
    command,
    args,
    env,
    template,
  }
}

/** Whether a resolved executable lives inside the ChatGPT/Codex desktop app bundle. */
export function isBundledCodexPath(programPath) {
  if (typeof programPath !== 'string' || programPath.length === 0) return false
  let target = programPath
  try { target = realpathSync(programPath) } catch { /* fall back to input path */ }
  return /\/(?:ChatGPT|Codex)\.app\/Contents\/Resources\//i.test(target.replaceAll('\\', '/'))
}

/**
 * The shell command a template prescribes for installing the CLI, or null when
 * installation is manual. Only template-defined commands are ever returned.
 */
export function installCommandFor(agent) {
  const template = templateForAgent(agent)
  const command = typeof template?.installCommand === 'string' ? template.installCommand.trim() : ''
  return command.length > 0 ? command : null
}

/**
 * The shell command a template prescribes for updating the CLI, or null when
 * updating is manual or owned by a desktop app bundle. Only template-defined
 * commands/subcommands are ever returned; `agent.command` is only reused when
 * its resolved binary matches the template executable name.
 */
export function updateCommandFor(agent, { platform = process.platform, cwd = process.cwd(), homeDir = homedir() } = {}) {
  const template = templateForAgent(agent)
  if (!template) return null
  if (template.id === 'codex') {
    const resolved = resolveProgram(agent?.command, agent?.env, { platform, cwd, homeDir })
    if (resolved && isBundledCodexPath(resolved)) return null
  }
  const explicit = typeof template.updateCommand === 'string' ? template.updateCommand.trim() : ''
  if (explicit.length > 0) {
    const match = /^(\S+)(\s+[\s\S]+)$/.exec(explicit)
    if (!match) return explicit
    const [, expectedBin, subArgs] = match
    const resolved = resolveProgram(agent?.command, agent?.env, { platform, cwd, homeDir })
    if (resolved) {
      const binName = basename(resolved).replace(/\.(exe|cmd|bat|com)$/i, '').toLowerCase()
      if (binName === expectedBin.toLowerCase() && !/[\x00-\x1f"%!?&|<>^;$`]/.test(resolved)) {
        return `${quoteLoginArg(resolved, platform)}${subArgs}`
      }
    }
    return explicit
  }
  const install = typeof template.installCommand === 'string' ? template.installCommand.trim() : ''
  const npmPkg = /^npm install -g (@[\w-]+\/[\w-]+)$/.exec(install)?.[1]
  if (npmPkg) return `npm install -g ${npmPkg}@latest`
  return null
}

/** Escape a string as an AppleScript double-quoted string literal. */
function quoteAppleScript(value) {
  const sanitized = String(value ?? '').replace(/[\r\n]/g, ' ')
  return `"${sanitized.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/**
 * The shell command a template prescribes for signing in, with the provider's
 * own isolated account option when one is configured. A second MiniMax route
 * therefore opens `mcode login --profile <name>`, and a Qoder route opens its
 * CLI against the same `--config-dir` the ACP route and status check use.
 */
export function loginCommandFor(agent, { platform = process.platform } = {}) {
  const template = templateForAgent(agent)
  const command = typeof template?.loginCommand === 'string' ? template.loginCommand.trim() : ''
  if (command.length === 0) return null
  if (template.id === 'codex') {
    if (!nativeCodexCommand(agent.command)) return null
    return `${quoteLoginArg(agent.command, platform)} login`
  }
  const selection = accountSelectionOf(agent, template)
  if (!selection || !template?.account) return command
  const quoted = quoteLoginArg(selection.value, platform)
  if (template.account.kind === 'profile') return `${command} ${selection.option} ${quoted}`
  if (template.account.kind === 'config-dir') {
    // Root option: put it straight after the executable, before any subcommand.
    const match = /^(\S+)([\s\S]*)$/.exec(command)
    if (!match) return command
    return `${match[1]} ${selection.option} ${quoted}${match[2] ?? ''}`
  }
  return command
}

/**
 * Open a visible terminal on the user's desktop and run the login command.
 * `envOverrides` carries the provider's own environment (for example an
 * isolated HOME or CODEX_HOME), so sign-in lands in that account's home.
 */
export function openLoginTerminal(command, {
  platform = process.platform,
  spawnImpl = nodeSpawn,
  env = process.env,
  envOverrides = {},
  title = 'Demiurge login',
} = {}) {
  return new Promise((done) => {
    if (typeof command !== 'string' || command.trim().length === 0) {
      done({ ok: false, error: 'no login command' })
      return
    }
    const safeTitle = String(title || 'Demiurge').replace(/["\r\n]/g, ' ').trim() || 'Demiurge'
    const overrides = {}
    for (const [key, value] of Object.entries(envOverrides ?? {})) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && typeof value === 'string') overrides[key] = value
    }
    const childEnv = Object.keys(overrides).length > 0 ? mergeEnv(env, overrides, platform) : env
    // Windows gets the environment through CreateProcess inheritance. On POSIX
    // terminals (especially macOS Terminal.app) may start a fresh shell, so
    // export the overrides explicitly on the command line as well.
    const envPrefix = platform === 'win32'
      ? ''
      : Object.entries(overrides)
        .map(([key, value]) => `${key}='${value.replace(/'/g, "'\\''").replace(/[\r\n]/g, ' ')}'`)
        .join(' ')
    const commandLine = envPrefix.length > 0 ? `env ${envPrefix} ${command}` : command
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
        const shell = getEnvCaseInsensitive(env, 'ComSpec', 'win32') || 'cmd.exe'
        // Pass one verbatim command line: Node's default argument quoting would
        // escape the title quotes cmd.exe's `start` expects. When `command`
        // itself contains quotes, wrap it in outer quotes for `cmd.exe /k`.
        const innerCmd = command.includes('"') ? `"${command}"` : command
        child = spawnImpl(shell, [`/d /s /c "start "${safeTitle}" cmd.exe /k ${innerCmd}"`], {
          detached: true, stdio: 'ignore', windowsHide: false, env: childEnv,
          windowsVerbatimArguments: true,
        })
      } else if (platform === 'darwin') {
        child = spawnImpl('osascript', [
          '-e', 'tell application "Terminal" to activate',
          '-e', `tell application "Terminal" to do script ${quoteAppleScript(commandLine)}`,
        ], { detached: true, stdio: 'ignore', env: childEnv })
      } else {
        child = spawnImpl('x-terminal-emulator', ['-e', 'sh', '-c', `${commandLine}; printf '\\nPress Enter to close…'; read _`], {
          detached: true, stdio: 'ignore', env: childEnv,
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
