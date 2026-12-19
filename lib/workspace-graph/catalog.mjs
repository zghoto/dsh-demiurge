// DSH workspace / session / turn catalog adapter for Workspace Graph v2.
//
// Reads DSH host services strictly through documented `0.3.0-rc.4` APIs:
//   - `ctx.workspaceRegistry` for projects, archived/pinned sets
//   - `ctx.sessionQuery` for cold+live session headers, `readSurface`, `readSession`, `observeSession`
//   - `ctx.sessionProjections` for lazy `turnOutline` projection
// All reads are read-only and never activate idle agents or write custom events
// into DSH's native session logs.

import { createHash } from 'node:crypto'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

const clip = (value, max = 120) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Extract plain text from a DSH message or content block array. */
export function extractContentText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (typeof block === 'string') {
      parts.push(block)
    } else if (isObject(block)) {
      if (block.type === 'text' && typeof block.text === 'string') {
        parts.push(block.text)
      } else if (block.type === 'thinking' || block.type === 'reasoning') {
        // Never leak hidden reasoning blocks into session briefs.
      }
    }
  }
  return parts.join('\n').trim()
}

/** Normalize a filesystem path for loose cross-platform equality checks. */
export function normalizePathKey(p) {
  const raw = String(p ?? '').trim()
  if (!raw) return ''
  return raw.replace(/\\/g, '/').replace(/\/+$/, '')
}

/** Return a safe filename segment for workspace/session identifiers. */
export function safeGraphFileName(id) {
  const raw = String(id ?? '').trim()
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 96)
  if (!cleaned) return 'default'
  if (cleaned === raw) return cleaned
  const hash = createHash('sha256').update(raw).digest('hex').slice(0, 8)
  return `${cleaned.slice(0, 86)}_${hash}`
}

function resolveService(scope, name) {
  if (!scope) return null
  if (typeof scope.get === 'function') {
    try { return scope.get(name) || null } catch { return null }
  }
  try { return scope[name] || null } catch { return null }
}

/** Return true when a `user/message` event came from a real human (not system-reminder/tool/context). */
export function isHumanUserMessageEvent(ev) {
  if (!ev || ev.type !== 'user/message') return false
  const data = ev.data ?? ev
  const kind = data?.source?.kind
  if (kind && kind !== 'user' && kind !== 'retry') return false
  const text = extractContentText(data?.content ?? data?.message?.content).trim()
  if (!text) return false
  if (/^<(?:system-reminder|referenced-session-context|available-skills|environment)\b/i.test(text)) {
    return false
  }
  return true
}

/** Strip embedded `<system-reminder>...</system-reminder>` blocks from user text. */
export function stripSystemBlocks(text) {
  return String(text ?? '')
    .replace(/<system-reminder[\s\S]*?<\/system-reminder>/gi, '')
    .replace(/<referenced-session-context[\s\S]*?<\/referenced-session-context>/gi, '')
    .trim()
}
/**
 * Determine whether a SessionHeader represents a user-facing project session
 * (as opposed to a hidden subagent or side-chat).
 */
export function isPrimaryProjectSession(header) {
  if (!header || typeof header !== 'object') return false
  const origin = header.origin
  if (origin === 'subagent' || origin === 'side') return false
  return typeof header.id === 'string' && header.id.length > 0
}

/**
 * Derive a quick preview object from a list of DSH SessionEvents (or surface
 * events) without retaining full payloads in memory.
 */
