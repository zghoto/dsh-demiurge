> **历史归档文档**：本文档记录了项目早期名为 `dsh-backend-bridge` 时的初始方案设计。项目现已演进并更名为 **`dsh-demiurge`**（数据目录 `$DSH_HOME/demiurge/`、路由 `/api/demiurge/*`），并已完整实现统一 MCP Hub 与项目级闭环编排画布。

# 方案：DSH 里的「一个对话跨 provider」（2026-12-07，v3）

状态：Stage 1/2 核心能力已完成并通过真机验收；Stage 3 审批接入已实现，真实 Codex 命令审批 payload 已验证，GUI 卡片待用户试用。`codex-native` 已在真实 DSH 宿主里跑通：原生历史注入、Codex 自己的 MCP、连接器、跨轮续接、用量上报、审批请求全部打通。
范围：一个新插件 `dsh-backend-bridge`（约 3500 行，含测试）。**不造编排引擎**（宿主 `workflow` + 已装 `dsh-workflow-canvas` 已覆盖）。
协议事实：[docs/probes/README.md](../../probes/README.md)（实测帧在同目录 `.jsonl`）。

---

## 0. Stage 1 验收结果（2026-12-07，真机）

在隔离的 `headless` profile 里用 `dsh --profile headless --patch scripts/e2e-codex-native.patch.yml` 实跑：

| 验收项 | 结果 | 证据 |
|---|---|---|
| 路由注册 | ✅ `include:backend-bridge` `fiberPhase: active` | `plugin_manager list_plugins` |
| 一次模型轮 | ✅ `READY` 流式返回，`turn_end: completed` | headless JSON 事件 |
| **原生历史注入** | ✅ 第 1 轮记 `MANGO-4417`，第 2 轮答出 | 同 session 续跑 |
| **Codex 自己的 MCP** | ✅ `pacer_progress`（stdio）+ `codex_apps.context7`（连接器）都执行了 | `thinking` 块含工具名/耗时/参数 |
| 工具不被宿主误执行 | ✅ 单步完成，无 `unknown tool` | 修复前会循环 3 步烧 28 万 token |
| 用量上报 | ✅ `totalTokens 155066`、`reasoningTokens 170 ≤ outputTokens 489` | `step_end.usage` |
| 四个测试套件 | ✅ 全绿，零额度消耗 | `npm test` |

### 真机测试抓到的 3 个 bug（单测全绿时仍然存在）

1. **镜像 tool-call 会被宿主执行**——最严重的一个。我原以为 `finish{stop}` 能阻止执行，错了：宿主是
   `message.content.filter(b => b.type === 'tool-call')` → `tools.execute`，**不看 finish reason**。
   结果每个 Codex 工具都变成 `Error: unknown tool`，并让宿主循环 3 步。
   **修复**：工具活动改为 `reasoning` 块（可折叠、不触发执行），永不产出 `tool-call`。
   测试里加了硬断言：`never emits a tool-call block`。
2. **Windows 上 `spawn('codex')` 报 ENOENT**——`codex` 是 `codex.cmd`，`spawn` 不走 shell 就找不到。
   **修复**：`resolveCodexBin` 自己走 PATH + PATHEXT，并把 `.cmd` shim 解析到真正的
   `node_modules/@openai/codex/bin/codex.js`，用当前 Node 直接跑（不用 shell，避免参数拼接）。
3. **插件挂载失败**——`inject` 只声明了 `llm`，但用了 `tools`/`commands`/`subagents`/`sessionController`。
   **修复**：改用 `ctx.inject([...], scope => ...)` + `resolveService` 兜底，只把 `llm` 作为硬依赖。

### 单测抓到的 4 个 bug

1. 用量少算 ~15%：`tokenUsage.last` 是**单次响应**用量，一轮 5 次调用发 5 个递增样本，且末尾有重复帧 → 去重后求和。
2. handoff 的 kept 集合用错索引：账本过滤后 `items` 下标与输入不一致 → 改为按 `id` 记账。
3. span 双重缓冲：chunk 推进队列后 `driveSpan` 又从 mapper 重读（已空）→ 整轮输出被丢弃。
4. `break` 吞掉 finish：`mapper.done` 后 `break` 丢弃已缓冲的 `block-end`/`usage`/`finish` → 改 `close()` + `continue`。

---

## 1. 关键区分：换模型路由 ≠ 换主控

| | 换模型路由（provider / model） | 换主控（agent preset） |
|---|---|---|
| 换的是什么 | 下一轮由哪个 LLM 回答 | 工具集、系统提示、skill、子代理配置 |
| 同会话内 | **能，任意时刻** | **不能**，首轮后锁定 |
| 宿主 API | `ctx.sessionController.selectModel({ sessionId, provider, model, reasoningEffort? })` | `agentPresets.select` → 抛 `agent-preset/locked` |
| 上下文 | 原生完整保留 | 必须新建会话 + handoff |
| 代价 | 零 | 新会话、历史变成文本简报、工具调用与推理丢失 |

证据：`packages/api/session-controller/src/commands.ts:166-193`（`selectModel` 无 blank 检查，`resolveAgent` 按需 resume 冷会话，然后 `agent.model.select`）；`packages/core/agent/src/model-selection.ts:113-116`（追加 `model/selection` 事件，投影 `pending ?? lastUsed`）；`packages/preset/agent-preset-registry/src/index.ts:378-380`（`openTurnStartSeq !== null || lastTurn > 0` 即 locked）。

**结论**：T3 的 `apply_on_next_turn` 在 DSH 里是原生的。「换主控」不做。

---

## 2. 三家后端在 DSH 里的真实形态

| 后端 | provider id | 形态 | 保留该后端自己的工具 | 上下文 |
|---|---|---|---|---|
| Antigravity | `antigravity` | agy-link 0.6.138 驱动**真** `agy` 1.5.22 CLI | ✅ 全套 | 增量续接 + 归档（`~/.dsh/agy-link/context-transfer/`） |
| Codex 订阅 | `openai-codex` | 纯 HTTP `chatgpt.com/backend-api/codex/responses` | ❌ 无 CLI 工具；✅ ChatGPT 连接器 | DSH 全量历史重放 |
| DeepSeek | `deepseek-official` / `deepseek-account` | 原生 | ✅ DSH 工具 | 原生 |
| 其他 | `llm-pi-ai` 各路由 | 原生 | ✅ DSH 工具 | 原生 |
| **Codex 真 CLI** | **`codex-native`（本方案新增）** | **常驻 `codex app-server --stdio`，用用户自己的 codex** | ✅ `~/.codex` 13 个 MCP + ChatGPT 连接器（实测） | **`thread/inject_items` 原生注入（实测有效）** |
| Claude Code | 无路由 | 一次性 `subagent_claude_code` | ✅ | 不继承、不可续接 |

---

## 3. Stage 0 实测结论（已完成）

详见 [docs/probes/README.md](../../probes/README.md)。要点：

| 结论 | 证据 |
|---|---|
| 走用户真实 `~/.codex`，13 个 MCP 全启动 | `initialize.codexHome = <user home>\.codex`；13 条 `mcpServer/startupStatus/updated` |
| **`thread/inject_items` 让注入的历史模型可见** | 注入「记住 BANANA-7741」→ 问它 → 答 `BANANA-7741` |
| **Codex 自己的 MCP 真在跑** | `mcpToolCall{server:'pacer_progress'}`（stdio MCP）；`{server:'codex_apps', tool:'context7.query-docs'}`（连接器） |
| 持久 thread + `thread/resume` 可用 | rollout 落 `~/.codex/sessions/2026/12/07/`；`resume` 回 19 个字段含 `instructionSources`（含 `~/.codex/AGENTS.md`） |
| 每轮覆盖 `model`/`effort`/`sandboxPolicy`/`developerInstructions` | 全部 `accepted` |
| `outputSchema` | ✅ `turn/start` 字段；旧失败是探针在同一 active thread 上连续发起多个 turn |
| 工具调用形状 | `mcpToolCall{server,tool,arguments(对象),status,result.content[],durationMs}`；`item/started` 时 `result:null` |
| 用量 | `thread/tokenUsage/updated{total,last,modelContextWindow}`，`last`=本次、`total`=累计；一轮内多条 |
| 失败通知 | `turn/completed.turn.error`（`status:'failed'`）；**无 `turn/failed`** |
| 额度 | `account/rateLimits/updated`：`primary.usedPercent` 曾到 90（5h 窗口），`secondary` 70（周） |

**未实测**：5 种审批服务端请求（任务未触发写操作）、`item/reasoning/*`、`item/commandExecution/outputDelta`、`turn/plan/updated`、`turn/steer` / `turn/interrupt`、`thread/fork`。

---

## 4. Stage 1 — `dsh-backend-bridge` 骨架（先落地，1 天）

目的：让 `codex-native` 这条路由先能用**最简单的形态**跑通（不带审批、不带镜像工具），再逐层加。

```
dsh-backend-bridge/
  package.json              name: dsh-backend-bridge；dsh.bundle.patch → cordis.patch.yml
  cordis.patch.yml
  lib/
    index.js                apply(ctx, config)：注册 adapter + 工具 + 命令
    client.js               可选只读面板（第一版可不做）
    codex/
      process.mjs           常驻 app-server 进程池（一个进程，多 thread）
      wire.mjs              JSON-RPC 行帧 + 请求/通知/服务端请求分发
      adapter.mjs           extends LlmAdapter：providerInfo/listModels/resolveModel/prepareCall/stream
      span.mjs              ChunkQueue：异步事件源 → AsyncIterable<StreamChunk>
      mapper.mjs            Codex item/通知 → StreamChunk
      handoff.mjs           DSH messages → inject_items（复用 dsh/lib/v2/handoff.mjs 的预算/裁剪）
      approvals.mjs         5 种服务端请求 → 宿主工具调用 / 兜底应答
      mirror.mjs            Codex 侧已执行的工具 → 宿主 tool-call block（展示用）
      ledger.mjs            追加式 JSONL
      config.mjs            Config schema
  scripts/
    test-handoff.mjs        纯函数（已有）
    test-mapper.mjs         喂 docs/probes/*.jsonl 断言映射结果 ← 关键：不花额度就能测
    test-wire.mjs           用假 app-server 子进程测帧分发与兜底应答
  docs/DETAIL.md  docs/preview.svg  icon.svg  locale/
```

**先做这三条（Stage 1 出口）**：
1. `codex-native` 出现在模型选择器里（`listModels` 非空）。
2. 在会话里选它发一句话 → 文本流式回来、用量正确、turn 正常结束。
3. 同一会话里从 `deepseek-official` 切到 `codex-native` 再切回，上下文都在（切回时 DSH 侧历史完整；切到时走 inject）。

---

## 5. Stage 2 — C 方案完整实现规格

### 5.1 模块职责与依赖方向

```
index.js ──► adapter.mjs ──► span.mjs ──► mapper.mjs ──► (wire.mjs, approvals.mjs, mirror.mjs)
                │                │
                │                └──► process.mjs ──► wire.mjs
                ├──► handoff.mjs（纯函数，无宿主依赖）
                └──► ledger.mjs
```
单向依赖：`adapter → span → mapper → wire`；`handoff` 与 `ledger` 独立，可单测。

| 模块 | 职责 | 不做 |
|---|---|---|
| `process.mjs` | 起/守 `codex app-server --stdio`；**一个进程只 `initialize` 一次**（Semaphore(1)）；崩溃重启；按 `threadId` 路由帧 | 不解析语义 |
| `wire.mjs` | 行分隔 JSON-RPC：request/response/notification/server-request 四类分发；`pending` map；**未知 server-request 兜底应答** | 不知道 Codex 语义 |
| `adapter.mjs` | `LlmAdapter` 子类：目录、路由、一次 `stream()` = 一个 turn | 不做重试 |
| `span.mjs` | `ChunkQueue`：把事件源转 `AsyncIterable<StreamChunk>`；signal 全程（含 spawn 前二次检查）；mapper 未 finish 时补 failure | 不认识 item 类型 |
| `mapper.mjs` | item/通知 → chunk 的状态机：`ensureBlock` / `closeOpen` / `appendDelta` | 不做 IO |
| `handoff.mjs` | DSH messages → `inject_items` items（预算、裁剪、coverage、去重） | 纯函数 |
| `approvals.mjs` | 5 种服务端请求 → 合成宿主工具调用；回填 `{decision}`；会话级授权表 | 不直接调 `ctx.approval`（需 open turn + live agent，未验证） |
| `mirror.mjs` | Codex 已执行的 `mcpToolCall` / `commandExecution` / `fileChange` → 宿主 tool-call block（仅展示） | 不执行 |
| `ledger.mjs` | 追加式 JSONL（每次 switch/turn/审批一行） | — |

### 5.2 生命周期：一次 `stream()` 的时序

```
stream(options)
 ├─ signal.aborted? → 立刻 finish{aborted}                      [spawn 前二次检查]
 ├─ sessionId = options.sessionId ?? 从 call-context 解析
 ├─ thread = await pool.threadFor(sessionId)                    [无则 thread/start，有则 thread/resume]
 ├─ handoff：options.messages 里「Codex 尚未见过的部分」→ inject_items
 │    └─ 必须在 turn/start 之前；按 itemId 去重；预算超限 → 报错不静默截断
 ├─ await wire.request('turn/start', { threadId, input, model?, effort?, sandboxPolicy?, developerInstructions? })
 │    └─ 同步响应只给 turn.id（status:'inProgress'），**完成等 turn/completed 通知**
 ├─ span 打开 → mapper 消费通知，直到 turn/completed
 │    ├─ item/started / item/completed        → block 开关 + 工具镜像
 │    ├─ item/agentMessage/delta              → text-delta
 │    ├─ item/reasoning/*                     → reasoning-delta（缺失则不发块）
 │    ├─ thread/tokenUsage/updated            → 记 last（取本 turn 最后一条）
 │    ├─ server-request（审批）                → approvals.mjs
 │    └─ turn/completed                       → 先 usage，再 finish
 └─ signal abort → wire.request('turn/interrupt', {threadId, turnId}) + finish{aborted}
```

**回填规则（下一轮）**：Codex 侧的工具是**它自己执行完的**（`mcpToolCall.result` 已在 item 里），所以工具活动**不产出 `tool-call` 块**，宿主也就不会去 `tools.execute` 一个它没有的工具。表现层用 `reasoning` 块承载（可折叠、无执行语义）。
→ 真机证据：修复前发 `tool-call` + `finish{stop}`，宿主仍然执行了每个工具（`Error: unknown tool "pacer_progress.report_progress"`）并循环 3 步烧掉 28 万 token；修复后单步完成。
→ 例外：`item/tool/call`（Codex 反向调宿主工具）必须回填执行结果；2026-12-08 已真机验证。

### 5.3 映射表（Codex → DSH StreamChunk）

| Codex 事件 | StreamChunk | 约束 |
|---|---|---|
| `turn/started` | —（只记 turnId） | |
| `item/started`（`agentMessage`） | `block-start{index, blockType:'text'}` | 每个 itemId 分配独立 index |
| `item/agentMessage/delta` | `text-delta{index, text: params.delta}` | **增量**；同 index 累积 |
| `item/completed`（`agentMessage`, `phase:'final_answer'`） | `block-end{index, block:{type:'text', text: item.text}}` | `block-end` 权威并冻结；用 completed 的全量文本 |
| `item/completed`（`agentMessage`, `phase:'commentary'`） | 同上但**归入独立 block**，正常显示 | commentary 是旁白，**不是**最终答案；不能丢 |
| `item/started` / `completed`（`reasoning`） | `block-start{reasoning}` / `block-end{reasoning, text}` | 实测 `summary`/`content` 为空数组 → **空则不发块** |
| `item/reasoning/summaryTextDelta` / `textDelta` | `reasoning-delta{index, text}` | 未实测，按可选 |
| **`item/completed`（`mcpToolCall` / `commandExecution` / `fileChange` / `dynamicToolCall` / `collabAgentToolCall`）** | **`block-start{reasoning}` + `block-end{reasoning, text:'[codex tool] <name> · <status> · <ms>\n<args>'}`** | **绝不能发 `tool-call`**：宿主会 `content.filter(type==='tool-call')` → `tools.execute`，不看 finish reason，结果 `unknown tool` + 循环。真机已验证。`item/started` 时**不开块**（半开的块在轮次中断时会破坏配对不变式） |
| `thread/tokenUsage/updated` | 记 `last` 样本（按原始 JSON 去重），本 turn 结束时**求和**后发 `usage` | `last` 是单次响应用量，一轮多条；**必须在 finish 之前**；不取 `total`（累计） |
| `turn/completed`（`status:'completed'`） | `usage` → `finish{reason:{kind:'stop'}}` | `replayState` 不带（Codex 侧状态不在 DSH） |
| `turn/completed`（`status:'failed'`） | `usage`（若有）→ `finish{reason:{kind:'error', failure}}` | 按 `turn.error.codexErrorInfo` 分类（见 probes §8） |
| `turn/completed`（`status:'interrupted'`） | `finish{reason:{kind:'aborted', failure:{code:'ABORTED'}}}` | |
| `status:'completed'` 但零内容块 | `finish{reason:{kind:'error', failure:{code:'EMPTY_RESPONSE'}}}` | |
| `account/rateLimits/updated` | —（写 ledger + 可选徽章） | `primary.usedPercent ≥ 100` → 预警 |
| `configWarning` / `warning` / `deprecationNotice` | —（记 ledger，不进模型上下文） | |
| `mcpServer/startupStatus/updated` | —（记 ledger） | |
| `thread/status/changed` | —（记 ledger） | |

