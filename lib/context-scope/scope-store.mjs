// Persistent store for Global & Per-Project MCP + Skill dynamic loading policies.
// Stored at `~/.dsh/demiurge/project-scopes.json` with atomic writes and
// upward directory matching (so subdirectories & git worktrees resolve cleanly).
// Also reserves a `nodeOverride` hook slot for future per-canvas-node scoping.

import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { atomicWriteFileSync, normalizePathKey } from '../shared/fs-utils.mjs'

export const DEFAULT_ENABLED_SKILL_SOURCES = {
  'user-dsh': true,
  'user-agents': true,
  'bundled-office': true,
  'project-dsh': true,
  'project-agents': true,
  claude: false,
  codex: false,
  cursor: false,
  gemini: false,
  opencode: false,
  windsurf: false,
  'project-claude': false,
  'project-codex': false,
  'project-cursor': false,
}

export function defaultScopeStorePath(env = process.env, home = homedir()) {
  return join(env?.DSH_HOME || join(home, '.dsh'), 'demiurge', 'project-scopes.json')
}

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function uniqStrings(list) {
  if (!Array.isArray(list)) return []
  return [...new Set(list.filter((s) => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim()))].sort()
}

function normalizeMode(raw) {
  return raw === 'allowlist' || raw === 'denylist' ? raw : 'inherit'
}

/**
 * Resolve a DSH Workspace's main directory across both DSH 0.4 (`defaultEnvironmentId` +
 * `workspaceRegistry.environments.mainDirectory`) and legacy `workspace.path` / `workspace.cwd`.
 */
export function resolveWorkspaceMainDir(workspaceRegistry, workspace) {
  if (!workspace || typeof workspace !== 'object') return ''
  if (typeof workspace.path === 'string' && workspace.path.trim()) return workspace.path.trim()
  if (typeof workspace.cwd === 'string' && workspace.cwd.trim()) return workspace.cwd.trim()
  const envId = workspace.defaultEnvironmentId
  if (envId && workspaceRegistry?.environments) {
    try {
      if (typeof workspaceRegistry.environments.mainDirectory === 'function') {
        const dir = workspaceRegistry.environments.mainDirectory(envId)
        if (typeof dir === 'string' && dir.trim()) return dir.trim()
      }
      if (typeof workspaceRegistry.environments.get === 'function') {
        const envObj = workspaceRegistry.environments.get(envId)
        const dir = envObj?.mainDirectory ?? envObj?.directory ?? envObj?.path ?? ''
        if (typeof dir === 'string' && dir.trim()) return dir.trim()
      }
    } catch { /* ignore unavailable environment */ }
  }
  return ''
}

export function createDefaultScopeState() {
  return {
    version: 1,
    global: {
      skills: {
        enabledSources: { ...DEFAULT_ENABLED_SKILL_SOURCES },
        skillOverrides: {},
        customDirs: [],
      },
      mcp: {
        disabledServers: [],
      },
    },
    projects: {},
  }
}

function normalizeProjectPolicy(raw) {
  const src = isObject(raw) ? raw : {}
  const sk = isObject(src.skills) ? src.skills : {}
  const mc = isObject(src.mcp) ? src.mcp : {}
  return {
    workspaceId: typeof src.workspaceId === 'string' ? src.workspaceId.trim() : null,
    title: typeof src.title === 'string' ? src.title.trim().slice(0, 80) : '',
    updatedAt: Number.isFinite(src.updatedAt) ? Number(src.updatedAt) : Date.now(),
    skills: {
      mode: normalizeMode(sk.mode),
      enabledSkillKeys: uniqStrings(sk.enabledSkillKeys),
      disabledSkillKeys: uniqStrings(sk.disabledSkillKeys),
    },
    mcp: {
      mode: normalizeMode(mc.mode),
      enabledServerIds: uniqStrings(mc.enabledServerIds),
      disabledServerIds: uniqStrings(mc.disabledServerIds),
    },
  }
}

