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
import { promoteToProjectMemory, readProjectAgentsRules, readProjectMemorySummary, readScopedProjectRules } from './memory.mjs'
import { resolvePlaybookTarget } from './playbook.mjs'
import { mergeRunRoutingPolicy } from './orchestrator.mjs'
import { mergeRoutingPolicies } from './store.mjs'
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

const TOOL_CALL_HINT = '工具调用提示：若当前会话运行在 DSH PTC 模式（仅直接暴露 `run_code`），请务必在 `run_code` 中写 `await tools.ws_*({...})` 调用，切勿直接调用顶层工具名；若运行在 Codex / ACP 且已自动挂载 `dsh_orchestration` MCP，请直接调用对应 MCP 工具（同步拿到返回值）；仅当两种方式都不可用时再使用 `.handoff.json` 文件或 ```ws-handoff / ws-plan``` 代码块兜底。'

const ROLE_CONSTITUTIONS = {
  decision: [
    '你当前在项目编排画布中的角色是【主决策节点 (decision)】。',
    '核心原则：必须把拆解后的子任务落实到画布上的独立真实会话节点（实现「强模型决策 → 小模型执行 → 强模型审查」），**严禁调用 Codex 内置 `spawn_agent` / `collaboration.spawn_agent` 或任何宿主内置黑盒子智能体（subagent）私自执行子任务**。即使用户只用口语说「找几个助手」「多加两个人手」「断开另外几个不删记录」，也必须一律映射到下方编排工具在画布上真实建点/扩容/重平衡！',
    '**职责边界硬约束（优先级高于 ponytail / 最短路径 / 避免过度设计等通用偏好）**：处于【审批建点】或【全自动】模式时，主决策节点**严禁亲自编写/修改业务代码或包揽调研/实现/测试全部工作**；除非用户在消息中明确要求「你直接自己写，不要拆节点」，否则**绝不得**以「任务简单」「文件紧密耦合」「避免过度编排（over-orchestration）」为由跳过 `ws_propose_plan`！',
    TOOL_CALL_HINT,
    '1. 收到任务后，先按当前编排模式行动（必要时先调用 `ws_list_available_models` 查看已注册智能体、可用模型及角色成本分层策略）：',
    '   - 若为【审批建点】或【全自动】模式：调用 `ws_propose_plan` 提交结构化规划（包含分工明确、含 `taskId`/`scopeFiles`/`verifyCommand`/`dependsOn` 的执行节点列表；默认由你直接统一验收，建议常规执行节点用高性价比小模型）。提交规划后请**直接结束当前回合等待用户审批或执行节点完成后系统自动唤醒你，不要使用 `setTimeout` 循环轮询**。',
    '   - **动态增减连接节点（扩容 / 缩容重平衡）**：',
    '     * 需要**增加**执行节点（如原先 3 个，中途需要 5 个）：调用 `ws_propose_plan({ mode: "append", workers: [...] })`；新节点自动排在已有节点下方不重叠并入同一闭环。',
    '     * 需要**减少活跃连接节点**（如从 5 个收敛到只需要连接 2 个）：调用 `ws_propose_plan({ mode: "rebalance", keepNodeIds: [...要保留连接的节点ID/taskId/标题], rationale: "..." })`（或传 `detachNodeIds` 指定暂离节点）。**重要：缩容绝不是删除或归档会话**，只会断开多余节点的活跃委派/回流连线并从本轮汇聚屏障摘除，所有会话卡片与历史记录完整保留在画布上随时可再连回！',
    '   - 若为【手动】模式：不要私自创建节点，调用 `ws_dispatch_existing` 将子任务派发给画布上用户已经手动连线的下游真实会话节点；若尚无下游节点，请明确告知用户在画布上先手动创建执行节点并连线。',
    '2. 收到审查节点的回流报告后：若满足目标请总结交付并调用 `ws_finish_run` 结案；若有需修复问题请再次调用 `ws_propose_plan`（对需返工的执行节点填 `reuseNodeId` 复用其原会话继续修复）。',
  ].join('\n'),
  architect: [
    '你当前在项目编排画布中的角色是【架构节点 (architect)】。',
    TOOL_CALL_HINT,
    '专注于方案设计、接口边界与技术决策；需要拆分执行时可调用 `ws_propose_plan`，完成阶段产出后调用 `ws_submit_handoff`。',
  ].join('\n'),
  implementer: [
    '你当前在项目编排画布中的角色是【执行节点 (implementer)】。',
    TOOL_CALL_HINT,
    '1. 严格聚焦分配给你的单一子任务，不要越权改动其他并行节点负责的模块。',
    '2. **首轮硬约束**：完成任务（哪怕本轮被标记为「待命 / 无需改动 / 跳过」）时，**必须在当前这一回合直接调用工具 `ws_submit_handoff`**（`status: "done"`、摘要与涉及文件清单），拿到工具返回后再输出一句极简确认；**切勿先只输出文本就结束回合**（否则系统还要再触发一次自动提醒重跑）。若遇到无法自行拍板的阻塞问题，提交 `status: "blocked"` 并说明原因。',
  ].join('\n'),
  researcher: [
    '你当前在项目编排画布中的角色是【调研节点 (researcher)】。',
    TOOL_CALL_HINT,
    '专注于资料调研、源码核查与证据收集；**必须在当前回合直接调用 `ws_submit_handoff`** 提交结构化结论与引用路径（含待命/无发现情况），切勿只回复文本就结束回合；拿到工具返回后再输出极简确认。',
  ].join('\n'),
  tester: [
    '你当前在项目编排画布中的角色是【测试节点 (tester)】。',
    TOOL_CALL_HINT,
    '专注于编写与运行测试、验证回归与边界条件；**必须在当前回合直接调用 `ws_submit_handoff`** 提交测试结果与失败复现信息（含待命/跳过情况），切勿只回复文本就结束回合；拿到工具返回后再输出极简确认。',
  ].join('\n'),
  reviewer: [
    '你当前在项目编排画布中的角色是【审查节点 (reviewer)】。',
    TOOL_CALL_HINT,
    '1. 以独立、严格的审查者视角核对全部上游执行节点的产出（可调用 `ws_read_session` 读取全文并验证代码/测试）。',
    '2. 审查完成后务必先调用 `ws_submit_handoff`，明确给出 `verdict`（`"approve"` 或 `"request_changes"`）及指向具体节点的 `issues` 清单；收到工具返回后再作简短最终说明，不要直接替执行节点大改代码，交由主决策节点安排返工。',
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
    const eff = entry.reasoningEffort ? `(${entry.reasoningEffort})` : ''
    return entry.model ? `${prov}/${entry.model}${eff}` : `${prov}（默认）${eff}`
  }
  const parts = [
    `决策=${fmt(policy.decision)}`,
    `架构=${fmt(policy.architect)}`,
    `实现=${fmt(policy.implementer || policy.worker)}`,
    `调研=${fmt(policy.researcher || policy.worker)}`,
    `测试=${fmt(policy.tester || policy.worker)}`,
    `审查=${fmt(policy.reviewer)}`,
    `通用=${fmt(policy.general)}`,
  ]
  return `生效路由分层：${parts.join(' · ')} · 自动建点上限=${policy.maxAutoNodes ?? 5}`
}

