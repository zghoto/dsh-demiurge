// Codex server -> client approval requests, projected onto DSH's native
// user-question approval card. The host owns the UI and cancellation; this
// module only translates the closed Codex reply shapes.

import { stableJson } from './mapper.mjs'
import { conservativeReply } from './wire.mjs'
import { ELICITATION_METHOD, planElicitation } from './elicitation.mjs'

export const APPROVAL_METHODS = [
  'item/commandExecution/requestApproval',
  'item/fileChange/requestApproval',
  'item/permissions/requestApproval',
  'item/tool/requestUserInput',
  ELICITATION_METHOD,
  // Legacy names still appear in older app-server builds.
  'execCommandApproval',
  'applyPatchApproval',
]

// The card label doubles as the decision token: the host answers with the label
// it rendered, and replyForChoice maps that label back to Codex's reply union.
// Change a label here and every test that selects it changes with it.
const ALLOW_ONCE = '允许一次'
const ALLOW_SESSION = '本会话内允许'
const DENY = '拒绝'
const CANCEL = '取消'

const clip = (value, limit = 4000) => {
  const text = String(value ?? '')
  return text.length > limit ? `${text.slice(0, limit)}\n…` : text
}

function kindOf(method) {
  if (method === 'item/commandExecution/requestApproval' || method === 'execCommandApproval') return 'command'
  if (method === 'item/fileChange/requestApproval' || method === 'applyPatchApproval') return 'file'
  if (method === 'item/permissions/requestApproval') return 'permissions'
  return method
}

/** A stable, narrow identity for a session grant. null means no safe scope. */
export function approvalKey(method, params = {}) {
  const kind = kindOf(method)
  if (kind === 'command') {
    const command = params.command ?? params.cmd
    if (typeof command !== 'string' || command.length === 0) return null
    return `command:${stableJson({ command, cwd: params.cwd ?? null })}`
  }
  if (kind === 'file') {
    const root = params.grantRoot ?? params.path
    return typeof root === 'string' && root.length > 0 ? `file:${root}` : null
  }
  if (kind === 'permissions') return `permissions:${stableJson(params.permissions ?? {})}`
  return null
}

function describeApproval(method, params = {}) {
  const kind = kindOf(method)
  if (kind === 'command') {
    return {
      title: '允许执行命令',
      detail: clip([
        params.command ?? params.cmd ?? '（未提供命令）',
        params.cwd ? `工作目录：${params.cwd}` : null,
        params.reason ? `原因：${params.reason}` : null,
      ].filter(Boolean).join('\n')),
    }
  }
  if (kind === 'file') {
    return {
      title: '允许修改文件',
      detail: clip([
        `范围：${params.grantRoot ?? params.path ?? '当前工作区'}`,
        params.reason ? `原因：${params.reason}` : null,
      ].filter(Boolean).join('\n')),
    }
  }
  if (kind === 'permissions') {
    return {
      title: '授予权限',
      detail: clip([
        stableJson(params.permissions ?? {}),
        params.reason ? `原因：${params.reason}` : null,
      ].filter(Boolean).join('\n')),
    }
  }
  return { title: '允许此操作', detail: clip(params.reason ?? stableJson(params)) }
}

/**
 * Build the single approval question the host requires. Session grants are
 * offered only when Codex advertises that decision and the operation has a
 * stable identity.
 */
export function buildApprovalQuestion(method, params = {}) {
  const available = Array.isArray(params.availableDecisions)
    ? params.availableDecisions
    : ['accept', 'decline', 'cancel']
  if (!available.includes('accept') && !available.includes('acceptForSession')) return null
  const canSession = available.includes('acceptForSession') && approvalKey(method, params) !== null
  const reject = available.includes('decline') ? DENY : CANCEL
  const { title, detail } = describeApproval(method, params)
  const options = [
    { label: ALLOW_ONCE, description: '仅本次执行此操作。' },
    ...(canSession ? [{ label: ALLOW_SESSION, description: '本会话内不再询问这一操作。' }] : []),
    { label: reject, description: reject === CANCEL ? '取消此操作。' : '拒绝此操作。' },
  ]
  return {
    id: 'native-approval',
    question: title,
    detail,
    header: '审批',
    options,
    intent: {
      kind: 'approval',
      approve: ALLOW_ONCE,
      reject,
      ...canSession ? { always: ALLOW_SESSION } : {},
      subject: { name: '原生 CLI' },
      // The card is Chinese in every locale: the host renders the top-level
      // text, and any client that reads display.* gets the same copy.
      display: {
        question: { en: title, zh: title },
        detail: { en: detail, zh: detail },
        approve: { en: ALLOW_ONCE, zh: ALLOW_ONCE },
      },
    },
  }
}

/** Translate the selected host option back into Codex's closed reply union. */
export function replyForChoice(method, params = {}, choice) {
  const available = Array.isArray(params.availableDecisions)
    ? params.availableDecisions
    : ['accept', 'decline', 'cancel']
  if (choice === ALLOW_SESSION) {
    if (available.includes('acceptForSession')) {
      return kindOf(method) === 'permissions'
        ? { permissions: params.permissions ?? {}, scope: 'session' }
        : { decision: 'acceptForSession' }
    }
    if (available.includes('accept') || kindOf(method) === 'permissions') {
      return kindOf(method) === 'permissions'
        ? { permissions: params.permissions ?? {}, scope: 'turn' }
        : { decision: 'accept' }
    }
  }
  if (choice === ALLOW_ONCE) {
    return kindOf(method) === 'permissions'
      ? { permissions: params.permissions ?? {}, scope: 'turn' }
      : { decision: 'accept' }
  }
  if (kindOf(method) === 'permissions') return { permissions: {}, scope: 'turn' }
  if (available.includes('decline')) return { decision: 'decline' }
  if (available.includes('cancel')) return { decision: 'cancel' }
  return conservativeReply(method)
}

