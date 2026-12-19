// Unified multi-backend continuable node runner for visual delegation graphs.
//
// Reuses:
//   - DSH host `subagents` (`spawn`/`fork`, continuable) for native DSH nodes
//   - `CodexNativeAdapter` (persistent threadId + idle process disposal) for `codex-native`
//   - `AcpAdapter` (resident ACP session + liveSteer + idle shutdown) for all configured ACP agents
//   - `lib/codex/handoff.mjs` (`handoffBudget` + `buildInjection`) for budgeted context edges

import { buildInjection, handoffBudget } from '../codex/handoff.mjs'
import { activeVersionOf } from './state.mjs'

const FULL_DEP_MAX_BYTES = 48_000
const STOP_CONFIRM_TIMEOUT_MS = 20_000

const clipBytes = (text, maxBytes) => {
  const raw = String(text ?? '')
  if (Buffer.byteLength(raw, 'utf8') <= maxBytes) return raw
  // Approximate slice and trim cleanly.
  let end = Math.min(raw.length, maxBytes)
  while (end > 0 && Buffer.byteLength(raw.slice(0, end), 'utf8') > maxBytes) {
    end = Math.floor(end * 0.9)
  }
  return `${raw.slice(0, end)}\n\n[truncated to ${maxBytes} bytes]`
}

/** Synthesize a deterministic child sessionId for one external node version. */
export function externalNodeSessionId(rootSessionId, nodeId, version) {
  return `dg-node:${rootSessionId}:${nodeId}:v${version}`
}

/** Extract rootSessionId from a synthetic external node sessionId, or null. */
export function rootSessionIdOf(syntheticId) {
  if (typeof syntheticId !== 'string' || !syntheticId.startsWith('dg-node:')) return null
  const rest = syntheticId.slice('dg-node:'.length)
  const match = /^(.+):(N\d+):v\d+$/.exec(rest)
  return match ? match[1] : null
}

/**
 * Determine whether the last line of an assistant reply looks like a direct
 * question awaiting user input so the inbox badge can surface it.
 */
export function looksLikeUserQuestion(text) {
  const lines = String(text ?? '').trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length === 0) return false
  const tail = lines[lines.length - 1]
  if (tail.length < 4 || tail.length > 260) return false
  return /[?？]$/.test(tail)
}

/**
 * Assemble the initial prompt for a task node from its own instructions plus
 * its ordered dependency edges (`brief` = dashed budgeted summary; `full` =
 * solid full output). Node canvas position never affects prompt assembly.
 */
export function buildNodePrompt({ graph, node, store, parentAgent = null, cfg = {} }) {
  const sections = []
  const orderedDeps = [...(node.deps ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))

  // If the node has no explicit N0 dep but `inheritContext` is set on a non-DSH
  // engine, include a budgeted brief from the parent conversation automatically.
  const hasRootDep = orderedDeps.some((dep) => dep.from === 'N0')
  const rootDepMode = orderedDeps.find((dep) => dep.from === 'N0')?.mode ?? (node.route?.inheritContext ? 'brief' : null)

  if (rootDepMode && parentAgent?.session?.records) {
    const history = Array.isArray(parentAgent.session.records) ? parentAgent.session.records : []
    if (history.length > 0) {
      const budget = handoffBudget({
        contextWindow: cfg.contextWindow ?? 258_400,
        handoffTokenCap: rootDepMode === 'full' ? Math.min(48_000, (cfg.handoffTokenCap ?? 16_000) * 3) : (cfg.handoffTokenCap ?? 16_000),
        handoffByteCap: rootDepMode === 'full' ? Math.min(192_000, (cfg.handoffByteCap ?? 64_000) * 3) : (cfg.handoffByteCap ?? 64_000),
      })
      const injection = buildInjection(history, budget)
      if (injection.text) {
        sections.push(`[主对话上下文 (${rootDepMode === 'full' ? '完整' : '预算摘要'})]\n${injection.text}`)
      }
    }
  } else if (hasRootDep && !parentAgent?.session?.records) {
    sections.push('[主对话上下文]（当前无可用主会话历史）')
  }

  for (const dep of orderedDeps) {
    if (dep.from === 'N0') continue
    const upstream = graph.nodes?.[dep.from]
    if (!upstream || upstream.archived) continue
    const ver = activeVersionOf(upstream)
    if (!ver) continue
    if (dep.mode === 'full') {
      const full = store.readVersionOutput(graph.sessionId, upstream.id, ver.v) || ver.summary || ''
      if (full) {
        sections.push(`[上游节点 ${upstream.id}「${upstream.title}」完整输出]\n${clipBytes(full, FULL_DEP_MAX_BYTES)}`)
      }
    } else if (ver.summary) {
      sections.push(`[上游节点 ${upstream.id}「${upstream.title}」摘要]\n${ver.summary}`)
    }
  }

  const taskBody = (node.prompt && node.prompt.trim()) || (node.brief && node.brief.trim()) || node.title
  sections.push(`[当前委派任务 ${node.id}「${node.title}」]\n${taskBody}`)
  return sections.join('\n\n')
}

