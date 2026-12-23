// Handoff contract test. Pure functions only, so it costs no Codex quota.
//
//   node scripts/test-handoff.mjs
import { attachmentTokens, handoffBudget, imageBlocksOf, selectHistory, buildInjection, turnInput, coverageText, alreadyDelivered, renderedText, extractStateSnapshot, extractDynamicSystemPrompt, safeArchiveFilename, DEFAULT_TOKEN_CAP, DEFAULT_BYTE_CAP, HandoffArchive } from '../lib/codex/handoff.mjs'

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

const user = (id, text) => ({ id, role: 'user', content: [{ type: 'text', text }] })
const assistant = (id, text) => ({ id, role: 'assistant', content: [{ type: 'text', text }] })

// ── budget ─────────────────────────────────────────────────────────────────

{
  check('budget is capped by the token cap', handoffBudget({ tokenCap: 1000, byteCap: 1e9, windowTokens: 1e7 }) === 4000)
  check('budget is capped by the byte cap', handoffBudget({ tokenCap: 1e9, byteCap: 500 }) === 500)
  check('budget respects the window and reserve', (() => {
    // window 100k, reserve = max(16k, 25k) = 25k, so 75k tokens = 300k bytes
    // before the caps; with generous caps the window binds.
    const budget = handoffBudget({ windowTokens: 100_000, usedTokens: 0, currentBytes: 0, tokenCap: 1e9, byteCap: 1e9 })
    return budget === 75_000 * 4
  })())
  check('budget subtracts used tokens and drops the reserve once measured', (() => {
    // A native session that reports usage keeps compacting on its own, so the
    // reserve is released and the whole remaining window is available.
    const budget = handoffBudget({ windowTokens: 100_000, usedTokens: 50_000, tokenCap: 1e9, byteCap: 1e9 })
    return budget === 50_000 * 4
  })())
  check('budget never goes negative', handoffBudget({ windowTokens: 10_000, usedTokens: 10_000 }) === 0)
  check('budget handles a tiny window', (() => {
    // window 1000 -> reserve = min(max(16k, 250), 500) = 500, free = 500 tokens
    // = 2000 bytes, which the generous caps do not clip.
    return handoffBudget({ windowTokens: 1000, usedTokens: 0, tokenCap: 1e9, byteCap: 1e9 }) === 2000
  })())
}

// ── selection ──────────────────────────────────────────────────────────────

{
  const messages = [
    user('u1', 'first question'),
    assistant('a1', 'first answer'),
    user('u2', 'second question'),
    assistant('a2', 'second answer'),
    user('u3', 'third question'),
  ]
  const picked = selectHistory(messages, 1_000_000)
  check('everything fits when the budget is large', picked.kept.length === 5, picked.kept.length)
  check('nothing omitted when everything fits', picked.omittedIds.length === 0)
  check('strategy is full', picked.strategy === 'full')
  check('kept order is the original order', picked.kept.map((m) => m.id).join(',') === 'u1,a1,u2,a2,u3', picked.kept.map((m) => m.id))
}

{
  // The priority order keeps the last user turn, the last assistant turn and
  // the first user turn before filling newest-to-oldest.
  const messages = [
    user('u1', 'A'.repeat(400)),
    assistant('a1', 'B'.repeat(400)),
    user('u2', 'C'.repeat(400)),
    assistant('a2', 'D'.repeat(400)),
    user('u3', 'E'.repeat(400)),
  ]
  const picked = selectHistory(messages, 1600)
  const ids = picked.kept.map((m) => m.id)
  check('last user is kept first', ids.includes('u3'), ids)
  check('last assistant is kept', ids.includes('a2'), ids)
  check('first user is kept', ids.includes('u1'), ids)
  check('middle turn is dropped under pressure', !ids.includes('a1'), ids)
  check('strategy is trimmed', picked.strategy === 'trimmed')
  check('omitted ids are reported', picked.omittedIds.length > 0, picked.omittedIds)
  const sourceOrder = messages.map((m) => m.id)
  const positions = ids.map((id) => sourceOrder.indexOf(id))
  const isStrictChronological = positions.every((pos, idx) => pos >= 0 && (idx === 0 || pos > positions[idx - 1]))
  check('kept order stays chronological', isStrictChronological, { ids, positions })
}

