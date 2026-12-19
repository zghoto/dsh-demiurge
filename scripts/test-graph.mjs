// Comprehensive unit & performance tests for the visual delegation blueprint:
//   - GraphStore persistence, cycle guards, proposals, trash, external outputs
//   - Contour tree layout (vertical + horizontal), overlap freedom, 60-node < 16ms budget
//   - Dependency-frontier scheduler, concurrency cap, continuable follow-up, steer, notes, inbox, stop
//   - SSE stream snapshot dedupe, delta batching, abort cleanup

import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GraphStore } from '../lib/graph/store.mjs'
import { deriveNodeStatus, projectGraph } from '../lib/graph/state.mjs'
import { GraphSseHub } from '../lib/graph/sse.mjs'
import { buildNodePrompt, externalNodeSessionId, looksLikeUserQuestion, NodeRunner, rootSessionIdOf } from '../lib/graph/providers.mjs'
import { clampMaxParallel, GraphScheduler } from '../lib/graph/scheduler.mjs'
import { fitViewport, layoutBlueprint, resolveDropTarget } from '../client-src/graph/layout.js'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ── 1. Store persistence, cycle guards, proposals, outputs ───────────────────
{
  const dir = mkdtempSync(join(tmpdir(), 'demiurge-graph-'))
  try {
    const store = new GraphStore({ dir, debounceMs: 0 })
    const g = store.getOrCreate('sess-1', { title: 'Root Chat' })
    assert.equal(g.nodes.N0.kind, 'root')
    assert.equal(g.nodes.N0.title, 'Root Chat')

    const n1 = store.addNode('sess-1', { title: 'Research', brief: 'Inspect API', prompt: 'Check API', providerId: 'qoder-cli' })
    const n2 = store.addNode('sess-1', { parentId: n1.id, title: 'Implement', prompt: 'Write code', providerId: 'codex-native', deps: [{ from: n1.id, mode: 'full' }] })
    assert.equal(n1.id, 'N1')
    assert.equal(n2.parentId, 'N1')
    assert.equal(n2.route.engine, 'codex-native')
    assert.equal(n1.route.engine, 'acp')

    // Tree cycle guard: moving N1 under its child N2 must fail.
    assert.throws(() => store.moveNode('sess-1', n1.id, { parentId: n2.id }), /descendant/)
    // DAG cycle guard: making N1 depend on N2 must fail.
    assert.throws(() => store.setDep('sess-1', n1.id, n2.id, 'brief'), /cycle/)

    // Outputs are stored separately and survive reload.
    const ver = store.startVersion('sess-1', n1.id, { providerId: 'qoder-cli', engine: 'acp' })
    const bigOutput = 'RESULT_BODY\n' + 'x'.repeat(20_000)
    store.finishVersion('sess-1', n1.id, ver.v, { stopReason: 'completed', output: bigOutput })
    store.flush()

    const reloaded = new GraphStore({ dir, debounceMs: 0 })
    const g2 = reloaded.getOrCreate('sess-1')
    assert.equal(g2.nodes.N1.versions.length, 1)
    assert.equal(reloaded.readVersionOutput('sess-1', n1.id, ver.v), bigOutput)
    // Snapshot stays compact: summary is clipped, not 20KB.
    assert.ok(g2.nodes.N1.versions[0].summary.length <= 480)

    // Archive & restore
    reloaded.archiveNode('sess-1', n1.id)
    assert.equal(reloaded.getOrCreate('sess-1').nodes.N1.archived, true)
    assert.equal(reloaded.getOrCreate('sess-1').nodes.N2.archived, true)
    reloaded.restoreNode('sess-1', n2.id)
    assert.equal(reloaded.getOrCreate('sess-1').nodes.N2.archived, false)
    assert.equal(reloaded.getOrCreate('sess-1').nodes.N2.parentId, 'N0')

    // Proposals with symbolic cross-op dependencies
    const prop = reloaded.createProposal('sess-1', {
      title: 'Two-step plan',
      ops: [
        { key: 'a', action: 'add', title: 'Step A', backend: 'codex-native', prompt: 'Do A' },
        { key: 'b', action: 'add', parentId: 'a', title: 'Step B', backend: 'dsh', prompt: 'Do B', deps: [{ from: 'a', mode: 'full' }] },
      ],
    })
    assert.equal(prop.status, 'pending')
    const confirmed = reloaded.confirmProposal('sess-1', prop.id)
    assert.equal(confirmed.createdNodeIds.length, 2)
    const [idA, idB] = confirmed.createdNodeIds
    const nodeB = reloaded.getOrCreate('sess-1').nodes[idB]
    assert.equal(nodeB.parentId, idA)
    assert.equal(nodeB.deps[0].from, idA)
    assert.equal(nodeB.deps[0].mode, 'full')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// ── 2. Prompt assembly & synthetic session mapping ───────────────────────────
{
  const synth = externalNodeSessionId('root-abc', 'N3', 2)
  assert.equal(rootSessionIdOf(synth), 'root-abc')
  assert.equal(rootSessionIdOf('plain-session'), null)
  assert.equal(looksLikeUserQuestion('已完成分析。\n是否要我继续修改生产配置？'), true)
  assert.equal(looksLikeUserQuestion('已完成分析。'), false)
  assert.equal(clampMaxParallel(undefined), 3)
  assert.equal(clampMaxParallel(0), 1)
  assert.equal(clampMaxParallel(99), 8)

  const store = new GraphStore({ dir: null })
  const n1 = store.addNode('s1', { title: 'Upstream', prompt: 'Read logs' })
  const v1 = store.startVersion('s1', n1.id, { providerId: 'dsh', engine: 'dsh' })
  store.finishVersion('s1', n1.id, v1.v, { stopReason: 'completed', output: 'FULL_DETAIL_LINE_1\nFULL_DETAIL_LINE_2' })
  const n2 = store.addNode('s1', { title: 'Downstream', prompt: 'Summarize', deps: [{ from: n1.id, mode: 'full', order: 0 }] })
  const fullPrompt = buildNodePrompt({ graph: store.getOrCreate('s1'), node: n2, store })
  assert.ok(fullPrompt.includes('FULL_DETAIL_LINE_1'))
  assert.ok(fullPrompt.includes('完整输出'))
}

// ── 3. Dependency-Frontier scheduler, concurrency cap, steer, inbox, notes ───
{
  const store = new GraphStore({ dir: null })
  const startedOrder = []
  let maxConcurrentSeen = 0
  let currentConcurrent = 0
  const steered = []
  const seenSessions = new Map()

  const fakeAcpAdapter = {
    async steerLive(subSessionId, text) {
      steered.push({ subSessionId, text })
      return true
    },
    async *stream(options) {
      currentConcurrent += 1
      if (currentConcurrent > maxConcurrentSeen) maxConcurrentSeen = currentConcurrent
      seenSessions.set(options.sessionId, (seenSessions.get(options.sessionId) ?? 0) + 1)
      const userText = options.messages?.[0]?.content?.[0]?.text ?? ''
      startedOrder.push(options.sessionId)
      try {
        await delay(35)
        if (options.signal?.aborted) {
          yield { type: 'finish', reason: { kind: 'aborted' } }
          return
        }
        if (userText.includes('FAIL_ME')) {
          yield { type: 'finish', reason: { kind: 'error', failure: { message: 'simulated failure' } } }
          return
        }
        if (userText.includes('ASK_USER')) {
          yield { type: 'text-delta', text: '需要你确认一下？' }
          yield { type: 'finish', reason: { kind: 'stop' } }
          return
        }
        yield { type: 'text-delta', text: `echo:${userText.slice(0, 40)}` }
        yield { type: 'finish', reason: { kind: 'stop' } }
      } finally {
        currentConcurrent -= 1
      }
    },
  }

  const runner = new NodeRunner({
    liveCfg: () => ({ providerId: 'codex-native', graphMaxParallel: 2 }),
    codexAdapter: fakeAcpAdapter,
    acpAdapter: fakeAcpAdapter,
    getSubagents: () => null,
    agentForSession: () => undefined,
    defaultModelFor: async () => 'test-model',
  })

  const scheduler = new GraphScheduler({
    store,
    runner,
    liveCfg: () => ({ providerId: 'codex-native', graphMaxParallel: 2 }),
  })

  // Build 4 nodes: N1, N2, N3 independent (cap=2), N4 depends on N2 (which fails), N5 depends on N1 (succeeds).
  const n1 = store.addNode('s-run', { title: 'A', prompt: 'TASK_A', route: { engine: 'acp', providerId: 'qoder-cli' } })
  const n2 = store.addNode('s-run', { title: 'B', prompt: 'FAIL_ME', route: { engine: 'acp', providerId: 'qoder-cli' } })
  const n3 = store.addNode('s-run', { title: 'C', prompt: 'ASK_USER', route: { engine: 'acp', providerId: 'qoder-cli' } })
  const n4 = store.addNode('s-run', { title: 'D-blocked', prompt: 'AFTER_B', route: { engine: 'acp', providerId: 'qoder-cli' }, deps: [{ from: n2.id, mode: 'brief' }] })
  const n5 = store.addNode('s-run', { title: 'E-after-A', prompt: 'AFTER_A', route: { engine: 'acp', providerId: 'qoder-cli' }, deps: [{ from: n1.id, mode: 'brief' }] })

  await scheduler.runFrontier('s-run')
  // Wait for frontier completion
  for (let i = 0; i < 40 && (scheduler.activeRuns.size > 0 || scheduler.queued.size > 0); i++) {
    await delay(20)
  }

  assert.ok(maxConcurrentSeen <= 2, `concurrency exceeded limit: ${maxConcurrentSeen}`)
  const g = store.getOrCreate('s-run')
  const rt = scheduler.runtimeView()
  assert.equal(deriveNodeStatus(g, g.nodes[n1.id], rt), 'completed')
  assert.equal(deriveNodeStatus(g, g.nodes[n2.id], rt), 'failed')
  assert.equal(deriveNodeStatus(g, g.nodes[n3.id], rt), 'waiting_user', 'question ending should create pending inbox')
  assert.equal(deriveNodeStatus(g, g.nodes[n4.id], rt), 'idle', 'downstream of failed node must remain blocked/idle')
  assert.equal(deriveNodeStatus(g, g.nodes[n5.id], rt), 'completed', 'unrelated branch must still complete')

  // Continuable follow-up on N1 reuses the exact same synthetic childSessionId!
  const beforeSession = g.nodes[n1.id].versions[0].childSessionId
  await scheduler.runNode('s-run', n1.id, { followUpText: 'CONTINUE_A' })
  // While running, live steer should hit fakeAcpAdapter.steerLive
  const steerRes = await scheduler.runNode('s-run', n1.id, { followUpText: 'STEER_NOW' })
  assert.equal(steerRes.status, 'steered')
  assert.equal(steered.length, 1)
  for (let i = 0; i < 20 && scheduler.activeRuns.size > 0; i++) await delay(20)
  assert.equal(seenSessions.get(beforeSession), 2, 'follow-up must reuse the same continuable session')

  // Answer inbox on N3 -> resumes N3 and clears waiting_user
  const inboxItem = g.inbox.find((item) => item.nodeId === n3.id && item.status === 'pending')
  assert.ok(inboxItem)
  await scheduler.answerInboxAndResume('s-run', inboxItem.id, '同意继续')
  for (let i = 0; i < 20 && scheduler.activeRuns.size > 0; i++) await delay(20)
  assert.equal(deriveNodeStatus(g, g.nodes[n3.id], scheduler.runtimeView()), 'completed')

  // Pass note with wantReply: true from N5 -> N1
  const note = store.addNote('s-run', { from: n5.id, to: n1.id, text: 'PING_FROM_N5', wantReply: true })
  await scheduler.deliverNote('s-run', note)
  for (let i = 0; i < 30 && scheduler.activeRuns.size > 0; i++) await delay(20)
  const updatedNote = store.getOrCreate('s-run').notes.find((entry) => entry.id === note.id)
  assert.equal(updatedNote.status, 'replied')
  assert.ok(updatedNote.replyText.includes('echo:'))

  await scheduler.dispose()
}

// ── 4. SSE snapshot dedupe, delta batching, abort cleanup ────────────────────
{
  const store = new GraphStore({ dir: null })
  const hub = new GraphSseHub({
    buildSnapshot: (sid) => projectGraph(store.getOrCreate(sid), {}),
    snapshotDebounceMs: 10,
    deltaBatchMs: 10,
    heartbeatMs: 60_000,
  })
  const ac = new AbortController()
  const resp = hub.subscribe('s-sse', { signal: ac.signal, sinceRev: 0 })
  assert.equal(resp.headers.get('content-type'), 'text/event-stream; charset=utf-8')
  assert.equal(hub.subscriberCount('s-sse'), 1)

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  const first = await reader.read()
  assert.ok(decoder.decode(first.value).includes('event: snapshot'))

  hub.emitDelta('s-sse', { nodeId: 'N1', textDelta: 'hel', preview: 'hel' })
  hub.emitDelta('s-sse', { nodeId: 'N1', textDelta: 'lo', preview: 'hello' })
  const second = await reader.read()
  const decodedDelta = decoder.decode(second.value)
  assert.ok(decodedDelta.includes('event: delta'))
  assert.ok(decodedDelta.includes('"textDelta":"hello"'), 'deltas within batch window must coalesce')

  ac.abort()
  await delay(10)
  assert.equal(hub.subscriberCount('s-sse'), 0)
  hub.dispose()
}

// ── 5. Contour layout: zero overlap & 60-node < 16ms performance budget ──────
{
  const store = new GraphStore({ dir: null })
  const ids = ['N0']
  for (let i = 1; i <= 60; i++) {
    const parentId = ids[Math.floor((i - 1) / 3)]
    const node = store.addNode('s-perf', {
      parentId,
      title: `Node ${i}`,
      deps: i > 3 ? [{ from: ids[i - 2], mode: i % 2 === 0 ? 'full' : 'brief' }] : [],
    })
    ids.push(node.id)
  }
  const snap = projectGraph(store.getOrCreate('s-perf'), {})

  for (const mode of ['vertical', 'horizontal']) {
    const t0 = performance.now()
    const res = layoutBlueprint(snap.nodes, mode)
    const elapsedMs = performance.now() - t0
    assert.equal(res.positions.size, 61)
    assert.ok(elapsedMs < 16, `60-node ${mode} layout took ${elapsedMs.toFixed(2)}ms (budget 16ms)`)
    // Verify no two cards overlap
    const boxes = [...res.positions.values()]
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]
        const b = boxes[j]
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
        assert.equal(overlap, false, `${mode} layout boxes overlapped at indices ${i}, ${j}`)
      }
    }
    const fit = fitViewport(res.width, res.height, 1000, 600)
    assert.ok(fit.zoom >= 0.35 && fit.zoom <= 1.05)
  }

  // Drop target resolution prevents dropping parent onto descendant
  const vert = layoutBlueprint(snap.nodes, 'vertical')
  const boxN4 = vert.positions.get('N4')
  const blocked = resolveDropTarget('N1', boxN4.cx, boxN4.cy, snap.nodes, vert.positions, 'vertical')
  assert.notEqual(blocked?.parentId, 'N4')
  const boxN2 = vert.positions.get('N2')
  const validReparent = resolveDropTarget('N1', boxN2.cx, boxN2.cy, snap.nodes, vert.positions, 'vertical')
  assert.equal(validReparent?.kind, 'reparent')
  assert.equal(validReparent?.parentId, 'N2')
}

console.log('graph: all checks passed')
