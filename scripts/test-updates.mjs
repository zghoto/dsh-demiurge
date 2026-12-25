// Offline: real --version processes, fake upstream releases.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AGENT_TEMPLATES, updateCommandFor } from '../lib/acp/agent-check.mjs'
import { checkUpdate } from '../lib/acp/updates.mjs'

const root = mkdtempSync(join(tmpdir(), 'updates test '))
const original = globalThis.fetch
const requests = []
function cli(name, version, dir = root) {
  mkdirSync(dir, { recursive: true })
  const win = process.platform === 'win32'
  const command = join(dir, win ? `${name}.cmd` : name)
  writeFileSync(command, win
    ? `@echo off\r\nif not "%*"=="--version" exit /b 1\r\necho ${name} ${version}\r\n`
    : `#!/bin/sh\n[ "$*" = --version ] || exit 1\necho '${name} ${version}'\n`, { mode: 0o755 })
  return command
}
try {
  globalThis.fetch = async (url, options) => {
    requests.push(url)
    assert.ok(options.signal instanceof AbortSignal)
    assert.equal(options.redirect, 'error')
    if (url.includes('antigravity-cli') && requests.indexOf(url) === requests.length - 1) throw new Error('connection reset')
    if (url.includes('qoderclicn')) throw new Error('network failure')
    if (url.includes('qodercli')) return new Response('invalid')
    if (url === 'https://x.ai/cli/stable') return new Response('1.10.0\n')
    if (url === 'https://pypi.org/pypi/kimi-cli/json') return Response.json({ info: { version: '1.10.0' } })
    assert.match(url, /^https:\/\/(registry\.npmjs\.org\/@[\w-]+%2F[\w-]+\/latest|antigravity-cli-auto-updater-974169037036\.us-central1\.run\.app\/manifests\/\w+\.json)$/)
    return Response.json({ version: '1.10.0' })
  }
  assert.deepEqual(await checkUpdate({ command: 'unknown' }), { status: 'unsupported' })
  assert.deepEqual(await checkUpdate({ command: join(root, 'codex'), template: 'codex' }), { status: 'not-installed' })
  const bundled = cli('codex', '0.167.0-alpha.4.1', join(root, 'ChatGPT.app/Contents/Resources/codex-cli/bin'))
  assert.deepEqual(await checkUpdate({ command: bundled, template: 'codex' }), { status: 'bundled', current: '0.167.0-alpha.4.1' })
  assert.equal(requests.length, 0)
  for (const { id, command = 'codex' } of AGENT_TEMPLATES) {
    const agent = { command: cli(command, 'v1.9.0'), template: id, args: ['login'], env: { TEST_SECRET: 'sensitive' } }
    const result = await checkUpdate(agent)
    if (id.startsWith('qoder')) assert.deepEqual(result, { status: 'error', current: '1.9.0' })
    else assert.deepEqual(result, { status: 'available', current: '1.9.0', latest: '1.10.0' }, id)
  }
  const codex = (version) => checkUpdate({ command: cli('codex', version), template: 'codex' })
  assert.equal((await codex('1.10.0')).status, 'current')
  assert.equal((await codex('1.10.0-beta.2')).status, 'available')
  assert.equal((await codex('2.0.0')).status, 'current')
  assert.equal((await codex('bad')).status, 'error')
  assert.equal(requests.length, AGENT_TEMPLATES.length + 2) // one transient failure and one persistent one
  assert.equal(requests.filter(url => url.includes('@openai%2Fcodex/')).length, 1)
  // updateCommandFor only emits template-defined update commands and refuses bundled Codex.
  assert.equal(updateCommandFor({ command: 'unknown' }), null)
  assert.equal(updateCommandFor({ command: bundled, template: 'codex' }), null)
  assert.equal(updateCommandFor({ command: 'codex', template: 'codex' }), 'npm install -g @openai/codex@latest')
  assert.equal(updateCommandFor({ command: 'mcode', template: 'minimax-code' }), 'npm install -g @minimax-ai/code@latest')
  const emptyDir = join(root, 'empty-path')
  mkdirSync(emptyDir, { recursive: true })
  assert.equal(updateCommandFor({ command: 'agy', template: 'antigravity', env: { PATH: emptyDir } }), 'agy update')
  const agyPath = cli('agy', '1.6.2')
  const agyCmd = updateCommandFor({ command: agyPath, template: 'antigravity' })
  assert.ok(agyCmd && agyCmd.includes('agy') && agyCmd.endsWith(' update'), agyCmd)
  assert.equal(updateCommandFor({ command: 'kimi', template: 'kimi-code', env: { PATH: emptyDir } }), 'kimi upgrade')
  assert.equal(updateCommandFor({ command: 'grok', template: 'grok-build', env: { PATH: emptyDir } }), 'grok update')
  assert.equal(updateCommandFor({ command: 'not-agy', template: 'antigravity', env: { PATH: emptyDir } }), 'agy update')
  console.log('updates: ok')
} finally {
  globalThis.fetch = original
  rmSync(root, { recursive: true, force: true })
}