export function summarizeSurfaceEvents(events = []) {
  let turnCount = 0
  let lastUser = ''
  let lastAssistant = ''
  let lastTimestamp = 0
  let lastTodo = null
  let toolCount = 0
  let hasTurnEnd = false

  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue
    const ts = typeof ev.ts === 'number' ? ev.ts : (typeof ev.timestamp === 'number' ? ev.timestamp : Date.parse(ev.timestamp ?? '') || 0)
    if (ts > lastTimestamp) lastTimestamp = ts
    const type = ev.type
    if (type === 'turn/start') {
      turnCount += 1
    } else if (type === 'turn/end') {
      hasTurnEnd = true
    } else if (type === 'tool/call') {
      toolCount += 1
    } else if (type === 'user/message') {
      if (!isHumanUserMessageEvent(ev)) continue
      const data = ev.data ?? ev
      const text = stripSystemBlocks(extractContentText(data?.content ?? data?.message?.content))
      if (text) lastUser = text
    } else if (type === 'assistant/message') {
      const data = ev.data ?? ev
      const msg = data?.message ?? data
      const text = extractContentText(msg?.content)
      if (text) lastAssistant = text
    } else if (type === 'todo/write') {
      lastTodo = ev.data ?? null
    }
  }

  return {
    turnCount,
    toolCount,
    hasTurnEnd,
    lastUser: clip(lastUser, 140),
    lastAssistant: clip(lastAssistant, 180),
    preview: clip(lastAssistant || lastUser, 140),
    lastTimestamp,
    lastTodo,
  }
}

/**
 * Parse raw DSH SessionEvents into ordered L2 turns with exact `endSeq`
 * boundaries so `ctx.sessionController.fork({ sessionId, atSeq })` can slice
 * cleanly at any turn.
 */
export function parseTurnsFromEvents(events = [], outline = []) {
  const outlineByTurn = new Map()
  if (Array.isArray(outline)) {
    for (const item of outline) {
      if (item && Number.isFinite(item.turn)) outlineByTurn.set(Number(item.turn), item)
    }
  }

  const turns = []
  let current = null
  let maxSeq = 0

  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue
    const seq = Number.isFinite(ev.seq) ? Number(ev.seq) : null
    if (seq !== null && seq > maxSeq) maxSeq = seq
    const ts = typeof ev.ts === 'number' ? ev.ts : (Date.parse(ev.timestamp ?? '') || 0)

    if (ev.type === 'turn/start') {
      const turnNum = Number(ev.data?.turn ?? turns.length + 1)
      current = {
        turn: turnNum,
        seq: seq ?? maxSeq,
        endSeq: seq ?? maxSeq,
        prompt: '',
        response: '',
        toolCount: 0,
        tools: [],
        timestamp: ts || 0,
        reason: null,
        completed: false,
      }
      turns.push(current)
      continue
    }

    if (!current) continue

    if (seq !== null && seq > current.endSeq) current.endSeq = seq
    if (ts > 0 && current.timestamp === 0) current.timestamp = ts

    if (ev.type === 'user/message') {
      if (!isHumanUserMessageEvent(ev)) continue
      const data = ev.data ?? ev
      const text = stripSystemBlocks(extractContentText(data?.content ?? data?.message?.content))
      if (text && !current.prompt) current.prompt = text
    } else if (ev.type === 'assistant/message') {
      const data = ev.data ?? ev
      const msg = data?.message ?? data
      const text = extractContentText(msg?.content)
      if (text) current.response = text
    } else if (ev.type === 'tool/call') {
      current.toolCount += 1
      const name = ev.data?.name ?? ev.data?.toolName ?? ev.data?.call?.name
      if (typeof name === 'string' && name.trim() && current.tools.length < 12) {
        current.tools.push(name.trim())
      }
    } else if (ev.type === 'turn/end') {
      current.endSeq = seq ?? current.endSeq
      current.reason = ev.data?.reason ?? 'completed'
      current.completed = true
      current = null
    }
  }

  // Merge native `turnOutline` previews where event log was compacted/missing.
  for (const t of turns) {
    const o = outlineByTurn.get(t.turn)
    if (o) {
      if (!t.prompt && typeof o.prompt === 'string') t.prompt = o.prompt
      if (!t.response && typeof o.response === 'string') t.response = o.response
      if (!Number.isFinite(t.seq) && Number.isFinite(o.seq)) t.seq = Number(o.seq)
    }
    t.promptPreview = clip(t.prompt, 120)
    t.responsePreview = clip(t.response, 180)
  }

  // If events were unavailable but outline exists, expose outline entries directly.
  if (turns.length === 0 && outlineByTurn.size > 0) {
    for (const o of [...outlineByTurn.values()].sort((a, b) => a.turn - b.turn)) {
      turns.push({
        turn: Number(o.turn),
        seq: Number(o.seq ?? 0),
        endSeq: Number(o.seq ?? 0),
        prompt: String(o.prompt ?? ''),
        response: String(o.response ?? ''),
        promptPreview: clip(o.prompt, 120),
        responsePreview: clip(o.response, 180),
        toolCount: 0,
        tools: [],
        timestamp: 0,
        reason: 'completed',
        completed: true,
      })
    }
  }

  return turns
}

