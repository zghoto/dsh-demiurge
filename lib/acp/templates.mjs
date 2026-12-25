// Common ACP agents offered as starting points when adding a provider. A
// template only prefills fields: every command, argument and environment value
// stays editable, and a saved agent keeps working even if its template changes.
export const AGENT_TEMPLATES = Object.freeze([
  {
    id: 'codex',
    name: 'Codex',
    kind: 'native',
    description: 'Built-in native Codex CLI route. Select it to use the route already managed above.',
    installCommand: 'npm install -g @openai/codex',
    installUrl: 'https://github.com/openai/codex',
    loginCommand: 'codex login',
    statusArgs: ['login', 'status'],
  },
  {
    id: 'codex-acp',
    name: 'Codex ACP',
    kind: 'acp',
    description: 'Codex through its ACP adapter. Every Codex ACP provider gets its own CODEX_HOME and sign-in, so several Codex accounts can run side by side.',
    command: 'codex-acp',
    args: [],
    installCommand: 'npm install -g @agentclientprotocol/codex-acp',
    installUrl: 'https://www.npmjs.com/package/@agentclientprotocol/codex-acp',
    loginCommand: 'codex login',
    // The adapter speaks ACP to Codex; sign-in is still owned by the Codex
    // CLI, so ask the CLI for status under the provider's own CODEX_HOME.
    statusCommand: ['codex', 'login', 'status'],
    // Always a new isolated account: the built-in Codex card already owns the
    // default CODEX_HOME, so every Codex ACP provider must have its own.
    account: {
      kind: 'isolated-home',
      hint: 'codex-acp',
      homeEnvKeys: ['CODEX_HOME'],
      alwaysIsolated: true,
    },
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
    updateCommand: 'agy update',
    loginCommand: 'agy login',
    statusArgs: ['login', '--status'],
    // Antigravity keeps its sign-in in the OS keyring by default. A private
    // HOME/USERPROFILE plus file-token storage gives each added account its own
    // credentials instead of reading the shared default sign-in.
    account: {
      kind: 'isolated-home',
      hint: 'home',
      homeEnvKeys: ['HOME', 'USERPROFILE'],
      extraEnv: { AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1' },
    },
  },
  {
    id: 'kimi-code',
    name: 'Kimi Code',
    kind: 'acp',
    description: 'Kimi Code CLI over ACP.',
    command: 'kimi',
    args: ['acp'],
    installUrl: 'https://moonshotai.github.io/kimi-code/en/guides/getting-started',
    updateCommand: 'kimi upgrade',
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
    // One provider = one account: `--profile name` selects ~/.minimax-<name>
    // for ACP, login and status. Without the flag the CLI default profile is used.
    account: { kind: 'profile', option: '--profile' },
  },
  {
    id: 'grok-build',
    name: 'Grok Build',
    kind: 'acp',
    description: 'Grok Build CLI over its stdio agent protocol.',
    command: 'grok',
    args: ['--no-auto-update', 'agent', 'stdio'],
    installUrl: 'https://docs.grok.com/build/overview#install',
    updateCommand: 'grok update',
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
    account: { kind: 'config-dir', option: '--config-dir' },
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
    account: { kind: 'config-dir', option: '--config-dir' },
  },
].map((template) => Object.freeze({
  ...template,
  args: Object.freeze([...(template.args ?? [])]),
  ...(template.account ? {
    account: Object.freeze({
      ...template.account,
      ...(template.account.homeEnvKeys ? { homeEnvKeys: Object.freeze([...template.account.homeEnvKeys]) } : {}),
      ...(template.account.extraEnv ? { extraEnv: Object.freeze({ ...template.account.extraEnv }) } : {}),
    }),
  } : {}),
  ...(template.statusCommand ? { statusCommand: Object.freeze([...template.statusCommand]) } : {}),
})))

const sameArgs = (a = [], b = []) => a.length === b.length && a.every((value, index) => value === b[index])

/** Remove one account-selecting option (flag + value, or --flag=value). */
export function stripAccountArgs(args, option) {
  if (!Array.isArray(args) || typeof option !== 'string' || option.length === 0) return args ?? []
  const result = []
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === option) {
      if (index + 1 < args.length && !(typeof args[index + 1] === 'string' && args[index + 1].startsWith('-'))) {
        index += 1
      }
      continue
    }
    if (typeof arg === 'string' && arg.startsWith(`${option}=`)) continue
    result.push(arg)
  }
  return result
}

/** Resolve the template metadata for an agent, including pre-template configs. */
export function templateForAgent(agent) {
  if (!agent || typeof agent !== 'object') return null
  if (typeof agent.template === 'string' && agent.template.length > 0) {
    const explicit = AGENT_TEMPLATES.find((entry) => entry.id === agent.template)
    if (explicit) return explicit
  }
  if (typeof agent.command !== 'string') return null
  const base = agent.command.split(/[\\/]/).pop() ?? ''
  return AGENT_TEMPLATES.find((entry) => {
    if (entry.kind !== 'acp') return false
    if (!(entry.command === agent.command || entry.command === base || entry.command === base.replace(/\.(?:exe|cmd|bat|com)$/i, ''))) return false
    const args = Array.isArray(agent.args) ? agent.args : []
    if (sameArgs(entry.args, args)) return true
    // A template's own account option must not stop an old config (or a
    // hand-edited one) from matching its template.
    return Boolean(entry.account?.option) && sameArgs(entry.args, stripAccountArgs(args, entry.account.option))
  }) ?? null
}
