// The host-permission → Codex mapping. Pure, so it needs no app-server.
//
//   node scripts/test-permission.mjs
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))

const stubSource = `
export class LlmAdapter {
  providerInfo(provider) { return { id: provider, name: provider } }
  listModels() { return Promise.resolve([]) }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
  async prepareCall(provider, model, signal) {
    return { model: await this.resolveModel(provider, model, signal), stream: (o) => this.stream(o) }
  }
}
export class LlmError extends Error {
  constructor(message, code) { super(message); this.name = 'LlmError'; this.code = code; this.failure = Object.freeze({ message, code }) }
  static fromFailure(failure) { return new LlmError(failure.message, failure.code) }
}
`
const stubUrl = 'data:text/javascript;base64,' + Buffer.from(stubSource).toString('base64')
// The loader itself is a data: URL, so the suite writes nothing into the plugin tree.
const loaderUrl = 'data:text/javascript;base64,' + Buffer.from(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`).toString('base64')
register(loaderUrl, pathToFileURL(here + '/'))

const { codexPermission } = await import('../lib/codex/adapter.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error(`FAIL ${label}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`)
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const cwd = 'C:\\work'

// The picker in the composer is the source of truth.
check('full access + never', same(
  codexPermission({ host: { sandbox: 'danger-full-access', approval: 'never' }, cwd }).params,
  { approvalPolicy: 'never', sandboxPolicy: { type: 'dangerFullAccess' } },
), codexPermission({ host: { sandbox: 'danger-full-access', approval: 'never' }, cwd }).params)

check('workspace-write + ask', same(
  codexPermission({ host: { sandbox: 'workspace-write', approval: 'ask' }, cwd }).params,
  { approvalPolicy: 'on-request', sandboxPolicy: { type: 'workspaceWrite', writableRoots: [cwd], networkAccess: false } },
), codexPermission({ host: { sandbox: 'workspace-write', approval: 'ask' }, cwd }).params)

check('read-only + ask', same(
  codexPermission({ host: { sandbox: 'read-only', approval: 'ask' }, cwd }).params,
  { approvalPolicy: 'on-request', sandboxPolicy: { type: 'readOnly' } },
), codexPermission({ host: { sandbox: 'read-only', approval: 'ask' }, cwd }).params)

check('host source', codexPermission({ host: { sandbox: 'read-only', approval: 'ask' }, cwd }).source === 'host')

// An explicit setting still wins, per field.
check('config beats host', same(
  codexPermission({
    configured: { sandbox: 'read-only', approvalPolicy: 'unless-trusted' },
    host: { sandbox: 'danger-full-access', approval: 'never' },
    cwd,
  }).params,
  { approvalPolicy: 'unless-trusted', sandboxPolicy: { type: 'readOnly' } },
))
check('config source', codexPermission({ configured: { sandbox: 'read-only' }, cwd }).source === 'config')
check('config approval only keeps host sandbox', same(
  codexPermission({ configured: { approvalPolicy: 'never' }, host: { sandbox: 'read-only', approval: 'ask' }, cwd }).params,
  { approvalPolicy: 'never', sandboxPolicy: { type: 'readOnly' } },
))

// Nothing to mirror: ~/.codex decides, and no field is sent.
check('no host, no config', same(codexPermission({ cwd }).params, {}))
check('codex source', codexPermission({ cwd }).source === 'codex')
check('unknown host approval omits the field', same(
  codexPermission({ host: { sandbox: 'read-only' }, cwd }).params,
  { sandboxPolicy: { type: 'readOnly' } },
))

console.log(failures === 0 ? 'permission: all checks passed' : `permission: ${failures} check(s) failed`)
process.exit(failures === 0 ? 0 : 1)