{
  const picked = selectHistory([user('u1', 'x')], 10)
  check('a budget below the reserve yields coverage-only', picked.strategy === 'coverage-only', picked.strategy)
  check('coverage-only keeps nothing', picked.kept.length === 0)
}

{
  check('empty history is full', selectHistory([], 1000).strategy === 'full')
  check('empty history keeps nothing', selectHistory([], 1000).kept.length === 0)
  check('empty history omits nothing', selectHistory([], 1000).omittedIds.length === 0)
}

// ── filtering ──────────────────────────────────────────────────────────────

{
  // Only user and assistant prose is injectable; tool traffic is not.
  const messages = [
    user('u1', 'hello'),
    { id: 't1', role: 'tool', content: [{ type: 'text', text: 'tool output' }] },
    { id: 's1', role: 'system', content: [{ type: 'text', text: 'system prompt' }] },
    { id: 'a1', role: 'assistant', content: [{ type: 'tool-call', id: 'c1', name: 'n', arguments: '{}' }] },
    { id: 'a2', role: 'assistant', content: [{ type: 'reasoning', text: 'thinking' }] },
    assistant('a3', 'visible answer'),
  ]
  const picked = selectHistory(messages, 1_000_000)
  const ids = picked.kept.map((m) => m.id)
  check('tool and system roles are excluded', !ids.includes('t1') && !ids.includes('s1'), ids)
  check('a tool call becomes an activity item', ids.includes('a1#tool0'), ids)
  check('tool output never rides as a turn', !picked.kept.some((m) => m.kind === 'turn' && m.text.includes('tool output')))
  check('reasoning blocks are excluded', !picked.kept.some((m) => m.text.includes('thinking')))
}

{
  const picked = selectHistory([{ role: 'user', content: 'plain string' }], 1000)
  check('string content is accepted', picked.kept[0]?.text === 'plain string', picked.kept)
  check('a message without an id gets a positional one', picked.kept[0]?.id === 'msg-0', picked.kept[0]?.id)
}

{
  const picked = selectHistory([user('u1', ''), assistant('a1', '   ')], 1000)
  check('empty text is dropped', picked.kept.length === 0, picked.kept)
}

// ── delivery ledger ────────────────────────────────────────────────────────

{
  const messages = [user('u1', 'one'), assistant('a1', 'two'), user('u2', 'three')]
  const picked = selectHistory(messages, 1_000_000, new Set(['u1', 'a1']))
  check('delivered items are not re-injected', picked.kept.map((m) => m.id).join(',') === 'u2', picked.kept.map((m) => m.id))
  check('coverage counts delivered items', picked.coverage.includes('3/3'), picked.coverage)
  check('all delivered means full', picked.strategy === 'full', picked.strategy)
}

{
  const messages = [user('u1', 'one'), user('u2', 'two')]
  const picked = selectHistory(messages, 1_000_000, ['u1'])
  check('an array ledger works', picked.kept.map((m) => m.id).join(',') === 'u2')
}

{
  check('alreadyDelivered finds repeats', alreadyDelivered(['a', 'b'], ['b', 'c']).join(',') === 'b')
  check('alreadyDelivered handles no ledger', alreadyDelivered(null, ['a']).length === 0)
}

// ── injection shape ────────────────────────────────────────────────────────

{
  const messages = [user('u1', 'first'), assistant('a1', 'second')]
  const injection = buildInjection(messages, 1_000_000)
  check('injection leads with coverage', injection.items[0]?.role === 'user', injection.items[0])
  check('coverage item uses input_text', injection.items[0]?.content[0]?.type === 'input_text', injection.items[0])
  check('history item count matches kept', injection.items.length === injection.kept.length + 1, injection.items.length)
  check('user turn uses input_text', injection.items[1]?.content[0]?.type === 'input_text', injection.items[1])
  check('assistant turn uses output_text', injection.items[2]?.content[0]?.type === 'output_text', injection.items[2])
  check('every item is a message', injection.items.every((item) => item.type === 'message'))
  check('history is marked as historical', injection.items[1]?.content[0]?.text.startsWith('[Historical user; item=u1]'), injection.items[1])
  check('history text is preserved', injection.items[1]?.content[0]?.text.endsWith('first'), injection.items[1])
}

