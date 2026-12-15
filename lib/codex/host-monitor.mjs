// Host-process health sampling for the native route.
//
// A hard V8 out-of-memory exit takes the whole desktop host down with code 134
// and leaves only "reconnecting" in the UI. This sampler records when the host
// heap moved and when the event loop stalled, so a later crash has a time series
// instead of a single fatal line. It records how much and when, never which
// plugin caused it: attribution needs host-side span tracing this plugin cannot
// reach.
//
// Stalls are read from this sampler's own timer drift. `monitorEventLoopDelay`
// was measured on Node 24.14.1 to report a 300 ms synchronous block as a 16 ms
// baseline reading, so it cannot be trusted for this.
//
// Healthy hosts write nothing.

import { performance } from 'node:perf_hooks'

const MB = 1048576

/**
 * @param {{ record(entry: object): void }} ledger
 * @param {object} [options]
 * @param {number} [options.intervalMs] how often to evaluate and maybe record
 * @param {number} [options.stallMs] timer drift that counts as a stall
 * @param {number} [options.heapStepMb] heap movement that counts as a change
 * @returns {() => void} disposer
 */
export function watchHost(ledger, options = {}) {
  const intervalMs = options.intervalMs ?? 30_000
  const stallMs = options.stallMs ?? 500
  const heapStepMb = options.heapStepMb ?? 256
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return () => {}

  // A coarse tick cannot see a stall shorter than its own period, so sample
  // drift often and evaluate the ledger entry on the caller's slower cadence.
  const tickMs = Math.min(1000, intervalMs)
  const flushEvery = Math.max(1, Math.round(intervalMs / tickMs))
  let expected = performance.now() + tickMs
  let maxDriftMs = 0
  let ticks = 0
  let lastHeapMb = 0

  const timer = setInterval(() => {
    const now = performance.now()
    const drift = now - expected
    expected = now + tickMs
    if (drift > maxDriftMs) maxDriftMs = drift
    if (++ticks < flushEvery) return
    ticks = 0

    const usage = process.memoryUsage()
    const heapMb = Math.round(usage.heapUsed / MB)
    const observedStallMs = Math.round(maxDriftMs)
    maxDriftMs = 0
    if (Math.abs(heapMb - lastHeapMb) < heapStepMb && observedStallMs < stallMs) return
    lastHeapMb = heapMb
    ledger.record({
      kind: 'host-health',
      heapMb,
      stallMs: observedStallMs,
      rssMb: Math.round(usage.rss / MB),
      externalMb: Math.round(usage.external / MB),
      arrayBuffersMb: Math.round(usage.arrayBuffers / MB),
    })
  }, tickMs)
  // A sampler must never hold the host process open.
  timer.unref?.()

  return () => clearInterval(timer)
}
