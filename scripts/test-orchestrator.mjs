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
import { WorkspaceOrchestrator } from '../lib/workspace-graph/orchestrator.mjs'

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

console.log('orchestrator: all checks passed')
