// Reusable Orchestration Topology Templates for Workspace Graph.
//
// Persisted under `<demiurgeDataDir>/templates.json` (defaults to `~/.dsh/demiurge/templates.json`)
// using atomic cross-platform writes so users can save mature multi-agent topologies
// (roles, routing, permissions, edges, relative offsets) and instantiate them in one click.

import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { atomicWriteFileSync } from '../shared/fs-utils.mjs'
import { clip, isObject } from './utils.mjs'

const MAX_TEMPLATES = 40

export function defaultTemplatesFile() {
  return join(homedir(), '.dsh', 'demiurge', 'templates.json')
}

function sanitizeNodeSpec(raw, idx) {
  if (!isObject(raw)) return null
  const key = clip(String(raw.key || `n${idx + 1}`).trim() || `n${idx + 1}`, 40)
  const role = ['general', 'decision', 'architect', 'implementer', 'reviewer', 'researcher', 'tester'].includes(raw.role)
    ? raw.role
    : 'general'
  const perm = ['read-only', 'workspace-write', 'danger-full-access'].includes(raw.permissionPreset)
    ? raw.permissionPreset
    : null
  return {
    key,
    title: clip(String(raw.title || `节点 ${idx + 1}`).trim() || `节点 ${idx + 1}`, 60),
    role,
    taskId: raw.taskId ? clip(String(raw.taskId).trim(), 32) : null,
    provider: typeof raw.provider === 'string' && raw.provider.trim() ? raw.provider.trim() : 'dsh',
    model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : null,
    reasoningEffort: typeof raw.reasoningEffort === 'string' && raw.reasoningEffort.trim() ? raw.reasoningEffort.trim() : null,
    permissionPreset: perm,
    isolation: raw.isolation === 'worktree' ? 'worktree' : 'shared',
    joinPolicy: ['manual', 'on_any', 'on_all_upstream'].includes(raw.joinPolicy) ? raw.joinPolicy : (role === 'reviewer' ? 'on_all_upstream' : 'on_any'),
    dx: Number.isFinite(raw.dx) ? Math.round(Number(raw.dx)) : 0,
    dy: Number.isFinite(raw.dy) ? Math.round(Number(raw.dy)) : 0,
  }
}

function sanitizeEdgeSpec(raw, validKeys) {
  if (!isObject(raw)) return null
  const fromKey = String(raw.fromKey ?? '').trim()
  const toKey = String(raw.toKey ?? '').trim()
  if (!fromKey || !toKey || fromKey === toKey || !validKeys.has(fromKey) || !validKeys.has(toKey)) return null
  const kind = ['context', 'delegate', 'fork', 'feedback'].includes(raw.kind) ? raw.kind : 'context'
  const mode = raw.mode === 'full' ? 'full' : 'brief'
  const trigger = raw.trigger === 'auto_wake' ? 'auto_wake' : 'manual'
  return { fromKey, toKey, kind, mode, trigger }
}