{
  const injection = buildInjection([user('u1', 'x')], 10)
  check('coverage-only injects nothing', injection.items.length === 0, injection.items)
  check('coverage-only still reports coverage', injection.coverage.length > 0)
}

{
  // Lossless JSON is a hard host requirement on anything that reaches the model.
  const injection = buildInjection([user('u1', 'a'), assistant('a1', 'b')], 1_000_000)
  check('items survive a JSON round trip', JSON.parse(JSON.stringify(injection.items)).length === injection.items.length)
  check('items carry no undefined', !JSON.stringify(injection.items).includes('undefined'))
}

// ── prompt composition ─────────────────────────────────────────────────────

{
  const injection = buildInjection([user('u1', 'old')], 1_000_000)
  check('injected history leaves the prompt clean', turnInput('what now?', injection) === 'what now?')
}

{
  const injection = buildInjection([user('u1', 'old')], 10)
  check('coverage-only rides with the prompt', turnInput('what now?', injection).includes('Context coverage'))
  check('coverage-only keeps the user text', turnInput('what now?', injection).endsWith('what now?'))
}

{
  check('no injection means a bare prompt', turnInput('hello', null) === 'hello')
  check('empty text is preserved', turnInput('', null) === '')
}

// ── coverage text ──────────────────────────────────────────────────────────

{
  check('full coverage reads plainly', coverageText({ total: 3, kept: 3, omittedIds: [] }) === 'Context coverage: 3/3 messages included.')
  check('trimmed coverage lists ids', coverageText({ total: 3, kept: 1, omittedIds: ['a', 'b'] }).includes('a, b'))
  check('long omission lists are truncated', coverageText({ total: 99, kept: 1, omittedIds: Array.from({ length: 50 }, (_, i) => 'id' + i) }).includes('…'))
}

// ── host policy text ───────────────────────────────────────────────────────

{
  // Host reminders describe this session's own permission state. Replayed as
  // history they read as standing instructions and the model refuses work it
  // may actually request approval for.
  const reminder = '<system-reminder>Current DSH file policy: workspace-write. Do not request sandbox escalation.</system-reminder>'
  const injection = buildInjection([user('u1', reminder + 'write the file')], 1_000_000)
  const text = injection.items[1]?.content[0]?.text ?? ''
  check('a host reminder is stripped from history', !text.includes('system-reminder'), text)
  check('a host reminder does not leak policy text', !text.includes('workspace-write'), text)
  check('the typed text survives the strip', text.endsWith('write the file'), text)
}

{
  // A truncated block still carries host text; it must not reach the model.
  const injection = buildInjection([user('u1', 'do it <system-reminder>policy')], 1_000_000)
  const text = injection.items[1]?.content[0]?.text ?? ''
  check('an unbalanced reminder is cut from its open tag', !text.includes('policy'), text)
  check('the typed text before an unbalanced reminder survives', text.endsWith('do it '), text)
}

{
  const policy = { id: 's1', role: 'user', source: { kind: 'system-prompt' }, content: [{ type: 'text', text: 'host policy' }] }
  const injection = buildInjection([policy, user('u1', 'hello')], 1_000_000)
  check('a system-prompt source is not history', injection.items.length === 2, injection.items.length)
  check('a system-prompt source is not injected', !JSON.stringify(injection.items).includes('host policy'))
}

{
  // A reminder-only message has no typed text left, so it is not history.
  const injection = buildInjection([user('u1', '<system-reminder>policy</system-reminder>'), user('u2', 'real')], 1_000_000)
  check('a reminder-only message drops out', injection.kept.length === 1, injection.kept.length)
}

// ── tool activity ──────────────────────────────────────────────────────────

