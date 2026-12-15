// Per-model overrides for non-native routes (Codex CLI, ACP executables).
//
// The official advertisement is the default and the usual answer: context
// window, image input, reasoning efforts and output budget come from the model
// list the agent itself reports. An override exists only for what an agent
// leaves out or gets wrong, and an absent/`null`/invalid field always means
// "follow the official value".
//
// Pure: no IO and no host services. The adapters are decorated once so every
// consumer (composer, turns, settings page) sees the same merged numbers.

// Per-model overrides for non-native routes (Codex CLI, ACP executables).
//
// The official advertisement is the default and the usual answer: context
// window, image input and reasoning efforts come from what the agent itself
// reports. An override exists only for what an agent leaves out or gets wrong,
// and an absent/`null`/invalid field always means "follow the official value".
//
// Only fields a route can actually apply are editable. The Codex CLI reports no
// context window and `turn/start` has no window or output knob, so that route
// exposes nothing; an override there would change nothing but this plugin's own
// arithmetic. ACP agents can be told: `contextWindow` goes out as a config
// option, and the image/effort caps change what DSH offers and sends.
//
// Pure: no IO and no host services. The adapters are decorated once so every
// consumer (composer, turns, settings page) sees the same merged numbers.

export const AGENT_EDITABLE = ['contextWindow', 'image', 'reasoningEfforts']
/** Routes whose wire has no per-model field at all. */
const EDITABLE_BY_PROVIDER = { 'codex-native': [] }

/** The override fields one route can really apply. */
export function editableFor(provider) {
  const listed = EDITABLE_BY_PROVIDER[provider]
  return Array.isArray(listed) ? listed : AGENT_EDITABLE
}

const positive = (value) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined)

/** The stored override map for one provider, tolerating a malformed config. */
export function overridesOf(config, provider) {
  const all = config?.modelOverrides
  if (!all || typeof all !== 'object') return {}
  const entry = all[provider]
  return entry && typeof entry === 'object' ? entry : {}
}

/** One model's stored override, or an empty object. */
export function overrideFor(config, provider, model) {
  const entry = overridesOf(config, provider)[model]
  return entry && typeof entry === 'object' ? entry : {}
}

/**
 * Merge one stored override over the official values, ignoring fields the route
 * cannot apply.
 * @param official - the exported values
 * @param override - the stored override
 * @param [editable] - fields this route can apply; absent means every field
 * @returns the merged fields plus the names of the fields the override supplied
 */
export function withOverride(official = {}, override = {}, editable = AGENT_EDITABLE) {
  const applied = []
  const result = { ...official }
  const allowed = (name) => editable.includes(name)
  const contextWindow = positive(override.contextWindow)
  if (allowed('contextWindow') && contextWindow !== undefined) {
    result.contextWindow = contextWindow
    applied.push('contextWindow')
  }
  if (allowed('image') && typeof override.image === 'boolean') {
    result.image = override.image
    applied.push('image')
  }
  if (allowed('reasoningEfforts') && Array.isArray(override.reasoningEfforts)) {
    const efforts = override.reasoningEfforts.filter((id) => typeof id === 'string' && id.length > 0)
    if (efforts.length > 0) {
      result.reasoningEfforts = efforts
      applied.push('reasoningEfforts')
    }
  }
  return { ...result, applied }
}

const modalities = (image) => (image === true ? ['text', 'image'] : ['text'])
const effortsOf = (ids) => (ids ?? []).map((id) => ({ id, name: id }))

/** A `listModels` entry with the image capability overridden when the user set one. */
function applyToList(info, override, editable) {
  const merged = withOverride({ image: (info.inputModalities ?? []).includes('image') }, override, editable)
  if (!merged.applied.includes('image')) return info
  return { ...info, inputModalities: modalities(merged.image) }
}

/** A `resolveModel` entry with every overridable field merged in. */
function applyToResolved(info, override, editable) {
  const official = {
    contextWindow: info.context?.contextWindow,
    image: (info.inputModalities ?? []).includes('image'),
    reasoningEfforts: (info.reasoning?.efforts ?? []).map((effort) => effort.id),
  }
  const merged = withOverride(official, override, editable)
  if (merged.applied.length === 0) return info
  return {
    ...info,
    ...merged.contextWindow === undefined ? {} : { context: { ...info.context, contextWindow: merged.contextWindow } },
    inputModalities: modalities(merged.image),
    ...merged.reasoningEfforts?.length > 0 ? {
      reasoning: {
        efforts: effortsOf(merged.reasoningEfforts),
        defaultEffort: merged.reasoningEfforts.includes(info.reasoning?.defaultEffort) ? info.reasoning.defaultEffort : merged.reasoningEfforts[0],
      },
    } : {},
  }
}

/**
 * Apply overrides to one adapter in place. Both the Host's model directory and
 * the settings route read through these two methods, so decorating here keeps a
 * single merge rule.
 * @param adapter - a Codex or ACP adapter
 * @param overridesFor - `(providerId) => (modelId => override)`
 * @returns the original methods, for reporting official values
 */
export function decorateAdapter(adapter, overridesFor) {
  const rawList = adapter.listModels.bind(adapter)
  const rawResolve = adapter.resolveModel.bind(adapter)
  adapter.listModels = async (provider) => {
    const editable = editableFor(provider)
    const models = await rawList(provider)
    return models.map((info) => applyToList(info, overridesFor(provider)?.[info.id], editable))
  }
  adapter.resolveModel = async (provider, model, signal) => applyToResolved(
    await rawResolve(provider, model, signal),
    overridesFor(provider)?.[model],
    editableFor(provider),
  )
  return { rawList, rawResolve }
}

/**
 * Official and effective fields for one route, for the settings page.
 * @param providers - route ids to describe
 */
export async function describeModels({ providers, overridesFor, rawList, rawResolve }) {
  const routes = []
  for (const provider of providers) {
    const editable = editableFor(provider)
    let models = []
    try {
      models = await rawList(provider)
    } catch (error) {
      routes.push({ provider, editable, models: [], error: String(error?.message ?? error) })
      continue
    }
    const described = []
    for (const info of models) {
      let resolved = {}
      try {
        resolved = await rawResolve(provider, info.id) ?? {}
      } catch { /* the catalog entry still stands without resolved detail */ }
      const official = {
        contextWindow: resolved.context?.contextWindow ?? null,
        image: (info.inputModalities ?? resolved.inputModalities ?? []).includes('image'),
        reasoningEfforts: (info.reasoning?.efforts ?? resolved.reasoning?.efforts ?? []).map((effort) => effort.id),
      }
      const override = overridesFor(provider)?.[info.id] ?? {}
      const effective = withOverride(official, override, editable)
      // Where the window number came from: the adapter's own advertisement, the
      // plugin's configured default, or this override. `model/list` reports no
      // window at all, so a Codex number is never the model's own.
      const contextSource = effective.applied.includes('contextWindow')
        ? 'override'
        : info.contextSource ?? resolved.contextSource ?? 'plugin-default'
      described.push({
        id: info.id,
        name: info.name ?? info.id,
        official,
        override,
        effective: {
          contextWindow: effective.contextWindow ?? null,
          image: effective.image === true,
          reasoningEfforts: effective.reasoningEfforts ?? [],
        },
        applied: effective.applied,
        contextSource,
      })
    }
    routes.push({ provider, editable, models: described })
  }
  return routes
}
