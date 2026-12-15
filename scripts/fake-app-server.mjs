// A scriptable stand-in for `codex app-server --stdio`, so the wire and adapter
// can be tested without spending Codex quota. Each mode reproduces one protocol
// situation; none of them talk to a model.
import { createInterface } from 'node:readline'

const script = JSON.parse(process.argv[2] ?? '{"mode":"echo"}')
const send = (frame) => process.stdout.write(JSON.stringify(frame) + '\n')

const rl = createInterface({ input: process.stdin })
let nextRequestId = 900
let nextThreadId = 1
let nextTurnId = 1
let pendingApproval = null

rl.on('line', (line) => {
  if (!line.trim()) return
  let frame
  try { frame = JSON.parse(line) } catch { return }

  // The approval client answers this id; only then may the fake turn end.
  if (pendingApproval && frame.id === pendingApproval.id && frame.result !== undefined) {
    const { threadId, turnId } = pendingApproval
    pendingApproval = null
    const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
    const text = 'approved'
    const item = { type: 'agentMessage', id: 'msg-after-approval', text, phase: 'final_answer' }
    say('item/started', { item })
    say('item/completed', { item })
    say('turn/completed', { turn: { id: turnId, status: 'completed', items: [], error: null } })
    return
  }

  // Server -> client request, answered with whatever the client replies.
  if (frame.id === undefined && frame.method === 'go') {
    if (script.mode === 'server-request') {
      send({ jsonrpc: '2.0', id: nextRequestId++, method: script.method ?? 'item/tool/call', params: { itemId: 'i1', threadId: 't1', turnId: 'u1' } })
    } else if (script.mode === 'notify') {
      send({ jsonrpc: '2.0', method: 'item/agentMessage/delta', params: { itemId: 'm1', delta: 'hello', threadId: 't1', turnId: 'u1' } })
    } else if (script.mode === 'garbage') {
      process.stdout.write('this is not json\n')
      send({ jsonrpc: '2.0', method: 'warning', params: { message: 'still alive' } })
    } else if (script.mode === 'exit') {
      process.exit(0)
    }
    return
  }

  if (frame.id === undefined) return

  // A crash mid-request: die without answering, so pending callers must be
  // rejected by the stream ending rather than left hanging.
  if (script.mode === 'exit') {
    process.exit(0)
  }

  if (script.mode === 'silent') return

  if (frame.method === 'initialize') {
    if (script.mode === 'refuse') {
      send({ jsonrpc: '2.0', id: frame.id, error: { code: -32603, message: 'refused' } })
      return
    }
    send({
      jsonrpc: '2.0',
      id: frame.id,
      result: { userAgent: 'fake/1.0', codexHome: 'C:\\Users\\test\\.codex', platformFamily: 'windows', platformOs: 'windows' },
    })
    return
  }

  if (frame.method === 'account/rateLimits/read') {
    send({
      jsonrpc: '2.0',
      id: frame.id,
      result: {
        rateLimits: {
          limitId: 'codex',
          primary: { usedPercent: 55, windowDurationMins: 300, resetsAt: 1796636847 },
          secondary: { usedPercent: 61, windowDurationMins: 10080, resetsAt: 1796898328 },
          planType: 'plus',
        },
      },
    })
    return
  }

  if (frame.method === 'model/list') {
    if (script.mode === 'model-list-error') {
      send({ jsonrpc: '2.0', id: frame.id, error: { code: -32603, message: 'model catalog unavailable' } })
      return
    }
    send({
      jsonrpc: '2.0',
      id: frame.id,
      result: {
        data: [
          {
            id: 'gpt-6-luna',
            model: 'gpt-6-luna',
            displayName: 'GPT-6 Luna',
            description: 'Fake catalog model.',
            hidden: false,
            supportedReasoningEfforts: [
              { reasoningEffort: 'low', description: 'Fast' },
              { reasoningEffort: 'high', description: 'Deep' },
            ],
            defaultReasoningEffort: 'low',
            inputModalities: ['text', 'image'],
          },
          {
            id: 'gpt-6.2-sol',
            model: 'gpt-6.2-sol',
            displayName: 'GPT-6.2 Sol',
            description: 'Second fake catalog model.',
            hidden: false,
            supportedReasoningEfforts: [{ reasoningEffort: 'medium' }],
            defaultReasoningEffort: 'medium',
            inputModalities: ['text'],
          },
        ],
        nextCursor: null,
      },
    })
    return
  }

  // A process that dies the moment a turn is requested: the adapter must fail
  // the turn rather than wait for its idle timeout.
  if (script.mode === 'die-on-turn' && frame.method === 'turn/start') {
    process.exit(0)
  }

  if (script.mode === 'error') {
    send({ jsonrpc: '2.0', id: frame.id, error: { code: -32603, message: 'failed to submit turn input: ActiveTurnOutputSchemaMismatch' } })
    return
  }

  // `turn-error` fails only the turn, so thread/start succeeds and the adapter
  // reaches the point where it records and then reports.
  if (script.mode === 'turn-error' && frame.method === 'turn/start') {
    send({ jsonrpc: '2.0', id: frame.id, error: { code: -32603, message: 'failed to submit turn input: ActiveTurnOutputSchemaMismatch' } })
    return
  }

  if (frame.method === 'thread/resume') {
    // `resume-path-gated` models a build that refuses `path` without the
    // experimental API: the adapter must retry by thread id, not start over.
    if (script.mode === 'resume-path-gated' && frame.params?.path) {
      send({ jsonrpc: '2.0', id: frame.id, error: { code: -32602, message: 'thread/resume.path requires experimentalApi capability' } })
      return
    }
    // `resume-fails` models a thread that no longer exists: the adapter must
    // fall back to a new thread rather than fail the turn.
    if (script.mode === 'resume-fails') {
      send({ jsonrpc: '2.0', id: frame.id, error: { code: -32602, message: 'session thread-missing is archived' } })
      return
    }
    send({
      jsonrpc: '2.0',
      id: frame.id,
      result: {
        thread: { id: frame.params?.threadId ?? 'thread-fake-1', ephemeral: false },
        model: 'gpt-6-luna',
        cwd: process.cwd(),
      },
    })
    return
  }

  if (frame.method === 'thread/start') {
    send({
      jsonrpc: '2.0',
      id: frame.id,
      result: { thread: { id: `thread-fake-${nextThreadId++}`, ephemeral: false, path: 'C:\\fake\\rollout.jsonl' }, model: 'gpt-6-luna', cwd: process.cwd() },
    })
    return
  }

  if (frame.method === 'turn/start') {
    const threadId = frame.params?.threadId ?? 'thread-fake-1'
    const turnId = `turn-fake-${nextTurnId++}`
    send({ jsonrpc: '2.0', id: frame.id, result: { turn: { id: turnId, status: 'inProgress', items: [] } } })
    if (script.mode === 'slow-turn') {
      // Open a block, then stay silent so the caller can abort mid-turn.
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      say('item/started', { item: { type: 'agentMessage', id: 'msg-slow', text: '', phase: 'final_answer' } })
      say('item/agentMessage/delta', { itemId: 'msg-slow', delta: 'partial answer' })
      return
    }
    if (script.mode === 'output-schema') {
      if (JSON.stringify(frame.params?.outputSchema) !== JSON.stringify(script.expected)) {
        send({ jsonrpc: '2.0', id: frame.id, error: { code: -32602, message: 'outputSchema was not forwarded unchanged' } })
        return
      }
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      const item = { type: 'agentMessage', id: 'msg-output-schema', text: '{"a":"ok"}', phase: 'final_answer' }
      say('item/started', { item })
      say('item/completed', { item })
      say('turn/completed', { turn: { id: turnId, status: 'completed', items: [], error: null } })
      return
    }
    if (script.mode === 'approval') {
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      if (typeof script.prefixText === 'string') {
        const item = { type: 'agentMessage', id: 'msg-before-approval', text: script.prefixText, phase: 'commentary' }
        say('item/started', { item })
        say('item/agentMessage/delta', { itemId: item.id, delta: script.prefixText })
      }
      pendingApproval = { id: nextRequestId++, threadId, turnId }
      send({
        jsonrpc: '2.0',
        id: pendingApproval.id,
        method: 'item/commandExecution/requestApproval',
        params: {
          threadId,
          turnId,
          itemId: 'cmd-approval-1',
          command: 'echo approval-test',
          cwd: process.cwd(),
          reason: 'Exercise the approval bridge.',
          availableDecisions: ['accept', 'acceptForSession', 'decline', 'cancel'],
        },
      })
      return
    }
    if (script.mode === 'elicitation') {
      // A real MCP elicitation: turnId is null and the schema is form-mode.
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      pendingApproval = { id: nextRequestId++, threadId, turnId }
      send({
        jsonrpc: '2.0',
        id: pendingApproval.id,
        method: 'mcpServer/elicitation/request',
        params: {
          threadId,
          turnId: null,
          serverName: 'fake-mcp',
          environmentId: null,
          mode: 'form',
          _meta: null,
          message: '配置一下部署参数',
          requestedSchema: {
            type: 'object',
            properties: {
              name: { type: 'string', title: '名称', minLength: 2 },
              replicas: { type: 'integer', title: '副本数', minimum: 1, maximum: 8 },
              notify: { type: 'boolean', title: '通知我' },
            },
            required: ['name', 'replicas'],
          },
        },
      })
      return
    }
    if (script.mode === 'concurrent-turns') {
      setTimeout(() => {
        const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
        const item = { type: 'agentMessage', id: `msg-${turnId}`, text: `answer ${threadId}` }
        say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
        say('item/started', { item })
        say('item/completed', { item })
        say('turn/completed', { turn: { id: turnId, status: 'completed', items: [], error: null } })
      }, threadId === 'thread-fake-1' ? 20 : 250)
      return
    }
    if (script.mode === 'full-turn' || script.mode === 'resume-fails' || script.mode === 'resume-path-gated') {
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      say('item/started', { item: { type: 'agentMessage', id: 'msg-1', text: '', phase: 'final_answer' } })
      say('item/agentMessage/delta', { itemId: 'msg-1', delta: 'hello ' })
      say('item/agentMessage/delta', { itemId: 'msg-1', delta: 'from codex' })
      say('item/completed', { item: { type: 'agentMessage', id: 'msg-1', text: 'hello from codex', phase: 'final_answer' } })
      say('item/started', { item: { type: 'mcpToolCall', id: 'exec-1', server: 'pacer_progress', tool: 'report_progress', arguments: { note: 'x' }, status: 'inProgress', result: null } })
      say('item/completed', { item: { type: 'mcpToolCall', id: 'exec-1', server: 'pacer_progress', tool: 'report_progress', arguments: { note: 'x' }, status: 'completed', result: { content: [] }, durationMs: 3 } })
      say('thread/tokenUsage/updated', {
        tokenUsage: {
          last: { totalTokens: 1050, inputTokens: 1000, cachedInputTokens: 400, cacheWriteInputTokens: 0, outputTokens: 50, reasoningOutputTokens: 10 },
          total: { totalTokens: 1050 },
          modelContextWindow: 258400,
        },
      })
      say('account/rateLimits/updated', {
        rateLimits: {
          limitId: 'codex',
          primary: { usedPercent: 42, windowDurationMins: 300, resetsAt: 1796636847 },
          secondary: { usedPercent: 61, windowDurationMins: 10080, resetsAt: 1796898328 },
          credits: { hasCredits: false, unlimited: false, balance: '0' },
          planType: 'plus',
        },
      })
      say('turn/completed', { turn: { id: turnId, status: 'completed', items: [], error: null } })
    }
    // A turn that completes normally while the account window is exhausted.
    if (script.mode === 'quota') {
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      say('account/rateLimits/updated', { rateLimits: script.rateLimits ?? {} })
      const item = { type: 'agentMessage', id: 'msg-quota', text: 'still answering', phase: 'final_answer' }
      say('item/started', { item })
      say('item/completed', { item })
      say('turn/completed', { turn: { id: turnId, status: 'completed', items: [], error: null } })
      return
    }
    // A turn the provider refuses because the account's usage limit is spent.
    if (script.mode === 'quota-fail') {
      const say = (method, params) => send({ jsonrpc: '2.0', method, params: { threadId, turnId, ...params } })
      say('turn/started', { turn: { id: turnId, status: 'inProgress', items: [] } })
      say('turn/completed', {
        turn: {
          id: turnId,
          status: 'failed',
          items: [],
          error: {
            message: script.message ?? 'usage limit exceeded',
            codexErrorInfo: script.codexErrorInfo ?? 'usageLimitExceeded',
          },
        },
      })
      return
    }
    return
  }

  send({ jsonrpc: '2.0', id: frame.id, result: { ok: true, method: frame.method } })
})

// Keep the process alive until stdin closes.
rl.on('close', () => process.exit(0))