export function normalizeScopeState(raw) {
  const base = createDefaultScopeState()
  if (!isObject(raw)) return base
  if (isObject(raw.global)) {
    const gSkills = isObject(raw.global.skills) ? raw.global.skills : {}
    if (isObject(gSkills.enabledSources)) {
      for (const [k, v] of Object.entries(gSkills.enabledSources)) {
        if (typeof v === 'boolean') base.global.skills.enabledSources[k] = v
      }
    }
    if (isObject(gSkills.skillOverrides)) {
      for (const [k, v] of Object.entries(gSkills.skillOverrides)) {
        if (typeof v === 'boolean' && k.trim()) base.global.skills.skillOverrides[k.trim()] = v
      }
    }
    base.global.skills.customDirs = uniqStrings(gSkills.customDirs).slice(0, 8)
    const gMcp = isObject(raw.global.mcp) ? raw.global.mcp : {}
    base.global.mcp.disabledServers = uniqStrings(gMcp.disabledServers)
  }
  if (isObject(raw.projects)) {
    for (const [rawPath, entry] of Object.entries(raw.projects)) {
      const key = normalizePathKey(rawPath)
      if (!key) continue
      base.projects[key] = normalizeProjectPolicy(entry)
    }
  }
  return base
}

/**
 * Evaluate whether one skill is enabled for a given `(projectPolicy, globalSkillsPolicy, nodeOverride)`.
 * Returns `{ enabled: boolean, explicitProjectOverride: boolean }`.
 */
export function evaluateSkillEnabled(skill, { globalSkills, projectPolicy = null, nodeOverride = null } = {}) {
  const gSources = globalSkills?.enabledSources || DEFAULT_ENABLED_SKILL_SOURCES
  const gOverrides = globalSkills?.skillOverrides || {}
  const sourceDefault = Object.prototype.hasOwnProperty.call(gSources, skill.sourceKey)
    ? Boolean(gSources[skill.sourceKey])
    : Boolean(skill.native)
  const globalEnabled = Object.prototype.hasOwnProperty.call(gOverrides, skill.key)
    ? Boolean(gOverrides[skill.key])
    : sourceDefault

  // Reserved per-node override slot for future canvas node-level scoping.
  if (nodeOverride && isObject(nodeOverride.skills)) {
    if (Array.isArray(nodeOverride.skills.disabledSkillKeys) && nodeOverride.skills.disabledSkillKeys.includes(skill.key)) {
      return { enabled: false, explicitProjectOverride: true }
    }
    if (Array.isArray(nodeOverride.skills.enabledSkillKeys) && nodeOverride.skills.enabledSkillKeys.includes(skill.key)) {
      return { enabled: true, explicitProjectOverride: true }
    }
  }

  const pSkills = projectPolicy?.skills
  if (!pSkills || pSkills.mode === 'inherit') {
    return { enabled: globalEnabled, explicitProjectOverride: false }
  }
  if (pSkills.mode === 'allowlist') {
    const allowed = pSkills.enabledSkillKeys.includes(skill.key)
    return { enabled: allowed, explicitProjectOverride: true }
  }
  // denylist
  if (pSkills.disabledSkillKeys.includes(skill.key)) {
    return { enabled: false, explicitProjectOverride: true }
  }
  if (pSkills.enabledSkillKeys.includes(skill.key)) {
    return { enabled: true, explicitProjectOverride: true }
  }
  return { enabled: globalEnabled, explicitProjectOverride: false }
}

/**
 * Evaluate whether one MCP server (`serverId` such as `context7` or `hub:playwright`)
 * is enabled for a given `(projectPolicy, globalMcpPolicy, nodeOverride)`.
 */
export function evaluateMcpServerEnabled(serverId, { globalMcp, projectPolicy = null, nodeOverride = null } = {}) {
  const id = String(serverId ?? '').trim()
  if (!id) return false
  const globalDisabled = Array.isArray(globalMcp?.disabledServers) && globalMcp.disabledServers.includes(id)
  const globalEnabled = !globalDisabled

  if (nodeOverride && isObject(nodeOverride.mcp)) {
    if (Array.isArray(nodeOverride.mcp.disabledServerIds) && nodeOverride.mcp.disabledServerIds.includes(id)) return false
    if (Array.isArray(nodeOverride.mcp.enabledServerIds) && nodeOverride.mcp.enabledServerIds.includes(id)) return true
  }

  const pMcp = projectPolicy?.mcp
  if (!pMcp || pMcp.mode === 'inherit') return globalEnabled
  if (pMcp.mode === 'allowlist') return pMcp.enabledServerIds.includes(id)
  // denylist
  if (pMcp.disabledServerIds.includes(id)) return false
  if (pMcp.enabledServerIds.includes(id)) return true
  return globalEnabled
}

