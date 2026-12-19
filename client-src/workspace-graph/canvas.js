// Main Workspace Graph v2 canvas component (project-scoped multi-agent session canvas).
//
// Integrates:
//   - P0: auto workspace switching, 1 real DSH session = 1 card, drag/pan/zoom, openSession
//   - P1: port drag-to-connect (dashed brief default), click edge pill to toggle solid full,
//         freshness indicator + one-click inject sync, cross-project reference & delegation
//   - P2: fan-out multi-model create modal, worktree badge, CanvasGroup frames, Working filter
//   - P3: lazy L2 turn rail (collapsible >6 turns), one-click fork from any turn,
//         floating multi-turn cross-session composer bar

const WSG_CARD_W = 248
const WSG_CARD_H = 112

const WsgBaseComponent = (typeof React !== 'undefined' && React && React.Component) ? React.Component : class {}
export class WsgErrorBoundary extends WsgBaseComponent {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error, info) {
    try {
      void window.fetch('/api/backend-bridge/client-error', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          seat: 'WorkspaceOrchestrationView',
          message: String(error?.message ?? error).slice(0, 600),
          stack: String(error?.stack ?? info?.componentStack ?? '').slice(0, 1200),
        }),
      }).catch(() => {})
    } catch { /* ignore */ }
  }
  render() {
    if (this.state?.error) {
      return h('div', { style: { padding: '16px', fontSize: '12px', color: '#b91c1c' } },
        h('div', { style: { fontWeight: 600, marginBottom: '6px' } }, `编排画布渲染异常：${String(this.state.error?.message ?? this.state.error)}`),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          onClick: () => this.setState({ error: null }),
        }, '重试'),
      )
    }
    return this.props?.children ?? null
  }
}

export function WorkspaceCanvasHeaderAction({ openAside }) {
  return h('button', {
    type: 'button',
    onClick: (event) => {
      event?.stopPropagation?.()
      openAside?.()
    },
    title: '在右侧分屏打开编排画布',
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      height: '26px',
      padding: '0 9px',
      borderRadius: '7px',
      border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3))',
      background: 'var(--dsw-alias-bg-base, transparent)',
      color: 'var(--dsw-alias-label-primary, inherit)',
      fontSize: '12px',
      fontWeight: 500,
      cursor: 'pointer',
      whiteSpace: 'nowrap',
    },
  },
  h(WorkspaceCanvasNavIcon),
  h('span', null, '编排画布'),
  )
}

function wsgBezierPath(x1, y1, x2, y2) {
  const dx = Math.max(48, Math.abs(x2 - x1) * 0.45)
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

function wsgDeriveCurrentWorkspaceId(useWorkspacesHook, useSessionsHook, fallbackProjects) {
  let wsItems = []
  let sessById = {}
  try {
    if (typeof useWorkspacesHook === 'function') {
      wsItems = useWorkspacesHook((s) => s?.items ?? []) || []
    }
  } catch { wsItems = [] }
  try {
    if (typeof useSessionsHook === 'function') {
      sessById = useSessionsHook((s) => s?.byId ?? {}) || {}
    }
  } catch { sessById = {} }

  const rows = Object.values(sessById || {})
  let current = rows.find((r) => (r?.retainedBy?.mainView ?? 0) > 0) || null
  // Walk up parentId for subagent/side sessions.
  let guard = 0
  while (current?.parentId && sessById[current.parentId] && guard++ < 6) {
    current = sessById[current.parentId]
  }
  const currentSessionId = current?.id || null
  let workspaceId = null
  if (currentSessionId && wsItems.length > 0) {
    const found = wsItems.find((w) => Array.isArray(w.sessionIds) && w.sessionIds.includes(currentSessionId))
    if (found) workspaceId = found.workspaceId
    else if (current?.cwd) {
      const norm = String(current.cwd).replace(/\\/g, '/').replace(/\/+$/, '')
      const byPath = wsItems.find((w) => String(w.path || '').replace(/\\/g, '/').replace(/\/+$/, '') === norm)
      if (byPath) workspaceId = byPath.workspaceId
    }
  }
  if (!workspaceId && wsItems.length > 0) workspaceId = wsItems[0].workspaceId
  if (!workspaceId && fallbackProjects.length > 0) workspaceId = fallbackProjects[0].workspaceId
  return { workspaceId, currentSessionId, wsItems }
}

export function WorkspaceCanvasNavIcon() {
  return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
    h('rect', { x: 1.5, y: 2, width: 4.5, height: 4, rx: 1 }),
    h('rect', { x: 10, y: 2, width: 4.5, height: 4, rx: 1 }),
    h('rect', { x: 5.75, y: 10, width: 4.5, height: 4, rx: 1 }),
    h('path', { d: 'M6 4h4M3.75 6v2.2L8 10M12.25 6v2.2L8 10' }),
  )
}

