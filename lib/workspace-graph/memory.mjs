// Project-level Markdown Memory & AGENTS.md Governance Engine.
//
// File layout (Scheme A — visible to every CLI/Agent):
//   - <workspacePath>/PROJECT_MEMORY.md   : L1 hot summary (goals, stable conclusions, constraints, entrypoints)
//   - <workspacePath>/AGENTS.md           : Project rules (auto-detected case-insensitively; never overwritten)
//   - <playbookRootDir>/sessions/<sid>.md : L3 per-session change log (single file per session -> zero parallel conflict)
//   - <playbookRootDir>/CHANGELOG.md      : Chronological index across all sessions in the project
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { atomicWriteFileSync } from '../shared/fs-utils.mjs'
import { captureGitSnapshot } from '../shared/git-snapshot.mjs'
import { extractStateSnapshot } from '../codex/handoff.mjs'

export const PROJECT_MEMORY_FILENAME = 'PROJECT_MEMORY.md'
export const AGENTS_MD_CANDIDATES = ['AGENTS.md', 'agents.md']

const MAX_MEMORY_READ_CHARS = 3000
const MAX_AGENTS_READ_CHARS = 4000
const MAX_CHANGELOG_LINES = 200
const MAX_RECENT_MEMORY_ITEMS = 15

/** In-memory deduplication so interrupted-session recovery never spams CHANGELOG.md. */
const recordedInterrupted = new Set()

function safeFileSegment(raw, fallback = 'session') {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '_')
    .slice(0, 80)
  return cleaned || fallback
}

function formatLocalTimestamp(now = Date.now()) {
  const d = new Date(now)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Locate existing `AGENTS.md` / `agents.md` in project root (preserves exact on-disk casing), or null. */
export function findProjectAgentsFile(workspacePath) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root || !existsSync(root)) return null
  try {
    const entries = readdirSync(root, { withFileTypes: true })
    const exact = entries.find((e) => e.isFile() && e.name === 'AGENTS.md')
      ?? entries.find((e) => e.isFile() && e.name.toLowerCase() === 'agents.md')
    if (exact) return join(root, exact.name)
  } catch { /* fallback below */ }
  for (const name of AGENTS_MD_CANDIDATES) {
    const candidate = join(root, name)
    try {
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate
    } catch { /* ignore */ }
  }
  return null
}

/** Locate `PROJECT_MEMORY.md` in project root (whether it exists yet or not). */
export function projectMemoryPathOf(workspacePath) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root) return null
  return join(resolve(root), PROJECT_MEMORY_FILENAME)
}

/** Inspect project root memory & AGENTS.md files without mutating anything. */
export function inspectProjectMemoryStatus(workspacePath) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  const memoryPath = projectMemoryPathOf(root)
  const agentsPath = findProjectAgentsFile(root)
  const defaultAgentsPath = root ? join(resolve(root), 'AGENTS.md') : null
  const safeStat = (p) => {
    if (!p || !existsSync(p)) return { exists: false, size: 0, mtimeMs: 0 }
    try {
      const st = statSync(p)
      return { exists: st.isFile(), size: st.size, mtimeMs: st.mtimeMs }
    } catch {
      return { exists: false, size: 0, mtimeMs: 0 }
    }
  }
  const memStat = safeStat(memoryPath)
  const agentsStat = safeStat(agentsPath)
  return {
    workspacePath: root || null,
    memory: { path: memoryPath, ...memStat },
    agents: { path: agentsPath || defaultAgentsPath, ...agentsStat },
  }
}

/** Read a bounded excerpt of `<workspacePath>/PROJECT_MEMORY.md`, or null if absent. */
export function readProjectMemorySummary(workspacePath, maxChars = MAX_MEMORY_READ_CHARS) {
  const filePath = projectMemoryPathOf(workspacePath)
  if (!filePath || !existsSync(filePath)) return null
  try {
    const raw = readFileSync(filePath, 'utf8').trim()
    if (!raw) return null
    return raw.length > maxChars ? `${raw.slice(0, maxChars)}\n… (完整内容请读取 PROJECT_MEMORY.md)` : raw
  } catch {
    return null
  }
}

