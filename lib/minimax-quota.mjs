// MiniMax "Token Plan" quota, read from the CLI's own account.
//
// `mcode acp` advertises no quota method (`mcode/account/usage` is -32601), so
// the numbers come from the same three HTTP calls the CLI's own `/usage` panel
// makes. Every value is optional and every failure is recoverable: a missing
// login, a rotated signature salt or an offline network hides the badge instead
// of failing a turn.
//
// The handshake, taken from the bundled CLI:
//   1. GET  {agent}/v1/api/user/info              -> real_user_id
//   2. GET  {agent}/matrix/api/v1/user/get_user_extra_info   -> op_group_id, has_token_plan
//   3. GET  {site}/v1/api/openplatform/coding_plan/remains   + X-Group-Id
import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const AGENT_HOSTS = { cn: 'https://agent.minimax.cn', en: 'https://agent.minimax.io' }
const SITE_HOSTS = { cn: 'https://www.minimaxi.com', en: 'https://platform.minimax.io' }
// The CLI signs its own requests with this constant (chunk-YRSSJM3B.js). A
// rotation upstream makes the badge hide, never the session fail.
const SIGNATURE_SALT = 'I*7Cf%WZ#S&%1RlZJ&C2'
const TIMEOUT_MS = 6_000
const FIVE_HOURS_MINS = 300
const WEEKLY_MINS = 10_080

const md5 = (text) => createHash('md5').update(text).digest('hex')

/** Region and OAuth token from the CLI's own profile directory. */
export function minimaxCredentials(home = homedir()) {
  const profile = join(home, '.minimax')
  const regionFile = join(profile, 'preferences', 'mcode-region.json')
  let region = 'cn'
  try {
    const parsed = JSON.parse(readFileSync(regionFile, 'utf8'))
    const value = parsed?.regions?.prod
    if (value === 'cn' || value === 'en') region = value
  } catch { /* default region */ }
  const authFile = join(profile, 'auth', 'prod', region, 'mcode-public', 'auth.json')
  if (!existsSync(authFile)) return { region, token: null }
  try {
    const parsed = JSON.parse(readFileSync(authFile, 'utf8'))
    const key = Object.keys(parsed?.records ?? {}).find((entry) => entry.includes('oauth'))
    const record = key === undefined ? undefined : parsed.records[key]
    const token = typeof record?.accessToken === 'string' ? record.accessToken.trim() : ''
    const expiresAt = Number(record?.expiresAtMs ?? 0)
    if (!token || (Number.isFinite(expiresAt) && expiresAt > 0 && expiresAt < Date.now())) return { region, token: null }
    return { region, token }
  } catch {
    return { region, token: null }
  }
}

/** One signed `matrix` request, as the CLI builds it. */
async function matrix(region, token, path, body, userId = '0') {
  const host = AGENT_HOSTS[region]
  const now = Date.now()
  const params = new URLSearchParams({
    device_platform: 'web',
    biz_id: '3',
    app_id: '3001',
    version_code: '22201',
    unix: String(now),
    timezone_offset: String(new Date(now).getTimezoneOffset() * -60),
    sys_language: region === 'cn' ? 'zh' : 'en',
    lang: region === 'cn' ? 'zh' : 'en',
    device_id: '0',
    user_id: userId,
    client: 'desktop',
    region,
    is_desktop: '1',
  })
  const url = new URL(path, host)
  url.search = params.toString()
  const payload = body === undefined ? '' : JSON.stringify(body)
  const seconds = Math.floor(now / 1000)
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      yy: md5(`${encodeURIComponent(`${url.pathname}${url.search}`)}_${payload || '{}'}${md5(String(now))}ooui`),
      'x-timestamp': String(seconds),
      'x-signature': md5(`${seconds}${SIGNATURE_SALT}${payload}`),
    },
    ...body === undefined ? {} : { body: payload },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`matrix ${path} -> ${response.status}`)
  return response.json()
}

const numberOr = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)

