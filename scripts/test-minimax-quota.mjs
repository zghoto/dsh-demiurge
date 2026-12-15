// MiniMax token-plan quota: the wire shape is the CLI's own, so the fixture is a
// real `coding_plan/remains` answer (millisecond `remains_time`, `general` row).
import { normalizeRemains } from '../lib/minimax-quota.mjs'

const failures = []
const check = (name, ok) => { if (!ok) failures.push(name) }

const fixture = {
  model_remains: [{
    model_name: 'general',
    remains_time: 17_999_997,
    weekly_remains_time: 464_913_081,
    current_interval_status: 1,
    current_interval_remaining_percent: 100,
    current_weekly_status: 2,
    current_weekly_remaining_percent: 0,
  }],
  base_resp: { status_code: 0 },
}

const before = Date.now()
const windows = normalizeRemains(fixture, 'minimax/MiniMax-M3.1-Flash')
check('top-level model_remains is read', windows !== null)
check('5h window uses the unprefixed remains_time', windows?.primary?.usedPercent === 0)
check('7d window uses weekly_remains_time', windows?.secondary?.usedPercent === 100)
const hours = (iso) => (new Date(iso).getTime() - before) / 3_600_000
check('5h resets in about five hours', hours(windows.primary.resetsAt) > 4.5 && hours(windows.primary.resetsAt) < 5.5)
check('7d resets in about five days', hours(windows.secondary.resetsAt) > 120 && hours(windows.secondary.resetsAt) < 140)

// `status === 3` is the account's unlimited marker, not 100% remaining.
const unlimited = normalizeRemains({
  model_remains: [{ model_name: 'general', current_interval_status: 3, current_interval_remaining_percent: 0 }],
}, 'x')
check('unlimited interval is reported as unused', unlimited?.primary?.unused === true)

check('envelope form is accepted too', normalizeRemains({ data: fixture }, 'x') !== null)
check('a response without windows is null', normalizeRemains({ model_remains: [] }, 'x') === null)

if (failures.length > 0) {
  console.error('minimax-quota: failed\n - ' + failures.join('\n - '))
  process.exit(1)
}
console.log('minimax-quota: all checks passed')
