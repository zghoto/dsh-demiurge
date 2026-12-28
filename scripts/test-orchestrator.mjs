// Unit tests for Closed-Loop Multi-Agent Orchestration (M1-M3):
//   - Forward DAG cycle check vs bounded `feedback` loop allowance
//   - `proposePlan` in `semi_auto` (pending approval) vs `full_auto` (instant apply + maxAutoNodes guard)
//   - Fan-in Join Barrier (2 parallel workers -> 1 reviewer): reviewer wakes ONLY after all workers hand off
//   - Bounded feedback loop: reviewer -> lead decision node wakes lead & increments round
//   - Targeted rework (`reuseNodeId`): reuses existing worker session without creating duplicate sessions
//   - Circuit breaker (`maxRounds`): trips and pauses run automatically once limit reached
//   - Turn-end safety net (`onSessionTurnEnd`): marks unfinished worker `pending_handoff` instead of blind forwarding

import assert from 'node:assert/strict'
import { WorkspaceGraphStore, sessionNodeId, wouldCreateEdgeCycle } from '../lib/workspace-graph/store.mjs'
import { WorkspaceCatalog } from '../lib/workspace-graph/catalog.mjs'
import { WorkspaceGraphBridge } from '../lib/workspace-graph/bridge.mjs'
import { WorkspaceOrchestrator, buildHandoffInstruction, detectMissingDependencies, summarizeRunReviews } from '../lib/workspace-graph/orchestrator.mjs'
import { summarizeUsageFromEvents } from '../lib/workspace-graph/catalog.mjs'
import { WorkspaceTemplateStore, extractTemplateFromGraph } from '../lib/workspace-graph/templates.mjs'

const delivered = []
let seq = 0

const mockCtx = {
  workspaceRegistry: {
    list: () => [{ id: 'ws-main', path: '/proj', title: 'MainProj', sessionIds: ['lead-1'] }],
    get: (id) => ({ id, path: '/proj', title: 'MainProj', sessionIds: ['lead-1'] }),
    archivedSessionIds: [],
    pinnedSessionIds: [],
  },
  sessionQuery: {
    listSessions: async () => [
      { header: { id: 'lead-1', cwd: '/proj', title: '主决策', updatedAt: 1000 }, live: true, persisted: true },
    ],
    readSurface: async (sid) => ({
      session: { id: sid },
      events: [
        { seq: 0, type: 'turn/start', data: { turn: 1 } },
        { seq: 1, type: 'user/message', data: { content: [{ type: 'text', text: `任务 ${sid}` }], source: { kind: 'user' } } },
        { seq: 2, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: `已完成 ${sid}` }] } } },
        { seq: 3, type: 'turn/end', data: { turn: 1, reason: 'completed' } },
      ],
    }),
  },
  sessionController: {
    create: async () => ({ sessionId: `sess-gen-${++seq}` }),
    selectModel: async () => {},
    resolveAgent: async (sessionId) => ({
      agent: {
        status: 'idle',
        inject: async (m) => { delivered.push({ kind: 'inject', sessionId, text: m.content[0].text }) },
        followup: async (m) => { delivered.push({ kind: 'followup', sessionId, text: m.content[0].text }) },
        steer: async (m) => { delivered.push({ kind: 'steer', sessionId, text: m.content[0].text }) },
      },
    }),
  },
}

const store = new WorkspaceGraphStore({ dir: null })
store.syncLocalSessions('ws-main', { title: 'MainProj', path: '/proj' }, [
  { sessionId: 'lead-1', title: '主决策', provider: 'dsh', updatedAt: 1000 },
])
const catalog = new WorkspaceCatalog({ ctx: mockCtx })
const bridge = new WorkspaceGraphBridge({ ctx: mockCtx, catalog, store })
const orch = new WorkspaceOrchestrator({ store, catalog, bridge })

// 1. Start run & propose plan in semi_auto mode (awaits approval)
const run = orch.startRun('ws-main', { leadNodeId: 'lead-1', goal: '重构鉴权并补测试', automationMode: 'semi_auto', maxRounds: 2 })
assert.equal(run.status, 'planning')
assert.equal(store.getOrCreate('ws-main').nodes[sessionNodeId('lead-1')].role, 'decision')

const prop = await orch.proposePlan('ws-main', {
  proposedByNodeId: 'lead-1',
  rationale: '拆成后端与测试两个并行节点，再统一审查',
  workers: [
    { tempId: 'W1', title: '后端鉴权', role: 'implementer', prompt: '实现 JWT 校验' },
    { tempId: 'W2', title: '单元测试', role: 'tester', prompt: '补充鉴权单测' },
  ],
  reviewer: { title: '安全审查', criteria: '检查无安全漏洞且单测全绿' },
})
assert.equal(prop.autoApplied, false)
assert.equal(run.status, 'awaiting_approval')

// 2. Approve plan -> creates 2 workers + 1 reviewer + feedback edge back to lead
const applied = await orch.approvePlan('ws-main', { proposalId: prop.proposal.id })
assert.equal(applied.workerNodeIds.length, 2)
assert.equal(applied.reviewerNodeIds.length, 1)
assert.equal(run.status, 'executing')

const [w1Id, w2Id] = applied.workerNodeIds
const [revId] = applied.reviewerNodeIds
const graph = store.getOrCreate('ws-main')
const fbEdge = graph.edges[`${revId}->${sessionNodeId('lead-1')}`]
assert.equal(fbEdge.kind, 'feedback')
assert.equal(fbEdge.trigger, 'auto_wake')
// Forward cycle check must still ignore feedback edge
assert.equal(wouldCreateEdgeCycle(graph.edges, sessionNodeId('lead-1'), revId), false)

// 3. Turn-end without explicit handoff -> marks `pending_handoff`, does NOT wake reviewer
const pending = orch.onSessionTurnEnd(graph.nodes[w1Id].sessionId)
assert.equal(pending.status, 'pending_handoff')
assert.equal(graph.nodes[w1Id].orchestrationState, 'pending_handoff')

// 4. Fan-in Join Barrier: W1 submits handoff -> reviewer waits (1/2)
const h1 = await orch.submitHandoff('ws-main', { nodeId: w1Id, status: 'done', summary: 'JWT 校验完成', artifacts: ['auth.mjs'] })
assert.equal(h1.triggered[0].status, 'waiting_upstream')
assert.equal(h1.triggered[0].done, 1)
assert.equal(h1.triggered[0].total, 2)

// 5. W2 submits handoff -> barrier satisfied (2/2) -> reviewer wakes once with BOTH summaries!
const h2 = await orch.submitHandoff('ws-main', { nodeId: w2Id, status: 'done', summary: '单测全部通过', artifacts: ['auth.spec.mjs'] })
assert.equal(h2.triggered[0].status, 'woke')
assert.equal(run.status, 'reviewing')
const revMsg = delivered.at(-1)
assert.equal(revMsg.sessionId, graph.nodes[revId].sessionId)
assert.match(revMsg.text, /JWT 校验完成/)
assert.match(revMsg.text, /单测全部通过/)

// 6. Reviewer requests changes -> bounded feedback edge wakes Lead Decision node (round 1 -> 2)
const revRes = await orch.submitHandoff('ws-main', {
  nodeId: revId,
  status: 'done',
  verdict: 'request_changes',
  summary: '缺少过期 token 边界测试',
  issues: [{ targetNodeId: w2Id, severity: 'blocker', detail: '补充过期 token 断言' }],
})
assert.equal(revRes.triggered[0].status, 'woke')
assert.equal(run.round, 2)
assert.equal(run.status, 'deciding')
assert.equal(delivered.at(-1).sessionId, 'lead-1')
assert.match(delivered.at(-1).text, /request_changes/)

// 7. Targeted rework in `full_auto` mode: reuse W2 without creating a duplicate session
store.setAutomationMode('ws-main', 'full_auto')
const seqBefore = seq
const rework = await orch.proposePlan('ws-main', {
  proposedByNodeId: 'lead-1',
  rationale: '仅让 W2 补一条边界用例',
  workers: [{ tempId: 'W2', reuseNodeId: w2Id, title: '单元测试', role: 'tester', prompt: '补充过期 token 断言' }],
  reviewer: { reuseNodeId: revId, title: '安全审查', criteria: '复审边界测试' },
})
assert.equal(rework.autoApplied, true)
assert.equal(seq, seqBefore, 'targeted rework must reuse existing sessions without creating duplicates')

// 8. Complete rework -> reviewer approves -> circuit breaker trips at round 2/2 and pauses cleanly!
await orch.submitHandoff('ws-main', { nodeId: w2Id, status: 'done', summary: '已补齐过期 token 用例' })
const finalRev = await orch.submitHandoff('ws-main', { nodeId: revId, status: 'done', verdict: 'approve', summary: '全部通过' })
assert.equal(finalRev.triggered[0].status, 'circuit_breaker_paused')
assert.equal(run.status, 'paused')

