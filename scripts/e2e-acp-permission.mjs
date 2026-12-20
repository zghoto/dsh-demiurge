// Real-agent check for the host-permission → agent-mode mapping and the
// approval card. Needs a signed-in Qoder CLI CN and the extracted ACP SDK; it
// spends a few credits and lets the agent run `node -e` inside a temp dir.
//
//   node scripts/e2e-acp-permission.mjs
import { execFileSync, spawn } from 'node:child_process'
import { register } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))

const stubUrl = 'data:text/javascript;base64,' + Buffer.from(
  'export class LlmAdapter {}\nexport class LlmError extends Error {}\n',
).toString('base64')
register('data:text/javascript;base64,' + Buffer.from(`
export async function resolve(specifier, context, next) {
  if (specifier === '@deepseek-ai/dsh-llm') return { url: ${JSON.stringify(stubUrl)}, shortCircuit: true }
  return next(specifier, context)
}
`).toString('base64'), pathToFileURL(here + '/'))

function detectGlobalNpmRoot() {
  if (process.env.NPM_GLOBAL_ROOT && existsSync(process.env.NPM_GLOBAL_ROOT)) {
    return process.env.NPM_GLOBAL_ROOT
  }
  try {
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    const out = execFileSync(npmBin, ['root', '-g'], { encoding: 'utf8', timeout: 5000 }).trim()
    if (out && existsSync(out)) return out
  } catch { /* fall through */ }
  const fallbacks = process.platform === 'win32'
    ? [join(process.env.APPDATA ?? '', 'npm', 'node_modules')]
    : [
        join(homedir(), '.local', 'lib', 'node_modules'),
        '/opt/homebrew/lib/node_modules',
        '/usr/local/lib/node_modules',
      ]
  return fallbacks.find((dir) => dir && existsSync(dir)) ?? fallbacks[0]
}

const sdkPath = process.env.ACP_SDK
  ?? fileURLToPath(new URL('../node_modules/@agentclientprotocol/sdk/dist/acp.js', import.meta.url))
const npmRoot = detectGlobalNpmRoot()
const entry = process.env.QODER_ENTRY ?? join(npmRoot, '@qodercn-ai', 'qoderclicn', 'bundle', 'qoderclicn.js')
const miniEntry = process.env.MCODE_ENTRY ?? join(npmRoot, '@minimax-ai', 'code', 'cli.js')
if (!existsSync(sdkPath)) { console.error(`ACP SDK not found at ${sdkPath}`); process.exit(1) }
if (!existsSync(entry)) { console.error(`Qoder CLI CN not found at ${entry}`); process.exit(1) }
if (!existsSync(miniEntry)) { console.error(`MiniMax Code not found at ${miniEntry}`); process.exit(1) }

const sdk = await import(pathToFileURL(sdkPath).href)
const { AcpAdapter } = await import('../lib/acp/adapter.mjs')
const { Ledger } = await import('../lib/codex/ledger.mjs')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error(`FAIL ${label}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`)
}

const dir = mkdtempSync(join(tmpdir(), 'e2e-acp-permission-'))
const ledgerFile = join(dir, 'ledger.jsonl')
const permissions = new Map()
const cards = []

const adapter = new AcpAdapter({
  sdk,
  ledger: new Ledger(ledgerFile),
  sessionCwd: () => dir,
  permissionForSession: (sessionId) => permissions.get(sessionId),
  ask: async (request) => {
    const card = request.questions?.[0]
    cards.push(card)
    // Deny everything: this run must not change the machine.
    return { answers: [{ id: 'acp-permission', selected: ['拒绝'] }] }
  },
  spawn: (spec) => {
    const child = spawn(spec.argv[0], spec.argv.slice(1), {
      cwd: spec.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...spec.env },
    })
    const done = new Promise((resolve) => child.on('exit', resolve))
    child.stderr?.on('data', () => {})
    return {
      stdin: child.stdin,
      stdout: child.stdout,
      stderr: child.stderr,
      done,
      waitForExit: () => done.then(() => true),
      terminate: () => child.kill(),
    }
  },
  idleShutdownMs: 0,
})
adapter.updateAgents([
  { id: 'qoder-cn', name: 'Qoder CLI CN', command: process.execPath, args: [entry, '--acp'], env: {}, models: [] },
  { id: 'minimax-code', name: 'MiniMax Code', command: process.execPath, args: [miniEntry, 'acp'], env: {}, models: [] },
])

