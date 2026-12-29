// Zero-dependency lightweight token estimator aligned with DSH's skill catalog
// truncation (`catalogDescriptionMaxLength = 500`) and MCP JSON schema payloads.

export const DEFAULT_CATALOG_DESCRIPTION_MAX_LENGTH = 500

function isCjkCodePoint(cp) {
  return (
    (cp >= 0x1100 && cp <= 0x11ff)
    || (cp >= 0x2e80 && cp <= 0x303f)
    || (cp >= 0x3040 && cp <= 0x30ff)
    || (cp >= 0x3130 && cp <= 0x318f)
    || (cp >= 0x3400 && cp <= 0x4dbf)
    || (cp >= 0x4e00 && cp <= 0x9fff)
    || (cp >= 0xa960 && cp <= 0xa97f)
    || (cp >= 0xac00 && cp <= 0xd7ff)
    || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xff00 && cp <= 0xff9f)
  )
}

const WORD_CHAR = /[A-Za-z0-9_]/
const WHITESPACE = /\s/

export function truncateCatalogDescription(description, maxLength = DEFAULT_CATALOG_DESCRIPTION_MAX_LENGTH) {
  if (!description || typeof description !== 'string') return ''
  const normalized = description.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLength) return normalized
  return `${normalized.slice(0, Math.max(0, maxLength - 3))}...`
}

/** Approximate BPE token count for plain text / JSON (CJK ~1 tok/char, Latin ~5 chars/tok). */
export function estimateTokens(text) {
  if (!text || typeof text !== 'string') return 0
  let total = 0
  let word = 0
  let punct = 0
  const flushWord = () => {
    if (word > 0) {
      total += Math.ceil(word / 5)
      word = 0
    }
  }
  const flushPunct = () => {
    if (punct > 0) {
      total += Math.ceil(punct / 2)
      punct = 0
    }
  }
  for (const ch of text) {
    const cp = ch.codePointAt(0)
    if (cp > 0xffff || isCjkCodePoint(cp)) {
      flushWord()
      flushPunct()
      total += 1
      continue
    }
    if (WHITESPACE.test(ch)) {
      flushWord()
      flushPunct()
      continue
    }
    if (WORD_CHAR.test(ch)) {
      flushPunct()
      word += 1
      continue
    }
    flushWord()
    punct += 1
  }
  flushWord()
  flushPunct()
  return total
}

/** Estimate permanent system-prompt token overhead of one skill entry in the DSH catalog. */
export function estimateSkillCatalogTokens(name, description) {
  const truncated = truncateCatalogDescription(description || '')
  const rendered = `<skill name="${String(name || '')}">${truncated}</skill>`
  return estimateTokens(rendered)
}

/** Estimate permanent tool-schema token overhead of one MCP server's tool definitions. */
export function estimateMcpServerTokens(tools = []) {
  if (!Array.isArray(tools) || tools.length === 0) return 0
  let total = 0
  for (const tool of tools) {
    if (!tool) continue
    if (typeof tool === 'string') {
      // Fallback when only tool names are known (typical MCP tool schema ~180 tokens).
      total += 180
      continue
    }
    const name = String(tool.name || '')
    const desc = String(tool.description || '')
    const schema = tool.inputSchema ?? tool.parameters ?? null
    const schemaText = schema ? JSON.stringify(schema) : ''
    total += Math.max(40, estimateTokens(`${name}\n${desc}\n${schemaText}`) + 24)
  }
  return total
}