**必须满足的 DSH invariant**（逐条对照 `HARNESS/docs/subsystems/llm-streaming.md:298-310`）：
1. `usage` 在 `finish` 之前；`finish` 之后不得再有 chunk。
2. 每个 `block-start` 都有对应 `block-end`；`index` 从 0 递增。
3. tool-call `arguments` 端到端是**原始 JSON 字符串**（增量走 `argumentsDelta`）。
4. 每个 chunk 必须过 **lossless-JSON 快照**（不得含 `undefined`、非有限数、`-0`、非 plain 原型、环）。
5. `TokenUsage` 校验：非负安全整数；`reasoningTokens ≤ outputTokens`；给了 `totalTokens` 则 `total-output ≥ input+cacheRead+cacheWrite`，两个 cache 计数都在时必须**恰好相等**；不给 `totalTokens` 则两个 cache 计数都必须在，否则整轮用量被丢弃。
   → Codex 的 `cachedInputTokens` / `cacheWriteInputTokens` 映射到 `cacheReadTokens` / `cacheWriteTokens`；**`cacheWriteInputTokens` 实测恒 0**，所以要么给 `totalTokens` 且满足不等式，要么两个 cache 都给。
6. 一次 adapter 调用 = 一次 provider 尝试，**adapter 内不重试**。
7. `options.signal` 全程；spawn 前二次检查 `signal.aborted`。
8. `ToolCallId` 不复用（跨轮复用会 `INVALID_ARGS`）。
9. `prepareCall` 必须存在（旧基类缺失会崩成 `registration.adapter.prepareCall is not a function`）。
10. `listModels` 非空否则选择器里看不见（`buildModelCatalog` 丢空组；`selectModel` 先 `requireModel`）。
11. `attributionHeaders()` 对 stdio JSON-RPC **不适用**（无 HTTP 请求）。若为模型列表/额度加任何 HTTP 调用，则必须合并该 header。

### 5.4 审批时序

**Stage 2 不走 `ctx.approval.request`**（需 open turn + live agent，adapter 侧可行性未验证）。走 agy-link 已验证的路径：**合成一个宿主工具调用**交回 loop。

```
Codex ──server-request──► wire.mjs ──► approvals.mjs
  item/commandExecution/requestApproval        │
  item/fileChange/requestApproval              ├─ 1. 会话级授权表命中？→ 直接回 {decision:'acceptForSession'}
  item/permissions/requestApproval              ├─ 2. full-access 且无 network/policy 修订？→ {decision:'accept'}
  item/tool/requestUserInput                   └─ 3. 否则：登记 pending{requestId, kind, deferred}
  mcpServer/elicitation/request                          │
                                                         ▼
                                          合成宿主工具调用 `codex_approval`
                                          （参数：kind / command / cwd / reason / 选项）
                                                         │
                                          loop 收到 tool-call → tools.execute
                                          → 宿主工具管线触发审批 / 卡片 / ask_user_question
                                                         │
                                          人在 DSH 决定 → 工具返回 {decision}
                                                         │
                                          approvals.mjs 回填 JSON-RPC 应答
```

- **挂起期间不能丢帧**：pending 表以 `requestId` 为键；必须 `finally` 清表，否则泄漏。
- **会话级授权要自己维护**：Codex 的 `acceptForSession` 只覆盖**完全相同**的命令/patch，不覆盖未来命令（`CodexAdapterV2.ts:2581-2582`）。所以另存 `Map<threadId, {kinds:Set}>`。
- **应答映射**：
  | Codex 方法 | 接受 | 拒绝 |
  |---|---|---|
  | `item/commandExecution/requestApproval` | `{decision:'accept'}` / `{decision:'acceptForSession'}` | `{decision:'decline'}` |
  | `item/fileChange/requestApproval` | 同上 | `{decision:'decline'}` |
  | `item/permissions/requestApproval` | `{permissions: payload.permissions, scope:'turn'\|'session'}` | `{permissions:{}, scope:'turn'}` |
  | `item/tool/requestUserInput` | `{answers:{qid:{answers:[...]}}}` | `{answers:{}}` |
  | `mcpServer/elicitation/request` | `{action:'accept', content}` | `{action:'decline', content:null, _meta:null}` |
- **未知方法兜底**（头号坑）：官方 provider 直接 `fail()` 整条连接。必须对未识别方法返回一个**保守应答**并记 ledger：
  `item/tool/call` → `{success:false, contentItems:[]}`（形状未验证，先按 fail-closed + 记日志）；
  legacy `applyPatchApproval` / `execCommandApproval` → `{decision:'decline'}`；
  其它未知 → 记 `unsupported-server-request` 到 ledger，回 `{}` 并**不** `fail()`。
- **Stage 2 最小可交付**：审批全部按「保守自动应答」跑通（decline / 空 answers），把 5 种请求的 payload 记进 ledger。**人在 DSH 审批放 Stage 3**，因为它需要先验证 `codex_approval` 工具能否在 mirror 之外与 loop 正确交互。

### 5.5 `handoff.mjs`：DSH 历史 → `inject_items`

输入：`options.messages`（DSH 派生历史）、已投递 itemId 集合、预算。
输出：`items[]`（Responses API 形状）+ 统计。

```js
// 形状（实测可用）
{ type:'message', role:'user',      content:[{ type:'input_text',  text }] }
{ type:'message', role:'assistant', content:[{ type:'output_text', text }] }
```

规则：
1. 第一条固定是 coverage 摘要（T3 做法）：`{role:'user', content:[{input_text, text: coverage + oldContext}]}`。
2. 之后每条历史带元数据前缀，让模型知道这是历史不是新指令：
   `[Historical <role>; <kind>; session=…; item=…]\n<text>`。
3. 预算：16k token / 64k 字节（沿用 `dsh/lib/v2/handoff.mjs` 的 `handoffBudget` / `selectHistory`）；
   裁剪顺序「最后 user → 最后 assistant → 首条 user → 由新到旧」；单条放不下整条丢弃并记 `omittedIds`；
   **预算耗尽报错，不静默截断**。
4. 必须在 `turn/start` 之前调；服务端**不校验**形状（`Schema.Json[]`），错了只表现为行为异常。
5. 去重：按 `message.id` 维护每 thread 的 `delivered` 集合。
6. **中轮注入会触发 Codex 重新采样一次**（items 当 pending input 排队）→ 只在 turn 边界注入，不在 turn 中途注入。
7. 斜杠命令要转义，避免触发 Codex 原生命令。
8. **tool / reasoning 消息不注入**（Codex 侧工具是它自己执行的，注入会双份）——只注入 user / assistant 文本。

### 5.6 `listModels` / `resolveModel`

- `listModels('codex-native')`：从 `model/list`（T3 schema 有，未实测）或 `thread/start` 回执的 `model` + `config/read` 拿；**第一版可硬编码一个列表 + 让用户配置**。每项 `provider` 必须等于路由、`id`/`name` 非空、id 不重复，否则整个 provider 抛 `INVALID_CATALOG`。
- `resolveModel`：返回 `{provider, id: model, name, context:{contextWindow}}`；`contextWindow` 取 `thread/tokenUsage/updated.modelContextWindow`（实测 258400）的缓存值，首轮回退到配置。
- `reasoning.efforts` 非空且 id 唯一、`defaultEffort` 必须在 efforts 内；`systemPromptUpdate: 'in-history'`；`toolUpdate` 只能用 `'in-history' | 'addition-only'`。

### 5.7 配置

```yaml
- insert:
    - id: backend-bridge
      name: dsh-backend-bridge
      config:
        codexBin: null              # null = 用 PATH 上的 codex；也可给绝对路径
        providerId: codex-native
        models: []                  # 空 = 从 Codex 探测；非空 = 覆盖
        contextWindow: 258400       # 探测失败时的回退
        handoffTokenCap: 16000
        handoffByteCap: 64000
        approvalPolicy: null        # null = 跟随 ~/.codex；否则 never|on-request|unless-trusted
        sandbox: null               # null = 跟随 ~/.codex；否则 read-only|workspace-write|danger-full-access
        idleTimeoutMs: 120000       # provider 停滞的传输层超时
        ledgerPath: null            # null = $DSH_HOME/backend-bridge/ledger.jsonl
        threadStorePath: null       # null = $DSH_HOME/backend-bridge/threads.json
        approvalStorePath: null     # null = $DSH_HOME/backend-bridge/approvals.json
```

### 5.8 验收清单

**Stage 1 — 已完成 ✅**（真机证据见 §0）
- [x] `codex-native` 出现在模型选择器里。
- [x] 选它发一句话 → 文本流式回来；`usage` 在 `finish` 前；turn 正常结束；无 `unknown tool` 报错。
- [x] 同一会话跨轮续接；原生历史注入后模型能引用（`MANGO-4417`）。
- [x] Codex 自己的 MCP（`pacer_progress` stdio + `codex_apps.context7` 连接器）真在跑，工具活动可见且**不被宿主误执行**。
- [x] `scripts/test-mapper.mjs` 喂 `docs/probes/*.jsonl` 全绿（**不花额度**）。
- [x] `scripts/test-wire.mjs` 用假 app-server 覆盖：帧分发、未知方法兜底、`initialize` 只一次、server-request 挂起与回填。
- [x] 每个 chunk 通过 lossless-JSON 快照。

**Stage 2 — 进行中（2026-12-07）**

真机（隔离 `headless` profile）已验证：

| 验收项 | 结果 | 证据 |
|---|---|---|
| **跨进程 thread 续接** | ✅ 新宿主进程 `thread/resume` 回原 thread，答出 `KIWI-9023` | `threads.json` 存 `threadId` + rollout `path` + `delivered`；ledger 有 `thread-resume` 且无第二次 `thread-start` |
| **`delivered` 跨重启不重复注入** | ✅ | ledger 里 `inject` 只有 1 次 |
| **abort → `turn/interrupt`** | ✅ 发给真实 Codex，turnId 正确，`aborted` finish，块全闭合 | `scripts/e2e-abort.mjs`；ledger 有 `turn-interrupt` |
| **无孤儿子进程** | ✅ `dispose` 后 `app-server` 进程数 0 | 剩下的 2 个 `codex.exe` 属于桌面版/PacerEngine |
| **切走再切回** | ✅ 同一 session，`PLUM-6180` 仍能引用；会话数不变 | 第 3 轮 `completed` |

**真机发现的 2 个新事实**

1. **切路由会触发宿主压缩**（`compaction-basic` 的 `agent/pre-step` → `switchedHeader`）：
   「The previous route summarizes the history」。所以**切走时需要上一条路由有一个能工作的 adapter**；
   在隔离 profile 里 `openai-codex` 因缺凭据没激活，切过去直接 `MODEL_SWITCH_COMPACTION_FAILED`（这是 profile 缺 key，不是插件 bug）。
   切回 `codex-native` 正常。含义：换路由不是完全零成本，宿主要先让旧路由做一次摘要。
2. **`threadStorePath` 之前没接进 `index.js`**——单测因为直接传参所以全绿，但生产环境持久化是关的。
   已修（`resolveConfig` 补默认值 + `cordis.patch.yml` 加键），修完真机 `threads.json` 正常落盘。

**仍未验**
- 额度耗尽（`primary.usedPercent: 100`）时的报错路径。
- 审批的真机 GUI 卡片（headless 已验证请求与拒绝闭环）。
- 切到一条**已激活**的第三方路由（需在有凭据的 profile 里验）。

**Stage 3 — 审批接入已实现（2026-12-07）**

- [x] 审批走 DSH 原生 `userQuestions` approval 卡片（不造 `codex_approval` 工具）。
- [x] `item/commandExecution/requestApproval`：Allow once / Allow for session / Deny → `accept` / `acceptForSession` / `decline`。
- [x] `item/fileChange/requestApproval`：按 `grantRoot` 授权；没有稳定范围时不提供会话授权。
- [x] `item/permissions/requestApproval`：原样回传 requested permissions，scope 为 `turn` 或 `session`。
- [x] `item/tool/requestUserInput`：问题和选项映射到 DSH，答案映射回 Codex。
- [x] 会话授权持久化到 `approvals.json`，按“命令 + cwd / 文件根 / 权限集合”精确匹配，不做 blanket allow。
- [x] `/backend-approvals [clear]` 查看/撤销当前会话授权。
- [x] `/backend-approval-policy [never|on-request|unless-trusted] [read-only|workspace-write|danger-full-access]` 切换后续轮次的审批挡位与沙箱。
- [x] 等人时暂停 provider idle timeout；进程退出会取消 pending approval，避免挂死。
- [x] 真实 Codex payload 已验证：`item/commandExecution/requestApproval` 带 `command` / `cwd` / `reason` / `availableDecisions`。
- [x] `mcpServer/elicitation/request`：schema-aware 映射（string/number/integer/boolean/enum/oneOf/array），按字段生成 DSH 问题，值按类型回填；`openai/userVerification` 保守拒绝（真实流程是独立的 `userVerification/verify`）；url 模式给出链接。
- [x] `item/tool/call` 反向调宿主工具：`dynamicTools` 注入当前 Agent schema，按 `threadId`/`turnId` 路由，宿主 `tools.execute` 执行，回传 `contentItems` 或 `structuredContent`；工具等待期间暂停 idle timeout。
- [x] `outputSchema` 传输：调用方提供时原样传给 `turn/start`。旧 `ActiveTurnOutputSchemaMismatch` 已定位为探针并发启动同一 thread 的多个 turn；stock DSH 0.2.2-rc.5 的 `GenerateOptions` 尚未暴露该字段。
- [x] 额度徽章：`account/rateLimits/updated` 归一化为 5h/周窗口，经宿主 `connection.fetch` 认证路由 `/api/backend-bridge/quota` 提供；Client 在 `conversation.input.right` 显示，30 秒轮询并保留断线快照。
- [x] 工具活动展示卡片：Client 以 priority 50 接管 `conversation.chat.reasoning.body`，识别 `[codex tool]` 标记并渲染卡片；普通 reasoning 仍委托官方 Content Factory。底层块保持 reasoning，避免宿主二次执行。

**2026-12-08 新增验证**

- 真实 Codex 0.174.0：`experimentalApi: false` + `dynamicTools` 被拒；`true` 后 `thread/start` 接受，模型实际发出 `item/tool/call`。
- 请求形状：`supportedResultFormat: 'structuredContent'`、`callId: 'exec-…'`、`namespace: null`、`tool`、`arguments`。
- 应答形状：`{contentItems:[{type:'inputText',text}],success:true}`；结构化场景回 `{structuredContent,success:true}`。
- adapter + 真实 Codex + 宿主工具替身端到端通过：调用一次 `bridge_probe`，模型最终收到 `{"ok":true,"text":"live-ok"}`。
- 同一真实探针携带 `outputSchema` 也通过：Codex 接受 raw schema，最终文本严格为 `{"ok":true,"text":"live-ok"}`。
- `dynamicTools` 只存在于 `thread/start`，`thread/resume` / `thread/settings/update` 都无法补工具；开启时持久线程按 DSH 历史重建，旧线程 ID 记 `thread-replaced`。
- 运行中的宿主启用 `tool-executor-native`、禁用 PTC executor，因此反向调用可直接走 `tools.execute({calls,agent,toolSet,signal})`。
- Client 合同测试覆盖额度徽章、工具卡片、普通 reasoning 回退与认证 quota 路由；9 个零额度套件全绿。
- 真机无 cookie 请求 `/api/backend-bridge/quota` 返回 401，确认 exact 路由没有绕开统一鉴权。
- 回归覆盖：首轮无工具→次轮有工具重建、条件工具变化、abort/提前 return 等待宿主工具 settle、additionalContexts 去重与 concluded 传递。
- GUI 独立浏览器缺少宿主启动 token，未做可视验收；插件已重新加载，用户刷新页面后应看到 Composer 额度徽章，展开 native 工具 reasoning 可见卡片。

