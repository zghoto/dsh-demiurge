// Dynamic DSH host tool bridge for the Unified MCP Hub gateway.
// Registers/unregisters Hub tools shared to `dsh` in place via `tools.register`,
// requiring ZERO restarts and ZERO edits to `cordis.patch.yml`.

import { resolveService } from '../workspace-graph/utils.mjs'

const hubRichOutput = {
  schema: { type: 'string' },
  render: (_args, value) => {
    if (Array.isArray(value)) return value
    return [{ type: 'text', text: String(value ?? '') }]
  },
}

function formatMcpResult(result) {
  if (!result || typeof result !== 'object') return String(result ?? '')
  if (Array.isArray(result.content)) {
    const hasRich = result.content.some((b) => b && typeof b === 'object' && b.type === 'image' && b.data)
    if (hasRich) {
      return result.content.map((block) => {
        if (!block || typeof block !== 'object') return { type: 'text', text: String(block ?? '') }
        if (block.type === 'text') return { type: 'text', text: String(block.text ?? '') }
        if (block.type === 'image' && block.data) {
          return { type: 'image', data: block.data, mimeType: block.mimeType || 'image/png' }
        }
        if (block.type === 'resource') return { type: 'text', text: String(block.resource?.text ?? block.resource?.uri ?? JSON.stringify(block)) }
        return { type: 'text', text: JSON.stringify(block) }
      })
    }
    return result.content.map((block) => {
      if (!block || typeof block !== 'object') return String(block ?? '')
      if (block.type === 'text') return String(block.text ?? '')
      if (block.type === 'image') return `[image ${block.mimeType || ''}]`
      if (block.type === 'resource') return String(block.resource?.text ?? block.resource?.uri ?? JSON.stringify(block))
      return JSON.stringify(block)
    }).join('\n')
  }
  return JSON.stringify(result)
}

export class HubDshBridge {
  /**
   * @param {object} options
   * @param {object} options.ctx
   * @param {import('./hub-pool.mjs').McpHubPool} options.hubPool
   * @param {(entry: object) => void} [options.onLedger]
   */
  constructor({ ctx, hubPool, onLedger = () => {} }) {
    this.ctx = ctx
    this.hubPool = hubPool
    this.onLedger = onLedger
    this.toolsService = null
    /** @type {Map<string, () => void>} */
    this.registrations = new Map()
    this.registeredSignatures = new Map()
    this.syncing = false
    this.pendingResync = false
  }

  attach() {
    const bind = (scope, tools) => {
      if (!tools || typeof tools.register !== 'function') return
      this.toolsService = tools
      if (typeof scope?.effect === 'function') {
        scope.effect(() => {
          void this.sync({ connectMissing: false })
          return () => {
            this.disposeAll()
            if (this.toolsService === tools) this.toolsService = null
          }
        }, 'demiurge: mcp-hub dsh tool bridge')
      } else {
        void this.sync({ connectMissing: false })
      }
    }
    if (typeof this.ctx.inject === 'function') {
      this.ctx.inject(['tools'], (scope) => bind(scope, resolveService(scope, 'tools')))
    } else {
      bind(this.ctx, resolveService(this.ctx, 'tools'))
    }
  }

  async sync({ connectMissing = false } = {}) {
    if (!this.toolsService) return { registered: 0 }
    if (this.syncing) {
      this.pendingResync = true
      return { registered: this.registrations.size }
    }
    this.syncing = true
    try {
      const desired = await this.hubPool.listToolsForTarget('dsh', { connectMissing })
      const nextNames = new Set(desired.map((t) => t.name))

      // Dispose removed tools
      for (const [name, dispose] of this.registrations.entries()) {
        if (!nextNames.has(name)) {
          try { dispose?.() } catch { /* ignore */ }
          this.registrations.delete(name)
          this.registeredSignatures.delete(name)
        }
      }

      // Register new or updated tools
      for (const tool of desired) {
        const sig = JSON.stringify({ d: tool.description, s: tool.inputSchema })
        if (this.registrations.has(tool.name) && this.registeredSignatures.get(tool.name) === sig) {
          continue
        }
        const prev = this.registrations.get(tool.name)
        if (prev) {
          try { prev() } catch { /* ignore */ }
          this.registrations.delete(tool.name)
        }
        try {
          const dispose = this.toolsService.register({
            name: tool.name,
            description: tool.description || tool.name,
            parameters: tool.inputSchema || { type: 'object', properties: {} },
            output: hubRichOutput,
            execute: async (args, exec) => {
              const res = await this.hubPool.callToolForTarget('dsh', tool.name, args ?? {}, {
                signal: exec?.signal ?? null,
              })
              const formatted = formatMcpResult(res)
              if (res?.isError) {
                return typeof formatted === 'string' ? `错误：${formatted}` : [{ type: 'text', text: '错误：' }, ...formatted]
              }
              return formatted
            },
          })
          this.registrations.set(tool.name, typeof dispose === 'function' ? dispose : () => {})
          this.registeredSignatures.set(tool.name, sig)
        } catch (error) {
          this.onLedger({ kind: 'mcp-hub-dsh-register-failed', tool: tool.name, error: String(error?.message ?? error).slice(0, 200) })
        }
      }
      this.onLedger({ kind: 'mcp-hub-dsh-synced', registered: this.registrations.size })
      return { registered: this.registrations.size }
    } finally {
      this.syncing = false
      if (this.pendingResync) {
        this.pendingResync = false
        void this.sync({ connectMissing: false })
      }
    }
  }

  disposeAll() {
    for (const [, dispose] of this.registrations.entries()) {
      try { dispose?.() } catch { /* ignore */ }
    }
    this.registrations.clear()
    this.registeredSignatures.clear()
  }
}
