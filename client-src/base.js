window.__ModuleLoader__.load({
  id: 'dsh-demiurge',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useSyncExternalStore, useState, useEffect, useRef } = React
    const useMemo = typeof React.useMemo === 'function' ? React.useMemo : (fn) => fn()
    const useCallback = typeof React.useCallback === 'function' ? React.useCallback : (fn) => fn
    const NS = 'dsh-demiurge'
    const en = {
      'quota.title': 'Account usage',
      'quota.used': '{percent}% left',
      'quota.reset': 'Resets {time}',
      'quota.unlimited': 'unlimited',
      'switch.title': 'Model switched',
      'quota.plan': 'Plan',
      'tool.title': 'Tool activity',
      'tool.arguments': 'Arguments',
      'tool.completed': 'Completed',
      'tool.failed': 'Failed',
      'tool.running': 'Running',
      'tool.declined': 'Declined',
      'subagents.title': 'Subagents',
      'subagents.createdBy': 'Created by',
      'subagents.type': 'Subagent',
      'subagents.background': 'background',
      'subagents.status.pending': 'Pending',
      'subagents.status.running': 'Running',
      'subagents.status.completed': 'Completed',
      'subagents.status.failed': 'Failed',
      'subagents.status.stopped': 'Stopped',
      'subagents.prompt': 'Task',
      'subagents.result': 'Result',
      'subagents.activity': 'Observed tool calls',
      'subagents.details': 'View session',
      'subagents.loading': 'Loading…',
      'subagents.refresh': 'Refresh',
      'subagents.unavailable': 'This agent does not expose the subagent session.',
      'subagents.closed': 'The agent session has ended.',
      'subagents.failed': 'Could not read the subagent session.',
      'agents.title': 'Switch agent',
      'agents.dsh': 'DSH host',
      'agents.dshDescription': 'Native DSH providers',
      'agents.unavailable': 'not registered on this host',
      'agents.unknown': 'status unavailable',
      'agents.model': 'Model',
      'agents.models': 'Models',
      'agents.reasoning': 'Reasoning',
      'agents.default': 'Provider default',
      'agents.back': 'Back',
      'agents.loading': 'Loading models…',
      'agents.loadFailed': 'Could not load executable agents.',
      'agents.retry': 'Retry',
      'agents.search': 'Search models…',
      'agents.noModels': 'No models available.',
      'agents.switchFailed': 'Could not switch the model route.',
      'settings.title': 'Executable agents',
      'settings.description': 'Each entry adds an ACP-compatible executable as a model route. The child owns its tools and session.',
      'settings.add': 'Add agent',
      'settings.remove': 'Remove',
      'settings.removeHint': 'Remove this agent from the list (applies after saving)',
      'settings.save': 'Save',
      'settings.saving': 'Saving…',
      'settings.saved': 'Saved',
      'settings.name': 'Name',
      'settings.id': 'Provider id',
      'settings.command': 'Executable path',
      'settings.args': 'Arguments (one per line)',
      'settings.env': 'Environment (KEY=VALUE, one per line)',
      'settings.models': 'Models (id or id|name|effort,effort; one per line)',
      'settings.empty': 'No executable agents configured.',
      'settings.error': 'Could not save the agent list.',
      'settings.nav': 'Agent providers',
      'settings.loading': 'Loading the plugin settings…',
      'settings.unavailable': 'This Host does not expose the plugin settings namespace.',
      'settings.newAgent': 'New agent',
      'providers.title': 'Agent providers',
      'providers.hint': 'Each route this plugin owns, with the environment it runs in.',
      'providers.status': 'Status',
      'providers.authenticated': 'authenticated',
      'providers.anonymous': 'not signed in',
      'providers.versionUnknown': 'version unknown',
      'providers.registered': 'registered on this host',
      'providers.notRegistered': 'not registered on this host',
      'providers.displayName': 'Display name',
      'providers.usageAccess': 'Usage access',
      'providers.usageAccessHint': 'Read the account quota and plan from the CLI.',
      'providers.environment': 'Environment',
      'providers.binHint': 'Executable this route launches. Empty uses the one on PATH.',
      'providers.codexBinHint': 'Leave empty to search PATH, then the ChatGPT and Codex apps on macOS.',
      'providers.home': 'CODEX_HOME',
      'providers.homeHint': 'Codex home for this route. Empty inherits ~/.codex.',
      'providers.isolated': 'Isolated home',
      'providers.isolatedHint': 'Reserved: one home per account is not implemented yet.',
      'providers.launchArgs': 'Launch arguments',
      'providers.launchArgsHint': 'Extra arguments passed to codex app-server, one per line.',
      'providers.envHint': 'Extra environment for the child process, one KEY=VALUE per line.',
      'providers.modelsHint': 'Only a fallback: an agent that advertises models in session/new wins.',
      'providers.enabled': 'Enabled',
      'providers.enabledHint': 'Disabled agents stay configured but are not registered as routes.',
      'providers.status.untested': 'Not checked',
      'providers.status.notInstalled': 'Not installed',
      'providers.status.needsLogin': 'Sign-in required',
      'providers.status.failed': 'Check failed',
      'providers.status.ready': 'Ready',
      'providers.status.disabled': 'Disabled',
      'providers.detect': 'Check',
      'providers.detecting': 'Checking…',
      'providers.detectAll': 'Check all',
      'providers.detectingAll': 'Checking all…',
      'providers.detectAllHint': 'Check enabled agents without sending prompts.',
      'providers.codexDetectHint': 'Check Codex version and sign-in without sending a prompt.',
      'providers.codexTestHint': 'Requires sign-in. Sends a small read-only request to the CLI default model and uses quota.',
      'providers.testSkipped': 'Test skipped. Confirm your sign-in and try again.',
      'providers.saveFirst': 'Save the Codex command or environment before checking.',
      'providers.update': 'Check for updates',
      'providers.updateAll': 'Check all for updates',
      'providers.updateAllHint': 'Check enabled agents without installing updates.',
      'providers.updating': 'Checking versions…',
      'providers.update.available': 'Update available',
      'providers.update.current': 'Up to date',
      'providers.update.not-installed': 'Not installed',
      'providers.update.bundled': 'Updates with the desktop app',
      'providers.update.unsupported': 'Check the vendor website',
      'providers.update.error': 'Version check failed. Try again.',
      'providers.updateNow': 'Update now',
      'providers.updateGuide': 'Update guide',
      'providers.updatingOpen': 'Opening…',
      'providers.updateNowHint': 'Opens a terminal and runs the official update command.',
      'providers.updateOpened': 'A terminal was opened: {command}. When the update finishes, press Check and Check for updates.',
      'providers.updateFailed': 'Could not open a terminal. Run {command} yourself, then press Check.',
      'providers.updateUnavailable': 'No automatic update command is available for this agent; open Install guide to update manually.',
      'providers.updateErrorMessage': 'Update failed: {error}',
      'providers.installNow': 'Install',
      'providers.installing': 'Opening…',
      'providers.installHint': 'Opens a terminal and runs the template install command.',
      'providers.installOpened': 'A terminal was opened: {command}. When installation finishes, press Check.',
      'providers.installFailed': 'Could not open a terminal. Run {command} yourself, then press Check.',
      'providers.installUnavailable': 'No automatic install command is available for this agent; open Install guide to install it manually.',
      'providers.installErrorMessage': 'Install failed: {error}',
      'providers.testRun': 'Test run',
      'providers.testing': 'Testing…',
      'providers.login': 'Sign in',
      'providers.openingLogin': 'Opening…',
      'providers.checkError': 'Check failed: {error}',
      'providers.version': 'Version',
      'providers.signIn': 'Sign-in',
      'providers.loginYes': 'signed in',
      'providers.loginNo': 'not signed in',
      'providers.loginUnknown': 'could not be determined',
      'providers.probeModels': '{count} models reported',
      'providers.testPassed': 'The model replied: {reply}',
      'providers.testPassedEmpty': 'The model answered.',
      'providers.testFailed': 'Test run failed: {error}',
      'providers.lastChecked': 'Checked {time}',
      'providers.template': 'Template',
      'providers.templateHint': 'Prefilled from the {name} template. Command and arguments stay editable.',
      'providers.install': 'Install guide',
      'providers.installCommand': 'Install: {command}',
      'providers.loginRun': 'Run {command} in a terminal, then press Check.',
      'providers.loginRunIsolated': 'Press Sign-in to run {command} in a terminal with this account’s isolated environment, then press Check.',
      'providers.loginUnavailable': 'No login command is known for this agent. Sign in in a terminal, then press Check.',
      'providers.loginOpened': 'A terminal was opened: {command}. Finish signing in there, then press Check.',
      'providers.loginFailed': 'Could not open a terminal. Run {command} yourself, then press Check.',
      'providers.loginErrorMessage': 'Sign-in failed: {error}',
      'providers.detectHint': 'Checks the executable, its version, and whether an ACP session can be opened; sends no prompt.',
      'providers.testHint': 'Sends one tiny prompt through the configured model; it may consume a small amount of quota.',
      'providers.addFromTemplate': 'Add from template…',
      'providers.customAgent': 'Custom ACP agent',
      'providers.nativeTemplate': 'native route',
      'providers.account': 'Account',
      'providers.addAccount': 'Add another account',
      'providers.account.default': 'CLI default account',
      'providers.account.profile': 'isolated profile {value}',
      'providers.account.configDir': 'isolated config folder {value}',
      'providers.account.home': 'isolated home {value}',
      'providers.account.shared': 'shared CLI default account',
      'providers.accountHint.profile': 'One provider is one account. The first MiniMax Code route uses the CLI default profile; adding MiniMax Code again creates its own --profile and sign-in. Each account can be renamed or deleted separately; its --profile option stays editable in Arguments below.',
      'providers.accountHint.configDir': 'One provider is one account. The first Qoder route uses the default CLI config; adding Qoder again creates its own --config-dir and sign-in. Each account can be renamed or deleted separately; its --config-dir option stays editable in Arguments below.',
      'providers.accountHint.home': 'One provider is one account. Adding Antigravity again creates its own HOME/USERPROFILE and forces file-token storage, so you can sign in with another Google account. Those variables and AGY_CLI_FORCE_FILE_TOKEN_STORAGE stay editable in Environment below.',
      'providers.accountHint.codexAcp': 'One provider is one account. Each Codex ACP provider has its own CODEX_HOME and sign-in, so several Codex accounts can run side by side. Its CODEX_HOME stays editable in Environment below; press Sign-in to run codex login for this account.',
      'providers.accountHint.shared': 'This template has no built-in account isolation; adding it again shares the CLI default account unless its own profile/config arguments or environment variables are set.',
      'providers.codexMultiHint': 'The built-in Codex card is one native route with one CODEX_HOME. To use another Codex account at the same time, add a Codex ACP provider: it gets its own CODEX_HOME, provider card and sign-in.',
      'providers.addCodexAccount': 'Add another Codex account',
      'providers.template.codex.description': 'Use the native Codex CLI route already managed above.',
      'providers.template.codex-acp.description': 'Codex through its ACP adapter. Each Codex ACP provider gets its own CODEX_HOME and sign-in, so you can run several Codex accounts side by side.',
      'providers.template.claude-code.description': 'Claude Code through its ACP adapter; uses the Claude account you signed in with.',
      'providers.template.claude-code.loginHint': 'Use an ANTHROPIC_API_KEY in Environment, or sign in with the Claude Code CLI (claude auth login).',
      'providers.template.antigravity.description': 'Google Antigravity CLI over ACP. Adding it again creates an isolated home for another Google account.',
      'providers.template.kimi-code.description': 'Kimi Code CLI over ACP.',
      'providers.template.minimax-code.description': 'MiniMax Code CLI over ACP (mcode acp).',
      'providers.template.grok-build.description': 'Grok Build CLI over its stdio agent protocol.',
      'providers.template.qoder-cli.description': 'Qoder international CLI over ACP. Sign in once or set QODER_PERSONAL_ACCESS_TOKEN in the environment.',
      'providers.template.qoder-cn.description': 'Qoder China CLI over ACP. Sign in once or set QODER_PERSONAL_ACCESS_TOKEN in the environment.',
      'models.title': 'Models',
      'models.hint': 'Values come from the agent itself; a field you fill in overrides it.',
      'models.fetch': 'Fetch model list',
      'models.loading': 'Fetching…',
      'models.error': 'Could not fetch the model list.',
      'models.official': 'official',
      'models.overridden': 'overridden',
      'models.srcAgent': 'agent-reported',
      'models.srcPlugin': 'plugin default',
      'models.srcOverride': 'overridden',
      'models.officialNone': 'agent reports none',
      'models.context': 'Context window',
      'models.readOnly': 'The Codex CLI reports these but cannot be told to change them:',
      'models.single': 'This agent reports no model list, only the one it is already using. If it normally lists several, the account tier or allowance is usually the cause; press Fetch model list again once it is restored.',
      'models.image': 'Image input',
      'models.efforts': 'Reasoning efforts (comma separated)',
      'models.yes': 'yes',
      'models.no': 'no',
      'models.expand': 'Expand',
      'models.collapse': 'Collapse',
      'models.active': 'Active',
      'models.inactive': 'Deactivated',
      'models.activeHint': 'A deactivated model is hidden from the model picker.',
      'models.enableAll': 'Enable all',
      'models.disableAll': 'Disable all',
      'models.enableAllHint': 'Switch every model of this route on or off.',
      'models.moveUp': 'Move up',
      'models.moveDown': 'Move down',
      'models.never': 'Not fetched yet. Press Fetch model list.',
      'models.cached': 'Showing the list from the last fetch.',
      'models.lastFetched': 'Last fetched {time}',
      'providers.basics': 'Basics',
      'mcp.count': '{count} servers · {targets} targets',
      'providers.add': 'Add provider',
      'providers.restore': 'Restore Codex route',
      'providers.select': 'Select a provider on the left.',
      'mcp.title': 'MCP configuration',
      'mcp.hint': 'Every server lists every target below it. A ticked target has this server written into its own native configuration. Servers sharing a name are collapsed; expand one to choose which source definition to use.',
      'tabs.mcp': 'MCP',
      'tabs.orchestration': 'Orchestration & Preferences',
      'tabs.scope': 'Project Scope (MCP & Skills)',
      'scope.title': 'Project Scope: Dynamic MCP & Skills Loading',
      'scope.hint': 'Choose which MCP servers and skills load globally or per project. Unchecked items are masked natively (0 tokens) without moving files.',
      'tabs.logs': 'Logs & Diagnostics',
      'logs.title': 'Runtime Logs & Diagnostics',
      'logs.hint': 'Inspect ~/.dsh/demiurge/ledger.jsonl by level/module, search errors, or copy a sanitized diagnostic report.',
      'orch.title': 'Orchestration & Preferences',
      'orch.hint': 'Configure Markdown playbooks, optional Obsidian integration, closed-loop defaults, single-session handoff quality, and process safeguards. Changes apply live without restarting DSH.',
      'orch.playbookTitle': 'Markdown Playbooks & Obsidian (Plugin-managed by default)',
      'orch.autoGeneratePlaybook': 'Auto-generate .md playbooks when proposing plans',
      'orch.storageMode': 'Default storage location',
      'orch.modeWorkspace': 'Plugin-managed · Inside each project',
      'orch.modeCustom': 'Plugin-managed · Unified custom folder',
      'orch.modeObsidian': 'Obsidian Vault (Optional)',
      'orch.relativeDir': 'Project-relative directory',
      'orch.baseDir': 'Unified custom base directory',
      'orch.obsidianDetect': 'Detect local Obsidian',
      'orch.obsidianDetecting': 'Detecting…',
      'orch.obsidianNotFound': 'Obsidian not detected. Using plugin-managed Markdown inside each project.',
      'orch.obsidianFound': 'Obsidian detected ({count} vaults found)',
      'orch.obsidianVault': 'Obsidian Vault',
      'orch.obsidianSubdir': 'Subdirectory inside Vault',
      'orch.obsidianCompat': 'Write Obsidian-compatible syntax (YAML frontmatter + [[wikilinks]])',
      'orch.autoMigratePlaybooks': 'Auto-migrate existing playbooks when changing default location (keeps original backup)',
      'orch.defaultsTitle': 'Canvas Orchestration Global Defaults',
      'orch.defaultMode': 'Default automation mode',
      'orch.defaultReviewPolicy': 'Default review policy',
      'orch.reviewLeadDirect': 'Lead decision reviews directly (recommended, saves tokens)',
      'orch.reviewAutoScale': 'Auto enable separate reviewer by scale',
      'orch.reviewAlways': 'Always enable separate reviewer',
      'orch.reviewThreshold': 'Auto-review threshold (workers)',
      'orch.defaultMaxRounds': 'Default max feedback rounds',
      'orch.defaultMaxAutoNodes': 'Max auto-created nodes per plan',
      'orch.defaultIsolation': 'Default directory isolation',
      'orch.autoNudgeLimit': 'Auto-nudge retries on missed handoff',
      'orch.defaultRouting': 'Default role model tiers',
      'orch.roleDecision': 'Decision (strong)',
      'orch.roleArchitect': 'Architect (strong)',
      'orch.roleImplementer': 'Implementer (fast)',
      'orch.roleResearcher': 'Researcher (fast)',
      'orch.roleTester': 'Tester (fast)',
      'orch.roleReviewer': 'Reviewer (strong)',
      'orch.roleGeneral': 'General (fallback)',
      'orch.roleWorker': 'Worker (fast/small)',
      'orch.handoffTitle': 'Single-Session Multi-Agent Switching',
      'orch.handoffTokenCap': 'Handoff token cap',
      'orch.handoffByteCap': 'Handoff byte cap',
      'orch.handoffByteCapAuto': 'Auto-scale byte cap with token cap (6 bytes/token for CJK safety)',
      'orch.handoffStateSnapshot': 'Include compact state anchor (touched files / commands / todos / live Git)',
      'orch.forwardDynamicSystem': 'Forward dynamic host system context (rules / canvas roles)',
      'orch.handoffIncludeProjectMemory': 'Inject project root PROJECT_MEMORY.md summary on switch',
      'orch.memoryTitle': 'Project Memory & AGENTS.md Governance',
      'orch.projectMemoryEnabled': 'Enable project memory (PROJECT_MEMORY.md at project root + sessions/)',
      'orch.memoryAutoCapture': 'Auto-capture session changes across project',
      'orch.memoryCaptureChanges': 'Turns with file/command changes or handoffs (recommended)',
      'orch.memoryCaptureAll': 'Every conversation turn',
      'orch.memoryCaptureOff': 'Off',
      'orch.useAgentsMdRules': 'Use project root AGENTS.md rules to govern all agents',
      'orch.liveSteer': 'Live steer into running ACP turns',
      'orch.accountAccess': 'Read and show account quota badges',
      'orch.perfTitle': 'Performance, Idle Recycle & Timeout Guards',
      'orch.acpIdleShutdown': 'ACP idle auto-shutdown',
      'orch.turnTimeout': 'Single turn timeout',
      'orch.idleTimeout': 'Streaming idle timeout',
      'orch.hostHeapGuard': 'Host heap guard threshold (MB, 0 to disable)',
      'mcp.overwrite': 'Allow overwriting same-name configuration',
      'mcp.overwriteHint': 'A same-name conflict stays locked until this is enabled.',
      'mcp.refresh': 'Refresh',
      'mcp.loading': 'Reading MCP configuration…',
      'mcp.error': 'Could not read MCP configuration.',
      'mcp.syncError': 'Could not sync MCP configuration.',
      'mcp.empty': 'No MCP server variants found.',
      'mcp.conflict': 'Name conflict',
      'mcp.unavailable': 'Unavailable',
      'mcp.absent': 'Not configured',
      'mcp.enabled': 'Enabled',
      'mcp.disabledState': 'Disabled',
      'mcp.saved': 'MCP configuration updated.',
      'mcp.modeWrite': 'Write to configuration',
      'mcp.modeInject': 'Inject into sessions',
      'mcp.injectHint': 'A ticked target gets this server handed to it the next time the plugin creates its session; its own configuration file is not touched. Servers sharing a name are collapsed; expand one to choose which source definition to use.',
      'mcp.source': 'From {sources}',
      'mcp.separator': ', ',
      'mcp.definitions': '{count} definitions',
      'mcp.injected': 'Injected',
      'mcp.notInjected': 'Not injected',
      'mcp.notLaunched': 'Not started here',
      'mcp.injectError': 'Could not save the injection setting.',
      'mcp.scopeHintInject': '"Source" is the agent whose MCP configuration was read. Checkboxes are targets: only Codex and the ACP agents this plugin starts can receive an injected server. DSH itself is never an injection target; its own MCP servers appear as sources. To write an MCP into DSH, switch to "Write to configuration".',
      'mcp.scopeHintWrite': '"Source" is the agent whose MCP configuration was read. Checkboxes are targets whose own configuration files will be written; only installed agents appear here.',
      'mcp.targetsInject': 'Inject into',
      'mcp.targetsWrite': 'Write to',
      'mcp.toolsLoading': 'Detecting tools…',
      'mcp.toolsDisabled': 'Disabled · tools not detected',
      'mcp.toolsError': 'Tool detection failed',
      'mcp.toolsErrorDetail': 'Tool detection failed: {error}',
      'mcp.toolsUnknownError': 'unknown error',
      'mcp.toolCount': '{count} tools',
      'mcp.toolCountOne': '1 tool',
      'mcp.toolsEmpty': 'The server returned no tools.',
      'mcp.toolsFrom': 'Tools reported by the {source} definition',
      'mcp.toolsHint': 'Tools reported by this MCP server',
      'graph.title': 'Orchestration Canvas',
      'graph.maxParallel': 'Max parallel orchestration nodes',
      'graph.maxParallelHint': 'How many delegated task nodes may run at the same time (1–8, default 3).',
    }
    const zh = {
      'quota.title': '账号额度',
      'quota.used': '剩余 {percent}%',
      'quota.reset': '{time} 重置',
      'quota.unlimited': '不限',
      'switch.title': '模型切换',
      'quota.plan': '订阅',
      'tool.title': '工具活动',
      'tool.arguments': '参数',
      'tool.completed': '已完成',
      'tool.failed': '失败',
      'tool.running': '进行中',
      'tool.declined': '已拒绝',
      'subagents.title': '子智能体',
      'subagents.createdBy': '创建者',
      'subagents.type': '子智能体',
      'subagents.background': '后台',
      'subagents.status.pending': '等待中',
      'subagents.status.running': '运行中',
      'subagents.status.completed': '已完成',
      'subagents.status.failed': '失败',
      'subagents.status.stopped': '已停止',
      'subagents.prompt': '任务',
      'subagents.result': '结果',
      'subagents.activity': '观察到的工具调用',
      'subagents.details': '查看会话详情',
      'subagents.loading': '加载中…',
      'subagents.refresh': '刷新',
      'subagents.unavailable': '该 agent 未提供子智能体会话。',
      'subagents.closed': 'agent 会话已结束。',
      'subagents.failed': '无法读取子智能体会话。',
      'agents.title': '切换智能体',
      'agents.dsh': 'DSH宿主本体',
      'agents.dshDescription': '原生 DSH 提供方',
      'agents.unavailable': '本机未注册',
      'agents.unknown': '状态未知',
      'agents.model': '模型',
      'agents.models': '模型',
      'agents.reasoning': '思考强度',
      'agents.default': '提供方默认',
      'agents.back': '返回',
      'agents.loading': '正在加载模型…',
      'agents.loadFailed': '无法加载可执行智能体。',
      'agents.retry': '重试',
      'agents.search': '搜索模型…',
      'agents.noModels': '没有可用模型。',
      'agents.switchFailed': '无法切换模型路由。',
      'settings.title': '可执行智能体',
      'settings.description': '每项把一个 ACP 兼容可执行文件注册为模型路由；子进程拥有自己的工具和会话。',
      'settings.add': '添加智能体',
      'settings.remove': '删除',
      'settings.removeHint': '把这个智能体从列表中移除（保存后生效）',
      'settings.save': '保存',
      'settings.saving': '保存中…',
      'settings.saved': '已保存',
      'settings.name': '名称',
      'settings.id': '提供方 ID',
      'settings.command': '可执行文件路径',
      'settings.args': '参数（每行一个）',
      'settings.env': '环境变量（每行 KEY=VALUE）',
      'settings.models': '模型（每行 id 或 id|名称|强度,强度）',
      'settings.empty': '尚未配置可执行智能体。',
      'settings.error': '无法保存智能体列表。',
      'settings.nav': '智能体提供方',
      'settings.loading': '正在读取插件设置…',
      'settings.unavailable': '宿主没有暴露该插件的设置命名空间。',
      'settings.newAgent': '新建智能体',
      'providers.title': '智能体提供方',
      'providers.hint': '本插件拥有的每条路由，以及它运行的环境。',
      'providers.status': '状态',
      'providers.authenticated': '已认证',
      'providers.anonymous': '未登录',
      'providers.versionUnknown': '版本未知',
      'providers.registered': '已注册到本宿主',
      'providers.notRegistered': '未注册到本宿主',
      'providers.displayName': '显示名称',
      'providers.usageAccess': '用量访问',
      'providers.usageAccessHint': '读取该账号的额度与套餐信息。',
      'providers.environment': '运行环境',
      'providers.binHint': '该路由启动的可执行文件；留空则用 PATH 上的。',
      'providers.codexBinHint': '留空时先查找 PATH，macOS 还会查找 ChatGPT 和 Codex 桌面版内置的 CLI。',
      'providers.home': 'CODEX_HOME 路径',
      'providers.homeHint': '该路由使用的 Codex 主目录；留空继承 ~/.codex。',
      'providers.isolated': '独立主目录',
      'providers.isolatedHint': '预留：每账号独立主目录尚未实现。',
      'providers.launchArgs': '启动参数',
      'providers.launchArgsHint': '额外传给 codex app-server 的参数，每行一个。',
      'providers.envHint': '子进程的额外环境变量，每行 KEY=VALUE。',
      'providers.modelsHint': '仅作回退：agent 在 session/new 里自报的模型优先。',
      'providers.enabled': '启用',
      'providers.enabledHint': '停用后保留配置，但不再注册为路由。',
      'providers.status.untested': '待检测',
      'providers.status.notInstalled': '未安装',
      'providers.status.needsLogin': '待登录',
      'providers.status.failed': '检测未通过',
      'providers.status.ready': '可用',
      'providers.status.disabled': '已停用',
      'providers.detect': '检测',
      'providers.detecting': '检测中…',
      'providers.detectAll': '自动检测全部',
      'providers.detectingAll': '正在检测…',
      'providers.detectAllHint': '依次检测所有已启用的 Agent，不发送提示词。',
      'providers.codexDetectHint': '检查 Codex 版本和登录状态，不发送提示词。',
      'providers.codexTestHint': '需先登录。使用 CLI 默认模型发送一条只读测试请求，会消耗少量额度。',
      'providers.testSkipped': '未试跑，请确认登录后重试。',
      'providers.saveFirst': '请先保存 Codex 命令或环境的修改，再执行检测。',
      'providers.update': '检查更新',
      'providers.updateAll': '检查全部更新',
      'providers.updateAllHint': '检查所有已启用的 Agent，不自动安装更新。',
      'providers.updating': '正在检查版本…',
      'providers.update.available': '有新版本',
      'providers.update.current': '已是最新版本',
      'providers.update.not-installed': '未安装',
      'providers.update.bundled': '随桌面应用更新',
      'providers.update.unsupported': '请前往官网检查更新',
      'providers.update.error': '版本检查失败，请重试',
      'providers.updateNow': '立即更新',
      'providers.updateGuide': '前往更新',
      'providers.updatingOpen': '打开中…',
      'providers.updateNowHint': '打开终端并执行该智能体的官方更新命令。',
      'providers.updateOpened': '已打开终端：{command}。更新完成后请点「检测」和「检查更新」确认。',
      'providers.updateFailed': '无法自动打开终端，请手动运行 {command}，完成后点「检测」。',
      'providers.updateUnavailable': '该 Agent 暂无自动更新命令，请点击「安装说明」按官方方式更新。',
      'providers.updateErrorMessage': '更新失败：{error}',
      'providers.installNow': '一键安装',
      'providers.installing': '打开中…',
      'providers.installHint': '打开终端并执行该模板的官方安装命令。',
      'providers.installOpened': '已打开终端：{command}。安装完成后点「检测」。',
      'providers.installFailed': '无法自动打开终端，请手动运行 {command}，完成后点「检测」。',
      'providers.installUnavailable': '该 Agent 暂无自动安装命令，请点击「安装说明」按官方方式安装。',
      'providers.installErrorMessage': '安装失败：{error}',
      'providers.testRun': '试跑',
      'providers.testing': '试跑中…',
      'providers.login': '登录',
      'providers.openingLogin': '打开中…',
      'providers.checkError': '检测失败：{error}',
      'providers.version': '版本',
      'providers.signIn': '登录状态',
      'providers.loginYes': '已登录',
      'providers.loginNo': '未登录',
      'providers.loginUnknown': '无法判断',
      'providers.probeModels': '上报 {count} 个模型',
      'providers.testPassed': '模型回复：{reply}',
      'providers.testPassedEmpty': '模型已响应。',
      'providers.testFailed': '试跑失败：{error}',
      'providers.lastChecked': '检测于 {time}',
      'providers.template': '模板',
      'providers.templateHint': '由「{name}」模板预填，命令和参数仍可修改。',
      'providers.install': '安装说明',
      'providers.installCommand': '安装：{command}',
      'providers.loginRun': '在终端运行 {command}，完成后点「检测」。',
      'providers.loginRunIsolated': '点「登录」会在此账号的独立环境里运行 {command}，完成后点「检测」。',
      'providers.loginUnavailable': '该 Agent 没有已知登录命令，请在终端手动登录后再点「检测」。',
      'providers.loginOpened': '已打开终端：{command}。登录完成后点「检测」。',
      'providers.loginFailed': '无法自动打开终端，请手动运行 {command}，完成后点「检测」。',
      'providers.loginErrorMessage': '登录失败：{error}',
      'providers.detectHint': '检查可执行文件、版本，以及能否建立 ACP 会话；不发送提示词。',
      'providers.testHint': '通过当前模型发送一条最小提示词；会消耗少量额度。',
      'providers.addFromTemplate': '从模板新建…',
      'providers.customAgent': '自定义 ACP Agent',
      'providers.nativeTemplate': '原生路由',
      'providers.account': '账号',
      'providers.addAccount': '添加另一个账号',
      'providers.account.default': 'CLI 默认账号',
      'providers.account.profile': '独立档案 {value}',
      'providers.account.configDir': '独立配置目录 {value}',
      'providers.account.home': '独立主目录 {value}',
      'providers.account.shared': '共用 CLI 默认账号',
      'providers.accountHint.profile': '一个提供方就是一个账号。第一个 MiniMax Code 路由使用 CLI 默认档案；再次添加 MiniMax Code 会自动生成独立 --profile 和独立登录。每个账号都可单独重命名或删除；账号的 --profile 参数在下方「启动参数」里，仍可修改。',
      'providers.accountHint.configDir': '一个提供方就是一个账号。第一个 Qoder 路由使用 CLI 默认配置；再次添加 Qoder 会自动生成独立 --config-dir 和独立登录。每个账号都可单独重命名或删除；账号的 --config-dir 参数在下方「启动参数」里，仍可修改。',
      'providers.accountHint.home': '一个提供方就是一个账号。再次添加 Antigravity 会自动生成独立 HOME/USERPROFILE，并强制使用文件保存 token，这样就可以登录另一个 Google 账号。这些变量和 AGY_CLI_FORCE_FILE_TOKEN_STORAGE 都在下方「环境变量」里，仍可修改。',
      'providers.accountHint.codexAcp': '一个提供方就是一个账号。每个 Codex ACP 提供方都有独立 CODEX_HOME 和独立登录，可同时运行多个 Codex 账号。CODEX_HOME 在下方「环境变量」里仍可修改；点「登录」会在该账号自己的主目录里执行 codex login。',
      'providers.accountHint.shared': '该模板暂未内置账号隔离；再次添加仍共用 CLI 默认账号，除非手动填写它自己的档案/配置参数或环境变量。',
      'providers.codexMultiHint': '内置 Codex 卡片是一个原生路由，只对应一套 CODEX_HOME。如需同时使用另一个 Codex 账号，请添加 Codex ACP 提供方：它会获得独立 CODEX_HOME、独立提供方卡片和独立登录。',
      'providers.addCodexAccount': '添加另一个 Codex 账号',
      'providers.template.codex.description': '使用上方已管理的原生 Codex CLI 路由。',
      'providers.template.codex-acp.description': '通过 ACP 适配器运行 Codex。每个 Codex ACP 提供方都有独立 CODEX_HOME 和独立登录，可同时运行多个 Codex 账号。',
      'providers.template.claude-code.description': '通过 ACP 适配器运行 Claude Code，沿用已登录的 Claude 账号。',
      'providers.template.claude-code.loginHint': '可在环境变量里设置 ANTHROPIC_API_KEY，或先在已安装 Claude Code CLI 的机器上运行 claude auth login。',
      'providers.template.antigravity.description': '通过 ACP 运行 Google Antigravity CLI；再次添加会创建独立主目录，用于登录另一个 Google 账号。',
      'providers.template.kimi-code.description': '通过 ACP 运行 Kimi Code CLI。',
      'providers.template.minimax-code.description': '通过 ACP 运行 MiniMax Code CLI（mcode acp）。',
      'providers.template.grok-build.description': '通过 stdio agent 协议运行 Grok Build CLI。',
      'providers.template.qoder-cli.description': '通过 ACP 运行 Qoder 国际版 CLI；先登录一次，或在环境变量里设置 QODER_PERSONAL_ACCESS_TOKEN。',
      'providers.template.qoder-cn.description': '通过 ACP 运行 Qoder 中国版 CLI；先登录一次，或在环境变量里设置 QODER_PERSONAL_ACCESS_TOKEN。',
      'models.title': '模型',
      'models.hint': '数值来自 agent 自己；你填了才覆盖，留空即跟随官方。',
      'models.fetch': '获取模型列表',
      'models.loading': '获取中…',
      'models.error': '无法获取模型列表。',
      'models.official': '官方',
      'models.overridden': '已覆盖',
      'models.srcAgent': 'agent 上报',
      'models.srcPlugin': '插件默认',
      'models.srcOverride': '已覆盖',
      'models.officialNone': 'agent 未提供',
      'models.context': '上下文窗口',
      'models.readOnly': '这些由 Codex CLI 自己上报，无法通过设置修改：',
      'models.single': '该 agent 没有上报可选模型列表，只有它正在使用的这一个。如果它平时能列出多个模型，多半是账号等级或额度不足；恢复后点「获取模型列表」重新读取。',
      'models.image': '图片输入',
      'models.efforts': '思考强度（逗号分隔）',
      'models.yes': '支持',
      'models.no': '不支持',
      'models.expand': '展开',
      'models.collapse': '收起',
      'models.active': '已启用',
      'models.inactive': '已停用',
      'models.activeHint': '停用后不会出现在模型选择器中。',
      'models.enableAll': '全部启用',
      'models.disableAll': '全部停用',
      'models.enableAllHint': '一键启用或停用该路由的全部模型。',
      'models.moveUp': '上移',
      'models.moveDown': '下移',
      'models.never': '尚未获取，点击「获取模型列表」。',
      'models.cached': '当前显示的是上次获取的列表。',
      'models.lastFetched': '上次获取 {time}',
      'providers.basics': '基础',
      'mcp.count': '{count} 个服务器 · {targets} 个目标',
      'providers.add': '添加提供方',
      'providers.restore': '恢复 Codex 路由',
      'providers.select': '在左侧选择一个提供方。',
      'mcp.title': 'MCP 配置',
      'mcp.hint': '每个服务器下方列出所有目标；勾选即把该服务器写入对应目标的原生配置。同名服务器默认折叠，展开后选择要使用的来源定义。',
      'tabs.mcp': 'MCP',
      'tabs.orchestration': '编排与偏好',
      'tabs.scope': '项目加载',
      'scope.title': '项目动态加载（MCP 与技能）',
      'scope.hint': '按全局或单个项目动态勾选需要加载的 MCP 服务器与技能（Skills）；未勾选的条目通过 DSH 原生能力屏蔽，不进入系统提示词，真正省 Token 且不改原文件。',
      'tabs.logs': '运行日志',
      'logs.title': '运行日志与诊断',
      'logs.hint': '直接查看 ~/.dsh/demiurge/ledger.jsonl 账本日志，支持按错误级别与模块筛选、关键词搜索及一键复制脱敏诊断报告。',
      'orch.title': '编排与偏好设置',
      'orch.hint': '统一管理 Markdown 执行手册（默认插件自带、Obsidian 可选）、闭环编排默认策略、单会话切换质量与性能保护阈值；保存即热生效，无需重启 DSH。',
      'orch.playbookTitle': 'Markdown 执行手册与 Obsidian 管理（默认插件自带）',
      'orch.autoGeneratePlaybook': '规划拆解时自动落盘 .md 执行手册',
      'orch.storageMode': '默认保存位置',
      'orch.modeWorkspace': '插件管理 · 项目内目录（默认）',
      'orch.modeCustom': '插件管理 · 统一自定义目录',
      'orch.modeObsidian': 'Obsidian Vault 管理（可选）',
      'orch.relativeDir': '项目内相对目录',
      'orch.baseDir': '全局自定义根目录（绝对路径）',
      'orch.obsidianDetect': '检测本机 Obsidian',
      'orch.obsidianDetecting': '正在检测…',
      'orch.obsidianNotFound': '未检测到 Obsidian，当前由插件自带 Markdown 管理。',
      'orch.obsidianFound': '已检测到本机 Obsidian（发现 {count} 个 Vault）',
      'orch.obsidianVault': '选择 Obsidian Vault',
      'orch.obsidianSubdir': 'Vault 内归档子目录',
      'orch.obsidianCompat': '写入 Obsidian 兼容语法（YAML frontmatter + [[双向链接]]）',
      'orch.autoMigratePlaybooks': '更换默认保存位置时自动迁移已有手册（保留原文件备份）',
      'orch.defaultsTitle': '编排画布全局默认策略（各项目可单独覆盖）',
      'orch.defaultMode': '新项目默认编排模式',
      'orch.defaultReviewPolicy': '默认审查策略',
      'orch.reviewLeadDirect': '主决策直接统一验收（省钱推荐）',
      'orch.reviewAutoScale': '按规模自动启用独立审查',
      'orch.reviewAlways': '始终启用独立审查节点',
      'orch.reviewThreshold': '自动审查触发节点数阈值',
      'orch.defaultMaxRounds': '闭环默认最大回流轮次',
      'orch.defaultMaxAutoNodes': '全自动单次建点安全上限',
      'orch.defaultIsolation': '新建执行节点默认目录隔离',
      'orch.autoNudgeLimit': '忘调交接工具自动轻提醒次数',
      'orch.defaultRouting': '全局角色默认路由分层',
      'orch.roleDecision': '主决策（强）',
      'orch.roleArchitect': '架构（强）',
      'orch.roleImplementer': '实现（快）',
      'orch.roleResearcher': '调研（快）',
      'orch.roleTester': '测试（快）',
      'orch.roleReviewer': '审查（强）',
      'orch.roleGeneral': '通用（兜底）',
      'orch.roleWorker': '执行（快/小模型）',
      'orch.handoffTitle': '单会话多智能体切换质量',
      'orch.handoffTokenCap': '历史交接 Token 上限',
      'orch.handoffByteCap': '历史交接字节上限',
      'orch.handoffByteCapAuto': '字节上限随 Token 档位自动联动（按 6 字节/token 防中文提前截断）',
      'orch.handoffStateSnapshot': '切换时附带紧凑状态锚点（已改文件 / 最近命令 / 待办 / 实时 Git 状态）',
      'orch.forwardDynamicSystem': '切至 Codex / ACP 时增量透传宿主动态系统指令',
      'orch.handoffIncludeProjectMemory': '单会话切换时自动附带项目根目录 PROJECT_MEMORY.md 摘要',
      'orch.memoryTitle': '项目记忆与 AGENTS.md 规则约束（放项目根目录，所有智能体可见）',
      'orch.projectMemoryEnabled': '启用项目内记忆（根目录 PROJECT_MEMORY.md + 手册目录 sessions/ 流水）',
      'orch.memoryAutoCapture': '自动捕获项目内全会话改动流水',
      'orch.memoryCaptureChanges': '仅记录有文件/命令改动或交接的轮次（推荐）',
      'orch.memoryCaptureAll': '记录项目内所有对话轮次',
      'orch.memoryCaptureOff': '关闭自动捕获',
      'orch.useAgentsMdRules': '使用项目根目录 AGENTS.md 文件约束规则',
      'orch.liveSteer': '运行中实时插话（ACP）',
      'orch.accountAccess': '读取并显示外部智能体剩余配额',
      'orch.perfTitle': '性能、进程回收与超时保护',
      'orch.acpIdleShutdown': '外部 ACP 闲置自动回收时间',
      'orch.turnTimeout': '单轮执行超时上限',
      'orch.idleTimeout': '流式无响应空闲超时',
      'orch.hostHeapGuard': '宿主内存保护阈值 MB（填 0 关闭）',
      'mcp.overwrite': '允许覆盖同名配置',
      'mcp.overwriteHint': '同名冲突默认锁定，开启后才能覆盖。',
      'mcp.refresh': '刷新',
      'mcp.loading': '正在读取 MCP 配置…',
      'mcp.error': '无法读取 MCP 配置。',
      'mcp.syncError': '无法同步 MCP 配置。',
      'mcp.empty': '没有发现 MCP 服务器变体。',
      'mcp.conflict': '同名冲突',
      'mcp.unavailable': '不可用',
      'mcp.absent': '未配置',
      'mcp.enabled': '已启用',
      'mcp.disabledState': '已停用',
      'mcp.saved': 'MCP 配置已更新。',
      'mcp.modeWrite': '写入配置',
      'mcp.modeInject': '注入会话',
      'mcp.injectHint': '勾选后，插件下次为该 agent 创建会话时下发这个 MCP，不改它的配置文件。同名服务器默认折叠，展开后选择要使用的来源定义。',
      'mcp.source': '来源：{sources}',
      'mcp.separator': '、',
      'mcp.definitions': '{count} 个定义',
      'mcp.injected': '已注入',
      'mcp.notInjected': '未注入',
      'mcp.notLaunched': '插件不启动',
      'mcp.injectError': '无法保存注入设置。',
      'mcp.scopeHintInject': '「来源」是读取到该 MCP 的智能体；勾选框是接收该 MCP 的目标。会话注入只支持本插件启动的 Codex 和 ACP 智能体，DSH 不作为注入目标；DSH 的 MCP 会作为来源显示。要把 MCP 写入 DSH，请切到「写入配置」。',
      'mcp.scopeHintWrite': '「来源」是读取到该 MCP 的智能体；勾选框是将被写入原生配置的目标，已安装的智能体才会出现在这里。',
      'mcp.targetsInject': '注入到',
      'mcp.targetsWrite': '写入到',
      'mcp.toolsLoading': '检测工具中…',
      'mcp.toolsDisabled': '已停用 · 不检测工具',
      'mcp.toolsError': '工具检测失败',
      'mcp.toolsErrorDetail': '工具检测失败：{error}',
      'mcp.toolsUnknownError': '未知错误',
      'mcp.toolCount': '{count} 个工具',
      'mcp.toolCountOne': '1 个工具',
      'mcp.toolsEmpty': '该服务没有返回任何工具。',
      'mcp.toolsFrom': '工具清单来自 {source} 来源定义',
      'mcp.toolsHint': '该 MCP 服务上报的工具',
      'graph.title': '编排画布并发控制',
      'graph.maxParallel': '最大并发编排节点数',
      'graph.maxParallelHint': '同一时间最多并行运行的委派任务节点数（1–8，默认 3）。',
    }

    // The settings page is drawn with the Host's own settings metrics and
    // tokens (same type scale, 32px controls, card stroke/fill, button fills),
    // so it reads as a native page instead of a plugin's own look. Hover and
    // focus states cannot be expressed inline, hence one stylesheet.
    const STYLE_ID = 'dsh-demiurge-settings'
    const STYLE = `.dshdm-section{max-width:940px;width:100%;display:flex;flex-direction:column;gap:14px;padding-bottom:24px;color:var(--dsw-alias-label-primary)}
.dshdm-section--mcp{max-width:none}
.dshdm-header{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dshdm-header--sticky{position:sticky;top:0;z-index:15;padding:10px 0 12px;margin-top:-10px;background:var(--dsw-alias-bg-base,var(--dsw-alias-bg-layer-1,#fff));border-bottom:.5px solid var(--dsw-alias-border-l4)}
.dshdm-title{margin:0;font-size:16px;font-weight:500;line-height:24px;color:var(--dsw-alias-label-primary)}
.dshdm-intro{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}
.dshdm-notice{margin:0;font-size:12px;line-height:18px}
.dshdm-notice[data-tone=success]{color:var(--dsw-alias-state-success-primary)}
.dshdm-notice[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
.dshdm-tabs{display:inline-flex;gap:2px;padding:2px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover)}
.dshdm-tab{box-sizing:border-box;height:26px;padding:0 12px;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}
@media (hover:hover){.dshdm-tab:hover{color:var(--dsw-alias-label-primary)}}
.dshdm-tab[aria-selected=true]{background:var(--dsw-alias-settings-card-fill);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 .5px var(--dsw-alias-border-l4)}
.dshdm-strip{display:flex;gap:8px;flex-wrap:wrap;align-items:stretch}
.dshdm-item{display:grid;gap:2px;min-width:168px;padding:8px 12px;text-align:start;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;cursor:pointer}
@media (hover:hover){.dshdm-item:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshdm-item[aria-current=true]{border-color:var(--dsw-alias-state-business-primary);box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-business-primary)}
.dshdm-itemWrap{position:relative;display:flex;min-width:168px}
.dshdm-itemWrap .dshdm-item{flex:1;min-width:0;width:100%}
.dshdm-itemWrap:has(.dshdm-itemRemove) .dshdm-item{padding-right:30px}
.dshdm-itemRemove{position:absolute;top:5px;right:5px;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:15px;line-height:20px;cursor:pointer}
.dshdm-itemRemove:disabled{cursor:default;opacity:.5}
@media (hover:hover){.dshdm-itemRemove:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-state-error-primary)}}
.dshdm-itemName{font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary)}
.dshdm-itemMeta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshdm-card{display:flex;flex-direction:column;gap:12px;padding:14px 16px;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}
.dshdm-cardHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;padding:0;border:none;background:0 0;color:inherit;font:inherit;text-align:start}
button.dshdm-cardHead{cursor:pointer}
.dshdm-cardBody{display:flex;flex-direction:column;gap:12px}
.dshdm-caret{display:inline-flex;align-items:center;justify-content:center;flex:none;width:16px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);transition:transform .12s}
.dshdm-caret[data-open=true]{transform:rotate(90deg)}
.dshdm-statusRow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshdm-chip{display:inline-flex;align-items:center;padding:2px 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:999px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshdm-chip[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
.dshdm-chip[data-tone=warn]{color:var(--dsw-alias-state-error-primary)}
.dshdm-path{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);word-break:break-all}
.dshdm-group{display:flex;flex-direction:column;gap:12px}
.dshdm-groupTitle{margin:0;font-size:12px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshdm-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dshdm-label{font-size:12px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshdm-hint{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshdm-input{box-sizing:border-box;width:100%;height:32px;padding:0 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px}
.dshdm-input:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}
.dshdm-input::placeholder{color:var(--dsw-alias-label-dimmed)}
.dshdm-input:disabled{opacity:.6;cursor:default}
textarea.dshdm-input{height:auto;padding:6px 10px;resize:vertical}
select.dshdm-input{appearance:none;cursor:pointer;max-width:240px;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-position:right 12px center;background-repeat:no-repeat;background-size:12px 12px}
.dshdm-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dshdm-templateSelect{width:auto;max-width:260px;align-self:center}
.dshdm-agentStatus{display:flex;flex-direction:column;gap:10px}
.dshdm-agentActions{display:flex;gap:6px;flex-wrap:wrap}
.dshdm-agentUpdateRow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dshdm-agentUpdateText[data-tone=accent]{color:var(--dsw-alias-state-business-primary);font-weight:500}
.dshdm-agentTemplate{display:flex;flex-direction:column;gap:4px;padding:10px 14px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dshdm-agentTemplateHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshdm-link{font-size:12px;line-height:18px;color:var(--dsw-alias-state-business-primary);text-decoration:underline}
.dshdm-code{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dshdm-agentDetails{display:flex;flex-direction:column;gap:4px}
.dshdm-checkbox{width:16px;height:16px;accent-color:var(--dsw-alias-state-business-primary);cursor:pointer}
.dshdm-button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:36px;padding:0 14px;border:none;border-radius:var(--dsw-radius-md);font:inherit;font-size:14px;line-height:22px;cursor:pointer}
.dshdm-button:disabled{opacity:.4;cursor:default}
.dshdm-button[data-variant=primary]{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
@media (hover:hover){.dshdm-button[data-variant=primary]:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}
.dshdm-button[data-variant=secondary]{border:.5px solid var(--dsw-alias-border-l3);background:0 0;color:var(--dsw-alias-label-primary)}
@media (hover:hover){.dshdm-button[data-variant=secondary]:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid)}}
.dshdm-button[data-variant=danger]{background:0 0;color:var(--dsw-alias-state-error-primary)}
@media (hover:hover){.dshdm-button[data-variant=danger]:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}}
.dshdm-button[data-size=small]{height:28px;padding:0 10px;border-radius:var(--dsw-radius-sm);font-size:12px;line-height:18px}
.dshdm-modelList{display:flex;flex-direction:column;gap:6px}
.dshdm-modelRow{display:grid;gap:8px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dshdm-modelHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshdm-modelToggle{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:20px;cursor:pointer}
@media (hover:hover){.dshdm-modelToggle:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshdm-modelToggle[aria-expanded=true]{transform:rotate(90deg)}
.dshdm-modelRow[data-model-active=false] .dshdm-modelName{opacity:.55}
.dshdm-modelMove{display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:22px;cursor:pointer}
@media (hover:hover){.dshdm-modelMove:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dshdm-modelMove:disabled{opacity:.3;cursor:default}
.dshdm-switch{position:relative;display:inline-flex;flex:none;width:32px;height:18px}
.dshdm-switch input{position:absolute;inset:0;z-index:1;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.dshdm-switchTrack{width:32px;height:18px;border-radius:999px;background:var(--dsw-alias-border-l4);transition:background .12s}
.dshdm-switchThumb{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 0 0 .5px rgba(0,0,0,.2);transition:transform .12s}
.dshdm-switch input:checked~.dshdm-switchTrack{background:var(--dsw-alias-state-business-primary)}
.dshdm-switch input:checked~.dshdm-switchThumb{transform:translateX(14px)}
.dshdm-switch input:disabled~.dshdm-switchTrack{opacity:.5}
.dshdm-modelName{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:13px;line-height:20px}
.dshdm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}
.dshdm-mcpList{display:flex;flex-direction:column;gap:10px}
.dshdm-mcpRow{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:12px 14px;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}
.dshdm-mcpHead{display:flex;align-items:flex-start;gap:8px;min-width:0;max-width:100%}
.dshdm-mcpHeadMain{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.dshdm-mcpTitleRow{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0}
.dshdm-mcpMoves{margin-left:auto;display:inline-flex;align-items:center;gap:2px;flex:none}
.dshdm-mcpMove{display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:22px;cursor:pointer}
@media (hover:hover){.dshdm-mcpMove:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dshdm-mcpMove:disabled{opacity:.3;cursor:default}
.dshdm-mcpName{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}
.dshdm-mcpMeta{display:flex;gap:6px;flex-wrap:wrap;min-width:0;max-width:100%;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;word-break:break-word}
.dshdm-mcpMeta>span{min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word}
.dshdm-mcpAgents{display:flex;flex-wrap:wrap;gap:6px}
.dshdm-mcpAgent{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:999px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px;cursor:pointer}
@media (hover:hover){.dshdm-mcpAgent:hover:not([data-mcp-state=unavailable]){background:var(--dsw-alias-interactive-bg-hover)}}
.dshdm-mcpAgent[data-mcp-state=conflict]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.dshdm-mcpAgent[data-mcp-state=unavailable]{opacity:.5;cursor:default}
.dshdm-mcpAgentTag{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.dshdm-mcpGroup{display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}
.dshdm-mcpGroupHead{display:flex;align-items:flex-start;gap:8px;width:100%;box-sizing:border-box;padding:4px 10px 4px 0}
.dshdm-mcpGroupMain{display:flex;flex-direction:column;flex:1;min-width:0}
.dshdm-mcpGroupHead .dshdm-mcpMoves{margin-top:8px}
.dshdm-mcpGroupToggle{display:flex;align-items:center;gap:8px;flex:1;min-width:0;flex-wrap:wrap;padding:8px 6px 8px 14px;border:none;border-radius:var(--dsw-radius-lg);background:0 0;color:inherit;font:inherit;text-align:start;cursor:pointer}
@media (hover:hover){.dshdm-mcpGroupToggle:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshdm-mcpGroupHead .dshdm-mcpCount{margin-left:auto}
.dshdm-mcpGroupBody{display:flex;flex-direction:column;gap:8px;padding:0 14px 14px}
.dshdm-mcpVariant{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dshdm-mcpCount{margin-left:auto;flex:none;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshdm-mcpTargetsLabel{display:inline-flex;align-items:center;font-size:11px;line-height:18px;color:var(--dsw-alias-label-tertiary);margin-right:2px}
.dshdm-mcpToolsSection{display:flex;flex-direction:column;gap:5px;min-width:0;max-width:100%}
.dshdm-mcpToolsLine{display:flex;align-items:center;min-width:0}
.dshdm-mcpToolsToggle{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;max-width:100%;padding:1px 3px 1px 0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:18px;text-align:start;cursor:pointer}
@media (hover:hover){.dshdm-mcpToolsToggle:hover{color:var(--dsw-alias-label-primary)}}
.dshdm-mcpToolsLabel{min-width:0;overflow-wrap:anywhere}
.dshdm-mcpToolsArrow{display:inline-flex;align-items:center;justify-content:center;flex:none;width:14px;height:16px;font-size:10px;line-height:16px;transition:transform .12s}
.dshdm-mcpToolsArrow[data-open=true]{transform:rotate(180deg)}
.dshdm-mcpToolsStatus{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshdm-mcpToolsPanel{display:flex;flex-wrap:wrap;gap:5px;max-height:240px;overflow:auto;box-sizing:border-box;width:100%;padding:6px 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1)}
.dshdm-mcpToolChip{display:inline-flex;align-items:center;max-width:100%;padding:2px 7px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-settings-card-fill);color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:11px;line-height:16px;overflow-wrap:anywhere;word-break:break-word}
.dshdm-mcpToolNote{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.dshdm-mcpSource{display:inline-flex;align-items:center;padding:1px 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:999px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshdm-labelRow{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}
.dshdm-helpBtn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:15px;height:15px;padding:0;border:.5px solid var(--dsw-alias-border-l3);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:10px;font-weight:700;line-height:1;cursor:pointer;transition:background .12s,color .12s,border-color .12s}
@media (hover:hover){.dshdm-helpBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-state-business-primary)}}
.dshdm-helpBtn[aria-expanded=true]{background:var(--dsw-alias-state-business-primary);color:#fff;border-color:var(--dsw-alias-state-business-primary)}
.dshdm-helpPop{margin-top:4px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;display:flex;flex-direction:column;gap:4px}
.dshdm-helpPopHead{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.dshdm-helpTip{color:var(--dsw-alias-label-tertiary);font-size:11.5px}
.dshdm-helpClose{flex:none;padding:0 4px;border:none;background:none;color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1;cursor:pointer}`
    const ensureStyle = () => {
      const head = typeof document === 'undefined' ? null : document.head
      if (!head) return
      const existing = head.querySelector(`style[data-plugin="${STYLE_ID}"]`)
      if (existing) {
        // A plugin reload swaps the module but keeps the old <style> tag; refresh
        // its text so new rules apply without a full page refresh.
        if (existing.textContent !== STYLE) existing.textContent = STYLE
        return
      }
      const tag = document.createElement('style')
      tag.dataset.plugin = STYLE_ID
      tag.textContent = STYLE
      head.appendChild(tag)
    }

    // One snapshot per subscription route: Codex reads its own account, MiniMax
    // reads the token-plan API. The badge shows only the selected route's entry,
    // so switching to a route with no subscription blanks it instead of leaking
    // the previous account's numbers.
    const snapshots = new Map()
    const DEFAULT_QUOTA_PROVIDER = 'codex-native'
    let wanted = DEFAULT_QUOTA_PROVIDER
    const inFlightByProvider = new Map()
    let timer = null
    const listeners = new Set()
    const getSnapshotFor = (provider) => snapshots.get(provider || DEFAULT_QUOTA_PROVIDER) ?? null
    const getServerSnapshot = () => null
    const notify = () => { for (const listener of [...listeners]) listener() }
    const refresh = (provider = wanted) => {
      const target = typeof provider === 'string' && provider.length > 0 ? provider : wanted
      const active = inFlightByProvider.get(target)
      if (active) return active
      if (typeof window.fetch !== 'function') return Promise.resolve()
      const promise = (async () => {
        try {
          const response = await window.fetch(`/api/demiurge/quota?provider=${encodeURIComponent(target)}`, {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) return
          const next = await response.json()
          if (next && typeof next === 'object') {
            const key = next.providerId ?? target
            snapshots.set(key, next)
            if (key !== target) snapshots.set(target, next)
            notify()
          }
        } catch {
          // Keep the last snapshot; a temporary disconnect must not blank the badge.
        } finally {
          if (inFlightByProvider.get(target) === promise) inFlightByProvider.delete(target)
        }
      })()
      inFlightByProvider.set(target, promise)
      return promise
    }
    const wantProvider = (provider) => {
      if (typeof provider !== 'string' || provider.length === 0) return
      wanted = provider
      void refresh(provider)
    }
    const onVisibility = () => { if (document.visibilityState === 'visible') void refresh(wanted) }
    const onFocus = () => { void refresh(wanted) }
    const start = () => {
      if (timer !== null) return
      timer = setInterval(() => { void refresh(wanted) }, 30_000)
      timer?.unref?.()
      window.addEventListener('focus', onFocus)
      document.addEventListener('visibilitychange', onVisibility)
      void refresh(wanted)
    }
    const stop = () => {
      if (timer === null) return
      clearInterval(timer)
      timer = null
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    const subscribe = (listener) => {
      listeners.add(listener)
      if (listeners.size === 1) start()
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) stop()
      }
    }

    const windowLabel = (minutes) => {
      if (!Number.isFinite(minutes)) return ''
      if (minutes >= 1440) return `${Math.round(minutes / 1440)}d`
      if (minutes >= 60) return `${Math.round(minutes / 60)}h`
      return `${Math.round(minutes)}m`
    }
    const resetLabel = (value, t) => {
      if (typeof value !== 'string') return ''
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      const deltaMinutes = Math.round((date.getTime() - Date.now()) / 60_000)
      // The tooltip carries both the clock time and how long that is: "in 4d 3h"
      // answers "when does this refill" without opening a calendar.
      const relative = Number.isFinite(deltaMinutes) && deltaMinutes > 0
        ? ` (${windowLabel(Math.max(1, deltaMinutes))})`
        : ''
      return `${t('quota.reset', { time: date.toLocaleString() })}${relative}`
    }
    // Percentage of this window's LENGTH that is still ahead: 100 = it just
    // reset (marker at the right end), 0 = due now (marker at the left end).
    // `null` when the route does not report a reset, so no marker is drawn.
    const resetPercent = (window) => {
      const minutes = Number(window?.windowDurationMins)
      if (!Number.isFinite(minutes) || minutes <= 0) return null
      if (typeof window?.resetsAt !== 'string') return null
      const reset = new Date(window.resetsAt).getTime()
      if (Number.isNaN(reset)) return null
      const total = minutes * 60_000
      const remaining = Math.max(0, Math.min(total, reset - Date.now()))
      return Math.round((remaining / total) * 100)
    }
    const windowText = (window, t) => {
      // A one-time grant has no recurring length to name it by, so the route may
      // send its own label ("GLM-5.4"); time windows keep their 5h/week names.
      const label = typeof window?.label === 'string' && window.label.length > 0
        ? window.label
        : window ? windowLabel(window.windowDurationMins) : ''
      // `unused` is the account's own unlimited status, not zero usage.
      if (window?.unused === true) return `${label ? `${label} ` : ''}${t('quota.unlimited')}`
      if (!window || !Number.isFinite(window.usedPercent)) return ''
      // Every route reports what has been CONSUMED; the badge states what is
      // LEFT, which is the number both vendor UIs put in front of the user.
      const percent = Math.round(100 - window.usedPercent)
      return `${label ? `${label} ` : ''}${t('quota.used', { percent })}`
    }

    // Remaining thresholds the user asked for: 100-71 green, 70-31 amber,
    // 30 and below red. The band is computed from what is LEFT, never from what
    // was used, so the colour means the same on every route.
    const remainingTone = (window) => {
      if (window?.unused === true) return 'ok'
      const remaining = Number.isFinite(window?.usedPercent) ? 100 - window.usedPercent : 100
      if (remaining >= 71) return 'ok'
      if (remaining >= 31) return 'warn'
      return 'low'
    }
    const TONE_COLOR = {
      ok: 'var(--dsw-alias-state-success-primary, #15803d)',
      warn: 'var(--dsw-alias-state-warn-label, #b45309)',
      low: 'var(--dsw-alias-state-error-primary, #dc2626)',
    }

    function QuotaBadge({ provider, t }) {
      const targetProvider = typeof provider === 'string' && provider.length > 0 ? provider : DEFAULT_QUOTA_PROVIDER
      useEffect(() => {
        wantProvider(targetProvider)
      }, [targetProvider])
      const getProviderSnapshot = useCallback(() => getSnapshotFor(targetProvider), [targetProvider])
      const snapshot = useSyncExternalStore(subscribe, getProviderSnapshot, getServerSnapshot)
      if (!snapshot) return null
      // Two windows for Codex/MiniMax (5h, 7d); OpenCode Go adds the monthly one.
      const windows = [snapshot.primary, snapshot.secondary, snapshot.tertiary].filter(Boolean)
      if (windows.length === 0) return null
      const tone = remainingTone(windows.reduce((worst, window) => (
        (window?.unused === true ? 100 : 100 - (Number(window?.usedPercent) || 0)) <
        (worst?.unused === true ? 100 : 100 - (Number(worst?.usedPercent) || 0)) ? window : worst
      ), windows[0]))
      const title = windows.map((window) => {
        const reset = resetLabel(window.resetsAt, t)
        return [windowText(window, t), reset].filter(Boolean).join(' · ')
      }).concat(typeof snapshot.planType === 'string' && snapshot.planType ? [`${t('quota.plan')}: ${snapshot.planType}`] : []).join('\n')
      return h('span', {
        role: 'img',
        'aria-label': `${t('quota.title')}: ${title.replaceAll('\n', '; ')}`,
        title,
        'data-demiurge-quota': tone,
        style: {
          // Sits on the same line as the host's context ring, at its RIGHT: the
          // dock sorts entries left-to-right by `order`, and the ring itself is
          // registered with a large order by the host, so this must outrank it.
          // No pill, border or padding: the dock's other statistics are plain
          // text, and a second surface there reads as a different control.
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: 0,
          marginLeft: 8,
          color: 'var(--dsw-alias-label-secondary, #64748b)',
          fontFamily: 'inherit',
          fontSize: 'var(--dsh-content-font-size-secondary, 11px)',
          fontWeight: 500,
          lineHeight: 1.4,
          whiteSpace: 'nowrap',
          verticalAlign: 'middle',
        },
      }, windows.map((window, index) => h('span', {
        key: `window-${index}`,
        'data-demiurge-quota-window': remainingTone(window),
        style: { display: 'inline-flex', alignItems: 'center' },
      },
      index > 0 ? h('span', { 'aria-hidden': true, style: { opacity: .45, margin: '0 6px' } }, '·') : null,
      // The bar lives UNDER this window's own text, spanning exactly that text,
      // so it is as long as the label allows without widening anything: it is
      // absolutely positioned, which adds no height to the dock row.
      h('span', { style: { position: 'relative', display: 'inline-block', color: TONE_COLOR[remainingTone(window)] } },
        windowText(window, t),
        h('span', {
          'aria-hidden': true,
          style: {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: -3,
            height: 2,
            borderRadius: 999,
            background: 'rgba(127,127,127,.28)',
          },
        }, h('span', {
          style: {
            position: 'absolute',
            inset: 0,
            width: `${window?.unused === true ? 100 : Math.max(0, Math.min(100, 100 - (Number(window?.usedPercent) || 0)))}%`,
            background: TONE_COLOR[remainingTone(window)],
            borderRadius: 999,
          },
        }),
        // Reset marker: the window's remaining TIME as a fraction of its full
        // length. A fresh window parks the tick at the right end, an expiring
        // one walks left. Same track, so it costs no extra width or height.
        resetPercent(window) === null ? null : h('span', {
          'data-demiurge-quota-tick': resetPercent(window),
          'aria-hidden': true,
          style: {
            position: 'absolute',
            top: -1,
            bottom: -1,
            width: 1.5,
            left: `calc(${resetPercent(window)}% - 0.75px)`,
            background: 'currentColor',
            opacity: .8,
            borderRadius: 1,
          },
        }))))))
    }

    // The Host already appends `[model changed: …]` to the request when the route
    // changes, and that message lands in the transcript as a plain user bubble.
    // This seat (`conversation.chat.user.before` is a CHAIN, so other plugins
    // keep their own occupants) draws the same fact the way T3 does: a thin
    // centred rule with the old and the new route, above that bubble.
    const NOTICE_TEXT = /^\[model changed: assistant turns above this point were generated by (.+?); the session continues with (.+?)\]$/

    const noticeTextOf = (props) => {
      const content = props?.message?.content ?? props?.node?.message?.content ?? props?.node?.content
      if (typeof content === 'string') return content.trim()
      if (!Array.isArray(content)) return ''
      return content.filter((block) => block?.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text).join('')
        .trim()
    }

    // `provider/model` is what the Host records. Show the agent too when the two
    // routes are different providers, mirroring the Host's own labelling rule.
    const routeOf = (route) => {
      const text = String(route ?? '').trim()
      const slash = text.indexOf('/')
      const last = text.lastIndexOf('/')
      return slash === -1 ? { provider: '', model: text } : { provider: text.slice(0, slash), model: text.slice(last + 1) }
    }
    const routeLabelOf = (route, other) => {
      const own = routeOf(route)
      if (own.model.length === 0) return ''
      if (own.provider.length === 0 || own.provider === routeOf(other).provider) return own.model
      return `${own.provider} · ${own.model}`
    }

    function ModelSwitchDivider(props = {}) {
      const t = typeof props.t === 'function' ? props.t : (key) => (
        key === 'switch.title' ? '模型切换' : ''
      )
      const match = NOTICE_TEXT.exec(noticeTextOf(props))
      if (match === null) return null
      const from = routeLabelOf(match[1], match[2])
      const to = routeLabelOf(match[2], match[1])
      const line = {
        flex: 1,
        height: 1,
        background: 'var(--dsw-alias-border-l2, var(--dsw-alias-border-l4, rgba(127,127,127,.28)))',
      }
      return h('div', {
        'data-demiurge-switch': `${match[1]} -> ${match[2]}`,
        role: 'separator',
        'aria-label': `${t('switch.title')}: ${from} → ${to}`,
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          margin: '10px 0 6px',
          fontSize: 12,
          lineHeight: '18px',
          color: 'var(--dsw-alias-label-tertiary, #999)',
        },
      },
      h('span', { 'aria-hidden': true, style: line }),
      h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' } },
        h('span', { 'aria-hidden': true }, '⇄'),
        h('span', { style: { color: 'var(--dsw-alias-label-secondary, #64748b)' } }, from),
        h('span', { 'aria-hidden': true, style: { opacity: .5 } }, '→'),
        h('span', { style: { color: 'var(--dsw-alias-label-primary, inherit)' } }, to)),
      h('span', { 'aria-hidden': true, style: line }))
    }

    function ComposerQuotaBadge(props = {}) {
      const t = typeof props.t === 'function' ? props.t : (key, vars = {}) => (
        key === 'quota.used' ? `${Math.round(Number(vars.percent) || 0)}%` : ''
      )
      // The dock supplies `t` through `locale`; `useProjection` is a standard
      // renderer seat, but a slot that omits it still renders the badge rather
      // than crashing the composer.
      const useProjection = props.useProjection
      const selection = typeof useProjection === 'function' ? useProjection('modelSelection') : null
      const provider = selection?.next?.provider ?? selection?.lastUsed?.provider
      return h(QuotaBadge, { provider, t })
    }

    const parseToolCard = (rawText) => {
      const prefix = rawText.startsWith('[acp tool] ')
        ? '[acp tool] '
        : rawText.startsWith('[codex tool] ')
          ? '[codex tool] '
          : null
      if (!prefix) return null
      const newline = rawText.indexOf('\n')
      let header = rawText.slice(prefix.length, newline < 0 ? undefined : newline)
      const args = newline < 0 ? '' : rawText.slice(newline + 1)
      let failed = false
      if (header.endsWith(' · failed')) {
        failed = true
        header = header.slice(0, -' · failed'.length)
      }
      let duration = ''
      const durationMatch = / · (\d+ms)$/.exec(header)
      if (durationMatch) {
        duration = durationMatch[1]
        header = header.slice(0, durationMatch.index)
      }
      const split = header.lastIndexOf(' · ')
      if (split < 0) return { name: header, status: 'unknown', duration, failed, args }
      const name = header.slice(0, split)
      const status = header.slice(split + 3) || 'unknown'
      return { name, status, duration, failed: failed || status === 'failed', args }
    }

    const SUBAGENT_PREFIX = '[acp subagent] '
    const parseSubagentCard = (rawText) => {
      if (typeof rawText !== 'string' || !rawText.startsWith(SUBAGENT_PREFIX)) return null
      const newline = rawText.indexOf('\n')
      const header = rawText.slice(SUBAGENT_PREFIX.length, newline < 0 ? undefined : newline)
      const body = newline < 0 ? '' : rawText.slice(newline + 1)
      const [who, status, ...rest] = header.split(' · ')
      const arrow = String(who ?? '').indexOf(' → ')
      return {
        creator: arrow < 0 ? '' : who.slice(0, arrow),
        agentName: arrow < 0 ? String(who ?? '') : who.slice(arrow + 3),
        status: status ?? 'running',
        background: rest.includes('background'),
        body,
      }
    }

    const SUBAGENT_STATUS_COLOR = {
      completed: '#15803d',
      failed: '#dc2626',
    }

    function SubagentActivityCard({ card, t }) {
      const color = SUBAGENT_STATUS_COLOR[card.status] ?? 'var(--dsw-alias-label-secondary, #64748b)'
      return h('div', {
        role: 'group',
        'aria-label': t('subagents.title'),
        'data-demiurge-subagent-card': card.status,
        style: {
          border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.28))',
          borderRadius: 10,
          background: 'var(--dsw-alias-bg-module-platform, rgba(127,127,127,.06))',
          overflow: 'hidden',
          fontSize: 12,
        },
      },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 10px',
          borderBottom: card.body ? '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2))' : undefined,
          minWidth: 0,
        },
      },
      h('span', {
        title: card.creator.length > 0 ? `${card.creator} → ${card.agentName}` : card.agentName,
        style: { fontWeight: 650, color: 'var(--dsw-alias-label-primary, inherit)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      }, card.creator.length > 0 ? `${card.creator} → ${card.agentName}` : card.agentName),
      h('span', { style: { color, fontWeight: 600, whiteSpace: 'nowrap' } }, t(`subagents.status.${card.status}`)),
      card.background ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary, #999)', whiteSpace: 'nowrap' } }, t('subagents.background')) : null),
      card.body ? h('pre', {
        style: {
          margin: 0,
          padding: '8px 10px',
          maxHeight: 200,
          overflow: 'auto',
          color: 'var(--dsw-alias-label-secondary, #64748b)',
          fontFamily: 'var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace)',
          fontSize: 11,
          lineHeight: 1.45,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        },
      }, card.body) : null)
    }

    function ToolActivityCard(props) {
      const subagent = parseSubagentCard(props.rawText)
      if (subagent) return h(SubagentActivityCard, { card: subagent, t: props.t })
      const card = parseToolCard(props.rawText)
      if (!card) {
        return props.renderFactorySlot('conversation.chat.reasoning.content', {
          text: props.text,
          running: props.running,
        })
      }
      const statusLabel = card.failed ? props.t('tool.failed')
        : card.status === 'completed' ? props.t('tool.completed')
          : card.status === 'inProgress' ? props.t('tool.running')
            : card.status === 'declined' ? props.t('tool.declined')
              : card.status
      const color = card.failed ? '#dc2626' : card.status === 'completed' ? '#15803d' : 'var(--dsw-alias-label-secondary, #64748b)'
      return h('div', {
        role: 'group',
        'aria-label': props.t('tool.title'),
        'data-demiurge-tool-card': card.failed ? 'failed' : 'ok',
        style: {
          border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.28))',
          borderRadius: 10,
          background: 'var(--dsw-alias-bg-module-platform, rgba(127,127,127,.06))',
          overflow: 'hidden',
          fontSize: 12,
        },
      },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 10px',
          borderBottom: card.args ? '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2))' : undefined,
          minWidth: 0,
        },
      },
      h('span', {
        title: card.name,
        style: { fontWeight: 650, color: 'var(--dsw-alias-label-primary, inherit)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      }, card.name),
      h('span', { style: { color, fontWeight: 600, whiteSpace: 'nowrap' } }, statusLabel),
      card.duration ? h('span', { style: { marginLeft: 'auto', color: 'var(--dsw-alias-label-secondary, #64748b)', whiteSpace: 'nowrap' } }, card.duration) : null),
      card.args ? h('pre', {
        'aria-label': props.t('tool.arguments'),
        style: {
          margin: 0,
          padding: '8px 10px',
          maxHeight: 240,
          overflow: 'auto',
          color: 'var(--dsw-alias-label-secondary, #64748b)',
          fontFamily: 'var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace)',
          fontSize: 11,
          lineHeight: 1.45,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
        },
      }, card.args) : null)
    }

    // ── delegated subagents ────────────────────────────────────────────────
    // An agent that hands work to its own subagent reports it over ACP. This
    // panel sits below the host's subagent catalog and lists them with the
    // agent that created them, the state they are in, and whatever the agent
    // exposes about the subagent's own session.

    const EMPTY_SUBAGENTS = { list: [], status: 'idle', error: '', detail: {} }
    const subagentSnapshots = new Map()
    const subagentInFlight = new Map()
    const subagentListeners = new Set()
    const notifySubagents = () => { for (const listener of [...subagentListeners]) listener() }
    const subagentSnapshot = (sessionId) => subagentSnapshots.get(sessionId) ?? EMPTY_SUBAGENTS
    const setSubagents = (sessionId, patch) => {
      subagentSnapshots.set(sessionId, { ...subagentSnapshot(sessionId), ...patch })
      notifySubagents()
    }
    const loadSubagents = async (sessionId) => {
      if (!sessionId || typeof window.fetch !== 'function') return
      const existing = subagentInFlight.get(sessionId)
      if (existing) return existing
      const promise = (async () => {
        try {
          const response = await window.fetch(`/api/demiurge/subagents?sessionId=${encodeURIComponent(sessionId)}`, {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          const nextList = Array.isArray(payload?.subagents) ? payload.subagents : []
          const prev = subagentSnapshot(sessionId)
          if (prev.status === 'ready' && prev.error === '' && JSON.stringify(prev.list) === JSON.stringify(nextList)) {
            return
          }
          setSubagents(sessionId, {
            list: nextList,
            status: 'ready',
            error: '',
          })
        } catch (error) {
          // Keep the last list; a temporary disconnect must not blank the panel.
          setSubagents(sessionId, { status: 'error', error: error?.message ?? String(error) })
        } finally {
          if (subagentInFlight.get(sessionId) === promise) subagentInFlight.delete(sessionId)
        }
      })()
      subagentInFlight.set(sessionId, promise)
      return promise
    }
    const loadSubagentDetail = async (sessionId, id) => {
      setSubagents(sessionId, {
        detail: { ...subagentSnapshot(sessionId).detail, [id]: { status: 'loading', updates: [], reason: null } },
      })
      let nextEntry
      try {
        const response = await window.fetch(`/api/demiurge/subagents?sessionId=${encodeURIComponent(sessionId)}&id=${encodeURIComponent(id)}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = await response.json()
        const transcript = payload?.transcript ?? {}
        nextEntry = transcript.available === true
          ? { status: 'ready', updates: Array.isArray(transcript.updates) ? transcript.updates : [], reason: null }
          : { status: 'unavailable', updates: [], reason: typeof transcript.reason === 'string' ? transcript.reason : 'unknown' }
      } catch {
        nextEntry = { status: 'unavailable', updates: [], reason: 'request-failed' }
      }
      // Merge against the latest snapshot so concurrent detail fetches never overwrite each other.
      setSubagents(sessionId, {
        detail: { ...subagentSnapshot(sessionId).detail, [id]: nextEntry },
      })
    }
    const subscribeSubagents = (listener) => {
      subagentListeners.add(listener)
      return () => { subagentListeners.delete(listener) }
    }

    function SubagentPanel(props = {}) {
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const getSubagentSnap = useCallback(() => subagentSnapshot(sessionId), [sessionId])
      const snapshot = useSyncExternalStore(
        subscribeSubagents,
        getSubagentSnap,
        () => EMPTY_SUBAGENTS,
      )
      const [expandedId, setExpandedId] = useState(null)
      useEffect(() => {
        if (sessionId.length === 0) return undefined
        void loadSubagents(sessionId)
        // A running subagent changes state on its own and nothing else tells
        // the panel, so it re-reads while one is busy.
        const timer = setInterval(() => {
          const list = subagentSnapshot(sessionId).list
          if (list.some((item) => item.status === 'running' || item.status === 'pending')) void loadSubagents(sessionId)
        }, 3_000)
        timer?.unref?.()
        return () => clearInterval(timer)
      }, [sessionId])

      const list = snapshot.list
      if (list.length === 0) return null

      const running = list.filter((item) => item.status === 'running' || item.status === 'pending').length
      const done = list.filter((item) => item.status === 'completed').length
      const progress = [done > 0 ? t('subagents.status.completed') : '', running > 0 ? t('subagents.status.running') : '']
        .filter(Boolean).join(' · ')
      const block = (label, value) => h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
        h('span', { style: { color: 'var(--dsw-alias-label-tertiary, #999)' } }, label),
        h('pre', {
          style: {
            margin: 0,
            maxHeight: 160,
            overflow: 'auto',
            fontFamily: 'var(--ds-font-family-code, ui-monospace, SFMono-Regular, Consolas, monospace)',
            fontSize: 11,
            lineHeight: 1.45,
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
          },
        }, value))
      const meta = (label, value) => h('span', { style: { color: 'var(--dsw-alias-label-secondary, #64748b)' } }, `${label}: ${value}`)
      const duration = (item) => {
        const ms = Number(item.updatedAtMs) - Number(item.createdAtMs)
        return Number.isFinite(ms) && ms >= 0 ? `${Math.round(ms / 100) / 10}s` : ''
      }
      const transcriptEntry = (update, index) => {
        const kind = typeof update?.sessionUpdate === 'string' ? update.sessionUpdate : 'update'
        const text = typeof update?.content?.text === 'string' ? update.content.text : ''
        const tool = kind === 'tool_call' || kind === 'tool_call_update'
        const name = update?.title ?? update?.name ?? 'tool'
        const status = typeof update?.status === 'string' ? ` · ${update.status}` : ''
        return h('div', {
          key: index,
          style: { color: tool ? 'var(--dsw-alias-label-tertiary, #999)' : 'var(--dsw-alias-label-secondary, #64748b)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
        }, tool ? `[${name}${status}]` : (text.length > 0 ? text : kind))
      }
      const transcript = (item) => {
        const detail = snapshot.detail[item.id]
        if (item.transcript !== 'available') {
          return h('p', { style: { margin: 0, color: 'var(--dsw-alias-label-tertiary, #999)' } }, t('subagents.unavailable'))
        }
        if (detail === undefined) {
          return h('button', {
            type: 'button',
            onClick: () => { void loadSubagentDetail(sessionId, item.id) },
            style: {
              alignSelf: 'flex-start',
              padding: '4px 10px',
              border: '.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3))',
              borderRadius: 6,
              background: 'transparent',
              color: 'inherit',
              font: 'inherit',
              cursor: 'pointer',
            },
          }, t('subagents.details'))
        }
        if (detail.status === 'loading') {
          return h('p', { style: { margin: 0, color: 'var(--dsw-alias-label-tertiary, #999)' } }, t('subagents.loading'))
        }
        if (detail.status !== 'ready') {
          const reason = detail.reason === 'session-closed' ? t('subagents.closed')
            : detail.reason === 'agent-has-no-transcript' ? t('subagents.unavailable')
              : t('subagents.failed')
          return h('p', { style: { margin: 0, color: 'var(--dsw-alias-label-tertiary, #999)' } }, reason)
        }
        return h('div', {
          'data-demiurge-subagent-transcript': item.id,
          style: { display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 260, overflow: 'auto' },
        }, detail.updates.map(transcriptEntry))
      }
      const details = (item) => h('div', {
        style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '2px 8px 8px' },
      },
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
        meta(t('subagents.createdBy'), item.providerName ?? item.provider),
        meta(t('subagents.type'), item.agentName ?? '—'),
        duration(item).length > 0 ? meta('⏱', duration(item)) : null),
      item.task ? block(t('subagents.prompt'), item.task) : null,
      item.prompt && item.prompt !== item.task ? block(t('subagents.prompt'), item.prompt) : null,
      item.result ? block(t('subagents.result'), item.result) : null,
      item.activity?.length > 0 ? block(t('subagents.activity'), item.activity.map((entry) => `${entry.name}${entry.status ? ` · ${entry.status}` : ''}`).join('\n')) : null,
      transcript(item))
      const row = (item) => h('li', {
        key: item.id,
        'data-demiurge-subagent': item.id,
        'data-status': item.status,
      },
      h('button', {
        type: 'button',
        'aria-expanded': expandedId === item.id,
        onClick: () => setExpandedId(expandedId === item.id ? null : item.id),
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          width: '100%',
          padding: '6px 8px',
          border: 'none',
          borderRadius: 8,
          background: 'transparent',
          color: 'inherit',
          font: 'inherit',
          textAlign: 'start',
          cursor: 'pointer',
        },
      },
      h('span', {
        style: { color: SUBAGENT_STATUS_COLOR[item.status] ?? 'var(--dsw-alias-label-secondary, #64748b)', fontWeight: 600, whiteSpace: 'nowrap' },
      }, t(`subagents.status.${item.status}`)),
      h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
        `${item.providerName ?? item.provider} → ${item.agentName ?? t('subagents.type')}`),
      item.background ? h('span', { style: { color: 'var(--dsw-alias-label-tertiary, #999)', whiteSpace: 'nowrap' } }, t('subagents.background')) : null),
      expandedId === item.id ? details(item) : null)

      return h('section', {
        'aria-label': t('subagents.title'),
        'data-demiurge-subagents': String(list.length),
        style: { display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', fontSize: 12, color: 'var(--dsw-alias-label-primary, inherit)' },
      },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
        h('span', { style: { fontWeight: 600 } }, t('subagents.title')),
        h('span', { style: { color: 'var(--dsw-alias-label-tertiary, #999)' } }, progress),
        h('button', {
          type: 'button',
          onClick: () => { void loadSubagents(sessionId) },
          style: { marginLeft: 'auto', padding: '2px 8px', border: 'none', background: 'transparent', color: 'var(--dsw-alias-label-secondary, #64748b)', font: 'inherit', cursor: 'pointer' },
        }, t('subagents.refresh'))),
      h('ul', { style: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 } },
        list.map(row)))
    }

    // ── agent switcher ─────────────────────────────────────────────────────
    // A compact composer control listing the configured routes. Selecting one
    // calls the host's own model selection, so the session keeps its history.

    let agents = null
    let nativeCatalogGroups = []
    let nativeProviderId = null
    // null until a payload arrives; false when the Host could not read its own
    // model catalog, which must not be reported as "unregistered".
    let catalogReadable = null
    let agentsStatus = 'idle'
    let agentsError = ''
    let agentsInFlight = null
    const agentListeners = new Set()
    const notifyAgents = () => { for (const listener of [...agentListeners]) listener() }
    const loadAgents = () => {
      if (agentsInFlight !== null) return agentsInFlight
      if (typeof window.fetch !== 'function') return Promise.resolve()
      agentsStatus = 'loading'
      agentsError = ''
      notifyAgents()
      agentsInFlight = (async () => {
        try {
          const response = await window.fetch('/api/demiurge/agents', {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          if (!payload || typeof payload !== 'object') throw new Error('invalid agents response')
          agents = Array.isArray(payload.agents) ? payload.agents : []
          if (Array.isArray(payload.nativeGroups)) nativeCatalogGroups = payload.nativeGroups
          if (typeof payload.nativeProviderId === 'string') nativeProviderId = payload.nativeProviderId
          if (typeof payload.catalog === 'boolean') catalogReadable = payload.catalog
          agentsStatus = 'ready'
          notifyAgents()
        } catch (error) {
          agentsStatus = 'error'
          agentsError = error?.message ?? String(error)
          notifyAgents()
        } finally {
          agentsInFlight = null
        }
      })()
      return agentsInFlight
    }
    const onAgentVisibility = () => { if (document.visibilityState === 'visible') loadAgents() }
    const subscribeAgents = (listener) => {
      agentListeners.add(listener)
      if (agentListeners.size === 1) {
        loadAgents()
        window.addEventListener('focus', loadAgents)
        document.addEventListener('visibilitychange', onAgentVisibility)
      }
      return () => {
        agentListeners.delete(listener)
        if (agentListeners.size === 0) {
          window.removeEventListener('focus', loadAgents)
          document.removeEventListener('visibilitychange', onAgentVisibility)
        }
      }
    }

    // Models the settings page switched off. Read when the picker opens, so a
    // saved change applies without a restart; a failed read shows every model.
    const EMPTY_VISIBILITY = {}
    let modelVisibility = EMPTY_VISIBILITY
    let modelOrderState = EMPTY_VISIBILITY
    let visibilityInFlight = null
    const visibilityListeners = new Set()
    const notifyVisibility = () => { for (const listener of [...visibilityListeners]) listener() }
    const loadModelVisibility = () => {
      if (visibilityInFlight !== null) return visibilityInFlight
      if (typeof window.fetch !== 'function') return Promise.resolve()
      visibilityInFlight = (async () => {
        try {
          const response = await window.fetch('/api/demiurge/models/disabled', {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response?.ok) return
          const payload = await response.json()
          const disabled = payload?.disabled
          modelVisibility = disabled && typeof disabled === 'object' ? disabled : EMPTY_VISIBILITY
          const order = payload?.order
          modelOrderState = order && typeof order === 'object' ? order : EMPTY_VISIBILITY
          notifyVisibility()
        } catch {
          // A picker that cannot read the list offers every model.
        } finally {
          visibilityInFlight = null
        }
      })()
      return visibilityInFlight
    }
    const subscribeVisibility = (listener) => {
      visibilityListeners.add(listener)
      return () => { visibilityListeners.delete(listener) }
    }

    const DSH_AGENT_KEY = 'dsh-host'
    const modelKey = (provider, id) => `${provider}\u0000${id}`
    const effortsOf = (model) => model?.reasoning?.efforts
      ?? (model?.reasoningEfforts ?? []).map((id) => ({ id, name: id }))
    const findModel = (models, provider, id) => models.find((model) => model.provider === provider && model.id === id)

    function UnifiedModelSelector({ directory, load, select, useProjection, t, locked }) {
      const list = useSyncExternalStore(subscribeAgents, () => agents, () => null)
      const agentsState = useSyncExternalStore(subscribeAgents, () => agentsStatus, () => 'idle')
      const disabledModels = useSyncExternalStore(subscribeVisibility, () => modelVisibility, () => EMPTY_VISIBILITY)
      const modelOrders = useSyncExternalStore(subscribeVisibility, () => modelOrderState, () => EMPTY_VISIBILITY)
      const subscribeDir = useCallback((listener) => directory.subscribe(listener), [directory])
      const getDirSnap = useCallback(() => directory.getSnapshot(), [directory])
      const state = useSyncExternalStore(subscribeDir, getDirSnap, getDirSnap)
      const selection = useProjection('modelSelection')
      const [open, setOpen] = useState(false)
      const [pane, setPane] = useState('agents')
      const [focusKey, setFocusKey] = useState(null)
      const [focusedModel, setFocusedModel] = useState(null)
      const [pending, setPending] = useState(null)
      const [error, setError] = useState('')
      const [query, setQuery] = useState('')
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const menuRef = useRef(null)
      const searchRef = useRef(null)
      useEffect(() => {
        if (!open) return
        loadAgents()
        void loadModelVisibility()
        Promise.resolve(load()).catch(() => {})
        const closeOutside = (event) => {
          if (rootRef.current?.contains(event.target) === true) return
          if (menuRef.current?.contains(event.target) === true) return
          setOpen(false)
        }
        document.addEventListener('mousedown', closeOutside)
        return () => document.removeEventListener('mousedown', closeOutside)
      }, [open, load])

      const hasAgents = Array.isArray(list)
      const external = hasAgents ? list : []
      const externalIds = hasAgents
        ? new Set([nativeProviderId, ...external.map((agent) => agent.provider)].filter(Boolean))
        : new Set()
      // A model the settings page deactivated is hidden here, and stays in the
      // settings list so it can be switched back on.
      const deactivated = (provider, id) => (disabledModels?.[provider] ?? []).includes(id)
      // The settings page's order wins; models it never moved follow in catalog
      // order, so a newly advertised model still appears at the end.
      const orderedModels = (provider, models) => {
        const order = modelOrders?.[provider]
        if (!Array.isArray(order) || order.length === 0) return models
        const rank = new Map(order.map((id, index) => [id, index]))
        return [...models].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length))
      }
      const nativeGroups = (state.groups ?? []).filter((group) => !externalIds.has(group.id))
        .map((group) => ({
          ...group,
          models: orderedModels(group.id, (group.models ?? []).filter((model) => !deactivated(group.id, model.id))),
        }))
      const nativeModels = nativeGroups.flatMap((group) => group.models.map((model) => ({
        ...model,
        provider: group.id,
        providerName: group.name,
      })))
      const externalAgents = external.map((agent) => ({
        ...agent,
        models: orderedModels(agent.provider, (agent.models ?? []).filter((model) => !deactivated(agent.provider, model.id)))
          .map((model) => ({ ...model, provider: agent.provider, providerName: agent.label })),
      }))
      const current = state.current ?? selection?.next ?? selection?.lastUsed ?? null
      const currentExternal = hasAgents ? externalAgents.find((agent) => agent.provider === current?.provider) : null
      const activeKey = hasAgents ? (currentExternal?.key ?? DSH_AGENT_KEY) : null
      const agentOptions = hasAgents ? [
        { key: DSH_AGENT_KEY, label: t('agents.dsh'), description: t('agents.dshDescription'), provider: null, routable: nativeModels.length > 0, models: nativeModels },
        ...externalAgents,
      ] : []
      const focused = agentOptions.find((agent) => agent.key === focusKey)
        ?? agentOptions.find((agent) => agent.key === activeKey)
        ?? agentOptions[0]
      const normalizedQuery = query.trim().toLowerCase()
      const matchesQuery = (model) => !normalizedQuery
        || [model.name, model.id, model.providerName, model.provider].some((value) => String(value ?? '').toLowerCase().includes(normalizedQuery))
      const visibleNativeGroups = nativeGroups.map((group) => ({
        ...group,
        models: group.models.filter((model) => matchesQuery({ ...model, providerName: group.name, provider: group.id })),
      })).filter((group) => group.models.length > 0)
      const visibleExternalModels = (focused?.models ?? []).filter(matchesQuery)
      const showSearch = (focused?.models.length ?? 0) > 4
      const triggerModel = current
        ? findModel(activeKey ? agentOptions.find((agent) => agent.key === activeKey)?.models ?? [] : nativeModels, current.provider, current.model)
        : null
      const currentEffort = current?.reasoningEffort
      const triggerEffortId = currentEffort ?? triggerModel?.reasoning?.defaultEffort
      const triggerEffort = effortsOf(triggerModel).find((effort) => effort.id === triggerEffortId)?.name ?? triggerEffortId
      useEffect(() => {
        if (open && pane === 'models' && showSearch) searchRef.current?.focus()
      }, [open, pane, showSearch])

      const closeMenu = () => {
        setOpen(false)
        triggerRef.current?.focus()
      }
      const backToAgents = () => {
        setPane('agents')
        setQuery('')
      }
      const choose = async (provider, model, reasoningEffort, nextPane = null) => {
        if (pending !== null) return
        const key = modelKey(provider, model)
        setPending(key)
        setError('')
        try {
          const result = await select({
            provider,
            model,
            ...(reasoningEffort ? { reasoningEffort } : {}),
          })
          if (result?.ok === false) {
            setError(t('agents.switchFailed'))
            return
          }
          if (nextPane) setPane(nextPane)
          else closeMenu()
        } catch {
          setError(t('agents.switchFailed'))
        } finally {
          setPending(null)
        }
      }

      const openModel = (model) => {
        setFocusedModel(model)
        const efforts = effortsOf(model)
        const defaultEffort = model.reasoning?.defaultEffort
        void choose(model.provider, model.id, defaultEffort, efforts.length > 0 ? 'effort' : null)
      }
      const openAgent = (agent) => {
        setFocusKey(agent.key)
        setFocusedModel(null)
        setError('')
        setQuery('')
        setPane('models')
      }
      // Geometry and type sizes copied from the host's own picker rules
      // (`_9r0rkG_option` / `_9r0rkG_modelName`): radius-md, 34px minimum height,
      // 5px/7px padding, 6px gaps, 13px on an 18px line.
      const rowStyle = {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        boxSizing: 'border-box',
        width: '100%',
        minHeight: 34,
        textAlign: 'start',
        padding: '5px 7px',
        borderRadius: 'var(--dsw-radius-md, 8px)',
        border: 'none',
        background: 'transparent',
        color: 'var(--dsw-alias-label-primary, inherit)',
        fontSize: 13,
        lineHeight: '18px',
        fontWeight: 400,
        cursor: 'pointer',
      }
      const subStyle = { display: 'block', fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary, #999)', marginTop: 1 }
      const header = (title) => h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, padding: '4px 6px', borderBottom: '.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l4, rgba(127,127,127,.2)))' } },
        h('button', { type: 'button', onClick: backToAgents, style: { border: 'none', background: 'transparent', color: 'var(--dsw-alias-label-caption, inherit)', cursor: 'pointer', fontSize: 12, lineHeight: '18px' } }, `← ${t('agents.back')}`),
        h('span', { style: { fontWeight: 500, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-secondary, inherit)' } }, title))
      const modelRow = (model) => {
        const selected = current?.provider === model.provider && current?.model === model.id
        const key = modelKey(model.provider, model.id)
        return h('button', {
          key,
          type: 'button',
          role: 'option',
          'aria-selected': selected,
          'data-demiurge-model': key,
          disabled: pending !== null,
          onClick: () => openModel(model),
          style: { ...rowStyle, background: selected ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.14))' : 'transparent' },
        }, h('span', { style: { fontWeight: 400 } }, model.name ?? model.id),
          // The price multiplier Qoder reports in the model description; other
          // agents have none, so nothing is rendered for them. The Host's own
          // row tag is the shape to match: .5px stroke, xs radius, 11/16.
          typeof model.badge === 'string' && model.badge
            ? h('span', {
              style: {
                flex: 'none',
                padding: '1px 6px',
                border: '.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.35))',
                borderRadius: 'var(--dsw-radius-xs, 4px)',
                fontSize: 11,
                lineHeight: '16px',
                color: 'var(--dsw-alias-label-secondary, #999)',
              },
            }, model.badge)
            : null,
          h('span', subStyle, model.providerName ?? model.provider))
      }
      const statusLine = (text, retry) => h('div', {
        role: retry ? 'alert' : 'status',
        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 8, fontSize: 12, lineHeight: '18px', color: retry ? 'var(--dsw-alias-state-error-primary, #c33)' : 'var(--dsw-alias-label-tertiary, inherit)' },
      }, h('span', null, text), retry ? h('button', {
        type: 'button',
        onClick: () => void retry(),
        style: { border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 12, fontWeight: 600, padding: 0 },
      }, t('agents.retry')) : null)
      const catalogLoading = state.status === 'idle' || state.status === 'loading'
      const catalogReady = state.status === 'ready'
      const activeAgent = agentOptions.find((agent) => agent.key === activeKey)
      const triggerLabel = [activeAgent?.label ?? current?.provider ?? t('agents.title'), triggerModel?.name ?? current?.model, triggerEffort]
        .filter(Boolean).join(' · ')
      return h('div', { ref: rootRef, style: { position: 'relative', minWidth: 0 } },
        h('button', {
          ref: triggerRef,
          type: 'button',
          'aria-haspopup': 'listbox',
          'aria-expanded': open,
          'aria-busy': pending !== null,
          'aria-label': t('agents.title'),
          'data-demiurge-unified': 'trigger',
          disabled: locked || pending !== null,
          onClick: () => {
            if (open) closeMenu()
            else {
              setOpen(true)
              setPane('agents')
              setError('')
              setQuery('')
            }
          },
          onKeyDown: (event) => {
            if (event.key === 'Escape' && open) {
              event.preventDefault()
              closeMenu()
            } else if (event.key === 'ArrowDown' && !open) {
              event.preventDefault()
              setOpen(true)
              setPane('agents')
            }
          },
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            maxWidth: 280,
            padding: '4px 8px',
            borderRadius: 'var(--dsw-radius-md, 8px)',
            border: '1px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l4, rgba(127,127,127,.28)))',
            background: 'var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-module-platform, rgba(127,127,127,.08)))',
            color: 'var(--dsw-alias-label-primary, inherit)',
            fontSize: 13,
            lineHeight: '18px',
            fontWeight: 400,
            cursor: locked || pending !== null ? 'not-allowed' : 'pointer',
          },
        }, h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 } }, triggerLabel),
          h('span', {
            'aria-hidden': true,
            style: {
              // Same caret the host's own picker draws: caption colour, and the
              // glyph flips by transform instead of swapping characters.
              color: 'var(--dsw-alias-label-caption, currentColor)',
              flex: 'none',
              transition: 'transform .12s',
              transform: open ? 'rotate(180deg)' : 'none',
            },
          }, '▾')),
        open ? h('div', {
          ref: menuRef,
          role: 'listbox',
          'aria-label': t('agents.title'),
          'aria-busy': pending !== null || catalogLoading,
          'data-demiurge-unified': 'menu',
          onKeyDown: (event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            if (pane === 'agents') closeMenu()
            else backToAgents()
          },
          style: {
            position: 'absolute',
            bottom: '100%',
            right: 0,
            marginBottom: 6,
            minWidth: 300,
            maxHeight: 420,
            overflow: 'auto',
            padding: 4,
            borderRadius: 'var(--dsw-radius-lg, 12px)',
            border: '.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l4, rgba(127,127,127,.28)))',
            background: 'var(--dsw-alias-bg-layer-2, #fff)',
            boxShadow: 'var(--dsw-elevation-prominent, 0 8px 24px rgba(0,0,0,.16))',
            zIndex: 20,
          },
        },
          !hasAgents
            ? (agentsState === 'error' ? statusLine(t('agents.loadFailed'), loadAgents) : statusLine(t('agents.loading')))
            : h(React.Fragment, null,
              agentsState === 'error' ? statusLine(t('agents.loadFailed'), loadAgents) : null,
              pane === 'agents' ? agentOptions.map((agent) => h('button', {
                key: agent.key,
                type: 'button',
                role: 'option',
                'aria-selected': agent.key === activeKey,
                'data-demiurge-agent': agent.key,
                disabled: !agent.routable || pending !== null,
                onClick: () => openAgent(agent),
                style: { ...rowStyle, background: agent.key === activeKey ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.14))' : 'transparent', opacity: agent.routable ? 1 : .5 },
              }, h('span', { style: { fontWeight: 400 } }, agent.label),
                h('span', subStyle, agent.routable
                  ? agent.description ?? agent.provider ?? ''
                  : t(catalogReadable === false ? 'agents.unknown' : 'agents.unavailable')))) : null,
              pane === 'models' && focused ? h('div', null,
                header(focused.label),
                showSearch ? h('div', { style: { padding: '4px 6px' } }, h('input', {
                  ref: searchRef,
                  type: 'text',
                  value: query,
                  onChange: (event) => setQuery(event.target.value),
                  placeholder: t('agents.search'),
                  'aria-label': t('agents.search'),
                  style: {
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '5px 7px',
                    borderRadius: 'var(--dsw-radius-md, 8px)',
                    border: '.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l4, rgba(127,127,127,.28)))',
                    background: 'transparent',
                    color: 'var(--dsw-alias-label-primary, inherit)',
                    fontSize: 13,
                    lineHeight: '18px',
                  },
                })) : null,
                focused.key === DSH_AGENT_KEY
                  ? h('div', null,
                    catalogLoading ? statusLine(t('agents.loading')) : null,
                    state.error ? statusLine(state.error, () => Promise.resolve(load()).catch(() => {})) : null,
                    (state.failures ?? []).map((failure, idx) => h(React.Fragment, { key: `${failure.name || 'fail'}-${idx}` }, statusLine(`${failure.name}: ${failure.message}`))),
                    catalogReady && visibleNativeGroups.length === 0 ? statusLine(t('agents.noModels')) : null,
                    visibleNativeGroups.map((group) => h('div', { key: group.id },
                      h('div', { style: { padding: '7px 7px 2px', fontSize: 12, lineHeight: '18px', fontWeight: 500, color: 'var(--dsw-alias-label-secondary, #64748b)' } }, group.name),
                      group.models.map((model) => modelRow({ ...model, provider: group.id, providerName: group.name })))))
                  : h('div', null,
                    visibleExternalModels.length === 0 ? statusLine(t('agents.noModels')) : null,
                    visibleExternalModels.map(modelRow))) : null,
              pane === 'effort' && focusedModel ? h('div', null,
                header(focusedModel.name ?? focusedModel.id),
                h('button', {
                  type: 'button',
                  role: 'option',
                  'aria-selected': !currentEffort,
                  'data-demiurge-effort': '',
                  disabled: pending !== null,
                  onClick: () => void choose(focusedModel.provider, focusedModel.id, undefined),
                  style: rowStyle,
                }, t('agents.default')),
                effortsOf(focusedModel).map((effort) => h('button', {
                  key: effort.id,
                  type: 'button',
                  role: 'option',
                  'aria-selected': currentEffort === effort.id,
                  'data-demiurge-effort': effort.id,
                  disabled: pending !== null,
                  onClick: () => void choose(focusedModel.provider, focusedModel.id, effort.id),
                  style: { ...rowStyle, background: currentEffort === effort.id ? 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.14))' : 'transparent' },
                }, effort.name ?? effort.id))) : null,
              error ? h('div', { role: 'alert', style: { padding: '6px 8px', fontSize: 12, color: '#dc2626' } }, error) : null)) : null)
    }

    // ── plugin settings page ────────────────────────────────────────────────
    // The Host owns the authoritative `agents` array. This page stages a full
    // list and writes it through the revision-fenced settings form.

    const blankAgent = () => ({
      id: '',
      name: '',
      command: '',
      args: [],
      env: {},
      models: [],
      enabled: true,
      template: null,
    })
    const textLines = (value) => Array.isArray(value) ? value.join('\n') : ''
    const parseLines = (text) => String(text).split('\n').map((line) => line.trim()).filter(Boolean)
    const parseModels = (text) => parseLines(text).map((line) => {
      const [id, name = '', efforts = ''] = line.split('|')
      return {
        id: id.trim(),
        name: name.trim(),
        reasoningEfforts: efforts.split(',').map((effort) => effort.trim()).filter(Boolean),
      }
    }).filter((model) => model.id)
    const parseEnv = (text) => Object.fromEntries(parseLines(text).map((line) => {
      const index = line.indexOf('=')
      return index > 0 ? [line.slice(0, index).trim(), line.slice(index + 1)] : [line, '']
    }))

    const CODEX_PROVIDER = 'codex-native'
    const emptyCodex = () => ({ displayName: 'Codex', bin: '', home: '', args: '', env: '', accountAccess: true, enabled: true })
    const codexDraftOf = (value) => ({
      enabled: value?.codexEnabled !== false,
      displayName: value?.displayName ?? 'Codex',
      bin: value?.codexBin ?? '',
      home: value?.codexHome ?? '',
      args: textLines(value?.codexArgs ?? []),
      env: Object.entries(value?.codexEnv ?? {}).map(([key, entry]) => `${key}=${entry}`).join('\n'),
      accountAccess: value?.accountAccess !== false,
    })

    // One tools/list probe per MCP name, not per source definition. Prefer an
    // enabled DSH/HTTP definition, then direct agent CLIs; the backend tries
    // the named variants in order until one answers. Disabled-only servers
    // are not launched just to count tools.
    const MCP_SOURCE_RANK = { codex: 0, minimax: 1, zcode: 2, qoder: 3, 'qoder-cn': 3, claude: 4, agy: 5, opencode: 6 }
    const mcpProbeGroupsOf = (servers) => {
      const groups = new Map()
      for (const server of Array.isArray(servers) ? servers : []) {
        if (!server || typeof server.id !== 'string') continue
        const existing = groups.get(server.id) ?? { id: server.id, variants: [] }
        existing.variants.push(server)
        groups.set(server.id, existing)
      }
      return [...groups.values()].map((group) => {
        const ranked = []
        group.variants.forEach((server, index) => {
          const enabled = (Array.isArray(server.sources) ? server.sources : []).filter((source) => source?.enabled !== false)
          if (enabled.length === 0) return
          const hasDsh = enabled.some((source) => source.target === 'dsh')
          const http = server.type === 'http'
          const sourceRank = Math.min(...enabled.map((source) => MCP_SOURCE_RANK[source.target] ?? 9))
          ranked.push({ server, index, score: [hasDsh ? 0 : 1, http ? 0 : 1, sourceRank] })
        })
        ranked.sort((left, right) => left.score[0] - right.score[0]
          || left.score[1] - right.score[1]
          || left.score[2] - right.score[2]
          || left.index - right.index)
        return { id: group.id, keys: ranked.slice(0, 8).map((entry) => entry.server.key) }
      })
    }

    // Provider list plus detail pane, mirroring T3 Code's Providers panel: the
    // list is every route this plugin owns, the pane is the environment that
    // route runs in. Everything writes through the same revision-fenced form.
    function DemiurgeSettingsPage({ form, t }) {
      ensureStyle()
      const subscribeForm = useCallback((listener) => form.subscribe(listener), [form])
      const getFormSnap = useCallback(() => form.getSnapshot(), [form])
      const snapshot = useSyncExternalStore(subscribeForm, getFormSnap, getFormSnap)
      const catalogAgents = useSyncExternalStore(subscribeAgents, () => agents, () => null)
      const catalogNativeGroups = useSyncExternalStore(subscribeAgents, () => nativeCatalogGroups, () => [])
      useEffect(() => {
        void loadAgents()
      }, [])
      const [draft, setDraft] = useState([])
      const [codex, setCodex] = useState(emptyCodex)
      const [selected, setSelected] = useState(CODEX_PROVIDER)
      const [draftRevision, setDraftRevision] = useState(snapshot.revision)
      const [dirty, setDirty] = useState(false)
      const [saving, setSaving] = useState(false)
      const [status, setStatus] = useState('')
      const [providers, setProviders] = useState(null)
      const [agentTemplates, setAgentTemplates] = useState([])
      const [agentChecks, setAgentChecks] = useState({})
      const [agentBusy, setAgentBusy] = useState({})
      const [agentNotices, setAgentNotices] = useState({})
      const [batch, setBatch] = useState('')
      const [updates, setUpdates] = useState({})
      const accepted = snapshot.value?.agents
      // providerId -> { status, route, at, cached }. One entry per route, so a
      // list is read once and survives switching to another route and back.
      const [modelState, setModelState] = useState({})
      const [modelRequested, setModelRequested] = useState({})
      const [openSections, setOpenSections] = useState({})
      const [modelDraft, setModelDraft] = useState({})
      const prefsOf = (raw) => {
        const src = raw && typeof raw === 'object' ? raw : {}
        const boolOr = (v, fb) => (typeof v === 'boolean' ? v : fb)
        const numOr = (v, fb, lo, hi) => {
          const n = Number(v)
          if (!Number.isFinite(n)) return fb
          return Math.max(lo, Math.min(hi, Math.round(n)))
        }
        const routeOf = (r, fallback) => {
          const srcSlot = (r && typeof r === 'object' && ((r.provider && r.provider !== 'dsh') || r.model || r.reasoningEffort))
            ? r
            : (fallback && typeof fallback === 'object' ? fallback : r)
          return {
            provider: typeof srcSlot?.provider === 'string' && srcSlot.provider.trim() ? srcSlot.provider.trim() : 'dsh',
            model: typeof srcSlot?.model === 'string' && srcSlot.model.trim() ? srcSlot.model.trim() : '',
            reasoningEffort: typeof srcSlot?.reasoningEffort === 'string' && srcSlot.reasoningEffort.trim() ? srcSlot.reasoningEffort.trim() : '',
          }
        }
        const rp = src.defaultRoutingPolicy && typeof src.defaultRoutingPolicy === 'object' ? src.defaultRoutingPolicy : {}
        const workerFallback = rp.worker
        return {
          autoGeneratePlaybook: boolOr(src.autoGeneratePlaybook, true),
          playbookStorageMode: ['workspace', 'custom', 'obsidian'].includes(src.playbookStorageMode) ? src.playbookStorageMode : 'workspace',
          playbookRelativeDir: typeof src.playbookRelativeDir === 'string' && src.playbookRelativeDir.trim() ? src.playbookRelativeDir : '.demiurge/orchestration',
          playbookBaseDir: typeof src.playbookBaseDir === 'string' ? src.playbookBaseDir : '',
          obsidianVaultPath: typeof src.obsidianVaultPath === 'string' ? src.obsidianVaultPath : '',
          obsidianSubdir: typeof src.obsidianSubdir === 'string' && src.obsidianSubdir.trim() ? src.obsidianSubdir : 'Demiurge',
          obsidianCompatFormat: boolOr(src.obsidianCompatFormat, false),
          defaultAutomationMode: ['manual', 'semi_auto', 'full_auto'].includes(src.defaultAutomationMode) ? src.defaultAutomationMode : 'semi_auto',
          defaultReviewPolicy: ['lead_direct', 'auto_by_scale', 'always_reviewer'].includes(src.defaultReviewPolicy) ? src.defaultReviewPolicy : 'lead_direct',
          autoReviewScaleThreshold: numOr(src.autoReviewScaleThreshold, 3, 2, 8),
          defaultRoutingPolicy: {
            decision: routeOf(rp.decision),
            architect: routeOf(rp.architect),
            implementer: routeOf(rp.implementer, workerFallback),
            researcher: routeOf(rp.researcher, workerFallback),
            tester: routeOf(rp.tester, workerFallback),
            reviewer: routeOf(rp.reviewer),
            general: routeOf(rp.general),
            worker: routeOf(rp.implementer, workerFallback),
          },
          defaultMaxRounds: numOr(src.defaultMaxRounds, 3, 1, 10),
          defaultMaxAutoNodes: numOr(src.defaultMaxAutoNodes, 5, 1, 12),
          defaultIsolation: src.defaultIsolation === 'worktree' ? 'worktree' : 'shared',
          autoNudgeLimit: numOr(src.autoNudgeLimit, 1, 0, 2),
          handoffTokenCap: numOr(src.handoffTokenCap, 32000, 1000, 200000),
          handoffByteCapAuto: boolOr(src.handoffByteCapAuto, true),
          handoffByteCap: (() => {
            const tc = numOr(src.handoffTokenCap, 32000, 1000, 200000)
            const auto = boolOr(src.handoffByteCapAuto, true)
            const bc = numOr(src.handoffByteCap, tc * 6, 4000, 1200000)
            return auto ? Math.max(bc, tc * 6) : bc
          })(),
          handoffStateSnapshot: boolOr(src.handoffStateSnapshot, true),
          forwardDynamicSystemPrompt: boolOr(src.forwardDynamicSystemPrompt, true),
          handoffIncludeProjectMemory: boolOr(src.handoffIncludeProjectMemory, true),
          projectMemoryEnabled: boolOr(src.projectMemoryEnabled, true),
          memoryAutoCapture: ['changes_only', 'all_turns', 'off'].includes(src.memoryAutoCapture) ? src.memoryAutoCapture : 'changes_only',
          useAgentsMdRules: boolOr(src.useAgentsMdRules, true),
          liveSteer: boolOr(src.liveSteer, true),
          accountAccess: boolOr(src.accountAccess, true),
          acpIdleShutdownMs: numOr(src.acpIdleShutdownMs, 600000, 0, 86400000),
          turnTimeoutMs: numOr(src.turnTimeoutMs, 600000, 30000, 3600000),
          idleTimeoutMs: numOr(src.idleTimeoutMs, 120000, 15000, 1800000),
          hostHeapGuardMb: numOr(src.hostHeapGuardMb, 3072, 0, 65536),
        }
      }
      const [prefs, setPrefs] = useState(() => prefsOf(snapshot.value))
      const [prefsEdited, setPrefsEdited] = useState(false)
      const [autoMigratePlaybooks, setAutoMigratePlaybooks] = useState(true)
      const [migrateStatus, setMigrateStatus] = useState('')
      const [openHelpKey, setOpenHelpKey] = useState(null)
      const [obsidianInfo, setObsidianInfo] = useState(null)
      const [obsidianLoading, setObsidianLoading] = useState(false)
      const updatePref = (key, value) => {
        setPrefsEdited(true)
        mark(() => setPrefs((cur) => ({ ...cur, [key]: value })))
      }
      const detectObsidianNow = () => {
        setObsidianLoading(true)
        window.fetch('/api/demiurge/obsidian-detect', { cache: 'no-store', credentials: 'same-origin' })
          .then((res) => (res.ok ? res.json() : null))
          .then((info) => {
            if (info) setObsidianInfo(info)
          })
          .catch(() => {})
          .finally(() => setObsidianLoading(false))
      }
      const [graphMaxParallel, setGraphMaxParallel] = useState(() => {
        const raw = Number(snapshot.value?.graphMaxParallel)
        return Number.isFinite(raw) ? Math.max(1, Math.min(8, Math.round(raw))) : 3
      })
      const [graphParallelEdited, setGraphParallelEdited] = useState(false)
      const [modelDisabled, setModelDisabled] = useState({})
      const [modelOrder, setModelOrder] = useState({})
      const [openModels, setOpenModels] = useState({})
      const [effortsTextDraft, setEffortsTextDraft] = useState({})
      const [agentTextDraft, setAgentTextDraft] = useState({})
      const [tab, setTab] = useState('providers')
      const [mcp, setMcp] = useState(null)
      const [mcpStatus, setMcpStatus] = useState('idle')
      const [mcpOverwrite, setMcpOverwrite] = useState(false)
      const [mcpPending, setMcpPending] = useState(null)
      const [mcpError, setMcpError] = useState('')
      // 'write' puts a server into an agent's own configuration; 'inject' hands it
      // to the agent's sessions instead and leaves that file alone.
      const [mcpMode, setMcpMode] = useState('hub')
      const [hubStatus, setHubStatus] = useState(null)
      const [hubError, setHubError] = useState('')
      const [hubBusyKey, setHubBusyKey] = useState('')
      const [hubExpanded, setHubExpanded] = useState({})
      const [hubShowAdd, setHubShowAdd] = useState(false)
      const [hubShowHidden, setHubShowHidden] = useState(false)
      const [hubAddDraft, setHubAddDraft] = useState({ id: '', type: 'stdio', command: '', args: '', url: '' })
      const loadHubStatus = useCallback(async () => {
        try {
          const res = await window.fetch('/api/demiurge/mcp/hub', { cache: 'no-store', credentials: 'same-origin' })
          const payload = await res.json().catch(() => null)
          if (!res.ok) throw new Error(payload?.error || `HTTP ${res.status}`)
          setHubStatus(payload)
          setHubError('')
        } catch (err) {
          setHubError(err?.message ?? String(err))
        }
      }, [])
      useEffect(() => {
        if (tab === 'mcp') void loadHubStatus()
      }, [tab, loadHubStatus])
      const hubPost = useCallback(async (path, body, busyKey = '__global__') => {
        setHubBusyKey(busyKey)
        setHubError('')
        try {
          const res = await window.fetch(path, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(body),
          })
          const payload = await res.json().catch(() => null)
          if (payload?.status) setHubStatus(payload.status)
          if (!res.ok) throw new Error(payload?.error || `HTTP ${res.status}`)
          await loadHubStatus()
          return payload
        } catch (err) {
          setHubError(err?.message ?? String(err))
        } finally {
          setHubBusyKey('')
        }
      }, [loadHubStatus])
      // Same-name variants start collapsed; the key is the MCP server id.
      const [mcpOpen, setMcpOpen] = useState({})
      const [mcpOrder, setMcpOrder] = useState([])
      const [mcpTools, setMcpTools] = useState({})
      const [mcpToolsOpen, setMcpToolsOpen] = useState({})
      const [mcpToolEpoch, setMcpToolEpoch] = useState(0)
      // Mutable run/signature bookkeeping; a state cell survives every render
      // without asking React to re-render for bookkeeping changes.
      const [mcpToolMemo] = useState(() => ({ run: 0, signature: '', epoch: 0 }))
      const nativeId = providers?.nativeProviderId ?? CODEX_PROVIDER

      useEffect(() => {
        if (dirty || !Array.isArray(accepted)) return
        setDraft(accepted.map((agent) => ({ ...blankAgent(), ...agent })))
        setCodex(codexDraftOf(snapshot.value))
        setModelDraft(snapshot.value?.modelOverrides ?? {})
        setModelDisabled(snapshot.value?.modelDisabled ?? {})
        setModelOrder(snapshot.value?.modelOrder ?? {})
        setMcpOrder(Array.isArray(snapshot.value?.mcpOrder) ? snapshot.value.mcpOrder : [])
        const rawParallel = Number(snapshot.value?.graphMaxParallel)
        setGraphMaxParallel(Number.isFinite(rawParallel) ? Math.max(1, Math.min(8, Math.round(rawParallel))) : 3)
        setGraphParallelEdited(false)
        setPrefs(prefsOf(snapshot.value))
        setPrefsEdited(false)
        setEffortsTextDraft({})
        setAgentTextDraft({})
        setDraftRevision(snapshot.revision)
      }, [accepted, dirty, snapshot.revision])

      useEffect(() => {
        let cancelled = false
        const load = async () => {
          try {
            const response = await window.fetch('/api/demiurge/providers', { cache: 'no-store', credentials: 'same-origin' })
            if (!response.ok) return
            const payload = await response.json()
            if (!cancelled && payload) {
              setProviders(payload)
              if (Array.isArray(payload.agentTemplates)) setAgentTemplates(payload.agentTemplates)
              // Last stored check per command line; results from this session
              // win if a request is already in flight or newer.
              if (payload.agentChecks && typeof payload.agentChecks === 'object' && !Array.isArray(payload.agentChecks)) {
                setAgentChecks((current) => ({ ...payload.agentChecks, ...current }))
              }
            }
          } catch {
            // The pane still edits config when the status read fails.
          }
        }
        void load()
        return () => { cancelled = true }
      }, [])

      const loadMcp = async () => {
        setMcpStatus('loading')
        try {
          const response = await window.fetch('/api/demiurge/mcp', { cache: 'no-store', credentials: 'same-origin' })
          if (!response.ok) throw new Error(String(response.status))
          const payload = await response.json()
          setMcp({
            targets: Array.isArray(payload?.targets) ? payload.targets : [],
            servers: Array.isArray(payload?.servers) ? payload.servers : [],
            inject: {
              targets: payload?.inject?.targets ?? {},
              selected: payload?.inject?.selected ?? {},
            },
          })
          setMcpStatus('ready')
        } catch {
          setMcpStatus('error')
        }
      }
      useEffect(() => {
        if (tab === 'mcp' && mcpMode === 'write') void loadMcp()
      }, [tab, mcpMode])
      const refreshMcp = () => {
        setMcpToolEpoch((value) => value + 1)
        void loadMcp()
      }
      // Tool discovery runs only while the MCP tab is open (never when merely
      // visiting the providers tab), once per distinct group/key signature,
      // with a few workers so heavy stdio servers do not all start at once.
      const detectMcpTools = async (groups, token, refresh) => {
        setMcpTools((current) => {
          const next = { ...current }
          for (const group of groups) {
            next[group.id] = group.keys.length === 0
              ? { status: 'disabled', tools: [], count: 0 }
              : { status: 'loading', tools: [], count: 0 }
          }
          return next
        })
        const pending = groups.filter((group) => group.keys.length > 0)
        let cursor = 0
        const worker = async () => {
          while (true) {
            const group = pending[cursor++]
            if (!group) return
            let entry
            try {
              const response = await window.fetch('/api/demiurge/mcp/tools', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ keys: group.keys, refresh }),
              })
              const payload = await response.json().catch(() => ({}))
              if (response.ok && payload?.ok === true && Array.isArray(payload.tools)) {
                const tools = [...new Set(payload.tools.filter((name) => typeof name === 'string' && name.length > 0))]
                entry = {
                  status: 'ready',
                  tools,
                  count: tools.length,
                  source: typeof payload.source === 'string' ? payload.source : null,
                  at: typeof payload.at === 'string' ? payload.at : null,
                  cached: payload.cached === true,
                }
              } else {
                const error = typeof payload?.error === 'string' && payload.error.length > 0
                  ? payload.error
                  : response.ok ? 'invalid tool response' : `request failed (${response.status})`
                entry = { status: 'error', tools: [], count: 0, error }
              }
            } catch {
              entry = { status: 'error', tools: [], count: 0, error: 'request failed' }
            }
            if (mcpToolMemo.run !== token) return
            setMcpTools((current) => ({ ...current, [group.id]: entry }))
          }
        }
        await Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker))
      }
      useEffect(() => {
        if (tab !== 'mcp' || mcpMode !== 'write' || mcpStatus !== 'ready' || !Array.isArray(mcp?.servers) || mcp.servers.length === 0) return undefined
        const probeGroups = mcpProbeGroupsOf(mcp.servers)
        const signature = JSON.stringify(probeGroups.map((group) => [group.id, group.keys]))
        const forced = mcpToolEpoch !== mcpToolMemo.epoch
        if (!forced && signature === mcpToolMemo.signature) return undefined
        mcpToolMemo.epoch = mcpToolEpoch
        mcpToolMemo.signature = signature
        const token = ++mcpToolMemo.run
        void detectMcpTools(probeGroups, token, forced)
        return () => {
          // Leaving the tab (or a config reload) cancels in-flight UI updates
          // and clears the signature so returning retries rather than leaving
          // entries stuck on "Detecting tools…".
          if (mcpToolMemo.run === token) {
            mcpToolMemo.run += 1
            mcpToolMemo.signature = ''
          }
        }
      }, [tab, mcpStatus, mcp, mcpToolEpoch])

      const postMcp = async (server, target, enabled) => {
        const response = await window.fetch('/api/demiurge/mcp/sync', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ target, id: server.id, hash: server.hash, enabled, overwrite: mcpOverwrite }),
        })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok || payload?.error) throw new Error(payload?.error || t('mcp.syncError'))
        // The target changed under the page, or its format refuses the write: say so
        // instead of leaving a cell the page believes it wrote.
        if (payload?.conflict) throw new Error(t('mcp.conflict'))
      }
      // `notice` survives the run: a batch that had to skip a conflict says so
      // even when the rows it could write went through.
      const runMcpChanges = async (changes, notice = '') => {
        if (mcpPending !== null) return
        if (changes.length === 0) {
          setMcpError(notice)
          return
        }
        setMcpPending(changes.length === 1 ? `${changes[0].server.key}:${changes[0].target}` : 'batch')
        setMcpError('')
        let failure = ''
        try {
          for (const change of changes) await postMcp(change.server, change.target, change.enabled)
        } catch (error) {
          failure = String(error?.message ?? error)
        } finally {
          setMcpPending(null)
          await loadMcp()
          setMcpError(failure || notice)
        }
      }

      // The pane shows one route, so only that route is described. `cached` reads
      // the last fetched list instead of starting the agent again, which is what
      // the page opens with; the button asks for a live read of this route only.
      const loadModels = async (provider, cached) => {
        setModelState((current) => ({
          ...current,
          [provider]: { ...(current[provider] ?? {}), status: 'loading' },
        }))
        const query = `?provider=${encodeURIComponent(provider)}${cached ? '&cached=1' : ''}`
        try {
          const response = await window.fetch(`/api/demiurge/models${query}`, {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) throw new Error(String(response.status))
          const payload = await response.json()
          const route = (Array.isArray(payload?.providers) ? payload.providers : [])[0] ?? null
          setModelState((current) => ({
            ...current,
            [provider]: {
              status: 'ready',
              route,
              at: payload?.at ?? null,
              cached: payload?.cached === true,
            },
          }))
        } catch {
          setModelState((current) => ({
            ...current,
            [provider]: { ...(current[provider] ?? {}), status: 'error' },
          }))
        }
      }
      // Opening a route reads its last fetched list once; a restart therefore
      // still shows the models without starting every agent.
      useEffect(() => {
        if (!selected || modelRequested[selected]) return
        setModelRequested((current) => ({ ...current, [selected]: true }))
        void loadModels(selected, true)
      }, [selected, modelRequested])

      if (snapshot.status !== 'ready') {
        return h('p', { role: 'status', className: 'dshdm-hint' },
          t(snapshot.status === 'unavailable' ? 'settings.unavailable' : 'settings.loading'))
      }

      const mark = (patch) => { setStatus(''); setDirty(true); patch() }
      const updateAgent = (index, patch) => mark(() => {
        setDraft((rows) => rows.map((row, position) => position === index ? { ...row, ...patch } : row))
      })
      const updateCodex = (patch) => mark(() => setCodex((row) => ({ ...row, ...patch })))
      // Deleting a route from its card: the row leaves the staged list and the
      // pane falls back to the native route. Nothing is written until 保存.
      const removeAgent = (index) => {
        mark(() => setDraft((current) => current.filter((_row, position) => position !== index)))
        setSelected(nativeId)
      }
      // The Codex route is an external CLI this plugin starts, so it is deleted
      // the same way: the card leaves the strip and 保存 writes
      // `codexEnabled: false`, which unregisters the route. Nothing is written
      // before 保存, and the strip offers the route back afterwards.
      const removeCodex = () => mark(() => setCodex((row) => ({ ...row, enabled: false })))
      const restoreCodex = () => {
        mark(() => setCodex((row) => ({ ...row, enabled: true })))
        setSelected(nativeId)
      }

      // Agent templates only stage a starting point; every field stays editable.
      const uniqueAgentId = (base, rows) => {
        let id = base
        let suffix = 2
        while (rows.some((row) => row.id === id)) id = `${base}-${suffix++}`
        return id
      }
      const stripAccountArgs = (args, option) => {
        if (!Array.isArray(args) || typeof option !== 'string' || option.length === 0) return Array.isArray(args) ? args : []
        const result = []
        for (let index = 0; index < args.length; index++) {
          const arg = args[index]
          if (arg === option) { index += 1; continue }
          if (typeof arg === 'string' && arg.startsWith(`${option}=`)) continue
          result.push(arg)
        }
        return result
      }
      const sameArgList = (left, right) => Array.isArray(left) && Array.isArray(right)
        && left.length === right.length && left.every((value, index) => value === right[index])
      // Mirrors templateForAgent in lib/acp/templates.mjs: an old agent can add
      // its template's account option and still get the right hints and login.
      const agentMatchesTemplate = (agent, template) => {
        if (!agent || !template || template.kind !== 'acp') return false
        if (typeof agent.template === 'string' && agent.template.length > 0
          && agentTemplates.some((entry) => entry.id === agent.template)) {
          return agent.template === template.id
        }
        const command = typeof agent.command === 'string' ? agent.command : ''
        const base = command.split(/[\\/]/).pop() ?? ''
        const stem = base.replace(/\.(?:exe|cmd|bat|com)$/i, '')
        if (!(template.command === command || template.command === base || template.command === stem)) return false
        const args = Array.isArray(agent.args) ? agent.args : []
        if (sameArgList(template.args ?? [], args)) return true
        return Boolean(template.account?.option) && sameArgList(template.args ?? [], stripAccountArgs(args, template.account.option))
      }
      // One provider is one account. The first template instance uses the CLI
      // default account; every later instance gets its own isolated profile or
      // config folder, so sign-in and detection stay separate.
      const nextAccountName = (template, rows) => {
        const names = new Set(rows.filter((agent) => agentMatchesTemplate(agent, template)).map((agent) => agent.name))
        let number = 2
        while (names.has(`${template.name} ${number}`)) number += 1
        return `${template.name} ${number}`
      }
      const addAgentFromTemplate = (templateId) => {
        if (!templateId) return
        if (templateId === '__custom__') {
          const id = uniqueAgentId('custom-agent', draft)
          const next = { ...blankAgent(), id }
          mark(() => setDraft((rows) => [...rows, next]))
          setSelected(id)
          return
        }
        const template = agentTemplates.find((entry) => entry.id === templateId)
        if (!template) return
        if (template.kind === 'native') {
          if (codex.enabled) setSelected(nativeId)
          else restoreCodex()
          return
        }
        const existing = draft.some((agent) => agentMatchesTemplate(agent, template))
        const isolated = Boolean(template.account) && (existing || template.account.alwaysIsolated === true)
        const id = uniqueAgentId(template.id, draft)
        let args = [...(template.args ?? [])]
        const env = {}
        if (isolated && template.account.kind === 'profile') {
          args = [...args, template.account.option, id]
        } else if (isolated && template.account.kind === 'config-dir') {
          const root = typeof providers?.agentAccountsDir === 'string' ? providers.agentAccountsDir.replace(/[\\/]+$/, '') : ''
          if (root.length > 0) {
            const separator = root.includes('\\') && !root.includes('/') ? '\\' : '/'
            args = [template.account.option, `${root}${separator}${id}`, ...args]
          }
        } else if (isolated && template.account.kind === 'isolated-home') {
          const root = typeof providers?.agentAccountsDir === 'string' ? providers.agentAccountsDir.replace(/[\\/]+$/, '') : ''
          if (root.length > 0) {
            const separator = root.includes('\\') && !root.includes('/') ? '\\' : '/'
            const home = `${root}${separator}${id}`
            for (const key of template.account.homeEnvKeys ?? []) env[key] = home
            Object.assign(env, template.account.extraEnv ?? {})
          }
        }
        const next = {
          ...blankAgent(),
          id,
          name: existing ? nextAccountName(template, draft) : template.name,
          command: template.command ?? '',
          args,
          env,
          template: template.id,
        }
        mark(() => setDraft((rows) => [...rows, next]))
        setSelected(id)
      }

      // Readiness state is keyed by the command line it was measured for: an
      // edit to command/args/env goes back to "not checked" instead of showing a
      // stale result for a different executable.
      // Must match `agentSignatureOf` in lib/acp/agent-check.mjs: stored check
      // results are filed under this exact string.
      const agentSignature = (agent) => JSON.stringify({
        template: typeof agent?.template === 'string' && agent.template.length > 0 ? agent.template : null,
        command: typeof agent?.command === 'string' ? agent.command.trim() : '',
        args: Array.isArray(agent?.args) ? agent.args.map((value) => String(value)) : [],
        env: Object.entries(agent?.env ?? {})
          .filter(([key, value]) => typeof key === 'string' && typeof value === 'string')
          .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0),
      })
      const templateOf = (agent) => {
        if (typeof agent?.template === 'string' && agent.template.length > 0) {
          const exact = agentTemplates.find((entry) => entry.id === agent.template)
          if (exact) return exact
        }
        return agentTemplates.find((entry) => agentMatchesTemplate(agent, entry)) ?? null
      }
      // Parses the same account options as lib/acp/agent-check.mjs accountSelectionOf.
      const accountSelectionOf = (agent, template) => {
        const spec = template?.account
        if (spec?.kind === 'isolated-home') {
          const env = agent?.env && typeof agent.env === 'object' ? agent.env : {}
          const key = (spec.homeEnvKeys ?? []).find((entry) => typeof env[entry] === 'string' && env[entry].trim().length > 0)
          return key ? { kind: spec.kind, envKey: key, value: env[key].trim() } : null
        }
        const option = spec?.option
        if (typeof option !== 'string' || option.length === 0) return null
        const args = Array.isArray(agent?.args) ? agent.args.map((value) => String(value)) : []
        for (let index = 0; index < args.length; index++) {
          const arg = args[index]
          if (arg === option) {
            const value = args[index + 1]
            if (typeof value === 'string' && value.trim().length > 0 && !value.trim().startsWith('-')) {
              return { kind: template.account.kind, option, value: value.trim() }
            }
            return null
          }
          if (arg.startsWith(`${option}=`)) {
            const value = arg.slice(option.length + 1).trim()
            if (value.length > 0 && !value.startsWith('-')) return { kind: template.account.kind, option, value }
          }
        }
        return null
      }
      const quoteAccountArg = (value) => {
        const text = String(value).replace(/"/g, '')
        return /\s/.test(text) ? `"${text}"` : text
      }
      // Display only: the Host builds the authoritative login command.
      const effectiveLoginCommand = (agent, template) => {
        const base = typeof template?.loginCommand === 'string' ? template.loginCommand : ''
        if (base.length === 0) return ''
        const selection = accountSelectionOf(agent, template)
        if (!selection) return base
        if (template.account.kind === 'isolated-home') return base
        const quoted = quoteAccountArg(selection.value)
        if (template.account.kind === 'profile') return `${base} ${selection.option} ${quoted}`
        if (template.account.kind === 'config-dir') {
          const match = /^(\S+)([\s\S]*)$/.exec(base)
          if (match) return `${match[1]} ${selection.option} ${quoted}${match[2] ?? ''}`
        }
        return base
      }
      const checkOf = (agent) => agentChecks[agentSignature(agent)]
      const AGENT_STATUS_I18N = {
        untested: 'untested',
        'not-installed': 'notInstalled',
        'needs-login': 'needsLogin',
        failed: 'failed',
        ready: 'ready',
        disabled: 'disabled',
      }
      const agentStatusKey = (agent, check = checkOf(agent)) => {
        if (agent?.enabled === false) return 'disabled'
        if (!check) return 'untested'
        if (check.program && check.program.found === false) return 'not-installed'
        if (check.login?.state === 'no') return 'needs-login'
        if (check.test) {
          if (check.test.loginRequired) return 'needs-login'
          return check.test.state === 'passed' ? 'ready' : 'failed'
        }
        if (check.probe) {
          if (!check.probe.ok && check.login?.state === 'no') return 'needs-login'
          return check.probe.ok ? 'ready' : 'failed'
        }
        return check.login?.state === 'yes' ? 'ready' : 'untested'
      }
      const agentStatusLabel = (key) => t(`providers.status.${AGENT_STATUS_I18N[key] ?? 'untested'}`)
      const agentStatusTone = (key) => key === 'ready' ? 'ok' : key === 'needs-login' || key === 'failed' || key === 'not-installed' ? 'warn' : undefined
      const checkPayloadOf = (agent) => ({
        id: agent.id,
        name: agent.name,
        command: agent.command,
        args: Array.isArray(agent.args) ? agent.args : [],
        env: agent.env && typeof agent.env === 'object' ? agent.env : {},
        template: agent.template ?? null,
      })
      const updateText = update => [t(`providers.update.${update.status}`),
        update.current, update.status === 'available' ? `→ ${update.latest}` : ''].filter(Boolean).join(' ')
      const runAgentCheck = async (agent, action) => {
        const signature = agentSignature(agent)
        if (agentBusy[signature]) return
        setAgentBusy((current) => ({ ...current, [signature]: action }))
        setAgentNotices((current) => ({ ...current, [signature]: '' }))
        try {
          const response = await window.fetch('/api/demiurge/agent-detect', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agent: checkPayloadOf(agent), action }),
          })
          const payload = await response.json().catch(() => ({}))
          if (action === 'update') {
            const update = response.ok && payload.update ? payload.update : { status: 'error' }
            setUpdates(current => ({ ...current, [signature]: update }))
            return
          }
          if (!response.ok || !payload?.check) throw new Error(payload?.error || `HTTP ${response.status}`)
          if (action === 'test' && !payload.check.test && payload.check.program?.found) {
            setAgentNotices(current => ({ ...current, [signature]: t('providers.testSkipped') }))
          }
          const storedSignature = typeof payload.signature === 'string' ? payload.signature : signature
          setAgentChecks((current) => {
            const next = { ...current, [storedSignature]: payload.check }
            if (signature !== storedSignature) next[signature] = payload.check
            return next
          })
        } catch (error) {
          if (action === 'update') setUpdates(current => ({ ...current, [signature]: { status: 'error' } }))
          setAgentNotices((current) => ({
            ...current,
            [signature]: t('providers.checkError', { error: String(error?.message ?? error) }),
          }))
        } finally {
          setAgentBusy((current) => {
            const next = { ...current }
            delete next[signature]
            return next
          })
        }
      }
      const canAutoUpdate = (template) => Boolean(template?.updateCommand || /^npm install -g @[\w-]+\/[\w-]+$/.test(String(template?.installCommand ?? '').trim()))
      const runAgentUpdate = async (agent, template) => {
        const signature = agentSignature(agent)
        if (agentBusy[signature]) return
        if (!canAutoUpdate(template)) {
          if (template?.installUrl) {
            window.open(template.installUrl, '_blank', 'noopener,noreferrer')
          } else {
            setAgentNotices((current) => ({ ...current, [signature]: t('providers.updateUnavailable') }))
          }
          return
        }
        setAgentBusy((current) => ({ ...current, [signature]: 'update-now' }))
        setAgentNotices((current) => ({ ...current, [signature]: '' }))
        try {
          const response = await window.fetch('/api/demiurge/agent-update', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agent: checkPayloadOf(agent) }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok === false) {
            if (payload?.command) throw new Error(t('providers.updateFailed', { command: payload.command }))
            throw new Error(payload?.error ? String(payload.error) : `HTTP ${response.status}`)
          }
          setAgentNotices((current) => ({
            ...current,
            [signature]: t('providers.updateOpened', { command: payload.command ?? template.updateCommand ?? template.installCommand }),
          }))
        } catch (error) {
          setAgentNotices((current) => ({
            ...current,
            [signature]: t('providers.updateErrorMessage', { error: String(error?.message ?? error) }),
          }))
        } finally {
          setAgentBusy((current) => {
            const next = { ...current }
            delete next[signature]
            return next
          })
        }
      }
      const runAgentInstall = async (agent, template) => {
        const signature = agentSignature(agent)
        if (agentBusy[signature]) return
        if (!template?.installCommand) {
          if (template?.installUrl) {
            window.open(template.installUrl, '_blank', 'noopener,noreferrer')
          } else {
            setAgentNotices((current) => ({ ...current, [signature]: t('providers.installUnavailable') }))
          }
          return
        }
        setAgentBusy((current) => ({ ...current, [signature]: 'install' }))
        setAgentNotices((current) => ({ ...current, [signature]: '' }))
        try {
          const response = await window.fetch('/api/demiurge/agent-install', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agent: checkPayloadOf(agent) }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok === false) {
            if (payload?.command) throw new Error(t('providers.installFailed', { command: payload.command }))
            throw new Error(payload?.error ? String(payload.error) : `HTTP ${response.status}`)
          }
          setAgentNotices((current) => ({
            ...current,
            [signature]: t('providers.installOpened', { command: payload.command ?? template.installCommand }),
          }))
        } catch (error) {
          setAgentNotices((current) => ({
            ...current,
            [signature]: t('providers.installErrorMessage', { error: String(error?.message ?? error) }),
          }))
        } finally {
          setAgentBusy((current) => {
            const next = { ...current }
            delete next[signature]
            return next
          })
        }
      }
      const runAll = async (action) => {
        if (batch || Object.keys(agentBusy).length) return
        setBatch(action)
        try {
          for (const agent of targets) await runAgentCheck(agent, action)
        } finally {
          setBatch('')
        }
      }
      const runAgentLogin = async (agent) => {
        const signature = agentSignature(agent)
        if (agentBusy[signature]) return
        setAgentBusy((current) => ({ ...current, [signature]: 'login' }))
        setAgentNotices((current) => ({ ...current, [signature]: '' }))
        try {
          const response = await window.fetch('/api/demiurge/agent-login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ agent: checkPayloadOf(agent) }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.ok === false) {
            if (payload?.command) throw new Error(t('providers.loginFailed', { command: payload.command }))
            throw new Error(payload?.error ? String(payload.error) : `HTTP ${response.status}`)
          }
          setAgentNotices((current) => ({
            ...current,
            [signature]: t('providers.loginOpened', { command: payload.command ?? '' }),
          }))
        } catch (error) {
          setAgentNotices((current) => ({
            ...current,
            [signature]: String(error?.message ?? error),
          }))
        } finally {
          setAgentBusy((current) => {
            const next = { ...current }
            delete next[signature]
            return next
          })
        }
      }

      // The per-model editor: numbers the agent reports are only defaults, and a
      // field left empty keeps following the agent.
      const overrideOf = (provider, model) => modelDraft?.[provider]?.[model] ?? {}
      const setOverride = (provider, model, field, value) => mark(() => {
        setModelDraft((current) => {
          const route = { ...(current?.[provider] ?? {}) }
          const row = { ...(route[model] ?? {}) }
          const empty = value === '' || value === null || value === undefined
            || (Array.isArray(value) && value.length === 0)
          if (empty) delete row[field]
          else row[field] = value
          if (Object.keys(row).length === 0) delete route[model]
          else route[model] = row
          const next = { ...(current ?? {}) }
          if (Object.keys(route).length === 0) delete next[provider]
          else next[provider] = route
          return next
        })
      })
      // The 3rd parameter is the override key, not the field() helper: naming it
      // `field` would shadow that helper and make this a TypeError at render.
      const sourceHint = (source) => source === 'agent'
        ? t('models.srcAgent')
        : source === 'override' ? t('models.srcOverride') : t('models.srcPlugin')
      const numberField = (provider, modelId, key, label, official, hint) => field(label, h('input', {
        value: overrideOf(provider, modelId)[key] ?? '',
        placeholder: official === null || official === undefined
          ? t('models.officialNone')
          : hint ? `${official} · ${hint}` : String(official),
        inputMode: 'numeric',
        disabled: saving,
        className: 'dshdm-input',
        onChange: (event) => {
          const raw = event.target.value.trim()
          const parsed = raw === '' ? undefined : Number(raw)
          setOverride(provider, modelId, key, Number.isFinite(parsed) ? parsed : undefined)
        },
      }))
      const isModelActive = (provider, id) => !(modelDisabled?.[provider] ?? []).includes(id)
      const setModelActive = (provider, id, active) => mark(() => {
        setModelDisabled((current) => {
          const names = new Set(current?.[provider] ?? [])
          if (active) names.delete(id)
          else names.add(id)
          const next = { ...(current ?? {}) }
          if (names.size === 0) delete next[provider]
          else next[provider] = [...names]
          return next
        })
      })
      // One button for the whole route: all on when any is off, all off when
      // everything is already on.
      const setAllModelsActive = (provider, models, active) => mark(() => {
        setModelDisabled((current) => {
          const next = { ...(current ?? {}) }
          if (active) delete next[provider]
          else next[provider] = models.map((row) => row.id)
          return next
        })
      })
      // The settings order wins; models without a rank stay in catalog order at
      // the end, so a newly advertised model still shows up.
      const sortedModels = (provider, models) => {
        const order = modelOrder?.[provider]
        if (!Array.isArray(order) || order.length === 0) return models
        const rank = new Map(order.map((id, index) => [id, index]))
        return [...models].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length))
      }
      const moveModel = (provider, models, index, delta) => {
        const target = index + delta
        if (target < 0 || target >= models.length) return
        const ids = models.map((row) => row.id)
        const moved = ids[index]
        ids[index] = ids[target]
        ids[target] = moved
        mark(() => setModelOrder((current) => ({ ...(current ?? {}), [provider]: ids })))
      }
      const modelOpenKey = (provider, id) => `${provider}\u0000${id}`
      const modelRow = (provider, row, editable, index, models) => {
        const override = overrideOf(provider, row.id)
        const can = (name) => (editable ?? []).includes(name)
        const active = isModelActive(provider, row.id)
        const open = openModels[modelOpenKey(provider, row.id)] === true
        const fields = []
        if (can('contextWindow')) {
          fields.push(numberField(provider, row.id, 'contextWindow', t('models.context'), row.official?.contextWindow, sourceHint(row.contextSource)))
        }
        if (can('image')) {
          fields.push(field(t('models.image'), h('select', {
            value: override.image === true ? 'yes' : override.image === false ? 'no' : 'official',
            disabled: saving,
            className: 'dshdm-input',
            onChange: (event) => setOverride(provider, row.id, 'image',
              event.target.value === 'official' ? undefined : event.target.value === 'yes'),
          },
          h('option', { value: 'official' }, t('models.official')),
          h('option', { value: 'yes' }, t('models.yes')),
          h('option', { value: 'no' }, t('models.no')))))
        }
        if (can('reasoningEfforts')) {
          const effortKey = `${provider}\u0000${row.id}`
          const effortValue = Object.prototype.hasOwnProperty.call(effortsTextDraft, effortKey)
            ? effortsTextDraft[effortKey]
            : (override.reasoningEfforts ?? []).join(',')
          fields.push(field(t('models.efforts'), h('input', {
            value: effortValue,
            placeholder: (row.official?.reasoningEfforts ?? []).join(',') || t('models.officialNone'),
            disabled: saving,
            className: 'dshdm-input',
            onChange: (event) => {
              const raw = event.target.value
              setEffortsTextDraft((prev) => ({ ...prev, [effortKey]: raw }))
              setOverride(provider, row.id, 'reasoningEfforts',
                raw.split(',').map((id) => id.trim()).filter((id) => id.length > 0))
            },
            onBlur: () => {
              setEffortsTextDraft((prev) => {
                if (!Object.prototype.hasOwnProperty.call(prev, effortKey)) return prev
                const next = { ...prev }
                delete next[effortKey]
                return next
              })
            },
          })))
        }
        // One line per model: a caret that opens the parameters, the name, and
        // the switch that decides whether the picker offers the model at all.
        return h('div', {
          key: `${provider}/${row.id}`,
          'data-model-row': `${provider}/${row.id}`,
          'data-model-active': active ? 'true' : 'false',
          className: 'dshdm-modelRow',
        },
          h('div', { className: 'dshdm-modelHead' },
            h('button', {
              type: 'button',
              className: 'dshdm-modelToggle',
              'data-model-toggle': `${provider}/${row.id}`,
              'aria-expanded': open ? 'true' : 'false',
              'aria-label': t(open ? 'models.collapse' : 'models.expand'),
              disabled: saving,
              onClick: () => setOpenModels((current) => ({
                ...current,
                [modelOpenKey(provider, row.id)]: !open,
              })),
            }, '\u25b8'),
            h('code', { className: 'dshdm-modelName' }, row.name || row.id),
            h('span', { className: 'dshdm-hint' }, row.id),
            h('span', { className: 'dshdm-modelMoves', style: { marginLeft: 'auto', display: 'inline-flex', gap: '2px' } },
              h('button', {
                type: 'button',
                className: 'dshdm-modelMove',
                'data-model-up': `${provider}/${row.id}`,
                'aria-label': t('models.moveUp'),
                title: t('models.moveUp'),
                disabled: saving || index <= 0,
                onClick: () => moveModel(provider, models, index, -1),
              }, '\u2191'),
              h('button', {
                type: 'button',
                className: 'dshdm-modelMove',
                'data-model-down': `${provider}/${row.id}`,
                'aria-label': t('models.moveDown'),
                title: t('models.moveDown'),
                disabled: saving || index >= models.length - 1,
                onClick: () => moveModel(provider, models, index, 1),
              }, '\u2193')),
            h('span', { className: 'dshdm-hint' },
              (row.applied ?? []).length > 0 ? t('models.overridden') : t('models.official')),
            h('span', { className: 'dshdm-hint' }, active ? t('models.active') : t('models.inactive')),
            h('label', { className: 'dshdm-switch', title: t('models.activeHint') },
              h('input', {
                type: 'checkbox',
                role: 'switch',
                'data-model-active-toggle': `${provider}/${row.id}`,
                'aria-label': `${row.name || row.id} · ${t('models.active')}`,
                checked: active,
                disabled: saving,
                onChange: (event) => setModelActive(provider, row.id, event.target.checked),
              }),
              h('span', { className: 'dshdm-switchTrack' }),
              h('span', { className: 'dshdm-switchThumb' }))),
          !open ? null
            : fields.length === 0
              // A route whose wire has no per-model field: the catalog is read-only.
              ? h('p', { 'data-model-readonly': provider, className: 'dshdm-hint' },
                `${t('models.readOnly')} ${row.official?.contextWindow ?? '—'} · ${t('models.image')}: ${row.official?.image ? t('models.yes') : t('models.no')} · ${t('models.efforts')}: ${(row.official?.reasoningEfforts ?? []).join(',') || '—'}`)
              : h('div', { className: 'dshdm-grid', 'data-model-body': `${provider}/${row.id}` }, ...fields))
      }
      const formatTime = (value) => {
        const date = new Date(value)
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
      }
      const modelsPane = (provider) => {
        const entry = modelState[provider] ?? {}
        const route = entry.route ?? null
        const ordered = route ? sortedModels(provider, route.models ?? []) : []
        const allActive = ordered.length > 0 && ordered.every((row) => isModelActive(provider, row.id))
        const statusText = entry.status === 'error' ? t('models.error')
          : route?.error ?? (route ? (entry.cached ? t('models.cached') : t('models.hint')) : t('models.never'))
        const fetchedAt = entry.at ? formatTime(entry.at) : ''
        return h('section', { className: 'dshdm-card', 'data-section': 'models' },
          h('div', { className: 'dshdm-cardHead' },
            h('span', { className: 'dshdm-groupTitle' }, t('models.title')),
            h('span', { className: 'dshdm-hint', style: { flex: 1 } }, statusText),
            fetchedAt
              ? h('span', { className: 'dshdm-hint', 'data-model-fetched': provider },
                t('models.lastFetched', { time: fetchedAt }))
              : null,
            ordered.length > 0
              ? button(allActive ? t('models.disableAll') : t('models.enableAll'), 'secondary', {
                'data-size': 'small',
                'data-model-toggle-all': provider,
                title: t('models.enableAllHint'),
                disabled: saving,
                onClick: () => setAllModelsActive(provider, ordered, !allActive),
              })
              : null,
            button(entry.status === 'loading' ? t('models.loading') : t('models.fetch'), 'secondary', {
              'data-size': 'small',
              'data-model-fetch': provider,
              disabled: saving || entry.status === 'loading',
              onClick: () => { void loadModels(provider, false) },
            })),
          // A single advertised model is the agent's own fallback, not the whole
          // catalog; say why rather than leaving one row unexplained.
          route?.source === 'current' && route?.models?.length === 1
            ? h('p', { 'data-model-single': provider, className: 'dshdm-hint' }, t('models.single'))
            : null,
          ordered.length
            ? h('div', { className: 'dshdm-modelList' },
              ordered.map((row, index) => modelRow(provider, row, route.editable, index, ordered)))
            : null)
      }
      const cleanModelOverrides = (draft) => {
        const cleaned = {}
        for (const [provider, route] of Object.entries(draft ?? {})) {
          const models = {}
          for (const [modelId, fields] of Object.entries(route ?? {})) {
            const kept = {}
            for (const [key, value] of Object.entries(fields ?? {})) {
              if (value === undefined || value === null || value === '') continue
              if (Array.isArray(value) && value.length === 0) continue
              kept[key] = value
            }
            if (Object.keys(kept).length > 0) models[modelId] = kept
          }
          if (Object.keys(models).length > 0) cleaned[provider] = models
        }
        return cleaned
      }
      const cleanModelDisabled = (draft) => {
        const cleaned = {}
        for (const [provider, ids] of Object.entries(draft ?? {})) {
          const names = (Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && id.length > 0)
          if (names.length > 0) cleaned[provider] = names
        }
        return cleaned
      }
      const cleanModelOrder = (draft) => {
        const cleaned = {}
        for (const [provider, ids] of Object.entries(draft ?? {})) {
          const names = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && id.length > 0))]
          if (names.length > 0) cleaned[provider] = names
        }
        return cleaned
      }
      const cleanMcpOrder = (ids) => (
        Array.isArray(ids) ? [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))] : []
      )
      const save = () => {
        if (saving) return
        setSaving(true)
        setStatus('')
        const ops = [
          { op: 'set', path: ['agents'], value: draft },
          { op: 'set', path: ['codexEnabled'], value: codex.enabled },
          { op: 'set', path: ['displayName'], value: codex.displayName.trim() || 'Codex' },
          { op: 'set', path: ['codexBin'], value: codex.bin.trim() === '' ? null : codex.bin.trim() },
          { op: 'set', path: ['codexHome'], value: codex.home.trim() === '' ? null : codex.home.trim() },
          { op: 'set', path: ['codexArgs'], value: parseLines(codex.args) },
          { op: 'set', path: ['codexEnv'], value: parseEnv(codex.env) },
          { op: 'set', path: ['accountAccess'], value: codex.accountAccess },
          { op: 'set', path: ['modelOverrides'], value: cleanModelOverrides(modelDraft) },
          { op: 'set', path: ['modelDisabled'], value: cleanModelDisabled(modelDisabled) },
          { op: 'set', path: ['modelOrder'], value: cleanModelOrder(modelOrder) },
          { op: 'set', path: ['mcpOrder'], value: cleanMcpOrder(mcpOrder) },
          ...(graphParallelEdited || snapshot.value?.graphMaxParallel !== undefined
            ? [{ op: 'set', path: ['graphMaxParallel'], value: Math.max(1, Math.min(8, Math.round(Number(graphMaxParallel) || 3))) }]
            : []),
          ...(prefsEdited ? [
            { op: 'set', path: ['autoGeneratePlaybook'], value: prefs.autoGeneratePlaybook },
            { op: 'set', path: ['playbookStorageMode'], value: prefs.playbookStorageMode },
            { op: 'set', path: ['playbookRelativeDir'], value: prefs.playbookRelativeDir.trim() || '.demiurge/orchestration' },
            { op: 'set', path: ['playbookBaseDir'], value: prefs.playbookBaseDir.trim() || null },
            { op: 'set', path: ['obsidianVaultPath'], value: prefs.obsidianVaultPath.trim() || null },
            { op: 'set', path: ['obsidianSubdir'], value: prefs.obsidianSubdir.trim() || 'Demiurge' },
            { op: 'set', path: ['obsidianCompatFormat'], value: prefs.obsidianCompatFormat },
            { op: 'set', path: ['defaultAutomationMode'], value: prefs.defaultAutomationMode },
            { op: 'set', path: ['defaultReviewPolicy'], value: prefs.defaultReviewPolicy },
            { op: 'set', path: ['autoReviewScaleThreshold'], value: prefs.autoReviewScaleThreshold },
            { op: 'set', path: ['defaultRoutingPolicy'], value: (() => {
              const pack = (s) => ({
                provider: s?.provider || 'dsh',
                model: (s?.model || '').trim() || null,
                reasoningEffort: (s?.reasoningEffort || '').trim() || null,
              })
              const rp = prefs.defaultRoutingPolicy || {}
              return {
                decision: pack(rp.decision),
                architect: pack(rp.architect),
                implementer: pack(rp.implementer),
                researcher: pack(rp.researcher),
                tester: pack(rp.tester),
                reviewer: pack(rp.reviewer),
                general: pack(rp.general),
                worker: pack(rp.implementer),
              }
            })() },
            { op: 'set', path: ['defaultMaxRounds'], value: prefs.defaultMaxRounds },
            { op: 'set', path: ['defaultMaxAutoNodes'], value: prefs.defaultMaxAutoNodes },
            { op: 'set', path: ['defaultIsolation'], value: prefs.defaultIsolation },
            { op: 'set', path: ['autoNudgeLimit'], value: prefs.autoNudgeLimit },
            { op: 'set', path: ['handoffTokenCap'], value: prefs.handoffTokenCap },
            { op: 'set', path: ['handoffByteCapAuto'], value: prefs.handoffByteCapAuto },
            { op: 'set', path: ['handoffByteCap'], value: prefs.handoffByteCapAuto ? Math.max(prefs.handoffByteCap, prefs.handoffTokenCap * 6) : prefs.handoffByteCap },
            { op: 'set', path: ['handoffStateSnapshot'], value: prefs.handoffStateSnapshot },
            { op: 'set', path: ['forwardDynamicSystemPrompt'], value: prefs.forwardDynamicSystemPrompt },
            { op: 'set', path: ['handoffIncludeProjectMemory'], value: prefs.handoffIncludeProjectMemory },
            { op: 'set', path: ['projectMemoryEnabled'], value: prefs.projectMemoryEnabled },
            { op: 'set', path: ['memoryAutoCapture'], value: prefs.memoryAutoCapture },
            { op: 'set', path: ['useAgentsMdRules'], value: prefs.useAgentsMdRules },
            { op: 'set', path: ['liveSteer'], value: prefs.liveSteer },
            { op: 'set', path: ['accountAccess'], value: prefs.accountAccess },
            { op: 'set', path: ['acpIdleShutdownMs'], value: prefs.acpIdleShutdownMs },
            { op: 'set', path: ['turnTimeoutMs'], value: prefs.turnTimeoutMs },
            { op: 'set', path: ['idleTimeoutMs'], value: prefs.idleTimeoutMs },
            { op: 'set', path: ['hostHeapGuardMb'], value: prefs.hostHeapGuardMb },
          ] : []),
        ]
        const prevPlaybookTarget = {
          playbookStorageMode: snapshot.value?.playbookStorageMode || 'workspace',
          playbookRelativeDir: snapshot.value?.playbookRelativeDir || '.demiurge/orchestration',
          playbookBaseDir: snapshot.value?.playbookBaseDir || null,
          obsidianVaultPath: snapshot.value?.obsidianVaultPath || null,
          obsidianSubdir: snapshot.value?.obsidianSubdir || 'Demiurge',
        }
        const nextPlaybookTarget = {
          playbookStorageMode: prefs.playbookStorageMode,
          playbookRelativeDir: prefs.playbookRelativeDir.trim() || '.demiurge/orchestration',
          playbookBaseDir: prefs.playbookBaseDir.trim() || null,
          obsidianVaultPath: prefs.obsidianVaultPath.trim() || null,
          obsidianSubdir: prefs.obsidianSubdir.trim() || 'Demiurge',
        }
        const playbookLocationChanged = prefsEdited && JSON.stringify(prevPlaybookTarget) !== JSON.stringify(nextPlaybookTarget)
        void form.mutate(ops, draftRevision).then((ok) => {
          setStatus(ok ? 'saved' : 'error')
          if (ok) {
            setDirty(false)
            loadAgents()
            void loadModelVisibility()
            if (playbookLocationChanged && autoMigratePlaybooks) {
              setMigrateStatus('正在迁移已有项目手册…')
              void window.fetch('/api/demiurge/playbook/migrate', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ from: prevPlaybookTarget, to: nextPlaybookTarget, removeSource: false }),
              })
                .then((r) => r.json().catch(() => ({})))
                .then((res) => {
                  if (!res?.ok) { setMigrateStatus(`迁移失败：${res?.error || '未知错误'}`); return }
                  const conflictNote = res.conflicts?.length ? `，${res.conflicts.length} 个同名冲突保留目标未覆盖` : ''
                  setMigrateStatus(`已迁移 ${res.projectsMigrated ?? 0} 个项目 / ${res.filesMigrated ?? 0} 个文件（跳过 ${res.filesSkipped ?? 0} 个相同文件${conflictNote}，原文件已保留备份）`)
                })
                .catch((err) => setMigrateStatus(`迁移失败：${String(err?.message ?? err)}`))
            }
            // The 官方/已覆盖 tag and the official numbers come from this route,
            // so a saved override only shows after the list is read again.
            if (modelState[activeId]?.route) void loadModels(activeId, false)
          } else {
            setDraftRevision(form.getSnapshot().revision)
          }
        }).catch(() => setStatus('error')).finally(() => setSaving(false))
      }

      const helpIcon = (help) => {
        if (!help?.key) return null
        const isOpen = openHelpKey === help.key
        return h('button', {
          type: 'button',
          className: 'dshdm-helpBtn',
          'data-help-key': help.key,
          'aria-label': '查看说明与建议',
          'aria-expanded': isOpen ? 'true' : 'false',
          title: '点击查看说明与建议',
          onClick: (e) => {
            e.preventDefault()
            e.stopPropagation()
            setOpenHelpKey((cur) => (cur === help.key ? null : help.key))
          },
        }, '!')
      }
      const helpPanel = (help) => {
        if (!help?.key || openHelpKey !== help.key) return null
        return h('div', { className: 'dshdm-helpPop', role: 'note', onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshdm-helpPopHead' },
            h('span', null, help.desc),
            h('button', {
              type: 'button',
              className: 'dshdm-helpClose',
              'aria-label': '关闭说明',
              onClick: (e) => { e.preventDefault(); e.stopPropagation(); setOpenHelpKey(null) },
            }, '×')),
          help.tip ? h('span', { className: 'dshdm-helpTip' }, `建议：${help.tip}`) : null)
      }
      const field = (label, control, hint, help = null) => h('div', { className: 'dshdm-field' },
        h('span', { className: 'dshdm-label dshdm-labelRow' }, h('span', null, label), helpIcon(help)),
        control,
        helpPanel(help),
        hint ? h('span', { className: 'dshdm-hint' }, hint) : null)
      const textField = (label, value, onChange, hint, placeholder, help = null) => field(label,
        h('input', { value, onChange: (event) => onChange(event.target.value), disabled: saving, placeholder, className: 'dshdm-input' }), hint, help)
      const areaField = (label, value, onChange, rows, hint, help = null) => field(label,
        h('textarea', { value, onChange: (event) => onChange(event.target.value), rows, disabled: saving, className: 'dshdm-input' }), hint, help)
      const button = (label, variant, props) => h('button', {
        type: 'button',
        className: 'dshdm-button',
        'data-variant': variant,
        ...props,
      }, label)

      const providerStatus = (id) => (providers?.providers ?? []).find((entry) => entry.id === id)
      const codexStatus = providerStatus(nativeId)
      const codexVersion = codexStatus?.status?.version
      const codexAuthenticated = codexStatus?.status?.authenticated === true
      const codexCommand = codex.bin.trim() || codexStatus?.environment?.bin || 'codex'
      const codexAgent = {
        id: nativeId, name: codex.displayName || 'Codex', template: 'codex', command: codexCommand, args: [],
        env: { CODEX_HOME: codex.home.trim() || parseEnv(codex.env).CODEX_HOME },
      }
      const saved = codexDraftOf(snapshot.value)
      const nativeEdited = ['bin', 'home', 'env'].some(key => saved[key] !== codex[key])
      const targets = [...(codex.enabled ? [codexAgent] : []),
        ...draft.filter(agent => agent.enabled !== false && agent.command?.trim() && agent.id?.trim())]
      const subtitleOf = (id) => {
        const agent = id === nativeId ? codexAgent : draft.find(entry => entry.id === id)
        const update = agent && updates[agentSignature(agent)]
        if (update && !checkOf(agent)) return updateText(update)
        if (id === nativeId && !checkOf(codexAgent)) {
          return [
            codexVersion ?? t('providers.versionUnknown'),
            codexAuthenticated ? t('providers.authenticated') : t('providers.anonymous'),
          ].filter(Boolean).join(' · ')
        }
        return [agentStatusLabel(agent ? agentStatusKey(agent) : 'untested'), update && updateText(update)].filter(Boolean).join(' · ')
      }

      const rows = [
        ...codex.enabled ? [{ id: nativeId, kind: 'native', name: codex.displayName || 'Codex' }] : [],
        ...draft.map((agent) => ({ id: agent.id || '', kind: 'acp', name: agent.name || agent.id || t('settings.newAgent') })),
      ]
      const activeId = rows.some((row) => row.id === selected) ? selected : rows[0]?.id
      const agentIndex = draft.findIndex((agent) => agent.id === activeId)

      // One column: the routes are a strip above the detail, so the detail and
      // the model list get the whole width instead of a narrow right-hand pane.
      const providerStrip = h('div', { className: 'dshdm-strip', role: 'tablist', 'aria-label': t('providers.title') },
        rows.map((row) => {
          const index = draft.findIndex((agent) => agent.id === row.id)
          return h('div', { key: row.id || row.name, className: 'dshdm-itemWrap' },
            h('button', {
              type: 'button',
              role: 'tab',
              className: 'dshdm-item',
              'data-provider-row': row.id,
              'aria-current': row.id === activeId ? 'true' : undefined,
              onClick: () => setSelected(row.id),
            },
            h('span', { className: 'dshdm-itemName' }, row.name),
            h('span', { className: 'dshdm-itemMeta' }, subtitleOf(row.id))),
            // Every route this plugin owns is deletable from its own card. The
            // Codex route is an external CLI too, so it carries the same cross.
            row.kind === 'acp'
              ? (index >= 0
                ? h('button', {
                  type: 'button',
                  className: 'dshdm-itemRemove',
                  'data-provider-remove': row.id,
                  title: t('settings.removeHint'),
                  'aria-label': `${t('settings.remove')} ${row.name}`,
                  disabled: saving,
                  onClick: () => removeAgent(index),
                }, '\u00d7')
                : null)
              : h('button', {
                type: 'button',
                className: 'dshdm-itemRemove',
                'data-provider-remove': row.id,
                title: t('settings.removeHint'),
                'aria-label': `${t('settings.remove')} ${row.name}`,
                disabled: saving,
                onClick: removeCodex,
              }, '\u00d7'))
        }),
        !codex.enabled
          ? button(t('providers.restore'), 'secondary', {
            'data-size': 'small',
            'data-provider-restore': nativeId,
            disabled: saving,
            style: { alignSelf: 'center' },
            onClick: restoreCodex,
          })
          : null,
        h('select', {
          className: 'dshdm-input dshdm-templateSelect',
          'data-agent-template': 'true',
          'aria-label': t('providers.addFromTemplate'),
          value: '',
          disabled: saving,
          onChange: (event) => addAgentFromTemplate(event.target.value),
        },
          h('option', { value: '' }, t('providers.add')),
          agentTemplates.map((template) => {
            const existing = template.kind === 'acp' && template.account
              && draft.some((agent) => agentMatchesTemplate(agent, template))
            return h('option', { key: template.id, value: template.id },
              template.kind === 'native'
                ? `${template.name} · ${t('providers.nativeTemplate')}`
                : `${template.name}${existing ? ` · ${t('providers.addAccount')}` : ''}`)
          }),
          h('option', { value: '__custom__' }, t('providers.customAgent'))),
        targets.length ? ['detect', 'update'].map(action => button(
          t(action === 'detect' ? (batch === action ? 'providers.detectingAll' : 'providers.detectAll')
            : (batch === action ? 'providers.updating' : 'providers.updateAll')), 'secondary', {
            key: action, 'data-size': 'small', [`data-agent-${action}-all`]: 'true',
            disabled: saving || Boolean(batch) || (codex.enabled && nativeEdited) || Object.keys(agentBusy).length > 0,
            title: t(action === 'detect' ? 'providers.detectAllHint' : 'providers.updateAllHint'),
            style: { alignSelf: 'center' }, onClick: () => { void runAll(action) },
          })) : null)

      // A titled card. `summary` makes it collapsible and starts it closed, which
      // is what keeps the environment block from pushing the models off-screen.
      const card = (key, title, body, summary) => {
        const collapsible = summary !== undefined
        const open = openSections[key] === true
        return h('section', { className: 'dshdm-card', 'data-section': key },
          collapsible
            ? h('button', {
              type: 'button',
              className: 'dshdm-cardHead',
              'data-section-toggle': key,
              'aria-expanded': open ? 'true' : 'false',
              disabled: saving,
              onClick: () => setOpenSections((current) => ({ ...current, [key]: !open })),
            },
            h('span', { className: 'dshdm-caret', 'data-open': open ? 'true' : 'false' }, '\u25b8'),
            h('span', { className: 'dshdm-groupTitle' }, title),
            h('span', { className: 'dshdm-hint', style: { marginLeft: 'auto' } }, summary))
            : h('div', { className: 'dshdm-cardHead' },
              h('span', { className: 'dshdm-groupTitle' }, title)),
          !collapsible || open ? h('div', { className: 'dshdm-cardBody' }, body) : null)
      }

      const mcpTargets = mcp?.targets ?? []
      const mcpServers = mcp?.servers ?? []
      // Same-name variants are grouped: the backend emits one variant per
      // distinct definition, sorted by id, so order inside a group is stable.
      const mcpGroups = []
      {
        const byId = new Map()
        for (const server of mcpServers) {
          const existing = byId.get(server.id)
          if (existing) existing.variants.push(server)
          else {
            const group = { id: server.id, variants: [server] }
            byId.set(server.id, group)
            mcpGroups.push(group)
          }
        }
      }
      // Saved order wins; servers the order does not name follow in backend order,
      // so a newly configured MCP still shows up at the end.
      const orderedMcpGroups = (() => {
        if (mcpOrder.length === 0) return mcpGroups
        const rank = new Map(mcpOrder.map((id, index) => [id, index]))
        return [...mcpGroups].sort((a, b) => (rank.get(a.id) ?? mcpOrder.length) - (rank.get(b.id) ?? mcpOrder.length))
      })()
      const mcpBusy = mcpPending !== null
      // Only targets that are actually installed on this machine and can take the change are listed.
      const mcpVisibleTargets = mcpTargets.filter((target) => (
        target.installed !== false && target.available !== false
      ))
      const mcpStateOf = (server, target) => server.cells?.[target.id]?.state ?? 'absent'
      const mcpStateLabel = (state) => state === 'enabled' ? t('mcp.enabled')
        : state === 'disabled' ? t('mcp.disabledState')
        : state === 'conflict' ? t('mcp.conflict')
        : state === 'unavailable' ? t('mcp.unavailable')
        : t('mcp.absent')
      const mcpCellTitle = (server, target) => {
        const state = mcpStateOf(server, target)
        return `${server.id} · ${target.label}: ${mcpStateLabel(state)}${target.error ? ` · ${target.error}` : ''}`
      }
      const changeMcpCell = (server, target, enabled) => {
        const state = mcpStateOf(server, target)
        if (target.available === false || state === 'unavailable' || (state === 'conflict' && !mcpOverwrite)) return
        if (state === (enabled ? 'enabled' : 'disabled')) return
        void runMcpChanges([{ server, target: target.id, enabled }])
      }
      const mcpStatusText = mcpStatus === 'idle' || mcpStatus === 'loading' ? t('mcp.loading')
        : mcpStatus === 'error' ? t('mcp.error')
        : mcpServers.length === 0 ? t('mcp.empty') : null
      const mcpToolCountLabel = (count) => count === 1 ? t('mcp.toolCountOne') : t('mcp.toolCount', { count })
      // Tool summary under the MCP name. The arrow opens the name chips
      // reported by tools/list, mirroring the enabled-tools view users know.
      const mcpToolsSection = (groupId, indent = false) => {
        const state = mcpTools[groupId]
        const open = mcpToolsOpen[groupId] === true
        const style = indent ? { marginLeft: '24px' } : undefined
        if (!state || state.status === 'loading') {
          return h('div', { className: 'dshdm-mcpToolsLine', style },
            h('span', { className: 'dshdm-mcpToolsStatus', 'data-mcp-tools-loading': groupId }, t('mcp.toolsLoading')))
        }
        if (state.status === 'disabled') {
          return h('div', { className: 'dshdm-mcpToolsLine', style },
            h('span', { className: 'dshdm-mcpToolsStatus', 'data-mcp-tools-disabled': groupId }, t('mcp.toolsDisabled')))
        }
        const failed = state.status === 'error'
        const tools = Array.isArray(state.tools) ? state.tools : []
        const count = Number.isFinite(state.count) ? state.count : tools.length
        const sourceLabel = state.source
          ? (mcpTargets.find((target) => target.id === state.source)?.label ?? state.source)
          : ''
        const detail = failed
          ? (state.error || t('mcp.toolsUnknownError'))
          : (sourceLabel ? t('mcp.toolsFrom', { source: sourceLabel }) : t('mcp.toolsHint'))
        const toggle = () => setMcpToolsOpen((current) => ({ ...current, [groupId]: !open }))
        return h('div', { className: 'dshdm-mcpToolsSection', style },
          h('button', {
            type: 'button',
            className: 'dshdm-mcpToolsToggle',
            'data-mcp-tools-toggle': groupId,
            'data-mcp-tools-state': failed ? 'error' : 'ready',
            'aria-expanded': open ? 'true' : 'false',
            title: detail,
            onClick: toggle,
          },
            h('span', {
              className: 'dshdm-mcpToolsLabel',
              ...(failed ? {} : { 'data-mcp-tools-count': String(count) }),
            }, failed ? t('mcp.toolsError') : mcpToolCountLabel(count)),
            h('span', {
              className: 'dshdm-mcpToolsArrow',
              'data-open': open ? 'true' : 'false',
              'aria-hidden': 'true',
            }, '\u25be')),
          open
            ? h('div', { className: 'dshdm-mcpToolsPanel', 'data-mcp-tools-panel': groupId },
              failed
                ? h('span', { className: 'dshdm-mcpToolNote', 'data-mcp-tools-error': groupId },
                  t('mcp.toolsErrorDetail', { error: detail }))
                : tools.length > 0
                  ? tools.map((name) => h('code', {
                    key: name,
                    className: 'dshdm-mcpToolChip',
                    'data-mcp-tool': name,
                    title: name,
                  }, name))
                  : h('span', { className: 'dshdm-mcpToolNote', 'data-mcp-tools-empty': groupId }, t('mcp.toolsEmpty')))
            : null)
      }
      // One chip per target. In write mode a ticked chip means the server is
      // written into that agent's own configuration, and the agents the variant
      // came from start ticked. In inject mode it means the plugin hands the
      // server to that agent's sessions instead, leaving the file alone.
      const mcpAgentChip = (server, target) => {
        const state = mcpStateOf(server, target)
        const locked = mcpBusy || state === 'unavailable'
          || target.available === false || (state === 'conflict' && !mcpOverwrite)
        const tag = (state === 'conflict' || state === 'unavailable' || state === 'disabled') ? mcpStateLabel(state) : null
        return h('label', {
          key: target.id,
          className: 'dshdm-mcpAgent',
          'data-mcp-cell': server.key + ':' + target.id,
          'data-mcp-state': state,
          title: mcpCellTitle(server, target),
        },
          h('input', {
            type: 'checkbox',
            className: 'dshdm-checkbox',
            'data-mcp-toggle': server.key + ':' + target.id,
            'data-mcp-target': target.id,
            'aria-label': server.id + ' · ' + target.label,
            checked: state === 'enabled',
            disabled: locked,
            onChange: (event) => changeMcpCell(server, target, event.target.checked),
          }),
          h('span', null, target.label),
          tag ? h('span', { className: 'dshdm-mcpAgentTag' }, tag) : null)
      }
      // A variant's owning agents name the definition, so same-name variants
      // can be told apart without exposing their spec.
      const mcpSourceText = (variants) => {
        const ids = new Set(variants.flatMap((server) => (server.sources ?? []).map((source) => source.target)))
        const labels = mcpTargets.filter((target) => ids.has(target.id)).map((target) => target.label)
        for (const id of ids) if (!mcpTargets.some((target) => target.id === id)) labels.push(id)
        return labels.join(t('mcp.separator'))
      }
      const mcpSourceBadge = (value, variants, attr) => h('span', {
        className: 'dshdm-mcpSource',
        [attr]: value,
      }, t('mcp.source', { sources: mcpSourceText(variants) }))
      const moveMcpGroup = (index, delta) => {
        const target = index + delta
        if (target < 0 || target >= orderedMcpGroups.length) return
        const ids = orderedMcpGroups.map((group) => group.id)
        const moved = ids[index]
        ids[index] = ids[target]
        ids[target] = moved
        mark(() => setMcpOrder(ids))
      }
      const mcpMoves = (id, index) => h('span', { className: 'dshdm-mcpMoves' },
        h('button', {
          type: 'button',
          className: 'dshdm-mcpMove',
          'data-mcp-up': id,
          'aria-label': t('models.moveUp'),
          title: t('models.moveUp'),
          disabled: mcpBusy || index <= 0,
          onClick: () => moveMcpGroup(index, -1),
        }, '\u2191'),
        h('button', {
          type: 'button',
          className: 'dshdm-mcpMove',
          'data-mcp-down': id,
          'aria-label': t('models.moveDown'),
          title: t('models.moveDown'),
          disabled: mcpBusy || index >= orderedMcpGroups.length - 1,
          onClick: () => moveMcpGroup(index, 1),
        }, '\u2193'))
      const mcpRow = (server, nested = false) => h('div', {
        key: server.key,
        className: nested ? 'dshdm-mcpVariant' : 'dshdm-mcpRow',
        'data-mcp-row': server.key,
        'data-mcp-id': server.id,
        'data-mcp-type': server.type,
      },
        h('div', { className: 'dshdm-mcpHead' },
          h('div', { className: 'dshdm-mcpHeadMain' },
            h('div', { className: 'dshdm-mcpTitleRow' },
              h('span', { className: 'dshdm-mcpName', 'data-mcp-name': server.id }, server.id),
              mcpSourceBadge(server.key, [server], 'data-mcp-source'),
              h('span', { className: 'dshdm-mcpMeta' },
                h('span', { 'data-mcp-type-label': server.type }, server.type),
                server.summary ? h('span', { 'data-mcp-summary': server.summary, 'data-mcp-description': 'true' }, server.summary) : null)),
            nested ? null : mcpToolsSection(server.id)),
          nested ? null : mcpMoves(server.id, orderedMcpGroups.findIndex((group) => group.id === server.id))),
        h('div', { className: 'dshdm-mcpAgents', 'data-mcp-agents': server.key },
          h('span', { className: 'dshdm-mcpTargetsLabel', 'data-mcp-targets-label': server.key },
            t('mcp.targetsWrite')),
          mcpVisibleTargets.map((target) => mcpAgentChip(server, target))))
      // Same-name variants share one collapsed card; a single variant is its own
      // card and stays open.
      const mcpGroup = (group, index) => {
        if (group.variants.length === 1) return mcpRow(group.variants[0])
        const open = mcpOpen[group.id] === true
        return h('div', { key: group.id, className: 'dshdm-mcpGroup', 'data-mcp-group': group.id },
          h('div', { className: 'dshdm-mcpGroupHead' },
            h('div', { className: 'dshdm-mcpGroupMain' },
              h('button', {
                type: 'button',
                className: 'dshdm-mcpGroupToggle',
                'data-mcp-group-toggle': group.id,
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => setMcpOpen((current) => ({ ...current, [group.id]: !open })),
              },
                h('span', { className: 'dshdm-caret', 'data-open': open ? 'true' : 'false' }, '\u25b8'),
                h('span', { className: 'dshdm-mcpName', 'data-mcp-group-name': group.id }, group.id),
                mcpSourceBadge(group.id, group.variants, 'data-mcp-group-sources'),
                h('span', { className: 'dshdm-mcpCount', 'data-mcp-group-count': group.id },
                  t('mcp.definitions', { count: group.variants.length }))),
              mcpToolsSection(group.id, true)),
            mcpMoves(group.id, index)),
          open
            ? h('div', { className: 'dshdm-mcpGroupBody', 'data-mcp-group-body': group.id },
              group.variants.map((server) => mcpRow(server, true)))
            : null)
      }
      const mcpModeButton = (id, label) => h('button', {
        type: 'button',
        role: 'tab',
        className: 'dshdm-tab',
        'data-mcp-mode': id,
        'aria-selected': mcpMode === id ? 'true' : 'false',
        disabled: mcpBusy,
        onClick: () => setMcpMode(id),
      }, label)
      const renderHubPane = () => {
        const allServers = Array.isArray(hubStatus?.servers) ? hubStatus.servers : []
        const servers = allServers.filter((srv) => !srv.config?.hidden)
        const hiddenServers = allServers.filter((srv) => srv.config?.hidden)
        const targets = (Array.isArray(hubStatus?.targets) ? hubStatus.targets : []).filter((tg) => tg.installed !== false && (tg.id === 'dsh' || tg.applicable))
        const statusTone = (st) => (st === 'connected' ? 'ok' : (st === 'error' || st === 'auth_required' ? 'error' : (st === 'connecting' ? 'warn' : '')))
        const statusLabel = (st) => (st === 'connected' ? '已连接' : (st === 'connecting' ? '连接中' : (st === 'error' ? '错误' : (st === 'auth_required' ? '需认证' : '待机'))))
        return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          h('div', { className: 'dshdm-statusRow', style: { flexWrap: 'wrap', gap: '6px' } },
            h('span', { className: 'dshdm-chip', 'data-tone': hubStatus?.hubUrl ? 'ok' : 'warn' },
              hubStatus?.hubUrl ? `Hub 运行中 · ${hubStatus.hubUrl.replace(/^http:\/\//, '')}` : 'Hub 未就绪'),
            h('span', { className: 'dshdm-chip' }, `活跃连接 ${hubStatus?.activeConnections ?? 0}`),
            h('span', { className: 'dshdm-chip' }, `DSH 已热注册 ${hubStatus?.dshRegisteredTools ?? 0} 个工具`),
            h('span', { style: { flex: 1 } }),
            button('连接全部 MCP', 'secondary', {
              'data-size': 'small',
              'data-hub-connect-all': 'true',
              disabled: Boolean(hubBusyKey) || servers.length === 0,
              title: '连接列表中所有未隐藏的 MCP，已隐藏的不会连接',
              onClick: async () => {
                const payload = await hubPost('/api/demiurge/mcp/hub/action', { action: 'connect-all' }, '__connect_all__')
                const failed = payload?.result?.failed
                if (Array.isArray(failed) && failed.length > 0) {
                  setHubError(`已连接 ${payload.result.connected}/${payload.result.attempted} 个，失败：${failed.map((f) => `${f.id} (${f.error})`).join('；')}`)
                }
              },
            }),
            button('全部断开回收', 'secondary', {
              'data-size': 'small',
              disabled: Boolean(hubBusyKey),
              onClick: () => hubPost('/api/demiurge/mcp/hub/action', { action: 'disconnect-all' }),
            }),
            hiddenServers.length > 0
              ? button(hubShowHidden ? `收起已隐藏 (${hiddenServers.length})` : `恢复显示已隐藏 (${hiddenServers.length})`, 'secondary', {
                'data-size': 'small',
                'data-hub-toggle-hidden': 'true',
                disabled: Boolean(hubBusyKey),
                onClick: () => setHubShowHidden((v) => !v),
              })
              : null,
            button(hubShowAdd ? '收起新增' : '+ 新增自定义 MCP', 'secondary', {
              'data-size': 'small',
              disabled: Boolean(hubBusyKey),
              onClick: () => setHubShowAdd((v) => !v),
            })),
          h('p', { className: 'dshdm-hint' },
            '勾选后，插件通过内置统一 MCP Hub 网关在单份进程池内托管上游连接，同时零改配置文件共享给 DSH 本体（动态热注册，免重启）、Codex 与全部 ACP 智能体；凭证永不离开插件。'),
          hubShowAdd ? h('div', { className: 'dshdm-card', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 120px', gap: '8px' } },
              h('input', {
                className: 'dshdm-input',
                placeholder: '服务名称 ID（如 my_tool）',
                value: hubAddDraft.id,
                onChange: (e) => setHubAddDraft((d) => ({ ...d, id: e.target.value })),
              }),
              h('select', {
                className: 'dshdm-input',
                value: hubAddDraft.type,
                onChange: (e) => setHubAddDraft((d) => ({ ...d, type: e.target.value })),
              },
              h('option', { value: 'stdio' }, 'stdio'),
              h('option', { value: 'http' }, 'http'))),
            hubAddDraft.type === 'stdio'
              ? h('div', { style: { display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '8px' } },
                h('input', {
                  className: 'dshdm-input',
                  placeholder: '命令（如 npx 或 node）',
                  value: hubAddDraft.command,
                  onChange: (e) => setHubAddDraft((d) => ({ ...d, command: e.target.value })),
                }),
                h('input', {
                  className: 'dshdm-input',
                  placeholder: '参数（空格分隔）',
                  value: hubAddDraft.args,
                  onChange: (e) => setHubAddDraft((d) => ({ ...d, args: e.target.value })),
                }))
              : h('input', {
                className: 'dshdm-input',
                placeholder: 'Streamable HTTP URL（如 https://...）',
                value: hubAddDraft.url,
                onChange: (e) => setHubAddDraft((d) => ({ ...d, url: e.target.value })),
              }),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '6px' } },
              button('保存到 Hub', 'primary', {
                'data-size': 'small',
                disabled: Boolean(hubBusyKey) || !hubAddDraft.id.trim(),
                onClick: async () => {
                  const spec = hubAddDraft.type === 'stdio'
                    ? { type: 'stdio', command: hubAddDraft.command.trim(), args: hubAddDraft.args.trim() ? hubAddDraft.args.trim().split(/\s+/) : [] }
                    : { type: 'http', url: hubAddDraft.url.trim() }
                  await hubPost('/api/demiurge/mcp/hub/custom', { id: hubAddDraft.id.trim(), spec, targets: ['dsh'] }, '__add__')
                  setHubAddDraft({ id: '', type: 'stdio', command: '', args: '', url: '' })
                  setHubShowAdd(false)
                },
              }))) : null,
          hubError ? h('p', { role: 'alert', className: 'dshdm-notice', 'data-tone': 'error' }, hubError) : null,
          servers.length === 0
            ? h('p', { className: 'dshdm-hint', 'data-mcp-list': 'true' },
              hiddenServers.length > 0
                ? `当前列表已全部隐藏（共 ${hiddenServers.length} 个），可点击上方「恢复显示已隐藏」查看。`
                : '暂未扫描到已配置的 MCP 服务，可在上方点击「+ 新增自定义 MCP」。')
            : h('div', { className: 'dshdm-mcpList', 'data-mcp-list': 'true' }, servers.map((srv) => {
              const expanded = Boolean(hubExpanded[srv.key])
              const rt = srv.runtime ?? {}
              const cfg = srv.config ?? { enabled: true, targets: [], disabledTools: [], mode: 'hub', takeoverSource: false }
              const busy = hubBusyKey === srv.key
              const sourceLabels = (srv.sources ?? []).map((s) => (s.target === 'hub' ? 'Hub 自定义' : (s.target === 'dsh' ? 'DSH' : (targets.find((tg) => tg.id === s.target)?.label || s.target)))).join(' / ')
              const disabledSet = new Set(cfg.disabledTools ?? [])
              return h('div', { key: srv.key, className: 'dshdm-card', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                  h('strong', { style: { fontSize: '13.5px' } }, srv.id),
                  h('span', { className: 'dshdm-chip' }, `来源: ${sourceLabels || '未知'}`),
                  h('span', { className: 'dshdm-chip' }, srv.type),
                  h('span', { className: 'dshdm-chip', 'data-tone': statusTone(rt.status) },
                    `${statusLabel(rt.status)}${rt.toolCount ? ` · ${rt.toolCount} 工具` : ''}${rt.latencyMs != null ? ` · ${rt.latencyMs}ms` : ''}`),
                  cfg.mode === 'direct' ? h('span', { className: 'dshdm-chip', 'data-tone': 'warn' }, '直连兼容') : null,
                  h('span', { style: { flex: 1 } }),
                  rt.status === 'connected'
                    ? button('断开', 'secondary', { 'data-size': 'small', disabled: busy, onClick: () => hubPost('/api/demiurge/mcp/hub/action', { action: 'disconnect', key: srv.key }, srv.key) })
                    : button(rt.status === 'error' || rt.status === 'auth_required' ? '重试连接' : '连接/测活', 'secondary', { 'data-size': 'small', disabled: busy, onClick: () => hubPost('/api/demiurge/mcp/hub/action', { action: rt.status === 'error' || rt.status === 'auth_required' ? 'retry' : 'connect', key: srv.key }, srv.key) }),
                  button(expanded ? '收起' : '策略与工具', 'secondary', { 'data-size': 'small', onClick: () => setHubExpanded((m) => ({ ...m, [srv.key]: !m[srv.key] })) }),
                  button('隐藏', 'secondary', {
                    'data-size': 'small',
                    'data-hub-hide': srv.key,
                    disabled: busy,
                    title: '隐藏此 MCP，不出现在列表中且「连接全部」时跳过',
                    onClick: () => hubPost('/api/demiurge/mcp/hub/config', { key: srv.key, patch: { hidden: true } }, srv.key),
                  }),
                  srv.isCustom ? button('删除', 'secondary', { 'data-size': 'small', disabled: busy, onClick: () => hubPost('/api/demiurge/mcp/hub/custom', { action: 'delete', id: srv.id }, srv.key) }) : null),
                h('div', { className: 'dshdm-hint', style: { margin: 0, fontFamily: 'var(--font-mono, monospace)', fontSize: '11.5px', wordBreak: 'break-all' } },
                  `${srv.type} ${srv.summary || ''}`),
                rt.error ? h('div', { className: 'dshdm-notice', 'data-tone': 'error', style: { margin: 0, fontSize: '11.5px' } }, rt.error) : null,
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
                  h('span', { className: 'dshdm-label', style: { margin: 0 } }, '共享到'),
                  targets.map((tg) => {
                    const isSourceSelf = !srv.isCustom && (srv.sources ?? []).some((s) => s.target === tg.id && s.enabled !== false)
                    const checked = (cfg.targets ?? []).includes(tg.id)
                    if (isSourceSelf && !cfg.takeoverSource) {
                      return h('span', { key: tg.id, className: 'dshdm-chip', title: '该智能体自身已原生配置此 MCP，默认不重复挂载' }, `${tg.label}（原生已有）`)
                    }
                    return h('label', { key: tg.id, className: 'dshdm-toggle', style: { cursor: 'pointer' } },
                      h('input', {
                        type: 'checkbox',
                        className: 'dshdm-checkbox',
                        checked,
                        disabled: busy,
                        onChange: (e) => hubPost('/api/demiurge/mcp/hub/target', { key: srv.key, target: tg.id, enabled: e.target.checked }, srv.key),
                      }),
                      h('span', { className: 'dshdm-label' }, tg.label))
                  })),
                expanded ? h('div', { style: { borderTop: '1px solid var(--border-subtle, rgba(128,128,128,0.18))', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' } },
                  h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' } },
                    h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
                      h('span', null, '运行模式：'),
                      h('select', {
                        className: 'dshdm-input',
                        style: { width: 'auto', minWidth: '170px' },
                        disabled: busy,
                        value: cfg.mode || 'hub',
                        onChange: (e) => hubPost('/api/demiurge/mcp/hub/config', { key: srv.key, patch: { mode: e.target.value } }, srv.key),
                      },
                      h('option', { value: 'hub' }, 'Hub 单例池（推荐）'),
                      h('option', { value: 'direct' }, '直连转发（兼容宿主绑定工具）'))),
                    !srv.isCustom ? h('label', { className: 'dshdm-toggle', style: { cursor: 'pointer' } },
                      h('input', {
                        type: 'checkbox',
                        className: 'dshdm-checkbox',
                        checked: Boolean(cfg.takeoverSource),
                        disabled: busy,
                        onChange: (e) => hubPost('/api/demiurge/mcp/hub/config', { key: srv.key, patch: { takeoverSource: e.target.checked } }, srv.key),
                      }),
                      h('span', { className: 'dshdm-label' }, '允许接管来源自身')) : null),
                  (rt.tools ?? []).length > 0
                    ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
                      rt.tools.map((tool) => {
                        const toolEnabled = !disabledSet.has(tool.name)
                        return h('label', { key: tool.name, className: 'dshdm-toggle', title: tool.description || tool.name, style: { fontSize: '11.5px', cursor: 'pointer' } },
                          h('input', {
                            type: 'checkbox',
                            className: 'dshdm-checkbox',
                            checked: toolEnabled,
                            disabled: busy,
                            onChange: (e) => {
                              const next = new Set(cfg.disabledTools ?? [])
                              if (e.target.checked) next.delete(tool.name)
                              else next.add(tool.name)
                              hubPost('/api/demiurge/mcp/hub/config', { key: srv.key, patch: { disabledTools: [...next] } }, srv.key)
                            },
                          }),
                          h('span', null, tool.name))
                      }))
                    : h('div', { className: 'dshdm-hint', style: { margin: 0 } }, '点击「连接/测活」后可查看并单独开关此 MCP 提供的每个工具。')) : null)
            })),
          hubShowHidden && hiddenServers.length > 0
            ? h('div', { className: 'dshdm-card', 'data-hub-hidden-list': 'true', style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
              h('div', { className: 'dshdm-hint', style: { margin: 0, fontWeight: 500 } }, `已隐藏的 MCP（${hiddenServers.length} 个，不会出现在主列表中，连接全部时自动跳过）：`),
              hiddenServers.map((srv) => {
                const busy = hubBusyKey === srv.key
                const sourceLabels = (srv.sources ?? []).map((s) => (s.target === 'hub' ? 'Hub 自定义' : (s.target === 'dsh' ? 'DSH' : (targets.find((tg) => tg.id === s.target)?.label || s.target)))).join(' / ')
                return h('div', { key: srv.key, style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
                  h('span', { style: { fontSize: '13px', fontWeight: 500 } }, srv.id),
                  h('span', { className: 'dshdm-chip' }, `来源: ${sourceLabels || '未知'}`),
                  h('span', { className: 'dshdm-chip' }, srv.type),
                  h('span', { style: { flex: 1 } }),
                  button('恢复显示', 'secondary', {
                    'data-size': 'small',
                    'data-hub-unhide': srv.key,
                    disabled: busy,
                    onClick: () => hubPost('/api/demiurge/mcp/hub/config', { key: srv.key, patch: { hidden: false } }, srv.key),
                  }))
              }))
            : null)
      }
      const mcpPane = h('div', { className: 'dshdm-group', 'data-mcp-tab': 'true' },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '8px 12px', borderRadius: '8px', background: 'rgba(37,99,235,.06)', border: '1px solid rgba(37,99,235,.18)', fontSize: '12px' } },
          h('span', null, '想针对不同项目动态开关 MCP 与技能（未勾选的不进上下文、每轮省 Token）？'),
          button('前往「项目加载」→', 'ghost', { onClick: () => setTab('scope') }),
        ),
        h('div', { className: 'dshdm-header' },
          h('div', { className: 'dshdm-tabs', role: 'tablist' },
            mcpModeButton('hub', '统一网关 (Hub)'),
            mcpModeButton('write', '高级：写入配置')),
          h('span', { className: 'dshdm-chip', 'data-mcp-count': 'true' },
            mcpMode === 'hub'
              ? (() => {
                const all = hubStatus?.servers ?? []
                const hiddenCount = all.filter((s) => s.config?.hidden).length
                const visibleCount = all.length - hiddenCount
                return hiddenCount > 0 ? `${visibleCount} 个服务器（已隐藏 ${hiddenCount}）` : `${visibleCount} 个服务器`
              })()
              : t('mcp.count', { count: mcpServers.length, targets: mcpVisibleTargets.length })),
          h('span', { style: { flex: 1 } }),
          mcpMode !== 'write' ? null : h('label', { className: 'dshdm-toggle', title: t('mcp.overwriteHint') },
            h('input', {
              type: 'checkbox',
              className: 'dshdm-checkbox',
              'data-mcp-overwrite': 'true',
              checked: mcpOverwrite,
              disabled: mcpBusy,
              onChange: (event) => setMcpOverwrite(event.target.checked),
            }),
            h('span', { className: 'dshdm-label' }, t('mcp.overwrite'))),
          button(t('mcp.refresh'), 'secondary', {
            'data-size': 'small',
            'data-mcp-refresh': 'true',
            disabled: mcpBusy || mcpStatus === 'loading',
            onClick: () => { void loadHubStatus(); refreshMcp() },
          })),
        mcpMode === 'hub'
          ? renderHubPane()
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('p', { className: 'dshdm-hint', 'data-mcp-scope-hint': mcpMode }, t('mcp.scopeHintWrite')),
            mcpStatusText ? h('p', { role: 'status', className: 'dshdm-hint', 'data-mcp-status': mcpStatus }, mcpStatusText) : null,
            mcpError ? h('p', { role: 'alert', className: 'dshdm-notice', 'data-tone': 'error', 'data-mcp-error': 'true' }, mcpError) : null,
            h('div', { className: 'dshdm-mcpList', 'data-mcp-list': 'true' }, orderedMcpGroups.map((group, index) => mcpGroup(group, index)))))

      const nativeSummary = h('div', { className: 'dshdm-statusRow' },
        h('span', { className: 'dshdm-chip' }, codexVersion ?? t('providers.versionUnknown')),
        h('span', { className: 'dshdm-chip', 'data-tone': codexAuthenticated ? 'ok' : 'warn' },
          codexAuthenticated ? t('providers.authenticated') : t('providers.anonymous')),
        h('span', { className: 'dshdm-path' }, codexStatus?.status?.home ?? ''))
      const addCodexAccount = button(t('providers.addCodexAccount'), 'secondary', {
        'data-size': 'small',
        'data-codex-add-account': 'true',
        disabled: saving,
        title: t('providers.codexMultiHint'),
        onClick: () => addAgentFromTemplate('codex-acp'),
      })
      const statusCard = (agent, template, templateLoginHint) => {
        const native = agent === codexAgent
        const signature = agentSignature(agent)
        const check = checkOf(agent)
        const statusKey = agentStatusKey(agent, check)
        const busy = agentBusy[signature] ?? ''
        const notice = agentNotices[signature] ?? ''
        const loginStateLabel = check?.login?.state === 'yes'
          ? t('providers.loginYes')
          : check?.login?.state === 'no'
            ? t('providers.loginNo')
            : t('providers.loginUnknown')
        const statusDetails = []
        if (check) {
          if (check.program?.found === false) {
            if (check.program.error) statusDetails.push(check.program.error)
          } else {
            if (check.program?.error) statusDetails.push(check.program.error)
            if (Number.isInteger(check.probe?.models)) statusDetails.push(t('providers.probeModels', { count: check.probe.models }))
            if (check.login?.state !== 'unknown' && check.login?.detail) statusDetails.push(check.login.detail)
            if (check.test?.state === 'passed') {
              statusDetails.push(check.test.reply
                ? t('providers.testPassed', { reply: check.test.reply })
                : t('providers.testPassedEmpty'))
            }
            if (check.test?.state === 'failed') statusDetails.push(t('providers.testFailed', { error: check.test.error ?? '' }))
          }
        }
        const blocked = saving || Boolean(batch || busy) || (native && nativeEdited)
        const update = updates[signature]
        return card('status', t('providers.status'), h('div', { className: 'dshdm-agentStatus' },
          native && !check ? nativeSummary : h('div', { className: 'dshdm-statusRow' },
            h('span', {
              className: 'dshdm-chip',
              'data-agent-status': statusKey,
              'data-tone': agentStatusTone(statusKey),
            }, agentStatusLabel(statusKey)),
            check?.program?.found && check.program.version
              ? h('span', { className: 'dshdm-chip', 'data-agent-version': 'true' }, `${t('providers.version')} ${check.program.version}`)
              : null,
            check ? h('span', { className: 'dshdm-chip', 'data-agent-login-state': check.login?.state ?? 'unknown' },
              `${t('providers.signIn')}: ${loginStateLabel}`) : null,
            check?.at ? h('span', { className: 'dshdm-hint' }, t('providers.lastChecked', { time: formatTime(check.at) })) : null),
          h('div', { className: 'dshdm-agentActions' },
            button(busy === 'detect' ? t('providers.detecting') : t('providers.detect'), 'secondary', {
              'data-size': 'small',
              'data-agent-detect': agent.id,
              disabled: blocked,
              title: t(native ? 'providers.codexDetectHint' : 'providers.detectHint'),
              onClick: () => { void runAgentCheck(agent, 'detect') },
            }),
            template?.installCommand && (statusKey === 'not-installed' || (statusKey === 'untested' && !(native && codexVersion)))
              ? button(busy === 'install' ? t('providers.installing') : t('providers.installNow'), statusKey === 'not-installed' ? 'primary' : 'secondary', {
                'data-size': 'small',
                'data-agent-install': agent.id,
                disabled: blocked,
                title: `${t('providers.installHint')} (${template.installCommand})`,
                onClick: () => { void runAgentInstall(agent, template) },
              })
              : (!template?.installCommand && template?.installUrl && statusKey === 'not-installed'
                ? button(t('providers.install'), 'primary', {
                  'data-size': 'small',
                  'data-agent-install-guide': agent.id,
                  disabled: saving,
                  title: template.installUrl,
                  onClick: () => { void runAgentInstall(agent, template) },
                })
                : null),
            button(busy === 'login' ? t('providers.openingLogin') : t('providers.login'), 'secondary', {
              'data-size': 'small',
              'data-agent-login': agent.id,
              disabled: blocked || !template?.loginCommand,
              title: templateLoginHint,
              onClick: () => { void runAgentLogin(agent) },
            }),
            button(busy === 'test' ? t('providers.testing') : t('providers.testRun'), 'secondary', {
              'data-size': 'small',
              'data-agent-test': agent.id,
              disabled: blocked,
              title: t(native ? 'providers.codexTestHint' : 'providers.testHint'),
              onClick: () => { void runAgentCheck(agent, 'test') },
            }),
            button(t(busy === 'update' ? 'providers.updating' : 'providers.update'), 'secondary', {
              'data-size': 'small', 'data-agent-update': agent.id, disabled: blocked,
              onClick: () => { void runAgentCheck(agent, 'update') },
            }),
            native ? addCodexAccount : null),
          update ? h('div', { className: 'dshdm-agentUpdateRow' },
            h('p', {
              role: 'status',
              className: 'dshdm-hint dshdm-agentUpdateText',
              'data-agent-update-result': update.status,
              ...(update.status === 'available' ? { 'data-tone': 'accent' } : {}),
            }, updateText(update)),
            update.status === 'available' && (canAutoUpdate(template) || template?.installUrl)
              ? button(
                busy === 'update-now'
                  ? t('providers.updatingOpen')
                  : t(canAutoUpdate(template) ? 'providers.updateNow' : 'providers.updateGuide'),
                'primary',
                {
                  'data-size': 'small',
                  'data-agent-update-now': agent.id,
                  disabled: blocked,
                  title: canAutoUpdate(template)
                    ? `${t('providers.updateNowHint')} (${template.updateCommand || `${template.installCommand}@latest`})`
                    : template.installUrl,
                  onClick: () => { void runAgentUpdate(agent, template) },
                },
              )
              : null) : null,
          notice ? h('p', { className: 'dshdm-hint', role: 'status', 'data-agent-notice': 'true' }, notice) : null,
          statusDetails.length > 0
            ? h('div', { className: 'dshdm-agentDetails' },
              statusDetails.map((line, index) => h('p', {
                key: String(index), className: 'dshdm-hint', 'data-agent-detail': 'true',
              }, line)))
            : null))
      }
      const codexPane = h('div', { className: 'dshdm-group', 'data-provider-pane': nativeId },
        statusCard(codexAgent, templateOf(codexAgent), `${codexCommand} login`),
        h('p', { className: 'dshdm-hint', 'data-codex-multi-hint': 'true' }, t('providers.codexMultiHint')),
        card('basics', t('providers.basics'), h('div', { className: 'dshdm-grid' },
          textField(t('providers.displayName'), codex.displayName, (value) => updateCodex({ displayName: value }), null, null, {
            key: 'codex.displayName',
            desc: '在模型选择器和画布节点上展示给你的 Codex 名称。',
            tip: '默认 Codex 即可；多账号隔离时可改成 Codex (Work) 等便于区分。',
          }),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
            h('label', { className: 'dshdm-toggle' },
              h('span', { className: 'dshdm-field' },
                h('span', { className: 'dshdm-label dshdm-labelRow' },
                  h('span', null, t('providers.usageAccess')),
                  helpIcon({
                    key: 'codex.accountAccess',
                    desc: '定期通过 Codex CLI 查询当前账号剩余配额，在聊天框底部展示进度条。',
                    tip: '建议开启，方便随时留意 5 小时 / 7 天额度使用情况。',
                  })),
                h('span', { className: 'dshdm-hint' }, t('providers.usageAccessHint'))),
              h('input', {
                type: 'checkbox',
                className: 'dshdm-checkbox',
                checked: codex.accountAccess,
                disabled: saving,
                onChange: (event) => updateCodex({ accountAccess: event.target.checked }),
              })),
            helpPanel({
              key: 'codex.accountAccess',
              desc: '定期通过 Codex CLI 查询当前账号剩余配额，在聊天框底部展示进度条。',
              tip: '建议开启，方便随时留意 5 小时 / 7 天额度使用情况。',
            })))),
        card(`env:${nativeId}`, t('providers.environment'), h('div', { className: 'dshdm-group' },
          h('div', { className: 'dshdm-grid' },
            textField(t('settings.command'), codex.bin, (value) => updateCodex({ bin: value }), t('providers.codexBinHint'), codexCommand, {
              key: 'codex.bin',
              desc: 'Codex CLI 可执行文件的绝对路径；留空时自动从 PATH 或 ChatGPT 桌面端内置目录查找。',
              tip: '如系统装了多个版本，填入指定可执行文件路径可防止误调旧版。',
            }),
            textField(t('providers.home'), codex.home, (value) => updateCodex({ home: value }), t('providers.homeHint'), '~/.codex', {
              key: 'codex.home',
              desc: '自定义 CODEX_HOME 目录，存放登录凭据、模型配置和认证信息。',
              tip: '默认留空继承 ~/.codex；需要隔离第二个 Codex 账号时再填独立路径。',
            })),
          field(t('providers.isolated'), h('input', { value: '', disabled: true, placeholder: '—', className: 'dshdm-input' }), t('providers.isolatedHint'), {
            key: 'codex.isolated',
            desc: '只读指示：通过自定义 CODEX_HOME 可为不同账号隔离本地凭据。',
            tip: '直接点击上方「添加 Codex 账号」可自动创建隔离配置。',
          }),
          areaField(t('providers.launchArgs'), codex.args, (value) => updateCodex({ args: value }), 2, t('providers.launchArgsHint'), {
            key: 'codex.args',
            desc: '启动 codex app-server 时额外追加的命令行参数，每行一个。',
            tip: '一般留空即可，仅在需要指定特殊 profile 或调试参数时填写。',
          }),
          areaField(t('settings.env'), codex.env, (value) => updateCodex({ env: value }), 3, t('providers.envHint'), {
            key: 'codex.env',
            desc: '启动 Codex 子进程时注入的环境变量，格式 KEY=VALUE，每行一条。',
            tip: '若本机走代理而 CLI 无法直连，可在此添加 HTTPS_PROXY=http://127.0.0.1:7890。',
          })),
        [codexCommand, codex.home.trim() || '~/.codex'].join(' · ')))

      const agentPane = agentIndex < 0
        ? h('p', { className: 'dshdm-hint' }, t('providers.select'))
        : (() => {
          const agent = draft[agentIndex]
          const template = templateOf(agent)
          const templateKey = template ? `providers.template.${template.id}.description` : ''
          const localizedTemplate = templateKey ? t(templateKey) : ''
          const templateDescription = localizedTemplate === templateKey
            ? (template?.description ?? '')
            : localizedTemplate
          const accountSelection = template ? accountSelectionOf(agent, template) : null
          const accountLabel = template?.account?.kind === 'profile'
            ? (accountSelection
              ? t('providers.account.profile', { value: accountSelection.value })
              : t('providers.account.default'))
            : template?.account?.kind === 'config-dir'
              ? (accountSelection
                ? t('providers.account.configDir', { value: accountSelection.value })
                : t('providers.account.default'))
              : template?.account?.kind === 'isolated-home'
                ? (accountSelection
                  ? t('providers.account.home', { value: accountSelection.value })
                  : t('providers.account.default'))
                : t('providers.account.shared')
          const accountHint = template?.account?.kind === 'profile'
            ? t('providers.accountHint.profile')
            : template?.account?.kind === 'config-dir'
              ? t('providers.accountHint.configDir')
              : template?.account?.kind === 'isolated-home'
                ? t(template.account.hint === 'codex-acp'
                  ? 'providers.accountHint.codexAcp'
                  : 'providers.accountHint.home')
                : t('providers.accountHint.shared')
          const effectiveLogin = template ? effectiveLoginCommand(agent, template) : ''
          const isolatedLogin = template?.account?.kind === 'isolated-home' && Boolean(accountSelection)
          const templateLoginHint = template?.id === 'claude-code'
            ? t('providers.template.claude-code.loginHint')
            : effectiveLogin
              ? t(isolatedLogin ? 'providers.loginRunIsolated' : 'providers.loginRun', { command: effectiveLogin })
              : template?.loginHint || t('providers.loginUnavailable')
          return h('div', { className: 'dshdm-group', 'data-provider-pane': agent.id },
            template ? h('div', { className: 'dshdm-agentTemplate', 'data-agent-template-info': template.id },
              h('div', { className: 'dshdm-agentTemplateHead' },
                h('span', { className: 'dshdm-chip' }, `${t('providers.template')}: ${template.name}`),
                template.installUrl
                  ? h('a', {
                    className: 'dshdm-link',
                    href: template.installUrl,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                  }, t('providers.install'))
                  : null,
                template.account
                  ? button(t('providers.addAccount'), 'secondary', {
                    'data-size': 'small',
                    'data-agent-add-account': template.id,
                    disabled: saving,
                    title: accountHint,
                    onClick: () => addAgentFromTemplate(template.id),
                  })
                  : null),
              templateDescription ? h('p', { className: 'dshdm-hint' }, templateDescription) : null,
              h('p', {
                className: 'dshdm-hint',
                'data-agent-account': template.account?.kind ?? 'shared',
                'data-agent-account-value': accountSelection?.value ?? 'default',
              }, `${t('providers.account')}: ${accountLabel}`),
              h('p', { className: 'dshdm-hint', 'data-agent-account-hint': 'true' }, accountHint),
              template.installCommand ? h('code', { className: 'dshdm-code' }, t('providers.installCommand', { command: template.installCommand })) : null,
              template.loginCommand ? h('p', { className: 'dshdm-hint' },
                isolatedLogin
                  ? t('providers.loginRunIsolated', { command: effectiveLogin })
                  : t('providers.loginRun', { command: effectiveLogin })) : null,
              template?.id === 'claude-code' ? h('p', { className: 'dshdm-hint' }, templateLoginHint) : null)
            : null,
            statusCard(agent, template, templateLoginHint),
            card('basics', t('providers.basics'), h('div', { className: 'dshdm-grid' },
              textField(t('settings.name'), agent.name, (value) => updateAgent(agentIndex, { name: value }), null, null, {
                key: `agent.name:${agent.id}`,
                desc: '该 ACP 智能体在模型下拉框和画布节点上的显示名称。',
                tip: '可按用途起直观名称，如 Antigravity / MiniMax Code。',
              }),
              textField(t('settings.id'), agent.id, (value) => {
                updateAgent(agentIndex, { id: value })
                setSelected(value)
              }, null, null, {
                key: `agent.id:${agent.id}`,
                desc: '内部唯一提供方标识，用于路由注册和 /backend 命令切换。',
                tip: '保持简短英文与连字符即可，修改会影响已有会话路由绑定。',
              }),
              h('div', { style: { gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: '4px' } },
                h('label', { className: 'dshdm-toggle' },
                  h('span', { className: 'dshdm-field' },
                    h('span', { className: 'dshdm-label dshdm-labelRow' },
                      h('span', null, t('providers.enabled')),
                      helpIcon({
                        key: `agent.enabled:${agent.id}`,
                        desc: '开启后该智能体才会注册到 DSH 模型选择器与画布可选列表中。',
                        tip: '未安装或暂时不用的智能体建议关闭，界面更清爽且避免无效探测。',
                      })),
                    h('span', { className: 'dshdm-hint' }, t('providers.enabledHint'))),
                  h('input', {
                    type: 'checkbox',
                    className: 'dshdm-checkbox',
                    'data-agent-enabled': agent.id,
                    checked: agent.enabled !== false,
                    disabled: saving,
                    onChange: (event) => updateAgent(agentIndex, { enabled: event.target.checked }),
                  })),
                helpPanel({
                  key: `agent.enabled:${agent.id}`,
                  desc: '开启后该智能体才会注册到 DSH 模型选择器与画布可选列表中。',
                  tip: '未安装或暂时不用的智能体建议关闭，界面更清爽且避免无效探测。',
                })))),
            card(`env:${agent.id}`, t('providers.environment'), h('div', { className: 'dshdm-group' },
              textField(t('settings.command'), agent.command, (value) => updateAgent(agentIndex, { command: value }), t('providers.binHint'), null, {
                key: `agent.cmd:${agent.id}`,
                desc: '启动该 ACP 智能体的命令行可执行程序名称或绝对路径。',
                tip: '若命令不在默认 PATH 中，可直接填写绝对路径。',
              }),
              areaField(
                t('settings.args'),
                agentTextDraft[`${agentIndex}:args`] ?? textLines(agent.args),
                (value) => {
                  setAgentTextDraft((prev) => ({ ...prev, [`${agentIndex}:args`]: value }))
                  updateAgent(agentIndex, { args: parseLines(value) })
                },
                2,
                null,
                {
                  key: `agent.args:${agent.id}`,
                  desc: '传给 ACP CLI 的启动参数，每行一个（如 acp 或 --acp）。',
                  tip: '一般保持模板默认值即可，除非需要追加自定义参数。',
                },
              ),
              areaField(
                t('settings.env'),
                agentTextDraft[`${agentIndex}:env`] ?? Object.entries(agent.env ?? {}).map(([key, entry]) => `${key}=${entry}`).join('\n'),
                (value) => {
                  setAgentTextDraft((prev) => ({ ...prev, [`${agentIndex}:env`]: value }))
                  updateAgent(agentIndex, { env: parseEnv(value) })
                },
                3,
                null,
                {
                  key: `agent.env:${agent.id}`,
                  desc: '传递给该 ACP 进程的环境变量，每行一条 KEY=VALUE。',
                  tip: '常用于配置代理、API Key 或隔离配置目录。',
                },
              ),
              areaField(
                t('settings.models'),
                agentTextDraft[`${agentIndex}:models`] ?? (agent.models ?? []).map((model) => [model.id, model.name ?? '', (model.reasoningEfforts ?? []).join(',')].join('|')).join('\n'),
                (value) => {
                  setAgentTextDraft((prev) => ({ ...prev, [`${agentIndex}:models`]: value }))
                  updateAgent(agentIndex, { models: parseModels(value) })
                },
                3,
                t('providers.modelsHint'),
                {
                  key: `agent.models:${agent.id}`,
                  desc: '静态兜底模型列表，格式为 模型ID|显示名称|思考档位（逗号分隔）。',
                  tip: '通常点击「拉取模型列表」自动获取即可；当 CLI 不返回目录时再手动补充。',
                },
              )),
            agent.command || '—'))
        })()

      const tabButton = (id, label) => h('button', {
        type: 'button',
        role: 'tab',
        className: 'dshdm-tab',
        'data-settings-tab': id,
        'aria-selected': tab === id ? 'true' : 'false',
        onClick: () => setTab(id),
      }, label)

      const prefCheckbox = (label, checked, onChange, help = null) => h('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0' } },
          h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' } },
            h('input', { type: 'checkbox', checked: Boolean(checked), disabled: saving, onChange: (e) => onChange(e.target.checked) }),
            h('span', null, label)),
          helpIcon(help)),
        helpPanel(help))

      const routeCatalog = (() => {
        const effortsOf = (m) => {
          const raw = Array.isArray(m?.reasoning?.efforts) && m.reasoning.efforts.length > 0
            ? m.reasoning.efforts
            : (Array.isArray(m?.reasoningEfforts) ? m.reasoningEfforts : [])
          return raw.map((e) => (typeof e === 'string' ? { id: e, name: e } : (e?.id ? { id: String(e.id), name: String(e.name || e.id) } : null))).filter(Boolean)
        }
        const mapModel = (m) => ({
          id: m.id,
          name: m.name || m.id,
          reasoningEfforts: effortsOf(m),
          defaultEffort: typeof m?.reasoning?.defaultEffort === 'string' ? m.reasoning.defaultEffort : '',
        })
        const extList = Array.isArray(catalogAgents) ? catalogAgents : []
        const extIds = new Set([nativeProviderId, ...extList.map((a) => a.provider)].filter(Boolean))
        const nativeGroups = (Array.isArray(catalogNativeGroups) ? catalogNativeGroups : [])
          .filter((g) => g?.id && !extIds.has(g.id) && Array.isArray(g.models) && g.models.length > 0)
          .map((g) => ({
            id: g.id,
            name: g.name || g.id,
            models: g.models.filter((m) => m?.id).map(mapModel),
          }))
        const nativeProviderSet = new Set(nativeGroups.map((g) => g.id))
        const providersList = [
          { key: 'dsh', label: 'DSH 宿主本体', isDsh: true, nativeGroups, models: [] },
        ]
        const seen = new Set(['dsh'])
        for (const a of extList) {
          const pid = a.provider || a.id
          if (!pid || seen.has(pid)) continue
          seen.add(pid)
          providersList.push({
            key: pid,
            label: a.label || a.name || pid,
            isDsh: false,
            models: (Array.isArray(a.models) ? a.models : []).filter((m) => m?.id).map(mapModel),
          })
        }
        // Fallback: include any configured ACP entries from `/providers` even before `/agents` finishes.
        for (const p of (providers?.providers ?? [])) {
          if (!p?.id || seen.has(p.id) || p.enabled === false) continue
          seen.add(p.id)
          providersList.push({
            key: p.id,
            label: p.displayName || p.name || p.id,
            isDsh: false,
            models: (Array.isArray(p.status?.models) ? p.status.models : []).filter((m) => m?.id).map(mapModel),
          })
        }
        return { providersList, nativeProviderSet }
      })()

      const routePickerRow = (roleKey, label) => {
        const entry = prefs.defaultRoutingPolicy?.[roleKey] ?? { provider: 'dsh', model: '', reasoningEffort: '' }
        const rawProv = String(entry.provider || 'dsh').trim() || 'dsh'
        const rawModel = String(entry.model || '').trim()
        const rawEffort = String(entry.reasoningEffort || '').trim()
        const isNativeSub = rawProv !== 'dsh' && routeCatalog.nativeProviderSet.has(rawProv)
        const selectedAgentKey = isNativeSub ? 'dsh' : rawProv
        const matched = routeCatalog.providersList.find((p) => p.key === selectedAgentKey) || null
        const isDsh = selectedAgentKey === 'dsh'
        const selectedModelVal = isDsh ? (isNativeSub && rawModel ? `${rawProv}::${rawModel}` : '') : rawModel
        const activeModelMeta = isDsh
          ? (matched?.nativeGroups ?? []).find((g) => g.id === rawProv)?.models?.find((m) => m.id === rawModel) || null
          : ((matched?.models ?? []).find((m) => m.id === rawModel) || (!rawModel ? (matched?.models?.[0] ?? null) : null))
        const effortOptions = activeModelMeta?.reasoningEfforts ?? []
        const defaultEffort = activeModelMeta?.defaultEffort || ''
        const validEffortVal = effortOptions.some((e) => e.id === rawEffort) ? rawEffort : ''
        const hasCurrentModel = !selectedModelVal || (isDsh
          ? (matched?.nativeGroups ?? []).some((g) => g.id === rawProv && g.models.some((m) => m.id === rawModel))
          : (matched?.models ?? []).some((m) => m.id === rawModel))
        const updateRole = (patch) => updatePref('defaultRoutingPolicy', {
          ...prefs.defaultRoutingPolicy,
          [roleKey]: { ...entry, ...patch },
          ...(roleKey === 'implementer' ? { worker: { ...entry, ...patch } } : {}),
        })
        return h('div', { style: { display: 'grid', gridTemplateColumns: '92px minmax(120px, 1fr) minmax(130px, 1.2fr) minmax(96px, 0.85fr)', gap: '8px', alignItems: 'center' } },
          h('span', { className: 'dshdm-label', style: { margin: 0, whiteSpace: 'nowrap' } }, label),
          h('select', {
            className: 'dshdm-input',
            disabled: saving,
            'aria-label': `${label} 智能体提供方`,
            value: selectedAgentKey,
            onChange: (e) => {
              const nextKey = e.target.value
              if (nextKey === 'dsh') {
                updateRole({ provider: 'dsh', model: '', reasoningEffort: '' })
              } else {
                const target = routeCatalog.providersList.find((p) => p.key === nextKey)
                const first = target?.models?.[0] ?? null
                updateRole({ provider: nextKey, model: first?.id ?? '', reasoningEffort: first?.defaultEffort || '' })
              }
            },
          },
          routeCatalog.providersList.map((p) => h('option', { key: p.key, value: p.key }, p.label)),
          !matched ? h('option', { value: selectedAgentKey }, `${selectedAgentKey}（自定义）`) : null),
          h('select', {
            className: 'dshdm-input',
            disabled: saving,
            'aria-label': `${label} 模型`,
            value: selectedModelVal,
            onChange: (e) => {
              const val = e.target.value
              if (isDsh) {
                if (!val) { updateRole({ provider: 'dsh', model: '', reasoningEffort: '' }); return }
                const sep = val.indexOf('::')
                if (sep > 0) {
                  const np = val.slice(0, sep)
                  const nm = val.slice(sep + 2)
                  const mm = (matched?.nativeGroups ?? []).find((g) => g.id === np)?.models?.find((m) => m.id === nm)
                  const keep = mm?.reasoningEfforts?.some((ef) => ef.id === rawEffort) ? rawEffort : (mm?.defaultEffort || '')
                  updateRole({ provider: np, model: nm, reasoningEffort: keep })
                }
              } else {
                const mm = (matched?.models ?? []).find((m) => m.id === val)
                const keep = mm?.reasoningEfforts?.some((ef) => ef.id === rawEffort) ? rawEffort : (mm?.defaultEffort || '')
                updateRole({ provider: selectedAgentKey, model: val, reasoningEffort: keep })
              }
            },
          },
          isDsh
            ? [
                h('option', { key: '__default__', value: '' }, '跟随 DSH 默认模型'),
                ...(matched?.nativeGroups ?? []).map((g) => h('optgroup', { key: g.id, label: g.name },
                  g.models.map((m) => h('option', { key: `${g.id}::${m.id}`, value: `${g.id}::${m.id}` }, m.name)))),
              ]
            : [
                h('option', { key: '__default__', value: '' }, matched?.models?.length ? '使用该智能体默认模型' : '默认模型（暂无缓存列表）'),
                ...(matched?.models ?? []).map((m) => h('option', { key: m.id, value: m.id }, m.name)),
              ],
          !hasCurrentModel ? h('option', { value: selectedModelVal }, isDsh ? `${rawProv} · ${rawModel}` : rawModel) : null),
          h('select', {
            className: 'dshdm-input',
            disabled: saving || effortOptions.length === 0,
            'aria-label': `${label} 思考强度`,
            title: effortOptions.length > 0 ? '选择默认思考强度' : '当前模型不支持切换思考强度',
            value: validEffortVal,
            onChange: (e) => updateRole({ reasoningEffort: e.target.value }),
          },
          h('option', { value: '' }, effortOptions.length > 0 ? (defaultEffort ? `默认 (${defaultEffort})` : '跟随默认') : '默认强度'),
          effortOptions.map((ef) => h('option', { key: ef.id, value: ef.id }, ef.name || ef.id))))
      }

      const orchestrationPane = h('div', { className: 'dshdm-group' },
        card('orch-playbook', t('orch.playbookTitle'), h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
          prefCheckbox(t('orch.autoGeneratePlaybook'), prefs.autoGeneratePlaybook, (v) => updatePref('autoGeneratePlaybook', v), {
            key: 'autoGeneratePlaybook',
            desc: '主决策节点拆分任务时，自动把每个子任务的目标、允许修改的文件范围、步骤与验收标准写成 .md 手册文件，并维护总览索引 INDEX.md。',
            tip: '建议开启，方便你在画布右侧或外部编辑器直接审查、修改后再批准执行。',
          }),
          h('div', { className: 'dshdm-grid' },
            field(t('orch.storageMode'), h('select', {
              className: 'dshdm-input',
              'data-playbook-storage-mode': 'true',
              disabled: saving,
              value: prefs.playbookStorageMode,
              onChange: (e) => {
                const mode = e.target.value
                setPrefsEdited(true)
                mark(() => setPrefs((cur) => ({
                  ...cur,
                  playbookStorageMode: mode,
                  obsidianCompatFormat: mode === 'obsidian' ? true : cur.obsidianCompatFormat,
                })))
              },
            },
              h('option', { value: 'workspace' }, t('orch.modeWorkspace')),
              h('option', { value: 'custom' }, t('orch.modeCustom')),
              h('option', { value: 'obsidian' }, t('orch.modeObsidian'))),
            null, {
              key: 'playbookStorageMode',
              desc: '决定各项目编排手册默认存放在哪里：存在各自项目工作区内、集中存在某个自定义目录，或存入本机 Obsidian Vault。',
              tip: '默认「项目内目录」开箱即用且跟项目代码绑定；习惯用 Obsidian 管理知识库时可切换到 Obsidian Vault。',
            }),
            prefs.playbookStorageMode === 'workspace'
              ? textField(t('orch.relativeDir'), prefs.playbookRelativeDir, (v) => updatePref('playbookRelativeDir', v), null, '.demiurge/orchestration', {
                key: 'playbookRelativeDir',
                desc: '在每个项目工作区根目录下存放 Markdown 手册的相对子目录路径。',
                tip: '保持默认 .demiurge/orchestration 即可；如果不希望提交到 Git，可将其加入 .gitignore。',
              })
              : null,
            prefs.playbookStorageMode === 'custom'
              ? textField(t('orch.baseDir'), prefs.playbookBaseDir, (v) => updatePref('playbookBaseDir', v), null, '/path/to/playbooks', {
                key: 'playbookBaseDir',
                desc: '统一存放所有项目手册的绝对目录路径，插件会在其下按项目名自动分文件夹。',
                tip: '适合希望把所有项目的方案集中归档在同一个云盘/笔记目录的用户。',
              })
              : null),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
            button(obsidianLoading ? t('orch.obsidianDetecting') : t('orch.obsidianDetect'), 'secondary', {
              disabled: obsidianLoading,
              onClick: detectObsidianNow,
            }),
            obsidianInfo
              ? h('span', { className: 'dshdm-hint', style: { margin: 0 } },
                obsidianInfo.installed
                  ? t('orch.obsidianFound', { count: obsidianInfo.vaults?.length ?? 0 })
                  : t('orch.obsidianNotFound'))
              : null),
          prefs.playbookStorageMode === 'obsidian'
            ? h('div', { className: 'dshdm-grid' },
              obsidianInfo?.vaults?.length > 0
                ? field(t('orch.obsidianVault'), h('select', {
                  className: 'dshdm-input',
                  disabled: saving,
                  value: prefs.obsidianVaultPath || '',
                  onChange: (e) => updatePref('obsidianVaultPath', e.target.value),
                },
                  h('option', { value: '' }, '请选择 Vault'),
                  obsidianInfo.vaults.map((v) => h('option', { key: v.id || v.path, value: v.path }, `${v.name} — ${v.path}`))),
                null, {
                  key: 'obsidianVaultPath',
                  desc: '自动从本机 Obsidian 配置读取到的知识库（Vault）路径。',
                  tip: '选择你日常管理研发项目的 Vault 即可，后续各项目也可在画布里单独覆盖。',
                })
                : textField(t('orch.obsidianVault'), prefs.obsidianVaultPath, (v) => updatePref('obsidianVaultPath', v), null, '填入 Vault 绝对路径或先点击上方检测', {
                  key: 'obsidianVaultPath',
                  desc: 'Obsidian Vault 根目录的绝对路径。',
                  tip: '先点上方「检测本机 Obsidian」可自动识别下拉列表，无需手敲路径。',
                }),
              textField(t('orch.obsidianSubdir'), prefs.obsidianSubdir, (v) => updatePref('obsidianSubdir', v), null, 'Demiurge', {
                key: 'obsidianSubdir',
                desc: '在选定 Obsidian Vault 内专门用来归档编排手册的子文件夹名称。',
                tip: '默认 Demiurge，与你的其他手写笔记保持隔离、整洁不混杂。',
              }))
            : null,
          prefCheckbox(t('orch.obsidianCompat'), prefs.obsidianCompatFormat, (v) => updatePref('obsidianCompatFormat', v), {
            key: 'obsidianCompatFormat',
            desc: '开启后手册顶部写入 YAML frontmatter 属性并用 [[双向链接]] 串联节点；关闭则生成标准纯 Markdown 和相对链接。',
            tip: '用 Obsidian 查看建议开启；仅用普通编辑器或 GitHub 阅读保持关闭更清爽。',
          }),
          prefCheckbox(t('orch.autoMigratePlaybooks'), autoMigratePlaybooks, (v) => setAutoMigratePlaybooks(v), {
            key: 'autoMigratePlaybooks',
            desc: '更换默认保存位置并点击保存时，自动将所有跟随全局设置的旧目录 .md/.json 手册复制到新位置并更新画布引用路径。',
            tip: '建议保持勾选；迁移默认保留原文件作为备份，同名不同内容不会覆盖。',
          }),
          migrateStatus ? h('p', { className: 'dshdm-hint', role: 'status', style: { margin: 0 } }, migrateStatus) : null)),

        card('orch-defaults', t('orch.defaultsTitle'), h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } },
          h('div', { className: 'dshdm-grid' },
            field(t('orch.defaultMode'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: prefs.defaultAutomationMode,
              onChange: (e) => updatePref('defaultAutomationMode', e.target.value),
            },
              h('option', { value: 'manual' }, '手动'),
              h('option', { value: 'semi_auto' }, '审批建点'),
              h('option', { value: 'full_auto' }, '全自动')),
            null, {
              key: 'defaultAutomationMode',
              desc: '新项目画布的默认编排控制级别：手动（自己建节点连线）、审批建点（主决策出草稿卡片，逐个审核再跑）、全自动（直接建点并启动）。',
              tip: '推荐「审批建点」，既能省去手建节点的麻烦，又能在消耗 Token 前核对分工和模型。',
            }),
            field(t('orch.defaultReviewPolicy'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: prefs.defaultReviewPolicy,
              onChange: (e) => updatePref('defaultReviewPolicy', e.target.value),
            },
              h('option', { value: 'lead_direct' }, t('orch.reviewLeadDirect')),
              h('option', { value: 'auto_by_scale' }, t('orch.reviewAutoScale')),
              h('option', { value: 'always_reviewer' }, t('orch.reviewAlways'))),
            null, {
              key: 'defaultReviewPolicy',
              desc: '控制执行节点完成后是由主决策会话直接汇总验收，还是额外建立独立的审查节点先审一轮再回流。',
              tip: '默认「主决策直接统一验收」既保证全局上下文完整又省去一层转述成本；大型多模块任务可选「按规模自动」。',
            }),
            prefs.defaultReviewPolicy === 'auto_by_scale'
              ? field(t('orch.reviewThreshold'), h('select', {
                className: 'dshdm-input',
                disabled: saving,
                value: String(prefs.autoReviewScaleThreshold),
                onChange: (e) => updatePref('autoReviewScaleThreshold', Number(e.target.value) || 3),
              }, [2, 3, 4, 5, 6, 7, 8].map((n) => h('option', { key: n, value: String(n) }, `${n} 个节点`))), null, {
                key: 'autoReviewScaleThreshold',
                desc: '当审查策略为「按规模自动」时，本轮拆分出的执行节点数达到该值才自动增加独立审查节点。',
                tip: '推荐 3 个节点：1–2 个小任务主决策直审，3 个以上大任务启用独立审查。',
              })
              : null,
            field(t('graph.maxParallel'), h('select', {
              className: 'dshdm-input',
              'data-graph-max-parallel': 'true',
              disabled: saving,
              value: String(graphMaxParallel),
              onChange: (event) => {
                setGraphParallelEdited(true)
                mark(() => setGraphMaxParallel(Math.max(1, Math.min(8, Number(event.target.value) || 3))))
              },
            }, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => h('option', { key: n, value: String(n) }, String(n)))),
            null, {
              key: 'graphMaxParallel',
              desc: '画布同一时刻最多同时运行的执行节点数量；超出上限的节点会显示「排队中」，前序节点完成后自动出队启动。',
              tip: '默认 3 兼顾速度与内存占用；机器内存充裕且多用远程 API 时可调至 4–6。',
            }),
            field(t('orch.defaultMaxRounds'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: String(prefs.defaultMaxRounds ?? 3),
              onChange: (e) => {
                const v = Number(e.target.value)
                updatePref('defaultMaxRounds', Number.isFinite(v) && v === 0 ? 0 : (v || 3))
              },
            },
            [1, 2, 3, 4, 5, 6, 8, 10].map((n) => h('option', { key: n, value: String(n) }, `${n} 轮`)),
            h('option', { key: '0', value: '0' }, '不限轮次（无进展自动暂停）')), null, {
              key: 'defaultMaxRounds',
              desc: '闭环编排「执行 → 验收 → 返工」最多自动回流的轮次上限；选「不限轮次」会在连续 2 轮审查问题无收敛（或达 20 轮安全底线）时自动暂停。',
              tip: '推荐 3 轮，既能完成多轮收敛又避免棘手问题死循环烧费用。',
            }),
            field(t('orch.defaultMaxAutoNodes'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: String(prefs.defaultMaxAutoNodes),
              onChange: (e) => updatePref('defaultMaxAutoNodes', Number(e.target.value) || 5),
            }, [1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => h('option', { key: n, value: String(n) }, `${n} 个节点`))), null, {
              key: 'defaultMaxAutoNodes',
              desc: '全自动模式下单次规划最多允许自动创建的新会话数量；超出上限会自动降级为画布草稿卡片，等你逐个审批。',
              tip: '推荐 5 个，防止主决策一次性拆出过多节点失控。',
            }),
            field(t('orch.defaultIsolation'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: prefs.defaultIsolation,
              onChange: (e) => updatePref('defaultIsolation', e.target.value),
            },
              h('option', { value: 'shared' }, 'shared（共享目录）'),
              h('option', { value: 'worktree' }, 'worktree（独立工作树）')),
            null, {
              key: 'defaultIsolation',
              desc: '决定新建执行节点是在当前项目目录直接读写（shared），还是创建独立 Git Worktree 隔离改动（worktree）。',
              tip: '日常协作且文件分工明确选 shared 最轻量；多个节点要同时大改同一代码库且用 Git 管理时选 worktree 防冲突。',
            }),
            field(t('orch.autoNudgeLimit'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: String(prefs.autoNudgeLimit),
              onChange: (e) => updatePref('autoNudgeLimit', Number(e.target.value)),
            },
              h('option', { value: '0' }, '0（关闭自动提醒）'),
              h('option', { value: '1' }, '1 次（推荐）'),
              h('option', { value: '2' }, '2 次')),
            null, {
              key: 'autoNudgeLimit',
              desc: '当小模型跑完一轮但忘记调用交接工具或输出交接块时，系统自动发一条极短提醒追要交接的最多重试次数。',
              tip: '推荐 1 次，能解决绝大多数小模型忘交接卡流程的问题，同时不会反复骚扰。',
            })),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle, rgba(128,128,128,0.18))' } },
            h('span', { className: 'dshdm-label dshdm-labelRow' },
              h('span', null, t('orch.defaultRouting')),
              helpIcon({
                key: 'defaultRoutingPolicy',
                desc: '为「主决策 / 执行 / 审查」三类角色预设全局默认智能体与模型分层，新项目画布会自动套用。',
                tip: '推荐「强模型做主决策与审查 + 高性价比快速模型做执行」，兼顾任务质量与费用控制。',
              })),
            helpPanel({
              key: 'defaultRoutingPolicy',
              desc: '为「主决策 / 执行 / 审查」三类角色预设全局默认智能体与模型分层，新项目画布会自动套用。',
              tip: '推荐「强模型做主决策与审查 + 高性价比快速模型做执行」，兼顾任务质量与费用控制。',
            }),
            h('div', { style: { display: 'grid', gridTemplateColumns: '92px minmax(120px, 1fr) minmax(130px, 1.2fr) minmax(96px, 0.85fr)', gap: '8px', fontSize: '11px', opacity: 0.65, padding: '0 2px' } },
              h('span', null, '角色'),
              h('span', null, '智能体提供方'),
              h('span', null, '模型'),
              h('span', null, '思考强度')),
            routePickerRow('decision', t('orch.roleDecision')),
            routePickerRow('architect', t('orch.roleArchitect')),
            routePickerRow('implementer', t('orch.roleImplementer')),
            routePickerRow('researcher', t('orch.roleResearcher')),
            routePickerRow('tester', t('orch.roleTester')),
            routePickerRow('reviewer', t('orch.roleReviewer')),
            routePickerRow('general', t('orch.roleGeneral'))))),

        card('orch-memory', t('orch.memoryTitle'), h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          prefCheckbox(t('orch.projectMemoryEnabled'), prefs.projectMemoryEnabled, (v) => updatePref('projectMemoryEnabled', v), {
            key: 'projectMemoryEnabled',
            desc: '在项目根目录维护精简热记忆 PROJECT_MEMORY.md（所有智能体都能直接读到），同时在手册目录下维护各会话隔离流水 sessions/ 与总览 CHANGELOG.md。',
            tip: '建议开启，可大幅减少跨会话/跨天恢复上下文的重复沟通；不会未经允许覆盖已存在的根目录文件。',
          }),
          h('div', { className: 'dshdm-grid' },
            field(t('orch.memoryAutoCapture'), h('select', {
              className: 'dshdm-input',
              'data-memory-auto-capture': 'true',
              disabled: saving || !prefs.projectMemoryEnabled,
              value: prefs.memoryAutoCapture,
              onChange: (e) => updatePref('memoryAutoCapture', e.target.value),
            },
              h('option', { value: 'changes_only' }, t('orch.memoryCaptureChanges')),
              h('option', { value: 'all_turns' }, t('orch.memoryCaptureAll')),
              h('option', { value: 'off' }, t('orch.memoryCaptureOff'))),
            null, {
              key: 'memoryAutoCapture',
              desc: '由插件后端自动监听项目内任意会话（含普通单会话、画布节点及外部 Codex/ACP）结束事件，把改过的文件、命令结果与摘要写入 sessions/<sid>.md 与 CHANGELOG.md，避免模型忘记录。',
              tip: '推荐「仅记录有文件/命令改动或交接的轮次」，既保证零遗漏又不会把纯闲聊刷屏记进去。',
            })),
          prefCheckbox(t('orch.useAgentsMdRules'), prefs.useAgentsMdRules, (v) => updatePref('useAgentsMdRules', v), {
            key: 'useAgentsMdRules',
            desc: '自动读取项目根目录的 AGENTS.md（或 agents.md）并作为规则约束同步注入当前会话及外部 Codex / ACP，确保所有智能体遵守同一套项目工作指令与归档口径。',
            tip: '建议开启；若某项目尚未建 AGENTS.md，可在画布「路由与手册」弹窗一键初始化模板。',
          }),
          prefCheckbox(t('orch.handoffIncludeProjectMemory'), prefs.handoffIncludeProjectMemory, (v) => updatePref('handoffIncludeProjectMemory', v), {
            key: 'handoffIncludeProjectMemory',
            desc: '在同一会话切换智能体（如 DSH → Codex / ACP）时，在状态锚点内自动附带根目录 PROJECT_MEMORY.md 摘要，防止新智能体丢掉项目全局约束。',
            tip: '建议保持开启，配合 32K 交接预算可最大化保障切换后的任务质量。',
          }))),

        card('orch-handoff', t('orch.handoffTitle'), h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          h('div', { className: 'dshdm-grid' },
            field(t('orch.handoffTokenCap'), h('select', {
              className: 'dshdm-input',
              disabled: saving,
              value: String(prefs.handoffTokenCap),
              onChange: (e) => {
                const nextTc = Number(e.target.value) || 32000
                setPrefsEdited(true)
                mark(() => setPrefs((cur) => ({
                  ...cur,
                  handoffTokenCap: nextTc,
                  handoffByteCap: cur.handoffByteCapAuto ? Math.max(64000, nextTc * 6) : cur.handoffByteCap,
                })))
              },
            }, [8000, 16000, 32000, 64000].map((n) => h('option', { key: n, value: String(n) }, `${n / 1000}K tokens${n === 32000 ? '（推荐）' : ''}`))), null, {
              key: 'handoffTokenCap',
              desc: '在同一会话里中途切换智能体（如 DSH → Codex / ACP）时，最多把多少历史对话 Token 注入给新智能体；超出部分会自动归档并落盘为本地只读文件，供外部 CLI 直接读取找回。',
              tip: '质量优先推荐 32K（长研发对话可选 64K）；普通短对话 16K 足够。',
            }),
            field(t('orch.handoffByteCap'), h('input', {
              type: 'number',
              className: 'dshdm-input',
              disabled: saving || prefs.handoffByteCapAuto,
              value: String(prefs.handoffByteCapAuto ? Math.max(64000, prefs.handoffTokenCap * 6) : prefs.handoffByteCap),
              onChange: (e) => updatePref('handoffByteCap', Math.max(4000, Number(e.target.value) || 192000)),
            }), null, {
              key: 'handoffByteCap',
              desc: '与 Token 上限配合的 UTF-8 字节硬上限（中文约 3 字节/字），实际取两者中较小值。',
              tip: '建议开启下方自动联动（按 6 字节/token 计算，32K 对应 192,000 字节），防止中文会话被字节上限提前腰斩。',
            })),
          prefCheckbox(t('orch.handoffByteCapAuto'), prefs.handoffByteCapAuto, (v) => {
            setPrefsEdited(true)
            mark(() => setPrefs((cur) => ({
              ...cur,
              handoffByteCapAuto: v,
              handoffByteCap: v ? Math.max(64000, cur.handoffTokenCap * 6) : cur.handoffByteCap,
            })))
          }, {
            key: 'handoffByteCapAuto',
            desc: '开启后字节上限会自动按「Token 上限 × 6」计算，解决中文 UTF-8 字节偏多导致 32K/64K 实际被旧版 64KB 截断的问题。',
            tip: '强烈建议开启；仅需手动精细限流字节时再关闭。',
          }),
          prefCheckbox(t('orch.handoffStateSnapshot'), prefs.handoffStateSnapshot, (v) => updatePref('handoffStateSnapshot', v), {
            key: 'handoffStateSnapshot',
            desc: '切换智能体时，自动提取并附带一段紧凑状态锚点（已改文件、最近命令成败、最新待办及实时 Git 工作区变更摘要），确保新智能体不会基于过时记忆重复返工。',
            tip: '强烈建议保持开启，对切换后的任务连续性提升非常明显且占用极小。',
          }),
          prefCheckbox(t('orch.forwardDynamicSystem'), prefs.forwardDynamicSystemPrompt, (v) => updatePref('forwardDynamicSystemPrompt', v), {
            key: 'forwardDynamicSystemPrompt',
            desc: '切换到 Codex / ACP 时，把宿主动态注入的项目编排角色职责、关联会话说明等上下文同步透传过去（按内容哈希去重，仅首次或变更时发送一次）。',
            tip: '建议保持开启，否则切换到外部 CLI 后模型会丢失画布角色和交接协议约束。',
          }),
          prefCheckbox(t('orch.liveSteer'), prefs.liveSteer, (v) => updatePref('liveSteer', v), {
            key: 'liveSteer',
            desc: '外部 ACP 智能体正在执行长任务时，你中途发出的新指示会立刻插队送达正在运行的回合，无需等本轮全部跑完。',
            tip: '建议保持开启，方便随时纠偏。',
          }),
          prefCheckbox(t('orch.accountAccess'), prefs.accountAccess, (v) => updatePref('accountAccess', v), {
            key: 'accountAccess',
            desc: '允许插件定时读取 Codex / MiniMax / OpenCode 等账户的剩余额度，并在输入框下方展示配额徽章。',
            tip: '建议开启，方便随时掌握外部额度消耗；如不想后台拉取配额可关闭。',
          }))),

        card('orch-perf', t('orch.perfTitle'), h('div', { className: 'dshdm-grid' },
          field(t('orch.acpIdleShutdown'), h('select', {
            className: 'dshdm-input',
            disabled: saving,
            value: String(prefs.acpIdleShutdownMs),
            onChange: (e) => updatePref('acpIdleShutdownMs', Number(e.target.value)),
          },
            h('option', { value: '180000' }, '3 分钟'),
            h('option', { value: '600000' }, '10 分钟（默认）'),
            h('option', { value: '1800000' }, '30 分钟'),
            h('option', { value: '0' }, '永不关闭')),
          null, {
            key: 'acpIdleShutdownMs',
            desc: '外部 ACP 子进程连续闲置这么久后自动退出释放内存，下次发消息时会自动拉起并续接历史，不会丢失对话。',
            tip: '默认 10 分钟；内存紧张可调 3 分钟，频繁来回切换希望零冷启动延迟可调 30 分钟。',
          }),
          field(t('orch.turnTimeout'), h('select', {
            className: 'dshdm-input',
            disabled: saving,
            value: String(prefs.turnTimeoutMs),
            onChange: (e) => updatePref('turnTimeoutMs', Number(e.target.value)),
          },
            h('option', { value: '300000' }, '5 分钟'),
            h('option', { value: '600000' }, '10 分钟（默认）'),
            h('option', { value: '1200000' }, '20 分钟'),
            h('option', { value: '1800000' }, '30 分钟')),
          null, {
            key: 'turnTimeoutMs',
            desc: '外部智能体单轮回答/工具执行的最长允许时间，超时会自动中止防止永久挂起。',
            tip: '常规代码开发 10 分钟足够；如果经常跑大型全量测试或科研仿真，建议调至 20–30 分钟。',
          }),
          field(t('orch.idleTimeout'), h('select', {
            className: 'dshdm-input',
            disabled: saving,
            value: String(prefs.idleTimeoutMs),
            onChange: (e) => updatePref('idleTimeoutMs', Number(e.target.value)),
          },
            h('option', { value: '60000' }, '1 分钟'),
            h('option', { value: '120000' }, '2 分钟（默认）'),
            h('option', { value: '300000' }, '5 分钟'),
            h('option', { value: '600000' }, '10 分钟')),
          null, {
            key: 'idleTimeoutMs',
            desc: '流式输出期间如果连续这么久既没有新文字也没有任何工具活动，就判定连接假死并中止本轮。',
            tip: '默认 2 分钟；若使用超长思考推理模型或慢速代理网络，建议调到 5 分钟。',
          }),
          field(t('orch.hostHeapGuard'), h('input', {
            type: 'number',
            className: 'dshdm-input',
            disabled: saving,
            value: String(prefs.hostHeapGuardMb),
            onChange: (e) => updatePref('hostHeapGuardMb', Math.max(0, Math.round(Number(e.target.value) || 0))),
          }), null, {
            key: 'hostHeapGuardMb',
            desc: 'Electron 宿主进程 V8 堆内存安全阈值（单位 MB）。超过该值时拒绝再启动新的 Codex 回合，防止整个 DSH 直接内存溢出闪退；填 0 表示关闭保护。',
            tip: '16 GB 及以上内存电脑保持默认 3072 MB（3 GB）即可，8 GB 内存可适当调低至 2048 MB。',
          }))))

      return h('section', {
        'data-demiurge-settings': tab,
        'data-mcp-active': tab === 'mcp' ? 'true' : 'false',
        className: `dshdm-section${tab === 'mcp' || tab === 'logs' || tab === 'scope' ? ' dshdm-section--mcp' : ''}`,
      },
        h('div', { className: 'dshdm-header dshdm-header--sticky' },
          h('h3', { className: 'dshdm-title' }, t(tab === 'mcp' ? 'mcp.title' : tab === 'orchestration' ? 'orch.title' : tab === 'scope' ? 'scope.title' : tab === 'logs' ? 'logs.title' : 'providers.title')),
          h('div', { className: 'dshdm-tabs', role: 'tablist' },
            tabButton('providers', t('providers.title')),
            tabButton('mcp', t('tabs.mcp')),
            tabButton('scope', t('tabs.scope')),
            tabButton('orchestration', t('tabs.orchestration')),
            tabButton('logs', t('tabs.logs'))),
          h('span', { style: { flex: 1 } }),
          (tab === 'providers' || tab === 'orchestration') && status === 'saved' ? h('span', { role: 'status', className: 'dshdm-notice', 'data-tone': 'success' }, t('settings.saved')) : null,
          (tab === 'providers' || tab === 'orchestration') && status === 'error' ? h('span', { role: 'alert', className: 'dshdm-notice', 'data-tone': 'error' }, t('settings.error')) : null,
          (tab === 'providers' || tab === 'orchestration' || dirty) ? button(saving ? t('settings.saving') : t('settings.save'), 'primary', {
            // Always clickable while the namespace is writable: pressing it
            // without edits still writes the current values, which is how a
            // stale draft gets repaired.
            disabled: saving || !snapshot.writable,
            onClick: save,
          }) : null),
        h('p', { className: 'dshdm-intro' }, t(tab === 'mcp'
          ? 'mcp.hint'
          : tab === 'orchestration'
            ? 'orch.hint'
            : tab === 'scope'
              ? 'scope.hint'
              : tab === 'logs'
                ? 'logs.hint'
                : 'providers.hint')),
        tab === 'mcp'
          ? mcpPane
          : tab === 'scope'
            ? h(DemiurgeContextScopePane, null)
            : tab === 'orchestration'
              ? orchestrationPane
              : tab === 'logs'
                ? h(DemiurgeLogsPane, null)
                : h('div', { className: 'dshdm-group' },
                providerStrip,
                codex.enabled && nativeEdited ? h('p', { className: 'dshdm-hint', role: 'status' }, t('providers.saveFirst')) : null,
                activeId === nativeId ? codexPane : agentPane,
                activeId ? modelsPane(activeId) : null))
    }

    const dshdmButton = (label, variant, props) => h('button', {
      type: 'button',
      className: 'dshdm-button',
      'data-variant': variant,
      ...props,
    }, label)

    function DemiurgeContextScopePane() {
      const button = dshdmButton
      const [selectedPath, setSelectedPath] = useState('')
      const [subTab, setSubTab] = useState('skills')
      const [search, setSearch] = useState('')
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [err, setErr] = useState('')

      const fmtTok = (n) => {
        const v = Number(n) || 0
        if (v >= 1000) return `≈${(v / 1000).toFixed(1)}K tok`
        return `≈${v} tok`
      }

      const load = async (targetPath = selectedPath) => {
        setLoading(true); setErr('')
        try {
          const qs = new URLSearchParams()
          if (targetPath) qs.set('projectPath', targetPath)
          const res = await fetch(`/api/demiurge/context-scope?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          setData(json)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setLoading(false)
        }
      }

      useEffect(() => { void load(selectedPath) }, [selectedPath])

      const postScope = async (payload, okMsg = '已热生效（无需重启）') => {
        setBusy(true); setErr(''); setNotice('')
        try {
          const res = await fetch('/api/demiurge/context-scope', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(payload),
          })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          setData(json)
          setNotice(okMsg)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const isProject = Boolean(selectedPath && data?.selectedProject)
      const pPolicy = data?.selectedProject?.policy || null
      const gPolicy = data?.globalPolicy || { skills: { enabledSources: {}, skillOverrides: {} }, mcp: { disabledServers: [] } }
      const skills = Array.isArray(data?.skills) ? data.skills : []
      const mcps = Array.isArray(data?.mcpServers) ? data.mcpServers : []
      const roots = Array.isArray(data?.skillRoots) ? data.skillRoots : []
      const budget = data?.tokenBudget || { enabledTokens: 0, savedTokens: 0, enabledSkillCount: 0, totalSkillCount: 0, enabledMcpCount: 0, totalMcpCount: 0 }
      const q = search.trim().toLowerCase()

      const filteredSkills = skills.filter((s) => !q || `${s.name} ${s.sourceLabel} ${s.description}`.toLowerCase().includes(q))
      const filteredMcps = mcps.filter((m) => !q || `${m.name} ${m.originLabel} ${(m.toolNames || []).join(' ')}`.toLowerCase().includes(q))

      const setProjectSkillMode = (mode) => {
        if (!isProject) return
        const prev = pPolicy?.skills || { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] }
        let enabledSkillKeys = [...(prev.enabledSkillKeys || [])]
        if (mode === 'allowlist' && enabledSkillKeys.length === 0) {
          // Default to project-local skills first (or currently enabled skills) for fast token saving.
          const projLocal = skills.filter((s) => s.scope === 'project' && s.enabled).map((s) => s.key)
          enabledSkillKeys = projLocal.length > 0 ? projLocal : skills.filter((s) => s.enabled).map((s) => s.key)
        }
        void postScope({
          action: 'update-project',
          projectPath: selectedPath,
          workspaceId: data?.selectedProject?.workspaceId || null,
          title: data?.selectedProject?.title || '',
          skills: { ...prev, mode, enabledSkillKeys },
        }, `本项目技能策略已切换为「${mode === 'allowlist' ? '白名单精简' : (mode === 'denylist' ? '黑名单排除' : '跟随全局')}」`)
      }

      const setProjectMcpMode = (mode) => {
        if (!isProject) return
        const prev = pPolicy?.mcp || { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] }
        let enabledServerIds = [...(prev.enabledServerIds || [])]
        if (mode === 'allowlist' && enabledServerIds.length === 0) {
          enabledServerIds = mcps.filter((m) => m.enabled).map((m) => m.id)
        }
        void postScope({
          action: 'update-project',
          projectPath: selectedPath,
          workspaceId: data?.selectedProject?.workspaceId || null,
          title: data?.selectedProject?.title || '',
          mcp: { ...prev, mode, enabledServerIds },
        }, `本项目 MCP 策略已切换为「${mode === 'allowlist' ? '白名单精简' : (mode === 'denylist' ? '黑名单排除' : '跟随全局')}」`)
      }

      const toggleSkill = (skill) => {
        const nextEnabled = !skill.enabled
        if (!isProject) {
          void postScope({
            action: 'update-global',
            skills: { skillOverrides: { [skill.key]: nextEnabled } },
          }, `${nextEnabled ? '已全局启用' : '已全局屏蔽'}技能「${skill.name}」`)
          return
        }
        const cur = pPolicy?.skills || { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] }
        const mode = cur.mode === 'inherit' ? 'denylist' : cur.mode
        let enabledKeys = new Set(cur.enabledSkillKeys || [])
        let disabledKeys = new Set(cur.disabledSkillKeys || [])
        if (mode === 'allowlist') {
          if (nextEnabled) enabledKeys.add(skill.key)
          else enabledKeys.delete(skill.key)
        } else {
          if (nextEnabled) {
            disabledKeys.delete(skill.key)
            if (!skill.globalEnabled) enabledKeys.add(skill.key)
          } else {
            enabledKeys.delete(skill.key)
            disabledKeys.add(skill.key)
          }
        }
        void postScope({
          action: 'update-project',
          projectPath: selectedPath,
          workspaceId: data?.selectedProject?.workspaceId || null,
          title: data?.selectedProject?.title || '',
          skills: { mode, enabledSkillKeys: [...enabledKeys], disabledSkillKeys: [...disabledKeys] },
        }, `${nextEnabled ? '已在本项目启用' : '已在本项目屏蔽'}技能「${skill.name}」`)
      }

      const toggleMcp = (srv) => {
        const nextEnabled = !srv.enabled
        if (!isProject) {
          const disabledSet = new Set(gPolicy.mcp?.disabledServers || [])
          if (nextEnabled) disabledSet.delete(srv.id)
          else disabledSet.add(srv.id)
          void postScope({
            action: 'update-global',
            mcp: { disabledServers: [...disabledSet] },
          }, `${nextEnabled ? '已全局启用' : '已全局屏蔽'} MCP「${srv.name}」`)
          return
        }
        const cur = pPolicy?.mcp || { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] }
        const mode = cur.mode === 'inherit' ? 'denylist' : cur.mode
        let enabledIds = new Set(cur.enabledServerIds || [])
        let disabledIds = new Set(cur.disabledServerIds || [])
        if (mode === 'allowlist') {
          if (nextEnabled) enabledIds.add(srv.id)
          else enabledIds.delete(srv.id)
        } else {
          if (nextEnabled) {
            disabledIds.delete(srv.id)
            if (!srv.globalEnabled) enabledIds.add(srv.id)
          } else {
            enabledIds.delete(srv.id)
            disabledIds.add(srv.id)
          }
        }
        void postScope({
          action: 'update-project',
          projectPath: selectedPath,
          workspaceId: data?.selectedProject?.workspaceId || null,
          title: data?.selectedProject?.title || '',
          mcp: { mode, enabledServerIds: [...enabledIds], disabledServerIds: [...disabledIds] },
        }, `${nextEnabled ? '已在本项目启用' : '已在本项目屏蔽'} MCP「${srv.name}」`)
      }

      const bulkProjectWhitelist = (kind, keys) => {
        if (!isProject) return
        const patch = kind === 'skills'
          ? { skills: { mode: 'allowlist', enabledSkillKeys: keys, disabledSkillKeys: [] } }
          : { mcp: { mode: 'allowlist', enabledServerIds: keys, disabledServerIds: [] } }
        void postScope({
          action: 'update-project',
          projectPath: selectedPath,
          workspaceId: data?.selectedProject?.workspaceId || null,
          title: data?.selectedProject?.title || '',
          ...patch,
        }, '已批量更新本项目白名单并热生效')
      }

      return h('div', { className: 'dshdm-card', style: { padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' } },
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
          h('span', { style: { fontSize: '12px', fontWeight: 600 } }, '作用范围：'),
          h('select', {
            className: 'dshdm-input',
            style: { flex: '1 1 320px', width: 'auto', minWidth: '280px', maxWidth: '100%', height: '30px', padding: '0 8px' },
            value: selectedPath,
            onChange: (e) => setSelectedPath(e.target.value),
          },
          h('option', { value: '' }, '🌐 全局默认策略（所有未单独配置的项目继承）'),
          (data?.projects || []).map((p) => h('option', { key: p.path, value: p.path }, `${p.configured ? '● ' : ''}${p.title} (${p.path})`)),
          ),
          button(loading ? '刷新中…' : '↻ 刷新', 'ghost', { disabled: loading || busy, onClick: () => load(selectedPath) }),
          isProject && data?.selectedProject?.configured ? button('恢复跟随全局', 'ghost', {
            disabled: busy,
            onClick: () => postScope({ action: 'reset-project', projectPath: selectedPath }, '已清除本项目独立配置，恢复跟随全局'),
          }) : null,
        ),
        data?.externalManagerDetected ? h('div', { style: { padding: '8px 10px', borderRadius: '8px', fontSize: '12px', background: 'rgba(245,158,11,.1)', border: '1px solid rgba(217,119,6,.32)', color: '#92400e' } },
          '检测到已安装 @michengai/dsh-skills-manager：全局技能开关交由其管理，本页的「单项目覆写（白名单/黑名单）」会自动以更高优先级热生效且互不冲突。',
        ) : null,
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' } },
          h('div', { style: { padding: '9px 12px', borderRadius: '8px', background: 'var(--dsw-alias-interactive-bg-hover)' } },
            h('div', { style: { fontSize: '11px', opacity: 0.72 } }, '当前常驻上下文估算'),
            h('div', { style: { fontSize: '15px', fontWeight: 700, marginTop: '2px' } }, fmtTok(budget.enabledTokens)),
          ),
          h('div', { style: { padding: '9px 12px', borderRadius: '8px', background: 'rgba(22,163,74,.1)', border: '1px solid rgba(22,163,74,.25)' } },
            h('div', { style: { fontSize: '11px', color: '#15803d' } }, '相比全量加载每轮节省'),
            h('div', { style: { fontSize: '15px', fontWeight: 700, color: '#15803d', marginTop: '2px' } }, fmtTok(budget.savedTokens)),
          ),
          h('div', { style: { padding: '9px 12px', borderRadius: '8px', background: 'var(--dsw-alias-interactive-bg-hover)' } },
            h('div', { style: { fontSize: '11px', opacity: 0.72 } }, '已启用资产'),
            h('div', { style: { fontSize: '14px', fontWeight: 600, marginTop: '2px' } }, `技能 ${budget.enabledSkillCount}/${budget.totalSkillCount} · MCP ${budget.enabledMcpCount}/${budget.totalMcpCount}`),
          ),
        ),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
          h('div', { className: 'dshdm-tabs' },
            h('button', { type: 'button', className: 'dshdm-tab', 'aria-selected': subTab === 'skills' ? 'true' : 'false', onClick: () => setSubTab('skills') }, `技能 Skills (${budget.enabledSkillCount}/${budget.totalSkillCount})`),
            h('button', { type: 'button', className: 'dshdm-tab', 'aria-selected': subTab === 'mcp' ? 'true' : 'false', onClick: () => setSubTab('mcp') }, `MCP 服务器 (${budget.enabledMcpCount}/${budget.totalMcpCount})`),
          ),
          h('input', {
            className: 'dshdm-input',
            style: { flex: 1, minWidth: '160px', height: '28px' },
            placeholder: subTab === 'skills' ? '搜索技能名、来源或简介…' : '搜索 MCP 名称或工具名…',
            value: search,
            onChange: (e) => setSearch(e.target.value),
          }),
        ),
        isProject ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12px' } },
          h('span', { style: { opacity: 0.78 } }, `${subTab === 'skills' ? '技能' : 'MCP'} 加载模式：`),
          h('div', { className: 'dshdm-tabs' },
            [['inherit', '跟随全局'], ['allowlist', '白名单精简（最省 Token）'], ['denylist', '黑名单排除']].map(([mKey, mLabel]) => {
              const curMode = subTab === 'skills' ? (pPolicy?.skills?.mode || 'inherit') : (pPolicy?.mcp?.mode || 'inherit')
              return h('button', {
                key: mKey,
                type: 'button',
                className: 'dshdm-tab',
                'aria-selected': curMode === mKey ? 'true' : 'false',
                disabled: busy,
                onClick: () => (subTab === 'skills' ? setProjectSkillMode(mKey) : setProjectMcpMode(mKey)),
              }, mLabel)
            }),
          ),
          subTab === 'skills' ? h(React.Fragment, null,
            button('清空全部（0 技能）', 'ghost', { disabled: busy, onClick: () => bulkProjectWhitelist('skills', []) }),
            button('仅留项目本地', 'ghost', { disabled: busy, onClick: () => bulkProjectWhitelist('skills', skills.filter((s) => s.scope === 'project').map((s) => s.key)) }),
          ) : button('清空全部（0 MCP）', 'ghost', { disabled: busy, onClick: () => bulkProjectWhitelist('mcp', []) }),
        ) : (subTab === 'skills' && roots.length > 0 ? h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', fontSize: '11.5px' } },
          h('span', { style: { opacity: 0.72 } }, '全局来源总开关：'),
          roots.filter((r) => r.exists || r.native).map((r) => {
            const on = gPolicy.skills?.enabledSources?.[r.key] !== undefined ? Boolean(gPolicy.skills.enabledSources[r.key]) : Boolean(r.native)
            return h('button', {
              key: r.key,
              type: 'button',
              className: 'dshdm-tab',
              'aria-selected': on ? 'true' : 'false',
              style: { border: '.5px solid var(--dsw-alias-border-l4)', opacity: r.exists ? 1 : 0.55 },
              disabled: busy || (data?.externalManagerDetected && !isProject),
              title: `${r.path}（发现 ${r.count} 个技能）`,
              onClick: () => postScope({ action: 'update-global', skills: { enabledSources: { [r.key]: !on } } }, `${!on ? '已开启' : '已关闭'}来源「${r.label}」`),
            }, `${on ? '✓ ' : ''}${r.label} (${r.count})`)
          }),
        ) : null),
        notice ? h('div', { className: 'dshdm-notice', 'data-tone': 'success' }, notice) : null,
        err ? h('div', { className: 'dshdm-notice', 'data-tone': 'error' }, err) : null,
        subTab === 'skills'
          ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '460px', overflowY: 'auto' } },
            filteredSkills.length === 0
              ? h('div', { style: { textAlign: 'center', padding: '24px 0', fontSize: '12px', opacity: 0.65 } }, loading ? '正在扫描技能目录…' : '暂无符合条件的技能')
              : filteredSkills.map((s) => h('label', {
                key: s.key,
                style: { display: 'flex', alignItems: 'flex-start', gap: '9px', padding: '8px 10px', borderRadius: '8px', border: '.5px solid var(--dsw-alias-border-l4)', background: s.enabled ? 'var(--dsw-alias-bg-layer-1)' : 'transparent', opacity: s.enabled ? 1 : 0.62, cursor: 'pointer' },
              },
                h('input', { type: 'checkbox', checked: Boolean(s.enabled), disabled: busy || (data?.externalManagerDetected && !isProject), onChange: () => toggleSkill(s), style: { marginTop: '3px' } }),
                h('div', { style: { flex: 1, minWidth: 0 } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                    h('span', { style: { fontWeight: 600, fontSize: '12.5px' } }, s.name),
                    h('span', { style: { fontSize: '10.5px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(148,163,184,.16)' } }, s.sourceLabel),
                    h('span', { style: { fontSize: '10.5px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(37,99,235,.1)', color: '#2563eb' } }, fmtTok(s.catalogTokens)),
                  ),
                  s.description ? h('div', { style: { fontSize: '11.5px', opacity: 0.78, marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: s.description }, s.description) : null,
                ),
              )),
          )
          : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '460px', overflowY: 'auto' } },
            filteredMcps.length === 0
              ? h('div', { style: { textAlign: 'center', padding: '24px 0', fontSize: '12px', opacity: 0.65 } }, loading ? '正在读取 MCP 服务器…' : '暂无已启用的 MCP 服务器（可在「MCP 工具」页添加或启用）')
              : filteredMcps.map((m) => h('label', {
                key: m.id,
                style: { display: 'flex', alignItems: 'flex-start', gap: '9px', padding: '8px 10px', borderRadius: '8px', border: '.5px solid var(--dsw-alias-border-l4)', background: m.enabled ? 'var(--dsw-alias-bg-layer-1)' : 'transparent', opacity: m.enabled ? 1 : 0.62, cursor: 'pointer' },
              },
                h('input', { type: 'checkbox', checked: Boolean(m.enabled), disabled: busy, onChange: () => toggleMcp(m), style: { marginTop: '3px' } }),
                h('div', { style: { flex: 1, minWidth: 0 } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                    h('span', { style: { fontWeight: 600, fontSize: '12.5px' } }, m.name),
                    h('span', { style: { fontSize: '10.5px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(148,163,184,.16)' } }, m.originLabel),
                    h('span', { style: { fontSize: '10.5px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(148,163,184,.12)' } }, `${m.toolCount || 0} tools`),
                    m.approxTokens > 0 ? h('span', { style: { fontSize: '10.5px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(37,99,235,.1)', color: '#2563eb' } }, fmtTok(m.approxTokens)) : null,
                  ),
                  m.toolNames?.length > 0 ? h('div', { style: { fontSize: '11px', opacity: 0.72, marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: m.toolNames.join(', ') }, m.toolNames.slice(0, 6).join(', ') + (m.toolNames.length > 6 ? ` 等 ${m.toolNames.length} 个工具` : '')) : null,
                ),
              )),
          ),
      )
    }

    function DemiurgeLogsPane() {
      const button = dshdmButton
      const [level, setLevel] = useState('all')
      const [mod, setMod] = useState('all')
      const [query, setQuery] = useState('')
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [expandedId, setExpandedId] = useState(null)
      const [notice, setNotice] = useState('')
      const [err, setErr] = useState('')

      const MODS = [
        ['all', '全部模块'],
        ['orchestrator', '画布编排'],
        ['mcp', 'MCP 工具'],
        ['agent', '智能体路由'],
        ['host', '宿主监控'],
        ['client', '前端异常'],
        ['system', '系统'],
      ]
      const modMap = Object.fromEntries(MODS)

      const load = async (opts = {}) => {
        setLoading(true); setErr('')
        try {
          const qs = new URLSearchParams({
            limit: '200',
            level: opts.level ?? level,
            module: opts.mod ?? mod,
            q: opts.query ?? query,
          })
          const res = await fetch(`/api/demiurge/logs?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          setData(json)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setLoading(false)
        }
      }

      useEffect(() => { void load() }, [level, mod])

      const postAction = async (action) => {
        setBusy(true); setErr(''); setNotice('')
        try {
          const res = await fetch('/api/demiurge/logs', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ action }),
          })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          if (action === 'export') {
            if (navigator?.clipboard?.writeText) {
              await navigator.clipboard.writeText(json.report || '')
              setNotice('✓ 已复制脱敏诊断报告到剪贴板')
            } else {
              setNotice('已生成诊断报告')
            }
          } else if (action === 'open-dir') {
            setNotice(`已打开目录：${json.dir || ''}`)
          } else if (action === 'clear') {
            setData(json)
            setNotice('已清空历史日志')
          }
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const counts = data?.counts || { total: 0, error: 0, warn: 0, info: 0 }
      const entries = Array.isArray(data?.entries) ? data.entries : []
      const fmtSize = (n) => {
        const v = Number(n) || 0
        if (v >= 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(2)} MB`
        if (v >= 1024) return `${(v / 1024).toFixed(1)} KB`
        return `${v} B`
      }

      return h('div', { className: 'dshdm-card', style: { padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' } },
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
          h('div', { className: 'dshdm-tabs' },
            [['all', `全部 ${counts.total}`], ['error', `错误 ${counts.error}`], ['warn', `警告 ${counts.warn}`], ['info', `信息 ${counts.info}`]].map(([k, lbl]) => h('button', {
              key: k,
              type: 'button',
              className: 'dshdm-tab',
              'aria-selected': level === k ? 'true' : 'false',
              onClick: () => setLevel(k),
            }, lbl)),
          ),
          h('select', { className: 'dshdm-input', style: { width: 'auto', height: '28px', padding: '0 8px' }, value: mod, onChange: (e) => setMod(e.target.value) },
            MODS.map(([k, lbl]) => h('option', { key: k, value: k }, lbl)),
          ),
          h('input', {
            className: 'dshdm-input',
            style: { flex: 1, minWidth: '160px', height: '28px' },
            placeholder: '搜索关键词后回车…',
            value: query,
            onChange: (e) => setQuery(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') void load({ query: e.currentTarget.value }) },
          }),
          button(loading ? '刷新中…' : '刷新', 'ghost', { disabled: loading || busy, onClick: () => load() }),
          button('复制脱敏诊断', 'primary', { disabled: busy, onClick: () => postAction('export') }),
          button('打开日志目录', 'ghost', { disabled: busy, onClick: () => postAction('open-dir') }),
          button('清空', 'ghost', { disabled: busy, onClick: () => postAction('clear') }),
        ),
        data?.filePath ? h('div', { style: { fontSize: '11.5px', opacity: 0.7 } }, `文件：${data.filePath}（${fmtSize(data.fileSizeBytes)}）`) : null,
        notice ? h('div', { className: 'dshdm-notice', 'data-tone': 'success' }, notice) : null,
        err ? h('div', { className: 'dshdm-notice', 'data-tone': 'error' }, err) : null,
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '520px', overflowY: 'auto' } },
          entries.length === 0
            ? h('div', { style: { padding: '24px 0', textAlign: 'center', fontSize: '12px', opacity: 0.65 } }, loading ? '正在读取日志…' : '暂无符合条件的日志记录')
            : entries.map((item) => {
              const isOpen = expandedId === item.id
              const tStr = item.at ? item.at.replace('T', ' ').slice(5, 19) : '-'
              const borderCol = item.level === 'error' ? 'rgba(220,38,38,.42)' : (item.level === 'warn' ? 'rgba(217,119,6,.36)' : 'var(--dsw-alias-border-l4)')
              const bgCol = item.level === 'error' ? 'rgba(239,68,68,.05)' : (item.level === 'warn' ? 'rgba(245,158,11,.05)' : 'var(--dsw-alias-bg-layer-1)')
              return h('div', {
                key: item.id,
                style: { padding: '7px 10px', borderRadius: '8px', border: `1px solid ${borderCol}`, background: bgCol, cursor: 'pointer', fontSize: '12px' },
                onClick: () => setExpandedId(isOpen ? null : item.id),
              },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 } },
                  h('span', { style: { fontFamily: 'monospace', fontSize: '11px', opacity: 0.65, flexShrink: 0 } }, tStr),
                  h('span', { style: { fontSize: '10.5px', fontWeight: 600, padding: '1px 6px', borderRadius: '999px', background: item.level === 'error' ? 'rgba(239,68,68,.15)' : (item.level === 'warn' ? 'rgba(245,158,11,.16)' : 'rgba(148,163,184,.16)'), color: item.level === 'error' ? '#b91c1c' : (item.level === 'warn' ? '#b45309' : 'inherit'), flexShrink: 0 } }, item.level.toUpperCase()),
                  h('span', { style: { fontSize: '10.5px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(148,163,184,.14)', flexShrink: 0 } }, modMap[item.module] || item.module),
                  h('span', { style: { fontFamily: 'monospace', fontWeight: 600, fontSize: '11.5px', flexShrink: 0 } }, item.kind),
                  h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: 0.88 }, title: item.summary }, item.summary),
                ),
                isOpen ? h('pre', {
                  style: { margin: '6px 0 0', padding: '8px 10px', borderRadius: '6px', background: 'var(--dsw-alias-interactive-bg-hover)', fontFamily: 'monospace', fontSize: '11px', lineHeight: 1.45, overflowX: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all' },
                  onClick: (e) => e.stopPropagation(),
                }, JSON.stringify(item.raw, null, 2)) : null,
              )
            }),
        ),
      )
    }

    // Settings-panel row icon: one route forking into two providers.
    function DemiurgeSettingsIcon(props) {
      const size = props?.size ?? 16
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      h('path', { d: 'M2 8h3' }),
      h('path', { d: 'M5 8c2 0 2-4 4-4h3' }),
      h('path', { d: 'M5 8c2 0 2 4 4 4h3' }),
      h('circle', { cx: 13.5, cy: 4, r: 1.5 }),
      h('circle', { cx: 13.5, cy: 12, r: 1.5 }))
    }