**2026-12-09 可执行智能体（T3code 概念移植）**

- [x] 新增 volatile `agents` 配置与插件专属设置页（`plugins.bundle.config`）：名称、provider id、可执行路径、参数、环境变量、模型/思考强度。
- [x] 新增通用 `AcpAdapter`：每个 ACP 可执行文件注册为独立 provider route；`loader/volatile-update` 动态替换路由集合。
- [x] ACP 会话映射：`initialize → session/new → session/set_config_option → session/prompt`；文本/思考/工具活动转 DSH `StreamChunk`，工具活动保持 reasoning 避免宿主二次执行。
- [x] ACP 权限请求转 DSH approval 卡片，选中 option id 回传子进程。
- [x] Composer 右下角切换器支持 agent / model / reasoning effort 三级选择。
- [x] 12 个零额度套件全绿；真实安装包 ACP SDK 1.4.0 + 假 ACP 子进程冒烟通过。
- [ ] 真实 ACP 智能体（如 `agy acp`）尚未端到端验证；当前只验证协议适配和设置/注册链路。

**2026-12-09 统一选择器与实时 Codex 目录**

- [x] Composer 只保留一个统一选择器：`DSH宿主本体`（全部原生 provider）、`codex-native`、后续 ACP 可执行智能体。
- [x] `DSH宿主本体` 直接读取官方 `ModelDirectory` 的 provider groups；选择走官方 `directory.select()`，模型列表与原生 DSH 完全一致。
- [x] 外部的 `codex-native` 与 ACP provider 从 `DSH宿主本体` 分组中排除，避免重复。
- [x] Codex 模型目录始终调用真实 `codex app-server` 的 `model/list`；显示名、输入模态、推理强度和默认值均来自官方响应，删除硬编码/配置覆盖。
- [x] 目录缓存 5 分钟并跨进程重启保留；仅用于目录检查的进程在 `reverseTools` 关闭时立即回收，开启时走 idle shutdown。
- [x] 修复设置页 namespace、原生目录加载/失败反馈、暗色主题 token、ACP 冲突 ID 过滤、选择器键盘/搜索/忙碌态与保存重试 revision。
- [x] 12 个零额度套件全绿；真实 Codex 0.174.0 `model/list` 返回 8 个模型，首个模型解析出 6 个官方推理强度。
- [x] `include:backend-bridge` 已按磁盘 0.1.3 重新加载并 `active`；ledger 无新增 ACP 冲突，目录探针仍为 8 个模型。
- [x] 设置页崩溃定位并修复（0.1.4）：`useSyncExternalStore` 直接传入宿主 `form.getSnapshot` 丢失 `this`，`this.store` 为 undefined；改为箭头包装，测试桩同时改成读 `this.store` 的方法以便回归捕获。
- [x] 设置页从插件详情页的 `plugins.bundle.config` 移到设置面板导航（`settings.section` id `backend-bridge`，order 36）+ `settings.section.icon` 同 id 图标（0.1.5）；命名空间缺失时渲染状态行而不是空列表。
- [x] ACP 真实接入（0.1.6–0.1.7）：装回 `@agentclientprotocol/sdk`（改为 dependencies + 本地 `node_modules`，之前 `import` 一直解析不到）；模型目录改读 `session/new` 的 `models.availableModels`（TTL 5 分钟缓存 + 单飞探针 + 探针进程必回收），选模型走真实 `session/set_model`；stdout/stderr 探针失败写进 ledger。
- [x] Windows npm `.cmd` shim 修复：宿主 `subprocess.spawn` 无法直接执行 `.cmd`，改为从 shim 里读出 node 入口、用 `node.exe`（PATH 优先，否则 `DSH_NODE_EXECUTABLE` + `ELECTRON_RUN_AS_NODE`）启动。
- [x] 真实 agent 验收：`mcode acp` 探针返回 4 个模型（M4 / M3.1-Flash / M3 两种 thinking），prompt 端到端 `end_turn: ok`；`qodercli --acp` 握手成功但 `session/new` 报 `Authentication required`（需 `qodercli` 登录或 `QODER_PERSONAL_ACCESS_TOKEN`）。`agents` 里 `qoder` 与既有 provider id 冲突，改用 `qoder-cli`。
- [x] Qoder 双发行版共存（0.1.8）：国际版 `@qoder-ai/qodercli`（bin `qodercli`，邮箱登录）与国内版 `@qodercn-ai/qoderclicn`（bin `qoderclicn`，手机号登录）同版本、不同账号体系，装成两条独立路由 `qoder-cli` / `qoder-cn`；`qoderclicn --acp` 实测 `initialize` 回 `agentInfo.name: qoder-cli-cn`。
- [x] 国内版登录后验收（0.1.9）：`qoder-cn` 目录从 `Authentication required` 变为 `count: 1`。两家 Qoder 的 `session/new` 都只发 `models.currentModelId`（`availableModels` 与 config option `options` 均为空），因此 `modelsOf` 区分三种来源 `models` / `current` / 无：`current` 只给一个可选条目且不抢模型控制权，切模型留在 agent 自己的 `/model`。
- [x] 设置页按 T3 Code 的 Providers 面板重做（0.2.0）：左侧路由列表（Codex + 每个 ACP 条目 + 添加提供方），右侧详情面板。Codex 面板有状态（版本/认证/host）、显示名称、用量访问开关、运行环境（可执行文件、`CODEX_HOME`、启动参数、环境变量），ACP 面板保留原字段。全部经同一次 revision 栅栏 mutation 写入。
- [x] 新增配置项 `displayName` / `codexHome` / `codexArgs` / `codexEnv` / `accountAccess`，并接进 `CodexProcess`（`extraArgs`、`env`、`CODEX_HOME`）。新路由 `GET /api/backend-bridge/providers` 只读被动取状态（`codex --version` 5 分钟缓存，不建 session、不启 MCP、不触登录）。
- [x] 设置写回验证（0.2.1–0.2.3）：`backend-bridge` 命名空间在宿主里确实被 serve（34 个命名空间、revision 可读、`user` 段可见）。写入被拒的真实原因是宿主只允许**声明为 volatile** 的配置字段运行时写入，报 `Config field "x" is not volatile`；`codexBin`/`displayName`/`codexHome`/`codexArgs`/`codexEnv` 已加 `.volatile()`。插件内部发起的写入另会撞上 `HMR transactions cannot be nested`（loader 事务不可重入），所以最终证明只能由页面点保存触发。
- [x] volatile 写入要在运行时生效：`loader/volatile-update` → `applyCodexConfig()` 就地刷新适配器 config，启动类字段变动则关闭 Codex 进程（下一轮用新的 bin/home/args/env 重开），ledger 记 `codex-config-applied`。
- [x] 顺带修掉一个真回归：未设置 `codexBin` 时，`any()` 字段投影会给出 `{}`，`which({})` 抛 `name.includes is not a function`，导致 **Codex 目录整体失败**；`resolveConfig` 现在只接受非空字符串（路径/名称类字段），目录恢复 8 个模型。
- [x] 设置写回**已跑通**（0.2.5）：页面点保存后值真正落盘到 profile `cordis.patch.yml` 的 `backend-bridge` 行（`displayName/codexHome/codexArgs/codexEnv/accountAccess` + 两条 `agents` 全在）。最后一处拒绝原因是 `accountAccess` 未标 volatile —— 宿主对一批 path op 全有或全无，一个键不合法整次 `settings-rejected`。宿主源码确认 `loader/volatile-update` 只在值真实变化时才 emit（`paths` 为空直接 return），所以"值没变 → 没有 `codex-config-applied` → 不重启 Codex 进程"是正确行为，不是漏钩子。
- [x] 对齐 T3 Code 交接的两处（0.2.6）：①工具活动进历史——`tool-call`/`tool-result` 渲染成 `Tool:/Input:/Tool output|failed:` 文本条目（输出只留尾部 2000 字符），带 `[Historical assistant; tool; item=…]` 前缀，永不作为可执行 tool 块；排序改为 T3 的两遍选取（最后 user → 最后 assistant → 首条 user → **最新一条活动** → 其余轮次新到旧 → 剩余活动新到旧）。②工作预留按实测释放——`thread/tokenUsage/updated` 的 `total.totalTokens` 按会话记下来，下一轮交接时 `usedTokens > 0` 即视为「原生会话会自己压缩」，预留归零（原来恒留 ≥16k）。
- [x] 省略项回查（0.2.7）：交接时把被丢掉的条目文本留在 `HandoffArchive`（每会话 400 条、每条 32k 字符，LRU 淘汰），新工具 `handoff_read({itemId})` 按 id 取回；coverage 里只在子进程真能碰到宿主工具时（Codex + `reverseTools`）才写「可以调 handoff_read」的提示，ACP 子进程没有工具通道，只列 id。工具对 host 自身 agent 也可见。
- [ ] 附件计价**未做，且有意的**：`turn/start` 的 input 只带 text，图片/文件根本没到 Codex；此时按 8192/4096 token 计价会为「子进程收不到的内容」扣预算，方向是错的。改成了可见性：带附件的轮次在 ledger 记 `attachments-not-forwarded`。要做计价必须先把图片转发（`input_image` + base64 + 按 `model/list` 的 `inputModalities` 门禁）一起做。
- [x] 附件真正转发（0.2.8）：接宿主 `attachments.readImage()`；Codex 侧发 `{type:'image', url}` data URL（**实测** CLI 0.174.0：`image`+`url` 接受，`local_image`/`image_url` 被拒，宿主自己报出变体列表 `text|image|localImage|audio|localAudio|skill|mention`），ACP 侧发 `{type:'image', data, mimeType}` 且只给声明了 `promptCapabilities.image` 的 agent；门禁用 `model/list` 的 `inputModalities`，丢弃一律记 `images-not-forwarded` 带原因；单图 4MB / 单轮 12MB；每张图按 8192 token 从交接预算里扣（`attachmentTokens`），文件仍记 `attachments-not-forwarded`（app-server 没有 file part）。
- [x] ACP 的模型/思考/图片三个门（0.2.9）：`session/new` 的 `configOptions` 里有 `thinkingEffort`（category `thought_level`，值 default/low/medium/high/xhigh/max），之前被「models 分支提前 return」吞掉了 —— 现在模型走 `session/set_model` 之后仍会 `session/set_config_option` 设强度。目录把 `efforts`/`defaultEffort` 报成 `reasoning`，把 `promptCapabilities.image` 报成 `inputModalities:['text','image']`（否则 DSH 自己会拒绝附件，提示「模型不支持图片」）。实测 mcode：`thinkingEffort` 存在，`set_config_option` 用 id 生效；`reasoning_effort`/`thinking`/`think_level` 都是 `-32602`。
- [x] 非原生路由的模型参数（0.3.0）：默认一律跟随 agent 官方值——ACP 侧从 `models[]._meta` 里取 `contextLimit`（MiniMax Code 报 400000/1M）、强度取 `thought_level`、图片取 `promptCapabilities.image`；Codex 侧名/图片强度取 `model/list`（它**不报**上下文窗口，故回退到配置的全局值）。新增 `modelOverrides`（volatile，空=官方）：`providerId → modelId → {contextWindow, maxOutputTokens, image, reasoningEfforts}`，合并只在 `lib/model-overrides.mjs` 一处，通过 `decorateAdapter` 同时作用于 composer 目录、回合和设置页。新增只读路由 `GET /api/backend-bridge/models` 返回 official / override / effective 三份值与 `applied` 列表；设置页 Providers 面板下方「模型」区有「获取模型列表」按钮，逐模型编辑，留空即官方。
- [ ] 说明：`maxOutputTokens` 对 Codex 只写进 `defaultMaxTokens`，`turn/start` 是否遵守该上限**未验证**（协议对未知字段不报错，probe 无法区分「被接受」与「被忽略」）；ACP 协议没有该字段，故它是 DSH 侧上限。
- [x] 参数来源如实标注（0.3.2）：`describeModels` 每行带 `contextSource`（`agent` / `plugin-default` / `override`），设置页上下文窗口占位符写成「数值 · 来源」。事实是：`model/list` **不报**上下文窗口，Codex 的 258400 是插件配置默认；MiniMax Code 的 400000/512000 是 agent 在 `session/new` 里报的**默认档位**，真机 1M 由 agent 自己的 `contextWindow` 选项（`512000`/`1000000`，`higher_usage`）提供。
- [x] 窗口覆盖会真正下发（0.3.2）：ACP 侧 `applyContextWindow` 用 `session/set_config_option {configId:'contextWindow'}` 推给 agent（不接受就记 `context-not-applied` + 原因/可选值）；两个适配器的交接预算都改用 `windowFor(model)`（覆盖优先，其次 agent 上报，最后配置默认）。
- [x] 可编辑字段收窄到「真的能下发」的（0.3.3）：`codex-native` 零可编辑字段（`model/list` 不报窗口、`turn/start` 没有窗口/输出开关），设置页对该路由只读展示官方值；ACP 保留 `contextWindow`（`session/set_config_option` 实测生效）、`image`（改的是我们发不发）、`reasoningEfforts`（改的是我们提供哪些档，选中仍走 `set_config_option`）。`maxOutputTokens` 全链路删除——两条 wire 都没有这个字段，违反「设置即生效」。
- [x] 视频检测：Codex 全部 8 个模型 `inputModalities: [text, image]`；ACP `promptCapabilities` 只有 `image`/`audio`/`embeddedContext`，**没有视频类型**，MiniMax `session/new` 全文 grep `video` 为 false。结论：无路由支持原生视频输入，视频只能当文件或抽帧。
- [ ] 仍缺（T3 Code 有）：`coveredRunOrdinals` 式的区间去重（我们用 delivered id 集合，等价）。
- [ ] 移植边界（有意不搬）：T3 Code 的 Effect 服务端/`packages/provider-*`/Registry 安装/自更新器不搬；只搬面板的信息架构与 Codex 环境字段。
- [ ] GUI 复核待用户刷新页面：设置面板左侧出现「智能体提供方」、Composer 只剩一个统一选择器、MiniMax Code 出现在选择器里。

---

## 6. 不做

画布 / DAG 引擎 / 评审环 / fan-out / paradigm 画布 / 模型选择器 UI / 跨机器迁移 / shadow home /
CLI 安装升级探测 / 摘要模型做 handoff / **换主控（新建会话 + handoff）** / `codex exec` 桥（已选 C，exec 不再需要）/
自己写 subagent provider（官方 `subagent_codex` 已覆盖那个位置）。

按需再说：
- 给 `dsh-workflow-canvas` 的 `provider:'spawn'`（`index.js:206`）加外部 CLI provider 选项。
- WAL 账本（OmO `mass ulw` 的 26 事件 seq 可重放设计）。
- `agy` 的 app-server adapter（同构，agy-link 已经是 LLM adapter 了，可参考其 `adapter.ts`）。

---

## 7. 风险与未验证

**已实测**（probes）：`codexHome` 未被覆盖、13 个 MCP 启动、`inject_items` 模型可见、持久 thread + resume、
每轮覆盖 4 个字段、item 形状、tokenUsage 形状、失败在 `turn.completed.turn.error`。

**未验证**：
- 审批服务端请求：`item/commandExecution/requestApproval` 已真机捕获并验证；file/permissions/user-input 已用假 server 覆盖；`mcpServer/elicitation/request` 已用假 server 在 wire 层覆盖（含 `turnId: null`），**真实 MCP server 的 payload 仍未捕获**。
- `outputSchema` 已定位：旧探针在同一 active thread 上连续 `turn/start`，Codex 把后续请求当作 steer 并比较 schema；插件传输字段已接，stock host 请求生产方仍未暴露。
- `item/reasoning/*`、`item/commandExecution/outputDelta`、`item/fileChange/outputDelta`、`turn/plan/updated`、`turn/diff/updated` 形状。
- `turn/steer` / `turn/interrupt` / `thread/fork` / `thread/compact/start` 行为。
- `item/tool/call` 已在 0.174.0 真机验证请求/应答形状；旧版 Codex 的 dynamicTools 兼容性未验。
- ACP 可执行智能体：真实 SDK + 假子进程已验证；真实 `agy acp` 等外部进程、Windows `.cmd` 入口、ACP v2、终端/fs client capabilities、elicitation、原生 resume 未验证。
- `model/list` 已在真实 Codex 0.174.0 验证；`listModels` 直接使用该目录，不再有硬编码回退。
- `approval/request` 直连可行性（需 open turn + live agent）。
- 本机 DSH 0.2.2-rc.5 与所读源码 0.2.3-alpha.3 的差异：asar 内已确认有 `prepareCall` / `AdapterRegistrationHandle` /
  `attributionHeaders` / `resolveModelInfo` / `imageRequestPricing` / `providerRetryPolicy` / `snapshotJsonValue` / `EMPTY_RESPONSE`；
  但 `isModelInCatalog` 在安装包内 grep 命中 0 次（可能压缩改名）→ GUI 门禁行为**未验证**。
