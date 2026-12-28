// Orchestration execution bridge for Workspace Graph v2.
//
// Strictly uses verified DSH `0.3.0-rc.4` host APIs:
//   - `ctx.sessionController.create({ workspaceId, agentPreset? })` for real sidebar sessions
//   - `ctx.sessionController.selectModel({ sessionId, provider, model, reasoningEffort? })`
//   - `ctx.sessionController.resolveAgent(sessionId)` to wake cold sessions
//   - `ctx.sessionController.fork({ sessionId, atSeq })` for exact turn-level forks
//   - `ctx.worktrees.create(agent, request)` (optional, gracefully falls back to `shared`)
//   - `agent.inject / followup / steer` ALWAYS with native `UserMessage` objects

import { classifyFailure } from '../shared/failure-classify.mjs'
import {
  compileEdgeContext,
  createNativeUserMessage,
  hashContext,
  selectionSinks,
} from './context-compiler.mjs'
import { edgeIdOf, sessionIdFromNodeId, sessionNodeId } from './store.mjs'
import { resolveService } from './utils.mjs'

const VALID_PERMISSION_PRESETS = new Set(['read-only', 'workspace-write', 'danger-full-access'])

export function normalizePermissionPreset(raw) {
  const val = typeof raw === 'string' ? raw.trim() : ''
  return VALID_PERMISSION_PRESETS.has(val) ? val : null
}

/**
 * Resolve a node's effective permission preset.
 * By default (when `permissionPreset` is unset / `null`), every node — including
 * auto-created workers and reviewers — inherits DSH's own default permission preset.
 */
export function resolveEffectivePermissionPreset(permissionPreset) {
  return normalizePermissionPreset(permissionPreset)
}

export class WorkspaceGraphBridge {
  /**
   * @param {object} options
   * @param {object} options.ctx
   * @param {import('./catalog.mjs').WorkspaceCatalog} options.catalog
   * @param {import('./store.mjs').WorkspaceGraphStore} options.store
   * @param {() => object} options.liveCfg
   * @param {(entry: object) => void} [options.onLedger]
   */
  constructor({ ctx, catalog, store, liveCfg = () => ({}), defaultModelFor = null, onLedger = () => {} }) {
    this.ctx = ctx
    this.catalog = catalog
    this.store = store
    this.liveCfg = liveCfg
    this.defaultModelFor = typeof defaultModelFor === 'function' ? defaultModelFor : null
    this.onLedger = onLedger
  }

  get sessionController() {
    return resolveService(this.ctx, 'sessionController')
  }

  get workspaceRegistry() {
    return resolveService(this.ctx, 'workspaceRegistry')
  }

  get worktrees() {
    return resolveService(this.ctx, 'worktrees')
  }

  get permissionPresets() {
    return resolveService(this.ctx, 'permissionPresets')
  }

  /**
   * Apply a DSH native permission preset to a live session.
   * Prefers DSH 0.4 `permissionPresets.setPreset({ sessionId, preset })`, falling back
   * to `session.command('/permission <preset>')` when unavailable.
   */
  async applySessionPermission(sessionId, targetPreset, { fallbackToHostDefault = false } = {}) {
    const sid = String(sessionId ?? '').trim()
    if (!sid) return { applied: false, preset: null, method: 'none' }
    let effective = normalizePermissionPreset(targetPreset)
    if (!effective && fallbackToHostDefault) {
      const pp = this.permissionPresets
      if (typeof pp?.catalog === 'function') {
        try {
          const cat = await pp.catalog()
          const def = normalizePermissionPreset(cat?.defaultPreset)
          if (def) effective = def
        } catch { /* keep null */ }
      }
    }
    if (!effective) return { applied: false, preset: null, method: 'inherit' }
    const pp = this.permissionPresets
    if (typeof pp?.setPreset === 'function') {
      try {
        await pp.setPreset({ sessionId: sid, preset: effective })
        return { applied: true, preset: effective, method: 'service' }
      } catch (error) {
        this.onLedger({ kind: 'ws-permission-service-failed', sessionId: sid, preset: effective, error: String(error?.message ?? error).slice(0, 200) })
      }
    }
    try {
      const liveAgent = await this.resolveLiveAgent(sid)
      if (typeof liveAgent?.session?.command === 'function') {
        await liveAgent.session.command(`/permission ${effective}`)
        return { applied: true, preset: effective, method: 'command' }
      }
    } catch (error) {
      this.onLedger({ kind: 'ws-permission-command-failed', sessionId: sid, preset: effective, error: String(error?.message ?? error).slice(0, 200) })
    }
    return { applied: false, preset: effective, method: 'failed' }
  }

