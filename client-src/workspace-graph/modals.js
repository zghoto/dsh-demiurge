// Modals and inspector panel for Workspace Graph v2.

const WSG_ROLES = [
  ['general', '通用'],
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
function WsgEmbeddedModelSelector({ sessionId, modelDirectories, useProjection, t, fallbackSelection }) {
  const directoryObj = useMemo(() => {
    try { return modelDirectories?.directoryFor?.(sessionId) ?? null } catch { return null }
  }, [modelDirectories, sessionId])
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
  const session = typeof useSession === 'function' ? useSession((v) => v) : {}
  const conversation = typeof useConversation === 'function' ? useConversation((v) => v) : { activeTargets: new Set() }
  const active = (conversation?.activeTargets?.size ?? 0) > 0
    || (!session?.blank && !session?.awaitingFirstTurn)
    || Boolean(session?.running)
  const shellPhase = active ? 'active' : (session?.promptAttempted ? 'engaging' : 'blank')
  const summaryBlank = typeof useSessions === 'function' ? useSessions((s) => s?.byId?.[sessionId]?.blank) : undefined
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

  useEffect(() => {
    if (!sessionId) {
      setRefState({ status: 'empty', reference: null, error: '' })
      return undefined
    }
    if (!svc || typeof svc.retain !== 'function' || !SessionProvider || typeof renderSlot !== 'function') {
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
  }, [sessionId, svc, SessionProvider, renderSlot])

  if (refState.status === 'loading') {
    return h('div', { className: 'dshwg-empty' }, '正在加载宿主实时会话…')
  }
  if (refState.status !== 'ready' || !refState.reference) {
    return onFallback(refState.error)
  }

  return h(WsgErrorBoundary, null,
    h(SessionProvider, { session: refState.reference },
      renderSlot(childSlotName || 'demiurge.ws.conversation', {}),
    ),
  )
}

export function WsgCrossProjectModal({ projects, currentWorkspaceId, onClose, onAdd }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const otherProjects = (projects || []).filter((p) => p.workspaceId !== currentWorkspaceId)

  return h('div', { className: 'dshwg-modal-backdrop', onClick: onClose },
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
            h('div', { style: { fontSize: '12px', fontWeight: 650, color: '#7c3aed' } }, `${proj.title} (${hits.length})`),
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
          )
        }),
    ),
  )
}

