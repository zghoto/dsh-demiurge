// OpenCode Go quota: the fixture is a real `zen/go/v1/usage` answer where
// `percent` is the fraction USED.
import { normalizeOpencodeUsage, opencodeKey } from '../lib/opencode-quota.mjs'

const failures = []
const check = (name, ok) => { if (!ok) failures.push(name) }

const fixture = {
  usage: {
    rolling: { status: 'ok', percent: 13, resetsAt: '2026-12-10T07:25:28.000Z' },
    weekly: { status: 'ok', percent: 32, resetsAt: '2026-12-14T00:00:00.000Z' },
    monthly: { status: 'ok', percent: 60, resetsAt: '2027-01-01T04:45:32.000Z' },
  },
}

const windows = normalizeOpencodeUsage(fixture)
check('percent is used, not remaining', windows?.primary?.usedPercent === 13)
check('three windows are mapped', windows !== null && ['primary', 'secondary', 'tertiary'].every((key) => key in windows))
check('reset stamps survive', windows?.tertiary?.resetsAt === '2027-01-01T04:45:32.000Z')
check('percent is clamped', normalizeOpencodeUsage({ usage: { rolling: { status: 'ok', percent: 140 } } })?.primary?.usedPercent === 100)

// A broken window is dropped, not reported as 0% used.
const partial = normalizeOpencodeUsage({
  usage: { rolling: { status: 'ok', percent: 'n/a' }, weekly: { status: 'ok', percent: 7 } },
})
check('unparseable percent drops only that window', partial !== null && !('primary' in partial) && partial.secondary.usedPercent === 7)
check('non-ok status is skipped', normalizeOpencodeUsage({ usage: { rolling: { status: 'error', percent: 5 } } }) === null)
check('envelope form is accepted', normalizeOpencodeUsage({ data: fixture }) !== null)
check('empty body is null', normalizeOpencodeUsage({}) === null)

// Key resolution order: env, then the DSH credential file.
check('env wins', opencodeKey(undefined, { OPG_API_KEY: 'from-env' }) === 'from-env')
check('missing key is null', opencodeKey('C:/definitely-not-a-home', {}) === null)

if (failures.length > 0) {
  console.error('opencode-quota: failed\n - ' + failures.join('\n - '))
  process.exit(1)
}
console.log('opencode-quota: all checks passed')
