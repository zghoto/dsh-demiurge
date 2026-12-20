// Modals and inspector panel for Workspace Graph v2.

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

export function WsgCreateSessionModal({ projects, currentWorkspaceId, nodes, defaultUpstreamId, defaultRole = 'general', defaultPos = null, routingPolicy, modelDirectories, refSessionId, onClose, onCreate }) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const initialSlot = routingPolicy
    ? (defaultRole === 'decision'
      ? routingPolicy.decision
      : defaultRole === 'reviewer'
        ? routingPolicy.reviewer
        : (['implementer', 'researcher', 'tester'].includes(defaultRole) ? routingPolicy.worker : null))
    : null
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(currentWorkspaceId || '')
  const [role, setRole] = useState(defaultRole || 'general')
  const [startClosedLoop, setStartClosedLoop] = useState(true)
  const [maxRounds, setMaxRounds] = useState(3)
  const [isolation, setIsolation] = useState('shared')
  const [fanOut, setFanOut] = useState(false)
  const [provider, setProvider] = useState(initialSlot?.provider || 'dsh')
  const [model, setModel] = useState(initialSlot?.model || '')
  const routeTouchedRef = useRef(false)
  const [fanOutRows, setFanOutRows] = useState(() => [
    { id: 1, provider: 'dsh', model: '' },
    { id: 2, provider: nativeProviderId || 'codex-native', model: '' },
  ])
  const fanOutSeqRef = useRef(3)
  const [upstreamId, setUpstreamId] = useState(defaultUpstreamId || '')
  const [upstreamMode, setUpstreamMode] = useState('brief')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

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
          return { provider: prov, model: mdl, isolation, label: labelForRoute(prov, mdl) }
        })
        : null
      await onCreate({
        targetWorkspaceId: targetWorkspaceId || currentWorkspaceId,
        title: title.trim(),
        prompt: prompt.trim(),
        provider: String(provider || 'dsh').trim() || 'dsh',
        model: String(model || '').trim() || null,
        role,
        startClosedLoop: role === 'decision' && !fanOut && startClosedLoop,
        maxRounds: Math.max(1, Math.min(6, Number(maxRounds) || 3)),
        isolation,
        fanOutRoutes,
        upstreamEdges: upstreamId ? [{ from: upstreamId, mode: upstreamMode }] : [],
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
    h('div', { className: 'dshwg-modal', onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, fanOut ? '多模型并行扇出（Fan-out）' : '新建并委派真实会话'),
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
      ),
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
                const slot = nextRole === 'decision'
                  ? routingPolicy.decision
                  : nextRole === 'reviewer'
                    ? routingPolicy.reviewer
                    : (['implementer', 'researcher', 'tester'].includes(nextRole) ? routingPolicy.worker : null)
                if (slot) {
                  setProvider(slot.provider || 'dsh')
                  setModel(slot.model || '')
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
          onChange: (e) => setMaxRounds(Number(e.target.value) || 3),
        },
        [1, 2, 3, 4, 5, 6].map((n) => h('option', { key: n, value: String(n) }, `${n} 轮`)),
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
          layout: 'labeled',
          disabled: busy,
          onChange: (next) => {
            routeTouchedRef.current = true
            setProvider(next.provider)
            setModel(next.model)
          },
        }),
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
        h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '取消'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit },
          busy ? '创建中…' : (fanOut ? '并发创建并运行' : '创建真实会话'),
        ),
      ),
    ),
  )
}

