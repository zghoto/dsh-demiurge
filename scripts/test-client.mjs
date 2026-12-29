// Client-slot contract test without a browser or React renderer. The module
// factory is captured, then its registered components are invoked directly.
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { AGENT_TEMPLATES } from '../lib/acp/templates.mjs'
import { agentSignatureOf } from '../lib/acp/agent-check.mjs'

const here = dirname(fileURLToPath(import.meta.url))
let entry
let capturedSubscribe = null
const capturedSubscribes = []
// A stateful hook stand-in: renderers reset the cursor, and setters write back
// so a test can open a menu and re-render, exactly as React would.
const stateSlots = []
let stateCursor = 0
const React = {
  Fragment: Symbol.for('react.fragment'),
  createElement(type, props, ...children) {
    return { type, props: { ...(props ?? {}), children: children.length === 1 ? children[0] : children } }
  },
  useSyncExternalStore(subscribe, getSnapshot) {
    capturedSubscribes.push(subscribe)
    capturedSubscribe = subscribe
    return getSnapshot()
  },
  useState(initial) {
    const index = stateCursor++
    if (!(index in stateSlots)) stateSlots[index] = typeof initial === 'function' ? initial() : initial
    return [stateSlots[index], (next) => {
      stateSlots[index] = typeof next === 'function' ? next(stateSlots[index]) : next
    }]
  },
  useEffect(effect) { effect() },
  useRef(initial) { return { current: initial } },
  useMemo(factory) { return factory() },
  useCallback(fn) { return fn },
}
const render = (component, props) => {
  stateCursor = 0
  return component(props)
}
const subscribeAll = () => {
  const cleanups = capturedSubscribes.map((subscribe) => subscribe(() => {}))
  return () => cleanups.forEach((cleanup) => cleanup())
}
let quotaPayload = {
  providerId: 'codex-native',
  primary: { usedPercent: 42, windowDurationMins: 300, resetsAt: '2026-12-08T22:00:00.000Z' },
  secondary: { usedPercent: 61, windowDurationMins: 10080, resetsAt: '2026-12-14T22:00:00.000Z' },
  planType: 'plus',
  updatedAt: '2026-12-08T10:00:00.000Z',
}
let agentsPayload = {
  nativeProviderId: 'codex-native',
  agents: [
    { key: 'agy', label: 'Antigravity', provider: 'antigravity', routable: true, models: [{ id: 'gemini-x', name: 'Gemini X', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } }] },
    { key: 'codex-native', label: 'Codex (native CLI)', provider: 'codex-native', routable: true, models: [{ id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } }] },
    { key: 'gone', label: 'Uninstalled', provider: 'uninstalled', routable: false, models: [] },
  ],
}
globalThis.window = {
  __ModuleLoader__: { load(value) { entry = value } },
  fetch: async (url) => ({
    ok: true,
    json: async () => String(url).includes('/agents') ? agentsPayload : quotaPayload,
  }),
  addEventListener() {},
  removeEventListener() {},
}
globalThis.document = {
  visibilityState: 'visible',
  addEventListener() {},
  removeEventListener() {},
}

await import(pathToFileURL(join(here, '..', 'client.js')).href)
assert.equal(entry.id, 'dsh-demiurge')

const registrations = []
const locales = []
const formNamespaces = []
const formMutations = []
let mutationDeferred = null
const formSnapshot = {
  status: 'ready',
  value: { agents: [{ id: 'acp-one', name: 'ACP One', command: 'C:\\agent.exe', args: [], env: {}, models: [] }] },
  writable: true,
  revision: 1,
}
const form = {
  // The Host controller reads `this.store`, so a bare `form.getSnapshot` loses
  // `this` and throws. Methods (not arrows) keep the test able to catch that.
  store: { getSnapshot: () => formSnapshot, subscribe: () => () => {} },
  getSnapshot() { return this.store.getSnapshot() },
  subscribe(listener) { return this.store.subscribe(listener) },
  mutate(ops, revision) {
    formMutations.push({ ops, revision })
    return mutationDeferred ?? Promise.resolve(true)
  },
}
const directorySnapshot = {
  current: { provider: 'codex-native', model: 'gpt-6.2-sol', reasoningEffort: 'low' },
  groups: [
    { id: 'deepseek-official', name: 'DeepSeek', models: [{ id: 'deepseek-v4', name: 'DeepSeek V4', reasoning: { efforts: [{ id: 'high', name: 'High' }], defaultEffort: 'high' } }] },
    { id: 'antigravity', name: 'Antigravity', models: [{ id: 'gemini-x', name: 'Gemini X', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } }] },
    { id: 'codex-native', name: 'Codex native', models: [{ id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol' }] },
  ],
  status: 'ready',
}
const directory = {
  getSnapshot: () => directorySnapshot,
  subscribe: () => () => {},
}
const ctx = {
  effect(fn) { return fn() },
  locale: {
    register(ns, value) { locales.push({ ns, value }); return () => {} },
    bind(ns) { return (key) => locales.find((item) => item.ns === ns)?.value.en[key] ?? key },
  },
  configForms: { get: (namespace) => { formNamespaces.push(namespace); return form } },
  modelDirectories: { directoryFor: () => directory },
  slots: {
    inject(_name, fn) { return fn() },
    register(options, component) { registrations.push({ options, component }); return () => {} },
  },
}
entry.factory((name) => {
  assert.equal(name, 'react')
  return React
}).apply(ctx)
const en = locales[0].value.en
assert.deepEqual(formNamespaces, ['demiurge'])
const t = (key, vars = {}) => String(en[key] ?? key).replace(/\{(\w+)\}/g, (_match, name) => String(vars[name] ?? ''))
const textOf = (node) => {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return textOf(node.props?.children)
}
const hasAttr = (node, name, value) => {
  if (!node || typeof node !== 'object') return false
  if (Array.isArray(node)) return node.some((child) => hasAttr(child, name, value))
  return node.props?.[name] === value || hasAttr(node.props?.children, name, value)
}
const findBy = (node, predicate) => {
  if (!node || typeof node !== 'object') return undefined
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findBy(child, predicate)
      if (found) return found
    }
    return undefined
  }
  if (predicate(node)) return node
  return findBy(node.props?.children, predicate)
}

const reasoning = registrations.find((item) => item.options.name === 'conversation.chat.reasoning.body')
assert.equal(reasoning.options.priority, 50)

// Model-switch divider: the Host carries the fact in a `[model changed: …]` user
// message, so the seat reads that text and draws a T3-style rule. Anything that is
// not the notice must render nothing, not an empty rule.
const divider = registrations.find((item) => item.options.name === 'conversation.chat.user.before')
assert.ok(divider, 'model-switch divider is registered on the user chain')
const notice = (from, to) => ({ message: { content: [{ type: 'text', text: `[model changed: assistant turns above this point were generated by ${from}; the session continues with ${to}]` }] } })
const crossProvider = divider.component({ ...notice('minimax-code/minimax/MiniMax-M3.1-Flash', 'codex-native/gpt-6.1-sol'), t })
assert.match(String(crossProvider.props?.['data-demiurge-switch'] ?? ''), /codex-native\/gpt-6\.1-sol/)
assert.match(textOf(crossProvider), /⇄/)
assert.match(textOf(crossProvider), /minimax-code · MiniMax-M3\.1-Flash/)
assert.match(textOf(crossProvider), /codex-native · gpt-6\.1-sol/)
const sameProvider = divider.component({ ...notice('opg/deepseek-v4.1-flash', 'opg/deepseek-v4.2-flash'), t })
assert.match(textOf(sameProvider), /deepseek-v4\.1-flash/)
assert.ok(!textOf(sameProvider).includes('opg · '), 'same-provider switches drop the provider')
assert.equal(divider.component({ message: { content: [{ type: 'text', text: 'ordinary message' }] }, t }), null)

const toolText = '[codex tool] shell: echo a · b · completed · 3ms\n{"command":"echo a · b"}'
const card = reasoning.component({
  rawText: toolText,
  text: toolText,
  running: false,
  t,
  renderFactorySlot: () => null,
})
assert.ok(hasAttr(card, 'data-demiurge-tool-card', 'ok'))
assert.match(textOf(card), /shell: echo a · b/)
assert.match(textOf(card), /Completed/)
assert.match(textOf(card), /3ms/)
assert.match(textOf(card), /"command"/)

const fallback = { type: 'fallback' }
let factoryArgs = null
const ordinary = reasoning.component({
  rawText: 'ordinary reasoning',
  text: 'ordinary reasoning',
  running: false,
  t,
  renderFactorySlot(name, args) { factoryArgs = { name, args }; return fallback },
})
assert.equal(ordinary, fallback)
assert.equal(factoryArgs.name, 'conversation.chat.reasoning.content')
assert.equal(factoryArgs.args.text, 'ordinary reasoning')

const composer = registrations.find((item) => item.options.id === 'demiurge-quota')
assert.ok(composer)
// The badge belongs in the composer dock, in the same row as the host's context
// ring, so the two read as one line.
assert.equal(composer.options.name, 'conversation.composer.dock')
// The dock sorts entries left-to-right, and the host's context ring carries a
// large order, so the badge must outrank it to land on the ring's right.
assert.ok(composer.options.order >= 1000)
{
  // A dock registration that receives no projection seat must not crash: the
  // badge just has no route to compare against and renders nothing.
  const withoutSeat = composer.component({ t })
  assert.equal(withoutSeat.type(withoutSeat.props), null)
}
const useProjection = () => ({ next: { provider: 'codex-native' }, lastUsed: null })
const quotaElement = composer.component({ useProjection, t })
assert.equal(quotaElement.type.name, 'QuotaBadge')
assert.equal(quotaElement.type(quotaElement.props), null)
const unsubscribe = capturedSubscribe(() => {})
await new Promise((resolve) => setImmediate(resolve))
const badge = quotaElement.type(quotaElement.props)
assert.ok(hasAttr(badge, 'data-demiurge-quota', 'warn'))
assert.match(textOf(badge), /5h/)
// The payload reports consumption; the badge states what is left (42% used -> 58%).
assert.match(textOf(badge), /58%/)
assert.match(textOf(badge), /7d/)
assert.match(textOf(badge), /39%/)
// The dock's other statistics are plain text: this badge must not draw its own
// pill, and its progress bars hug each label from below instead of sitting
// inline (inline bars cost horizontal room the dock does not have).
const badgeStyle = badge.props.style
assert.equal(badgeStyle.background, undefined, 'the quota badge must not paint a pill background')
assert.equal(badgeStyle.borderRadius, undefined, 'the quota badge must not paint a pill radius')
assert.equal(badgeStyle.padding, 0, 'the quota badge must sit flush like its neighbours')
const findAbsoluteBar = (node) => {
  if (node === null || typeof node !== 'object') return null
  const style = node.props?.style
  if (style?.position === 'absolute' && style?.bottom === -3) return node
  for (const child of [].concat(node.props?.children ?? [])) {
    const found = findAbsoluteBar(child)
    if (found !== null) return found
  }
  return null
}
assert.ok(findAbsoluteBar(badge) !== null, 'each window needs a bar absolutely positioned under its text')
// The reset marker states how much of the window is still ahead: half way
// through a 5-hour window it must sit at 50%.
{
  const now = Date.now()
  const halfReset = new Date(now + 150 * 60_000).toISOString()
  quotaPayload = {
    providerId: 'codex-native',
    primary: { usedPercent: 20, windowDurationMins: 300, resetsAt: halfReset },
    secondary: null,
    planType: 'plus',
    updatedAt: new Date(now).toISOString(),
  }
  const tickElement = composer.component({ useProjection, t })
  const stopTick = capturedSubscribe(() => {})
  await new Promise((resolve) => setImmediate(resolve))
  const tick = findBy(tickElement.type(tickElement.props), (node) => node?.props?.['data-demiurge-quota-tick'] !== undefined)
  assert.ok(tick !== null, 'a window with a reset needs a position marker on its bar')
  const percent = Number(tick.props['data-demiurge-quota-tick'])
  assert.ok(percent >= 0 && percent <= 100, `the marker is a percentage, got ${percent}`)
  // The marker must sit where its own percentage says: the attribute and the
  // CSS position can never disagree.
  assert.equal(String(tick.props.style.left), `calc(${percent}% - 0.75px)`)
  stopTick()
}
unsubscribe()
const otherQuota = composer.component({ useProjection: () => ({ next: { provider: 'other' }, lastUsed: null }), t })
assert.equal(otherQuota.type(otherQuota.props), null)

// An exhausted window must read as danger, not as a normal badge.
{
  quotaPayload = {
    providerId: 'codex-native',
    primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: '2026-12-08T22:00:00.000Z' },
    secondary: { usedPercent: 88, windowDurationMins: 10080, resetsAt: '2026-12-14T22:00:00.000Z' },
    planType: 'plus',
    updatedAt: '2026-12-08T10:30:00.000Z',
  }
  const exhaustedElement = composer.component({ useProjection, t })
  const stop = capturedSubscribe(() => {})
  await new Promise((resolve) => setImmediate(resolve))
  const exhausted = exhaustedElement.type(exhaustedElement.props)
  assert.ok(hasAttr(exhausted, 'data-demiurge-quota', 'low'), 'a 100% window must read as low')
  // 100% consumed means 0% left: the label has to say so.
  assert.match(textOf(exhausted), /0%/)
  stop()
}

