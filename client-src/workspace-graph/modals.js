// Modals and inspector panel for Workspace Graph v2.

const WSG_PERMISSION_OPTIONS = [
  ['', '跟随 DSH 默认'],
  ['read-only', '只读'],
  ['workspace-write', '工作区可写'],
  ['danger-full-access', '完全权限'],
]

const WSG_ROLES = [
  ['general', '通用'],
  ['decision', '主决策'],
  ['architect', '架构'],
  ['implementer', '实现'],
  ['reviewer', '审查'],
  ['researcher', '调研'],
  ['tester', '测试'],
]

const WSG_ROLE_LABELS = Object.fromEntries(WSG_ROLES)

function wsgPickRoleRoute(routingPolicy, role) {
  if (!routingPolicy || typeof routingPolicy !== 'object') return null
  const isCustom = (r) => Boolean(r && ((r.provider && r.provider !== 'dsh') || r.model || r.reasoningEffort))
  if (isCustom(routingPolicy[role])) return routingPolicy[role]
  if (['implementer', 'researcher', 'tester'].includes(role) && isCustom(routingPolicy.worker)) {
    return routingPolicy.worker
  }
  return routingPolicy[role] || null
}

/** Always-opens-downward role dropdown so it never clips against the window top edge. */
function WsgRoleDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined
    const onDown = (e) => {
      if (!wrapRef.current?.contains?.(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const currentLabel = WSG_ROLE_LABELS[value] || '通用'
  return h('div', { className: 'dshwg-role-menu-wrap', ref: wrapRef },
    h('button', {
      type: 'button',
      className: 'dshwg-btn',
      'data-size': 'xs',
      'data-active': open ? 'true' : 'false',
      title: '切换节点角色',
      onClick: () => setOpen((v) => !v),
    },
    h('span', null, `角色：${currentLabel}`),
    h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', style: { opacity: 0.7 } },
      h('path', { d: 'M3 4.5L6 7.5L9 4.5' }),
    ),
    ),
    open ? h('div', { className: 'dshwg-role-menu' },
      WSG_ROLES.map(([k, label]) => h('button', {
        key: k,
        type: 'button',
        className: 'dshwg-role-item',
        'data-active': k === value ? 'true' : 'false',
        onClick: () => {
          setOpen(false)
          if (k !== value) onChange(k)
        },
      }, h('span', null, label), k === value ? h('span', null, '✓') : null)),
    ) : null,
  )
}

/**
 * Host-native embedded conversation viewer for a canvas node's real DSH session.
 * Reuses DSH's own `SessionProvider` + `sidebar.chat.conversation` slot so the
 * right panel looks, streams, and accepts prompts identically to a native tab.
 */
const NOOP_HOOK_OBJ = () => ({})
const NOOP_HOOK_CONV = () => ({ activeTargets: new Set() })
const NOOP_HOOK_UNDEF = () => undefined

function WsgEmbeddedModelSelector({ sessionId, modelDirectories, useProjection, t, fallbackProvider, fallbackModel }) {
  const directoryObj = useMemo(() => {
    try { return modelDirectories?.directoryFor?.(sessionId) ?? null } catch { return null }
  }, [modelDirectories, sessionId])
  const fallbackSelection = useMemo(() => (
    (fallbackProvider || fallbackModel)
      ? { provider: fallbackProvider || undefined, model: fallbackModel || undefined }
      : undefined
  ), [fallbackProvider, fallbackModel])
  // `useProjection` is only provided in session-scoped slots; in the root `main`
  // canvas panel fall back cleanly to the node's live provider/model metadata.
  const safeUseProjection = useMemo(() => (
    typeof useProjection === 'function'
      ? useProjection
      : () => fallbackSelection
  ), [useProjection, fallbackSelection])
  const safeT = useMemo(() => (
    typeof t === 'function' ? t : (key) => key
  ), [t])
  if (!directoryObj) return null
  return h(WsgErrorBoundary, null,
    h(UnifiedModelSelector, {
      sessionId,
      directory: directoryObj.store,
      load: () => directoryObj.load(),
      select: (selection) => directoryObj.select(selection),
      useProjection: safeUseProjection,
      t: safeT,
      locked: false,
    }),
  )
}

/**
 * Fixed Chat view used inside our embedded Conversation occurrence (mirrors
 * DSH's own `ui-subagent/src/client/sidebar-chat/index.tsx`).
 */
export function WsgFixedChatView(props) {
  return props.renderSlot('conversation.session', { view: 'chat' })
}

/**
 * Session-scoped child slot component registered as `demiurge.ws.conversation`
 * so DSH injects `useSession`, `useConversation`, `useSessions`, and
 * `renderFactorySlot` to render a 100% native real-time DSH conversation.
 */
export function WsgConversationSlotPanel({
  sessionId,
  useSession,
  useConversation,
  useSessions,
  renderFactorySlot,
  openWorkspace,
}) {
  const useSessionHook = typeof useSession === 'function' ? useSession : NOOP_HOOK_OBJ
  const useConversationHook = typeof useConversation === 'function' ? useConversation : NOOP_HOOK_CONV
  const useSessionsHook = typeof useSessions === 'function' ? useSessions : NOOP_HOOK_UNDEF
  const session = useSessionHook((v) => v) || {}
  const conversation = useConversationHook((v) => v) || { activeTargets: new Set() }
  const active = (conversation?.activeTargets?.size ?? 0) > 0
    || (!session?.blank && !session?.awaitingFirstTurn)
    || Boolean(session?.running)
  const shellPhase = active ? 'active' : (session?.promptAttempted ? 'engaging' : 'blank')
  const summaryBlank = useSessionsHook((s) => s?.byId?.[sessionId]?.blank)
  const settling = (shellPhase === 'blank' && session?.openState === 'loading' && summaryBlank !== true)
  const hero = shellPhase === 'blank' && (session?.openState === 'open' || summaryBlank === true)
  const phase = settling ? 'settling' : (hero ? 'hero' : 'active')
  return h(WsgErrorBoundary, null,
    renderFactorySlot('conversation.content', {
      variant: 'embedded',
      phase,
      hero,
      onWorkspaceSelected: typeof openWorkspace === 'function' ? openWorkspace : () => {},
    }, {
      slots: { views: WsgFixedChatView },
    }),
  )
}

function WsgEmbeddedHostChat({ sessionId, getSessionsSvc, sessionsSvc, SessionProvider, renderSlot, childSlotName, onFallback }) {
  const [refState, setRefState] = useState({ status: 'loading', reference: null, error: '' })
  const svc = (typeof getSessionsSvc === 'function' ? getSessionsSvc() : null) || sessionsSvc
  const renderSlotRef = useRef(renderSlot)
  renderSlotRef.current = renderSlot
  const hasRenderSlot = typeof renderSlot === 'function'

  useEffect(() => {
    if (!sessionId) {
      setRefState({ status: 'empty', reference: null, error: '' })
      return undefined
    }
    if (!svc || typeof svc.retain !== 'function' || !SessionProvider || !hasRenderSlot) {
      setRefState({ status: 'unavailable', reference: null, error: '当前宿主未暴露嵌入式会话插槽' })
      return undefined
    }
    let released = false
    let ref = null
    const ac = typeof AbortController === 'function' ? new AbortController() : null
    try {
      // Match DSH's official `ui-subagent` resource provider: pass `facets: { conversation: true }`
      // so cold/non-active sessions actually load their conversation history, and NEVER use `'mainView'`.
      ref = svc.retain(sessionId, {
        source: 'sidebarChat',
        facets: { conversation: true },
        ...(ac ? { signal: ac.signal } : {}),
      })
      if (!ref) {
        setRefState({ status: 'unavailable', reference: null, error: '未能获取会话引用' })
        return undefined
      }
      setRefState({ status: 'ready', reference: ref, error: '' })
    } catch (error) {
      if (!released) {
        setRefState({ status: 'unavailable', reference: null, error: String(error?.message ?? error) })
      }
    }
    return () => {
      released = true
      try { ac?.abort?.() } catch { /* ignore */ }
      try { ref?.release?.() } catch { /* ignore */ }
    }
  }, [sessionId, svc, SessionProvider, hasRenderSlot])

  if (refState.status === 'loading') {
    return h('div', { className: 'dshwg-empty' }, '正在加载宿主实时会话…')
  }
  if (refState.status !== 'ready' || !refState.reference) {
    return onFallback(refState.error)
  }

  return h(WsgErrorBoundary, null,
    h(SessionProvider, { session: refState.reference },
      renderSlotRef.current(childSlotName || 'demiurge.ws.conversation', {}),
    ),
  )
}

export function WsgCrossProjectModal({ projects, currentWorkspaceId, onClose, onAdd }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const otherProjects = (projects || []).filter((p) => p.workspaceId !== currentWorkspaceId)

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: onClose },
    h('div', { className: 'dshwg-modal', onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '引入跨项目会话节点'),
        h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '关闭'),
      ),
      h('input', {
        className: 'dshwg-input',
        placeholder: '搜索项目名或会话标题…',
        value: query,
        onChange: (e) => setQuery(e.target.value),
      }),
      otherProjects.length === 0
        ? h('div', { className: 'dshwg-empty' }, '暂无其他项目可引入')
        : otherProjects.map((proj) => {
          const hits = (proj.sessions || []).filter((s) =>
            !q || proj.title.toLowerCase().includes(q) || (s.title || '').toLowerCase().includes(q),
          )
          if (hits.length === 0) return null
          return h('div', { key: proj.workspaceId, style: { display: 'flex', flexDirection: 'column', gap: '5px' } },
            h('div', { style: { fontSize: '12px', fontWeight: 650, color: 'var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe))' } }, `${proj.title} (${hits.length})`),
            hits.slice(0, 12).map((s) => h('div', { key: s.sessionId, className: 'dshwg-list-item' },
              h('div', { style: { minWidth: 0, flex: 1 } },
                h('div', { style: { fontWeight: 600, fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, s.title),
                h('div', { style: { fontSize: '11px', opacity: 0.7 } }, `${s.provider || 'dsh'}${s.model ? ` · ${s.model}` : ''}`),
              ),
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-variant': 'primary',
                'data-size': 'xs',
                onClick: () => onAdd(proj, s),
              }, '引入到画布'),
            )),
            hits.length > 12 ? h('div', { style: { fontSize: '11px', opacity: 0.65, paddingLeft: '4px' } }, `还有 ${hits.length - 12} 个会话，可输入关键词筛选…`) : null,
          )
        }),
    ),
  )
}

const WSG_OVERRIDE_ROLES = [
  ['decision', '主决策（强）'],
  ['architect', '架构（强）'],
  ['implementer', '实现（快）'],
  ['researcher', '调研（快）'],
  ['tester', '测试（快）'],
  ['reviewer', '审查（强）'],
  ['general', '通用（兜底）'],
]

