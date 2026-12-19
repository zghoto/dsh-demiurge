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
import { WorkspaceGraphBridge } from '../lib/workspace-graph/bridge.mjs'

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

// 3. Native UserMessage shape (never bare string)
const msg = createNativeUserMessage('hello', { form: 'context', summary: 's1' })
assert.equal(msg.role, 'user')
assert.equal(msg.content[0].type, 'text')
assert.equal(msg.source.kind, 'agent-message')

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

console.log('workspace-graph: all checks passed')
