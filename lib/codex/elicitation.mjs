// `mcpServer/elicitation/request` -> DSH user questions -> MCP reply.
//
// The host answers in option labels and free text; MCP asks in JSON Schema.
// One question per requested property is the only projection that keeps both
// halves honest: a label stays the label it was, and every value travels back
// as the type its schema declared.

export const ELICITATION_METHOD = 'mcpServer/elicitation/request'

const FORM_MODES = new Set(['form', 'openai/form', 'openaiForm'])
const ACCEPT = '接受'
const DECLINE = '拒绝'
const OPEN_URL = '打开链接'
const DECLINE_REPLY = { action: 'decline', content: null, _meta: null }

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value) => (typeof value === 'string' && value.length > 0 ? value : undefined)
const lines = (...parts) => parts.filter((part) => typeof part === 'string' && part.length > 0).join('\n')

const answerOf = (answer, id) => (answer?.answers ?? []).find((item) => item?.id === id)
const selected = (answer, id) => {
  const given = answerOf(answer, id)
  return Array.isArray(given?.selected) ? given.selected.map(String) : []
}

/** `[{ label, value }]` for a schema that offers a fixed set, else null. */
function choicesOf(schema) {
  if (schema.type === 'string' && Array.isArray(schema.enum) && schema.enum.length > 0) {
    const names = Array.isArray(schema.enumNames) ? schema.enumNames : []
    return schema.enum.map((value, index) => ({ label: text(names[index]) ?? String(value), value }))
  }
  const titled = (options) => (Array.isArray(options) ? options : [])
    .filter((option) => isObject(option) && typeof option.const === 'string')
    .map((option) => ({ label: text(option.title) ?? option.const, value: option.const }))
  if (schema.type === 'string') {
    const options = titled(schema.oneOf)
    return options.length > 0 ? options : null
  }
  if (schema.type === 'array' && isObject(schema.items)) {
    if (Array.isArray(schema.items.enum) && schema.items.enum.length > 0) {
      return schema.items.enum.map((value) => ({ label: String(value), value }))
    }
    const options = titled(schema.items.anyOf)
    return options.length > 0 ? options : null
  }
  return null
}

const constraints = (schema) => [
  typeof schema.minLength === 'number' ? `不少于 ${schema.minLength} 个字符` : undefined,
  typeof schema.maxLength === 'number' ? `不超过 ${schema.maxLength} 个字符` : undefined,
  typeof schema.minimum === 'number' ? `不小于 ${schema.minimum}` : undefined,
  typeof schema.maximum === 'number' ? `不大于 ${schema.maximum}` : undefined,
  typeof schema.minItems === 'number' ? `至少选择 ${schema.minItems} 项` : undefined,
  typeof schema.maxItems === 'number' ? `最多选择 ${schema.maxItems} 项` : undefined,
  schema.default === undefined ? undefined : `默认值：${JSON.stringify(schema.default)}`,
]

/** One requested property as a host question plus its read-back rule. */
function project(key, schema, required) {
  const field = { key, id: `field:${key}`, required, question: text(schema.title) ?? key }
  const detail = lines(text(schema.description), ...constraints(schema))
  if (detail.length > 0) field.detail = detail

  if (schema.type === 'boolean') {
    field.options = [{ label: '是' }, { label: '否' }]
    field.read = (answer) => {
      const picked = selected(answer, field.id)
      return picked.includes('是') ? true : picked.includes('否') ? false : undefined
    }
    return field
  }

  const choices = choicesOf(schema)
  if (choices !== null) {
    field.options = choices.map((choice) => ({ label: choice.label }))
    field.multiSelect = schema.type === 'array'
    field.read = (answer) => {
      const picked = selected(answer, field.id)
        .map((label) => choices.find((choice) => choice.label === label)?.value)
        .filter((value) => value !== undefined)
      if (schema.type === 'array') return picked.length > 0 ? picked : undefined
      return picked[0]
    }
    return field
  }

  // Free text: an optionless question, so the host stores the typed answer in
  // `custom` and leaves `selected` empty.
  field.read = (answer) => {
    const typed = text(answerOf(answer, field.id)?.custom)?.trim()
    if (typed === undefined || typed.length === 0) return undefined
    if (schema.type !== 'number' && schema.type !== 'integer') return typed
    const parsed = Number(typed)
    if (!Number.isFinite(parsed)) return undefined
    if (schema.type === 'integer' && !Number.isInteger(parsed)) return undefined
    return parsed
  }
  return field
}

