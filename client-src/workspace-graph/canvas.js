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

const WSG_PORT_SIDES = ['top', 'right', 'bottom', 'left']

function wsgPortAnchor(pos, size, side) {
  if (side === 'top') return { x: pos.x + size.w / 2, y: pos.y, nx: 0, ny: -1 }
  if (side === 'bottom') return { x: pos.x + size.w / 2, y: pos.y + size.h, nx: 0, ny: 1 }
  if (side === 'left') return { x: pos.x, y: pos.y + size.h / 2, nx: -1, ny: 0 }
  return { x: pos.x + size.w, y: pos.y + size.h / 2, nx: 1, ny: 0 }
}

function wsgEvalCubic(p0, p1, p2, p3, t = 0.5) {
  const u = 1 - t
  const u2 = u * u
  const t2 = t * t
  return {
    x: u2 * u * p0.x + 3 * u2 * t * p1.x + 3 * u * t2 * p2.x + t2 * t * p3.x,
    y: u2 * u * p0.y + 3 * u2 * t * p1.y + 3 * u * t2 * p2.y + t2 * t * p3.y,
  }
}

function wsgDragLinkPath(x1, y1, nx1, ny1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1)
  const ctrl = Math.max(44, Math.min(160, dist * 0.42))
  const c1x = x1 + nx1 * ctrl
  const c1y = y1 + ny1 * ctrl
  const c2x = x2 - nx1 * Math.min(ctrl * 0.55, 70)
  const c2y = y2 - ny1 * Math.min(ctrl * 0.55, 70)
  return `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`
}

function wsgApplyCurveTarget(a1, cp1, cp2, pEnd, pillT, desiredMid) {
  const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, pillT)
  if (!desiredMid) {
    return {
      d: `M ${a1.x} ${a1.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${pEnd.x} ${pEnd.y}`,
      mx: natural.x,
      my: natural.y,
      naturalMx: natural.x,
      naturalMy: natural.y,
    }
  }
  const u = 1 - pillT
  const denom = 3 * u * u * pillT + 3 * u * pillT * pillT
  const k = denom > 0.05 ? (1 / denom) : (4 / 3)
  const sx = (desiredMid.x - natural.x) * k
  const sy = (desiredMid.y - natural.y) * k
  const c1 = { x: cp1.x + sx, y: cp1.y + sy }
  const c2 = { x: cp2.x + sx, y: cp2.y + sy }
  const exact = wsgEvalCubic(a1, c1, c2, pEnd, pillT)
  return {
    d: `M ${a1.x} ${a1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${pEnd.x} ${pEnd.y}`,
    mx: exact.x,
    my: exact.y,
    naturalMx: natural.x,
    naturalMy: natural.y,
  }
}

/**
 * Compute smart port selection, cubic bezier path, and exact midpoint for an edge
 * based on the relative positions of source & target cards and optional user drag offset.
 * Feedback edges arch cleanly around the outer perimeter (top/bottom or side) and stagger
 * automatically when multiple workers loop back to the same Lead Decision card.
 */
