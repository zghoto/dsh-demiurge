// Per-model override merge: official values by default, user values win only
// where they are set. Pure, so it costs nothing.
//
//   node scripts/test-models.mjs
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decorateAdapter, describeModels, editableFor, overridesOf, withOverride } from '../lib/model-overrides.mjs'
import { readModelCache, writeModelCache } from '../lib/model-cache.mjs'

let failures = 0
const check = (label, condition, detail) => {
  if (condition) return
  failures++
  console.error('FAIL ' + label + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)))
}

{
  const official = { contextWindow: 1_000, image: false, reasoningEfforts: ['low'] }
  check('an empty override keeps every official value',
    JSON.stringify(withOverride(official, {})) === JSON.stringify({ ...official, applied: [] }))
  only('context window', withOverride(official, { contextWindow: 2_000 }).contextWindow === 2_000)
  only('image', withOverride(official, { image: true }).image === true)
  only('efforts', JSON.stringify(withOverride(official, { reasoningEfforts: ['high', 'max'] }).reasoningEfforts) === '["high","max"]')
  check('an invalid number is ignored', withOverride(official, { contextWindow: -5 }).contextWindow === 1_000)
  check('a non-boolean image flag is ignored', withOverride(official, { image: 'yes' }).image === false)
  check('an empty effort list is ignored', withOverride(official, { reasoningEfforts: [] }).reasoningEfforts[0] === 'low')
  // A route with no writable field must ignore a stored override rather than
  // pretend to apply it: the Codex CLI has no window or output knob.
  check('a route with no editable fields applies nothing',
    withOverride(official, { contextWindow: 2_000, image: true }, []).applied.length === 0)
  check('codex-native exposes no editable fields', editableFor('codex-native').length === 0)
  check('an ACP route exposes the three wire-backed fields',
    JSON.stringify(editableFor('minimax-code')) === '["contextWindow","image","reasoningEfforts"]')

  // `only` asserts that exactly the named field was applied, which is the real
  // contract: one edited field must not disturb the others.
  function only(name, condition) {
    const applied = withOverride(official, fieldPatch(name)).applied
    check(`${name} is applied`, condition)
    check(`${name} is the only applied field`, applied.length === 1 && applied[0] === fieldOf(name), applied)
  }
  function fieldPatch(name) {
    switch (name) {
      case 'context window': return { contextWindow: 2_000 }
      case 'image': return { image: true }
      default: return { reasoningEfforts: ['high', 'max'] }
    }
  }
  function fieldOf(name) {
    switch (name) {
      case 'context window': return 'contextWindow'
      case 'image': return 'image'
      default: return 'reasoningEfforts'
    }
  }
}

{
  const raw = {
    id: 'm-1',
    name: 'Model One',
    inputModalities: ['text'],
    context: { contextWindow: 32_000 },
    defaultMaxTokens: 4_096,
    reasoning: { efforts: [{ id: 'low', name: 'low' }], defaultEffort: 'low' },
  }
  const adapter = {
    async listModels() { return [raw] },
    async resolveModel() { return raw },
  }
  const overrides = { 'm-1': { contextWindow: 200_000, image: true, reasoningEfforts: ['high', 'max'] } }
  const { rawList, rawResolve } = decorateAdapter(adapter, () => overrides)

  const [listed] = await adapter.listModels('p')
  check('the catalog reports image input when the override allows it',
    JSON.stringify(listed.inputModalities) === '["text","image"]', listed.inputModalities)
  const resolved = await adapter.resolveModel('p', 'm-1')
  check('the resolved context window follows the override', resolved.context.contextWindow === 200_000, resolved.context)
  check('the resolved efforts follow the override',
    JSON.stringify(resolved.reasoning.efforts.map((effort) => effort.id)) === '["high","max"]', resolved.reasoning)
  check('a stale default effort falls back to the first override',
    resolved.reasoning.defaultEffort === 'high', resolved.reasoning.defaultEffort)
  check('the raw methods still report official values',
    (await rawList('p'))[0].inputModalities[0] === 'text' && (await rawResolve('p', 'm-1')).context.contextWindow === 32_000)

  // No override at all: the adapter's own answer is passed through untouched.
  const plain = { async listModels() { return [raw] }, async resolveModel() { return raw } }
  decorateAdapter(plain, () => ({}))
  check('without an override the official entry is untouched', (await plain.listModels('p'))[0] === raw)
  check('without an override the resolved entry is untouched', (await plain.resolveModel('p', 'm-1')) === raw)

  const routes = await describeModels({ providers: ['p'], overridesFor: () => overrides, rawList, rawResolve })
  const row = routes[0].models[0]
  check('describeModels reports the official value', row.official.contextWindow === 32_000)
  check('describeModels reports the effective value', row.effective.contextWindow === 200_000)
  check('describeModels names the applied fields', JSON.stringify(row.applied) === JSON.stringify(['contextWindow', 'image', 'reasoningEfforts']), row.applied)

  // The Codex route reports the same numbers but applies none of them.
  const rawCodex = {
    id: 'codex-m',
    name: 'Codex M',
    inputModalities: ['text', 'image'],
    context: { contextWindow: 258_400 },
  }
  const codexAdapter = { async listModels() { return [rawCodex] }, async resolveModel() { return rawCodex } }
  decorateAdapter(codexAdapter, () => ({ 'codex-m': { contextWindow: 999_999, image: false } }))
  const codexListed = (await codexAdapter.listModels('codex-native'))[0]
  const codexResolved = await codexAdapter.resolveModel('codex-native', 'codex-m')
  check('a Codex override changes nothing in the catalog', codexListed === rawCodex)
  check('a Codex override changes nothing when resolved', codexResolved === rawCodex)
  const codexRoutes = await describeModels({
    providers: ['codex-native'],
    overridesFor: () => ({ 'codex-m': { contextWindow: 999_999 } }),
    rawList: async () => [rawCodex],
    rawResolve: async () => rawCodex,
  })
  check('the Codex route reports no editable field', codexRoutes[0].editable.length === 0, codexRoutes[0].editable)
  check('an ignored override is not reported as applied', codexRoutes[0].models[0].applied.length === 0, codexRoutes[0].models[0].applied)
}

