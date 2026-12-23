// Structured error classifier for LLM providers, CLI runners, and orchestration dispatch.
// Inspired by multica's taskfailure classifier: separates retryable network blips from
// rate limits, billing/quota exhaustion, auth failures, and context-window overflows.

/**
 * Classify a runtime error into an actionable category with retry guidance.
 * @param {unknown} error
 * @returns {{ kind: string, retryable: boolean, shouldResetSession: boolean, retryAfterMs: number, message: string }}
 */
export function classifyFailure(error) {
  const message = String(error?.message ?? error ?? '').trim()
  const lower = message.toLowerCase()
  const status = Number(error?.status ?? error?.statusCode ?? 0) || 0

  // 1. Context window overflow: never retry on the same session; requires fresh session/compaction.
  if (
    /\bcontext[_\s-]?length[_\s-]?exceeded\b/i.test(message)
    || /\bmaximum context length\b/i.test(message)
    || /\bprompt is too long\b/i.test(message)
    || /\btoken limit exceeded\b/i.test(message)
    || /\bcontext window\b.*\b(exceeded|full|overflow)\b/i.test(message)
  ) {
    return { kind: 'context_overflow', retryable: false, shouldResetSession: true, retryAfterMs: 0, message }
  }

  // 2. Billing / quota / balance exhaustion: non-retryable, surface directly to user.
  if (
    /\b(insufficient[_\s-]?quota|quota[_\s-]?exceeded|billing|insufficient[_\s-]?balance|out of credits|credit balance)\b/i.test(message)
    || (status === 402)
    || (status === 403 && /\b(quota|limit|balance|credit|plan)\b/i.test(lower))
  ) {
    return { kind: 'quota_exhausted', retryable: false, shouldResetSession: false, retryAfterMs: 0, message }
  }

  // 3. Rate limit / TPM / RPM throttling: retryable with backoff.
  if (
    status === 429
    || /\b(429|rate[_\s-]?limit|too many requests|requests per minute|tokens per minute|overloaded|capacity)\b/i.test(message)
  ) {
    return { kind: 'rate_limit', retryable: true, shouldResetSession: false, retryAfterMs: 15_000, message }
  }

  // 4. Authentication / authorization errors: non-retryable.
  if (
    status === 401
    || status === 403
    || /\b(unauthorized|invalid[_\s-]?api[_\s-]?key|authentication required|auth[_\s-]?failed|forbidden)\b/i.test(message)
  ) {
    return { kind: 'auth_error', retryable: false, shouldResetSession: false, retryAfterMs: 0, message }
  }

  // 5. Transient provider/network errors: safe to retry once or twice.
  if (
    status === 502 || status === 503 || status === 504 || status === 529
    || /\b(econnreset|econnrefused|etimedout|epipe|enotfound|fetch failed|socket hang up|network error|bad gateway|service unavailable|gateway timeout|timed out)\b/i.test(message)
  ) {
    return { kind: 'provider_network', retryable: true, shouldResetSession: false, retryAfterMs: 3_000, message }
  }

  return { kind: 'unknown', retryable: false, shouldResetSession: false, retryAfterMs: 0, message }
}