/** Read a bounded excerpt of `<workspacePath>/AGENTS.md` (or `agents.md`), or null if absent. */
export function readProjectAgentsRules(workspacePath, maxChars = MAX_AGENTS_READ_CHARS) {
  const filePath = findProjectAgentsFile(workspacePath)
  if (!filePath) return null
  try {
    const raw = readFileSync(filePath, 'utf8').trim()
    if (!raw) return null
    return raw.length > maxChars ? `${raw.slice(0, maxChars)}\n… (完整规则请读取 ${basename(filePath)})` : raw
  } catch {
    return null
  }
}

function globToRegExp(pattern) {
  const norm = String(pattern ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '')
  if (!norm) return null
  let re = '^'
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm[i]
    if (ch === '*') {
      if (norm[i + 1] === '*') {
        re += norm[i + 2] === '/' ? '(?:.*/)?' : '.*'
        i += norm[i + 2] === '/' ? 2 : 1
      } else {
        re += '[^/]*'
      }
    } else if (ch === '?') {
      re += '[^/]'
    } else if ('.+^$()|[]{}'.includes(ch)) {
      re += `\\${ch}`
    } else {
      re += ch
    }
  }
  return new RegExp(`${re}$`, 'i')
}

function parseRuleFrontmatter(raw) {
  const text = String(raw ?? '')
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!m) return { globs: [], body: text.trim() }
  const yaml = m[1]
  const body = m[2].trim()
  const globs = []
  let inList = false
  for (const line of yaml.split(/\r?\n/)) {
    const keyMatch = line.match(/^\s*(globs|paths|applyTo)\s*:\s*(.*)$/i)
    if (keyMatch) {
      const rest = keyMatch[2].trim()
      if (!rest) {
        inList = true
      } else {
        inList = false
        const stripped = rest.replace(/^\[|\]$/g, '')
        for (const item of stripped.split(',')) {
          const clean = item.trim().replace(/^['"]|['"]$/g, '')
          if (clean) globs.push(clean)
        }
      }
      continue
    }
    if (inList) {
      const itemMatch = line.match(/^\s*-\s*(.+)$/)
      if (itemMatch) {
        const clean = itemMatch[1].trim().replace(/^['"]|['"]$/g, '')
        if (clean) globs.push(clean)
      } else if (/^\S/.test(line)) {
        inList = false
      }
    }
  }
  return { globs, body }
}

/**
 * Load glob-scoped rule files from `.dsh/rules/*.md` or `.claude/rules/*.md`
 * matching `scopeFiles` (or global rules with no globs). Deduplicates by body.
 */
export function readScopedProjectRules(workspacePath, scopeFiles = [], maxChars = 2400) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root || !existsSync(root)) return null
  const normalizedScopes = (Array.isArray(scopeFiles) ? scopeFiles : [])
    .map((f) => String(f ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, ''))
    .filter(Boolean)
  const dirs = [join(resolve(root), '.dsh', 'rules'), join(resolve(root), '.claude', 'rules')]
  const seenBodies = new Set()
  const matched = []
  let totalChars = 0

  for (const dir of dirs) {
    if (!existsSync(dir)) continue
    let entries
    try { entries = readdirSync(dir).filter((f) => f.endsWith('.md')).sort() } catch { continue }
    for (const file of entries) {
      let raw
      try { raw = readFileSync(join(dir, file), 'utf8') } catch { continue }
      const { globs, body } = parseRuleFrontmatter(raw)
      if (!body || seenBodies.has(body)) continue
      if (globs.length > 0) {
        if (normalizedScopes.length === 0) continue
        const regexes = globs.map(globToRegExp).filter(Boolean)
        const hit = normalizedScopes.some((sf) => regexes.some((rx) => rx.test(sf)))
        if (!hit) continue
      }
      seenBodies.add(body)
      const chunk = `### 规则：${file}\n${body}`
      if (totalChars + chunk.length > maxChars) {
        const remain = maxChars - totalChars
        if (remain > 120) matched.push(`${chunk.slice(0, remain)}…`)
        break
      }
      matched.push(chunk)
      totalChars += chunk.length + 2
    }
  }
  return matched.length > 0 ? matched.join('\n\n') : null
}

/** Read full content of either `'memory'` (`PROJECT_MEMORY.md`) or `'agents'` (`AGENTS.md`). */
export function readProjectRootDoc(workspacePath, kind) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root) throw new Error('当前项目没有有效的工作区根目录')
  const filePath = kind === 'agents'
    ? (findProjectAgentsFile(root) || join(resolve(root), 'AGENTS.md'))
    : projectMemoryPathOf(root)
  if (!filePath || !existsSync(filePath)) {
    return { path: filePath, exists: false, content: '' }
  }
  return { path: filePath, exists: true, content: readFileSync(filePath, 'utf8') }
}