// 9. Lead finishes run cleanly
const finished = orch.finishRun('ws-main', { summary: '鉴权与测试闭环完成' })
assert.equal(finished.status, 'completed')

// ── v3: Canvas draft cards, node-by-node approval, routingPolicy & manual dispatch ──
{
  const wsId = 'ws-v3'
  const createdSessions = []
  const deliveredV3 = []
  let seqV3 = 0
  const ctxV3 = {
    workspaceRegistry: { list: () => [{ id: wsId, title: 'V3', path: '/v3' }] },
    sessionQuery: {
      list: () => [],
      readSurface: async () => null,
      readSession: async () => ({
        events: [
          { seq: 1, type: 'user/message', data: { content: [{ type: 'text', text: 'u' }], source: { kind: 'user' } } },
          { seq: 2, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'a' }] } } },
          { seq: 3, type: 'turn/end', data: { turn: 1, reason: 'completed' } },
        ],
      }),
    },
    sessionController: {
      create: async () => {
        const sid = `v3-sess-${++seqV3}`
        createdSessions.push({ sessionId: sid })
        return { sessionId: sid }
      },
      rename: async () => {},
      selectModel: async (req) => {
        const hit = createdSessions.find((s) => s.sessionId === req.sessionId)
        if (hit) Object.assign(hit, req)
      },
      resolveAgent: async (sessionId) => ({
        agent: {
          status: 'idle',
          inject: async (m) => deliveredV3.push({ kind: 'inject', sessionId, text: m.content[0].text }),
          followup: async (m) => deliveredV3.push({ kind: 'followup', sessionId, text: m.content[0].text }),
        },
      }),
    },
  }
  const st = new WorkspaceGraphStore({ dir: null })
  const cat = new WorkspaceCatalog({ ctx: ctxV3 })
  const br = new WorkspaceGraphBridge({ ctx: ctxV3, catalog: cat, store: st })
  const orch = new WorkspaceOrchestrator({ store: st, catalog: cat, bridge: br })

  st.syncLocalSessions(wsId, { title: 'V3', path: '/v3' }, [
    { sessionId: 'v3-lead', title: 'Lead V3', provider: 'dsh', updatedAt: 1000 },
  ])
  st.setRoutingPolicy(wsId, {
    decision: { provider: 'xing', model: 'xing4.1-preview' },
    worker: { provider: 'deepseek-official', model: 'deepseek-v4.1-flash-1214' },
    reviewer: { provider: 'codex-native', model: 'gpt-6-luna' },
    maxAutoNodes: 5,
  })
  orch.startRun(wsId, { leadNodeId: 'v3-lead', goal: '强决策小执行强审查', automationMode: 'semi_auto', maxRounds: 2 })

  // 1. semi_auto creates editable draft cards on canvas with ZERO real sessions created yet
  const prop = await orch.proposePlan(wsId, {
    proposedByNodeId: 'v3-lead',
    rationale: '拆成两块并行',
    workers: [
      { tempId: 'W1', title: '模块A', prompt: '实现A' },
      { tempId: 'W2', title: '模块B', prompt: '实现B' },
    ],
    reviewer: { title: '总审', criteria: '严格核查' },
  })
  assert.equal(prop.autoApplied, false)
  assert.equal(prop.plannedNodeIds.length, 3, 'should create 2 worker drafts + 1 reviewer draft on canvas')
  assert.equal(createdSessions.length, 0, 'semi_auto drafts must NOT create real sessions yet')

  const [w1Draft, w2Draft, revDraft] = prop.plannedNodeIds
  const g1 = st.getOrCreate(wsId)
  assert.equal(g1.nodes[w1Draft].route.model, 'deepseek-v4.1-flash-1214', 'worker draft must inherit worker routingPolicy')
  assert.equal(g1.nodes[revDraft].route.providerId, 'codex-native', 'reviewer draft must inherit reviewer routingPolicy')

  // 2. Edit W1 draft model before approving it
  orch.updatePlannedNode(wsId, { nodeId: w1Draft, patch: { title: '模块A-改', provider: 'codex-native', model: 'gpt-6-luna' } })
  assert.equal(st.getOrCreate(wsId).nodes[w1Draft].title, '模块A-改')

  // 3. Approve W1 ONLY -> real session +1, W2 & REV stay draft, edge W1 -> revDraft is preserved!
  const app1 = await orch.approvePlannedNode(wsId, { nodeId: w1Draft })
  assert.equal(createdSessions.length, 1)
  assert.equal(st.getOrCreate(wsId).nodes[w1Draft], undefined, 'promoted draft must be replaced in place')
  assert.ok(st.getOrCreate(wsId).nodes[app1.nodeId].sessionId, 'promoted node must be a real session')
  assert.ok(st.getOrCreate(wsId).nodes[w2Draft].kind === 'planned-node', 'W2 must remain draft')
  assert.ok(st.getOrCreate(wsId).edges[`${app1.nodeId}->${revDraft}`], 'edge to still-pending reviewer draft must be remapped')

  // 4. Approve W2 and REV -> submit handoffs -> Fan-in wakes reviewer!
  const app2 = await orch.approvePlannedNode(wsId, { nodeId: w2Draft })
  const appRev = await orch.approvePlannedNode(wsId, { nodeId: revDraft })
  assert.equal(createdSessions.length, 3)
  const revSid = st.getOrCreate(wsId).nodes[appRev.nodeId].sessionId
  const revBefore = deliveredV3.filter((d) => d.sessionId === revSid).length
  await orch.submitHandoff(wsId, { nodeId: app1.nodeId, status: 'done', summary: 'A done' })
  assert.equal(deliveredV3.filter((d) => d.sessionId === revSid).length, revBefore, 'must wait for W2')
  await orch.submitHandoff(wsId, { nodeId: app2.nodeId, status: 'done', summary: 'B done' })
  assert.equal(deliveredV3.filter((d) => d.sessionId === revSid).length, revBefore + 1, 'reviewer must wake once both W1 and W2 complete')

  // 5. Manual mode dispatchExisting sends directly to existing user-created nodes without spawning new sessions
  const beforeManualCount = createdSessions.length
  const disp = await orch.dispatchExisting(wsId, {
    leadNodeId: 'v3-lead',
    targets: [{ nodeId: app1.nodeId, prompt: '手动追加指令' }],
  })
  assert.equal(createdSessions.length, beforeManualCount, 'dispatchExisting must NOT create new sessions')
  assert.equal(disp.dispatched.length, 1)
}