export function WsgCreateSessionModal({ projects, currentWorkspaceId, nodes, defaultUpstreamId, defaultRole = 'general', defaultPos = null, routingPolicy, modelDirectories, refSessionId, onClose, onCreate }) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const initialSlot = wsgPickRoleRoute(routingPolicy, defaultRole)
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(currentWorkspaceId || '')
  const [role, setRole] = useState(defaultRole || 'general')
  const [startClosedLoop, setStartClosedLoop] = useState(true)
  const [maxRounds, setMaxRounds] = useState(3)
  const [isolation, setIsolation] = useState('shared')
  const [permissionPreset, setPermissionPreset] = useState('')
  const [fanOut, setFanOut] = useState(false)
  const [provider, setProvider] = useState(initialSlot?.provider || 'dsh')
  const [model, setModel] = useState(initialSlot?.model || '')
  const [reasoningEffort, setReasoningEffort] = useState(initialSlot?.reasoningEffort || '')
  const routeTouchedRef = useRef(false)
  const [fanOutRows, setFanOutRows] = useState(() => [
    { id: 1, provider: 'dsh', model: '', reasoningEffort: '' },
    { id: 2, provider: nativeProviderId || 'codex-native', model: '', reasoningEffort: '' },
  ])
  const fanOutSeqRef = useRef(3)
  const [upstreamId, setUpstreamId] = useState(defaultUpstreamId || '')
  const [upstreamMode, setUpstreamMode] = useState('brief')
  // Per-creation temporary advanced overrides (all default to '' = follow global/project settings).
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [advAutomationMode, setAdvAutomationMode] = useState('')
  const [advReviewPolicy, setAdvReviewPolicy] = useState('')
  const [advMaxParallel, setAdvMaxParallel] = useState('')
  const [advMaxRounds, setAdvMaxRounds] = useState('')
  const [advMaxAutoNodes, setAdvMaxAutoNodes] = useState('')
  const [advDefaultIsolation, setAdvDefaultIsolation] = useState('')
  const [advAutoNudgeLimit, setAdvAutoNudgeLimit] = useState('')
  const [advRoleRoutes, setAdvRoleRoutes] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const advCustomCount = [
    advAutomationMode,
    advReviewPolicy,
    advMaxParallel,
    advMaxRounds,
    advMaxAutoNodes,
    advDefaultIsolation,
    advAutoNudgeLimit,
  ].filter(Boolean).length + Object.keys(advRoleRoutes).length

  const resetAllAdvanced = () => {
    setAdvAutomationMode('')
    setAdvReviewPolicy('')
    setAdvMaxParallel('')
    setAdvMaxRounds('')
    setAdvMaxAutoNodes('')
    setAdvDefaultIsolation('')
    setAdvAutoNudgeLimit('')
    setAdvRoleRoutes({})
  }

  const setRoleRouteOverride = (roleKey, nextVal) => {
    setAdvRoleRoutes((prev) => {
      const next = { ...prev }
      if (!nextVal) {
        delete next[roleKey]
      } else {
        next[roleKey] = {
          provider: nextVal.provider || 'dsh',
          model: nextVal.model || '',
          reasoningEffort: nextVal.reasoningEffort || '',
        }
      }
      return next
    })
  }

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  const updateFanOutRow = (id, patch) => {
    setFanOutRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }
  const removeFanOutRow = (id) => {
    setFanOutRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev))
  }
  const addFanOutRow = () => {
    const registered = agentCatalog.providers || []
    const nextAgent = registered[fanOutRows.length % Math.max(1, registered.length)]
    const nextProv = nextAgent?.key || 'dsh'
    const nextModel = nextProv !== 'dsh' ? (nextAgent?.models?.[0]?.id ?? '') : ''
    setFanOutRows((prev) => [...prev, { id: fanOutSeqRef.current++, provider: nextProv, model: nextModel }])
  }

  const labelForRoute = (prov, mdl) => {
    const found = (agentCatalog.providers || []).find((p) => p.key === prov)
    const base = found?.label || prov || 'DSH'
    return mdl ? `${base} · ${mdl}` : base
  }

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      const fanOutRoutes = fanOut
        ? fanOutRows.map((row) => {
          const prov = String(row.provider || 'dsh').trim() || 'dsh'
          const mdl = String(row.model || '').trim() || null
          const eff = String(row.reasoningEffort || '').trim() || null
          return { provider: prov, model: mdl, reasoningEffort: eff, isolation, label: labelForRoute(prov, mdl) }
        })
        : null
      const runOverrides = (() => {
        const out = {}
        if (advAutomationMode) out.automationMode = advAutomationMode
        if (advReviewPolicy) out.reviewPolicy = advReviewPolicy
        if (advMaxParallel) out.maxParallel = Number(advMaxParallel)
        if (advMaxRounds !== '') out.maxRounds = Number(advMaxRounds) === 0 ? 0 : Number(advMaxRounds)
        if (advMaxAutoNodes) out.maxAutoNodes = Number(advMaxAutoNodes)
        if (advDefaultIsolation) out.defaultIsolation = advDefaultIsolation
        if (advAutoNudgeLimit !== '') out.autoNudgeLimit = Number(advAutoNudgeLimit)
        const roleKeys = Object.keys(advRoleRoutes)
        if (roleKeys.length > 0) {
          const rp = {}
          for (const rk of roleKeys) {
            const slot = advRoleRoutes[rk]
            if (!slot?.provider) continue
            rp[rk] = {
              provider: slot.provider,
              model: slot.model || null,
              reasoningEffort: slot.reasoningEffort || null,
            }
          }
          if (Object.keys(rp).length > 0) out.routingPolicy = rp
        }
        return Object.keys(out).length > 0 ? out : null
      })()
      const effectiveRounds = advMaxRounds !== ''
        ? (Number(advMaxRounds) === 0 ? 0 : Math.max(1, Math.min(10, Number(advMaxRounds) || 3)))
        : (Number(maxRounds) === 0 ? 0 : Math.max(1, Math.min(6, Number(maxRounds) || 3)))
      await onCreate({
        targetWorkspaceId: targetWorkspaceId || currentWorkspaceId,
        title: title.trim(),
        prompt: prompt.trim(),
        provider: String(provider || 'dsh').trim() || 'dsh',
        model: String(model || '').trim() || null,
        reasoningEffort: String(reasoningEffort || '').trim() || null,
        role,
        startClosedLoop: role === 'decision' && !fanOut && startClosedLoop,
        maxRounds: effectiveRounds,
        isolation,
        permissionPreset: permissionPreset || null,
        fanOutRoutes,
        upstreamEdges: upstreamId ? [{ from: upstreamId, mode: upstreamMode }] : [],
        ...(runOverrides ? { runOverrides } : {}),
        ...(defaultPos && Number.isFinite(defaultPos.x) && Number.isFinite(defaultPos.y)
          ? { x: Math.round(defaultPos.x), y: Math.round(defaultPos.y) }
          : {}),
      })
      onClose()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: () => { if (!busy) onClose() } },
    h('div', {
      className: 'dshwg-modal',
      style: showAdvanced ? { width: 'min(700px, 94vw)', maxHeight: '88vh', overflow: 'hidden' } : { maxHeight: '88vh', overflow: 'hidden' },
      onClick: (e) => e.stopPropagation(),
    },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, fanOut ? '多模型并行扇出（Fan-out）' : '新建并委派真实会话'),
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
      ),
      h('div', { className: 'dshwg-modal-body' },
        h('div', { className: 'dshwg-field' },
        h('label', null, '目标项目（可跨项目委派）'),
        h('select', { className: 'dshwg-input', value: targetWorkspaceId, onChange: (e) => setTargetWorkspaceId(e.target.value) },
          (projects || []).filter((p) => p.workspaceId !== '__unassigned__').map((p) =>
            h('option', { key: p.workspaceId, value: p.workspaceId }, `${p.title}${p.workspaceId === currentWorkspaceId ? ' (当前项目)' : ' (跨项目)'}`),
          ),
        ),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', null, '标题'),
        h('input', { className: 'dshwg-input', value: title, onChange: (e) => setTitle(e.target.value), placeholder: '例如：重构鉴权中间件' }),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', null, '初始任务指令'),
        h('textarea', { className: 'dshwg-textarea', value: prompt, onChange: (e) => setPrompt(e.target.value), placeholder: '输入要委派给该会话的任务…' }),
      ),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '120px' } },
          h('label', null, '角色'),
          h('select', {
            className: 'dshwg-input',
            value: role,
            onChange: (e) => {
              const nextRole = e.target.value
              setRole(nextRole)
              if (!routeTouchedRef.current && routingPolicy) {
                const slot = wsgPickRoleRoute(routingPolicy, nextRole)
                if (slot) {
                  setProvider(slot.provider || 'dsh')
                  setModel(slot.model || '')
                  setReasoningEffort(slot.reasoningEffort || '')
                }
              }
            },
          },
          WSG_ROLES.map(([k, v]) => h('option', { key: k, value: k }, v)),
          ),
        ),
        h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '120px' } },
          h('label', null, '目录隔离'),
          h('select', { className: 'dshwg-input', value: isolation, onChange: (e) => setIsolation(e.target.value) },
            h('option', { value: 'shared' }, 'shared（共享目录）'),
            h('option', { value: 'worktree' }, 'worktree（独立 Git 工作树）'),
          ),
        ),
        h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '120px' } },
          h('label', { title: '默认跟随 DSH 全局默认权限设置；也可为本次会话单独指定' }, '权限预设'),
          h('select', { className: 'dshwg-input', value: permissionPreset, onChange: (e) => setPermissionPreset(e.target.value) },
            WSG_PERMISSION_OPTIONS.map(([val, label]) => h('option', { key: val || 'auto', value: val }, label)),
          ),
        ),
      ),
      role === 'decision' && !fanOut ? h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          padding: '8px 10px',
          borderRadius: '8px',
          border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22))',
          background: 'var(--dsw-alias-bg-layer-2, rgba(77,107,254,.05))',
        },
      },
      h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer' } },
        h('input', {
          type: 'checkbox',
          checked: startClosedLoop,
          onChange: (e) => setStartClosedLoop(e.target.checked),
        }),
        '创建时立即启用闭环编排（设为主决策主控节点）',
      ),
      startClosedLoop ? h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0, fontSize: '11.5px' } },
        h('span', { style: { opacity: 0.72 } }, '最大轮次'),
        h('select', {
          className: 'dshwg-select',
          style: { height: '24px', minWidth: '64px' },
          value: String(maxRounds),
          onChange: (e) => {
            const v = Number(e.target.value)
            setMaxRounds(Number.isFinite(v) && v === 0 ? 0 : (v || 3))
          },
        },
        [1, 2, 3, 4, 5, 6].map((n) => h('option', { key: n, value: String(n) }, `${n} 轮`)),
        h('option', { key: '0', value: '0' }, '不限轮次（无进展自动暂停）'),
        ),
      ) : null,
      ) : null,
      h('div', { style: { display: 'flex', gap: '8px', alignItems: 'flex-end' } },
        h('div', { className: 'dshwg-field', style: { flex: 2 } },
          h('label', null, '关联上游会话（可选）'),
          h('select', { className: 'dshwg-input', value: upstreamId, onChange: (e) => setUpstreamId(e.target.value) },
            h('option', { value: '' }, '不关联'),
            (nodes || []).filter((n) => !n.hiddenOnCanvas).map((n) =>
              h('option', { key: n.id, value: n.id }, `${n.alias || n.title}`),
            ),
          ),
        ),
        h('div', { className: 'dshwg-field', style: { flex: 1 } },
          h('label', null, '连线模式'),
          h('select', { className: 'dshwg-input', value: upstreamMode, onChange: (e) => setUpstreamMode(e.target.value) },
            h('option', { value: 'brief' }, '虚线 · 简介'),
            h('option', { value: 'full' }, '实线 · 全文'),
          ),
        ),
      ),
      h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
        h('input', { type: 'checkbox', checked: fanOut, onChange: (e) => setFanOut(e.target.checked) }),
        '开启多模型并行对比（同一指令同时发给多个智能体/模型横向对比；若要主决策拆解多子任务请保持取消勾选）',
      ),
      fanOut
        ? h('div', { className: 'dshwg-field', style: { gap: '6px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
            h('label', null, '并行对比组合（智能体提供方 + 模型）'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: addFanOutRow }, '+ 添加对比组合'),
          ),
          fanOutRows.map((row, idx) => h('div', { key: row.id, style: { display: 'flex', alignItems: 'center', gap: '6px' } },
            h('span', { style: { fontSize: '11px', opacity: 0.65, width: '20px', textAlign: 'center', flexShrink: 0 } }, `#${idx + 1}`),
            h(WsgAgentModelSelect, {
              catalog: agentCatalog,
              provider: row.provider,
              model: row.model,
              reasoningEffort: row.reasoningEffort || '',
              layout: 'compact',
              disabled: busy,
              onChange: (next) => updateFanOutRow(row.id, next),
            }),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              disabled: busy || fanOutRows.length <= 1,
              onClick: () => removeFanOutRow(row.id),
            }, '移除'),
          )),
        )
        : h(WsgAgentModelSelect, {
          catalog: agentCatalog,
          provider,
          model,
          reasoningEffort,
          layout: 'labeled',
          disabled: busy,
          onChange: (next) => {
            routeTouchedRef.current = true
            setProvider(next.provider)
            setModel(next.model)
            setReasoningEffort(next.reasoningEffort || '')
          },
        }),
      h('div', {
        style: {
          border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22))',
          borderRadius: '8px',
          background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04))',
          flexShrink: 0,
        },
      },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '8px 10px',
          cursor: 'pointer',
          userSelect: 'none',
        },
        role: 'button',
        tabIndex: 0,
        'aria-expanded': showAdvanced ? 'true' : 'false',
        onClick: () => setShowAdvanced((v) => !v),
        onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowAdvanced((v) => !v) } },
      },
      h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 500 } },
        h('span', { style: { fontSize: '10px', opacity: 0.72 } }, showAdvanced ? '▾' : '▸'),
        '高级设置（仅本次新建生效，默认跟随全局）',
      ),
      h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
        advCustomCount > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, `已自定义 ${advCustomCount} 项`) : null,
        advCustomCount > 0 ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'ghost',
          disabled: busy,
          onClick: (e) => { e.stopPropagation(); resetAllAdvanced() },
        }, '恢复跟随全局') : null,
      ),
      ),
      showAdvanced ? h('div', {
        style: {
          borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18))',
          padding: '10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        },
      },
      h('div', { style: { fontSize: '11.5px', opacity: 0.74 } },
        '以下临时设置仅作用于本次新建的会话及其闭环任务，不会修改全局设置或当前项目默认策略。',
      ),
      h('div', { style: { fontSize: '12px', fontWeight: 600 } }, '本次编排策略（默认跟随全局）'),
      h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' } },
        h('div', { className: 'dshwg-field' },
          h('label', null, '编排模式'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advAutomationMode, onChange: (e) => setAdvAutomationMode(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            h('option', { value: 'manual' }, '手动'),
            h('option', { value: 'semi_auto' }, '审批建点'),
            h('option', { value: 'full_auto' }, '全自动'),
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '审查策略'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advReviewPolicy, onChange: (e) => setAdvReviewPolicy(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            h('option', { value: 'lead_direct' }, '主决策直接统一验收（省钱推荐）'),
            h('option', { value: 'auto_by_scale' }, '大规模任务自动增加审查节点'),
            h('option', { value: 'always_reviewer' }, '始终增加独立审查节点'),
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '最大并发编排节点数'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advMaxParallel, onChange: (e) => setAdvMaxParallel(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            [1, 2, 3, 4, 5, 6, 8].map((n) => h('option', { key: n, value: String(n) }, `${n}`)),
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '闭环最大回流轮次'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advMaxRounds, onChange: (e) => setAdvMaxRounds(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            [1, 2, 3, 4, 5, 6, 8, 10].map((n) => h('option', { key: n, value: String(n) }, `${n} 轮`)),
            h('option', { value: '0' }, '不限轮次（无进展自动暂停）'),
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '全自动单次建点安全上限'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advMaxAutoNodes, onChange: (e) => setAdvMaxAutoNodes(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            [2, 3, 5, 8, 12].map((n) => h('option', { key: n, value: String(n) }, `${n} 个节点`)),
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '新建执行节点默认目录隔离'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advDefaultIsolation, onChange: (e) => setAdvDefaultIsolation(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            h('option', { value: 'shared' }, 'shared（共享目录）'),
            h('option', { value: 'worktree' }, 'worktree（独立 Git 工作树）'),
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '忘调交接工具自动轻提醒次数'),
          h('select', { className: 'dshwg-input', disabled: busy, value: advAutoNudgeLimit, onChange: (e) => setAdvAutoNudgeLimit(e.target.value) },
            h('option', { value: '' }, '跟随全局'),
            h('option', { value: '0' }, '0 次（关闭）'),
            h('option', { value: '1' }, '1 次（推荐）'),
            h('option', { value: '2' }, '2 次'),
          ),
        ),
      ),
      h('div', { style: { fontSize: '12px', fontWeight: 600, paddingTop: '4px', borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.14))' } },
        '本次角色默认路由分层（默认跟随全局）',
      ),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
        WSG_OVERRIDE_ROLES.map(([rk, rLabel]) => {
          const customSlot = advRoleRoutes[rk] || null
          const globalSlot = wsgPickRoleRoute(routingPolicy, rk)
          return h('div', {
            key: rk,
            style: {
              display: 'grid',
              gridTemplateColumns: '94px minmax(0, 1fr)',
              alignItems: 'center',
              gap: '8px',
            },
          },
          h('span', { style: { fontSize: '11.5px', fontWeight: 500, whiteSpace: 'nowrap' } }, rLabel),
          customSlot
            ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
              h('div', { style: { flex: 1, minWidth: 0 } },
                h(WsgAgentModelSelect, {
                  catalog: agentCatalog,
                  provider: customSlot.provider,
                  model: customSlot.model,
                  reasoningEffort: customSlot.reasoningEffort || '',
                  layout: 'compact',
                  disabled: busy,
                  onChange: (next) => setRoleRouteOverride(rk, next),
                }),
              ),
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': 'ghost',
                disabled: busy,
                title: '恢复此角色跟随全局路由',
                onClick: () => setRoleRouteOverride(rk, null),
              }, '跟随全局'),
            )
            : h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
              h('select', {
                className: 'dshwg-input',
                disabled: busy,
                value: '__inherit__',
                onChange: (e) => {
                  if (e.target.value === '__custom__') {
                    setRoleRouteOverride(rk, {
                      provider: globalSlot?.provider || 'dsh',
                      model: globalSlot?.model || '',
                      reasoningEffort: globalSlot?.reasoningEffort || '',
                    })
                  }
                },
              },
              h('option', { value: '__inherit__' },
                `跟随全局${globalSlot?.provider && globalSlot.provider !== 'dsh' ? `（当前：${globalSlot.provider}${globalSlot.model ? ` · ${globalSlot.model}` : ''}）` : ''}`,
              ),
              h('option', { value: '__custom__' }, '临时自定义本次智能体/模型…'),
              ),
            ),
          )
        }),
      ),
      ) : null,
      ),
      ),
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
      h('div', { className: 'dshwg-modal-foot' },
        h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '取消'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit },
          busy ? '创建中…' : (fanOut ? '并发创建并运行' : '创建真实会话'),
        ),
      ),
    ),
  )
}