/** One window from `current_<kind>_*`; `status === 3` means unlimited. */
function windowOf(entry, kind) {
  const prefix = `current_${kind}`
  // The interval window calls the same field `remains_time` (no prefix); the
  // weekly one is prefixed. Both are milliseconds.
  const resetSeconds = numberOr(entry[kind === "interval" ? "remains_time" : `${kind}_remains_time`], 0) / 1000
  if (entry[`${prefix}_status`] === 3) return { unused: true, usedPercent: 0, resetsAt: resetsAtFrom(resetSeconds) }
  const percent = numberOr(entry[`${prefix}_remaining_percent`], undefined)
  const total = numberOr(entry[`${prefix}_total_count`], 0)
  const used = numberOr(entry[`${prefix}_usage_count`], 0)
  const remaining = percent !== undefined ? percent : total > 0 ? (used / total) * 100 : undefined
  if (remaining === undefined) return null
  return {
    usedPercent: Math.max(0, Math.min(100, Math.round(100 - remaining))),
    ...resetsAtFrom(resetSeconds) === null ? {} : { resetsAt: resetsAtFrom(resetSeconds) },
  }
}

function resetsAtFrom(value) {
  const number = numberOr(value, 0)
  if (number <= 0) return null
  return new Date(Date.now() + number * 1000).toISOString()
}

/** The `general` row (or the row matching the model), as the CLI picks it. */
export function normalizeRemains(body, model) {
  // `{model_remains, base_resp}` at the top level, `{data:{...}}` on the
  // envelope the CLI's typed client sees. Accept both.
  const rows = Array.isArray(body?.model_remains)
    ? body.model_remains
    : Array.isArray(body?.data?.model_remains) ? body.data.model_remains : []
  const name = (row) => (typeof row?.model_name === 'string' ? row.model_name.toLowerCase() : '')
  const wanted = typeof model === 'string' && model.includes('/') ? model.slice(model.indexOf('/') + 1).toLowerCase() : ''
  const row = rows.find((entry) => name(entry) === 'general')
    ?? rows.find((entry) => wanted.length > 0 && name(entry) === wanted && !/video/i.test(wanted))
    ?? null
  if (row === null) return null
  const primary = windowOf(row, 'interval')
  const secondary = windowOf(row, 'weekly')
  if (primary === null && secondary === null) return null
  return { primary, secondary }
}

/**
 * Resolve the token-plan quota for one MiniMax account.
 * @returns {Promise<{status: string, providerId: string, primary?: object, secondary?: object, planType?: string, reason?: string}>}
 */
export async function readMinimaxQuota({ model, home } = {}) {
  const { region, token } = minimaxCredentials(home)
  if (!token) return { status: 'signed-out', reason: 'no-minimax-session' }
  try {
    const info = await matrix(region, token, '/v1/api/user/info')
    const data = info?.data ?? info ?? {}
    const user = data.userInfo ?? data.user_info ?? {}
    const realUserID = typeof (user.realUserID ?? user.real_user_id) === 'string' ? (user.realUserID ?? user.real_user_id) : ''
    // The extra-info call needs the real user id inside the signed query.
    const extra = await matrix(region, token, '/matrix/api/v1/user/get_user_extra_info', {}, realUserID)
    const extraData = extra?.data ?? extra ?? {}
    const workspaces = Array.isArray(extraData.workspaces) ? extraData.workspaces : []
    const personal = workspaces.find((entry) => entry?.workspace_type === 0) ?? workspaces[0] ?? {}
    const hasTokenPlan = (personal.has_token_plan ?? extraData.has_token_plan) === true
    const groupId = personal.op_group_id ?? extraData.op_group_id
    const tier = typeof personal.token_plan_tier === 'string' ? personal.token_plan_tier : undefined
    if (!hasTokenPlan) return { status: 'not-subscribed', reason: 'no-token-plan', planType: tier }
    if (typeof groupId !== 'string' || groupId.length === 0) return { status: 'unknown', reason: 'no-group-id', planType: tier }
    const url = new URL('/v1/api/openplatform/coding_plan/remains', SITE_HOSTS[region])
    url.searchParams.set('business', 'Agent')
    url.searchParams.set('device_platform', 'desktop')
    const response = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-Group-Id': groupId },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return { status: 'unknown', reason: `remains-http-${response.status}`, planType: tier }
    const body = await response.json()
    const windows = normalizeRemains(body, model)
    if (windows === null) return { status: 'unknown', reason: 'no-quota-windows', planType: tier }
    return { status: 'available', providerId: 'minimax-code', planType: tier, ...windows }
  } catch (error) {
    return { status: 'unknown', reason: String(error?.message ?? error) }
  }
}

export const MINIMAX_WINDOWS = { primaryMins: FIVE_HOURS_MINS, secondaryMins: WEEKLY_MINS }