export class WorkspaceCatalog {
  /**
   * @param {object} options
   * @param {object} options.ctx DSH plugin context
   * @param {(sessionId: string) => object|undefined} [options.agentForSession]
   */
  constructor({ ctx, agentForSession = () => undefined } = {}) {
    this.ctx = ctx
    this.agentForSession = agentForSession
    /** Short-lived surface summary cache keyed by sessionId. */
    this.digestCache = new Map()
    /** Short-lived projects+sessions list cache to keep canvas interactions instant. */
    this.projectsCache = new Map()
    /** Cached per-session title strings to avoid repeated cold reads. */
    this.titleCache = new Map()
  }

  get workspaceRegistry() {
    return resolveService(this.ctx, 'workspaceRegistry')
  }

  get sessionQuery() {
    return resolveService(this.ctx, 'sessionQuery')
  }

  get sessionProjections() {
    return resolveService(this.ctx, 'sessionProjections')
  }

  get sessionStore() {
    return resolveService(this.ctx, 'sessions')
  }

  archivedSet() {
    const list = this.workspaceRegistry?.archivedSessionIds
    return new Set(Array.isArray(list) ? list : [])
  }

  pinnedSet() {
    const list = this.workspaceRegistry?.pinnedSessionIds
    return new Set(Array.isArray(list) ? list : [])
  }

  /** List all registered workspaces with normalized fields. */
  listWorkspaces() {
    const reg = this.workspaceRegistry
    if (!reg || typeof reg.list !== 'function') return []
    let items = []
    try { items = reg.list() ?? [] } catch { items = [] }
    return items.map((ws) => ({
      workspaceId: String(ws.id ?? ws.workspaceId ?? ''),
      path: String(ws.path ?? ''),
      title: String(ws.title ?? ws.path ?? ws.id ?? 'Project'),
      sessionIds: Array.isArray(ws.sessionIds) ? ws.sessionIds.map(String) : [],
      createdAt: ws.createdAt ?? null,
      updatedAt: ws.updatedAt ?? null,
    })).filter((ws) => ws.workspaceId.length > 0)
  }

  /** Lookup a single workspace by id. */
  getWorkspace(workspaceId) {
    const id = String(workspaceId ?? '').trim()
    if (!id) return null
    const reg = this.workspaceRegistry
    if (reg && typeof reg.get === 'function') {
      const ws = reg.get(id)
      if (ws) {
        return {
          workspaceId: String(ws.id ?? ws.workspaceId ?? id),
          path: String(ws.path ?? ''),
          title: String(ws.title ?? ws.path ?? id),
          sessionIds: Array.isArray(ws.sessionIds) ? ws.sessionIds.map(String) : [],
          createdAt: ws.createdAt ?? null,
          updatedAt: ws.updatedAt ?? null,
        }
      }
    }
    return this.listWorkspaces().find((ws) => ws.workspaceId === id) ?? null
  }