function WsgPlaybookEditorPane({ store, filePath, compact = false }) {
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [obsidianUri, setObsidianUri] = useState(null)
  const [statusMsg, setStatusMsg] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!store?.readPlaybook || !filePath) return undefined
    let cancelled = false
    setLoading(true)
    setErr('')
    setStatusMsg('')
    setDirty(false)
    store.readPlaybook(filePath)
      .then((res) => {
        if (cancelled) return
        setContent(res?.file?.content ?? '')
        setObsidianUri(res?.obsidianUri ?? null)
      })
      .catch((e) => {
        if (!cancelled) setErr(String(e?.message ?? e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [store, filePath])

  const handleSave = async () => {
    if (!store?.savePlaybook || !filePath) return
    setSaving(true)
    setErr('')
    setStatusMsg('')
    try {
      await store.savePlaybook(filePath, content)
      setDirty(false)
      setStatusMsg('已保存到本地 .md 手册')
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setSaving(false)
    }
  }

  return h('div', {
    style: {
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      flex: compact ? undefined : 1,
      minHeight: compact ? '240px' : 0,
      padding: compact ? 0 : '12px',
      overflow: 'hidden',
    },
  },
    h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
      h('span', { style: { fontSize: '11px', opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }, title: filePath }, filePath),
      h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
        obsidianUri ? h('a', {
          href: obsidianUri,
          className: 'dshwg-btn',
          'data-size': 'xs',
          style: { textDecoration: 'none' },
        }, '在 Obsidian 打开') : null,
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-variant': 'primary',
          disabled: saving || loading || !dirty,
          onClick: handleSave,
        }, saving ? '保存中…' : (dirty ? '保存手册' : '已保存')),
      ),
    ),
    loading
      ? h('div', { style: { fontSize: '12px', opacity: 0.7, padding: '12px 0' } }, '正在读取执行手册…')
      : h('textarea', {
        className: 'dshwg-textarea',
        style: {
          flex: 1,
          minHeight: compact ? '210px' : '320px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          fontSize: '12px',
          lineHeight: 1.55,
          resize: compact ? 'vertical' : 'none',
        },
        value: content,
        disabled: saving,
        onChange: (e) => { setContent(e.target.value); setDirty(true); setStatusMsg('') },
      }),
    statusMsg ? h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-state-success-primary, #16a34a)' } }, statusMsg) : null,
    err ? h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' } }, err) : null,
  )
}

