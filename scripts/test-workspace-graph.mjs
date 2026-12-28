// Unit tests for Workspace Graph v2 (P0–P3):
//   - Schema v2 store: syncLocalSessions, cross-project addExternalSession,
//     dashed `brief` <-> solid `full` edge toggle, cycle prevention, autoLayout, groups
//   - Context compiler: brief vs full, guardrail note, RECORD_HEADER, djb2 staleness,
//     transitive reduction (`selectionSinks`), native UserMessage shape
//   - Turn parsing with exact `endSeq` boundaries
//   - Bridge orchestration: createOrchestratedSessions (incl. fan-out), syncEdge (inject/wake),
//     forkFromTurn, composeFromTurns

import assert from 'node:assert/strict'
import { WorkspaceGraphStore, wouldCreateEdgeCycle, sessionNodeId } from '../lib/workspace-graph/store.mjs'
import {
  compileBriefContext,
  compileFullContext,
  computeEdgeSyncState,
  createNativeUserMessage,
  hashContext,
  selectionSinks,
} from '../lib/workspace-graph/context-compiler.mjs'
import { parseTurnsFromEvents, WorkspaceCatalog } from '../lib/workspace-graph/catalog.mjs'
import { WorkspaceGraphBridge, normalizePermissionPreset, resolveEffectivePermissionPreset } from '../lib/workspace-graph/bridge.mjs'

// 1. Turn parsing with exact endSeq
const sampleEvents = [
  { seq: 0, type: 'turn/start', data: { turn: 1 } },
  { seq: 1, type: 'user/message', data: { content: [{ type: 'text', text: '设计用户登录' }], source: { kind: 'user' } } },
  { seq: 2, type: 'tool/call', data: { name: 'read_file' } },
  { seq: 3, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '建议使用 JWT + Refresh Token。' }] } } },
  { seq: 4, type: 'turn/end', data: { turn: 1, reason: 'completed' } },
  { seq: 5, type: 'turn/start', data: { turn: 2 } },
  { seq: 6, type: 'user/message', data: { content: [{ type: 'text', text: '补一下登出逻辑' }], source: { kind: 'user' } } },
  { seq: 7, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '已加入 token 黑名单清理。' }] } } },
  { seq: 8, type: 'turn/end', data: { turn: 2, reason: 'completed' } },
]
const turns = parseTurnsFromEvents(sampleEvents)
assert.equal(turns.length, 2)
assert.equal(turns[0].endSeq, 4)
assert.equal(turns[1].endSeq, 8)
assert.equal(turns[0].toolCount, 1)

// 2. Context compiler: brief vs full + guardrail + RECORD_HEADER + hash
const brief = compileBriefContext({
  events: sampleEvents,
  meta: { sessionId: 's1', title: '鉴权设计', workspaceTitle: 'App' },
})
assert.equal(brief.mode, 'brief')
assert.match(brief.text, /<referenced-session-context mode="brief"/)
assert.match(brief.text, /请勿主动执行/)
assert.match(brief.text, /ws_read_session/)
assert.equal(brief.hash, hashContext(brief.text))

const full = compileFullContext({
  events: sampleEvents,
  meta: { sessionId: 's1', title: '鉴权设计', workspaceTitle: 'App' },
  sourceTurns: [1],
})
assert.equal(full.mode, 'full')
assert.match(full.text, /turns="1"/)
assert.match(full.text, /源会话历史工具执行记录/)
assert.doesNotMatch(full.text, /补一下登出逻辑/)

// 3. Native UserMessage shape (never bare string, format v4 forbids `source.kind === 'plugin'`)
const msg = createNativeUserMessage('hello', { form: 'context', summary: 's1' })
assert.equal(msg.role, 'user')
assert.equal(msg.content[0].type, 'text')
assert.equal(msg.source.kind, 'agent-message')
assert.equal(msg.source.plugin, undefined)
assert.equal(msg.source.form, 'context')
assert.equal(createNativeUserMessage('legacy', { sourceKind: 'plugin', form: 'delegate' }).source.kind, 'agent-message')

// 4. Transitive reduction
const sinks = selectionSinks(['A', 'B', 'C'], [
  { from: 'A', to: 'B' },
  { from: 'B', to: 'C' },
])
assert.deepEqual(sinks, ['C'])