{
  const toolCall = (id, name, args) => ({
    id,
    role: 'assistant',
    content: [
      { type: 'text', text: 'running it' },
      { type: 'tool-call', id: `${id}-call`, name, arguments: JSON.stringify(args) },
    ],
  })
  const toolResult = (id, text, isError = false) => ({
    id,
    role: 'user',
    source: { kind: 'tool', callId: 'call-1' },
    content: [{ type: 'tool-result', toolCallId: 'call-1', content: [{ type: 'text', text }], isError }],
  })

  const conversation = [
    user('u1', 'run the tests'),
    toolCall('a1', 'pwsh', { command: 'npm test' }),
    toolResult('r1', 'Exit code: 1\nboom', true),
    assistant('a2', 'the tests failed'),
  ]
  const picked = selectHistory(conversation, 1_000_000)
  const kinds = picked.kept.map((item) => `${item.role}:${item.kind}`)
  check('tool calls are history', kinds.includes('assistant:activity'), kinds)
  const failed = picked.kept.find((item) => item.kind === 'activity' && item.text.startsWith('Tool failed'))
  check('a failed tool result keeps its output', failed !== undefined && /boom/.test(failed.text), kinds)
  const call = picked.kept.find((item) => item.kind === 'activity' && item.text.startsWith('Tool: pwsh'))
  check('a tool call keeps its name and input', call !== undefined && /npm test/.test(call.text), call?.text)

  const injection = buildInjection(conversation, 1_000_000)
  const toolItem = injection.items.find((item) => item.content[0].text.includes('Tool failed'))
  check('an injected activity item is marked as tool history',
    toolItem !== undefined && toolItem.content[0].text.startsWith('[Historical assistant; tool;'),
    toolItem?.content[0].text)

  // The newest outcome outranks an older paragraph when the budget is tight.
  const competing = [user('u1', 'x'.repeat(2000)), toolResult('r1', 'boom', true)]
  const tight = selectHistory(competing, 220)
  check('the newest tool outcome beats an old long paragraph',
    tight.kept.some((item) => item.kind === 'activity') && !tight.kept.some((item) => item.id === 'u1'),
    tight.kept.map((item) => item.id))
}

// ── omitted-item recovery ──────────────────────────────────────────────────

{
  const messages = [user('u1', 'y'.repeat(2000)), assistant('a1', 'ok'), user('u2', 'and?')]
  const trimmed = selectHistory(messages, 300, undefined, { readTool: 'handoff_read' })
  check('the omitted items carry their text for a later read',
    trimmed.omitted.length > 0 && trimmed.omitted.every((item) => typeof item.text === 'string' && item.text.length > 0),
    trimmed.omitted.map((item) => item.id))
  check('every emitted omitted id has a matching carried item',
    trimmed.omittedIds.every((id) => trimmed.omitted.some((item) => item.id === id)))
  check('the coverage note names the read tool only when one exists',
    trimmed.coverage.includes('handoff_read({itemId:')
    && !selectHistory(messages, 300).coverage.includes('handoff_read'))
  check('the read hint is absent for a runtime without host tools',
    !selectHistory(messages, 300, undefined, { readTool: null }).coverage.includes('handoff_read'))
  check('buildInjection forwards omitted texts and the hint', (() => {
    const injection = buildInjection(messages, 300, undefined, { readTool: 'handoff_read' })
    return injection.omitted.length > 0
      && injection.items[0].content[0].text.includes('handoff_read({itemId:')
  })())
}

{
  const archive = new HandoffArchive({ maxItems: 2, maxChars: 1000 })
  archive.remember('s1', [
    { id: 'a', role: 'user', kind: 'turn', text: 'first' },
    { id: 'b', role: 'assistant', kind: 'turn', text: 'z'.repeat(1500) },
    { id: 'c', role: 'assistant', kind: 'activity', text: 'third' },
  ])
  check('the archive evicts oldest first', JSON.stringify(archive.ids('s1')) === '["b","c"]', archive.ids('s1'))
  check('the archive clamps stored text', archive.read('s1', 'b')?.text.length === 1000)
  check('an unknown id reads null', archive.read('s1', 'a') === null)
  archive.remember('s1', [{ id: 'c', role: 'assistant', kind: 'activity', text: 'again' }])
  check('re-remembering keeps the entry and moves it last',
    JSON.stringify(archive.ids('s1')) === '["b","c"]' && archive.read('s1', 'c')?.text === 'again')
  archive.forget('s1')
  check('forget drops the session', archive.ids('s1').length === 0)
  check('another session is unaffected', archive.read('s2', 'x') === null)
}

