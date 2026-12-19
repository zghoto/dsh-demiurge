// Visual delegation blueprint canvas (Blueprint-style interactive task tree +
// DAG dependency edges + gray proposal approval + human inbox + continuable chat).

const GRAPH_TAB_ID = 'dsh-demiurge:blueprint'
const GRAPH_TAB_KIND = 'demiurge-blueprint'

const STATUS_TONE = {
  idle: undefined,
  waiting_deps: 'run',
  running: 'run',
  waiting_user: 'warn',
  paused: undefined,
  completed: 'ok',
  failed: 'err',
}

function formatElapsed(startedAt, endedAt) {
  if (!Number.isFinite(startedAt)) return ''
  const end = Number.isFinite(endedAt) ? endedAt : Date.now()
  const sec = Math.max(0, Math.round((end - startedAt) / 100) / 10)
  return sec >= 60 ? `${Math.floor(sec / 60)}m${Math.round(sec % 60)}s` : `${sec}s`
}

function subagentChatUri(parentSessionId, childSessionId) {
  const query = new URLSearchParams({ parent: parentSessionId, mode: 'continuable' })
  return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId)}?${query}`
}

export function BlueprintHeaderAction(props = {}) {
  const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
  const t = typeof props.t === 'function' ? props.t : (key) => key
  const store = sessionId ? getGraphStore(sessionId) : null
  const snap = useSyncExternalStore(
    (listener) => (store ? store.subscribe(listener) : () => {}),
    () => (store ? store.getSnapshot() : EMPTY_GRAPH_STATE),
    () => EMPTY_GRAPH_STATE,
  )
  const stats = snap.graph?.stats
  const running = stats?.running ?? 0
  const total = stats?.total ?? 0
  const pending = (stats?.pendingProposals ?? 0) + (stats?.pendingInbox ?? 0)
  const openAside = typeof props.openAside === 'function' ? props.openAside : null
  if (!openAside) return null

  return h('button', {
    type: 'button',
    'data-demiurge-blueprint-trigger': 'true',
    title: t('graph.openAsideHint'),
    onClick: (event) => { event.stopPropagation(); openAside(sessionId) },
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: 5,
      padding: '3px 8px',
      borderRadius: 7,
      border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3))',
      background: pending > 0 ? 'rgba(217,119,6,.12)' : (running > 0 ? 'rgba(37,99,235,.12)' : 'transparent'),
      color: pending > 0 ? '#d97706' : (running > 0 ? '#2563eb' : 'var(--dsw-alias-label-secondary, inherit)'),
      fontSize: 12,
      cursor: 'pointer',
    },
  },
  h('span', null, t('graph.tabLabel')),
  total > 0 ? h('span', { style: { fontWeight: 600 } }, running > 0 ? `${running}/${total}` : String(total)) : null,
  pending > 0 ? h('span', {
    style: {
      padding: '0 5px',
      borderRadius: 999,
      background: '#d97706',
      color: '#fff',
      fontSize: 10.5,
      fontWeight: 650,
    },
  }, String(pending)) : null)
}

const BaseComponent = React.Component ?? class {}
class BlueprintErrorBoundary extends BaseComponent {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error) {
    try {
      void window.fetch('/api/backend-bridge/client-error', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          seat: 'demiurge-blueprint',
          message: String(error?.message ?? error).slice(0, 600),
          stack: String(error?.stack ?? '').slice(0, 1200),
        }),
      }).catch(() => {})
    } catch { /* ignore reporting errors */ }
  }
  render() {
    if (this.state.error) {
      return h('div', {
        className: 'dshbg-root',
        role: 'alert',
        style: { padding: 16, gap: 10, justifyContent: 'center', alignItems: 'center' },
      },
      h('p', { style: { margin: 0, color: '#dc2626', fontSize: 13 } },
        `委派图谱渲染异常：${String(this.state.error?.message ?? this.state.error)}`),
      h('button', {
        type: 'button',
        className: 'dshbg-btn',
        onClick: () => this.setState({ error: null }),
      }, '重试'))
    }
    return this.props.children
  }
}

export function DelegationBlueprintView(props = {}) {
  const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
  const t = typeof props.t === 'function' ? props.t : (key) => key
  const compact = props.compact === true
  const openNativeChat = typeof props.openNativeChat === 'function' ? props.openNativeChat : null

  useEffect(() => { ensureGraphStyles() }, [])

  const store = sessionId ? getGraphStore(sessionId) : null
  const state = useSyncExternalStore(
    (listener) => (store ? store.subscribe(listener) : () => {}),
    () => (store ? store.getSnapshot() : EMPTY_GRAPH_STATE),
    () => EMPTY_GRAPH_STATE,
  )

  const [selectedId, setSelectedId] = useState('N0')
  const [viewport, setViewport] = useState({ tx: 28, ty: 24, zoom: 1 })
  const [panning, setPanning] = useState(false)
  const [dragState, setDragState] = useState(null) // { nodeId, x, y, drop }
  const [notice, setNotice] = useState('')
  const [busyOp, setBusyOp] = useState('')
  const [showArchive, setShowArchive] = useState(false)
  const [routes, setRoutes] = useState([])
  const [editDraft, setEditDraft] = useState(null)
  const [followUpText, setFollowUpText] = useState('')
  const [noteTarget, setNoteTarget] = useState('')
  const [noteText, setNoteText] = useState('')
  const [noteWantReply, setNoteWantReply] = useState(true)
  const [inboxDrafts, setInboxDrafts] = useState({})
  const [newDepFrom, setNewDepFrom] = useState('')
  const [newDepMode, setNewDepMode] = useState('brief')

  const viewportRef = useRef(null)
  const panStartRef = useRef(null)
  const fittedSessionRef = useRef('')

  // Load available Demiurge routes (Codex + ACP + DSH) once for route dropdowns.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') return undefined
    let cancelled = false
    window.fetch('/api/backend-bridge/agents', { cache: 'no-store', credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload) return
        const list = [{ id: 'dsh', engine: 'dsh', label: t('graph.engine.dsh'), models: [] }]
        for (const agent of payload.agents ?? []) {
          if (!agent?.provider) continue
          list.push({
            id: agent.provider,
            engine: agent.provider === payload.nativeProviderId ? 'codex-native' : 'acp',
            label: agent.label || agent.provider,
            models: Array.isArray(agent.models) ? agent.models : [],
          })
        }
        setRoutes(list)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  const graph = state.graph
  const nodes = graph?.nodes ?? []
  const layoutMode = graph?.layout ?? 'vertical'
  const layout = layoutBlueprint(nodes, layoutMode)

  const selectedNode = nodes.find((node) => node.id === selectedId) ?? nodes[0] ?? null

  // Sync editor draft when selection changes.
  useEffect(() => {
    if (!selectedNode || selectedNode.kind === 'root') {
      setEditDraft(null)
      return
    }
    setEditDraft({
      id: selectedNode.id,
      title: selectedNode.title ?? '',
      brief: selectedNode.brief ?? '',
      prompt: selectedNode.prompt ?? '',
      providerId: selectedNode.route?.providerId ?? 'dsh',
      engine: selectedNode.route?.engine ?? 'dsh',
      model: selectedNode.route?.model ?? '',
      inheritContext: selectedNode.route?.inheritContext === true,
    })
  }, [selectedNode?.id, selectedNode?.updatedAt])

  // Auto-fit once per opened session.
  useEffect(() => {
    if (!graph || fittedSessionRef.current === sessionId) return
    fittedSessionRef.current = sessionId
    const rect = viewportRef.current?.getBoundingClientRect?.()
    if (rect && rect.width > 0 && rect.height > 0) {
      setViewport(fitViewport(layout.width, layout.height, rect.width, rect.height))
    }
  }, [sessionId, Boolean(graph)])

  // Load full output on demand when selecting a finished node.
  useEffect(() => {
    if (!store || !selectedNode || selectedNode.kind === 'root' || !selectedNode.activeVersion) return
    const cacheKey = `${selectedNode.id}:v${selectedNode.activeVersion}`
    if (!state.outputCache[cacheKey]) {
      void store.loadOutput(selectedNode.id, selectedNode.activeVersion).catch(() => {})
    }
  }, [sessionId, selectedNode?.id, selectedNode?.activeVersion, selectedNode?.status])

  if (!sessionId) {
    return h('div', { className: 'dshbg-root', style: { padding: 16 } },
      h('p', { className: 'dshbg-label' }, t('graph.noSession')))
  }

  const runAction = async (label, fn) => {
    setBusyOp(label)
    setNotice('')
    try {
      await fn()
    } catch (error) {
      setNotice(String(error?.message ?? error))
    } finally {
      setBusyOp('')
    }
  }

  const handleFit = () => {
    const rect = viewportRef.current?.getBoundingClientRect?.()
    setViewport(fitViewport(layout.width, layout.height, rect?.width ?? 800, rect?.height ?? 520))
  }

  const handleWheel = (event) => {
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) > 0) {
      event.preventDefault?.()
      const factor = event.deltaY < 0 ? 1.09 : 0.92
      setViewport((cur) => {
        const nextZoom = Math.max(0.25, Math.min(1.8, Math.round(cur.zoom * factor * 100) / 100))
        return { ...cur, zoom: nextZoom }
      })
    }
  }

  const handleViewportPointerDown = (event) => {
    if (event.button !== 0) return
    if (event.target?.closest?.('.dshbg-card') || event.target?.closest?.('.dshbg-proposals')) return
    setPanning(true)
    panStartRef.current = { x: event.clientX, y: event.clientY, tx: viewport.tx, ty: viewport.ty }
  }

  const handleViewportPointerMove = (event) => {
    const start = panStartRef.current
    if (start) {
      const nextTx = Math.round(start.tx + (event.clientX - start.x))
      const nextTy = Math.round(start.ty + (event.clientY - start.y))
      setViewport((cur) => ({ ...cur, tx: nextTx, ty: nextTy }))
      return
    }
    if (dragState) {
      const rect = viewportRef.current?.getBoundingClientRect?.()
      if (!rect) return
      const sx = (event.clientX - rect.left - viewport.tx) / viewport.zoom
      const sy = (event.clientY - rect.top - viewport.ty) / viewport.zoom
      const moved = Math.hypot(sx - dragState.startX, sy - dragState.startY)
      if (!dragState.active && moved < 6) return
      const drop = resolveDropTarget(dragState.nodeId, sx, sy, nodes, layout.positions, layoutMode)
      setDragState({ ...dragState, active: true, x: sx, y: sy, drop })
    }
  }

  const handleViewportPointerUp = () => {
    if (panStartRef.current) {
      panStartRef.current = null
      setPanning(false)
    }
    if (dragState) {
      const { nodeId, drop, active } = dragState
      setDragState(null)
      if (active && drop && store) {
        if (drop.kind === 'reparent') {
          void runAction('move', () => store.mutateNode({ action: 'move', nodeId, parentId: drop.parentId }))
        } else if (drop.kind === 'reorder') {
          void runAction('move', () => store.mutateNode({ action: 'move', nodeId, parentId: drop.parentId, order: drop.order }))
        }
      }
    }
  }

  const addChildUnder = (parentId) => {
    if (!store) return
    void runAction('add', async () => {
      const res = await store.mutateNode({
        action: 'add',
        node: {
          parentId,
          title: t('graph.newTaskTitle'),
          brief: '',
          prompt: '',
          route: { engine: 'dsh', providerId: 'dsh', model: null, inheritContext: false },
          deps: parentId === 'N0' ? [{ from: 'N0', mode: 'brief', order: 0 }] : [{ from: parentId, mode: 'brief', order: 0 }],
        },
      })
      if (res?.result?.id) setSelectedId(res.result.id)
    })
  }

  const saveDraft = () => {
    if (!store || !editDraft) return
    const routeEntry = routes.find((item) => item.id === editDraft.providerId)
    void runAction('save', () => store.mutateNode({
      action: 'update',
      nodeId: editDraft.id,
      patch: {
        title: editDraft.title,
        brief: editDraft.brief,
        prompt: editDraft.prompt,
        route: {
          engine: routeEntry?.engine ?? editDraft.engine ?? 'dsh',
          providerId: editDraft.providerId || 'dsh',
          model: editDraft.model || null,
          inheritContext: editDraft.inheritContext === true,
        },
      },
    }))
  }

  const toggleEdgeMode = (edge) => {
    if (!store) return
    const nextMode = edge.mode === 'full' ? 'brief' : 'full'
    void runAction('dep', () => store.mutateNode({
      action: 'dep-set',
      nodeId: edge.to,
      from: edge.from,
      mode: nextMode,
    }))
  }

  const stats = graph?.stats ?? { total: 0, running: 0, completed: 0, failed: 0, pendingProposals: 0, pendingInbox: 0, concurrency: { running: 0, limit: 3 } }
  const statusLabelOf = (status) => t(`graph.status.${status}`)
  const engineLabelOf = (route) => {
    if (!route || route.engine === 'dsh') return 'DSH'
    if (route.engine === 'codex-native') return 'Codex'
    return route.providerId || 'ACP'
  }

  const routeModels = (providerId) => routes.find((item) => item.id === providerId)?.models ?? []
  const selectedInbox = (graph?.inbox ?? []).filter((item) => item.nodeId === selectedNode?.id && item.status === 'pending')
  const selectedOutputKey = selectedNode?.activeVersion ? `${selectedNode.id}:v${selectedNode.activeVersion}` : ''
  const selectedOutput = selectedOutputKey ? state.outputCache[selectedOutputKey] : null

  return h('section', { className: 'dshbg-root', 'data-demiurge-blueprint': sessionId },
    // ── Toolbar ──
    h('div', { className: 'dshbg-toolbar' },
      h('span', { className: 'dshbg-title' }, t('graph.title')),
      h('span', { className: 'dshbg-pill', 'data-tone': stats.running > 0 ? 'run' : undefined },
        `${t('graph.concurrency')}: ${stats.concurrency?.running ?? stats.running}/${stats.concurrency?.limit ?? 3}`),
      stats.completed > 0 ? h('span', { className: 'dshbg-pill', 'data-tone': 'ok' }, `${t('graph.status.completed')} ${stats.completed}`) : null,
      stats.pendingInbox > 0 ? h('span', { className: 'dshbg-pill', 'data-tone': 'warn' }, `${t('graph.inbox')} ${stats.pendingInbox}`) : null,
      h('span', { style: { flex: 1 } }),
      h('button', {
        type: 'button',
        className: 'dshbg-btn',
        'data-variant': 'primary',
        'data-graph-run-all': 'true',
        disabled: Boolean(busyOp) || stats.total === 0,
        onClick: () => { void runAction('frontier', () => store.run({ action: 'frontier', rootNodeId: 'N0' })) },
      }, t('graph.runAll')),
      h('button', {
        type: 'button',
        className: 'dshbg-btn',
        'data-graph-add-root-child': 'true',
        disabled: Boolean(busyOp),
        onClick: () => addChildUnder(selectedNode?.id ?? 'N0'),
      }, `+ ${t('graph.addNode')}`),
      h('button', {
        type: 'button',
        className: 'dshbg-btn',
        'data-graph-layout': layoutMode,
        onClick: () => { void runAction('layout', () => store.mutateNode({ action: 'layout', layout: layoutMode === 'vertical' ? 'horizontal' : 'vertical' })) },
      }, layoutMode === 'vertical' ? t('graph.layoutHorizontal') : t('graph.layoutVertical')),
      h('button', {
        type: 'button',
        className: 'dshbg-btn',
        onClick: handleFit,
      }, `${Math.round(viewport.zoom * 100)}%`),
      (graph?.archivedNodes?.length ?? 0) > 0 ? h('button', {
        type: 'button',
        className: 'dshbg-btn',
        onClick: () => setShowArchive((v) => !v),
      }, `${t('graph.trash')} (${graph.archivedNodes.length})`) : null),

    notice ? h('div', {
      role: 'alert',
      style: { padding: '5px 12px', fontSize: 12, color: '#dc2626', borderBottom: '1px solid rgba(220,38,38,.25)' },
    }, notice) : null,

    // ── Main body: Canvas + Inspector drawer ──
    h('div', { className: 'dshbg-body' },
      h('div', {
        ref: viewportRef,
        className: 'dshbg-viewport',
        'data-panning': panning ? 'true' : 'false',
        onWheel: handleWheel,
        onPointerDown: handleViewportPointerDown,
        onPointerMove: handleViewportPointerMove,
        onPointerUp: handleViewportPointerUp,
        onPointerLeave: handleViewportPointerUp,
      },
      // Two-layer pan/scale scene
      h('div', {
        className: 'dshbg-pan',
        style: { transform: `translate3d(${viewport.tx}px, ${viewport.ty}px, 0)` },
      },
      h('div', {
        className: 'dshbg-scene',
        style: { width: layout.width, height: layout.height, transform: `scale(${viewport.zoom})` },
      },
      // SVG edge layer
      h('svg', { className: 'dshbg-edges', width: layout.width, height: layout.height },
        layout.treeEdges.map((edge) => h('path', {
          key: edge.id,
          d: edge.d,
          className: 'dshbg-edge',
          'data-kind': 'tree',
          'data-mode': edge.mode,
          'data-highlight': (edge.from === selectedId || edge.to === selectedId) ? 'true' : 'false',
          onClick: (event) => { event.stopPropagation(); toggleEdgeMode(edge) },
        }, h('title', null, edge.mode === 'full' ? t('graph.edgeFullHint') : t('graph.edgeBriefHint')))),
        layout.depEdges.map((edge) => h('path', {
          key: edge.id,
          d: edge.d,
          className: 'dshbg-edge',
          'data-kind': 'dep',
          'data-mode': edge.mode,
          'data-highlight': (edge.from === selectedId || edge.to === selectedId) ? 'true' : 'false',
          onClick: (event) => { event.stopPropagation(); toggleEdgeMode(edge) },
        }, h('title', null, `${edge.from} → ${edge.to} · ${edge.mode === 'full' ? t('graph.edgeFullHint') : t('graph.edgeBriefHint')}`)))),

      // Node cards layer
      nodes.filter((node) => layout.positions.has(node.id)).map((node) => {
        const box = layout.positions.get(node.id)
        const isDragging = dragState?.active === true && dragState?.nodeId === node.id
        const isDropTarget = dragState?.active === true && dragState?.drop?.kind === 'reparent' && dragState.drop.parentId === node.id
        const preview = state.streamPreviews[node.id] || node.latestSummary || node.brief || ''
        const activity = state.streamActivities[node.id] || node.activity || ''
        const elapsed = formatElapsed(node.startedAt, node.endedAt)
        return h('div', {
          key: node.id,
          className: 'dshbg-card',
          'data-node-id': node.id,
          'data-kind': node.kind,
          'data-status': node.status,
          'data-selected': selectedNode?.id === node.id ? 'true' : 'false',
          'data-dragging': isDragging ? 'true' : 'false',
          'data-drop-target': isDropTarget ? 'true' : 'false',
          style: {
            left: isDragging ? Math.round(dragState.x - box.w / 2) : box.x,
            top: isDragging ? Math.round(dragState.y - box.h / 2) : box.y,
            width: box.w,
            minHeight: box.h,
          },
          onClick: (event) => { event.stopPropagation(); setSelectedId(node.id) },
          onDoubleClick: (event) => {
            event.stopPropagation()
            if (node.route?.engine === 'dsh' && node.childSessionId && openNativeChat) {
              openNativeChat(subagentChatUri(sessionId, node.childSessionId))
            }
          },
          onPointerDown: (event) => {
            if (node.kind === 'root' || event.button !== 0 || event.target?.closest?.('button')) return
            event.stopPropagation()
            setSelectedId(node.id)
            setDragState({ nodeId: node.id, active: false, startX: box.cx, startY: box.cy, x: box.cx, y: box.cy, drop: null })
          },
        },
        node.pendingInboxCount > 0 ? h('span', { className: 'dshbg-inboxBadge' }, `${t('graph.waitingShort')} ${node.pendingInboxCount}`) : null,
        h('div', { className: 'dshbg-cardHead' },
          h('span', { className: 'dshbg-dot', 'data-status': node.status }),
          h('span', { className: 'dshbg-cardId' }, node.id),
          h('span', { className: 'dshbg-cardTitle', title: node.title }, node.title),
          node.flag === 1 ? h('span', { style: { color: '#d97706' } }, '★') : null,
          node.flag === 2 ? h('span', { style: { color: '#dc2626' } }, '!') : null),
        h('div', { className: 'dshbg-cardMeta' },
          h('span', { className: 'dshbg-tag' }, engineLabelOf(node.route)),
          node.route?.model ? h('span', { className: 'dshbg-tag' }, node.route.model) : null,
          node.kind !== 'root' ? h('span', null, statusLabelOf(node.status)) : null,
          node.versionCount > 1 ? h('span', null, `v${node.activeVersion}/${node.versionCount}`) : null,
          elapsed ? h('span', { style: { marginLeft: 'auto' } }, elapsed) : null),
        (activity || preview) ? h('div', { className: 'dshbg-cardSummary' }, activity ? `${activity} · ${preview}` : preview) : null,
        h('button', {
          type: 'button',
          className: 'dshbg-addChild',
          title: t('graph.addChild'),
          'aria-label': t('graph.addChild'),
          onClick: (event) => { event.stopPropagation(); addChildUnder(node.id) },
        }, '+'))
      }))),

      // Pending AI proposals (gray preview overlay)
      (graph?.proposals?.length ?? 0) > 0 ? h('div', { className: 'dshbg-proposals', 'data-graph-proposals': 'true' },
        graph.proposals.map((proposal) => h('div', { key: proposal.id, className: 'dshbg-proposalCard' },
          h('div', { className: 'dshbg-row' },
            h('strong', { style: { fontSize: 12.5 } }, `${proposal.id} · ${proposal.title}`),
            h('span', { className: 'dshbg-pill', 'data-tone': 'warn', style: { marginLeft: 'auto' } }, t('graph.proposalPending'))),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, color: 'var(--dsw-alias-label-secondary, #64748b)' } },
            (proposal.ops ?? []).map((op, index) => h('div', { key: op.key || index },
              `• [${op.action}] ${op.title} (${op.route?.providerId ?? 'dsh'}${op.route?.model ? '/' + op.route.model : ''})`))),
          h('div', { className: 'dshbg-row' },
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': 'primary',
              disabled: Boolean(busyOp),
              onClick: () => { void runAction('confirm', () => store.resolveProposal({ action: 'confirm', proposalId: proposal.id, runNow: true })) },
            }, t('graph.proposalConfirmRun')),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              disabled: Boolean(busyOp),
              onClick: () => { void runAction('confirm', () => store.resolveProposal({ action: 'confirm', proposalId: proposal.id, runNow: false })) },
            }, t('graph.proposalConfirm')),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': 'danger',
              disabled: Boolean(busyOp),
              onClick: () => { void runAction('retract', () => store.resolveProposal({ action: 'retract', proposalId: proposal.id })) },
            }, t('graph.proposalRetract')))))) : null),

      // ── Right Inspector Drawer ──
      !compact && selectedNode ? h('aside', { className: 'dshbg-drawer', 'data-graph-inspector': selectedNode.id },
        h('div', { className: 'dshbg-row' },
          h('strong', { style: { fontSize: 13 } }, `${selectedNode.id} · ${selectedNode.title}`),
          h('span', { className: 'dshbg-pill', 'data-tone': STATUS_TONE[selectedNode.status], style: { marginLeft: 'auto' } },
            selectedNode.kind === 'root' ? t('graph.rootLabel') : statusLabelOf(selectedNode.status))),

        // Action bar for task nodes
        selectedNode.kind !== 'root' ? h('div', { className: 'dshbg-row' },
          selectedNode.status === 'running' || selectedNode.status === 'waiting_deps'
            ? h('button', {
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': 'danger',
              disabled: Boolean(busyOp),
              onClick: () => { void runAction('stop', () => store.run({ action: 'stop', nodeId: selectedNode.id })) },
            }, t('graph.stop'))
            : h('button', {
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': 'primary',
              disabled: Boolean(busyOp),
              onClick: () => { void runAction('start', () => store.run({ action: 'start', nodeId: selectedNode.id, force: true })) },
            }, selectedNode.versionCount > 0 ? t('graph.resume') : t('graph.start')),
          selectedNode.versionCount > 0 && selectedNode.status !== 'running'
            ? h('button', {
              type: 'button',
              className: 'dshbg-btn',
              disabled: Boolean(busyOp),
              onClick: () => { void runAction('rerun', () => store.run({ action: 'rerun', nodeId: selectedNode.id, force: true })) },
            }, t('graph.newVersion'))
            : null,
          selectedNode.route?.engine === 'dsh' && selectedNode.childSessionId && openNativeChat
            ? h('button', {
              type: 'button',
              className: 'dshbg-btn',
              onClick: () => openNativeChat(subagentChatUri(sessionId, selectedNode.childSessionId)),
            }, t('graph.openChat'))
            : null,
          h('button', {
            type: 'button',
            className: 'dshbg-btn',
            'data-variant': 'danger',
            style: { marginLeft: 'auto' },
            disabled: Boolean(busyOp),
            onClick: () => {
              void runAction('archive', async () => {
                await store.mutateNode({ action: 'archive', nodeId: selectedNode.id })
                setSelectedId('N0')
              })
            },
          }, t('graph.delete'))) : null,

        // Pending inbox items for this node
        selectedInbox.length > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 8, border: '1px solid rgba(217,119,6,.4)', background: 'rgba(217,119,6,.06)' } },
          h('span', { className: 'dshbg-label', style: { color: '#d97706' } }, t('graph.inboxPending')),
          selectedInbox.map((item) => h('div', { key: item.id, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
            h('div', { style: { fontSize: 12 } }, item.text),
            h('div', { className: 'dshbg-row' },
              h('input', {
                className: 'dshbg-input',
                style: { flex: 1 },
                placeholder: t('graph.inboxReplyPlaceholder'),
                value: inboxDrafts[item.id] ?? '',
                onChange: (event) => setInboxDrafts((cur) => ({ ...cur, [item.id]: event.target.value })),
              }),
              h('button', {
                type: 'button',
                className: 'dshbg-btn',
                'data-variant': 'primary',
                disabled: !(inboxDrafts[item.id] ?? '').trim() || Boolean(busyOp),
                onClick: () => {
                  const ans = (inboxDrafts[item.id] ?? '').trim()
                  void runAction('inbox', async () => {
                    await store.answerInbox({ inboxId: item.id, answer: ans })
                    setInboxDrafts((cur) => ({ ...cur, [item.id]: '' }))
                  })
                },
              }, t('graph.reply')))))) : null,

        // Node editor fields
        editDraft ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
          h('label', { className: 'dshbg-field' },
            h('span', { className: 'dshbg-label' }, t('graph.fieldTitle')),
            h('input', {
              className: 'dshbg-input',
              value: editDraft.title,
              onChange: (event) => setEditDraft({ ...editDraft, title: event.target.value }),
            })),
          h('label', { className: 'dshbg-field' },
            h('span', { className: 'dshbg-label' }, t('graph.fieldRoute')),
            h('select', {
              className: 'dshbg-select',
              value: editDraft.providerId,
              onChange: (event) => {
                const nextId = event.target.value
                const found = routes.find((r) => r.id === nextId)
                setEditDraft({ ...editDraft, providerId: nextId, engine: found?.engine ?? 'dsh', model: '' })
              },
            },
            (routes.length > 0 ? routes : [{ id: 'dsh', label: 'DSH' }]).map((route) => h('option', { key: route.id, value: route.id }, route.label)))),
          routeModels(editDraft.providerId).length > 0 ? h('label', { className: 'dshbg-field' },
            h('span', { className: 'dshbg-label' }, t('graph.fieldModel')),
            h('select', {
              className: 'dshbg-select',
              value: editDraft.model,
              onChange: (event) => setEditDraft({ ...editDraft, model: event.target.value }),
            },
            h('option', { value: '' }, t('agents.default')),
            routeModels(editDraft.providerId).map((m) => h('option', { key: m.id, value: m.id }, m.name || m.id)))) : null,
          h('label', { className: 'dshbg-field' },
            h('span', { className: 'dshbg-label' }, t('graph.fieldPrompt')),
            h('textarea', {
              className: 'dshbg-textarea',
              value: editDraft.prompt,
              onChange: (event) => setEditDraft({ ...editDraft, prompt: event.target.value }),
            })),
          h('div', { className: 'dshbg-row' },
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              disabled: Boolean(busyOp),
              onClick: saveDraft,
            }, t('settings.save')),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              onClick: () => { void runAction('flag', () => store.mutateNode({ action: 'update', nodeId: selectedNode.id, patch: { flag: ((selectedNode.flag ?? 0) + 1) % 3 } })) },
            }, t('graph.toggleFlag')))) : null,

        // Dependency edges editor
        selectedNode.kind !== 'root' ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5 } },
          h('span', { className: 'dshbg-label' }, t('graph.deps')),
          (selectedNode.deps ?? []).map((dep) => h('div', { key: dep.from, className: 'dshbg-row', style: { fontSize: 12 } },
            h('span', null, `${dep.from} (${dep.mode === 'full' ? t('graph.modeFull') : t('graph.modeBrief')})`),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              onClick: () => { void runAction('dep', () => store.mutateNode({ action: 'dep-set', nodeId: selectedNode.id, from: dep.from, mode: dep.mode === 'full' ? 'brief' : 'full' })) },
            }, t('graph.switchMode')),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': 'danger',
              onClick: () => { void runAction('dep', () => store.mutateNode({ action: 'dep-remove', nodeId: selectedNode.id, from: dep.from })) },
            }, '×'))),
          h('div', { className: 'dshbg-row' },
            h('select', {
              className: 'dshbg-select',
              style: { flex: 1 },
              value: newDepFrom,
              onChange: (event) => setNewDepFrom(event.target.value),
            },
            h('option', { value: '' }, t('graph.addDepPlaceholder')),
            nodes.filter((n) => n.id !== selectedNode.id).map((n) => h('option', { key: n.id, value: n.id }, `${n.id} · ${n.title}`))),
            h('select', {
              className: 'dshbg-select',
              style: { width: 84 },
              value: newDepMode,
              onChange: (event) => setNewDepMode(event.target.value),
            },
            h('option', { value: 'brief' }, t('graph.modeBrief')),
            h('option', { value: 'full' }, t('graph.modeFull'))),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              disabled: !newDepFrom || Boolean(busyOp),
              onClick: () => {
                void runAction('dep', async () => {
                  await store.mutateNode({ action: 'dep-set', nodeId: selectedNode.id, from: newDepFrom, mode: newDepMode })
                  setNewDepFrom('')
                })
              },
            }, '+'))) : null,

        // Version selector + output preview + continuable follow-up
        selectedNode.kind !== 'root' && selectedNode.versionCount > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
          h('div', { className: 'dshbg-row' },
            h('span', { className: 'dshbg-label' }, t('graph.versions')),
            (selectedNode.versions ?? []).map((ver) => h('button', {
              key: ver.v,
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': ver.v === selectedNode.activeVersion ? 'primary' : undefined,
              onClick: () => { void runAction('ver', () => store.mutateNode({ action: 'version', nodeId: selectedNode.id, v: ver.v })) },
            }, `v${ver.v}`))),
          selectedNode.latestError ? h('pre', { className: 'dshbg-pre', style: { color: '#dc2626' } }, selectedNode.latestError) : null,
          h('pre', { className: 'dshbg-pre' },
            state.streamPreviews[selectedNode.id] || selectedOutput?.output || selectedNode.latestSummary || t('graph.noOutput')),
          h('div', { className: 'dshbg-row' },
            h('input', {
              className: 'dshbg-input',
              style: { flex: 1 },
              placeholder: t('graph.followUpPlaceholder'),
              value: followUpText,
              onChange: (event) => setFollowUpText(event.target.value),
            }),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              'data-variant': 'primary',
              disabled: !followUpText.trim() || Boolean(busyOp),
              onClick: () => {
                const text = followUpText.trim()
                void runAction('followup', async () => {
                  await store.run({ action: 'followup', nodeId: selectedNode.id, text })
                  setFollowUpText('')
                })
              },
            }, t('graph.send')))) : null,

        // Cross-node pass note
        nodes.length > 2 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2))', paddingTop: 8 } },
          h('span', { className: 'dshbg-label' }, t('graph.passNote')),
          h('div', { className: 'dshbg-row' },
            h('select', {
              className: 'dshbg-select',
              style: { flex: 1 },
              value: noteTarget,
              onChange: (event) => setNoteTarget(event.target.value),
            },
            h('option', { value: '' }, t('graph.noteTargetPlaceholder')),
            nodes.filter((n) => n.kind !== 'root' && n.id !== selectedNode.id).map((n) => h('option', { key: n.id, value: n.id }, `${n.id} · ${n.title}`))),
            h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5 } },
              h('input', { type: 'checkbox', checked: noteWantReply, onChange: (event) => setNoteWantReply(event.target.checked) }),
              t('graph.wantReply'))),
          h('div', { className: 'dshbg-row' },
            h('input', {
              className: 'dshbg-input',
              style: { flex: 1 },
              placeholder: t('graph.notePlaceholder'),
              value: noteText,
              onChange: (event) => setNoteText(event.target.value),
            }),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              disabled: !noteTarget || !noteText.trim() || Boolean(busyOp),
              onClick: () => {
                const text = noteText.trim()
                void runAction('note', async () => {
                  await store.sendNote({ from: selectedNode.id, to: noteTarget, text, reply: noteWantReply })
                  setNoteText('')
                })
              },
            }, t('graph.sendNote')))) : null,

        // Trash restore drawer
        showArchive && (graph?.archivedNodes?.length ?? 0) > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2))', paddingTop: 8 } },
          h('span', { className: 'dshbg-label' }, t('graph.trash')),
          graph.archivedNodes.map((item) => h('div', { key: item.id, className: 'dshbg-row', style: { fontSize: 12 } },
            h('span', { style: { flex: 1 } }, `${item.id} · ${item.title}`),
            h('button', {
              type: 'button',
              className: 'dshbg-btn',
              onClick: () => { void runAction('restore', () => store.mutateNode({ action: 'restore', nodeId: item.id })) },
            }, t('graph.restore'))))) : null) : null))
}