// ── v3.1: lead_direct, DAG dependsOn + waiting_input, concurrency queue, external CLI fence & auto-nudge ──
{
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const tmpPb = mkdtempSync(join(tmpdir(), 'dsh-orch-v31-'))
  try {
    const wsId = 'ws-v31'
    const sent = []
    let sidSeq = 0
    const mockCtx31 = {
      workspaceRegistry: {
        list: () => [{ id: wsId, path: tmpPb, title: 'Proj31', sessionIds: ['lead-31'] }],
        get: (id) => ({ id, path: tmpPb, title: 'Proj31', sessionIds: ['lead-31'] }),
        archivedSessionIds: [],
        pinnedSessionIds: [],
      },
      sessionQuery: {
        listSessions: async () => [{ header: { id: 'lead-31', cwd: tmpPb, title: 'Lead31', updatedAt: 1000 }, live: true, persisted: true }],
        readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
      },
      sessionController: {
        create: async () => ({ sessionId: `s31-${++sidSeq}` }),
        selectModel: async () => {},
        resolveAgent: async (sessionId) => ({
          agent: {
            status: 'idle',
            inject: async (m) => { sent.push({ kind: 'inject', sessionId, text: m.content[0].text }) },
            followup: async (m) => { sent.push({ kind: 'followup', sessionId, text: m.content[0].text }) },
            steer: async (m) => { sent.push({ kind: 'steer', sessionId, text: m.content[0].text }) },
          },
        }),
      },
    }
    const st31 = new WorkspaceGraphStore({ dir: null })
    st31.syncLocalSessions(wsId, { title: 'Proj31', path: tmpPb }, [
      { sessionId: 'lead-31', title: 'Lead31', provider: 'dsh', updatedAt: 1000 },
    ])
    // Explicit lead_direct review policy + graphMaxParallel: 2 + autoNudgeLimit: 1
    st31.setRoutingPolicy(wsId, { reviewPolicy: 'lead_direct', maxAutoNodes: 6 })
    const cat31 = new WorkspaceCatalog({ ctx: mockCtx31 })
    const br31 = new WorkspaceGraphBridge({ ctx: mockCtx31, catalog: cat31, store: st31 })
    const o31 = new WorkspaceOrchestrator({
      store: st31,
      catalog: cat31,
      bridge: br31,
      liveCfg: () => ({ graphMaxParallel: 2, autoGeneratePlaybook: true, autoNudgeLimit: 1 }),
    })

    // 1. Lead submits plan via fenced ```ws-plan```? Test direct proposePlan with A -> B -> C + independent D
    o31.startRun(wsId, { leadNodeId: 'lead-31', goal: 'ABCD 并行流水线', automationMode: 'full_auto', maxRounds: 3 })
    const plan31 = await o31.proposePlan(wsId, {
      proposedByNodeId: 'lead-31',
      rationale: 'A/B/D 先并行，C 等 B 完再启',
      workers: [
        { tempId: 'A', taskId: 'A', title: '任务A', prompt: '执行A' },
        { tempId: 'B', taskId: 'B', title: '任务B', prompt: '独立部分先做，再等A', dependsOn: ['A'], startMode: 'immediate' },
        { tempId: 'C', taskId: 'C', title: '任务C', prompt: '等待B完成', dependsOn: ['B'], startMode: 'wait_deps' },
        { tempId: 'D', taskId: 'D', title: '任务D', prompt: '完全独立任务' },
      ],
      reviewer: { title: '不应生成的冗余审查' },
    })
    assert.equal(plan31.autoApplied, true)
    assert.equal(plan31.proposal.reviewer, null, 'lead_direct must drop redundant reviewer node')
    const g31 = st31.getOrCreate(wsId)
    const nodes31 = Object.values(g31.nodes).filter((n) => n.currentTaskId)
    const byTask = new Map(nodes31.map((n) => [n.currentTaskId, n]))
    assert.equal(byTask.get('A').orchestrationState, 'running')
    assert.equal(byTask.get('B').orchestrationState, 'running')
    assert.equal(byTask.get('C').orchestrationState, 'waiting_upstream')
    assert.equal(byTask.get('D').orchestrationState, 'queued', '3rd immediate worker must queue when graphMaxParallel=2')
    assert.ok(byTask.get('A').playbookPath && byTask.get('A').handoffFilePath, 'playbook & handoff file paths must be assigned')

    // 2. B reports `waiting_input` -> frees a concurrency slot -> D automatically dequeues!
    await o31.submitHandoff(wsId, { nodeId: byTask.get('B').id, status: 'waiting_input', summary: 'B 独立部分已完成，等 A' })
    assert.equal(byTask.get('B').orchestrationState, 'waiting_upstream')
    assert.equal(byTask.get('D').orchestrationState, 'running', 'D must dequeue after B enters waiting_input')

    // 3. A writes handoff JSON file (external CLI channel) -> onSessionTurnEnd detects & submits automatically
    writeFileSync(byTask.get('A').handoffFilePath, JSON.stringify({ status: 'done', summary: 'A finished via file' }), 'utf8')
    const hitA = o31.onSessionTurnEnd(byTask.get('A').sessionId, { enableAutoNudge: true })
    assert.equal(hitA.status, 'handoff_from_file')
    await new Promise((r) => setTimeout(r, 40))
    assert.equal(byTask.get('A').orchestrationState, 'completed')
    assert.equal(byTask.get('B').orchestrationState, 'running', 'B must auto-wake once dependency A completes')

    // 4. B submits via fenced ```ws-handoff``` block -> auto-wakes C!
    const hitB = o31.onSessionTurnEnd(byTask.get('B').sessionId, {
      enableAutoNudge: true,
      lastAssistantText: '全部完成\n```ws-handoff\n{"status":"done","summary":"B done via fence"}\n```',
    })
    assert.equal(hitB.status, 'handoff_from_fence')
    await new Promise((r) => setTimeout(r, 40))
    assert.equal(byTask.get('B').orchestrationState, 'completed')
    assert.equal(byTask.get('C').orchestrationState, 'running', 'C must auto-wake once dependency B completes')

    // 5. Auto-nudge fires once when D ends turn without handoff, then falls back to pending_handoff on 2nd miss
    const nudge1 = o31.onSessionTurnEnd(byTask.get('D').sessionId, { enableAutoNudge: true })
    assert.equal(nudge1.status, 'auto_nudged')
    assert.equal(byTask.get('D').autoNudgeCount, 1)
    const miss2 = o31.onSessionTurnEnd(byTask.get('D').sessionId, { enableAutoNudge: true })
    assert.equal(miss2.status, 'pending_handoff')
  } finally {
    rmSync(tmpPb, { recursive: true, force: true })
  }
}

// ── Test 6: Manual mode closed-loop auto feedback wiring + Fan-in barrier back to Lead + forceFeedbackToLead ──
{
  const wsId = 'ws-manual-loop'
  const sent = []
  const mockCtxM = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'ManualProj', sessionIds: ['lead-m', 'w1-m', 'w2-m', 'w3-m'] }],
      get: (id) => ({ id, path: '/tmp', title: 'ManualProj', sessionIds: ['lead-m', 'w1-m', 'w2-m', 'w3-m'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => ['lead-m', 'w1-m', 'w2-m', 'w3-m'].map((id) => ({ header: { id, cwd: '/tmp', title: id, updatedAt: 1000 }, live: true, persisted: true })),
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: 'unused' }),
      selectModel: async () => {},
      resolveAgent: async (sessionId) => ({
        agent: {
          status: 'idle',
          inject: async (m) => { sent.push({ kind: 'inject', sessionId, text: m.content[0].text }) },
          followup: async (m) => { sent.push({ kind: 'followup', sessionId, text: m.content[0].text }) },
          steer: async (m) => { sent.push({ kind: 'steer', sessionId, text: m.content[0].text }) },
        },
      }),
    },
  }
  const stM = new WorkspaceGraphStore({ dir: null })
  stM.syncLocalSessions(wsId, { title: 'ManualProj', path: '/tmp' }, [
    { sessionId: 'lead-m', title: '主决策测试', provider: 'dsh', updatedAt: 1000 },
    { sessionId: 'w1-m', title: '实现节点 1', provider: 'dsh', updatedAt: 1001 },
    { sessionId: 'w2-m', title: '实现节点 2', provider: 'dsh', updatedAt: 1002 },
    { sessionId: 'w3-m', title: '实现节点 3', provider: 'dsh', updatedAt: 1003 },
  ])
  stM.updateNodeMeta(wsId, 'sess:lead-m', { role: 'decision' })
  stM.updateNodeMeta(wsId, 'sess:w1-m', { role: 'implementer' })
  stM.updateNodeMeta(wsId, 'sess:w2-m', { role: 'implementer' })
  stM.updateNodeMeta(wsId, 'sess:w3-m', { role: 'implementer' })
  // User manually links lead -> 3 workers with brief context edges
  for (const wid of ['sess:w1-m', 'sess:w2-m', 'sess:w3-m']) {
    stM.connectEdge(wsId, { from: 'sess:lead-m', to: wid, mode: 'brief', kind: 'context' })
  }
  const catM = new WorkspaceCatalog({ ctx: mockCtxM })
  const brM = new WorkspaceGraphBridge({ ctx: mockCtxM, catalog: catM, store: stM })
  const oM = new WorkspaceOrchestrator({ store: stM, catalog: catM, bridge: brM })

  // 1. Clicking "启动闭环" automatically wires orange feedback edges from all 3 workers back to Lead & groups them
  oM.startRun(wsId, { leadNodeId: 'lead-m', goal: '手动三节点闭环测试', automationMode: 'manual', maxRounds: 3 })
  const gM = stM.getOrCreate(wsId)
  const fbEdges = Object.values(gM.edges).filter((e) => e.kind === 'feedback' && e.to === 'sess:lead-m')
  assert.equal(fbEdges.length, 3, 'startRun must auto-wire orange feedback edges from all manually linked workers')
  assert.ok(gM.nodes['sess:lead-m'].groupId && gM.nodes['sess:w1-m'].groupId === gM.nodes['sess:lead-m'].groupId, 'all closed-loop members must share one group')

  // 2. Lead dispatches tasks via ws_dispatch_existing
  await oM.dispatchExisting(wsId, {
    leadNodeId: 'lead-m',
    targets: [
      { nodeId: 'sess:w1-m', prompt: '回复 222 (1)' },
      { nodeId: 'sess:w2-m', prompt: '回复 222 (2)' },
      { nodeId: 'sess:w3-m', prompt: '回复 222 (3)' },
    ],
  })
  assert.equal(sent.filter((s) => s.sessionId !== 'lead-m').length, 3, 'all 3 workers must receive dispatch message')

  // 3. First two workers finish -> Lead MUST wait at Fan-in barrier (not wake prematurely!)
  const r1 = await oM.submitHandoff(wsId, { nodeId: 'sess:w1-m', status: 'done', summary: 'W1 done' })
  assert.equal(r1.triggered[0]?.status, 'waiting_upstream')
  const r2 = await oM.submitHandoff(wsId, { nodeId: 'sess:w2-m', status: 'done', summary: 'W2 done' })
  assert.equal(r2.triggered[0]?.status, 'waiting_upstream')
  assert.equal(sent.filter((s) => s.sessionId === 'lead-m').length, 0, 'lead must not wake until all 3 workers finish')

  // 4. Third worker finishes -> Lead automatically wakes ONCE with all 3 summaries bundled!
  const r3 = await oM.submitHandoff(wsId, { nodeId: 'sess:w3-m', status: 'done', summary: 'W3 done' })
  assert.equal(r3.triggered[0]?.status, 'woke')
  const leadMsgs = sent.filter((s) => s.sessionId === 'lead-m')
  assert.equal(leadMsgs.length, 1, 'lead must wake exactly once with aggregated results')
  assert.ok(leadMsgs[0].text.includes('W1 done') && leadMsgs[0].text.includes('W2 done') && leadMsgs[0].text.includes('W3 done'), 'lead prompt must contain all 3 worker handoffs')

  // 5. Manual forceFeedbackToLead also succeeds on demand without overflowing round/maxRounds
  const forced = await oM.forceFeedbackToLead(wsId)
  assert.equal(forced.triggered[0]?.status, 'woke')
  assert.equal(sent.filter((s) => s.sessionId === 'lead-m').length, 2)
  const runAfterForce = stM.getActiveRun(wsId)
  assert.ok(runAfterForce.round <= runAfterForce.maxRounds, 'forceWake must not overflow round past maxRounds')

  // 6. Native archive & delete guards
  const archivedIds = []
  mockCtxM.workspaceRegistry.archiveSession = async (sid) => { archivedIds.push(sid) }
  assert.equal(await brM.hasSessionHistory('w1-m'), false)
  assert.equal(brM.getNativeDeleteFn(), null, 'DSH 0.3.0-rc.4 has no native single-session delete API')
  await assert.rejects(() => brM.deleteNodeNative(wsId, { nodeId: 'sess:w1-m' }), /物理删除/)
  const archRes = await brM.archiveNodeNative(wsId, { nodeId: 'sess:w1-m', stopActivity: true })
  assert.equal(archRes.archived, true)
  assert.deepEqual(archivedIds, ['w1-m'])
  assert.equal(stM.getOrCreate(wsId).nodes['sess:w1-m'], undefined)
}