  /** Return all live + persisted session records from `sessionQuery` (header-only). */
  async listSessionRecords() {
    const sq = this.sessionQuery
    if (sq && typeof sq.listSessions === 'function') {
      try {
        const records = await sq.listSessions()
        if (Array.isArray(records)) return records
      } catch { /* fall back to live store */ }
    }
    const store = this.sessionStore
    if (store && typeof store.list === 'function') {
      try {
        return (store.list() ?? []).map((s) => ({
          header: s.header ?? { id: s.id, cwd: s.cwd, title: s.title, updatedAt: s.updatedAt, createdAt: s.createdAt },
          live: true,
          persisted: false,
        }))
      } catch { /* ignore */ }
    }
    return []
  }

  /** Resolve a sessionId's owning workspace metadata (best effort). */
  findWorkspaceForHeader(header, workspaces = null) {
    const list = workspaces ?? this.listWorkspaces()
    const sid = header?.id
    if (sid) {
      const byMembership = list.find((w) => w.sessionIds.includes(sid))
      if (byMembership) return byMembership
    }
    const cwdKey = normalizePathKey(header?.cwd)
    if (cwdKey) {
      const byPath = list.find((w) => normalizePathKey(w.path) === cwdKey)
      if (byPath) return byPath
    }
    return null
  }

  /** Read title snapshot for a sessionId, falling back to header.title. */
  async readTitles(sessionIds = []) {
    const map = new Map()
    const missing = []
    for (const rawId of sessionIds) {
      const id = String(rawId ?? '').trim()
      if (!id) continue
      const cached = this.titleCache.get(id)
      if (cached && (Date.now() - cached.at) < 60_000) {
        map.set(id, cached.title)
      } else {
        missing.push(id)
      }
    }
    const sq = this.sessionQuery
    if (sq && typeof sq.readTitleSnapshots === 'function' && missing.length > 0) {
      try {
        const snaps = await sq.readTitleSnapshots(missing)
        if (Array.isArray(snaps)) {
          // DSH 0.3.0-rc.4 returns SessionTitleObservationResult[]
          for (const obs of snaps) {
            if (!obs || obs.status === 'rejected') continue
            const id = String(obs.value?.session?.id ?? obs.sessionId ?? '').trim()
            const title = obs.value?.title?.title
              ?? (typeof obs.title === 'string' ? obs.title : obs.title?.title)
              ?? obs.value?.title
              ?? ''
            if (id && typeof title === 'string' && title.trim()) {
              const clean = title.trim()
              map.set(id, clean)
              this.titleCache.set(id, { title: clean, at: Date.now() })
            }
          }
        } else if (snaps instanceof Map) {
          for (const [k, v] of snaps.entries()) {
            const title = typeof v === 'string' ? v : (v?.title?.title ?? v?.title ?? v?.value ?? '')
            if (title) {
              const clean = String(title).trim()
              map.set(String(k), clean)
              this.titleCache.set(String(k), { title: clean, at: Date.now() })
            }
          }
        } else if (isObject(snaps)) {
          for (const [k, v] of Object.entries(snaps)) {
            const title = typeof v === 'string' ? v : (v?.title?.title ?? v?.title ?? v?.value ?? '')
            if (title) {
              const clean = String(title).trim()
              map.set(String(k), clean)
              this.titleCache.set(String(k), { title: clean, at: Date.now() })
            }
          }
        }
      } catch { /* optional */ }
    }
    return map
  }

