// Native DSH tools + dynamic system-prompt context for Workspace Graph v2.
//
// Gives agents inside linked sessions direct visibility into upstream canvas
// references and controlled cross-project delegation:
//   - `ws_list_sessions`: inspect sessions in the current/other workspaces
//   - `ws_read_session`: read brief (dashed edge) or full (solid edge) context
//   - `ws_delegate_session`: spawn/delegate a real session in current or target workspace
//   - `ws_sync_context`: push updated brief/full context along an existing canvas edge

import { compileBriefContext, compileFullContext } from './context-compiler.mjs'

const textOutput = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value) }],
}

export function registerWorkspaceGraphTools({ ctx, catalog, store, bridge, liveCfg, name = 'demiurge' }) {
  // Dynamic system prompt context listing upstream canvas edges for the active session.
  ctx.effect(() => {
    const sp = typeof ctx.get === 'function' ? ctx.get('systemPrompt') : ctx.systemPrompt
    if (!sp || typeof sp.context !== 'function') return undefined
    try {
      return sp.context({
        name: 'demiurge-workspace-graph',
        order: 42,
        text: ({ agent }) => {
          const sid = agent?.session?.id
          if (!sid) return ''
          const incoming = store.incomingEdgesForSession(sid)
          if (incoming.length === 0) return ''
          const lines = incoming.map(({ edge, fromNode }) => {
            const label = fromNode?.alias || fromNode?.title || edge.from
            const proj = fromNode?.sourceWorkspaceTitle ? ` [${fromNode.sourceWorkspaceTitle}]` : ''
            const modeLabel = edge.mode === 'full' ? '实线·可读全文' : '虚线·仅简介'
            return `- sessionId="${fromNode?.sessionId ?? edge.from}" · ${label}${proj} (${modeLabel})`
          })
          return [
            '[项目编排画布 · 上游关联会话]',
            '以下会话已通过画布连线与当前会话建立关联，如需拉取最新内容可调用 `ws_read_session`：',
            ...lines,
          ].join('\n')
        },
      })
    } catch {
      return undefined
    }
  }, `${name}: ws-graph system prompt context`)

  const registerTool = (def) => {
    ctx.effect(() => {
      const tools = typeof ctx.get === 'function' ? ctx.get('tools') : ctx.tools
      if (!tools || typeof tools.register !== 'function') return undefined
      try {
        return tools.register(def)
      } catch {
        return undefined
      }
    }, `${name}: tool ${def.name}`)
  }

  registerTool({
    name: 'ws_list_sessions',
    description: '列出当前或全部 DSH 项目中的真实会话（用于跨会话引用与跨项目委派）。',
    input: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: '可选：仅列出指定项目下的会话' },
      },
    },
    output: textOutput,
    async handler(args) {
      const projects = await catalog.listProjectsWithSessions({ includeArchived: false })
      const filtered = args?.workspaceId
        ? projects.filter((p) => p.workspaceId === args.workspaceId)
        : projects
      if (filtered.length === 0) return '未找到匹配的项目或会话。'
      return filtered.map((p) => {
        const items = p.sessions.slice(0, 20).map((s) =>
          `  - ${s.sessionId} | ${s.title} | ${s.provider}${s.model ? `/${s.model}` : ''} | ${s.status}`,
        )
        return `### 项目：${p.title} (${p.workspaceId}, ${p.sessionCount} 会话)\n${items.join('\n') || '  (暂无会话)'}`
      }).join('\n\n')
    },
  })

  registerTool({
    name: 'ws_read_session',
    description: '读取指定关联会话的上下文。虚线连接默认返回简介；若已切换为实线（full）或显式请求允许，可读取全部内容。',
    input: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: '要读取的源会话 ID' },
        mode: { type: 'string', enum: ['auto', 'brief', 'full'], description: '默认 auto（按画布连线虚/实线决定）' },
        turns: { type: 'array', items: { type: 'number' }, description: '可选：仅读取指定轮次号' },
      },
      required: ['sessionId'],
    },
    output: textOutput,
    async handler(args, exec) {
      const sourceSessionId = String(args?.sessionId ?? '').trim()
      if (!sourceSessionId) return '错误：必须提供 sessionId。'
      const callerSessionId = exec?.agent?.session?.id ?? exec?.sessionId ?? null
      const edgeMode = callerSessionId ? store.edgeModeBetween(sourceSessionId, callerSessionId) : null
      const requested = args?.mode ?? 'auto'
      const effectiveMode = requested === 'full'
        ? (edgeMode === 'full' || !callerSessionId ? 'full' : 'brief')
        : (requested === 'brief' ? 'brief' : (edgeMode === 'full' ? 'full' : 'brief'))

      const summary = await catalog.findSessionSummary(sourceSessionId)
      const { events } = await catalog.readSurfaceEvents(sourceSessionId)
      const cfg = liveCfg()
      const meta = {
        sessionId: sourceSessionId,
        title: summary?.title || sourceSessionId,
        workspaceTitle: summary?.workspaceTitle || '',
      }
      const compiled = effectiveMode === 'full'
        ? compileFullContext({ events, meta, sourceTurns: args?.turns ?? null, byteCap: Math.min(120_000, (cfg.handoffByteCap ?? 64_000) * 3) })
        : compileBriefContext({ events, meta, sourceTurns: args?.turns ?? null, byteCap: Math.min(12_000, cfg.handoffByteCap ?? 64_000) })

      if (requested === 'full' && effectiveMode === 'brief') {
        return `${compiled.text}\n\n[提示] 当前画布上该连线仍为虚线（简介模式），如需读取全部内容请在画布中点击虚线切换为实线（全文模式）。`
      }
      return compiled.text
    },
  })

  registerTool({
    name: 'ws_delegate_session',
    description: '在当前项目或指定其他项目中创建一个真实 DSH 会话并委派任务，同时自动在画布上建立连线。',
    input: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '新会话标题' },
        prompt: { type: 'string', description: '委派给新会话的具体任务指令' },
        targetWorkspaceId: { type: 'string', description: '可选：目标项目 ID（用于跨项目委派）' },
        provider: { type: 'string', description: '可选：dsh / codex-native / ACP agent ID' },
        model: { type: 'string', description: '可选：模型 ID' },
        mode: { type: 'string', enum: ['brief', 'full'], description: '给新会话传递当前会话上下文的方式，默认 brief（虚线）' },
        isolation: { type: 'string', enum: ['shared', 'worktree'], description: '可选：是否启用独立 Git worktree 隔离' },
      },
      required: ['prompt'],
    },
    output: textOutput,
    async handler(args, exec) {
      const callerSessionId = exec?.agent?.session?.id ?? exec?.sessionId ?? null
      const callerSummary = callerSessionId ? await catalog.findSessionSummary(callerSessionId) : null
      const workspaceId = callerSummary?.workspaceId || catalog.listWorkspaces()[0]?.workspaceId
      if (!workspaceId) return '错误：无法确定当前所属项目 workspaceId。'

      const result = await bridge.createOrchestratedSessions({
        workspaceId,
        targetWorkspaceId: args?.targetWorkspaceId || workspaceId,
        title: args?.title || String(args.prompt).slice(0, 28),
        prompt: String(args.prompt),
        provider: args?.provider || null,
        model: args?.model || null,
        isolation: args?.isolation === 'worktree' ? 'worktree' : 'shared',
        upstreamEdges: callerSessionId
          ? [{ from: `sess:${callerSessionId}`, mode: args?.mode === 'full' ? 'full' : 'brief' }]
          : [],
      })
      const first = result.sessions[0]
      if (!first) return '创建失败：未生成会话。'
      const warn = first.warning ? `\n提示：${first.warning}` : ''
      return `已创建并委派真实会话：${first.title} (sessionId=${first.sessionId}, 项目=${first.workspaceId}, 隔离=${first.isolation})${warn}`
    },
  })

  registerTool({
    name: 'ws_sync_context',
    description: '将某条已存在的画布连线的最新上游内容同步注入到目标会话（默认静默 inject）。',
    input: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string', description: '画布所在项目 ID' },
        fromSessionId: { type: 'string', description: '源会话 ID' },
        toSessionId: { type: 'string', description: '目标会话 ID' },
        wake: { type: 'boolean', description: '是否同时唤醒目标会话执行' },
      },
      required: ['workspaceId', 'fromSessionId', 'toSessionId'],
    },
    output: textOutput,
    async handler(args) {
      const res = await bridge.syncEdge(
        args.workspaceId,
        `sess:${args.fromSessionId}`,
        `sess:${args.toSessionId}`,
        { wake: Boolean(args.wake) },
      )
      return `已同步连线（模式=${res.mode}, ${res.bytes} 字节, 投递=${res.delivered}）。`
    },
  })
}
