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

function wsgEffortsOf(model) {
  if (!model || typeof model !== 'object') return []
  const raw = Array.isArray(model.reasoning?.efforts) && model.reasoning.efforts.length > 0
    ? model.reasoning.efforts
    : (Array.isArray(model.reasoningEfforts) ? model.reasoningEfforts : [])
  return raw
    .map((entry) => {
      if (typeof entry === 'string') return { id: entry, name: entry }
      if (entry && typeof entry === 'object' && entry.id) return { id: String(entry.id), name: String(entry.name || entry.id) }
      return null
    })
    .filter(Boolean)
}

function wsgMapModelMeta(model) {
  const efforts = wsgEffortsOf(model)
  const defaultEffort = typeof model?.reasoning?.defaultEffort === 'string' && model.reasoning.defaultEffort
    ? model.reasoning.defaultEffort
    : null
  return {
    id: model.id,
    name: model.name || model.id,
    reasoningEfforts: efforts,
    defaultEffort,
  }
}

function wsgMergeEfforts(primary, fallback) {
  const a = wsgEffortsOf(primary)
  if (a.length > 0) return a
  return wsgEffortsOf(fallback)
}

/**
 * Subscribe to the registered agent providers (DSH host + Codex native + ACP agents)
 * and their enabled/ordered models (including reasoning effort options).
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
      .map((g) => {
        const backendGroup = (Array.isArray(backendNativeGroups) ? backendNativeGroups : []).find((bg) => bg?.id === g.id)
        return {
          id: g.id,
          name: g.name || g.id,
          models: wsgOrderModels(
            g.id,
            (g.models ?? [])
              .filter((m) => m?.id && !isDisabled(g.id, m.id))
              .map((m) => {
                const bgModel = backendGroup?.models?.find((bm) => bm?.id === m.id)
                const base = wsgMapModelMeta(m)
                const efforts = wsgMergeEfforts(m, bgModel)
                return { ...base, reasoningEfforts: efforts, defaultEffort: base.defaultEffort || bgModel?.reasoning?.defaultEffort || null }
              }),
            modelOrders,
          ),
        }
      })
      .filter((g) => g.models.length > 0)

    const nativeProviderSet = new Set(nativeGroups.map((g) => g.id))

    const externalAgents = externalRaw.map((agent) => {
      const dirMatch = dirGroups.find((g) => g?.id === agent.provider)
      const sourceModels = (agent.models?.length ? agent.models : (dirMatch?.models ?? []))
      const filtered = wsgOrderModels(
        agent.provider,
        sourceModels
          .filter((m) => m?.id && !isDisabled(agent.provider, m.id))
          .map((m) => {
            const dirModel = dirMatch?.models?.find((dm) => dm?.id === m.id)
            const base = wsgMapModelMeta(m)
            const efforts = wsgMergeEfforts(m, dirModel)
            return { ...base, reasoningEfforts: efforts, defaultEffort: base.defaultEffort || dirModel?.reasoning?.defaultEffort || null }
          }),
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
          reasoningEfforts: m.reasoningEfforts,
          defaultEffort: m.defaultEffort,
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
 * Cascading Agent Provider + Model (+ Reasoning Effort) dropdown group.
 *
 * Props:
 *   - catalog: result of `useWsgAgentCatalog(...)`
 *   - provider: current provider id ('dsh' | native provider id like 'xing' | external agent id like 'codex-native')
 *   - model: current model id (or '' / null)
 *   - reasoningEffort: current reasoning effort id (or '' / null)
 *   - showEffort: boolean (default true; only renders when the active model exposes efforts)
 *   - onChange: ({ provider, model, reasoningEffort }) => void
 *   - layout: 'labeled' (`.dshwg-field` columns) | 'compact' (inline `.dshwg-select` group)
 *   - disabled: boolean
 */
