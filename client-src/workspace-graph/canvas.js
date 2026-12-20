// Main Workspace Graph v2 canvas component (project-scoped multi-agent session canvas).
//
// Integrates:
//   - P0: auto workspace switching, 1 real DSH session = 1 card, drag/pan/zoom, openSession
//   - P1: port drag-to-connect (dashed brief default), click edge pill to toggle solid full,
//         freshness indicator + one-click inject sync, cross-project reference & delegation
//   - P2: fan-out multi-model create modal, worktree badge, CanvasGroup frames, Working filter
//   - P3: lazy L2 turn rail (collapsible >6 turns), one-click fork from any turn,
//         floating multi-turn cross-session composer bar

const WSG_CARD_W = 268
const WSG_CARD_H = 136
const WSG_DRAFT_H = 208
const WSG_NOOP_LIST_HOOK = () => []
const WSG_NOOP_MAP_HOOK = () => ({})
const WSG_NOOP_SUBSCRIBE = () => () => {}

function wsgNormPath(p) {
  const raw = String(p || '').replace(/\\/g, '/').replace(/\/+$/, '')
  return /^[a-zA-Z]:\//.test(raw) ? raw.toLowerCase() : raw
}

export function WorkspaceCanvasHeaderAction({ openCanvas }) {
  return h('button', {
    type: 'button',
    onClick: (event) => {
      event?.stopPropagation?.()
      openCanvas?.()
    },
    title: '打开全屏编排画布',
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      height: '26px',
      padding: '0 9px',
      borderRadius: '7px',
      border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.26))',
      background: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-base, transparent))',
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

/**
 * Lightweight redirector for the `conversation.view` ("编排画布") tab:
 * jumps straight into the unified full-screen `main` canvas panel, with a
 * short cooldown guard so returning to chat never bounces back.
 */
let wsgLastExitedCanvasAt = 0
export function markExitedFullscreenCanvas() {
  wsgLastExitedCanvasAt = Date.now()
}

