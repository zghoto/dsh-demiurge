// Scriptable ACP agent stand-in used by test-acp.mjs.
import { createInterface } from 'node:readline'
import { appendFileSync } from 'node:fs'

const log = process.env.ACP_TEST_LOG
const record = (entry) => { if (log) appendFileSync(log, JSON.stringify(entry) + '\n') }
const send = (frame) => process.stdout.write(JSON.stringify(frame) + '\n')
const rl = createInterface({ input: process.stdin })
let nextRequestId = 500
let pendingPermission = null
// `ACP_TEST_MODELS=1` makes this agent advertise the newer ACP model list, which
// a client selects with `session/set_model` instead of a config option.
// `ACP_TEST_MODELS=current` mimics Qoder CLI: a current model id and no list.
// `ACP_TEST_MODES=1` mimics Qoder's standard permission modes; `=option` mimics
// MiniMax Code, which keeps the same levels in a `permissionMode` config option.
// `ACP_TEST_EFFORT_VARIANTS=1` mimics Antigravity: the same model advertised
// once per thinking level, plus those levels as a `thought_level` option.
const effortVariants = process.env.ACP_TEST_EFFORT_VARIANTS === '1'
const advertiseModels = process.env.ACP_TEST_MODELS === '1' || effortVariants
const onlyCurrentModel = process.env.ACP_TEST_MODELS === 'current'
const modeShape = process.env.ACP_TEST_MODES
// `ACP_TEST_DELEGATION=1` advertises the vendor extension that exposes the
// subagents an agent delegated work to; `ACP_TEST_DELEGATION_TOOL=1` makes a
// turn hand work to one through a tool call, which is all an agent without the
// extension reports.
const delegationExtension = process.env.ACP_TEST_DELEGATION === '1'
const delegationTool = process.env.ACP_TEST_DELEGATION_TOOL === '1'
// `ACP_TEST_BACKGROUND_DELEGATION=1` launches a background subagent the way
// MiniMax Code does: the tool call closes as soon as the child is launched, so
// only the agent's own delegation snapshot says it is still running.
const backgroundDelegation = process.env.ACP_TEST_BACKGROUND_DELEGATION === '1'
// `ACP_TEST_NO_USAGE=1` answers the account usage extension like an agent that
// never implemented it: the standard JSON-RPC "method not found".
const noUsageExtension = process.env.ACP_TEST_NO_USAGE === '1'
// `ACP_TEST_MCP_HTTP=1` advertises the HTTP MCP transport, so a test can show
// that an agent able to speak MCP is still offered no server.
const mcpHttp = process.env.ACP_TEST_MCP_HTTP === '1'
let delegationStatus = 'running'
const delegationSnapshot = () => ({
  schemaVersion: 1,
  rootSessionId: 'remote-1',
  members: [{
    sessionId: 'sub-1',
    parentSessionId: 'remote-1',
    agentName: 'explore',
    task: 'read package.json',
    status: delegationStatus,
    createdAtMs: 1_000,
    updatedAtMs: 1_500,
  }],
})
let currentModeId = 'default'
const modeList = () => ({
  currentModeId,
  availableModes: [
    { id: 'default', name: 'Default', description: 'Prompts for approval' },
    { id: 'acceptEdits', name: 'Accept Edits', description: 'Auto-approves edit tools' },
    { id: 'auto', name: 'Auto', description: 'Auto-approves via the safety classifier' },
    { id: 'dontAsk', name: "Don't Ask", description: 'Refuses instead of prompting' },
    { id: 'yolo', name: 'Bypass Permissions', description: 'Auto-approves all tools' },
  ],
})
let currentModelId = effortVariants ? 'gemini-4-hydrogen-high' : 'fast'
const modelList = () => ({
  currentModelId,
  availableModels: effortVariants
    ? [
      { modelId: 'gemini-4-hydrogen-high', name: 'Gemini 4 Hydrogen (High)' },
      { modelId: 'gemini-4-hydrogen-xhigh', name: 'Gemini 4 Hydrogen (XHigh)' },
      { modelId: 'gemini-4-hydrogen-medium', name: 'Gemini 4 Hydrogen (Medium)' },
      { modelId: 'gemini-4-hydrogen-low', name: 'Gemini 4 Hydrogen (Low)' },
      // A lone id that merely ends in a level has to keep its own row.
      { modelId: 'solo-high', name: 'Solo High' },
    ]
    : [
      // The vendor-metadata shape MiniMax Code uses for a per-model context limit.
      { modelId: 'fast', name: 'Fast', description: 'Reasoning · Vision · New · 0.30x Credit', _meta: { 'fake/model': { contextLimit: 123_456 } } },
      { modelId: 'smart', name: 'Smart' },
    ],
})
const advertisedModels = () => {
  if (advertiseModels) return modelList()
  if (onlyCurrentModel) return { currentModelId: 'auto', availableModels: [] }
  return undefined
}
let configOptions = [
  {
    id: 'model',
    category: 'model',
    currentValue: 'model-a',
    options: [
      { value: 'model-a', name: 'Model A' },
      { value: 'model-b', name: 'Model B' },
    ],
  },
  {
    id: 'reasoning_effort',
    category: 'thought_level',
    currentValue: effortVariants ? 'high' : 'low',
    options: effortVariants
      ? [
        { value: 'low', name: 'Low' },
        { value: 'medium', name: 'Medium' },
        { value: 'high', name: 'High' },
        { value: 'xhigh', name: 'XHigh' },
      ]
      : [
        { value: 'low', name: 'Low' },
        { value: 'high', name: 'High' },
      ],
  },
  // MiniMax Code's shape: the window is a string-valued option, not a model
  // field, so an override has to be pushed through set_config_option.
  {
    id: 'contextWindow',
    category: 'model_config',
    currentValue: '512000',
    options: [
      { value: '512000', name: '512000' },
      { value: '1000000', name: '1000000' },
    ],
  },
  ...modeShape === 'option'
    ? [{
      id: 'permissionMode',
      category: '_permission',
      currentValue: 'default',
      options: [
        { value: 'default', name: 'Default' },
        { value: 'auto', name: 'Auto' },
        { value: 'bypassPermissions', name: 'Bypass Permissions' },
      ],
    }]
    : [],
]