export function WsgRoutingPolicyModal({
  policy,
  playbookConfig,
  playbookTarget,
  projectMemoryStatus,
  store,
  modelDirectories,
  refSessionId,
  onClose,
  onSave,
}) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const slotOf = (r) => {
    const picked = wsgPickRoleRoute(policy, r)
    return {
      provider: picked?.provider || 'dsh',
      model: picked?.model || '',
      reasoningEffort: picked?.reasoningEffort || '',
    }
  }
  const [decision, setDecision] = useState(() => slotOf('decision'))
  const [architect, setArchitect] = useState(() => slotOf('architect'))
  const [implementer, setImplementer] = useState(() => slotOf('implementer'))
  const [researcher, setResearcher] = useState(() => slotOf('researcher'))
  const [tester, setTester] = useState(() => slotOf('tester'))
  const [reviewer, setReviewer] = useState(() => slotOf('reviewer'))
  const [general, setGeneral] = useState(() => slotOf('general'))
  const [maxAutoNodes, setMaxAutoNodes] = useState(() => Number(policy?.maxAutoNodes) || 5)
  const [reviewPolicy, setReviewPolicy] = useState(() => policy?.reviewPolicy || 'lead_direct')
  const [autoReviewScaleThreshold, setAutoReviewScaleThreshold] = useState(() => Number(policy?.autoReviewScaleThreshold) || 3)
  const [pbMode, setPbMode] = useState(() => playbookConfig?.mode || 'inherit')
  const [pbCustomDir, setPbCustomDir] = useState(() => playbookConfig?.customDir || '')
  const [pbVaultPath, setPbVaultPath] = useState(() => playbookConfig?.obsidianVaultPath || '')
  const [pbSubdir, setPbSubdir] = useState(() => playbookConfig?.obsidianSubdir || 'Demiurge')
  const [pbMigrate, setPbMigrate] = useState(true)
  const [memStatus, setMemStatus] = useState(() => projectMemoryStatus || null)
  const [editingDocKind, setEditingDocKind] = useState(null) // 'memory' | 'agents' | null
  const [editingDocText, setEditingDocText] = useState('')
  const [docBusy, setDocBusy] = useState(false)
  const [obsidianInfo, setObsidianInfo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [infoMsg, setInfoMsg] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  useEffect(() => {
    if (!store?.detectObsidian) return undefined
    let cancelled = false
    store.detectObsidian().then((res) => { if (!cancelled) setObsidianInfo(res) }).catch(() => {})
    return () => { cancelled = true }
  }, [store])

  const submit = async () => {
    setBusy(true)
    setErr('')
    setInfoMsg('')
    try {
      const cleanSlot = (s) => ({
        provider: s?.provider || 'dsh',
        model: s?.model || null,
        reasoningEffort: s?.reasoningEffort || null,
      })
      await onSave({
        decision: cleanSlot(decision),
        architect: cleanSlot(architect),
        implementer: cleanSlot(implementer),
        researcher: cleanSlot(researcher),
        tester: cleanSlot(tester),
        worker: cleanSlot(implementer),
        reviewer: cleanSlot(reviewer),
        general: cleanSlot(general),
        maxAutoNodes: Math.max(1, Math.min(12, Math.round(Number(maxAutoNodes) || 5))),
        reviewPolicy,
        autoReviewScaleThreshold: Math.max(2, Math.min(8, Math.round(Number(autoReviewScaleThreshold) || 3))),
      })
      if (store?.updatePlaybookConfig) {
        const res = await store.updatePlaybookConfig({
          mode: pbMode,
          customDir: pbCustomDir.trim() || null,
          obsidianVaultPath: pbVaultPath.trim() || null,
          obsidianSubdir: pbSubdir.trim() || 'Demiurge',
          obsidianCompatFormat: pbMode === 'obsidian' ? true : null,
        }, { migrate: pbMigrate, removeSource: false })
        if (res?.migration?.migrated > 0) {
          setInfoMsg(`已迁移 ${res.migration.migrated} 个手册文件（原文件已保留备份）`)
        }
      }
      onClose()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleOpenDir = async () => {
    if (!store?.openPlaybookDir) return
    setErr('')
    setInfoMsg('')
    try {
      const res = await store.openPlaybookDir()
      setInfoMsg(`已打开目录：${res?.rootDir || ''}`)
    } catch (e) {
      setErr(String(e?.message ?? e))
    }
  }

  const handleInitMemory = async () => {
    if (!store?.memoryAction) return
    setDocBusy(true)
    setErr('')
    setInfoMsg('')
    try {
      const res = await store.memoryAction({ action: 'init' })
      if (res?.status) setMemStatus(res.status)
      const count = res?.created?.length ?? 0
      setInfoMsg(count > 0 ? `已在项目根目录初始化 ${count} 个文件（已有文件未覆盖）` : '项目根目录已存在 PROJECT_MEMORY.md 与 AGENTS.md')
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setDocBusy(false)
    }
  }

  const handleOpenDocEditor = async (kind) => {
    if (!store?.memoryAction) return
    if (editingDocKind === kind) { setEditingDocKind(null); return }
    setDocBusy(true)
    setErr('')
    try {
      const res = await store.memoryAction({ action: 'read', kind })
      setEditingDocKind(kind)
      setEditingDocText(res?.doc?.content ?? '')
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setDocBusy(false)
    }
  }

  const handleSaveDocEditor = async () => {
    if (!store?.memoryAction || !editingDocKind) return
    setDocBusy(true)
    setErr('')
    setInfoMsg('')
    try {
      const res = await store.memoryAction({ action: 'save', kind: editingDocKind, content: editingDocText })
      if (res?.status) setMemStatus(res.status)
      setInfoMsg(`已保存到项目根目录 ${editingDocKind === 'agents' ? 'AGENTS.md' : 'PROJECT_MEMORY.md'}`)
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setDocBusy(false)
    }
  }

  const currentRootDir = playbookTarget?.rootDir || ''
  const obsidianOpenUri = currentRootDir ? `obsidian://open?path=${encodeURIComponent(currentRootDir)}` : null

  return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: () => { if (!busy) onClose() } },
    h('div', { className: 'dshwg-modal', style: { width: 'min(580px, 95%)', maxHeight: '90vh', overflow: 'auto' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '路由策略与手册位置设置'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
      ),
      h('div', { style: { fontSize: '12px', lineHeight: 1.5, opacity: 0.78 } },
        '配置后，主决策在「审批建点」或「全自动」模式提交规划时，将自动按此分层套用模型、审查策略与 Markdown 执行手册保存位置。',
      ),
      [
        ['主决策节点（建议强模型）', decision, setDecision],
        ['架构节点（建议强模型）', architect, setArchitect],
        ['实现节点（建议快/小模型）', implementer, setImplementer],
        ['调研节点（建议快/小模型）', researcher, setResearcher],
        ['测试节点（建议快/小模型）', tester, setTester],
        ['审查节点（建议强模型）', reviewer, setReviewer],
        ['通用节点（默认兜底）', general, setGeneral],
      ].map(([label, state, setter]) => h('div', { key: label, className: 'dshwg-field' },
        h('label', { style: { fontWeight: 600 } }, label),
        h(WsgAgentModelSelect, {
          catalog: agentCatalog,
          provider: state.provider,
          model: state.model,
          reasoningEffort: state.reasoningEffort,
          layout: 'compact',
          disabled: busy,
          onChange: (next) => setter({
            provider: next.provider || 'dsh',
            model: next.model || '',
            reasoningEffort: next.reasoningEffort || '',
          }),
        }),
      )),
      h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
        h('div', { className: 'dshwg-field', style: { flex: 2, minWidth: '180px' } },
          h('label', { style: { fontWeight: 600 } }, '审查策略'),
          h('select', { className: 'dshwg-input', value: reviewPolicy, disabled: busy, onChange: (e) => setReviewPolicy(e.target.value) },
            h('option', { value: 'lead_direct' }, '主决策直接统一验收（省钱推荐）'),
            h('option', { value: 'auto_by_scale' }, '按规模自动启用独立审查'),
            h('option', { value: 'always_reviewer' }, '始终启用独立审查节点'),
          ),
        ),
        reviewPolicy === 'auto_by_scale' ? h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '110px' } },
          h('label', null, '触发阈值'),
          h('input', { type: 'number', min: 2, max: 8, className: 'dshwg-input', value: autoReviewScaleThreshold, disabled: busy, onChange: (e) => setAutoReviewScaleThreshold(Number(e.target.value) || 3) }),
        ) : null,
        h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '110px' } },
          h('label', null, '自动建点上限'),
          h('input', { type: 'number', min: 1, max: 12, className: 'dshwg-input', value: maxAutoNodes, disabled: busy, onChange: (e) => setMaxAutoNodes(Number(e.target.value) || 5) }),
        ),
      ),
      h('div', { style: { borderTop: '1px solid var(--border-subtle, rgba(128,128,128,0.2))', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
          h('label', { style: { fontWeight: 600, fontSize: '12.5px' } }, '本项目 Markdown 手册保存位置'),
          h('div', { style: { display: 'inline-flex', gap: '6px' } },
            currentRootDir ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: handleOpenDir }, '打开目录') : null,
            obsidianInfo?.installed && obsidianOpenUri ? h('a', { href: obsidianOpenUri, className: 'dshwg-btn', 'data-size': 'xs', style: { textDecoration: 'none' } }, '在 Obsidian 打开') : null,
          ),
        ),
        h('select', { className: 'dshwg-input', value: pbMode, disabled: busy, onChange: (e) => setPbMode(e.target.value) },
          h('option', { value: 'inherit' }, '跟随全局设置（默认）'),
          h('option', { value: 'workspace' }, '本项目内（.demiurge/orchestration）'),
          h('option', { value: 'obsidian' }, obsidianInfo?.installed ? '指定 Obsidian Vault' : '指定 Obsidian Vault（未检测到本机安装）'),
          h('option', { value: 'custom' }, '自定义绝对路径'),
        ),
        pbMode === 'custom' ? h('input', {
          className: 'dshwg-input',
          placeholder: '输入项目手册保存的绝对路径…',
          value: pbCustomDir,
          disabled: busy,
          onChange: (e) => setPbCustomDir(e.target.value),
        }) : null,
        pbMode === 'obsidian' ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          obsidianInfo?.vaults?.length > 0
            ? h('select', { className: 'dshwg-input', style: { flex: 2, minWidth: '180px' }, value: pbVaultPath, disabled: busy, onChange: (e) => setPbVaultPath(e.target.value) },
              h('option', { value: '' }, '选择 Vault…'),
              obsidianInfo.vaults.map((v) => h('option', { key: v.id || v.path, value: v.path }, `${v.name} — ${v.path}`)))
            : h('input', { className: 'dshwg-input', style: { flex: 2, minWidth: '180px' }, placeholder: '填入 Obsidian Vault 路径', value: pbVaultPath, disabled: busy, onChange: (e) => setPbVaultPath(e.target.value) }),
          h('input', { className: 'dshwg-input', style: { flex: 1, minWidth: '110px' }, placeholder: '子目录', value: pbSubdir, disabled: busy, onChange: (e) => setPbSubdir(e.target.value) }),
        ) : null,
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' } },
          h('input', { type: 'checkbox', checked: pbMigrate, disabled: busy, onChange: (e) => setPbMigrate(e.target.checked) }),
          h('span', null, '切换保存位置时自动迁移已有手册（保留原文件备份）'),
        ),
        currentRootDir ? h('div', { style: { fontSize: '11px', opacity: 0.7, wordBreak: 'break-all' } }, `当前生效目录：${currentRootDir}`) : null,
      ),
      h('div', { style: { borderTop: '1px solid var(--border-subtle, rgba(128,128,128,0.2))', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
          h('label', { style: { fontWeight: 600, fontSize: '12.5px' } }, '项目根目录记忆与 AGENTS.md（所有智能体可见）'),
          h('div', { style: { display: 'inline-flex', gap: '6px', flexWrap: 'wrap' } },
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy || docBusy, onClick: handleInitMemory }, '一键初始化缺失文件'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': editingDocKind === 'memory' ? 'true' : 'false', disabled: busy || docBusy, onClick: () => handleOpenDocEditor('memory') }, '编辑 PROJECT_MEMORY.md'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': editingDocKind === 'agents' ? 'true' : 'false', disabled: busy || docBusy, onClick: () => handleOpenDocEditor('agents') }, '编辑 AGENTS.md'),
          ),
        ),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11.5px', opacity: 0.8 } },
          h('span', { className: 'dshwg-pill', 'data-tone': memStatus?.memory?.exists ? 'ok' : undefined }, `PROJECT_MEMORY.md：${memStatus?.memory?.exists ? '已就绪' : '未创建'}`),
          h('span', { className: 'dshwg-pill', 'data-tone': memStatus?.agents?.exists ? 'ok' : undefined }, `AGENTS.md：${memStatus?.agents?.exists ? '已就绪' : '未创建'}`),
        ),
        editingDocKind ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
          h('textarea', {
            className: 'dshwg-textarea',
            style: { minHeight: '160px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', fontSize: '12px', lineHeight: 1.5 },
            value: editingDocText,
            disabled: docBusy,
            onChange: (e) => setEditingDocText(e.target.value),
          }),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '6px' } },
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: docBusy, onClick: () => setEditingDocKind(null) }, '收起'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'primary', disabled: docBusy, onClick: handleSaveDocEditor }, docBusy ? '保存中…' : `保存 ${editingDocKind === 'agents' ? 'AGENTS.md' : 'PROJECT_MEMORY.md'}`),
          ),
        ) : null,
      ),
      infoMsg ? h('div', { style: { color: '#16a34a', fontSize: '12px' } }, infoMsg) : null,
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存设置'),
      ),
    ),
  )
}

function WsgPlannedNodeEditor({ node, store, initialTab = 'config', modelDirectories, refSessionId, panelWidth, onClose, onSave, onApprove, onReject }) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const isReviewer = node.role === 'reviewer' || node.tempId === 'REV'
  const [viewTab, setViewTab] = useState(() => (initialTab === 'playbook' && node.playbookPath ? 'playbook' : 'config'))
  const [title, setTitle] = useState(node.title || '')
  const [role, setRole] = useState(node.role || 'implementer')
  const [provider, setProvider] = useState(node.route?.providerId || node.provider || 'dsh')
  const [model, setModel] = useState(node.route?.model || node.model || '')
  const [reasoningEffort, setReasoningEffort] = useState(node.route?.reasoningEffort || '')
  const [isolation, setIsolation] = useState(node.isolation || 'shared')
  const [permissionPreset, setPermissionPreset] = useState(node.permissionPreset || '')
  const [prompt, setPrompt] = useState(isReviewer ? (node.reviewCriteria || node.prompt || '') : (node.prompt || ''))
  const [contextMode, setContextMode] = useState(node.contextMode || (isReviewer ? 'full' : 'brief'))
  const [startMode, setStartMode] = useState(node.startMode === 'wait_deps' ? 'wait_deps' : 'immediate')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    setTitle(node.title || '')
    setRole(node.role || 'implementer')
    setProvider(node.route?.providerId || node.provider || 'dsh')
    setModel(node.route?.model || node.model || '')
    setReasoningEffort(node.route?.reasoningEffort || '')
    setIsolation(node.isolation || 'shared')
    setPermissionPreset(node.permissionPreset || '')
    setPrompt(isReviewer ? (node.reviewCriteria || node.prompt || '') : (node.prompt || ''))
    setContextMode(node.contextMode || (isReviewer ? 'full' : 'brief'))
    setStartMode(node.startMode === 'wait_deps' ? 'wait_deps' : 'immediate')
    setErr('')
  }, [node.id, node.updatedAt, isReviewer])

  const patchPayload = () => ({
    title: title.trim() || node.title,
    role: isReviewer ? 'reviewer' : role,
    provider: provider || 'dsh',
    model: model || null,
    reasoningEffort: reasoningEffort || null,
    isolation: isReviewer ? 'shared' : isolation,
    permissionPreset: permissionPreset || null,
    ...(isReviewer ? { reviewCriteria: prompt.trim(), prompt: prompt.trim() } : { prompt: prompt.trim() }),
    contextMode,
    ...(!isReviewer ? { startMode } : {}),
  })

  const handleSave = async () => {
    setBusy(true)
    setErr('')
    try {
      await onSave(node, patchPayload())
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleApprove = async () => {
    setBusy(true)
    setErr('')
    try {
      await onSave(node, patchPayload())
      await onApprove(node)
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', {
    className: 'dshwg-inspector',
    style: Number.isFinite(panelWidth) ? { width: `${panelWidth}px`, padding: '12px', gap: '10px', overflow: 'auto' } : { padding: '12px', gap: '10px', overflow: 'auto' },
  },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' } },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
        h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, isReviewer ? '待审批审查节点' : '待审批执行节点'),
        h('h4', { style: { margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, node.title),
      ),
      h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
    ),
    node.playbookPath ? h('div', { style: { display: 'flex', gap: '6px' } },
      h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': viewTab === 'config' ? 'true' : 'false', onClick: () => setViewTab('config') }, '节点配置'),
      h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': viewTab === 'playbook' ? 'true' : 'false', onClick: () => setViewTab('playbook') }, '📄 执行手册'),
    ) : null,
    viewTab === 'playbook' && node.playbookPath
      ? h(WsgPlaybookEditorPane, { store, filePath: node.playbookPath, compact: true })
      : null,
    viewTab === 'config' ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    h('div', { style: { fontSize: '11.5px', opacity: 0.78, lineHeight: 1.45 } },
      node.reuseNodeId
        ? '这是一个复用返工草稿节点：批准后将直接唤醒原真实会话继续修改，不新建会话。'
        : '此草稿节点尚未创建真实会话、未消耗 Token。你可以先调整模型与任务指令，再点击「批准并启动」将其升级为真实会话卡片。',
    ),
    h('div', { className: 'dshwg-field' },
      h('label', null, '节点标题'),
      h('input', { className: 'dshwg-input', value: title, disabled: busy, onChange: (e) => setTitle(e.target.value) }),
    ),
    h(WsgAgentModelSelect, {
      catalog: agentCatalog,
      provider,
      model,
      reasoningEffort,
      layout: 'labeled',
      disabled: busy,
      onChange: (next) => {
        setProvider(next.provider)
        setModel(next.model)
        setReasoningEffort(next.reasoningEffort || '')
      },
    }),
    !isReviewer ? h('div', { style: { display: 'flex', gap: '8px' } },
      h('div', { className: 'dshwg-field', style: { flex: 1 } },
        h('label', null, '角色'),
        h('select', { className: 'dshwg-input', value: role, disabled: busy, onChange: (e) => setRole(e.target.value) },
          h('option', { value: 'implementer' }, '实现'),
          h('option', { value: 'researcher' }, '调研'),
          h('option', { value: 'tester' }, '测试'),
        ),
      ),
      h('div', { className: 'dshwg-field', style: { flex: 1 } },
        h('label', null, '目录隔离'),
        h('select', { className: 'dshwg-input', value: isolation, disabled: busy, onChange: (e) => setIsolation(e.target.value) },
          h('option', { value: 'shared' }, '共享目录'),
          h('option', { value: 'worktree' }, 'Worktree 隔离'),
        ),
      ),
    ) : null,
    h('div', { className: 'dshwg-field' },
      h('label', null, '权限预设'),
      h('select', { className: 'dshwg-input', value: permissionPreset, disabled: busy, onChange: (e) => setPermissionPreset(e.target.value) },
        WSG_PERMISSION_OPTIONS.map(([val, label]) => h('option', { key: val || 'auto', value: val }, label)),
      ),
    ),
    h('div', { style: { display: 'flex', gap: '8px' } },
      h('div', { className: 'dshwg-field', style: { flex: 1 } },
        h('label', null, '上下文传递方式'),
        h('select', { className: 'dshwg-input', value: contextMode, disabled: busy, onChange: (e) => setContextMode(e.target.value) },
          h('option', { value: 'brief' }, '虚线 · 简介'),
          h('option', { value: 'full' }, '实线 · 全文'),
        ),
      ),
      !isReviewer ? h('div', { className: 'dshwg-field', style: { flex: 1 } },
        h('label', null, '启动顺序'),
        h('select', { className: 'dshwg-input', value: startMode, disabled: busy, onChange: (e) => setStartMode(e.target.value) },
          h('option', { value: 'immediate' }, '立即并行执行'),
          h('option', { value: 'wait_deps' }, '等前置完成（串行）'),
        ),
      ) : null,
    ),
    h('div', { className: 'dshwg-field' },
      h('label', null, isReviewer ? '审查验收标准' : '任务指令'),
      h('textarea', {
        className: 'dshwg-textarea',
        style: { minHeight: '110px' },
        value: prompt,
        disabled: busy,
        onChange: (e) => setPrompt(e.target.value),
      }),
    ),
    ) : null,
    err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' } },
      h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: handleApprove }, busy ? '启动中…' : (isReviewer ? '批准并挂接审查' : '批准并立即执行')),
      h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: handleSave }, '保存修改'),
      h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'ghost', disabled: busy, onClick: () => onReject(node) }, '跳过移除'),
    ),
  )
}

