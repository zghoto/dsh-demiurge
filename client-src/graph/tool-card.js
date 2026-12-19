// Inline message-stream cards registered on `tool.call.toolview` for
// `delegate`, `propose_nodes`, and `pass_note`.

function parseJsonSafe(raw) {
  if (raw && typeof raw === 'object') return raw
  if (typeof raw !== 'string') return null
  try { return JSON.parse(raw) } catch { return null }
}

function toolResultText(block) {
  if (!block) return ''
  const out = block.output ?? block.result ?? block.content
  if (typeof out === 'string') return out
  if (Array.isArray(out)) {
    return out.filter((part) => part?.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n')
  }
  return ''
}

export function BlueprintToolCard(props = {}) {
  const t = typeof props.t === 'function' ? props.t : (key) => key
  const toolName = String(props.toolName ?? props.block?.name ?? '')
  const phase = props.phase ?? 'start'
  const args = parseJsonSafe(props.block?.args ?? props.block?.input) ?? {}
  const resultRaw = phase === 'result' ? toolResultText(props.block) : ''
  const resultJson = parseJsonSafe(resultRaw)
  const failed = phase === 'result' && (props.block?.isError === true || props.block?.status === 'error')
  const openBlueprint = typeof props.openBlueprint === 'function' ? props.openBlueprint : null

  const badge = toolName === 'propose_nodes'
    ? t('graph.tool.propose')
    : toolName === 'pass_note'
      ? t('graph.tool.note')
      : t('graph.tool.delegate')

  let summary = ''
  if (toolName === 'propose_nodes') {
    const count = Array.isArray(args.nodes) ? args.nodes.length : (resultJson?.count ?? 0)
    summary = `${args.title || resultJson?.title || badge} · ${count} ${t('graph.nodesUnit')}`
  } else if (toolName === 'pass_note') {
    summary = `→ ${args.to || '?'} · ${String(args.text ?? '').slice(0, 80)}`
  } else {
    summary = `${args.backend || 'dsh'}${args.model ? '/' + args.model : ''} · ${String(args.name || args.task || '').slice(0, 80)}`
  }

  const statusText = phase === 'preparing'
    ? t('tool.running')
    : phase === 'start'
      ? t('tool.running')
      : failed ? t('tool.failed') : t('tool.completed')
  const statusColor = failed ? '#dc2626' : phase === 'result' ? '#16a34a' : '#2563eb'

  return h('div', {
    role: 'group',
    'data-demiurge-graph-tool-card': toolName,
    style: {
      border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.28))',
      borderRadius: 10,
      background: 'var(--dsw-alias-bg-module-platform, rgba(127,127,127,.06))',
      padding: '8px 10px',
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      fontSize: 12,
    },
  },
  h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 } },
    h('span', {
      style: {
        padding: '1px 6px',
        borderRadius: 5,
        background: 'rgba(37,99,235,.12)',
        color: 'var(--dsw-alias-brand-primary, #2563eb)',
        fontWeight: 600,
        fontSize: 11,
        flex: 'none',
      },
    }, badge),
    h('span', {
      style: {
        flex: 1,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        color: 'var(--dsw-alias-label-primary, inherit)',
      },
      title: summary,
    }, summary),
    h('span', { style: { color: statusColor, fontWeight: 600, flex: 'none' } }, statusText),
    openBlueprint ? h('button', {
      type: 'button',
      onClick: openBlueprint,
      style: {
        padding: '2px 8px',
        borderRadius: 6,
        border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.32))',
        background: 'transparent',
        color: 'inherit',
        fontSize: 11,
        cursor: 'pointer',
        flex: 'none',
      },
    }, t('graph.openCanvas')) : null),
  resultJson?.message ? h('div', {
    style: { fontSize: 11.5, color: 'var(--dsw-alias-label-secondary, #64748b)' },
  }, resultJson.message) : null)
}