export function WsgRoutingPolicyModal({ policy, modelDirectories, refSessionId, onClose, onSave }) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const [decision, setDecision] = useState(() => ({
    provider: policy?.decision?.provider || 'dsh',
    model: policy?.decision?.model || '',
  }))
  const [worker, setWorker] = useState(() => ({
    provider: policy?.worker?.provider || 'dsh',
    model: policy?.worker?.model || '',
  }))
  const [reviewer, setReviewer] = useState(() => ({
    provider: policy?.reviewer?.provider || 'dsh',
    model: policy?.reviewer?.model || '',
  }))
  const [maxAutoNodes, setMaxAutoNodes] = useState(() => Number(policy?.maxAutoNodes) || 5)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      await onSave({
        decision: { provider: decision.provider || 'dsh', model: decision.model || null },
        worker: { provider: worker.provider || 'dsh', model: worker.model || null },
        reviewer: { provider: reviewer.provider || 'dsh', model: reviewer.model || null },
        maxAutoNodes: Math.max(1, Math.min(12, Math.round(Number(maxAutoNodes) || 5))),
      })
      onClose()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: () => { if (!busy) onClose() } },
    h('div', { className: 'dshwg-modal', style: { width: 'min(540px, 95%)' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, '角色默认路由策略（成本分层）'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
      ),
      h('div', { style: { fontSize: '12px', lineHeight: 1.5, opacity: 0.78 } },
        '配置后，主决策在「审批建点」或「全自动」模式提交规划时，若未单独指定模型，将自动按此分层套用（推荐：主决策/审查用强模型，执行节点用高性价比小模型）。',
      ),
      h('div', { className: 'dshwg-field' },
        h('label', { style: { fontWeight: 600 } }, '主决策节点默认（建议强模型）'),
        h(WsgAgentModelSelect, { catalog: agentCatalog, provider: decision.provider, model: decision.model, layout: 'compact', disabled: busy, onChange: setDecision }),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', { style: { fontWeight: 600 } }, '执行节点默认（实现/调研/测试，建议小模型）'),
        h(WsgAgentModelSelect, { catalog: agentCatalog, provider: worker.provider, model: worker.model, layout: 'compact', disabled: busy, onChange: setWorker }),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', { style: { fontWeight: 600 } }, '审查节点默认（建议强模型）'),
        h(WsgAgentModelSelect, { catalog: agentCatalog, provider: reviewer.provider, model: reviewer.model, layout: 'compact', disabled: busy, onChange: setReviewer }),
      ),
      h('div', { className: 'dshwg-field' },
        h('label', null, '全自动单次建点安全上限（超出则降级为画布草稿逐个审批）'),
        h('input', {
          type: 'number',
          min: 1,
          max: 12,
          className: 'dshwg-input',
          style: { width: '120px' },
          value: maxAutoNodes,
          disabled: busy,
          onChange: (e) => setMaxAutoNodes(Number(e.target.value) || 5),
        }),
      ),
      err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存策略'),
      ),
    ),
  )
}

function WsgPlannedNodeEditor({ node, modelDirectories, refSessionId, panelWidth, onClose, onSave, onApprove, onReject }) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const isReviewer = node.role === 'reviewer' || node.tempId === 'REV'
  const [title, setTitle] = useState(node.title || '')
  const [role, setRole] = useState(node.role || 'implementer')
  const [provider, setProvider] = useState(node.route?.providerId || node.provider || 'dsh')
  const [model, setModel] = useState(node.route?.model || node.model || '')
  const [isolation, setIsolation] = useState(node.isolation || 'shared')
  const [prompt, setPrompt] = useState(isReviewer ? (node.reviewCriteria || node.prompt || '') : (node.prompt || ''))
  const [contextMode, setContextMode] = useState(node.contextMode || (isReviewer ? 'full' : 'brief'))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    setTitle(node.title || '')
    setRole(node.role || 'implementer')
    setProvider(node.route?.providerId || node.provider || 'dsh')
    setModel(node.route?.model || node.model || '')
    setIsolation(node.isolation || 'shared')
    setPrompt(isReviewer ? (node.reviewCriteria || node.prompt || '') : (node.prompt || ''))
    setContextMode(node.contextMode || (isReviewer ? 'full' : 'brief'))
    setErr('')
  }, [node.id, node.updatedAt, isReviewer])

  const patchPayload = () => ({
    title: title.trim() || node.title,
    role: isReviewer ? 'reviewer' : role,
    provider: provider || 'dsh',
    model: model || null,
    isolation: isReviewer ? 'shared' : isolation,
    ...(isReviewer ? { reviewCriteria: prompt.trim(), prompt: prompt.trim() } : { prompt: prompt.trim() }),
    contextMode,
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
      layout: 'labeled',
      disabled: busy,
      onChange: (next) => { setProvider(next.provider); setModel(next.model) },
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
      h('label', null, '上下文传递方式'),
      h('select', { className: 'dshwg-input', value: contextMode, disabled: busy, onChange: (e) => setContextMode(e.target.value) },
        h('option', { value: 'brief' }, '虚线 · 简介'),
        h('option', { value: 'full' }, '实线 · 全文'),
      ),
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
  useEffect(() => {
    setQuickPrompt('')
    setSendError('')
  }, [node?.id])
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
    // Slim top header bar (no dropdown menus here so nothing gets clipped at top)
    h('div', { className: 'dshwg-inspector-head' },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 } },
          h('span', { className: 'dshwg-dot', 'data-status': node.status || 'idle' }),
          h('h4', { style: { margin: 0, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: titleOf(node, node.id) }, titleOf(node, node.id)),
          h('span', { className: 'dshwg-pill', 'data-tone': isExt ? 'ext' : 'ok', style: { flexShrink: 0 } }, isExt ? `跨项目 · ${node.sourceWorkspaceTitle || '其他项目'}` : '本项目'),
          h(WsgRoleDropdown, {
            value: roleKey,
            onChange: (nextRole) => onUpdateNodeMeta(node, { role: nextRole }),
          }),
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
    ),
    // Center: 100% native host real-time conversation (includes native composer + UnifiedModelSelector!)
    h('div', { className: 'dshwg-inspector-chat' },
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
