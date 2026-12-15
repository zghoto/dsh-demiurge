// Session -> Codex thread mapping that survives a host restart.
//
// A Codex thread outlives the DSH process, so the mapping must too: without it
// a restart would start a fresh thread and the conversation would silently lose
// its Codex-side history. The delivered set travels with it, because a resumed
// thread already holds those items and re-injecting them would duplicate them.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const EMPTY = { version: 1, sessions: {} }

export class ThreadStore {
  /** @param {string|null} file null keeps the mapping in memory only */
  constructor(file) {
    this.file = file ?? null
    this.state = null
  }

  load() {
    if (this.state) return this.state
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'))
      this.state = parsed && typeof parsed.sessions === 'object' && parsed.sessions !== null
        ? parsed
        : structuredClone(EMPTY)
    } catch {
      // A missing or corrupt file means no mapping is known, which is the same
      // as a first run: every session simply starts a new thread.
      this.state = structuredClone(EMPTY)
    }
    return this.state
  }

  save() {
    if (!this.file) return
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const tmp = this.file + '.tmp'
      writeFileSync(tmp, JSON.stringify(this.state, null, 2))
      renameSync(tmp, this.file)
    } catch {
      // Losing the mapping costs a fresh thread on the next restart; it must
      // never break the turn in progress.
    }
  }

  /** @param {string} sessionId @returns {{threadId: string, path?: string, delivered: Set<string>}|null} */
  get(sessionId) {
    const row = this.load().sessions[sessionId]
    if (!row || typeof row.threadId !== 'string') return null
    return {
      threadId: row.threadId,
      ...typeof row.path === 'string' ? { path: row.path } : {},
      delivered: new Set(Array.isArray(row.delivered) ? row.delivered : []),
    }
  }

  /**
   * @param {string} sessionId
   * @param {{threadId: string, path?: string, delivered?: Iterable<string>}} entry
   */
  set(sessionId, entry) {
    this.load().sessions[sessionId] = {
      threadId: entry.threadId,
      ...entry.path ? { path: entry.path } : {},
      delivered: [...(entry.delivered ?? [])],
      updatedAt: new Date().toISOString(),
    }
    this.save()
  }

  /** Record newly delivered item ids without rewriting the whole entry. */
  markDelivered(sessionId, ids) {
    const row = this.load().sessions[sessionId]
    if (!row) return
    const seen = new Set(Array.isArray(row.delivered) ? row.delivered : [])
    for (const id of ids) seen.add(id)
    row.delivered = [...seen]
    row.updatedAt = new Date().toISOString()
    this.save()
  }

  delete(sessionId) {
    const sessions = this.load().sessions
    if (!(sessionId in sessions)) return
    delete sessions[sessionId]
    this.save()
  }
}
