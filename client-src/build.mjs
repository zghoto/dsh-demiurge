// Zero-dependency deterministic assembler for `client.js`.
//
// Concatenates `client-src/base.js`, the modular visual delegation blueprint
// files under `client-src/graph/`, and `client-src/register.js` into `client.js`.
// Writes only when content hash changes so DSH plugin hot-reload never loops.

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const outFile = join(here, '..', 'client.js')

const MODULES = [
  'graph/layout.js',
  'graph/styles.js',
  'graph/store.js',
  'graph/tool-card.js',
  'graph/canvas.js',
  'workspace-graph/styles.js',
  'workspace-graph/store.js',
  'workspace-graph/modals.js',
  'workspace-graph/canvas.js',
]

function stripModuleKeywords(source) {
  return source
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*\n?/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/gm, '')
}

function indent(text, prefix = '    ') {
  return text.split('\n').map((line) => (line.length > 0 ? `${prefix}${line}` : '')).join('\n')
}

export function assembleClient() {
  const base = readFileSync(join(here, 'base.js'), 'utf8').replace(/\r\n/g, '\n')
  const parts = [base.trimEnd()]
  for (const rel of MODULES) {
    const raw = readFileSync(join(here, rel), 'utf8').replace(/\r\n/g, '\n').trim()
    parts.push(`\n    // ── ${rel} ──\n${indent(stripModuleKeywords(raw))}`)
  }
  const register = readFileSync(join(here, 'register.js'), 'utf8').replace(/\r\n/g, '\n').trimEnd()
  parts.push(`\n${register}\n`)
  return parts.join('\n')
}

const next = assembleClient()
const nextHash = createHash('sha256').update(next).digest('hex')
const prevHash = existsSync(outFile)
  ? createHash('sha256').update(readFileSync(outFile, 'utf8')).digest('hex')
  : null

if (nextHash !== prevHash) {
  writeFileSync(outFile, next, 'utf8')
  console.log(`client.js updated (${next.length} bytes, sha256=${nextHash.slice(0, 12)})`)
} else {
  console.log(`client.js unchanged (sha256=${nextHash.slice(0, 12)})`)
}