function extractTextFromSubagentResult(result) {
  if (!result || typeof result !== 'object') return ''
  const msg = result.lastAssistantMessage ?? result.message ?? result.output
  if (typeof msg === 'string') return msg
  if (Array.isArray(msg?.content)) {
    return msg.content
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
  }
  if (typeof msg?.text === 'string') return msg.text
  if (typeof result.text === 'string') return result.text
  if (typeof result.diagnostic === 'string') return result.diagnostic
  return ''
}

export class NodeRunner {
  /**
   * @param {object} options
   * @param {() => object} options.liveCfg
   * @param {object} options.codexAdapter
   * @param {object} options.acpAdapter
   * @param {() => object|null} options.getSubagents
   * @param {(sessionId: string) => object|undefined} options.agentForSession
   * @param {(providerId: string) => Promise<string|null>} options.defaultModelFor
   * @param {(entry: object) => void} [options.onLedger]
   */
  constructor(options) {
    this.liveCfg = options.liveCfg
    this.codexAdapter = options.codexAdapter
    this.acpAdapter = options.acpAdapter
    this.getSubagents = options.getSubagents
    this.agentForSession = options.agentForSession
    this.defaultModelFor = options.defaultModelFor
    this.onLedger = options.onLedger ?? (() => {})
    /** Synthetic sessionId -> rootSessionId for cwd/permission inheritance. */
    this.syntheticRoots = new Map()
  }

  /** Resolve a synthetic external node sessionId back to its owning root sessionId. */
  resolveRootSession(sessionId) {
    return this.syntheticRoots.get(sessionId) ?? rootSessionIdOf(sessionId)
  }

  /**
   * Attempt to steer an already-running node mid-turn. Returns true if the
   * backend accepted the live steer without needing a separate turn.
   */
  async steerRunning({ engine, providerId, childSessionId, parentAgent, text }) {
    if (!childSessionId || !text) return false
    if (engine === 'acp' && this.acpAdapter?.steerLive) {
      try {
        const steered = await this.acpAdapter.steerLive(childSessionId, text, null)
        return Boolean(steered)
      } catch {
        return false
      }
    }
    if (engine === 'dsh') {
      const subagents = this.getSubagents?.()
      if (subagents?.sendMessage && parentAgent) {
        try {
          await subagents.sendMessage(parentAgent, childSessionId, [{ type: 'text', text }], { delivery: 'steer' })
          return true
        } catch {
          return false
        }
      }
    }
    return false
  }

  /**
   * Run one turn (initial or follow-up) on a blueprint node.
   *
   * Returns `{ childSessionId, promise, stop }` where `stop()` triggers an
   * authoritative cancellation and waits for host/child confirmation.
   */
  startTurn({ sessionId, node, version, text, isFollowUp = false, parentAgent = null, onDelta = () => {} }) {
    const route = node.route ?? { engine: 'dsh', providerId: 'dsh', model: null, reasoningEffort: null }
    const cfg = this.liveCfg()
    const engine = route.engine === 'codex-native' || route.providerId === cfg.providerId
      ? 'codex-native'
      : (route.engine === 'acp' || (route.providerId && route.providerId !== 'dsh' && route.providerId !== 'spawn' && route.providerId !== 'fork')
        ? 'acp'
        : 'dsh')

    if (engine === 'dsh') {
      return this.runDshTurn({ sessionId, node, version, route, text, isFollowUp, parentAgent })
    }
    return this.runExternalStreamTurn({ sessionId, node, version, engine, route, text, onDelta })
  }