// Remaining bands the user asked for: 100-71 green, 70-31 amber, 30 and below red.
// Each window is banded on its own, so a full 5h next to an empty 7d shows both.
for (const [remaining, band] of [[100, "ok"], [71, "ok"], [70, "warn"], [31, "warn"], [30, "low"], [0, "low"]]) {
  quotaPayload = {
    providerId: "codex-native",
    primary: { usedPercent: 100 - remaining, windowDurationMins: 300, resetsAt: "2026-12-08T22:00:00.000Z" },
    secondary: null,
    planType: "plus",
    updatedAt: "2026-12-08T10:30:00.000Z",
  }
  const bandElement = composer.component({ useProjection, t })
  const stopBand = capturedSubscribe(() => {})
  await new Promise((resolve) => setImmediate(resolve))
  const bandBadge = bandElement.type(bandElement.props)
  assert.equal(bandBadge.props['data-demiurge-quota'], band, `${remaining}% left must band as ${band}`)
  assert.equal(bandBadge.props.children[0].props['data-demiurge-quota-window'], band)
  stopBand()
}

// A snapshot with no usable window must render nothing rather than a broken badge.
{
  quotaPayload = { providerId: 'codex-native', primary: null, secondary: null }
  const emptyElement = composer.component({ useProjection, t })
  const stop = capturedSubscribe(() => {})
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(emptyElement.type(emptyElement.props), null)
  stop()
}

// The unified selector replaces the official model seat, groups every native
// provider under DSH host, and keeps external executable agents separate.
{
  stateSlots.length = 0
  capturedSubscribes.length = 0
  const selector = registrations.find((item) => item.options.name === 'conversation.input.model')
  assert.ok(selector, 'the unified selector must replace the official model seat')
  assert.equal(selector.options.priority, -10)
  assert.equal(registrations.some((item) => item.options.id === 'demiurge-agents'), false,
    'the duplicate composer switcher must be removed')
  const requests = []
  const props = {
    sessionId: 'session-1',
    useProjection: () => ({ next: null, lastUsed: null }),
    t,
    directory,
    load: async () => directorySnapshot,
    select: async (request) => { requests.push(request); directorySnapshot.current = request; return { ok: true } },
  }
  const trigger = render(selector.component, props)
  assert.ok(hasAttr(trigger, 'data-demiurge-unified', 'trigger'))
  assert.match(textOf(trigger), /codex-native/)
  const stop = subscribeAll()
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(agentsPayload.agents.some((agent) => agent.key === 'codex-native'))
  const loadedTrigger = render(selector.component, props)
  findBy(loadedTrigger, (node) => node.props?.['data-demiurge-unified'] === 'trigger').props.onClick()
  const opened = render(selector.component, props)
  const agentFor = (key) => findBy(opened, (node) => node.props?.['data-demiurge-agent'] === key)
  assert.ok(agentFor('dsh-host'))
  assert.ok(agentFor('agy'))
  assert.ok(agentFor('codex-native'))

  agentFor('dsh-host').props.onClick()
  const nativePane = render(selector.component, props)
  assert.ok(findBy(nativePane, (node) => node.props?.['data-demiurge-model'] === 'deepseek-official\0deepseek-v4'))
  assert.equal(findBy(nativePane, (node) => node.props?.['data-demiurge-model'] === 'antigravity\0gemini-x'), undefined,
    'external agents are excluded from the DSH host group')
  assert.equal(findBy(nativePane, (node) => node.props?.['data-demiurge-model'] === 'codex-native\0gpt-6.2-sol'), undefined,
    'the native Codex route is excluded from the DSH host group')

  findBy(nativePane, (node) => node.type === 'button' && textOf(node).includes('Back')).props.onClick()
  const agentsPane = render(selector.component, props)
  findBy(agentsPane, (node) => node.props?.['data-demiurge-agent'] === 'agy').props.onClick()
  const externalPane = render(selector.component, props)
  findBy(externalPane, (node) => node.props?.['data-demiurge-model'] === 'antigravity\0gemini-x').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(requests[0].provider, 'antigravity')
  assert.equal(requests[0].model, 'gemini-x')
  assert.equal(requests[0].reasoningEffort, 'low')
  const effortPane = render(selector.component, props)
  findBy(effortPane, (node) => node.props?.['data-demiurge-effort'] === 'high').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(requests[1].reasoningEffort, 'high')
  stop()
}

// A host with no ACP agents still renders the DSH host group and native Codex route.
{
  stateSlots.length = 0
  capturedSubscribes.length = 0
  const selector = registrations.find((item) => item.options.name === 'conversation.input.model')
  agentsPayload = {
    agents: [{
      key: 'qoder-cn',
      label: 'Qoder CLI CN',
      provider: 'qoder-cn',
      routable: true,
      models: [
        { id: 'mmodel_latest', name: 'MiniMax-M4', badge: '0.00x' },
        { id: 'step-5', name: 'Step-5' },
      ],
    }],
    nativeProviderId: 'codex-native',
  }
  const props = {
    sessionId: 'session-2',
    useProjection: () => ({ next: null, lastUsed: null }),
    t,
    directory,
    load: async () => directorySnapshot,
    select: async () => ({ ok: true }),
  }
  render(selector.component, props)
  const stop = subscribeAll()
  await new Promise((resolve) => setImmediate(resolve))
  const page = render(selector.component, props)
  assert.ok(hasAttr(page, 'data-demiurge-unified', 'trigger'))
  findBy(page, (node) => node.props?.['data-demiurge-unified'] === 'trigger').props.onClick()
  const opened = render(selector.component, props)
  assert.ok(findBy(opened, (node) => node.props?.['data-demiurge-agent'] === 'dsh-host'))
  assert.ok(findBy(opened, (node) => node.props?.['data-demiurge-agent'] === 'qoder-cn'))
  // The agent's price multiplier has to reach the row, and a model without one
  // must not invent it.
  findBy(opened, (node) => node.props?.['data-demiurge-agent'] === 'qoder-cn').props.onClick()
  const modelsPane = render(selector.component, props)
  const rowWithBadge = findBy(modelsPane, (node) => node.props?.['data-demiurge-model'] === 'qoder-cn\0mmodel_latest')
  const rowWithout = findBy(modelsPane, (node) => node.props?.['data-demiurge-model'] === 'qoder-cn\0step-5')
  assert.match(textOf(rowWithBadge), /0\.00x/, 'the multiplier shows next to the model name')
  assert.doesNotMatch(textOf(rowWithout), /x\b/, 'a model without a multiplier shows none')
  stop()
}

// Native catalog failures must surface as errors with Retry, not as an empty list.
{
  stateSlots.length = 0
  capturedSubscribes.length = 0
  const selector = registrations.find((item) => item.options.name === 'conversation.input.model')
  const previous = { status: directorySnapshot.status, error: directorySnapshot.error, groups: directorySnapshot.groups }
  directorySnapshot.status = 'error'
  directorySnapshot.error = 'catalog failed'
  directorySnapshot.groups = []
  const props = {
    sessionId: 'session-error',
    useProjection: () => ({ next: null, lastUsed: null }),
    t,
    directory,
    load: async () => directorySnapshot,
    select: async () => ({ ok: true }),
  }
  render(selector.component, props)
  const stop = subscribeAll()
  await new Promise((resolve) => setImmediate(resolve))
  const page = render(selector.component, props)
  findBy(page, (node) => node.props?.['data-demiurge-unified'] === 'trigger').props.onClick()
  const opened = render(selector.component, props)
  findBy(opened, (node) => node.props?.['data-demiurge-agent'] === 'dsh-host').props.onClick()
  const pane = render(selector.component, props)
  assert.match(textOf(pane), /catalog failed/)
  assert.ok(findBy(pane, (node) => node.type === 'button' && textOf(node) === 'Retry'))
  stop()
  Object.assign(directorySnapshot, previous)
}