rl.on('line', (line) => {
  if (!line.trim()) return
  const frame = JSON.parse(line)
  if (pendingPermission && frame.id === pendingPermission.id && frame.result !== undefined) {
    const continuation = pendingPermission.onAnswer
    record({ type: 'permission-response', result: frame.result })
    pendingPermission = null
    if (continuation) continuation(frame.result)
    else finishPrompt(frame.result)
    return
  }
  if (frame.id === undefined || !frame.method) return
  record({ type: 'request', method: frame.method, params: frame.params })
  switch (frame.method) {
    case 'initialize': {
      const extensionMethods = [
        ...process.env.ACP_TEST_STEER === '1' ? ['mcode/session/steer'] : [],
        ...delegationExtension ? ['mcode/session/delegation/get', 'mcode/session/delegation/transcript'] : [],
      ]
      send({
        jsonrpc: '2.0',
        id: frame.id,
        result: {
          protocolVersion: 1,
          agentCapabilities: {
            ...process.env.ACP_TEST_IMAGES === '1' ? { promptCapabilities: { image: true } } : {},
            ...mcpHttp ? { mcpCapabilities: { http: true, sse: true } } : {},
          },
          // MiniMax Code's shape: the vendor lists the methods it extends ACP
          // with, including a steer into the running turn.
          ...extensionMethods.length > 0
            ? { _meta: { 'minimax-code/extensions': { version: 1, methods: extensionMethods } } }
            : {},
        },
      })
      return
    }
    case 'session/new':
      send({
        jsonrpc: '2.0',
        id: frame.id,
        result: {
          sessionId: 'remote-1',
          configOptions: process.env.ACP_TEST_NO_CONFIG === '1' ? [] : configOptions,
          ...advertisedModels() === undefined ? {} : { models: advertisedModels() },
          ...modeShape === '1' ? { modes: modeList() } : {},
        },
      })
      return
    case 'session/set_mode':
      currentModeId = frame.params?.modeId ?? currentModeId
      send({ jsonrpc: '2.0', id: frame.id, result: { currentModeId, configOptions } })
      return
    case 'session/set_model':
      if (process.env.ACP_TEST_HANG_MODEL === '1') return
      currentModelId = frame.params?.modelId ?? currentModelId
      send({ jsonrpc: '2.0', id: frame.id, result: { models: modelList(), configOptions } })
      return
    case 'session/set_config_option': {
      if (process.env.ACP_TEST_HANG_CONFIG === '1') return
      const option = configOptions.find((entry) => entry.id === frame.params?.configId)
      if (option) option.currentValue = frame.params?.value
      send({ jsonrpc: '2.0', id: frame.id, result: { configOptions } })
      return
    }
    case 'session/prompt':
      globalThis.lastPromptId = frame.id
      startPrompt(frame.params)
      return
    case 'test/release-prompt':
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
      finishPrompt()
      return
    case 'test/late-update':
      // What an agent does when work it delegated reports back after its prompt
      // already resolved: a session/update with no turn left to deliver it to.
      send({
        jsonrpc: '2.0',
        method: 'session/update',
        params: {
          sessionId: 'remote-1',
          update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'the subagent finished' } },
        },
      })
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
      return
    case 'test/resolve-then-update':
      // The prompt resolves first and the agent only then reports back, which is
      // what a turn watching for late work has to catch.
      finishPrompt()
      setTimeout(() => {
        send({
          jsonrpc: '2.0',
          method: 'session/update',
          params: {
            sessionId: 'remote-1',
            update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'the subagent reported back' } },
          },
        })
        send({ jsonrpc: '2.0', id: frame.id, result: {} })
      }, 300)
      return
    case 'test/steer-answer':
      // The agent answering a message that was steered into the running turn.
      send({
        jsonrpc: '2.0',
        method: 'session/update',
        params: {
          sessionId: 'remote-1',
          update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'steered answer' } },
        },
      })
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
      return
    case 'test/close-open-tool':
      // The delegated work the turn was waiting for reports back.
      send({
        jsonrpc: '2.0',
        method: 'session/update',
        params: {
          sessionId: 'remote-1',
          update: {
            sessionUpdate: 'tool_call_update',
            toolCallId: 'tool-2',
            status: 'completed',
            rawOutput: { text: 'subagent done' },
          },
        },
      })
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
      return
    case 'session/cancel':
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
      return
    case 'mcode/session/steer':
      send({
        jsonrpc: '2.0',
        id: frame.id,
        result: { turnId: 'fake-turn', mode: process.env.ACP_TEST_STEER_MODE ?? 'steered' },
      })
      return
    case 'mcode/session/delegation/get':
      send({ jsonrpc: '2.0', id: frame.id, result: { snapshot: delegationSnapshot() } })
      return
    case 'mcode/session/delegation/transcript':
      record({ type: 'transcript-request', params: frame.params })
      send({
        jsonrpc: '2.0',
        id: frame.id,
        result: {
          targetSessionId: frame.params?.targetSessionId,
          updates: [
            { sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'read package.json' } },
            { sessionUpdate: 'tool_call', toolCallId: 'inner-1', title: 'read', status: 'completed' },
            { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'name: probe' } },
          ],
          hasMore: false,
        },
      })
      return
    case 'test/delegation-update':
      // The extension's push notification: the agent's own view of the
      // subagents it runs, which is what the panel reads.
      delegationStatus = frame.params?.status ?? delegationStatus
      send({
        jsonrpc: '2.0',
        method: 'mcode/session/delegation_update',
        params: { sessionId: 'remote-1', snapshot: delegationSnapshot() },
      })
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
      return
    case 'account/usage_stats':
      if (noUsageExtension) {
        send({ jsonrpc: '2.0', id: frame.id, error: { code: -32601, message: 'Method not found: account/usage_stats' } })
        return
      }
      // The vendor usage extension: an account snapshot with no session behind it.
      send({
        jsonrpc: '2.0',
        id: frame.id,
        result: {
          glm: { kind: 'unavailable' },
          plan: {
            kind: 'success',
            planName: 'Fake Start Plan',
            windows: [
              { key: 'ent-1', label: 'Fake Start Plan · Model A', usagePercent: 12.5, resetsAt: 1797091199000 },
              { key: 'ent-2', label: 'Fake Start Plan · Model B', usagePercent: 0 },
              { key: 'ent-3', label: 'Fake Start Plan · Model C', usagePercent: 'nope' },
            ],
          },
        },
      })
      return
    default:
      send({ jsonrpc: '2.0', id: frame.id, result: {} })
  }
})

