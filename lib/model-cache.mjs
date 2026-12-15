// The last model list each route reported, kept on disk so a restart does not
// blank the settings page. Reading and writing never throw: a missing or broken
// cache only costs the page its history, never a turn.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

function readAll(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

/**
 * One route's last described catalog.
 * @param {string|null} file
 * @param {string} provider
 * @returns {{ at: string|null, route: object }|null}
 */
export function readModelCache(file, provider) {
  if (!file || typeof provider !== 'string' || provider.length === 0) return null
  const entry = readAll(file)[provider]
  if (!entry || typeof entry !== 'object' || !entry.route) return null
  return { at: typeof entry.at === 'string' ? entry.at : null, route: entry.route }
}

/**
 * Replace one route's entry. Written through a temporary file so a crash never
 * leaves half a JSON document behind.
 * @param {string|null} file
 * @param {string} provider
 * @param {object} route
 */
export function writeModelCache(file, provider, route) {
  if (!file || typeof provider !== 'string' || provider.length === 0 || !route) return
  try {
    const all = readAll(file)
    all[provider] = { at: new Date().toISOString(), route }
    mkdirSync(dirname(file), { recursive: true })
    const temporary = `${file}.tmp`
    writeFileSync(temporary, JSON.stringify(all, null, 2), 'utf8')
    renameSync(temporary, file)
  } catch {
    // A cache that cannot be written only costs the page its history.
  }
}
