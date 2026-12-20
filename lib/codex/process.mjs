// A `codex app-server --stdio` process, shared only while calls are active.

import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import { accessSync, constants, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { expandHome, getEnvCaseInsensitive, mergeEnv } from '../shared/fs-utils.mjs'
import { CodexWire } from './wire.mjs'

const DEFAULT_ARGS = ['app-server', '--stdio']

/**
 * Resolve the codex executable to something `spawn` can run without a shell.
 *
 * On Windows the npm shim is `codex.cmd`, which `spawn` refuses with ENOENT
 * unless a shell is used — and a shell would concatenate arguments instead of
 * escaping them. Resolve the shim's JS entry through the package's `bin` field.
 * For the official Windows package, launch its native binary instead: the JS
 * wrapper spawns it without windowsHide and would open a second console.
 *
 * @param {string|null} configured explicit path, or null to search PATH then macOS apps
 * @returns {{ command: string, prefix: string[] }|null}
 */
export function resolveCodexBin(configured) {
  const candidates = configured
    ? [configured]
    : process.platform === 'win32'
      ? ['codex.cmd', 'codex.exe', 'codex']
      : ['codex']
  if (!configured && process.platform === 'darwin') {
    for (const dir of ['/Applications', join(homedir(), 'Applications')]) {
      for (const app of ['ChatGPT.app', 'Codex.app']) {
        const resources = join(dir, app, 'Contents', 'Resources')
        candidates.push(join(resources, 'codex-cli/bin/codex'), join(resources, 'codex'))
      }
    }
  }

  for (const candidate of candidates) {
    const resolved = which(candidate)
    if (!resolved) continue
    // A script entry runs under the current Node; anything else is a binary.
    if (/\.(mjs|cjs|js)$/i.test(resolved)) return resolveScript(resolved)
    if (/\.(cmd|bat)$/i.test(resolved)) {
      const entry = jsEntryBehindShim(resolved)
      if (entry) return resolveScript(entry)
      // No JS entry found: fall back to a shell rather than fail outright.
      return { command: resolved, prefix: [], shell: true }
    }
    return { command: resolved, prefix: [] }
  }
  return null
}

function resolveNodeRuntime() {
  if (!process.versions?.electron) return { command: process.execPath, env: null }
  const found = which(process.platform === 'win32' ? 'node.exe' : 'node')
  if (found) return { command: found, env: null }
  return { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: '1' } }
}

function resolveScript(entry) {
  if (process.platform === 'win32' && ['x64', 'arm64'].includes(process.arch)) {
    const root = dirname(dirname(entry))
    try {
      const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
      if (manifest.name === '@openai/codex') {
        let vendor = join(root, 'vendor')
        try {
          const pkg = createRequire(entry).resolve(`@openai/codex-win32-${process.arch}/package.json`)
          vendor = join(dirname(pkg), 'vendor')
        } catch { /* Older packages bundle vendor directly. */ }
        const target = `${process.arch === 'x64' ? 'x86_64' : 'aarch64'}-pc-windows-msvc`
        const binary = join(vendor, target, 'bin', 'codex.exe')
        if (existsSync(binary)) return { command: binary, prefix: [] }
      }
    } catch { /* Custom script entries still run under Node. */ }
  }
  const runtime = resolveNodeRuntime()
  return { command: runtime.command, prefix: [entry], ...(runtime.env ? { env: runtime.env } : {}) }
}

/**
 * A one-line description of where codex was found, for status output.
 * @param {string|null} configured
 */
export function describeCodexBin(configured) {
  const resolved = resolveCodexBin(configured)
  if (!resolved) return null
  const entry = resolved.prefix?.[0]
  return entry ? `${resolved.command} ${entry}` : resolved.command
}