export function sanitizeTemplate(raw) {
  if (!isObject(raw)) throw new Error('template payload must be an object')
  const name = clip(String(raw.name ?? '').trim(), 60)
  if (!name) throw new Error('模板名称不能为空')
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : []
  const nodes = []
  const seenKeys = new Set()
  for (let i = 0; i < rawNodes.length && nodes.length < 24; i++) {
    const spec = sanitizeNodeSpec(rawNodes[i], i)
    if (!spec || seenKeys.has(spec.key)) continue
    seenKeys.add(spec.key)
    nodes.push(spec)
  }
  if (nodes.length === 0) throw new Error('模板至少需要包含 1 个节点')
  const edges = []
  const seenEdges = new Set()
  for (const e of (Array.isArray(raw.edges) ? raw.edges : [])) {
    const spec = sanitizeEdgeSpec(e, seenKeys)
    if (!spec) continue
    const eid = `${spec.fromKey}->${spec.toKey}`
    if (seenEdges.has(eid)) continue
    seenEdges.add(eid)
    edges.push(spec)
  }
  const rawMaxRounds = Number(raw.maxRounds)
  const maxRounds = Number.isFinite(rawMaxRounds)
    ? (rawMaxRounds === 0 ? 0 : Math.max(1, Math.min(10, Math.round(rawMaxRounds))))
    : 3
  const automationMode = ['manual', 'semi_auto', 'full_auto'].includes(raw.automationMode)
    ? raw.automationMode
    : 'semi_auto'
  return {
    id: typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 64)
      : `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    description: clip(String(raw.description ?? '').trim(), 200),
    maxRounds,
    automationMode,
    nodes,
    edges,
    createdAt: Number.isFinite(raw.createdAt) ? Number(raw.createdAt) : Date.now(),
    updatedAt: Date.now(),
  }
}

/**
 * Extract a portable topology template (using relative coordinates `dx/dy`)
 * from an existing workspace graph or one specific closed-loop run/group.
 */
export function extractTemplateFromGraph(graph, {
  name,
  description = '',
  runId = null,
  onlyActiveGroup = true,
} = {}) {
  if (!graph?.nodes) throw new Error('画布为空，无法保存模板')
  const run = runId
    ? graph.runs?.[String(runId)]
    : (graph.activeRunId ? graph.runs?.[graph.activeRunId] : null)
  const targetGroupId = onlyActiveGroup && run?.groupId ? run.groupId : null
  const allVisible = Object.values(graph.nodes).filter(
    (n) => n && !n.hiddenOnCanvas && n.kind !== 'planned-node',
  )
  let picked = targetGroupId
    ? allVisible.filter((n) => n.groupId === targetGroupId || n.id === run?.leadNodeId)
    : allVisible
  if (picked.length === 0) picked = allVisible
  if (picked.length === 0) throw new Error('当前画布没有可保存的节点')

  // Sort deterministically: decision lead first, then left-to-right, top-to-bottom.
  picked.sort((a, b) => {
    const aLead = a.id === run?.leadNodeId || a.role === 'decision' ? 0 : 1
    const bLead = b.id === run?.leadNodeId || b.role === 'decision' ? 0 : 1
    if (aLead !== bLead) return aLead - bLead
    return ((a.x || 0) - (b.x || 0)) || ((a.y || 0) - (b.y || 0))
  })

  const minX = Math.min(...picked.map((n) => Number(n.x) || 0))
  const minY = Math.min(...picked.map((n) => Number(n.y) || 0))
  const keyById = new Map()
  const usedKeys = new Set()
  const nodes = picked.map((n, idx) => {
    let baseKey = String(n.currentTaskId || (n.role === 'decision' ? 'LEAD' : (n.role === 'reviewer' ? 'REV' : `N${idx + 1}`))).trim()
    baseKey = baseKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || `N${idx + 1}`
    let key = baseKey
    let suffix = 2
    while (usedKeys.has(key)) { key = `${baseKey}_${suffix++}` }
    usedKeys.add(key)
    keyById.set(n.id, key)
    return {
      key,
      title: n.alias || n.title || key,
      role: n.role || 'general',
      taskId: n.currentTaskId || null,
      provider: n.route?.providerId || 'dsh',
      model: n.route?.model || null,
      reasoningEffort: n.route?.reasoningEffort || null,
      permissionPreset: n.permissionPreset || null,
      isolation: n.isolation === 'worktree' ? 'worktree' : 'shared',
      joinPolicy: n.joinPolicy || (n.role === 'reviewer' ? 'on_all_upstream' : 'on_any'),
      dx: Math.round((Number(n.x) || 0) - minX),
      dy: Math.round((Number(n.y) || 0) - minY),
    }
  })

  const edges = []
  for (const e of Object.values(graph.edges || {})) {
    if (!e) continue
    const fromKey = keyById.get(e.from)
    const toKey = keyById.get(e.to)
    if (!fromKey || !toKey || fromKey === toKey) continue
    edges.push({
      fromKey,
      toKey,
      kind: e.kind || 'context',
      mode: e.mode === 'full' ? 'full' : 'brief',
      trigger: e.trigger === 'auto_wake' ? 'auto_wake' : 'manual',
    })
  }

  return sanitizeTemplate({
    name,
    description,
    maxRounds: run?.maxRounds ?? 3,
    automationMode: run?.automationMode || graph.automationMode || 'semi_auto',
    nodes,
    edges,
  })
}

export class WorkspaceTemplateStore {
  constructor({ filePath = defaultTemplatesFile() } = {}) {
    this.filePath = filePath
    this._loaded = false
    this._templates = []
  }

  _ensureLoaded() {
    if (this._loaded) return
    this._loaded = true
    if (!this.filePath || !existsSync(this.filePath)) {
      this._templates = []
      return
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8'))
      const rawList = Array.isArray(parsed?.templates) ? parsed.templates : (Array.isArray(parsed) ? parsed : [])
      this._templates = []
      for (const item of rawList) {
        try { this._templates.push(sanitizeTemplate(item)) } catch { /* skip corrupt entry */ }
      }
    } catch {
      this._templates = []
    }
  }

  _persist() {
    if (!this.filePath) return
    mkdirSync(dirname(this.filePath), { recursive: true })
    atomicWriteFileSync(this.filePath, JSON.stringify({ version: 1, templates: this._templates }, null, 2))
  }

  list() {
    this._ensureLoaded()
    return this._templates.map((t) => ({ ...t }))
  }

  get(id) {
    this._ensureLoaded()
    const key = String(id ?? '').trim()
    return this._templates.find((t) => t.id === key) ?? null
  }

  save(raw) {
    this._ensureLoaded()
    const tpl = sanitizeTemplate(raw)
    const idx = this._templates.findIndex((t) => t.id === tpl.id)
    if (idx >= 0) {
      tpl.createdAt = this._templates[idx].createdAt
      this._templates[idx] = tpl
    } else {
      this._templates.unshift(tpl)
      if (this._templates.length > MAX_TEMPLATES) {
        this._templates = this._templates.slice(0, MAX_TEMPLATES)
      }
    }
    this._persist()
    return { ...tpl }
  }

  delete(id) {
    this._ensureLoaded()
    const key = String(id ?? '').trim()
    const before = this._templates.length
    this._templates = this._templates.filter((t) => t.id !== key)
    if (this._templates.length === before) return false
    this._persist()
    return true
  }
}
