// Dependency-Frontier DAG scheduler + per-node serial queue + note/inbox loop.
//
// Decoupled from transport/UI: receives a `GraphStore`, `NodeRunner`, and
// optional `GraphSseHub`. Guarantees:
//   - At most `maxParallel` (default 3, 1..8) blueprint nodes execute concurrently
//   - Operations on the same `(sessionId, nodeId)` serialize via a Promise chain
//   - Nodes enter running the instant all upstream `deps` are `completed` and a
//     slot is free; upstream failure blocks only its affected descendants
//   - Stopping a node waits for runner confirmation before settling (marks
//     `unknown` on timeout rather than optimistically reporting `paused`)

import { activeVersionOf, depsBlocked, depsSatisfied, deriveNodeStatus } from './state.mjs'
import { buildNodePrompt, looksLikeUserQuestion } from './providers.mjs'

export const DEFAULT_MAX_PARALLEL = 3
export const MIN_PARALLEL = 1
export const MAX_PARALLEL = 8

export function clampMaxParallel(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return DEFAULT_MAX_PARALLEL
  return Math.max(MIN_PARALLEL, Math.min(MAX_PARALLEL, Math.round(num)))
}

export class GraphScheduler {
  /**
   * @param {object} options
   * @param {import('./store.mjs').GraphStore} options.store
   * @param {import('./providers.mjs').NodeRunner} options.runner
   * @param {import('./sse.mjs').GraphSseHub} [options.sse]
   * @param {() => object} options.liveCfg
   * @param {(sessionId: string) => object|undefined} [options.agentForSession]
   * @param {(entry: object) => void} [options.onLedger]
   */
  constructor(options) {
    this.store = options.store
    this.runner = options.runner
    this.sse = options.sse ?? null
    this.liveCfg = options.liveCfg
    this.agentForSession = options.agentForSession ?? (() => undefined)
    this.onLedger = options.onLedger ?? (() => {})

    /** `${sessionId}:${nodeId}` -> live run record */
    this.activeRuns = new Map()
    /** `${sessionId}:${nodeId}` -> queued descriptor waiting on deps or slot */
    this.queued = new Map()
    /** `${sessionId}:${nodeId}` -> serial promise chain */
    this.nodeQueues = new Map()
    /** `${sessionId}:${nodeId}` -> pending reply notes waiting for turn finish */
    this.pendingReplies = new Map()
    this.disposed = false
  }

  get maxParallel() {
    return clampMaxParallel(this.liveCfg?.()?.graphMaxParallel ?? DEFAULT_MAX_PARALLEL)
  }

  /** Runtime snapshot consumed by `projectGraph` and `deriveNodeStatus`. */
  runtimeView() {
    return {
      activeRuns: this.activeRuns,
      queuedNodes: new Set(this.queued.keys()),
      maxParallel: this.maxParallel,
      concurrency: { running: this.activeRuns.size, limit: this.maxParallel },
    }
  }

  /** Serialize operations targeting one `(sessionId, nodeId)`. */
  enqueueNodeOp(sessionId, nodeId, task) {
    const key = `${sessionId}:${nodeId}`
    const prev = this.nodeQueues.get(key) ?? Promise.resolve()
    const next = prev.catch(() => {}).then(task)
    const wrapped = next.finally(() => {
      if (this.nodeQueues.get(key) === wrapped) this.nodeQueues.delete(key)
    })
    this.nodeQueues.set(key, wrapped)
    return next
  }

  /**
   * Start (or continue) a single node.
   * - `newVersion: true` starts a brand-new version (e.g. after switching model)
   * - `followUpText` sends a follow-up message on the active version (continuable)
   */
  runNode(sessionId, nodeId, { newVersion = false, followUpText = null, parentAgent = null, force = false } = {}) {
    return this.enqueueNodeOp(sessionId, nodeId, async () => {
      if (this.disposed) throw new Error('scheduler is disposed')
      const graph = this.store.getOrCreate(sessionId)
      const node = graph.nodes[nodeId]
      if (!node || node.archived || node.kind === 'root') {
        throw new Error(`node "${nodeId}" is not runnable`)
      }
      const key = `${sessionId}:${nodeId}`

      // If already running and followUpText is provided, try live steer first.
      const existing = this.activeRuns.get(key)
      if (existing) {
        if (followUpText) {
          const steered = await this.runner.steerRunning({
            engine: existing.engine,
            providerId: existing.providerId,
            childSessionId: existing.childSessionId,
            parentAgent: parentAgent ?? this.agentForSession(sessionId),
            text: followUpText,
          })
          if (steered) {
            this.store.appendTurn(sessionId, nodeId, existing.version, { role: 'user', text: followUpText, kind: 'steer' })
            return { status: 'steered', nodeId, version: existing.version }
          }
          // Fall back to queuing the follow-up right after the current turn.
          existing.pendingFollowUps.push({ text: followUpText, parentAgent })
          return { status: 'queued-followup', nodeId, version: existing.version }
        }
        return { status: 'already-running', nodeId, version: existing.version }
      }

      const rt = this.runtimeView()
      if (!force && !followUpText && !depsSatisfied(graph, node, rt)) {
        const block = depsBlocked(graph, node, rt)
        if (block.blocked) {
          return { status: 'blocked', nodeId, blockedBy: block.by, reason: block.reason }
        }
        this.queued.set(key, { sessionId, nodeId, newVersion, followUpText, parentAgent })
        this.sse?.notifyGraph(sessionId)
        return { status: 'queued', nodeId }
      }

      if (this.activeRuns.size >= this.maxParallel) {
        this.queued.set(key, { sessionId, nodeId, newVersion, followUpText, parentAgent, force })
        this.sse?.notifyGraph(sessionId)
        return { status: 'queued', nodeId }
      }

      return this.launchNow(sessionId, nodeId, { newVersion, followUpText, parentAgent })
    })
  }