// The settings page stages the configured executable list and writes it through
// the revision-fenced form. It lives in the settings dialog's own navigation, so
// the section and its icon must share one id.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  assert.ok(settings, 'the settings section must be registered')
  assert.equal(settings.options.order, 36)
  assert.equal(settings.options.label(), 'Agent providers', 'the navigation row is localized')
  const icon = registrations.find((item) => item.options.name === 'settings.section.icon')
  assert.ok(icon, 'the navigation icon is registered')
  assert.equal(icon.options.id, settings.options.id, 'the icon targets the section id')
  assert.equal(registrations.some((item) => item.options.name === 'plugins.bundle.config'), false,
    'the page is not also mounted on the plugin detail page')
  const props = { form, t }
  formSnapshot.status = 'unavailable'
  const unavailable = render(settings.component, props)
  assert.equal(unavailable.props?.role, 'status', 'a missing namespace reports instead of showing an empty list')
  formSnapshot.status = 'ready'
  render(settings.component, props)
  const page = render(settings.component, props)
  assert.ok(hasAttr(page, 'data-demiurge-settings', 'providers'), 'the page is the provider list + detail pane')
  // Codex is the first pane: its own environment fields, not an ACP row.
  assert.ok(hasAttr(page, 'data-provider-pane', 'codex-native'), 'the native route opens first')
  assert.ok(findBy(page, (node) => node.props?.value === 'Codex'), 'the display name is editable')
  const accountAccess = findBy(page, (node) => node.props?.type === 'checkbox')
  assert.equal(accountAccess.props.checked, true, 'usage access defaults on')
  const agentRow = findBy(page, (node) => node.props?.['data-provider-row'] === 'acp-one')
  assert.ok(agentRow, 'each configured agent is a provider row')
  agentRow.props.onClick()
  const agentPage = render(settings.component, props)
  assert.ok(findBy(agentPage, (node) => node.props?.value === 'ACP One'), 'the configured agent name is staged')
  // The environment block is collapsible and starts closed, so the model list is
  // not pushed down the page by fields that rarely change.
  const envToggle = findBy(agentPage, (node) => node.props?.['data-section-toggle'] === 'env:acp-one')
  assert.ok(envToggle, 'the environment block is collapsible')
  assert.equal(envToggle.props['aria-expanded'], 'false', 'and starts closed')
  assert.equal(findBy(agentPage, (node) => node.props?.value === 'C:\\agent.exe'), undefined,
    'a closed block shows no field')
  envToggle.props.onClick()
  const envOpen = render(settings.component, props)
  const command = findBy(envOpen, (node) => node.props?.value === 'C:\\agent.exe')
  assert.ok(command, 'the executable path is editable once the block is open')
  command.props.onChange({ target: { value: 'C:\\new-agent.exe' } })
  const edited = render(settings.component, props)
  const save = findBy(edited, (node) => node.type === 'button' && textOf(node) === 'Save')
  assert.ok(save, 'the staged list can be saved')
  formSnapshot.revision = 2
  let resolveSave
  mutationDeferred = new Promise((resolve) => { resolveSave = resolve })
  save.props.onClick()
  const savingPage = render(settings.component, props)
  assert.equal(findBy(savingPage, (node) => node.props?.value === 'C:\\new-agent.exe').props.disabled, true,
    'fields are read-only while the save is in flight')
  resolveSave(true)
  await new Promise((resolve) => setImmediate(resolve))
  mutationDeferred = null
  assert.equal(formMutations.length, 1)
  assert.equal(formMutations[0].revision, 1)
  assert.equal(formMutations[0].ops[0].op, 'set')
  assert.equal(formMutations[0].ops[0].path[0], 'agents')
  assert.equal(formMutations[0].ops[0].value[0].command, 'C:\\new-agent.exe')

  formSnapshot.value.agents[0].command = 'C:\\new-agent.exe'
  render(settings.component, props)
  findBy(render(settings.component, props), (node) => node.props?.value === 'C:\\new-agent.exe')
    .props.onChange({ target: { value: 'C:\\newer-agent.exe' } })
  const retryPage = render(settings.component, props)
  formSnapshot.revision = 3
  mutationDeferred = Promise.resolve(false)
  findBy(retryPage, (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(formMutations[1].revision, 2, 'the first retry uses the last accepted revision')

  render(settings.component, props)
  mutationDeferred = Promise.resolve(true)
  findBy(render(settings.component, props), (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  mutationDeferred = null
  assert.equal(formMutations[2].revision, 3, 'the next retry uses the recovered revision')
}

// The delete control sits in the corner of every card instead of the detail
// pane, the Codex route included: it is an external CLI this plugin starts, so
// its cross unregisters the route on 保存 and the strip offers it back.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  formSnapshot.value = {
    ...formSnapshot.value,
    agents: [{ id: 'acp-one', name: 'ACP One', command: 'C:\\agent.exe', args: [], env: {}, models: [], enabled: true }],
  }
  // The draft is filled by an effect, so the strip needs the render after it.
  render(settings.component, props)
  const page = render(settings.component, props)
  assert.ok(findBy(page, (node) => node.props?.['data-provider-remove'] === 'codex-native'),
    'the Codex card carries its own delete control')
  const remove = findBy(page, (node) => node.props?.['data-provider-remove'] === 'acp-one')
  assert.ok(remove, 'each agent card carries its own delete control')
  assert.equal(textOf(remove), '\u00d7', 'the control is a plain cross')
  remove.props.onClick()
  const after = render(settings.component, props)
  assert.equal(findBy(after, (node) => node.props?.['data-provider-row'] === 'acp-one'), undefined,
    'clicking it drops that agent from the staged list')
  assert.ok(hasAttr(after, 'data-provider-pane', 'codex-native'), 'and the pane falls back to the Codex route')

  // Deleting Codex leaves the strip and offers a way back before anything is
  // written, and 保存 is what unregisters the route.
  findBy(render(settings.component, props), (node) => node.props?.['data-provider-remove'] === 'codex-native')
    .props.onClick()
  const removed = render(settings.component, props)
  assert.equal(findBy(removed, (node) => node.props?.['data-provider-row'] === 'codex-native'), undefined,
    'the Codex card leaves the strip')
  const restore = findBy(removed, (node) => node.props?.['data-provider-restore'] === 'codex-native')
  assert.ok(restore, 'and the strip offers the route back')
  restore.props.onClick()
  assert.ok(findBy(render(settings.component, props), (node) => node.props?.['data-provider-row'] === 'codex-native'),
    'restoring brings the card back without a save')
  findBy(render(settings.component, props), (node) => node.props?.['data-provider-remove'] === 'codex-native')
    .props.onClick()
  const staged = render(settings.component, props)
  const before = formMutations.length
  mutationDeferred = Promise.resolve(true)
  findBy(staged, (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
  await new Promise((resolve) => setImmediate(resolve))
  mutationDeferred = null
  assert.equal(formMutations[before]?.ops.find((op) => op.path[0] === 'codexEnabled')?.value, false,
    'saving writes the route off, which unregisters it')
}

// The per-model editor: opening a route shows its last fetched list without
// starting the agent, the button fetches that route only, a model starts as one
// collapsed line, the caret opens its parameters, and the switch decides whether
// the picker offers the model at all.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  // The provider strip is built from the draft agents, so an ACP route has to
  // exist before its pane can be selected.
  formSnapshot.value = {
    ...formSnapshot.value,
    agents: [{
      id: 'minimax-code',
      name: 'MiniMax Code',
      command: 'mcode',
      args: ['acp'],
      env: {},
      models: [],
      enabled: true,
    }],
    codexBin: null,
    codexHome: null,
    codexArgs: [],
    codexEnv: {},
    accountAccess: true,
    displayName: 'Codex',
  }
  const routes = {
    'codex-native': {
      provider: 'codex-native',
      editable: [],
      models: [{
        id: 'gpt-6.2-sol',
        name: 'GPT-6.2 Sol',
        official: { contextWindow: 258_400, image: true, reasoningEfforts: ['low', 'high'] },
        override: {},
        effective: { contextWindow: 258_400, image: true },
        applied: [],
        contextSource: 'plugin-default',
      }],
    },
    'minimax-code': {
      provider: 'minimax-code',
      editable: ['contextWindow', 'image', 'reasoningEfforts'],
      models: [{
        id: 'minimax/MiniMax-M4',
        name: 'M4',
        official: { contextWindow: 400_000, image: true, reasoningEfforts: ['default', 'low', 'medium'] },
        override: {},
        effective: { contextWindow: 400_000, image: true },
        applied: [],
        contextSource: 'agent',
      }, {
        id: 'minimax/MiniMax-M3',
        name: 'M3',
        official: { contextWindow: 200_000, image: false, reasoningEfforts: ['default', 'high'] },
        override: {},
        effective: { contextWindow: 200_000, image: false },
        applied: [],
        contextSource: 'agent',
      }],
    },
  }
  const requests = []
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url) => {
      const text = String(url)
      if (!text.includes('/api/demiurge/models')) return { ok: true, json: async () => quotaPayload }
      requests.push(text)
      const provider = new URL(text, 'http://demiurge.local').searchParams.get('provider')
      const cached = text.includes('cached=1')
      const route = routes[provider]
      return {
        ok: true,
        json: async () => ({
          providers: route ? [route] : [],
          cached,
          at: cached ? '2026-12-13T00:00:00.000Z' : '2026-12-13T01:00:00.000Z',
        }),
      }
    },
  }
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  const collectRows = (node, attr, found = []) => {
    if (!node || typeof node !== 'object') return found
    if (Array.isArray(node)) { node.forEach((child) => collectRows(child, attr, found)); return found }
    if (node.props?.[attr] !== undefined) found.push(node)
    return collectRows(node.props?.children, attr, found)
  }
  try {
    render(settings.component, props)
    await tick()
    const page = render(settings.component, props)
    assert.ok(requests.some((url) => url.includes('provider=codex-native') && url.includes('cached=1')),
      'opening the page reads the last fetched list instead of starting the agent')
    assert.ok(findBy(page, (node) => node.props?.['data-model-row'] === 'codex-native/gpt-6.2-sol'),
      'a cached list renders one row per model instead of blanking the panel')
    assert.equal(findBy(page, (node) => node.props?.['data-model-readonly'] === 'codex-native'), undefined,
      'a model starts collapsed, so no parameter shows until its caret is used')

    // The button fetches the route on screen, and only that route.
    requests.length = 0
    findBy(page, (node) => node.props?.['data-model-fetch'] === 'codex-native').props.onClick()
    await tick()
    assert.deepEqual(requests, ['/api/demiurge/models?provider=codex-native'],
      'the fetch button asks for this route only, and live')

    findBy(render(settings.component, props), (node) => node.props?.['data-model-toggle'] === 'codex-native/gpt-6.2-sol').props.onClick()
    const expanded = render(settings.component, props)
    assert.ok(findBy(expanded, (node) => node.props?.['data-model-readonly'] === 'codex-native'),
      'opening a route with no writable field shows the catalog as read-only')
    assert.ok(!findBy(expanded, (node) => node.type === 'input'
      && typeof node.props?.placeholder === 'string' && node.props.placeholder.startsWith('258400')),
      'and offers no context-window input, because the CLI cannot be told to change it')

    // The ACP route can be told: its three wire-backed fields render as inputs.
    requests.length = 0
    findBy(expanded, (node) => node.props?.['data-provider-row'] === 'minimax-code').props.onClick()
    render(settings.component, props)
    await tick()
    const acp = render(settings.component, props)
    assert.ok(requests.some((url) => url.includes('provider=minimax-code') && url.includes('cached=1')),
      'switching routes reads that route from the cache, not from the agent')
    assert.ok(findBy(acp, (node) => node.props?.['data-model-row'] === 'minimax-code/minimax/MiniMax-M4'),
      'selecting the ACP route renders its model row')
    findBy(acp, (node) => node.props?.['data-model-toggle'] === 'minimax-code/minimax/MiniMax-M4').props.onClick()
    const acpOpen = render(settings.component, props)
    const acpWindow = findBy(acpOpen, (node) => typeof node.props?.placeholder === 'string' && node.props.placeholder.startsWith('400000'))
    assert.ok(acpWindow, 'the ACP context window input carries the agent-reported number')
    assert.match(acpWindow.props.placeholder, /400000 · agent/,
      'and says the number is the agent\'s own, not the plugin default')
    assert.ok(findBy(acpOpen, (node) => node.type === 'select' && node.props?.value === 'official'),
      'image support starts at the agent value')

    // Arrows reorder the list; the order is saved and applies to the picker too.
    const moveDown = findBy(acpOpen, (node) => node.props?.['data-model-down'] === 'minimax-code/minimax/MiniMax-M4')
    assert.equal(moveDown.props.disabled, false, 'a non-last model can move down')
    moveDown.props.onClick()
    const reordered = render(settings.component, props)
    assert.deepEqual(collectRows(reordered, 'data-model-row').map((node) => node.props['data-model-row']),
      ['minimax-code/minimax/MiniMax-M3', 'minimax-code/minimax/MiniMax-M4'],
      'moving a model down swaps it with its neighbour')
    assert.equal(findBy(reordered, (node) => node.props?.['data-model-up'] === 'minimax-code/minimax/MiniMax-M3')
      .props.disabled, true, 'the first model cannot move up')
    assert.equal(findBy(reordered, (node) => node.props?.['data-model-down'] === 'minimax-code/minimax/MiniMax-M4')
      .props.disabled, true, 'the last model cannot move down')

    // Switching a model off is saved as a deactivation, not as an override.
    const toggle = findBy(reordered, (node) => node.props?.['data-model-active-toggle'] === 'minimax-code/minimax/MiniMax-M4')
    assert.equal(toggle.props.checked, true, 'a model is active until it is switched off')
    toggle.props.onChange({ target: { checked: false } })
    const switched = render(settings.component, props)
    assert.equal(findBy(switched, (node) => node.props?.['data-model-row'] === 'minimax-code/minimax/MiniMax-M4')
      .props['data-model-active'], 'false', 'the row reads as deactivated')

    // One button switches the whole route: with one model off it enables all,
    // then turns into the all-off switch.
    const toggleAll = findBy(switched, (node) => node.props?.['data-model-toggle-all'] === 'minimax-code')
    assert.equal(textOf(toggleAll), 'Enable all', 'a partially active route offers to enable all')
    toggleAll.props.onClick()
    const allOn = render(settings.component, props)
    assert.equal(findBy(allOn, (node) => node.props?.['data-model-active-toggle'] === 'minimax-code/minimax/MiniMax-M4')
      .props.checked, true, 'enabling all switches every model on')
    assert.equal(findBy(allOn, (node) => node.props?.['data-model-active-toggle'] === 'minimax-code/minimax/MiniMax-M3')
      .props.checked, true, 'including the ones that were already active')
    const allOnButton = findBy(allOn, (node) => node.props?.['data-model-toggle-all'] === 'minimax-code')
    assert.equal(textOf(allOnButton), 'Disable all', 'the same button now offers to disable all')
    allOnButton.props.onClick()
    const allOff = render(settings.component, props)
    assert.equal(findBy(allOff, (node) => node.props?.['data-model-row'] === 'minimax-code/minimax/MiniMax-M4')
      .props['data-model-active'], 'false', 'disabling all switches every model off')
    assert.equal(findBy(allOff, (node) => node.props?.['data-model-row'] === 'minimax-code/minimax/MiniMax-M3')
      .props['data-model-active'], 'false', 'both rows read as deactivated')

    const before = formMutations.length
    findBy(allOff, (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
    await tick()
    const ops = formMutations[before]?.ops ?? []
    assert.deepEqual(ops.find((op) => op.path[0] === 'modelDisabled')?.value,
      { 'minimax-code': ['minimax/MiniMax-M3', 'minimax/MiniMax-M4'] }, 'saving records the deactivated models')
    assert.deepEqual(ops.find((op) => op.path[0] === 'modelOrder')?.value,
      { 'minimax-code': ['minimax/MiniMax-M3', 'minimax/MiniMax-M4'] }, 'saving records the custom order')
  } finally {
    globalThis.window = previousWindow
  }
}

// The card a turn draws for a delegation, and the panel below the host's own
// subagent catalog: who created the subagent, what state it is in, and the
// session detail an agent that exposes one can show.
{
  const subagentText = '[acp subagent] ACP One → explore · running · background\nread package.json'
  const subagentElement = reasoning.component({
    rawText: subagentText,
    text: subagentText,
    running: false,
    t,
    renderFactorySlot: () => null,
  })
  const subagentCard = subagentElement.type(subagentElement.props)
  assert.ok(hasAttr(subagentCard, 'data-demiurge-subagent-card', 'running'))
  assert.match(textOf(subagentCard), /ACP One → explore/)
  assert.match(textOf(subagentCard), /Running/)
  assert.match(textOf(subagentCard), /background/)
  assert.match(textOf(subagentCard), /read package.json/)

  const panel = registrations.find((item) => item.options.name === 'conversation.session.panel.section')
  assert.ok(panel, 'the panel is registered on the DSH 0.4 session panel section slot')
  assert.equal(panel.options.id, 'demiurge-subagents')
  assert.equal(typeof panel.options.label, 'function', 'section slot must declare a label function')

  const subagentsPayload = {
    subagents: [{
      id: 'sub-1',
      sessionId: 'session-1',
      provider: 'acp-one',
      providerName: 'ACP One',
      agentName: 'explore',
      task: 'read package.json',
      prompt: 'read package.json and report its name',
      status: 'running',
      background: true,
      createdAtMs: 1_000,
      updatedAtMs: 4_000,
      transcript: 'available',
      result: null,
      activity: [{ name: 'read', status: 'completed', at: 2_000 }],
    }],
  }
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url) => {
      const text = String(url)
      if (!text.includes('/subagents')) return { ok: true, json: async () => quotaPayload }
      return {
        ok: true,
        json: async () => (text.includes('id=')
          ? {
            transcript: {
              available: true,
              updates: [
                { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'read package.json' } },
                { sessionUpdate: 'tool_call', title: 'read', status: 'completed' },
                { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'name: probe' } },
              ],
            },
          }
          : subagentsPayload),
      }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  try {
    stateSlots.length = 0
    assert.equal(render(panel.component, { sessionId: 'session-1', t }), null, 'nothing is drawn before the list arrives')
    await new Promise((resolve) => setTimeout(resolve, 10))
    const collapsed = render(panel.component, { sessionId: 'session-1', t })
    assert.ok(hasAttr(collapsed, 'data-demiurge-subagent', 'sub-1'))
    assert.match(textOf(collapsed), /ACP One → explore/)
    assert.match(textOf(collapsed), /Running/)

    const row = findBy(collapsed, (node) => node.type === 'button' && node.props?.['aria-expanded'] === false)
    assert.ok(row, 'a subagent row opens on click')
    row.props.onClick()
    const expanded = render(panel.component, { sessionId: 'session-1', t })
    assert.match(textOf(expanded), /Created by: ACP One/)
    assert.match(textOf(expanded), /read package.json and report its name/, 'the detail shows the prompt it was given')

    const detailButton = findBy(expanded, (node) => node.type === 'button' && textOf(node) === 'View session')
    assert.ok(detailButton, 'an agent that exposes the subagent session offers to read it')
    detailButton.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 10))
    const withTranscript = render(panel.component, { sessionId: 'session-1', t })
    assert.ok(findBy(withTranscript, (node) => node.props?.['data-demiurge-subagent-transcript'] === 'sub-1'))
    assert.match(textOf(withTranscript), /name: probe/)
    assert.match(textOf(withTranscript), /\[read · completed\]/)
  } finally {
    globalThis.window = previousWindow
  }
}