/** Save user-edited content to project root `PROJECT_MEMORY.md` or `AGENTS.md`. */
export function saveProjectRootDoc(workspacePath, kind, content) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root || !existsSync(root)) throw new Error('当前项目根目录不存在')
  const filePath = kind === 'agents'
    ? (findProjectAgentsFile(root) || join(resolve(root), 'AGENTS.md'))
    : projectMemoryPathOf(root)
  const text = String(content ?? '').replace(/\r\n/g, '\n')
  atomicWriteFileSync(filePath, text, 'utf8')
  return { path: filePath, bytes: Buffer.byteLength(text, 'utf8') }
}

/**
 * Initialize missing `PROJECT_MEMORY.md` and/or `AGENTS.md` in the project root.
 * NEVER overwrites existing files.
 */
export function initProjectMemoryFiles({
  workspacePath,
  projectTitle = '',
  playbookRootDir = null,
  now = Date.now(),
} = {}) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root || !existsSync(root)) throw new Error('当前项目没有有效的根目录，无法初始化记忆文件')
  const title = String(projectTitle || basename(resolve(root)) || '当前项目').trim()
  const created = []
  const skipped = []

  const memoryPath = projectMemoryPathOf(root)
  if (memoryPath && !existsSync(memoryPath)) {
    const playbookHint = playbookRootDir ? `\`${playbookRootDir}\`` : '`.demiurge/orchestration/`'
    const memTemplate = [
      `# ${title} · 项目记忆（PROJECT_MEMORY）`,
      '',
      `> 最后更新：${formatLocalTimestamp(now)} | 详细任务卡与全会话流水目录：${playbookHint}`,
      '',
      '## 当前目标与范围',
      '- （待补充本项目当前阶段的核心目标）',
      '',
      '## 稳定结论与架构约定（仅写已独立验收的事实）',
      '- （待补充）',
      '',
      '## 关键约束与禁止项',
      '- 不得把未经独立验收的分支尝试直接当作稳定结论。',
      '- 严禁向本文件写入密码、API Key、私钥或令牌。',
      '',
      '## 最近已验收进展',
      `- [${formatLocalTimestamp(now)}] 初始化项目记忆文件。`,
      '',
      '## 下一步',
      '- （待补充）',
      '',
    ].join('\n')
    atomicWriteFileSync(memoryPath, memTemplate, 'utf8')
    created.push(memoryPath)
  } else if (memoryPath) {
    skipped.push(memoryPath)
  }

  const existingAgents = findProjectAgentsFile(root)
  const agentsPath = existingAgents || join(resolve(root), 'AGENTS.md')
  if (!existingAgents) {
    const playbookHint = playbookRootDir ? `\`${playbookRootDir}\`` : '`.demiurge/orchestration/`'
    const agentsTemplate = [
      `# ${title} · 智能体协作与记忆指令（AGENTS.md）`,
      '',
      '## 1. 项目记忆与恢复',
      `- 接手或恢复任务时，先阅读项目根目录 \`PROJECT_MEMORY.md\` 获取当前稳定结论、硬约束与下一步，再按需查阅 ${playbookHint} 下的 \`INDEX.md\`、\`CHANGELOG.md\` 与对应任务手册。`,
      '- `PROJECT_MEMORY.md` 保持精简摘要，详细过程与流水账留在会话记录和任务卡中。',
      '',
      '## 2. 会话改动归档规则',
      '- 本轮若产生了代码修改、配置变更、关键调研结论或验证结果，必须在最终回复中说明改了什么、验证了什么、产物路径及未决事项。',
      '- 区分「计划 / 执行 / 独立验收」，分支执行节点的提交不等于最终独立验收，不得由子执行节点直接覆写 `PROJECT_MEMORY.md` 中的稳定结论。',
      '- 禁止记录任何密钥、令牌或敏感凭据；缺失或未核实的项明确写明未核实，不臆测填充。',
      '',
      '## 3. 多智能体编排与并行边界',
      '- 并行执行节点严格聚焦分配给自己的文件范围，不越权修改其他并行节点负责的模块。',
      '- 完成后按约定提交结构化交接（`ws_submit_handoff`、交接 JSON 文件或 `ws-handoff` 代码块）。',
      '',
    ].join('\n')
    atomicWriteFileSync(agentsPath, agentsTemplate, 'utf8')
    created.push(agentsPath)
  } else {
    skipped.push(existingAgents)
  }

  return { created, skipped, status: inspectProjectMemoryStatus(root) }
}