export function WsgAgentModelSelect({
  catalog,
  provider,
  model,
  reasoningEffort = '',
  showEffort = true,
  onChange,
  layout = 'labeled',
  disabled = false,
}) {
  const providers = catalog?.providers ?? []
  const nativeProviderSet = catalog?.nativeProviderSet ?? new Set()
  const rawProvider = String(provider || 'dsh').trim() || 'dsh'
  const rawModel = String(model || '').trim()
  const rawEffort = String(reasoningEffort || '').trim()

  // Resolve which top-level Agent Provider option is selected.
  const isNativeSubProvider = rawProvider !== 'dsh' && nativeProviderSet.has(rawProvider)
  const selectedAgentKey = isNativeSubProvider ? 'dsh' : rawProvider
  const matchedAgent = providers.find((p) => p.key === selectedAgentKey) || null
  const isDshSelected = selectedAgentKey === 'dsh'

  // Current value for the Model <select>.
  const selectedModelValue = isDshSelected
    ? (isNativeSubProvider && rawModel ? `${rawProvider}::${rawModel}` : '')
    : rawModel

  // Resolve active model metadata for reasoning efforts.
  const activeModelMeta = isDshSelected
    ? (matchedAgent?.nativeGroups ?? [])
      .find((g) => g.id === rawProvider)?.models
      ?.find((m) => m.id === rawModel) || null
    : ((matchedAgent?.models ?? []).find((m) => m.id === rawModel)
      || (!rawModel ? (matchedAgent?.models?.[0] ?? null) : null))

  const effortOptions = showEffort ? (activeModelMeta?.reasoningEfforts ?? []) : []
  const defaultEffort = activeModelMeta?.defaultEffort || ''
  const validEffortValue = effortOptions.some((e) => e.id === rawEffort) ? rawEffort : ''

  // Detect if current value is not in the active model options (preserve custom/legacy value safely).
  const hasCurrentModelOption = !selectedModelValue || (
    isDshSelected
      ? (matchedAgent?.nativeGroups ?? []).some((g) => g.id === rawProvider && g.models.some((m) => m.id === rawModel))
      : (matchedAgent?.models ?? []).some((m) => m.id === rawModel)
  )

  const handleAgentChange = (nextKey) => {
    if (nextKey === 'dsh') {
      onChange({ provider: 'dsh', model: '', reasoningEffort: '' })
      return
    }
    const target = providers.find((p) => p.key === nextKey)
    const firstModel = target?.models?.[0] ?? null
    const nextEffort = firstModel?.defaultEffort || ''
    onChange({ provider: nextKey, model: firstModel?.id ?? '', reasoningEffort: nextEffort })
  }

  const handleModelChange = (nextVal) => {
    if (isDshSelected) {
      if (!nextVal) {
        onChange({ provider: 'dsh', model: '', reasoningEffort: '' })
        return
      }
      const sep = nextVal.indexOf('::')
      if (sep > 0) {
        const nextProv = nextVal.slice(0, sep)
        const nextMod = nextVal.slice(sep + 2)
        const mMeta = (matchedAgent?.nativeGroups ?? []).find((g) => g.id === nextProv)?.models?.find((m) => m.id === nextMod)
        const keepEffort = mMeta?.reasoningEfforts?.some((e) => e.id === rawEffort) ? rawEffort : (mMeta?.defaultEffort || '')
        onChange({ provider: nextProv, model: nextMod, reasoningEffort: keepEffort })
      } else {
        onChange({ provider: 'dsh', model: nextVal, reasoningEffort: '' })
      }
      return
    }
    const mMeta = (matchedAgent?.models ?? []).find((m) => m.id === nextVal)
    const keepEffort = mMeta?.reasoningEfforts?.some((e) => e.id === rawEffort) ? rawEffort : (mMeta?.defaultEffort || '')
    onChange({ provider: selectedAgentKey, model: nextVal, reasoningEffort: keepEffort })
  }

  const handleEffortChange = (nextEffort) => {
    onChange({ provider: rawProvider, model: rawModel, reasoningEffort: nextEffort })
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

  const effortSelect = effortOptions.length > 0
    ? h('select', {
      className: selectClass,
      style: layout === 'compact' ? { width: '92px', flexShrink: 0, height: '26px', maxWidth: 'none' } : undefined,
      value: validEffortValue,
      disabled,
      'aria-label': '思考强度',
      title: '思考强度',
      onChange: (e) => handleEffortChange(e.target.value),
    },
    h('option', { key: '__default__', value: '' }, defaultEffort ? `默认 (${defaultEffort})` : '跟随默认'),
    effortOptions.map((ef) => h('option', { key: ef.id, value: ef.id }, ef.name || ef.id)),
    )
    : null

  if (layout === 'compact') {
    return h('div', { style: { display: 'flex', gap: '6px', flex: 1, minWidth: 0 } },
      agentSelect,
      modelSelect,
      effortSelect,
    )
  }

  return h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
    h('div', { className: 'dshwg-field', style: { flex: 1.2, minWidth: '130px' } },
      h('label', null, '智能体提供方'),
      agentSelect,
    ),
    h('div', { className: 'dshwg-field', style: { flex: 1.2, minWidth: '130px' } },
      h('label', null, '模型'),
      modelSelect,
    ),
    effortSelect ? h('div', { className: 'dshwg-field', style: { flex: 0.9, minWidth: '104px' } },
      h('label', null, '思考强度'),
      effortSelect,
    ) : null,
  )
}