function startPrompt(params) {
  const say = (update) => send({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: params.sessionId, update } })
  // `ACP_TEST_PROMPT_ERROR=1` makes the agent refuse the turn the way a provider
  // that rejects the request does: the prompt itself answers with an error.
  if (process.env.ACP_TEST_PROMPT_ERROR === '1') {
    send({
      jsonrpc: '2.0',
      id: globalThis.lastPromptId,
      error: { code: -32000, message: process.env.ACP_TEST_PROMPT_ERROR_MESSAGE ?? 'inference failed (403)' },
    })
    return
  }
  // `ACP_TEST_PLAN=1` makes the agent keep its own task list the way Qoder does:
  // ACP `plan` entries, resent in full for every item it touches.
  if (process.env.ACP_TEST_PLAN === '1') {
    const entries = [
      { content: ' alpha ', priority: 'medium', status: 'pending' },
      { content: 'alpha', priority: 'medium', status: 'in_progress' },
      { content: 'beta', priority: 'high', status: 'in_progress' },
      { content: 'gamma', priority: 'high', status: 'in_progress' },
      { content: 'delta', priority: 'low', status: 'completed' },
      { content: '   ', priority: 'low', status: 'pending' },
    ]
    say({ sessionUpdate: 'plan', entries })
    say({ sessionUpdate: 'plan', entries })
  }
  // `ACP_TEST_BACKGROUND_TOOL=1` leaves work running in the background: the tool
  // call closes at once and the report arrives after the prompt resolved.
  if (process.env.ACP_TEST_BACKGROUND_TOOL === '1') {
    say({
      sessionUpdate: 'tool_call',
      toolCallId: 'bg-1',
      title: 'node -e "setTimeout(()=>{},45000)"',
      kind: 'execute',
      status: 'in_progress',
      rawInput: { command: 'node -e "setTimeout(()=>{},45000)"', run_in_background: true },
    })
    say({ sessionUpdate: 'tool_call_update', toolCallId: 'bg-1', status: 'completed' })
  }
  say({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'thinking' } })
  say({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'hello ' } })
  say({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'from acp' } })
  // `ACP_TEST_REPUBLISH=1` makes the agent replace its configuration mid-turn the
  // way ZCode does once its account snapshot lands: the pushed set is the full
  // option list, and the models it advertised at `session/new` are gone.
  if (process.env.ACP_TEST_REPUBLISH === '1') {
    configOptions = [
      {
        id: 'model',
        category: 'model',
        currentValue: 'account-model',
        options: [{ value: 'account-model', name: 'Account Model' }],
      },
      {
        id: 'reasoning_effort',
        category: 'thought_level',
        currentValue: 'low',
        options: [{ value: 'low', name: 'Low' }],
      },
    ]
    say({ sessionUpdate: 'config_option_update', configOptions })
  }
  say({
    sessionUpdate: 'tool_call',
    toolCallId: 'tool-1',
    title: 'echo tool',
    kind: 'execute',
    status: 'pending',
    rawInput: { command: 'echo hi' },
  })
  say({
    sessionUpdate: 'tool_call_update',
    toolCallId: 'tool-1',
    status: 'completed',
    rawOutput: { text: 'hi' },
  })
  // A tool call the turn never closes: what an agent that handed work to a
  // subagent and is waiting for it leaves behind when its prompt resolves.
  if (process.env.ACP_TEST_OPEN_TOOL === '1') {
    say({
      sessionUpdate: 'tool_call',
      toolCallId: 'tool-2',
      title: 'subagent',
      kind: 'other',
      status: 'in_progress',
      rawInput: { task: 'wait for me' },
    })
  }
  // An agent that hands work to a subagent through a tool call. The subagent's
  // own tool calls arrive on this session without a parent id.
  if (delegationTool) {
    say({
      sessionUpdate: 'tool_call',
      toolCallId: 'task-1',
      title: 'task',
      name: 'task',
      kind: 'other',
      rawInput: {
        description: 'read package.json',
        prompt: 'read package.json and report its name',
        agent_name: 'explore',
        run_in_background: false,
      },
    })
    say({ sessionUpdate: 'tool_call_update', toolCallId: 'task-1', status: 'in_progress' })
    say({
      sessionUpdate: 'tool_call',
      toolCallId: 'inner-1',
      title: 'read',
      kind: 'read',
      status: 'pending',
      rawInput: { path: 'package.json' },
    })
    say({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task-1',
      status: 'completed',
      rawOutput: { details: { final_text: 'name: probe', sub_session_id: 'sub-1' } },
    })
  }
  // A background subagent: the tool call closes the moment the child is
  // launched, so nothing on this session says the work is still running.
  if (backgroundDelegation) {
    say({
      sessionUpdate: 'tool_call',
      toolCallId: 'task-bg',
      title: 'task',
      name: 'task',
      kind: 'other',
      rawInput: {
        description: 'read package.json',
        prompt: 'read package.json and report its name',
        agent_name: 'explore',
        run_in_background: true,
      },
    })
    say({ sessionUpdate: 'tool_call_update', toolCallId: 'task-bg', status: 'completed' })
  }
  if (process.env.ACP_TEST_PERMISSION === '1') {
    pendingPermission = { id: nextRequestId++ }
    const kind = process.env.ACP_TEST_PERMISSION_KIND ?? 'execute'
    const rawInput = process.env.ACP_TEST_PERMISSION_INPUT === undefined
      ? { command: 'echo hi' }
      : JSON.parse(process.env.ACP_TEST_PERMISSION_INPUT)
    send({
      jsonrpc: '2.0',
      id: pendingPermission.id,
      method: 'session/request_permission',
      params: {
        sessionId: params.sessionId,
        toolCall: { toolCallId: 'tool-1', title: 'echo tool', kind, rawInput },
        options: [
          { optionId: 'allow-once', name: 'Allow once', kind: 'allow_once' },
          { optionId: 'allow-always', name: 'Allow always', kind: 'allow_always' },
          { optionId: process.env.ACP_TEST_REJECT_ALWAYS === '1' ? 'reject-always' : 'reject', name: 'Reject', kind: process.env.ACP_TEST_REJECT_ALWAYS === '1' ? 'reject_always' : 'reject_once' },
        ],
      },
    })
    return
  }
  // A held prompt keeps the turn open after its chunks are out, so a test can
  // prove the consumer reads them while `session/prompt` is still pending.
  if (process.env.ACP_TEST_HOLD_PROMPT === '1') return
  const delay = Number(process.env.ACP_TEST_DELAY_MS ?? 0)
  if (delay > 0) setTimeout(finishPrompt, delay)
  else finishPrompt()
}

function finishPrompt(_permission) {
  const id = globalThis.lastPromptId
  send({ jsonrpc: '2.0', id, result: { stopReason: process.env.ACP_TEST_STOP_REASON ?? 'end_turn' } })
}

// Keep the process alive until stdin closes.
rl.on('close', () => process.exit(0))