- Codex 桌面插件（github/notion/gmail、documents/spreadsheets/presentations/pdf、computer-use、chrome、ars-codex、ppt-master、pacer-hooks 共 14 项）在 app-server 里是否可用；实测只确认了 `codex_apps` 连接器与 `~/.codex` stdio MCP。
- agy 多次切换后 binding 稳定性（agy-link 的 `clearStaleFamilyModelBindings` 只清同族不同模型）。
- `agent-instructions` 在 profile 里关闭（原因未查）→ `~/.codex/AGENTS.md` 不进 DSH 会话（但 Codex 侧 `instructionSources` 实测已加载它）。
- 「oeca」未找到同名项目；历史会话里写的是 **orca**（stablyai/orca）。

**额度**：探针期间 Codex 5h 额度一度到 90%。开发期端到端验证要控量：单轮最小提示约 2.4 万 token；
带 AGENTS.md + 13 个 MCP 描述会到 16 万+。**优先用 `scripts/test-mapper.mjs` 喂 jsonl 测映射，不花额度。**

## 2026-12-10 · ACP 插队（live steer）与 T3 的差距

T3 Code 把插队做成适配器一等能力：`ProviderAdapter.steerTurn` 是**必填**方法，
`ProviderTurnControlService.steer` 拿着活的 `providerTurnId` 直接回调适配器
（Kiro 调 `_session/steer`，Fx/Antigravity 在轮次进行中再发一次 `session/prompt`），
宿主前端只在 provider 声明 `supportsActiveSteering` 时才提供插队。

DSH 宿主没有这条通道：`steer()` 只是把消息塞进当前 step 的 `next-step` 收件箱，
适配器接口只有 `stream()`，从不被 mid-turn 回调。所以插件侧实现如下：

- `AcpAdapter.steerLive(sessionId, text)`：仅当 agent 在 `initialize._meta` 里广告
  `mcode/session/steer`（MiniMax Code 的形状）且该会话正在跑时调用，
  参数 `{sessionId: remoteSessionId, text}`，返回 `{turnId, mode:'steered'}`；
  任何失败都记 ledger 并返回 false，绝不抛出。
- `lib/index.js` 订阅 `agent/inbox/inserted`（插队瞬间触发），过滤 `next-turn`
  与非用户来源后转发给 `steerLive`。
- **默认关闭**（`liveSteer: false`）：宿主仍保留 `next-step` 里的副本并为它再跑一步，
  因此同一条文本可能被回答两次。等宿主提供 `steerTurn` 钩子或允许消费收件箱副本，
  再默认打开。

## 0.5.5 · agent 权限跟随 DSH + 审批卡片结构化

之前 ACP agent 的权限与 DSH 的权限选择器完全脱钩：qoder-cn 的
`modes.currentModeId` 一直是 `default`（每次工具调用都问），所以即使 DSH 选了
「完全权限」，每条命令仍会弹审批卡。现在两层都接上了：

- `lib/index.js` 抽出 `permissionForSession(sessionId)`，读宿主生效的两个旋钮
  （`sandboxPolicy.resolve({session}).mode` 与 `approval.overrideOf(session)`），
  同时喂给 Codex 原生路由和 ACP 路由。
- `AcpAdapter.applyPermission(state)` 在每轮开始时把宿主档位映射成 agent 的模式：
  `danger-full-access + never` → `yolo`（qoder）/ `permissionMode: bypassPermissions`
  （minimax，走 `session/set_config_option`）；`workspace-write` → `acceptEdits` /
  `auto`；`read-only` → `dontAsk` / `default`。模式 id 取自 `session/new` 的
  `modes.availableModes`，没有标准 modes 的 agent 退回权限类 config option；
  映射不到就记 `acp-permission-mode-unavailable`，不动 agent 自己的设置。
- `handlePermission` 直接按档位结账：完全权限 → 选 `allow_always`，**不出卡**；
  只读 → 变更类（`execute`/`edit`/`delete`/`move`）直接拒绝、读取类直接放行，
  都不出卡；其余才提问。全部记 `acp-permission-auto`。
- 卡片内容改由 `describeToolCall(tool, agentName)` 生成：标题是
  「允许 <agent 名> 运行命令？」这类短句，正文按「命令 / 说明 / 文件 / 地址 /
  超时 …」逐块列出，未知字段单列一行，**不再 dump 原始 JSON**，也不重复命令。
  长值截断到 800 字符并注明原长。

## 0.5.8 · ACP 路由实时流式

之前 ACP agent 的整轮输出都要等任务结束才一起出现：`streamWithAgent` 先
`await session/prompt`（这个请求到整轮结束才返回），再 `yield* queue`。
`ChunkQueue` 本身是实时唤醒的，通知到达时就推进队列了，但没人在跑的时候消费，
于是所有 `text-delta` / `reasoning-delta` / 工具块都堆在数组里。Codex 原生路由
没有这个问题，因为 `turn/start` 一开始就返回，随后 `driveSpan` 边跑边读。

T3 Code 的做法（`packages/provider-acp/src/server/AcpSessionRuntime.ts`）是把请求
和事件流解耦：`session/prompt` fork 成独立 fiber，`session/update` 到达即
`Queue.offer` 进 unbounded `eventQueue`，消费端 `Stream.fromQueue(eventQueue)`
边到边推，prompt 结果用 `joinPrompt` 单独等。

现在 ACP 路由同构：prompt 请求放后台跑，`.then` 里补 `finish` / ledger /
`delivered`，立刻 `yield* queue` 实时吐；队列关闭后收尾。消费者中途放弃时补发
`session/cancel`，不让 agent 空跑。回归测试 `scripts/test-acp.mjs` 用
`ACP_TEST_HOLD_PROMPT` 让假 agent 先发 chunk 再挂住这一轮，断言第一个 delta 在
prompt 返回前就能读到。

## 0.5.9 · 宿主请求不再套 handoff 预算

宿主会用自己的请求走同一条路由（标题、压缩）。压缩请求的结构是「整段会话 +
一条摘要指令」，和真人提问一模一样，宿主也不在消息上写 `source`，所以之前
空闲时来的压缩请求会被当成对话：`buildInjection` 按 `delivered` 过滤掉已投递
历史，再套 16k token / 64KB 的 handoff 预算，agent 实际只看到被裁剪过的一段，
摘要自然漏内容；宿主自己那套分级缩减（丢旧轮次、按比例重试）也被绕过了。

- 旁路判定补上「末尾 user 消息是不是宿主自己的指令」：宿主压缩指令有三句固定
  开头（`You MUST summarize the conversation above` /
  `Update the existing checkpoint in the conversation above` /
  `The previous response did not fill in the required summary template`），
  加上原有的 `purpose`、并发调用、「没有真人提问」三条。
- 旁路请求改走 `hostPrompt`：整段历史原样发出，不套 handoff 预算、不带
  `Context coverage` / `Omitted ids`，末尾指令去掉 `[Historical …]` 前缀，
  `options.system` 前置，也不写 `delivered`。
- 每次请求记一条 `acp-request`（`side` / `purpose` / 消息数），用来核对判定。
- 回归测试断言 120 轮历史（>64KB）全部到达 agent；把预算改回 64KB 时只有
  73 轮能到，测试会失败。

Codex 原生路由不受影响：会话就在 thread 里，压缩请求不需要重新注入历史。

## 0.5.10 · 子 agent 分派的两个观测点

agent 把任务分给子 agent 后 `session/prompt` 就返回 `end_turn`，我们随之关流，
DSH 这一轮结束；子 agent 之后完成时推来的 `session/update` 进不了已关闭的流。
要判断该走「压住轮次」还是「缓存重放」，得先知道两件事：prompt 返回时 agent
有没有留下没关的工具调用，以及轮次结束后它到底还推不推。

- `acp-turn` 增加 `openTools`：prompt 返回那一刻仍非 `completed` / `failed` 的
  tool_call（`id` / `status` / `name`）。分派给子 agent 并等待的轮次会留下一条。
- `acp-update-outside-turn` 补齐内容：`update` 类型、`toolCallId`、`status`、
  `title`、文本前 120 字，以及 `sinceTurnMs`（距这一轮 settle 多少毫秒）。
  判定从「没有当前轮次」放宽到「没有当前轮次**或** mapper 已 finish」——prompt
  已返回但 `state.current` 还没清空的那个窗口里到达的更新，之前是被静默丢掉的。
- 轮次结束后持续流式会灌爆 ledger，所以每个会话只记前 20 条，超出后记一条
  `acp-update-outside-turn-capped`（带条数）。
- 回归测试（`scripts/test-acp.mjs`）：假 agent 留一个 `in_progress` 的 tool_call
  不关，断言它出现在 `acp-turn.openTools`；再让假 agent 在 prompt 返回后推一条
  `agent_message_chunk`，断言 `acp-update-outside-turn` 记到了内容和延迟。

顺带修设置页：保存成功后重新拉一次 `/models`。官方/已覆盖标签和官方数值都来自
这个路由，不重拉的话刚保存的覆盖值要等手动点「获取」才显示出来。

## 0.5.11 · 子 agent 分派：压住轮次 + 迟到更新重放

13:13 那次实测确认了断点：qoder-cn 在我们那一轮 settle 之后又推了 74 条
`session/update`，全部被丢掉，DSH 那边这一轮已经结束。T3 Code 的做法是三层
（会话级事件队列不随 prompt 结束、`deferFinalizeForBackgroundWork` 压住轮次、
`enablePostSettleContinuation` 结束后唤醒），我们能照搬前两层，第三层减掉自动
run——DSH 只有用户发消息才会开新一轮。

- **压住轮次**：prompt 返回 `end_turn` 时如果还有 tool_call 非
  `completed` / `failed`，先不关流，记一条 `acp-turn-deferred`（带 `openTools`），
  继续等。收尾条件是「工具都关了且静默 3 秒」或「到 2 分钟上限」；
  `acp-turn` 增加 `heldMs` 记录压了多久。
- **迟到更新缓存**：轮次真正结束后到达的 `session/update` 进 `state.late`
  （上限 200 条 / 64KB，超出记 `acp-late-buffer-capped`），下一轮开头重放，
  并在 reasoning 里先写一行 `[acp background] N update(s) arrived after the
  previous turn ended`，ledger 记 `acp-late-replay`。
- **插队**：`steerLive` 走 agent 自己 advertise 的 `mcode/session/steer`
  （`initialize._meta['minimax-code/extensions'].methods`），宿主
  `agent/inbox/inserted` 命中本路由会话时立刻投递；没 advertise 的 agent 一个
  请求都不发。

## 0.5.12 · 插队不再答两次，默认开启

宿主把插队消息留在 `next-step`，当前 step 结束后还会为它再跑一步，所以 agent
会被同一句话问两遍。0.5.11 的 `liveSteer` 因此默认关闭。

- 插队成功后把消息 id 写进 `state.delivered`（后续那一步不会再把它当历史注入），
  并在 `state.steered`（上限 20 条）记一条；本轮里 agent 只要推了
  `agent_message_chunk`，这条就算已回答。
- 后续那一步进来时，如果它最新的 user 消息就是一条已回答的插队消息（先按 id，
  再按文本兜底），不再调 agent，直接回一句说明并 `finish`，ledger 记
  `acp-steer-deduped`。条目用完即删，之后同样文字的消息照常提问。
- `liveSteer` 默认改为开启（`liveSteer: false` 关闭）。
- 回归测试：假 agent advertise 扩展并压住 prompt，插队后让它在轮次内回一句，
  断言宿主那一步只拿到说明、`session/prompt` 只发了一次；把去重关掉时测试失败
  （agent 真的又答了一遍）。

## 0.5.13 · 空闲关闭不丢缓存 + prompt 返回后的观察期

0.5.11 的两层还剩两个缺口。

**空闲关闭会把还在干活的子 agent 杀掉。** `acpIdleShutdownMs`（默认 10 分钟）从
轮次结束就开始倒计时，迟到的 `session/update` 不会重置它：子 agent 跑超过 10 分钟
时会话被关、进程被杀，`state.late` 里的缓存也一起丢。

- 迟到的 update 到达时重置倒计时（只在没有活跃流时）。
- 倒计时到点时跳过 `state.late` 非空的会话，等下一轮重放后再按正常规则关闭。

**agent 返回前就把分派 tool_call 标成 completed、之后才汇报时压不住。** 13:13 那次
迟到 23 秒，属于这种形状。

- prompt 返回 `end_turn` 且没有未完成 tool_call 时，再观察 `acpSettleGraceMs`
  （默认 1000ms）。窗口内有 update 到达就按压住轮次的规则收尾（无未完成 tool_call
  且静默 3 秒，或 2 分钟上限），ledger 记 `acp-turn-kept-alive`（带
  `sinceResolveMs`）；窗口内没有 update 就照常收尾。
- 代价是每个正常轮次多等 1 秒；`acpSettleGraceMs: 0` 关掉观察期。

回归测试两条，各自把实现关掉后确认失败：grace 关掉时那条 update 落到轮次外；
空闲关闭不跳过有缓存的会话时，会话在倒计时后被关掉。


## 0.5.14 · 外部 agent 的子智能体可见 + 审查项 1–4

### 先探了一次协议面

用原始 JSON-RPC 驱动真实 agent（临时脚本，不在仓库里）：

- **MiniMax Code**：`initialize._meta['minimax-code/extensions'].methods` 里有
  `mcode/session/delegation/{get,stop,message,transcript}`，并且有推送通知
  `mcode/session/delegation_update`。`delegation/get` 返回
  `{snapshot:{rootSessionId, members:[{sessionId, parentSessionId, agentName, task,
  status, createdAtMs, updatedAtMs}]}}`，成员状态会从 `running` 变到 `completed`；
  `delegation/transcript {sessionId, targetSessionId, limit}` 返回子会话自己的
  ACP update 列表（`user_message_chunk` / `agent_message_chunk` / `tool_call`）。
  通知只在客户端声明 `clientCapabilities._meta['minimax-code/extensions'] =
  {version:1, notifications:true}` 时才推（开关读的是 `clientCapabilities`，
  不是 initialize 根上的 `_meta`）。已验证 Qoder CLI CN 容忍这个声明。
  另外：minimax 的后台分派（`run_in_background: true`）里，父 tool_call 会在子
  agent 还在跑时就标成 `completed`，所以状态必须以快照为准。
- **Qoder CLI CN**：没有这个扩展。子 agent 就是一个 `tool_call`
  （`_meta.qoder.toolName === 'Agent'`，`rawInput` 里有 `description` / `prompt` /
  `subagent_type` / `run_in_background`），没有子会话 id，也没有转录。

### 做了什么

- 适配器维护一张分派登记表（按 DSH 会话，进程关掉后仍在）：
  - 快照路径（agent advertise 了 `delegation/get`）：成员状态、起止时间、子会话 id
    来自 agent 自己的快照，`delegation_update` 到达即更新；轮次收尾时再拉一次。
  * tool_call 路径（通用回退）：按 agent 自己报的东西识别——vendor `_meta` 里的
    工具名、`rawInput` 里的 `subagent_type` / `agent_name` 等键、或
    `agent|task|delegate|subagent` 开头的工具名 + `prompt`——不写死任何 agent id。
    关闭帧常常只带结果，所以已登记的 tool_call 之后按 id 继续更新。
  * 快照成员按子会话 id 或相同 task 文本认领对应的 tool_call 记录，两者合成一条。
  * 只有一个分派在跑时，会话上其它 tool_call 记为它的活动（上限 20 条）。
- 新路由 `GET /api/backend-bridge/subagents?sessionId=`（列表，读取前先向 agent 拉
  一次快照）与 `&id=`（按需读子会话转录；agent 没有该能力或会话已关时返回
  `{available:false, reason}`）。
- 客户端注册 `conversation.session.header.actions.subagent.footer`（`kind: 'list'`，
  `scope: 'session'`，渲染在宿主会话头部的子智能体下拉里）：每行显示
  「创建它的 agent → 子智能体」、状态、是否后台；点开看 prompt、结果、观察到的
  工具调用，能读转录的 agent 还能展开子会话本身。有运行中的子智能体时每 3 秒刷新。
- 轮次内画一张 `[acp subagent]` 卡片（状态变化时），走已有的 reasoning 通道。
- 空闲关闭跳过仍有 running 子智能体的会话（转录就在那个进程里）。