// The MCP tab lists every server with one tick box per target underneath it: a
// ticked box means the server is written into that agent's own configuration,
// and the agents the variant came from start ticked. The tab is full width and
// never lists an agent sidebar.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  const mcpPayload = {
    targets: [
      { id: 'dsh', label: 'DSH', path: 'C:\\Users\\me\\.dsh\\profiles\\desktop\\cordis.patch.yml', available: true },
      { id: 'codex', label: 'Codex', path: 'C:\\Users\\me\\.codex\\config.toml', available: true },
      { id: 'claude', label: 'Claude Code', path: 'C:\\Users\\me\\.claude.json', available: false, error: 'not installed' },
    ],
    servers: [
      {
        key: 'zotero:aaa', id: 'zotero', hash: 'aaa', type: 'stdio', summary: 'uvx', argCount: 2, envKeys: ['ZOTERO_KEY'],
        sources: [{ target: 'codex', enabled: true }],
        cells: { dsh: { state: 'absent' }, codex: { state: 'enabled' }, claude: { state: 'unavailable' } },
      },
      {
        key: 'zotero:bbb', id: 'zotero', hash: 'bbb', type: 'http', summary: 'https://example.test/mcp',
        sources: [{ target: 'dsh', enabled: true }],
        cells: { dsh: { state: 'enabled' }, codex: { state: 'conflict' }, claude: { state: 'unavailable' } },
      },
    ],
    inject: {
      targets: {
        dsh: { applicable: false, agentId: null },
        codex: { applicable: true, agentId: null },
        claude: { applicable: false, agentId: null },
      },
      selected: { codex: ['zotero:aaa'] },
    },
  }
  const posts = []
  const toolsPosts = []
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url, init) => {
      const text = String(url)
      if (text.includes('/mcp/inject')) {
        posts.push(JSON.parse(init.body))
        return { ok: true, json: async () => ({ target: 'codex', key: 'zotero:bbb', enabled: true, selected: ['zotero:bbb'] }) }
      }
      if (text.includes('/mcp/sync')) {
        posts.push(JSON.parse(init.body))
        return { ok: true, json: async () => ({ target: 'codex', id: 'zotero', hash: 'bbb', changed: true }) }
      }
      if (text.includes('/mcp/tools')) {
        toolsPosts.push(JSON.parse(init.body))
        return {
          ok: true,
          json: async () => ({
            ok: true, key: 'zotero:bbb', id: 'zotero', source: 'dsh',
            tools: ['mcp__zotero__search', 'mcp__zotero__get_note'], count: 2, at: '2026-12-17T00:00:00.000Z',
          }),
        }
      }
      if (text.includes('/api/demiurge/mcp/hub')) {
        return {
          ok: true,
          json: async () => ({
            hubUrl: 'http://127.0.0.1:43210/mcp/hub',
            activeConnections: 1,
            totalSharedTools: 2,
            dshRegisteredTools: 2,
            targets: [
              { id: 'dsh', label: 'DSH', installed: true, applicable: true },
              { id: 'codex', label: 'Codex', installed: true, applicable: true },
              { id: 'claude', label: 'Claude Code', installed: false, applicable: false },
            ],
            servers: [
              {
                key: 'zotero:aaa',
                id: 'zotero',
                hash: 'aaa',
                isCustom: false,
                type: 'stdio',
                summary: 'uvx',
                sources: [{ target: 'codex', enabled: true }],
                config: { enabled: true, targets: ['dsh'], disabledTools: [], mode: 'hub', takeoverSource: false },
                runtime: { status: 'connected', toolCount: 2, tools: [{ name: 'search', description: '' }], latencyMs: 12, error: null },
              },
            ],
          }),
        }
      }
      if (text.includes('/api/demiurge/mcp')) return { ok: true, json: async () => mcpPayload }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const collect = (node, attr, found = []) => {
    if (!node || typeof node !== 'object') return found
    if (Array.isArray(node)) { node.forEach((child) => collect(child, attr, found)); return found }
    if (node.props?.[attr] !== undefined) found.push(node)
    return collect(node.props?.children, attr, found)
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  const openMcpTab = async () => {
    findBy(render(settings.component, props), (node) => node.props?.['data-settings-tab'] === 'mcp').props.onClick()
    render(settings.component, props)
    await tick()
    render(settings.component, props)
    await tick()
    return render(settings.component, props)
  }
  try {
    render(settings.component, props)
    await tick()
    const providersPage = render(settings.component, props)
    assert.equal(findBy(providersPage, (node) => node.props?.['data-mcp-list'] === 'true'), undefined,
      'the server list is not on the providers tab')

    const collapsed = await openMcpTab()
    assert.ok(findBy(collapsed, (node) => node.props?.['data-mcp-list'] === 'true'), 'the server list is on the MCP tab')
    assert.deepEqual(collect(collapsed, 'data-mcp-mode').map((node) => node.props['data-mcp-mode']), ['hub', 'write'],
      'unified hub is the first mode tab and write config is kept as advanced')
    assert.equal(findBy(collapsed, (node) => node.props?.['data-mcp-mode'] === 'hub').props['aria-selected'], 'true',
      'hub is the default mode')
    assert.match(textOf(collapsed), /Hub 运行中/, 'hub status bar renders loopback state')
    assert.match(textOf(collapsed), /Codex（原生已有）/, 'source-self target is marked as already native')
    assert.equal(findBy(collapsed, (node) => node.props?.['data-provider-row'] !== undefined), undefined,
      'the MCP tab has no agent list')

    assert.deepEqual(toolsPosts, [], 'hub mode does not trigger legacy write-mode stdio MCP tool probes')
    // Switch to advanced write mode to verify legacy config sync, tools probe, and conflict guard stay intact.
    findBy(collapsed, (node) => node.props?.['data-mcp-mode'] === 'write').props.onClick()
    render(settings.component, props)
    await tick()
    render(settings.component, props)
    await tick()
    const writeCollapsed = render(settings.component, props)
    assert.deepEqual(toolsPosts, [{ keys: ['zotero:bbb', 'zotero:aaa'], refresh: false }],
      'one background tools probe per MCP name, trying the DSH/HTTP definition first')
    const groupTools = findBy(writeCollapsed, (node) => node.props?.['data-mcp-tools-toggle'] === 'zotero')
    assert.ok(groupTools, 'the MCP group shows a tools summary below its name')
    assert.match(textOf(groupTools), /2 tools/, 'the tools summary displays the detected count under the name')
    assert.equal(findBy(writeCollapsed, (node) => node.props?.['data-mcp-tools-count'] === '2')?.props['data-mcp-tools-count'], '2')
    assert.equal(findBy(writeCollapsed, (node) => node.props?.['data-mcp-tools-panel'] === 'zotero'), undefined,
      'the tool chips stay collapsed until the arrow is pressed')
    groupTools.props.onClick()
    const toolsOpen = render(settings.component, props)
    assert.deepEqual(collect(toolsOpen, 'data-mcp-tool').map((node) => node.props['data-mcp-tool']),
      ['mcp__zotero__search', 'mcp__zotero__get_note'], 'the arrow expands this MCP server\'s tool collection')
    assert.equal(findBy(toolsOpen, (node) => node.props?.['data-mcp-tools-toggle'] === 'zotero').props['aria-expanded'], 'true')
    assert.match(findBy(toolsOpen, (node) => node.props?.['data-mcp-tools-toggle'] === 'zotero').props.title,
      /DSH definition/, 'the tooltip names which source definition answered')
    // Same-name variants share one collapsed card that names its source agents.
    assert.deepEqual(collect(writeCollapsed, 'data-mcp-row'), [], 'same-name variants start collapsed')
    const groupHead = findBy(writeCollapsed, (node) => node.props?.['data-mcp-group-toggle'] === 'zotero')
    assert.equal(groupHead.props['aria-expanded'], 'false', 'a duplicate group starts collapsed')
    assert.match(textOf(groupHead), /From DSH, Codex/, 'a group names the agents it comes from')
    groupHead.props.onClick()
    const writePage = render(settings.component, props)
    assert.deepEqual(collect(writePage, 'data-mcp-row').map((node) => node.props['data-mcp-row']),
      ['zotero:aaa', 'zotero:bbb'], 'expanding the group shows one card per source definition')
    assert.match(textOf(findBy(writePage, (node) => node.props?.['data-mcp-source'] === 'zotero:aaa')), /From Codex/,
      'each source definition names its agent')
    assert.match(textOf(findBy(writePage, (node) => node.props?.['data-mcp-source'] === 'zotero:bbb')), /From DSH/)
    // Writing configuration lists only installed agents.
    assert.deepEqual(collect(writePage, 'data-mcp-toggle').map((node) => node.props['data-mcp-toggle']),
      ['zotero:aaa:dsh', 'zotero:aaa:codex', 'zotero:bbb:dsh', 'zotero:bbb:codex'],
      'an agent that is not installed is not listed')
    // The agents a variant came from are ticked without the user doing anything.
    assert.equal(findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'zotero:aaa:codex').props.checked, true,
      'the agent a server came from starts ticked')
    assert.equal(findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'zotero:bbb:dsh').props.checked, true)
    assert.equal(findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'zotero:aaa:dsh').props.checked, false,
      'a target without the server starts unticked')
    assert.match(textOf(writePage), /uvx/, 'a card shows the redacted summary')
    assert.equal(collect(writePage, 'data-mcp-tool').length, 2, 'expanded tool chips stay available in write mode')

    // Ticking a target writes that server into it.
    findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'zotero:aaa:dsh')
      .props.onChange({ target: { checked: true } })
    await tick()
    assert.deepEqual(posts, [{ target: 'dsh', id: 'zotero', hash: 'aaa', enabled: true, overwrite: false }],
      'ticking a target posts the variant it names, never a spec of its own')

    // A same-name conflict stays locked until overwriting is allowed.
    posts.length = 0
    const conflict = findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'zotero:bbb:codex')
    assert.equal(conflict.props.disabled, true, 'a conflict box starts locked')
    conflict.props.onChange({ target: { checked: true } })
    await tick()
    assert.equal(posts.length, 0, 'a locked conflict box writes nothing')

    findBy(writePage, (node) => node.props?.['data-mcp-overwrite'] === 'true')
      .props.onChange({ target: { checked: true } })
    const allowed = render(settings.component, props)
    const unlocked = findBy(allowed, (node) => node.props?.['data-mcp-toggle'] === 'zotero:bbb:codex')
    assert.equal(unlocked.props.disabled, false, 'allowing overwrites unlocks the conflict box')
    unlocked.props.onChange({ target: { checked: true } })
    await tick()
    assert.deepEqual(posts, [{ target: 'codex', id: 'zotero', hash: 'bbb', enabled: true, overwrite: true }],
      'an unlocked conflict writes the variant over the same-name entry')

    // An unavailable target is not rendered at all.
    assert.equal(findBy(allowed, (node) => node.props?.['data-mcp-toggle'] === 'zotero:aaa:claude'), undefined,
      'an unavailable target is not listed in write mode')

    // Switching back to Hub mode verifies unified matrix stays available without overwrite switch.
    posts.length = 0
    findBy(allowed, (node) => node.props?.['data-mcp-mode'] === 'hub').props.onClick()
    const hubAgain = render(settings.component, props)
    assert.equal(findBy(hubAgain, (node) => node.props?.['data-mcp-overwrite'] === 'true'), undefined,
      'hub mode has no overwrite switch')
    assert.match(textOf(hubAgain), /Hub 运行中/, 'hub view stays intact after switching tabs')

    // A plugin reload keeps the old <style> tag; a render refreshes its text so
    // the new layout rules apply without a full page refresh.
    {
      const stale = { textContent: '.dshdm-mcpGroup{display:flex;flex-direction:column;gap:10px}' }
      const previousHead = globalThis.document.head
      globalThis.document.head = {
        querySelector: (selector) => selector === 'style[data-plugin="dsh-demiurge-settings"]' ? stale : null,
      }
      try {
        render(settings.component, props)
        assert.match(stale.textContent, /\.dshdm-mcpGroup\{display:flex;flex-direction:column;overflow:hidden/,
          'an existing style tag is refreshed on render')
        assert.match(stale.textContent, /\.dshdm-mcpMeta\{[^}]*overflow-wrap:anywhere/,
          'the refreshed style also wraps long MCP descriptions inside their card')
      } finally {
        globalThis.document.head = previousHead
      }
    }

    // Saving the providers tab still never writes a mirror selection.
    findBy(render(settings.component, props), (node) => node.props?.['data-settings-tab'] === 'providers').props.onClick()
    const before = formMutations.length
    const providersAgain = render(settings.component, props)
    findBy(providersAgain, (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
    await new Promise((resolve) => setImmediate(resolve))
    const ops = formMutations[before]?.ops ?? []
    assert.ok(!ops.some((op) => String(op.path[0]).startsWith('reverseTools')),
      'the settings form no longer writes a tool mirror selection')
  } finally {
    globalThis.window = previousWindow
  }
}

// MCP cards move with the same up/down arrows as models; the order is saved and
// applied to the list, and a dirty MCP tab offers Save even though it shows no
// other form field.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  formSnapshot.value = { ...formSnapshot.value, mcpOrder: [] }
  const card = (id, hash) => ({
    key: `${id}:${hash}`, id, hash, type: 'stdio', summary: 'uvx',
    sources: [{ target: 'codex', enabled: true }],
    cells: { codex: { state: 'enabled' } },
  })
  const mcpPayload = {
    targets: [{ id: 'codex', label: 'Codex', path: 'C:\\\\codex.toml', available: true }],
    servers: [card('alpha', 'aaa'), card('beta', 'bbb'), card('gamma', 'ccc')],
    inject: { targets: { codex: { applicable: true, agentId: null } }, selected: {} },
  }
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url) => {
      const text = String(url)
      if (text.includes('/api/demiurge/mcp/hub')) {
        return {
          ok: true,
          json: async () => ({
            hubUrl: 'http://127.0.0.1:43210/mcp/hub',
            activeConnections: 1,
            totalSharedTools: 2,
            dshRegisteredTools: 2,
            targets: [
              { id: 'dsh', label: 'DSH', installed: true, applicable: true },
              { id: 'codex', label: 'Codex', installed: true, applicable: true },
              { id: 'claude', label: 'Claude Code', installed: false, applicable: false },
            ],
            servers: [
              {
                key: 'zotero:aaa',
                id: 'zotero',
                hash: 'aaa',
                isCustom: false,
                type: 'stdio',
                summary: 'uvx',
                sources: [{ target: 'codex', enabled: true }],
                config: { enabled: true, targets: ['dsh'], disabledTools: [], mode: 'hub', takeoverSource: false },
                runtime: { status: 'connected', toolCount: 2, tools: [{ name: 'search', description: '' }], latencyMs: 12, error: null },
              },
            ],
          }),
        }
      }
      if (text.includes('/api/demiurge/mcp')) return { ok: true, json: async () => mcpPayload }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const collect = (node, attr, found = []) => {
    if (!node || typeof node !== 'object') return found
    if (Array.isArray(node)) { node.forEach((child) => collect(child, attr, found)); return found }
    if (node.props?.[attr] !== undefined) found.push(node)
    return collect(node.props?.children, attr, found)
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  try {
    render(settings.component, props)
    await tick()
    findBy(render(settings.component, props), (node) => node.props?.['data-settings-tab'] === 'mcp').props.onClick()
    findBy(render(settings.component, props), (node) => node.props?.['data-mcp-mode'] === 'write').props.onClick()
    render(settings.component, props)
    await tick()
    const page = render(settings.component, props)
    assert.deepEqual(collect(page, 'data-mcp-row').map((node) => node.props['data-mcp-row']),
      ['alpha:aaa', 'beta:bbb', 'gamma:ccc'], 'servers start in backend order')
    assert.equal(findBy(page, (node) => node.props?.['data-mcp-up'] === 'alpha').props.disabled, true,
      'the first MCP card cannot move up')
    assert.equal(findBy(page, (node) => node.props?.['data-mcp-down'] === 'gamma').props.disabled, true,
      'the last MCP card cannot move down')

    findBy(page, (node) => node.props?.['data-mcp-down'] === 'alpha').props.onClick()
    const moved = render(settings.component, props)
    assert.deepEqual(collect(moved, 'data-mcp-row').map((node) => node.props['data-mcp-row']),
      ['beta:bbb', 'alpha:aaa', 'gamma:ccc'], 'moving a card down swaps it with its neighbour')
    assert.equal(findBy(moved, (node) => node.props?.['data-mcp-up'] === 'beta').props.disabled, true,
      'the card that moved to the top can no longer move up')

    const before = formMutations.length
    const save = findBy(moved, (node) => node.type === 'button' && textOf(node) === 'Save')
    assert.ok(save, 'a dirty MCP tab offers Save')
    save.props.onClick()
    await tick()
    const ops = formMutations[before]?.ops ?? []
    assert.deepEqual(ops.find((op) => op.path[0] === 'mcpOrder')?.value, ['beta', 'alpha', 'gamma'],
      'saving records the MCP order')
  } finally {
    globalThis.window = previousWindow
  }
}

// A failed write is shown and the matrix is read again, so the page never
// keeps a cell it could not write.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  const mcpPayload = {
    targets: [{ id: 'codex', label: 'Codex', path: 'C:\\codex.toml', available: true }],
    servers: [{
      key: 'exa:aaa', id: 'exa', hash: 'aaa', type: 'http', summary: 'https://exa.test/mcp',
      sources: [{ target: 'codex', enabled: true }],
      cells: { codex: { state: 'enabled' } },
    }],
  }
  let reads = 0
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url, init) => {
      const text = String(url)
      if (text.includes('/mcp/sync')) {
        return { ok: false, status: 400, json: async () => ({ error: 'target agent is not installed' }) }
      }
      if (text.includes('/api/demiurge/mcp')) { reads++; return { ok: true, json: async () => mcpPayload } }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  try {
    render(settings.component, props)
    await tick()
    findBy(render(settings.component, props), (node) => node.props?.['data-settings-tab'] === 'mcp').props.onClick()
    findBy(render(settings.component, props), (node) => node.props?.['data-mcp-mode'] === 'write').props.onClick()
    render(settings.component, props)
    await tick()
    const page = render(settings.component, props)
    assert.match(textOf(findBy(page, (node) => node.props?.['data-mcp-row'] === 'exa:aaa')), /From Codex/,
      'a server with no duplicate names its source')
    const before = reads
    findBy(page, (node) => node.props?.['data-mcp-toggle'] === 'exa:aaa:codex')
      .props.onChange({ target: { checked: false } })
    await tick()
    const after = render(settings.component, props)
    const error = findBy(after, (node) => node.props?.['data-mcp-error'] === 'true')
    assert.ok(error, 'a rejected write is reported')
    assert.match(textOf(error), /target agent is not installed/)
    assert.ok(reads > before, 'the matrix is read again after a failed write')
  } finally {
    globalThis.window = previousWindow
  }
}