export function WsgInspector({
  node,
  edge,
  store,
  initialTab = 'chat',
  nodesById,
  resolveTitle,
  previewText,
  getSessionsSvc,
  sessionsSvc,
  modelDirectories,
  refSessionId,
  SessionProvider,
  renderSlot,
  childSlotName,
  insideConversationContent = false,
  useProjection,
  t,
  onClose,
  onOpenSession,
  onOpenNativeAside,
  pinned = false,
  onTogglePin,
  panelWidth = null,
  onSendPrompt,
  onUpdateNodeMeta,
  onHideNode,
  onUpdatePlannedNode,
  onApprovePlannedNode,
  onRejectPlannedNode,
  onToggleEdgeMode,
  onUpdateEdge,
  onSyncEdge,
  onPreviewEdge,
  onDisconnectEdge,
}) {
  const [quickPrompt, setQuickPrompt] = useState('')
  const [sendError, setSendError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sessionTab, setSessionTab] = useState(() => (initialTab === 'playbook' && node?.playbookPath ? 'playbook' : 'chat'))
  useEffect(() => {
    setQuickPrompt('')
    setSendError('')
    setSessionTab(initialTab === 'playbook' && node?.playbookPath ? 'playbook' : 'chat')
  }, [node?.id, initialTab])
  const titleOf = (n, fallback) => (n ? (resolveTitle ? resolveTitle(n) : (n.alias || n.title || fallback)) : fallback)
  const renderEndpoint = (n, fallback) => {
    const isExt = n?.kind === 'external-session'
    const projBadge = isExt
      ? `跨项目 · ${n.sourceWorkspaceTitle || '其他项目'}`
      : '本项目'
    return h('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 } },
      h('span', { className: 'dshwg-pill', 'data-tone': isExt ? 'ext' : 'ok', style: { flexShrink: 0 } }, projBadge),
      h('span', {
        style: { fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
        title: titleOf(n, fallback),
      }, titleOf(n, fallback)),
    )
  }

  if (edge) {
    const fromNode = nodesById.get(edge.from)
    const toNode = nodesById.get(edge.to)
    return h('div', { className: 'dshwg-inspector' },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('h4', null, '连线详情'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
      ),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', padding: '7px 8px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22))', background: 'var(--dsw-alias-bg-base, #fff)' } },
        renderEndpoint(fromNode, edge.from),
        h('div', { style: { fontSize: '11px', opacity: 0.6, paddingLeft: '6px' } }, '↓ 传递上下文给'),
        renderEndpoint(toNode, edge.to),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', null, '上下文传递模式（点击连线也可切换）'),
        h('div', { style: { display: 'flex', gap: '6px' } },
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-active': edge.mode === 'brief' ? 'true' : 'false',
            onClick: () => onToggleEdgeMode(edge, 'brief'),
          }, '┄ 虚线 · 简介'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-active': edge.mode === 'full' ? 'true' : 'false',
            onClick: () => onToggleEdgeMode(edge, 'full'),
          }, '━ 实线 · 全文'),
        ),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', null, '连线语义'),
        h('select', {
          className: 'dshwg-select',
          style: { width: '100%', maxWidth: 'none' },
          value: edge.kind || 'context',
          onChange: (e) => onUpdateEdge(edge, { kind: e.target.value }),
        },
        h('option', { value: 'context' }, '普通引用（单向参考上下文）'),
        h('option', { value: 'delegate' }, '前向委派（上游完工后流转下游）'),
        h('option', { value: 'feedback' }, '闭环回流（允许指向主决策，受轮次熔断）'),
        ),
      ),
      h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
        h('input', {
          type: 'checkbox',
          checked: edge.trigger === 'auto_wake',
          onChange: (e) => onUpdateEdge(edge, { trigger: e.target.checked ? 'auto_wake' : 'manual' }),
        }),
        '上游提交交接后自动汇聚并唤醒目标',
      ),
      edge.kind === 'feedback' ? h('div', { className: 'dshwg-field' },
        h('label', null, `回流熔断上限（已回流 ${edge.loopCount || 0} / ${edge.maxLoops || 3} 次）`),
        h('input', {
          type: 'number',
          min: 1,
          max: 10,
          className: 'dshwg-input',
          value: edge.maxLoops || 3,
          onChange: (e) => onUpdateEdge(edge, { maxLoops: Math.max(1, Math.min(10, Number(e.target.value) || 3)) }),
        }),
      ) : null,
      h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
        h('input', {
          type: 'checkbox',
          checked: Boolean(edge.autoSync),
          onChange: (e) => onUpdateEdge(edge, { autoSync: e.target.checked }),
        }),
        '源会话每轮完成后自动静默同步',
      ),
      h('div', { style: { fontSize: '11px', opacity: 0.78 } },
        `状态：${edge.syncState === 'synced' ? `已同步（${(edge.lastSyncedMode || edge.mode) === 'full' ? '实线全文' : '虚线简介'}）` : edge.syncState === 'stale' ? '待同步（模式或内容已更新）' : '未同步'} · 已注入 ${edge.lastInjectedBytes || 0} B`,
      ),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', onClick: () => onSyncEdge(edge, false) }, '仅静默同步上下文 (inject)'),
        h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onSyncEdge(edge, true) }, '同步并立即唤醒目标执行'),
        h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onPreviewEdge(edge) }, '预览实际注入文本'),
        edge.curveOffset ? h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onUpdateEdge(edge, { curveOffset: null }) }, '重置线条弧度（恢复自动布局）') : null,
        h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onDisconnectEdge(edge) }, '断开此连线'),
      ),
      previewText ? h('pre', { className: 'dshwg-pre' }, previewText) : null,
    )
  }

  if (!node) return null

  if (node.kind === 'planned-node') {
    return h(WsgPlannedNodeEditor, {
      key: `plan-edit-${node.id}`,
      node,
      store,
      initialTab,
      modelDirectories,
      refSessionId,
      panelWidth,
      onClose,
      onSave: onUpdatePlannedNode,
      onApprove: onApprovePlannedNode,
      onReject: onRejectPlannedNode,
    })
  }

  const send = async () => {
    const text = quickPrompt.trim()
    if (!text || !node.sessionId) return
    setBusy(true)
    setSendError('')
    try {
      await onSendPrompt(node.sessionId, text)
      setQuickPrompt('')
    } catch (e) {
      setSendError(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const isExt = node.kind === 'external-session'
  const roleKey = node.role || 'general'
  const activeSessionsSvc = (typeof getSessionsSvc === 'function' ? getSessionsSvc() : null) || sessionsSvc
  const canEmbedHostChat = Boolean(node.sessionId && activeSessionsSvc?.retain && SessionProvider && renderSlot && childSlotName)

  const fallbackComposer = (reason) => h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '12px', gap: '10px', minHeight: 0 } },
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
      h('div', { style: { fontSize: '12px', opacity: 0.78, lineHeight: 1.5 } },
        reason || '可点击上方「全屏」打开真实对话，或直接在下方快捷发送消息。',
      ),
    ),
    h('div', { className: 'dshwg-field' },
      h('textarea', {
        className: 'dshwg-textarea',
        value: quickPrompt,
        onChange: (e) => setQuickPrompt(e.target.value),
        placeholder: '直接发送消息给该真实会话…',
      }),
      sendError ? h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' } }, sendError) : null,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy || !quickPrompt.trim(), onClick: send },
          busy ? '发送中…' : '发送消息',
        ),
      ),
    ),
  )

  return h('div', {
    className: 'dshwg-inspector',
    'data-mode': 'session',
    style: Number.isFinite(panelWidth) ? { width: `${panelWidth}px` } : undefined,
  },
    // Compact two-row header: Row 1 gives the title room + window actions; Row 2 holds metadata & role/policy selectors.
    h('div', { className: 'dshwg-inspector-head' },
      h('div', { className: 'dshwg-inspector-head-row' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 } },
          h('span', { className: 'dshwg-dot', 'data-status': node.status || 'idle' }),
          h('h4', { style: { margin: 0, fontSize: '13px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: titleOf(node, node.id) }, titleOf(node, node.id)),
        ),
        h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 } },
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-active': pinned ? 'true' : 'false',
            title: pinned ? '已固定：点击画布空白处不收起右侧面板（点击取消）' : '固定右侧面板，点击画布空白处时不收起',
            onClick: () => onTogglePin?.(),
          },
          h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: pinned ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
            h('path', { d: 'M9.8 2.2l4 4-1.4 1.4-1.1-.4-2.8 2.8.4 2.1-1.3 1.3-2.4-2.4L2.5 13.7l-.2-.2L5.4 10.8 3 8.4l1.3-1.3 2.1.4 2.8-2.8-.4-1.1z' }),
          ),
          h('span', null, pinned ? '已固定' : '固定'),
          ),
          node.sessionId ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-variant': 'primary',
            onClick: () => onOpenSession(node.sessionId),
          }, '全屏') : null,
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-size': 'xs',
            'data-variant': 'ghost',
            title: '从画布隐藏（不会删除真实会话）',
            onClick: () => onHideNode(node),
          }, '隐藏'),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', onClick: onClose }, '关闭'),
        ),
      ),
      h('div', { className: 'dshwg-inspector-meta-row' },
        h('span', { className: 'dshwg-pill', 'data-tone': isExt ? 'ext' : 'ok', style: { flexShrink: 0 } }, isExt ? `跨项目 · ${node.sourceWorkspaceTitle || '其他项目'}` : '本项目'),
        h(WsgRoleDropdown, {
          value: roleKey,
          onChange: (nextRole) => onUpdateNodeMeta(node, { role: nextRole }),
        }),
        (roleKey === 'decision' || roleKey === 'reviewer') ? h('select', {
          className: 'dshwg-select',
          style: { height: '24px', fontSize: '11px', padding: '0 22px 0 7px', width: 'auto', minWidth: '96px', maxWidth: '132px', flexShrink: 0 },
          title: '多上游节点汇聚策略：控制收到几条上游交接后再唤醒本会话',
          value: node.joinPolicy || 'on_all_upstream',
          onChange: (e) => onUpdateNodeMeta(node, { joinPolicy: e.target.value }),
        },
        h('option', { value: 'on_all_upstream' }, '等全部上游'),
        h('option', { value: 'on_any' }, '任一完成即醒'),
        h('option', { value: 'manual' }, '仅手动触发'),
        ) : null,
        node.playbookPath ? h('div', { style: { display: 'inline-flex', gap: '3px', marginLeft: 'auto', flexShrink: 0 } },
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': sessionTab === 'chat' ? 'true' : 'false', onClick: () => setSessionTab('chat') }, '实时对话'),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': sessionTab === 'playbook' ? 'true' : 'false', onClick: () => setSessionTab('playbook') }, '📄 手册'),
        ) : null,
      ),
    ),
    // Center: either Markdown playbook editor or 100% native host real-time conversation
    sessionTab === 'playbook' && node.playbookPath
      ? h('div', { className: 'dshwg-inspector-chat', style: { display: 'flex', flexDirection: 'column', minHeight: 0 } },
        h(WsgPlaybookEditorPane, { store, filePath: node.playbookPath }))
      : h('div', { className: 'dshwg-inspector-chat' },
        canEmbedHostChat
          ? h(WsgEmbeddedHostChat, {
            key: `chat-${node.sessionId}`,
            sessionId: node.sessionId,
            getSessionsSvc,
            sessionsSvc: activeSessionsSvc,
            SessionProvider,
            renderSlot,
            childSlotName,
            onFallback: fallbackComposer,
          })
          : fallbackComposer('当前宿主未提供嵌入式会话槽位，可点击上方「全屏」打开真实对话。'),
      ),
    // Only show bottom dock bar when falling back without native host composer.
    !canEmbedHostChat && node.sessionId && modelDirectories
      ? h('div', { className: 'dshwg-inspector-foot' },
        h(WsgEmbeddedModelSelector, {
          key: `ms-${node.sessionId}`,
          sessionId: node.sessionId,
          modelDirectories,
          useProjection,
          t,
          fallbackProvider: node.provider,
          fallbackModel: node.model,
        }),
      )
      : null,
  )
}

