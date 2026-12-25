// Cross-platform Obsidian installation and Vault discovery utility.
// Zero hardcoded personal paths; injectable platform/env/homeDir/fs helpers for testing.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, posix, resolve, win32 } from 'node:path'

function defaultExists(target) {
  try { return existsSync(target) } catch { return false }
}

function defaultIsDir(target) {
  try { return statSync(target).isDirectory() } catch { return false }
}

function defaultReadFile(target) {
  return readFileSync(target, 'utf8')
}

/**
 * Resolve platform-specific candidate Obsidian app paths and `obsidian.json` locations.
 * @param {{ platform?: string, env?: object, homeDir?: string }} [opts]
 */
export function obsidianCandidatePaths(opts = {}) {
  const platform = opts.platform ?? process.platform
  const env = opts.env ?? process.env
  const home = opts.homeDir || env?.HOME || env?.USERPROFILE || homedir()

  if (platform === 'darwin') {
    return {
      appPaths: [
        '/Applications/Obsidian.app',
        posix.join(home, 'Applications', 'Obsidian.app'),
      ],
      configPaths: [
        posix.join(home, 'Library', 'Application Support', 'obsidian', 'obsidian.json'),
      ],
    }
  }

  if (platform === 'win32') {
    const localAppData = env?.LOCALAPPDATA || win32.join(home, 'AppData', 'Local')
    const programFiles = env?.ProgramFiles || env?.PROGRAMFILES || 'C:\\Program Files'
    const appData = env?.APPDATA || win32.join(home, 'AppData', 'Roaming')
    return {
      appPaths: [
        win32.join(localAppData, 'Obsidian', 'Obsidian.exe'),
        win32.join(localAppData, 'Programs', 'Obsidian', 'Obsidian.exe'),
        win32.join(programFiles, 'Obsidian', 'Obsidian.exe'),
      ],
      configPaths: [
        win32.join(appData, 'obsidian', 'obsidian.json'),
      ],
    }
  }

  const xdgConfig = env?.XDG_CONFIG_HOME || join(home, '.config')
  return {
    appPaths: [
      '/usr/bin/obsidian',
      '/usr/local/bin/obsidian',
      join(home, '.local', 'bin', 'obsidian'),
    ],
    configPaths: [
      join(xdgConfig, 'obsidian', 'obsidian.json'),
    ],
  }
}

/**
 * Detect local Obsidian installation and enumerate existing vaults from `obsidian.json`.
 * Never throws on missing/corrupt config files.
 *
 * @param {object} [opts]
 * @param {string} [opts.platform]
 * @param {object} [opts.env]
 * @param {string} [opts.homeDir]
 * @param {(p: string) => boolean} [opts.existsFn]
 * @param {(p: string) => boolean} [opts.isDirFn]
 * @param {(p: string) => string} [opts.readFileFn]
 * @returns {{ installed: boolean, appPath: string|null, configPath: string|null, vaults: Array<{id: string, name: string, path: string, open: boolean}> }}
 */
export function detectObsidian(opts = {}) {
  const existsFn = opts.existsFn ?? defaultExists
  const isDirFn = opts.isDirFn ?? defaultIsDir
  const readFileFn = opts.readFileFn ?? defaultReadFile
  const { appPaths, configPaths } = obsidianCandidatePaths(opts)

  const appPath = appPaths.find((candidate) => existsFn(candidate)) ?? null
  const configPath = configPaths.find((candidate) => existsFn(candidate)) ?? null
  const vaults = []

  if (configPath) {
    try {
      const raw = readFileFn(configPath)
      const parsed = JSON.parse(raw)
      const entries = parsed && typeof parsed.vaults === 'object' && parsed.vaults !== null
        ? Object.entries(parsed.vaults)
        : []
      for (const [id, info] of entries) {
        if (!info || typeof info.path !== 'string') continue
        const vaultPath = info.path.trim()
        if (!vaultPath || !isDirFn(vaultPath)) continue
        const trimmed = vaultPath.replace(/[\\/]+$/, '')
        const segments = trimmed.split(/[\\/]+/).filter(Boolean)
        vaults.push({
          id,
          name: segments[segments.length - 1] || vaultPath,
          path: vaultPath,
          open: Boolean(info.open),
        })
      }
      vaults.sort((a, b) => Number(b.open) - Number(a.open) || a.name.localeCompare(b.name))
    } catch {
      // Corrupt or unreadable obsidian.json: gracefully return empty vaults list.
    }
  }

  return {
    installed: Boolean(appPath || configPath),
    appPath,
    configPath,
    vaults,
  }
}

/**
 * Build an `obsidian://open?path=...` deep link URI for a file or folder.
 * @param {string} filePath
 */
export function buildObsidianUri(filePath) {
  const normalized = String(filePath ?? '').trim()
  if (!normalized) return null
  return `obsidian://open?path=${encodeURIComponent(normalized)}`
}

/**
 * Open a local directory in the OS file manager safely (no shell interpolation).
 * @param {string} dirPath
 * @returns {{ ok: boolean, error?: string }}
 */
export function openDirectoryInOs(dirPath, { platform = process.platform, spawnFn = spawn } = {}) {
  const raw = String(dirPath ?? '').trim()
  if (!raw) return { ok: false, error: '目录路径为空' }
  const target = resolve(raw)
  if (!defaultExists(target)) return { ok: false, error: `目录不存在：${target}` }

  try {
    const cmd = platform === 'darwin' ? 'open' : platform === 'win32' ? 'explorer.exe' : 'xdg-open'
    const child = spawnFn(cmd, [target], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    })
    child?.on?.('error', () => {})
    child?.unref?.()
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error?.message ?? String(error) }
  }
}