// 5. Store: sync, external session, dashed->solid toggle, cycle guard, groups, autoLayout
const store = new WorkspaceGraphStore({ dir: null })
store.syncLocalSessions('ws-a', { title: 'Project A', path: '/a' }, [
  { sessionId: 's1', title: '会话一', provider: 'dsh', updatedAt: 1000 },
  { sessionId: 's2', title: '会话二', provider: 'codex-native', model: 'gpt-6.3-astra', updatedAt: 2000 },
])
const ext = store.addExternalSession('ws-a', {
  sourceWorkspaceId: 'ws-b',
  sourceWorkspaceTitle: 'Project B',
  sessionId: 's9',
  title: '跨项目会话',
})
assert.equal(ext.kind, 'external-session')

const edge = store.connectEdge('ws-a', { from: sessionNodeId('s1'), to: sessionNodeId('s2') })
assert.equal(edge.mode, 'brief', 'default edge must be dashed brief')
const toggled = store.toggleEdgeMode('ws-a', sessionNodeId('s1'), sessionNodeId('s2'))
assert.equal(toggled.mode, 'full')
assert.equal(store.edgeModeBetween('s1', 's2'), 'full')
assert.equal(wouldCreateEdgeCycle(store.getOrCreate('ws-a').edges, 'sess:s2', 'sess:s1'), true)

// Staleness
assert.equal(computeEdgeSyncState(toggled, 5000), 'unsynced')
store.recordEdgeSync('ws-a', 'sess:s1', 'sess:s2', { sourceUpdatedAt: 2000, hash: full.hash, bytes: full.bytes })
assert.equal(computeEdgeSyncState(store.getOrCreate('ws-a').edges[toggled.id], 2000), 'synced')
assert.equal(computeEdgeSyncState(store.getOrCreate('ws-a').edges[toggled.id], 5000), 'stale')

// Groups & autoLayout
const grp = store.upsertGroup('ws-a', { title: '对比组' })
store.updateNodeMeta('ws-a', 'sess:s1', { groupId: grp.id })
store.autoLayout('ws-a', 'dag-lr')
assert.ok(store.getOrCreate('ws-a').nodes['sess:s2'].x > store.getOrCreate('ws-a').nodes['sess:s1'].x)

// 6. Bridge: createOrchestratedSessions (fan-out), syncEdge, forkFromTurn, composeFromTurns
const delivered = []
const createdSessions = []
let seqCounter = 100
const mockCtx = {
  workspaceRegistry: {
    list: () => [
      { id: 'ws-a', path: '/a', title: 'Project A', sessionIds: ['s1', 's2'] },
      { id: 'ws-b', path: '/b', title: 'Project B', sessionIds: ['s9'] },
    ],
    get: (id) => ({ id, path: id === 'ws-a' ? '/a' : '/b', title: id === 'ws-a' ? 'Project A' : 'Project B', sessionIds: [] }),
    archivedSessionIds: [],
    pinnedSessionIds: [],
  },
  sessionQuery: {
    listSessions: async () => [
      { header: { id: 's1', cwd: '/a', title: '会话一', updatedAt: 1000 }, live: true, persisted: true },
      { header: { id: 's2', cwd: '/a', title: '会话二', updatedAt: 2000 }, live: false, persisted: true },
      { header: { id: 's9', cwd: '/b', title: '跨项目会话', updatedAt: 3000 }, live: false, persisted: true },
    ],
    readSurface: async () => ({ session: { id: 's1' }, events: sampleEvents }),
  },
  sessionController: {
    create: async ({ workspaceId }) => {
      const id = `new-${++seqCounter}`
      createdSessions.push({ id, workspaceId })
      return { sessionId: id }
    },
    selectModel: async () => {},
    fork: async ({ sessionId, atSeq }) => ({ sessionId: `fork-${sessionId}-${atSeq}` }),
    resolveAgent: async (sessionId) => ({
      status: 'idle',
      inject: async (m) => { delivered.push({ kind: 'inject', sessionId, m }) },
      followup: async (m) => { delivered.push({ kind: 'followup', sessionId, m }) },
      steer: async (m) => { delivered.push({ kind: 'steer', sessionId, m }) },
    }),
  },
}

const catalog = new WorkspaceCatalog({ ctx: mockCtx })
const bridge = new WorkspaceGraphBridge({ ctx: mockCtx, catalog, store })