export function WorkspaceOrchestrationView(props) {
  const {
    openSession,
    openNativeAside,
    getSessionsSvc,
    sessionsSvc,
    modelDirectories,
    SessionProvider,
    renderSlot,
    childSlotName,
    useProjection,
    t,
    useWorkspaces,
    useSessions,
    sessionId: propSessionId,
    compact = false,
  } = props || {}
  const [projects, setProjects] = useState([])
  const [preferredWs, setPreferredWs] = useState(() => getPreferredWorkspaceId())
  const [lockedWsId, setLockedWsId] = useState('')
  const [filterMode, setFilterMode] = useState('all')
  const [viewport, setViewport] = useState({ tx: 24, ty: 24, scale: 1 })
  const [selectedNodeId, setSelectedNodeId] = useState(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState(null)
  const [inspectorPinned, setInspectorPinned] = useState(false)
  const [previewText, setPreviewText] = useState('')
  const [showCrossModal, setShowCrossModal] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [toast, setToast] = useState('')
  const [panning, setPanning] = useState(false)
  const [dragLink, setDragLink] = useState(null) // { fromId, x1, y1, x2, y2 }
  const [expandedTurns, setExpandedTurns] = useState({}) // nodeId -> boolean
  const [expandedMiddle, setExpandedMiddle] = useState({}) // nodeId -> boolean
  const [turnsCache, setTurnsCache] = useState({}) // sessionId -> Turn[]
  const [turnsLoading, setTurnsLoading] = useState({}) // sessionId -> boolean
  const [pickedTurns, setPickedTurns] = useState({}) // `${sessionId}:${turn}` -> { sessionId, workspaceId, title, turn }
  const [composePrompt, setComposePrompt] = useState('')
  const [composing, setComposing] = useState(false)
  const [localCoords, setLocalCoords] = useState({}) // nodeId -> { x, y } during drag

  const panStartRef = useRef(null)
  const nodeDragRef = useRef(null)
  const linkDragRef = useRef(null)
  const toastTimerRef = useRef(null)
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport

  const showToast = (msg) => {
    setToast(msg)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(''), 2600)
  }

  useEffect(() => {
    ensureWorkspaceGraphStyles()
    let alive = true
    fetchWorkspaceProjects(false).then((list) => { if (alive) setProjects(list) }).catch(() => {})
    const unsub = subscribePreferredWorkspace(() => {
      const next = getPreferredWorkspaceId()
      setPreferredWs(next)
      if (next) setLockedWsId(next)
    })
    return () => {
      alive = false
      unsub()
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const { workspaceId: autoWsId, currentSessionId: activeMainSessionId, wsItems } = wsgDeriveCurrentWorkspaceId(useWorkspaces, useSessions, projects)
  let hostSessionsById = {}
  try {
    if (typeof useSessions === 'function') hostSessionsById = useSessions((s) => s?.byId ?? {}) || {}
  } catch { hostSessionsById = {} }
  const resolveNodeTitle = (node) => {
    if (node?.alias) return node.alias
    const liveTitle = node?.sessionId ? (hostSessionsById[node.sessionId]?.displayTitle || hostSessionsById[node.sessionId]?.title) : ''
    if (liveTitle && typeof liveTitle === 'string' && liveTitle.trim()) return liveTitle.trim()
    return node?.title || node?.sessionId || ''
  }
  const currentSessionId = propSessionId || activeMainSessionId || null
  const activeWorkspaceId = lockedWsId || preferredWs || autoWsId || ''

  // Instant zero-latency project options from host `useWorkspaces` before backend responds.
  const projectOptions = useMemo(() => {
    if (projects.length > 0) return projects
    return (wsItems || []).map((w) => ({
      workspaceId: w.workspaceId,
      title: w.title || w.path || w.workspaceId,
      path: w.path || '',
      sessionCount: Array.isArray(w.sessionIds) ? w.sessionIds.length : 0,
      sessions: [],
    }))
  }, [projects, wsItems])

  const activeWsTitle = useMemo(() => {
    const found = projectOptions.find((p) => p.workspaceId === activeWorkspaceId)
    return found?.title || '当前项目'
  }, [projectOptions, activeWorkspaceId])

  const store = useMemo(() => (activeWorkspaceId ? getWorkspaceGraphStore(activeWorkspaceId) : null), [activeWorkspaceId])
  const [storeState, setStoreState] = useState(() => (store ? store.getSnapshot() : { status: 'idle', error: '', snapshot: null }))

  useEffect(() => {
    if (!store) return undefined
    setStoreState(store.getSnapshot())
    return store.subscribe(() => setStoreState(store.getSnapshot()))
  }, [store])

  const snapshot = storeState?.snapshot || null
  // Instant zero-latency fallback nodes from host memory while backend loads coordinates/edges.
  const allNodes = useMemo(() => {
    if (snapshot?.nodes && snapshot.nodes.length > 0) return snapshot.nodes
    const ws = (wsItems || []).find((w) => w.workspaceId === activeWorkspaceId)
    if (!ws || !Array.isArray(ws.sessionIds)) return snapshot?.nodes || []
    return ws.sessionIds
      .map((sid) => hostSessionsById[sid])
      .filter((s) => s && s.origin !== 'subagent' && s.origin !== 'side')
      .map((s, idx) => ({
        id: `sess:${s.id}`,
        kind: 'session',
        sessionId: s.id,
        sourceWorkspaceId: ws.workspaceId,
        sourceWorkspaceTitle: ws.title || activeWsTitle,
        title: s.displayTitle || s.title || s.id.slice(0, 12),
        x: 48 + (idx % 3) * 300,
        y: 48 + Math.floor(idx / 3) * 176,
        hiddenOnCanvas: false,
        role: 'general',
        isolation: 'shared',
        status: s.running ? 'running' : 'idle',
        provider: s.provider || 'dsh',
        model: s.model || null,
      }))
  }, [snapshot, wsItems, activeWorkspaceId, hostSessionsById, activeWsTitle])
  const allEdges = snapshot?.edges || []
  const allGroups = snapshot?.groups || []

  const nodesById = useMemo(() => {
    const map = new Map()
    for (const n of allNodes) map.set(n.id, n)
    return map
  }, [allNodes])

  const visibleNodes = useMemo(() => {
    return allNodes.filter((n) => {
      if (n.hiddenOnCanvas) return false
      if (filterMode === 'working') return n.status === 'running'
      if (filterMode === 'external') return n.kind === 'external-session'
      return true
    })
  }, [allNodes, filterMode])

  const visibleIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes])
  const visibleEdges = useMemo(() => allEdges.filter((e) => visibleIdSet.has(e.from) && visibleIdSet.has(e.to)), [allEdges, visibleIdSet])

  const getNodePos = (node) => localCoords[node.id] || { x: node.x || 0, y: node.y || 0 }

  // Convert screen pointer coords to canvas stage coordinates.
  const screenToStage = (clientX, clientY, rect) => {
    const vp = viewportRef.current
    return {
      x: (clientX - rect.left - vp.tx) / vp.scale,
      y: (clientY - rect.top - vp.ty) / vp.scale,
    }
  }

  const onViewportPointerDown = (e) => {
    if (e.button !== 0) return
    if (e.target.closest('.dshwg-node') || e.target.closest('.dshwg-edge-pill') || e.target.closest('.dshwg-composer-bar')) return
    if (!inspectorPinned) {
      setSelectedNodeId(null)
      setSelectedEdgeId(null)
      setPreviewText('')
    }
    panStartRef.current = { x: e.clientX, y: e.clientY, tx: viewportRef.current.tx, ty: viewportRef.current.ty }
    setPanning(true)
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }

  const finalizePointerInteraction = (clientX = null, clientY = null) => {
    if (panStartRef.current) {
      panStartRef.current = null
      setPanning(false)
    }
    const drag = nodeDragRef.current
    if (drag) {
      nodeDragRef.current = null
      if (drag.moved && store) {
        const { nodeId, lastX, lastY } = drag
        setLocalCoords((prev) => {
          const next = { ...prev }
          delete next[nodeId]
          return next
        })
        store.nodeAction({ action: 'move', nodeId, x: lastX, y: lastY }).catch((err) => showToast(String(err?.message ?? err)))
      }
    }
    const link = linkDragRef.current
    if (link) {
      linkDragRef.current = null
      setDragLink(null)
      if (clientX !== null && clientY !== null) {
        const hitEl = typeof document !== 'undefined' ? document.elementFromPoint(clientX, clientY) : null
        const targetNodeEl = hitEl?.closest?.('.dshwg-node')
        const toNodeId = targetNodeEl?.getAttribute?.('data-node-id')
        if (toNodeId && toNodeId !== link.fromId && store) {
          store.edgeAction({ action: 'connect', from: link.fromId, to: toNodeId, mode: 'brief', injectNow: true })
            .then(() => showToast('已建立虚线（简介）连线并静默注入'))
            .catch((err) => showToast(String(err?.message ?? err)))
        }
      }
    }
  }

  // Always release active drag/pan/link even if pointerup happens over the newly opened right panel or outside the window.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onGlobalUp = (e) => {
      if (panStartRef.current || nodeDragRef.current || linkDragRef.current) {
        finalizePointerInteraction(e?.clientX ?? null, e?.clientY ?? null)
      }
    }
    const onBlur = () => finalizePointerInteraction(null, null)
    window.addEventListener('pointerup', onGlobalUp, true)
    window.addEventListener('pointercancel', onGlobalUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('pointerup', onGlobalUp, true)
      window.removeEventListener('pointercancel', onGlobalUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [store])

  const onViewportPointerMove = (e) => {
    // Safety net: if mouse button is no longer pressed, stop sticky drag immediately.
    if ((panStartRef.current || nodeDragRef.current || linkDragRef.current) && e.buttons === 0) {
      finalizePointerInteraction(null, null)
      return
    }
    const pan = panStartRef.current
    if (pan) {
      const nextTx = pan.tx + (e.clientX - pan.x)
      const nextTy = pan.ty + (e.clientY - pan.y)
      setViewport((prev) => ({ ...prev, tx: nextTx, ty: nextTy }))
      return
    }
    const drag = nodeDragRef.current
    if (drag) {
      const dx = (e.clientX - drag.startX) / viewportRef.current.scale
      const dy = (e.clientY - drag.startY) / viewportRef.current.scale
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= 5) {
        drag.moved = true
      }
      if (drag.moved) {
        const nextX = Math.round(drag.origX + dx)
        const nextY = Math.round(drag.origY + dy)
        drag.lastX = nextX
        drag.lastY = nextY
        setLocalCoords((prev) => ({ ...prev, [drag.nodeId]: { x: nextX, y: nextY } }))
      }
      return
    }
    const link = linkDragRef.current
    if (link) {
      const rect = e.currentTarget.getBoundingClientRect()
      const pt = screenToStage(e.clientX, e.clientY, rect)
      setDragLink({ ...link, x2: pt.x, y2: pt.y })
    }
  }

  const onViewportPointerUp = (e) => {
    finalizePointerInteraction(e.clientX, e.clientY)
  }

  const onWheel = (e) => {
    if (e.target?.closest?.('.dshwg-turns-rail, .dshwg-inspector, .dshwg-modal, .dshwg-composer-bar')) return
    const delta = e.deltaY > 0 ? 0.92 : 1.08
    setViewport((prev) => ({
      ...prev,
      scale: Math.max(0.35, Math.min(2.0, Number((prev.scale * delta).toFixed(2)))),
    }))
  }

  const startNodeDrag = (e, node) => {
    if (e.button !== 0 || e.target.closest('button') || e.target.closest('input') || e.target.closest('.dshwg-port') || e.target.closest('.dshwg-turns-rail')) return
    const pos = getNodePos(node)
    nodeDragRef.current = {
      nodeId: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      lastX: pos.x,
      lastY: pos.y,
      moved: false,
    }
    setSelectedNodeId(node.id)
    setSelectedEdgeId(null)
    setPreviewText('')
  }

  const startPortLink = (e, node) => {
    e.stopPropagation()
    const pos = getNodePos(node)
    const link = {
      fromId: node.id,
      x1: pos.x + WSG_CARD_W,
      y1: pos.y + WSG_CARD_H / 2,
      x2: pos.x + WSG_CARD_W + 24,
      y2: pos.y + WSG_CARD_H / 2,
    }
    linkDragRef.current = link
    setDragLink(link)
  }

  const handleToggleEdgeMode = async (edge, targetMode = null) => {
    if (!store) return
    try {
      const next = targetMode || (edge.mode === 'full' ? 'brief' : 'full')
      await store.edgeAction({ action: 'toggle-mode', from: edge.from, to: edge.to, mode: next })
      setPreviewText('')
      // Auto-sync silently so the target session immediately receives the new brief/full payload.
      const syncRes = await store.edgeAction({ action: 'sync', from: edge.from, to: edge.to, wake: false })
      const bytes = syncRes?.result?.bytes ?? 0
      showToast(next === 'full' ? `已切换为实线（全文）并同步 (${bytes} B)` : `已切换为虚线（简介）并同步 (${bytes} B)`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    }
  }

  const handleSyncEdge = async (edge, wake = false) => {
    if (!store) return
    try {
      const res = await store.edgeAction({ action: 'sync', from: edge.from, to: edge.to, wake })
      const bytes = res?.result?.bytes ?? 0
      showToast(wake ? `已同步并唤醒目标 (${bytes} B)` : `已静默注入上下文 (${bytes} B)`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    }
  }

  const handlePreviewEdge = async (edge) => {
    if (!store) return
    try {
      const res = await store.edgeAction({ action: 'preview', from: edge.from, to: edge.to })
      setPreviewText(res?.preview?.text || '（无内容）')
    } catch (err) {
      showToast(String(err?.message ?? err))
    }
  }

  const handleToggleTurns = async (node) => {
    if (!node.sessionId) return
    const nextOpen = !expandedTurns[node.id]
    setExpandedTurns((prev) => ({ ...prev, [node.id]: nextOpen }))
    if (nextOpen && !turnsCache[node.sessionId] && !turnsLoading[node.sessionId]) {
      setTurnsLoading((prev) => ({ ...prev, [node.sessionId]: true }))
      try {
        const turns = await fetchSessionTurns(node.sessionId)
        setTurnsCache((prev) => ({ ...prev, [node.sessionId]: turns }))
      } catch (err) {
        showToast(String(err?.message ?? err))
      } finally {
        setTurnsLoading((prev) => ({ ...prev, [node.sessionId]: false }))
      }
    }
  }

  const handleForkTurn = async (node, turn) => {
    if (!store || !node.sessionId) return
    try {
      await store.forkTurn({
        sessionId: node.sessionId,
        atSeq: turn.endSeq,
        title: `${node.title.slice(0, 18)} · 从第${turn.turn}轮分叉`,
      })
      showToast(`已从第 ${turn.turn} 轮分叉创建真实新会话`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    }
  }

  const togglePickTurn = (node, turn) => {
    const key = `${node.sessionId}:${turn.turn}`
    setPickedTurns((prev) => {
      const next = { ...prev }
      if (next[key]) delete next[key]
      else next[key] = { sessionId: node.sessionId, workspaceId: node.sourceWorkspaceId || activeWorkspaceId, title: node.alias || node.title, turn: turn.turn }
      return next
    })
  }

  const pickedList = Object.values(pickedTurns)
  const handleComposeSubmit = async () => {
    if (!store || pickedList.length === 0) return
    setComposing(true)
    try {
      const bySession = new Map()
      for (const item of pickedList) {
        const entry = bySession.get(item.sessionId) || { sessionId: item.sessionId, workspaceId: item.workspaceId, mode: 'full', turns: [] }
        entry.turns.push(item.turn)
        bySession.set(item.sessionId, entry)
      }
      await store.composeTurns({
        title: `组合上下文 (${bySession.size} 会话)`,
        prompt: composePrompt.trim(),
        selections: [...bySession.values()],
      })
      setPickedTurns({})
      setComposePrompt('')
      showToast('已组合所选轮次并创建全新真实会话')
    } catch (err) {
      showToast(String(err?.message ?? err))
    } finally {
      setComposing(false)
    }
  }

  const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) : null
  const selectedEdge = selectedEdgeId ? allEdges.find((e) => e.id === selectedEdgeId) : null
  const staleCount = snapshot?.stats?.staleEdges ?? 0

  // Compute bounding boxes for CanvasGroup frames.
  const groupBoxes = useMemo(() => {
    const boxes = []
    for (const grp of allGroups) {
      const members = visibleNodes.filter((n) => n.groupId === grp.id)
      if (members.length === 0) continue
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
      for (const m of members) {
        const p = getNodePos(m)
        minX = Math.min(minX, p.x)
        minY = Math.min(minY, p.y)
        maxX = Math.max(maxX, p.x + WSG_CARD_W)
        maxY = Math.max(maxY, p.y + WSG_CARD_H)
      }
      boxes.push({ ...grp, x: minX - 18, y: minY - 22, w: maxX - minX + 36, h: maxY - minY + 38 })
    }
    return boxes
  }, [allGroups, visibleNodes, localCoords])

  return h('div', { className: 'dshwg-root' },
    // Top Toolbar
    h('div', { className: 'dshwg-toolbar' },
      h('select', {
        className: 'dshwg-select',
        value: activeWorkspaceId,
        onChange: (e) => { setLockedWsId(e.target.value); setPreferredWorkspaceId(e.target.value) },
      },
      projectOptions.length === 0
        ? h('option', { value: activeWorkspaceId }, '加载项目中…')
        : projectOptions.map((p) => h('option', { key: p.workspaceId, value: p.workspaceId }, `${p.title} (${p.sessionCount})`)),
      ),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        'data-variant': 'primary',
        onClick: () => setShowCreateModal(true),
      }, '+ 新建/委派会话'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        onClick: async () => {
          const list = await fetchWorkspaceProjects(true).catch(() => projects)
          setProjects(list)
          setShowCrossModal(true)
        },
      }, '+ 跨项目会话'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        onClick: () => store?.nodeAction({ action: 'auto-layout', mode: 'dag-lr' }),
      }, '自动整理'),
      staleCount > 0 ? h('button', {
        type: 'button',
        className: 'dshwg-btn',
        'data-active': 'true',
        onClick: () => store?.edgeAction({ action: 'sync-all-stale' }).then((r) => showToast(`已同步 ${r?.result?.count ?? 0} 条连线`)),
      }, `↻ 同步待更新 (${staleCount})`) : null,
      h('div', { style: { display: 'inline-flex', gap: '4px', marginLeft: 'auto' } },
        [['all', '全部'], ['working', '运行中'], ['external', '跨项目']].map(([k, label]) =>
          h('button', {
            key: k,
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-active': filterMode === k ? 'true' : 'false',
            onClick: () => setFilterMode(k),
          }, label),
        ),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          onClick: () => {
            fetchWorkspaceProjects(true).then(setProjects).catch(() => {})
            store?.reload()
          },
        }, '刷新'),
      ),
    ),

    toast ? h('div', { className: 'dshwg-toast' }, toast) : null,

    h('div', { className: 'dshwg-body' },
      // Infinite Canvas Viewport
      h('div', {
        className: 'dshwg-viewport',
        'data-panning': panning ? 'true' : 'false',
        onPointerDown: onViewportPointerDown,
        onPointerMove: onViewportPointerMove,
        onPointerUp: onViewportPointerUp,
        onPointerCancel: onViewportPointerUp,
        onWheel,
      },
      h('div', {
        className: 'dshwg-stage',
        style: { transform: `translate(${viewport.tx}px, ${viewport.ty}px) scale(${viewport.scale})` },
      },
      // Group frames
      groupBoxes.map((grp) => h('div', {
        key: grp.id,
        className: 'dshwg-group',
        style: { left: `${grp.x}px`, top: `${grp.y}px`, width: `${grp.w}px`, height: `${grp.h}px` },
      }, h('span', { className: 'dshwg-group-label' }, grp.title))),

      // SVG Edge paths
      h('svg', { className: 'dshwg-edges-svg', width: 4000, height: 4000 },
        visibleEdges.map((edge) => {
          const fromNode = nodesById.get(edge.from)
          const toNode = nodesById.get(edge.to)
          if (!fromNode || !toNode) return null
          const p1 = getNodePos(fromNode)
          const p2 = getNodePos(toNode)
          const d = wsgBezierPath(p1.x + WSG_CARD_W, p1.y + WSG_CARD_H / 2, p2.x, p2.y + WSG_CARD_H / 2)
          const isFull = edge.mode === 'full'
          const isStale = edge.syncState === 'stale'
          const stroke = isStale ? '#d97706' : (isFull ? '#2563eb' : '#64748b')
          return h('path', {
            key: edge.id,
            d,
            fill: 'none',
            stroke,
            strokeWidth: isFull ? 2.4 : 1.8,
            strokeDasharray: isFull ? undefined : '6 5',
          })
        }),
        dragLink ? h('path', {
          d: wsgBezierPath(dragLink.x1, dragLink.y1, dragLink.x2, dragLink.y2),
          fill: 'none',
          stroke: '#2563eb',
          strokeWidth: 2,
          strokeDasharray: '6 5',
        }) : null,
      ),

      // Interactive Edge Midpoint Pills (click to toggle dashed brief <-> solid full)
      visibleEdges.map((edge) => {
        const fromNode = nodesById.get(edge.from)
        const toNode = nodesById.get(edge.to)
        if (!fromNode || !toNode) return null
        const p1 = getNodePos(fromNode)
        const p2 = getNodePos(toNode)
        const mx = (p1.x + WSG_CARD_W + p2.x) / 2
        const my = (p1.y + WSG_CARD_H / 2 + p2.y + WSG_CARD_H / 2) / 2
        const isFull = edge.mode === 'full'
        return h('div', {
          key: `pill-${edge.id}`,
          className: 'dshwg-edge-pill',
          'data-mode': edge.mode,
          'data-state': edge.syncState,
          style: { left: `${mx}px`, top: `${my}px` },
          title: '点击切换 虚线（简介） / 实线（全文）',
          onClick: (e) => {
            e.stopPropagation()
            setSelectedEdgeId(edge.id)
            setSelectedNodeId(null)
            handleToggleEdgeMode(edge)
          },
        },
        h('span', null, isFull ? '━ 全文' : '┄ 简介'),
        edge.sourceTurns?.length ? h('span', { style: { opacity: 0.85 } }, `[T${edge.sourceTurns.join(',')}]`) : null,
        edge.syncState === 'stale' ? h('button', {
          type: 'button',
          className: 'dshwg-edge-pill-act',
          title: '源会话有更新，点击立即同步',
          onClick: (e) => { e.stopPropagation(); handleSyncEdge(edge, false) },
        }, '↻') : null,
        h('button', {
          type: 'button',
          className: 'dshwg-edge-pill-act',
          title: '断开连线',
          onClick: (e) => {
            e.stopPropagation()
            store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to })
          },
        }, '×'),
        )
      }),

      // Session Node Cards
      visibleNodes.map((node) => {
        const pos = getNodePos(node)
        const isCurrent = Boolean(currentSessionId && node.sessionId === currentSessionId)
        const isSelected = selectedNodeId === node.id
        const isExternal = node.kind === 'external-session'
        const turnsOpen = Boolean(expandedTurns[node.id])
        const turns = node.sessionId ? (turnsCache[node.sessionId] || []) : []
        const loading = node.sessionId ? Boolean(turnsLoading[node.sessionId]) : false
        const showAll = Boolean(expandedMiddle[node.id])
        const collapsedMid = turns.length > 6 && !showAll
        const displayTurns = collapsedMid ? [...turns.slice(0, 2), { __fold: turns.length - 4 }, ...turns.slice(-2)] : turns

        return h('div', {
          key: node.id,
          className: 'dshwg-node',
          'data-node-id': node.id,
          'data-selected': isSelected ? 'true' : 'false',
          'data-current': isCurrent ? 'true' : 'false',
          'data-external': isExternal ? 'true' : 'false',
          style: { left: `${pos.x}px`, top: `${pos.y}px` },
          onPointerDown: (e) => startNodeDrag(e, node),
        },
        h('div', { className: 'dshwg-port', 'data-side': 'left', title: '接收上游上下文' }),
        h('div', {
          className: 'dshwg-port',
          'data-side': 'right',
          title: '拖拽到其他会话创建虚线（简介）连线',
          onPointerDown: (e) => startPortLink(e, node),
        }),
        h('div', { className: 'dshwg-node-head' },
          h('span', { className: 'dshwg-dot', 'data-status': node.status || 'idle' }),
          h('span', { className: 'dshwg-node-title', title: resolveNodeTitle(node) }, resolveNodeTitle(node)),
        ),
        h('div', { className: 'dshwg-node-meta' },
          isExternal ? h('span', { className: 'dshwg-pill', 'data-tone': 'ext' }, node.sourceWorkspaceTitle) : null,
          isCurrent ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, '当前会话') : null,
          h('span', { className: 'dshwg-pill', title: '会话角色' }, WSG_ROLE_LABELS[node.role || 'general'] || '通用'),
          h('span', { className: 'dshwg-pill' }, `${node.provider || 'dsh'}${node.model ? ` · ${node.model}` : ''}`),
          node.isolation === 'worktree' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, 'WT') : null,
        ),
        h('div', { className: 'dshwg-node-actions' },
          node.sessionId ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            onClick: (e) => { e.stopPropagation(); openSession?.(node.sessionId) },
          }, '打开对话') : null,
          node.sessionId ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-active': turnsOpen ? 'true' : 'false',
            onClick: (e) => { e.stopPropagation(); handleToggleTurns(node) },
          }, turnsOpen ? '收起轮次' : '展开轮次') : null,
        ),
        turnsOpen ? h('div', {
          className: 'dshwg-turns-rail',
          onPointerDown: (e) => e.stopPropagation(),
          onWheel: (e) => e.stopPropagation(),
        },
          loading
            ? h('div', { style: { fontSize: '11px', opacity: 0.7 } }, '正在加载轮次…')
            : displayTurns.length === 0
              ? h('div', { style: { fontSize: '11px', opacity: 0.7 } }, '暂无历史轮次')
              : displayTurns.map((t, idx) => {
                if (t.__fold) {
                  return h('button', {
                    key: `fold-${idx}`,
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-size': 'xs',
                    onClick: () => setExpandedMiddle((prev) => ({ ...prev, [node.id]: true })),
                  }, `展开中间 ${t.__fold} 轮`)
                }
                const pickKey = `${node.sessionId}:${t.turn}`
                const isPicked = Boolean(pickedTurns[pickKey])
                return h('div', { key: t.turn, className: 'dshwg-turn-chip', 'data-picked': isPicked ? 'true' : 'false' },
                  h('input', {
                    type: 'checkbox',
                    checked: isPicked,
                    title: '勾选用于跨轮次组合新建会话',
                    onChange: () => togglePickTurn(node, t),
                  }),
                  h('div', { style: { minWidth: 0, flex: 1 } },
                    h('div', { style: { fontWeight: 600 } }, `T${t.turn}: ${t.promptPreview || '(空)'}`),
                    t.responsePreview ? h('div', { style: { opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t.responsePreview) : null,
                  ),
                  h('button', {
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-size': 'xs',
                    title: '从此轮精确分叉出新会话',
                    onClick: () => handleForkTurn(node, t),
                  }, '分叉'),
                )
              }),
        ) : null,
        )
      }),
      ),

      visibleNodes.length === 0 ? h('div', { className: 'dshwg-empty', style: { position: 'relative', zIndex: 2, marginTop: '48px' } },
        storeState.status === 'loading' ? '正在加载当前项目会话…' : '当前项目暂无可显示的会话节点，点击上方「+ 新建/委派会话」或「+ 跨项目会话」开始编排。',
      ) : null,

      // Floating L2 Multi-turn Composer Bar
      pickedList.length > 0 ? h('div', { className: 'dshwg-composer-bar', onPointerDown: (e) => e.stopPropagation() },
        h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, `已选 ${pickedList.length} 轮`),
        h('input', {
          className: 'dshwg-input',
          style: { width: '240px', height: '28px' },
          placeholder: '输入基于这些轮次的新问题…',
          value: composePrompt,
          onChange: (e) => setComposePrompt(e.target.value),
        }),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-variant': 'primary',
          disabled: composing,
          onClick: handleComposeSubmit,
        }, composing ? '生成中…' : '组合新建会话'),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          onClick: () => setPickedTurns({}),
        }, '清空'),
      ) : null,
      ),

      // Right-side Inspector (hidden in compact right-pane mode unless explicitly selected)
      (!compact || selectedNode || selectedEdge) && (selectedNode || selectedEdge)
        ? h(WsgInspector, {
          node: selectedNode,
          edge: selectedEdge,
          nodesById,
          resolveTitle: resolveNodeTitle,
          previewText,
          getSessionsSvc,
          sessionsSvc,
          modelDirectories,
          SessionProvider,
          renderSlot,
          childSlotName,
          useProjection,
          t,
          onClose: () => { setSelectedNodeId(null); setSelectedEdgeId(null); setPreviewText('') },
          onOpenSession: (sid) => openSession?.(sid),
          pinned: inspectorPinned,
          onTogglePin: () => setInspectorPinned((v) => !v),
          onSendPrompt: async (sid, text) => {
            await store?.sendToSession({ sessionId: sid, text })
            showToast('消息已发送到目标会话')
          },
          onUpdateNodeMeta: (node, patch) => {
            if (patch?.role) {
              store?.optimisticUpdate?.((snap) => ({
                ...snap,
                nodes: snap.nodes.map((n) => n.id === node.id ? { ...n, role: patch.role } : n),
              }))
            }
            return store?.nodeAction({ action: 'update-meta', nodeId: node.id, patch })
          },
          onHideNode: (node) => {
            store?.nodeAction({ action: 'hide', nodeId: node.id })
            setSelectedNodeId(null)
          },
          onToggleEdgeMode: handleToggleEdgeMode,
          onUpdateEdge: (edge, patch) => store?.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch }),
          onSyncEdge: handleSyncEdge,
          onPreviewEdge: handlePreviewEdge,
          onDisconnectEdge: (edge) => {
            store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to })
            setSelectedEdgeId(null)
          },
        })
        : null,
    ),

    showCrossModal ? h(WsgCrossProjectModal, {
      projects,
      currentWorkspaceId: activeWorkspaceId,
      onClose: () => setShowCrossModal(false),
      onAdd: async (proj, sess) => {
        try {
          const realTitle = hostSessionsById[sess.sessionId]?.title || sess.title
          await store?.nodeAction({
            action: 'add-external',
            sourceWorkspaceId: proj.workspaceId,
            sourceWorkspaceTitle: proj.title,
            sessionId: sess.sessionId,
            title: realTitle,
          })
          showToast(`已引入跨项目会话「${realTitle}」`)
          setShowCrossModal(false)
        } catch (err) {
          showToast(String(err?.message ?? err))
        }
      },
    }) : null,

    showCreateModal ? h(WsgCreateSessionModal, {
      projects,
      currentWorkspaceId: activeWorkspaceId,
      nodes: allNodes,
      defaultUpstreamId: selectedNodeId || (currentSessionId ? `sess:${currentSessionId}` : ''),
      onClose: () => setShowCreateModal(false),
      onCreate: async (payload) => {
        const res = await store?.createSession(payload)
        const count = res?.result?.sessions?.length ?? 1
        showToast(count > 1 ? `已并发创建 ${count} 个真实对比会话` : '已创建并挂载真实会话')
      },
    }) : null,
  )
}
