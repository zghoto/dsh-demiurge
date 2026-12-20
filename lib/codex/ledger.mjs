// Append-only JSONL ledger with size-based rotation so long-running hosts
// never accumulate an unbounded multi-gigabyte log.

import { appendFileSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { dirname } from 'node:path'

const DEFAULT_MAX_BYTES = 16 * 1024 * 1024 // 16 MiB

export class Ledger {
  /** @param {string|null} file null disables recording */
  constructor(file, options = {}) {
    this.file = file ?? null
    this.maxBytes = Math.max(64 * 1024, Number(options.maxBytes ?? DEFAULT_MAX_BYTES) || DEFAULT_MAX_BYTES)
    this.ready = false
    this.writesSinceCheck = 0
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

  maybeRotate() {
    this.writesSinceCheck += 1
    if (this.writesSinceCheck < 200) return
    this.writesSinceCheck = 0
    try {
      if (statSync(this.file).size < this.maxBytes) return
      const backup = `${this.file}.1`
      try { unlinkSync(backup) } catch { /* ignore */ }
      renameSync(this.file, backup)
    } catch {
      // Best-effort rotation only.
    }
  }

  /** @param {object} entry */
  record(entry) {
    if (!this.file) return
    this.ensure()
    if (!this.file) return
    try {
      this.maybeRotate()
      appendFileSync(this.file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n')
    } catch {
      // Same rule: never let bookkeeping break the model call.
    }
  }
}