  /** Extract a normalized summary record for one DSH session. */
  formatSessionRecord(record, { workspace = null, titles = null, archived = null, pinned = null } = {}) {
    const header = record?.header ?? {}
    const id = String(header.id ?? '')
    const agent = this.agentForSession?.(id)
    const status = agent?.status ?? (record?.live ? 'idle' : 'offline')
    const modelSel = agent?.model?.current ?? header.modelSelection ?? null
    const provider = modelSel?.provider ?? header.provider ?? 'dsh'
    const model = modelSel?.model ?? header.model ?? null
    const updatedAtRaw = header.updatedAt ?? header.createdAt ?? 0
    const updatedAt = typeof updatedAtRaw === 'number'
      ? updatedAtRaw
      : (Date.parse(String(updatedAtRaw)) || 0)
    const createdAtRaw = header.createdAt ?? updatedAtRaw
    const createdAt = typeof createdAtRaw === 'number'
      ? createdAtRaw
      : (Date.parse(String(createdAtRaw)) || 0)
    const title = titles?.get(id) || header.title || header.name || id.slice(0, 12)
    return {
      sessionId: id,
      workspaceId: workspace?.workspaceId ?? '',
      workspaceTitle: workspace?.title ?? (header.cwd ? String(header.cwd).split(/[/\\]/).pop() : ''),
      cwd: header.cwd ?? '',
      title: clip(title, 80),
      status: String(status),
      isLive: Boolean(record?.live || agent),
      isSeeded: Boolean(header.isSeeded),
      parentSession: header.parentSession ?? null,
      origin: header.origin ?? null,
      provider: String(provider || 'dsh'),
      model: model ? String(model) : null,
      reasoningEffort: modelSel?.reasoningEffort ?? null,
      archived: archived ? archived.has(id) : false,
      pinned: pinned ? pinned.has(id) : false,
      createdAt,
      updatedAt,
    }
  }

  /**
   * Return all projects along with their non-archived primary sessions.
   * Used by the workspace switcher and the cross-project picker modal.
   */
  async listProjectsWithSessions({ includeArchived = false, force = false } = {}) {
    const cacheKey = includeArchived ? 'all' : 'active'
    const cached = this.projectsCache.get(cacheKey)
    if (!force && cached && (Date.now() - cached.at) < 15_000) {
      return cached.projects
    }
    const workspaces = this.listWorkspaces()
    const records = await this.listSessionRecords()
    const archived = this.archivedSet()
    const pinned = this.pinnedSet()
    const eligible = records.filter((r) => {
      const h = r?.header
      if (!isPrimaryProjectSession(h)) return false
      if (!includeArchived && archived.has(h.id)) return false
      return true
    })
    const titles = await this.readTitles(eligible.map((r) => r.header.id))

    const byWorkspace = new Map()
    for (const ws of workspaces) byWorkspace.set(ws.workspaceId, [])
    const unassigned = []

    for (const record of eligible) {
      const ws = this.findWorkspaceForHeader(record.header, workspaces)
      const formatted = this.formatSessionRecord(record, { workspace: ws, titles, archived, pinned })
      if (ws) {
        byWorkspace.get(ws.workspaceId).push(formatted)
      } else {
        unassigned.push(formatted)
      }
    }

    const projects = workspaces.map((ws) => {
      const sessions = (byWorkspace.get(ws.workspaceId) ?? [])
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      return {
        workspaceId: ws.workspaceId,
        title: ws.title,
        path: ws.path,
        sessionCount: sessions.length,
        sessions,
      }
    })

    if (unassigned.length > 0) {
      projects.push({
        workspaceId: '__unassigned__',
        title: '未归属项目',
        path: '',
        sessionCount: unassigned.length,
        sessions: unassigned.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
      })
    }

    this.projectsCache.set(cacheKey, { at: Date.now(), projects })
    return projects
  }

  /** Return all non-archived primary sessions belonging to one workspace. */
  async listWorkspaceSessions(workspaceId) {
    const projects = await this.listProjectsWithSessions({ includeArchived: false })
    return projects.find((p) => p.workspaceId === workspaceId) ?? null
  }

  /** Lookup a single session summary across all projects. */
  async findSessionSummary(sessionId) {
    const target = String(sessionId ?? '').trim()
    if (!target) return null
    const projects = await this.listProjectsWithSessions({ includeArchived: true })
    for (const p of projects) {
      const found = p.sessions.find((s) => s.sessionId === target)
      if (found) return { ...found, workspaceTitle: p.title, workspaceId: p.workspaceId }
    }
    return null
  }