function extractLastAssistantSnippet(messages, maxChars = 600) {
  const list = Array.isArray(messages) ? messages : []
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i]
    if (m?.role !== 'assistant') continue
    let text = ''
    if (typeof m.content === 'string') text = m.content
    else if (Array.isArray(m.content)) {
      text = m.content
        .filter((p) => p?.type === 'text' && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n')
    }
    const cleaned = text.trim().replace(/\r\n/g, '\n')
    if (cleaned) {
      return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars)}…` : cleaned
    }
  }
  return ''
}

function extractLastUserSnippet(messages, maxChars = 160) {
  const list = Array.isArray(messages) ? messages : []
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i]
    if (m?.role !== 'user') continue
    if (m?.source?.kind && m.source.kind !== 'user') continue
    let text = ''
    if (typeof m.content === 'string') text = m.content
    else if (Array.isArray(m.content)) {
      text = m.content
        .filter((p) => p?.type === 'text' && typeof p.text === 'string')
        .map((p) => p.text)
        .join(' ')
    }
    const cleaned = text.replace(/\s+/g, ' ').trim()
    if (cleaned) return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars)}…` : cleaned
  }
  return ''
}

/**
 * Automatically capture one completed session turn into:
 *   1. `<playbookRootDir>/sessions/<safeSessionId>.md` (isolated per session, zero parallel conflict)
 *   2. `<playbookRootDir>/CHANGELOG.md` (single-line chronological entry at top)
 *
 * Works for EVERY session in the project — regardless of whether the canvas is
 * open or which provider (DSH / Codex / ACP) executed the turn.
 */