### 审查项 1–4

1. `window.addEventListener('focus', refresh)` 把事件对象当成 provider，focus 触发
   的刷新永远请求一个不存在的账号，还占着 in-flight 槽位吞掉真正的刷新 → 改成
   `() => refresh()`。
2. `/api/backend-bridge/agents` 每次请求都跑一遍 `modelCatalog()`，而客户端在每次
   窗口 focus、可见性变化、打开选择器时都拉 → 加 3 秒 TTL。
3. `state.delivered` 只增不删；会话现在可能长期常驻 → 每次 `buildPrompt` 后按当前
   请求里的消息 id 裁剪。
4. `AcpMapper.tools` 整轮保存合并后的完整 tool 对象（含 `rawInput` / `rawOutput` /
   `content`）→ 工具收尾上报后只留 `toolCallId` / `status` / `title` / `kind`。

回归测试：tool_call 分派（创建者、类型、状态、结果、活动归属、轮次卡片）、快照
分派（快照覆盖已关闭的 tool_call、状态推送、转录按需读取、未知 id）、客户端卡片
与面板（行、展开、读转录）。15 套件全绿。

## 0.5.15 · Codex 0.175.0 保留 `mcp__` 前缀 → 反向工具过滤

### 现象

切到 Codex 直接失败：`dynamic tool name is reserved:
mcp__codex-artifact__artifact_session_run`，宿主重试 5 次全是同一个错。ledger 里
最后一次成功的主轮 codex 停在 12-08，之后只有 `reverse-tools-ready`，没有
`thread-start`；`side: true` 的旁路请求还能过（旁路不带 `dynamicTools`）。

### 原因

Codex CLI 12-10 17:24 从 0.174.0 升到 **0.175.0**，新增动态工具名校验：空名、
重复、空白、字符集 `^[a-zA-Z0-9_-]+$`、长度上限 128，以及**保留名**——
`mcp__` 前缀保留给它自己的 MCP 工具。报错来自 Codex 本身，不是 DSH 也不是插件。

用 214 个真实工具名逐个过 0.175.0（临时探针，不在仓库里）：只有 `mcp__` 前缀
被拒，**160/214**，其余 54 个全过；扁平工具名和 namespace 里的工具名都查前缀。

### 做了什么

`resolveTools` 在 `thread/start` 之前过滤掉名字以 `mcp__` 开头的宿主工具，
`reverse-tools-ready` 多记一个 `dropped` 计数。不改名、不做反向映射——Codex 自己
的 MCP 工具就叫 `mcp__<server>__<tool>`，改名保留会让模型同时看到两套同名工具。

代价只有 `mcp__codex-artifact__artifact_session_run`（生成/编辑 Excel、PPT 工件的
`@oai/artifact-tool`）在 Codex 侧不可用；搜索/文献/SolidWorks 等 MCP 能力由 Codex
自己的 server 提供，Codex 那套还更全（solidworks `SW_MCP_DISCOVERY=full` 暴露 69
个工具，DSH 侧只有 3 个发现入口；zotero / paper-search 的 env 也更完整）。

回归测试：`test-toolcall.mjs` 新增一例——`mcp__*` 不进 `thread/start`、`dropped`
计数正确；关掉过滤后两条断言都失败。

## 0.5.16 · 镜像工具按勾选 + 设置页

### 需求

`reverseTools` 是个总开关：打开就把当前 Agent 的全部宿主工具镜像给 Codex。用户要
按工具勾选，勾中的才镜像；并问其他 agent（ACP 可执行 agent）能不能也接宿主工具。

### 其他 agent 能不能接宿主工具

今天**一个都接不到**。`session/new` 的 `mcpServers` 在两处硬编码为 `[]`
（目录探测与真实会话），agent 的 `agentCapabilities.mcpCapabilities`
（`{http?, sse?, acp?}`）从未被读取、也从未进过账本，插件里没有任何 MCP server
实现，依赖里也只有 `@agentclientprotocol/sdk`。协议上通道是有的（`mcpServers`
支持 stdio / http / sse），但三个 agent 实际声明什么没有任何证据（`qoder-cli`
连握手都没成功过）。所以 ACP 侧是独立的一块：先探一次（读 `mcpCapabilities` +
传一个最小 stdio server），探明后再手写 stdio MCP server 转发
`tools/list` → `tools.schemas`、`tools/call` → `tools.execute`。本次不做。

### 做了什么

- 新配置键 `reverseToolsExcluded`（**volatile**）：存**排除名单**而不是白名单。
  工具集每天在漂（账本里 12-10 是 223 个、12-11 是 214 个），白名单会静默丢掉
  新出现的工具。UI 仍是一行一个勾选框：取消勾选＝加进名单。
- `resolveTools` 在 `mcp__` 前缀过滤之外再按名单过滤；`reverse-tools-ready` 多记
  `droppedMcp`（前缀过滤数）与 `excluded`（本次实际命中的名字）。
- 新路由 `GET /api/backend-bridge/host-tools`：回合外 resolve 一次宿主工具集
  （agent 取 `agents.currentInitiator()`），自己负责 `dispose`，30 秒 TTL、
  `?refresh=1` 绕过，回 `{name, description, source, mirrorable}` +
  `reverseTools` / `excluded`。schema 没有来源字段，分组只能靠
  `mcp__<server>__<tool>` 的命名解析。记 `host-tools-enumerated`。
  不复用 `resolveTools`，免得设置页的枚举在账本里伪装成一次回合。
- 设置页在原生路由面板里加一个分组：按来源分组的勾选列表（复用
  `dshbb-toggle` / `dshbb-checkbox`）、全选 / 全不选 / 刷新，`mcp__*` 行禁用并说明
  原因；勾选走同一个 draft + `form.mutate(ops, revision)` 保存流程。

因为键是 volatile，保存后经 `loader/volatile-update` → `applyCodexConfig` 进到
运行中的 adapter，**不用重启 DSH**；放行集合变化由 `ensureThread` 的 `toolKeyOf`
比对自动触发线程重建。

已知限制：点「全不选」后，宿主日后新增的工具会默认镜像。

回归测试：`test-toolcall.mjs` 新增两例（排除项不进 `thread/start`、账本字段、
重新勾选触发 `thread-tools-changed`；`/host-tools` 的分组、禁用标记、回显与
dispose），`test-client.mjs` 新增一组（勾选行渲染、`mcp__` 行禁用、取消勾选与
全不选写入的 ops）。15 套件全绿。

## 0.5.17 · 设置页的工具列表取自上一轮镜像

### 问题

0.5.16 的 `/host-tools` 用 `agents.currentInitiator()` 取 agent，两个前提都不成立：

- 宿主契约是「只在 initiator 边界内返回值，边界外是 `undefined`」，而设置页的一次
  fetch 不在任何边界里 → 面板显示「请先打开一个会话」。
- 就算有边界，initiator 也可能是**别的路由**的 agent。账本里 5 次成功枚举
  （12:27–12:34）全部 `count: 2`，而那几分钟正在跑 qoder-cn 的 ACP 回合
  （`acp-permission-auto` 密集出现）：initiator 是 ACP agent，它自己的作用域里只有
  2 个工具（`session/new` 的 `mcpServers` 是 `[]`）。真实 Codex 回合解析出来是 214 个。

### 做了什么

- `CodexNativeAdapter.resolveTools` 在 resolve 成功后记一条 `toolScopes`
  （`{agentId, modelSelection}`，最近优先、去重、上限 8 条）。`modelSelection` 与该
  回合传给 `tools.resolve` 的完全一致（provider / model / reasoningEffort），所以
  `when` 条件（如 `web_search` 的 `searchReady(provider)`）判定结果与真实回合相同。
- `/host-tools` 改为：按 `toolScopes` 由近及远找**仍存活**的 agent（`agents.get`），
  用那一轮的 `modelSelection`；一个都没有才退回 `currentInitiator()`；都没有回
  `reason: 'no-agent'`。账本 `host-tools-enumerated` 多记 `source`（`last-turn` /
  `initiator`）与 `agentId`。
- 文案改成「先在该路由下跑一轮对话，再点刷新」——原来的「请先打开一个会话」是错的。

子智能体回合若走本路由，也可能成为最近一条作用域；设置页只是预览，真实放行集合仍
按每回合现算。

回归测试：`test-toolcall.mjs` 的 `/host-tools` 用例新增两例（无回合时取上一轮镜像的
agent 及其 `modelSelection`；无存活 agent 时回 `no-agent`），并验证去掉 `toolScopes`
后第一条断言会失败。15 套件全绿。

## 0.5.18 · ACP 侧宿主工具镜像（streamable HTTP MCP）

### 需求

「让其他 agent 使用自己原有的以及镜像过去的工具」——0.5.16 的勾选只对 Codex 生效，
ACP agent 的 `session/new` 里 `mcpServers` 一直是硬编码 `[]`，一个宿主工具都拿不到。

### 先探了一次传输面

`session/new.mcpServers` 是 ACP 里**唯一**的工具注入通道（没有 Codex 那种按回合的
`dynamicTools`）。`McpServer` 在 SDK（`@agentclientprotocol/sdk@1.4.0`）里是 4 路 `anyOf`：

| 传输 | 形状 | 前置条件 | 实测 |
|---|---|---|---|
| stdio | `{name, command, args, env}` | 规范写死「All Agents MUST support」 | 三家都通，工具真被调用 |
| http | `{type:'http', name, url, headers[]}` | `mcpCapabilities.http === true` | 三家都通，工具真被调用 |
| sse | `{type:'sse', name, url, headers[]}` | `mcpCapabilities.sse === true` | 未测（用不上） |
| acp | `{name, serverId}`，走 ACP 自身通道 | `mcpCapabilities.acp`，规范标 UNSTABLE | 不可用：两个 agent 都只声明 `{http:true, sse:true}` |

实测（2026-12-11 21:28–21:31 stdio；2026-12-12 00:21–00:22 http，产物在 `/tmp`，
没进仓库）得到四条实现约束：

- **MiniMax 懒加载**：`session/new` 之后 0 请求，第一次 prompt 才连 server；调用路径是
  `tool_search` → `run_code`（`tools["mcp__<server>__<tool>"]`）。
- **Qoder 立刻加载**：`session/new` 后马上连，且先发一个非标准的 `server/discover`
  （不带 session id，声明 MCP 协议版本 `2026-07-28`），回 `-32601` 它照常继续
  `initialize`；调用路径是 `mcp_get` → `mcp_call`（`rawInput = {toolName, arguments}`）。
- **两个 agent 都会开一条 `GET /mcp` 的 SSE 流**，回 405（`no server-initiated stream`）
  它们照常继续——不用实现 server 主动推送。POST 的 `Accept` 是
  `application/json, text/event-stream`，回纯 `application/json` 即可；通知回 202；
  `Mcp-Session-Id` 由 server 发、agent 会带回来。
- **Qoder 对 MCP 工具调用发权限请求**（`allow_always` / `allow_once` / `reject_once`），
  MiniMax 不发。`qodercli` 这条路由本机没装（`spawn ENOENT`）。

选 HTTP 而不是 stdio：少一整套子进程生命周期（spawn / 孤儿 / cwd / env / 崩溃重启），
`tools.execute` 直接在插件进程里调。代价是必须校验 token——server 跑在 `127.0.0.1`
随机端口上，本机任何进程都能打。

### 做了什么

- 新增 `lib/acp/mirror.mjs`（`ToolMirrorServer`）：插件进程内起一个 loopback server，
  每个 ACP 会话一个 scope，scope 的 URL 里带 id，请求头带随机 token
  （`timingSafeEqual` 校验，不匹配 401）。实现 `initialize` / `ping` / `tools/list` /
  `tools/call`；POST 收单条或批量 JSON-RPC，通知回 202，GET 回 405，DELETE 回 204。
- `tools/call` 桥到宿主 `tools.execute`，带该会话自己的 agent 与 `toolSet`；结果转成
  MCP content，`additionalContexts` 追加，`concluded` 的工具追加一句「用这个结果收尾」。
  每次调用记 `acp-mirror-call`（name / durationMs / success / error）。
- 放行集合：宿主工具里去掉全部 `mcp__*`（agent 自带的 MCP server 已经提供，镜像过去
  是重复）+ `reverseToolsExcluded` 黑名单。`acp-mirror-ready` 记 `tools` / `dropped` /
  `excluded`。
- 适配器：`mcpServers` 由硬编码 `[]` 改为按开关生成；开关是 `reverseTools === true`
  （与 Codex 同一个开关、同一个勾选集合），并且 agent 必须声明 `mcpCapabilities.http`。
  不满足就记 `acp-mirror-unavailable`（`agent-has-no-http-mcp` / `no-agent` /
  `tools-unavailable`）并照常跑——agent 只是用不到宿主工具。
- 勾选集合变了 → `mirrorKey` 变 → 重开 ACP 会话（`acp-session-stop reason:
  mirror-changed`）：agent 只在 `session/new` 读一次 MCP server。会话关闭时释放 scope
  （abort + `toolSet.dispose()`）。
- 权限跟着宿主走：Qoder 对镜像工具发权限请求时，适配器识别 `mcp__dsh-host__*` 直接
  放行（`acp-permission-auto reason: dsh-host-tool`），真正的判定在 `tools.execute`
  里由宿主自己的工具权限完成，不再弹第二张卡。

### 未验证

- 真实 agent 的 header 名大小写 / 多条 header 没逐家验（探针只确认 token 到了）。
- MiniMax 懒加载下改勾选是否下一轮生效没验；Qoder 必须新会话（已实现）。
- agent 自带一个同名 `dsh-host` server 时会撞名（未处理）。
- 镜像过去的工具与 agent 自带工具同名（例如两边都有 `todo_write`）时模型选哪个没验。

回归测试：`scripts/test-acp-mirror.mjs`（server 单测：token、scope、405/204/202、
`tools/list` 与 `tools/call`）；`test-acp.mjs` 新增 4 例（镜像生效与放行集合、无 http
能力、勾选变化重开会话、镜像调用的权限请求）。

## 0.5.19 · agent 自己的计划进宿主 + 后台工作压住轮次

### 需求

- 「其他 agent 任务清单（计划）能不能同步到 dsh 的界面上或者以相同的视觉形式显示」
- 「子 agent 运行的时候会话就结束了…能不能改成还有子智能体工作的时候会话不结束或者有
  提示，子智能体工作完，会话传回来就自动显示处理」

### 先探了一次

2026-12-12 01:53–02:01，三个 agent 各跑两个 prompt（产物 `/tmp/dsh-acp-bg-plan-probe.json`，
没进仓库）：① 用自己的 todo/plan 工具写三项 + 起一个 45 秒后台命令 + 立刻结束轮次；
② 起一个后台子智能体 + 立刻结束轮次。prompt 返回后继续听 60 秒。

| | minimax-code | qoder-cn / qodercn |
|---|---|---|
| 计划 | 不发 `plan`；用 `todowrite` 工具调用，`rawInput.todos[{content,status,priority}]` | 发标准 ACP `plan` 更新（`entries[{content,priority,status}]`），每加一项整表重发 |
| 后台命令 | `bash` + `rawInput.run_in_background: true`，tool_call 立刻 completed；之后没有迟到更新（要自己 `task_output` 查） | `Bash` + `run_in_background: true`，tool_call 立刻 completed；约 44 秒后推 `agent_message_chunk`「The background command finished (exit code 0)」 |
| 后台子智能体 | `task` 工具 + `task_output` 轮询（探针没声明 delegation 扩展，所以没有状态推送） | `Agent` 工具（`kind: think`，`_meta.qoder.toolName: Agent`，`rawInput.run_in_background: true`），tool_call 立刻 completed；prompt 返回约 3 秒后推 `agent_message_chunk`「The sub-agent finished: …」 |
| 轮次 | 两个 prompt 都 `end_turn` | 同左 |

三条结论：

- **Qoder 的后台结果会迟到推回同一 session**，但那时轮次已经结束 → 现状是缓存到下一轮
  重放（`acp-update-outside-turn` + `acp-late-replay`），用户看不到。
- **两边发射时都带 `run_in_background: true`**，这是通用的「有后台工作」信号，不用按
  agent 写死。
- Qoder 的 `plan` 是标准 ACP 更新，而适配器原来直接丢弃（mapper 的 `switch` 没有
  `plan` 分支）。

### 做了什么

计划同步（`lib/acp/adapter.mjs`）

- `planTodosOf(update)`：ACP `plan` 的 `entries` 或工具调用的 `rawInput.todos` →
  宿主 `todo_write` 的形状（整表、content 去空白、重复项丢弃、第二个 `in_progress`
  降级为 `pending`——宿主默认只允许一个）。
