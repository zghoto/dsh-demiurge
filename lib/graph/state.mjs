// Authoritative server-side status derivation, cycle guards, and lightweight
// client projection for visual delegation blueprints.
//
// Pure functions only: zero filesystem or runtime side effects, directly unit
// testable and reused by both the store and the dependency-frontier scheduler.

/** True if moving `nodeId` under `candidateParentId` would introduce a tree cycle. */
export function wouldCycleParent(nodes, nodeId, candidateParentId) {
  if (!candidateParentId || nodeId === candidateParentId) return true
  const seen = new Set([nodeId])
  let cursor = candidateParentId
  while (cursor) {
    if (seen.has(cursor)) return true
    seen.add(cursor)
    cursor = nodes?.[cursor]?.parentId ?? null
  }
  return false
}

/** True if adding a dependency edge `fromId -> nodeId` would introduce a DAG cycle. */
export function wouldCycleDeps(nodes, nodeId, fromId) {
  if (!fromId || nodeId === fromId) return true
  // A cycle exists iff `fromId` can already reach `nodeId` along existing `deps`
  // (meaning `nodeId` is already an upstream dependency of `fromId`).
  const stack = [fromId]
  const visited = new Set()
  while (stack.length > 0) {
    const current = stack.pop()
    if (current === nodeId) return true
    if (visited.has(current)) continue
    visited.add(current)
    const node = nodes?.[current]
    if (!node || node.archived) continue
    for (const dep of node.deps ?? []) {
      if (dep?.from && !visited.has(dep.from)) stack.push(dep.from)
    }
  }
  return false
}

/** Latest/active version record for one node, or null if never run. */
export function activeVersionOf(node) {
  if (!node || !Array.isArray(node.versions) || node.versions.length === 0) return null
  return node.versions.find((entry) => entry.v === node.activeVersion)
    ?? node.versions[node.versions.length - 1]
    ?? null
}

/**
 * Derive the authoritative status for one node.
 *
 * Returns one of:
 *   - 'idle'         (never started)
 *   - 'waiting_deps' (queued by scheduler, waiting on upstream deps or concurrency slot)
 *   - 'running'      (active turn in progress)
 *   - 'waiting_user' (awaiting an inbox answer or approval)
 *   - 'paused'       (explicitly paused / aborted)
 *   - 'completed'    (settled cleanly)
 *   - 'failed'       (error / max-tokens / unknown termination)
 *
 * @param {object} graph
 * @param {object} node
 * @param {{ activeRuns?: Map<string, object>, queuedNodes?: Set<string> }} [runtime]
 */
export function deriveNodeStatus(graph, node, runtime = {}) {
  if (!node) return 'idle'
  if (node.kind === 'root') return 'idle'
  const key = `${graph.sessionId}:${node.id}`
  const live = runtime.activeRuns?.get?.(key)
  if (live) {
    if (live.waitingApproval === true) return 'waiting_user'
    return 'running'
  }
  if (runtime.queuedNodes?.has?.(key)) return 'waiting_deps'

  const hasPendingInbox = (graph.inbox ?? []).some((item) => item.nodeId === node.id && item.status === 'pending')
  if (hasPendingInbox) return 'waiting_user'

  const ver = activeVersionOf(node)
  if (!ver) return 'idle'
  if (ver.endedAt === null) {
    // A version left open across a host restart without a live runner is paused/interrupted.
    return 'paused'
  }
  if (ver.stopReason === 'completed') return 'completed'
  if (ver.stopReason === 'aborted') return 'paused'
  return 'failed'
}

/**
 * Whether every dependency of `node` is satisfied (completed) so the scheduler
 * can admit it. Root `N0` is always satisfied.
 */
export function depsSatisfied(graph, node, runtime = {}) {
  for (const dep of node?.deps ?? []) {
    const source = graph.nodes?.[dep.from]
    if (!source || source.archived) continue
    if (source.kind === 'root') continue
    const status = deriveNodeStatus(graph, source, runtime)
    if (status !== 'completed') return false
  }
  return true
}

/**
 * Whether any upstream dependency of `node` has permanently failed or paused,
 * blocking this branch until the user intervenes.
 */
