// Native DSH tools + dynamic system-prompt context for Workspace Graph v3.
//
// Registers tools strictly through DSH's official `tools.register` contract:
//   `ctx.inject(['tools'], (scope) => scope.effect(() => tools.register({ name, description, parameters, output, execute })))`
//
// Available tools:
//   - `ws_list_sessions`: inspect sessions in the current/other workspaces
//   - `ws_list_available_models`: inspect registered agent providers, models, and routingPolicy
//   - `ws_read_session`: read brief (dashed edge) or full (solid edge) context
//   - `ws_delegate_session`: spawn/delegate a real session in current or target workspace
//   - `ws_dispatch_existing`: (manual mode) dispatch tasks to existing linked canvas nodes
//   - `ws_sync_context`: push updated brief/full context along an existing canvas edge
//   - `ws_propose_plan`: propose structured worker/reviewer plan (draft cards on canvas in semi_auto)
//   - `ws_submit_handoff`: explicit completion/review handoff signal for Fan-in & feedback loops
//   - `ws_finish_run`: conclude active closed-loop orchestration run

import { compileBriefContext, compileFullContext } from './context-compiler.mjs'
import { computeByteCap, ensureSessionNodeId, resolveService, sanitizePromptLine } from './utils.mjs'

const textOutput = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value) }],
}

const MODE_LABELS = {
  manual: '手动模式（用户自建节点与连线）',
  semi_auto: '审批建点模式（在画布生成待审批草稿卡片，由用户逐个修改/审批执行）',
  full_auto: '全自动模式（自动建真实会话、选强/小模型并闭环）',
}

const ROLE_CONSTITUTIONS = {
  decision: [
    '你当前在项目编排画布中的角色是【主决策节点 (decision)】。',
    '核心原则：必须把拆解后的子任务落实到画布上的独立真实会话节点（实现「强模型决策 → 小模型执行 → 强模型审查」），**严禁调用宿主内置黑盒子智能体（subagent）私自执行子任务**。',
    '1. 收到任务后，先按当前编排模式行动（必要时先调用 `ws_list_available_models` 查看已注册智能体、可用模型及角色成本分层策略）：',
    '   - 若为【审批建点】或【全自动】模式：调用 `ws_propose_plan` 提交结构化规划（包含分工明确的执行节点列表，建议为常规执行节点选用高性价比小模型、为审查节点选用强模型）。',
    '   - 若为【手动】模式：不要私自创建节点，调用 `ws_dispatch_existing` 将子任务派发给画布上用户已经手动连线的下游真实会话节点；若尚无下游节点，请明确告知用户在画布上先手动创建执行节点并连线。',
    '2. 收到审查节点的回流报告后：若满足目标请总结交付并调用 `ws_finish_run` 结案；若有需修复问题请再次调用 `ws_propose_plan`（对需返工的执行节点填 `reuseNodeId` 复用其原会话继续修复）。',
  ].join('\n'),
  architect: [
    '你当前在项目编排画布中的角色是【架构节点 (architect)】。',
    '专注于方案设计、接口边界与技术决策；需要拆分执行时可调用 `ws_propose_plan`，完成阶段产出后调用 `ws_submit_handoff`。',
  ].join('\n'),
  implementer: [
    '你当前在项目编排画布中的角色是【执行节点 (implementer)】。',
    '1. 严格聚焦分配给你的单一子任务，不要越权改动其他并行节点负责的模块。',
    '2. 任务完成（哪怕本轮被标记为「待命 / 无需改动 / 跳过」）后，**务必**调用工具 `ws_submit_handoff` 提交结构化结果（`status: "done"`、摘要与涉及文件清单），否则下游审查节点的汇聚栅栏会一直等待；若遇到无法自行拍板的阻塞问题，提交 `status: "blocked"` 并说明原因。',
  ].join('\n'),
  researcher: [
    '你当前在项目编排画布中的角色是【调研节点 (researcher)】。',
    '专注于资料调研、源码核查与证据收集；完成后（含待命/无发现情况）务必调用 `ws_submit_handoff` 提交结构化结论与引用路径。',
  ].join('\n'),
  tester: [
    '你当前在项目编排画布中的角色是【测试节点 (tester)】。',
    '专注于编写与运行测试、验证回归与边界条件；完成后（含待命/跳过情况）务必调用 `ws_submit_handoff` 提交测试结果与失败复现信息。',
  ].join('\n'),
  reviewer: [
    '你当前在项目编排画布中的角色是【审查节点 (reviewer)】。',
    '1. 以独立、严格的审查者视角核对全部上游执行节点的产出（可调用 `ws_read_session` 读取全文并验证代码/测试）。',
    '2. 审查完成后务必调用 `ws_submit_handoff`，明确给出 `verdict`（`"approve"` 或 `"request_changes"`）及指向具体节点的 `issues` 清单；不要直接替执行节点大改代码，交由主决策节点安排返工。',
  ].join('\n'),
}