export class ContextScopeStore {
  constructor({ filePath = defaultScopeStorePath(), onChange = null } = {}) {
    this.filePath = filePath
    this.onChange = typeof onChange === 'function' ? onChange : null
    this._loaded = false
    this._state = createDefaultScopeState()
  }

  _ensureLoaded() {
    if (this._loaded) return
    this._loaded = true
    if (!this.filePath || !existsSync(this.filePath)) {
      this._state = createDefaultScopeState()
      return
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8'))
      this._state = normalizeScopeState(parsed)
    } catch {
      this._state = createDefaultScopeState()
    }
  }

  _persist(reason = 'update') {
    if (this.filePath) {
      mkdirSync(dirname(this.filePath), { recursive: true })
      atomicWriteFileSync(this.filePath, JSON.stringify(this._state, null, 2))
    }
    if (this.onChange) {
      try { this.onChange(this.getState(), reason) } catch { /* ignore */ }
    }
  }

  getState() {
    this._ensureLoaded()
    return JSON.parse(JSON.stringify(this._state))
  }

  /** Match exact project key or nearest enclosing ancestor project path (supports subdirs & worktrees). */
  findProjectPolicyForCwd(cwd) {
    this._ensureLoaded()
    const key = normalizePathKey(cwd)
    if (!key) return null
    if (this._state.projects[key]) {
      return { projectKey: key, policy: this._state.projects[key] }
    }
    let bestKey = null
    for (const candidate of Object.keys(this._state.projects)) {
      if (key.startsWith(`${candidate}/`)) {
        if (!bestKey || candidate.length > bestKey.length) bestKey = candidate
      }
    }
    return bestKey ? { projectKey: bestKey, policy: this._state.projects[bestKey] } : null
  }

  getProjectPolicy(projectPath) {
    this._ensureLoaded()
    const key = normalizePathKey(projectPath)
    if (!key) return null
    return this._state.projects[key] ? JSON.parse(JSON.stringify(this._state.projects[key])) : null
  }

  updateGlobal({ skills, mcp } = {}) {
    this._ensureLoaded()
    if (isObject(skills)) {
      if (isObject(skills.enabledSources)) {
        for (const [k, v] of Object.entries(skills.enabledSources)) {
          if (typeof v === 'boolean') this._state.global.skills.enabledSources[k] = v
        }
      }
      if (isObject(skills.skillOverrides)) {
        const next = { ...this._state.global.skills.skillOverrides }
        for (const [k, v] of Object.entries(skills.skillOverrides)) {
          if (v === null || v === undefined) delete next[k]
          else if (typeof v === 'boolean' && k.trim()) next[k.trim()] = v
        }
        this._state.global.skills.skillOverrides = next
      }
      if (Array.isArray(skills.customDirs)) {
        this._state.global.skills.customDirs = uniqStrings(skills.customDirs).slice(0, 8)
      }
    }
    if (isObject(mcp) && Array.isArray(mcp.disabledServers)) {
      this._state.global.mcp.disabledServers = uniqStrings(mcp.disabledServers)
    }
    this._persist('global-updated')
    return this.getState()
  }

  updateProject(projectPath, patch = {}) {
    this._ensureLoaded()
    const key = normalizePathKey(projectPath)
    if (!key) throw new Error('projectPath is required')
    const prev = this._state.projects[key] ?? normalizeProjectPolicy({})
    const next = normalizeProjectPolicy({
      ...prev,
      workspaceId: patch.workspaceId !== undefined ? patch.workspaceId : prev.workspaceId,
      title: patch.title !== undefined ? patch.title : prev.title,
      skills: isObject(patch.skills) ? { ...prev.skills, ...patch.skills } : prev.skills,
      mcp: isObject(patch.mcp) ? { ...prev.mcp, ...patch.mcp } : prev.mcp,
      updatedAt: Date.now(),
    })
    this._state.projects[key] = next
    this._persist('project-updated')
    return JSON.parse(JSON.stringify(next))
  }

  resetProject(projectPath) {
    this._ensureLoaded()
    const key = normalizePathKey(projectPath)
    if (!key || !this._state.projects[key]) return false
    delete this._state.projects[key]
    this._persist('project-reset')
    return true
  }
}
