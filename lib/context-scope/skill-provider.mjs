// DSH 0.4 native `ctx.skills.registerProvider` integration for per-project & global
// zero-file-mutation skill loading / masking (0 Token when disabled).
//
// Coexistence guard: if `@michengai/dsh-skills-manager` is also loaded, we yield
// global skill toggles to it and ONLY publish overlays for explicit per-project
// overrides (using `rank - 2` so project overrides cleanly win without colliding).

import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { resolveService } from '../workspace-graph/utils.mjs'
import { discoverSkills, readSkillFullContent } from './skill-discovery.mjs'
import { evaluateSkillEnabled } from './scope-store.mjs'

export const DEMIURGE_SKILL_PROVIDER_NAME = 'dsh-demiurge-context-scope'

/**
 * Pure candidate builder: computes overlay & external skill candidates for one `cwd`.
 * - Disabled native skills receive a higher-priority (smaller `rank`) overlay with
 *   `invocation: { modelInvocable: false, userInvocable: false }` so DSH excludes them
 *   from the LLM system prompt (0 Token) without moving or editing any file on disk.
 * - Enabled external read-only skills (Claude/Codex/Cursor/etc.) are served directly.
 */
export function buildSkillProviderCandidates({
  scopeStore,
  cwd = null,
  externalManagerActive = false,
  nodeOverride = null,
  env = process.env,
  home = homedir(),
} = {}) {
  const state = scopeStore.getState()
  const matchedProject = cwd ? scopeStore.findProjectPolicyForCwd(cwd) : null
  const projectPolicy = matchedProject?.policy ?? null
  const discovered = discoverSkills({
    projectDir: cwd || null,
    env,
    home,
    customDirs: state.global.skills.customDirs || [],
  })

  // Group discovered entries by canonical skill name (same name may exist in multiple roots).
  const byName = new Map()
  for (const skill of discovered.skills) {
    const decision = evaluateSkillEnabled(skill, {
      globalSkills: state.global.skills,
      projectPolicy,
      nodeOverride,
    })
    if (!byName.has(skill.name)) byName.set(skill.name, [])
    byName.get(skill.name).push({ skill, ...decision })
  }

  const candidates = []
  const rankDelta = externalManagerActive ? 2 : 1

  for (const [name, group] of byName.entries()) {
    group.sort((a, b) => (a.skill.rank - b.skill.rank) || a.skill.key.localeCompare(b.skill.key))
    const hasNative = group.some((item) => item.skill.native)
    const enabledWinner = group.find((item) => item.enabled) || null
    const anyExplicitProject = group.some((item) => item.explicitProjectOverride)
    const minRank = Math.min(...group.map((item) => item.skill.rank))

    // Coexistence mode: when `dsh-skills-manager` is active and this project has NO
    // explicit override for this skill, do not emit any global overlay.
    if (externalManagerActive && !anyExplicitProject) continue

    if (!enabledWinner) {
      // Every copy of this skill is disabled for this cwd.
      // If a native DSH root owns a copy, emit a higher-priority tombstoned overlay so
      // DSH skips it completely from system prompt & `/` menu.
      if (!hasNative) continue
      const top = group[0].skill
      candidates.push({
        name,
        description: top.description || '',
        invocation: { modelInvocable: false, userInvocable: false },
        provider: DEMIURGE_SKILL_PROVIDER_NAME,
        source: top.sourceKey,
        rank: Math.max(1, minRank - rankDelta),
        locator: {
          skillKey: top.key,
          docPath: top.docPath,
          entryPath: top.entryPath,
          realEntryPath: top.realEntryPath,
          disabled: true,
        },
        resourceBase: { kind: 'directory', path: top.kind === 'bundle' ? top.realEntryPath : top.entryPath },
        path: top.docPath,
      })
      continue
    }

    const win = enabledWinner.skill
    // If the winning enabled skill is a native root with the highest priority and no
    // higher-priority native sibling was disabled, DSH's own filesystem provider already serves it.
    const higherNativeDisabled = group.some((item) => item.skill.native && !item.enabled && item.skill.rank < win.rank)
    if (win.native && !higherNativeDisabled && !externalManagerActive) {
      continue
    }
    if (win.native && !higherNativeDisabled && externalManagerActive && !enabledWinner.explicitProjectOverride) {
      continue
    }

    candidates.push({
      name,
      description: win.description || '',
      invocation: { modelInvocable: true, userInvocable: true },
      provider: DEMIURGE_SKILL_PROVIDER_NAME,
      source: win.sourceKey,
      rank: Math.max(1, minRank - rankDelta),
      locator: {
        skillKey: win.key,
        docPath: win.docPath,
        entryPath: win.entryPath,
        realEntryPath: win.realEntryPath,
        disabled: false,
      },
      resourceBase: { kind: 'directory', path: win.kind === 'bundle' ? win.realEntryPath : win.entryPath },
      path: win.docPath,
    })
  }

  return candidates.sort((a, b) => a.name.localeCompare(b.name))
}