- `queuePlan` / `writePlan`：内容没变不重复写（Qoder 每加一项就整表重发）；按会话串行
  写；用 `tools.execute({calls, agent})` 直接调宿主 `todo_write`，**不带 toolSet**——
  宿主 `executable()` 的文档写明无条件注册的工具在模型步骤外也能执行，`todo_write` 就是
  这种。`todo_write` 的 `execute` 往会话追加 `todo/write`，DSH 用自己的 `todos` 投影渲染，
  类别归到 `plan`；是否同时出现工具调用卡片没验。
- 镜像过去的宿主 `todo_write` 调用不重复写（`isMirroredToolCall`）。
- 账本：`acp-plan-synced`（count）/ `acp-plan-failed`。

后台工作压住轮次

- `backgroundLaunchOf(update)`：任何 `rawInput.run_in_background === true` 的工具调用
  记进本轮的 `current.background`。
- prompt 以 `end_turn` 结束且 `current.background` 非空 → 记 `acp-turn-held-for-background`，
  并给一条提示「后台任务仍在运行，本轮保持打开；结果回来会直接显示在本轮。」（同时是
  子智能体时已有 `acp-turn-held-for-subagent` 的提示，不重复）。
- 释放条件：agent 报告后安静 3 秒（`DEFERRED_QUIET_MS`）就结束；一直不报告则
  `backgroundIdleMs`（默认 90 秒）后放掉；硬上限 10 分钟。
- 没有状态通道（`state.delegationMethods === null`）的后台子智能体记录，释放时按
  「报告过 → completed / 没报告 → stopped」收尾（`closeBackgroundDelegations`），否则记录
  永远停在 running，会话永远不会空闲关闭。
- 迟到更新仍然进 `state.late` 下一轮重放，兜底不变。

顺带补了一个观测缺口：prompt 被 agent 自己拒绝时（这次是 qoder-cn 的
`inference.remoteChatStream failed (403): Daily allowance exhausted`），原来账本里什么都
没留下——`acp-turn` 只在 `finalize` 里记。现在失败路径记 `acp-turn-failed`
（provider / durationMs / error）。

### 未验证

- 真实 agent 上「报告后安静 3 秒」的窗口对长输出够不够（探针里报告是 3–4 个 chunk，
  间隔 100ms 内）。
- 90 秒无报告放掉之后才到的报告，仍然只能下一轮重放。
- 计划同步只在轮次内做；轮次外没有模型步骤，`tools.execute` 的行为没验。
- 宿主 `todo_write` 的 `allowParallelInProgress` 若为 true，我们仍只保留一个
  `in_progress`（保守）。

回归测试：`test-acp.mjs` 新增 4 例（计划同步与归一化、后台工作压住轮次且报告落在本轮、
无报告时放掉、失败回合留账本）。

## 0.5.20 · 镜像选择按智能体 + 设置页二级 tab + 两列独立滚动

问题：镜像工具的选择是全局一份（`reverseTools` + `reverseToolsExcluded`），Codex 原生路由
和所有 ACP 路由共用；设置页把「镜像工具」这一组塞在每个路由面板里，又长又重复；智能体
提供方页面左右两列共用页面滚动，右侧一长左列就跟着滚走。

- 新增 `reverseToolsExcludedByRoute`（路由 id → 取消勾选的工具名，`z.any().volatile()`）。
  某条路由有自己的条目就用它，否则沿用全局 `reverseToolsExcluded`（升级后不会突然全量
  镜像）；空数组是「自己的一份、什么都不排除」，不会被当成未设置。
- 读取一律解包 volatile 引用（`plain()`）：`resolveConfig` 原来直接
  `Array.isArray(config.reverseToolsExcluded)`，字段若是 `{get()}` 引用就永远读成 `[]`。
- Codex `resolveTools` 按 `this.providerId` 取本路由的名单；ACP `mirror.excluded(provider)`
  按 `agent.id` 取，`mirrorSettingsKey(agent, turn)` 随之带上路由——选择变化仍然重开
  session（agent 只在 `session/new` 读一次 `mcpServers`）。
- `/api/backend-bridge/host-tools?provider=` 的回显改读实时配置（原来用 apply 时的 `cfg`
  快照），并返回该路由生效的 `excluded` 与 `excludedSource: route | default`。
- 设置页：顶部二级 tab（「智能体提供方」/「镜像工具设置」），两个 tab 共用左列路由列表；
  镜像 tab 按当前路由勾选；保存写 `reverseToolsExcludedByRoute` 并丢弃已不存在的路由键；
  原生路由键用 `/api/backend-bridge/providers` 的 `nativeProviderId`，不再硬编码
  `codex-native`。
- 两列独立滚动：`.dshbb-layout` 定高（按宿主设置面板 `min(800px,100vh-48px)` 扣掉页眉），
  `.dshbb-list` / `.dshbb-card` 各自 `overflow:auto`；`.dshbb-mirrorList` 去掉内层
  `max-height`，避免双滚动条。

回归测试：`test-client.mjs`（镜像勾选框只在镜像 tab、保存写按路由的名单、两条路由互不
影响、孤儿键被丢弃）、`test-toolcall.mjs`（路由条目覆盖全局、回显按路由）、
`test-acp.mjs`（`excluded` 收到 provider id）。新断言先关掉按路由读取确认能红，再恢复，
三套全绿。

### 未验证

- 真机上两列独立滚动的观感（宿主设置面板自身是滚动容器，定高是按它的上界算的）。
- volatile 引用是否真的存在：重启后在设置页改 Codex 的 bin/home 并保存，若没生效，说明
  宿主确实传 `{get()}`，再把 `plain()` 推广到 `codexBin` / `codexHome` / `codexArgs` /
  `codexEnv` / `modelOverrides`。

## 0.5.21 · 工具调用之间的段落分隔 + `config_option_update` 覆盖模型目录

两处都是先复现、再定位的。

### 挤在一起的那条回答

- 落盘数据：qoder-cn / mmodel_latest 的那条回答有 15 段文本 delta、共 2776 字符，只有
  16 个换行，前 1337 字符一个换行都没有；`block-end` 文本与 delta 完全一致——插件是原样
  转发的，DSH 渲染的就是它收到的内容。
- 15 段的边界都落在段落结尾，且每段之间都夹着工具调用（`[acp tool]` 推理块）。
- 对照复现：qoder-cn 在「文本→工具→文本」和长输出两种场景都完整保留 `\n\n`，zcode 也完整；
  同一会话里其它 qoder-cn 回答换行正常（15161 字符 / 152 个换行）。所以既不是 DSH 渲染，
  也不是 agent 普遍丢换行。
- 原因：`AcpMapper.openBlock('text')` 整轮只开一个 text block、跨工具调用不关闭，而模型在
  工具调用之间分段输出时段尾没带换行，前后段就被直接拼成一片。
- 修法：`reportTool` / `note` 置 `interrupted`；文本恢复时若边界两侧都没有换行就补 `\n\n`
  （补在 delta 里，`block-end` 仍然等于全部 delta 之和），agent 自己已经断行的地方不动。

### zcode 的 Start Plan 模型没进列表

- `session/new` 广告的是「当前提供方」的模型（只有自配 DeepSeek 两个）；账号快照落地后
  桥接器才发 `config_option_update`，里面才是 `account:bigmodel-start-plan\GLM-5.4` /
  `GLM-5.3-Flash`。实测在第一次 prompt 之后约 3.5 秒到，连发两次；桥接器 stderr 也印证
  `the advertised model … is not available — pinned the default account:bigmodel-start-plan\GLM-5.4 instead`。
- 不发 prompt 拿不到：隔 8 秒连开三个 `session/new`，广告的仍是 DeepSeek；
  `session/set_config_option` 会被桥接器以 -32603 拒绝（`model switch failed … was not
  accepted`）。所以目录探测等不到这个通知，只能在实时 session 上处理。
- 修法：`session/update` 里先处理 `config_option_update`（轮次内外都处理，不再当迟到内容进
  `state.late`）。推来的是完整选项集，直接覆盖 `state.configOptions`，`config` / `null`
  来源的路由重算 `state.models` 与 efforts——合并会留下切不回去的模型（实测推送后 registry
  只剩账号模型，再切回 DeepSeek 会失败）。
- 覆盖之后宿主手里的模型 id 可能已经不存在：这时不再抛 `MODEL_UNAVAILABLE`，改为沿用 agent
  当前模型并记账（`acp-model-republished-fallback` / `acp-effort-republished-fallback`）；
  从没被重新发布过的路由仍然显式失败。

回归测试：`test-acp.mjs` 新增 mapper 段落分隔 5 例（补 `\n\n`、agent 自己断行不动、未被打断
不动、delta 与 block-end 一致）+ 重新发布 1 例（模型列表被覆盖、过期 id 不再让整轮失败、
账本两条记录）。

### 未验证

- 真机上 zcode 的模型列表：要在该路由跑一轮，账号快照才会推送，之后列表才显示 Start Plan
  模型。session 空闲关闭（默认 10 分钟）且探测缓存过期（5 分钟）之后，目录探测仍只看到
  DeepSeek，直到下一次真实轮次。
- 「边界两侧都没有换行就补 `\n\n`」对「工具调用正好落在句子中间」的 agent 会把一句话拆成
  两段；目前没有观察到这种 agent。

## 0.5.22 · ACP 路由的账号额度徽章 + 403 的人话 + 单模型说明

### 起因

三件事同源：路由自己知道账号还剩多少，但插件只问过 minimax / opencode / codex 三处。

### 额度：问 agent 自己

`account/usage_stats` 是 ACP 扩展方法（不需要 session），zcode 桥接器用它汇总账号画像。
实测（2026-12-12）直接连 `zcode-acp-server/dist/cli.js server` 调它：一次应答有五个 section
——`glm`、`opencode`、`ollama`、`zcode`、`antigravity`。前四个都用 `windows[]` 或 `items[]`
直接列出额度，但字段名与计划名字段各不相同；第五个是三层嵌套，接不进同一张表（见未验证）。

- `zcode`（Start Plan）`{kind:'success', planName, windows[]}`：额度按模型分（GLM-5.4 已用
  1.75% / 300 万，GLM-5.3-Flash 0% / 500 万），字段是 `usagePercent` + `resetsAt`；一次性额度的
  `resetsAt` 是到期时间而不是周期性重置，模型名只在 `label` 里（线上把每项的 `model` 剥掉了）。
- `glm`（编码套餐）`{kind:'success', level, items[]}`：没有 `planName`，只有档位 `level`
  （`pro`/`max`）；每项是 `usedPercent` + `nextResetTime`，键为 `token_5h` / `token_week` / `mcp`。
  字段名与 Start Plan 完全不同，只认一种必然漏掉另一种。
- `opencode` / `ollama`：`{kind:'success', windows[]}`，`usagePercent` + `resetsAt`，键为
  `rolling` / `session` / `weekly` / `monthly`。
- `antigravity`：`{kind:'success', groups[].buckets[]}`，第三层嵌套，未接进徽章（见未验证）。

同一个 key 调 GLM 的 `monitor/usage/quota/limit` 只会得到「当前用户不存在coding plan」，所以不能
自己拼 HTTP。

- 新模块 `lib/account-quota.mjs`：`usageWindowsOf(stats)` 走遍所有 section，把每个
  `kind === 'success'` 且带 `windows[]` 或 `items[]` 的 section 都追加成徽章窗口（按 agent 自己
  的顺序，不另加排序猜测）；计划名先取 `planName`，没有则取 `level` 并首字母大写；窗口长度由键
  映射（`token_5h`/`rolling`/`session` = 5h，`token_week`/`weekly` = 7d，`monthly` = 30d），
  映射不到才用 agent 的 `label`（一次性额度、MCP 这类本来就没有长度）。
  `turnFailureText(error)` 见下。纯函数，无宿主依赖。
- 适配器 `accountUsage(agent)`：先在活跃 session 上问，没有则临时拉起该路由、`initialize`、
  请求、关掉。agent 自己也会缓存账号画像（实测同一条连接：首次 8.0s、再次 1.1s、第三次 0ms），
  所以复用活跃会话比新起进程省的正是最贵的那一段。「方法不存在」按命令行记一小时，避免每次刷
  徽章都白拉一个进程；其它失败记 `acp-usage-stats-failed` 并返回 `null`（徽章隐藏）。
- 路由：`/api/backend-bridge/quota?provider=<acpId>` 新增分支，5 分钟缓存（缓存的是 Promise，
  并发的询问共用一次读取），`null` 即不显示。
- 客户端：窗口文本优先用路由自带的 `label`（一次性额度没有固定窗口长度可命名），周期窗口
  仍用原来的「5h / 周」标签。

实测冷启动 8.55 秒（要拉起整个 zcode 桥接器并解锁凭据），因此缓存 5 分钟，并优先复用活跃会话。
minimax-code / qoder-cn / agy 都在 0.2–5.7 秒内明确回答 `-32601`，进程用完即关，徽章按设计隐藏。

### 403 变人话

Qoder 类 agent 在账号无权限时返回
`inference.remoteChat.stream failed (403): {...isHighestTier, pricingUrl...}`，原文对用户没有
信息量：

- 文本里有状态码证据（`(403)`、`status 403`、`http 403`、`403 forbidden`）且同时提到等级或额度
  （`isHighestTier`、`pricingUrl`、`quota`、`credit` 等）→「该账号等级/额度不足，本轮无法推理（agent 返回 403）」
- 其它失败一律保留 agent 原话：没有等级字样的 403（多半是密钥问题，用户该去看登录）、
  以及正文里恰好出现 403 这个数字的情况（字节数、路径）都不能被读成账号被拒。
- 账本 `acp-turn-failed` / `acp-start-failed` 始终记原文，只改给用户看的那一句。

### 单模型说明

qoder 账号失去权限后 `session/new` 的 `availableModels` 变成空数组，只剩 `currentModelId`，
适配器本来就会退化成「当前模型」一条（`source: 'current'`）。现在 `catalogSourceOf(provider)`
把目录来源（`models` / `config` / `current`）带给 `/api/backend-bridge/models`，设置页在该路由
只有一条且来源是 `current` 时显示一句说明。措辞上不能直接断言「账号等级不足」：`source` 只说明
agent 没给列表、只报了在用的那一个，天生单模型的 agent 也会命中，所以先陈述这个事实，再把原因
写成有条件的（「如果它平时能列出多个模型，多半是账号等级或额度不足」），恢复后点「获取模型列表」
重读。

### 回归测试

新增 `scripts/test-account-quota.mjs`（已进 `npm test` 链）：

- 两种真实响应形状各自映射：`items[]` 的 `usedPercent`/`nextResetTime`/`level`（档位首字母大写、
  5h 窗口按长度命名、MCP 保留 agent 标签），`windows[]` 的 `usagePercent`/`resetsAt`/`planName`
  （一次性额度没有到期时间就丢掉标记）。
- 多 section 合并保持 agent 顺序，嵌套的 `groups[]` 跳过；`null` 百分比不被当成 0；无关形状返回
  `null` 而不是抛错。
- 403 的判定：有等级字样才改写、无等级字样的 403 原样、正文里恰好出现 403 的数字原样。
- 端到端：经 fake ACP 服务读到 `Fake Start Plan` 两项、进程用完即关、`-32601` 被记住后不再重复
  拉起、拿不到协议流时返回 `null`。

`test-acp.mjs` 补了 `catalogSourceOf` 的两条断言（`current` 与 `config`），设置页那句说明的触发
条件因此有测试兜底。

另外 `test-wire.mjs` 等子进程输出的固定睡眠改成了轮询：机器满载时子进程启动会超过 400ms，
原来那几处 `setTimeout` 会让通过的检查偶发失败（本次全量跑就撞到一次）。

### 未验证

- `antigravity` 的 `groups[].buckets[]` 没接进徽章：它只在 zcode 的汇总里出现（agy 自己的 ACP
  服务不实现该方法），而徽章只展示前三项，分组的嵌套列表更适合单独面板。
- 一次性额度的到期时间在 tooltip 里仍写作「重置时间」：窗口长度不可知，时间轴上不画标记。

## 0.5.23 · 镜像工具改成「工具 × 智能体」矩阵

设置页原先按智能体分页：每个 agent 一份勾选，要把一个工具给五个 agent 就得切五次页。改成矩阵
后行是工具、列是智能体，一格一个 (工具, 智能体) 组合。

- 存储没动：仍是 `reverseToolsExcluded`（默认名单）+ `reverseToolsExcludedByRoute[route]`。
  矩阵只是投影——勾一格改的是那一列那份名单；没被点过的路由不写自己的条目，继续跟随默认。