{
  check('a malformed config yields no overrides', JSON.stringify(overridesOf({ modelOverrides: 'nope' }, 'p')) === '{}')
  check('a provider without overrides yields none', JSON.stringify(overridesOf({ modelOverrides: { q: {} } }, 'p')) === '{}')
}

// Where a context window came from is part of the answer: `model/list` reports
// no window, so a Codex number is the plugin's own default, not the model's.
{
  const rows = await describeModels({
    providers: ['codex-native', 'minimax-code', 'qoder-cn'],
    overridesFor: (provider) => (provider === 'qoder-cn' ? { 'model-a': { contextWindow: 1_000_000 } } : {}),
    rawList: async (provider) => (provider === 'minimax-code'
      ? [{ id: 'model-a', name: 'A', contextSource: 'agent' }]
      : [{ id: 'model-a', name: 'A', contextSource: 'plugin-default' }]),
    rawResolve: async () => ({ context: { contextWindow: 400_000 } }),
  })
  const source = (provider) => rows.find((route) => route.provider === provider)?.models[0]?.contextSource
  check('a Codex window is labelled plugin-default', source('codex-native') === 'plugin-default', source('codex-native'))
  check('an agent-reported window keeps its label', source('minimax-code') === 'agent', source('minimax-code'))
  check('an override outranks both', source('qoder-cn') === 'override', source('qoder-cn'))
  check('a model with no advertised window falls back to plugin-default',
    await describeModels({
      providers: ['x'],
      overridesFor: () => ({}),
      rawList: async () => [{ id: 'm' }],
      rawResolve: async () => ({ context: { contextWindow: 1000 } }),
    }).then((all) => all[0]?.models[0]?.contextSource === 'plugin-default'))
}

// The settings page keeps the last fetched list per route on disk, so a restart
// still shows the models without starting every agent again.
{
  const dir = mkdtempSync(join(tmpdir(), 'dshbb-models-'))
  const file = join(dir, 'models.json')
  check('a missing cache reads as nothing', readModelCache(file, 'codex-native') === null)
  writeModelCache(file, 'codex-native', { provider: 'codex-native', models: [{ id: 'm' }] })
  const entry = readModelCache(file, 'codex-native')
  check('a written route reads back', entry?.route?.models?.[0]?.id === 'm')
  check('and carries the time it was fetched', typeof entry?.at === 'string' && entry.at.length > 0)
  writeModelCache(file, 'minimax-code', { provider: 'minimax-code', models: [] })
  check('one route does not disturb another', readModelCache(file, 'codex-native')?.route?.models?.length === 1)
  check('an unknown route reads as nothing', readModelCache(file, 'nope') === null)
  writeFileSync(file, '{ broken', 'utf8')
  check('a broken cache reads as nothing instead of throwing', readModelCache(file, 'codex-native') === null)
  check('a null path is ignored', readModelCache(null, 'codex-native') === null)
  writeModelCache(null, 'codex-native', { provider: 'codex-native' })
  rmSync(dir, { recursive: true, force: true })
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`)
  process.exit(1)
}
console.log('models: all checks passed')