  /**
   * Schedule all idle/pending nodes in the blueprint (or under `rootNodeId`)
   * using dependency-frontier admission.
   */
  async runFrontier(sessionId, { rootNodeId = 'N0', parentAgent = null } = {}) {
    const graph = this.store.getOrCreate(sessionId)
    const subtree = this.collectSubtree(graph, rootNodeId)
    const queued = []
    const rt = this.runtimeView()
    for (const nodeId of subtree) {
      const node = graph.nodes[nodeId]
      if (!node || node.archived || node.kind === 'root') continue
      const status = deriveNodeStatus(graph, node, rt)
      if (status === 'completed' || status === 'running') continue
      const key = `${sessionId}:${nodeId}`
      if (!this.queued.has(key)) {
        this.queued.set(key, { sessionId, nodeId, newVersion: false, followUpText: null, parentAgent })
        queued.push(nodeId)
      }
    }
    this.sse?.notifyGraph(sessionId)
    const started = await this.pump(sessionId)
    return { queued, started }
  }

  collectSubtree(graph, rootNodeId) {
    const result = []
    const visited = new Set()
    const walk = (id) => {
      if (visited.has(id)) return
      visited.add(id)
      result.push(id)
      const children = Object.values(graph.nodes)
        .filter((node) => !node.archived && node.parentId === id)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      for (const child of children) walk(child.id)
    }
    if (graph.nodes[rootNodeId]) walk(rootNodeId)
    return result
  }

  /** Admit any queued nodes whose dependencies are satisfied while slots are available. */
  async pump(sessionId) {
    if (this.disposed) return []
    const started = []
    const graph = this.store.peek(sessionId)
    if (!graph) return started

    for (const [key, item] of [...this.queued.entries()]) {
      if (item.sessionId !== sessionId) continue
      if (this.activeRuns.size >= this.maxParallel) break
      const node = graph.nodes[item.nodeId]
      if (!node || node.archived) {
        this.queued.delete(key)
        continue
      }
      const rt = this.runtimeView()
      if (!item.force && !item.followUpText) {
        const block = depsBlocked(graph, node, rt)
        if (block.blocked) {
          this.queued.delete(key)
          continue
        }
        if (!depsSatisfied(graph, node, rt)) continue
      }
      this.queued.delete(key)
      try {
        const res = await this.launchNow(sessionId, item.nodeId, item)
        if (res.status === 'started') started.push(item.nodeId)
      } catch {
        // Launch failures are recorded on the version itself.
      }
    }
    this.sse?.notifyGraph(sessionId)
    return started
  }