function WsgQuickGuideModal({ onClose }) {
  return h('div', { className: 'dshwg-modal-mask', onClick: onClose },
    h('div', { className: 'dshwg-modal', style: { width: '620px' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '编排画布快速上手'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
      ),
      h('div', { className: 'dshwg-guide-grid' },
        h('div', { className: 'dshwg-guide-card' },
          h('b', null, '1. 四向圆点：点一下加卡，拖一下连线'),
          h('div', null, '卡片上下左右 4 个圆点不分进出口。鼠标指到任意圆点变「+」后：'),
          h('div', null, '• 轻点：在对应方向直接新建并连线一张真实会话卡片'),
          h('div', null, '• 按住拖拽：拉出连线接到任意其他卡片（系统自动选最优绕行路径）'),
        ),
        h('div', { className: 'dshwg-guide-card' },
          h('b', null, '2. 连线颜色与电流方向'),
          h('div', null, '连线上的箭头与流动电流表示数据流向（源 → 目标）：'),
          h('div', null, '• 灰色虚线（┄ 简介）：传递摘要，省 token，点胶囊可切全文'),
          h('div', null, '• 蓝色实线（━ 全文）：传递完整对话，可供下游深度审查'),
          h('div', null, '• 橙色弧线（↺ 回流）：闭环回流主决策，全部执行完自动汇聚唤醒'),
        ),
        h('div', { className: 'dshwg-guide-card' },
          h('b', null, '3. 三种编排模式怎么选'),
          h('div', null, '• 手动：自己点圆点建好节点与模型，点「启动闭环」自动补全橙色回流线，主决策直接派发既有节点'),
          h('div', null, '• 审批建点（推荐）：主决策自动拆解草稿卡片，逐个审核/改模型后批准启动'),
          h('div', null, '• 全自动：主决策自动拆解、自动建真实会话并执行→审查→回流（受轮次上限保护）'),
        ),
        h('div', { className: 'dshwg-guide-card' },
          h('b', null, '4. 画布操控与常用技巧'),
          h('div', null, '• 鼠标滚轮：以指针为中心缩放画布（不再误滚）'),
          h('div', null, '• 左键空白处 / 鼠标中键任意位置：按住拖动画布'),
          h('div', null, '• 卡片内直接点角色或模型徽章可就地切换；单点卡片右侧展开原生对话'),
          h('div', null, '• 左下角「适应画布」一键居中，顶栏「立即汇总回流审查」可随时手动触发审查'),
        ),
      ),
      h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', onClick: onClose }, '知道了'),
      ),
    ),
  )
}

function WsgRemoveNodeModal({
  node,
  title,
  supportsNativeArchive = true,
  supportsNativeDelete = false,
  busy = false,
  onArchive,
  onDelete,
  onHideOnly,
  onClose,
}) {
  return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
    h('div', { className: 'dshwg-modal', style: { width: '440px' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '处理已有记录的会话'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
      ),
      h('div', { style: { fontSize: '12.5px', lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary, #475569)' } },
        h('div', null, '「', h('b', { style: { color: 'var(--dsw-alias-label-primary, inherit)' } }, title || node?.title || '未命名会话'), '」已有历史对话记录，请选择处理方式：'),
        !supportsNativeDelete
          ? h('div', { style: { marginTop: '8px', fontSize: '11.5px', opacity: 0.85, padding: '7px 10px', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06))' } },
            '说明：当前版本 DSH 宿主原生仅开放「归档会话」接口，暂未提供单会话物理删除 API；归档后会从左侧列表与画布同步隐藏，并可在 DSH「已归档」中随时恢复。')
          : null,
      ),
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' } },
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onHideOnly }, '仅从画布移除'),
        supportsNativeDelete ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-variant': 'danger',
          disabled: busy,
          onClick: onDelete,
        }, busy ? '处理中…' : '彻底删除') : null,
        supportsNativeArchive ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-variant': 'primary',
          disabled: busy,
          onClick: onArchive,
        }, busy ? '归档中…' : '归档此会话') : null,
      ),
    ),
  )
}

function wsgFmtDuration(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000))
  if (s < 60) return `${s}秒`
  const m = Math.floor(s / 60)
  const rem = s % 60
  if (m < 60) return rem > 0 ? `${m}分${rem}秒` : `${m}分`
  const hr = Math.floor(m / 60)
  const rm = m % 60
  return rm > 0 ? `${hr}小时${rm}分` : `${hr}小时`
}

function wsgFmtTokens(n) {
  const v = Number(n) || 0
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

export function WsgRebuildNodeModal({
  node,
  title,
  agentCatalog,
  busy = false,
  onConfirm,
  onClose,
}) {
  const [provider, setProvider] = useState(node?.route?.providerId || node?.provider || 'dsh')
  const [model, setModel] = useState(node?.route?.model || node?.model || '')
  const [reasoningEffort, setReasoningEffort] = useState(node?.route?.reasoningEffort || '')
  const [prompt, setPrompt] = useState('')
  const [startNow, setStartNow] = useState(false)
  const [archiveOld, setArchiveOld] = useState(true)
  const [err, setErr] = useState('')

  const handleSubmit = async () => {
    setErr('')
    try {
      await onConfirm({
        nodeId: node.id,
        provider: provider || 'dsh',
        model: model || null,
        reasoningEffort: reasoningEffort || null,
        prompt: prompt.trim(),
        startNow,
        archiveOld,
      })
    } catch (e) {
      setErr(String(e?.message ?? e))
    }
  }

  return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
    h('div', { className: 'dshwg-modal', style: { width: '500px' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '原地重建节点会话'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
      ),
      h('div', { style: { fontSize: '12px', lineHeight: 1.55, color: 'var(--dsw-alias-label-secondary, #475569)' } },
        '将为「', h('b', { style: { color: 'var(--dsw-alias-label-primary, inherit)' } }, title || node?.title || node?.id),
        '」创建一个全新干净的会话，完整保留原卡片位置、角色、任务编号、手册路径与全部上下游连线（适用于会话损坏或换模型重跑）。',
      ),
      h(WsgAgentModelSelect, {
        catalog: agentCatalog,
        provider,
        model,
        reasoningEffort,
        layout: 'labeled',
        disabled: busy,
        onChange: (next) => {
          setProvider(next.provider)
          setModel(next.model)
          setReasoningEffort(next.reasoningEffort || '')
        },
      }),
      h('div', { className: 'dshwg-field' },
        h('label', null, '重启指令（可选；留空则复用原任务手册/指令）'),
        h('textarea', {
          className: 'dshwg-textarea',
          style: { minHeight: '76px' },
          placeholder: '例如：请根据原手册从头实现，重点注意……',
          value: prompt,
          disabled: busy,
          onChange: (e) => { setPrompt(e.target.value); if (e.target.value.trim()) setStartNow(true) },
        }),
      ),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' } },
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
          h('input', { type: 'checkbox', checked: startNow, disabled: busy, onChange: (e) => setStartNow(e.target.checked) }),
          '重建后立即发送任务指令启动执行（不勾选则仅建好空会话等待唤醒）',
        ),
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
          h('input', { type: 'checkbox', checked: archiveOld, disabled: busy, onChange: (e) => setArchiveOld(e.target.checked) }),
          '同时归档原旧会话（可在 DSH「已归档」中找回）',
        ),
      ),
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: handleSubmit }, busy ? '重建中…' : '确认重建'),
      ),
    ),
  )
}

export function WsgTemplatesModal({
  store,
  activeRun,
  nodeCount = 0,
  onApplied,
  onClose,
}) {
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tplName, setTplName] = useState('')
  const [tplDesc, setTplDesc] = useState('')
  const [onlyActiveGroup, setOnlyActiveGroup] = useState(Boolean(activeRun?.groupId))
  const [applyGoal, setApplyGoal] = useState('')
  const [applyStartLoop, setApplyStartLoop] = useState(true)

  const loadList = async () => {
    setLoading(true)
    setErr('')
    try {
      const res = await store?.listTemplates?.()
      setTemplates(Array.isArray(res?.templates) ? res.templates : [])
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadList() }, [])

  const handleSaveCurrent = async () => {
    const clean = tplName.trim()
    if (!clean) { setErr('请先填写模板名称'); return }
    setBusy(true); setErr('')
    try {
      const res = await store.templateAction({
        action: 'save-from-canvas',
        name: clean,
        description: tplDesc.trim(),
        runId: activeRun?.id || null,
        onlyActiveGroup,
      })
      setTemplates(Array.isArray(res?.templates) ? res.templates : [])
      setTplName('')
      setTplDesc('')
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleApply = async (tpl) => {
    setBusy(true); setErr('')
    try {
      const res = await store.templateAction({
        action: 'apply',
        templateId: tpl.id,
        goal: applyGoal.trim(),
        startClosedLoop: applyStartLoop,
      })
      onApplied?.(tpl, res?.result)
      onClose?.()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (tpl) => {
    setBusy(true); setErr('')
    try {
      const res = await store.templateAction({ action: 'delete', templateId: tpl.id })
      setTemplates(Array.isArray(res?.templates) ? res.templates : [])
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
    h('div', { className: 'dshwg-modal', style: { width: '580px', maxHeight: '84vh' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '编排拓扑模板'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
      ),
      h('div', { className: 'dshwg-tpl-section' },
        h('div', { style: { fontWeight: 600, fontSize: '12.5px', marginBottom: '6px' } }, '保存当前画布拓扑为模板'),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          h('input', {
            className: 'dshwg-input',
            style: { flex: 1, minWidth: '170px' },
            placeholder: '模板名称（如：全栈开发+独立审查 6 节点）',
            value: tplName,
            disabled: busy || nodeCount === 0,
            onChange: (e) => setTplName(e.target.value),
          }),
          h('input', {
            className: 'dshwg-input',
            style: { flex: 1, minWidth: '150px' },
            placeholder: '简短说明（可选）',
            value: tplDesc,
            disabled: busy || nodeCount === 0,
            onChange: (e) => setTplDesc(e.target.value),
          }),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-variant': 'primary',
            disabled: busy || nodeCount === 0,
            onClick: handleSaveCurrent,
          }, busy ? '保存中…' : '存为模板'),
        ),
        activeRun?.groupId ? h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '11.5px', cursor: 'pointer', opacity: 0.85 } },
          h('input', { type: 'checkbox', checked: onlyActiveGroup, disabled: busy, onChange: (e) => setOnlyActiveGroup(e.target.checked) }),
          '仅保存当前闭环组内的节点与连线（取消则保存整个画布）',
        ) : null,
      ),
      h('div', { className: 'dshwg-tpl-section' },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' } },
          h('span', { style: { fontWeight: 600, fontSize: '12.5px' } }, `已保存模板（${templates.length}）`),
          h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', cursor: 'pointer' } },
            h('input', { type: 'checkbox', checked: applyStartLoop, disabled: busy, onChange: (e) => setApplyStartLoop(e.target.checked) }),
            '应用后自动开启闭环',
          ),
        ),
        h('input', {
          className: 'dshwg-input',
          style: { width: '100%', marginBottom: '8px' },
          placeholder: '应用模板时发送给主决策的任务目标（可选；留空则仅建好拓扑骨架）',
          value: applyGoal,
          disabled: busy,
          onChange: (e) => setApplyGoal(e.target.value),
        }),
        loading
          ? h('div', { style: { fontSize: '12px', opacity: 0.7, padding: '12px 0' } }, '正在读取模板…')
          : templates.length === 0
            ? h('div', { style: { fontSize: '12px', opacity: 0.65, padding: '14px 0', textAlign: 'center' } }, '暂无已保存模板。在上方输入名称即可把当前画布的角色分工与连线存为可复用模板。')
            : h('div', { className: 'dshwg-tpl-list' },
              templates.map((tpl) => h('div', { key: tpl.id, className: 'dshwg-tpl-card' },
                h('div', { style: { flex: 1, minWidth: 0 } },
                  h('div', { style: { fontWeight: 600, fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                    h('span', null, tpl.name),
                    h('span', { className: 'dshwg-pill' }, `${tpl.nodes?.length || 0} 节点 · ${tpl.edges?.length || 0} 连线`),
                    h('span', { className: 'dshwg-pill' }, `上限 ${tpl.maxRounds === 0 ? '∞' : `${tpl.maxRounds}轮`}`),
                  ),
                  tpl.description ? h('div', { style: { fontSize: '11.5px', opacity: 0.78, marginTop: '3px' } }, tpl.description) : null,
                  h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' } },
                    (tpl.nodes || []).slice(0, 8).map((n) => h('span', { key: n.key, className: 'dshwg-pill', style: { fontSize: '10.5px' } }, `${n.title}${n.model ? ` (${n.model})` : ''}`)),
                  ),
                ),
                h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 } },
                  h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'primary', disabled: busy, onClick: () => handleApply(tpl) }, '一键应用'),
                  h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: () => handleDelete(tpl) }, '删除'),
                ),
              )),
            ),
      ),
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
    ),
  )
}