function wsgComputeEdgeGeometry(p1, s1, p2, s2, edge, meta = {}) {
  const isFeedback = edge.kind === 'feedback'
  const c1x = p1.x + s1.w / 2
  const c1y = p1.y + s1.h / 2
  const c2x = p2.x + s2.w / 2
  const c2y = p2.y + s2.h / 2
  const dx = c2x - c1x
  const dy = c2y - c1y
  const gapX = Math.abs(dx) - (s1.w + s2.w) / 2
  const gapY = Math.abs(dy) - (s1.h + s2.h) / 2
  const midCenterY = (c1y + c2y) / 2
  const maxRightEdge = Math.max(p1.x + s1.w, p2.x + s2.w)
  const minLeftEdge = Math.min(p1.x, p2.x)

  const customOffset = meta.curveOffset || edge.curveOffset || null
  const dragMid = meta.dragMid || null

  let outSide = 'right'
  let inSide = 'left'
  let cp1 = null
  let cp2 = null
  let pillT = 0.5

  if (isFeedback) {
    const slot = meta.feedbackSlot ?? 0
    const slotCount = meta.feedbackSlotCount ?? 1
    let useRight = Math.abs(dy) > Math.abs(dx) * 1.45 && gapY > 10
    let useLeft = false
    let useBottom = meta.feedbackSide === 'bottom'

    // Honor persisted side choice when the user dragged this feedback arc across cards.
    if (dragMid) {
      if (dragMid.x > maxRightEdge + 18) {
        useRight = true
        useLeft = false
      } else if (dragMid.x < minLeftEdge - 18) {
        useRight = false
        useLeft = true
      } else {
        useRight = false
        useLeft = false
        useBottom = dragMid.y > midCenterY
      }
    } else if (customOffset?.side) {
      useRight = customOffset.side === 'right'
      useLeft = customOffset.side === 'left'
      useBottom = customOffset.side === 'bottom'
    }

    if (useRight || useLeft) {
      outSide = useLeft ? 'left' : 'right'
      inSide = useLeft ? 'left' : 'right'
      const a1 = wsgPortAnchor(p1, s1, outSide)
      const a2 = wsgPortAnchor(p2, s2, inSide)
      const arch = 76 + slot * 48
      const outerX = useLeft ? Math.min(a1.x, a2.x) - arch : Math.max(a1.x, a2.x) + arch
      const pEnd = { x: a2.x + a2.nx * 7, y: a2.y + a2.ny * 7 }
      cp1 = { x: outerX, y: a1.y }
      cp2 = { x: outerX, y: pEnd.y }
      pillT = (dragMid || customOffset) ? 0.5 : (slotCount > 1 ? Math.max(0.28, Math.min(0.72, 0.5 + (slot - (slotCount - 1) / 2) * 0.16)) : 0.5)
      const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, pillT)
      const desired = dragMid || (customOffset ? { x: natural.x + customOffset.x, y: natural.y + customOffset.y } : null)
      const res = wsgApplyCurveTarget(a1, cp1, cp2, pEnd, pillT, desired)
      return { ...res, outSide, inSide }
    }

    outSide = useBottom ? 'bottom' : 'top'
    inSide = useBottom ? 'bottom' : 'top'
    const a1 = wsgPortAnchor(p1, s1, outSide)
    const a2 = wsgPortAnchor(p2, s2, inSide)
    const pEnd = { x: a2.x + a2.nx * 7, y: a2.y + a2.ny * 7 }
    const gBounds = meta.groupBounds || null
    const arch = 56 + slot * 42
    const outerY = useBottom
      ? Math.max(a1.y, pEnd.y, gBounds ? gBounds.bottom : -Infinity) + arch
      : Math.min(a1.y, pEnd.y, gBounds ? gBounds.top : Infinity) - arch
    cp1 = { x: a1.x, y: outerY }
    cp2 = { x: pEnd.x, y: outerY }
    pillT = (dragMid || customOffset) ? 0.5 : (slotCount > 1 ? Math.max(0.26, Math.min(0.74, 0.5 + (slot - (slotCount - 1) / 2) * 0.18)) : 0.5)
    const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, pillT)
    const desired = dragMid || (customOffset ? { x: natural.x + customOffset.x, y: natural.y + customOffset.y } : null)
    const res = wsgApplyCurveTarget(a1, cp1, cp2, pEnd, pillT, desired)
    return { ...res, outSide, inSide }
  }

  // Forward / context / delegate edge: pick best side pair automatically from relative geometry,
  // avoiding ports whose corridor or vertical span is blocked by an intermediate sibling card.
  const obstacles = Array.isArray(meta.obstacles) ? meta.obstacles : []
  const corridorBlocked = (p, s, side) => {
    if (obstacles.length === 0) return false
    const a = wsgPortAnchor(p, s, side)
    const cx = a.x + a.nx * 32
    const cy = a.y + a.ny * 32
    const minX = Math.min(a.x, cx) - 8
    const maxX = Math.max(a.x, cx) + 8
    const minY = Math.min(a.y, cy) - 8
    const maxY = Math.max(a.y, cy) + 8
    for (const o of obstacles) {
      if (maxX > o.x && minX < o.x + o.w && maxY > o.y && minY < o.y + o.h) return true
    }
    return false
  }
  const hasBetweenVerticalObstacle = () => {
    if (obstacles.length === 0) return false
    const topY = Math.min(p1.y + s1.h, p2.y + s2.h)
    const botY = Math.max(p1.y, p2.y)
    if (botY <= topY + 6) return false
    const minX = Math.min(p1.x, p2.x) + 12
    const maxX = Math.max(p1.x + s1.w, p2.x + s2.w) - 12
    return obstacles.some((o) => o.y < botY - 4 && o.y + o.h > topY + 4 && o.x + o.w > minX && o.x < maxX)
  }

  const findHorizontalObstacles = () => {
    if (obstacles.length === 0) return []
    const leftX = Math.min(p1.x + s1.w, p2.x + s2.w)
    const rightX = Math.max(p1.x, p2.x)
    if (rightX <= leftX + 12) return []
    const bandTop = Math.min(p1.y, p2.y) - 6
    const bandBot = Math.max(p1.y + s1.h, p2.y + s2.h) + 6
    return obstacles.filter((o) => o.x + o.w > leftX + 8 && o.x < rightX - 8 && o.y + o.h > bandTop && o.y < bandBot)
  }

  const isLeftToRightColumn = dx > (s1.w + s2.w) * 0.45 && gapX > 36
  const isSameColumn = Math.abs(dx) < Math.min(s1.w, s2.w) * 0.65 && gapY > 0
  const horizBlocking = isLeftToRightColumn ? findHorizontalObstacles() : []
  if (isLeftToRightColumn && horizBlocking.length > 0) {
    // Horizontal cross-column edge blocked by intermediate card(s) (e.g. Lead -> C over E, or E -> R over C/T):
    // route cleanly around the outside (bottom or top) with staggered lane offset instead of cutting through cards.
    const blockTop = Math.min(...horizBlocking.map((o) => o.y), p1.y, p2.y)
    const blockBot = Math.max(...horizBlocking.map((o) => o.y + o.h), p1.y + s1.h, p2.y + s2.h)
    const gBounds = meta.groupBounds || null
    // Prefer bottom corridor so top remains clean for orange feedback loops, unless explicitly dragged above.
    let routeTop = meta.crossSide === 'top'
    if (dragMid) routeTop = dragMid.y < midCenterY
    else if (customOffset?.side === 'top') routeTop = true
    else if (customOffset?.side === 'bottom') routeTop = false
    const side = routeTop ? 'top' : 'bottom'
    const a1h = wsgPortAnchor(p1, s1, side)
    const a2h = wsgPortAnchor(p2, s2, side)
    const pEndH = { x: a2h.x + a2h.nx * 7, y: a2h.y + a2h.ny * 7 }
    const slot = meta.crossSlot ?? 0
    const laneOffset = 34 + slot * 26
    const outerY = routeTop
      ? Math.min(blockTop, gBounds ? gBounds.top : blockTop) - laneOffset
      : Math.max(blockBot, gBounds ? gBounds.bottom : blockBot) + laneOffset
    const cp1h = { x: a1h.x + (pEndH.x - a1h.x) * 0.14, y: outerY }
    const cp2h = { x: pEndH.x - (pEndH.x - a1h.x) * 0.14, y: outerY }
    const naturalH = wsgEvalCubic(a1h, cp1h, cp2h, pEndH, 0.5)
    const desiredH = dragMid || (customOffset ? { x: naturalH.x + customOffset.x, y: naturalH.y + customOffset.y } : null)
    const resH = wsgApplyCurveTarget(a1h, cp1h, cp2h, pEndH, 0.5, desiredH)
    return { ...resH, outSide: side, inSide: side }
  }
  if (isLeftToRightColumn) {
    // Lead/left column delegating to right column: always enter target's LEFT port so bottom cards connect cleanly.
    outSide = dy > s1.h * 0.85 ? 'bottom' : 'right'
    inSide = 'left'
  } else if (isSameColumn && hasBetweenVerticalObstacle()) {
    // Same-column skip edge (e.g. E -> C or E -> T skipping W): route cleanly along the outer side corridor!
    const a1r = wsgPortAnchor(p1, s1, 'right')
    const a2r = wsgPortAnchor(p2, s2, 'right')
    const a1l = wsgPortAnchor(p1, s1, 'left')
    const a2l = wsgPortAnchor(p2, s2, 'left')
    const skipRight = !obstacles.some((o) => o.x > Math.max(p1.x + s1.w, p2.x + s2.w) - 4 && o.x < Math.max(a1r.x, a2r.x) + 72 && o.y + o.h > Math.min(a1r.y, a2r.y) && o.y < Math.max(a1r.y, a2r.y))
    const side = skipRight ? 'right' : 'left'
    const a1s = skipRight ? a1r : a1l
    const a2s = skipRight ? a2r : a2l
    const pEndS = { x: a2s.x + a2s.nx * 7, y: a2s.y + a2s.ny * 7 }
    const laneOffset = 52 + Math.min(120, Math.abs(dy) * 0.08)
    const outerX = skipRight ? Math.max(a1s.x, pEndS.x) + laneOffset : Math.min(a1s.x, pEndS.x) - laneOffset
    const cp1s = { x: outerX, y: a1s.y }
    const cp2s = { x: outerX, y: pEndS.y }
    const naturalS = wsgEvalCubic(a1s, cp1s, cp2s, pEndS, 0.5)
    const desiredS = dragMid || (customOffset ? { x: naturalS.x + customOffset.x, y: naturalS.y + customOffset.y } : null)
    const resS = wsgApplyCurveTarget(a1s, cp1s, cp2s, pEndS, 0.5, desiredS)
    return { ...resS, outSide: side, inSide: side }
  } else if (gapX >= gapY) {
    outSide = dx >= 0 ? 'right' : 'left'
    inSide = dx >= 0 ? 'left' : 'right'
  } else {
    outSide = dy >= 0 ? 'bottom' : 'top'
    inSide = dy >= 0 ? 'top' : 'bottom'
  }
  if (obstacles.length > 0 && (corridorBlocked(p1, s1, outSide) || corridorBlocked(p2, s2, inSide))) {
    const candidates = [
      [outSide, inSide],
      [dy >= 0 ? 'bottom' : 'top', dy >= 0 ? 'top' : 'bottom'],
      [dx >= 0 ? 'right' : 'left', dx >= 0 ? 'left' : 'right'],
      ['bottom', 'left'],
      ['top', 'left'],
      ['right', 'top'],
      ['right', 'bottom'],
    ]
    for (const [oSide, iSide] of candidates) {
      if (!corridorBlocked(p1, s1, oSide) && !corridorBlocked(p2, s2, iSide)) {
        outSide = oSide
        inSide = iSide
        break
      }
    }
  }

  const a1 = wsgPortAnchor(p1, s1, outSide)
  const a2 = wsgPortAnchor(p2, s2, inSide)
  // Stop arrow cleanly at the outer rim of the 12px target port circle.
  const pEnd = { x: a2.x + a2.nx * 7, y: a2.y + a2.ny * 7 }
  const dist = Math.hypot(pEnd.x - a1.x, pEnd.y - a1.y)
  const ctrl = Math.max(46, Math.min(180, dist * 0.4))
  // Slightly bow bidirectional non-feedback edges apart so they never overlap each other.
  const bow = meta.hasReverse ? (outSide === 'right' || outSide === 'bottom' ? -26 : 26) : 0
  const perpX = outSide === 'top' || outSide === 'bottom' ? bow : 0
  const perpY = outSide === 'left' || outSide === 'right' ? bow : 0

  cp1 = { x: a1.x + a1.nx * ctrl + perpX, y: a1.y + a1.ny * ctrl + perpY }
  cp2 = { x: pEnd.x + a2.nx * ctrl + perpX, y: pEnd.y + a2.ny * ctrl + perpY }
  const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, 0.5)
  const desired = dragMid || (customOffset ? { x: natural.x + customOffset.x, y: natural.y + customOffset.y } : null)
  const res = wsgApplyCurveTarget(a1, cp1, cp2, pEnd, 0.5, desired)
  return { ...res, outSide, inSide }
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
  ['manual', '手动', '手动模式：由你建节点与连线；启动闭环后自动挂橙色回流线，主决策直接派发既有节点'],
  ['semi_auto', '审批', '审批建点模式：主决策自动生成草稿卡片，逐个审核/改模型后批准启动'],
  ['full_auto', '全自动', '全自动模式：主决策自动拆解建点并闭环执行（受轮次与节点数上限保护）'],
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
    useSessionStatus,
    subscribeSessionAlerts,
    getSessionAlertsSnapshot,
    clearSessionAlert,
    sessionId: propSessionId,
  } = props || {}
  const [projects, setProjects] = useState([])
  const [preferredWs, setPreferredWs] = useState(() => getPreferredWorkspaceId())
  const [lockedWsId, setLockedWsId] = useState('')
  const [filterMode, setFilterMode] = useState('all')
  const [viewport, setViewport] = useState({ tx: 24, ty: 24, scale: 1 })
  const [selectedNodeId, setSelectedNodeId] = useState(null)
  const [inspectorTab, setInspectorTab] = useState('chat')
  const [inlinePicker, setInlinePicker] = useState(null) // { nodeId, kind: 'role' | 'model' } | null
  const [inlineBusyId, setInlineBusyId] = useState(null)
  const [addingFromId, setAddingFromId] = useState(null)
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
  const [showGuideModal, setShowGuideModal] = useState(false)
  const [removeTarget, setRemoveTarget] = useState(null) // { node, title, supportsNativeArchive, supportsNativeDelete }
  const [removeBusy, setRemoveBusy] = useState(false)
  const [dismissedRunId, setDismissedRunId] = useState(null)
  const [forcingFeedback, setForcingFeedback] = useState(false)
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
  const [localEdgeMids, setLocalEdgeMids] = useState({}) // edgeId -> { x, y } absolute target mid during drag

  const panStartRef = useRef(null)
  const nodeDragRef = useRef(null)
  const groupDragRef = useRef(null)
  const dragRafRef = useRef(0)
  const pendingDragPatchRef = useRef({ coords: null, edgeMid: null, link: null, pan: null })
  const finalizeRef = useRef(null)
  const [hoveredNodeId, setHoveredNodeId] = useState(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState(null)
  const [showAllEdgeLabels, setShowAllEdgeLabels] = useState(false)
  const pendingFitAfterLayoutRef = useRef(false)
  const seenCompletedRunIdsRef = useRef(new Set())
  const seenApprovedReviewKeysRef = useRef(new Set())
  const [dismissedCompleteRunId, setDismissedCompleteRunId] = useState(null)
  const [rebuildTarget, setRebuildTarget] = useState(null)
  const [rebuildBusy, setRebuildBusy] = useState(false)
  const [showTemplatesModal, setShowTemplatesModal] = useState(false)
  const [reviewModalTab, setReviewModalTab] = useState(null)
  const [showLogsModal, setShowLogsModal] = useState(false)
  const [showContextScopeModal, setShowContextScopeModal] = useState(false)
  const [stoppingNodeId, setStoppingNodeId] = useState(null)
  const [draggingGroupId, setDraggingGroupId] = useState(null)
  const [flashNodeId, setFlashNodeId] = useState(null)
  const flashTimerRef = useRef(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchWrapRef = useRef(null)
  const [approvalOpen, setApprovalOpen] = useState(false)
  const approvalWrapRef = useRef(null)
  const linkDragRef = useRef(null)
  const edgeDragRef = useRef(null)
  const edgeGeometriesRef = useRef(new Map())
  const suppressEdgeClickRef = useRef(null)
  const quickAddNextNodeRef = useRef(null)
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
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
      resizerCleanupRef.current?.()
    }
  }, [])

  // Unconditional React Hook invocations (satisfies Rules of Hooks even when optional host hooks are absent).
  const useWorkspacesHook = typeof useWorkspaces === 'function' ? useWorkspaces : WSG_NOOP_LIST_HOOK
  const useSessionsHook = typeof useSessions === 'function' ? useSessions : WSG_NOOP_MAP_HOOK
  const useSessionStatusHook = typeof useSessionStatus === 'function' ? useSessionStatus : WSG_NOOP_MAP_HOOK
  const wsItems = useWorkspacesHook((s) => s?.items ?? []) || []
  const hostSessionsById = useSessionsHook((s) => s?.byId ?? {}) || {}
  const rawSessionStatus = useSessionStatusHook((s) => s)
  const getLiveSessionFact = (sid) => {
    if (!sid || !rawSessionStatus) return null
    if (typeof rawSessionStatus.get === 'function') return rawSessionStatus.get(sid) ?? null
    return rawSessionStatus[sid] ?? null
  }
  const [sessionAlerts, setSessionAlerts] = useState(() => (typeof getSessionAlertsSnapshot === 'function' ? getSessionAlertsSnapshot() : {}))
  useEffect(() => {
    if (typeof subscribeSessionAlerts !== 'function') return undefined
    setSessionAlerts(typeof getSessionAlertsSnapshot === 'function' ? getSessionAlertsSnapshot() : {})
    return subscribeSessionAlerts((next) => setSessionAlerts(next || {}))
  }, [subscribeSessionAlerts, getSessionAlertsSnapshot])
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
  useEffect(() => {
    if (!selectedNodeId || typeof clearSessionAlert !== 'function') return
    const sel = snapshot?.nodes?.find((n) => n.id === selectedNodeId)
    if (sel?.sessionId) clearSessionAlert(sel.sessionId)
  }, [selectedNodeId, snapshot, clearSessionAlert])
  // Only fall back to host memory grid when backend explicitly failed (`error`),
  // so cold-start loading never flashes a scrambled temporary layout before saved coordinates arrive.
  const allNodes = useMemo(() => {
    if (snapshot?.nodes) return snapshot.nodes
    if (storeState?.status !== 'error') return []
    const ws = (wsItems || []).find((w) => w.workspaceId === activeWorkspaceId)
    if (!ws || !Array.isArray(ws.sessionIds)) return []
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
  }, [snapshot, storeState?.status, wsItems, activeWorkspaceId, hostSessionsById, activeWsTitle])
  const allEdges = snapshot?.edges || []
  const allGroups = snapshot?.groups || []

  const nodesById = useMemo(() => {
    const map = new Map()
    for (const n of allNodes) map.set(n.id, n)
    return map
  }, [allNodes])

  // Collapse `planned-node` rework drafts onto their surviving target card for in-place approval.
  const pendingReworkByTargetId = useMemo(() => {
    const map = new Map()
    for (const n of allNodes) {
      if (!n || n.hiddenOnCanvas || n.kind !== 'planned-node' || !n.reuseNodeId) continue
      const target = nodesById.get(n.reuseNodeId)
      if (target && !target.hiddenOnCanvas && target.kind !== 'planned-node') {
        map.set(n.reuseNodeId, n)
      }
    }
    return map
  }, [allNodes, nodesById])

  const foldedReworkDraftIds = useMemo(() => {
    const ids = new Set()
    for (const draft of pendingReworkByTargetId.values()) ids.add(draft.id)
    return ids
  }, [pendingReworkByTargetId])

  const visibleNodes = useMemo(() => {
    return allNodes.filter((n) => {
      if (n.hiddenOnCanvas) return false
      if (foldedReworkDraftIds.has(n.id)) return false
      if (filterMode === 'working') return n.status === 'running'
      if (filterMode === 'external') return n.kind === 'external-session'
      return true
    })
  }, [allNodes, filterMode, foldedReworkDraftIds])

  const refSessionForCatalog = currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || ''
  const inlineAgentCatalog = useWsgAgentCatalog(modelDirectories, refSessionForCatalog)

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
    // Middle mouse button (button === 1) pans anywhere on the canvas (including over nodes);
    // Left mouse button (button === 0) pans only on empty canvas space.
    const isMiddle = e.button === 1
    const isLeft = e.button === 0
    if (!isMiddle && !isLeft) return
    if (isMiddle) {
      e.preventDefault()
    } else {
      if (e.target.closest('.dshwg-node') || e.target.closest('.dshwg-edge-pill') || e.target.closest('.dshwg-group') || e.target.closest('.dshwg-composer-bar') || e.target.closest('.dshwg-hud')) return
      setInlinePicker(null)
      if (!inspectorPinned) {
        setSelectedNodeId(null)
        setSelectedEdgeId(null)
        setPreviewText('')
      }
    }
    panStartRef.current = { x: e.clientX, y: e.clientY, tx: viewportRef.current.tx, ty: viewportRef.current.ty }
    setPanning(true)
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
  }

  const flushScheduledDrag = () => {
    dragRafRef.current = 0
    const patch = pendingDragPatchRef.current
    if (patch.pan) {
      const pan = patch.pan
      patch.pan = null
      setViewport((prev) => ({ ...prev, tx: pan.tx, ty: pan.ty }))
    }
    if (patch.coords) {
      const coords = patch.coords
      patch.coords = null
      setLocalCoords((prev) => ({ ...prev, ...coords }))
    }
    if (patch.edgeMid) {
      const em = patch.edgeMid
      patch.edgeMid = null
      setLocalEdgeMids((prev) => ({ ...prev, [em.id]: { x: em.x, y: em.y } }))
    }
    if (patch.link) {
      const lnk = patch.link
      patch.link = null
      setDragLink(lnk)
    }
  }
  const scheduleDragPatch = (partial) => {
    const cur = pendingDragPatchRef.current
    if (partial.pan) cur.pan = partial.pan
    if (partial.coords) cur.coords = { ...(cur.coords || {}), ...partial.coords }
    if (partial.edgeMid) cur.edgeMid = partial.edgeMid
    if (partial.link) cur.link = partial.link
    if (!dragRafRef.current) {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        dragRafRef.current = window.requestAnimationFrame(flushScheduledDrag)
      } else {
        flushScheduledDrag()
      }
    }
  }

  const finalizePointerInteraction = (clientX = null, clientY = null, cancelled = false) => {
    if (dragRafRef.current && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(dragRafRef.current)
      dragRafRef.current = 0
    }
    pendingDragPatchRef.current = { coords: null, edgeMid: null, link: null, pan: null }
    if (panStartRef.current) {
      panStartRef.current = null
      setPanning(false)
    }
    const gdrag = groupDragRef.current
    if (gdrag) {
      groupDragRef.current = null
      setDraggingGroupId(null)
      if (gdrag.moved && !cancelled && store) {
        const items = gdrag.lastItems || []
        const ids = new Set(items.map((it) => it.nodeId))
        setLocalCoords((prev) => {
          const next = { ...prev }
          for (const id of ids) delete next[id]
          return next
        })
        if (items.length > 0) {
          store.nodeAction({ action: 'move-batch', items })
            .catch((err) => showToast(String(err?.message ?? err)))
        }
      } else if (!gdrag.moved && !cancelled) {
        setInlinePicker(null)
        if (!inspectorPinned) {
          setSelectedNodeId(null)
          setSelectedEdgeId(null)
          setPreviewText('')
        }
      }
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
      } else if (!drag.moved && !cancelled) {
        // Only a pure click (without dragging) opens the right-side inspector panel.
        setSelectedNodeId(drag.nodeId)
        setSelectedEdgeId(null)
        setPreviewText('')
      }
    }
    const edrag = edgeDragRef.current
    if (edrag) {
      edgeDragRef.current = null
      const { edge, moved, lastMx, lastMy, naturalMx, naturalMy } = edrag
      setLocalEdgeMids((prev) => {
        if (!(edge.id in prev)) return prev
        const next = { ...prev }
        delete next[edge.id]
        return next
      })
      if (moved && !cancelled && store) {
        suppressEdgeClickRef.current = edge.id
        setTimeout(() => {
          if (suppressEdgeClickRef.current === edge.id) suppressEdgeClickRef.current = null
        }, 120)
        // Recompute natural midpoint for the final flipped side so releasing across cards never jumps!
        const finalGeom = edgeGeometriesRef.current?.get(edge.id)
        const baseNatX = finalGeom?.naturalMx ?? naturalMx
        const baseNatY = finalGeom?.naturalMy ?? naturalMy
        const offset = {
          x: Math.round(lastMx - baseNatX),
          y: Math.round(lastMy - baseNatY),
        }
        if (edge.kind === 'feedback' && finalGeom?.outSide) {
          offset.side = finalGeom.outSide
        }
        store.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch: { curveOffset: offset } })
          .catch((err) => showToast(String(err?.message ?? err)))
      }
    }
    const link = linkDragRef.current
    if (link) {
      linkDragRef.current = null
      setDragLink(null)
      if (!link.moved) {
        if (!cancelled && link.isAddable) {
          void quickAddNextNodeRef.current?.(link.node, link.side || 'right')
        }
      } else if (!cancelled && clientX !== null && clientY !== null) {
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

  finalizeRef.current = finalizePointerInteraction

  // Always track & release active drag/pan/link globally even if cursor leaves the viewport onto toolbar/inspector.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onGlobalMove = (e) => {
      if (!panStartRef.current && !nodeDragRef.current && !groupDragRef.current && !linkDragRef.current && !edgeDragRef.current) return
      if (e.buttons === 0) {
        finalizeRef.current?.(null, null)
        return
      }
      const pan = panStartRef.current
      if (pan) {
        const nextTx = pan.tx + (e.clientX - pan.x)
        const nextTy = pan.ty + (e.clientY - pan.y)
        scheduleDragPatch({ pan: { tx: nextTx, ty: nextTy } })
        return
      }
      const edrag = edgeDragRef.current
      if (edrag) {
        const dx = (e.clientX - edrag.startX) / viewportRef.current.scale
        const dy = (e.clientY - edrag.startY) / viewportRef.current.scale
        if (!edrag.moved && Math.hypot(e.clientX - edrag.startX, e.clientY - edrag.startY) >= 5) {
          edrag.moved = true
        }
        if (edrag.moved) {
          edrag.lastMx = edrag.origMx + dx
          edrag.lastMy = edrag.origMy + dy
          scheduleDragPatch({ edgeMid: { id: edrag.edge.id, x: edrag.lastMx, y: edrag.lastMy } })
        }
        return
      }
      const gdrag = groupDragRef.current
      if (gdrag) {
        const dx = (e.clientX - gdrag.startX) / viewportRef.current.scale
        const dy = (e.clientY - gdrag.startY) / viewportRef.current.scale
        if (!gdrag.moved && Math.hypot(e.clientX - gdrag.startX, e.clientY - gdrag.startY) >= 4) {
          gdrag.moved = true
        }
        if (gdrag.moved) {
          const rdx = Math.round(dx)
          const rdy = Math.round(dy)
          const items = gdrag.origins.map((o) => ({ nodeId: o.nodeId, x: o.x + rdx, y: o.y + rdy }))
          gdrag.lastItems = items
          const coords = {}
          for (const it of items) coords[it.nodeId] = { x: it.x, y: it.y }
          scheduleDragPatch({ coords })
        }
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
          scheduleDragPatch({ coords: { [drag.nodeId]: { x: nextX, y: nextY } } })
        }
        return
      }
      const link = linkDragRef.current
      if (link && viewportElRef.current) {
        if (!link.moved && Math.hypot(e.clientX - link.startX, e.clientY - link.startY) >= 5) {
          link.moved = true
        }
        if (link.moved) {
          const rect = viewportElRef.current.getBoundingClientRect()
          const pt = screenToStage(e.clientX, e.clientY, rect)
          scheduleDragPatch({ link: { fromId: link.fromId, x1: link.x1, y1: link.y1, nx1: link.nx1, ny1: link.ny1, x2: pt.x, y2: pt.y } })
        }
      }
    }
    const onGlobalUp = (e) => {
      if (panStartRef.current || nodeDragRef.current || groupDragRef.current || linkDragRef.current || edgeDragRef.current) {
        finalizeRef.current?.(e?.clientX ?? null, e?.clientY ?? null, e?.type === 'pointercancel')
      }
    }
    const onBlur = () => finalizeRef.current?.(null, null, true)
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

  // Native non-passive wheel handler: mouse wheel ALWAYS zooms around cursor (never pans vertically/horizontally).
  // Panning is exclusively middle-button drag anywhere or left-button drag on empty canvas space.
  useEffect(() => {
    const el = viewportElRef.current
    if (!el) return undefined
    const handleWheel = (e) => {
      if (e.target?.closest?.('.dshwg-turns-rail, .dshwg-inspector, .dshwg-modal, .dshwg-composer-bar, .dshwg-node-popover')) return
      e.preventDefault()
      const lineScale = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1)
      const dy = e.deltaY * lineScale
      if (!dy) return
      const isPinchOrCtrl = e.ctrlKey || e.metaKey
      const rect = el.getBoundingClientRect()
      const cx = e.clientX - rect.left
      const cy = e.clientY - rect.top
      const intensity = isPinchOrCtrl ? 0.008 : 0.0022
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
    const preventMiddleAutoScroll = (e) => {
      if (e.button === 1) e.preventDefault()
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
    el.addEventListener('mousedown', preventMiddleAutoScroll)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      el.removeEventListener('wheel', handleWheel)
      el.removeEventListener('mousedown', preventMiddleAutoScroll)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const onViewportPointerUp = (e) => {
    finalizePointerInteraction(e.clientX, e.clientY, e?.type === 'pointercancel')
  }

  const startNodeDrag = (e, node) => {
    // Allow middle mouse button to bubble to viewport for canvas panning even when pointer is over a node.
    if (e.button !== 0 || e.target.closest('button') || e.target.closest('input') || e.target.closest('select') || e.target.closest('.dshwg-node-popover') || e.target.closest('.dshwg-port') || e.target.closest('.dshwg-turns-rail')) return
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
  }

  const startPortLink = (e, node, side = 'right') => {
    if (e.button !== 0) return
    e.stopPropagation()
    const pos = getNodePos(node)
    const size = getNodeSize(node)
    const anchor = wsgPortAnchor(pos, size, side)
    linkDragRef.current = {
      fromId: node.id,
      node,
      side,
      isAddable: node.kind !== 'planned-node',
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      x1: anchor.x,
      y1: anchor.y,
      nx1: anchor.nx,
      ny1: anchor.ny,
    }
  }

  const quickAddNextNode = async (node, side = 'right') => {
    if (!store || addingFromId) return
    const pos = getNodePos(node)
    const size = getNodeSize(node)
    const nextRole = node.role === 'decision'
      ? 'implementer'
      : (['implementer', 'researcher', 'tester'].includes(node.role) ? 'reviewer' : 'implementer')
    let baseX = pos.x + size.w + 136
    let baseY = pos.y
    let stepX = 0
    let stepY = Math.max(196, size.h + 52)
    if (side === 'left') {
      baseX = pos.x - size.w - 136
      baseY = pos.y
    } else if (side === 'bottom') {
      baseX = pos.x
      baseY = pos.y + size.h + 116
      stepX = size.w + 44
      stepY = 0
    } else if (side === 'top') {
      baseX = pos.x
      baseY = pos.y - size.h - 116
      stepX = size.w + 44
      stepY = 0
    }
    const existing = visibleNodes.filter((n) => n.id !== node.id)
    for (let i = 0; i < 12; i += 1) {
      const collides = existing.some((other) => {
        const op = getNodePos(other)
        const os = getNodeSize(other)
        return Math.abs(op.x - baseX) < size.w + 20 && Math.abs(op.y - baseY) < os.h + 20
      })
      if (!collides) break
      baseX += stepX
      baseY += stepY
    }
    const rp = snapshot?.routingPolicy || null
    const rolePolicy = wsgPickRoleRoute(rp, nextRole)
    const provider = rolePolicy?.provider || 'dsh'
    const model = rolePolicy?.model || null
    const reasoningEffort = rolePolicy?.reasoningEffort || null
    const roleLabel = WSG_ROLE_LABELS[nextRole] || '新会话'
    const siblingCount = allEdges.filter((ed) => ed.from === node.id).length + 1
    const title = `${roleLabel}节点 ${siblingCount}`
    setAddingFromId(`${node.id}:${side}`)
    try {
      await store.createSession({
        targetWorkspaceId: activeWorkspaceId,
        title,
        prompt: '',
        role: nextRole,
        isolation: 'shared',
        provider,
        model,
        reasoningEffort,
        upstreamEdges: [{ from: node.id, mode: 'brief' }],
        x: Math.round(baseX),
        y: Math.round(baseY),
      })
      showToast(`已添加「${title}」，可点击卡片直接切换角色与模型`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    } finally {
      setAddingFromId(null)
    }
  }
  quickAddNextNodeRef.current = quickAddNextNode

  const focusNode = (target, { select = true } = {}) => {
    if (!target) return
    const el = viewportElRef.current
    const nodeId = target.id || (target.sessionId ? `sess:${target.sessionId}` : null)
    const live = nodeId ? allNodes.find((n) => n.id === nodeId) : null
    const x = Number.isFinite(target.x) ? target.x : (live ? getNodePos(live).x : NaN)
    const y = Number.isFinite(target.y) ? target.y : (live ? getNodePos(live).y : NaN)
    if (el && Number.isFinite(x) && Number.isFinite(y)) {
      const rect = el.getBoundingClientRect()
      const size = live ? getNodeSize(live) : { w: 268, h: 168 }
      const nextScale = Math.max(0.75, Math.min(1.05, viewportRef.current.scale || 1))
      const tx = Math.round(rect.width / 2 - (x + size.w / 2) * nextScale)
      const ty = Math.round(rect.height / 2 - (y + size.h / 2) * nextScale)
      setViewport({ tx, ty, scale: nextScale })
    }
    if (nodeId) {
      if (select) {
        setSelectedNodeId(nodeId)
        setSelectedEdgeId(null)
      }
      setFlashNodeId(nodeId)
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
      flashTimerRef.current = setTimeout(() => {
        setFlashNodeId((cur) => (cur === nodeId ? null : cur))
      }, 1800)
    }
  }

  useEffect(() => {
    if (!searchOpen || typeof window === 'undefined') return undefined
    const onDown = (e) => {
      if (!searchWrapRef.current?.contains?.(e.target)) setSearchOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [searchOpen])

  useEffect(() => {
    if (!approvalOpen || typeof window === 'undefined') return undefined
    const onDown = (e) => {
      if (!approvalWrapRef.current?.contains?.(e.target)) setApprovalOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [approvalOpen])

  const pendingApprovalNodes = useMemo(() => (
    allNodes.filter((n) => {
      if (!n || n.hiddenOnCanvas || n.kind === 'planned-node' || !n.sessionId) return false
      const fact = getLiveSessionFact(n.sessionId)
      const row = hostSessionsById[n.sessionId]
      return Boolean(fact?.pendingInteraction || row?.pendingInteraction)
    })
  ), [allNodes, rawSessionStatus, hostSessionsById])

  useEffect(() => {
    if (pendingApprovalNodes.length <= 1 && approvalOpen) setApprovalOpen(false)
  }, [pendingApprovalNodes.length, approvalOpen])

  const jumpToApprovalNode = (target) => {
    if (!target) return
    if (filterMode !== 'all') setFilterMode('all')
    setInspectorTab('chat')
    setApprovalOpen(false)
    focusNode(target, { select: true })
  }

  useEffect(() => () => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
  }, [])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return allNodes
      .filter((n) => !n.hiddenOnCanvas)
      .filter((n) => {
        const hay = [
          resolveNodeTitle(n),
          n.alias,
          n.title,
          n.role,
          WSG_ROLE_LABELS[n.role] || '',
          n.provider,
          n.model,
          n.sourceWorkspaceTitle,
          n.sessionId,
        ].filter(Boolean).join(' ').toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 12)
  }, [allNodes, searchQuery])

  useEffect(() => {
    if (!pendingFitAfterLayoutRef.current) return
    pendingFitAfterLayoutRef.current = false
    const raf = requestAnimationFrame(() => fitCanvasToNodes())
    return () => cancelAnimationFrame(raf)
  }, [snapshot])

  const fitCanvasToNodes = () => {
    const el = viewportElRef.current
    if (!el || visibleNodes.length === 0) {
      setViewport({ tx: 24, ty: 24, scale: 1 })
      return
    }
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
    for (const n of visibleNodes) {
      const p = getNodePos(n)
      const s = getNodeSize(n)
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x + s.w)
      maxY = Math.max(maxY, p.y + s.h)
    }
    const rect = el.getBoundingClientRect()
    const pad = 76
    const bw = Math.max(1, maxX - minX)
    const bh = Math.max(1, maxY - minY)
    const scale = Math.max(0.4, Math.min(1.15, Number(Math.min((rect.width - pad * 2) / bw, (rect.height - pad * 2) / bh).toFixed(2))))
    const tx = Math.round((rect.width - bw * scale) / 2 - minX * scale)
    const ty = Math.round((rect.height - bh * scale) / 2 - minY * scale)
    setViewport({ tx, ty, scale })
  }

  const handleInlineRoleSelect = async (node, nextRole) => {
    if (!store || !node) return
    setInlineBusyId(node.id)
    try {
      if (node.kind === 'planned-node') {
        await store.runAction({ action: 'update-planned-node', nodeId: node.id, patch: { role: nextRole } })
      } else {
        await store.nodeAction({ action: 'update-meta', nodeId: node.id, patch: { role: nextRole } })
      }
      setInlinePicker(null)
      showToast(`已将「${resolveNodeTitle(node)}」切换为「${WSG_ROLE_LABELS[nextRole] || nextRole}」`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    } finally {
      setInlineBusyId(null)
    }
  }

  const WSG_PERM_PILL_LABELS = {
    '': '默认',
    'read-only': '只读',
    'workspace-write': '可写',
    'danger-full-access': '完全',
  }
  const WSG_PERM_FULL_OPTIONS = [
    ['', '跟随 DSH 默认'],
    ['read-only', '只读'],
    ['workspace-write', '工作区可写'],
    ['danger-full-access', '完全权限'],
  ]
  const handleInlinePermissionSelect = async (node, nextPerm) => {
    if (!store || !node) return
    const normalized = nextPerm || null
    setInlineBusyId(node.id)
    try {
      store?.optimisticUpdate?.((snap) => ({
        ...snap,
        nodes: snap.nodes.map((n) => n.id === node.id ? { ...n, permissionPreset: normalized } : n),
      }))
      if (node.kind === 'planned-node') {
        await store.runAction({ action: 'update-planned-node', nodeId: node.id, patch: { permissionPreset: normalized } })
      } else {
        await store.nodeAction({ action: 'update-meta', nodeId: node.id, patch: { permissionPreset: normalized } })
      }
      setInlinePicker(null)
      const label = (WSG_PERM_FULL_OPTIONS.find(([v]) => v === (normalized || '')) || ['', '跟随 DSH 默认'])[1]
      showToast(`已将「${resolveNodeTitle(node)}」权限切换为「${label}」`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    } finally {
      setInlineBusyId(null)
    }
  }

  const handleInlineModelSelect = async (node, nextRoute) => {
    if (!store || !node || !nextRoute) return
    const nextProvider = nextRoute.provider || 'dsh'
    const nextModel = nextRoute.model || null
    const nextEffort = nextRoute.reasoningEffort || null
    setInlineBusyId(node.id)
    try {
      if (node.kind === 'planned-node') {
        await store.runAction({ action: 'update-planned-node', nodeId: node.id, patch: { provider: nextProvider, model: nextModel, reasoningEffort: nextEffort } })
      } else {
        await store.nodeAction({ action: 'select-model', nodeId: node.id, provider: nextProvider, model: nextModel, reasoningEffort: nextEffort })
      }
      showToast(`已切换「${resolveNodeTitle(node)}」路由为 ${nextProvider}${nextModel ? ` · ${nextModel}` : ''}${nextEffort ? ` · ${nextEffort}` : ''}`)
    } catch (err) {
      showToast(String(err?.message ?? err))
    } finally {
      setInlineBusyId(null)
    }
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

  const handleRequestRemoveNode = async (node) => {
    if (!store || !node?.id) return
    if (node.kind === 'planned-node') {
      store.runAction({ action: 'reject-node', nodeId: node.id })
        .then(() => { if (selectedNodeId === node.id) setSelectedNodeId(null); showToast(`已跳过草稿「${node.title}」`) })
        .catch((err) => showToast(String(err?.message ?? err)))
      return
    }
    if (node.kind === 'external-session') {
      handleRemoveExternalNode(node)
      return
    }
    try {
      const res = await store.nodeAction({ action: 'inspect-remove', nodeId: node.id })
      const info = res?.result || {}
      if (!info.hasHistory) {
        if (selectedNodeId === node.id) setSelectedNodeId(null)
        await store.nodeAction({ action: 'archive-and-remove', nodeId: node.id, stopActivity: true })
        showToast(`已归档并移除空白会话「${resolveNodeTitle(node)}」`)
        return
      }
      setRemoveTarget({
        node,
        title: resolveNodeTitle(node),
        supportsNativeArchive: info.supportsNativeArchive !== false,
        supportsNativeDelete: Boolean(info.supportsNativeDelete),
      })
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
  const activeRuns = Array.isArray(snapshot?.activeRuns) ? snapshot.activeRuns : (snapshot?.activeRun ? [snapshot.activeRun] : [])
  const [focusedRunId, setFocusedRunId] = useState(null)
  const activeRun = useMemo(() => {
    if (focusedRunId) {
      const hit = activeRuns.find((r) => r.id === focusedRunId)
      if (hit) return hit
    }
    return snapshot?.activeRun || activeRuns[0] || null
  }, [focusedRunId, activeRuns, snapshot?.activeRun])
  const pendingPlan = activeRun?.activePlan?.status === 'pending' ? activeRun.activePlan : null

  // Notify clearly once when a review approves or a closed-loop run completes.
  useEffect(() => {
    const run = activeRun
    if (run && run.status === 'completed' && !seenCompletedRunIdsRef.current.has(run.id)) {
      seenCompletedRunIdsRef.current.add(run.id)
      const summary = String(run.finalSummary || '').trim()
      const msg = summary
        ? `✓ 闭环任务已完成（共 ${run.round || 1} 轮）：${summary.slice(0, 72)}${summary.length > 72 ? '…' : ''}`
        : `✓ 闭环任务已完成（共 ${run.round || 1} 轮），请查看主决策最终交付`
      showToast(msg)
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('闭环编排任务已完成', { body: summary || `已完成（共 ${run.round || 1} 轮）` })
        }
      } catch { /* ignore */ }
    }
    if (run && !['completed', 'stopped'].includes(run.status)) {
      for (const n of allNodes) {
        if (n?.role !== 'reviewer' || n?.lastHandoff?.verdict !== 'approve') continue
        const key = `${run.id}:${run.round}:${n.id}:${n.lastHandoff.submittedAt || ''}`
        if (seenApprovedReviewKeysRef.current.has(key)) continue
        seenApprovedReviewKeysRef.current.add(key)
        showToast(`✓ 审查节点「${resolveNodeTitle(n)}」已通过验收（approve），正在汇总给主决策结案`)
        break
      }
    }
  }, [activeRun?.id, activeRun?.status, activeRun?.round, activeRun?.finalSummary, allNodes])

  // Compute recursive bounding boxes for CanvasGroup frames (outer frames wrap nested child frames).
  const groupBoxes = useMemo(() => {
    const byId = new Map(allGroups.map((g) => [g.id, g]))
    const childrenByParent = new Map()
    for (const grp of allGroups) {
      const pid = grp.parentGroupId && byId.has(grp.parentGroupId) && grp.parentGroupId !== grp.id ? grp.parentGroupId : null
      if (pid) {
        const list = childrenByParent.get(pid) || []
        list.push(grp.id)
        childrenByParent.set(pid, list)
      }
    }
    const memo = new Map()
    const computeBox = (gid, stack = new Set()) => {
      if (memo.has(gid)) return memo.get(gid)
      if (stack.has(gid)) return null
      const grp = byId.get(gid)
      if (!grp) return null
      stack.add(gid)
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
      for (const m of visibleNodes) {
        if (m.groupId !== gid) continue
        const p = getNodePos(m)
        const s = getNodeSize(m)
        minX = Math.min(minX, p.x)
        minY = Math.min(minY, p.y)
        maxX = Math.max(maxX, p.x + s.w)
        maxY = Math.max(maxY, p.y + s.h)
      }
      for (const cid of childrenByParent.get(gid) || []) {
        const cbox = computeBox(cid, stack)
        if (!cbox) continue
        minX = Math.min(minX, cbox.x - 16)
        minY = Math.min(minY, cbox.y - 22)
        maxX = Math.max(maxX, cbox.x + cbox.w + 16)
        maxY = Math.max(maxY, cbox.y + cbox.h + 16)
      }
      stack.delete(gid)
      if (!Number.isFinite(minX)) { memo.set(gid, null); return null }
      let depth = Number.isFinite(grp.depth) ? grp.depth : 0
      if (!grp.depth && grp.parentGroupId && byId.has(grp.parentGroupId)) {
        let cur = grp.parentGroupId
        const seen = new Set([gid])
        while (cur && byId.has(cur) && !seen.has(cur)) {
          depth += 1
          seen.add(cur)
          cur = byId.get(cur).parentGroupId
        }
      }
      const box = { ...grp, depth, x: minX - 24, y: minY - 34, w: maxX - minX + 56, h: maxY - minY + 58 }
      memo.set(gid, box)
      return box
    }
    const boxes = []
    for (const grp of allGroups) {
      const box = computeBox(grp.id)
      if (box) boxes.push(box)
    }
    // Render outer frames before inner nested frames so child title pills stay clickable on top.
    boxes.sort((a, b) => (a.depth || 0) - (b.depth || 0))
    return boxes
  }, [allGroups, visibleNodes, localCoords, nodeSizes])

  // Precompute smart port routing, non-overlapping feedback arch tiers, and curve midpoints for all visible edges.
  const edgeGeometries = useMemo(() => {
    const map = new Map()
    const nonFeedbackPairs = new Set()
    for (const e of visibleEdges) {
      if (e.kind !== 'feedback') nonFeedbackPairs.add(`${e.from}->${e.to}`)
    }
    // Group feedback edges by target node and split top/bottom arch buckets by vertical center so multiple
    // parallel workers looping back to the same Lead Decision card form clean, non-overlapping perimeter arcs.
    const fbBuckets = new Map()
    for (const e of visibleEdges) {
      if (e.kind !== 'feedback') continue
      const fn = nodesById.get(e.from)
      const tn = nodesById.get(e.to)
      if (!fn || !tn) continue
      const p1 = getNodePos(fn); const s1 = getNodeSize(fn)
      const p2 = getNodePos(tn); const s2 = getNodeSize(tn)
      const c1y = p1.y + s1.h / 2
      const c2y = p2.y + s2.h / 2
      const side = c1y > c2y + s2.h * 0.55 ? 'bottom' : 'top'
      const key = `${e.to}:${side}`
      const list = fbBuckets.get(key) || []
      list.push({ id: e.id, y: c1y, x: p1.x })
      fbBuckets.set(key, list)
    }
    const fbMetaById = new Map()
    for (const [key, list] of fbBuckets.entries()) {
      const side = key.endsWith(':bottom') ? 'bottom' : 'top'
      // Sort inner-to-outer so closer nodes get tighter arches and farther nodes wrap cleanly outside.
      list.sort((a, b) => (side === 'bottom' ? b.y - a.y : a.y - b.y) || (a.x - b.x))
      list.forEach((item, idx) => {
        fbMetaById.set(item.id, { feedbackSide: side, feedbackSlot: idx, feedbackSlotCount: list.length })
      })
    }

    const allRects = visibleNodes.map((n) => {
      const p = getNodePos(n); const s = getNodeSize(n)
      return { id: n.id, groupId: n.groupId || null, x: p.x, y: p.y, w: s.w, h: s.h }
    })
    const boundsForGroup = (gid) => {
      const members = gid ? allRects.filter((r) => r.groupId === gid) : allRects
      const list = members.length > 0 ? members : allRects
      if (list.length === 0) return null
      return {
        left: Math.min(...list.map((r) => r.x)),
        right: Math.max(...list.map((r) => r.x + r.w)),
        top: Math.min(...list.map((r) => r.y)),
        bottom: Math.max(...list.map((r) => r.y + r.h)),
      }
    }
    let crossSlotCounter = 0
    for (const edge of visibleEdges) {
      const fn = nodesById.get(edge.from)
      const tn = nodesById.get(edge.to)
      if (!fn || !tn) continue
      const p1 = getNodePos(fn); const s1 = getNodeSize(fn)
      const p2 = getNodePos(tn); const s2 = getNodeSize(tn)
      const hasReverse = edge.kind !== 'feedback' && nonFeedbackPairs.has(`${edge.to}->${edge.from}`)
      const fbMeta = fbMetaById.get(edge.id) || {}
      const dragMid = localEdgeMids[edge.id] || null
      const obstacles = edge.kind === 'feedback' ? [] : allRects.filter((r) => r.id !== edge.from && r.id !== edge.to)
      const groupBounds = boundsForGroup(fn.groupId || tn.groupId || null)
      const isCrossCol = edge.kind !== 'feedback' && (p2.x - p1.x) > (s1.w + s2.w) * 0.7
      const crossSlot = isCrossCol ? (crossSlotCounter++ % 5) : 0
      map.set(edge.id, wsgComputeEdgeGeometry(p1, s1, p2, s2, edge, { hasReverse, dragMid, obstacles, groupBounds, crossSlot, ...fbMeta }))
    }
    return map
  }, [visibleEdges, nodesById, localCoords, localEdgeMids, nodeSizes])
  edgeGeometriesRef.current = edgeGeometries

  const activeRunStats = useMemo(() => {
    if (!activeRun) return null
    const expected = activeRun.roundTracker?.expectedWorkerIds || []
    const completed = activeRun.roundTracker?.completedWorkerIds || []
    const leadId = activeRun.leadNodeId
    const hasDownstream = expected.length > 0 || allEdges.some((e) => e.from === leadId || (e.to === leadId && e.kind === 'feedback'))
    return {
      expectedCount: expected.length,
      completedCount: completed.length,
      hasDownstream,
    }
  }, [activeRun, allEdges])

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
    // Single-line compact toolbar (grouped with subtle dividers; never wraps into an awkward half-empty 2nd row)
    h('div', { className: 'dshwg-toolbar' },
      closeFullscreenCanvas ? h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '返回当前对话',
        onClick: () => closeFullscreenCanvas(),
      }, '← 对话') : null,
      h('select', {
        className: 'dshwg-select',
        style: { maxWidth: '188px' },
        title: '切换当前项目编排画布',
        value: activeWorkspaceId,
        onChange: (e) => { setLockedWsId(e.target.value); setPreferredWorkspaceId(e.target.value) },
      },
      projectOptions.length === 0
        ? h('option', { value: activeWorkspaceId }, '加载中…')
        : projectOptions.map((p) => h('option', { key: p.workspaceId, value: p.workspaceId }, `${p.title} (${p.sessionCount})`)),
      ),
      h('span', { className: 'dshwg-tb-sep' }),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        'data-variant': 'primary',
        title: '新建或委派真实会话节点（可跨项目委派）',
        onClick: () => { setCreatePreset(null); setShowCreateModal(true) },
      }, '+ 新建'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '引入其他项目中的已有会话作为参考节点',
        onClick: async () => {
          const list = await fetchWorkspaceProjects(true).catch(() => projects)
          setProjects(list)
          setShowCrossModal(true)
        },
      }, '+ 跨项目'),
      h('span', { className: 'dshwg-tb-sep' }),
      h('div', { className: 'dshwg-seg', role: 'group', 'aria-label': '编排模式' },
        WSG_AUTO_MODES.map(([m, label, tip]) => h('button', {
          key: m,
          type: 'button',
          className: 'dshwg-seg-btn',
          'data-active': automationMode === m ? 'true' : 'false',
          title: tip,
          onClick: () => store?.runAction({ action: 'mode', automationMode: m }).then(() => showToast(`已切换为「${label}」模式`)).catch((e) => showToast(String(e?.message ?? e))),
        }, label)),
      ),
      h('span', { className: 'dshwg-tb-sep' }),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '按分组与连接关系自动排版画布并居中显示',
        onClick: () => {
          pendingFitAfterLayoutRef.current = true
          store?.nodeAction({ action: 'auto-layout', mode: 'dag-lr' })
            .then(() => showToast('已自动整理并居中视图'))
            .catch((e) => { pendingFitAfterLayoutRef.current = false; showToast(String(e?.message ?? e)) })
        },
      }, '整理'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '配置主决策/执行/审查角色的默认智能体、强/小模型分层策略与 Markdown 手册位置',
        onClick: () => setShowRoutingModal(true),
      }, '路由与手册'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '将当前画布保存为可复用编排模板，或一键应用已保存模板',
        onClick: () => setShowTemplatesModal(true),
      }, '模板'),
      h('button', {
        type: 'button',
        className: 'dshwg-btn',
        title: '按当前项目动态勾选加载哪些 MCP 服务器与技能（未勾选不进系统提示词，真正省 Token）',
        onClick: () => setShowContextScopeModal(true),
      }, '上下文'),
      staleCount > 0 ? h('button', {
        type: 'button',
        className: 'dshwg-btn',
        'data-active': 'true',
        title: '将全部已更新的上游连线上下文同步到下游',
        onClick: () => store?.edgeAction({ action: 'sync-all-stale' }).then((r) => showToast(`已同步 ${r?.result?.count ?? 0} 条连线`)).catch((e) => showToast(String(e?.message ?? e))),
      }, `↻ 同步(${staleCount})`) : null,
      h('div', { style: { display: 'inline-flex', gap: '5px', alignItems: 'center', marginLeft: 'auto', flexShrink: 0 } },
        h('div', { className: 'dshwg-search-wrap', ref: searchWrapRef },
          h('input', {
            type: 'text',
            className: 'dshwg-search-input',
            placeholder: '搜索会话/角色/模型…',
            'aria-label': '搜索画布会话',
            value: searchQuery,
            onFocus: () => setSearchOpen(true),
            onChange: (e) => {
              setSearchQuery(e.target.value)
              setSearchOpen(true)
            },
            onKeyDown: (e) => {
              if (e.key === 'Escape') {
                setSearchOpen(false)
              } else if (e.key === 'Enter' && searchResults.length > 0) {
                const hit = searchResults[0]
                if (filterMode !== 'all') setFilterMode('all')
                focusNode(hit)
                setSearchOpen(false)
              }
            },
          }),
          searchQuery ? h('button', {
            type: 'button',
            className: 'dshwg-search-clear',
            title: '清空搜索',
            onClick: () => { setSearchQuery(''); setSearchOpen(false) },
          }, '×') : null,
          searchOpen && searchQuery.trim()
            ? h('div', { className: 'dshwg-search-menu', role: 'listbox' },
              searchResults.length === 0
                ? h('div', { style: { padding: '8px', fontSize: '11.5px', opacity: 0.65, textAlign: 'center' } }, '未找到匹配的会话节点')
                : searchResults.map((hit) => h('button', {
                  key: hit.id,
                  type: 'button',
                  className: 'dshwg-search-item',
                  onClick: () => {
                    if (filterMode !== 'all') setFilterMode('all')
                    focusNode(hit)
                    setSearchOpen(false)
                  },
                },
                h('span', { className: 'dshwg-dot', 'data-status': hit.status || 'idle', style: { flexShrink: 0 } }),
                h('div', { style: { minWidth: 0, flex: 1 } },
                  h('div', { style: { fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, resolveNodeTitle(hit)),
                  h('div', { style: { fontSize: '10.5px', opacity: 0.68, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                    `${WSG_ROLE_LABELS[hit.role] || '通用'}${hit.kind === 'external-session' && hit.sourceWorkspaceTitle ? ` · ${hit.sourceWorkspaceTitle}` : ''}${hit.model ? ` · ${hit.model}` : ''}`),
                ))))
            : null,
        ),
        h('select', {
          className: 'dshwg-select',
          style: { width: 'auto', minWidth: '104px', maxWidth: '132px', padding: '0 26px 0 10px' },
          title: '筛选画布上显示的节点',
          value: filterMode,
          onChange: (e) => setFilterMode(e.target.value),
        },
        h('option', { value: 'all' }, '全部节点'),
        h('option', { value: 'working' }, '运行中'),
        h('option', { value: 'external' }, '仅跨项目'),
        ),
        h('button', {
          type: 'button',
          className: 'dshwg-btn dshwg-icon-btn',
          title: '刷新项目列表与画布状态',
          'aria-label': '刷新',
          onClick: () => {
            fetchWorkspaceProjects(true).then(setProjects).catch(() => {})
            store?.reload()
          },
        }, '↻'),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          title: '查看插件运行日志、错误筛选、闭环时间线与脱敏诊断导出',
          onClick: () => setShowLogsModal(true),
        }, '日志'),
        h('button', {
          type: 'button',
          className: 'dshwg-btn dshwg-icon-btn',
          title: '查看画布操作指引、四向端口、连线电流与闭环玩法',
          'aria-label': '操作指引',
          onClick: () => setShowGuideModal(true),
        }, '?'),
      ),
    ),

    toast ? h('div', { className: 'dshwg-toast' }, toast) : null,

    h('div', { className: 'dshwg-body', ref: bodyRef },
      // Left Column: pending-approval alert strip + closed-loop status bar + Infinite Canvas Viewport
      h('div', { className: 'dshwg-canvas-col' },
      pendingApprovalNodes.length > 0 ? h('div', {
        className: 'dshwg-approval-bar',
        ref: approvalWrapRef,
        role: 'alert',
        'data-approval-bar': 'true',
      },
      h('button', {
        type: 'button',
        className: 'dshwg-approval-bar-trigger',
        'data-approval-trigger': 'true',
        title: pendingApprovalNodes.length === 1
          ? '点击定位并打开该节点对话，处理问题或权限审批'
          : '点击展开待审批节点列表，选择条目定位并打开对话',
        onClick: () => {
          if (pendingApprovalNodes.length === 1) jumpToApprovalNode(pendingApprovalNodes[0])
          else setApprovalOpen((v) => !v)
        },
      },
      h('span', { className: 'dshwg-dot', 'data-status': 'approval', style: { flexShrink: 0 } }),
      h('span', { className: 'dshwg-approval-bar-label' },
        pendingApprovalNodes.length > 1 ? `待审批 (${pendingApprovalNodes.length})` : '待审批',
      ),
      h('span', { className: 'dshwg-approval-bar-title' },
        pendingApprovalNodes.length === 1
          ? `${resolveNodeTitle(pendingApprovalNodes[0])}（点击定位并打开对话处理）`
          : `有 ${pendingApprovalNodes.length} 个节点正在等待你的回答或审批`,
      ),
      ),
      pendingApprovalNodes.length === 1
        ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'primary',
          style: { flexShrink: 0 },
          onClick: () => jumpToApprovalNode(pendingApprovalNodes[0]),
        }, '定位并打开')
        : h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          style: { flexShrink: 0 },
          onClick: () => setApprovalOpen((v) => !v),
        }, approvalOpen ? '收起列表 ▴' : '展开列表 ▾'),
      approvalOpen && pendingApprovalNodes.length > 1
        ? h('div', { className: 'dshwg-approval-menu', role: 'listbox', 'data-approval-menu': 'true' },
          pendingApprovalNodes.map((item) => h('button', {
            key: item.id,
            type: 'button',
            className: 'dshwg-approval-item',
            'data-approval-item': item.id,
            onClick: () => jumpToApprovalNode(item),
          },
          h('span', { className: 'dshwg-dot', 'data-status': 'approval', style: { flexShrink: 0 } }),
          h('div', { style: { minWidth: 0, flex: 1 } },
            h('div', { style: { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, resolveNodeTitle(item)),
            h('div', { style: { fontSize: '10.5px', opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
              `${WSG_ROLE_LABELS[item.role] || '通用'}${item.model ? ` · ${item.model}` : ''}${item.kind === 'external-session' && item.sourceWorkspaceTitle ? ` · ${item.sourceWorkspaceTitle}` : ''}`),
          ),
          h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-state-warning-primary, #b45309)', flexShrink: 0 } }, '去处理 →'),
          )),
        )
        : null,
      ) : null,
      activeRun && (!['completed', 'stopped'].includes(activeRun.status) || dismissedRunId !== activeRun.id || pendingPlan || plannedNodes.length > 0) ? h('div', { className: 'dshwg-runbar' },
        activeRuns.length > 1 ? h('select', {
          className: 'dshwg-select',
          style: { width: 'auto', minWidth: '98px', maxWidth: '150px', height: '22px', fontSize: '11px', padding: '0 22px 0 6px', flexShrink: 0 },
          title: '切换当前查看/控制的闭环任务（支持多闭环并行与嵌套子闭环）',
          value: activeRun.id,
          onChange: (e) => setFocusedRunId(e.target.value),
        }, activeRuns.map((r) => h('option', { key: r.id, value: r.id }, `${r.depth ? `↳D${r.depth} ` : ''}${r.id} · ${r.round}/${r.maxRounds === 0 ? '∞' : r.maxRounds}轮 · ${WSG_RUN_STATUS_LABELS[r.status] || r.status}`))) : null,
        h('span', {
          className: 'dshwg-pill',
          'data-tone': activeRun.status === 'completed' ? 'ok' : (activeRun.status === 'paused' || activeRun.status === 'stopped' ? 'warn' : 'run'),
          style: { flexShrink: 0, cursor: 'pointer' },
          title: `闭环编排 · 第 ${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds} 轮（点击查看审查清单与耗时成本）`,
          onClick: () => setReviewModalTab(activeRun.reviewSummary?.totalIssues > 0 ? 'review' : 'telemetry'),
        },
        `${activeRun.parentRunId ? `子闭环 D${activeRun.depth || 1} · ` : ''}${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds}轮 · ${WSG_RUN_STATUS_LABELS[activeRun.status] || activeRun.status}${activeRun.reviewSummary?.blockerCount > 0 ? ` · ${activeRun.reviewSummary.blockerCount}阻断` : (activeRun.reviewSummary?.warnCount > 0 ? ` · ${activeRun.reviewSummary.warnCount}警告` : '')}`,
        ),
        activeRun.elapsedMs > 0 ? h('span', {
          className: 'dshwg-pill',
          style: { flexShrink: 0, cursor: 'pointer' },
          title: '累计耗时（点击查看各节点耗时与 Token 成本统计）',
          onClick: () => setReviewModalTab('telemetry'),
        }, `⏱ ${wsgFmtDuration(activeRun.elapsedMs)}`) : null,
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          style: activeRun.reviewSummary?.blockerCount > 0
            ? { flexShrink: 0, borderColor: 'rgba(220,38,38,.45)', color: '#dc2626' }
            : (activeRun.reviewSummary?.warnCount > 0 ? { flexShrink: 0, borderColor: 'rgba(217,119,6,.45)', color: '#b45309' } : { flexShrink: 0 }),
          title: '查看当前轮次审查问题清单、忽略次要警告结案、以及各节点耗时与 Token 成本',
          onClick: () => setReviewModalTab(activeRun.reviewSummary ? 'review' : 'telemetry'),
        }, activeRun.reviewSummary?.totalIssues > 0 ? `审查 (${activeRun.reviewSummary.totalIssues})` : '审查/成本'),
        activeRunStats && activeRunStats.expectedCount > 0 ? h('span', {
          className: 'dshwg-pill',
          'data-tone': activeRunStats.completedCount >= activeRunStats.expectedCount ? 'ok' : 'run',
          title: '本轮已提交交接的执行节点进度',
          style: { flexShrink: 0 },
        }, `${activeRunStats.completedCount}/${activeRunStats.expectedCount}`) : null,
        Array.isArray(activeRun.missingDeps) && activeRun.missingDeps.length > 0
          ? activeRun.missingDeps.map((dep) => h('button', {
            key: `recover-${dep.taskId}`,
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-recover-missing': dep.taskId,
            style: { flexShrink: 0, borderColor: 'rgba(217,119,6,.5)', color: 'var(--dsw-alias-state-warning-primary, #b45309)' },
            title: `下游节点（${(dep.waiters || []).join('、')}）正在等待已删除的任务「${dep.taskId}」；点击直接从原规划/手册补回草稿并自动重连（零额外 Token）`,
            onClick: () => {
              store?.runAction({ action: 'recover-missing', runId: activeRun.id, taskId: dep.taskId })
                .then((res) => {
                  const draftId = res?.result?.plannedNodeIds?.[0]
                  showToast(`已补回缺失节点「${dep.taskId}」草稿并重连下游依赖`)
                  if (draftId) {
                    const snapNode = (res?.snapshot?.nodes || []).find((n) => n.id === draftId)
                    if (snapNode) focusNode(snapNode)
                  }
                })
                .catch((e) => showToast(String(e?.message ?? e)))
            },
          }, `⚠ 补回缺失 (${dep.taskId})`))
          : null,
        h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: 0.78 }, title: activeRun.goal }, activeRun.goal),
        pendingPlan || plannedNodes.length > 0 ? h('div', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center', flexShrink: 0 } },
          plannedNodes.length > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, `${pendingPlan?.mode === 'append' ? '增补草稿' : '草稿'} ${plannedNodes.length}`) : null,
          pendingPlan ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-variant': 'primary',
            onClick: () => {
              store?.runAction({ action: 'approve-plan', proposalId: pendingPlan.id })
                .then((res) => showToast(`已批准${pendingPlan.mode === 'append' ? '增补并' : '并'}启动 ${res?.result?.workerNodeIds?.length ?? 0} 个执行节点`))
                .catch((e) => showToast(String(e?.message ?? e)))
            },
          }, pendingPlan.mode === 'append' ? '批准增补' : '全部批准启动') : null,
          pendingPlan ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            onClick: () => setShowPlanModal(true),
          }, '总览/编辑') : null,
        ) : null,
        !['completed', 'stopped'].includes(activeRun.status) ? h('div', { style: { display: 'inline-flex', gap: '4px', flexShrink: 0 } },
          activeRunStats?.hasDownstream ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-variant': activeRunStats.expectedCount > 0 && activeRunStats.completedCount >= activeRunStats.expectedCount ? 'primary' : undefined,
            disabled: forcingFeedback,
            title: '自动补齐橙色回流线，并将全部下游节点的最新结果汇总唤醒主决策审查',
            onClick: () => {
              if (forcingFeedback) return
              setForcingFeedback(true)
              store?.runAction({ action: 'force-feedback', runId: activeRun.id })
                .then(() => showToast('已汇总下游执行结果并唤醒主决策节点审查'))
                .catch((e) => showToast(String(e?.message ?? e)))
                .finally(() => setTimeout(() => setForcingFeedback(false), 1800))
            },
          }, forcingFeedback ? '触发中…' : '⚡ 汇总') : null,
          activeRun.status === 'paused'
            ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              onClick: () => store?.runAction({ action: 'resume', runId: activeRun.id })
                .then((res) => {
                  const woke = (res?.result?.resumedTriggered || []).some((t) => t?.status === 'woke')
                  showToast(woke ? '已加 1 轮并自动唤醒下一环节继续' : '已恢复闭环编排并增加 1 轮上限')
                })
                .catch((e) => showToast(String(e?.message ?? e))),
            }, '继续(+1轮)')
            : h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'pause', runId: activeRun.id }).catch((e) => showToast(String(e?.message ?? e))) }, '暂停'),
          h('select', {
            className: 'dshwg-select',
            style: { width: 'auto', minWidth: '68px', height: '22px', fontSize: '11px', padding: '0 18px 0 6px' },
            title: '快捷修改当前闭环的最大轮次上限（含不限轮次 ∞）；暂停态下修改后自动恢复',
            value: String(activeRun.maxRounds ?? 3),
            onChange: (e) => {
              const raw = e.target.value
              if (raw === '__note__') {
                setReviewModalTab('review')
                return
              }
              const nextMax = Number(raw)
              if (!Number.isFinite(nextMax)) return
              const act = activeRun.status === 'paused' ? 'resume' : 'set-max-rounds'
              store?.runAction({ action: act, runId: activeRun.id, maxRounds: nextMax })
                .then(() => showToast(nextMax === 0
                  ? (act === 'resume' ? '已切换为不限轮次 (∞) 并恢复继续' : '已将最大轮次上限调整为不限 (∞)')
                  : (act === 'resume' ? `已调整上限至 ${nextMax} 轮并恢复继续` : `已将最大轮次上限调整为 ${nextMax} 轮`)))
                .catch((err) => showToast(String(err?.message ?? err)))
            },
          },
          h('option', { value: '3' }, '上限 3轮'),
          h('option', { value: '5' }, '上限 5轮'),
          h('option', { value: '8' }, '上限 8轮'),
          h('option', { value: '10' }, '上限 10轮'),
          h('option', { value: '0' }, '不限 (∞)'),
          ![0, 3, 5, 8, 10].includes(Number(activeRun.maxRounds)) ? h('option', { value: String(activeRun.maxRounds) }, `上限 ${activeRun.maxRounds}轮`) : null,
          activeRun.status === 'paused' ? h('option', { value: '__note__' }, '带指令继续…') : null,
          ),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'stop', runId: activeRun.id }).catch((e) => showToast(String(e?.message ?? e))) }, '急停'),
        ) : h('button', {
          type: 'button',
          className: 'dshwg-btn dshwg-icon-btn',
          'data-size': 'xs',
          'data-variant': 'ghost',
          style: { flexShrink: 0, width: '22px', height: '22px' },
          title: '收起此条历史状态提示（不影响闭环记录）',
          onClick: () => setDismissedRunId(activeRun.id),
        }, '×'),
      ) : null,
      activeRun && activeRun.status === 'completed' && dismissedCompleteRunId !== activeRun.id ? h('div', { className: 'dshwg-complete-banner' },
        h('span', { className: 'dshwg-complete-icon', 'aria-hidden': 'true' }, '✓'),
        h('div', { className: 'dshwg-complete-body' },
          h('div', { className: 'dshwg-complete-title' },
            `闭环任务已完成（共 ${activeRun.round || 1} 轮）`,
          ),
          h('div', { className: 'dshwg-complete-summary', title: activeRun.finalSummary || activeRun.goal || '' },
            activeRun.finalSummary || `目标「${activeRun.goal || '当前任务'}」已通过审查并正式结案。`,
          ),
        ),
        activeRun.leadNodeId && nodesById.get(activeRun.leadNodeId) ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'primary',
          onClick: () => {
            const lead = nodesById.get(activeRun.leadNodeId)
            if (lead) {
              focusNode(lead, { select: true })
              setInspectorTab('chat')
            }
          },
        }, '查看主决策结论') : null,
        h('button', {
          type: 'button',
          className: 'dshwg-btn dshwg-icon-btn',
          'data-size': 'xs',
          'data-variant': 'ghost',
          title: '收起完成提示',
          onClick: () => setDismissedCompleteRunId(activeRun.id),
        }, '×'),
      ) : null,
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
      // Group frames (drag frame or title pill to move the group and all nested child groups together)
      groupBoxes.map((grp) => h('div', {
        key: grp.id,
        className: 'dshwg-group',
        'data-group-id': grp.id,
        'data-depth': String(Math.min(2, grp.depth || 0)),
        'data-dragging': draggingGroupId === grp.id ? 'true' : 'false',
        title: '按住拖动可整体移动此闭环组框（含嵌套子组框）内的全部节点',
        style: { left: `${grp.x}px`, top: `${grp.y}px`, width: `${grp.w}px`, height: `${grp.h}px` },
        onPointerDown: (e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          // Recursively collect this group + all descendant nested child groups.
          const includedGroupIds = new Set([grp.id])
          let added = true
          while (added) {
            added = false
            for (const g of allGroups) {
              if (g.parentGroupId && includedGroupIds.has(g.parentGroupId) && !includedGroupIds.has(g.id)) {
                includedGroupIds.add(g.id)
                added = true
              }
            }
          }
          const members = visibleNodes.filter((n) => includedGroupIds.has(n.groupId))
          if (members.length === 0) return
          const origins = members.map((m) => {
            const p = getNodePos(m)
            return { nodeId: m.id, x: p.x, y: p.y }
          })
          groupDragRef.current = {
            groupId: grp.id,
            startX: e.clientX,
            startY: e.clientY,
            origins,
            lastItems: origins,
            moved: false,
          }
          setDraggingGroupId(grp.id)
          setInlinePicker(null)
        },
      }, h('span', { className: 'dshwg-group-label' }, grp.title))),

      // SVG Edge paths with directional arrowheads + animated current flow (1x1 overflow:visible keeps GPU light)
      h('svg', { className: 'dshwg-edges-svg', width: 1, height: 1, style: { overflow: 'visible' } },
        h('defs', null,
          [
            ['dshwg-arr-brief', '#64748b'],
            ['dshwg-arr-full', '#2563eb'],
            ['dshwg-arr-feedback', '#d97706'],
            ['dshwg-arr-stale', '#d97706'],
            ['dshwg-arr-drag', '#2563eb'],
          ].map(([id, color]) => h('marker', {
            key: id,
            id,
            viewBox: '0 0 10 10',
            refX: 8.5,
            refY: 5,
            markerWidth: 6.5,
            markerHeight: 6.5,
            orient: 'auto',
          }, h('path', { d: 'M 1 1.6 L 9 5 L 1 8.4 z', fill: color }))),
        ),
        visibleEdges.map((edge) => {
          const fromNode = nodesById.get(edge.from)
          const toNode = nodesById.get(edge.to)
          const geom = edgeGeometries.get(edge.id)
          if (!fromNode || !toNode || !geom) return null
          const isFull = edge.mode === 'full'
          const isFeedback = edge.kind === 'feedback'
          const isStale = edge.syncState === 'stale'
          const stroke = isFeedback ? '#d97706' : (isStale ? '#d97706' : (isFull ? '#2563eb' : '#64748b'))
          const flowStroke = isFeedback ? '#fbbf24' : (isStale ? '#f59e0b' : (isFull ? '#93c5fd' : '#60a5fa'))
          const markerId = isFeedback ? 'dshwg-arr-feedback' : (isStale ? 'dshwg-arr-stale' : (isFull ? 'dshwg-arr-full' : 'dshwg-arr-brief'))
          const focusNodeId = hoveredNodeId || selectedNodeId
          const focusEdgeId = hoveredEdgeId || selectedEdgeId
          const hasFocus = Boolean(focusNodeId || focusEdgeId)
          const isRelated = focusEdgeId
            ? edge.id === focusEdgeId
            : (focusNodeId ? (edge.from === focusNodeId || edge.to === focusNodeId) : false)
          const edgeOpacity = hasFocus ? (isRelated ? 1 : 0.16) : (isFeedback ? 0.96 : 0.78)
          const isFlowActive = fromNode.status === 'running'
            || fromNode.orchestrationState === 'running'
            || toNode.status === 'running'
            || toNode.orchestrationState === 'running'
          return h('g', { key: edge.id, className: 'dshwg-edge-group', style: { opacity: edgeOpacity } },
            h('path', {
              d: geom.d,
              fill: 'none',
              stroke: 'transparent',
              strokeWidth: 14,
              style: { pointerEvents: 'stroke', cursor: 'pointer' },
              onMouseEnter: () => setHoveredEdgeId(edge.id),
              onMouseLeave: () => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev)),
              onClick: (e) => {
                e.stopPropagation()
                setSelectedEdgeId(edge.id)
                setSelectedNodeId(null)
              },
            }),
            h('path', {
              d: geom.d,
              fill: 'none',
              stroke,
              strokeWidth: isRelated ? (isFeedback ? 2.8 : 2.8) : (isFeedback ? 2.2 : (isFull ? 2.4 : 1.7)),
              strokeDasharray: isFeedback ? '6 4' : (isFull ? undefined : '6 5'),
              markerEnd: `url(#${markerId})`,
            }),
            h('path', {
              d: geom.d,
              className: 'dshwg-edge-flow',
              'data-kind': edge.kind || 'context',
              'data-active': isFlowActive ? 'true' : 'false',
              stroke: flowStroke,
              strokeWidth: isFeedback ? 2.6 : (isFull ? 2.8 : 2.1),
            }),
          )
        }),
        dragLink ? h('path', {
          d: wsgDragLinkPath(dragLink.x1, dragLink.y1, dragLink.nx1 ?? 1, dragLink.ny1 ?? 0, dragLink.x2, dragLink.y2),
          fill: 'none',
          stroke: '#2563eb',
          strokeWidth: 2,
          strokeDasharray: '6 5',
          markerEnd: 'url(#dshwg-arr-drag)',
        }) : null,
      ),

      // Interactive Edge Midpoint Pills: show on-demand (hover/selected/feedback/stale/custom) for a clean canvas,
      // or show all when toggled in bottom-left HUD.
      visibleEdges.map((edge) => {
        const geom = edgeGeometries.get(edge.id)
        if (!geom) return null
        const isFeedback = edge.kind === 'feedback'
        const isFull = edge.mode === 'full'
        const focusNodeId = hoveredNodeId || selectedNodeId
        const isRelated = edge.id === hoveredEdgeId
          || edge.id === selectedEdgeId
          || Boolean(localEdgeMids[edge.id])
          || Boolean(focusNodeId && (edge.from === focusNodeId || edge.to === focusNodeId))
        const shouldShowPill = showAllEdgeLabels
          || isFeedback
          || edge.syncState === 'stale'
          || Boolean(edge.sourceTurns?.length)
          || Boolean(edge.curveOffset)
          || isRelated
        if (!shouldShowPill) return null
        return h('div', {
          key: `pill-${edge.id}`,
          className: 'dshwg-edge-pill',
          'data-mode': edge.mode,
          'data-kind': edge.kind || 'context',
          'data-state': edge.syncState,
          'data-dragging': localEdgeMids[edge.id] ? 'true' : 'false',
          style: { left: `${geom.mx}px`, top: `${geom.my}px` },
          onMouseEnter: () => setHoveredEdgeId(edge.id),
          onMouseLeave: () => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev)),
          title: isFeedback
            ? '按住拖动可自由调整回流标签与弧线（双击恢复默认）；轻点查看或修改回流设置'
            : '按住拖动可自由调整标签与曲线（双击恢复默认）；轻点切换 虚线（简介） / 实线（全文）',
          onPointerDown: (e) => {
            if (e.button !== 0 || e.target.closest('button')) return
            e.stopPropagation()
            edgeDragRef.current = {
              edge,
              startX: e.clientX,
              startY: e.clientY,
              origMx: geom.mx,
              origMy: geom.my,
              lastMx: geom.mx,
              lastMy: geom.my,
              naturalMx: geom.naturalMx,
              naturalMy: geom.naturalMy,
              moved: false,
            }
          },
          onDoubleClick: (e) => {
            if (e.target.closest('button')) return
            e.stopPropagation()
            if (edge.curveOffset) {
              store?.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch: { curveOffset: null } })
                .then(() => showToast('已恢复默认连线弧度'))
                .catch((err) => showToast(String(err?.message ?? err)))
            }
          },
          onClick: (e) => {
            e.stopPropagation()
            if (suppressEdgeClickRef.current === edge.id) {
              suppressEdgeClickRef.current = null
              return
            }
            setSelectedEdgeId(edge.id)
            setSelectedNodeId(null)
            if (!isFeedback) handleToggleEdgeMode(edge)
          },
        },
        h('span', null, isFeedback
          ? `↺ 回流 ${edge.loopCount || 0}/${edge.maxLoops > 0 ? edge.maxLoops : '∞'}`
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
        const sid = node.sessionId || ''
        const hostRow = !isPlanned && sid ? hostSessionsById[sid] : null
        const statusFact = !isPlanned && sid ? getLiveSessionFact(sid) : null
        const alertInfo = !isPlanned && sid ? sessionAlerts[sid] : null
        const isPendingApproval = !isPlanned && Boolean(statusFact?.pendingInteraction || hostRow?.pendingInteraction)
        const hasError = !isPlanned && Boolean(alertInfo || statusFact?.completionFailed || node.status === 'error')
        const rawWorking = !isPlanned && Boolean(statusFact?.running || hostRow?.running || node.status === 'running' || node.status === 'working' || node.status === 'streaming')
        const isSettling = rawWorking && node.orchestrationState === 'completed'
        const isWorking = rawWorking && !isSettling
        const isUnreadDone = !isPlanned && !rawWorking && !isPendingApproval && !hasError && Boolean(statusFact?.completionUnread)
        const reworkDraft = !isPlanned ? (pendingReworkByTargetId.get(node.id) || null) : null
        const dotStatus = isPlanned
          ? 'pending'
          : (isPendingApproval ? 'approval' : (hasError ? 'error' : (isWorking ? 'running' : (isSettling ? 'idle' : (isUnreadDone ? 'unread' : (node.status || 'idle'))))))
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
          'data-rework-pending': reworkDraft ? 'true' : 'false',
          'data-working': isWorking ? 'true' : 'false',
          'data-approval': isPendingApproval ? 'true' : 'false',
          'data-error': hasError ? 'true' : 'false',
          'data-flash': flashNodeId === node.id ? 'true' : 'false',
          onMouseEnter: () => setHoveredNodeId(node.id),
          onMouseLeave: () => setHoveredNodeId((prev) => (prev === node.id ? null : prev)),
          'data-popover-open': inlinePicker?.nodeId === node.id ? 'true' : 'false',
          style: { left: 0, top: 0, transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` },
          onPointerDown: (e) => startNodeDrag(e, node),
        },
        WSG_PORT_SIDES.map((side) => {
          const portBusy = addingFromId === `${node.id}:${side}`
          const dirName = side === 'top' ? '上方' : (side === 'bottom' ? '下方' : (side === 'left' ? '左侧' : '右侧'))
          return h('div', {
            key: `port-${side}`,
            className: 'dshwg-port',
            'data-side': side,
            'data-addable': isPlanned ? 'false' : 'true',
            'data-adding': portBusy ? 'true' : 'false',
            role: isPlanned ? undefined : 'button',
            'aria-label': isPlanned ? '通用连接端口' : `点击在${dirName}新建卡片，按住拖拽可连线`,
            title: isPlanned
              ? '通用端口：按住拖拽可连线，也可接收其他卡片连入'
              : `通用端口：轻点在${dirName}直接新建并连接卡片；按住拖拽可连到任意卡片`,
            onPointerDown: (e) => startPortLink(e, node, side),
          }, !isPlanned ? h('span', { className: 'dshwg-port-plus', 'aria-hidden': 'true' }, portBusy ? '…' : '+') : null)
        }),
        h('div', { className: 'dshwg-node-head' },
          h('span', { className: 'dshwg-dot', 'data-status': dotStatus }),
          h('span', { className: 'dshwg-node-title', title: resolveNodeTitle(node) }, resolveNodeTitle(node)),
          isPendingApproval
            ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'warn', title: '该会话正在等待你的权限审批或输入确认' }, '待审批')
            : (hasError
              ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'error', title: alertInfo?.message || '本轮执行出现错误，点击卡片查看详情' }, '报错')
              : (isWorking
                ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 } },
                  h('span', { className: 'dshwg-working-badge' }, '工作中'),
                  h('button', {
                    type: 'button',
                    className: 'dshwg-node-stop',
                    disabled: stoppingNodeId === node.id,
                    title: '仅停止当前节点，不影响同轮其他并行节点',
                    'aria-label': '停止当前节点',
                    onPointerDown: (e) => e.stopPropagation(),
                    onClick: async (e) => {
                      e.stopPropagation()
                      if (!store || stoppingNodeId) return
                      setStoppingNodeId(node.id)
                      try {
                        await store.nodeAction({ action: 'stop', nodeId: node.id })
                        showToast(`已发送停止信号给「${resolveNodeTitle(node)}」`)
                      } catch (err) {
                        showToast(String(err?.message ?? err))
                      } finally {
                        setStoppingNodeId(null)
                      }
                    },
                  }, stoppingNodeId === node.id ? '…' : '■'))
                : (isSettling
                  ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'muted', title: '本节点已提交交接并唤醒下游，当前仅在输出最后收尾文本' }, '收尾中')
                  : (isUnreadDone ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'ok', title: '后台执行已完成，点击查看结果' }, '新完成') : null)))),
          h('button', {
            type: 'button',
            className: 'dshwg-node-remove',
            title: isPlanned
              ? '跳过并移除此待审批草稿节点'
              : (isExternal ? '从当前画布移除此跨项目节点（不影响原项目与原会话）' : '移除会话（空会话直接归档；已有记录会提示归档或保留）'),
            'aria-label': isPlanned ? '跳过并移除草稿' : (isExternal ? '从当前画布移除' : '删除或归档此会话'),
            onPointerDown: (e) => e.stopPropagation(),
            onClick: (e) => {
              e.stopPropagation()
              void handleRequestRemoveNode(node)
            },
          }, '×'),
        ),
        h('div', { className: 'dshwg-node-meta' },
          node.currentTaskId ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok', title: '任务手册编号' }, node.currentTaskId) : null,
          isPlanned ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, node.reuseNodeId ? '待审批返工' : '待审批') : null,
          isExternal ? h('span', { className: 'dshwg-pill', 'data-tone': 'ext' }, node.sourceWorkspaceTitle) : null,
          isCurrent ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, '当前会话') : null,
          h('button', {
            type: 'button',
            className: 'dshwg-pill dshwg-pill-btn',
            'data-tone': node.role === 'decision' ? 'run' : (node.role === 'reviewer' ? 'warn' : undefined),
            title: '点击直接切换角色',
            onPointerDown: (e) => e.stopPropagation(),
            onClick: (e) => {
              e.stopPropagation()
              setInlinePicker((cur) => (cur?.nodeId === node.id && cur.kind === 'role' ? null : { nodeId: node.id, kind: 'role' }))
            },
          },
            h('span', null, WSG_ROLE_LABELS[node.role || 'general'] || '通用'),
            h('span', { className: 'dshwg-pill-caret' }, '▾'),
          ),
          isActiveLead ? h('span', { className: 'dshwg-pill', 'data-tone': 'run', title: '当前闭环编排主控节点' }, `闭环主控 · 第 ${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds} 轮`) : null,
          reworkDraft ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn', title: '有新的返工指令等待你的审批（原地复用此会话）' }, `待审批返工 · 第 ${activeRun?.round || 1} 轮`) : null,
          node.orchestrationState === 'queued' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn', title: '已达到最大并发节点数，前序节点完成后将自动启动' }, '排队中') : null,
          node.orchestrationState === 'waiting_upstream' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, node.role === 'reviewer' ? '等待汇聚' : '待上游交付') : null,
          node.orchestrationState === 'pending_handoff' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '待交接') : null,
          node.orchestrationState === 'blocked' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '阻塞') : null,
          h('button', {
            type: 'button',
            className: 'dshwg-pill dshwg-pill-btn',
            title: '点击直接切换智能体提供方与模型',
            onPointerDown: (e) => e.stopPropagation(),
            onClick: (e) => {
              e.stopPropagation()
              setInlinePicker((cur) => (cur?.nodeId === node.id && cur.kind === 'model' ? null : { nodeId: node.id, kind: 'model' }))
            },
          },
            h('span', null, resolveNodeModelLabel(node)),
            h('span', { className: 'dshwg-pill-caret' }, '▾'),
          ),
          h('button', {
            type: 'button',
            className: 'dshwg-pill dshwg-pill-btn',
            'data-permission-pill': node.id,
            'data-tone': node.permissionPreset === 'read-only' ? 'warn' : (node.permissionPreset === 'workspace-write' ? 'run' : undefined),
            title: `权限：${(WSG_PERM_FULL_OPTIONS.find(([v]) => v === (node.permissionPreset || '')) || ['', '跟随 DSH 默认'])[1]}（点击直接切换）`,
            onPointerDown: (e) => e.stopPropagation(),
            onClick: (e) => {
              e.stopPropagation()
              setInlinePicker((cur) => (cur?.nodeId === node.id && cur.kind === 'permission' ? null : { nodeId: node.id, kind: 'permission' }))
            },
          },
            h('span', null, WSG_PERM_PILL_LABELS[node.permissionPreset || ''] || '默认'),
            h('span', { className: 'dshwg-pill-caret' }, '▾'),
          ),
          node.isolation === 'worktree' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, 'WT') : null,
        ),
        inlinePicker?.nodeId === node.id ? h('div', {
          className: 'dshwg-node-popover',
          onPointerDown: (e) => e.stopPropagation(),
          onClick: (e) => e.stopPropagation(),
          onWheel: (e) => e.stopPropagation(),
        },
          h('div', { className: 'dshwg-node-popover-head' },
            h('span', null, inlinePicker.kind === 'role' ? '切换节点角色' : (inlinePicker.kind === 'permission' ? '切换节点权限' : '切换智能体与模型')),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              onClick: () => setInlinePicker(null),
            }, '×'),
          ),
          inlinePicker.kind === 'role'
            ? h('div', { className: 'dshwg-role-grid' },
              Object.entries(WSG_ROLE_LABELS).map(([roleKey, roleText]) => h('button', {
                key: roleKey,
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-active': (node.role || 'general') === roleKey ? 'true' : 'false',
                disabled: inlineBusyId === node.id,
                onClick: () => { void handleInlineRoleSelect(node, roleKey) },
              }, roleText)))
            : (inlinePicker.kind === 'permission'
              ? h('div', { className: 'dshwg-role-grid' },
                WSG_PERM_FULL_OPTIONS.map(([permKey, permText]) => h('button', {
                  key: permKey || 'default',
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-active': (node.permissionPreset || '') === permKey ? 'true' : 'false',
                  disabled: inlineBusyId === node.id,
                  onClick: () => { void handleInlinePermissionSelect(node, permKey) },
                }, permText)))
              : h(WsgAgentModelSelect, {
                catalog: inlineAgentCatalog,
                provider: node.provider || node.route?.providerId || 'dsh',
                model: node.model || node.route?.model || '',
                reasoningEffort: node.route?.reasoningEffort || '',
                layout: 'labeled',
                disabled: inlineBusyId === node.id,
                onChange: (next) => { void handleInlineModelSelect(node, next) },
              })),
        ) : null,
        reworkDraft && (reworkDraft.prompt || reworkDraft.reviewCriteria)
          ? h('div', { className: 'dshwg-node-prompt-preview', title: reworkDraft.reviewCriteria || reworkDraft.prompt }, reworkDraft.reviewCriteria || reworkDraft.prompt)
          : (isPlanned && (node.prompt || node.reviewCriteria)
            ? h('div', { className: 'dshwg-node-prompt-preview', title: node.reviewCriteria || node.prompt }, node.reviewCriteria || node.prompt)
            : null),
        reworkDraft
          ? h('div', { className: 'dshwg-node-actions' },
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'primary',
              onClick: (e) => {
                e.stopPropagation()
                store?.runAction({ action: 'approve-node', nodeId: reworkDraft.id })
                  .then(() => showToast(`已批准「${resolveNodeTitle(node)}」原地返工`))
                  .catch((err) => showToast(String(err?.message ?? err)))
              },
            }, reworkDraft.role === 'reviewer' ? '批准挂接审查' : '批准返工'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              onClick: (e) => {
                e.stopPropagation()
                setSelectedEdgeId(null)
                setInspectorTab('config')
                setSelectedNodeId(reworkDraft.id)
              },
            }, '编辑指令'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              onClick: (e) => {
                e.stopPropagation()
                store?.runAction({ action: 'reject-node', nodeId: reworkDraft.id })
                  .then(() => showToast(`已跳过「${resolveNodeTitle(node)}」本轮返工`))
                  .catch((err) => showToast(String(err?.message ?? err)))
              },
            }, '跳过'),
          )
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
                setInspectorTab('config')
                setSelectedNodeId(node.id)
              },
            }, '编辑配置'),
            node.playbookPath ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              title: '查看并编辑该节点的 Markdown 执行手册',
              onClick: (e) => {
                e.stopPropagation()
                setSelectedEdgeId(null)
                setInspectorTab('playbook')
                setSelectedNodeId(node.id)
              },
            }, '📄 手册') : null,
          )
          : h('div', { className: 'dshwg-node-actions' },
          node.playbookPath ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            title: '查看并编辑该节点的 Markdown 执行手册',
            onClick: (e) => {
              e.stopPropagation()
              setSelectedEdgeId(null)
              setInspectorTab('playbook')
              setSelectedNodeId(node.id)
            },
          }, '📄 手册') : null,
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
          node.sessionId && !isExternal ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            title: '原地重建此节点：保留位置、全部连线与手册，替换为全新干净会话',
            onClick: (e) => {
              e.stopPropagation()
              setRebuildTarget({ node, title: resolveNodeTitle(node) })
            },
          }, '↻ 重建') : null,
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
        (storeState.status === 'loading' || storeState.status === 'idle') ? '正在加载当前项目画布…' : '当前项目暂无可显示的会话节点，点击上方「+ 新建/委派会话」或「+ 跨项目会话」开始编排。',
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

      // Bottom-left floating legend & viewport controls
      h('div', { className: 'dshwg-hud', onPointerDown: (e) => e.stopPropagation() },
        h('span', { className: 'dshwg-hud-swatch', style: { color: '#64748b' }, title: '虚线表示只传摘要简介，点击胶囊可切全文' },
          h('span', { className: 'dshwg-hud-line', 'data-dash': 'true' }), '简介'),
        h('span', { className: 'dshwg-hud-swatch', style: { color: '#2563eb' }, title: '实线表示传递完整全文，支持深度审查' },
          h('span', { className: 'dshwg-hud-line' }), '全文'),
        h('span', { className: 'dshwg-hud-swatch', style: { color: '#d97706' }, title: '橙色弧线表示闭环回流主决策，电流指示流向' },
          h('span', { className: 'dshwg-hud-line', 'data-dash': 'true' }), '闭环回流'),
        h('span', { className: 'dshwg-hud-sep' }),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': showAllEdgeLabels ? undefined : 'ghost',
          title: showAllEdgeLabels ? '当前显示全部连线标签，点击切回「按需显示」（悬浮/选中节点或连线时显示）' : '当前为清爽模式（仅显示回流与悬浮/选中关联标签），点击显示全部标签',
          onClick: () => setShowAllEdgeLabels((v) => !v),
        }, showAllEdgeLabels ? '标签: 全部' : '标签: 按需'),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'ghost',
          title: '自动缩放并居中展示画布上的全部卡片',
          onClick: fitCanvasToNodes,
        }, '适应画布'),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'ghost',
          title: '点击恢复 100% 默认缩放与位置',
          onClick: () => setViewport({ tx: 24, ty: 24, scale: 1 }),
        }, `${Math.round(viewport.scale * 100)}%`),
      ),
      ),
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
            store,
            initialTab: inspectorTab,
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
              if (patch?.role !== undefined || patch?.permissionPreset !== undefined) {
                store?.optimisticUpdate?.((snap) => ({
                  ...snap,
                  nodes: snap.nodes.map((n) => n.id === node.id ? {
                    ...n,
                    ...(patch.role !== undefined ? { role: patch.role } : {}),
                    ...(patch.permissionPreset !== undefined ? { permissionPreset: patch.permissionPreset || null } : {}),
                  } : n),
                }))
              }
              return store?.nodeAction({ action: 'update-meta', nodeId: node.id, patch })
                .then(() => {
                  if (patch?.permissionPreset !== undefined) {
                    const lbl = patch.permissionPreset === 'read-only' ? '只读' : (patch.permissionPreset === 'workspace-write' ? '工作区可写' : (patch.permissionPreset === 'danger-full-access' ? '完全权限' : '跟随 DSH 默认'))
                    showToast(`权限已切换为：${lbl}`)
                  }
                })
                .catch((e) => showToast(String(e?.message ?? e)))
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
      defaultUpstreamId: createPreset?.upstreamId ?? '',
      defaultRole: createPreset?.role || 'general',
      defaultPos: createPreset?.pos || null,
      routingPolicy: snapshot?.routingPolicy || null,
      modelDirectories,
      refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
      onClose: () => { setShowCreateModal(false); setCreatePreset(null) },
      onCreate: async (payload) => {
        const res = await store?.createSession(payload)
        const createdList = res?.result?.sessions ?? []
        const first = createdList[0] ?? null
        const count = createdList.length || 1
        if (first) {
          const snapNodes = res?.snapshot?.nodes ?? []
          const snapNode = snapNodes.find((n) => n.id === first.nodeId || (first.sessionId && n.sessionId === first.sessionId))
          if (filterMode !== 'all') setFilterMode('all')
          // Jump viewport smoothly to the newly created card (next frame so DOM layout is settled).
          const target = snapNode || { id: first.nodeId, sessionId: first.sessionId, x: first.x, y: first.y }
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => focusNode(target))
          } else {
            focusNode(target)
          }
        }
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
      playbookConfig: snapshot?.playbookConfig || null,
      playbookTarget: snapshot?.playbookTarget || null,
      projectMemoryStatus: snapshot?.projectMemoryStatus || null,
      store,
      modelDirectories,
      refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
      onClose: () => setShowRoutingModal(false),
      onSave: async (policy) => {
        await store?.runAction({ action: 'routing-policy', policy })
        showToast('已保存角色默认路由分层策略')
      },
    }) : null,
    showGuideModal ? h(WsgQuickGuideModal, { onClose: () => setShowGuideModal(false) }) : null,
    showLogsModal ? h(WsgLogsModal, { workspaceId: activeWsId || '', onClose: () => setShowLogsModal(false) }) : null,
    showContextScopeModal ? h(WsgContextScopeModal, {
      workspaceId: activeWsId || '',
      projectPath: snapshot?.workspacePath || '',
      projectTitle: snapshot?.title || '',
      onClose: () => setShowContextScopeModal(false),
    }) : null,
    rebuildTarget ? h(WsgRebuildNodeModal, {
      node: rebuildTarget.node,
      title: rebuildTarget.title,
      agentCatalog: inlineAgentCatalog,
      busy: rebuildBusy,
      onClose: () => { if (!rebuildBusy) setRebuildTarget(null) },
      onConfirm: async (payload) => {
        setRebuildBusy(true)
        try {
          const res = await store?.nodeAction({ action: 'rebuild', ...payload })
          const newId = res?.result?.newNodeId
          if (selectedNodeId === rebuildTarget.node.id && newId) setSelectedNodeId(newId)
          setRebuildTarget(null)
          showToast(`已原地重建节点「${rebuildTarget.title}」并保留全部上下游连线`)
        } finally {
          setRebuildBusy(false)
        }
      },
    }) : null,
    showTemplatesModal ? h(WsgTemplatesModal, {
      store,
      activeRun,
      nodeCount: visibleNodes.filter((n) => n.kind !== 'planned-node').length,
      onApplied: (tpl, result) => {
        showToast(`已应用模板「${tpl.name}」（创建 ${result?.createdNodeIds?.length || 0} 个节点）`)
        pendingFitAfterLayoutRef.current = true
      },
      onClose: () => setShowTemplatesModal(false),
    }) : null,
    reviewModalTab ? h(WsgReviewAndTelemetryModal, {
      initialTab: reviewModalTab,
      store,
      activeRun,
      onJumpToNode: (nid) => {
        const target = nodesById.get(nid)
        if (target) {
          focusNode(target, { select: true })
          setInspectorTab('chat')
        }
      },
      onIgnoreAndFinish: async ({ runId, summary }) => {
        await store?.runAction({ action: 'finish', runId, summary })
        showToast('✓ 已结案完成当前闭环任务')
      },
      onResumeWithOptions: async ({ runId, maxRounds, extraNote }) => {
        const res = await store?.runAction({ action: 'resume', runId, maxRounds, extraNote })
        const woke = (res?.result?.resumedTriggered || []).some((t) => t?.status === 'woke')
        showToast(woke ? '已恢复闭环并唤醒主决策继续' : '已恢复闭环编排')
      },
      onClose: () => setReviewModalTab(null),
    }) : null,
    removeTarget ? h(WsgRemoveNodeModal, {
      node: removeTarget.node,
      title: removeTarget.title,
      supportsNativeArchive: removeTarget.supportsNativeArchive,
      supportsNativeDelete: removeTarget.supportsNativeDelete,
      busy: removeBusy,
      onClose: () => { if (!removeBusy) setRemoveTarget(null) },
      onHideOnly: async () => {
        const nid = removeTarget.node.id
        const t = removeTarget.title
        setRemoveTarget(null)
        if (selectedNodeId === nid) setSelectedNodeId(null)
        await store?.nodeAction({ action: 'hide', nodeId: nid }).catch((e) => showToast(String(e?.message ?? e)))
        showToast(`已从画布隐藏「${t}」（左侧会话仍保留）`)
      },
      onArchive: async () => {
        const nid = removeTarget.node.id
        const t = removeTarget.title
        setRemoveBusy(true)
        try {
          if (selectedNodeId === nid) setSelectedNodeId(null)
          await store?.nodeAction({ action: 'archive-and-remove', nodeId: nid, stopActivity: true })
          setRemoveTarget(null)
          showToast(`已通过 DSH 原生能力归档「${t}」`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setRemoveBusy(false)
        }
      },
      onDelete: async () => {
        const nid = removeTarget.node.id
        const t = removeTarget.title
        setRemoveBusy(true)
        try {
          if (selectedNodeId === nid) setSelectedNodeId(null)
          await store?.nodeAction({ action: 'delete-and-remove', nodeId: nid })
          setRemoveTarget(null)
          showToast(`已彻底删除会话「${t}」`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setRemoveBusy(false)
        }
      },
    }) : null,
  )
}