  /** Synchronize a graph node's effective permission preset to its live DSH session. */
  async syncNodePermission(workspaceId, nodeId, { prevPermissionPreset = null } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const node = graph.nodes[nodeId]
    if (!node || !node.sessionId) return { applied: false, preset: null, method: 'no-session' }
    const targetPreset = resolveEffectivePermissionPreset(node.permissionPreset)
    const hadExplicit = Boolean(normalizePermissionPreset(prevPermissionPreset))
    const fallbackToHostDefault = !targetPreset && (hadExplicit || Boolean(node.effectivePermission))
    if (!targetPreset && !fallbackToHostDefault) {
      return { applied: false, preset: null, method: 'unchanged' }
    }
    const res = await this.applySessionPermission(node.sessionId, targetPreset, { fallbackToHostDefault })
    if (res.applied) {
      node.readOnlySandbox = res.preset === 'read-only'
      node.effectivePermission = targetPreset ? res.preset : null
      this.store.touch(workspaceId, 'sync-permission')
    }
    return res
  }

  /** Detect whether the running DSH host exposes a native single-session permanent delete API. */
  getNativeDeleteFn() {
    const sc = this.sessionController
    if (sc && typeof sc.deleteSession === 'function') return (sid) => sc.deleteSession(sid)
    if (sc && typeof sc.removeSession === 'function') return (sid) => sc.removeSession(sid)
    const wr = this.workspaceRegistry
    if (wr && typeof wr.deleteSession === 'function') return (sid) => wr.deleteSession(sid)
    return null
  }

  /** Inspect whether a session has real conversation messages (excluding silent system/context injections). */
  async hasSessionHistory(sessionId) {
    const sid = String(sessionId ?? '').trim()
    if (!sid) return false
    try {
      const { events } = await this.catalog.readSurfaceEvents(sid)
      if (Array.isArray(events) && events.length > 0) {
        const hasRealTurn = events.some((ev) => {
          const type = ev?.type || ev?.kind || ''
          if (type === 'assistant/message' || type === 'assistant/attempt' || type === 'tool/call') return true
          if (type === 'user/message') {
            const src = ev?.data?.source || ev?.source || null
            const srcKind = src?.kind || ''
            // Ignore injected reference blocks / system reminders that carry no user turn.
            if (srcKind === 'plugin' || srcKind === 'plugin:dsh-demiurge' || srcKind === 'system' || srcKind === 'model-selection') return false
            if (srcKind === 'agent-message' && src?.form === 'context') return false
            const text = Array.isArray(ev?.data?.content)
              ? ev.data.content.map((c) => c?.text || '').join('')
              : String(ev?.data?.content ?? ev?.content ?? '')
            if (text.includes('<referenced-session-context') && !text.includes('[主决策节点')) return false
            if (text.startsWith('<system-reminder>')) return false
            return true
          }
          if (type === 'turn/start' || type === 'turn/end') return true
          return false
        })
        if (hasRealTurn) return true
      }
    } catch { /* fallback below */ }
    try {
      const turns = await this.catalog.readSessionTurns(sid)
      return Array.isArray(turns) && turns.length > 0
    } catch {
      return false
    }
  }

