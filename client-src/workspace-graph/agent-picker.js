// Shared Agent Provider + Model cascading dropdown selector for Workspace Graph modals.
//
// Reads directly from the plugin's registered agent registry (`/api/backend-bridge/agents`),
// DSH's live `modelDirectories` store, and settings-page visibility/order overrides so
// modal dropdowns always stay 100% in sync with the composer's UnifiedModelSelector.

const WSG_PICKER_NOOP_SUBSCRIBE = () => () => {}
const WSG_PICKER_EMPTY_DIR_SNAP = { groups: [] }

function wsgOrderModels(provider, models, modelOrders) {
  const order = modelOrders?.[provider]
  if (!Array.isArray(order) || order.length === 0) return models
  const rank = new Map(order.map((id, index) => [id, index]))
  return [...models].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length))
}

/**
 * Subscribe to the registered agent providers (DSH host + Codex native + ACP agents)
 * and their enabled/ordered models.
 */
export function useWsgAgentCatalog(modelDirectories, refSessionId) {
  const agentList = useSyncExternalStore(subscribeAgents, () => agents, () => null)
  const backendNativeGroups = useSyncExternalStore(subscribeAgents, () => nativeCatalogGroups, () => [])
  const disabledModels = useSyncExternalStore(subscribeVisibility, () => modelVisibility, () => EMPTY_VISIBILITY)
  const modelOrders = useSyncExternalStore(subscribeVisibility, () => modelOrderState, () => EMPTY_VISIBILITY)

  const dirObj = useMemo(() => {
    if (!modelDirectories || typeof modelDirectories.directoryFor !== 'function' || !refSessionId) return null
    try { return modelDirectories.directoryFor(refSessionId) ?? null } catch { return null }
  }, [modelDirectories, refSessionId])

  const subscribeDir = useCallback((listener) => (
    dirObj?.store?.subscribe ? dirObj.store.subscribe(listener) : WSG_PICKER_NOOP_SUBSCRIBE(listener)
  ), [dirObj])
  const getDirSnap = useCallback(() => (
    dirObj?.store?.getSnapshot ? (dirObj.store.getSnapshot() ?? WSG_PICKER_EMPTY_DIR_SNAP) : WSG_PICKER_EMPTY_DIR_SNAP
  ), [dirObj])
  const dirState = useSyncExternalStore(subscribeDir, getDirSnap, getDirSnap)

  useEffect(() => {
    void loadAgents()
    void loadModelVisibility()
    if (dirObj && typeof dirObj.load === 'function') {
      Promise.resolve(dirObj.load()).catch(() => {})
    }
  }, [dirObj])

  return useMemo(() => {
    const externalRaw = Array.isArray(agentList) ? agentList : []
    const externalIds = new Set([nativeProviderId, ...externalRaw.map((a) => a.provider)].filter(Boolean))
    const isDisabled = (prov, id) => (disabledModels?.[prov] ?? []).includes(id)

    // Merge DSH host native groups from live `modelDirectories` first, falling back to `/api/backend-bridge/agents`.
    const dirGroups = Array.isArray(dirState?.groups) ? dirState.groups : []
    const rawNativeSource = dirGroups.length > 0 ? dirGroups : (Array.isArray(backendNativeGroups) ? backendNativeGroups : [])
    const nativeGroups = rawNativeSource
      .filter((g) => g?.id && !externalIds.has(g.id))
      .map((g) => ({
        id: g.id,
        name: g.name || g.id,
        models: wsgOrderModels(
          g.id,
          (g.models ?? []).filter((m) => m?.id && !isDisabled(g.id, m.id)).map((m) => ({ id: m.id, name: m.name || m.id })),
          modelOrders,
        ),
      }))
      .filter((g) => g.models.length > 0)

    const nativeProviderSet = new Set(nativeGroups.map((g) => g.id))

    const externalAgents = externalRaw.map((agent) => {
      const dirMatch = dirGroups.find((g) => g?.id === agent.provider)
      const sourceModels = (agent.models?.length ? agent.models : (dirMatch?.models ?? []))
      const filtered = wsgOrderModels(
        agent.provider,
        sourceModels.filter((m) => m?.id && !isDisabled(agent.provider, m.id)).map((m) => ({ id: m.id, name: m.name || m.id })),
        modelOrders,
      )
      return {
        key: agent.provider,
        provider: agent.provider,
        label: agent.label || agent.provider,
        isDsh: false,
        models: filtered,
      }
    })

    const providers = [
      {
        key: 'dsh',
        provider: 'dsh',
        label: 'DSH 宿主本体',
        isDsh: true,
        nativeGroups,
        models: nativeGroups.flatMap((g) => g.models.map((m) => ({
          id: `${g.id}::${m.id}`,
          rawProvider: g.id,
          rawModel: m.id,
          groupName: g.name,
          name: m.name,
        }))),
      },
      ...externalAgents,
    ]

    return {
      providers,
      nativeGroups,
      nativeProviderSet,
      externalIds,
    }
  }, [agentList, backendNativeGroups, dirState, disabledModels, modelOrders])
}

