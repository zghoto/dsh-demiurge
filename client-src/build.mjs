// Zero-dependency deterministic assembler for `client.js`.
//
// Concatenates `client-src/base.js`, the modular orchestration canvas files
// under `client-src/workspace-graph/`, and `client-src/register.js` into `client.js`.
// Writes only when content hash changes so DSH plugin hot-reload never loops.

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const outFile = join(here, '..', 'client.js')

const MODULES = [
  'workspace-graph/styles.js',
  'workspace-graph/error-boundary.js',
  'workspace-graph/store.js',
  'workspace-graph/agent-picker.js',
  'workspace-graph/plan-drawer.js',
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

function isDirectEntry() {
  if (!process.argv[1]) return false
  const selfPath = resolve(fileURLToPath(import.meta.url))
  const entryPath = resolve(process.argv[1])
  return process.platform === 'win32'
    ? selfPath.toLowerCase() === entryPath.toLowerCase()
    : selfPath === entryPath
}

if (isDirectEntry()) {
  const checkOnly = process.argv.includes('--check')
  const next = assembleClient()
  const nextBytes = Buffer.byteLength(next, 'utf8')
  const nextHash = createHash('sha256').update(next, 'utf8').digest('hex')
  const prevRaw = existsSync(outFile) ? readFileSync(outFile, 'utf8') : null
  const prevNormalized = prevRaw !== null ? prevRaw.replace(/\r\n/g, '\n') : null
  const prevHash = prevNormalized !== null ? createHash('sha256').update(prevNormalized, 'utf8').digest('hex') : null

  if (checkOnly) {
    if (nextHash !== prevHash) {
      console.error(`client.js is out of date with client-src/ (expected sha256=${nextHash.slice(0, 12)}, got ${prevHash ? prevHash.slice(0, 12) : 'missing'})`)
      process.exit(1)
    }
    console.log(`client.js up-to-date (${nextBytes} bytes, sha256=${nextHash.slice(0, 12)})`)
  } else if (nextHash !== prevHash || (prevRaw !== null && prevRaw !== prevNormalized)) {
    writeFileSync(outFile, next, 'utf8')
    console.log(`client.js updated (${nextBytes} bytes, sha256=${nextHash.slice(0, 12)})`)
  } else {
    console.log(`client.js unchanged (${nextBytes} bytes, sha256=${nextHash.slice(0, 12)})`)
  }
}