export function WsgCreateSessionModal({ projects, currentWorkspaceId, nodes, defaultUpstreamId, onClose, onCreate }) {
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(currentWorkspaceId || '')
  const [role, setRole] = useState('general')
  const [isolation, setIsolation] = useState('shared')
  const [fanOut, setFanOut] = useState(false)
  const [provider, setProvider] = useState('dsh')
  const [model, setModel] = useState('')
  const [fanOutSpec, setFanOutSpec] = useState('dsh\ncodex-native')
  const [upstreamId, setUpstreamId] = useState(defaultUpstreamId || '')
  const [upstreamMode, setUpstreamMode] = useState('brief')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async () => {
    setBusy(true)
    setErr('')
    try {
      const fanOutRoutes = fanOut
        ? fanOutSpec.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
          const [prov, mdl] = line.split(':').map((s) => s.trim())
          return { provider: prov || 'dsh', model: mdl || null, isolation, label: line }
        })
        : null
      await onCreate({
        targetWorkspaceId: targetWorkspaceId || currentWorkspaceId,
        title: title.trim(),
        prompt: prompt.trim(),
        provider: provider.trim() || 'dsh',
        model: model.trim() || null,
        role,
        isolation,
        fanOutRoutes,
        upstreamEdges: upstreamId ? [{ from: upstreamId, mode: upstreamMode }] : [],
      })
      onClose()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', { className: 'dshwg-modal-backdrop', onClick: onClose },
    h('div', { className: 'dshwg-modal', onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('h3', null, fanOut ? '多模型并行扇出（Fan-out）' : '新建并委派真实会话'),
        h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '取消'),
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
          h('select', { className: 'dshwg-input', value: role, onChange: (e) => setRole(e.target.value) },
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
        '开启多模型并行对比（同一任务派生多个真实会话）',
      ),
      fanOut
        ? h('div', { className: 'dshwg-field' },
          h('label', null, '每行一个路由（provider 或 provider:model）'),
          h('textarea', { className: 'dshwg-textarea', value: fanOutSpec, onChange: (e) => setFanOutSpec(e.target.value) }),
        )
        : h('div', { style: { display: 'flex', gap: '8px' } },
          h('div', { className: 'dshwg-field', style: { flex: 1 } },
            h('label', null, 'Provider'),
            h('input', { className: 'dshwg-input', value: provider, onChange: (e) => setProvider(e.target.value), placeholder: 'dsh / codex-native / agy' }),
          ),
          h('div', { className: 'dshwg-field', style: { flex: 1 } },
            h('label', null, 'Model（可选）'),
            h('input', { className: 'dshwg-input', value: model, onChange: (e) => setModel(e.target.value), placeholder: '留空使用默认' }),
          ),
        ),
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

export function WsgInspector({
  node,
  edge,
  nodesById,
  resolveTitle,
  previewText,
  getSessionsSvc,
  sessionsSvc,
  modelDirectories,
  SessionProvider,
  renderSlot,
  childSlotName,
  useProjection,
  t,
  onClose,
  onOpenSession,
  pinned = false,
  onTogglePin,
  onSendPrompt,
  onUpdateNodeMeta,
  onHideNode,
  onToggleEdgeMode,
  onUpdateEdge,
  onSyncEdge,
  onPreviewEdge,
  onDisconnectEdge,
}) {
  const [quickPrompt, setQuickPrompt] = useState('')
  const [busy, setBusy] = useState(false)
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

  const send = async () => {
    const text = quickPrompt.trim()
    if (!text || !node.sessionId) return
    setBusy(true)
    try {
      await onSendPrompt(node.sessionId, text)
      setQuickPrompt('')
    } finally {
      setBusy(false)
    }
  }

  const isExt = node.kind === 'external-session'
  const roleKey = node.role || 'general'
  const activeSessionsSvc = (typeof getSessionsSvc === 'function' ? getSessionsSvc() : null) || sessionsSvc
  const canEmbedHostChat = Boolean(node.sessionId && activeSessionsSvc?.retain && SessionProvider && renderSlot)

  const fallbackComposer = (reason) => h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '12px', gap: '8px', minHeight: 0 } },
    h('div', { style: { fontSize: '12px', opacity: 0.72, lineHeight: 1.5 } },
      reason || '可点击上方「分栏」或「全屏打开」查看完整实时对话。',
    ),
    h('div', { className: 'dshwg-field' },
      h('textarea', {
        className: 'dshwg-textarea',
        value: quickPrompt,
        onChange: (e) => setQuickPrompt(e.target.value),
        placeholder: '直接发送消息给该真实会话…',
      }),
      h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy || !quickPrompt.trim(), onClick: send },
          busy ? '发送中…' : '发送消息',
        ),
      ),
    ),
  )

  return h('div', { className: 'dshwg-inspector', 'data-mode': 'session' },
    // Slim top header bar (no dropdown menus here so nothing gets clipped at top)
    h('div', { className: 'dshwg-inspector-head' },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 } },
          h('span', { className: 'dshwg-dot', 'data-status': node.status || 'idle' }),
          h('h4', { style: { margin: 0, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: titleOf(node, node.id) }, titleOf(node, node.id)),
          h('span', { className: 'dshwg-pill', 'data-tone': isExt ? 'ext' : 'ok', style: { flexShrink: 0 } }, isExt ? `跨项目 · ${node.sourceWorkspaceTitle}` : '本项目'),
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
        : fallbackComposer('当前视图未注入宿主会话渲染插槽，可点击上方「分栏」或「全屏」打开真实对话。'),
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
          fallbackSelection: (node.provider || node.model)
            ? { provider: node.provider || undefined, model: node.model || undefined }
            : undefined,
        }),
      )
      : null,
  )
}