const syncRes = await bridge.syncEdge('ws-a', 'sess:s1', 'sess:s2', { wake: false })
assert.equal(syncRes.delivered, 'inject')
assert.equal(delivered.at(-1).m.role, 'user')

const fanOutRes = await bridge.createOrchestratedSessions({
  workspaceId: 'ws-a',
  targetWorkspaceId: 'ws-b',
  title: '跨项目对比',
  prompt: '实现方案对比',
  upstreamEdges: [{ from: 'sess:s1', mode: 'brief' }],
  fanOutRoutes: [
    { provider: 'dsh', model: 'deepseek-chat', label: 'DSH' },
    { provider: 'codex-native', model: 'gpt-6.3-astra', label: 'Codex' },
  ],
  isolation: 'worktree',
})
assert.equal(fanOutRes.sessions.length, 2)
assert.ok(fanOutRes.groupId)
assert.equal(fanOutRes.sessions[0].workspaceId, 'ws-b')
assert.equal(fanOutRes.sessions[0].isolation, 'shared', 'gracefully falls back when worktrees service absent')

const forkRes = await bridge.forkFromTurn({
  workspaceId: 'ws-a',
  sessionId: 's1',
  atSeq: 4,
  title: '从第1轮分叉',
  initialPrompt: '改用 Session Cookie',
})
assert.equal(forkRes.sessionId, 'fork-s1-4')

const composeRes = await bridge.composeFromTurns({
  workspaceId: 'ws-a',
  prompt: '综合以上两轮结论',
  selections: [
    { sessionId: 's1', workspaceId: 'ws-a', turns: [1], mode: 'full' },
    { sessionId: 's9', workspaceId: 'ws-b', turns: [2], mode: 'full' },
  ],
})
assert.equal(composeRes.sessions.length, 1)

// 7. Verify DSH 0.3.0-rc.4 SessionTitleObservationResult[] parsing
const titleCatalog = new WorkspaceCatalog({
  ctx: {
    sessionQuery: {
      readTitleSnapshots: async () => [
        { status: 'fulfilled', sessionId: 's1', value: { session: { id: 's1' }, title: { title: '真实标题一' } } },
        { status: 'rejected', sessionId: 's2', reason: new Error('nope') },
      ],
    },
  },
})
const titleMap = await titleCatalog.readTitles(['s1', 's2'])
assert.equal(titleMap.get('s1'), '真实标题一')
assert.equal(titleMap.has('s2'), false)

// 8. Verify `{ agent }` wrapper from DSH 0.3.0-rc.4 `sessionController.resolveAgent`
let wrappedInjected = false
const wrappedBridge = new WorkspaceGraphBridge({
  ctx: {
    sessionController: {
      resolveAgent: async () => ({
        agent: {
          status: 'idle',
          inject: async () => { wrappedInjected = true },
        },
      }),
    },
  },
  catalog,
  store,
})
const wrappedRes = await wrappedBridge.deliverMessage('s2', 'test', { mode: 'inject' })
assert.equal(wrappedRes.delivered, 'inject')
assert.equal(wrappedInjected, true)

// 9. Verify `<system-reminder>` is stripped and source speaker labels are unambiguous
const noisyEvents = [
  { seq: 0, type: 'turn/start', data: { turn: 1 } },
  { seq: 1, type: 'user/message', data: { content: [{ type: 'text', text: '<system-reminder>skills catalog ponytail</system-reminder>' }], source: { kind: 'user' } } },
  { seq: 2, type: 'user/message', data: { content: [{ type: 'text', text: '跨项目测试专用，只回复我“111”' }], source: { kind: 'user' } } },
  { seq: 3, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '111' }] } } },
  { seq: 4, type: 'turn/end', data: { turn: 1, reason: 'completed' } },
]
const cleanFull = compileFullContext({ events: noisyEvents, meta: { sessionId: 's9', title: '跨项目测试专用', workspaceTitle: '跨项目测试' } })
assert.doesNotMatch(cleanFull.text, /ponytail/)
assert.match(cleanFull.text, /\[源会话用户\]/)
assert.match(cleanFull.text, /\[源会话助手\]/)
assert.match(cleanFull.text, /单向/)