  runDshTurn({ sessionId, node, version, route, text, isFollowUp, parentAgent }) {
    const subagents = this.getSubagents?.()
    const parent = parentAgent ?? this.agentForSession?.(sessionId)
    const controller = new AbortController()
    let activation = null
    let childSessionId = version.childSessionId ?? null
    let settled = false
    let settleDone = null
    const finished = new Promise((resolve) => { settleDone = resolve })

    const promise = (async () => {
      try {
        if (!subagents?.startActivation) {
          throw new Error('DSH subagents service is unavailable')
        }
        if (!parent) {
          throw new Error('cannot launch DSH subagent without a live parent session')
        }
        const provider = route.inheritContext && !isFollowUp ? 'fork' : 'spawn'
        const spec = {
          provider,
          label: `blueprint:${node.id}:${node.title}`.slice(0, 64),
          prompt: [{ type: 'text', text }],
          parent,
          signal: controller.signal,
          delivery: 'caller',
          ...(isFollowUp && childSessionId ? { childId: childSessionId } : {}),
        }
        activation = await subagents.startActivation(spec)
        childSessionId = activation.childId ?? childSessionId

        if (route.model && childSessionId && typeof subagents.selectModel === 'function') {
          try {
            await subagents.selectModel(
              childSessionId,
              {
                provider: route.providerId && route.providerId !== 'dsh' ? route.providerId : undefined,
                model: route.model,
                ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
              },
              { kind: 'user' },
              controller.signal,
            )
          } catch {
            // Model selection failure must not discard an already-started child.
          }
        }

        const result = await activation.result
        const stopReason = result?.stopReason ?? (controller.signal.aborted ? 'aborted' : 'completed')
        const output = extractTextFromSubagentResult(result)
        const error = stopReason === 'error'
          ? (result?.diagnostic ?? result?.error?.message ?? 'subagent failed')
          : null
        return { childSessionId, stopReason, output, error }
      } catch (error) {
        if (controller.signal.aborted) {
          return { childSessionId, stopReason: 'aborted', output: '', error: null }
        }
        return { childSessionId, stopReason: 'error', output: '', error: String(error?.message ?? error) }
      } finally {
        settled = true
        settleDone?.()
      }
    })()

    const stop = async () => {
      if (settled) return { confirmed: true }
      controller.abort()
      try {
        if (childSessionId && typeof subagents?.interrupt === 'function') {
          subagents.interrupt(childSessionId, { kind: 'user' })
        }
      } catch { /* best effort */ }
      try { await activation?.dispose?.() } catch { /* best effort */ }
      const confirmed = await Promise.race([
        finished.then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), STOP_CONFIRM_TIMEOUT_MS)),
      ])
      return { confirmed }
    }

    return {
      engine: 'dsh',
      get childSessionId() { return childSessionId },
      promise,
      stop,
    }
  }

  runExternalStreamTurn({ sessionId, node, version, engine, route, text, onDelta }) {
    const cfg = this.liveCfg()
    const providerId = engine === 'codex-native' ? cfg.providerId : route.providerId
    const childSessionId = version.childSessionId || externalNodeSessionId(sessionId, node.id, version.v)
    this.syntheticRoots.set(childSessionId, sessionId)

    const controller = new AbortController()
    let settled = false
    let settleDone = null
    const finished = new Promise((resolve) => { settleDone = resolve })

    const promise = (async () => {
      let output = ''
      let stopReason = 'completed'
      let error = null
      try {
        const adapter = engine === 'codex-native' ? this.codexAdapter : this.acpAdapter
        if (!adapter || typeof adapter.stream !== 'function') {
          throw new Error(`${engine} adapter is unavailable`)
        }
        const model = route.model || (await this.defaultModelFor?.(providerId)) || 'default'
        const messages = [{ role: 'user', content: [{ type: 'text', text }] }]
        const stream = adapter.stream({
          sessionId: childSessionId,
          provider: providerId,
          model,
          ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
          messages,
          signal: controller.signal,
        })
        for await (const event of stream) {
          if (!event || typeof event !== 'object') continue
          if (event.type === 'text-delta' && typeof event.text === 'string') {
            output += event.text
            const tail = output.length > 360 ? `…${output.slice(-360)}` : output
            onDelta({ textDelta: event.text, preview: tail })
          } else if (event.type === 'reasoning-delta' && typeof event.text === 'string') {
            const trimmed = event.text.trim()
            if (trimmed.startsWith('[codex tool]') || trimmed.startsWith('[acp tool]') || trimmed.startsWith('[')) {
              onDelta({ activity: trimmed.split(/\r?\n/)[0].slice(0, 120) })
            }
          } else if (event.type === 'finish') {
            const kind = event.reason?.kind
            if (kind === 'aborted') {
              stopReason = 'aborted'
            } else if (kind === 'error') {
              stopReason = 'error'
              error = event.reason?.failure?.message ?? 'external agent failed'
            } else if (kind === 'length' || kind === 'max-tokens') {
              stopReason = 'max-tokens'
            } else {
              stopReason = 'completed'
            }
          }
        }
      } catch (err) {
        if (controller.signal.aborted) {
          stopReason = 'aborted'
        } else {
          stopReason = 'error'
          error = String(err?.message ?? err)
        }
      } finally {
        settled = true
        settleDone?.()
      }
      return { childSessionId, stopReason, output, error }
    })()

    const stop = async () => {
      if (settled) return { confirmed: true }
      controller.abort()
      const confirmed = await Promise.race([
        finished.then(() => true),
        new Promise((resolve) => setTimeout(() => resolve(false), STOP_CONFIRM_TIMEOUT_MS)),
      ])
      return { confirmed }
    }

    return {
      engine,
      get childSessionId() { return childSessionId },
      promise,
      stop,
    }
  }
}