// ── Test 7: Dynamic node expansion (`mode: 'append'`) from 3 workers (A,B,C) -> 5 workers (A,B,C,D,E) ──
{
  // Part A: full_auto auto-expands within maxAutoNodes, then smoothly falls back to drafts when exceeding limit
  const wsId = 'ws-expand-auto'
  const sent = []
  let seq = 0
  const mockCtxE = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'ExpandProj', sessionIds: ['lead-e'] }],
      get: (id) => ({ id, path: '/tmp', title: 'ExpandProj', sessionIds: ['lead-e'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => [{ header: { id: 'lead-e', cwd: '/tmp', title: 'LeadE', updatedAt: 1000 }, live: true, persisted: true }],
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: `se-${++seq}` }),
      selectModel: async () => {},
      resolveAgent: async (sessionId) => ({
        agent: {
          status: 'idle',
          inject: async (m) => { sent.push({ kind: 'inject', sessionId, text: m.content[0].text }) },
          followup: async (m) => { sent.push({ kind: 'followup', sessionId, text: m.content[0].text }) },
          steer: async (m) => { sent.push({ kind: 'steer', sessionId, text: m.content[0].text }) },
        },
      }),
    },
  }
  const stE = new WorkspaceGraphStore({ dir: null })
  stE.syncLocalSessions(wsId, { title: 'ExpandProj', path: '/tmp' }, [
    { sessionId: 'lead-e', title: 'LeadE', provider: 'dsh', updatedAt: 1000 },
  ])
  stE.setRoutingPolicy(wsId, { reviewPolicy: 'lead_direct', maxAutoNodes: 5 })
  const catE = new WorkspaceCatalog({ ctx: mockCtxE })
  const brE = new WorkspaceGraphBridge({ ctx: mockCtxE, catalog: catE, store: stE })
  const oE = new WorkspaceOrchestrator({ store: stE, catalog: catE, bridge: brE, liveCfg: () => ({ graphMaxParallel: 6, autoGeneratePlaybook: false }) })

  // 1. Start with 3 workers: A, B, C (full_auto)
  oE.startRun(wsId, { leadNodeId: 'lead-e', goal: '动态扩容测试', automationMode: 'full_auto', maxAutoNodes: 5 })
  const p1 = await oE.proposePlan(wsId, {
    proposedByNodeId: 'lead-e',
    rationale: '首批 3 节点',
    workers: [
      { tempId: 'A', taskId: 'A', title: '任务A', prompt: '做A' },
      { tempId: 'B', taskId: 'B', title: '任务B', prompt: '做B' },
      { tempId: 'C', taskId: 'C', title: '任务C', prompt: '做C' },
    ],
  })
  assert.equal(p1.autoApplied, true)
  const gE = stE.getOrCreate(wsId)
  const firstGroupId = gE.nodes['sess:lead-e'].groupId
  const nodeA = Object.values(gE.nodes).find((n) => n.currentTaskId === 'A')
  const nodeB = Object.values(gE.nodes).find((n) => n.currentTaskId === 'B')
  const nodeC = Object.values(gE.nodes).find((n) => n.currentTaskId === 'C')
  assert.ok(nodeA && nodeB && nodeC)

  // A completes before expansion!
  const hA = await oE.submitHandoff(wsId, { nodeId: nodeA.id, status: 'done', summary: 'A finished' })
  assert.equal(hA.triggered[0]?.status, 'waiting_upstream')

  // 2. Mid-run expansion: add D & E (total 3 + 2 = 5 <= maxAutoNodes 5 -> auto-applied!)
  const p2 = await oE.proposePlan(wsId, {
    proposedByNodeId: 'lead-e',
    mode: 'append',
    rationale: '中途发现需要扩容 D、E 两个节点',
    workers: [
      { tempId: 'D', taskId: 'D', title: '任务D', prompt: '基于A做D', dependsOn: ['A'], startMode: 'wait_deps' },
      { tempId: 'E', taskId: 'E', title: '任务E', prompt: '做E' },
    ],
  })
  assert.equal(p2.autoApplied, true, '3 + 2 <= maxAutoNodes(5) must auto-apply seamlessly')
  assert.equal(p2.run.roundTracker.expectedWorkerIds.length, 5, 'expectedWorkerIds must merge A,B,C + D,E = 5')
  assert.ok(p2.run.roundTracker.completedWorkerIds.includes(nodeA.id), 'A completion must be preserved')
  const nodeD = Object.values(gE.nodes).find((n) => n.currentTaskId === 'D')
  const nodeE = Object.values(gE.nodes).find((n) => n.currentTaskId === 'E')
  assert.equal(nodeD.groupId, firstGroupId, 'appended node D must share existing closed-loop group')
  assert.equal(nodeD.orchestrationState, 'running', 'D depends on already-completed A so it must start immediately')
  assert.ok(nodeE.y > nodeC.y, 'appended nodes must sit cleanly below A/B/C without overlapping')

  // B and C finish -> Lead MUST still wait for D and E!
  await oE.submitHandoff(wsId, { nodeId: nodeB.id, status: 'done', summary: 'B finished' })
  await oE.submitHandoff(wsId, { nodeId: nodeC.id, status: 'done', summary: 'C finished' })
  assert.equal(sent.filter((s) => s.sessionId === 'lead-e').length, 0, 'lead must wait until newly added D & E finish too')

  // D finishes -> still waiting for E
  await oE.submitHandoff(wsId, { nodeId: nodeD.id, status: 'done', summary: 'D finished' })
  assert.equal(sent.filter((s) => s.sessionId === 'lead-e').length, 0)

  // E finishes -> ALL 5 DONE -> Lead wakes ONCE with A..E bundled!
  const hE = await oE.submitHandoff(wsId, { nodeId: nodeE.id, status: 'done', summary: 'E finished' })
  assert.equal(hE.triggered[0]?.status, 'woke')
  const leadWakes = sent.filter((s) => s.sessionId === 'lead-e')
  assert.equal(leadWakes.length, 1)
  for (const tag of ['A finished', 'B finished', 'C finished', 'D finished', 'E finished']) {
    assert.ok(leadWakes[0].text.includes(tag), `lead prompt missing ${tag}`)
  }

  // 3. Expanding a 6th node F exceeds cumulative maxAutoNodes(5) -> smoothly degrades to draft card (never throws!)
  const p3 = await oE.proposePlan(wsId, {
    proposedByNodeId: 'lead-e',
    mode: 'append',
    rationale: '超出上限时自动转草稿审批',
    workers: [{ tempId: 'F', taskId: 'F', title: '任务F', prompt: '做F' }],
  })
  assert.equal(p3.autoApplied, false, 'exceeding cumulative maxAutoNodes must fall back to draft cards')
  assert.equal(p3.plannedNodeIds.length, 1)
  assert.equal(p3.run.status, 'deciding', 'append drafts must preserve current run status (deciding) instead of clobbering it')
  assert.equal(p3.run.roundTracker.expectedWorkerIds.length, 6)
  // User approves draft F -> real session created, status enters executing, and expectedWorkerIds updated from draft -> real
  const appF = await oE.approvePlannedNode(wsId, { nodeId: p3.plannedNodeIds[0] })
  assert.equal(appF.remainingDrafts, 0)
  assert.equal(appF.run.status, 'executing')
  assert.ok(p3.run.roundTracker.expectedWorkerIds.includes(appF.nodeId))
  assert.ok(!p3.run.roundTracker.expectedWorkerIds.includes(p3.plannedNodeIds[0]))

  // 4. Verify ZERO overlap across all created workers A..F
  const allWorkersE = [nodeA, nodeB, nodeC, nodeD, nodeE, gE.nodes[appF.nodeId]]
  for (let i = 0; i < allWorkersE.length; i += 1) {
    for (let j = i + 1; j < allWorkersE.length; j += 1) {
      const a = allWorkersE[i]; const b = allWorkersE[j]
      assert.ok(
        Math.abs(a.x - b.x) >= 296 || Math.abs(a.y - b.y) >= 196,
        `workers ${a.title} and ${b.title} must never overlap (${a.x},${a.y} vs ${b.x},${b.y})`,
      )
    }
  }

  // 5. Dynamic rebalance down to 2 connected nodes (A, B) WITHOUT deleting/archiving C, D, E, F!
  const reb = await oE.proposePlan(wsId, {
    proposedByNodeId: 'lead-e',
    mode: 'rebalance',
    keepNodeIds: ['A', 'B'],
    rationale: '收敛为只需连接 A、B 两个节点',
  })
  assert.equal(reb.mode, 'rebalance')
  assert.equal(reb.kept.length, 2)
  assert.equal(reb.detached.length, 4)
  assert.equal(reb.run.roundTracker.expectedWorkerIds.length, 2)
  // C, D, E, F MUST still exist intact on canvas!
  assert.ok(gE.nodes[nodeC.id] && gE.nodes[nodeD.id] && gE.nodes[nodeE.id] && gE.nodes[appF.nodeId], 'rebalance must keep detached sessions intact')
  // Active edges from lead must ONLY point to A and B now!
  const activeLeadOut = Object.values(gE.edges).filter((e) => e.from === 'sess:lead-e' && e.kind !== 'feedback')
  assert.equal(activeLeadOut.length, 2)
}