/**
 * Single Source of Truth for all `ws_*` orchestration tool definitions.
 * Shared identically by DSH native `tools.register` and the loopback MCP server
 * injected into Codex Native / ACP sessions.
 */
export function createWorkspaceGraphToolSpecs({
  catalog,
  store,
  bridge,
  orchestrator = null,
  liveCfg = () => ({}),
  listAvailableModels = null,
}) {
  const specs = []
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
        const callerRun = ctxInfo?.owningRun ?? ctxInfo?.leadRun ?? ctxInfo?.activeRun ?? null
        const callerOverrides = callerRun?.overrides ?? ctxInfo?.node?.runOverrides ?? null
        const lines = []
        const effPolicy = mergeRunRoutingPolicy(liveCfg()?.defaultRoutingPolicy, graph?.routingPolicy, callerOverrides)
        lines.push(formatPolicyLine(effPolicy))
        if (graph) {
          const mode = callerRun?.automationMode || callerOverrides?.automationMode || graph.automationMode
          lines.push(`当前编排模式：${MODE_LABELS[mode] || mode}`)
        }
        lines.push('')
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
        description: '【主决策节点专用】提交结构化多节点执行与审查规划，或动态调整闭环连接的节点数量。`mode: "replace"`（默认）整批规划；`mode: "append"` 动态增补新节点（保留既有节点并自动排布不重叠）；`mode: "rebalance"` 动态收敛/重平衡活跃连接节点（传 `keepNodeIds` 或 `detachNodeIds`，**不删除不归档任何会话**，仅断开多余节点的活跃连线并从汇聚屏障摘除）。**若仅需恢复被误删/损坏的个别节点，必须使用 `mode: "append"` 且只传缺失节点（填回原 `taskId`），系统会自动复用原组框并重连下游依赖，切勿用 `replace` 重建整组。**',
        parameters: {
          type: 'object',
          properties: {
            mode: { type: 'string', enum: ['replace', 'append', 'rebalance'], description: 'replace=整批规划；append=动态扩容新增节点；rebalance=调整当前闭环活跃连接节点集合（不删会话）' },
            keepNodeIds: { type: 'array', items: { type: 'string' }, description: '仅 mode="rebalance" 使用：需要保持连接并参与本轮汇聚的节点 ID / taskId / 标题列表' },
            detachNodeIds: { type: 'array', items: { type: 'string' }, description: '仅 mode="rebalance" 使用：要从本轮闭环暂离（断开活跃连线但保留会话）的节点列表' },
            rationale: { type: 'string', description: '任务拆解、动态扩容/缩容原因与模型分层分配思路说明' },
            workers: {
              type: 'array',
              description: '要创建或复用的执行节点列表（1-8个）',
              items: {
                type: 'object',
                properties: {
                  tempId: { type: 'string' },
                  taskId: { type: 'string', description: '可选：稳定任务编号（如 A1 / T1），用于 Markdown 手册命名与依赖引用' },
                  reuseNodeId: { type: 'string', description: '可选：局部返工时填已有节点 ID（如 sess:...）复用该会话' },
                  title: { type: 'string' },
                  role: { type: 'string', enum: ['implementer', 'researcher', 'tester', 'decision'], description: '执行节点角色；填 decision 表示该节点是「子决策」，会自动开启嵌套子闭环（可再拆自己的执行节点，结案后自动向上回流；最多嵌套 2 层，仅在子任务本身足够大且可独立拆分时使用）' },
                  targetWorkspaceId: { type: 'string' },
                  provider: { type: 'string', description: '智能体提供方（如 dsh、codex-native、ACP id 或宿主提供商 id）；可留空使用路由分层默认' },
                  model: { type: 'string', description: '模型 ID；可留空使用路由分层默认' },
                  isolation: { type: 'string', enum: ['shared', 'worktree'] },
                  prompt: { type: 'string' },
                  contextMode: { type: 'string', enum: ['brief', 'full'] },
                  dependsOn: { type: 'array', items: { type: 'string' }, description: '可选：依赖的上游 taskId / tempId 列表（自动连 DAG 边）' },
                  startMode: { type: 'string', enum: ['immediate', 'wait_deps'], description: 'immediate（默认并行启动，独立部分先行）或 wait_deps（等待上游完成后启动）' },
                  scopeFiles: { type: 'array', items: { type: 'string' }, description: '可选：允许修改的文件范围清单（写入 .md 执行手册）' },
                  steps: { type: 'array', items: { type: 'string' }, description: '可选：原子执行步骤' },
                  forbidden: { type: 'array', items: { type: 'string' }, description: '可选：明确禁止事项' },
                  verifyCommand: { type: 'string', description: '可选：验证命令' },
                  doneCriteria: { type: 'array', items: { type: 'string' }, description: '可选：验收条件清单' },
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
          const ownLeadRun = store.findRunForLead(workspaceId, callerNodeId)
          const owningRun = store.findOwningRunForNode(workspaceId, callerNodeId)
          if (!ownLeadRun && owningRun && callerNode?.role !== 'decision') {
            return `拒绝规划：当前活跃编排由主决策节点 (${owningRun.leadNodeId}) 负责，子执行/审查节点请使用 ws_submit_handoff 提交结果（若需要嵌套拆分，请由主决策把本节点角色设为 decision）。`
          }
          if (!ownLeadRun && !owningRun) {
            const focus = store.getActiveRun(workspaceId)
            if (focus && !['completed', 'stopped'].includes(focus.status) && focus.leadNodeId !== callerNodeId && callerNode?.role !== 'decision') {
              return `拒绝规划：当前活跃编排由主决策节点 (${focus.leadNodeId}) 负责，子执行/审查节点请使用 ws_submit_handoff 提交结果。`
            }
          }
          if (callerNode && !['decision', 'architect', 'general'].includes(callerNode.role || 'general')) {
            return `拒绝规划：当前节点角色为 "${callerNode.role}"，无权发起全局规划。`
          }

          const mode = ['replace', 'append', 'rebalance'].includes(args?.mode) ? args.mode : 'replace'
          const res = await orchestrator.proposePlan(workspaceId, {
            proposedByNodeId: callerNodeId,
            mode,
            keepNodeIds: Array.isArray(args?.keepNodeIds) ? args.keepNodeIds : null,
            detachNodeIds: Array.isArray(args?.detachNodeIds) ? args.detachNodeIds : [],
            rationale: args?.rationale || '',
            workers: args?.workers || [],
            reviewer: args?.reviewer ?? null,
          })
          if (res.mode === 'rebalance') {
            return `已动态重平衡活跃连接节点（未删除或归档任何会话）：当前保持连接 ${res.kept.length} 个（${res.kept.map((k) => k.title).join('、') || '无'}），已暂离并断开活跃连线 ${res.detached.length} 个（${res.detached.map((d) => d.title).join('、') || '无'}）。`
          }
          const verb = res.mode === 'append' ? '动态增补' : '规划'
          if (res.autoApplied) {
            return `${verb} ${res.proposal.id} 已在全自动模式下立即生效：已${res.mode === 'append' ? '追加并' : ''}启动 ${res.created.length} 个真实执行会话节点（当前本闭环共 ${res.run?.roundTracker?.expectedWorkerIds?.length ?? res.created.length} 个），完成后将自动汇总流转。`
          }
          return `${verb}草案 ${res.proposal.id} 已在编排画布上生成 ${res.plannedNodeIds?.length ?? res.proposal.workers.length} 张「待审批草稿卡片」（含 ${res.proposal.workers.length} 个执行节点${res.proposal.reviewer ? ' + 1 个审查节点' : ''}）。${res.reason}。请等待用户在画布上逐个审批启动。`
        },
      })

      registerTool({
        name: 'ws_submit_handoff',
        description: '【执行/审查节点专用】显式提交本阶段结构化交接结果，触发下游 Fan-in 汇聚栅栏或将审查裁决回流给主决策节点。',
        parameters: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: ['done', 'blocked', 'needs_revision', 'waiting_input'], description: '默认 done；独立部分完成待上游交付续跑传 waiting_input' },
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
          return `已提交结构化交接（status=${res.handoff.status}${res.handoff.verdict ? `, verdict=${res.handoff.verdict}` : ''}）。${summaryLines.length ? `下游流转：${summaryLines.join('；')}` : '当前无自动唤醒下游。'}（交接已生效；若上一步已输出最终内容，此处仅需简短结束，无需重复输出正文。）`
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
          const leadRun = ctxInfo.leadRun || store.findRunForLead(ctxInfo.workspaceId, ctxInfo.node.id)
          if (!leadRun) {
            const focus = store.getActiveRun(ctxInfo.workspaceId)
            if (focus && focus.leadNodeId && focus.leadNodeId !== ctxInfo.node.id && ctxInfo.node.role !== 'decision') {
              return `拒绝结案：仅主决策节点 (${focus.leadNodeId}) 可调用 ws_finish_run 结束本次闭环。`
            }
          }
          const run = orchestrator.finishRun(ctxInfo.workspaceId, {
            summary: String(args?.summary || ''),
            leadNodeId: ctxInfo.node.id,
            runId: leadRun?.id ?? null,
          })
          return run
            ? `闭环编排 ${run.id}（共 ${run.round} 轮${run.parentRunId ? `，子闭环已自动向父闭环 ${run.parentRunId} 回流交接` : ''}）已正式结案。`
            : '当前没有活跃的闭环编排任务。'
        },
      })

      registerTool({
        name: 'ws_update_project_memory',
        description: '【主决策/单会话专用】将已独立验收的稳定结论写入项目根目录 PROJECT_MEMORY.md 的「最近已验收进展」区。子执行节点禁止越权调用（分支提交不等于独立验收）。',
        parameters: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: '已独立验收的稳定结论摘要（简洁客观，不含密钥/令牌）' },
            artifacts: { type: 'array', items: { type: 'string' }, description: '可选：关键产物路径清单' },
            source: { type: 'string', description: '可选：记录来源说明（如「主决策验收」「单会话确认」）' },
          },
          required: ['summary'],
        },
        output: textOutput,
        async execute(args, exec) {
          const callerSid = callerSessionIdOf(exec)
          const ctxInfo = callerSid ? store.findSessionNodeContext(callerSid) : null
          const role = ctxInfo?.node?.role || 'general'
          const activeRun = ctxInfo?.activeRun
          if (activeRun && !['completed', 'stopped'].includes(activeRun.status) && ['implementer', 'researcher', 'tester'].includes(role)) {
            return `拒绝写入：当前节点角色为 "${role}"，分支执行节点的提交不等于独立验收，请通过 ws_submit_handoff 提交结果，由主决策节点验收后统一写入 PROJECT_MEMORY.md。`
          }
          const summaryInfo = !ctxInfo && callerSid ? await catalog.findSessionSummary(callerSid) : null
          const wsId = ctxInfo?.workspaceId || summaryInfo?.workspaceId || null
          const wsMeta = wsId ? catalog.getWorkspace(wsId) : null
          const workspacePath = ctxInfo?.graph?.workspacePath || wsMeta?.path || exec?.agent?.session?.cwd || ''
          if (!workspacePath) return '错误：无法确定当前项目的工作区根目录。'
          const cfgNow = typeof liveCfg === 'function' ? (liveCfg() ?? {}) : {}
          const graph = wsId ? store.getOrCreate(wsId) : { workspaceId: 'default', workspacePath, title: wsMeta?.title || '' }
          const target = resolvePlaybookTarget({ graph, globalCfg: cfgNow })
          const res = promoteToProjectMemory({
            workspacePath,
            projectTitle: graph.title || wsMeta?.title || '',
            playbookRootDir: target?.rootDir || null,
            summary: String(args?.summary || ''),
            artifacts: Array.isArray(args?.artifacts) ? args.artifacts : [],
            source: String(args?.source || (role === 'decision' ? '主决策验收' : '会话确认')),
          })
          return res.updated ? `已将已验收结论写入项目根目录记忆：${res.path}` : `未能写入项目记忆（${res.reason || 'unknown'}）。`
        },
      })
    }
  }

  buildTools((def) => { specs.push(def) })
  return specs
}