export function WsgReviewAndTelemetryModal({
  initialTab = 'review',
  store,
  activeRun,
  onJumpToNode,
  onIgnoreAndFinish,
  onResumeWithOptions,
  onClose,
}) {
  const [tab, setTab] = useState(initialTab === 'telemetry' ? 'telemetry' : 'review')
  const [telemetry, setTelemetry] = useState(null)
  const [telLoading, setTelLoading] = useState(false)
  const [telErr, setTelErr] = useState('')
  const [extraNote, setExtraNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const loadTelemetry = async (force = false) => {
    if (!store?.fetchTelemetry) return
    setTelLoading(true); setTelErr('')
    try {
      const res = await store.fetchTelemetry({ runId: activeRun?.id || null, force })
      setTelemetry(res?.telemetry || null)
    } catch (e) {
      setTelErr(String(e?.message ?? e))
    } finally {
      setTelLoading(false)
    }
  }

  useEffect(() => {
    if (tab === 'telemetry' && !telemetry && !telLoading) {
      void loadTelemetry(false)
    }
  }, [tab])

  const review = activeRun?.reviewSummary || null
  const issues = Array.isArray(review?.issues) ? review.issues : []
  const maxNodeTokens = telemetry?.nodes?.length
    ? Math.max(1, ...telemetry.nodes.map((n) => Number(n.totalTokens) || 0))
    : 1

  const handleFinish = async () => {
    setBusy(true); setErr('')
    try {
      const summary = review?.blockerCount > 0
        ? `用户手动忽略 ${review.blockerCount} 项阻断与 ${review.warnCount} 项警告并提前结案`
        : `用户确认通过（忽略 ${review?.warnCount || 0} 项次要警告）并直接结案`
      await onIgnoreAndFinish({ runId: activeRun.id, summary })
      onClose?.()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleResume = async (maxRounds = null) => {
    setBusy(true); setErr('')
    try {
      await onResumeWithOptions({ runId: activeRun.id, maxRounds, extraNote: extraNote.trim() })
      onClose?.()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
    h('div', { className: 'dshwg-modal', style: { width: '620px', maxHeight: '84vh' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          h('h3', null, '闭环审查看板与成本统计'),
          h('div', { className: 'dshwg-seg' },
            h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'review' ? 'true' : 'false', onClick: () => setTab('review') },
              `审查清单${issues.length > 0 ? ` (${issues.length})` : ''}`,
            ),
            h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'telemetry' ? 'true' : 'false', onClick: () => setTab('telemetry') },
              '耗时与 Token',
            ),
          ),
        ),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
      ),
      tab === 'review' ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', minHeight: 0 } },
        review ? h('div', { className: 'dshwg-review-head' },
          h('span', { className: 'dshwg-pill', 'data-tone': review.verdict === 'approve' ? 'ok' : 'warn' },
            review.verdict === 'approve' ? '✓ 审查通过 (approve)' : (review.verdict === 'request_changes' ? '⚠ 要求返工 (request_changes)' : '审查中'),
          ),
          review.blockerCount > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'err' }, `${review.blockerCount} 项阻断`) : null,
          review.warnCount > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, `${review.warnCount} 项警告`) : null,
          review.infoCount > 0 ? h('span', { className: 'dshwg-pill' }, `${review.infoCount} 项提示`) : null,
        ) : null,
        review?.summary ? h('div', { className: 'dshwg-review-summary' }, review.summary) : null,
        issues.length === 0
          ? h('div', { style: { fontSize: '12.5px', opacity: 0.72, padding: '14px 4px', textAlign: 'center' } },
            review ? '本轮审查未列出待修改问题。' : '当前闭环尚无审查节点提交结构化验收报告。',
          )
          : h('div', { className: 'dshwg-issue-list' },
            issues.map((it) => h('div', { key: `${it.index}-${it.reviewerNodeId}`, className: 'dshwg-issue-card', 'data-sev': it.severity },
              h('div', { className: 'dshwg-issue-meta' },
                h('span', { className: 'dshwg-pill', 'data-tone': it.severity === 'blocker' ? 'err' : (it.severity === 'warn' ? 'warn' : undefined) },
                  it.severity === 'blocker' ? '阻断 blocker' : (it.severity === 'warn' ? '警告 warn' : '提示 info'),
                ),
                it.targetTitle ? h('span', { style: { fontSize: '11.5px', fontWeight: 600 } }, `负责节点：${it.targetTitle}`) : null,
                it.targetNodeId ? h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-variant': 'ghost',
                  style: { marginLeft: 'auto' },
                  onClick: () => { onJumpToNode?.(it.targetNodeId); onClose?.() },
                }, '定位节点 →') : null,
              ),
              h('div', { className: 'dshwg-issue-detail' }, it.detail),
            )),
          ),
        activeRun && !['completed', 'stopped'].includes(activeRun.status) ? h('div', { className: 'dshwg-tpl-section' },
          activeRun.status === 'paused' ? h('div', { className: 'dshwg-field', style: { marginBottom: '8px' } },
            h('label', null, '恢复下一轮时给主决策的补充指令（可选）'),
            h('textarea', {
              className: 'dshwg-textarea',
              style: { minHeight: '58px' },
              placeholder: '例如：只修第 1 条 blocker，忽略文档措辞警告；修完直接结案。',
              value: extraNote,
              disabled: busy,
              onChange: (e) => setExtraNote(e.target.value),
            }),
          ) : null,
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' } },
            activeRun.status === 'paused' ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              disabled: busy,
              onClick: () => handleResume(null),
            }, busy ? '处理中…' : '继续 (+1 轮)') : null,
            activeRun.status === 'paused' ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              disabled: busy,
              onClick: () => handleResume(0),
            }, '改为不限轮次 (∞) 并继续') : null,
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-variant': (!review || review.blockerCount === 0) ? 'primary' : undefined,
              disabled: busy,
              onClick: handleFinish,
            }, review?.blockerCount > 0 ? '强制忽略并结案' : '忽略次要问题直接结案'),
          ),
        ) : null,
      ) : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', minHeight: 0 } },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
          h('span', { style: { fontSize: '12px', opacity: 0.78 } }, activeRun ? `闭环 ${activeRun.id} · 第 ${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds} 轮` : '当前项目所有可见节点'),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: telLoading, onClick: () => loadTelemetry(true) }, telLoading ? '统计中…' : '↻ 刷新统计'),
        ),
        telErr ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, telErr) : null,
        telLoading && !telemetry ? h('div', { style: { fontSize: '12px', opacity: 0.7, padding: '18px 0', textAlign: 'center' } }, '正在汇总各节点真实 Token 与耗时…') : null,
        telemetry ? h(React.Fragment, null,
          h('div', { className: 'dshwg-tel-summary' },
            h('div', { className: 'dshwg-tel-stat' },
              h('div', { className: 'dshwg-tel-label' }, '总耗时'),
              h('div', { className: 'dshwg-tel-val' }, wsgFmtDuration(telemetry.wallClockMs)),
            ),
            h('div', { className: 'dshwg-tel-stat' },
              h('div', { className: 'dshwg-tel-label' }, '累计 Token'),
              h('div', { className: 'dshwg-tel-val' }, wsgFmtTokens(telemetry.totals?.totalTokens)),
            ),
            h('div', { className: 'dshwg-tel-stat' },
              h('div', { className: 'dshwg-tel-label' }, '缓存命中率'),
              h('div', { className: 'dshwg-tel-val' }, telemetry.totals?.cacheHitRate !== null && telemetry.totals?.cacheHitRate !== undefined ? `${telemetry.totals.cacheHitRate}%` : '—'),
            ),
            h('div', { className: 'dshwg-tel-stat' },
              h('div', { className: 'dshwg-tel-label' }, '交互轮次'),
              h('div', { className: 'dshwg-tel-val' }, `${telemetry.totals?.turnCount || 0} 次`),
            ),
          ),
          h('div', { className: 'dshwg-tel-list' },
            (telemetry.nodes || []).map((row) => {
              const pct = Math.min(100, Math.round(((Number(row.totalTokens) || 0) / maxNodeTokens) * 100))
              return h('div', { key: row.nodeId, className: 'dshwg-tel-row', onClick: () => { onJumpToNode?.(row.nodeId); onClose?.() } },
                h('div', { className: 'dshwg-tel-row-head' },
                  h('span', { style: { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                    `${row.taskId ? `[${row.taskId}] ` : ''}${row.title}`,
                  ),
                  h('span', { style: { fontSize: '11px', opacity: 0.72, flexShrink: 0 } },
                    `${row.model || row.provider || 'dsh'} · ${wsgFmtDuration(row.durationMs)} · ${wsgFmtTokens(row.totalTokens)} tok${row.cacheHitRate !== null && row.cacheHitRate !== undefined ? ` · 缓存 ${row.cacheHitRate}%` : ''}`,
                  ),
                ),
                h('div', { className: 'dshwg-tel-bar-track' },
                  h('div', { className: 'dshwg-tel-bar-fill', style: { width: `${Math.max(2, pct)}%` } }),
                ),
              )
            }),
          ),
        ) : null,
      ),
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
    ),
  )
}

const WSG_LOG_MODULE_LABELS = {
  all: '全部模块',
  orchestrator: '画布编排',
  mcp: 'MCP 工具',
  agent: '智能体路由',
  host: '宿主监控',
  client: '前端异常',
  system: '系统',
}