// Mode mismatch must mark edge stale
assert.equal(computeEdgeSyncState({ lastSyncedAt: 1000, lastSyncedSourceUpdatedAt: 1000, lastSyncedMode: 'brief', mode: 'full' }, 1000), 'stale')

// ── 7. Remove external node from current canvas only (never touches source workspace) ──
{
  const isolatedStore = new WorkspaceGraphStore({ dir: null })
  isolatedStore.syncLocalSessions('ws-a', { title: 'Project A', path: '/a' }, [
    { sessionId: 'sess-a1', title: 'A1', provider: 'dsh', updatedAt: 1000 },
  ])
  isolatedStore.syncLocalSessions('ws-b', { title: 'Project B', path: '/b' }, [
    { sessionId: 'sess-b1', title: 'B1', provider: 'dsh', updatedAt: 2000 },
    { sessionId: 'sess-b2', title: 'B2', provider: 'dsh', updatedAt: 2100 },
  ])
  isolatedStore.connectEdge('ws-b', { from: sessionNodeId('sess-b1'), to: sessionNodeId('sess-b2'), mode: 'full' })
  // Mount B1 onto Project A's canvas and connect B1 -> A1
  const extNode = isolatedStore.addExternalSession('ws-a', {
    sourceWorkspaceId: 'ws-b',
    sourceWorkspaceTitle: 'Project B',
    sessionId: 'sess-b1',
    title: 'B1',
  })
  isolatedStore.connectEdge('ws-a', { from: extNode.id, to: sessionNodeId('sess-a1'), mode: 'brief' })
  assert.equal(Object.keys(isolatedStore.getOrCreate('ws-a').edges).length, 1)

  // Local node must NOT be removable via removeExternalNode
  assert.throws(
    () => isolatedStore.removeExternalNode('ws-a', sessionNodeId('sess-a1')),
    /only cross-project external nodes/,
  )

  // Removing B1 from Project A removes B1 and its edge on Project A only
  const removed = isolatedStore.removeExternalNode('ws-a', extNode.id)
  assert.equal(removed.removedNodeId, extNode.id)
  assert.equal(removed.removedEdges, 1)
  assert.equal(isolatedStore.getOrCreate('ws-a').nodes[extNode.id], undefined)
  assert.equal(Object.keys(isolatedStore.getOrCreate('ws-a').edges).length, 0)

  // Project B's original node and edges remain completely untouched
  assert.ok(isolatedStore.getOrCreate('ws-b').nodes[sessionNodeId('sess-b1')])
  assert.equal(Object.keys(isolatedStore.getOrCreate('ws-b').edges).length, 1)

  // Can be re-imported cleanly later
  const readded = isolatedStore.addExternalSession('ws-a', {
    sourceWorkspaceId: 'ws-b',
    sourceWorkspaceTitle: 'Project B',
    sessionId: 'sess-b1',
    title: 'B1',
  })
  assert.equal(readded.id, extNode.id)
  assert.equal(readded.kind, 'external-session')
}

// ── 8. Collision-free slot placement + sessionController.rename sync ──
{
  const slotStore = new WorkspaceGraphStore({ dir: null })
  slotStore.syncLocalSessions('ws-slot', { title: 'Slot Test', path: '/s' }, [
    { sessionId: 's1', title: 'S1', provider: 'dsh', updatedAt: 1000 },
    { sessionId: 's2', title: 'S2', provider: 'dsh', updatedAt: 1001 },
    { sessionId: 's3', title: 'S3', provider: 'dsh', updatedAt: 1002 },
  ])
  // Move S1 right onto slot #3's default grid coordinate (x=48, y=224) and verify new slot avoids it
  slotStore.moveNode('ws-slot', sessionNodeId('s1'), { x: 48, y: 224 })
  const graph = slotStore.getOrCreate('ws-slot')
  const picked = slotStore.nextFreeSlot(graph)
  for (const existing of Object.values(graph.nodes)) {
    const overlaps = Math.abs(existing.x - picked.x) < 276 && Math.abs(existing.y - picked.y) < 156
    assert.equal(overlaps, false, `new slot (${picked.x},${picked.y}) must not overlap ${existing.id} (${existing.x},${existing.y})`)
  }

  // Verify renameSessionSafe invokes sessionController.rename on creation
  const renamed = []
  const mockCtx = {
    workspaceRegistry: { list: () => [{ id: 'ws-slot', title: 'Slot Test', path: '/s' }] },
    sessionQuery: { list: () => [], readSurface: async () => null, readSession: async () => ({ events: [] }) },
    sessionController: {
      create: async () => ({ sessionId: 'new-sess-99' }),
      rename: async (req) => { renamed.push(req) },
      selectModel: async () => {},
      resolveAgent: async () => ({ agent: { status: 'idle', inject: async () => {}, followup: async () => {} } }),
    },
  }
  const cat = new WorkspaceCatalog({ ctx: mockCtx })
  const br = new WorkspaceGraphBridge({ ctx: mockCtx, catalog: cat, store: slotStore })
  let hookCalled = false
  await br.createOrchestratedSessions({
    workspaceId: 'ws-slot',
    title: '测试不未命名',
    prompt: '',
    role: 'decision',
    onNodeCreated: ({ node }) => { hookCalled = Boolean(node?.id) },
  })
  assert.equal(hookCalled, true, 'onNodeCreated hook must fire when creating a session')
  assert.equal(renamed.length, 1)
  assert.deepEqual(renamed[0], { sessionId: 'new-sess-99', title: '测试不未命名' })
}