// ── attachments ──────────────────────────────────────────────────────────────
{
  check('an image costs 8192 tokens and a file 4096', attachmentTokens({ images: 2, files: 1 }) === 2 * 8192 + 4096)
  check('no attachments cost nothing', attachmentTokens({}) === 0)

  const messages = [
    { id: 'u0', role: 'user', source: { kind: 'user' }, content: [{ type: 'image', attachment: { attachmentId: 'old' } }] },
    { id: 'a0', role: 'assistant', content: [{ type: 'text', text: 'seen' }] },
    { id: 'u1', role: 'user', source: { kind: 'user' }, content: [
      { type: 'text', text: 'look' },
      { type: 'image', attachment: { attachmentId: 'new-1', mediaType: 'image/png' } },
      { type: 'image', attachment: { attachmentId: 'new-2' } },
    ] },
  ]
  const blocks = imageBlocksOf(messages)
  check('only the newest user message contributes images', blocks.length === 2, blocks.map((b) => b.attachment.attachmentId))
  check('image blocks keep their attachment ref', blocks[0].attachment.attachmentId === 'new-1')
  check('a host notice contributes no images',
    imageBlocksOf([{ role: 'user', source: { kind: 'notice' }, content: [{ type: 'image', attachment: { attachmentId: 'x' } }] }]).length === 0)

  const plain = handoffBudget({ windowTokens: 100_000, tokenCap: 100_000, byteCap: 1_000_000 })
  const withImages = handoffBudget({ windowTokens: 100_000, tokenCap: 100_000, byteCap: 1_000_000, attachmentTokens: attachmentTokens({ images: 2 }) })
  check('attachments come off the history budget', plain - withImages === 2 * 8192 * 4, { plain, withImages })

  // Tool output is truncated head+tail; prose is not. The middle of a 6000-char
  // command log is the least useful thing to spend the history budget on, but a
  // shortened instruction would be a changed instruction.
  const longTool = 'H'.repeat(500) + 'M'.repeat(4000) + 'T'.repeat(1500)
  const toolMessage = {
    id: 'r1',
    role: 'user',
    source: { kind: 'tool', callId: 'call-1' },
    content: [{ type: 'tool-result', toolCallId: 'call-1', content: [{ type: 'text', text: longTool }] }],
  }
  const injected = buildInjection([toolMessage], 1_000_000, new Set())
  const toolText = injected.items.map((item) => item.content[0].text).join('')
  check('tool output keeps its head', toolText.includes('H'.repeat(400)))
  check('tool output keeps its tail', toolText.includes('T'.repeat(1500)))
  check('tool output drops the middle', !toolText.includes('M'.repeat(100)))
  check('tool output says how much went', /\[truncated \d+ chars\]/.test(toolText))
  check('rendered tool text stays inside head+tail plus the marker',
    renderedText({ kind: 'activity', text: longTool }).length === 500 + 1500 + '[truncated 3500 chars]'.length + 2)

  const prose = user('u9', 'P'.repeat(4000))
  const proseInjected = buildInjection([prose], 1_000_000, new Set())
  check('prose is forwarded whole', proseInjected.items.map((item) => item.content[0].text).join('').includes('P'.repeat(4000)))

  // A budget that only fits the truncated form must now keep the item at all.
  const trimmedBudget = 500 + 1500 + 400
  const keptByTruncation = selectHistory([toolMessage], trimmedBudget).kept.length === 1
  check('truncation lets a big tool item fit a small budget', keptByTruncation)
}

