// Structured runtime log reader, classifier & sanitized diagnostic report builder
// backed by `~/.dsh/demiurge/ledger.jsonl` (tail-only so large logs stay fast).

import { existsSync, mkdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname } from 'node:path'
import { atomicWriteFileSync, tailFileLines } from './fs-utils.mjs'

const ERROR_KIND_RE = /(?:^|-)(?:error|failed|refused|crash|fatal|abort)(?:$|-)/i
const WARN_KIND_RE = /(?:^|-)(?:warn|not-forwarded|uncertain|stale|paused|blocked|circuit|nudge|watchdog|fallback|retry|timeout|slow|degraded)(?:$|-)/i

export function classifyLedgerEntry(entry) {
  if (!entry || typeof entry !== 'object') {
    return { level: 'info', module: 'other', summary: '' }
  }
  const kind = String(entry.kind || 'event')
  let module = 'agent'
  if (kind === 'client-error' || kind.startsWith('client-')) module = 'client'
  else if (kind.startsWith('ws-')) module = 'orchestrator'
  else if (kind.startsWith('mcp-')) module = 'mcp'
  else if (kind.startsWith('host-') || kind.startsWith('heap-')) module = 'host'
  else if (kind.startsWith('ledger-')) module = 'system'

  let level = 'info'
  if (entry.level === 'error' || entry.level === 'warn' || entry.level === 'info') {
    level = entry.level
  } else if (ERROR_KIND_RE.test(kind) || (typeof entry.error === 'string' && entry.error.trim().length > 0)) {
    level = 'error'
  } else if (WARN_KIND_RE.test(kind) || entry.status === 'blocked' || entry.status === 'paused') {
    level = 'warn'
  }

  const parts = []
  if (typeof entry.message === 'string' && entry.message.trim()) parts.push(entry.message.trim())
  if (typeof entry.error === 'string' && entry.error.trim()) parts.push(entry.error.trim())
  if (typeof entry.detail === 'string' && entry.detail.trim()) parts.push(entry.detail.trim())
  if (typeof entry.reason === 'string' && entry.reason.trim()) parts.push(`reason=${entry.reason.trim()}`)
  if (typeof entry.seat === 'string' && entry.seat.trim()) parts.push(`seat=${entry.seat.trim()}`)
  if (typeof entry.nodeId === 'string' && entry.nodeId.trim()) parts.push(`node=${entry.nodeId.trim()}`)
  if (typeof entry.runId === 'string' && entry.runId.trim()) parts.push(`run=${entry.runId.trim()}`)
  if (typeof entry.status === 'string' && entry.status.trim()) parts.push(`status=${entry.status.trim()}`)
  if (typeof entry.verdict === 'string' && entry.verdict.trim()) parts.push(`verdict=${entry.verdict.trim()}`)
  if (typeof entry.server === 'string' && entry.server.trim()) parts.push(`server=${entry.server.trim()}`)
  if (typeof entry.target === 'string' && entry.target.trim()) parts.push(`target=${entry.target.trim()}`)
  if (typeof entry.model === 'string' && entry.model.trim()) parts.push(`model=${entry.model.trim()}`)
  if (Number.isFinite(entry.count)) parts.push(`count=${entry.count}`)
  if (Number.isFinite(entry.heapUsedMb)) parts.push(`heap=${entry.heapUsedMb}MB`)
  const summary = (parts.join(' · ') || kind).slice(0, 260)

  return { level, module, summary }
}

