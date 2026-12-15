// Append-only JSONL ledger. One line per observable event, written atomically
// enough for a single process: a failure to record must never break a turn.

import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export class Ledger {
  /** @param {string|null} file null disables recording */
  constructor(file) {
    this.file = file ?? null
    this.ready = false
  }

  ensure() {
    if (this.ready || !this.file) return
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      this.ready = true
    } catch {
      // A ledger that cannot be created is a diagnostic loss, not a turn failure.
      this.file = null
    }
  }

  /** @param {object} entry */
  record(entry) {
    if (!this.file) return
    this.ensure()
    if (!this.file) return
    try {
      appendFileSync(this.file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n')
    } catch {
      // Same rule: never let bookkeeping break the model call.
    }
  }
}
