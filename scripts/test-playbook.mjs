// Unit tests for cross-platform Obsidian detection & Markdown playbook engine.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildObsidianUri, detectObsidian, obsidianCandidatePaths } from '../lib/shared/obsidian-detect.mjs'
import {
  assertSafePathWithin,
  listPlaybookFiles,
  migratePlaybookDirectory,
  readPlaybookFile,
  remapNodePlaybookPaths,
  resolvePlaybookTarget,
  savePlaybookFile,
  updatePlaybookStatus,
  writeHandoffRecord,
  writeRunPlaybooks,
} from '../lib/workspace-graph/playbook.mjs'
import { WorkspaceGraphStore } from '../lib/workspace-graph/store.mjs'

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
}

// 1. Obsidian detection (macOS installed with multiple vaults)
test('detectObsidian macOS installed multi-vault', () => {
  const paths = obsidianCandidatePaths({ platform: 'darwin', homeDir: '/Users/alice', env: {} })
  const configPath = paths.configPaths[0]
  const fakeVaults = new Set(['/Users/alice/Vaults/Main', '/Users/alice/Vaults/Work'])
  const result = detectObsidian({
    platform: 'darwin',
    homeDir: '/Users/alice',
    env: {},
    existsFn: (p) => p === '/Applications/Obsidian.app' || p === configPath,
    isDirFn: (p) => fakeVaults.has(p),
    readFileFn: () => JSON.stringify({
      vaults: {
        v1: { path: '/Users/alice/Vaults/Main', open: true },
        v2: { path: '/Users/alice/Vaults/Work', open: false },
        v3: { path: '/Users/alice/Vaults/Deleted', open: false },
      },
    }),
  })
  assert.equal(result.installed, true)
  assert.equal(result.appPath, '/Applications/Obsidian.app')
  assert.equal(result.vaults.length, 2)
  assert.equal(result.vaults[0].name, 'Main')
  assert.equal(result.vaults[0].open, true)
  assert.equal(result.vaults[1].name, 'Work')
})

// 2. Obsidian detection (Windows installed)
test('detectObsidian Windows installed', () => {
  const env = {
    LOCALAPPDATA: 'C:\\Users\\bob\\AppData\\Local',
    APPDATA: 'C:\\Users\\bob\\AppData\\Roaming',
    ProgramFiles: 'C:\\Program Files',
  }
  const paths = obsidianCandidatePaths({ platform: 'win32', homeDir: 'C:\\Users\\bob', env })
  const exePath = paths.appPaths[0]
  const cfgPath = paths.configPaths[0]
  const result = detectObsidian({
    platform: 'win32',
    homeDir: 'C:\\Users\\bob',
    env,
    existsFn: (p) => p === exePath || p === cfgPath,
    isDirFn: (p) => p === 'D:\\Notes\\Research',
    readFileFn: () => JSON.stringify({ vaults: { a: { path: 'D:\\Notes\\Research', open: true } } }),
  })
  assert.equal(result.installed, true)
  assert.equal(result.appPath, exePath)
  assert.equal(result.vaults.length, 1)
  assert.equal(result.vaults[0].name, 'Research')
})

// 3. Obsidian detection (not installed & corrupt JSON)
test('detectObsidian not installed and corrupt JSON', () => {
  const none = detectObsidian({
    platform: 'darwin',
    homeDir: '/Users/nobody',
    existsFn: () => false,
    isDirFn: () => false,
  })
  assert.equal(none.installed, false)
  assert.equal(none.vaults.length, 0)

  const corrupt = detectObsidian({
    platform: 'darwin',
    homeDir: '/Users/alice',
    existsFn: () => true,
    isDirFn: () => false,
    readFileFn: () => '{broken json',
  })
  assert.equal(corrupt.installed, true)
  assert.deepEqual(corrupt.vaults, [])
})

// 4. Deep link URI encoding
test('buildObsidianUri encodes path', () => {
  const uri = buildObsidianUri('/Users/alice/My Vault/a b.md')
  assert.ok(uri.startsWith('obsidian://open?path='))
  assert.ok(uri.includes('%20'))
})