export function WsgFullscreenTabRedirect({ openFullscreenCanvas }) {
  useEffect(() => {
    // Reset the underlying conversation tab back to "对话" (always the first fixed tab
    // in `[data-conversation-tabs]`) so clicking "← 返回对话" lands directly on chat.
    try {
      const chatTab = typeof document !== 'undefined'
        ? document.querySelector('[data-conversation-tabs] button[role="tab"]')
        : null
      if (chatTab && chatTab.getAttribute('aria-selected') !== 'true') {
        chatTab.click()
      }
    } catch { /* ignore */ }
    if (Date.now() - wsgLastExitedCanvasAt < 900) return
    openFullscreenCanvas?.()
  }, [openFullscreenCanvas])

  return h('div', { className: 'dshwg-empty', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', paddingTop: '64px' } },
    h('div', null, '正在打开全屏编排画布…'),
    h('button', {
      type: 'button',
      className: 'dshwg-btn',
      'data-variant': 'primary',
      onClick: () => openFullscreenCanvas?.(),
    }, '打开全屏编排画布'),
  )
}

function wsgBezierPath(x1, y1, x2, y2, isFeedback = false) {
  if (isFeedback) {
    // Arc feedback loop cleanly above both cards so it never overlaps forward edges.
    const topY = Math.min(y1, y2) - 96
    return `M ${x1} ${y1} C ${x1} ${topY}, ${x2} ${topY}, ${x2} ${y2}`
  }
  const dx = Math.max(48, Math.abs(x2 - x1) * 0.45)
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
}

const WSG_RUN_STATUS_LABELS = {
  planning: '规划中',
  awaiting_approval: '待审批规划',
  executing: '并行执行中',
  reviewing: '汇聚审查中',
  deciding: '主决策评估中',
  paused: '已暂停',
  completed: '已结案',
  stopped: '已急停',
}

const WSG_AUTO_MODES = [
  ['manual', '手动'],
  ['semi_auto', '审批建点'],
  ['full_auto', '全自动'],
]

function wsgDeriveCurrentWorkspace(wsItems, sessById, fallbackProjects) {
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
      const norm = wsgNormPath(current.cwd)
      const byPath = wsItems.find((w) => wsgNormPath(w.path) === norm)
      if (byPath) workspaceId = byPath.workspaceId
    }
  }
  if (!workspaceId && wsItems.length > 0) workspaceId = wsItems[0].workspaceId
  if (!workspaceId && fallbackProjects.length > 0) workspaceId = fallbackProjects[0].workspaceId
  return { workspaceId, currentSessionId }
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
    closeFullscreenCanvas,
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
  } = props || {}
  const [projects, setProjects] = useState([])
  const [preferredWs, setPreferredWs] = useState(() => getPreferredWorkspaceId())
  const [lockedWsId, setLockedWsId] = useState('')
  const [filterMode, setFilterMode] = useState('all')
  const [viewport, setViewport] = useState({ tx: 24, ty: 24, scale: 1 })
  const [selectedNodeId, setSelectedNodeId] = useState(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState(null)
  const [inspectorPinned, setInspectorPinned] = useState(false)
  const [inspectorWidth, setInspectorWidth] = useState(() => {
    try {
      const saved = Number(window?.localStorage?.getItem('dsh.demiurge.wsg.inspectorWidth'))
      if (Number.isFinite(saved) && saved >= 300 && saved <= 1200) return saved
    } catch { /* ignore */ }
    return 480
  })
  const [resizing, setResizing] = useState(false)
  const bodyRef = useRef(null)
  const viewportElRef = useRef(null)
  const resizerCleanupRef = useRef(null)
  const externalAgentList = useSyncExternalStore(
    typeof subscribeAgents === 'function' ? subscribeAgents : WSG_NOOP_SUBSCRIBE,
    () => (typeof agents !== 'undefined' ? agents : null),
    () => null,
  )
  const [previewText, setPreviewText] = useState('')
  const [showCrossModal, setShowCrossModal] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createPreset, setCreatePreset] = useState(null) // { upstreamId, role, pos }
  const [showPlanModal, setShowPlanModal] = useState(false)
  const [showRoutingModal, setShowRoutingModal] = useState(false)
  const [nodeSizes, setNodeSizes] = useState({}) // nodeId -> { w, h } measured from real DOM
  const nodeElsRef = useRef(new Map())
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
    try { if (typeof loadAgents === 'function') loadAgents() } catch { /* ignore */ }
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
      resizerCleanupRef.current?.()
    }
  }, [])

  // Unconditional React Hook invocations (satisfies Rules of Hooks even when optional host hooks are absent).
  const useWorkspacesHook = typeof useWorkspaces === 'function' ? useWorkspaces : WSG_NOOP_LIST_HOOK
  const useSessionsHook = typeof useSessions === 'function' ? useSessions : WSG_NOOP_MAP_HOOK
  const wsItems = useWorkspacesHook((s) => s?.items ?? []) || []
  const hostSessionsById = useSessionsHook((s) => s?.byId ?? {}) || {}
  const { workspaceId: autoWsId, currentSessionId: activeMainSessionId } = wsgDeriveCurrentWorkspace(wsItems, hostSessionsById, projects)
  const resolveNodeTitle = (node) => {
    if (node?.alias) return node.alias
    const liveTitle = node?.sessionId ? (hostSessionsById[node.sessionId]?.displayTitle || hostSessionsById[node.sessionId]?.title) : ''
    if (liveTitle && typeof liveTitle === 'string' && liveTitle.trim()) return liveTitle.trim()
    return node?.title || node?.sessionId || ''
  }
  const resolveNodeModelLabel = (node) => {
    const isDraft = node?.kind === 'planned-node'
    const liveRow = !isDraft && node?.sessionId ? hostSessionsById[node.sessionId] : null
    const sel = liveRow?.projectionValues?.modelSelection
    const livePick = sel?.next ?? sel?.lastUsed ?? null
    const rawProvider = isDraft
      ? (node?.route?.providerId || node?.provider || 'dsh')
      : (livePick?.provider || node?.provider || node?.route?.providerId || 'dsh')
    const rawModel = isDraft
      ? (node?.route?.model || node?.model || null)
      : (livePick?.model || node?.model || node?.route?.model || null)
    const extList = Array.isArray(externalAgentList) ? externalAgentList : []
    const matchedExternal = extList.find((a) => a?.provider === rawProvider)
    let agentLabel
    if (matchedExternal?.label) {
      agentLabel = matchedExternal.label
    } else if (rawProvider === 'codex-native' || (typeof nativeProviderId === 'string' && rawProvider === nativeProviderId)) {
      agentLabel = 'Codex'
    } else if (!rawProvider || rawProvider === 'dsh') {
      agentLabel = 'DSH本体'
    } else {
      // Any provider not in Demiurge's external agents list runs through DSH host native runtime.
      agentLabel = 'DSH本体'
    }
    return rawModel ? `${agentLabel} · ${rawModel}` : agentLabel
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
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
    setPreviewText('')
    setLocalCoords({})
    setShowPlanModal(false)
    if (!store) {
      setStoreState({ status: 'idle', error: '', snapshot: null })
      return undefined
    }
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
  const getNodeSize = (node) => {
    const measured = nodeSizes[node?.id]
    if (measured && measured.w > 0 && measured.h > 0) return measured
    return { w: WSG_CARD_W, h: node?.kind === 'planned-node' ? WSG_DRAFT_H : WSG_CARD_H }
  }

  // Measure real rendered DOM card sizes so group frames, ports, and edges align precisely.
  useEffect(() => {
    const measureAll = () => {
      let changed = false
      const next = {}
      for (const [id, el] of nodeElsRef.current.entries()) {
        if (!el || !el.isConnected) continue
        const w = el.offsetWidth
        const h = el.offsetHeight
        if (w > 0 && h > 0) next[id] = { w, h }
      }
      setNodeSizes((prev) => {
        const prevKeys = Object.keys(prev)
        const nextKeys = Object.keys(next)
        if (prevKeys.length === nextKeys.length) {
          for (const k of nextKeys) {
            if (!prev[k] || Math.abs(prev[k].w - next[k].w) > 1 || Math.abs(prev[k].h - next[k].h) > 1) {
              changed = true
              break
            }
          }
          if (!changed) return prev
        }
        return next
      })
    }
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(measureAll) : null
    if (typeof ResizeObserver !== 'function') {
      return () => { if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf) }
    }
    const ro = new ResizeObserver(measureAll)
    for (const el of nodeElsRef.current.values()) {
      if (el && el.isConnected) ro.observe(el)
    }
    return () => {
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [visibleNodes, activeWorkspaceId, expandedTurns])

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

  // Always track & release active drag/pan/link globally even if cursor leaves the viewport onto toolbar/inspector.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onGlobalMove = (e) => {
      if (!panStartRef.current && !nodeDragRef.current && !linkDragRef.current) return
      if (e.buttons === 0) {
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
      if (link && viewportElRef.current) {
        const rect = viewportElRef.current.getBoundingClientRect()
        const pt = screenToStage(e.clientX, e.clientY, rect)
        setDragLink({ ...link, x2: pt.x, y2: pt.y })
      }
    }
    const onGlobalUp = (e) => {
      if (panStartRef.current || nodeDragRef.current || linkDragRef.current) {
        finalizePointerInteraction(e?.clientX ?? null, e?.clientY ?? null)
      }
    }
    const onBlur = () => finalizePointerInteraction(null, null)
    window.addEventListener('pointermove', onGlobalMove, true)
    window.addEventListener('pointerup', onGlobalUp, true)
    window.addEventListener('pointercancel', onGlobalUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('pointermove', onGlobalMove, true)
      window.removeEventListener('pointerup', onGlobalUp, true)
      window.removeEventListener('pointercancel', onGlobalUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [store])

  // Native non-passive wheel handler for smooth cursor-centered zoom (macOS trackpad pinch/pan + Windows wheel)
  // and Cmd/Ctrl + 0/+/- view shortcuts without zooming the whole Electron page.
  useEffect(() => {
    const el = viewportElRef.current
    if (!el) return undefined
    const handleWheel = (e) => {
      if (e.target?.closest?.('.dshwg-turns-rail, .dshwg-inspector, .dshwg-modal, .dshwg-composer-bar')) return
      e.preventDefault()
      const lineScale = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1)
      const dx = e.deltaX * lineScale
      const dy = e.deltaY * lineScale
      const isPinchOrCtrl = e.ctrlKey || e.metaKey
      // macOS two-finger scroll typically has non-zero deltaX or small pixel-mode deltaY;
      // treat horizontal/trackpad-scroll without ctrl as pan, and mouse wheel / ctrl+pinch as cursor-centered zoom.
      const isTrackpadPan = !isPinchOrCtrl && e.deltaMode === 0 && (Math.abs(dx) > 0 || Math.abs(dy) < 40)
      if (isTrackpadPan) {
        setViewport((prev) => ({ ...prev, tx: prev.tx - dx, ty: prev.ty - dy }))
        return
      }
      const rect = el.getBoundingClientRect()
      const cx = e.clientX - rect.left
      const cy = e.clientY - rect.top
      const intensity = isPinchOrCtrl ? 0.008 : 0.0018
      const factor = Math.exp(-dy * intensity)
      setViewport((prev) => {
        const nextScale = Math.max(0.35, Math.min(2.0, Number((prev.scale * factor).toFixed(3))))
        const ratio = nextScale / prev.scale
        return {
          scale: nextScale,
          tx: cx - (cx - prev.tx) * ratio,
          ty: cy - (cy - prev.ty) * ratio,
        }
      })
    }
    const handleKeyDown = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
      if (e.key === '0') {
        e.preventDefault()
        setViewport({ tx: 24, ty: 24, scale: 1 })
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        setViewport((prev) => ({ ...prev, scale: Math.min(2.0, Number((prev.scale * 1.12).toFixed(2))) }))
      } else if (e.key === '-') {
        e.preventDefault()
        setViewport((prev) => ({ ...prev, scale: Math.max(0.35, Number((prev.scale * 0.89).toFixed(2))) }))
      }
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      el.removeEventListener('wheel', handleWheel)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const onViewportPointerUp = (e) => {
    finalizePointerInteraction(e.clientX, e.clientY)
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
    const size = getNodeSize(node)
    const link = {
      fromId: node.id,
      x1: pos.x + size.w,
      y1: pos.y + size.h / 2,
      x2: pos.x + size.w + 24,
      y2: pos.y + size.h / 2,
    }
    linkDragRef.current = link
    setDragLink(link)
  }

  const openAddNextNodeModal = (node) => {
    const pos = getNodePos(node)
    const size = getNodeSize(node)
    const nextRole = node.role === 'decision'
      ? 'implementer'
      : (['implementer', 'researcher', 'tester'].includes(node.role) ? 'reviewer' : 'implementer')
    const baseX = pos.x + size.w + 76
    let baseY = pos.y
    const existing = visibleNodes.filter((n) => n.id !== node.id)
    for (let i = 0; i < 12; i += 1) {
      const collides = existing.some((other) => {
        const op = getNodePos(other)
        const os = getNodeSize(other)
        return Math.abs(op.x - baseX) < size.w + 20 && Math.abs(op.y - baseY) < os.h + 20
      })
      if (!collides) break
      baseY += Math.max(168, size.h + 28)
    }
    setCreatePreset({
      upstreamId: node.id,
      role: nextRole,
      pos: { x: Math.round(baseX), y: Math.round(baseY) },
    })
    setShowCreateModal(true)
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

  const handleRemoveExternalNode = (node) => {
    if (!store || !node?.id) return
    const nid = node.id
    const sid = node.sessionId
    store.optimisticUpdate?.((snap) => ({
      ...snap,
      nodes: (snap.nodes || []).filter((n) => n.id !== nid),
      edges: (snap.edges || []).filter((e) => e.from !== nid && e.to !== nid),
    }))
    if (selectedNodeId === nid) setSelectedNodeId(null)
    if (selectedEdgeId && selectedEdge && (selectedEdge.from === nid || selectedEdge.to === nid)) {
      setSelectedEdgeId(null)
      setPreviewText('')
    }
    if (sid) {
      setPickedTurns((prev) => {
        const next = { ...prev }
        let changed = false
        for (const key of Object.keys(next)) {
          if (key.startsWith(`${sid}:`)) {
            delete next[key]
            changed = true
          }
        }
        return changed ? next : prev
      })
    }
    store.nodeAction({ action: 'remove-external', nodeId: nid })
      .then(() => showToast('已从当前画布移除跨项目节点（不影响原项目与原会话）'))
      .catch((err) => showToast(String(err?.message ?? err)))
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
        title: `${String(resolveNodeTitle(node) || node.sessionId).slice(0, 18)} · 从第${turn.turn}轮分叉`,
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

  const plannedNodes = useMemo(() => allNodes.filter((n) => n.kind === 'planned-node' && !n.hiddenOnCanvas), [allNodes])
  const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) : null
  const selectedEdge = selectedEdgeId ? allEdges.find((e) => e.id === selectedEdgeId) : null
  const staleCount = snapshot?.stats?.staleEdges ?? 0
  const automationMode = snapshot?.automationMode || 'semi_auto'
  const activeRun = snapshot?.activeRun || null
  const pendingPlan = activeRun?.activePlan?.status === 'pending' ? activeRun.activePlan : null

  // Compute bounding boxes for CanvasGroup frames using real measured card dimensions.
  const groupBoxes = useMemo(() => {
    const boxes = []
    for (const grp of allGroups) {
      const members = visibleNodes.filter((n) => n.groupId === grp.id)
      if (members.length === 0) continue
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
      for (const m of members) {
        const p = getNodePos(m)
        const s = getNodeSize(m)
        minX = Math.min(minX, p.x)
        minY = Math.min(minY, p.y)
        maxX = Math.max(maxX, p.x + s.w)
        maxY = Math.max(maxY, p.y + s.h)
      }
      boxes.push({ ...grp, x: minX - 24, y: minY - 28, w: maxX - minX + 56, h: maxY - minY + 52 })
    }
    return boxes
  }, [allGroups, visibleNodes, localCoords, nodeSizes])

  const startResizerDrag = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    resizerCleanupRef.current?.()
    const startX = e.clientX
    const startWidth = inspectorWidth
    let latestWidth = startWidth
    const bodyRect = bodyRef.current?.getBoundingClientRect?.()
    const maxW = bodyRect ? Math.max(360, Math.round(bodyRect.width * 0.75)) : 960
    setResizing(true)
    const onMove = (ev) => {
      if (ev.buttons === 0) {
        cleanup()
        return
      }
      latestWidth = Math.max(300, Math.min(maxW, Math.round(startWidth + (startX - ev.clientX))))
      setInspectorWidth(latestWidth)
    }
    const cleanup = () => {
      resizerCleanupRef.current = null
      setResizing(false)
      try { window?.localStorage?.setItem('dsh.demiurge.wsg.inspectorWidth', String(latestWidth)) } catch { /* ignore */ }
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', cleanup, true)
      window.removeEventListener('pointercancel', cleanup, true)
      window.removeEventListener('blur', cleanup)
    }
    resizerCleanupRef.current = cleanup
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', cleanup, true)
    window.addEventListener('pointercancel', cleanup, true)
    window.addEventListener('blur', cleanup)
  }

  return h('div', { className: 'dshwg-root' },
    // Top Toolbar
    h('div', { className: 'dshwg-toolbar' },
      closeFullscreenCanvas ? h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '返回当前对话',
        onClick: () => closeFullscreenCanvas(),
      }, '← 返回对话') : null,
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
        onClick: () => { setCreatePreset(null); setShowCreateModal(true) },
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
        onClick: () => store?.nodeAction({ action: 'auto-layout', mode: 'dag-lr' }).catch((e) => showToast(String(e?.message ?? e))),
      }, '自动整理'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '配置主决策/执行/审查角色的默认智能体与强/小模型分层策略',
        onClick: () => setShowRoutingModal(true),
      }, '路由策略'),
      staleCount > 0 ? h('button', {
        type: 'button',
        className: 'dshwg-btn',
        'data-active': 'true',
        onClick: () => store?.edgeAction({ action: 'sync-all-stale' }).then((r) => showToast(`已同步 ${r?.result?.count ?? 0} 条连线`)).catch((e) => showToast(String(e?.message ?? e))),
      }, `↻ 同步待更新 (${staleCount})`) : null,
      h('div', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
        WSG_AUTO_MODES.map(([m, label]) => h('button', {
          key: m,
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-active': automationMode === m ? 'true' : 'false',
          title: m === 'manual' ? '全部手动放行' : m === 'semi_auto' ? '决策出规划需确认，执行→审查→回流自动流转' : '决策自动建点并自动闭环（受轮次与节点数上限保护）',
          onClick: () => store?.runAction({ action: 'mode', automationMode: m }).then(() => showToast(`已切换为「${label}」模式`)).catch((e) => showToast(String(e?.message ?? e))),
        }, label)),
      ),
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

    // Active Closed-Loop Orchestration Run Status Bar
    activeRun ? h('div', { className: 'dshwg-runbar' },
      h('span', { className: 'dshwg-pill', 'data-tone': activeRun.status === 'completed' ? 'ok' : (activeRun.status === 'paused' || activeRun.status === 'stopped' ? 'warn' : 'run') },
        `闭环 · 第 ${activeRun.round}/${activeRun.maxRounds} 轮 · ${WSG_RUN_STATUS_LABELS[activeRun.status] || activeRun.status}`,
      ),
      h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '280px', opacity: 0.85 }, title: activeRun.goal }, activeRun.goal),
      pendingPlan || plannedNodes.length > 0 ? h('div', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center' } },
        plannedNodes.length > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, `待审批草稿 ${plannedNodes.length} 张`) : null,
        pendingPlan ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'primary',
          onClick: () => {
            store?.runAction({ action: 'approve-plan', proposalId: pendingPlan.id })
              .then((res) => showToast(`已全部批准并启动 ${res?.result?.workerNodeIds?.length ?? 0} 个执行节点`))
              .catch((e) => showToast(String(e?.message ?? e)))
          },
        }, '全部批准启动') : null,
        pendingPlan ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          onClick: () => setShowPlanModal(true),
        }, '总览/编辑') : null,
      ) : null,
      !['completed', 'stopped'].includes(activeRun.status) ? h('div', { style: { display: 'inline-flex', gap: '4px', marginLeft: 'auto' } },
        activeRun.status === 'paused'
          ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'resume' }).catch((e) => showToast(String(e?.message ?? e))) }, '继续 (+1轮)')
          : h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'pause' }).catch((e) => showToast(String(e?.message ?? e))) }, '暂停'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'stop' }).catch((e) => showToast(String(e?.message ?? e))) }, '急停'),
      ) : null,
    ) : null,

    toast ? h('div', { className: 'dshwg-toast' }, toast) : null,

    h('div', { className: 'dshwg-body', ref: bodyRef },
      // Infinite Canvas Viewport
      h('div', {
        ref: viewportElRef,
        className: 'dshwg-viewport',
        'data-panning': panning ? 'true' : 'false',
        onPointerDown: onViewportPointerDown,
        onPointerUp: onViewportPointerUp,
        onPointerCancel: onViewportPointerUp,
      },
      h('div', {
        className: 'dshwg-stage',
        style: { transform: `translate3d(${viewport.tx}px, ${viewport.ty}px, 0) scale(${viewport.scale})` },
      },
      // Group frames
      groupBoxes.map((grp) => h('div', {
        key: grp.id,
        className: 'dshwg-group',
        style: { left: `${grp.x}px`, top: `${grp.y}px`, width: `${grp.w}px`, height: `${grp.h}px` },
      }, h('span', { className: 'dshwg-group-label' }, grp.title))),

      // SVG Edge paths (1x1 with overflow:visible avoids 4000x4000 high-DPI texture overhead)
      h('svg', { className: 'dshwg-edges-svg', width: 1, height: 1, style: { overflow: 'visible' } },
        visibleEdges.map((edge) => {
          const fromNode = nodesById.get(edge.from)
          const toNode = nodesById.get(edge.to)
          if (!fromNode || !toNode) return null
          const p1 = getNodePos(fromNode)
          const p2 = getNodePos(toNode)
          const s1 = getNodeSize(fromNode)
          const s2 = getNodeSize(toNode)
          const isFull = edge.mode === 'full'
          const isFeedback = edge.kind === 'feedback'
          const isStale = edge.syncState === 'stale'
          const d = isFeedback
            ? wsgBezierPath(p1.x + s1.w / 2, p1.y, p2.x + s2.w / 2, p2.y, true)
            : wsgBezierPath(p1.x + s1.w, p1.y + s1.h / 2, p2.x, p2.y + s2.h / 2, false)
          const stroke = isFeedback ? '#d97706' : (isStale ? '#d97706' : (isFull ? '#2563eb' : '#64748b'))
          return h('path', {
            key: edge.id,
            d,
            fill: 'none',
            stroke,
            strokeWidth: isFeedback ? 2.2 : (isFull ? 2.4 : 1.8),
            strokeDasharray: isFeedback ? '4 3' : (isFull ? undefined : '6 5'),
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
        const s1 = getNodeSize(fromNode)
        const s2 = getNodeSize(toNode)
        const isFeedback = edge.kind === 'feedback'
        const mx = isFeedback
          ? (p1.x + s1.w / 2 + p2.x + s2.w / 2) / 2
          : (p1.x + s1.w + p2.x) / 2
        const my = isFeedback
          ? Math.min(p1.y, p2.y) - 70
          : (p1.y + s1.h / 2 + p2.y + s2.h / 2) / 2
        const isFull = edge.mode === 'full'
        return h('div', {
          key: `pill-${edge.id}`,
          className: 'dshwg-edge-pill',
          'data-mode': edge.mode,
          'data-kind': edge.kind || 'context',
          'data-state': edge.syncState,
          style: { left: `${mx}px`, top: `${my}px` },
          title: isFeedback ? '闭环回流边：点击查看或修改回流设置' : '点击切换 虚线（简介） / 实线（全文）',
          onClick: (e) => {
            e.stopPropagation()
            setSelectedEdgeId(edge.id)
            setSelectedNodeId(null)
            if (!isFeedback) handleToggleEdgeMode(edge)
          },
        },
        h('span', null, isFeedback
          ? `↺ 回流 ${edge.loopCount || 0}/${edge.maxLoops || 3}`
          : `${edge.trigger === 'auto_wake' ? '⚡ ' : ''}${isFull ? '━ 全文' : '┄ 简介'}`),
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
            store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to }).catch((err) => showToast(String(err?.message ?? err)))
          },
        }, '×'),
        )
      }),

      // Session & Draft Node Cards
      visibleNodes.map((node) => {
        const pos = getNodePos(node)
        const isCurrent = Boolean(currentSessionId && node.sessionId === currentSessionId)
        const isSelected = selectedNodeId === node.id
        const isExternal = node.kind === 'external-session'
        const isPlanned = node.kind === 'planned-node'
        const isActiveLead = Boolean(activeRun && !['completed', 'stopped'].includes(activeRun.status) && activeRun.leadNodeId === node.id)
        const turnsOpen = Boolean(expandedTurns[node.id])
        const turns = node.sessionId ? (turnsCache[node.sessionId] || []) : []
        const loading = node.sessionId ? Boolean(turnsLoading[node.sessionId]) : false
        const showAll = Boolean(expandedMiddle[node.id])
        const collapsedMid = turns.length > 6 && !showAll
        const displayTurns = collapsedMid ? [...turns.slice(0, 2), { __fold: turns.length - 4 }, ...turns.slice(-2)] : turns

        return h('div', {
          key: node.id,
          ref: (el) => {
            if (el) nodeElsRef.current.set(node.id, el)
            else nodeElsRef.current.delete(node.id)
          },
          className: 'dshwg-node',
          'data-node-id': node.id,
          'data-selected': isSelected ? 'true' : 'false',
          'data-current': isCurrent ? 'true' : 'false',
          'data-external': isExternal ? 'true' : 'false',
          'data-planned': isPlanned ? 'true' : 'false',
          style: { left: 0, top: 0, transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` },
          onPointerDown: (e) => startNodeDrag(e, node),
        },
        h('div', { className: 'dshwg-port', 'data-side': 'left', title: '接收上游上下文' }),
        h('div', {
          className: 'dshwg-port',
          'data-side': 'right',
          title: '拖拽到其他会话创建虚线（简介）连线',
          onPointerDown: (e) => startPortLink(e, node),
        }),
        !isPlanned ? h('button', {
          type: 'button',
          className: 'dshwg-node-add-next',
          title: '在此节点后新增并连接一个真实会话节点',
          'aria-label': '添加后续节点',
          onPointerDown: (e) => e.stopPropagation(),
          onClick: (e) => {
            e.stopPropagation()
            openAddNextNodeModal(node)
          },
        }, '+') : null,
        h('div', { className: 'dshwg-node-head' },
          h('span', { className: 'dshwg-dot', 'data-status': isPlanned ? 'pending' : (node.status || 'idle') }),
          h('span', { className: 'dshwg-node-title', title: resolveNodeTitle(node) }, resolveNodeTitle(node)),
          (isExternal || isPlanned) ? h('button', {
            type: 'button',
            className: 'dshwg-node-remove',
            title: isPlanned ? '跳过并移除此待审批草稿节点' : '从当前画布移除此跨项目节点（不影响原项目与原会话）',
            'aria-label': isPlanned ? '跳过并移除草稿' : '从当前画布移除',
            onPointerDown: (e) => e.stopPropagation(),
            onClick: (e) => {
              e.stopPropagation()
              if (isPlanned) {
                store?.runAction({ action: 'reject-node', nodeId: node.id })
                  .then(() => { if (selectedNodeId === node.id) setSelectedNodeId(null); showToast(`已跳过草稿「${node.title}」`) })
                  .catch((err) => showToast(String(err?.message ?? err)))
              } else {
                handleRemoveExternalNode(node)
              }
            },
          }, '×') : null,
        ),
        h('div', { className: 'dshwg-node-meta' },
          isPlanned ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, node.reuseNodeId ? '待审批返工' : '待审批') : null,
          isExternal ? h('span', { className: 'dshwg-pill', 'data-tone': 'ext' }, node.sourceWorkspaceTitle) : null,
          isCurrent ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, '当前会话') : null,
          h('span', { className: 'dshwg-pill', 'data-tone': node.role === 'decision' ? 'run' : (node.role === 'reviewer' ? 'warn' : undefined), title: '会话角色' }, WSG_ROLE_LABELS[node.role || 'general'] || '通用'),
          isActiveLead ? h('span', { className: 'dshwg-pill', 'data-tone': 'run', title: '当前闭环编排主控节点' }, `闭环主控 · 第 ${activeRun.round}/${activeRun.maxRounds} 轮`) : null,
          node.orchestrationState === 'waiting_upstream' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '等待汇聚') : null,
          node.orchestrationState === 'pending_handoff' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '待交接') : null,
          node.orchestrationState === 'blocked' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '阻塞') : null,
          h('span', { className: 'dshwg-pill', title: '当前 Agent 与模型' }, resolveNodeModelLabel(node)),
          node.isolation === 'worktree' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, 'WT') : null,
        ),
        isPlanned && (node.prompt || node.reviewCriteria)
          ? h('div', { className: 'dshwg-node-prompt-preview', title: node.reviewCriteria || node.prompt }, node.reviewCriteria || node.prompt)
          : null,
        isPlanned
          ? h('div', { className: 'dshwg-node-actions' },
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'primary',
              onClick: (e) => {
                e.stopPropagation()
                store?.runAction({ action: 'approve-node', nodeId: node.id })
                  .then((res) => {
                    const realId = res?.result?.nodeId
                    if (realId && selectedNodeId === node.id) setSelectedNodeId(realId)
                    showToast(`已批准「${node.title}」并升级为真实会话`)
                  })
                  .catch((err) => showToast(String(err?.message ?? err)))
              },
            }, node.role === 'reviewer' ? '批准挂接' : '批准并执行'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              onClick: (e) => {
                e.stopPropagation()
                setSelectedEdgeId(null)
                setSelectedNodeId(node.id)
              },
            }, '编辑配置'),
          )
          : h('div', { className: 'dshwg-node-actions' },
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
          (node.orchestrationState === 'pending_handoff' || (node.orchestrationState === 'running' && node.status !== 'running' && ['implementer', 'researcher', 'tester', 'reviewer'].includes(node.role))) ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-variant': 'primary',
            title: '确认本节点已完成，放行推送给下游节点/审查节点',
            onClick: (e) => {
              e.stopPropagation()
              store?.runAction({ action: 'handoff', nodeId: node.id, status: 'done', forceWake: true })
                .then(() => showToast('已放行交接并触发下游'))
                .catch((err) => showToast(String(err?.message ?? err)))
            },
          }, '放行交接') : null,
          node.role === 'reviewer' && node.orchestrationState === 'waiting_upstream' ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            title: '跳过剩余上游等待，立即唤醒审查节点开始汇总审查',
            onClick: (e) => {
              e.stopPropagation()
              const upstreamEdge = allEdges.find((ed) => ed.to === node.id && ed.kind !== 'feedback')
              if (!upstreamEdge) { showToast('未找到上游执行节点连线'); return }
              const upNode = nodesById.get(upstreamEdge.from)
              store?.runAction({
                action: 'handoff',
                nodeId: upstreamEdge.from,
                status: 'done',
                summary: upNode?.lastHandoff?.summary || '（用户手动触发立即开始审查）',
                forceWake: true,
              })
                .then(() => showToast('已立即唤醒审查节点'))
                .catch((err) => showToast(String(err?.message ?? err)))
            },
          }, '立即审查') : null,
          node.role === 'decision' && (!activeRun || ['completed', 'stopped'].includes(activeRun.status)) ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-variant': 'primary',
            title: '以此节点为主决策节点开启闭环编排',
            onClick: (e) => {
              e.stopPropagation()
              store?.runAction({ action: 'start', leadNodeId: node.id, goal: resolveNodeTitle(node) })
                .then(() => showToast('已开启闭环编排，主决策节点可调用 ws_propose_plan 拆解任务'))
                .catch((err) => showToast(String(err?.message ?? err)))
            },
          }, '启动闭环') : null,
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
              : displayTurns.map((turnItem, idx) => {
                if (turnItem.__fold) {
                  return h('button', {
                    key: `fold-${idx}`,
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-size': 'xs',
                    onClick: () => setExpandedMiddle((prev) => ({ ...prev, [node.id]: true })),
                  }, `展开中间 ${turnItem.__fold} 轮`)
                }
                const pickKey = `${node.sessionId}:${turnItem.turn}`
                const isPicked = Boolean(pickedTurns[pickKey])
                return h('div', { key: turnItem.turn, className: 'dshwg-turn-chip', 'data-picked': isPicked ? 'true' : 'false' },
                  h('input', {
                    type: 'checkbox',
                    checked: isPicked,
                    title: '勾选用于跨轮次组合新建会话',
                    onChange: () => togglePickTurn(node, turnItem),
                  }),
                  h('div', { style: { minWidth: 0, flex: 1 } },
                    h('div', { style: { fontWeight: 600 } }, `T${turnItem.turn}: ${turnItem.promptPreview || '(空)'}`),
                    turnItem.responsePreview ? h('div', { style: { opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, turnItem.responsePreview) : null,
                  ),
                  h('button', {
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-size': 'xs',
                    title: '从此轮精确分叉出新会话',
                    onClick: () => handleForkTurn(node, turnItem),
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

      // Draggable split resizer + Right-side Inspector
      (selectedNode || selectedEdge)
        ? h(React.Fragment, null,
          selectedNode ? h('div', {
            className: 'dshwg-resizer',
            'data-dragging': resizing ? 'true' : 'false',
            title: '左右拖动调整会话面板宽度（双击恢复默认）',
            onPointerDown: startResizerDrag,
            onDoubleClick: () => {
              setInspectorWidth(480)
              try { window?.localStorage?.removeItem('dsh.demiurge.wsg.inspectorWidth') } catch { /* ignore */ }
            },
          }) : null,
          h(WsgInspector, {
            node: selectedNode,
            edge: selectedEdge,
            nodesById,
            resolveTitle: resolveNodeTitle,
            previewText,
            getSessionsSvc,
            sessionsSvc,
            modelDirectories,
            refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
            SessionProvider,
            renderSlot,
            childSlotName,
            useProjection,
            t,
            onClose: () => { setSelectedNodeId(null); setSelectedEdgeId(null); setPreviewText('') },
            onOpenSession: (sid) => openSession?.(sid),
            onOpenNativeAside: (sid) => openNativeAside?.(sid),
            pinned: inspectorPinned,
            onTogglePin: () => setInspectorPinned((v) => !v),
            panelWidth: selectedNode ? inspectorWidth : null,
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
              return store?.nodeAction({ action: 'update-meta', nodeId: node.id, patch }).catch((e) => showToast(String(e?.message ?? e)))
            },
            onHideNode: (node) => {
              store?.nodeAction({ action: 'hide', nodeId: node.id }).catch((e) => showToast(String(e?.message ?? e)))
              setSelectedNodeId(null)
            },
            onUpdatePlannedNode: async (node, patch) => {
              await store?.runAction({ action: 'update-planned-node', nodeId: node.id, patch })
              showToast(`已保存草稿「${patch.title || node.title}」配置`)
            },
            onApprovePlannedNode: async (node) => {
              const res = await store?.runAction({ action: 'approve-node', nodeId: node.id })
              const realId = res?.result?.nodeId
              if (realId) setSelectedNodeId(realId)
              showToast(`已批准「${node.title}」并启动真实会话`)
            },
            onRejectPlannedNode: async (node) => {
              await store?.runAction({ action: 'reject-node', nodeId: node.id })
              setSelectedNodeId(null)
              showToast(`已跳过草稿「${node.title}」`)
            },
            onToggleEdgeMode: handleToggleEdgeMode,
            onUpdateEdge: (edge, patch) => store?.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch }).catch((e) => showToast(String(e?.message ?? e))),
            onSyncEdge: handleSyncEdge,
            onPreviewEdge: handlePreviewEdge,
            onDisconnectEdge: (edge) => {
              store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to }).catch((e) => showToast(String(e?.message ?? e)))
              setSelectedEdgeId(null)
            },
          }),
        )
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
      defaultUpstreamId: createPreset?.upstreamId ?? (selectedNodeId || (currentSessionId ? `sess:${currentSessionId}` : '')),
      defaultRole: createPreset?.role || 'general',
      defaultPos: createPreset?.pos || null,
      routingPolicy: snapshot?.routingPolicy || null,
      modelDirectories,
      refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
      onClose: () => { setShowCreateModal(false); setCreatePreset(null) },
      onCreate: async (payload) => {
        const res = await store?.createSession(payload)
        const count = res?.result?.sessions?.length ?? 1
        showToast(
          res?.result?.run
            ? '已创建真实会话并启用闭环编排'
            : (count > 1 ? `已并发创建 ${count} 个真实对比会话` : '已创建并挂载真实会话'),
        )
      },
    }) : null,
    showPlanModal && pendingPlan ? h(WsgPlanApprovalModal, {
      proposal: pendingPlan,
      run: activeRun,
      modelDirectories,
      refSessionId: currentSessionId || allNodes[0]?.sessionId || '',
      onClose: () => setShowPlanModal(false),
      onApprove: async (payload) => {
        const res = await store?.runAction({ action: 'approve-plan', ...payload })
        const count = res?.result?.workerNodeIds?.length ?? 0
        showToast(`已按规划启动 ${count} 个执行节点`)
      },
      onReject: async (reason) => {
        await store?.runAction({ action: 'reject-plan', reason })
        showToast('已拒绝本次规划')
      },
    }) : null,
    showRoutingModal ? h(WsgRoutingPolicyModal, {
      policy: snapshot?.routingPolicy || null,
      modelDirectories,
      refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
      onClose: () => setShowRoutingModal(false),
      onSave: async (policy) => {
        await store?.runAction({ action: 'routing-policy', policy })
        showToast('已保存角色默认路由分层策略')
      },
    }) : null,
  )
}
