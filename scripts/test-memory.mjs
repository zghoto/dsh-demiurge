// Unit tests for Project Root Memory (`PROJECT_MEMORY.md`), `AGENTS.md` discovery,
// automatic cross-session change capture (`sessions/` + `CHANGELOG.md`),
// verified promotion, interrupted-session detection, and live Git snapshot.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { captureGitSnapshot } from '../lib/shared/git-snapshot.mjs'
import {
  checkInterruptedSessions,
  findProjectAgentsFile,
  initProjectMemoryFiles,
  inspectProjectMemoryStatus,
  promoteToProjectMemory,
  readProjectAgentsRules,
  readProjectMemorySummary,
  readProjectRootDoc,
  recordSessionTurnMemory,
  saveProjectRootDoc,
} from '../lib/workspace-graph/memory.mjs'

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
}

const tmp = mkdtempSync(join(tmpdir(), 'dsh-memory-test-'))
try {
  const projDir = join(tmp, 'sample-proj')
  const pbDir = join(projDir, '.demiurge', 'orchestration')
  mkdirSync(projDir, { recursive: true })

  test('inspectProjectMemoryStatus reports absent files before init', () => {
    const st = inspectProjectMemoryStatus(projDir)
    assert.equal(st.memory.exists, false)
    assert.equal(st.agents.exists, false)
    assert.equal(readProjectMemorySummary(projDir), null)
    assert.equal(readProjectAgentsRules(projDir), null)
  })

  test('initProjectMemoryFiles creates missing root files and never overwrites existing ones', () => {
    // Pre-create custom agents.md (lowercase) to verify case-insensitive detection & no-overwrite
    writeFileSync(join(projDir, 'agents.md'), '# Custom Rules\nMust verify all outputs.\n', 'utf8')
    const init1 = initProjectMemoryFiles({ workspacePath: projDir, projectTitle: 'SampleProj', playbookRootDir: pbDir })
    assert.equal(init1.created.length, 1, 'should only create PROJECT_MEMORY.md')
    assert.equal(init1.skipped.length, 1, 'should preserve existing agents.md')
    assert.ok(existsSync(join(projDir, 'PROJECT_MEMORY.md')))
    assert.ok(findProjectAgentsFile(projDir)?.endsWith('agents.md'))
    assert.ok(readProjectAgentsRules(projDir)?.includes('Must verify all outputs'))
    assert.ok(readProjectMemorySummary(projDir)?.includes('SampleProj'))

    // Second init creates nothing
    const init2 = initProjectMemoryFiles({ workspacePath: projDir, projectTitle: 'SampleProj', playbookRootDir: pbDir })
    assert.equal(init2.created.length, 0)
  })

  test('readProjectRootDoc & saveProjectRootDoc edit root memory cleanly', () => {
    const doc = readProjectRootDoc(projDir, 'memory')
    assert.equal(doc.exists, true)
    saveProjectRootDoc(projDir, 'memory', doc.content + '\n- 人工补充约束\n')
    assert.ok(readProjectMemorySummary(projDir)?.includes('人工补充约束'))
  })

  test('recordSessionTurnMemory captures changes into per-session file & CHANGELOG.md', () => {
    // Pure chitchat skipped under changes_only
    const skipped = recordSessionTurnMemory({
      workspacePath: projDir,
      playbookRootDir: pbDir,
      sessionId: 'sess-chat',
      title: '闲聊',
      messages: [
        { role: 'user', content: [{ type: 'text', text: '你好' }] },
        { role: 'assistant', content: [{ type: 'text', text: '你好！' }] },
      ],
      captureMode: 'changes_only',
    })
    assert.equal(skipped.recorded, false)

    // Turn with file edit + command captured
    const rec = recordSessionTurnMemory({
      workspacePath: projDir,
      playbookRootDir: pbDir,
      sessionId: 'sess-work-1',
      title: '修复鉴权模块',
      provider: 'codex-native',
      model: 'gpt-6-luna',
      role: 'implementer',
      messages: [
        { role: 'user', content: [{ type: 'text', text: '修复 token 过期检查' }] },
        {
          role: 'assistant',
          content: [
            { type: 'tool-call', id: 'c1', name: 'edit_file', arguments: { Path: 'lib/auth.mjs' } },
            { type: 'tool-call', id: 'c2', name: 'run_command', arguments: { CommandLine: 'npm test' } },
            { type: 'text', text: '已完成 token 过期检查修复并跑通单测。' },
          ],
        },
        { role: 'user', content: [{ type: 'tool-result', toolCallId: 'c2', isError: false, text: 'ok' }] },
      ],
      captureMode: 'changes_only',
    })
    assert.equal(rec.recorded, true)
    assert.ok(existsSync(rec.sessionFile))
    assert.ok(existsSync(rec.changelogPath))
    const sessionMd = readFileSync(rec.sessionFile, 'utf8')
    assert.ok(sessionMd.includes('lib/auth.mjs'))
    assert.ok(sessionMd.includes('[OK] `npm test`'))
    assert.ok(sessionMd.includes('已执行 · 待独立验收'))
    const changelog = readFileSync(rec.changelogPath, 'utf8')
    assert.ok(changelog.includes('修复鉴权模块'))
    assert.ok(changelog.includes('codex-native/gpt-6-luna'))
  })

  test('promoteToProjectMemory appends verified progress without touching user sections', () => {
    const res = promoteToProjectMemory({
      workspacePath: projDir,
      projectTitle: 'SampleProj',
      playbookRootDir: pbDir,
      summary: '鉴权模块重构通过独立审查与全量回归测试',
      artifacts: ['lib/auth.mjs', 'scripts/test-auth.mjs'],
      source: '主决策结案 run-1',
    })
    assert.equal(res.updated, true)
    const raw = readFileSync(join(projDir, 'PROJECT_MEMORY.md'), 'utf8')
    assert.ok(raw.includes('鉴权模块重构通过独立审查与全量回归测试'))
    assert.ok(raw.includes('人工补充约束'), 'existing user notes must stay intact')
  })

  test('checkInterruptedSessions flags sessions updated after last archive write and deduplicates', () => {
    const future = Date.now() + 180_000
    const first = checkInterruptedSessions({
      playbookRootDir: pbDir,
      sessions: [{ sessionId: 'sess-work-1', title: '修复鉴权模块', updatedAt: future }],
    })
    assert.equal(first.length, 1)
    const changelog = readFileSync(join(pbDir, 'CHANGELOG.md'), 'utf8')
    assert.ok(changelog.includes('待核查中断补记'))
    const second = checkInterruptedSessions({
      playbookRootDir: pbDir,
      sessions: [{ sessionId: 'sess-work-1', title: '修复鉴权模块', updatedAt: future }],
    })
    assert.equal(second.length, 0, 'same interrupted timestamp should not duplicate')
  })

  test('captureGitSnapshot gracefully returns null on non-git folder and formats mocked git output', () => {
    assert.equal(captureGitSnapshot(projDir, { bypassCache: true }), null)
    const mocked = captureGitSnapshot(projDir, {
      bypassCache: true,
      execImpl: (_cmd, args) => {
        if (args[0] === 'status') return '## main...origin/main\n M lib/auth.mjs\n?? lib/new.mjs'
        if (args[0] === 'diff') return ' lib/auth.mjs | 12 ++++++------\n 1 file changed, 6 insertions(+), 6 deletions(-)'
        return ''
      },
    })
    assert.equal(mocked.clean, false)
    assert.equal(mocked.changedFiles.length, 2)
    assert.ok(mocked.text.includes('Branch: main...origin/main'))
    assert.ok(mocked.text.includes('lib/auth.mjs'))
  })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log(`memory: ${passed} checks passed`)
