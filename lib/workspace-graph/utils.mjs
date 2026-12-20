// Shared lightweight helpers for workspace-graph modules.
// Kept dependency-free of higher layers to guarantee an acyclic module graph.
import { createHash } from 'node:crypto'

export function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function clip(text, max = 160) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (raw.length <= max) return raw
  return `${raw.slice(0, Math.max(0, max - 1))}…`
}

export function resolveService(ctx, name) {
  if (!ctx) return undefined
  // Always prefer `ctx.get(name)` on Cordis/DSH contexts: direct property reads
  // (`ctx[name]`) for services not listed in top-level `inject` trip DSH's
  // dynamic plugin guard and abort the entire plugin fiber.
  if (typeof ctx.get === 'function') {
    try {
      return ctx.get(name) ?? undefined
    } catch {
      return undefined
    }
  }
  try {
    return ctx[name] ?? undefined
  } catch {
    return undefined
  }
}

export function ensureSessionNodeId(idOrSessionId) {
  const raw = String(idOrSessionId ?? '').trim()
  if (!raw) return ''
  return raw.startsWith('sess:') ? raw : `sess:${raw}`
}

export function stripSessionPrefix(idOrSessionId) {
  const raw = String(idOrSessionId ?? '').trim()
  return raw.startsWith('sess:') ? raw.slice(5) : raw
}

const WIN_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

export function safeGraphFileName(workspaceId) {
  const raw = String(workspaceId || '__unassigned__').trim() || '__unassigned__'
  let safe = raw.replace(/[^a-zA-Z0-9._-]+/g, '_')
  if (WIN_RESERVED_NAMES.test(safe)) {
    safe = `ws_${safe}`
  }
  if (safe.length > 64 || safe !== raw) {
    const hash = createHash('sha256').update(raw).digest('hex').slice(0, 10)
    return `${safe.slice(0, 48)}_${hash}`
  }
  return safe
}

export function computeByteCap(maxBytes, defaultBytes = 24 * 1024) {
  const raw = Number(maxBytes)
  if (!Number.isFinite(raw) || raw <= 0) return defaultBytes
  return Math.max(512, Math.min(128 * 1024, Math.floor(raw)))
}

export function sanitizePromptLine(text, max = 200) {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}
