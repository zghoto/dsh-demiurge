// Cross-platform filesystem, environment, and path utilities shared across
// codex / acp / mcp / workspace-graph / index modules.
import { randomBytes } from 'node:crypto'
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

let tmpCounter = 0

function sleepSyncMs(ms) {
  if (ms <= 0) return
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    const end = Date.now() + ms
    while (Date.now() < end) { /* busy fallback only when SharedArrayBuffer unavailable */ }
  }
}

/**
 * Atomic cross-platform file write.
 * - Uses unique temp filenames (pid + counter + random hex) to avoid races.
 * - Retries rename on Windows EPERM/EBUSY/EACCES with brief backoff and falls back to copyFileSync.
 * - Always cleans up temp files on failure.
 * - Optionally preserves existing file permissions on POSIX (`preserveMode: true`).
 */
export function atomicWriteFileSync(filePath, content, options = {}) {
  const { encoding = 'utf8', mode, preserveMode = false } = options
  const dir = dirname(filePath)
  mkdirSync(dir, { recursive: true })

  let effectiveMode = mode
  if (preserveMode && process.platform !== 'win32' && existsSync(filePath)) {
    try {
      effectiveMode = statSync(filePath).mode & 0o777
    } catch { /* fall back to requested mode */ }
  }

  tmpCounter = (tmpCounter + 1) & 0xfffff
  const suffix = `${process.pid}.${tmpCounter}.${randomBytes(3).toString('hex')}`
  const tmpPath = `${filePath}.tmp.${suffix}`

  try {
    const writeOpts = effectiveMode !== undefined ? { encoding, mode: effectiveMode } : { encoding }
    writeFileSync(tmpPath, content, writeOpts)

    const maxAttempts = process.platform === 'win32' ? 5 : 1
    let lastError = null
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        renameSync(tmpPath, filePath)
        return
      } catch (error) {
        lastError = error
        const code = error?.code
        if (process.platform === 'win32' && (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES')) {
          sleepSyncMs(15 * (attempt + 1))
          continue
        }
        throw error
      }
    }

    // Windows final fallback: copy over target when rename stays blocked by antivirus/indexer.
    if (process.platform === 'win32' && lastError) {
      try {
        copyFileSync(tmpPath, filePath)
        return
      } catch {
        throw lastError
      }
    }
    throw lastError
  } finally {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath)
    } catch { /* best-effort cleanup */ }
  }
}

/**
 * Expand leading `~` or `~/` / `~\` against `env.HOME` / `env.USERPROFILE` / `os.homedir()`.
 */
export function expandHome(raw, env = process.env) {
  if (typeof raw !== 'string') return raw
  if (raw === '~') return env?.HOME || env?.USERPROFILE || homedir()
  if (raw.startsWith('~/') || raw.startsWith('~\\')) {
    const home = env?.HOME || env?.USERPROFILE || homedir()
    return home + raw.slice(1)
  }
  return raw
}

/**
 * Case-insensitive env lookup helper for Windows compatibility.
 */
export function getEnvCaseInsensitive(env, name, platform = process.platform) {
  if (!env || typeof env !== 'object') return undefined
  if (Object.prototype.hasOwnProperty.call(env, name)) return env[name]
  if (platform !== 'win32') return undefined
  const lower = String(name).toLowerCase()
  for (const [k, v] of Object.entries(env)) {
    if (k.toLowerCase() === lower) return v
  }
  return undefined
}

/**
 * Merge environment maps safely across Windows & POSIX:
 * - On Windows, prevents duplicate keys differing only by case (`Path` vs `PATH`).
 * - Skips `undefined` override values (instead of passing literal "undefined" to child_process.spawn).
 * - If an override value is `null`, removes the key.
 */