/** True if path exists and is an executable regular file (POSIX checks X_OK; Windows checks isFile). */
function isExecutable(filePath) {
  try {
    if (!statSync(filePath).isFile()) return false
    if (process.platform !== 'win32') accessSync(filePath, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/** Walk PATH for an executable, honouring PATHEXT on Windows and X_OK on POSIX. */
function which(name) {
  if (typeof name !== 'string') throw new Error(`codex executable must be a string, got ${JSON.stringify(name)?.slice(0, 120)}`)
  const expanded = expandHome(name.trim())
  if (expanded.length === 0) return null
  const exts = process.platform === 'win32'
    ? (getEnvCaseInsensitive(process.env, 'PATHEXT', 'win32') ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : ['']
  if (expanded.includes('/') || expanded.includes('\\')) {
    if (isExecutable(expanded)) return expanded
    if (process.platform === 'win32') {
      const lower = expanded.toLowerCase()
      if (!exts.some((ext) => ext.length > 0 && lower.endsWith(ext.toLowerCase()))) {
        for (const ext of exts) {
          const candidate = expanded + ext
          if (isExecutable(candidate)) return candidate
        }
      }
    }
    return null
  }
  const pathRaw = getEnvCaseInsensitive(process.env, 'PATH', process.platform) ?? ''
  const dirs = pathRaw.split(process.platform === 'win32' ? ';' : ':').filter(Boolean)
  const lowerExpanded = expanded.toLowerCase()
  const hasKnownExt = process.platform === 'win32' && exts.some((ext) => ext.length > 0 && lowerExpanded.endsWith(ext.toLowerCase()))
  const tryExts = hasKnownExt ? [''] : exts
  for (const dir of dirs) {
    for (const ext of tryExts) {
      const candidate = join(dir, expanded + ext)
      if (isExecutable(candidate)) return candidate
    }
    if (!hasKnownExt) {
      const bare = join(dir, expanded)
      if (isExecutable(bare)) return bare
    }
  }
  return null
}

/**
 * Find the JavaScript entry a Windows shim launches.
 * 1) Prefer parsing `%dp0%` / `%~dp0` directly from the `.cmd` shim itself.
 * 2) Fallback: inspect `@openai/codex` or packages explicitly exposing `bin.codex`.
 */
function jsEntryBehindShim(shimPath) {
  const dir = dirname(shimPath)
  try {
    const body = readFileSync(shimPath, 'utf8')
    const match = body.match(/"(%~?dp0%\\[^"]+\.(?:[cm]?js))"/i)
    if (match) {
      const relative = match[1].replace(/^%~?dp0%\\/i, '')
      const direct = join(dir, relative)
      if (existsSync(direct)) return direct
    }
  } catch { /* fall through to manifest scan */ }

  // Fast direct check for standard global npm install before walking directories.
  const directCodexPkg = join(dir, 'node_modules', '@openai', 'codex')
  const roots = [dir, join(dir, 'node_modules')]
  const packageDirs = existsSync(directCodexPkg) ? [directCodexPkg] : []
  for (const root of roots) {
    let entries
    try {
      entries = readdirSync(root, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('@')) {
        let scoped
        try {
          scoped = readdirSync(join(root, entry.name), { withFileTypes: true })
        } catch {
          continue
        }
        for (const inner of scoped) {
          if (inner.isDirectory()) packageDirs.push(join(root, entry.name, inner.name))
        }
        continue
      }
      packageDirs.push(join(root, entry.name))
    }
  }

  for (const pkgDir of packageDirs) {
    const manifest = join(pkgDir, 'package.json')
    if (!existsSync(manifest)) continue
    try {
      const parsed = JSON.parse(readFileSync(manifest, 'utf8'))
      const bin = parsed.bin
      let target = null
      if (bin && typeof bin === 'object' && typeof bin.codex === 'string') {
        target = bin.codex
      } else if (typeof bin === 'string' && parsed.name === '@openai/codex') {
        target = bin
      }
      if (typeof target !== 'string') continue
      const resolved = join(pkgDir, target)
      if (existsSync(resolved)) return resolved
    } catch {
      // A manifest that does not parse is simply not the package we want.
    }
  }
  return null
}

export class CodexProcess {
  /**
   * @param {object} options
   * @param {string} options.bin
   * @param {string[]} [options.args]
   * @param {string} [options.cwd]
   * @param {(entry: object) => void} [options.onDiagnostic]
   * @param {string} [options.clientName]
   * @param {boolean} [options.experimentalApi]
   */
  constructor(options) {
    this.bin = options.bin
    this.args = options.args ?? DEFAULT_ARGS
    // User-supplied launch arguments, appended after the required ones.
    this.extraArgs = (options.extraArgs ?? []).filter((entry) => typeof entry === 'string' && entry.length > 0)
    this.cwd = options.cwd ?? process.cwd()
    // The settings page can point the CLI at another account/home and add args
    // or environment; null/empty inherits the user's own `~/.codex`.
    this.homeOverride = options.codexHome ?? null
    this.env = options.env ?? {}
    this.onDiagnostic = options.onDiagnostic ?? (() => {})
    this.clientName = options.clientName ?? 'dsh-demiurge'
    this.experimentalApi = options.experimentalApi === true
    this.child = null
    this.wire = null
    this.exited = false
    this.exitCode = null
    this.initialized = null
    this.codexHome = null
    this.userAgent = null
  }

  get alive() {
    return this.child !== null && !this.exited
  }

  /** Start the child and complete the handshake exactly once. */
  async start() {
    if (this.initialized) return this.initialized
    this.initialized = (async () => {
      // `this.bin` may be a bare command name, a path, or an already-resolved
      // { command, prefix } from resolveCodexBin. Resolving an already-resolved
      // value would hand a string to a function that expects an object.
      const resolved = typeof this.bin === 'object' && this.bin !== null
        ? this.bin
        : resolveCodexBin(this.bin)
      if (!resolved) throw new Error(`codex executable not found: ${String(this.bin)}`)
      const command = resolved.command
      const argv = [...(resolved.prefix ?? []), ...this.args, ...this.extraArgs]
      const spawnEnv = mergeEnv(process.env, {
        ...(resolved.env ?? {}),
        ...this.env,
        ...(this.homeOverride === null ? {} : { CODEX_HOME: this.homeOverride }),
      })
      this.child = spawn(command, argv, {
        cwd: this.cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: spawnEnv,
        ...resolved.shell ? { shell: true } : {},
      })
      // Prevent async EPIPE errors on stdin from crashing the host if the child dies mid-write.
      this.child.stdin?.on('error', (error) => {
        this.onDiagnostic({ at: new Date().toISOString(), kind: 'stdin-error', error: String(error) })
      })
      this.child.on('exit', (code) => {
        this.exited = true
        this.exitCode = code
        this.onDiagnostic({ at: new Date().toISOString(), kind: 'process-exit', code })
      })
      this.child.on('error', (error) => {
        this.exited = true
        this.onDiagnostic({ at: new Date().toISOString(), kind: 'process-error', error: String(error) })
      })
      // Codex writes progress and warnings to stderr; they are diagnostics, not
      // protocol, and must never block the JSON-RPC stream.
      this.child.stderr?.on('data', (chunk) => {
        const text = String(chunk).trim()
        if (text.length > 0) this.onDiagnostic({ at: new Date().toISOString(), kind: 'stderr', text: text.slice(0, 2000) })
      })

      const lines = createInterface({ input: this.child.stdout })
      this.wire = new CodexWire({
        stdin: this.child.stdin,
        lines,
        onDiagnostic: this.onDiagnostic,
        onClose: () => {
          this.exited = true
        },
      })

      const result = await this.wire.request('initialize', {
        clientInfo: { name: this.clientName, title: 'DSH backend bridge', version: '0.1.0' },
        // `experimentalApi` gates `thread/start.dynamicTools`. A live probe on
        // 0.174.0 rejected the field with `-32600` while this was false and
        // accepted it once true, so the flag follows the reverse-tools switch
        // instead of being hard-coded either way.
        capabilities: { experimentalApi: this.experimentalApi, requestAttestation: false },
      })
      this.wire.notify('initialized', {})
      this.codexHome = result?.codexHome ?? null
      this.userAgent = result?.userAgent ?? null
      return result
    })()
    try {
      return await this.initialized
    } catch (error) {
      this.initialized = null
      await this.dispose()
      throw error
    }
  }

  async dispose(graceMs = 3000) {
    if (!this.child) return
    const child = this.child
    if (child.exitCode !== null || child.signalCode !== null || !child.pid) {
      this.wire?.close()
      return
    }
    await new Promise((resolve) => {
      let settled = false
      let hardTimer = null
      const done = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (hardTimer) clearTimeout(hardTimer)
        resolve()
      }
      const timer = setTimeout(() => {
        try { child.kill('SIGKILL') } catch { /* already gone */ }
        hardTimer = setTimeout(done, 1500)
        hardTimer.unref?.()
      }, graceMs)
      timer.unref?.()
      child.once('exit', done)
      // EOF lets Codex flush its rollout and stop MCP children before exiting.
      this.wire?.close()
    })
  }
}