/**
 * Cascading Agent Provider + Model dropdown pair.
 *
 * Props:
 *   - catalog: result of `useWsgAgentCatalog(...)`
 *   - provider: current provider id ('dsh' | native provider id like 'xing' | external agent id like 'codex-native')
 *   - model: current model id (or '' / null)
 *   - onChange: ({ provider, model }) => void
 *   - layout: 'labeled' (two `.dshwg-field` columns) | 'compact' (inline `.dshwg-select` pair)
 *   - disabled: boolean
 */
export function WsgAgentModelSelect({
  catalog,
  provider,
  model,
  onChange,
  layout = 'labeled',
  disabled = false,
}) {
  const providers = catalog?.providers ?? []
  const nativeProviderSet = catalog?.nativeProviderSet ?? new Set()
  const rawProvider = String(provider || 'dsh').trim() || 'dsh'
  const rawModel = String(model || '').trim()

  // Resolve which top-level Agent Provider option is selected.
  const isNativeSubProvider = rawProvider !== 'dsh' && nativeProviderSet.has(rawProvider)
  const selectedAgentKey = isNativeSubProvider ? 'dsh' : rawProvider
  const matchedAgent = providers.find((p) => p.key === selectedAgentKey) || null
  const isDshSelected = selectedAgentKey === 'dsh'

  // Current value for the Model <select>.
  const selectedModelValue = isDshSelected
    ? (isNativeSubProvider && rawModel ? `${rawProvider}::${rawModel}` : '')
    : rawModel

  // Detect if current value is not in the active model options (preserve custom/legacy value safely).
  const hasCurrentModelOption = !selectedModelValue || (
    isDshSelected
      ? (matchedAgent?.nativeGroups ?? []).some((g) => g.id === rawProvider && g.models.some((m) => m.id === rawModel))
      : (matchedAgent?.models ?? []).some((m) => m.id === rawModel)
  )

  const handleAgentChange = (nextKey) => {
    if (nextKey === 'dsh') {
      onChange({ provider: 'dsh', model: '' })
      return
    }
    const target = providers.find((p) => p.key === nextKey)
    const firstModel = target?.models?.[0]?.id ?? ''
    onChange({ provider: nextKey, model: firstModel })
  }

  const handleModelChange = (nextVal) => {
    if (isDshSelected) {
      if (!nextVal) {
        onChange({ provider: 'dsh', model: '' })
        return
      }
      const sep = nextVal.indexOf('::')
      if (sep > 0) {
        onChange({ provider: nextVal.slice(0, sep), model: nextVal.slice(sep + 2) })
      } else {
        onChange({ provider: 'dsh', model: nextVal })
      }
      return
    }
    onChange({ provider: selectedAgentKey, model: nextVal })
  }

  const selectClass = layout === 'compact' ? 'dshwg-select' : 'dshwg-input'
  const compactStyle = layout === 'compact' ? { flex: 1, minWidth: 0, height: '26px', maxWidth: 'none' } : undefined

  const agentSelect = h('select', {
    className: selectClass,
    style: compactStyle,
    value: selectedAgentKey,
    disabled,
    'aria-label': '智能体提供方',
    title: '智能体提供方',
    onChange: (e) => handleAgentChange(e.target.value),
  },
  providers.map((p) => h('option', { key: p.key, value: p.key }, p.label)),
  !matchedAgent ? h('option', { value: selectedAgentKey }, `${selectedAgentKey}（自定义）`) : null,
  )

  const modelOptions = isDshSelected
    ? [
        h('option', { key: '__default__', value: '' }, '跟随 DSH 默认模型'),
        ...(matchedAgent?.nativeGroups ?? []).map((g) => h('optgroup', { key: g.id, label: g.name },
          g.models.map((m) => h('option', { key: `${g.id}::${m.id}`, value: `${g.id}::${m.id}` }, m.name)),
        )),
      ]
    : [
        h('option', { key: '__default__', value: '' }, matchedAgent?.models?.length ? '使用该智能体默认模型' : '默认模型（暂无缓存列表）'),
        ...(matchedAgent?.models ?? []).map((m) => h('option', { key: m.id, value: m.id }, m.name)),
      ]

  const modelSelect = h('select', {
    className: selectClass,
    style: compactStyle,
    value: selectedModelValue,
    disabled,
    'aria-label': '模型',
    title: '模型',
    onChange: (e) => handleModelChange(e.target.value),
  },
  ...modelOptions,
  !hasCurrentModelOption ? h('option', { value: selectedModelValue }, isDshSelected ? `${rawProvider} · ${rawModel}` : rawModel) : null,
  )

  if (layout === 'compact') {
    return h('div', { style: { display: 'flex', gap: '6px', flex: 1, minWidth: 0 } },
      agentSelect,
      modelSelect,
    )
  }

  return h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
    h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '140px' } },
      h('label', null, '智能体提供方'),
      agentSelect,
    ),
    h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '140px' } },
      h('label', null, '模型'),
      modelSelect,
    ),
  )
}
