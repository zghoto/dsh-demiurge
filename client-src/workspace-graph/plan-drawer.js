// Plan proposal approval modal for closed-loop orchestration (`ws_propose_plan`).
// Lets the user inspect, edit (title / role / provider / model / worktree / prompt),
// add/remove workers, and approve-to-launch in one click.

const WSG_WORKER_ROLES = [
  ['implementer', '实现'],
  ['researcher', '调研'],
  ['tester', '测试'],
]

export function WsgPlanApprovalModal({ proposal, run, modelDirectories, refSessionId, onClose, onApprove, onReject }) {
  const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
  const workerSeqRef = useRef((proposal?.workers?.length ?? 0) + 1)
  const [workers, setWorkers] = useState(() => (proposal?.workers || []).map((w) => ({ ...w })))
  const [reviewerEnabled, setReviewerEnabled] = useState(() => Boolean(proposal?.reviewer))
  const [reviewer, setReviewer] = useState(() => ({
    title: proposal?.reviewer?.title || '审查节点',
    provider: proposal?.reviewer?.provider || 'dsh',
    model: proposal?.reviewer?.model || '',
    criteria: proposal?.reviewer?.criteria || '核对全部上游执行节点的产出、运行验证并给出 approve 或 request_changes 裁决。',
    contextMode: proposal?.reviewer?.contextMode || 'full',
    reuseNodeId: proposal?.reviewer?.reuseNodeId || null,
  }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    setWorkers((proposal?.workers || []).map((w) => ({ ...w })))
    workerSeqRef.current = (proposal?.workers?.length ?? 0) + 1
    setReviewerEnabled(Boolean(proposal?.reviewer))
    setReviewer({
      title: proposal?.reviewer?.title || '审查节点',
      provider: proposal?.reviewer?.provider || 'dsh',
      model: proposal?.reviewer?.model || '',
      criteria: proposal?.reviewer?.criteria || '核对全部上游执行节点的产出、运行验证并给出 approve 或 request_changes 裁决。',
      contextMode: proposal?.reviewer?.contextMode || 'full',
      reuseNodeId: proposal?.reviewer?.reuseNodeId || null,
    })
    setErr('')
  }, [proposal?.id])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  const updateWorker = (idx, patch) => {
    setWorkers((prev) => prev.map((w, i) => (i === idx ? { ...w, ...patch } : w)))
  }

  const removeWorker = (idx) => {
    setWorkers((prev) => prev.filter((_, i) => i !== idx))
  }

  const addWorker = () => {
    const seq = workerSeqRef.current++
    setWorkers((prev) => [
      ...prev,
      {
        tempId: `W${seq}`,
        reuseNodeId: null,
        title: `执行节点 ${seq}`,
        role: 'implementer',
        provider: 'dsh',
        model: '',
        isolation: 'shared',
        prompt: '',
        contextMode: 'brief',
      },
    ])
  }

  const handleApprove = async () => {
    if (workers.length === 0) {
      setErr('至少需要保留 1 个执行节点')
      return
    }
    setBusy(true)
    setErr('')
    try {
      await onApprove({
        proposalId: proposal.id,
        workers: workers.map((w) => ({
          ...w,
          model: w.model && String(w.model).trim() ? String(w.model).trim() : null,
        })),
        reviewer: reviewerEnabled
          ? {
              ...reviewer,
              model: reviewer.model && String(reviewer.model).trim() ? String(reviewer.model).trim() : null,
            }
          : null,
      })
      onClose()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  const handleReject = async () => {
    setBusy(true)
    try {
      await onReject('用户在审批面板拒绝了本次规划')
      onClose()
    } catch (e) {
      setErr(String(e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: () => { if (!busy) onClose() } },
    h('div', { className: 'dshwg-modal', style: { width: 'min(680px, 96%)' }, onClick: (e) => e.stopPropagation() },
      h('div', { className: 'dshwg-modal-head' },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          h('h3', null, `主决策规划草案 · 第 ${run?.round ?? 1}/${run?.maxRounds ?? 3} 轮`),
          h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, `${workers.length} 个执行节点`),
        ),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: onClose }, '稍后处理'),
      ),
      proposal?.rationale
        ? h('div', { style: { fontSize: '12px', lineHeight: 1.5, padding: '8px 10px', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06))' } },
          h('strong', null, '拆解思路：'),
          proposal.rationale,
        )
        : null,
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
          h('span', { style: { fontSize: '12px', fontWeight: 600 } }, '执行节点列表（批准后自动创建真实会话并连线）'),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: addWorker }, '+ 增加执行节点'),
        ),
        workers.map((w, idx) => h('div', { key: `${w.tempId}-${idx}`, className: 'dshwg-list-item', style: { flexDirection: 'column', alignItems: 'stretch', gap: '6px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
            h('span', { className: 'dshwg-pill', 'data-tone': w.reuseNodeId ? 'warn' : 'run' }, w.reuseNodeId ? '复用返工' : w.tempId),
            h('input', {
              className: 'dshwg-input',
              style: { flex: 1, minWidth: '140px', padding: '4px 8px' },
              value: w.title,
              onChange: (e) => updateWorker(idx, { title: e.target.value }),
              placeholder: '节点标题',
            }),
            h('select', {
              className: 'dshwg-select',
              style: { height: '26px' },
              value: w.role || 'implementer',
              onChange: (e) => updateWorker(idx, { role: e.target.value }),
            }, WSG_WORKER_ROLES.map(([k, v]) => h('option', { key: k, value: k }, v))),
            h('select', {
              className: 'dshwg-select',
              style: { height: '26px' },
              value: w.isolation || 'shared',
              onChange: (e) => updateWorker(idx, { isolation: e.target.value }),
            },
            h('option', { value: 'shared' }, '共享目录'),
            h('option', { value: 'worktree' }, 'Worktree 隔离'),
            ),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              onClick: () => removeWorker(idx),
            }, '移除'),
          ),
          h(WsgAgentModelSelect, {
            catalog: agentCatalog,
            provider: w.provider || 'dsh',
            model: w.model || '',
            layout: 'compact',
            disabled: busy,
            onChange: (next) => updateWorker(idx, next),
          }),
          h('textarea', {
            className: 'dshwg-textarea',
            style: { minHeight: '52px' },
            value: w.prompt || '',
            onChange: (e) => updateWorker(idx, { prompt: e.target.value }),
            placeholder: '分配给该执行节点的具体任务指令…',
          }),
        )),
      ),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '6px', borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18))' } },
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600 } },
          h('input', { type: 'checkbox', checked: reviewerEnabled, onChange: (e) => setReviewerEnabled(e.target.checked) }),
          '启用汇总审查节点（全部执行节点完成后自动汇聚唤醒，审查完毕回流主决策节点）',
        ),
        reviewerEnabled ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
          h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
            h('input', {
              className: 'dshwg-input',
              style: { flex: 1, padding: '4px 8px' },
              value: reviewer.title,
              onChange: (e) => setReviewer((r) => ({ ...r, title: e.target.value })),
              placeholder: '审查节点标题',
            }),
            h('div', { style: { flex: 2, display: 'flex', minWidth: 0 } },
              h(WsgAgentModelSelect, {
                catalog: agentCatalog,
                provider: reviewer.provider || 'dsh',
                model: reviewer.model || '',
                layout: 'compact',
                disabled: busy,
                onChange: (next) => setReviewer((r) => ({ ...r, ...next })),
              }),
            ),
          ),
          h('textarea', {
            className: 'dshwg-textarea',
            style: { minHeight: '48px' },
            value: reviewer.criteria,
            onChange: (e) => setReviewer((r) => ({ ...r, criteria: e.target.value })),
            placeholder: '审查验收标准…',
          }),
        ) : null,
      ),
      err ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary, #dc2626)', fontSize: '12px' } }, err) : null,
      h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
        h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: handleReject }, '拒绝规划'),
        h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: handleApprove },
          busy ? '正在创建并启动…' : '批准并一键创建启动',
        ),
      ),
    ),
  )
}