/** Redact user home directory paths and common secret/token patterns before copying diagnostics. */
export function sanitizeDiagnosticText(text, home = homedir()) {
  let out = String(text ?? '')
  if (home && home.length > 2) {
    const escaped = home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(escaped, 'g'), '~')
    const winHome = home.replace(/\\/g, '/')
    if (winHome !== home) {
      const escapedWin = winHome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      out = out.replace(new RegExp(escapedWin, 'g'), '~')
    }
  }
  out = out.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
  out = out.replace(/\b(sk-[A-Za-z0-9_-]{8,})/g, 'sk-[REDACTED]')
  out = out.replace(/((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret|password)\s*[=:]\s*["']?)[^\s"',;}{]{6,}/gi, '$1[REDACTED]')
  return out
}

export function readLedgerLogs(ledgerPath, {
  limit = 200,
  level = 'all',
  module = 'all',
  query = '',
  maxTailLines = 1000,
} = {}) {
  const safeLimit = Math.max(10, Math.min(500, Math.round(Number(limit) || 200)))
  const fileExists = Boolean(ledgerPath && existsSync(ledgerPath))
  let fileSizeBytes = 0
  if (fileExists) {
    try { fileSizeBytes = statSync(ledgerPath).size } catch { fileSizeBytes = 0 }
  }
  const rawLines = fileExists ? tailFileLines(ledgerPath, maxTailLines, 512 * 1024) : []
  const parsedAll = []
  for (let i = rawLines.length - 1; i >= 0; i--) {
    const line = rawLines[i].trim()
    if (!line) continue
    try {
      const obj = JSON.parse(line)
      if (!obj || typeof obj !== 'object') continue
      const meta = classifyLedgerEntry(obj)
      parsedAll.push({
        id: `${obj.at || ''}-${i}`,
        at: typeof obj.at === 'string' ? obj.at : null,
        kind: String(obj.kind || 'event'),
        level: meta.level,
        module: meta.module,
        summary: meta.summary,
        raw: obj,
      })
    } catch { /* skip partial or corrupt line */ }
  }

  const counts = { total: parsedAll.length, error: 0, warn: 0, info: 0 }
  for (const item of parsedAll) {
    if (item.level === 'error') counts.error += 1
    else if (item.level === 'warn') counts.warn += 1
    else counts.info += 1
  }

  const q = String(query ?? '').trim().toLowerCase()
  const filtered = []
  for (const item of parsedAll) {
    if (level && level !== 'all' && item.level !== level) continue
    if (module && module !== 'all' && item.module !== module) continue
    if (q) {
      const hay = `${item.kind} ${item.module} ${item.summary} ${JSON.stringify(item.raw)}`.toLowerCase()
      if (!hay.includes(q)) continue
    }
    filtered.push(item)
    if (filtered.length >= safeLimit) break
  }

  return {
    filePath: ledgerPath || null,
    fileExists,
    fileSizeBytes,
    counts,
    entries: filtered,
  }
}

export function clearLedgerLogs(ledgerPath) {
  if (!ledgerPath) return false
  mkdirSync(dirname(ledgerPath), { recursive: true })
  atomicWriteFileSync(ledgerPath, '')
  return true
}

export function buildSanitizedDiagnosticReport({
  ledgerPath,
  pluginVersion = 'unknown',
  platform = process.platform,
  arch = process.arch,
  nodeVersion = process.version,
  recentTimeline = [],
  home = homedir(),
} = {}) {
  const data = readLedgerLogs(ledgerPath, { limit: 120 })
  const errors = data.entries.filter((e) => e.level === 'error').slice(0, 25)
  const warns = data.entries.filter((e) => e.level === 'warn').slice(0, 15)
  const lines = [
    '# DSH Demiurge 诊断报告（已自动脱敏）',
    `- 生成时间：${new Date().toISOString()}`,
    `- 插件版本：${pluginVersion}`,
    `- 运行环境：${platform} (${arch}) / Node ${nodeVersion}`,
    `- 日志文件：${ledgerPath || '(未配置)'}（${data.fileSizeBytes} bytes，最近统计：总 ${data.counts.total} 条 / 错误 ${data.counts.error} / 警告 ${data.counts.warn}）`,
    '',
    `## 最近错误（${errors.length}）`,
    ...(errors.length > 0
      ? errors.map((e) => `- [${e.at || '-'}] [${e.module}/${e.kind}] ${e.summary}${e.raw?.stack ? `\n  stack: ${String(e.raw.stack).split('\n').slice(0, 3).join(' | ')}` : ''}`)
      : ['- 无']),
    '',
    `## 最近警告（${warns.length}）`,
    ...(warns.length > 0
      ? warns.map((e) => `- [${e.at || '-'}] [${e.module}/${e.kind}] ${e.summary}`)
      : ['- 无']),
  ]
  if (Array.isArray(recentTimeline) && recentTimeline.length > 0) {
    lines.push('', `## 当前闭环时间线（最近 ${Math.min(20, recentTimeline.length)} 条）`)
    for (const ev of recentTimeline.slice(-20)) {
      const t = ev?.at ? new Date(ev.at).toISOString() : '-'
      lines.push(`- [${t}] ${ev?.event || 'event'}${ev?.nodeId ? ` (${ev.nodeId})` : ''}: ${ev?.detail || ''}`)
    }
  }
  return sanitizeDiagnosticText(lines.join('\n'), home)
}