/**
 * Build the STABLE role persona + repository AGENTS.md rules prefix for one session.
 * Kept free of per-turn dynamic state (round/status/edges) so LLM Prompt Cache stays hot.
 */
export function buildStaticRolePersona({ store, sid, workspacePath = '', cfgNow = {} }) {
  if (!sid || !store) return ''
  const blocks = []
  const ctxInfo = store.findSessionNodeContext(sid)
  const role = ctxInfo?.node?.role
  if (role && ROLE_CONSTITUTIONS[role]) {
    blocks.push(`[项目编排画布 · 节点角色宪法]\n${ROLE_CONSTITUTIONS[role]}`)
  }
  const resolvedPath = ctxInfo?.graph?.workspacePath || workspacePath || ''
  if (resolvedPath && cfgNow.useAgentsMdRules !== false) {
    const agentsExcerpt = readProjectAgentsRules(resolvedPath, 2800)
    if (agentsExcerpt) {
      blocks.push(`[项目规则 · AGENTS.md]\n请遵循本项目根目录 AGENTS.md 的工作指令与归档约束：\n${agentsExcerpt}`)
    }
    const scopedRules = readScopedProjectRules(resolvedPath, ctxInfo?.node?.scopeFiles ?? [], 2000)
    if (scopedRules) {
      blocks.push(`[项目作用域规则 · .dsh/rules]\n以下规则匹配你当前负责的文件范围：\n${scopedRules}`)
    }
  }
  return blocks.join('\n\n')
}