// ── 9. autoLayout keeps grouped closed-loop cluster strictly disjoint from ungrouped nodes ──
{
  const layoutStore = new WorkspaceGraphStore({ dir: null })
  layoutStore.syncLocalSessions('ws-lay', { title: 'Layout', path: '/l' }, [
    { sessionId: 'u1', title: '普通1', provider: 'dsh', updatedAt: 100 },
    { sessionId: 'u2', title: '普通2', provider: 'dsh', updatedAt: 200 },
    { sessionId: 'u3', title: '普通3', provider: 'dsh', updatedAt: 300 },
    { sessionId: 'lead', title: '主决策', provider: 'dsh', updatedAt: 400 },
    { sessionId: 'w1', title: '执行1', provider: 'dsh', updatedAt: 500 },
    { sessionId: 'w2', title: '执行2', provider: 'dsh', updatedAt: 600 },
    { sessionId: 'rev', title: '审查', provider: 'dsh', updatedAt: 700 },
  ])
  const grp = layoutStore.upsertGroup('ws-lay', { title: '测试回路 · 第1轮' })
  const g = layoutStore.getOrCreate('ws-lay')
  for (const [sid, role] of [['lead', 'decision'], ['w1', 'implementer'], ['w2', 'tester'], ['rev', 'reviewer']]) {
    g.nodes[sessionNodeId(sid)].groupId = grp.id
    g.nodes[sessionNodeId(sid)].role = role
  }
  layoutStore.connectEdge('ws-lay', { from: sessionNodeId('lead'), to: sessionNodeId('w1'), kind: 'delegate' })
  layoutStore.connectEdge('ws-lay', { from: sessionNodeId('lead'), to: sessionNodeId('w2'), kind: 'delegate' })
  layoutStore.connectEdge('ws-lay', { from: sessionNodeId('w1'), to: sessionNodeId('rev'), kind: 'delegate' })
  layoutStore.connectEdge('ws-lay', { from: sessionNodeId('w2'), to: sessionNodeId('rev'), kind: 'delegate' })
  layoutStore.connectEdge('ws-lay', { from: sessionNodeId('rev'), to: sessionNodeId('lead'), kind: 'feedback' })

  layoutStore.autoLayout('ws-lay', 'dag-lr')
  const groupNodes = ['lead', 'w1', 'w2', 'rev'].map((s) => g.nodes[sessionNodeId(s)])
  const freeNodes = ['u1', 'u2', 'u3'].map((s) => g.nodes[sessionNodeId(s)])
  const grpMaxY = Math.max(...groupNodes.map((n) => n.y))
  const freeMinY = Math.min(...freeNodes.map((n) => n.y))
  assert.ok(freeMinY > grpMaxY + 120, 'ungrouped nodes must sit completely outside the group bounding box')
  assert.ok(g.nodes[sessionNodeId('lead')].x < g.nodes[sessionNodeId('w1')].x, 'lead stays left of workers')
  assert.ok(g.nodes[sessionNodeId('w1')].x < g.nodes[sessionNodeId('rev')].x, 'workers stay left of reviewer')
}