// ── Single-node recovery safeguard (deleted upstream node + mistaken replace + ghost reuseNodeId) ──
{
  const wsId = 'ws-recover'
  let rSeq = 0
  const rCtx = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'Recover', sessionIds: ['lead-r'] }],
      get: (id) => ({ id, path: '/tmp', title: 'Recover', sessionIds: ['lead-r'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => [{ header: { id: 'lead-r', cwd: '/tmp', title: '主决策', updatedAt: 10 }, live: true, persisted: true }],
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: `sr-${++rSeq}` }),
      selectModel: async () => {},
      resolveAgent: async () => ({
        agent: {
          status: 'idle',
          inject: async () => {},
          followup: async () => {},
          steer: async () => {},
        },
      }),
    },
  }
  const stR = new WorkspaceGraphStore({ dir: null })
  stR.syncLocalSessions(wsId, { title: 'Recover', path: '/tmp' }, [
    { sessionId: 'lead-r', title: '主决策', provider: 'dsh', updatedAt: 10 },
  ])
  const catR = new WorkspaceCatalog({ ctx: rCtx })
  const brR = new WorkspaceGraphBridge({ ctx: rCtx, catalog: catR, store: stR })
  const oR = new WorkspaceOrchestrator({
    store: stR,
    catalog: catR,
    bridge: brR,
    liveCfg: () => ({ defaultAutomationMode: 'semi_auto', autoGeneratePlaybook: false }),
  })
  oR.startRun(wsId, { leadNodeId: 'lead-r', goal: 'sci-calc', automationMode: 'semi_auto', maxRounds: 3 })
  const p1 = await oR.proposePlan(wsId, {
    proposedByNodeId: 'lead-r',
    workers: [
      { tempId: 'core', taskId: 'core', title: '核心引擎', role: 'implementer', prompt: 'build core' },
      { tempId: 'cli', taskId: 'cli', title: 'CLI', role: 'implementer', dependsOn: ['core'], startMode: 'wait_deps', prompt: 'build cli' },
      { tempId: 'web', taskId: 'web', title: 'Web', role: 'implementer', dependsOn: ['core'], startMode: 'wait_deps', prompt: 'build web' },
    ],
    reviewer: { title: '终审', criteria: 'check all' },
  })
  const app1 = await oR.approvePlan(wsId, { proposalId: p1.proposal.id })
  const gR = stR.getOrCreate(wsId)
  const groupIdsBefore = Object.keys(gR.groups)
  assert.equal(groupIdsBefore.length, 1, 'initial round creates one group frame')
  const coreNodeId = app1.workerNodeIds.find((id) => gR.nodes[id]?.currentTaskId === 'core')
  const cliNodeId = app1.workerNodeIds.find((id) => gR.nodes[id]?.currentTaskId === 'cli')
  const webNodeId = app1.workerNodeIds.find((id) => gR.nodes[id]?.currentTaskId === 'web')
  assert.ok(coreNodeId && cliNodeId && webNodeId)
  assert.equal(gR.nodes[cliNodeId].orchestrationState, 'waiting_upstream')
  assert.equal(gR.nodes[webNodeId].orchestrationState, 'waiting_upstream')

  // Simulate user deleting the corrupt `core` node.
  stR.removeNode(wsId, coreNodeId)
  assert.equal(gR.nodes[coreNodeId], undefined)

  // Dynamic context should proactively warn the lead about the missing upstream `core`.
  const { buildDynamicOrchestrationContext } = await import('../lib/workspace-graph/tools.mjs')
  const dyn = buildDynamicOrchestrationContext({ store: stR, sid: 'lead-r', workspacePath: '', cfgNow: {} })
  assert.match(dyn, /检测到缺失上游节点/)
  assert.match(dyn, /"core"/)
  assert.match(dyn, /mode: "append"/)

  // Simulate lead mistakenly calling `mode: 'replace'` with surviving cli/web + ghost reviewer reuseNodeId.
  const p2 = await oR.proposePlan(wsId, {
    proposedByNodeId: 'lead-r',
    mode: 'replace',
    workers: [
      { tempId: 'core', taskId: 'core', title: '【恢复】核心引擎', role: 'implementer', prompt: 'restore core' },
      { tempId: 'cli', taskId: 'cli', title: 'CLI', role: 'implementer', reuseNodeId: cliNodeId, dependsOn: ['core'], startMode: 'wait_deps', prompt: 'build cli' },
      { tempId: 'web', taskId: 'web', title: 'Web', role: 'implementer', reuseNodeId: webNodeId, dependsOn: ['core'], startMode: 'wait_deps', prompt: 'build web' },
    ],
    reviewer: { title: '终审', reuseNodeId: 'sess:plan:plan-1:REV', criteria: 'check all' },
  })

  // Must reuse the original group frame (NO duplicate grp-2!).
  assert.deepEqual(Object.keys(gR.groups), groupIdsBefore, 'must reuse existing group frame')
  // Must auto-downgrade to single-node append recovery: ONLY `core` draft is created!
  assert.equal(p2.mode, 'append')
  assert.equal(p2.autoRecoveredFromReplace, true)
  assert.equal(p2.plannedNodeIds.length, 1)
  const recoveryDraftId = p2.plannedNodeIds[0]
  assert.equal(gR.nodes[recoveryDraftId].currentTaskId, 'core')
  assert.equal(gR.nodes[recoveryDraftId].groupId, groupIdsBefore[0])
  // Downstream dependency edges MUST be automatically rewired to the restored draft!
  const rewiredEdges = Object.values(gR.edges).filter((e) => e.from === recoveryDraftId)
  const rewiredTargets = new Set(rewiredEdges.map((e) => e.to))
  assert.ok(rewiredTargets.has(cliNodeId), 'cli must be rewired to restored core draft')
  assert.ok(rewiredTargets.has(webNodeId), 'web must be rewired to restored core draft')
}