// ── v3.1 state snapshot & dynamic system prompt extraction ─────────────────
{
  const msgs = [
    user('u1', 'fix auth'),
    {
      id: 'a1',
      role: 'assistant',
      content: [
        { type: 'tool-call', id: 'tc1', name: 'edit_file', arguments: { Path: 'lib/auth.mjs' } },
        { type: 'tool-call', id: 'tc2', name: 'run_command', arguments: { CommandLine: 'npm test' } },
        { type: 'tool-call', id: 'tc3', name: 'update_steps', arguments: { steps: [{ title: 'Patch auth', status: 'done' }, { title: 'Add tests', status: 'pending' }] } },
      ],
    },
    {
      id: 'r1',
      role: 'user',
      content: [{ type: 'tool-result', toolCallId: 'tc2', isError: false, text: 'ok' }],
    },
  ]
  const snap = extractStateSnapshot(msgs)
  check('snapshot extracts touched files', snap?.touchedFiles?.includes('lib/auth.mjs'))
  check('snapshot extracts recent command with pass flag', snap?.recentCommands?.[0]?.command === 'npm test' && snap?.recentCommands?.[0]?.ok === true)
  check('snapshot extracts todos', snap?.latestTodos?.length === 2)
  const inj = buildInjection(msgs, 50_000)
  check('buildInjection attaches state snapshot anchor', inj.stateSnapshot !== null && inj.items.some((i) => i.content[0].text.includes('[State Snapshot')))
  const noSnap = buildInjection([user('u2', 'hi')], 50_000)
  check('plain prose produces no snapshot anchor', noSnap.stateSnapshot === null)
  const dyn = extractDynamicSystemPrompt('base rules\n\n[项目编排画布 · 节点职责]\n你是主决策节点')
  check('extractDynamicSystemPrompt finds canvas block', Boolean(dyn?.text?.includes('主决策节点') && dyn?.hash?.length === 16))
  const dynFromReminder = extractDynamicSystemPrompt('', [
    {
      role: 'user',
      content: [{ type: 'text', text: '<system-reminder>\nThe following information describes your current session:\n\n[项目编排画布 · 节点职责]\n你当前在项目编排画布中的角色是【主决策节点 (decision)】。\n</system-reminder>\n\n帮我做个小测试' }],
    },
  ])
  check('extractDynamicSystemPrompt recovers canvas role from <system-reminder>', Boolean(dynFromReminder?.text?.includes('主决策节点 (decision)')))
  const dynIgnoresPlainReminder = extractDynamicSystemPrompt('', [
    { role: 'user', content: '<system-reminder>Plain permission state only</system-reminder>\nhi' },
  ])
  check('extractDynamicSystemPrompt ignores plain permission reminders', dynIgnoresPlainReminder === null)
}

// ── v3.2 quality-first defaults, disk-mirrored HandoffArchive & live Git/memory anchor ──
{
  const { existsSync, mkdtempSync, readFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  check('default token cap upgraded to 32K', DEFAULT_TOKEN_CAP === 32_000)
  check('default byte cap upgraded to 192KB for CJK safety', DEFAULT_BYTE_CAP === 192_000)
  const cacheRoot = mkdtempSync(join(tmpdir(), 'dsh-handoff-cache-'))
  try {
    const arc = new HandoffArchive({ cacheDir: cacheRoot })
    arc.remember('sess:abc', [{ id: 'a1#tool0', role: 'assistant', kind: 'activity', text: 'omitted payload' }])
    const expectedPath = join(arc.dirFor('sess:abc'), `${safeArchiveFilename('a1#tool0')}.txt`)
    check('omitted item mirrored to disk for external CLIs', existsSync(expectedPath))
    check('mirrored file holds original text', readFileSync(expectedPath, 'utf8').includes('omitted payload'))
    const cov = coverageText({ total: 5, kept: 3, omittedIds: ['a1#tool0'], readTool: 'handoff_read', omittedDir: arc.dirFor('sess:abc') })
    check('coverage mentions local omittedDir for external CLIs', cov.includes(arc.dirFor('sess:abc')))
    const injWithMem = buildInjection([user('u1', 'continue')], 50_000, new Set(), {
      gitSnapshot: { text: 'Branch: main\nWorking tree: clean' },
      projectMemory: '# Project\n- Never break schema',
    })
    const joined = injWithMem.items.map((i) => i.content[0].text).join('\n')
    check('state snapshot includes live git status & project memory', joined.includes('Branch: main') && joined.includes('Never break schema'))
    arc.forget('sess:abc')
    check('forget cleans session disk cache', !existsSync(expectedPath))
  } finally {
    rmSync(cacheRoot, { recursive: true, force: true })
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('handoff: all checks passed')