// ── 10. Bridge selectNodeModel switches real session model & persists route ──
{
  const selCalls = []
  const st = new WorkspaceGraphStore({ dir: null })
  st.syncLocalSessions('ws-sel', { title: 'Sel', path: '/sel' }, [
    { sessionId: 's-sel-1', title: 'Node1', provider: 'dsh', updatedAt: 100 },
  ])
  const mockCtx = {
    workspaceRegistry: { list: () => [{ id: 'ws-sel', title: 'Sel', path: '/sel' }] },
    sessionQuery: { list: () => [], readSurface: async () => null },
    sessionController: {
      selectModel: async (req) => { selCalls.push(req); return { selected: { provider: req.provider || 'dsh', model: req.model || 'default-m' } } },
    },
  }
  const cat = new WorkspaceCatalog({ ctx: mockCtx })
  const br = new WorkspaceGraphBridge({ ctx: mockCtx, catalog: cat, store: st, defaultModelFor: async () => 'gpt-6-luna' })
  const res = await br.selectNodeModel('ws-sel', { nodeId: sessionNodeId('s-sel-1'), provider: 'codex-native', model: null })
  assert.equal(res.provider, 'codex-native')
  assert.equal(res.model, 'gpt-6-luna')
  assert.equal(selCalls.length, 1)
  assert.equal(st.getOrCreate('ws-sel').nodes[sessionNodeId('s-sel-1')].route.model, 'gpt-6-luna')
}

// ── 11. Permission presets follow DSH default by default and sync on explicit change ──
{
  assert.equal(normalizePermissionPreset('read-only'), 'read-only')
  assert.equal(normalizePermissionPreset('auto'), null)
  assert.equal(normalizePermissionPreset('invalid'), null)
  assert.equal(resolveEffectivePermissionPreset(null, 'reviewer'), null)
  assert.equal(resolveEffectivePermissionPreset(null, 'researcher'), null)
  assert.equal(resolveEffectivePermissionPreset(null, 'implementer'), null)
  assert.equal(resolveEffectivePermissionPreset('workspace-write', 'reviewer'), 'workspace-write')

  const presetCalls = []
  const st = new WorkspaceGraphStore({ dir: null })
  st.syncLocalSessions('ws-perm', { title: 'Perm', path: '/perm' }, [
    { sessionId: 's-perm-1', title: 'Worker', provider: 'dsh', updatedAt: 100 },
  ])
  const nid = sessionNodeId('s-perm-1')
  const mockCtx = {
    workspaceRegistry: { list: () => [{ id: 'ws-perm', title: 'Perm', path: '/perm' }] },
    sessionQuery: { list: () => [], readSurface: async () => null },
    permissionPresets: {
      catalog: async () => ({ defaultPreset: 'danger-full-access' }),
      setPreset: async (req) => { presetCalls.push([req?.sessionId, req?.preset]) },
    },
  }
  const cat = new WorkspaceCatalog({ ctx: mockCtx })
  const br = new WorkspaceGraphBridge({ ctx: mockCtx, catalog: cat, store: st })

  // Switching role without explicit permissionPreset stays on DSH default (no forced read-only).
  st.updateNodeMeta('ws-perm', nid, { role: 'reviewer' })
  const r0 = await br.syncNodePermission('ws-perm', nid, { prevPermissionPreset: null })
  assert.equal(r0.applied, false)
  assert.equal(r0.method, 'unchanged')

  // Explicitly switching permissionPreset to read-only applies it immediately.
  st.updateNodeMeta('ws-perm', nid, { permissionPreset: 'read-only' })
  const r1 = await br.syncNodePermission('ws-perm', nid, { prevPermissionPreset: null })
  assert.equal(r1.applied, true)
  assert.equal(r1.preset, 'read-only')
  assert.equal(st.getOrCreate('ws-perm').nodes[nid].readOnlySandbox, true)

  // Explicitly switching to workspace-write applies it immediately.
  st.updateNodeMeta('ws-perm', nid, { permissionPreset: 'workspace-write' })
  const r2 = await br.syncNodePermission('ws-perm', nid, { prevPermissionPreset: 'read-only' })
  assert.equal(r2.applied, true)
  assert.equal(r2.preset, 'workspace-write')
  assert.equal(st.getOrCreate('ws-perm').nodes[nid].readOnlySandbox, false)

  // Resetting back to null (follow DSH default) restores host defaultPreset.
  st.updateNodeMeta('ws-perm', nid, { permissionPreset: null })
  const r3 = await br.syncNodePermission('ws-perm', nid, { prevPermissionPreset: 'workspace-write' })
  assert.equal(r3.applied, true)
  assert.equal(r3.preset, 'danger-full-access')
  assert.equal(st.getOrCreate('ws-perm').nodes[nid].effectivePermission, null)

  // Planned node stores & updates permissionPreset.
  const draft = st.upsertPlannedNode('ws-perm', { planId: 'p1', tempId: 'T1', title: 'D1', role: 'implementer', permissionPreset: 'workspace-write' })
  assert.equal(draft.permissionPreset, 'workspace-write')
  st.updatePlannedNode('ws-perm', draft.id, { permissionPreset: 'read-only' })
  assert.equal(st.getOrCreate('ws-perm').nodes[draft.id].permissionPreset, 'read-only')
  st.updatePlannedNode('ws-perm', draft.id, { permissionPreset: 'auto' })
  assert.equal(st.getOrCreate('ws-perm').nodes[draft.id].permissionPreset, null)

  assert.deepEqual(presetCalls, [
    ['s-perm-1', 'read-only'],
    ['s-perm-1', 'workspace-write'],
    ['s-perm-1', 'danger-full-access'],
  ])
}