export function mergeEnv(baseEnv = process.env, overrides = {}, platform = process.platform) {
  const out = {}
  const keyMap = new Map() // lower -> actual key in `out` (Windows only)

  const assign = (k, v) => {
    if (v === undefined) return
    if (platform === 'win32') {
      const lower = String(k).toLowerCase()
      const existing = keyMap.get(lower)
      if (v === null) {
        if (existing) delete out[existing]
        keyMap.delete(lower)
        return
      }
      if (existing && existing !== k) {
        delete out[existing]
      }
      keyMap.set(lower, k)
      out[k] = String(v)
      return
    }
    if (v === null) {
      delete out[k]
      return
    }
    out[k] = String(v)
  }

  if (baseEnv && typeof baseEnv === 'object') {
    for (const [k, v] of Object.entries(baseEnv)) {
      if (v !== undefined) assign(k, v)
    }
  }
  if (overrides && typeof overrides === 'object') {
    for (const [k, v] of Object.entries(overrides)) {
      assign(k, v)
    }
  }
  return out
}

/**
 * Normalize a filesystem path or `file://` URI into a stable comparison key.
 * - Handles `file://` URIs and Windows `\\?\` extended path prefixes.
 * - Normalizes separators to `/` and preserves root `/` and Windows drive root `c:/`.
 * - Lowercases on win32 (or when platform === 'win32').
 */
export function normalizePathKey(raw, platform = process.platform) {
  if (typeof raw !== 'string') return ''
  let text = raw.trim()
  if (!text) return ''

  if (text.startsWith('file://')) {
    try {
      text = fileURLToPath(text)
    } catch {
      text = text.replace(/^file:\/\//i, '')
    }
  }

  // Strip Windows extended-length prefix \\?\ or \\?\UNC\
  if (text.startsWith('\\\\?\\UNC\\')) {
    text = '\\\\' + text.slice(8)
  } else if (text.startsWith('\\\\?\\')) {
    text = text.slice(4)
  }

  let normalized = text.replace(/\\/g, '/')
  // Preserve POSIX root `/` or Windows drive root `C:/`
  if (/^[a-zA-Z]:\/+$/.test(normalized)) {
    normalized = `${normalized[0]}:/`
  } else if (/^\/+$/.test(normalized)) {
    normalized = '/'
  } else {
    normalized = normalized.replace(/\/+$/, '')
  }

  if (platform === 'win32' || /^[a-zA-Z]:\//.test(normalized)) {
    normalized = normalized.toLowerCase()
  }
  return normalized
}

/**
 * Extract the last non-empty path segment safely across POSIX and Windows paths,
 * ignoring trailing slashes or backslashes.
 */
export function lastPathSegment(raw) {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim().replace(/[/\\]+$/, '')
  if (!trimmed) return raw.trim() ? '/' : ''
  const parts = trimmed.split(/[/\\]/)
  return parts[parts.length - 1] || trimmed
}

/**
 * Read the last `maxLines` lines from a potentially huge text/JSONL file
 * without loading the entire file into memory.
 */
export function tailFileLines(filePath, maxLines = 50, maxBytes = 256 * 1024) {
  if (!existsSync(filePath)) return []
  const st = statSync(filePath)
  const size = st.size
  if (size <= 0) return []

  const readLen = Math.min(size, Math.max(4096, maxBytes))
  const start = size - readLen
  const buf = Buffer.allocUnsafe(readLen)
  const fd = openSync(filePath, 'r')
  try {
    readSync(fd, buf, 0, readLen, start)
  } finally {
    closeSync(fd)
  }

  let text = buf.toString('utf8')
  // If we started mid-file, drop the potentially truncated first line.
  if (start > 0) {
    const firstNl = text.indexOf('\n')
    if (firstNl !== -1) text = text.slice(firstNl + 1)
  }
  const lines = text.split(/\r?\n/).filter(Boolean)
  return lines.slice(-Math.max(1, maxLines))
}

/**
 * Safe JSON stringify helper that survives BigInt and circular references.
 */
export function safeStableJson(value) {
  const seen = new WeakSet()
  try {
    return JSON.stringify(value, (_k, v) => {
      if (typeof v === 'bigint') return v.toString()
      if (v && typeof v === 'object') {
        if (seen.has(v)) return '[Circular]'
        seen.add(v)
      }
      return v
    })
  } catch {
    return String(value)
  }
}

/**
 * Resolve path relative to baseDir if not already absolute.
 */
export function resolveFrom(baseDir, target) {
  if (!target) return baseDir
  const expanded = expandHome(String(target))
  return isAbsolute(expanded) ? expanded : resolve(baseDir, expanded)
}
