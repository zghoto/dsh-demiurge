// Lightweight, cached cross-platform Git working-tree snapshot helper.
// Used to ground newly switched agents in real workspace state (<= 1 KB).
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const SNAPSHOT_TTL_MS = 5_000
const MAX_SNAPSHOT_BYTES = 1024
const GIT_TIMEOUT_MS = 1500
const cache = new Map()

function runGit(cwd, args, execImpl = execFileSync) {
  try {
    const out = execImpl('git', args, {
      cwd,
      encoding: 'utf8',
      timeout: GIT_TIMEOUT_MS,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 128 * 1024,
    })
    return typeof out === 'string' ? out.trim() : ''
  } catch {
    return null
  }
}

/**
 * Capture a compact Git status + diff stat snapshot for `cwd`.
 * Returns `null` when `cwd` is not a Git repository or git is unavailable.
 * Never throws.
 */
export function captureGitSnapshot(cwd, { now = Date.now(), execImpl = execFileSync, bypassCache = false } = {}) {
  const dir = typeof cwd === 'string' ? cwd.trim() : ''
  if (!dir || !existsSync(dir)) return null

  if (!bypassCache) {
    const hit = cache.get(dir)
    if (hit && now - hit.at < SNAPSHOT_TTL_MS) return hit.value
  }

  const status = runGit(dir, ['status', '--short', '--branch'], execImpl)
  if (status === null) {
    cache.set(dir, { at: now, value: null })
    return null
  }
  const diffStat = runGit(dir, ['diff', '--stat', '--no-color'], execImpl) || ''

  const statusLines = status.split(/\r?\n/).filter(Boolean)
  const branchLine = statusLines[0]?.startsWith('##') ? statusLines[0].slice(2).trim() : ''
  const changedFiles = statusLines.filter((l) => !l.startsWith('##')).slice(0, 20)
  const diffLines = diffStat.split(/\r?\n/).filter(Boolean).slice(-8)

  const parts = []
  if (branchLine) parts.push(`Branch: ${branchLine}`)
  if (changedFiles.length > 0) {
    parts.push(`Working tree (${changedFiles.length}${statusLines.length - 1 > changedFiles.length ? '+' : ''} changed):`)
    for (const line of changedFiles) parts.push(`  ${line}`)
  } else {
    parts.push('Working tree: clean')
  }
  if (diffLines.length > 0) {
    parts.push('Diff stat:')
    for (const line of diffLines) parts.push(`  ${line}`)
  }

  let text = parts.join('\n')
  if (Buffer.byteLength(text, 'utf8') > MAX_SNAPSHOT_BYTES) {
    const kept = []
    let used = 0
    for (const line of parts) {
      const cost = Buffer.byteLength(line, 'utf8') + 1
      if (used + cost > MAX_SNAPSHOT_BYTES - 24) {
        kept.push('  … (git snapshot truncated)')
        break
      }
      kept.push(line)
      used += cost
    }
    text = kept.join('\n')
  }

  const value = {
    branch: branchLine,
    changedFiles,
    clean: changedFiles.length === 0,
    text,
  }
  if (cache.size > 64) cache.clear()
  cache.set(dir, { at: now, value })
  return value
}