// A model the settings page switched off must not be offered by the picker,
// for an external agent or for a native group.
{
  stateSlots.length = 0
  capturedSubscribes.length = 0
  const selector = registrations.find((item) => item.options.name === 'conversation.input.model')
  const disabledPayload = {
    disabled: { 'qoder-cn': ['step-5'], 'deepseek-official': ['deepseek-v4'] },
    order: { 'qoder-cn': ['step-5', 'mmodel_other', 'mmodel_latest'] },
  }
  agentsPayload = {
    nativeProviderId: 'codex-native',
    agents: [{
      key: 'qoder-cn',
      label: 'Qoder CLI CN',
      provider: 'qoder-cn',
      routable: true,
      models: [
        { id: 'mmodel_latest', name: 'MiniMax-M4' },
        { id: 'step-5', name: 'Step-5' },
        { id: 'mmodel_other', name: 'MiniMax-M3' },
      ],
    }],
  }
  const previousWindow = globalThis.window
  globalThis.window = {
    ...previousWindow,
    fetch: async (url) => {
      const text = String(url)
      if (text.includes('/models/disabled')) return { ok: true, json: async () => disabledPayload }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
  }
  const collectRows = (node, attr, found = []) => {
    if (!node || typeof node !== 'object') return found
    if (Array.isArray(node)) { node.forEach((child) => collectRows(child, attr, found)); return found }
    if (node.props?.[attr] !== undefined) found.push(node)
    return collectRows(node.props?.children, attr, found)
  }
  try {
    const props = {
      sessionId: 'session-disabled',
      useProjection: () => ({ next: null, lastUsed: null }),
      t,
      directory,
      load: async () => directorySnapshot,
      select: async () => ({ ok: true }),
    }
    render(selector.component, props)
    const stop = subscribeAll()
    findBy(render(selector.component, props), (node) => node.props?.['data-demiurge-unified'] === 'trigger').props.onClick()
    // Opening the picker is what reads the deactivation list.
    render(selector.component, props)
    await new Promise((resolve) => setImmediate(resolve))
    const opened = render(selector.component, props)
    findBy(opened, (node) => node.props?.['data-demiurge-agent'] === 'qoder-cn').props.onClick()
    const modelsPane = render(selector.component, props)
    assert.ok(findBy(modelsPane, (node) => node.props?.['data-demiurge-model'] === 'qoder-cn\0mmodel_latest'),
      'an active model stays in the picker')
    assert.deepEqual(collectRows(modelsPane, 'data-demiurge-model').map((node) => node.props['data-demiurge-model']),
      ['qoder-cn\0mmodel_other', 'qoder-cn\0mmodel_latest'],
      'the picker follows the order saved on the settings page, with deactivated ids removed')
    assert.equal(findBy(modelsPane, (node) => node.props?.['data-demiurge-model'] === 'qoder-cn\0step-5'), undefined,
      'a deactivated model is not offered')
    findBy(modelsPane, (node) => node.type === 'button' && textOf(node).includes('Back')).props.onClick()
    findBy(render(selector.component, props), (node) => node.props?.['data-demiurge-agent'] === 'dsh-host').props.onClick()
    const nativePane = render(selector.component, props)
    assert.equal(findBy(nativePane, (node) => node.props?.['data-demiurge-model'] === 'deepseek-official\0deepseek-v4'), undefined,
      'a deactivated native model is not offered either')
    stop()
  } finally {
    globalThis.window = previousWindow
  }
}


// Agent templates, readiness checks and the enable switch on the MCP-era
// settings page: the staged fields are sent by the browser, not the saved copy.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  formSnapshot.value = {
    ...formSnapshot.value,
    agents: [{ id: 'acp-one', name: 'ACP One', command: 'mcode', args: ['acp'], env: {}, models: [], enabled: true }],
  }
  const detectCalls = []
  const updateCalls = []
  const loginCalls = []
  const updateNowCalls = []
  let detectQueue = []
  const providersPayload = {
    nativeProviderId: 'codex-native', providers: [], agentTemplates: AGENT_TEMPLATES,
    agentChecks: {}, agentAccountsDir: 'C:/fake/demiurge/accounts',
  }
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url, init) => {
      const text = String(url)
      if (text.includes('/api/demiurge/providers')) return { ok: true, json: async () => providersPayload }
      if (text.includes('/agent-detect')) {
        const body = JSON.parse(init.body)
        if (body.action === 'update') {
          updateCalls.push(body.agent.id)
          const update = body.agent.template === 'codex' ? { status: 'bundled' } : { status: 'available', current: '1.0.0', latest: '1.1.0' }
          return { ok: true, json: async () => ({ update }) }
        }
        detectCalls.push(body)
        const check = detectQueue.shift()
        return { ok: true, json: async () => ({ ok: true, check, signature: agentSignatureOf(body.agent) }) }
      }
      if (text.includes('/agent-update')) {
        updateNowCalls.push(JSON.parse(init.body))
        return { ok: true, json: async () => ({ ok: true, command: 'npm install -g @minimax-ai/code@latest' }) }
      }
      if (text.includes('/agent-login')) {
        loginCalls.push(JSON.parse(init.body))
        return { ok: true, json: async () => ({ ok: true, command: 'mcode login' }) }
      }
      if (text.includes('/api/demiurge/mcp')) {
        return { ok: true, json: async () => ({ targets: [], servers: [], inject: { targets: {}, selected: {} } }) }
      }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  const at = '2026-12-16T03:00:00.000Z'
  const baseCheck = {
    at, agentId: 'acp-one', template: 'minimax-code',
    program: { found: true, version: 'mcode 1.2.3', command: 'mcode', resolved: '/fake/mcode', error: null },
    login: { state: 'unknown', detail: '' }, probe: { ok: true, connected: true, models: 2, error: null }, test: null,
  }
  try {
    render(settings.component, props)
    await tick()
    let page = render(settings.component, props)
    for (const action of ['detect', 'login', 'test', 'update']) {
      const control = findBy(page, n => n.props?.[`data-agent-${action}`] === 'codex-native')
      assert.ok(control && !control.props.disabled, `native Codex offers ${action}`)
    }
    findBy(page, n => n.props?.['data-agent-update-all']).props.onClick()
    await tick()
    assert.deepEqual(updateCalls, ['codex-native', 'acp-one'])
    assert.equal(detectCalls.length, 0)
    page = render(settings.component, props)
    assert.ok(hasAttr(page, 'data-agent-update-result', 'bundled'))
    assert.equal(findBy(page, n => n.props?.['data-agent-update-now'] === 'codex-native'), undefined,
      'bundled Codex does not offer an update-now button')
    detectQueue.push({ ...baseCheck, login: { state: 'no' }, probe: null })
    findBy(page, n => n.props?.['data-agent-detect'] === 'codex-native').props.onClick()
    await tick()
    assert.equal(detectCalls.shift().agent.template, 'codex')
    page = render(settings.component, props)
    assert.ok(hasAttr(page, 'data-agent-status', 'needs-login'))
    findBy(page, (node) => node.props?.['data-provider-row'] === 'acp-one').props.onClick()
    let agentPage = render(settings.component, props)
    assert.ok(hasAttr(agentPage, 'data-agent-update', 'acp-one'))
    assert.match(textOf(agentPage), /1\.0\.0 → 1\.1\.0/)
    const updateNowButton = findBy(agentPage, n => n.props?.['data-agent-update-now'] === 'acp-one')
    assert.ok(updateNowButton && !updateNowButton.props.disabled, 'available update shows Update now button')
    updateNowButton.props.onClick()
    await tick()
    assert.equal(updateNowCalls.length, 1)
    assert.equal(updateNowCalls[0].agent.id, 'acp-one')
    agentPage = render(settings.component, props)
    assert.match(textOf(agentPage), /npm install -g @minimax-ai\/code@latest/, 'notice shows the update command opened in terminal')

    // Pre-template agents still match a template by their command line.
    const templateInfo = findBy(agentPage, (node) => node.props?.['data-agent-template-info'] !== undefined)
    assert.equal(templateInfo?.props['data-agent-template-info'], 'minimax-code',
      'an existing mcode acp agent gets the MiniMax template hints')
    assert.match(textOf(agentPage), /mcode login/)
    assert.match(textOf(agentPage), /npm install -g @minimax-ai\/code/)
    const defaultAccountLine = findBy(agentPage, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(defaultAccountLine?.props['data-agent-account'], 'profile')
    assert.equal(defaultAccountLine?.props['data-agent-account-value'], 'default')
    assert.match(textOf(agentPage), /CLI default account/)
    assert.ok(findBy(agentPage, (node) => node.props?.['data-agent-add-account'] === 'minimax-code'),
      'an account-capable template offers adding another account')

    // Template picker lists the catalog, including the native Codex route.
    const picker = findBy(agentPage, (node) => node.props?.['data-agent-template'] === 'true')
    assert.ok(picker, 'the add control is a template picker')
    const options = picker.props.children.flat(Infinity)
    assert.ok(options.some((option) => option.props?.value === 'antigravity' && textOf(option) === 'Google Antigravity'),
      'ACP templates are offered by name')
    assert.match(textOf(options.find((option) => option.props?.value === 'minimax-code')),
      /MiniMax Code · Add another account/, 'a template already in use offers adding another account')
    assert.ok(options.some((option) => option.props?.value === 'codex' && textOf(option).includes('native route')),
      'the native Codex template is marked as the built-in route')
    assert.ok(options.some((option) => option.props?.value === '__custom__'), 'a blank custom agent is still possible')

    picker.props.onChange({ target: { value: 'antigravity' } })
    let added = render(settings.component, props)
    assert.ok(findBy(added, (node) => node.props?.['data-provider-row'] === 'antigravity'),
      'choosing a template adds a prefilled agent')
    assert.equal(findBy(added, (node) => node.props?.['data-provider-pane'] === 'antigravity')?.props?.['data-provider-pane'],
      'antigravity', 'and selects its detail pane')
    const templateField = findBy(added, (node) => node.props?.['data-agent-template-info'] === 'antigravity')
    assert.ok(templateField, 'the new agent carries its template hints')

    findBy(added, (node) => node.props?.['data-provider-row'] === 'acp-one').props.onClick()
    let pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'untested',
      'before a check the status is Not checked')
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-enabled'] === 'acp-one')?.props.checked, true,
      'ACP agents have an enable switch')

    detectQueue = [{ ...baseCheck, status: 'ready' }]
    findBy(pane, (node) => node.props?.['data-agent-detect'] === 'acp-one').props.onClick()
    await tick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'ready',
      'a successful check marks the agent Ready')
    assert.match(textOf(pane), /mcode 1\.2\.3/)
    assert.match(textOf(pane), /2 models reported/)
    assert.equal(detectCalls.at(-1)?.action, 'detect')
    assert.equal(detectCalls.at(-1)?.agent.command, 'mcode', 'the check uses the staged configuration')

    detectQueue = [{ ...baseCheck, status: 'ready', test: { state: 'passed', reply: 'ok', error: null, loginRequired: false, durationMs: 12 } }]
    findBy(pane, (node) => node.props?.['data-agent-test'] === 'acp-one').props.onClick()
    await tick()
    pane = render(settings.component, props)
    assert.equal(detectCalls.at(-1)?.action, 'test', 'the test button sends action=test')
    assert.match(textOf(pane), /The model replied: ok/)

    detectQueue = [{ ...baseCheck, status: 'needs-login', login: { state: 'no', detail: 'not signed in' }, test: { state: 'failed', reply: null, error: 'Please log in first', loginRequired: true, durationMs: 5 } }]
    findBy(pane, (node) => node.props?.['data-agent-test'] === 'acp-one').props.onClick()
    await tick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-login-state'])?.props['data-agent-login-state'], 'no')
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'needs-login',
      'an auth failure is shown as sign-in required')

    detectQueue = [{ ...baseCheck, status: 'failed', test: { state: 'failed', reply: null, error: 'model not supported', loginRequired: false, durationMs: 3 } }]
    findBy(pane, (node) => node.props?.['data-agent-test'] === 'acp-one').props.onClick()
    await tick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'failed')
    assert.match(textOf(pane), /Test run failed: model not supported/)

    detectQueue = [{ ...baseCheck, status: 'not-installed', program: { found: false, version: null, command: 'nope', resolved: null, error: 'mcode was not found on PATH' }, probe: null }]
    findBy(pane, (node) => node.props?.['data-agent-detect'] === 'acp-one').props.onClick()
    await tick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'not-installed',
      'a missing executable is shown as Not installed')
    assert.match(textOf(pane), /mcode was not found on PATH/)

    findBy(pane, (node) => node.props?.['data-agent-login'] === 'acp-one').props.onClick()
    await tick()
    pane = render(settings.component, props)
    assert.equal(loginCalls.at(-1)?.agent.command, 'mcode')
    assert.match(textOf(pane), /A terminal was opened: mcode login/)

    // Disabling keeps the row and its configuration; saving writes enabled:false.
    findBy(pane, (node) => node.props?.['data-agent-enabled'] === 'acp-one').props.onChange({ target: { checked: false } })
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-enabled'] === 'acp-one').props.checked, false)
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'disabled',
      'a disabled agent reports Disabled')
    assert.match(textOf(findBy(pane, (node) => node.props?.['data-provider-row'] === 'acp-one')), /Disabled/)
    const before = formMutations.length
    mutationDeferred = Promise.resolve(true)
    findBy(pane, (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
    await tick()
    mutationDeferred = null
    const ops = formMutations[before]?.ops ?? []
    const saved = ops.find((op) => op.path[0] === 'agents')?.value ?? []
    assert.equal(saved.find((agent) => agent.id === 'acp-one')?.enabled, false,
      'saving writes the enable switch into the agent config')
    const addedAgent = saved.find((agent) => agent.id === 'antigravity')
    assert.ok(addedAgent && addedAgent.command === 'agy' && addedAgent.args?.[0] === 'acp' && addedAgent.template === 'antigravity',
      'the template-prefilled fields are saved and stay editable')

    // Closing and reopening the settings page throws away React state; the
    // providers route's stored checks must put the last result back under the
    // same signature the page computes.
    const savedSignature = agentSignatureOf({ command: 'mcode', args: ['acp'], env: {}, template: null })
    providersPayload.agentChecks = {
      [savedSignature]: { ...baseCheck, status: 'ready', login: { state: 'yes', detail: 'Signed in with MiniMax OAuth' } },
    }
    stateSlots.length = 0
    render(settings.component, props)
    await tick()
    let reopened = render(settings.component, props)
    findBy(reopened, (node) => node.props?.['data-provider-row'] === 'acp-one').props.onClick()
    reopened = render(settings.component, props)
    assert.equal(findBy(reopened, (node) => node.props?.['data-agent-status'])?.props['data-agent-status'], 'ready',
      'a stored check under the same signature restores Ready after reopening the page')
    assert.equal(findBy(reopened, (node) => node.props?.['data-agent-login-state'])?.props['data-agent-login-state'], 'yes')
    assert.match(textOf(reopened), /Signed in with MiniMax OAuth/)
    assert.match(textOf(reopened), /mcode 1\.2\.3/)
  } finally {
    mutationDeferred = null
    globalThis.window = previousWindow
  }
}


