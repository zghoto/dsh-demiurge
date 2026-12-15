// Session-scoped approval grants for the native CLI route.
//
// A grant is keyed by the concrete operation (command + cwd, file root, or
// permission set), so "allow for session" never becomes a blanket allow. The
// file is atomic and best-effort: losing it only causes another prompt.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export class ApprovalStore {
  /** @param {string|null} file null keeps grants in memory only */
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
        : { version: 1, sessions: {} }
    } catch {
      this.state = { version: 1, sessions: {} }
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
      // A failed grant write must never break the live turn.
    }
  }

  /** @param {string} sessionId @param {string} key */
  isAllowed(sessionId, key) {
    const grants = this.load().sessions[sessionId]
    return Array.isArray(grants) && grants.includes(key)
  }

  /** @param {string} sessionId @param {string} key */
  allow(sessionId, key) {
    const sessions = this.load().sessions
    const grants = new Set(Array.isArray(sessions[sessionId]) ? sessions[sessionId] : [])
    grants.add(key)
    sessions[sessionId] = [...grants]
    this.save()
  }

  /** @param {string} sessionId */
  clear(sessionId) {
    const sessions = this.load().sessions
    if (!(sessionId in sessions)) return
    delete sessions[sessionId]
    this.save()
  }

  /** @param {string} sessionId @returns {string[]} */
  keys(sessionId) {
    const grants = this.load().sessions[sessionId]
    return Array.isArray(grants) ? [...grants] : []
  }
}
