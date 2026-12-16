// Common ACP agents offered as starting points when adding a provider. A
// template only prefills fields: every command, argument and environment value
// stays editable, and a saved agent keeps working even if its template changes.
export const AGENT_TEMPLATES = Object.freeze([
  {
    id: 'codex',
    name: 'Codex',
    kind: 'native',
    description: 'Built-in native Codex CLI route. Select it to use the route already managed above.',
    installUrl: 'https://github.com/openai/codex',
    loginCommand: 'codex login',
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    kind: 'acp',
    description: 'Claude Code through its ACP adapter; uses the Claude account you signed in with.',
    command: 'claude-code-acp',
    args: [],
    installCommand: 'npm install -g @zed-industries/claude-code-acp',
    installUrl: 'https://www.npmjs.com/package/@zed-industries/claude-code-acp',
    loginCommand: 'claude auth login',
  },
  {
    id: 'antigravity',
    name: 'Google Antigravity',
    kind: 'acp',
    description: 'Google Antigravity CLI over ACP.',
    command: 'agy',
    args: ['acp'],
    installUrl: 'https://antigravity.google/docs/getting-started/?tab=cli#setup',
    loginCommand: 'agy login',
    statusArgs: ['login', '--status'],
  },
  {
    id: 'kimi-code',
    name: 'Kimi Code',
    kind: 'acp',
    description: 'Kimi Code CLI over ACP.',
    command: 'kimi',
    args: ['acp'],
    installUrl: 'https://moonshotai.github.io/kimi-code/en/guides/getting-started',
    loginCommand: 'kimi login',
  },
  {
    id: 'minimax-code',
    name: 'MiniMax Code',
    kind: 'acp',
    description: 'MiniMax Code CLI over ACP (`mcode acp`).',
    command: 'mcode',
    args: ['acp'],
    installCommand: 'npm install -g @minimax-ai/code',
    installUrl: 'https://github.com/MiniMax-AI/minimax-code/blob/main/docs/installation.md',
    loginCommand: 'mcode login',
    // MiniMax has no non-interactive `login --status` flag; its OAuth store
    // records a status file under ~/.minimax/auth/prod/<region>/mcode-public.
    loginProbe: 'minimax-oauth',
  },
  {
    id: 'grok-build',
    name: 'Grok Build',
    kind: 'acp',
    description: 'Grok Build CLI over its stdio agent protocol.',
    command: 'grok',
    args: ['--no-auto-update', 'agent', 'stdio'],
    installUrl: 'https://docs.grok.com/build/overview#install',
    loginCommand: 'grok login',
  },
  {
    id: 'qoder-cli',
    name: 'Qoder CLI',
    kind: 'acp',
    description: 'Qoder international CLI over ACP. Sign in once or set QODER_PERSONAL_ACCESS_TOKEN in the environment.',
    command: 'qodercli',
    args: ['--acp'],
    installCommand: 'npm install -g @qoder-ai/qodercli',
    loginCommand: 'qodercli',
    statusArgs: ['status', '--output', 'json'],
  },
  {
    id: 'qoder-cn',
    name: 'Qoder CLI CN',
    kind: 'acp',
    description: 'Qoder China CLI over ACP. Sign in once or set QODER_PERSONAL_ACCESS_TOKEN in the environment.',
    command: 'qoderclicn',
    args: ['--acp'],
    installCommand: 'npm install -g @qodercn-ai/qoderclicn',
    loginCommand: 'qoderclicn',
    statusArgs: ['status', '--output', 'json'],
  },
].map((template) => Object.freeze({
  ...template,
  args: Object.freeze([...(template.args ?? [])]),
})))

const sameArgs = (a = [], b = []) => a.length === b.length && a.every((value, index) => value === b[index])

/** Resolve the template metadata for an agent, including pre-template configs. */
export function templateForAgent(agent) {
  if (!agent || typeof agent !== 'object') return null
  if (typeof agent.template === 'string' && agent.template.length > 0) {
    const explicit = AGENT_TEMPLATES.find((entry) => entry.id === agent.template)
    if (explicit) return explicit
  }
  if (typeof agent.command !== 'string') return null
  const base = agent.command.split(/[\\/]/).pop() ?? ''
  return AGENT_TEMPLATES.find((entry) => entry.kind === 'acp'
    && (entry.command === agent.command || entry.command === base || entry.command === base.replace(/\.(?:exe|cmd|bat|com)$/i, ''))
    && sameArgs(entry.args, agent.args ?? [])) ?? null
}