// Accounts: one provider is one account. Adding MiniMax Code or Qoder again
// creates an isolated CLI profile/config folder; templates without isolation
// stay shared and say so.
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  formSnapshot.value = {
    ...formSnapshot.value,
    agents: [
      { id: 'minimax-code', name: 'MiniMax Code', command: 'mcode', args: ['acp'], env: {}, models: [], enabled: true },
      { id: 'qoder-cn', name: 'Qoder CLI CN', command: 'qoderclicn', args: ['--acp'], env: {}, models: [], enabled: true },
      { id: 'antigravity', name: 'Google Antigravity', command: 'agy', args: ['acp'], env: {}, models: [], enabled: true },
    ],
  }
  const providersPayload = {
    nativeProviderId: 'codex-native', providers: [], agentTemplates: AGENT_TEMPLATES,
    agentChecks: {}, agentAccountsDir: 'C:/fake/demiurge/accounts',
  }
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url) => {
      const text = String(url)
      if (text.includes('/api/demiurge/providers')) return { ok: true, json: async () => providersPayload }
      if (text.includes('/api/demiurge/mcp')) {
        return { ok: true, json: async () => ({ targets: [], servers: [], inject: { targets: {}, selected: {} } }) }
      }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  try {
    render(settings.component, props)
    await tick()
    let page = render(settings.component, props)

    // Native Codex itself stays one route; its card offers adding a Codex ACP
    // provider, each of which gets its own CODEX_HOME and sign-in.
    assert.match(textOf(page), /one native route with one CODEX_HOME/)
    const addCodex = findBy(page, (node) => node.props?.['data-codex-add-account'] === 'true')
    assert.ok(addCodex, 'the native Codex card offers adding another Codex account')
    addCodex.props.onClick()
    let pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-provider-pane'])?.props['data-provider-pane'], 'codex-acp')
    let account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'isolated-home')
    assert.equal(account?.props['data-agent-account-value'], 'C:/fake/demiurge/accounts/codex-acp')
    assert.match(textOf(pane), /isolated home C:\/fake\/demiurge\/accounts\/codex-acp/)
    assert.match(textOf(pane), /CODEX_HOME and sign-in/, 'the card explains the isolated Codex home')
    assert.match(textOf(pane), /Press Sign-in to run codex login in a terminal with this account’s isolated environment/)
    assert.ok(findBy(pane, (node) => node.props?.value === 'Codex ACP'))
    assert.ok(findBy(pane, (node) => node.props?.value === 'codex-acp'))
    findBy(pane, (node) => node.props?.['data-section-toggle'] === 'env:codex-acp').props.onClick()
    pane = render(settings.component, props)
    assert.ok(findBy(pane, (node) => node.type === 'textarea'
      && node.props?.value === 'CODEX_HOME=C:/fake/demiurge/accounts/codex-acp'),
    'the generated CODEX_HOME is editable in Environment')
    findBy(pane, (node) => node.props?.['data-agent-add-account'] === 'codex-acp').props.onClick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-provider-pane'])?.props['data-provider-pane'], 'codex-acp-2')
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account-value'], 'C:/fake/demiurge/accounts/codex-acp-2')
    assert.ok(findBy(pane, (node) => node.props?.value === 'Codex ACP 2'))

    findBy(page, (node) => node.props?.['data-provider-row'] === 'minimax-code').props.onClick()
    pane = render(settings.component, props)
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'profile')
    assert.equal(account?.props['data-agent-account-value'], 'default')
    assert.match(textOf(pane), /CLI default account/, 'the first MiniMax provider uses the CLI default account')

    // Add another account from the template card: unique id, name and --profile.
    findBy(pane, (node) => node.props?.['data-agent-add-account'] === 'minimax-code').props.onClick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-provider-pane'])?.props['data-provider-pane'], 'minimax-code-2')
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'profile')
    assert.equal(account?.props['data-agent-account-value'], 'minimax-code-2')
    assert.match(textOf(pane), /isolated profile minimax-code-2/)
    assert.match(textOf(pane), /mcode login --profile minimax-code-2/, 'login hint targets the new account profile')
    assert.ok(findBy(pane, (node) => node.props?.value === 'MiniMax Code 2'), 'the new provider gets a distinct account name')
    assert.ok(findBy(pane, (node) => node.props?.value === 'minimax-code-2'), 'and a distinct provider id')

    findBy(pane, (node) => node.props?.['data-agent-add-account'] === 'minimax-code').props.onClick()
    pane = render(settings.component, props)
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account-value'], 'minimax-code-3')
    assert.ok(findBy(pane, (node) => node.props?.value === 'MiniMax Code 3'))

    // Qoder uses a generated config folder under the host-provided root.
    findBy(pane, (node) => node.props?.['data-provider-row'] === 'qoder-cn').props.onClick()
    pane = render(settings.component, props)
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'config-dir')
    assert.equal(account?.props['data-agent-account-value'], 'default')
    findBy(pane, (node) => node.props?.['data-agent-add-account'] === 'qoder-cn').props.onClick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-provider-pane'])?.props['data-provider-pane'], 'qoder-cn-2')
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'config-dir')
    assert.equal(account?.props['data-agent-account-value'], 'C:/fake/demiurge/accounts/qoder-cn-2')
    assert.match(textOf(pane), /isolated config folder C:\/fake\/demiurge\/accounts\/qoder-cn-2/)
    assert.match(textOf(pane), /qoderclicn --config-dir C:\/fake\/demiurge\/accounts\/qoder-cn-2/,
      'login hint targets the generated config folder')
    assert.ok(findBy(pane, (node) => node.props?.value === 'Qoder CLI CN 2'))

    // Antigravity: first route keeps the default home; another account gets a
    // private HOME/USERPROFILE and forced file-token storage.
    findBy(pane, (node) => node.props?.['data-provider-row'] === 'antigravity').props.onClick()
    pane = render(settings.component, props)
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'isolated-home')
    assert.equal(account?.props['data-agent-account-value'], 'default')
    assert.match(textOf(pane), /CLI default account/)
    findBy(pane, (node) => node.props?.['data-agent-add-account'] === 'antigravity').props.onClick()
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-provider-pane'])?.props['data-provider-pane'], 'antigravity-2')
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'isolated-home')
    assert.equal(account?.props['data-agent-account-value'], 'C:/fake/demiurge/accounts/antigravity-2')
    assert.match(textOf(pane), /isolated home C:\/fake\/demiurge\/accounts\/antigravity-2/)
    assert.match(textOf(pane), /HOME\/USERPROFILE and forces file-token storage/)
    assert.match(textOf(pane), /Press Sign-in to run agy login in a terminal with this account’s isolated environment/)
    assert.ok(findBy(pane, (node) => node.props?.value === 'Google Antigravity 2'))
    findBy(pane, (node) => node.props?.['data-section-toggle'] === 'env:antigravity-2').props.onClick()
    pane = render(settings.component, props)
    assert.ok(findBy(pane, (node) => node.type === 'textarea'
      && node.props?.value === [
        'HOME=C:/fake/demiurge/accounts/antigravity-2',
        'USERPROFILE=C:/fake/demiurge/accounts/antigravity-2',
        'AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1',
      ].join('\n')),
    'the isolated environment is editable in Environment')

    // Templates without CLI account isolation keep sharing the default account
    // and say so instead of silently pretending to isolate.
    findBy(pane, (node) => node.props?.['data-agent-template'] === 'true').props.onChange({ target: { value: 'kimi-code' } })
    pane = render(settings.component, props)
    account = findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)
    assert.equal(account?.props['data-agent-account'], 'shared')
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-add-account']), undefined,
      'shared-account templates do not advertise a separate account button')
    assert.match(textOf(pane), /shared CLI default account/)
    findBy(pane, (node) => node.props?.['data-agent-template'] === 'true').props.onChange({ target: { value: 'kimi-code' } })
    pane = render(settings.component, props)
    assert.equal(findBy(pane, (node) => node.props?.['data-provider-pane'])?.props['data-provider-pane'], 'kimi-code-2')
    assert.ok(findBy(pane, (node) => node.props?.value === 'Kimi Code 2'))
    assert.equal(findBy(pane, (node) => node.props?.['data-agent-account'] !== undefined)?.props['data-agent-account'], 'shared')

    const before = formMutations.length
    mutationDeferred = Promise.resolve(true)
    findBy(pane, (node) => node.type === 'button' && textOf(node) === 'Save').props.onClick()
    await tick()
    mutationDeferred = null
    const ops = formMutations[before]?.ops ?? []
    const saved = ops.find((op) => op.path[0] === 'agents')?.value ?? []
    const mini2 = saved.find((agent) => agent.id === 'minimax-code-2')
    const mini3 = saved.find((agent) => agent.id === 'minimax-code-3')
    const miniDefault = saved.find((agent) => agent.id === 'minimax-code')
    const qoder2 = saved.find((agent) => agent.id === 'qoder-cn-2')
    const agy2 = saved.find((agent) => agent.id === 'antigravity-2')
    const codexFirst = saved.find((agent) => agent.id === 'codex-acp')
    const codexSecond = saved.find((agent) => agent.id === 'codex-acp-2')
    const agyDefault = saved.find((agent) => agent.id === 'antigravity')
    const kimiShared = saved.find((agent) => agent.id === 'kimi-code-2')
    assert.deepEqual(miniDefault?.args, ['acp'], 'the first account keeps the default profile')
    assert.deepEqual(mini2?.args, ['acp', '--profile', 'minimax-code-2'])
    assert.equal(mini2?.template, 'minimax-code')
    assert.equal(mini2?.name, 'MiniMax Code 2')
    assert.deepEqual(mini3?.args, ['acp', '--profile', 'minimax-code-3'])
    assert.deepEqual(qoder2?.args, ['--config-dir', 'C:/fake/demiurge/accounts/qoder-cn-2', '--acp'])
    assert.equal(qoder2?.template, 'qoder-cn')
    assert.equal(qoder2?.name, 'Qoder CLI CN 2')
    assert.equal(codexFirst?.template, 'codex-acp')
    assert.equal(codexFirst?.name, 'Codex ACP')
    assert.deepEqual(codexFirst?.args, [])
    assert.deepEqual(codexFirst?.env, { CODEX_HOME: 'C:/fake/demiurge/accounts/codex-acp' })
    assert.equal(codexSecond?.name, 'Codex ACP 2')
    assert.deepEqual(codexSecond?.env, { CODEX_HOME: 'C:/fake/demiurge/accounts/codex-acp-2' })
    assert.deepEqual(agyDefault?.env, {}, 'the default Antigravity route keeps the CLI default home')
    assert.equal(agy2?.template, 'antigravity')
    assert.deepEqual(agy2?.args, ['acp'], 'Antigravity isolation lives in the environment, not in args')
    assert.deepEqual(agy2?.env, {
      HOME: 'C:/fake/demiurge/accounts/antigravity-2',
      USERPROFILE: 'C:/fake/demiurge/accounts/antigravity-2',
      AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1',
    })
    assert.equal(kimiShared?.template, 'kimi-code')
    assert.deepEqual(kimiShared?.env, {}, 'a shared-account template has no isolation environment')
    assert.deepEqual(kimiShared?.args, ['acp'])
  } finally {
    mutationDeferred = null
    globalThis.window = previousWindow
  }
}