  launchNow(sessionId, nodeId, { newVersion = false, followUpText = null, parentAgent = null } = {}) {
    const graph = this.store.getOrCreate(sessionId)
    const node = graph.nodes[nodeId]
    const key = `${sessionId}:${nodeId}`
    const cfg = this.liveCfg()
    const existingVer = activeVersionOf(node)
    const isFollowUp = Boolean(followUpText && existingVer && !newVersion)

    let version
    let promptText
    if (isFollowUp) {
      version = existingVer
      version.endedAt = null
      version.stopReason = null
      version.error = null
      promptText = followUpText
      this.store.appendTurn(sessionId, nodeId, version.v, { role: 'user', text: promptText })
    } else {
      promptText = buildNodePrompt({
        graph,
        node,
        store: this.store,
        parentAgent: parentAgent ?? this.agentForSession(sessionId),
        cfg,
      })
      version = this.store.startVersion(sessionId, nodeId, {
        providerId: node.route?.providerId,
        model: node.route?.model,
        engine: node.route?.engine,
        prompt: promptText,
      })
    }

    const handle = this.runner.startTurn({
      sessionId,
      node,
      version,
      text: promptText,
      isFollowUp,
      parentAgent: parentAgent ?? this.agentForSession(sessionId),
      onDelta: (delta) => {
        const live = this.activeRuns.get(key)
        if (!live) return
        if (typeof delta.preview === 'string') live.preview = delta.preview
        if (typeof delta.activity === 'string') live.activity = delta.activity
        this.sse?.emitDelta(sessionId, { nodeId, ...delta })
      },
    })

    const runRecord = {
      sessionId,
      nodeId,
      version: version.v,
      engine: handle.engine,
      providerId: node.route?.providerId ?? 'dsh',
      get childSessionId() { return handle.childSessionId },
      startedAt: Date.now(),
      preview: '',
      activity: null,
      waitingApproval: false,
      stop: handle.stop,
      pendingFollowUps: [],
    }
    this.activeRuns.set(key, runRecord)
    this.sse?.notifyGraph(sessionId)
    this.onLedger({ kind: 'graph-node-start', sessionId, nodeId, v: version.v, engine: handle.engine, provider: runRecord.providerId })

    handle.promise.then(async (result) => {
      const current = this.activeRuns.get(key)
      this.activeRuns.delete(key)
      const stopReason = result?.stopReason ?? 'completed'
      const output = result?.output ?? ''
      const error = result?.error ?? null
      this.store.finishVersion(sessionId, nodeId, version.v, {
        stopReason,
        output,
        error,
        childSessionId: result?.childSessionId ?? handle.childSessionId,
      })
      this.onLedger({ kind: 'graph-node-end', sessionId, nodeId, v: version.v, stopReason, bytes: Buffer.byteLength(output, 'utf8') })

      // Auto-surface a direct question into the human inbox.
      if (stopReason === 'completed' && looksLikeUserQuestion(output)) {
        const tailLines = output.trim().split(/\r?\n/).slice(-3).join('\n')
        this.store.addInbox(sessionId, { nodeId, kind: 'question', text: tailLines })
      }

      // Auto-deliver any `reply: true` notes waiting on this node's completion.
      const replies = this.pendingReplies.get(key)
      if (replies && replies.length > 0 && stopReason === 'completed') {
        this.pendingReplies.delete(key)
        const replyBody = output.trim().slice(-1500) || '(已完成，无文本输出)'
        for (const waiting of replies) {
          this.store.updateNote(sessionId, waiting.noteId, {
            status: 'replied',
            replyText: replyBody,
            repliedAt: Date.now(),
          })
          if (waiting.from && waiting.from !== 'N0' && waiting.from !== nodeId) {
            const backNote = this.store.addNote(sessionId, {
              from: nodeId,
              to: waiting.from,
              text: `[来自 ${nodeId} 的回信]\n${replyBody}`,
              wantReply: false,
            })
            void this.deliverNote(sessionId, backNote, parentAgent)
          }
        }
      }

      // Run queued follow-ups on this node before pumping other nodes.
      const nextFollowUp = current?.pendingFollowUps?.shift?.()
      if (nextFollowUp && stopReason !== 'aborted') {
        void this.runNode(sessionId, nodeId, { followUpText: nextFollowUp.text, parentAgent: nextFollowUp.parentAgent })
      } else {
        await this.pump(sessionId)
      }
      this.sse?.notifyGraph(sessionId)
    })

    return { status: 'started', nodeId, version: version.v }
  }

  /**
   * Stop a running or queued node and wait for confirmed host/child settlement.
   */
  async stopNode(sessionId, nodeId) {
    const key = `${sessionId}:${nodeId}`
    if (this.queued.has(key)) {
      this.queued.delete(key)
      this.sse?.notifyGraph(sessionId)
      return { status: 'dequeued', confirmed: true }
    }
    const live = this.activeRuns.get(key)
    if (!live) return { status: 'not-running', confirmed: true }
    const res = await live.stop()
    if (!res.confirmed) {
      // Do not lie about stopping if the host never confirmed termination.
      this.activeRuns.delete(key)
      this.store.finishVersion(sessionId, nodeId, live.version, {
        stopReason: 'unknown',
        error: 'stop confirmation timed out; child state is unknown',
      })
      this.sse?.notifyGraph(sessionId)
      return { status: 'unknown', confirmed: false }
    }
    return { status: 'stopped', confirmed: true }
  }

  /**
   * Deliver a note to `note.to`: steer if running, otherwise wake the target
   * node with a continuable follow-up turn.
   */
  async deliverNote(sessionId, note, parentAgent = null) {
    const formatted = `[来自节点 ${note.from} 的纸条 ${note.id}${note.wantReply ? '（需要回复）' : ''}]\n${note.text}`
    if (note.wantReply) {
      const key = `${sessionId}:${note.to}`
      const list = this.pendingReplies.get(key) ?? []
      list.push({ noteId: note.id, from: note.from })
      this.pendingReplies.set(key, list)
    }
    const res = await this.runNode(sessionId, note.to, { followUpText: formatted, parentAgent, force: true })
    this.store.updateNote(sessionId, note.id, { status: 'delivered', deliveredAt: Date.now() })
    return res
  }

  /** Record the human answer for an inbox item and wake the waiting node. */
  async answerInboxAndResume(sessionId, inboxId, answer, parentAgent = null) {
    const item = this.store.answerInbox(sessionId, inboxId, answer)
    const text = `[用户回复收件 ${item.id}]\n${item.answer}`
    const run = await this.runNode(sessionId, item.nodeId, { followUpText: text, parentAgent, force: true })
    return { item, run }
  }

  async dispose() {
    this.disposed = true
    this.queued.clear()
    const stops = [...this.activeRuns.values()].map((run) => run.stop().catch(() => {}))
    await Promise.allSettled(stops)
    this.activeRuns.clear()
  }
}