export function recordSessionTurnMemory({
  workspacePath,
  playbookRootDir,
  sessionId,
  title = '',
  provider = 'dsh',
  model = null,
  role = 'general',
  messages = [],
  handoff = null,
  captureMode = 'changes_only', // 'changes_only' | 'all_turns' | 'off'
  now = Date.now(),
} = {}) {
  if (captureMode === 'off') return { recorded: false, reason: 'disabled' }
  if (!playbookRootDir || !sessionId) return { recorded: false, reason: 'missing-target' }

  const snapshot = extractStateSnapshot(messages)
  const gitSnap = workspacePath ? captureGitSnapshot(workspacePath, { now }) : null
  const touchedFiles = [...new Set([
    ...(snapshot?.touchedFiles ?? []),
    ...(Array.isArray(handoff?.artifacts) ? handoff.artifacts : []),
  ])]
  const recentCommands = snapshot?.recentCommands ?? []
  const hasRealChanges = touchedFiles.length > 0
    || recentCommands.length > 0
    || Boolean(handoff?.summary)
    || Boolean(gitSnap && !gitSnap.clean)

  if (captureMode === 'changes_only' && !hasRealChanges) {
    return { recorded: false, reason: 'no-changes' }
  }

  const sessionsDir = join(resolve(playbookRootDir), 'sessions')
  mkdirSync(sessionsDir, { recursive: true })
  const safeSid = safeFileSegment(sessionId, 'session')
  const sessionFile = join(sessionsDir, `${safeSid}.md`)
  const stamp = formatLocalTimestamp(now)
  const displayTitle = String(title || sessionId).trim().slice(0, 80)
  const routeTag = `${provider || 'dsh'}${model ? `/${model}` : ''}`
  const summaryText = String(handoff?.summary || extractLastAssistantSnippet(messages, 500) || '（本轮无文本摘要）').trim()
  const userAsk = extractLastUserSnippet(messages, 140)
  const verifyState = handoff?.verdict === 'approve'
    ? '已审查通过'
    : (role === 'decision' ? '主决策记录' : '已执行 · 待独立验收')

  const entryLines = [
    `## ${stamp} · ${verifyState}`,
    '',
    `- **会话**：${displayTitle} (\`${sessionId}\`)`,
    `- **路由 / 角色**：\`${routeTag}\` · \`${role || 'general'}\``,
    userAsk ? `- **本轮任务**：${userAsk}` : '',
    touchedFiles.length > 0 ? `- **涉及文件 (${touchedFiles.length})**：${touchedFiles.slice(0, 12).map((f) => `\`${f}\``).join('、')}` : '',
    recentCommands.length > 0
      ? `- **命令记录**：${recentCommands.map((c) => `[${c.ok === true ? 'OK' : c.ok === false ? 'FAIL' : '?'}] \`${c.command}\``).join('；')}`
      : '',
    gitSnap && !gitSnap.clean ? `- **工作区 Git 变更数**：${gitSnap.changedFiles.length} 项（分支 ${gitSnap.branch || 'detached'}）` : '',
    '',
    '### 本轮结论摘要',
    '',
    summaryText,
    '',
    '---',
    '',
  ].filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))

  let prevContent = ''
  if (existsSync(sessionFile)) {
    try { prevContent = readFileSync(sessionFile, 'utf8') } catch { prevContent = '' }
  }
  const header = prevContent
    ? prevContent.trimEnd() + '\n\n'
    : `# 会话改动记录 — ${displayTitle}\n\n- **Session ID**：\`${sessionId}\`\n- **首次记录**：${stamp}\n\n`
  atomicWriteFileSync(sessionFile, `${header}${entryLines.join('\n')}`, 'utf8')

  // Append one concise line at the top of CHANGELOG.md.
  const changelogPath = join(resolve(playbookRootDir), 'CHANGELOG.md')
  const shortSummary = summaryText.replace(/\s+/g, ' ').slice(0, 100)
  const filesTag = touchedFiles.length > 0 ? ` · ${touchedFiles.length} 文件` : ''
  const logLine = `- **${stamp}** · [${displayTitle}](./sessions/${safeSid}.md) (\`${routeTag}\` · ${verifyState}${filesTag}) — ${shortSummary}`

  let existingLines = []
  if (existsSync(changelogPath)) {
    try {
      existingLines = readFileSync(changelogPath, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.startsWith('- '))
    } catch { existingLines = [] }
  }
  const nextLog = [
    '# 项目全会话改动流水（CHANGELOG）',
    '',
    '> 由插件自动捕获项目内所有会话（含普通单会话、画布节点及外部 CLI）的改动与验证摘要；稳定结论请以根目录 `PROJECT_MEMORY.md` 为准。',
    '',
    logLine,
    ...existingLines.slice(0, MAX_CHANGELOG_LINES - 1),
    '',
  ].join('\n')
  atomicWriteFileSync(changelogPath, nextLog, 'utf8')

  return { recorded: true, sessionFile, changelogPath, touchedCount: touchedFiles.length }
}

/**
 * Promote verified conclusions into `<workspacePath>/PROJECT_MEMORY.md`
 * (under `## 最近已验收进展`) without destroying existing user sections.
 */