function callerSessionIdOf(exec) {
  return exec?.agent?.session?.id ?? exec?.agent?.id ?? exec?.sessionId ?? null
}

function formatPolicyLine(policy) {
  if (!policy || typeof policy !== 'object') return ''
  const fmt = (entry) => {
    if (!entry) return '默认'
    const prov = entry.provider || 'dsh'
    return entry.model ? `${prov}/${entry.model}` : `${prov}（默认模型）`
  }
  return `默认路由分层：决策=${fmt(policy.decision)} · 执行=${fmt(policy.worker)} · 审查=${fmt(policy.reviewer)} · 自动建点上限=${policy.maxAutoNodes ?? 5}`
}

export function registerWorkspaceGraphTools({
  ctx,
  catalog,
  store,
  bridge,
  orchestrator = null,
  liveCfg,
  listAvailableModels = null,
  onLedger = () => {},
  name = 'demiurge',
}) {
  const withInject = (serviceName, fn) => {
    if (typeof ctx.inject === 'function') {
      ctx.inject([serviceName], (scope) => fn(scope, resolveService(scope, serviceName)))
    } else {
      fn(ctx, resolveService(ctx, serviceName))
    }
  }

  // Dynamic system prompt context: Role Constitution + Mode + Active Run + Upstream/Downstream Links.
  withInject('systemPrompt', (scope, sp) => {
    if (!sp || typeof sp.context !== 'function') return
    scope.effect(() => {
      try {
        return sp.context({
          name: 'demiurge-workspace-graph',
          order: 42,
          text: ({ agent }) => {
            const sid = agent?.session?.id ?? agent?.id
            if (!sid) return ''
            const blocks = []
            const ctxInfo = store.findSessionNodeContext(sid)
            const role = ctxInfo?.node?.role
            if (role && ROLE_CONSTITUTIONS[role]) {
              const graph = store.getOrCreate(ctxInfo.workspaceId)
              const run = ctxInfo.activeRun
              const mode = run?.automationMode || graph?.automationMode || 'semi_auto'
              const modeLine = `\n当前编排模式：${MODE_LABELS[mode] || mode}`
              const policyLine = role === 'decision' ? `\n${formatPolicyLine(graph?.routingPolicy)}` : ''
              const runLine = run && !['completed', 'stopped'].includes(run.status)
                ? `\n当前编排进度：第 ${run.round}/${run.maxRounds} 轮 · 状态=${run.status} · 目标=${sanitizePromptLine(run.goal, 240)}`
                : ''
              blocks.push(`[项目编排画布 · 节点职责]\n${ROLE_CONSTITUTIONS[role]}${modeLine}${policyLine}${runLine}`)
            }
            const incoming = store.incomingEdgesForSession(sid)
            if (incoming.length > 0) {
              const lines = incoming.map(({ edge, fromNode }) => {
                const label = sanitizePromptLine(fromNode?.alias || fromNode?.title || edge.from, 80)
                const proj = fromNode?.sourceWorkspaceTitle ? ` [${sanitizePromptLine(fromNode.sourceWorkspaceTitle, 40)}]` : ''
                const kindTag = edge.kind === 'feedback' ? '回流边' : (edge.mode === 'full' ? '实线·可读全文' : '虚线·仅简介')
                return `- nodeId="${edge.from}" sessionId="${fromNode?.sessionId ?? edge.from}" · ${label}${proj} (${kindTag})`
              })
              blocks.push([
                '[项目编排画布 · 上游关联会话]',
                '以下会话已通过画布连线与当前会话建立关联，如需拉取最新内容可调用 `ws_read_session`：',
                ...lines,
              ].join('\n'))
            }
            if (role === 'decision' || role === 'architect') {
              const outgoing = typeof store.outgoingEdgesForSession === 'function'
                ? store.outgoingEdgesForSession(sid)
                : []
              if (outgoing.length > 0) {
                const outLines = outgoing.map(({ edge, toNode }) => {
                  const label = sanitizePromptLine(toNode?.alias || toNode?.title || edge.to, 80)
                  const kindLabel = toNode?.kind === 'planned-node' ? '待审批草稿' : '真实会话'
                  const routeLabel = toNode?.route?.providerId
                    ? `${toNode.route.providerId}${toNode.route.model ? `/${toNode.route.model}` : ''}`
                    : 'dsh'
                  return `- nodeId="${edge.to}" (${kindLabel}) · ${label} · 角色=${toNode?.role || 'general'} · 路由=${routeLabel}`
                })
                blocks.push([
                  '[项目编排画布 · 下游已连线节点]',
                  '手动模式下请通过 `ws_dispatch_existing` 向下列真实节点派发任务：',
                  ...outLines,
                ].join('\n'))
              }
            }
            return blocks.join('\n\n')
          },
        })
      } catch (error) {
        onLedger({ kind: 'ws-system-prompt-failed', error: String(error?.message ?? error).slice(0, 300) })
        return undefined
      }
    }, `${name}: ws-graph system prompt context`)
  })

  const buildTools = (registerTool) => {
    registerTool({
      name: 'ws_list_sessions',
      description: '列出当前或全部 DSH 项目中的真实会话（用于跨会话引用与跨项目委派）。',
      parameters: {
        type: 'object',
        properties: {
          workspaceId: { type: 'string', description: '可选：仅列出指定项目下的会话' },
        },
      },
      output: textOutput,
      async execute(args) {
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
      name: 'ws_list_available_models',
      description: '查询当前插件已注册的全部智能体提供方（DSH 宿主本体、Codex Native、ACP 智能体）及可用模型列表，以及当前画布的角色默认路由分层策略（routingPolicy）。主决策节点规划时请先调用此工具合理选择强/小模型。',
      parameters: {
        type: 'object',
        properties: {},
      },
      output: textOutput,
      async execute(_args, exec) {
        const callerSid = callerSessionIdOf(exec)
        const ctxInfo = callerSid ? store.findSessionNodeContext(callerSid) : null
        const graph = ctxInfo ? store.getOrCreate(ctxInfo.workspaceId) : null
        const lines = []
        if (graph?.routingPolicy) {
          lines.push(formatPolicyLine(graph.routingPolicy))
          lines.push(`当前编排模式：${MODE_LABELS[graph.automationMode] || graph.automationMode}`)
          lines.push('')
        }
        if (typeof listAvailableModels === 'function') {
          try {
            const payload = await listAvailableModels()
            const nativeGroups = Array.isArray(payload?.nativeGroups) ? payload.nativeGroups : []
            const extAgents = Array.isArray(payload?.agents) ? payload.agents : []
            if (nativeGroups.length > 0) {
              lines.push('### DSH 宿主本体模型（传 provider="提供商ID" 与 model="模型ID"）')
              for (const g of nativeGroups) {
                const ms = (g.models ?? []).slice(0, 30).map((m) => `  - provider="${g.id}" model="${m.id}" (${m.name || m.id})`)
                lines.push(`- 分组 ${g.name || g.id} (${g.id}):\n${ms.join('\n')}`)
              }
              lines.push('')
            }
            if (extAgents.length > 0) {
              lines.push('### 外部/插件智能体（Codex / ACP）')
              for (const a of extAgents) {
                const statusTag = a.routable === false ? ' [未就绪]' : ''
                const ms = (a.models ?? []).slice(0, 20).map((m) => `  - provider="${a.provider}" model="${m.id}" (${m.name || m.id})`)
                lines.push(`- ${a.label || a.provider} (${a.provider})${statusTag}:\n${ms.length > 0 ? ms.join('\n') : '  - (未缓存模型列表，可留空 model 使用默认)'}`)
              }
            }
            if (nativeGroups.length === 0 && extAgents.length === 0) {
              lines.push('暂无可列举的细分模型列表，可在规划中传 provider="dsh"（留空 model 跟随默认）。')
            }
          } catch (error) {
            lines.push(`读取模型目录失败：${String(error?.message ?? error)}`)
          }
        } else {
          lines.push('当前宿主未注入模型目录查询器，可在规划中传 provider="dsh"（留空 model 使用默认）。')
        }
        return lines.join('\n')
      },
    })

    registerTool({
      name: 'ws_read_session',
      description: '读取指定关联会话的上下文。虚线连接默认返回简介；若已切换为实线（full）或显式请求允许，可读取全部内容。',
      parameters: {
        type: 'object',
        properties: {
          sessionId: { type: 'string', description: '要读取的源会话 ID' },
          mode: { type: 'string', enum: ['auto', 'brief', 'full'], description: '默认 auto（按画布连线虚/实线决定）' },
          turns: { type: 'array', items: { type: 'number' }, description: '可选：仅读取指定轮次号' },
        },
        required: ['sessionId'],
      },
      output: textOutput,
      async execute(args, exec) {
        const sourceSessionId = String(args?.sessionId ?? '').trim()
        if (!sourceSessionId) return '错误：必须提供 sessionId。'
        const callerSessionId = callerSessionIdOf(exec)
        const isSelfRead = Boolean(callerSessionId && callerSessionId === sourceSessionId)
        const edgeMode = callerSessionId ? store.edgeModeBetween(sourceSessionId, callerSessionId) : null
        if (!isSelfRead && callerSessionId && edgeMode === null) {
          return `拒绝读取：当前会话与 "${sourceSessionId}" 之间尚未建立画布连线。请先在编排画布上连线后再读取。`
        }
        const requested = args?.mode ?? 'auto'
        const effectiveMode = isSelfRead
          ? (requested === 'brief' ? 'brief' : 'full')
          : (requested === 'full'
            ? (edgeMode === 'full' ? 'full' : 'brief')
            : (requested === 'brief' ? 'brief' : (edgeMode === 'full' ? 'full' : 'brief')))

        const summary = await catalog.findSessionSummary(sourceSessionId)
        const { events } = await catalog.readSurfaceEvents(sourceSessionId)
        const cfg = liveCfg()
        const meta = {
          sessionId: sourceSessionId,
          title: summary?.title || sourceSessionId,
          workspaceTitle: summary?.workspaceTitle || '',
        }
        const baseCap = Number(cfg.handoffByteCap) || 64_000
        const compiled = effectiveMode === 'full'
          ? compileFullContext({ events, meta, sourceTurns: args?.turns ?? null, byteCap: computeByteCap(baseCap * 3, 120_000) })
          : compileBriefContext({ events, meta, sourceTurns: null, byteCap: Math.min(12_000, computeByteCap(baseCap, 12_000)) })

        if (requested === 'full' && effectiveMode === 'brief') {
          return `${compiled.text}\n\n[提示] 当前画布上该连线仍为虚线（简介模式），如需读取全部内容请在画布中点击虚线切换为实线（全文模式）。`
        }
        return compiled.text
      },
    })

    registerTool({
      name: 'ws_delegate_session',
      description: '在当前项目或指定其他项目中创建一个真实 DSH 会话并委派任务，同时自动在画布上建立连线。',
      parameters: {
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
      async execute(args, exec) {
        const callerSessionId = callerSessionIdOf(exec)
        const callerSummary = callerSessionId ? await catalog.findSessionSummary(callerSessionId) : null
        const workspaceId = callerSummary?.workspaceId || catalog.listWorkspaces()[0]?.workspaceId
        if (!workspaceId) return '错误：无法确定当前所属项目 workspaceId。'

        if (callerSessionId) {
          const callerNodeId = ensureSessionNodeId(callerSessionId)
          const graph = store.getOrCreate(workspaceId)
          if (!graph.nodes[callerNodeId]) {
            store.addExternalSession(workspaceId, {
              sourceWorkspaceId: callerSummary?.workspaceId || workspaceId,
              sourceWorkspaceTitle: callerSummary?.workspaceTitle || workspaceId,
              sessionId: callerSessionId,
              title: callerSummary?.title || callerSessionId.slice(0, 12),
              provider: callerSummary?.provider || 'dsh',
              model: callerSummary?.model || null,
            })
          }
        }

        const result = await bridge.createOrchestratedSessions({
          workspaceId,
          targetWorkspaceId: args?.targetWorkspaceId || workspaceId,
          title: args?.title || String(args.prompt).slice(0, 28),
          prompt: String(args.prompt),
          provider: args?.provider || null,
          model: args?.model || null,
          isolation: args?.isolation === 'worktree' ? 'worktree' : 'shared',
          upstreamEdges: callerSessionId
            ? [{ from: ensureSessionNodeId(callerSessionId), mode: args?.mode === 'full' ? 'full' : 'brief' }]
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
      parameters: {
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
      async execute(args, exec) {
        const callerSid = callerSessionIdOf(exec)
        const fromId = ensureSessionNodeId(args.fromSessionId)
        const toId = ensureSessionNodeId(args.toSessionId)
        let wake = Boolean(args.wake)
        if (wake && callerSid) {
          const callerCtx = store.findSessionNodeContext(callerSid)
          const isDecision = callerCtx?.node?.role === 'decision' || callerCtx?.node?.role === 'architect'
          const isFromSelf = ensureSessionNodeId(callerSid) === fromId
          if (!isDecision && !isFromSelf) wake = false
        }
        const res = await bridge.syncEdge(
          args.workspaceId,
          fromId,
          toId,
          { wake },
        )
        return `已同步连线（模式=${res.mode}, ${res.bytes} 字节, 投递=${res.delivered}）。`
      },
    })

    if (orchestrator) {
      registerTool({
        name: 'ws_dispatch_existing',
        description: '【手动模式专用】向画布上用户已经手动建好并连线的下游真实会话节点派发子任务指令，绝不新建额外节点。',
        parameters: {
          type: 'object',
          properties: {
            targets: {
              type: 'array',
              description: '要派发的已存在下游节点列表',
              items: {
                type: 'object',
                properties: {
                  nodeId: { type: 'string', description: '目标节点 ID（如 sess:...）' },
                  prompt: { type: 'string', description: '派发给该节点的子任务指令' },
                },
                required: ['nodeId', 'prompt'],
              },
            },
          },
          required: ['targets'],
        },
        output: textOutput,
        async execute(args, exec) {
          const callerSid = callerSessionIdOf(exec)
          const ctxInfo = callerSid ? store.findSessionNodeContext(callerSid) : null
          if (!ctxInfo) return '错误：当前会话未挂载在任何编排画布上。'
          const callerNode = ctxInfo.node
          if (callerNode && !['decision', 'architect', 'general'].includes(callerNode.role || 'general')) {
            return `拒绝派发：当前节点角色为 "${callerNode.role}"，仅主决策/架构节点可派发任务。`
          }
          const res = await orchestrator.dispatchExisting(ctxInfo.workspaceId, {
            leadNodeId: callerNode.id,
            targets: Array.isArray(args?.targets) ? args.targets : [],
          })
          return `已向 ${res.dispatched.length} 个既有真实节点派发任务：${res.dispatched.map((d) => `${d.title} (${d.nodeId})`).join('、')}。`
        },
      })

      registerTool({
        name: 'ws_propose_plan',
        description: '【主决策节点专用】提交结构化多节点执行与审查规划。在【审批建点】模式下会直接在画布生成「待审批草稿卡片」与预览连线，由用户逐个修改配置并审批启动；在【全自动】模式下自动建真实会话并启动并行执行。返工时可在 worker 中传 reuseNodeId 复用原节点。',
        parameters: {
          type: 'object',
          properties: {
            rationale: { type: 'string', description: '任务拆解与模型分层分配思路说明' },
            workers: {
              type: 'array',
              description: '要创建或复用的执行节点列表（1-8个）',
              items: {
                type: 'object',
                properties: {
                  tempId: { type: 'string' },
                  reuseNodeId: { type: 'string', description: '可选：局部返工时填已有节点 ID（如 sess:...）复用该会话' },
                  title: { type: 'string' },
                  role: { type: 'string', enum: ['implementer', 'researcher', 'tester'] },
                  targetWorkspaceId: { type: 'string' },
                  provider: { type: 'string', description: '智能体提供方（如 dsh、codex-native、ACP id 或宿主提供商 id）；可留空使用路由分层默认' },
                  model: { type: 'string', description: '模型 ID；可留空使用路由分层默认' },
                  isolation: { type: 'string', enum: ['shared', 'worktree'] },
                  prompt: { type: 'string' },
                  contextMode: { type: 'string', enum: ['brief', 'full'] },
                },
                required: ['title', 'prompt'],
              },
            },
            reviewer: {
              type: 'object',
              description: '可选：汇总审查节点配置（所有执行节点完成后自动汇聚唤醒它，审完自动回流主决策节点）',
              properties: {
                reuseNodeId: { type: 'string' },
                title: { type: 'string' },
                provider: { type: 'string' },
                model: { type: 'string' },
                criteria: { type: 'string', description: '审查验收标准' },
                contextMode: { type: 'string', enum: ['brief', 'full'] },
              },
            },
          },
          required: ['workers'],
        },
        output: textOutput,
        async execute(args, exec) {
          const callerSid = callerSessionIdOf(exec)
          const ctxInfo = callerSid ? store.findSessionNodeContext(callerSid) : null
          const callerSummary = !ctxInfo && callerSid ? await catalog.findSessionSummary(callerSid) : null
          const workspaceId = ctxInfo?.workspaceId || callerSummary?.workspaceId || catalog.listWorkspaces()[0]?.workspaceId
          if (!workspaceId || !callerSid) return '错误：无法确定当前会话所属项目。'

          const callerNodeId = ensureSessionNodeId(callerSid)
          const graph = store.getOrCreate(workspaceId)
          if (!graph.nodes[callerNodeId]) {
            store.addExternalSession(workspaceId, {
              sourceWorkspaceId: callerSummary?.workspaceId || workspaceId,
              sourceWorkspaceTitle: callerSummary?.workspaceTitle || workspaceId,
              sessionId: callerSid,
              title: callerSummary?.title || callerSid.slice(0, 12),
              provider: callerSummary?.provider || 'dsh',
              model: callerSummary?.model || null,
            })
          }
          const callerNode = graph.nodes[callerNodeId]
          const activeRun = store.getActiveRun(workspaceId)
          if (activeRun && !['completed', 'stopped'].includes(activeRun.status) && activeRun.leadNodeId !== callerNodeId) {
            return `拒绝规划：当前活跃编排由主决策节点 (${activeRun.leadNodeId}) 负责，子执行/审查节点请使用 ws_submit_handoff 提交结果。`
          }
          if (callerNode && !['decision', 'architect', 'general'].includes(callerNode.role || 'general')) {
            return `拒绝规划：当前节点角色为 "${callerNode.role}"，无权发起全局规划。`
          }

          const res = await orchestrator.proposePlan(workspaceId, {
            proposedByNodeId: callerNodeId,
            rationale: args?.rationale || '',
            workers: args?.workers || [],
            reviewer: args?.reviewer ?? null,
          })
          if (res.autoApplied) {
            return `规划 ${res.proposal.id} 已在全自动模式下立即生效：已启动 ${res.created.length} 个真实执行会话节点，完成后将自动汇总流转。`
          }
          return `规划草案 ${res.proposal.id} 已在编排画布上生成 ${res.plannedNodeIds?.length ?? res.proposal.workers.length} 张「待审批草稿卡片」（含 ${res.proposal.workers.length} 个执行节点${res.proposal.reviewer ? ' + 1 个审查节点' : ''}）。${res.reason}。请等待用户在画布上逐个审批启动。`
        },
      })

      registerTool({
        name: 'ws_submit_handoff',
        description: '【执行/审查节点专用】显式提交本阶段结构化交接结果，触发下游 Fan-in 汇聚栅栏或将审查裁决回流给主决策节点。',
        parameters: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['done', 'blocked', 'needs_revision'], description: '默认 done' },
            verdict: { type: 'string', enum: ['approve', 'request_changes'], description: '审查节点专用裁决' },
            summary: { type: 'string', description: '本阶段产出或审查结论摘要' },
            artifacts: { type: 'array', items: { type: 'string' }, description: '可选：修改的文件路径或关键产物清单' },
            issues: {
              type: 'array',
              description: '可选：审查发现的问题列表',
              items: {
                type: 'object',
                properties: {
                  targetNodeId: { type: 'string' },
                  severity: { type: 'string', enum: ['blocker', 'warn'] },
                  detail: { type: 'string' },
                },
              },
            },
          },
          required: ['summary'],
        },
        output: textOutput,
        async execute(args, exec) {
          const callerSid = callerSessionIdOf(exec)
          const ctxInfo = callerSid ? store.findSessionNodeContext(callerSid) : null
          if (!ctxInfo) return '错误：当前会话未挂载在任何编排画布上。'
          const res = await orchestrator.submitHandoff(ctxInfo.workspaceId, {
            nodeId: ctxInfo.node.id,
            status: args?.status || 'done',
            verdict: args?.verdict || null,
            summary: String(args?.summary || ''),
            artifacts: Array.isArray(args?.artifacts) ? args.artifacts : [],
            issues: Array.isArray(args?.issues) ? args.issues : [],
          })
          const summaryLines = res.triggered.map((t) => `${t.targetNodeId}: ${t.status}${t.total ? ` (${t.done}/${t.total})` : ''}`)
          return `已提交结构化交接（status=${res.handoff.status}${res.handoff.verdict ? `, verdict=${res.handoff.verdict}` : ''}）。${summaryLines.length ? `下游流转：${summaryLines.join('；')}` : '当前无自动唤醒下游。'}`
        },
      })

      registerTool({
        name: 'ws_finish_run',
        description: '【主决策节点专用】当所有子任务与审查均满足最终目标后，标记当前闭环编排任务收敛结案。',
        parameters: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: '最终交付总结' },
          },
          required: ['summary'],
        },
        output: textOutput,
        async execute(args, exec) {
          const callerSid = callerSessionIdOf(exec)
          const ctxInfo = callerSid ? store.findSessionNodeContext(callerSid) : null
          if (!ctxInfo) return '当前会话没有关联的编排任务。'
          const activeRun = store.getActiveRun(ctxInfo.workspaceId)
          if (activeRun && activeRun.leadNodeId && activeRun.leadNodeId !== ctxInfo.node.id && ctxInfo.node.role !== 'decision') {
            return `拒绝结案：仅主决策节点 (${activeRun.leadNodeId}) 可调用 ws_finish_run 结束本次闭环。`
          }
          const run = orchestrator.finishRun(ctxInfo.workspaceId, {
            summary: String(args?.summary || ''),
            leadNodeId: ctxInfo.node.id,
          })
          return run ? `闭环编排 ${run.id}（共 ${run.round} 轮）已正式结案。` : '当前没有活跃的闭环编排任务。'
        },
      })
    }
  }

  withInject('tools', (scope, tools) => {
    if (!tools || typeof tools.register !== 'function') return
    buildTools((def) => {
      scope.effect(() => {
        try {
          return tools.register(def)
        } catch (error) {
          onLedger({ kind: 'ws-tool-register-failed', tool: def.name, error: String(error?.message ?? error).slice(0, 300) })
          return undefined
        }
      }, `${name}: tool ${def.name}`)
    })
  })
}