// 5. Playbook engine: default workspace mode vs Obsidian compat mode + body preservation + path traversal guard
const tmp = mkdtempSync(join(tmpdir(), 'dsh-playbook-test-'))
try {
  const workspaceDir = join(tmp, 'my-project')
  const vaultDir = join(tmp, 'my-vault')
  mkdirSync(workspaceDir, { recursive: true })
  mkdirSync(vaultDir, { recursive: true })

  test('resolvePlaybookTarget defaults to workspace .demiurge/orchestration', () => {
    const graph = { workspaceId: 'ws-1', workspacePath: workspaceDir, title: 'Demo Project', playbookConfig: { mode: 'inherit' } }
    const target = resolvePlaybookTarget({ graph, globalCfg: {} })
    assert.equal(target.mode, 'workspace')
    assert.equal(target.obsidianCompat, false)
    assert.equal(target.rootDir, join(workspaceDir, '.demiurge', 'orchestration'))
  })

  test('resolvePlaybookTarget supports project obsidian override', () => {
    const graph = {
      workspaceId: 'ws-1',
      workspacePath: workspaceDir,
      title: 'Demo Project',
      playbookConfig: { mode: 'obsidian', obsidianVaultPath: vaultDir, obsidianSubdir: 'Demiurge' },
    }
    const target = resolvePlaybookTarget({ graph, globalCfg: { playbookStorageMode: 'workspace' } })
    assert.equal(target.mode, 'obsidian')
    assert.equal(target.obsidianCompat, true)
    assert.equal(target.rootDir, join(vaultDir, 'Demiurge', 'Demo_Project'))
  })

  test('writeRunPlaybooks default plain markdown & updatePlaybookStatus preserves body', () => {
    const target = resolvePlaybookTarget({
      graph: { workspaceId: 'ws-1', workspacePath: workspaceDir, title: 'Demo' },
      globalCfg: {},
    })
    const res = writeRunPlaybooks({
      target,
      run: { id: 'run-1', round: 1, goal: 'Build feature X' },
      proposal: {
        title: 'Feature X Plan',
        summary: 'Split into two tasks',
        workers: [
          {
            tempId: 'w1',
            taskId: 'A1',
            title: 'Implement core',
            role: 'implementer',
            provider: 'dsh',
            model: 'small',
            objective: 'Write core logic',
            scopeFiles: ['lib/core.mjs'],
            steps: ['Create module', 'Export API'],
            forbidden: ['Do not edit client.js'],
            verifyCommand: 'node scripts/test-core.mjs',
            doneCriteria: ['All tests pass'],
          },
        ],
      },
      issues: ['Need verify macOS + Windows'],
    })
    assert.ok(res.runDir && existsSync(res.overviewPath))
    const a1Info = res.workerFiles.w1
    assert.ok(a1Info && existsSync(a1Info.filePath))
    const raw = readFileSync(a1Info.filePath, 'utf8')
    assert.ok(!raw.startsWith('---\n'), 'default mode should be plain markdown without frontmatter')
    assert.ok(raw.includes('# A1 — Implement core'))
    const overview = readFileSync(res.overviewPath, 'utf8')
    assert.ok(overview.includes('[Implement core](./A1.md)'))

    // Append user note, then update status and confirm note is untouched.
    const edited = raw + '\n\n## 人工备注\n请保留这段用户手写内容。\n'
    savePlaybookFile(target.rootDir, a1Info.relPath, edited)
    updatePlaybookStatus(a1Info.filePath, { status: 'completed', nodeId: 'session:s1' })
    const after = readPlaybookFile(target.rootDir, a1Info.relPath).content
    assert.ok(after.includes('`completed`'))
    assert.ok(after.includes('请保留这段用户手写内容。'))

    // Write handoff record (JSON + MD)
    const handoffRes = writeHandoffRecord({
      rootDir: target.rootDir,
      handoffFilePath: a1Info.handoffFilePath,
      taskId: 'A1',
      handoff: { status: 'completed', summary: 'Core done', artifacts: ['lib/core.mjs'] },
    })
    assert.ok(existsSync(handoffRes.jsonPath) && existsSync(handoffRes.mdPath))

    // List files
    const listed = listPlaybookFiles(target.rootDir)
    assert.ok(listed.some((f) => f.relPath.endsWith('A1.md')))
    assert.ok(listed.some((f) => f.relPath === 'INDEX.md'))
    assert.ok(listed.some((f) => f.relPath === 'ISSUES.md'))
  })

  test('writeRunPlaybooks Obsidian compat writes frontmatter & wikilinks and preserves body', () => {
    const target = resolvePlaybookTarget({
      graph: {
        workspaceId: 'ws-2',
        workspacePath: workspaceDir,
        title: 'Obsidian Demo',
        playbookConfig: { mode: 'obsidian', obsidianVaultPath: vaultDir, obsidianSubdir: 'Plans' },
      },
      globalCfg: {},
    })
    const res = writeRunPlaybooks({
      target,
      run: { id: 'run-2', round: 1, goal: 'Obsidian test' },
      proposal: {
        title: 'Obsidian Plan',
        workers: [
          { tempId: 'w1', taskId: 'B1', title: 'Task B1', role: 'tester', objective: 'Test', dependsOn: ['A1'] },
        ],
      },
    })
    const b1 = res.workerFiles.w1
    const raw = readFileSync(b1.filePath, 'utf8')
    assert.ok(raw.startsWith('---\n'))
    assert.ok(raw.includes('[[A1]]'))
    const overview = readFileSync(res.overviewPath, 'utf8')
    assert.ok(overview.includes('[[B1|Task B1]]'))

    writeFileSync(b1.filePath, raw + '\n\n自定义 Obsidian 笔记\n', 'utf8')
    updatePlaybookStatus(b1.filePath, { status: 'running', nodeId: 'session:b1' })
    const after = readFileSync(b1.filePath, 'utf8')
    assert.ok(after.includes('status: running'))
    assert.ok(after.includes('nodeId: "session:b1"'))
    assert.ok(after.includes('自定义 Obsidian 笔记'))
  })

  test('assertSafePathWithin rejects traversal and non-md files', () => {
    assert.throws(() => assertSafePathWithin(workspaceDir, '../../etc/passwd'))
    assert.throws(() => assertSafePathWithin(workspaceDir, '/etc/passwd'))
    assert.throws(() => savePlaybookFile(workspaceDir, 'evil.js', 'alert(1)'))
  })

  test('store persists playbookConfig and reviewPolicy', () => {
    const store = new WorkspaceGraphStore({ dir: join(tmp, 'graphs'), debounceMs: 0 })
    store.setRoutingPolicy('ws-1', { reviewPolicy: 'auto_by_scale', autoReviewScaleThreshold: 4, maxAutoNodes: 6 })
    store.setPlaybookConfig('ws-1', { mode: 'obsidian', obsidianVaultPath: vaultDir, obsidianSubdir: 'Demiurge' })
    store.flush()
    const reloaded = new WorkspaceGraphStore({ dir: join(tmp, 'graphs'), debounceMs: 0 })
    const g = reloaded.getOrCreate('ws-1')
    assert.equal(g.routingPolicy.reviewPolicy, 'auto_by_scale')
    assert.equal(g.routingPolicy.autoReviewScaleThreshold, 4)
    assert.equal(g.playbookConfig.mode, 'obsidian')
    assert.equal(g.playbookConfig.obsidianVaultPath, vaultDir)
  })

  test('migratePlaybookDirectory copies safely, guards nesting/conflicts, and remaps node paths', () => {
    const src = join(tmp, 'mig-src')
    const dst = join(tmp, 'mig-dst')
    mkdirSync(join(src, 'run-1'), { recursive: true })
    writeFileSync(join(src, 'INDEX.md'), '# Index\n', 'utf8')
    writeFileSync(join(src, 'run-1', 'A1.md'), '# A1\n', 'utf8')
    writeFileSync(join(src, 'run-1', 'A1.handoff.json'), '{"status":"done"}\n', 'utf8')
    writeFileSync(join(src, 'ignore.exe'), 'nope', 'utf8')

    // Reject nested target inside source
    assert.throws(() => migratePlaybookDirectory({ fromDir: src, toDir: join(src, 'sub') }))

    // First migration copies .md/.json and keeps source backup
    const m1 = migratePlaybookDirectory({ fromDir: src, toDir: dst, removeSource: false })
    assert.equal(m1.migrated, 3)
    assert.equal(m1.skipped, 0)
    assert.equal(m1.conflicts.length, 0)
    assert.ok(existsSync(join(src, 'INDEX.md')), 'source backup must remain by default')
    assert.ok(existsSync(join(dst, 'run-1', 'A1.md')))
    assert.ok(!existsSync(join(dst, 'ignore.exe')), 'non-md/json files are not migrated')

    // Second migration skips identical files and protects conflicting file
    writeFileSync(join(dst, 'INDEX.md'), '# Custom edited\n', 'utf8')
    const m2 = migratePlaybookDirectory({ fromDir: src, toDir: dst, removeSource: false })
    assert.equal(m2.migrated, 0)
    assert.equal(m2.skipped, 2)
    assert.deepEqual(m2.conflicts, ['INDEX.md'])

    // Remap node paths
    const mockGraph = {
      nodes: {
        n1: {
          playbookPath: join(src, 'run-1', 'A1.md'),
          handoffFilePath: join(src, 'run-1', 'A1.handoff.json'),
        },
      },
    }
    const remapped = remapNodePlaybookPaths(mockGraph, src, dst)
    assert.equal(remapped, 2)
    assert.equal(mockGraph.nodes.n1.playbookPath, join(dst, 'run-1', 'A1.md'))
    assert.equal(mockGraph.nodes.n1.handoffFilePath, join(dst, 'run-1', 'A1.handoff.json'))
  })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

console.log(`playbook: ${passed} checks passed`)
