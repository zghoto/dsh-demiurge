// Account quota through ACP: the vendor usage extension and the wording for a
// turn the account is not entitled to run.
//
//   node scripts/test-account-quota.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const fakeServer = join(here, 'fake-acp-server.mjs')

const stubSource = `
export class LlmAdapter {
  providerInfo(provider) { return { id: provider, name: provider } }
  providerRetryPolicy() {}
  listModels() { return Promise.resolve([]) }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
}
export class LlmError extends Error {}
export const EMPTY_RESPONSE_CODE = 'EMPTY_RESPONSE'
export const LLM_FAILURE_CODES = {}
export function ToolCallId(id) { return id }
export function attributionHeaders() { return { 'user-agent': 'test' } }
`
const stubUrl = 'data:text/javascript;base64,' + Buffer.from(stubSource).toString('base64')
const acpStubUrl = 'data:text/javascript;base64,' + Buffer.from('export {}').toString('base64')
register('data:text/javascript;base64,' + Buffer.from(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  if (specifier === '@agentclientprotocol/sdk') return { url: ${JSON.stringify(acpStubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`).toString('base64'), pathToFileURL(here + '/'))

const { usageWindowsOf, turnFailureText } = await import('../lib/account-quota.mjs')
const { AcpAdapter } = await import('../lib/acp/adapter.mjs')
const { createFakeAcpSdk } = await import('./fake-acp-sdk.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')

// The payload a Start Plan account actually answered (2026-12-12): grants are
// per model and one-time, so `resetsAt` is an expiry and the section carries the
// plan name.
{
  const usage = usageWindowsOf({
    glm: { kind: 'unavailable' },
    zcode: {
      kind: 'success',
      planName: 'ZCode Start Plan',
      windows: [
        { key: 'ent-1', label: 'ZCode Start Plan · GLM-5.4', usagePercent: 1.7505666666666666, resetsAt: 1797091199000 },
        { key: 'ent-2', label: 'ZCode Start Plan · GLM-5.3-Flash', usagePercent: 0 },
      ],
    },
  })
  assert.equal(usage?.planType, 'ZCode Start Plan')
  assert.deepEqual(usage.windows.map((window) => window.label), ['GLM-5.4', 'GLM-5.3-Flash'])
  assert.equal(usage.windows[0].usedPercent, 1.7505666666666666)
  assert.equal(usage.windows[0].resetsAt, new Date(1797091199000).toISOString())
  assert.ok(!('resetsAt' in usage.windows[1]), 'a grant without an expiry drops the marker')
}

// The same method's other successful shape: a coding plan reports `items` with
// `usedPercent`, a `level` instead of a name, and `nextResetTime` as an epoch.
{
  const usage = usageWindowsOf({
    glm: {
      kind: 'success',
      level: 'pro',
      items: [
        { key: 'token_5h', label: '5h', usedPercent: 12.5, nextResetTime: 1797091199000 },
        { key: 'mcp', label: 'MCP', usedPercent: 0, usedCount: 0, totalCount: 1000 },
      ],
    },
    zcode: { kind: 'unavailable' },
  })
  assert.equal(usage?.planType, 'Pro', 'a level is a tier, rendered the way the vendor renders it')
  assert.deepEqual(usage.windows[0], {
    windowDurationMins: 300,
    usedPercent: 12.5,
    resetsAt: new Date(1797091199000).toISOString(),
  }, 'a token window is named by its length, not by the raw label')
  assert.deepEqual(usage.windows[1], { label: 'MCP', usedPercent: 0 },
    'a limit with no window length keeps the agent label')
}

// An agent may aggregate several plans: every section that reports grants counts,
// in the agent's own order, and each plan name is kept once.
{
  const usage = usageWindowsOf({
    glm: { kind: 'success', level: 'max', items: [{ key: 'token_week', label: 'Week', usedPercent: 40 }] },
    opencode: { kind: 'success', windows: [{ key: 'monthly', label: 'Month', usagePercent: 3 }] },
    antigravity: { kind: 'success', groups: [{ name: 'Claude', buckets: [{ id: 'b', label: '5h', usagePercent: 1 }] }] },
    zcode: { kind: 'success', planName: 'ZCode Start Plan', windows: [{ key: 'ent-1', label: 'Plan · GLM-5.4', usagePercent: 2 }] },
  })
  assert.deepEqual(usage.windows.map((window) => window.windowDurationMins ?? window.label), [10080, 43200, 'GLM-5.4'],
    'time windows keep their length and the model groups stay out of the badge')
  assert.equal(usage.planType, 'Max + ZCode Start Plan')
}

// A shape nobody can read is no badge at all, never a throw.
{
  assert.equal(usageWindowsOf(null), null)
  assert.equal(usageWindowsOf({}), null)
  assert.equal(usageWindowsOf({ zcode: { kind: 'auth_error' } }), null)
  assert.equal(usageWindowsOf({ zcode: { kind: 'success', windows: [{ usagePercent: 'nope' }] } }), null,
    'a window with no number is dropped')
  assert.equal(usageWindowsOf({ glm: { kind: 'success', level: 'pro', items: [] } }), null,
    'a plan with no readable limit is no plan')
  assert.equal(usageWindowsOf({ glm: { kind: 'success', items: [{ key: 'token_5h', usedPercent: null }] } }), null,
    'a grant with no total reports null, which is not zero usage')
}

// The agent's remote inference answers 403 with a pricing URL and a tier flag.
{
  const raw = 'inference.remoteChat.stream failed (403): {"isHighestTier":false,"pricingUrl":"https://example.invalid/pricing?client=qoder"}'
  const refused = '该账号等级/额度不足，本轮无法推理（agent 返回 403）'
  assert.equal(turnFailureText(new Error(raw)), refused)
  assert.equal(turnFailureText(raw), refused, 'a bare string is translated too')
  assert.equal(turnFailureText(new Error('http 403: no credit left on this account')), refused)
  assert.equal(turnFailureText(new Error('request failed (403): invalid key')), 'request failed (403): invalid key',
    'a 403 without a tier or allowance wording keeps the agent text')
  assert.equal(turnFailureText(new Error('read 403 bytes from the socket')), 'read 403 bytes from the socket',
    'a number that happens to be 403 is not a status')
  assert.equal(turnFailureText(new Error('ECONNRESET')), 'ECONNRESET', 'an unrelated failure keeps its text')
  assert.equal(turnFailureText(undefined), '')
}

// End to end: the badge's data comes from the agent itself, and the probe closes
// the process it started.
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-usage-'))
  const ledger = new Ledger(join(dir, 'ledger.jsonl'))
  const handles = []
  const makeHandle = (env = {}) => {
    const child = spawn(process.execPath, [fakeServer], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
    child.stderr.on('data', () => {})
    let exited = false
    const done = new Promise((resolve) => child.on('exit', (code) => { exited = true; resolve(code) }))
    return {
      stdin: child.stdin,
      stdout: child.stdout,
      done,
      waitForExit: () => done,
      terminate: () => child.kill(),
      get exited() { return exited },
    }
  }
  const agent = { id: 'acp-usage', name: 'Usage', command: process.execPath, args: [fakeServer], env: {}, models: [{ id: 'model-a' }] }
  const adapter = new AcpAdapter({
    sdk: createFakeAcpSdk(),
    ledger,
    sessionCwd: () => dir,
    spawn: () => {
      const handle = makeHandle()
      handles.push(handle)
      return handle
    },
    idleShutdownMs: 0,
  })
  adapter.updateAgents([agent])
  const usage = usageWindowsOf(await adapter.accountUsage(agent))
  assert.equal(usage?.planType, 'Fake Start Plan')
  assert.deepEqual(usage.windows.map((window) => window.label), ['Model A', 'Model B'],
    'the non-numeric window is dropped')
  assert.equal(handles.length, 1, 'the read starts one process')
  assert.equal(handles[0].exited, true, 'and closes it again')

  // A route that answers "no such method" is remembered: the next refresh must
  // not start it again just to ask the same question.
  const withoutMethod = new AcpAdapter({
    sdk: createFakeAcpSdk(),
    ledger,
    sessionCwd: () => dir,
    spawn: () => {
      const handle = makeHandle({ ACP_TEST_NO_USAGE: '1' })
      handles.push(handle)
      return handle
    },
    idleShutdownMs: 0,
  })
  withoutMethod.updateAgents([agent])
  const before = handles.length
  assert.equal(await withoutMethod.accountUsage(agent), null)
  assert.equal(handles.length, before + 1, 'the first ask starts the route')
  assert.equal(await withoutMethod.accountUsage(agent), null)
  assert.equal(handles.length, before + 1, 'a remembered "no such method" is not asked again')

  // No protocol streams means no badge rather than a failed turn.
  const streamless = new AcpAdapter({
    sdk: createFakeAcpSdk(),
    ledger,
    sessionCwd: () => dir,
    spawn: () => ({}),
    idleShutdownMs: 0,
  })
  streamless.updateAgents([agent])
  assert.equal(await streamless.accountUsage(agent), null)

  await adapter.dispose()
  await withoutMethod.dispose()
  await streamless.dispose()
  rmSync(dir, { recursive: true, force: true })
}

console.log('account-quota: ok')