function userQuestions(params = {}) {
  if (!Array.isArray(params.questions)) return []
  return params.questions.map((question, index) => ({
    id: typeof question?.id === 'string' ? question.id : `question-${index + 1}`,
    question: typeof question?.question === 'string' ? question.question : '请回答以下问题。',
    ...typeof question?.header === 'string' && question.header ? { header: question.header } : {},
    ...Array.isArray(question?.options)
      ? {
        options: question.options.map((option) => ({
          label: String(option?.label ?? ''),
          ...option?.description === undefined ? {} : { description: String(option.description) },
        })).filter((option) => option.label.length > 0),
      }
      : {},
  }))
}

function userInputReply(params, answer) {
  const questions = userQuestions(params)
  const byId = new Map((answer?.answers ?? []).map((item) => [item.id, item]))
  const answers = {}
  for (const question of questions) {
    const given = byId.get(question.id)
    const values = [...(given?.selected ?? [])]
    if (typeof given?.custom === 'string' && given.custom.length > 0) values.push(given.custom)
    answers[question.id] = { answers: values }
  }
  return { answers }
}

export class CodexApprovals {
  constructor(options = {}) {
    this.ask = options.ask ?? null
    this.agentForSession = options.agentForSession ?? (() => undefined)
    this.store = options.store ?? null
    this.ledger = options.ledger ?? { record() {} }
    this.onDiagnostic = options.onDiagnostic ?? (() => {})
    this.pending = 0
  }

  async askHost(request) {
    if (!this.ask) throw new Error('DSH user questions are unavailable')
    this.pending++
    try {
      return await this.ask(request)
    } finally {
      this.pending--
    }
  }

  async handle(method, params, request, active) {
    if (method === 'item/tool/requestUserInput') return this.askUserInput(params, active)
    if (method === ELICITATION_METHOD) return this.elicit(params, active)

    const key = approvalKey(method, params)
    if (key && this.store?.isAllowed(active.sessionId, key)) {
      this.ledger.record({ kind: 'approval-auto', method, sessionId: active.sessionId, threadId: active.threadId, key })
      return replyForChoice(method, params, ALLOW_SESSION)
    }

    const question = buildApprovalQuestion(method, params)
    if (!question) return conservativeReply(method)
    this.ledger.record({
      kind: 'approval-requested',
      method,
      sessionId: active.sessionId,
      threadId: active.threadId,
      key,
      detail: question.detail,
    })
    try {
      const agent = active.agent ?? this.agentForSession(active.sessionId)
      const answer = await this.askHost({ agent, questions: [question], signal: active.signal })
      const choice = answer?.answers?.find((item) => item.id === question.id)?.selected?.[0]
      if (choice === ALLOW_SESSION && key) this.store?.allow(active.sessionId, key)
      this.ledger.record({
        kind: 'approval',
        method,
        sessionId: active.sessionId,
        threadId: active.threadId,
        choice: choice ?? 'skipped',
        key,
      })
      return replyForChoice(method, params, choice)
    } catch (error) {
      this.ledger.record({ kind: 'approval-failed', method, sessionId: active.sessionId, threadId: active.threadId, error: String(error) })
      this.onDiagnostic({ at: new Date().toISOString(), kind: 'approval-failed', method, error: String(error) })
      return conservativeReply(method)
    }
  }

  async elicit(params, active) {
    const plan = planElicitation(params)
    // `shape`, not `kind`: the ledger's own `kind` names the event and must survive the spread.
    const note = { method: ELICITATION_METHOD, sessionId: active.sessionId, threadId: active.threadId, mode: plan.mode, shape: plan.kind, server: plan.server, fields: plan.fields }
    if (plan.questions.length === 0) {
      this.ledger.record({ kind: 'elicitation-unsupported', ...note })
      return plan.resolve(null)
    }
    this.ledger.record({ kind: 'elicitation-requested', ...note })
    try {
      const agent = active.agent ?? this.agentForSession(active.sessionId)
      const answer = await this.askHost({ agent, questions: plan.questions, signal: active.signal })
      const reply = plan.resolve(answer)
      this.ledger.record({ kind: 'elicitation', ...note, action: reply.action })
      return reply
    } catch (error) {
      this.ledger.record({ kind: 'elicitation-failed', ...note, error: String(error) })
      this.onDiagnostic({ at: new Date().toISOString(), kind: 'elicitation-failed', error: String(error) })
      return conservativeReply(ELICITATION_METHOD)
    }
  }

  async askUserInput(params, active) {
    const questions = userQuestions(params)
    if (questions.length === 0) return conservativeReply('item/tool/requestUserInput')
    try {
      const agent = active.agent ?? this.agentForSession(active.sessionId)
      const answer = await this.askHost({ agent, questions, signal: active.signal })
      this.ledger.record({ kind: 'user-input', sessionId: active.sessionId, threadId: active.threadId, questions: questions.length })
      return userInputReply(params, answer)
    } catch (error) {
      this.ledger.record({ kind: 'user-input-failed', sessionId: active.sessionId, threadId: active.threadId, error: String(error) })
      return conservativeReply('item/tool/requestUserInput')
    }
  }
}