  /** Archive a real DSH session using the host's native `workspaceRegistry.archiveSession` API and remove it from canvas. */
  async archiveNodeNative(workspaceId, { nodeId, stopActivity = true } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node) throw new Error(`node "${nid}" not found`)
    const sid = node.sessionId
    if (!sid) return { ...this.store.removeNode(workspaceId, nid), archived: false }
    const wr = this.workspaceRegistry
    if (!wr || typeof wr.archiveSession !== 'function') {
      throw new Error('当前 DSH 宿主未提供原生 workspaceRegistry.archiveSession 接口')
    }
    await wr.archiveSession(sid, stopActivity ? { stopActivity: true } : {})
    this.catalog.invalidateSession(sid)
    const removed = this.store.removeNode(workspaceId, nid)
    this.onLedger({ kind: 'ws-node-archived', workspaceId, nodeId: nid, sessionId: sid })
    return { ...removed, sessionId: sid, archived: true }
  }

  /** Permanently delete a session strictly via host native API (never manually deletes host disk files). */
  async deleteNodeNative(workspaceId, { nodeId } = {}) {
    const deleteFn = this.getNativeDeleteFn()
    if (!deleteFn) {
      throw new Error('当前 DSH 宿主版本原生暂未开放单会话物理删除 API，请使用「归档此会话」')
    }
    const graph = this.store.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node) throw new Error(`node "${nid}" not found`)
    const sid = node.sessionId
    if (sid) {
      await deleteFn(sid)
      this.catalog.invalidateSession(sid)
    }
    const removed = this.store.removeNode(workspaceId, nid)
    this.onLedger({ kind: 'ws-node-deleted', workspaceId, nodeId: nid, sessionId: sid || null })
    return { ...removed, sessionId: sid || null, deleted: true }
  }

  /** Switch provider/model/reasoningEffort on a real canvas session node and persist route metadata. */
  async selectNodeModel(workspaceId, { nodeId, provider = 'dsh', model = null, reasoningEffort = undefined } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const nid = String(nodeId ?? '').trim()
    const node = graph.nodes[nid]
    if (!node) throw new Error(`node "${nid}" not found`)

    const nextProvider = typeof provider === 'string' && provider.trim() ? provider.trim() : 'dsh'
    let nextModel = typeof model === 'string' && model.trim() ? model.trim() : null
    const nextEffort = reasoningEffort === undefined
      ? (node.route?.reasoningEffort ?? null)
      : (typeof reasoningEffort === 'string' && reasoningEffort.trim() ? reasoningEffort.trim() : null)

    if (nextProvider !== 'dsh' && !nextModel && this.defaultModelFor) {
      try {
        const fallback = await this.defaultModelFor(nextProvider)
        if (typeof fallback === 'string' && fallback.trim()) nextModel = fallback.trim()
      } catch { /* keep null */ }
    }

    if (node.sessionId) {
      const sc = this.sessionController
      if (typeof sc?.selectModel === 'function') {
        const res = await sc.selectModel({
          sessionId: node.sessionId,
          ...(nextProvider && nextProvider !== 'dsh' ? { provider: nextProvider } : {}),
          ...(nextModel ? { model: nextModel } : {}),
          ...(nextEffort ? { reasoningEffort: nextEffort } : {}),
        })
        if (res?.selected?.provider) {
          node.route = {
            providerId: res.selected.provider,
            model: res.selected.model ?? nextModel,
            reasoningEffort: res.selected.reasoningEffort ?? nextEffort,
          }
        } else {
          node.route = { providerId: nextProvider, model: nextModel, reasoningEffort: nextEffort }
        }
      } else {
        node.route = { providerId: nextProvider, model: nextModel, reasoningEffort: nextEffort }
      }
      this.catalog?.invalidateSession?.(node.sessionId)
    } else {
      node.route = { providerId: nextProvider, model: nextModel, reasoningEffort: nextEffort }
    }

    node.updatedAt = Date.now()
    this.store.touch(workspaceId, 'select-node-model')
    return {
      nodeId: nid,
      sessionId: node.sessionId || null,
      provider: node.route.providerId,
      model: node.route.model,
      reasoningEffort: node.route.reasoningEffort ?? null,
    }
  }

  /** Sync a human-readable title onto the real DSH session so the left sidebar never shows "未命名". */
  async renameSessionSafe(sessionId, title) {
    const sid = String(sessionId ?? '').trim()
    const clean = String(title ?? '').trim().slice(0, 80)
    if (!sid || !clean) return
    const sc = this.sessionController
    if (typeof sc?.rename === 'function') {
      try {
        await sc.rename({ sessionId: sid, title: clean })
        this.catalog?.invalidateSession?.(sid)
      } catch {
        // Non-fatal: keep canvas alias if host rejects rename.
      }
    }
  }

  /** Resolve and unwrap a live (or cold-resumed) Agent from DSH `sessionController`. */
  async resolveLiveAgent(sessionId) {
    const sc = this.sessionController
    if (!sc || typeof sc.resolveAgent !== 'function') {
      throw new Error('DSH sessionController.resolveAgent is unavailable')
    }
    const found = await sc.resolveAgent(sessionId)
    if (!found) throw new Error(`could not resolve agent for session "${sessionId}"`)
    if (typeof found === 'object' && 'error' in found && found.error) {
      throw new Error(found.error?.message ?? found.error?.code ?? `resolveAgent failed for "${sessionId}"`)
    }
    // DSH 0.3.0-rc.4 returns `{ agent }` wrapper; direct mock objects are also accepted.
    const agent = found.agent ?? found
    if (!agent) throw new Error(`could not unwrap agent for session "${sessionId}"`)
    return agent
  }

  /**
   * Preview the exact compiled context text that an edge will deliver without
   * mutating the target session.
   */
  async previewEdgeContext(workspaceId, fromNodeId, toNodeId) {
    const graph = this.store.getOrCreate(workspaceId)
    const edge = graph.edges[edgeIdOf(fromNodeId, toNodeId)]
    if (!edge) throw new Error(`edge "${fromNodeId}->${toNodeId}" not found`)
    const fromSessionId = sessionIdFromNodeId(edge.from)
    if (!fromSessionId) throw new Error('source node has no linked DSH session')
    const fromNode = graph.nodes[edge.from] ?? {}
    const freshSummary = await this.catalog.findSessionSummary(fromSessionId)
    const { events } = await this.catalog.readSurfaceEvents(fromSessionId)
    return compileEdgeContext({
      edge,
      events,
      meta: {
        sessionId: fromSessionId,
        title: fromNode.alias || freshSummary?.title || fromNode.title || fromSessionId,
        workspaceTitle: freshSummary?.workspaceTitle || fromNode.sourceWorkspaceTitle || '',
      },
      cfg: this.liveCfg(),
    })
  }

  /**
   * Deliver a message into a live (or cold-resumed) DSH session via the
   * appropriate native channel:
   *   - `inject`: silent persistent inbox pre-load (never wakes an idle agent)
   *   - `followup`: wakes an idle agent for a new turn
   *   - `steer`: steers a running turn at the next step boundary
   */
  async deliverMessage(sessionId, text, {
    mode = 'inject',
    summary = '',
    form = 'context',
    retryOnTransient = true,
    maxRetries = 2,
    verifyCausalMs = 0,
  } = {}) {
    const msg = createNativeUserMessage(text, { sourceKind: 'agent-message', form, summary })
    const attemptDeliver = async () => {
      const agent = await this.resolveLiveAgent(sessionId)
      let delivered = ''
      if (mode === 'inject') {
        if (typeof agent.inject === 'function') {
          await agent.inject(msg)
          delivered = 'inject'
        } else if (typeof agent.followup === 'function') {
          await agent.followup(msg)
          delivered = 'followup'
        } else {
          throw new Error('target agent does not support inject or followup')
        }
      } else if (mode === 'steer' || (mode === 'wake' && agent.status === 'running')) {
        if (typeof agent.steer === 'function') {
          await agent.steer(msg)
          delivered = 'steer'
        } else if (typeof agent.followup === 'function') {
          await agent.followup(msg)
          delivered = 'followup'
        } else {
          throw new Error('target agent does not support message delivery')
        }
      } else if (typeof agent.followup === 'function') {
        await agent.followup(msg)
        delivered = 'followup'
      } else if (typeof agent.steer === 'function') {
        await agent.steer(msg)
        delivered = 'steer'
      } else {
        throw new Error('target agent does not support message delivery')
      }

      let immediateError = null
      if (delivered !== 'inject' && Number(verifyCausalMs) > 0) {
        await new Promise((r) => setTimeout(r, Math.min(800, Number(verifyCausalMs))))
        if (agent.status === 'error') {
          immediateError = String(agent.lastError?.message ?? agent.lastError ?? 'target session entered error state immediately after dispatch')
        }
      }
      return { delivered, ...(immediateError ? { immediateError } : {}) }
    }

    let lastError = null
    const limit = retryOnTransient ? Math.max(0, Math.min(3, Number(maxRetries) || 0)) : 0
    for (let attempt = 0; attempt <= limit; attempt += 1) {
      try {
        return await attemptDeliver()
      } catch (error) {
        lastError = error
        const info = classifyFailure(error)
        if (!retryOnTransient || !info.retryable || attempt >= limit) {
          throw error
        }
        const delayMs = Math.min(4000, Math.max(300, info.retryAfterMs ? Math.round(info.retryAfterMs / 3) : 1000) * (attempt + 1))
        this.onLedger({ kind: 'ws-deliver-retry', sessionId, attempt: attempt + 1, failureKind: info.kind, delayMs })
        await new Promise((r) => setTimeout(r, delayMs))
      }
    }
    throw lastError
  }

  /** Surgically stop a single running session without touching sibling nodes. */
  async stopSessionNode(sessionId) {
    const sid = String(sessionId ?? '').trim()
    if (!sid) throw new Error('sessionId is required')
    const sc = this.sessionController
    let stopped = false
    try {
      const agent = await this.resolveLiveAgent(sid)
      if (typeof agent.abort === 'function') {
        await agent.abort()
        stopped = true
      } else if (typeof agent.cancel === 'function') {
        await agent.cancel()
        stopped = true
      } else if (typeof agent.stop === 'function') {
        await agent.stop()
        stopped = true
      }
    } catch { /* fallback to controller */ }
    if (!stopped && sc) {
      if (typeof sc.abort === 'function') {
        await sc.abort(sid)
        stopped = true
      } else if (typeof sc.stop === 'function') {
        await sc.stop(sid)
        stopped = true
      }
    }
    this.onLedger({ kind: 'ws-node-stopped', sessionId: sid, stopped })
    return { sessionId: sid, stopped }
  }

  /**
   * Compile one edge and inject it into the target session. When `wake: true`,
   * also triggers `followup` (or `steer` if running).
   */
  async syncEdge(workspaceId, fromNodeId, toNodeId, { wake = false, extraPrompt = '' } = {}) {
    const graph = this.store.getOrCreate(workspaceId)
    const edge = graph.edges[edgeIdOf(fromNodeId, toNodeId)]
    if (!edge) throw new Error(`edge "${fromNodeId}->${toNodeId}" not found`)
    const fromSessionId = sessionIdFromNodeId(edge.from)
    const toSessionId = sessionIdFromNodeId(edge.to)
    if (!fromSessionId || !toSessionId) {
      throw new Error('both endpoints must be real DSH sessions')
    }

    const fromNode = graph.nodes[edge.from] ?? {}
    const sourceSummary = await this.catalog.findSessionSummary(fromSessionId)
    const { events } = await this.catalog.readSurfaceEvents(fromSessionId)
    const compiled = compileEdgeContext({
      edge,
      events,
      meta: {
        sessionId: fromSessionId,
        title: fromNode.alias || sourceSummary?.title || fromNode.title || fromSessionId,
        workspaceTitle: sourceSummary?.workspaceTitle || fromNode.sourceWorkspaceTitle || '',
      },
      cfg: this.liveCfg(),
    })

    const payload = extraPrompt && extraPrompt.trim()
      ? `${compiled.text}\n\n[委派指令]\n${extraPrompt.trim()}`
      : compiled.text

    const delivery = await this.deliverMessage(toSessionId, payload, {
      mode: wake ? 'wake' : 'inject',
      form: wake ? 'delegate' : 'context',
      summary: `${sourceSummary?.title || fromNode.title || fromSessionId} (${compiled.mode})`,
    })

    const sourceUpdatedAt = sourceSummary?.updatedAt || fromNode.updatedAt || Date.now()
    const updatedEdge = this.store.recordEdgeSync(workspaceId, fromNodeId, toNodeId, {
      sourceUpdatedAt,
      hash: compiled.hash,
      bytes: compiled.bytes,
      mode: compiled.mode,
    })

    this.onLedger({
      kind: 'ws-graph-edge-sync',
      workspaceId,
      from: fromSessionId,
      to: toSessionId,
      mode: compiled.mode,
      bytes: compiled.bytes,
      delivered: delivery.delivered,
    })

    return {
      edge: updatedEdge,
      mode: compiled.mode,
      bytes: compiled.bytes,
      truncated: compiled.truncated,
      hash: compiled.hash,
      delivered: delivery.delivered,
    }
  }

  /** Try creating a DSH Git worktree for an agent session, degrading gracefully. */
  async maybeCreateWorktree(sessionId, title) {
    const wt = this.worktrees
    const sc = this.sessionController
    if (!wt || typeof wt.create !== 'function' || !sc?.resolveAgent) {
      return { isolation: 'shared', worktreePath: null, warning: '当前宿主未启用 worktree 服务，已降级为 shared 模式' }
    }
    try {
      const agent = await this.resolveLiveAgent(sessionId)
      const slug = String(title || sessionId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'task'
      const created = await wt.create(agent, { name: `dg-${slug}-${Date.now().toString(36)}` })
      const worktreePath = created?.path ?? created?.worktreePath ?? null
      return { isolation: worktreePath ? 'worktree' : 'shared', worktreePath, warning: null }
    } catch (error) {
      return {
        isolation: 'shared',
        worktreePath: null,
        warning: `创建 worktree 失败，已降级为 shared：${String(error?.message ?? error).slice(0, 120)}`,
      }
    }
  }

  /**
   * Create one (or fan-out multiple) real sidebar DSH sessions in
   * `targetWorkspaceId ?? workspaceId`, attach upstream context edges, select
   * provider/model, optionally isolate in a worktree, and kick off `prompt`.
   */
  async createOrchestratedSessions({
    workspaceId,
    targetWorkspaceId = null,
    title = '',
    prompt = '',
    provider = null,
    model = null,
    reasoningEffort = null,
    role = 'general',
    permissionPreset = null,
    isolation = 'shared',
    agentPreset = undefined,
    upstreamEdges = [],
    fanOutRoutes = null,
    groupId = null,
    x = null,
    y = null,
    onNodeCreated = null,
  }) {
    const sc = this.sessionController
    if (!sc || typeof sc.create !== 'function') {
      throw new Error('DSH sessionController.create is unavailable')
    }
    const targetWsId = String(targetWorkspaceId || workspaceId).trim()
    const targetWs = this.catalog.getWorkspace(targetWsId)
    const canvasGraph = this.store.getOrCreate(workspaceId)

    const routes = Array.isArray(fanOutRoutes) && fanOutRoutes.length > 0
      ? fanOutRoutes
      : [{ provider, model, reasoningEffort, isolation, label: null }]

    let effectiveGroupId = groupId
    if (!effectiveGroupId && routes.length > 1) {
      const grp = this.store.upsertGroup(workspaceId, {
        title: title ? `${title.slice(0, 24)} · 对比组` : '多模型并行对比组',
      })
      effectiveGroupId = grp.id
    }

    const createdResults = []
    const hasExplicitPos = Number.isFinite(x) && Number.isFinite(y)

    for (let i = 0; i < routes.length; i += 1) {
      const route = routes[i] ?? {}
      const createPayload = { workspaceId: targetWsId }
      if (agentPreset) createPayload.agentPreset = agentPreset
      const created = await sc.create(createPayload)
      const newSessionId = String(created?.sessionId ?? created?.id ?? '').trim()
      if (!newSessionId) throw new Error('sessionController.create did not return a sessionId')
      this.catalog?.invalidateSession?.(newSessionId)

      // Auto-resolve default model when an external provider is requested without a model id.
      if (route.provider && route.provider !== 'dsh' && !route.model && this.defaultModelFor) {
        try {
          const fallbackModel = await this.defaultModelFor(route.provider)
          if (typeof fallbackModel === 'string' && fallbackModel.trim()) {
            route.model = fallbackModel.trim()
          }
        } catch {
          // Non-fatal: continue with provider default behavior.
        }
      }

      // Select requested model/provider if provided.
      if ((route.model || (route.provider && route.provider !== 'dsh')) && typeof sc.selectModel === 'function') {
        try {
          await sc.selectModel({
            sessionId: newSessionId,
            ...(route.provider && route.provider !== 'dsh' ? { provider: route.provider } : {}),
            ...(route.model ? { model: route.model } : {}),
            ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
          })
        } catch {
          // Keep session usable with default model if selection fails.
        }
      }

      const routeSuffix = routes.length > 1 ? ` [${route.label || route.model || route.provider || i + 1}]` : ''
      const displayTitle = `${title || (prompt ? prompt.slice(0, 28) : '新编排会话')}${routeSuffix}`.slice(0, 80)

      // Persist title to the real DSH session so the left sidebar displays it instead of "未命名".
      await this.renameSessionSafe(newSessionId, displayTitle)

      // Apply explicit permission preset when specified; otherwise inherit DSH's own default.
      const explicitPreset = normalizePermissionPreset(permissionPreset)
      const effectivePreset = resolveEffectivePermissionPreset(explicitPreset)
      const permRes = effectivePreset
        ? await this.applySessionPermission(newSessionId, effectivePreset, { fallbackToHostDefault: false })
        : { applied: false, preset: null }
      const readOnlySandbox = permRes.applied && permRes.preset === 'read-only'

      // Optional git worktree isolation.
      const wantWorktree = (route.isolation ?? isolation) === 'worktree'
      const wtResult = wantWorktree
        ? await this.maybeCreateWorktree(newSessionId, displayTitle)
        : { isolation: 'shared', worktreePath: null, warning: null }

      // Compute a collision-free slot for each newly added node on this canvas.
      const slotPos = hasExplicitPos && i === 0
        ? { x: Math.round(x), y: Math.round(y) }
        : this.store.nextFreeSlot(canvasGraph)

      // Register node on current canvas (even when created in another project).
      const node = this.store.addExternalSession(workspaceId, {
        sourceWorkspaceId: targetWsId,
        sourceWorkspaceTitle: targetWs?.title || targetWsId,
        sessionId: newSessionId,
        title: displayTitle,
        provider: route.provider || 'dsh',
        model: route.model || null,
        x: slotPos.x,
        y: slotPos.y,
      })
      node.alias = displayTitle
      node.role = role || 'general'
      node.permissionPreset = explicitPreset
      node.readOnlySandbox = readOnlySandbox
      node.effectivePermission = permRes.applied ? permRes.preset : null
      node.route = {
        providerId: route.provider || 'dsh',
        model: route.model || null,
        reasoningEffort: route.reasoningEffort || null,
      }
      node.isolation = wtResult.isolation
      node.worktreePath = wtResult.worktreePath
      node.groupId = effectiveGroupId || null
      this.store.touch(workspaceId, 'create-orchestrated-session')

      if (typeof onNodeCreated === 'function') {
        try {
          await onNodeCreated({ node, sessionId: newSessionId, index: i, displayTitle })
        } catch {
          // Hook failure must not abort session creation.
        }
      }

      // Wire upstream edges & compile combined context.
      const contextBlocks = []
      for (const up of Array.isArray(upstreamEdges) ? upstreamEdges : []) {
        const fromId = String(up?.from ?? '').startsWith('sess:') ? up.from : sessionNodeId(up?.from ?? '')
        if (!fromId || !canvasGraph.nodes[fromId]) continue
        const edge = this.store.connectEdge(workspaceId, {
          from: fromId,
          to: node.id,
          mode: up?.mode === 'full' ? 'full' : 'brief',
          kind: prompt ? 'delegate' : 'context',
          sourceTurns: Array.isArray(up?.sourceTurns) ? up.sourceTurns : null,
        })
        if (up?.injectContext === false) continue
        const fromSid = sessionIdFromNodeId(fromId)
        if (!fromSid) continue
        const { events } = await this.catalog.readSurfaceEvents(fromSid)
        const fromNode = canvasGraph.nodes[fromId]
        const compiled = compileEdgeContext({
          edge,
          events,
          meta: {
            sessionId: fromSid,
            title: fromNode?.alias || fromNode?.title || fromSid,
            workspaceTitle: fromNode?.sourceWorkspaceTitle || '',
          },
          cfg: this.liveCfg(),
        })
        contextBlocks.push(compiled.text)
        const srcSum = await this.catalog.findSessionSummary(fromSid)
        this.store.recordEdgeSync(workspaceId, fromId, node.id, {
          sourceUpdatedAt: srcSum?.updatedAt || Date.now(),
          hash: compiled.hash,
          bytes: compiled.bytes,
        })
      }

      if (contextBlocks.length > 0 && !prompt?.trim()) {
        await this.deliverMessage(newSessionId, contextBlocks.join('\n\n'), {
          mode: 'inject',
          form: 'context',
          summary: `来自 ${contextBlocks.length} 个上游会话的上下文`,
        })
      } else if (prompt?.trim()) {
        const combined = contextBlocks.length > 0
          ? `${contextBlocks.join('\n\n')}\n\n[当前任务]\n${prompt.trim()}`
          : prompt.trim()
        await this.deliverMessage(newSessionId, combined, {
          mode: 'followup',
          form: 'delegate',
          summary: displayTitle,
        })
      }

      createdResults.push({
        sessionId: newSessionId,
        workspaceId: targetWsId,
        nodeId: node.id,
        title: displayTitle,
        provider: route.provider || 'dsh',
        model: route.model || null,
        isolation: wtResult.isolation,
        worktreePath: wtResult.worktreePath,
        warning: wtResult.warning,
      })
    }

    return {
      groupId: effectiveGroupId || null,
      sessions: createdResults,
    }
  }

  /**
   * L2: Fork a real DSH session from an exact event `seq` (typically a turn's
   * `endSeq`), place it on the canvas with a `kind: 'fork'` edge, and
   * optionally send an immediate follow-up prompt.
   */
  async forkFromTurn({
    workspaceId,
    sessionId,
    atSeq,
    title = '',
    initialPrompt = '',
    provider = null,
    model = null,
    reasoningEffort = null,
  }) {
    const sc = this.sessionController
    if (!sc || typeof sc.fork !== 'function') {
      throw new Error('DSH sessionController.fork is unavailable')
    }
    const payload = { sessionId }
    if (Number.isFinite(atSeq) && atSeq >= 0) payload.atSeq = Number(atSeq)
    const forked = await sc.fork(payload)
    const newSessionId = String(forked?.sessionId ?? forked?.id ?? '').trim()
    if (!newSessionId) throw new Error('sessionController.fork did not return a sessionId')
    this.catalog?.invalidateSession?.(newSessionId)

    if ((model || (provider && provider !== 'dsh')) && typeof sc.selectModel === 'function') {
      try {
        await sc.selectModel({
          sessionId: newSessionId,
          ...(provider && provider !== 'dsh' ? { provider } : {}),
          ...(model ? { model } : {}),
          ...(reasoningEffort ? { reasoningEffort } : {}),
        })
      } catch { /* ignore */ }
    }

    const graph = this.store.getOrCreate(workspaceId)
    const sourceNodeId = sessionNodeId(sessionId)
    const sourceNode = graph.nodes[sourceNodeId]
    const forkTitle = title || `${sourceNode?.title || sessionId.slice(0, 8)} · 分叉`
    await this.renameSessionSafe(newSessionId, forkTitle)

    const preferredPos = sourceNode ? { x: sourceNode.x + 310, y: sourceNode.y + 44 } : null
    const preferredCollides = preferredPos && Object.values(graph.nodes ?? {}).some(
      (n) => n && !n.hiddenOnCanvas && Number.isFinite(n.x) && Number.isFinite(n.y)
        && Math.abs(n.x - preferredPos.x) < 276 && Math.abs(n.y - preferredPos.y) < 156,
    )
    const pos = preferredPos && !preferredCollides ? preferredPos : this.store.nextFreeSlot(graph)

    const node = this.store.addExternalSession(workspaceId, {
      sourceWorkspaceId: sourceNode?.sourceWorkspaceId || workspaceId,
      sourceWorkspaceTitle: sourceNode?.sourceWorkspaceTitle || graph.title || workspaceId,
      sessionId: newSessionId,
      title: forkTitle,
      provider: provider || sourceNode?.route?.providerId || 'dsh',
      model: model || sourceNode?.route?.model || null,
      x: pos.x,
      y: pos.y,
    })
    if (forkTitle) {
      node.alias = forkTitle
      this.store.touch(workspaceId, 'fork-alias')
    }

    if (sourceNode) {
      this.store.connectEdge(workspaceId, {
        from: sourceNodeId,
        to: node.id,
        mode: 'full',
        kind: 'fork',
        forkAtSeq: Number.isFinite(atSeq) ? Number(atSeq) : null,
      })
      this.store.recordEdgeSync(workspaceId, sourceNodeId, node.id, {
        sourceUpdatedAt: Date.now(),
        hash: hashContext(`fork:${sessionId}:${atSeq ?? 'latest'}`),
        bytes: 0,
      })
    }

    if (initialPrompt && initialPrompt.trim()) {
      await this.deliverMessage(newSessionId, initialPrompt.trim(), {
        mode: 'followup',
        form: 'fork-prompt',
        summary: title || '分叉追问',
      })
    }

    return {
      sessionId: newSessionId,
      nodeId: node.id,
      parentSessionId: sessionId,
      forkAtSeq: Number.isFinite(atSeq) ? Number(atSeq) : null,
    }
  }

  /**
   * L2: Compose a brand-new real DSH session from arbitrary selected turns
   * across one or more sessions (even across different projects).
   */
  async composeFromTurns({
    workspaceId,
    targetWorkspaceId = null,
    title = '',
    prompt = '',
    selections = [],
    provider = null,
    model = null,
    reasoningEffort = null,
    isolation = 'shared',
  }) {
    if (!Array.isArray(selections) || selections.length === 0) {
      throw new Error('at least one turn selection is required')
    }

    const graph = this.store.getOrCreate(workspaceId)
    // Group selections by sessionId and deduplicate turn numbers.
    const grouped = new Map()
    for (const sel of selections) {
      const sid = String(sel?.sessionId ?? '').trim()
      if (!sid) continue
      const entry = grouped.get(sid) ?? {
        sessionId: sid,
        workspaceId: sel.workspaceId || workspaceId,
        mode: sel.mode === 'brief' ? 'brief' : 'full',
        turns: new Set(),
      }
      if (sel.mode === 'full') entry.mode = 'full'
      for (const t of Array.isArray(sel.turns) ? sel.turns : []) {
        const n = Number(t)
        if (Number.isFinite(n) && n > 0) entry.turns.add(n)
      }
      grouped.set(sid, entry)
    }

    const selectedNodeIds = [...grouped.keys()].map(sessionNodeId)
    const edgesArr = Object.values(graph.edges)
    const sinks = new Set(selectionSinks(selectedNodeIds, edgesArr))

    // Ensure every source session exists on the canvas so provenance edges render cleanly.
    const upstreamEdges = []
    for (const entry of grouped.values()) {
      const nid = sessionNodeId(entry.sessionId)
      if (!graph.nodes[nid]) {
        const summary = await this.catalog.findSessionSummary(entry.sessionId)
        this.store.addExternalSession(workspaceId, {
          sourceWorkspaceId: summary?.workspaceId || entry.workspaceId,
          sourceWorkspaceTitle: summary?.workspaceTitle || entry.workspaceId,
          sessionId: entry.sessionId,
          title: summary?.title || entry.sessionId.slice(0, 12),
          provider: summary?.provider || 'dsh',
          model: summary?.model || null,
        })
      }
      // Keep explicit provenance edges for all selected sources with turn filters;
      // mark non-sinks as brief only if no turns were specified.
      const turnsList = entry.turns.size > 0 ? [...entry.turns].sort((a, b) => a - b) : null
      upstreamEdges.push({
        from: nid,
        mode: turnsList ? 'full' : (sinks.has(nid) ? entry.mode : 'brief'),
        sourceTurns: turnsList,
      })
    }

    return this.createOrchestratedSessions({
      workspaceId,
      targetWorkspaceId,
      title: title || `组合会话 (${grouped.size} 源)`,
      prompt,
      provider,
      model,
      reasoningEffort,
      isolation,
      upstreamEdges,
    })
  }
}