// MCP tool discovery on the page: a count and dropdown arrow under every MCP
// name, expandable chips, disabled servers skipped, failures explained, and
// target checkboxes distinguished from sources (DSH is a source in inject mode
// and a target only in write mode).
{
  stateSlots.length = 0
  const settings = registrations.find((item) => item.options.name === 'settings.section'
    && item.options.id === 'demiurge')
  const props = { form, t }
  formSnapshot.status = 'ready'
  formSnapshot.value = { ...formSnapshot.value, mcpOrder: [] }
  const targets = [
    { id: 'dsh', label: 'DSH', path: 'C:\\\\profiles\\\\desktop\\\\cordis.patch.yml', available: true },
    { id: 'codex', label: 'Codex', path: 'C:\\\\codex\\\\config.toml', available: true },
    { id: 'claude', label: 'Claude Code', path: 'C:\\\\claude.json', available: false },
  ]
  const server = (id, hash, type, sources, overrides = {}) => ({
    key: `${id}:${hash}`, id, hash, type, summary: type === 'http' ? 'https://example.test/mcp' : 'python',
    sources: sources.map(([target, enabled = true]) => ({ target, enabled })),
    cells: Object.fromEntries(targets.map((target) => [target.id, { state: sources.some(([id2]) => id2 === target.id) ? 'enabled' : 'absent' }])),
    ...overrides,
  })
  const mcpPayload = {
    targets,
    servers: [
      server('paper-search-mcp', '1111', 'stdio', [['dsh']]),
      server('anysearch', 'aaaa', 'http', [['codex']]),
      server('anysearch', 'bbbb', 'http', [['dsh']]),
      server('cua_repl', 'cccc', 'stdio', [['codex', false]]),
      server('broken-mcp', 'eeee', 'stdio', [['codex']]),
    ],
    inject: {
      targets: {
        dsh: { applicable: false, agentId: null },
        codex: { applicable: true, agentId: null },
        claude: { applicable: true, agentId: 'claude-one' },
      },
      selected: { codex: ['paper-search-mcp:1111'] },
    },
  }
  const toolRequests = []
  const previousWindow = globalThis.window
  globalThis.window = {
    fetch: async (url, init) => {
      const text = String(url)
      if (text.includes('/mcp/tools')) {
        const body = JSON.parse(init.body)
        toolRequests.push(body)
        const first = String(body.keys?.[0] ?? '')
        if (first.startsWith('paper-search-mcp:')) {
          return { ok: true, json: async () => ({ ok: true, key: first, id: 'paper-search-mcp', source: 'dsh', transport: 'stdio', tools: ['search_papers', 'search_arxiv', 'search_bio'], count: 3, at: '2026-12-17T00:00:00.000Z' }) }
        }
        if (first.startsWith('anysearch:')) {
          return { ok: true, json: async () => ({ ok: true, key: first, id: 'anysearch', source: 'dsh', transport: 'http', tools: ['batch_search', 'extract'], count: 2, at: '2026-12-17T00:00:00.000Z' }) }
        }
        return { ok: true, json: async () => ({ ok: false, error: 'timed out after 12000ms' }) }
      }
      if (text.includes('/api/demiurge/mcp/hub')) {
        return {
          ok: true,
          json: async () => ({
            hubUrl: 'http://127.0.0.1:43210/mcp/hub',
            activeConnections: 1,
            totalSharedTools: 2,
            dshRegisteredTools: 2,
            targets: [
              { id: 'dsh', label: 'DSH', installed: true, applicable: true },
              { id: 'codex', label: 'Codex', installed: true, applicable: true },
              { id: 'claude', label: 'Claude Code', installed: false, applicable: false },
            ],
            servers: [
              {
                key: 'zotero:aaa',
                id: 'zotero',
                hash: 'aaa',
                isCustom: false,
                type: 'stdio',
                summary: 'uvx',
                sources: [{ target: 'codex', enabled: true }],
                config: { enabled: true, targets: ['dsh'], disabledTools: [], mode: 'hub', takeoverSource: false },
                runtime: { status: 'connected', toolCount: 2, tools: [{ name: 'search', description: '' }], latencyMs: 12, error: null },
              },
            ],
          }),
        }
      }
      if (text.includes('/api/demiurge/mcp')) return { ok: true, json: async () => mcpPayload }
      if (text.includes('/api/demiurge/providers')) {
        return {
          ok: true,
          json: async () => ({ nativeProviderId: 'codex-native', providers: [], agentTemplates: AGENT_TEMPLATES, agentChecks: {}, agentAccountsDir: 'C:/fake/accounts' }),
        }
      }
      if (text.includes('/agents')) return { ok: true, json: async () => agentsPayload }
      return { ok: true, json: async () => quotaPayload }
    },
    addEventListener() {},
    removeEventListener() {},
  }
  const collect = (node, attr, found = []) => {
    if (!node || typeof node !== 'object') return found
    if (Array.isArray(node)) { node.forEach((child) => collect(child, attr, found)); return found }
    if (node.props?.[attr] !== undefined) found.push(node)
    return collect(node.props?.children, attr, found)
  }
  const tick = () => new Promise((resolve) => setTimeout(resolve, 10))
  try {
    render(settings.component, props)
    await tick()
    findBy(render(settings.component, props), (node) => node.props?.['data-settings-tab'] === 'mcp').props.onClick()
    findBy(render(settings.component, props), (node) => node.props?.['data-mcp-mode'] === 'write').props.onClick()
    render(settings.component, props)
    await tick()
    render(settings.component, props)
    await tick()
    const page = render(settings.component, props)
    const toggles = collect(page, 'data-mcp-tools-toggle')
    assert.deepEqual(toggles.map((node) => node.props['data-mcp-tools-toggle']).sort(),
      ['anysearch', 'broken-mcp', 'paper-search-mcp'], 'every enabled MCP name gets a tools control')
    assert.equal(collect(page, 'data-mcp-tools-loading').length, 0, 'tool detection has settled for the visible page')
    const byGroup = new Map(toggles.map((node) => [node.props['data-mcp-tools-toggle'], node]))
    assert.match(textOf(byGroup.get('paper-search-mcp')), /3 tools/, 'a single MCP card shows its detected count below the name')
    assert.equal(findBy(page, (node) => node.props?.['data-mcp-tools-count'] === '3')?.props['data-mcp-tools-count'], '3')
    assert.match(byGroup.get('paper-search-mcp').props.title, /DSH definition/)
    assert.match(textOf(byGroup.get('anysearch')), /2 tools/, 'a same-name group shows one shared tools count under its name')
    assert.match(textOf(byGroup.get('broken-mcp')), /Tool detection failed/)
    assert.equal(byGroup.get('broken-mcp').props['data-mcp-tools-state'], 'error')
    assert.equal(findBy(page, (node) => node.props?.['data-mcp-tools-disabled'] === 'cua_repl')?.props['data-mcp-tools-disabled'], 'cua_repl')
    assert.equal(findBy(page, (node) => node.props?.['data-mcp-tools-toggle'] === 'cua_repl'), undefined,
      'a disabled-only MCP is not launched or given a tools dropdown')
    assert.ok(!toolRequests.some((request) => request.keys.some((key) => key.startsWith('cua_repl:'))),
      'disabled-only definitions are never sent for tools detection')
    const groupRequest = toolRequests.find((request) => request.keys.some((key) => key.startsWith('anysearch:')))
    assert.deepEqual(groupRequest?.keys, ['anysearch:bbbb', 'anysearch:aaaa'],
      'the DSH/HTTP definition is probed before other same-name variants')
    assert.ok(toolRequests.every((request) => request.refresh === false), 'initial detection uses the cache')

    // Expanding the tools collection is independent of expanding definitions.
    findBy(page, (node) => node.props?.['data-mcp-group-toggle'] === 'anysearch').props.onClick()
    let current = render(settings.component, props)
    assert.ok(findBy(current, (node) => node.props?.['data-mcp-group-body'] === 'anysearch'), 'definitions expand separately')
    assert.equal(findBy(current, (node) => node.props?.['data-mcp-tools-panel'] === 'anysearch'), undefined,
      'opening definitions does not open the tools collection')
    findBy(current, (node) => node.props?.['data-mcp-tools-toggle'] === 'anysearch').props.onClick()
    current = render(settings.component, props)
    assert.deepEqual(collect(current, 'data-mcp-tool').map((node) => node.props['data-mcp-tool']),
      ['batch_search', 'extract'], 'the arrow opens the MCP tool collection as name chips')
    assert.equal(findBy(current, (node) => node.props?.['data-mcp-tools-toggle'] === 'anysearch').props['aria-expanded'], 'true')
    findBy(current, (node) => node.props?.['data-mcp-tools-toggle'] === 'broken-mcp').props.onClick()
    current = render(settings.component, props)
    assert.match(textOf(findBy(current, (node) => node.props?.['data-mcp-tools-error'] === 'broken-mcp')),
      /Tool detection failed: timed out after 12000ms/)
    findBy(current, (node) => node.props?.['data-mcp-tools-toggle'] === 'anysearch').props.onClick()
    current = render(settings.component, props)
    assert.equal(findBy(current, (node) => node.props?.['data-mcp-tools-panel'] === 'anysearch'), undefined,
      'pressing the arrow again collapses the tools')

    // Write mode lists DSH as a writable target for DSH-sourced and other servers.
    const writePage = current
    assert.ok(findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'paper-search-mcp:1111:dsh'),
      'write mode lists DSH as a target for DSH-sourced and other servers')
    assert.ok(findBy(writePage, (node) => node.props?.['data-mcp-toggle'] === 'paper-search-mcp:1111:codex'))
    assert.match(textOf(findBy(writePage, (node) => node.props?.['data-mcp-scope-hint'] === 'write')), /only installed agents appear/i)
    assert.deepEqual(collect(writePage, 'data-mcp-targets-label').map((node) => textOf(node)), Array(5).fill('Write to'))
    assert.equal(findBy(writePage, (node) => node.props?.['data-mcp-tools-toggle'] === 'paper-search-mcp')?.props['data-mcp-tools-state'], 'ready')
    assert.equal(toolRequests.length, 3, 'switching write/inject modes does not re-probe MCP tools')

    // Refresh re-reads configurations and forces fresh tool probes.
    findBy(writePage, (node) => node.props?.['data-mcp-refresh'] === 'true').props.onClick()
    await tick()
    render(settings.component, props)
    await tick()
    current = render(settings.component, props)
    assert.ok(toolRequests.length >= 6 && toolRequests.slice(-3).every((request) => request.refresh === true),
      'Refresh forces the next tools detection to bypass the cache')
    assert.match(textOf(findBy(current, (node) => node.props?.['data-mcp-tools-toggle'] === 'paper-search-mcp')), /3 tools/)
  } finally {
    globalThis.window = previousWindow
  }
}