function wsgFmtBytes(n) {
  const v = Number(n) || 0
  if (v >= 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(2)} MB`
  if (v >= 1024) return `${(v / 1024).toFixed(1)} KB`
  return `${v} B`
}

export function WsgLogsModal({ workspaceId = '', onClose }) {
  const [tab, setTab] = useState('ledger')
  const [level, setLevel] = useState('all')
  const [mod, setMod] = useState('all')
  const [query, setQuery] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [expandedId, setExpandedId] = useState(null)
  const [notice, setNotice] = useState('')
  const [err, setErr] = useState('')

  const loadLogs = async (opts = {}) => {
    setLoading(true); setErr('')
    try {
      const qs = new URLSearchParams({
        limit: '200',
        level: opts.level ?? level,
        module: opts.mod ?? mod,
        q: opts.query ?? query,
      })
      if (workspaceId) qs.set('workspaceId', workspaceId)
      const res = await fetch(`/api/demiurge/logs?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
      setData(json)
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadLogs() }, [level, mod])

  const handleCopyDiag = async () => {
    setBusy(true); setErr(''); setNotice('')
    try {
      const res = await fetch('/api/demiurge/logs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'export', workspaceId }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(json.report || '')
        setNotice('✓ 已复制脱敏诊断报告到剪贴板')
      } else {
        setNotice('已生成诊断报告（当前环境不支持自动写剪贴板）')
      }
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleOpenDir = async () => {
    setBusy(true); setErr(''); setNotice('')
    try {
      const res = await fetch('/api/demiurge/logs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'open-dir' }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
      setNotice(`已打开目录：${json.dir || ''}`)
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleClear = async () => {
    setBusy(true); setErr(''); setNotice('')
    try {
      const res = await fetch('/api/demiurge/logs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'clear' }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
      setData((prev) => ({ ...(prev || {}), ...json }))
      setNotice('已清空历史日志')
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const counts = data?.counts || { total: 0, error: 0, warn: 0, info: 0 }
  const entries = Array.isArray(data?.entries) ? data.entries : []
  const timeline = Array.isArray(data?.timeline) ? [...data.timeline].reverse() : []

  return h('div', { className: 'dshwg-modal-mask', onClick: onClose },
    h('div', { className: 'dshwg-modal', style: { width: '760px', maxHeight: '86vh' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
          h('h3', null, '运行日志与诊断'),
          h('div', { className: 'dshwg-seg' },
            h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'ledger' ? 'true' : 'false', onClick: () => setTab('ledger') },
              `插件日志 (${counts.total})`,
            ),
            h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'timeline' ? 'true' : 'false', onClick: () => setTab('timeline') },
              `闭环时间线 (${timeline.length})`,
            ),
          ),
          data?.filePath ? h('span', { style: { fontSize: '11px', opacity: 0.65 } }, wsgFmtBytes(data.fileSizeBytes)) : null,
        ),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
      ),
      h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
        tab === 'ledger' ? h(React.Fragment, null,
          h('div', { className: 'dshwg-seg' },
            [['all', `全部 ${counts.total}`], ['error', `错误 ${counts.error}`], ['warn', `警告 ${counts.warn}`], ['info', `信息 ${counts.info}`]].map(([k, lbl]) => h('button', {
              key: k,
              type: 'button',
              className: 'dshwg-seg-btn',
              'data-active': level === k ? 'true' : 'false',
              onClick: () => setLevel(k),
            }, lbl)),
          ),
          h('select', { className: 'dshwg-select', style: { width: 'auto', minWidth: '96px', height: '26px', fontSize: '11.5px' }, value: mod, onChange: (e) => setMod(e.target.value) },
            Object.entries(WSG_LOG_MODULE_LABELS).map(([k, lbl]) => h('option', { key: k, value: k }, lbl)),
          ),
          h('input', {
            className: 'dshwg-input',
            style: { flex: 1, minWidth: '140px', height: '26px', fontSize: '11.5px' },
            placeholder: '搜索关键词后回车…',
            value: query,
            onChange: (e) => setQuery(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') void loadLogs({ query: e.currentTarget.value }) },
          }),
        ) : h('span', { style: { fontSize: '12px', opacity: 0.72, flex: 1 } }, '当前项目活跃闭环的最近流转事件（按时间倒序）'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: loading || busy, onClick: () => loadLogs() }, loading ? '刷新中…' : '↻ 刷新'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'primary', disabled: busy, onClick: handleCopyDiag }, '复制脱敏诊断'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: handleOpenDir }, '打开目录'),
        tab === 'ledger' ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: handleClear }, '清空') : null,
      ),
      notice ? h('div', { style: { fontSize: '12px', color: '#15803d' } }, notice) : null,
      err ? h('div', { style: { fontSize: '12px', color: '#dc2626' } }, err) : null,
      tab === 'ledger'
        ? h('div', { className: 'dshwg-log-list' },
          entries.length === 0
            ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '24px 0' } }, loading ? '正在读取日志…' : '暂无符合条件的日志记录')
            : entries.map((item) => {
              const isOpen = expandedId === item.id
              const tStr = item.at ? item.at.replace('T', ' ').slice(5, 19) : '-'
              return h('div', { key: item.id, className: 'dshwg-log-row', 'data-level': item.level, onClick: () => setExpandedId(isOpen ? null : item.id) },
                h('div', { className: 'dshwg-log-row-main' },
                  h('span', { className: 'dshwg-log-time' }, tStr),
                  h('span', { className: 'dshwg-pill', 'data-tone': item.level === 'error' ? 'err' : (item.level === 'warn' ? 'warn' : undefined) }, item.level.toUpperCase()),
                  h('span', { className: 'dshwg-pill' }, WSG_LOG_MODULE_LABELS[item.module] || item.module),
                  h('span', { className: 'dshwg-log-kind' }, item.kind),
                  h('span', { className: 'dshwg-log-summary', title: item.summary }, item.summary),
                ),
                isOpen ? h('pre', { className: 'dshwg-log-json', onClick: (e) => e.stopPropagation() }, JSON.stringify(item.raw, null, 2)) : null,
              )
            }),
        )
        : h('div', { className: 'dshwg-log-list' },
          timeline.length === 0
            ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '24px 0' } }, '当前项目暂无活跃闭环时间线记录')
            : timeline.map((ev, idx) => h('div', { key: `${ev.at || idx}-${idx}`, className: 'dshwg-log-row', 'data-level': String(ev.event || '').includes('blocked') || String(ev.event || '').includes('breaker') ? 'warn' : 'info' },
              h('div', { className: 'dshwg-log-row-main' },
                h('span', { className: 'dshwg-log-time' }, ev.at ? new Date(ev.at).toLocaleTimeString() : '-'),
                h('span', { className: 'dshwg-pill' }, ev.event || 'event'),
                h('span', { className: 'dshwg-log-summary', title: ev.detail || '' }, ev.detail || ''),
              ),
            )),
        ),
    ),
  )
}

export function WsgContextScopeModal({ workspaceId = '', projectPath = '', projectTitle = '', onClose }) {
  const [subTab, setSubTab] = useState('skills')
  const [search, setSearch] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [err, setErr] = useState('')

  const fmtTok = (n) => {
    const v = Number(n) || 0
    return v >= 1000 ? `≈${(v / 1000).toFixed(1)}K tok` : `≈${v} tok`
  }

  const load = async () => {
    setLoading(true); setErr('')
    try {
      const qs = new URLSearchParams()
      if (projectPath) qs.set('projectPath', projectPath)
      if (workspaceId) qs.set('workspaceId', workspaceId)
      const res = await fetch(`/api/demiurge/context-scope?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
      setData(json)
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [workspaceId, projectPath])

  const resolvedPath = data?.selectedProject?.path || projectPath || ''
  const pPolicy = data?.selectedProject?.policy || null
  const skills = Array.isArray(data?.skills) ? data.skills : []
  const mcps = Array.isArray(data?.mcpServers) ? data.mcpServers : []
  const budget = data?.tokenBudget || { enabledTokens: 0, savedTokens: 0, enabledSkillCount: 0, totalSkillCount: 0, enabledMcpCount: 0, totalMcpCount: 0 }
  const q = search.trim().toLowerCase()
  const filteredSkills = skills.filter((s) => !q || `${s.name} ${s.sourceLabel} ${s.description}`.toLowerCase().includes(q))
  const filteredMcps = mcps.filter((m) => !q || `${m.name} ${m.originLabel} ${(m.toolNames || []).join(' ')}`.toLowerCase().includes(q))

  const postScope = async (payload, okMsg = '已热生效') => {
    setBusy(true); setErr(''); setNotice('')
    try {
      const res = await fetch('/api/demiurge/context-scope', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ workspaceId, projectPath: resolvedPath, title: projectTitle || data?.selectedProject?.title || '', ...payload }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
      setData(json)
      setNotice(okMsg)
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (kind, mode) => {
    if (kind === 'skills') {
      const prev = pPolicy?.skills || { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] }
      let enabledSkillKeys = [...(prev.enabledSkillKeys || [])]
      if (mode === 'allowlist' && enabledSkillKeys.length === 0) {
        const local = skills.filter((s) => s.scope === 'project' && s.enabled).map((s) => s.key)
        enabledSkillKeys = local.length > 0 ? local : skills.filter((s) => s.enabled).map((s) => s.key)
      }
      void postScope({ action: 'update-project', skills: { ...prev, mode, enabledSkillKeys } }, '已更新本项目技能加载模式')
    } else {
      const prev = pPolicy?.mcp || { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] }
      let enabledServerIds = [...(prev.enabledServerIds || [])]
      if (mode === 'allowlist' && enabledServerIds.length === 0) {
        enabledServerIds = mcps.filter((m) => m.enabled).map((m) => m.id)
      }
      void postScope({ action: 'update-project', mcp: { ...prev, mode, enabledServerIds } }, '已更新本项目 MCP 加载模式')
    }
  }

  const toggleSkill = (s) => {
    const next = !s.enabled
    const cur = pPolicy?.skills || { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] }
    const mode = cur.mode === 'inherit' ? 'denylist' : cur.mode
    const en = new Set(cur.enabledSkillKeys || [])
    const dis = new Set(cur.disabledSkillKeys || [])
    if (mode === 'allowlist') {
      if (next) en.add(s.key)
      else en.delete(s.key)
    } else if (next) {
      dis.delete(s.key)
      if (!s.globalEnabled) en.add(s.key)
    } else {
      en.delete(s.key)
      dis.add(s.key)
    }
    void postScope({ action: 'update-project', skills: { mode, enabledSkillKeys: [...en], disabledSkillKeys: [...dis] } }, `${next ? '已启用' : '已屏蔽'}技能「${s.name}」`)
  }

  const toggleMcp = (m) => {
    const next = !m.enabled
    const cur = pPolicy?.mcp || { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] }
    const mode = cur.mode === 'inherit' ? 'denylist' : cur.mode
    const en = new Set(cur.enabledServerIds || [])
    const dis = new Set(cur.disabledServerIds || [])
    if (mode === 'allowlist') {
      if (next) en.add(m.id)
      else en.delete(m.id)
    } else if (next) {
      dis.delete(m.id)
      if (!m.globalEnabled) en.add(m.id)
    } else {
      en.delete(m.id)
      dis.add(m.id)
    }
    void postScope({ action: 'update-project', mcp: { mode, enabledServerIds: [...en], disabledServerIds: [...dis] } }, `${next ? '已启用' : '已屏蔽'} MCP「${m.name}」`)
  }

  return h('div', { className: 'dshwg-modal-mask', onClick: onClose },
    h('div', { className: 'dshwg-modal', style: { width: '680px', maxHeight: '85vh' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
          h('h3', null, `本项目动态加载（${projectTitle || data?.selectedProject?.title || '当前项目'}）`),
          h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, `已省 ${fmtTok(budget.savedTokens)}/轮`),
        ),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
      ),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px' } },
        h('span', { className: 'dshwg-pill' }, `当前常驻 ${fmtTok(budget.enabledTokens)}`),
        h('div', { className: 'dshwg-seg' },
          h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': subTab === 'skills' ? 'true' : 'false', onClick: () => setSubTab('skills') }, `技能 (${budget.enabledSkillCount}/${budget.totalSkillCount})`),
          h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': subTab === 'mcp' ? 'true' : 'false', onClick: () => setSubTab('mcp') }, `MCP (${budget.enabledMcpCount}/${budget.totalMcpCount})`),
        ),
        h('input', {
          className: 'dshwg-input',
          style: { flex: 1, minWidth: '140px', height: '26px', fontSize: '11.5px' },
          placeholder: '搜索名称或简介…',
          value: search,
          onChange: (e) => setSearch(e.target.value),
        }),
        data?.selectedProject?.configured ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          disabled: busy,
          onClick: () => postScope({ action: 'reset-project' }, '已恢复跟随全局'),
        }, '恢复全局') : null,
      ),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11.5px' } },
        h('span', { style: { opacity: 0.72 } }, '加载模式：'),
        h('div', { className: 'dshwg-seg' },
          [['inherit', '跟随全局'], ['allowlist', '白名单精简'], ['denylist', '黑名单排除']].map(([mKey, mLabel]) => {
            const curMode = subTab === 'skills' ? (pPolicy?.skills?.mode || 'inherit') : (pPolicy?.mcp?.mode || 'inherit')
            return h('button', {
              key: mKey,
              type: 'button',
              className: 'dshwg-seg-btn',
              'data-active': curMode === mKey ? 'true' : 'false',
              disabled: busy,
              onClick: () => switchMode(subTab, mKey),
            }, mLabel)
          }),
        ),
        subTab === 'skills'
          ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: () => postScope({ action: 'update-project', skills: { mode: 'allowlist', enabledSkillKeys: [], disabledSkillKeys: [] } }, '已关闭本项目全部技能') }, '清空技能')
          : h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: () => postScope({ action: 'update-project', mcp: { mode: 'allowlist', enabledServerIds: [], disabledServerIds: [] } }, '已关闭本项目全部 MCP') }, '清空 MCP'),
      ),
      notice ? h('div', { style: { fontSize: '12px', color: '#15803d' } }, notice) : null,
      err ? h('div', { style: { fontSize: '12px', color: '#dc2626' } }, err) : null,
      h('div', { className: 'dshwg-log-list' },
        subTab === 'skills'
          ? (filteredSkills.length === 0
            ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '20px 0' } }, loading ? '正在扫描技能…' : '暂无技能')
            : filteredSkills.map((s) => h('label', { key: s.key, className: 'dshwg-log-row', style: { display: 'flex', alignItems: 'flex-start', gap: '8px', opacity: s.enabled ? 1 : 0.6 } },
              h('input', { type: 'checkbox', checked: Boolean(s.enabled), disabled: busy, onChange: () => toggleSkill(s), style: { marginTop: '2px' } }),
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  h('span', { style: { fontWeight: 600 } }, s.name),
                  h('span', { className: 'dshwg-pill' }, s.sourceLabel),
                  h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, fmtTok(s.catalogTokens)),
                ),
                s.description ? h('div', { style: { fontSize: '11px', opacity: 0.78, marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: s.description }, s.description) : null,
              ),
            )))
          : (filteredMcps.length === 0
            ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '20px 0' } }, loading ? '正在读取 MCP…' : '暂无已启用 MCP 服务器')
            : filteredMcps.map((m) => h('label', { key: m.id, className: 'dshwg-log-row', style: { display: 'flex', alignItems: 'flex-start', gap: '8px', opacity: m.enabled ? 1 : 0.6 } },
              h('input', { type: 'checkbox', checked: Boolean(m.enabled), disabled: busy, onChange: () => toggleMcp(m), style: { marginTop: '2px' } }),
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  h('span', { style: { fontWeight: 600 } }, m.name),
                  h('span', { className: 'dshwg-pill' }, m.originLabel),
                  h('span', { className: 'dshwg-pill' }, `${m.toolCount || 0} tools`),
                  m.approxTokens > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, fmtTok(m.approxTokens)) : null,
                ),
              ),
            ))),
      ),
    ),
  )
}
