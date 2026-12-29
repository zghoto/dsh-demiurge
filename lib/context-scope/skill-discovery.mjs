// Read-only cross-tool skill discovery with symlink loop protection & frontmatter parsing.
// Never modifies, moves, or deletes any user skill files on disk.

import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { estimateSkillCatalogTokens, truncateCatalogDescription } from './token-estimate.mjs'

const MAX_DEPTH = 5
const MAX_DIRECTORIES = 600
const MAX_ENTRIES = 6000
const MAX_FILE_BYTES = 256 * 1024
const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const NATIVE_SOURCE_RANKS = {
  'project-dsh': 100,
  'project-agents': 200,
  'user-dsh': 400,
  'user-agents': 500,
  'bundled-office': 600,
}

export const EXTERNAL_USER_SOURCES = [
  { key: 'claude', label: 'Claude Code', relDir: join('.claude', 'skills'), rank: 510 },
  { key: 'codex', label: 'Codex', relDir: join('.codex', 'skills'), rank: 520 },
  { key: 'cursor', label: 'Cursor', relDir: join('.cursor', 'skills'), rank: 530 },
  { key: 'gemini', label: 'Gemini', relDir: join('.gemini', 'skills'), rank: 540 },
  { key: 'opencode', label: 'OpenCode', relDir: join('.opencode', 'skills'), rank: 550 },
  { key: 'windsurf', label: 'Windsurf', relDir: join('.windsurf', 'skills'), rank: 560 },
]

export const EXTERNAL_PROJECT_SOURCES = [
  { key: 'project-claude', label: '项目 Claude', relDir: join('.claude', 'skills'), rank: 210 },
  { key: 'project-codex', label: '项目 Codex', relDir: join('.codex', 'skills'), rank: 220 },
  { key: 'project-cursor', label: '项目 Cursor', relDir: join('.cursor', 'skills'), rank: 230 },
]

function pathIdentity(p) {
  return process.platform === 'win32' ? p.toLowerCase() : p
}

export function resolveDshHome(env = process.env, home = homedir()) {
  return env?.DSH_HOME || join(home, '.dsh')
}

export function resolveAgentsHome(env = process.env, home = homedir()) {
  return env?.DSH_AGENTS_HOME || join(home, '.agents')
}

/** Locate DSH bundled office skills directory if available in host resources. */
export function resolveBundledOfficeSkillsDir({ env = process.env, resourcesPath = process.resourcesPath } = {}) {
  if (env?.DSH_OFFICE_SKILLS_DIR && existsSync(env.DSH_OFFICE_SKILLS_DIR)) {
    return resolve(env.DSH_OFFICE_SKILLS_DIR)
  }
  const candidates = []
  if (typeof resourcesPath === 'string' && resourcesPath.trim()) {
    candidates.push(
      join(resourcesPath.trim(), 'app.asar.unpacked', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-skill-office', 'assets'),
      join(resourcesPath.trim(), 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-skill-office', 'assets'),
    )
  }
  try {
    const req = createRequire(import.meta.url)
    const pkg = req.resolve('@deepseek-ai/dsh-skill-office/package.json')
    if (pkg) candidates.push(join(dirname(pkg), 'assets'))
  } catch { /* optional */ }
  for (const dir of candidates) {
    try {
      if (existsSync(dir)) return dir
    } catch { /* ignore */ }
  }
  return null
}

/**
 * Lightweight YAML frontmatter parser for SKILL.md (supports single-line, quoted,
 * and indented multi-line block scalars `|` / `>` without extra dependencies).
 */
export function parseSkillFrontmatter(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '')
  const match = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)
  if (!match) {
    return { frontmatter: {}, body: text.trim() }
  }
  const fmBlock = match[1]
  const body = text.slice(match[0].length).trim()
  const frontmatter = {}
  const lines = fmBlock.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/)
    if (!kv) continue
    const key = kv[1].trim()
    let val = kv[2].trim()
    if (val === '|' || val === '>' || val === '|-' || val === '>-') {
      const folded = val.startsWith('>')
      const blockLines = []
      while (i + 1 < lines.length && (/^[ \t]+/.test(lines[i + 1]) || lines[i + 1].trim() === '')) {
        i += 1
        blockLines.push(lines[i].replace(/^[ \t]+/, ''))
      }
      val = folded ? blockLines.join(' ').trim() : blockLines.join('\n').trim()
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith('\'') && val.endsWith('\''))) {
      val = val.slice(1, -1)
    }
    frontmatter[key] = val
  }
  return { frontmatter, body }
}