// ── T1/T2: Rework single-approve honors wait_deps & approvePlan skips already-approved tempId ──
{
  const wsId = 'ws-t1t2'
  let tSeq = 0
  const tDelivered = []
  const tCtx = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'T1T2', sessionIds: ['lead-t'] }],
      get: (id) => ({ id, path: '/tmp', title: 'T1T2', sessionIds: ['lead-t'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => [{ header: { id: 'lead-t', cwd: '/tmp', title: '主决策', updatedAt: 10 }, live: true, persisted: true }],
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: `st-${++tSeq}` }),
      selectModel: async () => {},
      resolveAgent: async (sessionId) => ({
        agent: {
          status: 'idle',
          inject: async (m) => { tDelivered.push({ sessionId, text: m.content[0].text }) },
          followup: async (m) => { tDelivered.push({ sessionId, text: m.content[0].text }) },
          steer: async () => {},
        },
      }),
    },
  }
  const stT = new WorkspaceGraphStore({ dir: null })
  stT.syncLocalSessions(wsId, { title: 'T1T2', path: '/tmp' }, [
    { sessionId: 'lead-t', title: '主决策', provider: 'dsh', updatedAt: 10 },
  ])
  const catT = new WorkspaceCatalog({ ctx: tCtx })
  const brT = new WorkspaceGraphBridge({ ctx: tCtx, catalog: catT, store: stT })
  const oT = new WorkspaceOrchestrator({
    store: stT,
    catalog: catT,
    bridge: brT,
    liveCfg: () => ({ defaultAutomationMode: 'semi_auto', autoGeneratePlaybook: false }),
  })
  oT.startRun(wsId, { leadNodeId: 'lead-t', goal: 'rework deps', automationMode: 'semi_auto', maxRounds: 3 })

  // Round 1: E -> C -> R
  const p1 = await oT.proposePlan(wsId, {
    proposedByNodeId: 'lead-t',
    workers: [
      { tempId: 'E', taskId: 'E', title: '内核 E', role: 'implementer', prompt: 'build E' },
      { tempId: 'C', taskId: 'C', title: 'CLI C', role: 'implementer', dependsOn: ['E'], startMode: 'wait_deps', prompt: 'build C' },
    ],
    reviewer: { title: '审查 R', criteria: 'review' },
  })
  const gT = stT.getOrCreate(wsId)
  const eDraft = p1.plannedNodeIds.find((id) => gT.nodes[id]?.tempId === 'E')
  assert.ok(eDraft)

  // T2: Approve E individually first, then click "全部批准启动" (approvePlan)
  const singleE = await oT.approvePlannedNode(wsId, { nodeId: eDraft })
  const eNodeId = singleE.nodeId
  assert.ok(eNodeId && gT.nodes[eNodeId]?.sessionId)
  const sessionsBeforeBatch = tSeq
  const batchRes = await oT.approvePlan(wsId, { proposalId: p1.proposal.id })
  const eNodes = Object.values(gT.nodes).filter((n) => n && n.kind !== 'planned-node' && n.currentTaskId === 'E')
  assert.equal(eNodes.length, 1, 'T2: must NOT create a duplicate E node when already single-approved')
  assert.equal(tSeq, sessionsBeforeBatch + 2, 'T2: only C and R sessions should be created on batch approve')
  const cNodeId = batchRes.workerNodeIds.find((id) => gT.nodes[id]?.currentTaskId === 'C')
  assert.ok(cNodeId)
  assert.ok(gT.edges[`${eNodeId}->${cNodeId}`], 'T2: C must connect to the single-approved E')

  // Complete round 1
  await oT.submitHandoff(wsId, { nodeId: eNodeId, status: 'done', summary: 'E r1 done' })
  await oT.submitHandoff(wsId, { nodeId: cNodeId, status: 'done', summary: 'C r1 done' })
  const rNodeId = batchRes.reviewerNodeIds[0]
  await oT.submitHandoff(wsId, { nodeId: rNodeId, status: 'done', verdict: 'request_changes', summary: 'need rework' })

  // T1: Round 2 rework targeting E and C (C depends on E with wait_deps). Approve C BEFORE E completes!
  const p2 = await oT.proposePlan(wsId, {
    proposedByNodeId: 'lead-t',
    mode: 'replace',
    workers: [
      { tempId: 'E', taskId: 'E', title: 'E 返工', role: 'implementer', reuseNodeId: eNodeId, prompt: 'fix E' },
      { tempId: 'C', taskId: 'C', title: 'C 返工', role: 'implementer', reuseNodeId: cNodeId, dependsOn: ['E'], startMode: 'wait_deps', prompt: 'fix C' },
    ],
    reviewer: { title: '审查 R', reuseNodeId: rNodeId, criteria: 're-review' },
  })
  const eReworkDraft = p2.plannedNodeIds.find((id) => gT.nodes[id]?.tempId === 'E')
  const cReworkDraft = p2.plannedNodeIds.find((id) => gT.nodes[id]?.tempId === 'C')
  assert.ok(eReworkDraft && cReworkDraft)
  await oT.approvePlannedNode(wsId, { nodeId: eReworkDraft })
  tDelivered.length = 0
  const cReworkRes = await oT.approvePlannedNode(wsId, { nodeId: cReworkDraft })
  assert.equal(cReworkRes.status, 'waiting_upstream', 'T1: reworked C must wait for unfinished upstream E')
  assert.equal(gT.nodes[cNodeId].orchestrationState, 'waiting_upstream')
  assert.equal(tDelivered.filter((m) => m.sessionId === gT.nodes[cNodeId].sessionId).length, 0, 'T1: C must NOT be woken before E hands off')

  // When E hands off, C wakes exactly ONCE.
  await oT.submitHandoff(wsId, { nodeId: eNodeId, status: 'done', summary: 'E r2 done' })
  assert.equal(tDelivered.filter((m) => m.sessionId === gT.nodes[cNodeId].sessionId).length, 1, 'T1: C must wake exactly once after E finishes')
}