- 批量：行首勾选框挑出若干工具后，列头按钮只作用于这些工具；不勾选时作用于全部工具（等价于
  原来的全选/全不选）。
- 路由列 = 原生路由 + 所有已接受的 ACP agent，列头显示各自名字，`✓` 表示「这些工具全给了它」。

同版修掉 `mcp__*` 的一刀切：原来对所有路由都丢弃宿主 MCP 工具，理由是「agent 自带的 MCP server
已经提供，镜像过去重复」——那是原生路由的情况。ACP agent 没有自己的宿主 MCP server，镜像过去
并不重复。现在由 `mirror.dropMcp(provider)` 决定，只有原生路由为 `true`；`/host-tools` 的
`mirrorable` 标记也按同一条规则给值，设置页才不会出现「矩阵里能勾、实际被丢掉」的错位。

### 未验证

- 镜像工具**从未被真实 agent 调用过**：ledger 里 `acp-mirror-ready` 16 次、`acp-mirror-call` 0
  次。通路本身有测试兜底（fake agent 真的调 `todo_write`，宿主执行并把结果回传），但真实 agent
  在什么情况下会用这几个工具，还没有观测。

## 0.6.0 · 取消工具镜像，改成 MCP 配置同步

### 需求

把「把宿主工具镜像给子 agent」整个删掉，换成「读取所有 agent 的 MCP 配置文件，再把任意一个
MCP 写进任意另一个 agent 的配置文件」，形态参考 ccswitch：设置页是一张 MCP × agent 的矩阵。

### 删掉了什么

- `lib/acp/mirror.mjs`（loopback MCP server）整文件删除；ACP `session/new` 固定 `mcpServers: []`。
- Codex 侧的 `reverseTools` / dynamicTools 通路、线程重建、`codexIdleShutdownMs` 空闲驻留；现在一次
  调用结束就关进程。
- `/api/backend-bridge/host-tools` 路由、`reverseToolsExcluded*` 配置、设置页的工具矩阵与 mirror tab。
- 保留：Codex 自己的工具活动仍镜像成活动卡片（`mirrorTools`）；ACP 的 plan 同步仍直接写宿主
  `todo_write`，只是不再向子 agent 暴露任何宿主工具。

旧 profile 里残留的 `reverseTools*` / `codexIdleShutdownMs` 不需要清理：schemastery 的 object
schema 对未知键原样合并，不会报错，也没有任何代码再读它们。

### 换成了什么

- `lib/mcp/adapters.mjs`：各目标原生格式的读写——DSH profile YAML（`@deepseek-ai/dsh-mcp-client`
  块）、Codex `~/.codex/config.toml`、Claude Code `~/.claude.json`、ZCode、Qoder、MiniMax、Antigravity、
  OpenCode。无关字段、注释、`!!js` 值字节保留；同名不同定义返回冲突，不覆盖。
- `lib/mcp/manager.mjs` 与 `/api/backend-bridge/mcp`、`/api/backend-bridge/mcp/sync`：浏览器只拿到
  名字、类型、脱敏摘要和来源，`env` / `headers` / URL 里的密钥不出后端。
- 设置页 MCP tab：每个服务器一张卡片，卡片下方是一行 agent 勾选框（全宽、不显示左侧 agent
  列表）；勾上即把该服务器写进那个 agent 的原生配置，服务器原本所属的 agent 自动勾上。冲突
  默认锁死，勾「允许覆盖同名配置」后才能覆盖；每次变更 POST 后重新 GET。

### 模型列表：逐个展开 + 停用开关

设置页每个路由的模型列表原来是整片铺开的参数表单（上下文窗口、图片输入、思考强度），模型
一多就占满整页。现在每个模型是一行：左侧箭头展开/收起该模型的参数，右侧开关决定这个模型
是否激活。

- 展开状态只在前端（`openModels`），不写配置。
- 停用写进新配置项 `modelDisabled`（`providerId -> modelId[]`，volatile）：目录本身不变、设置页
  仍然列出来（可以再打开），只是模型选择器不再提供它。
- 选择器在打开时读一次 `GET /api/backend-bridge/models/disabled`，原生分组与外部 agent 的模型都
  按它过滤；读取失败就全部显示，不因为读不到而把模型全藏起来。
- 保存仍然走同一次 revision 栅栏 mutation（`modelOverrides` + `modelDisabled` 一起写）。

### 设置页重排 + 模型列表按路由获取并落盘

设置页原来是一栏 agent 列表 + 一栏详情，页面本身不宽，右侧的参数和模型列表要滑很久。现在改成单列：

- 顶部是一排提供方卡片（原来的左侧列表），下面是该路由的「状态 / 基础 / 运行环境 / 模型」四张卡片，
  全部占满宽度。
- 「运行环境」卡片可折叠且默认收起，收起时在标题行显示当前可执行文件与主目录；短字段两列排布。
- MCP tab 顶部加一行「N 个服务器 · M 个目标」的计数。

模型列表两处改动：

- 「获取模型列表」只获取当前这一条路由（`GET /api/backend-bridge/models?provider=<id>`），不再点一下
  把所有 agent 都启动一遍。
- 每次获取的结果写进 `modelCachePath`（默认 `$DSH_HOME/backend-bridge/models.json`，临时文件 +
  rename 原子写）；打开设置页或切换路由时读缓存（`&cached=1`），所以重启后列表还在，也不会为了
  显示列表去启动 agent。保存覆盖参数后仍会重新实时获取当前路由，因为「官方/已覆盖」标记和官方数值
  只有实时读取才有。

### 未验证

- 只在单测里跑过（`scripts/test-mcp.mjs`、`scripts/test-host.mjs`、`scripts/test-client.mjs` 的 MCP
  用例）；真机上还没有把一个 MCP 从一个 agent 写进另一个 agent 再启动验证。
- DSH 侧走 profile YAML 的 MCP-client 块，没有接 `mcpManager` / `configEditor`；新版 DSH 的
  `mcpManager.Config.servers` 形态未覆盖。

## 0.7.0 · Codex 路由可删除 + 同一模型的思考强度变体合并

### Codex 是外部 agent，可以删

`codex-native` 不是宿主内置模型，而是插件自己拉起的 `codex app-server` 进程，和其它 ACP
agent 一样属于外部 agent，所以设置页的卡片也带 ×。

- 新配置项 `codexEnabled`（volatile，缺省 true）。写 `false` 时插件注销这条路由并关掉 CLI
  进程：模型选择器、`switch_backend`、`/backend`、额度徽章都不再提供它。
- 删除与恢复都走同一次保存（`codexEnabled` 和 `agents` 等一起写）；删除后提供方条上出现
  「恢复 Codex 路由」按钮，不用手改配置文件。
- 注销/注册在 `loader/volatile-update` 时生效，不需要重启宿主。

### Antigravity 的思考强度变体合并成一行

Agy 在 `session/new` 里把同一个模型按思考强度报成 4 个 id（`gemini-4-hydrogen-high` /
`-xhigh` / `-medium` / `-low`），同时又单独提供 `thought_level` 选项，两处会打架。

- `modelsOf` 之后新增 `mergeEffortVariants`：同一 base 下出现 ≥2 个强度后缀时折叠成一行，
  id 取 base、名称去掉尾部强度标签，并记下 `variants: { level: id }`；base 本身就在列表里、
  或只有单个后缀时不折叠（`solo-high` 仍是独立模型）。
- 发给 agent 的 id 由 `variantIdOf` 决定：本轮思考强度命中就用对应变体，没给强度就用 agent
  当前 `thought_level` 对应的变体；随后 `applyReasoning` 把 `thought_level` 设成同一个值，
  模型 id 与思考选项不会再不一致。
- 仍按旧变体 id 选模型的会话不会失败：找不到时回落到该变体所属的那一行。

### 测试

- `scripts/test-acp.mjs` 新增变体折叠用例（假 agent 支持 `ACP_TEST_EFFORT_VARIANTS=1`）。
- `scripts/test-client.mjs` 的删除控件用例改为：Codex 卡片也有 ×、删除后出现恢复按钮、保存
  写入 `codexEnabled: false`。

## 0.8.0 · 会话级 MCP 注入（不改其他 agent 的配置）

### 结论

可以在不写其他 agent 配置文件的前提下，让它们用上 DSH 里配置的 MCP：两套协议都有
会话级入口。

- ACP agent：`session/new` 的 `mcpServers`（协议必填字段）。插件原来两处都写死空数组，
  现在真实会话（`lib/acp/adapter.mjs`）按设置页的选择下发；探测模型目录的那次
  `session/new` 仍然传空数组，避免每次读目录都拉起 MCP 进程。
- Codex：`thread/start` / `thread/resume` 的 `config` 覆盖里带 `mcp_servers`。已实测：
  临时线程下发后，`mcpServerStatus/list` 带 threadId 能看到该服务器已连接、工具已列出；
  不带 threadId 的基线列表（读 `config.toml`）里没有它，`~/.codex/config.toml` 未被改动。

### 实现

- 新增 `lib/mcp/inject.mjs`：注入状态读写（`$DSH_HOME/backend-bridge/mcp-inject.json`，
  临时文件 + rename）、目标 ↔ agent 映射、协议转换。
- 转换按各自协议：ACP stdio 为 `{name, command, args, env:[{name,value}]}`，http/sse 的
  `headers` 是数组且必填，ACP 没有 `cwd`；Codex 用 `command/args/env/cwd` 与
  `url` + `http_headers`，没有 SSE 传输。
- 只给 agent 广告过的传输：ACP 看 `initialize` 的 `mcpCapabilities.http/sse`，不支持就
  跳过该服务器。
- 同名去重：两个被选中的变体同名时，DSH 自己那份优先；配置里已经不存在的 key 直接丢弃，
  不会注入用户没见过的定义。
- 路由：`GET /api/backend-bridge/mcp` 增加 `inject.targets`（哪些目标可注入）与
  `inject.selected`；`POST /api/backend-bridge/mcp/inject` 写入选择，插件不启动的 agent
  或已不存在的变体返回 400。浏览器只传变体 key，密钥不进前端。
- 设置页：MCP 页顶部新增「写入配置 / 注入会话」模式切换，默认「注入会话」。注入模式下
  勾选框表示「下次创建会话时下发」，没有同名冲突，也不需要「允许覆盖同名配置」；插件
  不启动的 agent 不再列出。写入模式同样只列出已安装的 agent。每个服务器名字后标注
  来源 agent；同名但定义不同的多个变体合并为一张默认折叠的卡片，展开后按来源逐个
  列出，分别选择注入或写入。

### 边界

- 只对插件自己拉起的会话生效（Codex 与配置里的 ACP agent）；在终端里单独跑 agent CLI
  不受影响。
- 按会话生效：每次 `session/new` / `thread/start` / `thread/resume` 都会带上，已经在跑的
  会话不会补上。
- env / headers 会随会话参数交给 agent 进程（不落盘），但仍然离开了 DSH 进程。

### DSH 自己的 MCP 行（迁移后的形态）

profile 在 2026-12-13 被转成 `@deepseek-ai/dsh-mcp-manager/server` 行，旧的
`@deepseek-ai/dsh-mcp-client` 适配器一行都读不到，所以 DSH 一列一直是空的，
「用 DSH 里配置的 MCP」也就无从谈起。

- 读取与同名匹配同时认两种插件名；追加新行时沿用 profile 现有形态（转换过的写 manager
  行），避免写出 Connectors 界面不认的旧行。
- 连接字段里带 `!!js`（密钥取自环境变量）或锚点/别名的行不列为统一条目：那是代码不是
  数据，既不能复制进别的 agent，也不能下发给会话。真机上因此少 5 个（exa、tavily、
  anysearch、context7、paper-search-mcp）。
- `windows` 那行是 dsh-windows-mcp 写的补丁行，没有插件 `name`，插件不认它。
- 真机只读核对：DSH 现在能读出 6 个（codex-artifact、comsol、openalex、pyfluent、
  solidworks、zotero-mcp），ACP 与 Codex 两种下发形状都正确。

### 测试

- `scripts/test-mcp.mjs`：agent → 目标映射、可注入目标判定、ACP / Codex 两种形状。
- `scripts/test-host.mjs`：注入路由注册、拒绝插件不启动的目标与已不存在的变体、
  读路由返回 `inject`、选择落盘与读回。
- `scripts/test-acp.mjs`：`session/new` 带上注入的服务器。
- `scripts/test-client.mjs`：默认注入模式、按模式隐藏不可用 agent、已注入项默认勾选、
  同名变体默认折叠并标注来源、展开后逐来源选择、勾选只发 `{target, key, enabled}`。

### 未验证

- 真机上还没有跑「注入后实际起一轮对话、agent 真的调用了该 MCP 工具」；目前是单测加
  Codex 协议层的一次实测。
- `thread/resume` 的 `config` 覆盖只在协议 schema 里确认存在，没有单独实测。

## 0.8.1 · 模型排序与批量开关、MCP 摘要换行

- 模型列表每行增加上移/下移箭头，顺序写入配置 `modelOrder`；模型选择器按同一顺序
  展示，设置页新出现的模型排在末尾。模型卡片头部增加一个切换按钮：部分启用时显示
  「全部启用」，全部启用时显示「全部停用」。`/api/backend-bridge/models/disabled`
  同时返回 `order`。
- MCP 卡片的摘要文字（如很长的可执行文件路径）在卡片内换行，不再溢出边框。

## 0.8.2 · MCP 卡片排序

- MCP 页每张卡片（同名折叠卡片按组）增加上移/下移箭头，顺序写入配置 `mcpOrder`；
  未列出的服务器按后端顺序排在末尾。MCP 页有改动时头部出现「保存」按钮，不必切回
  智能体提供方页。
- `scripts/test-client.mjs`：首尾箭头禁用、下移交换、保存写入 `mcpOrder`。

## 0.9.0 · Agent 模板、检测/登录/试跑与启停开关

- 模板目录 `lib/acp/templates.mjs`：Codex（原生路由）、Claude Code（`claude-code-acp`）、
  Google Antigravity、Kimi Code、MiniMax Code、Grok Build、Qoder CLI / CN。新建提供方
  入口改为模板选择器；选择 ACP 模板会预填名称、命令、参数并记录 `template`，字段仍可
  编辑；Codex 模板只恢复/选中原生路由；仍可新建自定义空 Agent。旧配置里没有
  `template` 的 Agent 按命令行匹配模板以显示提示。
- 后端可选检测 `lib/acp/agent-check.mjs`：`resolveProgram` 按 PATH/PATHEXT 查找程序，
  `runCommand` 读取版本；模板带 `statusArgs` 时（如 `agy login --status`）读取退出码
  判断登录状态，其余模板登录状态为未知；`AcpAdapter.checkAgent` 在临时目录开启一次
  ACP 握手，`test` 模式再发送一条最小提示词并收集回复/错误，超时清理子进程与临时
  目录。认证类错误归类为登录问题。
- 路由：`GET /api/backend-bridge/providers` 追加 `agentTemplates`；新增
  `POST /api/backend-bridge/agent-detect`（`{ agent, action: 'detect' | 'test' }`）与
  `POST /api/backend-bridge/agent-login`（按模板登录命令打开终端）。两者接收设置页
  草稿字段并校验，不需要先保存。
- 设置页：ACP Agent 的状态卡显示五态（待检测 / 未安装 / 待登录 / 检测未通过 / 可用），
  提供「检测」「登录」「试跑」按钮；状态按命令行签名缓存，修改命令/参数/环境后回到
  待检测。基础卡片新增启停开关，写入 Agent 的 `enabled`；后端原本已有 `enabled !==
  false` 过滤，保存后即注销/恢复路由，配置不删除。模板区显示说明、安装链接/命令与
  登录命令提示。中英文文案同步补齐。
- 测试：新增 `scripts/test-agent-check.mjs`（模板目录、输入校验、PATH 查找、版本/登录
  状态、握手/试跑成功与失败、终端启动参数），`test-host.mjs` 覆盖模板清单、检测路由
  缺程序结果与无登录命令拒绝，`test-acp.mjs` 覆盖 `checkAgent` 握手/试跑/启动失败，
  `test-client.mjs` 覆盖模板预填、五态显示、登录提示、启停开关保存。
- 实测：本机 Antigravity CLI 的只读检测（版本、`login --status` 与 ACP 握手）通过，
  返回可用与 1 个模型；未发送试跑提示词。MiniMax Code 的程序/版本检测通过（无登录状态
  探测）。其余第三方 CLI 未实机检测/试跑（避免消耗额度或打开终端）；各模板安装链接
  来自公开文档，Claude Code ACP 包与命令行行为以实际安装版本为准。

