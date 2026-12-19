// Host & ACP subagent observer: mirrors native subagents into the session's
// visual delegation blueprint without creating duplicate entries for nodes
// already launched by GraphScheduler.

export function attachGraphObserver({ ctx, store, sse, runner, acpAdapter }) {
  const cleanups = []

  if (typeof ctx?.on === 'function') {
    const offStart = ctx.on('subagent/start', (info) => {
      try {
        if (!info || typeof info.id !== 'string' || typeof info.parentSessionId !== 'string') return
        const rootId = runner.resolveRootSession(info.parentSessionId) ?? info.parentSessionId
        // Already tracked by a blueprint node version? Skip mirroring.
        if (store.findNodeByChildSession(rootId, info.id)) return
        const parentNode = store.findNodeByChildSession(rootId, info.parentSessionId)
        store.upsertNativeSubagent(rootId, {
          childSessionId: info.id,
          parentNodeId: parentNode?.id ?? 'N0',
          title: info.provider || '子代理',
          providerId: info.provider || 'dsh',
          engine: info.local === false ? 'acp' : 'dsh',
          status: 'running',
          source: 'host',
        })
        sse?.notifyGraph(rootId)
      } catch {
        // Observers must never interfere with host subagent lifecycle.
      }
    })
    if (typeof offStart === 'function') cleanups.push(offStart)

    const offEnd = ctx.on('subagent/end', (info) => {
      try {
        if (!info || typeof info.id !== 'string' || typeof info.parentSessionId !== 'string') return
        const rootId = runner.resolveRootSession(info.parentSessionId) ?? info.parentSessionId
        const existing = store.findNodeByChildSession(rootId, info.id)
        if (!existing || existing.kind !== 'native-subagent') return
        const text = extractMessageText(info.lastAssistantMessage)
        store.upsertNativeSubagent(rootId, {
          childSessionId: info.id,
          providerId: info.provider || 'dsh',
          status: info.stopReason === 'error' ? 'failed' : info.stopReason === 'aborted' ? 'stopped' : 'completed',
          stopReason: info.stopReason ?? 'completed',
          summary: text,
          source: 'host',
        })
        sse?.notifyGraph(rootId)
      } catch {
        // Ignore observer errors.
      }
    })
    if (typeof offEnd === 'function') cleanups.push(offEnd)
  }

  /** Pull current ACP-reported internal subagents into the graph snapshot on demand. */
  const syncAcpDelegations = (sessionId) => {
    if (!acpAdapter || typeof acpAdapter.delegationsOf !== 'function') return
    const items = acpAdapter.delegationsOf(sessionId) ?? []
    for (const item of items) {
      const childKey = item.subSessionId || item.id
      if (!childKey) continue
      store.upsertNativeSubagent(sessionId, {
        childSessionId: `acp:${item.provider}:${childKey}`,
        parentNodeId: 'N0',
        title: item.agentName || item.title || item.provider || 'ACP 子代理',
        providerId: item.provider || 'acp',
        engine: 'acp',
        status: item.status || 'running',
        summary: item.result || item.prompt || '',
        source: 'acp',
      })
    }
  }

  return {
    syncAcpDelegations,
    dispose() {
      for (const fn of cleanups) {
        try { fn() } catch { /* ignore */ }
      }
      cleanups.length = 0
    },
  }
}

function extractMessageText(msg) {
  if (!msg) return ''
  if (typeof msg === 'string') return msg
  if (Array.isArray(msg.content)) {
    return msg.content
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
  }
  return typeof msg.text === 'string' ? msg.text : ''
}
