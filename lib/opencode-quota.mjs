// OpenCode Go ("opg") plan quota.
//
// `opg` is a plain DSH provider (OpenAI-compatible base URL), so the only quota
// source is the Zen gateway's own usage endpoint. `percent` is the fraction
// USED, over three windows: rolling 5h, weekly, monthly.
//
// Endpoint: GET https://opencode.ai/zen/go/v1/usage  (Bearer)
import { readFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const USAGE_URL = 'https://opencode.ai/zen/go/v1/usage'
const TIMEOUT_MS = 6_000
export const OPENCODE_PROVIDER_ID = 'opg'
export const OPENCODE_WINDOWS = { primaryMins: 300, secondaryMins: 10_080, tertiaryMins: 43_200 }

const readIfPresent = (path) => {
  try { return existsSync(path) ? readFileSync(path, 'utf8').replace(/^\uFEFF/, '') : '' } catch { return '' }
}

/** First key found wins: env, then the DSH credential file, then `opencode`'s own login. */
export function opencodeKey(home = homedir(), env = process.env) {
  for (const name of ['OPG_API_KEY', 'OPENCODE_GO_API_KEY', 'OPENCODE_API_KEY']) {
    const value = env[name]
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  }
  const dshHome = typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim().length > 0
    ? env.DSH_HOME.trim()
    : join(home, '.dsh')
  const credentials = readIfPresent(join(dshHome, '.credentials.yaml'))
  for (const name of ['OPG_API_KEY', 'OPENCODE_GO_API_KEY', 'OPENCODE_API_KEY']) {
    const match = new RegExp(`^\\s*${name}:\\s*(\\S+)\\s*$`, 'mu').exec(credentials)
    if (match !== null) return match[1].replace(/^['"]|['"]$/gu, '')
  }
  const authCandidates = []
  if (typeof env.XDG_DATA_HOME === 'string' && env.XDG_DATA_HOME.trim().length > 0) {
    authCandidates.push(join(env.XDG_DATA_HOME.trim(), 'opencode', 'auth.json'))
  }
  if (typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim().length > 0) {
    authCandidates.push(join(env.LOCALAPPDATA.trim(), 'opencode', 'auth.json'))
  }
  if (typeof env.APPDATA === 'string' && env.APPDATA.trim().length > 0) {
    authCandidates.push(join(env.APPDATA.trim(), 'opencode', 'auth.json'))
  }
  authCandidates.push(join(home, '.local', 'share', 'opencode', 'auth.json'))
  for (const authPath of authCandidates) {
    const auth = readIfPresent(authPath)
    if (auth.length === 0) continue
    try {
      const parsed = JSON.parse(auth)
      for (const id of ['opencode-go', 'opencode']) {
        const entry = parsed?.[id]
        if (typeof entry?.key === 'string' && entry.key.trim().length > 0) return entry.key.trim()
      }
    } catch { /* unreadable login */ }
  }
  return null
}

/** `percent` is used; a window without a usable percent is dropped, not zeroed. */
function windowOf(entry) {
  if (!entry || typeof entry !== 'object') return null
  if (typeof entry.status === 'string' && entry.status !== 'ok' && entry.status !== 'exceeded') return null
  const percent = typeof entry.percent === 'number' && Number.isFinite(entry.percent) ? entry.percent : null
  if (percent === null) return null
  const usedPercent = Math.max(0, Math.min(100, Math.round(percent)))
  const resetsAt = typeof entry.resetsAt === 'string' && !Number.isNaN(new Date(entry.resetsAt).getTime())
    ? new Date(entry.resetsAt).toISOString()
    : null
  return resetsAt === null ? { usedPercent } : { usedPercent, resetsAt }
}

/** Wire body -> the shared badge shape. Exported for the offline fixture test. */
export function normalizeOpencodeUsage(body) {
  const usage = body?.usage ?? body?.data?.usage ?? null
  if (!usage || typeof usage !== 'object') return null
  const primary = windowOf(usage.rolling)
  const secondary = windowOf(usage.weekly)
  const tertiary = windowOf(usage.monthly)
  if (primary === null && secondary === null && tertiary === null) return null
  return {
    ...primary === null ? {} : { primary },
    ...secondary === null ? {} : { secondary },
    ...tertiary === null ? {} : { tertiary },
  }
}

export async function readOpencodeQuota({ home, env } = {}) {
  const key = opencodeKey(home, env)
  if (key === null) return { status: 'signed-out', reason: 'no-opencode-key' }
  try {
    const response = await fetch(USAGE_URL, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${key}`,
        // The gateway rejects Node's default agent.
        'User-Agent': 'dsh-demiurge/1.0',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return { status: 'unknown', reason: `usage-http-${response.status}` }
    const windows = normalizeOpencodeUsage(await response.json())
    if (windows === null) return { status: 'unknown', reason: 'no-usage-windows' }
    return { status: 'available', providerId: OPENCODE_PROVIDER_ID, ...windows }
  } catch (error) {
    return { status: 'unknown', reason: String(error?.message ?? error) }
  }
}
