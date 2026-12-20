// Shared error reporting & React error boundary for Workspace Graph views.
// Placed before modals.js & canvas.js in build.mjs to prevent forward-reference TDZ issues.

export function reportClientError(seat, error) {
  try {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') return
    void window.fetch('/api/backend-bridge/client-error', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        seat: String(seat || 'workspace-graph').slice(0, 120),
        message: String(error?.message ?? error).slice(0, 600),
        stack: String(error?.stack ?? '').slice(0, 1200),
      }),
    }).catch(() => {})
  } catch { /* reporting must never throw */ }
}

const WsgBaseComponent = (typeof React !== 'undefined' && React && React.Component) ? React.Component : class {}

export class WsgErrorBoundary extends WsgBaseComponent {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error) {
    reportClientError(this.props?.seat || 'workspace-graph-render', error)
  }
  render() {
    if (this.state?.error) {
      return h('div', { style: { padding: '16px', fontSize: '12px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' } },
        h('div', { style: { fontWeight: 600, marginBottom: '6px' } }, `编排画布渲染异常：${String(this.state.error?.message ?? this.state.error)}`),
        h('button', { type: 'button', className: 'dshwg-btn', onClick: () => this.setState({ error: null }) }, '重试'),
      )
    }
    return this.props?.children ?? null
  }
}