/** Strip the read-back rule: the host only ever sees a question. */
const toHost = (field) => ({
  id: field.id,
  question: field.question,
  ...field.detail === undefined ? {} : { detail: field.detail },
  header: field.required ? '必填' : '选填',
  ...field.options === undefined ? {} : { options: field.options },
  ...field.multiSelect === true ? { multiSelect: true } : {},
})

/**
 * Host questions for one elicitation, plus the reply builder for its answers.
 * A mode this adapter cannot complete declines without asking: presenting a
 * card whose only outcome is a refusal is theater.
 */
export function planElicitation(params = {}) {
  const mode = params.mode
  const base = { mode: mode ?? null, server: params.serverName ?? null }

  if (mode === 'openai/userVerification') {
    // The real flow is a separate `userVerification/verify` client request
    // carrying a proof; no text card can carry one, and accepting would claim
    // a verification this adapter never performed.
    return { ...base, kind: 'verification', questions: [], resolve: () => DECLINE_REPLY }
  }

  if (mode === 'url') {
    return {
      ...base,
      kind: 'url',
      questions: [{
        id: 'url',
        question: '需要打开一个链接',
        detail: lines(text(params.message), params.url ? `链接：${params.url}` : undefined),
        header: '确认',
        options: [
          { label: OPEN_URL, description: '我已打开链接并完成其中的操作。' },
          { label: DECLINE, description: '不打开这个链接。' },
        ],
      }],
      // content is `{}` because an accepted url-mode elicitation submits no
      // fields; the exact shape is unverified until a real payload is seen.
      resolve: (answer) => (selected(answer, 'url')[0] === OPEN_URL
        ? { action: 'accept', content: {}, _meta: null }
        : DECLINE_REPLY),
    }
  }

  if (!FORM_MODES.has(mode)) return { ...base, kind: 'unsupported', questions: [], resolve: () => DECLINE_REPLY }

  const schema = isObject(params.requestedSchema) ? params.requestedSchema : {}
  const required = new Set(Array.isArray(schema.required) ? schema.required : [])
  const fields = Object.entries(isObject(schema.properties) ? schema.properties : {})
    .filter(([, property]) => isObject(property))
    .map(([key, property]) => project(key, property, required.has(key)))
  if (fields.length === 0) return { ...base, kind: 'unsupported', questions: [], resolve: () => DECLINE_REPLY }

  const questions = fields.map(toHost)
  const intro = text(params.message)
  if (intro !== undefined) questions[0] = { ...questions[0], detail: lines(intro, questions[0].detail) }
  questions.push({
    id: 'decision',
    question: '提交以上回答？',
    header: '确认',
    options: [
      { label: ACCEPT, description: '提交以上回答。' },
      { label: DECLINE, description: '不提供任何信息。' },
    ],
  })

  return {
    ...base,
    kind: 'form',
    fields: fields.map((field) => field.key),
    questions,
    resolve: (answer) => {
      // A skipped decision question is a refusal, never a permission.
      if (selected(answer, 'decision')[0] !== ACCEPT) return DECLINE_REPLY
      const content = {}
      for (const field of fields) {
        const value = field.read(answer)
        if (value === undefined && field.required) return DECLINE_REPLY
        if (value !== undefined) content[field.key] = value
      }
      return { action: 'accept', content, _meta: null }
    },
  }
}
