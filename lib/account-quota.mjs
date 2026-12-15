// Account-level facts an ACP route reports about itself: the grants behind its
// quota badge, and the wording for a turn the account is not entitled to run.
//
// Neither needs to know which agent it is talking to. `account/usage_stats` is a
// vendor extension whose sections are named and shaped per plan, so every
// section is walked and the ones that report grants are flattened in the
// agent's own order. An agent that answers something else yields `null`, which
// hides the badge instead of erroring.

/** A percentage as the badge reads it: finite and inside the track. */
const clampPercent = (value) => {
  // A grant with no total serialises its share as `null`, and `Number(null)`
  // would read as "nothing used".
  if (value === null || value === undefined || typeof value === 'boolean') return null
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.max(0, Math.min(100, number))
}

/** An epoch in milliseconds, or `null` for anything the badge cannot place. */
const epochMs = (value) => {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

/**
 * The limits a plan meters by time, by the key the agent gives them: a coding
 * plan's token windows, and the rolling/weekly/monthly windows of the other
 * plans an agent aggregates into the same answer.
 */
const TIMED_LIMIT_MINS = {
  token_5h: 300,
  token_week: 7 * 1440,
  rolling: 300,
  session: 300,
  weekly: 7 * 1440,
  monthly: 30 * 1440,
}

const text = (value) => (typeof value === 'string' && value.length > 0 ? value : undefined)

/** One reported limit or grant as a badge window, or `null` if it has no share. */
function windowOf(entry) {
  // Two spellings in one answer: a plan's windows say `usagePercent`, a coding
  // plan's items say `usedPercent`.
  const usedPercent = clampPercent(entry?.usagePercent ?? entry?.usedPercent)
  if (usedPercent === null) return null
  // A grant metered per model is named by the agent ("GLM-5.4"); a time window
  // is named by its length, which the badge derives itself when the key says.
  const label = text(entry?.label) ?? ''
  const name = text(entry?.model)
    ?? text(label.includes('·') ? label.split('·').pop().trim() : '')
    ?? text(entry?.modelIds?.[0])
    ?? text(label)
  const minutes = TIMED_LIMIT_MINS[entry?.key]
  // ponytail: a one-time grant's expiry rides the same slot a window's reset
  // does, so the badge words both as "reset"; an `expiresAt` field plus one
  // label would say it right, add when a plan's grants stop refilling.
  const resetsAt = epochMs(entry?.resetsAt ?? entry?.nextResetTime)
  return {
    ...Number.isFinite(minutes) ? { windowDurationMins: minutes } : name === undefined ? {} : { label: name },
    usedPercent,
    ...resetsAt === null ? {} : { resetsAt: new Date(resetsAt).toISOString() },
  }
}

/**
 * Flatten an `account/usage_stats` payload into badge windows.
 * @returns {{planType: string|null, windows: object[]}|null}
 */
export function usageWindowsOf(stats) {
  if (stats === null || typeof stats !== 'object') return null
  const windows = []
  const plans = []
  for (const section of Object.values(stats)) {
    // `windows`: grants metered per model (a start plan). `items`: the limits of
    // a coding plan. A section of another shape carries no badge windows.
    const entries = section?.windows ?? section?.items
    if (section?.kind !== 'success' || !Array.isArray(entries)) continue
    const before = windows.length
    for (const entry of entries) {
      const window = windowOf(entry)
      if (window !== null) windows.push(window)
    }
    if (windows.length === before) continue
    // `planName` names a promo plan; a coding plan only reports a `level`
    // ("pro"), which is a tier the vendor renders capitalised.
    const plan = text(section.planName)
      ?? text(section.level)?.replace(/^./, (first) => first.toUpperCase())
    if (plan !== undefined && !plans.includes(plan)) plans.push(plan)
  }
  if (windows.length === 0) return null
  return { planType: plans.length > 0 ? plans.join(' + ') : null, windows }
}

/**
 * Turn failures the user can act on. An agent whose remote inference refuses the
 * request answers 403 with a pricing URL and a tier flag, which says nothing in
 * a transcript, so that one answer is replaced by a sentence. Every other
 * failure keeps the agent's own words, and the ledger always records them.
 */
export function turnFailureText(error) {
  const message = String(error?.message ?? error ?? '')
  // Only a status is evidence: a "403" elsewhere in the text (a byte count, a
  // path) must not be read as the account being refused.
  const refused = /\(403\)|\bstatus(?:\s*code)?\s*:?\s*403\b|\bhttp\s*403\b|\b403\s*forbidden\b/i.test(message)
  if (!refused) return message
  if (!/isHighestTier|pricingUrl|allowance|quota|insufficient|tier|subscri|credit|entitle/i.test(message)) return message
  return '该账号等级/额度不足，本轮无法推理（agent 返回 403）'
}