## 0.9.1 · 检测状态持久化与 MiniMax / Qoder 登录探测

- 真实登录探测补充：
  - MiniMax Code 的 `mcode login` 没有状态参数，改为读取其 OAuth 状态文件
    `~/.minimax/auth/<buildEnv>/<region>/mcode-public/auth-state.json`（遵守命令行的
    `--profile <name>` → `~/.minimax-<name>`，默认 `~/.minimax`；有区域偏好文件时优先
    该区域），`authenticated` 且未过期为已登录；不读取 token 文件。
  - Qoder CLI / CN 模板增加 `statusArgs: ['status', '--output', 'json']`；解析
    `logged_in` 布尔值与 `username`（已登录时显示 `Signed in as <username>`），非 JSON
    输出退回退出码 0/1 判定。实测 `qoderclicn status -o json` 已登录/未登录均退出 0，
    靠 `logged_in` 区分。
- 检测结果持久化：新增 `lib/acp/check-store.mjs`，按 Agent 命令行签名
  （`template`、trim 后 `command`、`args`、排序后的 `env`，设置页与后端同一规范化）
  存入 `$DSH_HOME/backend-bridge/agent-checks.json`（最多 100 条，临时文件原子替换，
  读写失败不影响检测）。`agent-detect` 成功后写入并返回 `signature`；
  `GET /api/backend-bridge/providers` 返回 `agentChecks` 映射；设置页打开时合并到状态
  表（本次会话新结果优先），关闭设置页或重启 DSH 后仍显示最近一次「可用 / 待登录 /
  检测未通过 / 未安装」，修改命令/参数/环境/模板后签名改变回到待检测。
  `agentChecksPath` 可覆盖文件位置。
- 页面登录详情：`login.state` 为已登录或未登录时都显示 `login.detail`（例如账号名或
  MiniMax OAuth 说明）。
- 测试：`test-agent-check.mjs` 增加签名规范化、Qoder JSON / 文本退出码解析、MiniMax
  OAuth 状态文件（默认、`--profile`、过期、匿名、进行中）、检测存储读写/覆盖/上限/
  损坏容错；`test-host.mjs` 覆盖 `/providers` 的 `agentChecks` 与检测后持久化；
  `test-client.mjs` 覆盖清空组件状态后重新打开仍从 `agentChecks` 恢复「可用」与已登录
  详情。


## 0.10.0 · 每个账号一个 provider（MiniMax / Qoder 多账号）

- 模板 `account` 元数据：
  - MiniMax Code：`{ kind: 'profile', option: '--profile' }`。首个路由沿用 CLI 默认档案
    `~/.minimax`；再次添加模板生成 `--profile <provider-id>`，使用 `~/.minimax-<id>`。
  - Qoder CLI / CN：`{ kind: 'config-dir', option: '--config-dir' }`。首个路由沿用 CLI
    默认配置；再次添加模板生成独立配置目录 `<agentAccountsDir>/<provider-id>`。
  - 没有账号隔离参数的模板（0.10 时为 Claude Code、Antigravity、Kimi Code、Grok Build；
    Antigravity 已在 0.11 加入独立主目录）不伪造隔离：重复添加仍共用 CLI 默认账号，模板卡片
    明确提示可手动填写 CLI 自己的参数/环境变量。
  - 原生 Codex 仍是单一路由（单个 `CODEX_HOME`），不支持多账号 provider。
- 设置页与行为：
  - 添加模板时若已有同模板 Agent：生成不重复的 id/名称（如 `minimax-code-2` /
    `MiniMax Code 2`、`qoder-cn-2` / `Qoder CLI CN 2`）及隔离参数；首个账号仍用默认。
  - 模板卡片显示当前账号绑定（默认账号 / 独立 profile / 独立配置目录 / 共用默认账号）
    与说明，并提供「添加另一个账号」按钮；模板下拉项在已有同模板账号时显示
    `· 添加另一个账号`。账号参数位于「启动参数」中，仍可编辑；手动改 `--profile` /
    `--config-dir` 后账号显示、登录命令、检测与持久化签名随之更新。
  - 后端 `accountSelectionOf` 解析账号参数；`loginCommandFor` 生成账号级登录命令
    （MiniMax：`mcode login --profile <name>`；Qoder：`qoderclicn --config-dir <dir>`，
    含空格路径按平台引号保护）；Qoder 状态检测也带上 `--config-dir`，不会误查默认账号。
  - MiniMax OAuth 状态读取按 `--profile`（默认或 `--profile=<name>`）选择档案目录；
    `templateForAgent` 匹配时剥离模板账号参数，旧配置手动加 profile 后仍能匹配模板。
  - `providers` 响应新增 `agentAccountsDir`；`Config` 新增同名配置项（默认
    `$DSH_HOME/backend-bridge/accounts`）。
  - 每个账号是独立的 provider 卡片/路由，检测结果按含账号参数的签名保存，互不覆盖；
    登录、名称、ID、启停与模型列表各自独立。
- 测试：`test-agent-check.mjs` 增加到 85 项，覆盖账号选项解析/模板回退匹配/登录命令
  与平台引号/MiniMax 与 Qoder 隔离状态探测/签名区分；`test-host.mjs` 校验模板 `account`
  元数据与 `agentAccountsDir`；`test-client.mjs` 验证默认账号显示、再次添加生成
  `minimax-code-2`/`minimax-code-3`、Qoder 生成 `--config-dir` 账号、登录提示使用账号参数、
  无隔离模板提示共用默认账号、保存参数正确。
- 实测：本机默认账号 MiniMax / Qoder CN 检测保持可用；MiniMax 用临时空 profile 做真实
  ACP 检测，返回 `Authentication required: Run mcode login and try again.`，归类为待登录
  （临时 profile 目录已清理）；Qoder 新建不存在配置目录时
  `--config-dir ... status --output json` 自动建目录并返回 `logged_in: false`，
  `--config-dir ... --acp` 可作为 ACP 参数启动。未实际创建/登录第二个线上账号
  （避免替用户完成 OAuth 登录）。

## 0.11.0 · Codex ACP 与 Antigravity 多账号

- 新增模板 `codex-acp`（ACP 类型，`codex-acp` 命令）：官方
  `@agentclientprotocol/codex-acp@2.16.1`，已在本机全局安装（`npm install -g
  @agentclientprotocol/codex-acp`，同时安装其依赖 `@openai/codex@0.178.0`）。
  - 每个 Codex ACP provider 永远隔离：自动生成 `env.CODEX_HOME =
    <agentAccountsDir>/<provider-id>`，独立 ACP 路由、卡片、检测状态和模型列表；
    原生 Codex 卡片仍是单一路由（默认 `~/.codex`），不新增原生 adapter 实例。
  - 原生 Codex 卡片新增说明和「添加另一个 Codex 账号」按钮，直接添加 Codex ACP
    provider；模板菜单也可选 Codex ACP（中文/英文文案同步）。
  - 登录：`loginCommandFor` 返回 `codex login`；登录终端通过 `env` 获得该账号的
    `CODEX_HOME`（Windows 进程环境继承，POSIX 额外在终端命令前 `env KEY='v'` 导出），
    宿主登录路由在打开终端前为 `isolated-home` 账号创建主目录（0700）。
  - 状态：模板新增 `statusCommand: ['codex','login','status']`，`runAgentCheck` 在
    agent 自己的环境下执行，经 `loginStateFromStatusRun` 解析（`Logged in using
    ChatGPT` → 已登录；`Authentication required`/`Not logged in` → 未登录）；ACP 探测
    仍走真实 `codex-acp` 握手。
- Antigravity 模板加入 `account: { kind:'isolated-home', homeEnvKeys:['HOME','USERPROFILE'],
  extraEnv:{AGY_CLI_FORCE_FILE_TOKEN_STORAGE:'1'} }`：
  - 首个路由沿用默认 CLI 主目录和现有登录；再次添加（模板菜单或卡片按钮）生成
    `HOME`/`USERPROFILE` 指向 `<agentAccountsDir>/<provider-id>`，并强制文件 token
    存储，避免 Windows 凭据管理器/系统 keyring 共用默认账号；登录、状态检测和 ACP
    会话都带这份环境。
  - 账号选择显示为「独立主目录 <path>」，提示说明环境变量可在「环境变量」中编辑。
- 客户端：
  - `accountSelectionOf` 支持 `isolated-home`（从 `HOME`/`USERPROFILE`/`CODEX_HOME`
    读取，区分默认与独立）；`addAgentFromTemplate` 支持 `alwaysIsolated`（Codex ACP
    首次也隔离）和环境生成；`nextAccountName` 支持 `Codex ACP 2` 等名称。
  - 模板卡片账户标签/提示覆盖 `isolated-home`（Antigravity 与 Codex ACP 各自说明）；
    登录提示为 `Press Sign-in to run <cmd> in a terminal with this account’s isolated
    environment`；原生 Codex 卡片显示多账号说明与添加按钮。
  - 共用默认账号的模板现为 Claude Code、Kimi Code、Grok Build；测试改用 `kimi-code`
    验证重复添加仍共用账号。
- 配置/测试：
  - `/providers` 仍返回 `agentAccountsDir`；其语义扩展到 Qoder 配置目录、
    Antigravity 独立 HOME 和 Codex ACP `CODEX_HOME`。
  - `test-agent-check.mjs` 96 项：新增 Codex ACP/Antigravity 模板元数据、`isolated-home`
    选择解析、签名区分、`codex login status` 环境与状态、Antigravity 状态探测环境、
    Windows/POSIX 登录环境传递（含引号/非法 key 过滤）。`test-client.mjs` 新增原生
    Codex 按钮生成 `codex-acp`/`codex-acp-2`、CODEX_HOME 生成与可编辑、Antigravity
    默认账号与独立 `antigravity-2` 环境、保存断言；`test-host.mjs` 校验新模板和隔离
    元数据。
- 本机真实 CLI 验证（未完成任何新账号 OAuth 登录）：
  - 原生 Codex（默认 `~/.codex`）通过真实 `codex-acp` 探测：已登录、53 个模型、
    `ready`；`codex login status` 返回 `Logged in using ChatGPT`。
  - 临时空 `CODEX_HOME`：`codex login status` 为未登录，真实 ACP 探测返回
    `Authentication required`，归类 `needs-login`；空主目录状态探测不创建目录，登录
    路由会预先创建。
  - Antigravity 默认环境：`agy login --status` 已登录（用户现有账号）、ACP 版本 1.5.29；
    临时私有 `HOME`/`USERPROFILE` + `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`：
    `agy login --status` 报未登录，归类 `needs-login`；未在该环境执行真实 OAuth 授权。

## 0.12.0 · MCP 工具清单检测与 DSH 来源修复

- 页面（MCP 标签）：
  - 每个启用的 MCP 名称下方新增工具摘要（如 `57 个工具`）与下拉箭头；点击展开
    该 MCP 的工具集合标签（工具名 chips，类似工具管理器的展开视图），再次点击收起。
    单个定义卡片在名称下显示；同名多来源组在组标题名称下显示一份共享摘要，
    展开来源定义与展开工具集合互不干扰。
  - 同名组只探测一个代表定义（按启用来源、是否 DSH 来源、HTTP 优先、来源顺序排序，
    最多 8 个候选由后端依次尝试直到成功），避免对同一 MCP 的不同凭据重复启动进程；
    禁用来源（如 `cua_repl`）不自动启动，只显示「已停用 · 不检测工具」。
  - 打开 MCP 标签时才检测（提供方标签不会启动任何 MCP 服务）；3 个并发 worker，
    每组加载时显示「检测工具中…」，失败显示「工具检测失败」并可展开查看原因；
    「刷新」重新读取配置并强制绕过缓存重新探测。切换注入/写入模式不重新探测。
  - 勾选区上方加「注入到 / 写入到」标签，并在简介下加来源/目标说明：注入模式只列出
    本插件启动的 Codex/ACP 目标（DSH 不作为注入目标，DSH 的 MCP 作为来源显示）；
    写入模式列出所有已安装目标（含 DSH）。DSH 来源缺失修复后，DSH 的 MCP 作为
    source 出现在来源徽标/同名组中，并可在写入模式勾选写回 DSH。
- 后端：
  - 新增 `lib/mcp/tools.mjs`：最小 MCP 客户端，支持 stdio（换行 JSON-RPC）和
    Streamable HTTP（JSON / SSE 响应、session id、初始化通知、分页 tools/list、
    ping 回应、超时/子进程树清理）。仅返回工具名（去重、截断、最多 1000 个），
    不返回原始参数/环境变量/请求头/stderr；JSON-RPC 错误文本按 spec 环境/请求头/
    参数/URL 值脱敏（替换为 `***`）。HTTP 禁止自动重定向并限制响应大小。
  - 新增 `POST /api/backend-bridge/mcp/tools`：接收 `{ keys: [...], refresh? }`
    （最多 8 个变体 key），服务端通过 `specForKey` 从当前配置解析原始定义并依次
    探测，成功返回 `{ ok:true, key,id,hash,source,transport,tools,count,at,cached }`；
    全部失败返回 HTTP 200 `{ ok:false, error, source, ... }`；无匹配 key 返回 404。
    内存缓存：成功 5 分钟、失败 20 秒，同 key 在途请求合并，`refresh:true` 绕过缓存。
  - `lib/acp/agent-check.mjs` 无改动；版本号 0.12.0（`tools.mjs` clientInfo 同步）。
- DSH 来源缺失根因与修复：
  - 旧实现 `targetContext` 只读 `process.env.DSH_PROFILE`（默认 `web`）。DSH 的
    Desktop 宿主进程本身没有 shell 工具的 `DSH_PROFILE`，但命令行参数携带
    `C:\Users\<user>\.dsh\profiles\desktop`；旧逻辑因此读到 `profiles/web`（0 行
    DSH MCP），页面只剩 42 个来源为 Codex/ZCode/MiniMax/Antigravity/Qoder CN 的服务器。
  - `adapters.describeTargets` 支持 `DSH_PROFILE_DIR`；`manager.detectDshProfileDir`
    按 `DSH_PROFILE_DIR` → 进程 argv 中的 profile 目录 / `--profile` / `--profile-dir`
    → `DSH_HOME`+`DSH_PROFILE` → cwd 的顺序寻找存在的 `cordis.patch.yml`；
    进程 argv 的显式 profile 目录优先于可能过时的 shell `DSH_PROFILE`。
  - 新增可选配置 `dshProfileDir`（最高优先级显式覆盖）；Host 端 Managers 路由在
    读取快照时按进程参数自动识别 active profile。Desktop 下恢复读取
    `profiles/desktop/cordis.patch.yml` 的 11 个 DSH MCP 行，页面总服务器数恢复 53。
- 测试：
  - 新增 `scripts/test-mcp-tools.mjs`（11 项）：本地 stdio fixture（分页/去重、RPC 错误
    脱敏、超时拆除、退出码、启动失败、SSE 不支持提示）、本地 HTTP JSON 服务
    （session/protocol 头、通知、分页）、HTTP SSE 分块解析、HTTP 401 脱敏、
    不可达地址、缓存 TTL/refresh。
  - `scripts/test-mcp.mjs` 增加 6 项（62 项）：`DSH_PROFILE_DIR`、argv profile 检测、
    `--profile`/`DSH_PROFILE`、argv 覆盖过时 `DSH_PROFILE`、无标记不猜测、显式
    `dshProfileDir` 快照与
    `specForKey` 解析。
  - `scripts/test-host.mjs` 增加临时 Desktop profile + stdio fixture 的
    `/mcp/tools` 全链路（DSH 来源、工具名、缓存、坏 JSON/空 keys/过期 key 拒绝）。
  - `scripts/test-client.mjs` 扩展：工具摘要与展开 chips、折叠/展开独立于来源定义、
    拒绝启动禁用来源、错误展开、`Inject into`/`Write to` 标签、注入模式 DSH 不在
    勾选目标、写入模式 DSH 可选、来源说明文案、Refresh 强制重新探测（refresh:true）。
  - 全量 `npm test` 现包含 19 个套件。
- 真实验证（用户配置，不改任何 MCP 配置，不登录/调用工具）：对当前 Desktop profile
  的 18 个 MCP 名称按页面同一排序策略实际探测：17 个启用组全部成功（并发 3，总计
  约 18.7 秒），`cua_repl` 全来源禁用被跳过；示例：paper-search-mcp 57 工具、
  zotero-mcp 38、zotero 42、comsol 145、solidworks 69、pyfluent 24、
  ansys-fluent-mcp 24、scansci-pdf 20、openalex 9、anysearch 4、exa 5、
  tavily 5、context7 2、codex-artifact 1 等。
