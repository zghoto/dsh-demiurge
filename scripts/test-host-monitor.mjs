// Host health sampler contract test.
//
//   node scripts/test-host-monitor.mjs
import assert from 'node:assert/strict'
import { watchHost } from '../lib/codex/host-monitor.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const record = () => {
  const entries = []
  return { entries, ledger: { record: (entry) => entries.push(entry) } }
}

// A healthy host writes nothing.
{
  const { entries, ledger } = record()
  const stop = watchHost(ledger, { intervalMs: 10, stallMs: 5000, heapStepMb: 1_000_000 })
  await sleep(80)
  stop()
  assert.equal(entries.length, 0, 'a healthy host must not write')
}

// A stall is recorded even when the heap did not move.
{
  const { entries, ledger } = record()
  const stop = watchHost(ledger, { intervalMs: 10, stallMs: 1, heapStepMb: 1_000_000 })
  const startedAt = Date.now()
  while (Date.now() - startedAt < 200) { /* block the event loop */ }
  await sleep(40)
  stop()
  assert.ok(entries.length > 0, 'a stalled event loop must be recorded')
  const entry = entries.at(-1)
  assert.equal(entry.kind, 'host-health')
  assert.ok(entry.stallMs >= 1, `expected a stall reading, got ${entry.stallMs}`)
  for (const key of ['heapMb', 'rssMb', 'externalMb', 'arrayBuffersMb']) {
    assert.ok(Number.isFinite(entry[key]), `${key} must be a number`)
  }
}

// Heap movement crosses the step threshold on its own.
{
  const { entries, ledger } = record()
  const stop = watchHost(ledger, { intervalMs: 10, stallMs: 1_000_000, heapStepMb: 1 })
  const held = []
  for (let i = 0; i < 4000; i++) held.push({ index: i, padding: 'x'.repeat(2000) })
  await sleep(60)
  stop()
  assert.ok(entries.length > 0, 'heap movement must be recorded')
  assert.ok(entries.at(-1).heapMb > 0)
  assert.equal(held.length, 4000)
}

// The disposer stops sampling and releases the histogram.
{
  const { entries, ledger } = record()
  const stop = watchHost(ledger, { intervalMs: 10, stallMs: 1, heapStepMb: 1 })
  stop()
  const after = entries.length
  const startedAt = Date.now()
  while (Date.now() - startedAt < 60) { /* block */ }
  await sleep(60)
  assert.equal(entries.length, after, 'a disposed sampler must not write')
}

// A non-positive interval disables the sampler instead of throwing.
{
  const { entries, ledger } = record()
  const stop = watchHost(ledger, { intervalMs: 0 })
  await sleep(30)
  stop()
  assert.equal(entries.length, 0)
}

console.log('host-monitor: ok')