// ── 12. pruneEmptyGroups cleans up empty frames after removeNode / removePlannedNode / clearPlannedNodes ──
{
  const st = new WorkspaceGraphStore({ dir: null })
  st.syncLocalSessions('ws-prune', { title: 'Prune', path: '/prune' }, [
    { sessionId: 's-p-1', title: 'OnlyNode', provider: 'dsh', updatedAt: 100 },
  ])
  const g = st.getOrCreate('ws-prune')
  const grpA = st.upsertGroup('ws-prune', { title: 'GroupA', color: '#3b82f6' })
  const grpB = st.upsertGroup('ws-prune', { title: 'GroupB', color: '#10b981' })
  const n1 = sessionNodeId('s-p-1')
  g.nodes[n1].groupId = grpA.id

  // Draft inside grpB
  const d1 = st.upsertPlannedNode('ws-prune', { planId: 'pl-1', tempId: 'D1', title: 'Draft1', role: 'implementer', groupId: grpB.id })
  assert.ok(g.groups[grpB.id])
  st.removePlannedNode('ws-prune', d1.id)
  assert.equal(g.groups[grpB.id], undefined, 'removePlannedNode must prune empty group')

  // clearPlannedNodes prunes group of cleared drafts
  const grpC = st.upsertGroup('ws-prune', { title: 'GroupC', color: '#f59e0b' })
  st.upsertPlannedNode('ws-prune', { planId: 'pl-2', tempId: 'D2', title: 'Draft2', role: 'implementer', groupId: grpC.id })
  assert.ok(g.groups[grpC.id])
  st.clearPlannedNodes('ws-prune', 'pl-2')
  assert.equal(g.groups[grpC.id], undefined, 'clearPlannedNodes must prune empty group')

  // removeNode prunes group and clears stale run.groupId pointer, and stops orphan run when lead + all members are gone
  const grpD = st.upsertGroup('ws-prune', { title: 'GroupD', color: '#ef4444' })
  g.runs['run-prune'] = { id: 'run-prune', leadNodeId: n1, status: 'paused', groupId: grpD.id, roundTracker: { expectedWorkerIds: [], reviewerNodeIds: [] } }
  g.activeRunIds = ['run-prune']
  g.activeRunId = 'run-prune'
  g.nodes[n1].groupId = grpD.id
  st.removeNode('ws-prune', n1)
  assert.equal(g.groups[grpD.id], undefined, 'removeNode must prune empty group')
  assert.equal(g.runs['run-prune'].groupId, null, 'removeNode must clear stale run.groupId when pruned')
  assert.equal(g.runs['run-prune'].status, 'stopped', 'removeNode must stop orphan run when lead and all members are gone')
  assert.deepEqual(g.activeRunIds, [], 'orphan run must be unregistered from activeRunIds')
  assert.equal(g.activeRunId, null)
}

console.log('workspace-graph: all checks passed')
