// Last readiness result per agent command line, kept on disk so reopening the
// settings page (or restarting DSH) still shows what was checked. A broken or
// missing file only costs the page its history; every read and write is best
// effort and never fails the detection request.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

// Enough history for every configured route plus edited variants, without
// letting a busy edit loop grow the file without bound.
export const MAX_AGENT_CHECKS = 100

function readAll(file) {
  if (typeof file !== 'string' || file.length === 0) return {}
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    const source = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    const map = source.checks && typeof source.checks === 'object' && !Array.isArray(source.checks)
      ? source.checks
      : source
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {}
  } catch {
    return {}
  }
}

/** Read the stored signature -> check map; unreadable files read as empty. */
export function readAgentChecks(file) {
  const all = readAll(file)
  const checks = {}
  for (const [signature, check] of Object.entries(all)) {
    if (typeof signature !== 'string' || signature.length === 0) continue
    if (!check || typeof check !== 'object' || Array.isArray(check)) continue
    checks[signature] = check
  }
  return checks
}

/** Store one check under its canonical agent signature, capped oldest-first. */
export function writeAgentCheck(file, signature, check) {
  if (typeof file !== 'string' || file.length === 0 || typeof signature !== 'string' || signature.length === 0) return false
  if (!check || typeof check !== 'object' || Array.isArray(check)) return false
  try {
    const checks = readAgentChecks(file)
    checks[signature] = check
    const entries = Object.entries(checks)
    const kept = entries.slice(Math.max(0, entries.length - MAX_AGENT_CHECKS))
    mkdirSync(dirname(file), { recursive: true })
    const temporary = `${file}.tmp`
    writeFileSync(temporary, `${JSON.stringify({ version: 1, checks: Object.fromEntries(kept) }, null, 2)}\n`, 'utf8')
    renameSync(temporary, file)
    return true
  } catch {
    return false
  }
}