export class SkillScopeRuntime {
  constructor({ ctx, scopeStore, onLedger = () => {} }) {
    this.ctx = ctx
    this.scopeStore = scopeStore
    this.onLedger = onLedger
    this.invalidators = new Set()
    this.agentDisposers = new Map()
    this.externalManagerDetected = false
    this._disposers = []
  }

  /** Detect whether `@michengai/dsh-skills-manager` is concurrently active on the host. */
  detectExternalSkillsManager() {
    let checked = false
    let found = false
    try {
      const pm = resolveService(this.ctx, 'pluginManager')
      if (pm && typeof pm.listBundles === 'function') {
        const bundles = pm.listBundles()
        if (Array.isArray(bundles)) {
          checked = true
          if (bundles.some((b) => String(b?.name ?? b?.id ?? '').includes('dsh-skills-manager') && b?.enabled === true)) {
            found = true
          }
        }
      }
      if (!found && pm && typeof pm.list === 'function') {
        const list = pm.list()
        if (Array.isArray(list)) {
          checked = true
          if (list.some((p) => String(p?.name ?? p?.id ?? '').includes('dsh-skills-manager') && p?.enabled !== false)) {
            found = true
          }
        }
      }
      if (!found) {
        const skillsSvc = resolveService(this.ctx, 'skills')
        const providers = skillsSvc?.providers ?? skillsSvc?._providers ?? null
        if (providers && typeof providers[Symbol.iterator] === 'function') {
          checked = true
          for (const p of providers) {
            const pName = String(p?.name ?? p?.provider?.name ?? '')
            if (pName.includes('dsh-skills-manager')) {
              found = true
              break
            }
          }
        }
      }
      // Fallback when host exposes no bundle/provider inspection API: check active desktop profile manifest.
      if (!checked && !found) {
        const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
        const profilePkg = join(dshHome, 'profiles', 'desktop', 'package.json')
        if (existsSync(profilePkg)) {
          const pkg = JSON.parse(readFileSync(profilePkg, 'utf8'))
          const bundles = pkg?.dsh?.profile?.bundles
          if (Array.isArray(bundles)) {
            checked = true
            found = bundles.some((name) => String(name ?? '').includes('dsh-skills-manager'))
          }
        }
      }
    } catch { /* non-fatal */ }
    if (checked) this.externalManagerDetected = found
    return this.externalManagerDetected
  }

  _createProvider(control, fallbackCwd = null) {
    if (typeof control?.invalidate === 'function') {
      this.invalidators.add(control.invalidate)
      if (control.signal && typeof control.signal.addEventListener === 'function') {
        control.signal.addEventListener('abort', () => {
          this.invalidators.delete(control.invalidate)
        }, { once: true })
      }
    }
    return {
      name: DEMIURGE_SKILL_PROVIDER_NAME,
      list: async (options = {}) => {
        const cwd = (typeof options?.cwd === 'string' && options.cwd.trim())
          ? options.cwd.trim()
          : (typeof fallbackCwd === 'function' ? fallbackCwd() : fallbackCwd)
        const externalManagerActive = this.detectExternalSkillsManager()
        return buildSkillProviderCandidates({
          scopeStore: this.scopeStore,
          cwd: cwd || null,
          externalManagerActive,
        })
      },
      get: async (candidate) => {
        const loc = candidate?.locator
        if (!loc || loc.disabled) return undefined
        const loaded = readSkillFullContent(loc.docPath)
        if (!loaded) return undefined
        return {
          name: candidate.name,
          description: candidate.description || loaded.frontmatter?.description || '',
          content: loaded.body,
          invocation: candidate.invocation || { modelInvocable: true, userInvocable: true },
          source: candidate.source,
          path: loc.docPath,
          resourceBase: candidate.resourceBase,
        }
      },
    }
  }