// ── T3/T4: Stale run.groupId prefers leadNode.groupId, implicit taskId degrade & recoverMissingNode ──
{
  const wsId = 'ws-t3t4'
  let kSeq = 0
  const kCtx = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'T3T4', sessionIds: ['lead-k'] }],
      get: (id) => ({ id, path: '/tmp', title: 'T3T4', sessionIds: ['lead-k'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => [{ header: { id: 'lead-k', cwd: '/tmp', title: '主决策', updatedAt: 10 }, live: true, persisted: true }],
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: `sk-${++kSeq}` }),
      selectModel: async () => {},
      resolveAgent: async () => ({ agent: { status: 'idle', inject: async () => {}, followup: async () => {}, steer: async () => {} } }),
    },
  }
  const stK = new WorkspaceGraphStore({ dir: null })
  stK.syncLocalSessions(wsId, { title: 'T3T4', path: '/tmp' }, [
    { sessionId: 'lead-k', title: '主决策', provider: 'dsh', updatedAt: 10 },
  ])
  const catK = new WorkspaceCatalog({ ctx: kCtx })
  const brK = new WorkspaceGraphBridge({ ctx: kCtx, catalog: catK, store: stK })
  const oK = new WorkspaceOrchestrator({
    store: stK,
    catalog: catK,
    bridge: brK,
    liveCfg: () => ({ defaultAutomationMode: 'semi_auto', autoGeneratePlaybook: false }),
  })
  const runK = oK.startRun(wsId, { leadNodeId: 'lead-k', goal: 'group & recover', automationMode: 'semi_auto', maxRounds: 3 })
  const p1 = await oK.proposePlan(wsId, {
    proposedByNodeId: 'lead-k',
    workers: [
      { tempId: 'core', taskId: 'core', title: '核心模块', role: 'implementer', prompt: 'build core spec' },
      { tempId: 'ui', taskId: 'ui', title: '界面模块', role: 'implementer', dependsOn: ['core'], startMode: 'wait_deps', prompt: 'build ui' },
    ],
  })
  const app1 = await oK.approvePlan(wsId, { proposalId: p1.proposal.id })
  const gK = stK.getOrCreate(wsId)
  const leadGroupId = gK.nodes[sessionNodeId('lead-k')].groupId
  const coreId = app1.workerNodeIds.find((id) => gK.nodes[id]?.currentTaskId === 'core')
  const uiId = app1.workerNodeIds.find((id) => gK.nodes[id]?.currentTaskId === 'ui')
  assert.ok(leadGroupId && coreId && uiId)

  // Inject an empty stale group and point run.groupId at it.
  const staleGrp = stK.upsertGroup(wsId, { title: 'stale', color: '#999' })
  runK.groupId = staleGrp.id

  // Delete core -> detectMissingDependencies reports it with saved spec.
  stK.removeNode(wsId, coreId)
  const missing = detectMissingDependencies(gK, runK)
  assert.equal(missing.length, 1)
  assert.equal(missing[0].taskId, 'core')
  assert.equal(missing[0].spec?.prompt, 'build core spec')

  // Replace WITHOUT explicit reuseNodeId for `ui` must still match live `ui` by currentTaskId,
  // reuse leadNode's group (`leadGroupId`), and prune empty stale group.
  const p2 = await oK.proposePlan(wsId, {
    proposedByNodeId: 'lead-k',
    mode: 'replace',
    workers: [
      { tempId: 'core', taskId: 'core', title: '核心恢复', role: 'implementer', prompt: 'restore core' },
      { tempId: 'ui', taskId: 'ui', title: '界面模块', role: 'implementer', dependsOn: ['core'], startMode: 'wait_deps', prompt: 'build ui' },
    ],
  })
  assert.equal(p2.autoRecoveredFromReplace, true, 'T3: implicit currentTaskId match must auto-downgrade replace')
  assert.equal(gK.nodes[p2.plannedNodeIds[0]].groupId, leadGroupId, 'T3: must reuse leadNode.groupId instead of stale run.groupId')
  assert.equal(runK.groupId, leadGroupId)
  assert.equal(gK.groups[staleGrp.id], undefined, 'T3: empty stale group must be pruned')

  // Reject the draft, then test zero-token one-click `recoverMissingNode`.
  oK.rejectPlannedNode(wsId, { nodeId: p2.plannedNodeIds[0] })
  const rec = await oK.recoverMissingNode(wsId, { runId: runK.id, taskId: 'core' })
  assert.equal(rec.plannedNodeIds.length, 1, 'T4: recoverMissingNode must create one recovery draft')
  const recDraftId = rec.plannedNodeIds[0]
  assert.equal(gK.nodes[recDraftId].currentTaskId, 'core')
  assert.equal(gK.nodes[recDraftId].groupId, leadGroupId)
  assert.ok(gK.edges[`${recDraftId}->${uiId}`], 'T4: recoverMissingNode must rewire downstream ui edge')
}

// ── T7: Unlimited maxRounds === 0 skips round cap and trips on stagnant review issues ──
{
  const wsId = 'ws-t7'
  let uSeq = 0
  const uCtx = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'T7', sessionIds: ['lead-u'] }],
      get: (id) => ({ id, path: '/tmp', title: 'T7', sessionIds: ['lead-u'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => [{ header: { id: 'lead-u', cwd: '/tmp', title: '主决策', updatedAt: 10 }, live: true, persisted: true }],
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: `su-${++uSeq}` }),
      selectModel: async () => {},
      resolveAgent: async () => ({ agent: { status: 'idle', inject: async () => {}, followup: async () => {}, steer: async () => {} } }),
    },
  }
  const stU = new WorkspaceGraphStore({ dir: null })
  stU.syncLocalSessions(wsId, { title: 'T7', path: '/tmp' }, [
    { sessionId: 'lead-u', title: '主决策', provider: 'dsh', updatedAt: 10 },
  ])
  const catU = new WorkspaceCatalog({ ctx: uCtx })
  const brU = new WorkspaceGraphBridge({ ctx: uCtx, catalog: catU, store: stU })
  const oU = new WorkspaceOrchestrator({
    store: stU,
    catalog: catU,
    bridge: brU,
    liveCfg: () => ({ defaultAutomationMode: 'full_auto', autoGeneratePlaybook: false }),
  })
  const runU = oU.startRun(wsId, { leadNodeId: 'lead-u', goal: 'unlimited rounds', automationMode: 'full_auto', maxRounds: 0 })
  assert.equal(runU.maxRounds, 0, 'T7: maxRounds === 0 must be preserved as unlimited')

  const p1 = await oU.proposePlan(wsId, {
    proposedByNodeId: 'lead-u',
    workers: [{ tempId: 'w1', taskId: 'w1', title: 'W1', role: 'implementer', prompt: 'do work' }],
    reviewer: { title: 'REV', criteria: 'strict' },
  })
  assert.equal(p1.autoApplied, true)
  const gU = stU.getOrCreate(wsId)
  const w1 = Object.values(gU.nodes).find((n) => n.currentTaskId === 'w1')?.id
  const rev = Object.values(gU.nodes).find((n) => n.role === 'reviewer')?.id
  assert.ok(w1 && rev)

  const repeatIssues = [{ file: 'app.js', detail: 'missing boundary check for empty input' }]
  // Round 1: initial issue -> feedback wakes lead (stagnantRounds=0)
  await oU.submitHandoff(wsId, { nodeId: w1, status: 'done', summary: 'r1' })
  const r1 = await oU.submitHandoff(wsId, { nodeId: rev, status: 'done', verdict: 'request_changes', summary: 'fix boundary', issues: repeatIssues })
  assert.equal(r1.triggered[0].status, 'woke')
  assert.equal(runU.status, 'deciding')

  // Round 2: lead re-proposes rework -> same issue #1 repeat -> stagnantRounds=1, still wakes
  await oU.proposePlan(wsId, {
    proposedByNodeId: 'lead-u',
    mode: 'replace',
    workers: [{ tempId: 'w1', taskId: 'w1', title: 'W1', role: 'implementer', reuseNodeId: w1, prompt: 'retry 2' }],
    reviewer: { title: 'REV', reuseNodeId: rev, criteria: 'strict' },
  })
  await oU.submitHandoff(wsId, { nodeId: w1, status: 'done', summary: 'r2' })
  const r2 = await oU.submitHandoff(wsId, { nodeId: rev, status: 'done', verdict: 'request_changes', summary: 'still broken', issues: repeatIssues })
  assert.equal(r2.triggered[0].status, 'woke')
  assert.equal(runU.stagnantRounds, 1)

  // Round 3: lead re-proposes rework -> same issue #2 repeat -> stagnantRounds=2 -> auto-pause circuit breaker!
  await oU.proposePlan(wsId, {
    proposedByNodeId: 'lead-u',
    mode: 'replace',
    workers: [{ tempId: 'w1', taskId: 'w1', title: 'W1', role: 'implementer', reuseNodeId: w1, prompt: 'retry 3' }],
    reviewer: { title: 'REV', reuseNodeId: rev, criteria: 'strict' },
  })
  await oU.submitHandoff(wsId, { nodeId: w1, status: 'done', summary: 'r3' })
  const r3 = await oU.submitHandoff(wsId, { nodeId: rev, status: 'done', verdict: 'request_changes', summary: 'no progress', issues: repeatIssues })
  assert.equal(r3.triggered[0].status, 'circuit_breaker_paused', 'T7: unlimited mode must pause after consecutive stagnant review rounds')
  assert.equal(runU.status, 'paused')

  // Resuming a circuit-breaker paused run must replay the halted reviewer feedback to lead automatically.
  oU.controlRun(wsId, 'resume', { runId: runU.id })
  const resumed = await oU.resumePendingFlow(wsId, { runId: runU.id })
  assert.equal(resumed.triggered[0]?.status, 'woke', 'resumePendingFlow must wake lead with halted reviewer feedback')
  assert.equal(runU.status, 'deciding')

  // Topology change monitor: user structural edits are injected into Lead's dynamic context,
  // then cleared once Lead acts (proposePlan / rebalanceWorkers / finishRun).
  stU.updateNodeMeta(wsId, w1, { role: 'tester' })
  stU.connectEdge(wsId, { from: sessionNodeId('lead-u'), to: rev, mode: 'brief', kind: 'context', actor: 'user' })
  const { buildDynamicOrchestrationContext } = await import('../lib/workspace-graph/tools.mjs')
  const topoDyn = buildDynamicOrchestrationContext({ store: stU, sid: 'lead-u', workspacePath: '', cfgNow: {} })
  assert.match(topoDyn, /\[画布拓扑变更监测\]/)
  assert.match(topoDyn, /role_changed/)
  assert.match(topoDyn, /edge_connected/)

  oU.finishRun(wsId, { leadNodeId: 'lead-u', summary: '全部验收通过，项目完成' })
  assert.equal(runU.status, 'completed')
  assert.equal(runU.finalSummary, '全部验收通过，项目完成')
  assert.equal(stU.getPendingTopologyEvents(wsId, runU.lastSeenTopologySeq).length, 0, 'finishRun must acknowledge topology cursor')
}

