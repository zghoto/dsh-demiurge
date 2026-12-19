// Agent tools for visual delegation blueprints:
//   - propose_nodes : stage gray preview cards on the canvas for user approval
//   - pass_note     : send a point-to-point note between blueprint nodes
//   - graph_inspect : read compact status & summaries of the current blueprint

import { projectGraph } from './state.mjs'

const textOutput = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value) }],
}

export function registerGraphTools({ scope, tools, store, scheduler, runner, ledger, name = 'demiurge' }) {
  if (!tools?.register) return

  const rootSessionOfExec = (exec) => {
    const raw = exec?.agent?.id ?? exec?.agent?.session?.id
    if (typeof raw !== 'string' || raw.length === 0) return null
    return runner.resolveRootSession(raw) ?? raw
  }

  const nodeIdOfExec = (exec, rootSessionId) => {
    const raw = exec?.agent?.id ?? exec?.agent?.session?.id
    if (!raw || raw === rootSessionId) return 'N0'
    return store.findNodeByChildSession(rootSessionId, raw)?.id ?? 'N0'
  }

  scope.effect(() => tools.register({
    name: 'propose_nodes',
    description:
      'Propose a set of visual task nodes and optional dependency edges on the conversation’s delegation blueprint. '
      + 'Nodes appear as pending gray preview cards on the canvas so the user can edit routes/models and confirm before execution.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short title for this collaboration proposal.' },
        nodes: {
          type: 'array',
          description: 'Operations to add, update, or remove blueprint nodes.',
          items: {
            type: 'object',
            properties: {
              key: { type: 'string', description: 'Optional temporary key (e.g. "step1") so later items can reference it in parentId or deps.' },
              action: { type: 'string', enum: ['add', 'update', 'remove'], description: 'Default add.' },
              nodeId: { type: 'string', description: 'Existing node id for update/remove.' },
              parentId: { type: 'string', description: 'Parent node id or earlier key; defaults to N0.' },
              title: { type: 'string', description: 'Short node title (<= 24 chars).' },
              brief: { type: 'string', description: 'One-line summary shown on the card.' },
              prompt: { type: 'string', description: 'Full task instruction sent when this node runs.' },
              backend: { type: 'string', description: 'Target backend/provider id: dsh, codex-native, or any configured ACP provider id.' },
              model: { type: 'string', description: 'Optional model id for the target backend.' },
              inheritContext: { type: 'boolean', description: 'Whether to inherit parent conversation summary by default.' },
              deps: {
                type: 'array',
                description: 'Upstream dependency node ids or temporary keys. Each entry can be a string or { from, mode: "brief" | "full" }.',
                items: {
                  oneOf: [
                    { type: 'string' },
                    {
                      type: 'object',
                      properties: {
                        from: { type: 'string' },
                        mode: { type: 'string', enum: ['brief', 'full'] },
                      },
                      required: ['from'],
                    },
                  ],
                },
              },
            },
          },
        },
      },
      required: ['nodes'],
    },
    output: textOutput,
    async execute(args, exec) {
      const sessionId = rootSessionOfExec(exec)
      if (!sessionId) throw new Error('propose_nodes needs a live session')
      const ops = Array.isArray(args?.nodes) ? args.nodes : []
      if (ops.length === 0) return 'No nodes were supplied in the proposal.'
      const byNodeId = nodeIdOfExec(exec, sessionId)
      const proposal = store.createProposal(sessionId, {
        byNodeId,
        title: args?.title || '',
        ops,
      })
      ledger?.record?.({ kind: 'graph-propose', sessionId, proposalId: proposal.id, count: proposal.ops.length })
      return JSON.stringify({
        ok: true,
        proposalId: proposal.id,
        title: proposal.title,
        count: proposal.ops.length,
        message: `Proposal ${proposal.id} (${proposal.ops.length} node(s)) is now staged on the Delegation Blueprint canvas awaiting user confirmation.`,
      })
    },
  }), `${name}: propose_nodes`)

  scope.effect(() => tools.register({
    name: 'pass_note',
    description:
      'Send a point-to-point note to another task node on the delegation blueprint. '
      + 'If the target node is idle, it wakes up for a follow-up turn; if running, the note is steered in. Set reply=true to receive its answer automatically.',
    parameters: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'Target node id, e.g. "N2".' },
        text: { type: 'string', description: 'Note content (up to 2000 chars).' },
        reply: { type: 'boolean', description: 'When true, automatically send back the target node’s final answer when its turn finishes.' },
      },
      required: ['to', 'text'],
    },
    output: textOutput,
    async execute(args, exec) {
      const sessionId = rootSessionOfExec(exec)
      if (!sessionId) throw new Error('pass_note needs a live session')
      const from = nodeIdOfExec(exec, sessionId)
      const note = store.addNote(sessionId, {
        from,
        to: String(args?.to ?? '').trim(),
        text: String(args?.text ?? ''),
        wantReply: args?.reply === true,
      })
      const delivery = await scheduler.deliverNote(sessionId, note, exec?.agent)
      ledger?.record?.({ kind: 'graph-note', sessionId, noteId: note.id, from, to: note.to, status: delivery.status })
      return JSON.stringify({
        ok: true,
        noteId: note.id,
        from,
        to: note.to,
        delivery: delivery.status,
      })
    },
  }), `${name}: pass_note`)

  scope.effect(() => tools.register({
    name: 'graph_inspect',
    description: 'Inspect the current conversation’s delegation blueprint: nodes, statuses, pending proposals, and human inbox items.',
    parameters: { type: 'object', properties: {} },
    output: textOutput,
    async execute(_args, exec) {
      const sessionId = rootSessionOfExec(exec)
      if (!sessionId) return 'graph_inspect needs a live session.'
      const graph = store.getOrCreate(sessionId)
      const snapshot = projectGraph(graph, scheduler.runtimeView())
      const lines = [
        `Blueprint rev=${snapshot.rev} · layout=${snapshot.layout} · running=${snapshot.stats.running}/${snapshot.stats.concurrency.limit}`,
        '',
        'Nodes:',
        ...snapshot.nodes.map((node) => {
          const deps = (node.deps ?? []).map((dep) => `${dep.from}(${dep.mode})`).join(', ')
          const summary = node.latestSummary ? ` — ${node.latestSummary.slice(0, 120)}` : ''
          return `- ${node.id} [${node.status}] (${node.route?.providerId ?? 'dsh'}${node.route?.model ? '/' + node.route.model : ''}) "${node.title}" parent=${node.parentId ?? '-'}${deps ? ` deps=[${deps}]` : ''}${summary}`
        }),
      ]
      if (snapshot.proposals.length > 0) {
        lines.push('', `Pending proposals: ${snapshot.proposals.map((p) => `${p.id}(${p.ops.length} ops)`).join(', ')}`)
      }
      if (snapshot.stats.pendingInbox > 0) {
        lines.push('', `Pending inbox items: ${snapshot.stats.pendingInbox}`)
      }
      return lines.join('\n')
    },
  }), `${name}: graph_inspect`)
}