// Smoke-render the full-screen Orchestration Canvas (`main` slot) to catch TDZ / ReferenceError regressions.
{
  const mainSlot = registrations.find((item) => item.options?.name === 'main' && item.options?.key === 'demiurge-ws-canvas')
  assert.ok(mainSlot, 'main orchestration canvas slot must be registered')
  const prevDoc = globalThis.document
  globalThis.document = {
    head: { appendChild() {} },
    getElementById: () => null,
    createElement: () => ({ id: '', textContent: '', dataset: {}, setAttribute() {} }),
    addEventListener() {},
    removeEventListener() {},
  }
  try {
    stateSlots.length = 0
    const wrapped = render(mainSlot.component, {})
    // Unwrap WsgErrorBoundary -> invoke WorkspaceOrchestrationView directly so any ReferenceError/TDZ throws immediately.
    const inner = wrapped?.props?.children
    assert.ok(inner && typeof inner.type === 'function', 'WsgErrorBoundary must wrap WorkspaceOrchestrationView')
    stateSlots.length = 0
    const tree = render(inner.type, inner.props)
    assert.ok(tree && typeof tree === 'object', 'WorkspaceOrchestrationView must render without TDZ or ReferenceError')
  } finally {
    globalThis.document = prevDoc
  }
}

// Smoke-render the Settings Page `scope` and `logs` tabs directly so missing closure helpers
// (like the `button is not defined` blank-page crash) can never slip past CI again.
{
  const settingsSlot = registrations.find((item) => item.options?.name === 'settings.section' && item.options?.id === 'demiurge')
  assert.ok(settingsSlot, 'settings.section slot must be registered')
  const prevDoc = globalThis.document
  globalThis.document = {
    head: { appendChild() {}, querySelector: () => null },
    getElementById: () => null,
    createElement: () => ({ id: '', textContent: '', dataset: {}, setAttribute() {} }),
    addEventListener() {},
    removeEventListener() {},
  }
  const prevWin = globalThis.window
  globalThis.window = {
    ...prevWin,
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, entries: [], counts: { total: 0, error: 0, warn: 0, info: 0 }, skills: [], mcpServers: [], skillRoots: [], projects: [] }) }),
    addEventListener() {},
    removeEventListener() {},
  }
  const fakeForm = {
    getSnapshot: () => ({ status: 'ready', writable: true, value: {}, values: {} }),
    subscribe: () => () => {},
    set() {},
    commit() {},
    reload() {},
  }
  const findTab = (node, id) => {
    if (!node || typeof node !== 'object') return null
    if (node.props?.['data-settings-tab'] === id) return node
    const ch = node.props?.children
    if (Array.isArray(ch)) {
      for (const c of ch) {
        const hit = findTab(c, id)
        if (hit) return hit
      }
    } else if (ch && typeof ch === 'object') {
      return findTab(ch, id)
    }
    return null
  }
  const renderTab = (tabName) => {
    stateSlots.length = 0
    let page = render(settingsSlot.component, { form: fakeForm, t: (k) => k })
    if (page && typeof page.type === 'function') page = render(page.type, page.props)
    const tabBtn = findTab(page, tabName)
    assert.ok(tabBtn, `settings tab button for ${tabName} must exist`)
    tabBtn.props.onClick()
    let switched = render(settingsSlot.component, { form: fakeForm, t: (k) => k })
    if (switched && typeof switched.type === 'function') switched = render(switched.type, switched.props)
    assert.equal(switched?.props?.['data-demiurge-settings'], tabName, `settings should switch to ${tabName}`)
    // Find the child component element (`DemiurgeContextScopePane` or `DemiurgeLogsPane`) and invoke it directly.
    const findComp = (node) => {
      if (!node || typeof node !== 'object') return null
      if (typeof node.type === 'function' && (node.type.name === 'DemiurgeContextScopePane' || node.type.name === 'DemiurgeLogsPane')) return node
      const ch = node.props?.children
      if (Array.isArray(ch)) {
        for (const c of ch) {
          const hit = findComp(c)
          if (hit) return hit
        }
      } else if (ch && typeof ch === 'object') {
        return findComp(ch)
      }
      return null
    }
    const childComp = findComp(switched)
    assert.ok(childComp, `tab ${tabName} must mount its dedicated pane component`)
    const savedSlots = stateSlots.splice(0, stateSlots.length)
    try {
      const renderedPane = render(childComp.type, childComp.props)
      assert.ok(renderedPane && typeof renderedPane === 'object', `${childComp.type.name} must render cleanly`)
    } finally {
      stateSlots.length = 0
      stateSlots.push(...savedSlots)
    }
  }
  try {
    renderTab('scope')
    renderTab('logs')
  } finally {
    globalThis.document = prevDoc
    globalThis.window = prevWin
  }
}

// Verify DSH 0.4 `api-session/error` positional `(sessionId, message)` signature (and legacy object form)
{
  const remoteListeners = new Map()
  const localRegs = []
  const alertCtx = {
    effect: (fn) => (typeof fn === 'function' ? fn() : undefined),
    locale: { register: () => () => {}, bind: () => (k) => k },
    configForms: { get: () => form },
    modelDirectories: { directoryFor: () => directory },
    slots: {
      inject(_name, fn) { return fn() },
      register(options, component) { localRegs.push({ options, component }); return () => {} },
    },
    inject(names, fn) {
      if (Array.isArray(names) && names[0] === 'remote') {
        fn({
          effect: (f) => (typeof f === 'function' ? f() : undefined),
          remote: {
            $on(ev, cb) {
              remoteListeners.set(ev, cb)
              return () => remoteListeners.delete(ev)
            },
          },
        })
      }
    },
  }
  entry.factory((name) => {
    assert.equal(name, 'react')
    return React
  }).apply(alertCtx)
  const errCb = remoteListeners.get('api-session/error')
  assert.equal(typeof errCb, 'function', 'must subscribe to api-session/error')
  const mainSlot = localRegs.find((r) => r.options.name === 'main')
  assert.ok(mainSlot, 'main slot must register')
  const mainEl = mainSlot.component({})
  const viewProps = mainEl.props.children.props
  errCb('sess-v4', 'provider timeout')
  errCb({ sessionId: 'sess-obj', message: 'legacy error' })
  const snap = viewProps.getSessionAlertsSnapshot()
  assert.equal(snap['sess-v4']?.message, 'provider timeout')
  assert.equal(snap['sess-obj']?.message, 'legacy error')
}

console.log('client: ok')