export function promoteToProjectMemory({
  workspacePath,
  projectTitle = '',
  playbookRootDir = null,
  summary = '',
  artifacts = [],
  source = '主决策结案',
  now = Date.now(),
} = {}) {
  const root = typeof workspacePath === 'string' ? workspacePath.trim() : ''
  if (!root || !existsSync(root)) return { updated: false, reason: 'no-workspace' }
  const cleanSummary = String(summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 500)
  if (!cleanSummary) return { updated: false, reason: 'empty-summary' }

  const memoryPath = projectMemoryPathOf(root)
  if (!existsSync(memoryPath)) {
    initProjectMemoryFiles({ workspacePath: root, projectTitle, playbookRootDir, now })
  }
  const raw = readFileSync(memoryPath, 'utf8')
  const stamp = formatLocalTimestamp(now)
  const artSuffix = Array.isArray(artifacts) && artifacts.length > 0
    ? `（产物：${artifacts.slice(0, 8).map((a) => `\`${String(a)}\``).join('、')}）`
    : ''
  const bullet = `- [${stamp} · ${source}] ${cleanSummary}${artSuffix}`

  let next = raw.replace(/(> 最后更新：)[^|\r\n]+/, `$1${stamp} `)
  const heading = '## 最近已验收进展'
  const idx = next.indexOf(heading)
  let overflowLines = []
  if (idx >= 0) {
    const afterHeading = idx + heading.length
    const insertAt = next.indexOf('\n', afterHeading)
    if (insertAt >= 0) {
      const rest = next.slice(insertAt + 1)
      const nextSectionIdx = rest.search(/\r?\n##\s+/)
      const sectionBody = nextSectionIdx >= 0 ? rest.slice(0, nextSectionIdx) : rest
      const tail = nextSectionIdx >= 0 ? rest.slice(nextSectionIdx) : ''
      const existingBullets = sectionBody.split(/\r?\n/).filter((l) => l.trim().startsWith('- '))
      const nonBullets = sectionBody.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('- '))
      const combined = [bullet, ...existingBullets]
      const kept = combined.slice(0, MAX_RECENT_MEMORY_ITEMS)
      overflowLines = combined.slice(MAX_RECENT_MEMORY_ITEMS)
      const rebuilt = [...nonBullets, ...kept].join('\n')
      next = `${next.slice(0, insertAt + 1)}${rebuilt}\n${tail.replace(/^\r?\n/, '')}`
    } else {
      next = `${next}\n${bullet}\n`
    }
  } else {
    next = `${next.trimEnd()}\n\n${heading}\n${bullet}\n`
  }

  atomicWriteFileSync(memoryPath, next, 'utf8')
  if (overflowLines.length > 0 && playbookRootDir) {
    try {
      mkdirSync(resolve(playbookRootDir), { recursive: true })
      const archivePath = join(resolve(playbookRootDir), 'MEMORY_ARCHIVE.md')
      const prevArchive = existsSync(archivePath) ? readFileSync(archivePath, 'utf8') : '# 项目历史记忆归档（自动滚动）\n\n'
      atomicWriteFileSync(archivePath, `${prevArchive.trimEnd()}\n${overflowLines.join('\n')}\n`, 'utf8')
    } catch { /* non-fatal */ }
  }
  return { updated: true, path: memoryPath, archivedCount: overflowLines.length }
}

/**
 * Detect sessions whose DSH `updatedAt` is newer than their last recorded
 * `sessions/<sid>.md` file (e.g., after an unexpected interruption) and append
 * a deduplicated reminder line to `CHANGELOG.md`.
 */
export function checkInterruptedSessions({ playbookRootDir, sessions = [], now = Date.now() } = {}) {
  if (!playbookRootDir || !Array.isArray(sessions) || sessions.length === 0) return []
  const sessionsDir = join(resolve(playbookRootDir), 'sessions')
  if (!existsSync(sessionsDir)) return []
  const flagged = []
  for (const s of sessions) {
    const sid = s?.sessionId
    const updatedAt = Number(s?.updatedAt) || 0
    if (!sid || !updatedAt) continue
    const safeSid = safeFileSegment(sid, 'session')
    const file = join(sessionsDir, `${safeSid}.md`)
    if (!existsSync(file)) continue
    let mtimeMs = 0
    try { mtimeMs = statSync(file).mtimeMs } catch { continue }
    // Only flag if session was updated > 60s after last archive write.
    if (updatedAt <= mtimeMs + 60_000) continue
    const dedupeKey = `${playbookRootDir}:${sid}:${Math.floor(updatedAt / 60_000)}`
    if (recordedInterrupted.has(dedupeKey)) continue
    if (recordedInterrupted.size > 500) recordedInterrupted.clear()
    recordedInterrupted.add(dedupeKey)
    flagged.push({ sessionId: sid, title: s.title || sid, updatedAt, lastArchivedAt: mtimeMs })
  }
  if (flagged.length === 0) return []

  const changelogPath = join(resolve(playbookRootDir), 'CHANGELOG.md')
  let existing = ''
  if (existsSync(changelogPath)) {
    try { existing = readFileSync(changelogPath, 'utf8') } catch { existing = '' }
  }
  const stamp = formatLocalTimestamp(now)
  const notes = flagged.map((f) => `- **${stamp}** · [待核查中断补记] 会话「${f.title}」(\`${f.sessionId}\`) 有未归档更新，请下次接手先核对`)
  const existingEntries = existing.split(/\r?\n/).filter((l) => l.startsWith('- '))
  const content = [
    '# 项目全会话改动流水（CHANGELOG）',
    '',
    '> 由插件自动捕获项目内所有会话（含普通单会话、画布节点及外部 CLI）的改动与验证摘要；稳定结论请以根目录 `PROJECT_MEMORY.md` 为准。',
    '',
    ...notes,
    ...existingEntries.slice(0, MAX_CHANGELOG_LINES - notes.length),
    '',
  ].join('\n')
  atomicWriteFileSync(changelogPath, content, 'utf8')
  return flagged
}