  _cwdOf(agent) {
    try {
      const wd = resolveService(this.ctx, 'workingDirectory')
      if (agent?.session && typeof wd?.get === 'function') {
        const dir = wd.get(agent.session)
        if (typeof dir === 'string' && dir.trim()) return dir.trim()
      }
    } catch { /* fall back to session header */ }
    return agent?.session?.header?.cwd || agent?.cwd || null
  }

  _installOnAgent(agent) {
    if (!agent?.id || this.agentDisposers.has(agent.id)) return
    const agentCtx = agent.ctx
    const skills = resolveService(agentCtx, 'skills')
    if (!skills || typeof skills.registerProvider !== 'function') return
    try {
      const dispose = skills.registerProvider((control) => this._createProvider(control, () => this._cwdOf(agent)))
      if (typeof dispose === 'function') this.agentDisposers.set(agent.id, dispose)
    } catch (error) {
      this.onLedger({ kind: 'context-scope-skill-agent-failed', agentId: agent.id, error: String(error?.message ?? error).slice(0, 180) })
    }
  }

  _uninstallOnAgent(agent) {
    const id = agent?.id
    if (!id) return
    const dispose = this.agentDisposers.get(id)
    this.agentDisposers.delete(id)
    if (typeof dispose === 'function') {
      try { dispose() } catch { /* ignore */ }
    }
  }

  attach() {
    const bindSkills = (scope, skills) => {
      if (!skills || typeof skills.registerProvider !== 'function') return
      const run = () => {
        const dispose = skills.registerProvider((control) => this._createProvider(control, null))
        return () => { try { dispose?.() } catch { /* ignore */ } }
      }
      if (typeof scope?.effect === 'function') {
        scope.effect(run, 'demiurge: context-scope global skill provider')
      } else {
        this._disposers.push(run())
      }
    }
    if (typeof this.ctx?.inject === 'function') {
      this.ctx.inject(['skills'], (scope) => bindSkills(scope, resolveService(scope, 'skills')))
    } else {
      bindSkills(this.ctx, resolveService(this.ctx, 'skills'))
    }

    if (typeof this.ctx?.on === 'function') {
      const setupAgentHooks = () => {
        const d1 = this.ctx.on('agent/created', ({ agent }) => this._installOnAgent(agent))
        const d2 = this.ctx.on('agent/disposed', ({ agent }) => this._uninstallOnAgent(agent))
        const agents = resolveService(this.ctx, 'agents')
        if (agents && typeof agents.list === 'function') {
          try {
            for (const a of agents.list()) this._installOnAgent(a)
          } catch { /* ignore */ }
        }
        return () => {
          try { d1?.() } catch { /* ignore */ }
          try { d2?.() } catch { /* ignore */ }
          for (const d of this.agentDisposers.values()) {
            try { d?.() } catch { /* ignore */ }
          }
          this.agentDisposers.clear()
        }
      }
      if (typeof this.ctx.effect === 'function') {
        this.ctx.effect(setupAgentHooks, 'demiurge: context-scope agent skill providers')
      } else {
        this._disposers.push(setupAgentHooks())
      }
    }
  }

  /** Invalidate DSH skill catalog caches & notify live Web `/` menus immediately. */
  invalidateAll() {
    for (const inv of this.invalidators) {
      try { inv() } catch { /* ignore */ }
    }
    try {
      if (typeof this.ctx?.emit === 'function') this.ctx.emit('commands/change')
    } catch { /* ignore */ }
    try {
      const sessions = resolveService(this.ctx, 'sessions')
      const list = typeof sessions?.list === 'function' ? sessions.list() : []
      for (const s of list) {
        const id = s?.id ?? s?.header?.id
        const preset = typeof s?.header?.agentPreset === 'string' ? s.header.agentPreset : null
        if (id && preset && typeof this.ctx?.emit === 'function') {
          this.ctx.emit('agent-preset/selected', id, preset)
        }
      }
    } catch { /* ignore */ }
  }

  dispose() {
    for (const d of this._disposers) {
      try { d?.() } catch { /* ignore */ }
    }
    this._disposers = []
  }
}