export function depsBlocked(graph, node, runtime = {}) {
  for (const dep of node?.deps ?? []) {
    const source = graph.nodes?.[dep.from]
    if (!source || source.archived || source.kind === 'root') continue
    const status = deriveNodeStatus(graph, source, runtime)
    if (status === 'failed' || status === 'paused') return { blocked: true, by: source.id, reason: status }
  }
  return { blocked: false, by: null, reason: null }
}

/**
 * Project the durable graph + ephemeral runtime state into a compact client
 * snapshot. Bulky outputs stay on disk and are fetched on demand.
 */
export function projectGraph(graph, runtime = {}) {
  const nodes = []
  const archivedNodes = []
  const counts = { total: 0, idle: 0, waiting_deps: 0, running: 0, waiting_user: 0, paused: 0, completed: 0, failed: 0 }

  for (const node of Object.values(graph.nodes ?? {})) {
    const status = deriveNodeStatus(graph, node, runtime)
    const ver = activeVersionOf(node)
    const key = `${graph.sessionId}:${node.id}`
    const live = runtime.activeRuns?.get?.(key) ?? null
    const pendingInbox = (graph.inbox ?? []).filter((item) => item.nodeId === node.id && item.status === 'pending')
    const projected = {
      id: node.id,
      kind: node.kind,
      title: node.title,
      brief: node.brief,
      prompt: node.prompt,
      parentId: node.parentId,
      order: node.order ?? 0,
      route: node.route,
      deps: node.deps ?? [],
      status,
      flag: node.flag ?? 0,
      collapsed: node.collapsed === true,
      archived: node.archived === true,
      activeVersion: node.activeVersion ?? 0,
      versionCount: (node.versions ?? []).length,
      versions: (node.versions ?? []).map((entry) => ({
        v: entry.v,
        childSessionId: entry.childSessionId ?? null,
        engine: entry.engine ?? node.route?.engine ?? 'dsh',
        providerId: entry.providerId ?? node.route?.providerId ?? 'dsh',
        model: entry.model ?? null,
        startedAt: entry.startedAt ?? null,
        endedAt: entry.endedAt ?? null,
        stopReason: entry.stopReason ?? null,
        error: entry.error ?? null,
        summary: entry.summary ?? '',
        outputBytes: entry.outputBytes ?? 0,
        hasOutput: entry.hasOutput === true,
        turnCount: Array.isArray(entry.turns) ? entry.turns.length : 0,
      })),
      latestSummary: live?.preview ? live.preview : (ver?.summary ?? ''),
      latestError: ver?.error ?? null,
      childSessionId: live?.childSessionId ?? ver?.childSessionId ?? node.nativeRef?.childSessionId ?? null,
      startedAt: live?.startedAt ?? ver?.startedAt ?? null,
      endedAt: live ? null : (ver?.endedAt ?? null),
      activity: live?.activity ?? null,
      pendingInboxCount: pendingInbox.length,
      createdAt: node.createdAt,
      updatedAt: node.updatedAt,
    }
    if (node.archived) {
      archivedNodes.push(projected)
    } else {
      nodes.push(projected)
      if (node.kind !== 'root') {
        counts.total += 1
        counts[status] = (counts[status] ?? 0) + 1
      }
    }
  }

  nodes.sort((a, b) => {
    if (a.id === 'N0') return -1
    if (b.id === 'N0') return 1
    return (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0)
  })

  const pendingProposals = Object.values(graph.proposals ?? {})
    .filter((proposal) => proposal.status === 'pending')
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))

  return {
    version: graph.version,
    rev: graph.rev,
    sessionId: graph.sessionId,
    layout: graph.layout,
    updatedAt: graph.updatedAt,
    stats: {
      ...counts,
      pendingProposals: pendingProposals.length,
      pendingInbox: (graph.inbox ?? []).filter((item) => item.status === 'pending').length,
      concurrency: runtime.concurrency ?? { running: counts.running, limit: runtime.maxParallel ?? 3 },
    },
    nodes,
    archivedNodes,
    proposals: pendingProposals,
    inbox: (graph.inbox ?? []).slice(-50),
    notes: (graph.notes ?? []).slice(-50),
  }
}