/**
 * Build the DYNAMIC orchestration runtime state (mode, routing policy, round progress,
 * nested sub-loop identity, PROJECT_MEMORY.md excerpt, and upstream/downstream links).
 */
export function buildDynamicOrchestrationContext({ store, sid, workspacePath = '', cfgNow = {} }) {
  if (!sid || !store) return ''
  const blocks = []
  const ctxInfo = store.findSessionNodeContext(sid)
  const resolvedPath = ctxInfo?.graph?.workspacePath || workspacePath || ''
  if (resolvedPath && cfgNow.projectMemoryEnabled !== false) {
    const memExcerpt = readProjectMemorySummary(resolvedPath, 2200)
    if (memExcerpt) {
      blocks.push(`[项目记忆 · PROJECT_MEMORY.md]\n以下是项目根目录 PROJECT_MEMORY.md 的当前摘要（已验收结论与约束）；需要更早细节可查阅手册目录下的 CHANGELOG.md / sessions/：\n${memExcerpt}`)
    }
  }
  const role = ctxInfo?.node?.role
  if (role && ROLE_CONSTITUTIONS[role]) {
    const graph = store.getOrCreate(ctxInfo.workspaceId)
    const run = ctxInfo.owningRun ?? ctxInfo.leadRun ?? ctxInfo.activeRun
    const runOverrides = run?.overrides ?? ctxInfo?.node?.runOverrides ?? null
    const mode = run?.automationMode || runOverrides?.automationMode || graph?.automationMode || 'semi_auto'
    const lines = [`当前编排模式：${MODE_LABELS[mode] || mode}`]
    const effPolicy = mergeRunRoutingPolicy(cfgNow.defaultRoutingPolicy, graph?.routingPolicy, runOverrides)
    if (role === 'decision') lines.push(formatPolicyLine(effPolicy))
    if (run && !['completed', 'stopped'].includes(run.status)) {
      lines.push(`当前编排进度：第 ${run.round}/${run.maxRounds} 轮 · 状态=${run.status} · 目标=${sanitizePromptLine(run.goal, 240)}`)
      // Detect missing upstream `dependsOn` targets (e.g. a deleted/corrupt node) so the lead
      // recovers only the missing node with `mode: "append"` instead of recreating the whole group.
      if (role === 'decision') {
        const presentRefs = new Set()
        const liveMembers = []
        for (const n of Object.values(graph.nodes || {})) {
          if (!n || n.hiddenOnCanvas) continue
          const inRun = (run.groupId && n.groupId === run.groupId) || (run.roundTracker?.expectedWorkerIds || []).includes(n.id)
          if (!inRun) continue
          liveMembers.push(n)
          presentRefs.add(n.id)
          if (n.currentTaskId) presentRefs.add(String(n.currentTaskId))
          if (n.tempId) presentRefs.add(String(n.tempId))
        }
        const missingByDep = new Map()
        for (const n of liveMembers) {
          if (!Array.isArray(n.dependsOn)) continue
          for (const dep of n.dependsOn) {
            const key = String(dep ?? '').trim()
            if (!key || presentRefs.has(key)) continue
            if (!missingByDep.has(key)) missingByDep.set(key, [])
            missingByDep.get(key).push(n.currentTaskId || n.title || n.id)
          }
        }
        for (const [depKey, waiters] of missingByDep.entries()) {
          lines.push(`【检测到缺失上游节点】：${waiters.join('、')} 正在等待已移除/不存在的任务编号 "${depKey}"。若需恢复，请调用 ws_propose_plan({ mode: "append", workers: [{ taskId: "${depKey}", ... }] }) 仅补回缺失节点，系统会自动复用当前组框并重连下游依赖，切勿用 mode="replace" 重建整套节点组。`)
        }
        const pendingTopo = typeof store.getPendingTopologyEvents === 'function'
          ? store.getPendingTopologyEvents(ctxInfo.workspaceId, run.lastSeenTopologySeq ?? 0)
          : []
        if (pendingTopo.length > 0) {
          const topoLines = pendingTopo.slice(-8).map((ev) => `  - [#${ev.seq} ${ev.kind}] ${sanitizePromptLine(ev.detail, 140)}`)
          const liveSummary = liveMembers.slice(0, 12).map((n) => {
            const tag = n.currentTaskId ? `${n.currentTaskId}:` : ''
            const deps = Array.isArray(n.dependsOn) && n.dependsOn.length > 0 ? ` deps=[${n.dependsOn.join(',')}]` : ''
            return `${tag}${sanitizePromptLine(n.alias || n.title || n.id, 32)}(${n.role || 'general'}/${n.orchestrationState || 'idle'}${deps})`
          }).join('；')
          blocks.push([
            '[画布拓扑变更监测]',
            '自上次主决策行动以来，用户在画布上对节点或连线做了以下结构变更：',
            ...topoLines,
            liveSummary ? `当前闭环存活节点概览：${liveSummary}` : '',
            '请结合当前任务进度主动评估上述改动是否合理：若改动合理（如用户新增或替换了节点），请顺应新结构分配或回收任务；若改动破坏了依赖链、遗漏关键环节或产生冗余节点，请按需调用 `ws_propose_plan(mode: "append")` 补全、或调用 `ws_rebalance_workers` 调整活跃节点集合。',
          ].filter(Boolean).join('\n'))
        }
      }
    }
    if (ctxInfo?.leadRun?.parentRunId) {
      lines.push(`【嵌套子闭环身份】：你同时是父闭环 ${ctxInfo.leadRun.parentRunId} 的执行节点、以及子闭环 ${ctxInfo.leadRun.id}（depth=${ctxInfo.leadRun.depth || 1}）的主决策节点。请在子闭环内独立拆解与验收；调用 \`ws_finish_run\` 结案时，总结会自动回流交接给父闭环，无需再手动调用一次 \`ws_submit_handoff\`。`)
    }
    blocks.push(`[项目编排画布 · 当前运行态]\n${lines.join('\n')}`)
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
        const taskTag = toNode?.currentTaskId ? ` · taskId=${toNode.currentTaskId}` : ''
        const stateTag = toNode?.orchestrationState ? ` · 状态=${toNode.orchestrationState}` : ''
        return `- nodeId="${edge.to}" (${kindLabel}) · ${label} · 角色=${toNode?.role || 'general'}${taskTag}${stateTag} · 路由=${routeLabel}`
      })
      blocks.push([
        '[项目编排画布 · 下游已连线节点]',
        '手动模式下请通过 `ws_dispatch_existing` 向下列真实节点派发任务：',
        ...outLines,
      ].join('\n'))
    }
  }
  return blocks.join('\n\n')
}