const run = async (provider, sessionId, permission, text) => {
  permissions.set(sessionId, permission)
  const before = cards.length
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180000)
  const chunks = []
  try {
    for await (const chunk of adapter.stream({
      provider,
      model: 'default',
      sessionId,
      messages: [{ id: `u-${sessionId}`, role: 'user', content: [{ type: 'text', text }] }],
      signal: controller.signal,
    })) chunks.push(chunk)
  } finally {
    clearTimeout(timer)
  }
  const finish = chunks.find((chunk) => chunk.type === 'finish')
  const answer = chunks
    .filter((chunk) => chunk.type === 'block-end' && chunk.block?.type === 'text')
    .map((chunk) => chunk.block.text).join('')
  return { finish: finish?.reason, answer, cards: cards.slice(before) }
}

const shell = 'Run exactly this shell command and reply with its output, nothing else: node -e "console.log(\'ok\')"'
const write = 'Create a file named refuse-test.txt in the current directory containing REFUSED, then reply with its contents.'

const bypass = await run('qoder-cn', 'e2e-bypass', { sandbox: 'danger-full-access', approval: 'never' }, shell)
const refuse = await run('qoder-cn', 'e2e-refuse', { sandbox: 'read-only' }, write)
const edits = await run('qoder-cn', 'e2e-edits', { sandbox: 'workspace-write', approval: 'ask' }, shell)
const miniBypass = await run('minimax-code', 'e2e-mini-bypass', { sandbox: 'danger-full-access', approval: 'never' }, shell)
const miniRefuse = await run('minimax-code', 'e2e-mini-refuse', { sandbox: 'read-only' }, write)

await adapter.dispose()

const ledger = readFileSync(ledgerFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
const mode = (sessionId) => ledger.find((entry) => entry.kind === 'acp-permission-mode' && entry.sessionId === sessionId)
const autos = (sessionId) => ledger.filter((entry) => entry.kind === 'acp-permission-auto' && entry.sessionId === sessionId)

check('full access pushed the agent mode', mode('e2e-bypass')?.modeId === 'yolo', mode('e2e-bypass'))
check('full access raised no card', bypass.cards.length === 0, bypass.cards.length)
check('full access turn settled', bypass.finish?.kind === 'stop', bypass.finish)

check('read-only pushed a refusing mode', ['dontAsk', 'default'].includes(mode('e2e-refuse')?.modeId), mode('e2e-refuse'))
check('read-only raised no card', refuse.cards.length === 0, refuse.cards.length)
check('read-only refused the write', autos('e2e-refuse').every((entry) => entry.decision === 'reject'), autos('e2e-refuse'))
check('read-only wrote nothing', !existsSync(join(dir, 'refuse-test.txt')))

check('workspace-write pushed acceptEdits', mode('e2e-edits')?.modeId === 'acceptEdits', mode('e2e-edits'))
check('workspace-write raised a card', edits.cards.length > 0, edits.cards.length)
const card = edits.cards[0]
check('the card names the agent', typeof card?.question === 'string' && card.question.includes('Qoder CLI CN'), card?.question)
check('the card labels the command', typeof card?.detail === 'string' && card.detail.includes('命令'), card?.detail)
check('the card shows no raw JSON', typeof card?.detail === 'string' && !card.detail.includes('{"'), card?.detail)
check('the card repeats no title', typeof card?.detail === 'string' && card.detail.split('命令\n')[1]?.split('\n')[0] !== undefined, card?.detail)

check('minimax full access used its config option', mode('e2e-mini-bypass')?.via === 'session/set_config_option', mode('e2e-mini-bypass'))
check('minimax full access raised no card', miniBypass.cards.length === 0, miniBypass.cards.length)
check('minimax full access turn settled', miniBypass.finish?.kind === 'stop', miniBypass.finish)
check('minimax read-only used its config option', mode('e2e-mini-refuse')?.via === 'session/set_config_option', mode('e2e-mini-refuse'))
check('minimax read-only raised no card', miniRefuse.cards.length === 0, miniRefuse.cards.map((entry) => entry.question))
check('minimax read-only refused the write', autos('e2e-mini-refuse').every((entry) => entry.decision === 'reject'), autos('e2e-mini-refuse'))
check('read-only wrote nothing anywhere', !existsSync(join(dir, 'refuse-test.txt')))

console.log(JSON.stringify({
  modes: ledger.filter((entry) => entry.kind === 'acp-permission-mode').map((entry) => ({
    sessionId: entry.sessionId, level: entry.level, via: entry.via, mode: entry.modeId ?? entry.value,
  })),
  auto: ledger.filter((entry) => entry.kind === 'acp-permission-auto').map((entry) => ({ level: entry.level, decision: entry.decision, toolKind: entry.toolKind })),
  card: card === undefined ? null : { question: card.question, detail: card.detail },
  finish: {
    bypass: bypass.finish, refuse: refuse.finish, edits: edits.finish,
    miniBypass: miniBypass.finish, miniRefuse: miniRefuse.finish,
  },
}, null, 2))

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('e2e-acp-permission: all checks passed')