// ── New 5 Features: Review summary, set-max-rounds/extraNote, rebuildNode, templates, usage telemetry ──
{
  const wsId = 'ws-five'
  let fSeq = 0
  const fDelivered = []
  const fCtx = {
    workspaceRegistry: {
      list: () => [{ id: wsId, path: '/tmp', title: 'FiveFeat', sessionIds: ['lead-f'] }],
      get: (id) => ({ id, path: '/tmp', title: 'FiveFeat', sessionIds: ['lead-f'] }),
      archivedSessionIds: [],
      pinnedSessionIds: [],
    },
    sessionQuery: {
      listSessions: async () => [{ header: { id: 'lead-f', cwd: '/tmp', title: '主决策', updatedAt: 10 }, live: true, persisted: true }],
      readSurface: async (sid) => ({ session: { id: sid }, events: [] }),
    },
    sessionController: {
      create: async () => ({ sessionId: `sf-${++fSeq}` }),
      selectModel: async () => {},
      resolveAgent: async (sessionId) => ({
        agent: {
          status: 'idle',
          inject: async (m) => { fDelivered.push({ sessionId, text: m.content[0].text }) },
          followup: async (m) => { fDelivered.push({ sessionId, text: m.content[0].text }) },
          steer: async () => {},
        },
      }),
    },
  }
  const stF = new WorkspaceGraphStore({ dir: null })
  stF.syncLocalSessions(wsId, { title: 'FiveFeat', path: '/tmp' }, [
    { sessionId: 'lead-f', title: '主决策', provider: 'dsh', updatedAt: 10 },
  ])
  const catF = new WorkspaceCatalog({ ctx: fCtx })
  const brF = new WorkspaceGraphBridge({ ctx: fCtx, catalog: catF, store: stF })
  const oF = new WorkspaceOrchestrator({
    store: stF,
    catalog: catF,
    bridge: brF,
    liveCfg: () => ({ defaultAutomationMode: 'full_auto', autoGeneratePlaybook: false }),
  })
  const runF = oF.startRun(wsId, { leadNodeId: 'lead-f', goal: '测试五项新功能', automationMode: 'full_auto', maxRounds: 1 })
  await oF.proposePlan(wsId, {
    proposedByNodeId: 'lead-f',
    workers: [{ tempId: 'E', taskId: 'E', title: '内核 E', role: 'implementer', prompt: 'build E' }],
    reviewer: { title: '审查 R', criteria: 'check' },
  })
  const gF = stF.getOrCreate(wsId)
  const eId = Object.values(gF.nodes).find((n) => n.currentTaskId === 'E').id
  const rId = Object.values(gF.nodes).find((n) => n.role === 'reviewer').id
  const origPos = { x: gF.nodes[eId].x, y: gF.nodes[eId].y }

  // 1) Review summary + circuit breaker pause + resume with maxRounds=0 & extraNote
  await oF.submitHandoff(wsId, { nodeId: eId, status: 'done', summary: 'E done' })
  await oF.submitHandoff(wsId, {
    nodeId: rId,
    status: 'done',
    verdict: 'request_changes',
    summary: '发现 1 个阻断和 1 个警告',
    issues: [
      { targetNodeId: eId, severity: 'blocker', detail: '缺少开引号' },
      { targetNodeId: eId, severity: 'warn', detail: '文档措辞可优化' },
    ],
  })
  assert.equal(runF.status, 'paused')
  const revSummary = summarizeRunReviews(gF, runF)
  assert.equal(revSummary.blockerCount, 1)
  assert.equal(revSummary.warnCount, 1)
  assert.equal(revSummary.issues[0].targetNodeId, eId)

  // Resume switching to unlimited rounds (0) with user extraNote
  fDelivered.length = 0
  oF.controlRun(wsId, 'resume', { runId: runF.id, maxRounds: 0, extraNote: '只修阻断项，忽略文档警告' })
  assert.equal(runF.maxRounds, 0)
  await oF.resumePendingFlow(wsId, { runId: runF.id })
  const leadMsg = fDelivered.find((m) => m.sessionId === 'lead-f')
  assert.ok(leadMsg && /只修阻断项，忽略文档警告/.test(leadMsg.text), 'resume extraNote must be injected into lead feedback')
  assert.equal(runF.pendingResumeNote, null, 'pendingResumeNote must be consumed once delivered')

  // Live set-max-rounds while active
  oF.controlRun(wsId, 'set-max-rounds', { runId: runF.id, maxRounds: 8 })
  assert.equal(runF.maxRounds, 8)

  // 2) In-place rebuildNode preserves position, taskId, incoming & outgoing edges and updates runTracker
  const rb = await oF.rebuildNode(wsId, { nodeId: eId, model: 'deepseek-v4-pro', archiveOld: false, startNow: false })
  assert.ok(rb.newNodeId && rb.newNodeId !== eId)
  assert.equal(gF.nodes[eId], undefined, 'old node must be removed after rebuild')
  const rebuilt = gF.nodes[rb.newNodeId]
  assert.equal(rebuilt.x, origPos.x)
  assert.equal(rebuilt.y, origPos.y)
  assert.equal(rebuilt.currentTaskId, 'E')
  assert.ok(gF.edges[`${sessionNodeId('lead-f')}->${rb.newNodeId}`], 'incoming edge from lead must be preserved')
  assert.ok(gF.edges[`${rb.newNodeId}->${rId}`], 'outgoing edge to reviewer must be preserved')
  assert.ok(runF.roundTracker.expectedWorkerIds.includes(rb.newNodeId), 'runTracker must point to rebuilt node')

  // 3) Ignore-warn custom summary finish
  oF.controlRun(wsId, 'finish', { runId: runF.id, summary: '忽略次要警告并直接结案' })
  assert.equal(runF.status, 'completed')
  assert.equal(runF.finalSummary, '忽略次要警告并直接结案')

  // 4) Topology Template extract, persist, list, apply & delete
  const extracted = extractTemplateFromGraph(gF, { name: '科学计算器模板', description: '决策+内核+审查', runId: runF.id, onlyActiveGroup: true })
  assert.equal(extracted.nodes.length, 3)
  assert.ok(extracted.edges.length >= 2)
  const tplStore = new WorkspaceTemplateStore({ filePath: null })
  const savedTpl = tplStore.save(extracted)
  assert.equal(tplStore.list().length, 1)
  const appliedTpl = await oF.applyTemplate(wsId, savedTpl, { goal: '新项目目标', startClosedLoop: true })
  assert.equal(appliedTpl.createdNodeIds.length, 3)
  assert.ok(appliedTpl.leadNodeId && appliedTpl.run)
  assert.equal(tplStore.delete(savedTpl.id), true)
  assert.equal(tplStore.list().length, 0)

  // 5) Real token usage & cache hit rate telemetry aggregation
  const tel = summarizeUsageFromEvents([
    { type: 'turn/start', ts: 1000 },
    { type: 'assistant/message', ts: 3500, data: { message: { usage: { input: 200, output: 100, cacheRead: 800, totalTokens: 1100 } } } },
    { type: 'turn/end', ts: 4000 },
    { type: 'turn/start', ts: 5000 },
    { type: 'assistant/message', ts: 6500, data: { usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 900 } } },
    { type: 'turn/end', ts: 7000 },
  ])
  assert.equal(tel.turnCount, 2)
  assert.equal(tel.durationMs, 5000)
  assert.equal(tel.inputTokens, 300)
  assert.equal(tel.outputTokens, 150)
  assert.equal(tel.cacheReadTokens, 1700)
  assert.equal(tel.totalTokens, 2150)
  assert.equal(tel.cacheHitRate, 85)
}

// ── T8: Provider-aware concise handoff instruction ──
{
  const dshMsg = buildHandoffInstruction({ taskId: 'core', playbookPath: '/p/core.md', handoffFilePath: '/p/core.json', provider: 'dsh' })
  assert.match(dshMsg, /ws_submit_handoff/)
  assert.doesNotMatch(dshMsg, /```ws-handoff/, 'T8: native DSH prompt must omit fenced fallback noise')
  assert.doesNotMatch(dshMsg, /写入文件/, 'T8: native DSH prompt must omit external file fallback noise')

  const codexMsg = buildHandoffInstruction({ taskId: 'core', playbookPath: '/p/core.md', handoffFilePath: '/p/core.json', provider: 'codex-native' })
  assert.match(codexMsg, /ws_submit_handoff/)
  assert.match(codexMsg, /写入文件/)
  assert.match(codexMsg, /```ws-handoff/)
}

console.log('orchestrator: all checks passed')