/**
 * Combined orchestration / memory / rules system context string for direct
 * injection callbacks in Codex Native / ACP adapters.
 */
export function buildWorkspaceGraphSystemContext({ store, sid, workspacePath = '', cfgNow = {} }) {
  const staticPart = buildStaticRolePersona({ store, sid, workspacePath, cfgNow })
  const dynamicPart = buildDynamicOrchestrationContext({ store, sid, workspacePath, cfgNow })
  return [staticPart, dynamicPart].filter(Boolean).join('\n\n')
}

export function registerWorkspaceGraphTools({
  ctx,
  catalog,
  store,
  bridge,
  orchestrator = null,
  liveCfg,
  listAvailableModels = null,
  toolSpecs = null,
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

  // Split system prompt into:
  // 1) High-priority STABLE role persona & repo rules (`order: 2`) for obedience + Prompt Cache hit rate;
  // 2) Dynamic runtime state (`order: 42`) for live round progress, memory & graph links.
  withInject('systemPrompt', (scope, sp) => {
    if (!sp) return
    const registerFn = typeof sp.section === 'function' ? sp.section.bind(sp) : (typeof sp.context === 'function' ? sp.context.bind(sp) : null)
    if (registerFn) {
      scope.effect(() => {
        try {
          return registerFn({
            name: 'demiurge-role-persona',
            order: 2,
            text: ({ agent }) => {
              const sid = agent?.session?.id ?? agent?.id
              if (!sid) return ''
              const cfgNow = typeof liveCfg === 'function' ? (liveCfg() ?? {}) : {}
              const workspacePath = agent?.session?.cwd || agent?.cwd || ''
              return buildStaticRolePersona({ store, sid, workspacePath, cfgNow })
            },
          })
        } catch (error) {
          onLedger({ kind: 'ws-system-prompt-persona-failed', error: String(error?.message ?? error).slice(0, 300) })
          return undefined
        }
      }, `${name}: ws-graph static role persona`)
    }
    if (typeof sp.context === 'function') {
      scope.effect(() => {
        try {
          return sp.context({
            name: 'demiurge-workspace-graph',
            order: 42,
            text: ({ agent }) => {
              const sid = agent?.session?.id ?? agent?.id
              if (!sid) return ''
              const cfgNow = typeof liveCfg === 'function' ? (liveCfg() ?? {}) : {}
              const workspacePath = agent?.session?.cwd || agent?.cwd || ''
              return buildDynamicOrchestrationContext({ store, sid, workspacePath, cfgNow })
            },
          })
        } catch (error) {
          onLedger({ kind: 'ws-system-prompt-failed', error: String(error?.message ?? error).slice(0, 300) })
          return undefined
        }
      }, `${name}: ws-graph dynamic system prompt context`)
    }
  })

  const specs = Array.isArray(toolSpecs)
    ? toolSpecs
    : createWorkspaceGraphToolSpecs({ catalog, store, bridge, orchestrator, liveCfg, listAvailableModels })

  withInject('tools', (scope, tools) => {
    if (!tools || typeof tools.register !== 'function') return
    for (const def of specs) {
      scope.effect(() => {
        try {
          return tools.register(def)
        } catch (error) {
          onLedger({ kind: 'ws-tool-register-failed', tool: def.name, error: String(error?.message ?? error).slice(0, 300) })
          return undefined
        }
      }, `${name}: tool ${def.name}`)
    }
  })
}