  /**
   * Read the model-visible event surface (with compaction applied) for one
   * session without activating an idle agent.
   */
  async readSurfaceEvents(sessionId) {
    const id = String(sessionId ?? '').trim()
    if (!id) return { header: null, events: [] }
    const sq = this.sessionQuery
    if (sq && typeof sq.readSurface === 'function') {
      try {
        const snap = await sq.readSurface(id)
        if (snap && Array.isArray(snap.events)) {
          return { header: snap.session ?? snap.header ?? null, events: snap.events }
        }
      } catch { /* fall through */ }
    }
    if (sq && typeof sq.readSession === 'function') {
      try {
        const snap = await sq.readSession(id)
        if (snap && Array.isArray(snap.events)) {
          return { header: snap.session ?? snap.header ?? null, events: snap.events }
        }
      } catch { /* fall through */ }
    }
    const live = this.agentForSession?.(id)?.session ?? this.sessionStore?.get?.(id)
    if (live) {
      try {
        if (typeof live.readEvents === 'function') {
          const events = await live.readEvents()
          return { header: live.header ?? null, events: Array.isArray(events) ? events : [] }
        }
        if (Array.isArray(live.records)) {
          return { header: live.header ?? null, events: live.records }
        }
      } catch { /* ignore */ }
    }
    return { header: null, events: [] }
  }

  /** Cached lightweight digest for one session, invalidated on `updatedAt`. */
  async getSessionDigest(sessionId, knownUpdatedAt = 0) {
    const id = String(sessionId ?? '').trim()
    if (!id) return null
    const cached = this.digestCache.get(id)
    if (cached && knownUpdatedAt > 0 && cached.knownUpdatedAt >= knownUpdatedAt && (Date.now() - cached.cachedAt) < 15_000) {
      return cached.digest
    }
    const { events } = await this.readSurfaceEvents(id)
    const digest = summarizeSurfaceEvents(events)
    this.digestCache.set(id, { digest, knownUpdatedAt: Math.max(knownUpdatedAt, digest.lastTimestamp), cachedAt: Date.now() })
    return digest
  }

  invalidateDigest(sessionId) {
    if (sessionId) {
      this.digestCache.delete(String(sessionId))
      this.titleCache.delete(String(sessionId))
    }
    this.projectsCache.clear()
  }

  /**
   * Lazily read L2 turns for a single session, combining `turnOutline`
   * projections (when available) with `readSurface` / `readSession` events so
   * every turn includes an exact `endSeq` for `sessionController.fork`.
   */
  async readSessionTurns(sessionId) {
    const id = String(sessionId ?? '').trim()
    if (!id) return []
    let outline = []
    let events = []

    const sq = this.sessionQuery
    if (sq && typeof sq.observeSession === 'function') {
      try {
        const obs = await sq.observeSession(id)
        try {
          if (Array.isArray(obs?.projections?.turnOutline)) {
            outline = obs.projections.turnOutline
          }
          if (obs?.data && typeof obs.data.readEvents === 'function') {
            events = await obs.data.readEvents()
          }
        } finally {
          if (typeof obs?.[Symbol.dispose] === 'function') obs[Symbol.dispose]()
          else if (typeof obs?.dispose === 'function') obs.dispose()
        }
      } catch { /* fall back */ }
    }

    if (events.length === 0) {
      // For exact `endSeq` we prefer full `readSession`, falling back to `readSurface`.
      if (sq && typeof sq.readSession === 'function') {
        try {
          const snap = await sq.readSession(id)
          if (Array.isArray(snap?.events)) events = snap.events
        } catch { /* fall back */ }
      }
      if (events.length === 0) {
        const surface = await this.readSurfaceEvents(id)
        events = surface.events
      }
    }

    if (outline.length === 0 && this.sessionProjections?.getProjections) {
      const live = this.agentForSession?.(id)?.session ?? this.sessionStore?.get?.(id)
      if (live) {
        try {
          const proj = this.sessionProjections.getProjections(live, ['turnOutline'])
          if (Array.isArray(proj?.turnOutline)) outline = proj.turnOutline
        } catch { /* ignore */ }
      }
    }

    return parseTurnsFromEvents(events, outline)
  }
}