function isValidEntrySegment(seg) {
  return Boolean(
    seg
    && seg.length <= 200
    && !seg.startsWith('.')
    && seg !== 'node_modules'
    && !/[\\:*?"<>|\0]/.test(seg),
  )
}

/**
 * Scan one skill root directory read-only, discovering `<dir>/SKILL.md` (bundle)
 * and top-level `<name>.md` (flat) skills while defending against symlink cycles.
 */
export function scanSkillRoot(rootDir, { maxDepth = MAX_DEPTH } = {}) {
  const rootPath = resolve(rootDir)
  if (!existsSync(rootPath)) return { exists: false, entries: [], truncated: false }
  const queue = [{ path: rootPath, depth: 0, ancestors: new Set() }]
  const byEntryName = new Map()
  let dirCount = 0
  let entryCount = 0
  let truncated = false

  for (let idx = 0; idx < queue.length; idx++) {
    if (dirCount >= MAX_DIRECTORIES || entryCount >= MAX_ENTRIES) {
      truncated = true
      break
    }
    const cur = queue[idx]
    let realDir = cur.path
    try { realDir = realpathSync(cur.path) } catch { /* keep logical path */ }
    const idKey = pathIdentity(realDir)
    if (cur.ancestors.has(idKey)) continue

    // If a non-root directory directly contains SKILL.md, treat it as a leaf bundle.
    if (cur.depth > 0) {
      const bundleDoc = join(cur.path, 'SKILL.md')
      try {
        const st = lstatSync(bundleDoc)
        if (st.isFile() && st.size <= MAX_FILE_BYTES) {
          const relName = relative(rootPath, cur.path).split(sep).join('/')
          dirCount += 1
          byEntryName.set(relName, {
            entryName: relName,
            kind: 'bundle',
            docPath: bundleDoc,
            entryPath: cur.path,
            realEntryPath: realDir,
          })
          continue
        }
      } catch { /* not a bundle */ }
    }

    let dirents
    try {
      dirents = readdirSync(cur.path, { withFileTypes: true })
    } catch {
      continue
    }
    dirCount += 1
    const nextAncestors = new Set(cur.ancestors)
    nextAncestors.add(idKey)
    dirents.sort((a, b) => a.name.localeCompare(b.name))

    for (const item of dirents) {
      if (entryCount >= MAX_ENTRIES) {
        truncated = true
        break
      }
      entryCount += 1
      if (!isValidEntrySegment(item.name)) continue
      const fullPath = join(cur.path, item.name)
      try {
        const lst = lstatSync(fullPath)
        const isDir = lst.isDirectory() || (lst.isSymbolicLink() && statSync(fullPath).isDirectory())
        if (isDir) {
          if (cur.depth < maxDepth && queue.length < MAX_DIRECTORIES) {
            queue.push({ path: fullPath, depth: cur.depth + 1, ancestors: nextAncestors })
          }
          continue
        }
        if (!lst.isFile() || lst.size > MAX_FILE_BYTES) continue
        if (cur.depth === 0 && item.name.toLowerCase().endsWith('.md') && item.name.toLowerCase() !== 'skill.md') {
          const base = item.name.slice(0, -3)
          if (!byEntryName.has(base)) {
            byEntryName.set(base, {
              entryName: base,
              kind: 'flat',
              docPath: fullPath,
              entryPath: fullPath,
              realEntryPath: realDir,
            })
          }
        }
      } catch { /* skip unreadable entries */ }
    }
  }

  return {
    exists: true,
    entries: [...byEntryName.values()].sort((a, b) => a.entryName.localeCompare(b.entryName)),
    truncated,
  }
}

export function buildUserSkillRoots({ env = process.env, home = homedir(), customDirs = [] } = {}) {
  const roots = [
    { key: 'user-dsh', label: 'DSH 全局', path: join(resolveDshHome(env, home), 'skills'), scope: 'user', native: true, rank: NATIVE_SOURCE_RANKS['user-dsh'] },
    { key: 'user-agents', label: 'Agents 全局', path: join(resolveAgentsHome(env, home), 'skills'), scope: 'user', native: true, rank: NATIVE_SOURCE_RANKS['user-agents'] },
  ]
  const officeDir = resolveBundledOfficeSkillsDir({ env })
  if (officeDir) {
    roots.push({ key: 'bundled-office', label: 'DSH 内置 Office', path: officeDir, scope: 'user', native: true, rank: NATIVE_SOURCE_RANKS['bundled-office'] })
  }
  for (const src of EXTERNAL_USER_SOURCES) {
    roots.push({
      key: src.key,
      label: src.label,
      path: join(home, src.relDir),
      scope: 'user',
      native: false,
      rank: src.rank,
    })
  }
  if (Array.isArray(customDirs)) {
    customDirs.slice(0, 8).forEach((dir, idx) => {
      const clean = typeof dir === 'string' ? dir.trim() : ''
      if (!clean) return
      roots.push({
        key: `custom-${idx + 1}`,
        label: `自定义目录 ${idx + 1}`,
        path: resolve(clean),
        scope: 'user',
        native: false,
        rank: 580 + idx,
      })
    })
  }
  return roots
}

export function buildProjectSkillRoots(projectDir) {
  const clean = typeof projectDir === 'string' ? projectDir.trim() : ''
  if (!clean) return []
  const base = resolve(clean)
  return [
    { key: 'project-dsh', label: '项目 DSH', path: join(base, '.dsh', 'skills'), scope: 'project', native: true, rank: NATIVE_SOURCE_RANKS['project-dsh'] },
    { key: 'project-agents', label: '项目 Agents', path: join(base, '.agents', 'skills'), scope: 'project', native: true, rank: NATIVE_SOURCE_RANKS['project-agents'] },
    ...EXTERNAL_PROJECT_SOURCES.map((src) => ({
      key: src.key,
      label: src.label,
      path: join(base, src.relDir),
      scope: 'project',
      native: false,
      rank: src.rank,
    })),
  ]
}

function deriveSkillName(frontmatter, entryName) {
  const raw = typeof frontmatter?.name === 'string' && frontmatter.name.trim()
    ? frontmatter.name.trim()
    : entryName.split('/').at(-1) || entryName
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
}

/**
 * Discover all skills across user roots and (optionally) one project directory,
 * returning structured metadata + approximate system-prompt catalog token cost.
 */
export function discoverSkills({ projectDir = null, env = process.env, home = homedir(), customDirs = [] } = {}) {
  const roots = [
    ...buildProjectSkillRoots(projectDir),
    ...buildUserSkillRoots({ env, home, customDirs }),
  ]
  const skills = []
  const rootSummaries = []
  const seenKey = new Set()

  for (const root of roots) {
    const scan = scanSkillRoot(root.path)
    rootSummaries.push({
      key: root.key,
      label: root.label,
      scope: root.scope,
      native: root.native,
      rank: root.rank,
      path: root.path,
      exists: scan.exists,
      count: scan.entries.length,
      truncated: scan.truncated,
    })
    if (!scan.exists) continue
    for (const entry of scan.entries) {
      let content = ''
      try {
        content = readFileSync(entry.docPath, 'utf8')
      } catch {
        continue
      }
      const { frontmatter } = parseSkillFrontmatter(content)
      const name = deriveSkillName(frontmatter, entry.entryName)
      if (!name || !KEBAB_RE.test(name)) continue
      const skillKey = `${root.key}:${name}`
      if (seenKey.has(skillKey)) continue
      seenKey.add(skillKey)
      const description = truncateCatalogDescription(frontmatter.description || '')
      const catalogTokens = estimateSkillCatalogTokens(name, description)
      skills.push({
        key: skillKey,
        name,
        sourceKey: root.key,
        sourceLabel: root.label,
        scope: root.scope,
        native: root.native,
        rank: root.rank,
        kind: entry.kind,
        description,
        docPath: entry.docPath,
        entryPath: entry.entryPath,
        realEntryPath: entry.realEntryPath,
        catalogTokens,
      })
    }
  }

  return { roots: rootSummaries, skills }
}

/** Read full body of one discovered skill on demand (for `skills.registerProvider` `get`). */
export function readSkillFullContent(docPath) {
  if (!docPath || !existsSync(docPath)) return null
  const raw = readFileSync(docPath, 'utf8')
  const { frontmatter, body } = parseSkillFrontmatter(raw)
  return { frontmatter, body, raw }
}
