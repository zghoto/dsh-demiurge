// Markdown orchestration playbook engine.
// Default storage: plugin-managed directory inside each project workspace
// (`<workspacePath>/.demiurge/orchestration`). Obsidian Vault storage &
// frontmatter/wikilink compatibility are optional enhancements.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'
import { atomicWriteFileSync } from '../shared/fs-utils.mjs'

export const DEFAULT_PLAYBOOK_RELATIVE_DIR = '.demiurge/orchestration'
export const DEFAULT_OBSIDIAN_SUBDIR = 'Demiurge'

function safeSlug(input, fallback = 'item') {
  const cleaned = String(input ?? '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}

function dateStamp(now = Date.now()) {
  const d = new Date(now)
  const y = String(d.getFullYear())
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

function isoTime(now = Date.now()) {
  return new Date(now).toISOString()
}

function hasDrivePrefix(p) {
  return /^[a-zA-Z]:/.test(String(p ?? ''))
}

/**
 * Resolve final playbook target directory & format mode from project override
 * (`graph.playbookConfig`) falling back to global config (`globalCfg`).
 *
 * Returns `{ rootDir, mode, obsidianCompat }` where `rootDir` is `null` if no
 * usable path is available (caller degrades gracefully to in-memory only).
 */
export function resolvePlaybookTarget({ graph, globalCfg = {} } = {}) {
  const proj = graph?.playbookConfig && typeof graph.playbookConfig === 'object'
    ? graph.playbookConfig
    : {}
  const projMode = ['inherit', 'workspace', 'custom', 'obsidian'].includes(proj.mode)
    ? proj.mode
    : 'inherit'
  const globalMode = ['workspace', 'custom', 'obsidian'].includes(globalCfg.playbookStorageMode)
    ? globalCfg.playbookStorageMode
    : 'workspace'
  const mode = projMode === 'inherit' ? globalMode : projMode

  const workspacePath = typeof graph?.workspacePath === 'string' ? graph.workspacePath.trim() : ''
  const projectFolder = safeSlug(graph?.title || (workspacePath ? basename(workspacePath) : graph?.workspaceId), 'project')

  let rootDir = null
  if (mode === 'workspace') {
    const rel = String(globalCfg.playbookRelativeDir || DEFAULT_PLAYBOOK_RELATIVE_DIR).trim()
    const cleanRel = rel && !isAbsolute(rel) && !rel.split(/[\\/]+/).includes('..')
      ? rel
      : DEFAULT_PLAYBOOK_RELATIVE_DIR
    if (workspacePath) rootDir = resolve(workspacePath, cleanRel)
  } else if (mode === 'custom') {
    const customDir = projMode === 'custom' && typeof proj.customDir === 'string' && proj.customDir.trim()
      ? proj.customDir.trim()
      : null
    const baseDir = typeof globalCfg.playbookBaseDir === 'string' && globalCfg.playbookBaseDir.trim()
      ? globalCfg.playbookBaseDir.trim()
      : null
    if (customDir) rootDir = resolve(customDir)
    else if (baseDir) rootDir = resolve(baseDir, projectFolder)
  } else if (mode === 'obsidian') {
    const vaultPath = (projMode === 'obsidian' && typeof proj.obsidianVaultPath === 'string' && proj.obsidianVaultPath.trim())
      ? proj.obsidianVaultPath.trim()
      : (typeof globalCfg.obsidianVaultPath === 'string' && globalCfg.obsidianVaultPath.trim() ? globalCfg.obsidianVaultPath.trim() : null)
    const subdir = String(
      (projMode === 'obsidian' && typeof proj.obsidianSubdir === 'string' && proj.obsidianSubdir.trim())
        ? proj.obsidianSubdir.trim()
        : (globalCfg.obsidianSubdir || DEFAULT_OBSIDIAN_SUBDIR),
    ).trim()
    const cleanSubdir = subdir && !isAbsolute(subdir) && !subdir.split(/[\\/]+/).includes('..')
      ? subdir
      : DEFAULT_OBSIDIAN_SUBDIR
    if (vaultPath) rootDir = resolve(vaultPath, cleanSubdir, projectFolder)
  }

  const obsidianCompat = typeof proj.obsidianCompatFormat === 'boolean'
    ? proj.obsidianCompatFormat
    : (typeof globalCfg.obsidianCompatFormat === 'boolean'
      ? (mode === 'obsidian' ? true : globalCfg.obsidianCompatFormat)
      : mode === 'obsidian')

  return { rootDir, mode, obsidianCompat, projectFolder }
}

/**
 * Strictly verify that `targetPath` resolves inside `rootDir` (blocks `..`
 * traversal and cross-drive escapes on Windows).
 */
export function assertSafePathWithin(rootDir, targetPath) {
  if (!rootDir || typeof rootDir !== 'string') {
    throw new Error('Playbook root directory is not configured')
  }
  const rawTarget = String(targetPath ?? '').trim()
  if (!rawTarget) throw new Error('Playbook path is empty')
  if (rawTarget.includes('\0')) throw new Error('Playbook path contains null byte')
  const rawSegments = rawTarget.split(/[\\/]+/)
  if (rawSegments.includes('..')) {
    throw new Error(`Unsafe playbook path rejected (traversal): ${rawTarget}`)
  }

  const absRoot = resolve(rootDir)
  const absTarget = isAbsolute(rawTarget) ? resolve(rawTarget) : resolve(absRoot, rawTarget)

  if (hasDrivePrefix(absRoot) && hasDrivePrefix(absTarget)) {
    if (absRoot.slice(0, 2).toLowerCase() !== absTarget.slice(0, 2).toLowerCase()) {
      throw new Error(`Unsafe playbook path rejected (cross-drive): ${rawTarget}`)
    }
  }

  const rel = relative(absRoot, absTarget)
  if (rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) {
    throw new Error(`Unsafe playbook path rejected (outside root): ${rawTarget}`)
  }
  return absTarget
}

function assertAllowedExt(filePath, exts) {
  const ext = extname(filePath).toLowerCase()
  if (!exts.includes(ext)) {
    throw new Error(`Unsupported playbook file extension "${ext || '(none)'}"; allowed: ${exts.join(', ')}`)
  }
}

function yamlValue(v) {
  if (v === null || v === undefined) return '""'
  if (typeof v === 'boolean' || typeof v === 'number') return String(v)
  const s = String(v).replace(/\r?\n/g, ' ').trim()
  if (!s) return '""'
  if (/[:#[\]{},&*!|>'"%@`]/.test(s) || s.startsWith('-') || s.startsWith(' ')) {
    return JSON.stringify(s)
  }
  return s
}

function renderFrontmatter(fields) {
  const lines = ['---']
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) {
      lines.push(`${key}: [${value.map((x) => yamlValue(x)).join(', ')}]`)
    } else {
      lines.push(`${key}: ${yamlValue(value)}`)
    }
  }
  lines.push('---', '')
  return lines.join('\n')
}

function formatLink(label, fileName, obsidianCompat) {
  const base = fileName.replace(/\.md$/i, '')
  return obsidianCompat ? `[[${base}|${label}]]` : `[${label}](./${fileName})`
}

function renderListSection(title, items) {
  if (!Array.isArray(items) || items.length === 0) return ''
  return `## ${title}\n\n${items.map((item) => `- ${String(item).trim()}`).join('\n')}\n\n`
}

function renderWorkerPlaybook({ worker, taskId, runId, round, obsidianCompat, now }) {
  const title = worker.title || taskId
  const status = worker.status || 'pending'
  const deps = Array.isArray(worker.dependsOn) ? worker.dependsOn : []
  const parts = []

  if (obsidianCompat) {
    parts.push(renderFrontmatter({
      taskId,
      runId,
      round,
      role: worker.role || 'worker',
      provider: worker.provider || 'dsh',
      model: worker.model || 'default',
      status,
      nodeId: worker.nodeId || '',
      dependsOn: deps,
      updatedAt: isoTime(now),
    }))
  } else {
    parts.push(`# ${taskId} — ${title}\n\n`)
    parts.push(`> **状态**：\`${status}\` | **角色**：\`${worker.role || 'worker'}\` | **模型**：\`${worker.provider || 'dsh'}${worker.model ? ` · ${worker.model}` : ''}\` | **轮次**：${round} | **更新时间**：${isoTime(now)}\n\n`)
  }

  if (obsidianCompat) {
    parts.push(`# ${taskId} — ${title}\n\n`)
  }

  if (deps.length > 0) {
    parts.push(`## 上游依赖\n\n${deps.map((d) => `- ${obsidianCompat ? `[[${d}]]` : `[${d}](./${d}.md)`}`).join('\n')}\n\n`)
  }

  const objective = String(worker.objective || worker.prompt || '').trim()
  if (objective) {
    parts.push(`## 任务目标\n\n${objective}\n\n`)
  }

  parts.push(renderListSection('允许改动范围（scopeFiles）', worker.scopeFiles))
  if (Array.isArray(worker.steps) && worker.steps.length > 0) {
    parts.push(`## 执行步骤\n\n${worker.steps.map((s, idx) => `${idx + 1}. ${String(s).trim()}`).join('\n')}\n\n`)
  }
  parts.push(renderListSection('禁止项', worker.forbidden))

  if (worker.verifyCommand) {
    parts.push(`## 验证命令\n\n\`\`\`bash\n${String(worker.verifyCommand).trim()}\n\`\`\`\n\n`)
  }
  parts.push(renderListSection('验收条件', worker.doneCriteria))

  if (worker.handoffFilePath) {
    parts.push(`## 交接输出\n\n完成后调用 \`ws_submit_handoff\`，若当前智能体无该工具，请写入 JSON 至：\n\n\`${worker.handoffFilePath}\`\n\n或在本轮回复末尾输出 \`\`\`ws-handoff\`\`\` 代码块。\n`)
  }

  return parts.join('')
}

/**
 * Write run playbook directory, per-worker `.md` handbooks, `00_总览与启动.md`,
 * and update root `INDEX.md` & `ISSUES.md`.
 */
export function writeRunPlaybooks({ target, run, proposal, issues = [], now = Date.now() } = {}) {
  if (!target?.rootDir || !run) {
    return { runDir: null, overviewPath: null, workerFiles: {} }
  }
  const obsidianCompat = Boolean(target.obsidianCompat)
  const runId = safeSlug(run.id || 'run', 'run')
  const slug = safeSlug(proposal?.title || run.goal || 'orchestration', 'orchestration')
  const runFolder = `${dateStamp(now)}_${runId}_${slug}`
  const runDir = assertSafePathWithin(target.rootDir, runFolder)
  const handoffsDir = assertSafePathWithin(target.rootDir, join(runFolder, 'handoffs'))

  mkdirSync(handoffsDir, { recursive: true })

  const workers = Array.isArray(proposal?.workers) ? proposal.workers : []
  const round = Number(proposal?.round ?? run.round ?? 1)
  const workerFiles = {}
  const overviewRows = []

  for (let i = 0; i < workers.length; i += 1) {
    const worker = workers[i] ?? {}
    const taskId = safeSlug(worker.taskId || worker.tempId || `T${i + 1}`, `T${i + 1}`)
    const fileName = `${taskId}.md`
    const filePath = assertSafePathWithin(target.rootDir, join(runFolder, fileName))
    const handoffFilePath = assertSafePathWithin(target.rootDir, join(runFolder, 'handoffs', `${taskId}.handoff.json`))
    const content = renderWorkerPlaybook({
      worker: { ...worker, handoffFilePath },
      taskId,
      runId: run.id || runId,
      round,
      obsidianCompat,
      now,
    })
    atomicWriteFileSync(filePath, content, 'utf8')
    workerFiles[worker.tempId || taskId] = {
      taskId,
      filePath,
      relPath: relative(target.rootDir, filePath).split(sep).join('/'),
      handoffFilePath,
    }
    const deps = Array.isArray(worker.dependsOn) && worker.dependsOn.length > 0 ? worker.dependsOn.join(', ') : '无'
    overviewRows.push(
      `| ${taskId} | ${formatLink(worker.title || taskId, fileName, obsidianCompat)} | ${worker.role || 'worker'} | ${worker.provider || 'dsh'}${worker.model ? ` · ${worker.model}` : ''} | ${deps} | \`${worker.status || 'pending'}\` |`,
    )
  }

  const overviewName = '00_总览与启动.md'
  const overviewPath = assertSafePathWithin(target.rootDir, join(runFolder, overviewName))
  const overviewParts = []
  if (obsidianCompat) {
    overviewParts.push(renderFrontmatter({
      runId: run.id || runId,
      round,
      title: proposal?.title || run.goal || '编排执行手册',
      mode: target.mode,
      updatedAt: isoTime(now),
    }))
  }
  overviewParts.push(`# ${proposal?.title || run.goal || '编排执行手册'}\n\n`)
  overviewParts.push(`- **运行 ID**：\`${run.id || runId}\`\n- **轮次**：第 ${round} 轮\n- **生成时间**：${isoTime(now)}\n\n`)
  if (proposal?.summary) {
    overviewParts.push(`## 规划摘要\n\n${String(proposal.summary).trim()}\n\n`)
  }
  overviewParts.push(`## 任务节点清单\n\n| 任务 ID | 手册 | 角色 | 智能体 / 模型 | 上游依赖 | 状态 |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n${overviewRows.join('\n') || '| - | 暂无节点 | - | - | - | - |'}\n`)
  atomicWriteFileSync(overviewPath, overviewParts.join(''), 'utf8')

  // Update root INDEX.md incrementally.
  const indexPath = assertSafePathWithin(target.rootDir, 'INDEX.md')
  const relOverview = `${runFolder}/${overviewName}`
  const indexLine = `- ${dateStamp(now)} · \`${run.id || runId}\` (第 ${round} 轮) — ${obsidianCompat ? `[[${relOverview.replace(/\.md$/i, '')}|${proposal?.title || run.goal || runId}]]` : `[${proposal?.title || run.goal || runId}](./${relOverview})`}（${workers.length} 个执行节点）`
  let indexContent = '# 编排手册索引\n\n'
  if (existsSync(indexPath)) {
    try { indexContent = readFileSync(indexPath, 'utf8').trimEnd() + '\n' } catch { /* rebuild */ }
  }
  if (!indexContent.includes(relOverview)) {
    atomicWriteFileSync(indexPath, `${indexContent}${indexLine}\n`, 'utf8')
  }

  // Update root ISSUES.md when issues are provided or file does not yet exist.
  const issuesPath = assertSafePathWithin(target.rootDir, 'ISSUES.md')
  if (!existsSync(issuesPath) || (Array.isArray(issues) && issues.length > 0)) {
    let issuesContent = '# 待解决问题与验收追踪\n\n'
    if (existsSync(issuesPath)) {
      try { issuesContent = readFileSync(issuesPath, 'utf8').trimEnd() + '\n' } catch { /* rebuild */ }
    }
    if (Array.isArray(issues) && issues.length > 0) {
      const additions = issues.map((item) => `- [ ] (${run.id || runId}) ${String(item).trim()}`).join('\n')
      issuesContent = `${issuesContent}\n## ${dateStamp(now)} · ${run.id || runId}\n\n${additions}\n`
    }
    atomicWriteFileSync(issuesPath, issuesContent, 'utf8')
  }

  return { runDir, overviewPath, workerFiles }
}

/**
 * Incrementally update status/nodeId/updatedAt in a playbook file without
 * destroying user-edited markdown body prose.
 */
export function updatePlaybookStatus(filePath, { status, nodeId, updatedAt = isoTime() } = {}) {
  if (!filePath || !existsSync(filePath)) return false
  assertAllowedExt(filePath, ['.md'])
  const raw = readFileSync(filePath, 'utf8')
  let next = raw

  if (raw.startsWith('---\n') || raw.startsWith('---\r\n')) {
    const endMatch = /\r?\n---\r?\n/.exec(raw.slice(4))
    if (endMatch) {
      const fmEnd = 4 + endMatch.index
      let fm = raw.slice(4, fmEnd)
      const body = raw.slice(fmEnd)
      const setFmKey = (text, key, value) => {
        if (value === undefined || value === null) return text
        const re = new RegExp(`^${key}:.*$`, 'm')
        const line = `${key}: ${yamlValue(value)}`
        return re.test(text) ? text.replace(re, line) : `${text}\n${line}`
      }
      if (status !== undefined) fm = setFmKey(fm, 'status', status)
      if (nodeId !== undefined) fm = setFmKey(fm, 'nodeId', nodeId)
      fm = setFmKey(fm, 'updatedAt', updatedAt)
      next = `---\n${fm}${body}`
    }
  } else {
    // Plain markdown header line: update status & updatedAt tokens in place.
    if (status !== undefined) {
      next = next.replace(/(> \*\*状态\*\*：`)[^`]*(`)/, `$1${String(status).replace(/`/g, '')}$2`)
    }
    if (updatedAt !== undefined) {
      next = next.replace(/(\*\*更新时间\*\*：)[^\r\n]+/, `$1${updatedAt}`)
    }
  }

  if (next !== raw) {
    atomicWriteFileSync(filePath, next, 'utf8')
    return true
  }
  return false
}

/** Atomically write both markdown summary and machine-readable handoff JSON. */
export function writeHandoffRecord({ rootDir, handoffFilePath, taskId, handoff, now = Date.now() } = {}) {
  if (!handoffFilePath) return null
  const absJson = rootDir ? assertSafePathWithin(rootDir, handoffFilePath) : resolve(handoffFilePath)
  assertAllowedExt(absJson, ['.json'])
  const payload = {
    taskId: taskId || null,
    status: handoff?.status || 'completed',
    summary: String(handoff?.summary ?? ''),
    artifacts: Array.isArray(handoff?.artifacts) ? handoff.artifacts : [],
    verdict: handoff?.verdict ?? null,
    blockingReason: handoff?.blockingReason ?? null,
    updatedAt: isoTime(now),
  }
  atomicWriteFileSync(absJson, JSON.stringify(payload, null, 2) + '\n', 'utf8')

  const mdName = `${safeSlug(taskId || basename(absJson, '.handoff.json'), 'task')}_handoff.md`
  const absMd = join(resolve(absJson, '..'), mdName)
  if (rootDir) assertSafePathWithin(rootDir, absMd)
  const mdLines = [
    `# 交接记录 — ${payload.taskId || mdName}`,
    '',
    `- **状态**：\`${payload.status}\``,
    `- **时间**：${payload.updatedAt}`,
    payload.verdict ? `- **审查结论**：\`${payload.verdict}\`` : '',
    '',
    '## 摘要',
    '',
    payload.summary || '（无摘要）',
    '',
    ...(payload.artifacts.length > 0 ? ['## 产物', '', ...payload.artifacts.map((a) => `- \`${String(a)}\``), ''] : []),
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
  atomicWriteFileSync(absMd, mdLines.join('\n') + '\n', 'utf8')
  return { jsonPath: absJson, mdPath: absMd }
}

/** Read a `.md` playbook file safely inside `rootDir`. */
export function readPlaybookFile(rootDir, filePath) {
  const abs = assertSafePathWithin(rootDir, filePath)
  assertAllowedExt(abs, ['.md'])
  if (!existsSync(abs) || !statSync(abs).isFile()) {
    throw new Error(`Playbook file not found: ${filePath}`)
  }
  return {
    path: abs,
    relPath: relative(resolve(rootDir), abs).split(sep).join('/'),
    content: readFileSync(abs, 'utf8'),
    mtimeMs: statSync(abs).mtimeMs,
  }
}

/** Save user edits to a `.md` playbook file safely inside `rootDir`. */
export function savePlaybookFile(rootDir, filePath, content) {
  const abs = assertSafePathWithin(rootDir, filePath)
  assertAllowedExt(abs, ['.md'])
  const text = String(content ?? '').replace(/\r\n/g, '\n')
  atomicWriteFileSync(abs, text, 'utf8')
  return {
    path: abs,
    relPath: relative(resolve(rootDir), abs).split(sep).join('/'),
    bytes: Buffer.byteLength(text, 'utf8'),
  }
}

/** List `.md` files under `rootDir` (max depth 3, bounded). */
export function listPlaybookFiles(rootDir, maxFiles = 100) {
  if (!rootDir || !existsSync(rootDir)) return []
  const absRoot = resolve(rootDir)
  const results = []
  const walk = (dir, depth) => {
    if (depth > 3 || results.length >= maxFiles) return
    let entries = []
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      if (results.length >= maxFiles) break
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') {
        results.push({
          path: full,
          relPath: relative(absRoot, full).split(sep).join('/'),
          name: entry.name,
        })
      }
    }
  }
  walk(absRoot, 0)
  return results.sort((a, b) => a.relPath.localeCompare(b.relPath))
}

/**
 * Safely migrate `.md` / `.json` orchestration playbook files from `fromDir` to `toDir`.
 * - Refuses nested source/destination directories to prevent infinite recursion.
 * - Verifies copied file sizes match.
 * - By default keeps the original files as backup (`removeSource: false`).
 * - Never overwrites an existing destination file whose content differs (records in `conflicts`).
 */
export function migratePlaybookDirectory({ fromDir, toDir, removeSource = false } = {}) {
  const srcRaw = String(fromDir ?? '').trim()
  const dstRaw = String(toDir ?? '').trim()
  if (!srcRaw || !dstRaw) {
    return { ok: true, fromDir: srcRaw || null, toDir: dstRaw || null, migrated: 0, skipped: 0, conflicts: [], removedSource: false }
  }
  const absFrom = resolve(srcRaw)
  const absTo = resolve(dstRaw)
  if (absFrom === absTo) {
    return { ok: true, fromDir: absFrom, toDir: absTo, migrated: 0, skipped: 0, conflicts: [], removedSource: false }
  }
  if (!existsSync(absFrom) || !statSync(absFrom).isDirectory()) {
    return { ok: true, fromDir: absFrom, toDir: absTo, migrated: 0, skipped: 0, conflicts: [], removedSource: false }
  }
  const relToInFrom = relative(absFrom, absTo)
  const relFromInTo = relative(absTo, absFrom)
  if ((relToInFrom && !relToInFrom.startsWith('..') && !isAbsolute(relToInFrom))
    || (relFromInTo && !relFromInTo.startsWith('..') && !isAbsolute(relFromInTo))) {
    throw new Error('新旧手册目录存在包含关系，无法自动迁移，请选择相互独立的目录')
  }

  let migrated = 0
  let skipped = 0
  const conflicts = []
  const copiedFiles = []

  const walkCopy = (curDir) => {
    let entries = []
    try { entries = readdirSync(curDir, { withFileTypes: true }) } catch { return }
    for (const entry of entries) {
      const srcPath = join(curDir, entry.name)
      if (entry.isDirectory()) {
        walkCopy(srcPath)
        continue
      }
      if (!entry.isFile()) continue
      const ext = extname(entry.name).toLowerCase()
      if (ext !== '.md' && ext !== '.json') continue
      const rel = relative(absFrom, srcPath)
      const dstPath = assertSafePathWithin(absTo, rel)
      mkdirSync(resolve(dstPath, '..'), { recursive: true })
      const srcStat = statSync(srcPath)
      if (existsSync(dstPath)) {
        try {
          const srcBuf = readFileSync(srcPath)
          const dstBuf = readFileSync(dstPath)
          if (srcBuf.equals(dstBuf)) {
            skipped += 1
            copiedFiles.push(srcPath)
          } else {
            conflicts.push(rel.split(sep).join('/'))
          }
          continue
        } catch {
          conflicts.push(rel.split(sep).join('/'))
          continue
        }
      }
      copyFileSync(srcPath, dstPath)
      const dstStat = statSync(dstPath)
      if (dstStat.size !== srcStat.size) {
        throw new Error(`迁移校验失败（文件大小不一致）：${rel}`)
      }
      migrated += 1
      copiedFiles.push(srcPath)
    }
  }

  walkCopy(absFrom)

  let removedSource = false
  if (removeSource && conflicts.length === 0 && migrated + skipped > 0) {
    try {
      for (const file of copiedFiles) rmSync(file, { force: true })
      removedSource = true
    } catch {
      removedSource = false
    }
  }

  return { ok: true, fromDir: absFrom, toDir: absTo, migrated, skipped, conflicts, removedSource }
}

/** Update stored `playbookPath` and `handoffFilePath` prefixes on canvas nodes after migration. */
export function remapNodePlaybookPaths(graph, fromDir, toDir) {
  if (!graph?.nodes || !fromDir || !toDir) return 0
  const absFrom = resolve(fromDir)
  const absTo = resolve(toDir)
  if (absFrom === absTo) return 0
  let updated = 0
  const remapOne = (p) => {
    if (typeof p !== 'string' || !p.trim()) return p
    const abs = resolve(p)
    const rel = relative(absFrom, abs)
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) return p
    updated += 1
    return join(absTo, rel)
  }
  for (const node of Object.values(graph.nodes)) {
    if (!node) continue
    if (node.playbookPath) node.playbookPath = remapOne(node.playbookPath)
    if (node.handoffFilePath) node.handoffFilePath = remapOne(node.handoffFilePath)
  }
  return updated
}
