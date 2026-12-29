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

    // ── workspace-graph/styles.js ──
    // Stylesheet for Workspace Graph v2 (project-scoped multi-agent session canvas).
    // Built strictly with DSH 0.3.0-rc.4 `--dsw-alias-*` semantic tokens so light
    // and dark themes look indistinguishable from native DSH surfaces.

    const WSG_STYLE_ID = 'dsh-demiurge-ws-graph-styles'
    const WSG_CSS = `
    .dshwg-root {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 360px;
      width: 100%;
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, #111827);
      font-size: 13px;
      position: relative;
      overflow: hidden;
      user-select: none;
    }
    .dshwg-toolbar {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 6px;
      height: 44px;
      box-sizing: border-box;
      padding: 0 12px;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
      background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
      z-index: 6;
    }
    .dshwg-toolbar::-webkit-scrollbar { display: none; }
    .dshwg-tb-sep {
      width: 1px;
      height: 18px;
      flex-shrink: 0;
      margin: 0 2px;
      background: var(--dsw-alias-border-l3, rgba(127,127,127,.22));
    }
    .dshwg-seg {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      padding: 2px;
      border-radius: 8px;
      flex-shrink: 0;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
    }
    .dshwg-seg-btn {
      height: 22px;
      padding: 0 8px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--dsw-alias-label-secondary, #64748b);
      font: inherit;
      font-size: 11.5px;
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
      white-space: nowrap;
      transition: background .12s ease, color .12s ease, box-shadow .12s ease;
    }
    .dshwg-seg-btn:hover {
      color: var(--dsw-alias-label-primary, inherit);
    }
    .dshwg-seg-btn[data-active="true"] {
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
      box-shadow: 0 1px 2px rgba(0,0,0,.08);
    }
    .dshwg-btn[data-variant="danger"] {
      background: var(--dsw-alias-state-error-primary, #dc2626);
      color: #fff;
      border-color: transparent;
    }
    .dshwg-btn[data-variant="danger"]:hover {
      opacity: 0.92;
    }
    .dshwg-icon-btn {
      width: 28px;
      padding: 0;
      font-size: 13px;
    }
    .dshwg-select {
      height: 28px;
      padding: 0 26px 0 10px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
      background: var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-base, #fff));
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      max-width: 240px;
      cursor: pointer;
      outline: none;
      transition: background .12s ease, border-color .12s ease;
    }
    .dshwg-select:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
      border-color: var(--dsw-alias-border-l2, rgba(127,127,127,.3));
    }
    .dshwg-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 28px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
      background: var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-base, #fff));
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      line-height: 1;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background .12s ease, border-color .12s ease, color .12s ease;
    }
    .dshwg-btn:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
      border-color: var(--dsw-alias-border-l2, rgba(127,127,127,.3));
    }
    .dshwg-btn:active {
      background: var(--dsw-alias-interactive-bg-active, rgba(127,127,127,.14));
    }
    .dshwg-btn[data-variant="primary"] {
      background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4d6bfe));
      color: var(--dsw-alias-label-on-color, #fff);
      border-color: transparent;
    }
    .dshwg-btn[data-variant="primary"]:hover {
      background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary, #3d5be6));
    }
    .dshwg-btn[data-variant="ghost"] {
      border-color: transparent;
      background: transparent;
      color: var(--dsw-alias-label-secondary, #64748b);
    }
    .dshwg-btn[data-variant="ghost"]:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
      color: var(--dsw-alias-label-primary, inherit);
    }
    .dshwg-btn[data-active="true"] {
      border-color: var(--dsw-alias-button-ghost-active-border, var(--dsw-alias-border-selected, #4d6bfe));
      background: var(--dsw-alias-button-ghost-active-fill, rgba(77,107,254,.1));
      color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
    }
    .dshwg-btn[data-active="true"]:hover {
      background: var(--dsw-alias-button-ghost-active-hover, rgba(77,107,254,.16));
    }
    .dshwg-btn[data-size="xs"] {
      height: 24px;
      padding: 0 8px;
      font-size: 11.5px;
      border-radius: 6px;
    }
    .dshwg-btn:disabled { opacity: .45; cursor: not-allowed; }
    .dshwg-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 20px;
      padding: 0 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      white-space: nowrap;
      flex-shrink: 0;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
      color: var(--dsw-alias-label-secondary, #64748b);
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.05));
    }
    .dshwg-pill[data-tone="run"] {
      color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
      border-color: var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.35));
      background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.08));
    }
    .dshwg-pill[data-tone="warn"] {
      color: var(--dsw-alias-state-warn-label, var(--dsw-alias-state-warn-primary, #d97706));
      border-color: var(--dsw-alias-state-warn-secondary, rgba(217,119,6,.32));
      background: var(--dsw-alias-state-warn-tertiary, rgba(217,119,6,.08));
    }
    .dshwg-pill[data-tone="ok"] {
      color: var(--dsw-alias-state-success-primary, #16a34a);
      border-color: var(--dsw-alias-state-success-secondary, rgba(22,163,74,.32));
      background: var(--dsw-alias-state-success-tertiary, rgba(22,163,74,.08));
    }
    .dshwg-pill[data-tone="ext"] {
      color: var(--dsw-alias-state-business-primary, #7c3aed);
      border-color: rgba(124,58,237,.28);
      background: var(--dsw-alias-state-business-tertiary, rgba(124,58,237,.08));
    }
    .dshwg-pill-btn {
      cursor: pointer;
      font-family: inherit;
      transition: border-color .12s, background .12s, color .12s;
    }
    .dshwg-pill-btn:hover {
      border-color: var(--dsw-alias-brand-primary, #4d6bfe);
      background: var(--dsw-alias-interactive-bg-hover, rgba(77,107,254,.08));
    }
    .dshwg-pill-caret {
      font-size: 9px;
      opacity: .65;
      margin-left: 1px;
    }
    .dshwg-node[data-popover-open="true"] {
      z-index: 30;
    }
    .dshwg-node-popover {
      position: absolute;
      left: 10px;
      right: 10px;
      top: calc(100% + 6px);
      z-index: 40;
      padding: 10px;
      border-radius: 10px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.28));
      background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base, #fff));
      box-shadow: 0 10px 28px rgba(15,23,42,.16);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .dshwg-node-popover-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--dsw-alias-label-secondary, #64748b);
    }
    .dshwg-role-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .dshwg-body {
      flex: 1;
      min-height: 0;
      display: flex;
      position: relative;
    }
    .dshwg-canvas-col {
      flex: 1;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      position: relative;
      overflow: hidden;
    }
    .dshwg-viewport {
      flex: 1;
      min-width: 0;
      min-height: 0;
      position: relative;
      overflow: hidden;
      cursor: grab;
      background-color: var(--dsw-alias-bg-base, #fff);
      background-image: radial-gradient(var(--dsw-alias-border-l3, rgba(127,127,127,.22)) 1px, transparent 1px);
      background-size: 22px 22px;
    }
    .dshwg-viewport[data-panning="true"] { cursor: grabbing; }
    .dshwg-stage {
      position: absolute;
      top: 0;
      left: 0;
      transform-origin: 0 0;
      will-change: transform;
    }
    .dshwg-edges-svg {
      position: absolute;
      top: 0;
      left: 0;
      overflow: visible;
      pointer-events: none;
    }
    .dshwg-edge-group {
      transition: opacity 0.16s ease;
    }
    .dshwg-complete-banner {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 14px;
      background: linear-gradient(90deg, rgba(22,163,74,.14), rgba(34,197,94,.08));
      border-bottom: 1px solid rgba(22,163,74,.32);
      color: var(--dsw-alias-label-primary, #14532d);
      font-size: 12px;
      flex-shrink: 0;
    }
    .dshwg-complete-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #16a34a;
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .dshwg-complete-body {
      flex: 1;
      min-width: 0;
    }
    .dshwg-complete-title {
      font-weight: 700;
      color: #15803d;
      line-height: 1.3;
    }
    .dshwg-complete-summary {
      margin-top: 2px;
      font-size: 11.5px;
      opacity: 0.9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dshwg-pill[data-tone="err"] {
      color: #b91c1c;
      background: rgba(239,68,68,.14);
      border-color: rgba(220,38,38,.36);
    }
    .dshwg-tpl-section {
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
    }
    .dshwg-tpl-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 290px;
      overflow-y: auto;
    }
    .dshwg-tpl-card {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 9px 10px;
      border-radius: 9px;
      background: var(--dsw-alias-bg-layer-1, #fff);
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.2));
    }
    .dshwg-review-head {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
    }
    .dshwg-review-summary {
      padding: 9px 11px;
      border-radius: 8px;
      font-size: 12px;
      line-height: 1.55;
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
    }
    .dshwg-issue-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .dshwg-issue-card {
      padding: 9px 11px;
      border-radius: 9px;
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.2));
      background: var(--dsw-alias-bg-layer-1, #fff);
    }
    .dshwg-issue-card[data-sev="blocker"] {
      border-color: rgba(220,38,38,.42);
      background: rgba(239,68,68,.04);
    }
    .dshwg-issue-card[data-sev="warn"] {
      border-color: rgba(217,119,6,.36);
      background: rgba(245,158,11,.04);
    }
    .dshwg-issue-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 5px;
    }
    .dshwg-issue-detail {
      font-size: 12px;
      line-height: 1.55;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .dshwg-tel-summary {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
    }
    .dshwg-tel-stat {
      padding: 9px 10px;
      border-radius: 9px;
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06));
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.16));
    }
    .dshwg-tel-label {
      font-size: 11px;
      opacity: 0.7;
    }
    .dshwg-tel-val {
      margin-top: 3px;
      font-size: 15px;
      font-weight: 700;
    }
    .dshwg-tel-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .dshwg-tel-row {
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
      cursor: pointer;
    }
    .dshwg-tel-row:hover {
      border-color: var(--dsw-alias-brand-primary, #2563eb);
    }
    .dshwg-tel-row-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      margin-bottom: 5px;
    }
    .dshwg-tel-bar-track {
      height: 6px;
      border-radius: 999px;
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.16));
      overflow: hidden;
    }
    .dshwg-tel-bar-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #3b82f6, #6366f1);
    }
    .dshwg-log-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
      max-height: 460px;
      overflow-y: auto;
      padding-right: 2px;
    }
    .dshwg-log-row {
      padding: 6px 9px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-line-primary, rgba(127,127,127,.18));
      background: var(--dsw-alias-bg-layer-1, #fff);
      cursor: pointer;
      font-size: 11.5px;
    }
    .dshwg-log-row[data-level="error"] {
      border-color: rgba(220,38,38,.42);
      background: rgba(239,68,68,.05);
    }
    .dshwg-log-row[data-level="warn"] {
      border-color: rgba(217,119,6,.36);
      background: rgba(245,158,11,.05);
    }
    .dshwg-log-row-main {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .dshwg-log-time {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 10.5px;
      opacity: 0.65;
      flex-shrink: 0;
    }
    .dshwg-log-kind {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      font-weight: 600;
      flex-shrink: 0;
    }
    .dshwg-log-summary {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: 0.88;
    }
    .dshwg-log-json {
      margin: 6px 0 0;
      padding: 7px 9px;
      border-radius: 6px;
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.08));
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 10.5px;
      line-height: 1.45;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }
    .dshwg-node[data-flash="true"] {
      border-color: var(--dsw-alias-brand-primary, #4d6bfe);
      animation: dshwg-node-flash 1.4s ease-out 1;
    }
    @keyframes dshwg-node-flash {
      0% { box-shadow: 0 0 0 0 rgba(77,107,254,.55); }
      50% { box-shadow: 0 0 0 9px rgba(77,107,254,.18); }
      100% { box-shadow: 0 0 0 0 rgba(77,107,254,0); }
    }
    .dshwg-search-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .dshwg-search-input {
      height: 28px;
      width: 156px;
      padding: 0 22px 0 8px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.06));
      color: inherit;
      font-size: 12px;
      outline: none;
      transition: width .15s ease, border-color .15s ease;
    }
    .dshwg-search-input:focus {
      width: 210px;
      border-color: var(--dsw-alias-brand-primary, #4d6bfe);
    }
    .dshwg-search-clear {
      position: absolute;
      right: 4px;
      width: 16px;
      height: 16px;
      border: none;
      background: transparent;
      color: inherit;
      opacity: .55;
      cursor: pointer;
      padding: 0;
      line-height: 1;
      font-size: 13px;
    }
    .dshwg-search-clear:hover {
      opacity: 1;
    }
    .dshwg-search-menu {
      position: absolute;
      top: 32px;
      right: 0;
      width: 290px;
      max-height: 300px;
      overflow-y: auto;
      border-radius: 10px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
      background: var(--dsw-alias-bg-base, #fff);
      box-shadow: 0 10px 28px rgba(15,23,42,.18);
      padding: 4px;
      z-index: 60;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .dshwg-search-item {
      display: flex;
      align-items: center;
      gap: 7px;
      width: 100%;
      border: none;
      background: transparent;
      color: inherit;
      text-align: left;
      padding: 6px 8px;
      border-radius: 7px;
      cursor: pointer;
      font-size: 12px;
    }
    .dshwg-search-item:hover {
      background: var(--dsw-alias-bg-layer-2, rgba(77,107,254,.08));
    }
    .dshwg-group {
      position: absolute;
      border-radius: 14px;
      border: 1px dashed var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.32));
      background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.03));
      pointer-events: auto;
      cursor: grab;
      transition: border-color .12s ease, background .12s ease;
    }
    .dshwg-group:hover {
      border-color: var(--dsw-alias-brand-primary, rgba(77,107,254,.55));
    }
    .dshwg-group[data-dragging="true"] {
      cursor: grabbing;
      border-style: solid;
      border-color: var(--dsw-alias-brand-primary, #4d6bfe);
      background: rgba(77,107,254,.07);
    }
    .dshwg-group[data-depth="1"] {
      border-color: rgba(99,102,241,.42);
      background: rgba(99,102,241,.05);
    }
    .dshwg-group[data-depth="2"] {
      border-color: rgba(14,165,233,.45);
      background: rgba(14,165,233,.06);
    }
    .dshwg-group[data-depth="1"] > .dshwg-group-label {
      color: #4f46e5;
      border-color: rgba(99,102,241,.42);
    }
    .dshwg-group[data-depth="2"] > .dshwg-group-label {
      color: #0284c7;
      border-color: rgba(14,165,233,.45);
    }
    .dshwg-group-label {
      position: absolute;
      top: -11px;
      left: 12px;
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 1px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
      background: var(--dsw-alias-bg-base, #fff);
      border: 1px solid var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.32));
      z-index: 2;
      cursor: grab;
      user-select: none;
      pointer-events: auto;
    }
    .dshwg-group-label:active {
      cursor: grabbing;
    }
    .dshwg-node {
      position: absolute;
      box-sizing: border-box;
      width: 268px;
      z-index: 3;
      border-radius: 12px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.24));
      background: var(--dsw-alias-card-fill, var(--dsw-alias-bg-layer-1, #fff));
      box-shadow: 0 1px 3px rgba(0,0,0,.04), 0 4px 12px rgba(0,0,0,.03);
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 7px;
      cursor: pointer;
      transition: border-color .14s ease, box-shadow .14s ease, background .14s ease;
    }
    .dshwg-node:hover {
      z-index: 5;
      border-color: var(--dsw-alias-border-l1, rgba(127,127,127,.38));
      background: var(--dsw-alias-card-fill-hover, var(--dsw-alias-card-fill, #fff));
    }
    .dshwg-node[data-selected="true"] {
      z-index: 6;
      border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
      box-shadow: 0 0 0 2px var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.16)), 0 6px 18px rgba(0,0,0,.07);
    }
    .dshwg-node[data-rework-pending="true"] {
      border-style: dashed;
      border-color: var(--dsw-alias-state-warning-primary, #d97706);
      box-shadow: 0 0 0 2px rgba(217,119,6,.18), 0 6px 18px rgba(217,119,6,.1);
    }
    .dshwg-node[data-current="true"] {
      border-color: var(--dsw-alias-state-success-primary, #16a34a);
      box-shadow: 0 0 0 2px var(--dsw-alias-state-success-tertiary, rgba(22,163,74,.14)), 0 4px 14px rgba(0,0,0,.06);
    }
    .dshwg-node[data-external="true"] {
      border-style: dashed;
      border-color: var(--dsw-alias-state-business-primary, rgba(124,58,237,.5));
    }
    .dshwg-node[data-planned="true"] {
      border-style: dashed;
      border-color: var(--dsw-alias-state-warning-primary, #d97706);
      background: var(--dsw-alias-bg-layer-2, #fffbeb);
      box-shadow: 0 0 0 1px rgba(217,119,6,.16), 0 4px 12px rgba(217,119,6,.08);
    }
    .dshwg-node-prompt-preview {
      font-size: 11px;
      line-height: 1.4;
      color: var(--dsw-alias-label-secondary, #64748b);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-word;
    }
    .dshwg-dot[data-status="pending"] {
      background: var(--dsw-alias-state-warning-primary, #d97706);
      box-shadow: 0 0 0 3px rgba(217,119,6,.18);
    }
    .dshwg-node-head {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .dshwg-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex-shrink: 0;
      background: var(--dsw-alias-state-idle-primary, #94a3b8);
    }
    .dshwg-dot[data-status="running"] {
      position: relative;
      background: var(--dsw-alias-brand-primary, #4d6bfe);
      box-shadow: 0 0 0 3px var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.22));
      animation: dshwg-dot-pulse 1.5s ease-in-out infinite;
    }
    .dshwg-dot[data-status="running"]::after {
      content: '';
      position: absolute;
      inset: -4px;
      border-radius: 50%;
      border: 1.5px solid var(--dsw-alias-brand-primary, #4d6bfe);
      animation: dshwg-dot-ping 1.5s cubic-bezier(0, 0, .2, 1) infinite;
    }
    .dshwg-node[data-working="true"] {
      border-color: var(--dsw-alias-brand-primary, #4d6bfe);
      animation: dshwg-node-working-glow 2s ease-in-out infinite;
    }
    .dshwg-node[data-working="true"]::before {
      content: '';
      position: absolute;
      left: 1px;
      right: 1px;
      top: 0;
      height: 2.5px;
      border-radius: 11px 11px 0 0;
      background: linear-gradient(90deg, rgba(77,107,254,.08) 0%, #4d6bfe 45%, #38bdf8 55%, rgba(77,107,254,.08) 100%);
      background-size: 220% 100%;
      animation: dshwg-working-bar 1.8s linear infinite;
      pointer-events: none;
    }
    .dshwg-working-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
      height: 18px;
      padding: 0 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 600;
      color: var(--dsw-alias-brand-text, #2563eb);
      background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.12));
      border: 1px solid var(--dsw-alias-appearance-selected-border, rgba(77,107,254,.3));
      white-space: nowrap;
    }
    .dshwg-node-stop {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      padding: 0;
      border-radius: 999px;
      border: 1px solid rgba(220,38,38,.36);
      background: rgba(239,68,68,.1);
      color: #b91c1c;
      font-size: 8px;
      line-height: 1;
      cursor: pointer;
    }
    .dshwg-node-stop:hover:not(:disabled) {
      background: rgba(239,68,68,.2);
      border-color: rgba(220,38,38,.6);
    }
    .dshwg-node-stop:disabled { opacity: .5; cursor: wait; }
    @keyframes dshwg-node-working-glow {
      0%, 100% { box-shadow: 0 0 0 1px rgba(77,107,254,.24), 0 6px 18px rgba(77,107,254,.12); }
      50% { box-shadow: 0 0 0 4px rgba(77,107,254,.18), 0 8px 24px rgba(77,107,254,.24); }
    }
    @keyframes dshwg-working-bar {
      0% { background-position: 180% 0; }
      100% { background-position: -40% 0; }
    }
    @keyframes dshwg-dot-pulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.18); }
    }
    @keyframes dshwg-dot-ping {
      0% { transform: scale(.7); opacity: .85; }
      80%, 100% { transform: scale(1.9); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .dshwg-node[data-working="true"],
      .dshwg-node[data-working="true"]::before,
      .dshwg-dot[data-status="running"],
      .dshwg-dot[data-status="running"]::after {
        animation: none;
      }
    }
    .dshwg-dot[data-status="idle"] { background: var(--dsw-alias-state-success-primary, #16a34a); }
    .dshwg-dot[data-status="unread"] {
      background: var(--dsw-alias-state-success-primary, #16a34a);
      box-shadow: 0 0 0 3px rgba(22,163,74,.22);
    }
    .dshwg-dot[data-status="approval"] {
      background: var(--dsw-alias-state-warning-primary, #d97706);
      box-shadow: 0 0 0 3px rgba(217,119,6,.25);
      animation: dshwg-dot-pulse 1.4s ease-in-out infinite;
    }
    .dshwg-dot[data-status="error"] {
      background: var(--dsw-alias-state-error-primary, #dc2626);
      box-shadow: 0 0 0 3px rgba(220,38,38,.22);
    }
    .dshwg-node[data-approval="true"] {
      border-color: var(--dsw-alias-state-warning-primary, #d97706);
      box-shadow: 0 0 0 2px rgba(217,119,6,.18), 0 6px 18px rgba(217,119,6,.12);
    }
    .dshwg-node[data-error="true"] {
      border-color: var(--dsw-alias-state-error-primary, #dc2626);
      box-shadow: 0 0 0 2px rgba(220,38,38,.16), 0 6px 18px rgba(220,38,38,.1);
    }
    .dshwg-status-badge {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      height: 18px;
      padding: 0 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 600;
      white-space: nowrap;
    }
    .dshwg-status-badge[data-tone="warn"] {
      color: #b45309;
      background: rgba(245,158,11,.16);
      border: 1px solid rgba(217,119,6,.36);
    }
    .dshwg-status-badge[data-tone="error"] {
      color: #b91c1c;
      background: rgba(239,68,68,.14);
      border: 1px solid rgba(220,38,38,.36);
    }
    .dshwg-status-badge[data-tone="ok"] {
      color: #15803d;
      background: rgba(34,197,94,.14);
      border: 1px solid rgba(22,163,74,.32);
    }
    .dshwg-status-badge[data-tone="muted"] {
      color: var(--dsw-alias-label-secondary, #64748b);
      background: rgba(148,163,184,.16);
      border: 1px solid rgba(100,116,139,.28);
    }
    .dshwg-node-title {
      flex: 1;
      min-width: 0;
      font-weight: 600;
      font-size: 12.5px;
      color: var(--dsw-alias-label-primary, inherit);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dshwg-node-remove {
      flex-shrink: 0;
      width: 20px;
      height: 20px;
      margin: -2px -4px -2px 0;
      padding: 0;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--dsw-alias-label-tertiary, #94a3b8);
      font-size: 15px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      opacity: 0.45;
      transition: opacity .12s ease, background .12s ease, color .12s ease;
    }
    .dshwg-node:hover .dshwg-node-remove,
    .dshwg-node[data-external="true"] .dshwg-node-remove,
    .dshwg-node[data-planned="true"] .dshwg-node-remove {
      opacity: 1;
    }
    .dshwg-node-remove:hover {
      background: var(--dsw-alias-state-error-tertiary, rgba(220,38,38,.12));
      color: var(--dsw-alias-state-error-primary, #dc2626);
      opacity: 1;
    }
    .dshwg-node-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      color: var(--dsw-alias-label-secondary, #64748b);
    }
    .dshwg-node-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
      padding-top: 6px;
      border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.14));
    }
    .dshwg-port {
      position: absolute;
      width: 12px;
      height: 12px;
      box-sizing: border-box;
      border-radius: 50%;
      background: var(--dsw-alias-bg-base, #fff);
      border: 2px solid var(--dsw-alias-brand-primary, #4d6bfe);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: crosshair;
      z-index: 3;
      transition: width .12s ease, height .12s ease, top .12s ease, bottom .12s ease, left .12s ease, right .12s ease, transform .12s ease, background .12s ease, box-shadow .12s ease, opacity .12s ease;
    }
    .dshwg-port[data-side="left"] { left: -6px; top: 50%; transform: translateY(-50%); }
    .dshwg-port[data-side="right"] { right: -6px; top: 50%; transform: translateY(-50%); }
    .dshwg-port[data-side="top"] { top: -6px; left: 50%; transform: translateX(-50%); }
    .dshwg-port[data-side="bottom"] { bottom: -6px; left: 50%; transform: translateX(-50%); }
    .dshwg-port[data-side="left"]:hover { transform: translateY(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
    .dshwg-port[data-side="right"]:hover { transform: translateY(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
    .dshwg-port[data-side="top"]:hover { transform: translateX(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
    .dshwg-port[data-side="bottom"]:hover { transform: translateX(-50%) scale(1.24); background: var(--dsw-alias-brand-primary, #4d6bfe); }
    .dshwg-port-plus {
      font-size: 13px;
      font-weight: 600;
      line-height: 1;
      color: #fff;
      opacity: 0;
      transform: scale(0.4);
      pointer-events: none;
      user-select: none;
      margin-top: -1px;
      transition: opacity .12s ease, transform .12s ease;
    }
    .dshwg-port[data-addable="true"]:hover,
    .dshwg-port[data-adding="true"] {
      width: 22px;
      height: 22px;
      border-color: var(--dsw-alias-brand-primary, #4d6bfe);
      background: var(--dsw-alias-brand-primary, #4d6bfe);
      box-shadow: 0 2px 8px rgba(77,107,254,.34);
      cursor: pointer;
      z-index: 9;
    }
    .dshwg-port[data-side="left"][data-addable="true"]:hover,
    .dshwg-port[data-side="left"][data-adding="true"] { left: -11px; transform: translateY(-50%); }
    .dshwg-port[data-side="right"][data-addable="true"]:hover,
    .dshwg-port[data-side="right"][data-adding="true"] { right: -11px; transform: translateY(-50%); }
    .dshwg-port[data-side="top"][data-addable="true"]:hover,
    .dshwg-port[data-side="top"][data-adding="true"] { top: -11px; transform: translateX(-50%); }
    .dshwg-port[data-side="bottom"][data-addable="true"]:hover,
    .dshwg-port[data-side="bottom"][data-adding="true"] { bottom: -11px; transform: translateX(-50%); }
    .dshwg-port[data-addable="true"]:hover .dshwg-port-plus,
    .dshwg-port[data-adding="true"] .dshwg-port-plus {
      opacity: 1;
      transform: scale(1);
    }
    .dshwg-port[data-adding="true"] {
      cursor: wait;
      opacity: 0.85;
    }
    @keyframes dshwg-current-flow {
      from { stroke-dashoffset: 36; }
      to { stroke-dashoffset: 0; }
    }
    .dshwg-edge-flow {
      fill: none;
      pointer-events: none;
      stroke-linecap: round;
      stroke-dasharray: 8 28;
      animation: dshwg-current-flow 1.45s linear infinite;
      opacity: 0.82;
    }
    .dshwg-edge-flow[data-kind="feedback"] {
      stroke-dasharray: 10 26;
      animation-duration: 1.25s;
      opacity: 0.92;
    }
    .dshwg-edge-flow[data-active="true"] {
      stroke-dasharray: 12 24;
      animation-duration: 0.72s;
      opacity: 1;
    }
    @media (prefers-reduced-motion: reduce) {
      .dshwg-edge-flow { animation: none; opacity: 0; }
    }
    .dshwg-edge-pill {
      position: absolute;
      transform: translate(-50%, -50%);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 22px;
      padding: 0 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      cursor: grab;
      z-index: 8;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.26));
      background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
      color: var(--dsw-alias-label-primary, inherit);
      box-shadow: 0 2px 8px rgba(0,0,0,.08);
      white-space: nowrap;
      touch-action: none;
      transition: background .12s ease, border-color .12s ease, box-shadow .12s ease;
    }
    .dshwg-edge-pill:hover {
      z-index: 18;
      box-shadow: 0 3px 10px rgba(0,0,0,.14);
    }
    .dshwg-edge-pill[data-dragging="true"] {
      cursor: grabbing;
      z-index: 25;
      box-shadow: 0 6px 18px rgba(0,0,0,.2);
      transition: none;
    }
    .dshwg-edge-pill[data-mode="full"] {
      border-color: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4d6bfe));
      background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #4d6bfe));
      color: var(--dsw-alias-label-on-color, #fff);
    }
    .dshwg-edge-pill[data-kind="feedback"] {
      border-color: var(--dsw-alias-state-warn-primary, #d97706);
      background: var(--dsw-alias-state-warn-tertiary, rgba(217,119,6,.12));
      color: var(--dsw-alias-state-warn-label, #b45309);
    }
    .dshwg-edge-pill[data-state="stale"] {
      border-color: var(--dsw-alias-state-warn-primary, #d97706);
    }
    .dshwg-runbar {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      gap: 5px;
      min-height: 32px;
      box-sizing: border-box;
      padding: 3px 8px;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      flex-shrink: 0;
      border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
      font-size: 11.5px;
      z-index: 5;
    }
    .dshwg-runbar::-webkit-scrollbar { display: none; }
    .dshwg-approval-bar {
      position: relative;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 12px;
      background: rgba(217, 119, 6, 0.12);
      border-bottom: 1px solid rgba(217, 119, 6, 0.32);
      font-size: 12px;
      color: var(--dsw-alias-label-primary, #111827);
      z-index: 9;
      flex-shrink: 0;
    }
    .dshwg-approval-bar-trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex: 1;
      padding: 2px 6px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
    }
    .dshwg-approval-bar-trigger:hover {
      background: rgba(217, 119, 6, 0.14);
    }
    .dshwg-approval-bar-label {
      color: var(--dsw-alias-state-warning-primary, #b45309);
      font-weight: 600;
      flex-shrink: 0;
    }
    .dshwg-approval-bar-title {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: 0.92;
    }
    .dshwg-approval-menu {
      position: absolute;
      left: 12px;
      right: 12px;
      top: calc(100% + 2px);
      max-width: 460px;
      max-height: 280px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 6px;
      border-radius: 10px;
      border: 1px solid rgba(217, 119, 6, 0.38);
      background: var(--dsw-alias-bg-layer-1, #fff);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.16);
      z-index: 30;
    }
    .dshwg-approval-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 7px 9px;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--dsw-alias-label-primary, #111827);
      font: inherit;
      font-size: 12px;
      text-align: left;
      cursor: pointer;
    }
    .dshwg-approval-item:hover {
      background: rgba(217, 119, 6, 0.11);
    }
    .dshwg-edge-pill-act {
      border: none;
      background: transparent;
      color: inherit;
      cursor: pointer;
      font-size: 12px;
      padding: 0 2px;
      line-height: 1;
      opacity: .8;
    }
    .dshwg-edge-pill-act:hover { opacity: 1; }
    .dshwg-turns-rail {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 220px;
      overflow-y: auto;
      user-select: text;
    }
    .dshwg-turn-chip {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      padding: 5px 7px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
      font-size: 11px;
      line-height: 1.4;
    }
    .dshwg-turn-chip[data-picked="true"] {
      border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
      background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.08));
    }
    .dshwg-inspector {
      width: 300px;
      flex-shrink: 0;
      border-left: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
      background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
      padding: 12px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      user-select: text;
    }
    .dshwg-inspector[data-mode="session"] {
      width: min(500px, 46%);
      padding: 0;
      overflow: hidden;
      gap: 0;
      background: var(--dsw-alias-bg-base, #fff);
      border-left: none;
    }
    .dshwg-resizer {
      width: 6px;
      flex-shrink: 0;
      cursor: col-resize;
      position: relative;
      background: transparent;
      z-index: 15;
      touch-action: none;
    }
    .dshwg-resizer::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: 2px;
      width: 1px;
      background: var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      transition: width .12s ease, background .12s ease, left .12s ease;
    }
    .dshwg-resizer:hover::before,
    .dshwg-resizer[data-dragging="true"]::before {
      left: 1px;
      width: 3px;
      background: var(--dsw-alias-brand-primary, #4d6bfe);
    }
    .dshwg-inspector-head {
      padding: 7px 12px 6px;
      box-sizing: border-box;
      border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
      background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
      display: flex;
      flex-direction: column;
      gap: 5px;
      flex-shrink: 0;
      position: relative;
      z-index: 20;
      overflow: visible;
    }
    .dshwg-inspector-head-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }
    .dshwg-inspector-meta-row {
      display: flex;
      align-items: center;
      flex-wrap: nowrap;
      gap: 6px;
      min-width: 0;
      overflow: visible;
    }
    .dshwg-inspector-chat {
      flex: 1;
      min-height: 0;
      position: relative;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      z-index: 1;
    }
    .dshwg-inspector-foot {
      padding: 6px 10px;
      border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18));
      background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .dshwg-role-menu-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }
    .dshwg-role-menu {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      min-width: 124px;
      padding: 4px;
      border-radius: 10px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-overlay, var(--dsw-alias-hovercard-bg, var(--dsw-alias-bg-base, #fff)));
      box-shadow: 0 8px 28px rgba(0,0,0,.14), 0 1px 4px rgba(0,0,0,.06);
      z-index: 60;
      display: flex;
      flex-direction: column;
      flex-wrap: nowrap;
      gap: 1px;
    }
    .dshwg-role-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      box-sizing: border-box;
      height: 30px;
      padding: 0 10px;
      border: none;
      background: transparent;
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      font-weight: 400;
      border-radius: 7px;
      cursor: pointer;
      text-align: left;
      white-space: nowrap;
      transition: background .1s ease;
    }
    .dshwg-role-item:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
    }
    .dshwg-role-item[data-active="true"] {
      background: var(--dsw-alias-appearance-selected-fill, rgba(77,107,254,.1));
      color: var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe));
      font-weight: 500;
    }
    .dshwg-inspector h4 { margin: 0; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary, inherit); }
    .dshwg-field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; }
    .dshwg-field label { color: var(--dsw-alias-label-secondary, #64748b); font-weight: 500; }
    .dshwg-input, .dshwg-textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.24));
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      outline: none;
      transition: border-color .12s ease;
    }
    .dshwg-input:focus, .dshwg-textarea:focus {
      border-color: var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
    }
    .dshwg-textarea { min-height: 68px; resize: vertical; }
    .dshwg-pre {
      margin: 0;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, inherit);
      font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
      font-size: 11px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 220px;
      overflow-y: auto;
    }
    .dshwg-composer-bar {
      position: absolute;
      left: 50%;
      bottom: 14px;
      transform: translateX(-50%);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border-radius: 12px;
      border: 1px solid var(--dsw-alias-border-selected, var(--dsw-alias-brand-primary, #4d6bfe));
      background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
      box-shadow: 0 8px 28px rgba(0,0,0,.14);
      z-index: 8;
      max-width: 92%;
    }
    .dshwg-modal-backdrop {
      position: absolute;
      inset: 0;
      background: var(--dsw-alias-bg-mask-2, rgba(15,23,42,.36));
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 30;
      padding: 16px;
    }
    .dshwg-modal {
      width: min(560px, 96%);
      max-height: 86%;
      overflow-y: auto;
      border-radius: 14px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff));
      color: var(--dsw-alias-label-primary, inherit);
      padding: 16px 18px;
      box-shadow: 0 18px 48px rgba(0,0,0,.18);
      display: flex;
      flex-direction: column;
      gap: 12px;
      user-select: text;
    }
    .dshwg-modal > * { flex-shrink: 0; }
    .dshwg-modal-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-right: 4px;
    }
    .dshwg-modal-body > * { flex-shrink: 0; }
    .dshwg-modal-foot {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.16));
    }
    .dshwg-modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .dshwg-modal-head h3 { margin: 0; font-size: 14px; font-weight: 600; }
    .dshwg-list-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
    }
    .dshwg-toast {
      position: absolute;
      top: 52px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 14px;
      border-radius: 999px;
      background: var(--dsw-alias-toast-bg, #1e293b);
      color: var(--dsw-alias-label-on-color, #fff);
      font-size: 12px;
      box-shadow: 0 6px 20px rgba(0,0,0,.18);
      z-index: 40;
      pointer-events: none;
    }
    .dshwg-empty {
      padding: 28px;
      text-align: center;
      color: var(--dsw-alias-label-secondary, #64748b);
      font-size: 12.5px;
    }
    .dshwg-hud {
      position: absolute;
      left: 14px;
      bottom: 14px;
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding: 5px 10px;
      border-radius: 10px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-overlay, rgba(255,255,255,.92));
      backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(0,0,0,.07);
      font-size: 11px;
      color: var(--dsw-alias-label-secondary, #64748b);
      z-index: 12;
      user-select: none;
    }
    .dshwg-hud-sep {
      width: 1px;
      height: 12px;
      background: var(--dsw-alias-border-l3, rgba(127,127,127,.25));
    }
    .dshwg-hud-swatch {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .dshwg-hud-line {
      display: inline-block;
      width: 16px;
      height: 0;
      border-top: 2px solid currentColor;
    }
    .dshwg-hud-line[data-dash="true"] { border-top-style: dashed; }
    .dshwg-guide-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .dshwg-guide-card {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2));
      background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04));
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12px;
      line-height: 1.5;
    }
    .dshwg-guide-card b {
      font-size: 12.5px;
      color: var(--dsw-alias-label-primary, inherit);
    }
    `

    function ensureWorkspaceGraphStyles() {
      if (typeof document === 'undefined' || !document.head) return
      let style = document.getElementById(WSG_STYLE_ID)
      if (style) {
        // Always sync CSS text so hot-reloads pick up newly added rules immediately.
        if (style.textContent !== WSG_CSS) style.textContent = WSG_CSS
        return
      }
      style = document.createElement('style')
      style.id = WSG_STYLE_ID
      style.textContent = WSG_CSS
      document.head.appendChild(style)
    }

    // ── workspace-graph/error-boundary.js ──
    // Shared error reporting & React error boundary for Workspace Graph views.
    // Placed before modals.js & canvas.js in build.mjs to prevent forward-reference TDZ issues.

    function reportClientError(seat, error) {
      try {
        if (typeof window === 'undefined' || typeof window.fetch !== 'function') return
        void window.fetch('/api/demiurge/client-error', {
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

    class WsgErrorBoundary extends WsgBaseComponent {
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

    // ── workspace-graph/store.js ──
    // Browser store for Workspace Graph v2 (`/api/demiurge/ws-graph*`).
    // Subscribes via SSE keyed by `workspaceId` with exponential backoff reconnect.

    const WSG_EMPTY = {
      status: 'idle',
      error: '',
      snapshot: null,
    }

    const WSG_SNAP_STORAGE_PREFIX = 'dshwg:snap:v1:'

    function readCachedSnapshot(workspaceId) {
      if (!workspaceId || typeof window === 'undefined' || !window.localStorage) return null
      try {
        const raw = window.localStorage.getItem(`${WSG_SNAP_STORAGE_PREFIX}${workspaceId}`)
        if (!raw) return null
        const parsed = JSON.parse(raw)
        return parsed && typeof parsed === 'object' && Array.isArray(parsed.nodes) ? parsed : null
      } catch {
        return null
      }
    }

    function writeCachedSnapshot(workspaceId, snapshot) {
      if (!workspaceId || !snapshot || typeof window === 'undefined' || !window.localStorage) return
      try {
        window.localStorage.setItem(`${WSG_SNAP_STORAGE_PREFIX}${workspaceId}`, JSON.stringify(snapshot))
      } catch { /* quota exceeded or private mode */ }
    }

    const wsgStores = new Map()
    let wsgProjectsCache = { at: 0, items: [] }
    let wsgProjectsInFlight = null
    let wsgPreferredWorkspaceId = null
    const wsgPrefListeners = new Set()

    function setPreferredWorkspaceId(workspaceId) {
      wsgPreferredWorkspaceId = workspaceId ? String(workspaceId) : null
      for (const fn of [...wsgPrefListeners]) fn()
    }

    function getPreferredWorkspaceId() {
      return wsgPreferredWorkspaceId
    }

    function subscribePreferredWorkspace(fn) {
      wsgPrefListeners.add(fn)
      return () => wsgPrefListeners.delete(fn)
    }

    async function wsgFetchJson(url, opts = {}) {
      const { headers: customHeaders, ...rest } = opts
      const method = String(rest.method || 'GET').toUpperCase()
      const baseHeaders = method === 'GET' || method === 'HEAD'
        ? {}
        : { 'content-type': 'application/json' }
      const res = await window.fetch(url, {
        credentials: 'same-origin',
        ...rest,
        headers: { ...baseHeaders, ...(customHeaders ?? {}) },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    }

    async function fetchWorkspaceProjects(force = false) {
      if (!force && wsgProjectsCache.items.length > 0 && Date.now() - wsgProjectsCache.at < 15_000) {
        return wsgProjectsCache.items
      }
      if (!force && wsgProjectsInFlight) return wsgProjectsInFlight
      const url = force ? '/api/demiurge/ws-graph/projects?force=1' : '/api/demiurge/ws-graph/projects'
      const promise = wsgFetchJson(url, { method: 'GET' }).then((data) => {
        const items = Array.isArray(data?.projects) ? data.projects : []
        wsgProjectsCache = { at: Date.now(), items }
        return items
      }).finally(() => {
        if (wsgProjectsInFlight === promise) wsgProjectsInFlight = null
      })
      if (!force) wsgProjectsInFlight = promise
      return promise
    }

    async function fetchSessionTurns(sessionId) {
      const data = await wsgFetchJson(`/api/demiurge/ws-graph/turns?sessionId=${encodeURIComponent(sessionId)}`, { method: 'GET' })
      return Array.isArray(data?.turns) ? data.turns : []
    }

    function getWorkspaceGraphStore(workspaceId) {
      const key = String(workspaceId ?? '').trim()
      let store = wsgStores.get(key)
      if (store) return store

      const cached = readCachedSnapshot(key)
      let state = cached
        ? { status: 'ready', error: '', snapshot: cached }
        : { ...WSG_EMPTY }
      const listeners = new Set()
      let es = null
      let reconnectTimer = null
      let reconnectDelay = 1200

      const emit = () => {
        for (const fn of [...listeners]) fn()
      }

      const applySnapshot = (snapshot, { force = false } = {}) => {
        if (!snapshot || typeof snapshot !== 'object') return
        if (!force && state.snapshot && Number(snapshot.rev) < Number(state.snapshot.rev)) return
        state = { status: 'ready', error: '', snapshot }
        writeCachedSnapshot(key, snapshot)
        emit()
      }

      const load = async () => {
        if (!key) return
        if (!state.snapshot) {
          state = { ...state, status: 'loading', error: '' }
          emit()
        }
        try {
          const snap = await wsgFetchJson(`/api/demiurge/ws-graph?workspaceId=${encodeURIComponent(key)}`, { method: 'GET' })
          applySnapshot(snap, { force: true })
        } catch (error) {
          if (!state.snapshot) {
            state = { ...state, status: 'error', error: String(error?.message ?? error) }
            emit()
          }
        }
      }

      const closeStream = () => {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
        if (es) { try { es.close() } catch { /* ignore */ } es = null }
      }

      const openStream = () => {
        if (!key || es || typeof EventSource === 'undefined') return
        const sinceRev = Number(state.snapshot?.rev ?? 0) || 0
        const url = `/api/demiurge/ws-graph/stream?workspaceId=${encodeURIComponent(key)}&sinceRev=${sinceRev}`
        try {
          es = new EventSource(url, { withCredentials: true })
        } catch {
          return
        }
        es.addEventListener('snapshot', (event) => {
          reconnectDelay = 1200
          try { applySnapshot(JSON.parse(event.data)) } catch { /* ignore */ }
        })
        es.addEventListener('ready', () => { reconnectDelay = 1200 })
        es.onerror = () => {
          closeStream()
          if (listeners.size === 0) return
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null
            openStream()
          }, reconnectDelay)
          reconnectDelay = Math.min(12_000, Math.round(reconnectDelay * 1.7))
        }
      }

      const post = async (path, body, rollbackSnapshot = null) => {
        try {
          const data = await wsgFetchJson(path, {
            method: 'POST',
            body: JSON.stringify({ workspaceId: key, ...body }),
          })
          if (data?.snapshot) applySnapshot(data.snapshot)
          return data
        } catch (error) {
          if (rollbackSnapshot) {
            state = { ...state, snapshot: rollbackSnapshot }
            emit()
            void load()
          }
          throw error
        }
      }

      // Apply instant local snapshot mutations for zero-latency dragging, edge toggle & delete.
      const optimisticUpdate = (updater) => {
        if (!state.snapshot) return null
        const prev = state.snapshot
        const nextSnap = updater(prev)
        if (nextSnap) {
          state = { ...state, snapshot: nextSnap }
          emit()
          return prev
        }
        return null
      }

      store = {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          if (listeners.size === 1) {
            void load()
            openStream()
          }
          return () => {
            listeners.delete(listener)
            if (listeners.size === 0) closeStream()
          }
        },
        reload: load,
        optimisticUpdate,
        nodeAction: (payload) => {
          let prev = null
          if (payload?.action === 'move' && Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
            prev = optimisticUpdate((snap) => ({
              ...snap,
              nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, x: Math.round(payload.x), y: Math.round(payload.y), pinnedPosition: true } : n),
            }))
          } else if (payload?.action === 'hide') {
            prev = optimisticUpdate((snap) => ({
              ...snap,
              nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, hiddenOnCanvas: true } : n),
            }))
          } else if (payload?.action === 'archive-and-remove' || payload?.action === 'delete-and-remove') {
            prev = optimisticUpdate((snap) => ({
              ...snap,
              nodes: snap.nodes.filter((n) => n.id !== payload.nodeId),
              edges: snap.edges.filter((e) => e.from !== payload.nodeId && e.to !== payload.nodeId),
            }))
          }
          return post('/api/demiurge/ws-graph/node', payload, prev)
        },
        edgeAction: (payload) => {
          let prev = null
          if (payload?.action === 'disconnect') {
            prev = optimisticUpdate((snap) => ({
              ...snap,
              edges: snap.edges.filter((e) => !(e.from === payload.from && e.to === payload.to)),
            }))
          } else if (payload?.action === 'toggle-mode') {
            prev = optimisticUpdate((snap) => ({
              ...snap,
              edges: snap.edges.map((e) => {
                if (!(e.from === payload.from && e.to === payload.to)) return e
                const nextMode = payload.mode === 'full' || payload.mode === 'brief'
                  ? payload.mode
                  : (e.mode === 'full' ? 'brief' : 'full')
                return { ...e, mode: nextMode }
              }),
            }))
          } else if (payload?.action === 'update' && payload.patch && Object.prototype.hasOwnProperty.call(payload.patch, 'curveOffset')) {
            prev = optimisticUpdate((snap) => ({
              ...snap,
              edges: snap.edges.map((e) => (e.from === payload.from && e.to === payload.to)
                ? { ...e, curveOffset: payload.patch.curveOffset }
                : e),
            }))
          }
          return post('/api/demiurge/ws-graph/edge', payload, prev)
        },
        createSession: (payload) => post('/api/demiurge/ws-graph/session/create', payload),
        sendToSession: (payload) => post('/api/demiurge/ws-graph/session/send', payload),
        forkTurn: (payload) => post('/api/demiurge/ws-graph/turns/fork', payload),
        composeTurns: (payload) => post('/api/demiurge/ws-graph/turns/compose', payload),
        runAction: (payload) => post('/api/demiurge/ws-graph/run', payload),
        detectObsidian: async () => {
          const res = await fetch('/api/demiurge/obsidian-detect', { cache: 'no-store', credentials: 'same-origin' })
          if (!res.ok) return { installed: false, vaults: [] }
          return res.json()
        },
        readPlaybook: async (path = null) => {
          const qs = new URLSearchParams({ workspaceId: key })
          if (path) qs.set('path', path)
          const res = await fetch(`/api/demiurge/ws-graph/playbook?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          return data
        },
        savePlaybook: async (path, content) => {
          const res = await fetch('/api/demiurge/ws-graph/playbook', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ workspaceId: key, action: 'save', path, content }),
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          return data
        },
        updatePlaybookConfig: (config, opts = {}) => post('/api/demiurge/ws-graph/playbook', { action: 'config', config, migrate: opts.migrate !== false, removeSource: opts.removeSource === true }),
        openPlaybookDir: async () => {
          const res = await fetch('/api/demiurge/ws-graph/playbook', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ workspaceId: key, action: 'open-dir' }),
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          return data
        },
        memoryAction: (payload) => post('/api/demiurge/ws-graph/memory', payload),
        fetchTelemetry: async ({ runId = null, force = false } = {}) => {
          const qs = new URLSearchParams({ workspaceId: key })
          if (runId) qs.set('runId', String(runId))
          if (force) qs.set('force', '1')
          const res = await fetch(`/api/demiurge/ws-graph/telemetry?${qs.toString()}`, { cache: 'no-store', credentials: 'same-origin' })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          return data
        },
        listTemplates: async () => {
          const res = await fetch('/api/demiurge/ws-graph/templates', { cache: 'no-store', credentials: 'same-origin' })
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
          return data
        },
        templateAction: (payload) => post('/api/demiurge/ws-graph/templates', payload),
      }

      wsgStores.set(key, store)
      return store
    }

    // ── workspace-graph/agent-picker.js ──
    // Shared Agent Provider + Model cascading dropdown selector for Workspace Graph modals.
    //
    // Reads directly from the plugin's registered agent registry (`/api/demiurge/agents`),
    // DSH's live `modelDirectories` store, and settings-page visibility/order overrides so
    // modal dropdowns always stay 100% in sync with the composer's UnifiedModelSelector.

    const WSG_PICKER_NOOP_SUBSCRIBE = () => () => {}
    const WSG_PICKER_EMPTY_DIR_SNAP = { groups: [] }

    function wsgOrderModels(provider, models, modelOrders) {
      const order = modelOrders?.[provider]
      if (!Array.isArray(order) || order.length === 0) return models
      const rank = new Map(order.map((id, index) => [id, index]))
      return [...models].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length))
    }

    function wsgEffortsOf(model) {
      if (!model || typeof model !== 'object') return []
      const raw = Array.isArray(model.reasoning?.efforts) && model.reasoning.efforts.length > 0
        ? model.reasoning.efforts
        : (Array.isArray(model.reasoningEfforts) ? model.reasoningEfforts : [])
      return raw
        .map((entry) => {
          if (typeof entry === 'string') return { id: entry, name: entry }
          if (entry && typeof entry === 'object' && entry.id) return { id: String(entry.id), name: String(entry.name || entry.id) }
          return null
        })
        .filter(Boolean)
    }

    function wsgMapModelMeta(model) {
      const efforts = wsgEffortsOf(model)
      const defaultEffort = typeof model?.reasoning?.defaultEffort === 'string' && model.reasoning.defaultEffort
        ? model.reasoning.defaultEffort
        : null
      return {
        id: model.id,
        name: model.name || model.id,
        reasoningEfforts: efforts,
        defaultEffort,
      }
    }

    function wsgMergeEfforts(primary, fallback) {
      const a = wsgEffortsOf(primary)
      if (a.length > 0) return a
      return wsgEffortsOf(fallback)
    }

    /**
     * Subscribe to the registered agent providers (DSH host + Codex native + ACP agents)
     * and their enabled/ordered models (including reasoning effort options).
     */
    function useWsgAgentCatalog(modelDirectories, refSessionId) {
      const agentList = useSyncExternalStore(subscribeAgents, () => agents, () => null)
      const backendNativeGroups = useSyncExternalStore(subscribeAgents, () => nativeCatalogGroups, () => [])
      const disabledModels = useSyncExternalStore(subscribeVisibility, () => modelVisibility, () => EMPTY_VISIBILITY)
      const modelOrders = useSyncExternalStore(subscribeVisibility, () => modelOrderState, () => EMPTY_VISIBILITY)

      const dirObj = useMemo(() => {
        if (!modelDirectories || typeof modelDirectories.directoryFor !== 'function' || !refSessionId) return null
        try { return modelDirectories.directoryFor(refSessionId) ?? null } catch { return null }
      }, [modelDirectories, refSessionId])

      const subscribeDir = useCallback((listener) => (
        dirObj?.store?.subscribe ? dirObj.store.subscribe(listener) : WSG_PICKER_NOOP_SUBSCRIBE(listener)
      ), [dirObj])
      const getDirSnap = useCallback(() => (
        dirObj?.store?.getSnapshot ? (dirObj.store.getSnapshot() ?? WSG_PICKER_EMPTY_DIR_SNAP) : WSG_PICKER_EMPTY_DIR_SNAP
      ), [dirObj])
      const dirState = useSyncExternalStore(subscribeDir, getDirSnap, getDirSnap)

      useEffect(() => {
        void loadAgents()
        void loadModelVisibility()
        if (dirObj && typeof dirObj.load === 'function') {
          Promise.resolve(dirObj.load()).catch(() => {})
        }
      }, [dirObj])

      return useMemo(() => {
        const externalRaw = Array.isArray(agentList) ? agentList : []
        const externalIds = new Set([nativeProviderId, ...externalRaw.map((a) => a.provider)].filter(Boolean))
        const isDisabled = (prov, id) => (disabledModels?.[prov] ?? []).includes(id)

        // Merge DSH host native groups from live `modelDirectories` first, falling back to `/api/demiurge/agents`.
        const dirGroups = Array.isArray(dirState?.groups) ? dirState.groups : []
        const rawNativeSource = dirGroups.length > 0 ? dirGroups : (Array.isArray(backendNativeGroups) ? backendNativeGroups : [])
        const nativeGroups = rawNativeSource
          .filter((g) => g?.id && !externalIds.has(g.id))
          .map((g) => {
            const backendGroup = (Array.isArray(backendNativeGroups) ? backendNativeGroups : []).find((bg) => bg?.id === g.id)
            return {
              id: g.id,
              name: g.name || g.id,
              models: wsgOrderModels(
                g.id,
                (g.models ?? [])
                  .filter((m) => m?.id && !isDisabled(g.id, m.id))
                  .map((m) => {
                    const bgModel = backendGroup?.models?.find((bm) => bm?.id === m.id)
                    const base = wsgMapModelMeta(m)
                    const efforts = wsgMergeEfforts(m, bgModel)
                    return { ...base, reasoningEfforts: efforts, defaultEffort: base.defaultEffort || bgModel?.reasoning?.defaultEffort || null }
                  }),
                modelOrders,
              ),
            }
          })
          .filter((g) => g.models.length > 0)

        const nativeProviderSet = new Set(nativeGroups.map((g) => g.id))

        const externalAgents = externalRaw.map((agent) => {
          const dirMatch = dirGroups.find((g) => g?.id === agent.provider)
          const sourceModels = (agent.models?.length ? agent.models : (dirMatch?.models ?? []))
          const filtered = wsgOrderModels(
            agent.provider,
            sourceModels
              .filter((m) => m?.id && !isDisabled(agent.provider, m.id))
              .map((m) => {
                const dirModel = dirMatch?.models?.find((dm) => dm?.id === m.id)
                const base = wsgMapModelMeta(m)
                const efforts = wsgMergeEfforts(m, dirModel)
                return { ...base, reasoningEfforts: efforts, defaultEffort: base.defaultEffort || dirModel?.reasoning?.defaultEffort || null }
              }),
            modelOrders,
          )
          return {
            key: agent.provider,
            provider: agent.provider,
            label: agent.label || agent.provider,
            isDsh: false,
            models: filtered,
          }
        })

        const providers = [
          {
            key: 'dsh',
            provider: 'dsh',
            label: 'DSH 宿主本体',
            isDsh: true,
            nativeGroups,
            models: nativeGroups.flatMap((g) => g.models.map((m) => ({
              id: `${g.id}::${m.id}`,
              rawProvider: g.id,
              rawModel: m.id,
              groupName: g.name,
              name: m.name,
              reasoningEfforts: m.reasoningEfforts,
              defaultEffort: m.defaultEffort,
            }))),
          },
          ...externalAgents,
        ]

        return {
          providers,
          nativeGroups,
          nativeProviderSet,
          externalIds,
        }
      }, [agentList, backendNativeGroups, dirState, disabledModels, modelOrders])
    }

    /**
     * Cascading Agent Provider + Model (+ Reasoning Effort) dropdown group.
     *
     * Props:
     *   - catalog: result of `useWsgAgentCatalog(...)`
     *   - provider: current provider id ('dsh' | native provider id like 'xing' | external agent id like 'codex-native')
     *   - model: current model id (or '' / null)
     *   - reasoningEffort: current reasoning effort id (or '' / null)
     *   - showEffort: boolean (default true; only renders when the active model exposes efforts)
     *   - onChange: ({ provider, model, reasoningEffort }) => void
     *   - layout: 'labeled' (`.dshwg-field` columns) | 'compact' (inline `.dshwg-select` group)
     *   - disabled: boolean
     */
    function WsgAgentModelSelect({
      catalog,
      provider,
      model,
      reasoningEffort = '',
      showEffort = true,
      onChange,
      layout = 'labeled',
      disabled = false,
    }) {
      const providers = catalog?.providers ?? []
      const nativeProviderSet = catalog?.nativeProviderSet ?? new Set()
      const rawProvider = String(provider || 'dsh').trim() || 'dsh'
      const rawModel = String(model || '').trim()
      const rawEffort = String(reasoningEffort || '').trim()

      // Resolve which top-level Agent Provider option is selected.
      const isNativeSubProvider = rawProvider !== 'dsh' && nativeProviderSet.has(rawProvider)
      const selectedAgentKey = isNativeSubProvider ? 'dsh' : rawProvider
      const matchedAgent = providers.find((p) => p.key === selectedAgentKey) || null
      const isDshSelected = selectedAgentKey === 'dsh'

      // Current value for the Model <select>.
      const selectedModelValue = isDshSelected
        ? (isNativeSubProvider && rawModel ? `${rawProvider}::${rawModel}` : '')
        : rawModel

      // Resolve active model metadata for reasoning efforts.
      const activeModelMeta = isDshSelected
        ? (matchedAgent?.nativeGroups ?? [])
          .find((g) => g.id === rawProvider)?.models
          ?.find((m) => m.id === rawModel) || null
        : ((matchedAgent?.models ?? []).find((m) => m.id === rawModel)
          || (!rawModel ? (matchedAgent?.models?.[0] ?? null) : null))

      const effortOptions = showEffort ? (activeModelMeta?.reasoningEfforts ?? []) : []
      const defaultEffort = activeModelMeta?.defaultEffort || ''
      const validEffortValue = effortOptions.some((e) => e.id === rawEffort) ? rawEffort : ''

      // Detect if current value is not in the active model options (preserve custom/legacy value safely).
      const hasCurrentModelOption = !selectedModelValue || (
        isDshSelected
          ? (matchedAgent?.nativeGroups ?? []).some((g) => g.id === rawProvider && g.models.some((m) => m.id === rawModel))
          : (matchedAgent?.models ?? []).some((m) => m.id === rawModel)
      )

      const handleAgentChange = (nextKey) => {
        if (nextKey === 'dsh') {
          onChange({ provider: 'dsh', model: '', reasoningEffort: '' })
          return
        }
        const target = providers.find((p) => p.key === nextKey)
        const firstModel = target?.models?.[0] ?? null
        const nextEffort = firstModel?.defaultEffort || ''
        onChange({ provider: nextKey, model: firstModel?.id ?? '', reasoningEffort: nextEffort })
      }

      const handleModelChange = (nextVal) => {
        if (isDshSelected) {
          if (!nextVal) {
            onChange({ provider: 'dsh', model: '', reasoningEffort: '' })
            return
          }
          const sep = nextVal.indexOf('::')
          if (sep > 0) {
            const nextProv = nextVal.slice(0, sep)
            const nextMod = nextVal.slice(sep + 2)
            const mMeta = (matchedAgent?.nativeGroups ?? []).find((g) => g.id === nextProv)?.models?.find((m) => m.id === nextMod)
            const keepEffort = mMeta?.reasoningEfforts?.some((e) => e.id === rawEffort) ? rawEffort : (mMeta?.defaultEffort || '')
            onChange({ provider: nextProv, model: nextMod, reasoningEffort: keepEffort })
          } else {
            onChange({ provider: 'dsh', model: nextVal, reasoningEffort: '' })
          }
          return
        }
        const mMeta = (matchedAgent?.models ?? []).find((m) => m.id === nextVal)
        const keepEffort = mMeta?.reasoningEfforts?.some((e) => e.id === rawEffort) ? rawEffort : (mMeta?.defaultEffort || '')
        onChange({ provider: selectedAgentKey, model: nextVal, reasoningEffort: keepEffort })
      }

      const handleEffortChange = (nextEffort) => {
        onChange({ provider: rawProvider, model: rawModel, reasoningEffort: nextEffort })
      }

      const selectClass = layout === 'compact' ? 'dshwg-select' : 'dshwg-input'
      const compactStyle = layout === 'compact' ? { flex: 1, minWidth: 0, height: '26px', maxWidth: 'none' } : undefined

      const agentSelect = h('select', {
        className: selectClass,
        style: compactStyle,
        value: selectedAgentKey,
        disabled,
        'aria-label': '智能体提供方',
        title: '智能体提供方',
        onChange: (e) => handleAgentChange(e.target.value),
      },
      providers.map((p) => h('option', { key: p.key, value: p.key }, p.label)),
      !matchedAgent ? h('option', { value: selectedAgentKey }, `${selectedAgentKey}（自定义）`) : null,
      )

      const modelOptions = isDshSelected
        ? [
            h('option', { key: '__default__', value: '' }, '跟随 DSH 默认模型'),
            ...(matchedAgent?.nativeGroups ?? []).map((g) => h('optgroup', { key: g.id, label: g.name },
              g.models.map((m) => h('option', { key: `${g.id}::${m.id}`, value: `${g.id}::${m.id}` }, m.name)),
            )),
          ]
        : [
            h('option', { key: '__default__', value: '' }, matchedAgent?.models?.length ? '使用该智能体默认模型' : '默认模型（暂无缓存列表）'),
            ...(matchedAgent?.models ?? []).map((m) => h('option', { key: m.id, value: m.id }, m.name)),
          ]

      const modelSelect = h('select', {
        className: selectClass,
        style: compactStyle,
        value: selectedModelValue,
        disabled,
        'aria-label': '模型',
        title: '模型',
        onChange: (e) => handleModelChange(e.target.value),
      },
      ...modelOptions,
      !hasCurrentModelOption ? h('option', { value: selectedModelValue }, isDshSelected ? `${rawProvider} · ${rawModel}` : rawModel) : null,
      )

      const effortSelect = effortOptions.length > 0
        ? h('select', {
          className: selectClass,
          style: layout === 'compact' ? { width: '92px', flexShrink: 0, height: '26px', maxWidth: 'none' } : undefined,
          value: validEffortValue,
          disabled,
          'aria-label': '思考强度',
          title: '思考强度',
          onChange: (e) => handleEffortChange(e.target.value),
        },
        h('option', { key: '__default__', value: '' }, defaultEffort ? `默认 (${defaultEffort})` : '跟随默认'),
        effortOptions.map((ef) => h('option', { key: ef.id, value: ef.id }, ef.name || ef.id)),
        )
        : null

      if (layout === 'compact') {
        return h('div', { style: { display: 'flex', gap: '6px', flex: 1, minWidth: 0 } },
          agentSelect,
          modelSelect,
          effortSelect,
        )
      }

      return h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        h('div', { className: 'dshwg-field', style: { flex: 1.2, minWidth: '130px' } },
          h('label', null, '智能体提供方'),
          agentSelect,
        ),
        h('div', { className: 'dshwg-field', style: { flex: 1.2, minWidth: '130px' } },
          h('label', null, '模型'),
          modelSelect,
        ),
        effortSelect ? h('div', { className: 'dshwg-field', style: { flex: 0.9, minWidth: '104px' } },
          h('label', null, '思考强度'),
          effortSelect,
        ) : null,
      )
    }

    // ── workspace-graph/plan-drawer.js ──
    // Plan proposal approval modal for closed-loop orchestration (`ws_propose_plan`).
    // Lets the user inspect, edit (title / role / provider / model / worktree / prompt),
    // add/remove workers, and approve-to-launch in one click.

    const WSG_WORKER_ROLES = [
      ['implementer', '实现'],
      ['researcher', '调研'],
      ['tester', '测试'],
    ]

    function WsgPlanApprovalModal({ proposal, run, modelDirectories, refSessionId, onClose, onApprove, onReject }) {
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

    // ── workspace-graph/modals.js ──
    // Modals and inspector panel for Workspace Graph v2.

    const WSG_PERMISSION_OPTIONS = [
      ['', '跟随 DSH 默认'],
      ['read-only', '只读'],
      ['workspace-write', '工作区可写'],
      ['danger-full-access', '完全权限'],
    ]

    const WSG_ROLES = [
      ['general', '通用'],
      ['decision', '主决策'],
      ['architect', '架构'],
      ['implementer', '实现'],
      ['reviewer', '审查'],
      ['researcher', '调研'],
      ['tester', '测试'],
    ]

    const WSG_ROLE_LABELS = Object.fromEntries(WSG_ROLES)

    function wsgPickRoleRoute(routingPolicy, role) {
      if (!routingPolicy || typeof routingPolicy !== 'object') return null
      const isCustom = (r) => Boolean(r && ((r.provider && r.provider !== 'dsh') || r.model || r.reasoningEffort))
      if (isCustom(routingPolicy[role])) return routingPolicy[role]
      if (['implementer', 'researcher', 'tester'].includes(role) && isCustom(routingPolicy.worker)) {
        return routingPolicy.worker
      }
      return routingPolicy[role] || null
    }

    /** Always-opens-downward role dropdown so it never clips against the window top edge. */
    function WsgRoleDropdown({ value, onChange }) {
      const [open, setOpen] = useState(false)
      const wrapRef = useRef(null)

      useEffect(() => {
        if (!open || typeof window === 'undefined') return undefined
        const onDown = (e) => {
          if (!wrapRef.current?.contains?.(e.target)) setOpen(false)
        }
        const onKey = (e) => {
          if (e.key === 'Escape') setOpen(false)
        }
        window.addEventListener('pointerdown', onDown, true)
        window.addEventListener('keydown', onKey)
        return () => {
          window.removeEventListener('pointerdown', onDown, true)
          window.removeEventListener('keydown', onKey)
        }
      }, [open])

      const currentLabel = WSG_ROLE_LABELS[value] || '通用'
      return h('div', { className: 'dshwg-role-menu-wrap', ref: wrapRef },
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-size': 'xs',
          'data-active': open ? 'true' : 'false',
          title: '切换节点角色',
          onClick: () => setOpen((v) => !v),
        },
        h('span', null, `角色：${currentLabel}`),
        h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', style: { opacity: 0.7 } },
          h('path', { d: 'M3 4.5L6 7.5L9 4.5' }),
        ),
        ),
        open ? h('div', { className: 'dshwg-role-menu' },
          WSG_ROLES.map(([k, label]) => h('button', {
            key: k,
            type: 'button',
            className: 'dshwg-role-item',
            'data-active': k === value ? 'true' : 'false',
            onClick: () => {
              setOpen(false)
              if (k !== value) onChange(k)
            },
          }, h('span', null, label), k === value ? h('span', null, '✓') : null)),
        ) : null,
      )
    }

    /**
     * Host-native embedded conversation viewer for a canvas node's real DSH session.
     * Reuses DSH's own `SessionProvider` + `sidebar.chat.conversation` slot so the
     * right panel looks, streams, and accepts prompts identically to a native tab.
     */
    const NOOP_HOOK_OBJ = () => ({})
    const NOOP_HOOK_CONV = () => ({ activeTargets: new Set() })
    const NOOP_HOOK_UNDEF = () => undefined

    function WsgEmbeddedModelSelector({ sessionId, modelDirectories, useProjection, t, fallbackProvider, fallbackModel }) {
      const directoryObj = useMemo(() => {
        try { return modelDirectories?.directoryFor?.(sessionId) ?? null } catch { return null }
      }, [modelDirectories, sessionId])
      const fallbackSelection = useMemo(() => (
        (fallbackProvider || fallbackModel)
          ? { provider: fallbackProvider || undefined, model: fallbackModel || undefined }
          : undefined
      ), [fallbackProvider, fallbackModel])
      // `useProjection` is only provided in session-scoped slots; in the root `main`
      // canvas panel fall back cleanly to the node's live provider/model metadata.
      const safeUseProjection = useMemo(() => (
        typeof useProjection === 'function'
          ? useProjection
          : () => fallbackSelection
      ), [useProjection, fallbackSelection])
      const safeT = useMemo(() => (
        typeof t === 'function' ? t : (key) => key
      ), [t])
      if (!directoryObj) return null
      return h(WsgErrorBoundary, null,
        h(UnifiedModelSelector, {
          sessionId,
          directory: directoryObj.store,
          load: () => directoryObj.load(),
          select: (selection) => directoryObj.select(selection),
          useProjection: safeUseProjection,
          t: safeT,
          locked: false,
        }),
      )
    }

    /**
     * Fixed Chat view used inside our embedded Conversation occurrence (mirrors
     * DSH's own `ui-subagent/src/client/sidebar-chat/index.tsx`).
     */
    function WsgFixedChatView(props) {
      return props.renderSlot('conversation.session', { view: 'chat' })
    }

    /**
     * Session-scoped child slot component registered as `demiurge.ws.conversation`
     * so DSH injects `useSession`, `useConversation`, `useSessions`, and
     * `renderFactorySlot` to render a 100% native real-time DSH conversation.
     */
    function WsgConversationSlotPanel({
      sessionId,
      useSession,
      useConversation,
      useSessions,
      renderFactorySlot,
      openWorkspace,
    }) {
      const useSessionHook = typeof useSession === 'function' ? useSession : NOOP_HOOK_OBJ
      const useConversationHook = typeof useConversation === 'function' ? useConversation : NOOP_HOOK_CONV
      const useSessionsHook = typeof useSessions === 'function' ? useSessions : NOOP_HOOK_UNDEF
      const session = useSessionHook((v) => v) || {}
      const conversation = useConversationHook((v) => v) || { activeTargets: new Set() }
      const active = (conversation?.activeTargets?.size ?? 0) > 0
        || (!session?.blank && !session?.awaitingFirstTurn)
        || Boolean(session?.running)
      const shellPhase = active ? 'active' : (session?.promptAttempted ? 'engaging' : 'blank')
      const summaryBlank = useSessionsHook((s) => s?.byId?.[sessionId]?.blank)
      const settling = (shellPhase === 'blank' && session?.openState === 'loading' && summaryBlank !== true)
      const hero = shellPhase === 'blank' && (session?.openState === 'open' || summaryBlank === true)
      const phase = settling ? 'settling' : (hero ? 'hero' : 'active')
      return h(WsgErrorBoundary, null,
        renderFactorySlot('conversation.content', {
          variant: 'embedded',
          phase,
          hero,
          onWorkspaceSelected: typeof openWorkspace === 'function' ? openWorkspace : () => {},
        }, {
          slots: { views: WsgFixedChatView },
        }),
      )
    }

    function WsgEmbeddedHostChat({ sessionId, getSessionsSvc, sessionsSvc, SessionProvider, renderSlot, childSlotName, onFallback }) {
      const [refState, setRefState] = useState({ status: 'loading', reference: null, error: '' })
      const svc = (typeof getSessionsSvc === 'function' ? getSessionsSvc() : null) || sessionsSvc
      const renderSlotRef = useRef(renderSlot)
      renderSlotRef.current = renderSlot
      const hasRenderSlot = typeof renderSlot === 'function'

      useEffect(() => {
        if (!sessionId) {
          setRefState({ status: 'empty', reference: null, error: '' })
          return undefined
        }
        if (!svc || typeof svc.retain !== 'function' || !SessionProvider || !hasRenderSlot) {
          setRefState({ status: 'unavailable', reference: null, error: '当前宿主未暴露嵌入式会话插槽' })
          return undefined
        }
        let released = false
        let ref = null
        const ac = typeof AbortController === 'function' ? new AbortController() : null
        try {
          // Match DSH's official `ui-subagent` resource provider: pass `facets: { conversation: true }`
          // so cold/non-active sessions actually load their conversation history, and NEVER use `'mainView'`.
          ref = svc.retain(sessionId, {
            source: 'sidebarChat',
            facets: { conversation: true },
            ...(ac ? { signal: ac.signal } : {}),
          })
          if (!ref) {
            setRefState({ status: 'unavailable', reference: null, error: '未能获取会话引用' })
            return undefined
          }
          setRefState({ status: 'ready', reference: ref, error: '' })
        } catch (error) {
          if (!released) {
            setRefState({ status: 'unavailable', reference: null, error: String(error?.message ?? error) })
          }
        }
        return () => {
          released = true
          try { ac?.abort?.() } catch { /* ignore */ }
          try { ref?.release?.() } catch { /* ignore */ }
        }
      }, [sessionId, svc, SessionProvider, hasRenderSlot])

      if (refState.status === 'loading') {
        return h('div', { className: 'dshwg-empty' }, '正在加载宿主实时会话…')
      }
      if (refState.status !== 'ready' || !refState.reference) {
        return onFallback(refState.error)
      }

      return h(WsgErrorBoundary, null,
        h(SessionProvider, { session: refState.reference },
          renderSlotRef.current(childSlotName || 'demiurge.ws.conversation', {}),
        ),
      )
    }

    function WsgCrossProjectModal({ projects, currentWorkspaceId, onClose, onAdd }) {
      const [query, setQuery] = useState('')
      const q = query.trim().toLowerCase()
      const otherProjects = (projects || []).filter((p) => p.workspaceId !== currentWorkspaceId)

      useEffect(() => {
        const onKeyDown = (e) => { if (e.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])

      return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: onClose },
        h('div', { className: 'dshwg-modal', onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, '引入跨项目会话节点'),
            h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '关闭'),
          ),
          h('input', {
            className: 'dshwg-input',
            placeholder: '搜索项目名或会话标题…',
            value: query,
            onChange: (e) => setQuery(e.target.value),
          }),
          otherProjects.length === 0
            ? h('div', { className: 'dshwg-empty' }, '暂无其他项目可引入')
            : otherProjects.map((proj) => {
              const hits = (proj.sessions || []).filter((s) =>
                !q || proj.title.toLowerCase().includes(q) || (s.title || '').toLowerCase().includes(q),
              )
              if (hits.length === 0) return null
              return h('div', { key: proj.workspaceId, style: { display: 'flex', flexDirection: 'column', gap: '5px' } },
                h('div', { style: { fontSize: '12px', fontWeight: 650, color: 'var(--dsw-alias-brand-text, var(--dsw-alias-brand-primary, #4d6bfe))' } }, `${proj.title} (${hits.length})`),
                hits.slice(0, 12).map((s) => h('div', { key: s.sessionId, className: 'dshwg-list-item' },
                  h('div', { style: { minWidth: 0, flex: 1 } },
                    h('div', { style: { fontWeight: 600, fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, s.title),
                    h('div', { style: { fontSize: '11px', opacity: 0.7 } }, `${s.provider || 'dsh'}${s.model ? ` · ${s.model}` : ''}`),
                  ),
                  h('button', {
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-variant': 'primary',
                    'data-size': 'xs',
                    onClick: () => onAdd(proj, s),
                  }, '引入到画布'),
                )),
                hits.length > 12 ? h('div', { style: { fontSize: '11px', opacity: 0.65, paddingLeft: '4px' } }, `还有 ${hits.length - 12} 个会话，可输入关键词筛选…`) : null,
              )
            }),
        ),
      )
    }

    const WSG_OVERRIDE_ROLES = [
      ['decision', '主决策（强）'],
      ['architect', '架构（强）'],
      ['implementer', '实现（快）'],
      ['researcher', '调研（快）'],
      ['tester', '测试（快）'],
      ['reviewer', '审查（强）'],
      ['general', '通用（兜底）'],
    ]

    function WsgCreateSessionModal({ projects, currentWorkspaceId, nodes, defaultUpstreamId, defaultRole = 'general', defaultPos = null, routingPolicy, modelDirectories, refSessionId, onClose, onCreate }) {
      const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
      const initialSlot = wsgPickRoleRoute(routingPolicy, defaultRole)
      const [title, setTitle] = useState('')
      const [prompt, setPrompt] = useState('')
      const [targetWorkspaceId, setTargetWorkspaceId] = useState(currentWorkspaceId || '')
      const [role, setRole] = useState(defaultRole || 'general')
      const [startClosedLoop, setStartClosedLoop] = useState(true)
      const [maxRounds, setMaxRounds] = useState(3)
      const [isolation, setIsolation] = useState('shared')
      const [permissionPreset, setPermissionPreset] = useState('')
      const [fanOut, setFanOut] = useState(false)
      const [provider, setProvider] = useState(initialSlot?.provider || 'dsh')
      const [model, setModel] = useState(initialSlot?.model || '')
      const [reasoningEffort, setReasoningEffort] = useState(initialSlot?.reasoningEffort || '')
      const routeTouchedRef = useRef(false)
      const [fanOutRows, setFanOutRows] = useState(() => [
        { id: 1, provider: 'dsh', model: '', reasoningEffort: '' },
        { id: 2, provider: nativeProviderId || 'codex-native', model: '', reasoningEffort: '' },
      ])
      const fanOutSeqRef = useRef(3)
      const [upstreamId, setUpstreamId] = useState(defaultUpstreamId || '')
      const [upstreamMode, setUpstreamMode] = useState('brief')
      // Per-creation temporary advanced overrides (all default to '' = follow global/project settings).
      const [showAdvanced, setShowAdvanced] = useState(false)
      const [advAutomationMode, setAdvAutomationMode] = useState('')
      const [advReviewPolicy, setAdvReviewPolicy] = useState('')
      const [advMaxParallel, setAdvMaxParallel] = useState('')
      const [advMaxRounds, setAdvMaxRounds] = useState('')
      const [advMaxAutoNodes, setAdvMaxAutoNodes] = useState('')
      const [advDefaultIsolation, setAdvDefaultIsolation] = useState('')
      const [advAutoNudgeLimit, setAdvAutoNudgeLimit] = useState('')
      const [advRoleRoutes, setAdvRoleRoutes] = useState({})
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      const advCustomCount = [
        advAutomationMode,
        advReviewPolicy,
        advMaxParallel,
        advMaxRounds,
        advMaxAutoNodes,
        advDefaultIsolation,
        advAutoNudgeLimit,
      ].filter(Boolean).length + Object.keys(advRoleRoutes).length

      const resetAllAdvanced = () => {
        setAdvAutomationMode('')
        setAdvReviewPolicy('')
        setAdvMaxParallel('')
        setAdvMaxRounds('')
        setAdvMaxAutoNodes('')
        setAdvDefaultIsolation('')
        setAdvAutoNudgeLimit('')
        setAdvRoleRoutes({})
      }

      const setRoleRouteOverride = (roleKey, nextVal) => {
        setAdvRoleRoutes((prev) => {
          const next = { ...prev }
          if (!nextVal) {
            delete next[roleKey]
          } else {
            next[roleKey] = {
              provider: nextVal.provider || 'dsh',
              model: nextVal.model || '',
              reasoningEffort: nextVal.reasoningEffort || '',
            }
          }
          return next
        })
      }

      useEffect(() => {
        const onKeyDown = (e) => { if (e.key === 'Escape' && !busy) onClose() }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [busy, onClose])

      const updateFanOutRow = (id, patch) => {
        setFanOutRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
      }
      const removeFanOutRow = (id) => {
        setFanOutRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev))
      }
      const addFanOutRow = () => {
        const registered = agentCatalog.providers || []
        const nextAgent = registered[fanOutRows.length % Math.max(1, registered.length)]
        const nextProv = nextAgent?.key || 'dsh'
        const nextModel = nextProv !== 'dsh' ? (nextAgent?.models?.[0]?.id ?? '') : ''
        setFanOutRows((prev) => [...prev, { id: fanOutSeqRef.current++, provider: nextProv, model: nextModel }])
      }

      const labelForRoute = (prov, mdl) => {
        const found = (agentCatalog.providers || []).find((p) => p.key === prov)
        const base = found?.label || prov || 'DSH'
        return mdl ? `${base} · ${mdl}` : base
      }

      const submit = async () => {
        setBusy(true)
        setErr('')
        try {
          const fanOutRoutes = fanOut
            ? fanOutRows.map((row) => {
              const prov = String(row.provider || 'dsh').trim() || 'dsh'
              const mdl = String(row.model || '').trim() || null
              const eff = String(row.reasoningEffort || '').trim() || null
              return { provider: prov, model: mdl, reasoningEffort: eff, isolation, label: labelForRoute(prov, mdl) }
            })
            : null
          const runOverrides = (() => {
            const out = {}
            if (advAutomationMode) out.automationMode = advAutomationMode
            if (advReviewPolicy) out.reviewPolicy = advReviewPolicy
            if (advMaxParallel) out.maxParallel = Number(advMaxParallel)
            if (advMaxRounds !== '') out.maxRounds = Number(advMaxRounds) === 0 ? 0 : Number(advMaxRounds)
            if (advMaxAutoNodes) out.maxAutoNodes = Number(advMaxAutoNodes)
            if (advDefaultIsolation) out.defaultIsolation = advDefaultIsolation
            if (advAutoNudgeLimit !== '') out.autoNudgeLimit = Number(advAutoNudgeLimit)
            const roleKeys = Object.keys(advRoleRoutes)
            if (roleKeys.length > 0) {
              const rp = {}
              for (const rk of roleKeys) {
                const slot = advRoleRoutes[rk]
                if (!slot?.provider) continue
                rp[rk] = {
                  provider: slot.provider,
                  model: slot.model || null,
                  reasoningEffort: slot.reasoningEffort || null,
                }
              }
              if (Object.keys(rp).length > 0) out.routingPolicy = rp
            }
            return Object.keys(out).length > 0 ? out : null
          })()
          const effectiveRounds = advMaxRounds !== ''
            ? (Number(advMaxRounds) === 0 ? 0 : Math.max(1, Math.min(10, Number(advMaxRounds) || 3)))
            : (Number(maxRounds) === 0 ? 0 : Math.max(1, Math.min(6, Number(maxRounds) || 3)))
          await onCreate({
            targetWorkspaceId: targetWorkspaceId || currentWorkspaceId,
            title: title.trim(),
            prompt: prompt.trim(),
            provider: String(provider || 'dsh').trim() || 'dsh',
            model: String(model || '').trim() || null,
            reasoningEffort: String(reasoningEffort || '').trim() || null,
            role,
            startClosedLoop: role === 'decision' && !fanOut && startClosedLoop,
            maxRounds: effectiveRounds,
            isolation,
            permissionPreset: permissionPreset || null,
            fanOutRoutes,
            upstreamEdges: upstreamId ? [{ from: upstreamId, mode: upstreamMode }] : [],
            ...(runOverrides ? { runOverrides } : {}),
            ...(defaultPos && Number.isFinite(defaultPos.x) && Number.isFinite(defaultPos.y)
              ? { x: Math.round(defaultPos.x), y: Math.round(defaultPos.y) }
              : {}),
          })
          onClose()
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: () => { if (!busy) onClose() } },
        h('div', {
          className: 'dshwg-modal',
          style: showAdvanced ? { width: 'min(700px, 94vw)', maxHeight: '88vh', overflow: 'hidden' } : { maxHeight: '88vh', overflow: 'hidden' },
          onClick: (e) => e.stopPropagation(),
        },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, fanOut ? '多模型并行扇出（Fan-out）' : '新建并委派真实会话'),
            h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
          ),
          h('div', { className: 'dshwg-modal-body' },
            h('div', { className: 'dshwg-field' },
            h('label', null, '目标项目（可跨项目委派）'),
            h('select', { className: 'dshwg-input', value: targetWorkspaceId, onChange: (e) => setTargetWorkspaceId(e.target.value) },
              (projects || []).filter((p) => p.workspaceId !== '__unassigned__').map((p) =>
                h('option', { key: p.workspaceId, value: p.workspaceId }, `${p.title}${p.workspaceId === currentWorkspaceId ? ' (当前项目)' : ' (跨项目)'}`),
              ),
            ),
          ),
          h('div', { className: 'dshwg-field' },
            h('label', null, '标题'),
            h('input', { className: 'dshwg-input', value: title, onChange: (e) => setTitle(e.target.value), placeholder: '例如：重构鉴权中间件' }),
          ),
          h('div', { className: 'dshwg-field' },
            h('label', null, '初始任务指令'),
            h('textarea', { className: 'dshwg-textarea', value: prompt, onChange: (e) => setPrompt(e.target.value), placeholder: '输入要委派给该会话的任务…' }),
          ),
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '120px' } },
              h('label', null, '角色'),
              h('select', {
                className: 'dshwg-input',
                value: role,
                onChange: (e) => {
                  const nextRole = e.target.value
                  setRole(nextRole)
                  if (!routeTouchedRef.current && routingPolicy) {
                    const slot = wsgPickRoleRoute(routingPolicy, nextRole)
                    if (slot) {
                      setProvider(slot.provider || 'dsh')
                      setModel(slot.model || '')
                      setReasoningEffort(slot.reasoningEffort || '')
                    }
                  }
                },
              },
              WSG_ROLES.map(([k, v]) => h('option', { key: k, value: k }, v)),
              ),
            ),
            h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '120px' } },
              h('label', null, '目录隔离'),
              h('select', { className: 'dshwg-input', value: isolation, onChange: (e) => setIsolation(e.target.value) },
                h('option', { value: 'shared' }, 'shared（共享目录）'),
                h('option', { value: 'worktree' }, 'worktree（独立 Git 工作树）'),
              ),
            ),
            h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '120px' } },
              h('label', { title: '默认跟随 DSH 全局默认权限设置；也可为本次会话单独指定' }, '权限预设'),
              h('select', { className: 'dshwg-input', value: permissionPreset, onChange: (e) => setPermissionPreset(e.target.value) },
                WSG_PERMISSION_OPTIONS.map(([val, label]) => h('option', { key: val || 'auto', value: val }, label)),
              ),
            ),
          ),
          role === 'decision' && !fanOut ? h('div', {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '8px 10px',
              borderRadius: '8px',
              border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22))',
              background: 'var(--dsw-alias-bg-layer-2, rgba(77,107,254,.05))',
            },
          },
          h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 500, cursor: 'pointer' } },
            h('input', {
              type: 'checkbox',
              checked: startClosedLoop,
              onChange: (e) => setStartClosedLoop(e.target.checked),
            }),
            '创建时立即启用闭环编排（设为主决策主控节点）',
          ),
          startClosedLoop ? h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0, fontSize: '11.5px' } },
            h('span', { style: { opacity: 0.72 } }, '最大轮次'),
            h('select', {
              className: 'dshwg-select',
              style: { height: '24px', minWidth: '64px' },
              value: String(maxRounds),
              onChange: (e) => {
                const v = Number(e.target.value)
                setMaxRounds(Number.isFinite(v) && v === 0 ? 0 : (v || 3))
              },
            },
            [1, 2, 3, 4, 5, 6].map((n) => h('option', { key: n, value: String(n) }, `${n} 轮`)),
            h('option', { key: '0', value: '0' }, '不限轮次（无进展自动暂停）'),
            ),
          ) : null,
          ) : null,
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'flex-end' } },
            h('div', { className: 'dshwg-field', style: { flex: 2 } },
              h('label', null, '关联上游会话（可选）'),
              h('select', { className: 'dshwg-input', value: upstreamId, onChange: (e) => setUpstreamId(e.target.value) },
                h('option', { value: '' }, '不关联'),
                (nodes || []).filter((n) => !n.hiddenOnCanvas).map((n) =>
                  h('option', { key: n.id, value: n.id }, `${n.alias || n.title}`),
                ),
              ),
            ),
            h('div', { className: 'dshwg-field', style: { flex: 1 } },
              h('label', null, '连线模式'),
              h('select', { className: 'dshwg-input', value: upstreamMode, onChange: (e) => setUpstreamMode(e.target.value) },
                h('option', { value: 'brief' }, '虚线 · 简介'),
                h('option', { value: 'full' }, '实线 · 全文'),
              ),
            ),
          ),
          h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
            h('input', { type: 'checkbox', checked: fanOut, onChange: (e) => setFanOut(e.target.checked) }),
            '开启多模型并行对比（同一指令同时发给多个智能体/模型横向对比；若要主决策拆解多子任务请保持取消勾选）',
          ),
          fanOut
            ? h('div', { className: 'dshwg-field', style: { gap: '6px' } },
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
                h('label', null, '并行对比组合（智能体提供方 + 模型）'),
                h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: addFanOutRow }, '+ 添加对比组合'),
              ),
              fanOutRows.map((row, idx) => h('div', { key: row.id, style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                h('span', { style: { fontSize: '11px', opacity: 0.65, width: '20px', textAlign: 'center', flexShrink: 0 } }, `#${idx + 1}`),
                h(WsgAgentModelSelect, {
                  catalog: agentCatalog,
                  provider: row.provider,
                  model: row.model,
                  reasoningEffort: row.reasoningEffort || '',
                  layout: 'compact',
                  disabled: busy,
                  onChange: (next) => updateFanOutRow(row.id, next),
                }),
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-variant': 'ghost',
                  disabled: busy || fanOutRows.length <= 1,
                  onClick: () => removeFanOutRow(row.id),
                }, '移除'),
              )),
            )
            : h(WsgAgentModelSelect, {
              catalog: agentCatalog,
              provider,
              model,
              reasoningEffort,
              layout: 'labeled',
              disabled: busy,
              onChange: (next) => {
                routeTouchedRef.current = true
                setProvider(next.provider)
                setModel(next.model)
                setReasoningEffort(next.reasoningEffort || '')
              },
            }),
          h('div', {
            style: {
              border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22))',
              borderRadius: '8px',
              background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.04))',
              flexShrink: 0,
            },
          },
          h('div', {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '8px 10px',
              cursor: 'pointer',
              userSelect: 'none',
            },
            role: 'button',
            tabIndex: 0,
            'aria-expanded': showAdvanced ? 'true' : 'false',
            onClick: () => setShowAdvanced((v) => !v),
            onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowAdvanced((v) => !v) } },
          },
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 500 } },
            h('span', { style: { fontSize: '10px', opacity: 0.72 } }, showAdvanced ? '▾' : '▸'),
            '高级设置（仅本次新建生效，默认跟随全局）',
          ),
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
            advCustomCount > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, `已自定义 ${advCustomCount} 项`) : null,
            advCustomCount > 0 ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              disabled: busy,
              onClick: (e) => { e.stopPropagation(); resetAllAdvanced() },
            }, '恢复跟随全局') : null,
          ),
          ),
          showAdvanced ? h('div', {
            style: {
              borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.18))',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            },
          },
          h('div', { style: { fontSize: '11.5px', opacity: 0.74 } },
            '以下临时设置仅作用于本次新建的会话及其闭环任务，不会修改全局设置或当前项目默认策略。',
          ),
          h('div', { style: { fontSize: '12px', fontWeight: 600 } }, '本次编排策略（默认跟随全局）'),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' } },
            h('div', { className: 'dshwg-field' },
              h('label', null, '编排模式'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advAutomationMode, onChange: (e) => setAdvAutomationMode(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                h('option', { value: 'manual' }, '手动'),
                h('option', { value: 'semi_auto' }, '审批建点'),
                h('option', { value: 'full_auto' }, '全自动'),
              ),
            ),
            h('div', { className: 'dshwg-field' },
              h('label', null, '审查策略'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advReviewPolicy, onChange: (e) => setAdvReviewPolicy(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                h('option', { value: 'lead_direct' }, '主决策直接统一验收（省钱推荐）'),
                h('option', { value: 'auto_by_scale' }, '大规模任务自动增加审查节点'),
                h('option', { value: 'always_reviewer' }, '始终增加独立审查节点'),
              ),
            ),
            h('div', { className: 'dshwg-field' },
              h('label', null, '最大并发编排节点数'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advMaxParallel, onChange: (e) => setAdvMaxParallel(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                [1, 2, 3, 4, 5, 6, 8].map((n) => h('option', { key: n, value: String(n) }, `${n}`)),
              ),
            ),
            h('div', { className: 'dshwg-field' },
              h('label', null, '闭环最大回流轮次'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advMaxRounds, onChange: (e) => setAdvMaxRounds(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                [1, 2, 3, 4, 5, 6, 8, 10].map((n) => h('option', { key: n, value: String(n) }, `${n} 轮`)),
                h('option', { value: '0' }, '不限轮次（无进展自动暂停）'),
              ),
            ),
            h('div', { className: 'dshwg-field' },
              h('label', null, '全自动单次建点安全上限'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advMaxAutoNodes, onChange: (e) => setAdvMaxAutoNodes(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                [2, 3, 5, 8, 12].map((n) => h('option', { key: n, value: String(n) }, `${n} 个节点`)),
              ),
            ),
            h('div', { className: 'dshwg-field' },
              h('label', null, '新建执行节点默认目录隔离'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advDefaultIsolation, onChange: (e) => setAdvDefaultIsolation(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                h('option', { value: 'shared' }, 'shared（共享目录）'),
                h('option', { value: 'worktree' }, 'worktree（独立 Git 工作树）'),
              ),
            ),
            h('div', { className: 'dshwg-field' },
              h('label', null, '忘调交接工具自动轻提醒次数'),
              h('select', { className: 'dshwg-input', disabled: busy, value: advAutoNudgeLimit, onChange: (e) => setAdvAutoNudgeLimit(e.target.value) },
                h('option', { value: '' }, '跟随全局'),
                h('option', { value: '0' }, '0 次（关闭）'),
                h('option', { value: '1' }, '1 次（推荐）'),
                h('option', { value: '2' }, '2 次'),
              ),
            ),
          ),
          h('div', { style: { fontSize: '12px', fontWeight: 600, paddingTop: '4px', borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.14))' } },
            '本次角色默认路由分层（默认跟随全局）',
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
            WSG_OVERRIDE_ROLES.map(([rk, rLabel]) => {
              const customSlot = advRoleRoutes[rk] || null
              const globalSlot = wsgPickRoleRoute(routingPolicy, rk)
              return h('div', {
                key: rk,
                style: {
                  display: 'grid',
                  gridTemplateColumns: '94px minmax(0, 1fr)',
                  alignItems: 'center',
                  gap: '8px',
                },
              },
              h('span', { style: { fontSize: '11.5px', fontWeight: 500, whiteSpace: 'nowrap' } }, rLabel),
              customSlot
                ? h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
                  h('div', { style: { flex: 1, minWidth: 0 } },
                    h(WsgAgentModelSelect, {
                      catalog: agentCatalog,
                      provider: customSlot.provider,
                      model: customSlot.model,
                      reasoningEffort: customSlot.reasoningEffort || '',
                      layout: 'compact',
                      disabled: busy,
                      onChange: (next) => setRoleRouteOverride(rk, next),
                    }),
                  ),
                  h('button', {
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-size': 'xs',
                    'data-variant': 'ghost',
                    disabled: busy,
                    title: '恢复此角色跟随全局路由',
                    onClick: () => setRoleRouteOverride(rk, null),
                  }, '跟随全局'),
                )
                : h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('select', {
                    className: 'dshwg-input',
                    disabled: busy,
                    value: '__inherit__',
                    onChange: (e) => {
                      if (e.target.value === '__custom__') {
                        setRoleRouteOverride(rk, {
                          provider: globalSlot?.provider || 'dsh',
                          model: globalSlot?.model || '',
                          reasoningEffort: globalSlot?.reasoningEffort || '',
                        })
                      }
                    },
                  },
                  h('option', { value: '__inherit__' },
                    `跟随全局${globalSlot?.provider && globalSlot.provider !== 'dsh' ? `（当前：${globalSlot.provider}${globalSlot.model ? ` · ${globalSlot.model}` : ''}）` : ''}`,
                  ),
                  h('option', { value: '__custom__' }, '临时自定义本次智能体/模型…'),
                  ),
                ),
              )
            }),
          ),
          ) : null,
          ),
          ),
          err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
          h('div', { className: 'dshwg-modal-foot' },
            h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '取消'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit },
              busy ? '创建中…' : (fanOut ? '并发创建并运行' : '创建真实会话'),
            ),
          ),
        ),
      )
    }

    function WsgPlaybookEditorPane({ store, filePath, compact = false }) {
      const [content, setContent] = useState('')
      const [loading, setLoading] = useState(false)
      const [saving, setSaving] = useState(false)
      const [dirty, setDirty] = useState(false)
      const [obsidianUri, setObsidianUri] = useState(null)
      const [statusMsg, setStatusMsg] = useState('')
      const [err, setErr] = useState('')

      useEffect(() => {
        if (!store?.readPlaybook || !filePath) return undefined
        let cancelled = false
        setLoading(true)
        setErr('')
        setStatusMsg('')
        setDirty(false)
        store.readPlaybook(filePath)
          .then((res) => {
            if (cancelled) return
            setContent(res?.file?.content ?? '')
            setObsidianUri(res?.obsidianUri ?? null)
          })
          .catch((e) => {
            if (!cancelled) setErr(String(e?.message ?? e))
          })
          .finally(() => {
            if (!cancelled) setLoading(false)
          })
        return () => { cancelled = true }
      }, [store, filePath])

      const handleSave = async () => {
        if (!store?.savePlaybook || !filePath) return
        setSaving(true)
        setErr('')
        setStatusMsg('')
        try {
          await store.savePlaybook(filePath, content)
          setDirty(false)
          setStatusMsg('已保存到本地 .md 手册')
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setSaving(false)
        }
      }

      return h('div', {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          flex: compact ? undefined : 1,
          minHeight: compact ? '240px' : 0,
          padding: compact ? 0 : '12px',
          overflow: 'hidden',
        },
      },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
          h('span', { style: { fontSize: '11px', opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }, title: filePath }, filePath),
          h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
            obsidianUri ? h('a', {
              href: obsidianUri,
              className: 'dshwg-btn',
              'data-size': 'xs',
              style: { textDecoration: 'none' },
            }, '在 Obsidian 打开') : null,
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'primary',
              disabled: saving || loading || !dirty,
              onClick: handleSave,
            }, saving ? '保存中…' : (dirty ? '保存手册' : '已保存')),
          ),
        ),
        loading
          ? h('div', { style: { fontSize: '12px', opacity: 0.7, padding: '12px 0' } }, '正在读取执行手册…')
          : h('textarea', {
            className: 'dshwg-textarea',
            style: {
              flex: 1,
              minHeight: compact ? '210px' : '320px',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              fontSize: '12px',
              lineHeight: 1.55,
              resize: compact ? 'vertical' : 'none',
            },
            value: content,
            disabled: saving,
            onChange: (e) => { setContent(e.target.value); setDirty(true); setStatusMsg('') },
          }),
        statusMsg ? h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-state-success-primary, #16a34a)' } }, statusMsg) : null,
        err ? h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' } }, err) : null,
      )
    }

    function WsgRoutingPolicyModal({
      policy,
      playbookConfig,
      playbookTarget,
      projectMemoryStatus,
      store,
      modelDirectories,
      refSessionId,
      onClose,
      onSave,
    }) {
      const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
      const slotOf = (r) => {
        const picked = wsgPickRoleRoute(policy, r)
        return {
          provider: picked?.provider || 'dsh',
          model: picked?.model || '',
          reasoningEffort: picked?.reasoningEffort || '',
        }
      }
      const [decision, setDecision] = useState(() => slotOf('decision'))
      const [architect, setArchitect] = useState(() => slotOf('architect'))
      const [implementer, setImplementer] = useState(() => slotOf('implementer'))
      const [researcher, setResearcher] = useState(() => slotOf('researcher'))
      const [tester, setTester] = useState(() => slotOf('tester'))
      const [reviewer, setReviewer] = useState(() => slotOf('reviewer'))
      const [general, setGeneral] = useState(() => slotOf('general'))
      const [maxAutoNodes, setMaxAutoNodes] = useState(() => Number(policy?.maxAutoNodes) || 5)
      const [reviewPolicy, setReviewPolicy] = useState(() => policy?.reviewPolicy || 'lead_direct')
      const [autoReviewScaleThreshold, setAutoReviewScaleThreshold] = useState(() => Number(policy?.autoReviewScaleThreshold) || 3)
      const [pbMode, setPbMode] = useState(() => playbookConfig?.mode || 'inherit')
      const [pbCustomDir, setPbCustomDir] = useState(() => playbookConfig?.customDir || '')
      const [pbVaultPath, setPbVaultPath] = useState(() => playbookConfig?.obsidianVaultPath || '')
      const [pbSubdir, setPbSubdir] = useState(() => playbookConfig?.obsidianSubdir || 'Demiurge')
      const [pbMigrate, setPbMigrate] = useState(true)
      const [memStatus, setMemStatus] = useState(() => projectMemoryStatus || null)
      const [editingDocKind, setEditingDocKind] = useState(null) // 'memory' | 'agents' | null
      const [editingDocText, setEditingDocText] = useState('')
      const [docBusy, setDocBusy] = useState(false)
      const [obsidianInfo, setObsidianInfo] = useState(null)
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')
      const [infoMsg, setInfoMsg] = useState('')

      useEffect(() => {
        const onKeyDown = (e) => { if (e.key === 'Escape' && !busy) onClose() }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [busy, onClose])

      useEffect(() => {
        if (!store?.detectObsidian) return undefined
        let cancelled = false
        store.detectObsidian().then((res) => { if (!cancelled) setObsidianInfo(res) }).catch(() => {})
        return () => { cancelled = true }
      }, [store])

      const submit = async () => {
        setBusy(true)
        setErr('')
        setInfoMsg('')
        try {
          const cleanSlot = (s) => ({
            provider: s?.provider || 'dsh',
            model: s?.model || null,
            reasoningEffort: s?.reasoningEffort || null,
          })
          await onSave({
            decision: cleanSlot(decision),
            architect: cleanSlot(architect),
            implementer: cleanSlot(implementer),
            researcher: cleanSlot(researcher),
            tester: cleanSlot(tester),
            worker: cleanSlot(implementer),
            reviewer: cleanSlot(reviewer),
            general: cleanSlot(general),
            maxAutoNodes: Math.max(1, Math.min(12, Math.round(Number(maxAutoNodes) || 5))),
            reviewPolicy,
            autoReviewScaleThreshold: Math.max(2, Math.min(8, Math.round(Number(autoReviewScaleThreshold) || 3))),
          })
          if (store?.updatePlaybookConfig) {
            const res = await store.updatePlaybookConfig({
              mode: pbMode,
              customDir: pbCustomDir.trim() || null,
              obsidianVaultPath: pbVaultPath.trim() || null,
              obsidianSubdir: pbSubdir.trim() || 'Demiurge',
              obsidianCompatFormat: pbMode === 'obsidian' ? true : null,
            }, { migrate: pbMigrate, removeSource: false })
            if (res?.migration?.migrated > 0) {
              setInfoMsg(`已迁移 ${res.migration.migrated} 个手册文件（原文件已保留备份）`)
            }
          }
          onClose()
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleOpenDir = async () => {
        if (!store?.openPlaybookDir) return
        setErr('')
        setInfoMsg('')
        try {
          const res = await store.openPlaybookDir()
          setInfoMsg(`已打开目录：${res?.rootDir || ''}`)
        } catch (e) {
          setErr(String(e?.message ?? e))
        }
      }

      const handleInitMemory = async () => {
        if (!store?.memoryAction) return
        setDocBusy(true)
        setErr('')
        setInfoMsg('')
        try {
          const res = await store.memoryAction({ action: 'init' })
          if (res?.status) setMemStatus(res.status)
          const count = res?.created?.length ?? 0
          setInfoMsg(count > 0 ? `已在项目根目录初始化 ${count} 个文件（已有文件未覆盖）` : '项目根目录已存在 PROJECT_MEMORY.md 与 AGENTS.md')
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setDocBusy(false)
        }
      }

      const handleOpenDocEditor = async (kind) => {
        if (!store?.memoryAction) return
        if (editingDocKind === kind) { setEditingDocKind(null); return }
        setDocBusy(true)
        setErr('')
        try {
          const res = await store.memoryAction({ action: 'read', kind })
          setEditingDocKind(kind)
          setEditingDocText(res?.doc?.content ?? '')
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setDocBusy(false)
        }
      }

      const handleSaveDocEditor = async () => {
        if (!store?.memoryAction || !editingDocKind) return
        setDocBusy(true)
        setErr('')
        setInfoMsg('')
        try {
          const res = await store.memoryAction({ action: 'save', kind: editingDocKind, content: editingDocText })
          if (res?.status) setMemStatus(res.status)
          setInfoMsg(`已保存到项目根目录 ${editingDocKind === 'agents' ? 'AGENTS.md' : 'PROJECT_MEMORY.md'}`)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setDocBusy(false)
        }
      }

      const currentRootDir = playbookTarget?.rootDir || ''
      const obsidianOpenUri = currentRootDir ? `obsidian://open?path=${encodeURIComponent(currentRootDir)}` : null

      return h('div', { className: 'dshwg-modal-backdrop', role: 'dialog', 'aria-modal': 'true', onClick: () => { if (!busy) onClose() } },
        h('div', { className: 'dshwg-modal', style: { width: 'min(580px, 95%)', maxHeight: '90vh', overflow: 'auto' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, '路由策略与手册位置设置'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
          ),
          h('div', { style: { fontSize: '12px', lineHeight: 1.5, opacity: 0.78 } },
            '配置后，主决策在「审批建点」或「全自动」模式提交规划时，将自动按此分层套用模型、审查策略与 Markdown 执行手册保存位置。',
          ),
          [
            ['主决策节点（建议强模型）', decision, setDecision],
            ['架构节点（建议强模型）', architect, setArchitect],
            ['实现节点（建议快/小模型）', implementer, setImplementer],
            ['调研节点（建议快/小模型）', researcher, setResearcher],
            ['测试节点（建议快/小模型）', tester, setTester],
            ['审查节点（建议强模型）', reviewer, setReviewer],
            ['通用节点（默认兜底）', general, setGeneral],
          ].map(([label, state, setter]) => h('div', { key: label, className: 'dshwg-field' },
            h('label', { style: { fontWeight: 600 } }, label),
            h(WsgAgentModelSelect, {
              catalog: agentCatalog,
              provider: state.provider,
              model: state.model,
              reasoningEffort: state.reasoningEffort,
              layout: 'compact',
              disabled: busy,
              onChange: (next) => setter({
                provider: next.provider || 'dsh',
                model: next.model || '',
                reasoningEffort: next.reasoningEffort || '',
              }),
            }),
          )),
          h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
            h('div', { className: 'dshwg-field', style: { flex: 2, minWidth: '180px' } },
              h('label', { style: { fontWeight: 600 } }, '审查策略'),
              h('select', { className: 'dshwg-input', value: reviewPolicy, disabled: busy, onChange: (e) => setReviewPolicy(e.target.value) },
                h('option', { value: 'lead_direct' }, '主决策直接统一验收（省钱推荐）'),
                h('option', { value: 'auto_by_scale' }, '按规模自动启用独立审查'),
                h('option', { value: 'always_reviewer' }, '始终启用独立审查节点'),
              ),
            ),
            reviewPolicy === 'auto_by_scale' ? h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '110px' } },
              h('label', null, '触发阈值'),
              h('input', { type: 'number', min: 2, max: 8, className: 'dshwg-input', value: autoReviewScaleThreshold, disabled: busy, onChange: (e) => setAutoReviewScaleThreshold(Number(e.target.value) || 3) }),
            ) : null,
            h('div', { className: 'dshwg-field', style: { flex: 1, minWidth: '110px' } },
              h('label', null, '自动建点上限'),
              h('input', { type: 'number', min: 1, max: 12, className: 'dshwg-input', value: maxAutoNodes, disabled: busy, onChange: (e) => setMaxAutoNodes(Number(e.target.value) || 5) }),
            ),
          ),
          h('div', { style: { borderTop: '1px solid var(--border-subtle, rgba(128,128,128,0.2))', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
              h('label', { style: { fontWeight: 600, fontSize: '12.5px' } }, '本项目 Markdown 手册保存位置'),
              h('div', { style: { display: 'inline-flex', gap: '6px' } },
                currentRootDir ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: handleOpenDir }, '打开目录') : null,
                obsidianInfo?.installed && obsidianOpenUri ? h('a', { href: obsidianOpenUri, className: 'dshwg-btn', 'data-size': 'xs', style: { textDecoration: 'none' } }, '在 Obsidian 打开') : null,
              ),
            ),
            h('select', { className: 'dshwg-input', value: pbMode, disabled: busy, onChange: (e) => setPbMode(e.target.value) },
              h('option', { value: 'inherit' }, '跟随全局设置（默认）'),
              h('option', { value: 'workspace' }, '本项目内（.demiurge/orchestration）'),
              h('option', { value: 'obsidian' }, obsidianInfo?.installed ? '指定 Obsidian Vault' : '指定 Obsidian Vault（未检测到本机安装）'),
              h('option', { value: 'custom' }, '自定义绝对路径'),
            ),
            pbMode === 'custom' ? h('input', {
              className: 'dshwg-input',
              placeholder: '输入项目手册保存的绝对路径…',
              value: pbCustomDir,
              disabled: busy,
              onChange: (e) => setPbCustomDir(e.target.value),
            }) : null,
            pbMode === 'obsidian' ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              obsidianInfo?.vaults?.length > 0
                ? h('select', { className: 'dshwg-input', style: { flex: 2, minWidth: '180px' }, value: pbVaultPath, disabled: busy, onChange: (e) => setPbVaultPath(e.target.value) },
                  h('option', { value: '' }, '选择 Vault…'),
                  obsidianInfo.vaults.map((v) => h('option', { key: v.id || v.path, value: v.path }, `${v.name} — ${v.path}`)))
                : h('input', { className: 'dshwg-input', style: { flex: 2, minWidth: '180px' }, placeholder: '填入 Obsidian Vault 路径', value: pbVaultPath, disabled: busy, onChange: (e) => setPbVaultPath(e.target.value) }),
              h('input', { className: 'dshwg-input', style: { flex: 1, minWidth: '110px' }, placeholder: '子目录', value: pbSubdir, disabled: busy, onChange: (e) => setPbSubdir(e.target.value) }),
            ) : null,
            h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' } },
              h('input', { type: 'checkbox', checked: pbMigrate, disabled: busy, onChange: (e) => setPbMigrate(e.target.checked) }),
              h('span', null, '切换保存位置时自动迁移已有手册（保留原文件备份）'),
            ),
            currentRootDir ? h('div', { style: { fontSize: '11px', opacity: 0.7, wordBreak: 'break-all' } }, `当前生效目录：${currentRootDir}`) : null,
          ),
          h('div', { style: { borderTop: '1px solid var(--border-subtle, rgba(128,128,128,0.2))', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' } },
              h('label', { style: { fontWeight: 600, fontSize: '12.5px' } }, '项目根目录记忆与 AGENTS.md（所有智能体可见）'),
              h('div', { style: { display: 'inline-flex', gap: '6px', flexWrap: 'wrap' } },
                h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy || docBusy, onClick: handleInitMemory }, '一键初始化缺失文件'),
                h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': editingDocKind === 'memory' ? 'true' : 'false', disabled: busy || docBusy, onClick: () => handleOpenDocEditor('memory') }, '编辑 PROJECT_MEMORY.md'),
                h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': editingDocKind === 'agents' ? 'true' : 'false', disabled: busy || docBusy, onClick: () => handleOpenDocEditor('agents') }, '编辑 AGENTS.md'),
              ),
            ),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '11.5px', opacity: 0.8 } },
              h('span', { className: 'dshwg-pill', 'data-tone': memStatus?.memory?.exists ? 'ok' : undefined }, `PROJECT_MEMORY.md：${memStatus?.memory?.exists ? '已就绪' : '未创建'}`),
              h('span', { className: 'dshwg-pill', 'data-tone': memStatus?.agents?.exists ? 'ok' : undefined }, `AGENTS.md：${memStatus?.agents?.exists ? '已就绪' : '未创建'}`),
            ),
            editingDocKind ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
              h('textarea', {
                className: 'dshwg-textarea',
                style: { minHeight: '160px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', fontSize: '12px', lineHeight: 1.5 },
                value: editingDocText,
                disabled: docBusy,
                onChange: (e) => setEditingDocText(e.target.value),
              }),
              h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '6px' } },
                h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: docBusy, onClick: () => setEditingDocKind(null) }, '收起'),
                h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'primary', disabled: docBusy, onClick: handleSaveDocEditor }, docBusy ? '保存中…' : `保存 ${editingDocKind === 'agents' ? 'AGENTS.md' : 'PROJECT_MEMORY.md'}`),
              ),
            ) : null,
          ),
          infoMsg ? h('div', { style: { color: '#16a34a', fontSize: '12px' } }, infoMsg) : null,
          err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
            h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit }, busy ? '保存中…' : '保存设置'),
          ),
        ),
      )
    }

    function WsgPlannedNodeEditor({ node, store, initialTab = 'config', modelDirectories, refSessionId, panelWidth, onClose, onSave, onApprove, onReject }) {
      const agentCatalog = useWsgAgentCatalog(modelDirectories, refSessionId)
      const isReviewer = node.role === 'reviewer' || node.tempId === 'REV'
      const [viewTab, setViewTab] = useState(() => (initialTab === 'playbook' && node.playbookPath ? 'playbook' : 'config'))
      const [title, setTitle] = useState(node.title || '')
      const [role, setRole] = useState(node.role || 'implementer')
      const [provider, setProvider] = useState(node.route?.providerId || node.provider || 'dsh')
      const [model, setModel] = useState(node.route?.model || node.model || '')
      const [reasoningEffort, setReasoningEffort] = useState(node.route?.reasoningEffort || '')
      const [isolation, setIsolation] = useState(node.isolation || 'shared')
      const [permissionPreset, setPermissionPreset] = useState(node.permissionPreset || '')
      const [prompt, setPrompt] = useState(isReviewer ? (node.reviewCriteria || node.prompt || '') : (node.prompt || ''))
      const [contextMode, setContextMode] = useState(node.contextMode || (isReviewer ? 'full' : 'brief'))
      const [startMode, setStartMode] = useState(node.startMode === 'wait_deps' ? 'wait_deps' : 'immediate')
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      useEffect(() => {
        setTitle(node.title || '')
        setRole(node.role || 'implementer')
        setProvider(node.route?.providerId || node.provider || 'dsh')
        setModel(node.route?.model || node.model || '')
        setReasoningEffort(node.route?.reasoningEffort || '')
        setIsolation(node.isolation || 'shared')
        setPermissionPreset(node.permissionPreset || '')
        setPrompt(isReviewer ? (node.reviewCriteria || node.prompt || '') : (node.prompt || ''))
        setContextMode(node.contextMode || (isReviewer ? 'full' : 'brief'))
        setStartMode(node.startMode === 'wait_deps' ? 'wait_deps' : 'immediate')
        setErr('')
      }, [node.id, node.updatedAt, isReviewer])

      const patchPayload = () => ({
        title: title.trim() || node.title,
        role: isReviewer ? 'reviewer' : role,
        provider: provider || 'dsh',
        model: model || null,
        reasoningEffort: reasoningEffort || null,
        isolation: isReviewer ? 'shared' : isolation,
        permissionPreset: permissionPreset || null,
        ...(isReviewer ? { reviewCriteria: prompt.trim(), prompt: prompt.trim() } : { prompt: prompt.trim() }),
        contextMode,
        ...(!isReviewer ? { startMode } : {}),
      })

      const handleSave = async () => {
        setBusy(true)
        setErr('')
        try {
          await onSave(node, patchPayload())
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleApprove = async () => {
        setBusy(true)
        setErr('')
        try {
          await onSave(node, patchPayload())
          await onApprove(node)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      return h('div', {
        className: 'dshwg-inspector',
        style: Number.isFinite(panelWidth) ? { width: `${panelWidth}px`, padding: '12px', gap: '10px', overflow: 'auto' } : { padding: '12px', gap: '10px', overflow: 'auto' },
      },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
            h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, isReviewer ? '待审批审查节点' : '待审批执行节点'),
            h('h4', { style: { margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, node.title),
          ),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
        ),
        node.playbookPath ? h('div', { style: { display: 'flex', gap: '6px' } },
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': viewTab === 'config' ? 'true' : 'false', onClick: () => setViewTab('config') }, '节点配置'),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': viewTab === 'playbook' ? 'true' : 'false', onClick: () => setViewTab('playbook') }, '📄 执行手册'),
        ) : null,
        viewTab === 'playbook' && node.playbookPath
          ? h(WsgPlaybookEditorPane, { store, filePath: node.playbookPath, compact: true })
          : null,
        viewTab === 'config' ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
        h('div', { style: { fontSize: '11.5px', opacity: 0.78, lineHeight: 1.45 } },
          node.reuseNodeId
            ? '这是一个复用返工草稿节点：批准后将直接唤醒原真实会话继续修改，不新建会话。'
            : '此草稿节点尚未创建真实会话、未消耗 Token。你可以先调整模型与任务指令，再点击「批准并启动」将其升级为真实会话卡片。',
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '节点标题'),
          h('input', { className: 'dshwg-input', value: title, disabled: busy, onChange: (e) => setTitle(e.target.value) }),
        ),
        h(WsgAgentModelSelect, {
          catalog: agentCatalog,
          provider,
          model,
          reasoningEffort,
          layout: 'labeled',
          disabled: busy,
          onChange: (next) => {
            setProvider(next.provider)
            setModel(next.model)
            setReasoningEffort(next.reasoningEffort || '')
          },
        }),
        !isReviewer ? h('div', { style: { display: 'flex', gap: '8px' } },
          h('div', { className: 'dshwg-field', style: { flex: 1 } },
            h('label', null, '角色'),
            h('select', { className: 'dshwg-input', value: role, disabled: busy, onChange: (e) => setRole(e.target.value) },
              h('option', { value: 'implementer' }, '实现'),
              h('option', { value: 'researcher' }, '调研'),
              h('option', { value: 'tester' }, '测试'),
            ),
          ),
          h('div', { className: 'dshwg-field', style: { flex: 1 } },
            h('label', null, '目录隔离'),
            h('select', { className: 'dshwg-input', value: isolation, disabled: busy, onChange: (e) => setIsolation(e.target.value) },
              h('option', { value: 'shared' }, '共享目录'),
              h('option', { value: 'worktree' }, 'Worktree 隔离'),
            ),
          ),
        ) : null,
        h('div', { className: 'dshwg-field' },
          h('label', null, '权限预设'),
          h('select', { className: 'dshwg-input', value: permissionPreset, disabled: busy, onChange: (e) => setPermissionPreset(e.target.value) },
            WSG_PERMISSION_OPTIONS.map(([val, label]) => h('option', { key: val || 'auto', value: val }, label)),
          ),
        ),
        h('div', { style: { display: 'flex', gap: '8px' } },
          h('div', { className: 'dshwg-field', style: { flex: 1 } },
            h('label', null, '上下文传递方式'),
            h('select', { className: 'dshwg-input', value: contextMode, disabled: busy, onChange: (e) => setContextMode(e.target.value) },
              h('option', { value: 'brief' }, '虚线 · 简介'),
              h('option', { value: 'full' }, '实线 · 全文'),
            ),
          ),
          !isReviewer ? h('div', { className: 'dshwg-field', style: { flex: 1 } },
            h('label', null, '启动顺序'),
            h('select', { className: 'dshwg-input', value: startMode, disabled: busy, onChange: (e) => setStartMode(e.target.value) },
              h('option', { value: 'immediate' }, '立即并行执行'),
              h('option', { value: 'wait_deps' }, '等前置完成（串行）'),
            ),
          ) : null,
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, isReviewer ? '审查验收标准' : '任务指令'),
          h('textarea', {
            className: 'dshwg-textarea',
            style: { minHeight: '110px' },
            value: prompt,
            disabled: busy,
            onChange: (e) => setPrompt(e.target.value),
          }),
        ),
        ) : null,
        err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' } },
          h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: handleApprove }, busy ? '启动中…' : (isReviewer ? '批准并挂接审查' : '批准并立即执行')),
          h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: handleSave }, '保存修改'),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'ghost', disabled: busy, onClick: () => onReject(node) }, '跳过移除'),
        ),
      )
    }

    function WsgInspector({
      node,
      edge,
      store,
      initialTab = 'chat',
      nodesById,
      resolveTitle,
      previewText,
      getSessionsSvc,
      sessionsSvc,
      modelDirectories,
      refSessionId,
      SessionProvider,
      renderSlot,
      childSlotName,
      insideConversationContent = false,
      useProjection,
      t,
      onClose,
      onOpenSession,
      onOpenNativeAside,
      pinned = false,
      onTogglePin,
      panelWidth = null,
      onSendPrompt,
      onUpdateNodeMeta,
      onHideNode,
      onUpdatePlannedNode,
      onApprovePlannedNode,
      onRejectPlannedNode,
      onToggleEdgeMode,
      onUpdateEdge,
      onSyncEdge,
      onPreviewEdge,
      onDisconnectEdge,
    }) {
      const [quickPrompt, setQuickPrompt] = useState('')
      const [sendError, setSendError] = useState('')
      const [busy, setBusy] = useState(false)
      const [sessionTab, setSessionTab] = useState(() => (initialTab === 'playbook' && node?.playbookPath ? 'playbook' : 'chat'))
      useEffect(() => {
        setQuickPrompt('')
        setSendError('')
        setSessionTab(initialTab === 'playbook' && node?.playbookPath ? 'playbook' : 'chat')
      }, [node?.id, initialTab])
      const titleOf = (n, fallback) => (n ? (resolveTitle ? resolveTitle(n) : (n.alias || n.title || fallback)) : fallback)
      const renderEndpoint = (n, fallback) => {
        const isExt = n?.kind === 'external-session'
        const projBadge = isExt
          ? `跨项目 · ${n.sourceWorkspaceTitle || '其他项目'}`
          : '本项目'
        return h('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 } },
          h('span', { className: 'dshwg-pill', 'data-tone': isExt ? 'ext' : 'ok', style: { flexShrink: 0 } }, projBadge),
          h('span', {
            style: { fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
            title: titleOf(n, fallback),
          }, titleOf(n, fallback)),
        )
      }

      if (edge) {
        const fromNode = nodesById.get(edge.from)
        const toNode = nodesById.get(edge.to)
        return h('div', { className: 'dshwg-inspector' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
            h('h4', null, '连线详情'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', padding: '7px 8px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22))', background: 'var(--dsw-alias-bg-base, #fff)' } },
            renderEndpoint(fromNode, edge.from),
            h('div', { style: { fontSize: '11px', opacity: 0.6, paddingLeft: '6px' } }, '↓ 传递上下文给'),
            renderEndpoint(toNode, edge.to),
          ),
          h('div', { className: 'dshwg-field' },
            h('label', null, '上下文传递模式（点击连线也可切换）'),
            h('div', { style: { display: 'flex', gap: '6px' } },
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-active': edge.mode === 'brief' ? 'true' : 'false',
                onClick: () => onToggleEdgeMode(edge, 'brief'),
              }, '┄ 虚线 · 简介'),
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-active': edge.mode === 'full' ? 'true' : 'false',
                onClick: () => onToggleEdgeMode(edge, 'full'),
              }, '━ 实线 · 全文'),
            ),
          ),
          h('div', { className: 'dshwg-field' },
            h('label', null, '连线语义'),
            h('select', {
              className: 'dshwg-select',
              style: { width: '100%', maxWidth: 'none' },
              value: edge.kind || 'context',
              onChange: (e) => onUpdateEdge(edge, { kind: e.target.value }),
            },
            h('option', { value: 'context' }, '普通引用（单向参考上下文）'),
            h('option', { value: 'delegate' }, '前向委派（上游完工后流转下游）'),
            h('option', { value: 'feedback' }, '闭环回流（允许指向主决策，受轮次熔断）'),
            ),
          ),
          h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
            h('input', {
              type: 'checkbox',
              checked: edge.trigger === 'auto_wake',
              onChange: (e) => onUpdateEdge(edge, { trigger: e.target.checked ? 'auto_wake' : 'manual' }),
            }),
            '上游提交交接后自动汇聚并唤醒目标',
          ),
          edge.kind === 'feedback' ? h('div', { className: 'dshwg-field' },
            h('label', null, `回流熔断上限（已回流 ${edge.loopCount || 0} / ${edge.maxLoops || 3} 次）`),
            h('input', {
              type: 'number',
              min: 1,
              max: 10,
              className: 'dshwg-input',
              value: edge.maxLoops || 3,
              onChange: (e) => onUpdateEdge(edge, { maxLoops: Math.max(1, Math.min(10, Number(e.target.value) || 3)) }),
            }),
          ) : null,
          h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
            h('input', {
              type: 'checkbox',
              checked: Boolean(edge.autoSync),
              onChange: (e) => onUpdateEdge(edge, { autoSync: e.target.checked }),
            }),
            '源会话每轮完成后自动静默同步',
          ),
          h('div', { style: { fontSize: '11px', opacity: 0.78 } },
            `状态：${edge.syncState === 'synced' ? `已同步（${(edge.lastSyncedMode || edge.mode) === 'full' ? '实线全文' : '虚线简介'}）` : edge.syncState === 'stale' ? '待同步（模式或内容已更新）' : '未同步'} · 已注入 ${edge.lastInjectedBytes || 0} B`,
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', onClick: () => onSyncEdge(edge, false) }, '仅静默同步上下文 (inject)'),
            h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onSyncEdge(edge, true) }, '同步并立即唤醒目标执行'),
            h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onPreviewEdge(edge) }, '预览实际注入文本'),
            edge.curveOffset ? h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onUpdateEdge(edge, { curveOffset: null }) }, '重置线条弧度（恢复自动布局）') : null,
            h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onDisconnectEdge(edge) }, '断开此连线'),
          ),
          previewText ? h('pre', { className: 'dshwg-pre' }, previewText) : null,
        )
      }

      if (!node) return null

      if (node.kind === 'planned-node') {
        return h(WsgPlannedNodeEditor, {
          key: `plan-edit-${node.id}`,
          node,
          store,
          initialTab,
          modelDirectories,
          refSessionId,
          panelWidth,
          onClose,
          onSave: onUpdatePlannedNode,
          onApprove: onApprovePlannedNode,
          onReject: onRejectPlannedNode,
        })
      }

      const send = async () => {
        const text = quickPrompt.trim()
        if (!text || !node.sessionId) return
        setBusy(true)
        setSendError('')
        try {
          await onSendPrompt(node.sessionId, text)
          setQuickPrompt('')
        } catch (e) {
          setSendError(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const isExt = node.kind === 'external-session'
      const roleKey = node.role || 'general'
      const activeSessionsSvc = (typeof getSessionsSvc === 'function' ? getSessionsSvc() : null) || sessionsSvc
      const canEmbedHostChat = Boolean(node.sessionId && activeSessionsSvc?.retain && SessionProvider && renderSlot && childSlotName)

      const fallbackComposer = (reason) => h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '12px', gap: '10px', minHeight: 0 } },
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          h('div', { style: { fontSize: '12px', opacity: 0.78, lineHeight: 1.5 } },
            reason || '可点击上方「全屏」打开真实对话，或直接在下方快捷发送消息。',
          ),
        ),
        h('div', { className: 'dshwg-field' },
          h('textarea', {
            className: 'dshwg-textarea',
            value: quickPrompt,
            onChange: (e) => setQuickPrompt(e.target.value),
            placeholder: '直接发送消息给该真实会话…',
          }),
          sendError ? h('div', { style: { fontSize: '11.5px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' } }, sendError) : null,
          h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy || !quickPrompt.trim(), onClick: send },
              busy ? '发送中…' : '发送消息',
            ),
          ),
        ),
      )

      return h('div', {
        className: 'dshwg-inspector',
        'data-mode': 'session',
        style: Number.isFinite(panelWidth) ? { width: `${panelWidth}px` } : undefined,
      },
        // Compact two-row header: Row 1 gives the title room + window actions; Row 2 holds metadata & role/policy selectors.
        h('div', { className: 'dshwg-inspector-head' },
          h('div', { className: 'dshwg-inspector-head-row' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 } },
              h('span', { className: 'dshwg-dot', 'data-status': node.status || 'idle' }),
              h('h4', { style: { margin: 0, fontSize: '13px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: titleOf(node, node.id) }, titleOf(node, node.id)),
            ),
            h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 } },
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-active': pinned ? 'true' : 'false',
                title: pinned ? '已固定：点击画布空白处不收起右侧面板（点击取消）' : '固定右侧面板，点击画布空白处时不收起',
                onClick: () => onTogglePin?.(),
              },
              h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: pinned ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
                h('path', { d: 'M9.8 2.2l4 4-1.4 1.4-1.1-.4-2.8 2.8.4 2.1-1.3 1.3-2.4-2.4L2.5 13.7l-.2-.2L5.4 10.8 3 8.4l1.3-1.3 2.1.4 2.8-2.8-.4-1.1z' }),
              ),
              h('span', null, pinned ? '已固定' : '固定'),
              ),
              node.sessionId ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': 'primary',
                onClick: () => onOpenSession(node.sessionId),
              }, '全屏') : null,
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': 'ghost',
                title: '从画布隐藏（不会删除真实会话）',
                onClick: () => onHideNode(node),
              }, '隐藏'),
              h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', onClick: onClose }, '关闭'),
            ),
          ),
          h('div', { className: 'dshwg-inspector-meta-row' },
            h('span', { className: 'dshwg-pill', 'data-tone': isExt ? 'ext' : 'ok', style: { flexShrink: 0 } }, isExt ? `跨项目 · ${node.sourceWorkspaceTitle || '其他项目'}` : '本项目'),
            h(WsgRoleDropdown, {
              value: roleKey,
              onChange: (nextRole) => onUpdateNodeMeta(node, { role: nextRole }),
            }),
            (roleKey === 'decision' || roleKey === 'reviewer') ? h('select', {
              className: 'dshwg-select',
              style: { height: '24px', fontSize: '11px', padding: '0 22px 0 7px', width: 'auto', minWidth: '96px', maxWidth: '132px', flexShrink: 0 },
              title: '多上游节点汇聚策略：控制收到几条上游交接后再唤醒本会话',
              value: node.joinPolicy || 'on_all_upstream',
              onChange: (e) => onUpdateNodeMeta(node, { joinPolicy: e.target.value }),
            },
            h('option', { value: 'on_all_upstream' }, '等全部上游'),
            h('option', { value: 'on_any' }, '任一完成即醒'),
            h('option', { value: 'manual' }, '仅手动触发'),
            ) : null,
            node.playbookPath ? h('div', { style: { display: 'inline-flex', gap: '3px', marginLeft: 'auto', flexShrink: 0 } },
              h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': sessionTab === 'chat' ? 'true' : 'false', onClick: () => setSessionTab('chat') }, '实时对话'),
              h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-active': sessionTab === 'playbook' ? 'true' : 'false', onClick: () => setSessionTab('playbook') }, '📄 手册'),
            ) : null,
          ),
        ),
        // Center: either Markdown playbook editor or 100% native host real-time conversation
        sessionTab === 'playbook' && node.playbookPath
          ? h('div', { className: 'dshwg-inspector-chat', style: { display: 'flex', flexDirection: 'column', minHeight: 0 } },
            h(WsgPlaybookEditorPane, { store, filePath: node.playbookPath }))
          : h('div', { className: 'dshwg-inspector-chat' },
            canEmbedHostChat
              ? h(WsgEmbeddedHostChat, {
                key: `chat-${node.sessionId}`,
                sessionId: node.sessionId,
                getSessionsSvc,
                sessionsSvc: activeSessionsSvc,
                SessionProvider,
                renderSlot,
                childSlotName,
                onFallback: fallbackComposer,
              })
              : fallbackComposer('当前宿主未提供嵌入式会话槽位，可点击上方「全屏」打开真实对话。'),
          ),
        // Only show bottom dock bar when falling back without native host composer.
        !canEmbedHostChat && node.sessionId && modelDirectories
          ? h('div', { className: 'dshwg-inspector-foot' },
            h(WsgEmbeddedModelSelector, {
              key: `ms-${node.sessionId}`,
              sessionId: node.sessionId,
              modelDirectories,
              useProjection,
              t,
              fallbackProvider: node.provider,
              fallbackModel: node.model,
            }),
          )
          : null,
      )
    }

    function WsgQuickGuideModal({ onClose }) {
      return h('div', { className: 'dshwg-modal-mask', onClick: onClose },
        h('div', { className: 'dshwg-modal', style: { width: '620px' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, '编排画布快速上手'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
          ),
          h('div', { className: 'dshwg-guide-grid' },
            h('div', { className: 'dshwg-guide-card' },
              h('b', null, '1. 四向圆点：点一下加卡，拖一下连线'),
              h('div', null, '卡片上下左右 4 个圆点不分进出口。鼠标指到任意圆点变「+」后：'),
              h('div', null, '• 轻点：在对应方向直接新建并连线一张真实会话卡片'),
              h('div', null, '• 按住拖拽：拉出连线接到任意其他卡片（系统自动选最优绕行路径）'),
            ),
            h('div', { className: 'dshwg-guide-card' },
              h('b', null, '2. 连线颜色与电流方向'),
              h('div', null, '连线上的箭头与流动电流表示数据流向（源 → 目标）：'),
              h('div', null, '• 灰色虚线（┄ 简介）：传递摘要，省 token，点胶囊可切全文'),
              h('div', null, '• 蓝色实线（━ 全文）：传递完整对话，可供下游深度审查'),
              h('div', null, '• 橙色弧线（↺ 回流）：闭环回流主决策，全部执行完自动汇聚唤醒'),
            ),
            h('div', { className: 'dshwg-guide-card' },
              h('b', null, '3. 三种编排模式怎么选'),
              h('div', null, '• 手动：自己点圆点建好节点与模型，点「启动闭环」自动补全橙色回流线，主决策直接派发既有节点'),
              h('div', null, '• 审批建点（推荐）：主决策自动拆解草稿卡片，逐个审核/改模型后批准启动'),
              h('div', null, '• 全自动：主决策自动拆解、自动建真实会话并执行→审查→回流（受轮次上限保护）'),
            ),
            h('div', { className: 'dshwg-guide-card' },
              h('b', null, '4. 画布操控与常用技巧'),
              h('div', null, '• 鼠标滚轮：以指针为中心缩放画布（不再误滚）'),
              h('div', null, '• 左键空白处 / 鼠标中键任意位置：按住拖动画布'),
              h('div', null, '• 卡片内直接点角色或模型徽章可就地切换；单点卡片右侧展开原生对话'),
              h('div', null, '• 左下角「适应画布」一键居中，顶栏「立即汇总回流审查」可随时手动触发审查'),
            ),
          ),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', onClick: onClose }, '知道了'),
          ),
        ),
      )
    }

    function WsgRemoveNodeModal({
      node,
      title,
      supportsNativeArchive = true,
      supportsNativeDelete = false,
      busy = false,
      onArchive,
      onDelete,
      onHideOnly,
      onClose,
    }) {
      return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
        h('div', { className: 'dshwg-modal', style: { width: '440px' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, '处理已有记录的会话'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
          ),
          h('div', { style: { fontSize: '12.5px', lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary, #475569)' } },
            h('div', null, '「', h('b', { style: { color: 'var(--dsw-alias-label-primary, inherit)' } }, title || node?.title || '未命名会话'), '」已有历史对话记录，请选择处理方式：'),
            !supportsNativeDelete
              ? h('div', { style: { marginTop: '8px', fontSize: '11.5px', opacity: 0.85, padding: '7px 10px', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06))' } },
                '说明：当前版本 DSH 宿主原生仅开放「归档会话」接口，暂未提供单会话物理删除 API；归档后会从左侧列表与画布同步隐藏，并可在 DSH「已归档」中随时恢复。')
              : null,
          ),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px' } },
            h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
            h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onHideOnly }, '仅从画布移除'),
            supportsNativeDelete ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-variant': 'danger',
              disabled: busy,
              onClick: onDelete,
            }, busy ? '处理中…' : '彻底删除') : null,
            supportsNativeArchive ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-variant': 'primary',
              disabled: busy,
              onClick: onArchive,
            }, busy ? '归档中…' : '归档此会话') : null,
          ),
        ),
      )
    }

    function wsgFmtDuration(ms) {
      const s = Math.max(0, Math.round((Number(ms) || 0) / 1000))
      if (s < 60) return `${s}秒`
      const m = Math.floor(s / 60)
      const rem = s % 60
      if (m < 60) return rem > 0 ? `${m}分${rem}秒` : `${m}分`
      const hr = Math.floor(m / 60)
      const rm = m % 60
      return rm > 0 ? `${hr}小时${rm}分` : `${hr}小时`
    }

    function wsgFmtTokens(n) {
      const v = Number(n) || 0
      if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`
      if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
      return String(v)
    }

    function WsgRebuildNodeModal({
      node,
      title,
      agentCatalog,
      busy = false,
      onConfirm,
      onClose,
    }) {
      const [provider, setProvider] = useState(node?.route?.providerId || node?.provider || 'dsh')
      const [model, setModel] = useState(node?.route?.model || node?.model || '')
      const [reasoningEffort, setReasoningEffort] = useState(node?.route?.reasoningEffort || '')
      const [prompt, setPrompt] = useState('')
      const [startNow, setStartNow] = useState(false)
      const [archiveOld, setArchiveOld] = useState(true)
      const [err, setErr] = useState('')

      const handleSubmit = async () => {
        setErr('')
        try {
          await onConfirm({
            nodeId: node.id,
            provider: provider || 'dsh',
            model: model || null,
            reasoningEffort: reasoningEffort || null,
            prompt: prompt.trim(),
            startNow,
            archiveOld,
          })
        } catch (e) {
          setErr(String(e?.message ?? e))
        }
      }

      return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
        h('div', { className: 'dshwg-modal', style: { width: '500px' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, '原地重建节点会话'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
          ),
          h('div', { style: { fontSize: '12px', lineHeight: 1.55, color: 'var(--dsw-alias-label-secondary, #475569)' } },
            '将为「', h('b', { style: { color: 'var(--dsw-alias-label-primary, inherit)' } }, title || node?.title || node?.id),
            '」创建一个全新干净的会话，完整保留原卡片位置、角色、任务编号、手册路径与全部上下游连线（适用于会话损坏或换模型重跑）。',
          ),
          h(WsgAgentModelSelect, {
            catalog: agentCatalog,
            provider,
            model,
            reasoningEffort,
            layout: 'labeled',
            disabled: busy,
            onChange: (next) => {
              setProvider(next.provider)
              setModel(next.model)
              setReasoningEffort(next.reasoningEffort || '')
            },
          }),
          h('div', { className: 'dshwg-field' },
            h('label', null, '重启指令（可选；留空则复用原任务手册/指令）'),
            h('textarea', {
              className: 'dshwg-textarea',
              style: { minHeight: '76px' },
              placeholder: '例如：请根据原手册从头实现，重点注意……',
              value: prompt,
              disabled: busy,
              onChange: (e) => { setPrompt(e.target.value); if (e.target.value.trim()) setStartNow(true) },
            }),
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' } },
            h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
              h('input', { type: 'checkbox', checked: startNow, disabled: busy, onChange: (e) => setStartNow(e.target.checked) }),
              '重建后立即发送任务指令启动执行（不勾选则仅建好空会话等待唤醒）',
            ),
            h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' } },
              h('input', { type: 'checkbox', checked: archiveOld, disabled: busy, onChange: (e) => setArchiveOld(e.target.checked) }),
              '同时归档原旧会话（可在 DSH「已归档」中找回）',
            ),
          ),
          err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
            h('button', { type: 'button', className: 'dshwg-btn', disabled: busy, onClick: onClose }, '取消'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: handleSubmit }, busy ? '重建中…' : '确认重建'),
          ),
        ),
      )
    }

    function WsgTemplatesModal({
      store,
      activeRun,
      nodeCount = 0,
      onApplied,
      onClose,
    }) {
      const [templates, setTemplates] = useState([])
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')
      const [tplName, setTplName] = useState('')
      const [tplDesc, setTplDesc] = useState('')
      const [onlyActiveGroup, setOnlyActiveGroup] = useState(Boolean(activeRun?.groupId))
      const [applyGoal, setApplyGoal] = useState('')
      const [applyStartLoop, setApplyStartLoop] = useState(true)

      const loadList = async () => {
        setLoading(true)
        setErr('')
        try {
          const res = await store?.listTemplates?.()
          setTemplates(Array.isArray(res?.templates) ? res.templates : [])
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setLoading(false)
        }
      }

      useEffect(() => { void loadList() }, [])

      const handleSaveCurrent = async () => {
        const clean = tplName.trim()
        if (!clean) { setErr('请先填写模板名称'); return }
        setBusy(true); setErr('')
        try {
          const res = await store.templateAction({
            action: 'save-from-canvas',
            name: clean,
            description: tplDesc.trim(),
            runId: activeRun?.id || null,
            onlyActiveGroup,
          })
          setTemplates(Array.isArray(res?.templates) ? res.templates : [])
          setTplName('')
          setTplDesc('')
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleApply = async (tpl) => {
        setBusy(true); setErr('')
        try {
          const res = await store.templateAction({
            action: 'apply',
            templateId: tpl.id,
            goal: applyGoal.trim(),
            startClosedLoop: applyStartLoop,
          })
          onApplied?.(tpl, res?.result)
          onClose?.()
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleDelete = async (tpl) => {
        setBusy(true); setErr('')
        try {
          const res = await store.templateAction({ action: 'delete', templateId: tpl.id })
          setTemplates(Array.isArray(res?.templates) ? res.templates : [])
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
        h('div', { className: 'dshwg-modal', style: { width: '580px', maxHeight: '84vh' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, '编排拓扑模板'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
          ),
          h('div', { className: 'dshwg-tpl-section' },
            h('div', { style: { fontWeight: 600, fontSize: '12.5px', marginBottom: '6px' } }, '保存当前画布拓扑为模板'),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              h('input', {
                className: 'dshwg-input',
                style: { flex: 1, minWidth: '170px' },
                placeholder: '模板名称（如：全栈开发+独立审查 6 节点）',
                value: tplName,
                disabled: busy || nodeCount === 0,
                onChange: (e) => setTplName(e.target.value),
              }),
              h('input', {
                className: 'dshwg-input',
                style: { flex: 1, minWidth: '150px' },
                placeholder: '简短说明（可选）',
                value: tplDesc,
                disabled: busy || nodeCount === 0,
                onChange: (e) => setTplDesc(e.target.value),
              }),
              h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-variant': 'primary',
                disabled: busy || nodeCount === 0,
                onClick: handleSaveCurrent,
              }, busy ? '保存中…' : '存为模板'),
            ),
            activeRun?.groupId ? h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '11.5px', cursor: 'pointer', opacity: 0.85 } },
              h('input', { type: 'checkbox', checked: onlyActiveGroup, disabled: busy, onChange: (e) => setOnlyActiveGroup(e.target.checked) }),
              '仅保存当前闭环组内的节点与连线（取消则保存整个画布）',
            ) : null,
          ),
          h('div', { className: 'dshwg-tpl-section' },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' } },
              h('span', { style: { fontWeight: 600, fontSize: '12.5px' } }, `已保存模板（${templates.length}）`),
              h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', cursor: 'pointer' } },
                h('input', { type: 'checkbox', checked: applyStartLoop, disabled: busy, onChange: (e) => setApplyStartLoop(e.target.checked) }),
                '应用后自动开启闭环',
              ),
            ),
            h('input', {
              className: 'dshwg-input',
              style: { width: '100%', marginBottom: '8px' },
              placeholder: '应用模板时发送给主决策的任务目标（可选；留空则仅建好拓扑骨架）',
              value: applyGoal,
              disabled: busy,
              onChange: (e) => setApplyGoal(e.target.value),
            }),
            loading
              ? h('div', { style: { fontSize: '12px', opacity: 0.7, padding: '12px 0' } }, '正在读取模板…')
              : templates.length === 0
                ? h('div', { style: { fontSize: '12px', opacity: 0.65, padding: '14px 0', textAlign: 'center' } }, '暂无已保存模板。在上方输入名称即可把当前画布的角色分工与连线存为可复用模板。')
                : h('div', { className: 'dshwg-tpl-list' },
                  templates.map((tpl) => h('div', { key: tpl.id, className: 'dshwg-tpl-card' },
                    h('div', { style: { flex: 1, minWidth: 0 } },
                      h('div', { style: { fontWeight: 600, fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                        h('span', null, tpl.name),
                        h('span', { className: 'dshwg-pill' }, `${tpl.nodes?.length || 0} 节点 · ${tpl.edges?.length || 0} 连线`),
                        h('span', { className: 'dshwg-pill' }, `上限 ${tpl.maxRounds === 0 ? '∞' : `${tpl.maxRounds}轮`}`),
                      ),
                      tpl.description ? h('div', { style: { fontSize: '11.5px', opacity: 0.78, marginTop: '3px' } }, tpl.description) : null,
                      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' } },
                        (tpl.nodes || []).slice(0, 8).map((n) => h('span', { key: n.key, className: 'dshwg-pill', style: { fontSize: '10.5px' } }, `${n.title}${n.model ? ` (${n.model})` : ''}`)),
                      ),
                    ),
                    h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 } },
                      h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'primary', disabled: busy, onClick: () => handleApply(tpl) }, '一键应用'),
                      h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: () => handleDelete(tpl) }, '删除'),
                    ),
                  )),
                ),
          ),
          err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
        ),
      )
    }

    function WsgReviewAndTelemetryModal({
      initialTab = 'review',
      store,
      activeRun,
      onJumpToNode,
      onIgnoreAndFinish,
      onResumeWithOptions,
      onClose,
    }) {
      const [tab, setTab] = useState(initialTab === 'telemetry' ? 'telemetry' : 'review')
      const [telemetry, setTelemetry] = useState(null)
      const [telLoading, setTelLoading] = useState(false)
      const [telErr, setTelErr] = useState('')
      const [extraNote, setExtraNote] = useState('')
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      const loadTelemetry = async (force = false) => {
        if (!store?.fetchTelemetry) return
        setTelLoading(true); setTelErr('')
        try {
          const res = await store.fetchTelemetry({ runId: activeRun?.id || null, force })
          setTelemetry(res?.telemetry || null)
        } catch (e) {
          setTelErr(String(e?.message ?? e))
        } finally {
          setTelLoading(false)
        }
      }

      useEffect(() => {
        if (tab === 'telemetry' && !telemetry && !telLoading) {
          void loadTelemetry(false)
        }
      }, [tab])

      const review = activeRun?.reviewSummary || null
      const issues = Array.isArray(review?.issues) ? review.issues : []
      const maxNodeTokens = telemetry?.nodes?.length
        ? Math.max(1, ...telemetry.nodes.map((n) => Number(n.totalTokens) || 0))
        : 1

      const handleFinish = async () => {
        setBusy(true); setErr('')
        try {
          const summary = review?.blockerCount > 0
            ? `用户手动忽略 ${review.blockerCount} 项阻断与 ${review.warnCount} 项警告并提前结案`
            : `用户确认通过（忽略 ${review?.warnCount || 0} 项次要警告）并直接结案`
          await onIgnoreAndFinish({ runId: activeRun.id, summary })
          onClose?.()
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleResume = async (maxRounds = null) => {
        setBusy(true); setErr('')
        try {
          await onResumeWithOptions({ runId: activeRun.id, maxRounds, extraNote: extraNote.trim() })
          onClose?.()
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'dshwg-modal-mask', onClick: busy ? undefined : onClose },
        h('div', { className: 'dshwg-modal', style: { width: '620px', maxHeight: '84vh' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
              h('h3', null, '闭环审查看板与成本统计'),
              h('div', { className: 'dshwg-seg' },
                h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'review' ? 'true' : 'false', onClick: () => setTab('review') },
                  `审查清单${issues.length > 0 ? ` (${issues.length})` : ''}`,
                ),
                h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'telemetry' ? 'true' : 'false', onClick: () => setTab('telemetry') },
                  '耗时与 Token',
                ),
              ),
            ),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: onClose }, '关闭'),
          ),
          tab === 'review' ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', minHeight: 0 } },
            review ? h('div', { className: 'dshwg-review-head' },
              h('span', { className: 'dshwg-pill', 'data-tone': review.verdict === 'approve' ? 'ok' : 'warn' },
                review.verdict === 'approve' ? '✓ 审查通过 (approve)' : (review.verdict === 'request_changes' ? '⚠ 要求返工 (request_changes)' : '审查中'),
              ),
              review.blockerCount > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'err' }, `${review.blockerCount} 项阻断`) : null,
              review.warnCount > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, `${review.warnCount} 项警告`) : null,
              review.infoCount > 0 ? h('span', { className: 'dshwg-pill' }, `${review.infoCount} 项提示`) : null,
            ) : null,
            review?.summary ? h('div', { className: 'dshwg-review-summary' }, review.summary) : null,
            issues.length === 0
              ? h('div', { style: { fontSize: '12.5px', opacity: 0.72, padding: '14px 4px', textAlign: 'center' } },
                review ? '本轮审查未列出待修改问题。' : '当前闭环尚无审查节点提交结构化验收报告。',
              )
              : h('div', { className: 'dshwg-issue-list' },
                issues.map((it) => h('div', { key: `${it.index}-${it.reviewerNodeId}`, className: 'dshwg-issue-card', 'data-sev': it.severity },
                  h('div', { className: 'dshwg-issue-meta' },
                    h('span', { className: 'dshwg-pill', 'data-tone': it.severity === 'blocker' ? 'err' : (it.severity === 'warn' ? 'warn' : undefined) },
                      it.severity === 'blocker' ? '阻断 blocker' : (it.severity === 'warn' ? '警告 warn' : '提示 info'),
                    ),
                    it.targetTitle ? h('span', { style: { fontSize: '11.5px', fontWeight: 600 } }, `负责节点：${it.targetTitle}`) : null,
                    it.targetNodeId ? h('button', {
                      type: 'button',
                      className: 'dshwg-btn',
                      'data-size': 'xs',
                      'data-variant': 'ghost',
                      style: { marginLeft: 'auto' },
                      onClick: () => { onJumpToNode?.(it.targetNodeId); onClose?.() },
                    }, '定位节点 →') : null,
                  ),
                  h('div', { className: 'dshwg-issue-detail' }, it.detail),
                )),
              ),
            activeRun && !['completed', 'stopped'].includes(activeRun.status) ? h('div', { className: 'dshwg-tpl-section' },
              activeRun.status === 'paused' ? h('div', { className: 'dshwg-field', style: { marginBottom: '8px' } },
                h('label', null, '恢复下一轮时给主决策的补充指令（可选）'),
                h('textarea', {
                  className: 'dshwg-textarea',
                  style: { minHeight: '58px' },
                  placeholder: '例如：只修第 1 条 blocker，忽略文档措辞警告；修完直接结案。',
                  value: extraNote,
                  disabled: busy,
                  onChange: (e) => setExtraNote(e.target.value),
                }),
              ) : null,
              h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' } },
                activeRun.status === 'paused' ? h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  disabled: busy,
                  onClick: () => handleResume(null),
                }, busy ? '处理中…' : '继续 (+1 轮)') : null,
                activeRun.status === 'paused' ? h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  disabled: busy,
                  onClick: () => handleResume(0),
                }, '改为不限轮次 (∞) 并继续') : null,
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-variant': (!review || review.blockerCount === 0) ? 'primary' : undefined,
                  disabled: busy,
                  onClick: handleFinish,
                }, review?.blockerCount > 0 ? '强制忽略并结案' : '忽略次要问题直接结案'),
              ),
            ) : null,
          ) : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', minHeight: 0 } },
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' } },
              h('span', { style: { fontSize: '12px', opacity: 0.78 } }, activeRun ? `闭环 ${activeRun.id} · 第 ${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds} 轮` : '当前项目所有可见节点'),
              h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: telLoading, onClick: () => loadTelemetry(true) }, telLoading ? '统计中…' : '↻ 刷新统计'),
            ),
            telErr ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, telErr) : null,
            telLoading && !telemetry ? h('div', { style: { fontSize: '12px', opacity: 0.7, padding: '18px 0', textAlign: 'center' } }, '正在汇总各节点真实 Token 与耗时…') : null,
            telemetry ? h(React.Fragment, null,
              h('div', { className: 'dshwg-tel-summary' },
                h('div', { className: 'dshwg-tel-stat' },
                  h('div', { className: 'dshwg-tel-label' }, '总耗时'),
                  h('div', { className: 'dshwg-tel-val' }, wsgFmtDuration(telemetry.wallClockMs)),
                ),
                h('div', { className: 'dshwg-tel-stat' },
                  h('div', { className: 'dshwg-tel-label' }, '累计 Token'),
                  h('div', { className: 'dshwg-tel-val' }, wsgFmtTokens(telemetry.totals?.totalTokens)),
                ),
                h('div', { className: 'dshwg-tel-stat' },
                  h('div', { className: 'dshwg-tel-label' }, '缓存命中率'),
                  h('div', { className: 'dshwg-tel-val' }, telemetry.totals?.cacheHitRate !== null && telemetry.totals?.cacheHitRate !== undefined ? `${telemetry.totals.cacheHitRate}%` : '—'),
                ),
                h('div', { className: 'dshwg-tel-stat' },
                  h('div', { className: 'dshwg-tel-label' }, '交互轮次'),
                  h('div', { className: 'dshwg-tel-val' }, `${telemetry.totals?.turnCount || 0} 次`),
                ),
              ),
              h('div', { className: 'dshwg-tel-list' },
                (telemetry.nodes || []).map((row) => {
                  const pct = Math.min(100, Math.round(((Number(row.totalTokens) || 0) / maxNodeTokens) * 100))
                  return h('div', { key: row.nodeId, className: 'dshwg-tel-row', onClick: () => { onJumpToNode?.(row.nodeId); onClose?.() } },
                    h('div', { className: 'dshwg-tel-row-head' },
                      h('span', { style: { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        `${row.taskId ? `[${row.taskId}] ` : ''}${row.title}`,
                      ),
                      h('span', { style: { fontSize: '11px', opacity: 0.72, flexShrink: 0 } },
                        `${row.model || row.provider || 'dsh'} · ${wsgFmtDuration(row.durationMs)} · ${wsgFmtTokens(row.totalTokens)} tok${row.cacheHitRate !== null && row.cacheHitRate !== undefined ? ` · 缓存 ${row.cacheHitRate}%` : ''}`,
                      ),
                    ),
                    h('div', { className: 'dshwg-tel-bar-track' },
                      h('div', { className: 'dshwg-tel-bar-fill', style: { width: `${Math.max(2, pct)}%` } }),
                    ),
                  )
                }),
              ),
            ) : null,
          ),
          err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
        ),
      )
    }

    const WSG_LOG_MODULE_LABELS = {
      all: '全部模块',
      orchestrator: '画布编排',
      mcp: 'MCP 工具',
      agent: '智能体路由',
      host: '宿主监控',
      client: '前端异常',
      system: '系统',
    }

    function wsgFmtBytes(n) {
      const v = Number(n) || 0
      if (v >= 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(2)} MB`
      if (v >= 1024) return `${(v / 1024).toFixed(1)} KB`
      return `${v} B`
    }

    function WsgLogsModal({ workspaceId = '', onClose }) {
      const [tab, setTab] = useState('ledger')
      const [level, setLevel] = useState('all')
      const [mod, setMod] = useState('all')
      const [query, setQuery] = useState('')
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [expandedId, setExpandedId] = useState(null)
      const [notice, setNotice] = useState('')
      const [err, setErr] = useState('')

      const loadLogs = async (opts = {}) => {
        setLoading(true); setErr('')
        try {
          const qs = new URLSearchParams({
            limit: '200',
            level: opts.level ?? level,
            module: opts.mod ?? mod,
            q: opts.query ?? query,
          })
          if (workspaceId) qs.set('workspaceId', workspaceId)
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

      useEffect(() => { void loadLogs() }, [level, mod])

      const handleCopyDiag = async () => {
        setBusy(true); setErr(''); setNotice('')
        try {
          const res = await fetch('/api/demiurge/logs', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ action: 'export', workspaceId }),
          })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(json.report || '')
            setNotice('✓ 已复制脱敏诊断报告到剪贴板')
          } else {
            setNotice('已生成诊断报告（当前环境不支持自动写剪贴板）')
          }
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleOpenDir = async () => {
        setBusy(true); setErr(''); setNotice('')
        try {
          const res = await fetch('/api/demiurge/logs', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ action: 'open-dir' }),
          })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          setNotice(`已打开目录：${json.dir || ''}`)
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const handleClear = async () => {
        setBusy(true); setErr(''); setNotice('')
        try {
          const res = await fetch('/api/demiurge/logs', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ action: 'clear' }),
          })
          const json = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`)
          setData((prev) => ({ ...(prev || {}), ...json }))
          setNotice('已清空历史日志')
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      const counts = data?.counts || { total: 0, error: 0, warn: 0, info: 0 }
      const entries = Array.isArray(data?.entries) ? data.entries : []
      const timeline = Array.isArray(data?.timeline) ? [...data.timeline].reverse() : []

      return h('div', { className: 'dshwg-modal-mask', onClick: onClose },
        h('div', { className: 'dshwg-modal', style: { width: '760px', maxHeight: '86vh' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
              h('h3', null, '运行日志与诊断'),
              h('div', { className: 'dshwg-seg' },
                h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'ledger' ? 'true' : 'false', onClick: () => setTab('ledger') },
                  `插件日志 (${counts.total})`,
                ),
                h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': tab === 'timeline' ? 'true' : 'false', onClick: () => setTab('timeline') },
                  `闭环时间线 (${timeline.length})`,
                ),
              ),
              data?.filePath ? h('span', { style: { fontSize: '11px', opacity: 0.65 } }, wsgFmtBytes(data.fileSizeBytes)) : null,
            ),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
          ),
          h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
            tab === 'ledger' ? h(React.Fragment, null,
              h('div', { className: 'dshwg-seg' },
                [['all', `全部 ${counts.total}`], ['error', `错误 ${counts.error}`], ['warn', `警告 ${counts.warn}`], ['info', `信息 ${counts.info}`]].map(([k, lbl]) => h('button', {
                  key: k,
                  type: 'button',
                  className: 'dshwg-seg-btn',
                  'data-active': level === k ? 'true' : 'false',
                  onClick: () => setLevel(k),
                }, lbl)),
              ),
              h('select', { className: 'dshwg-select', style: { width: 'auto', minWidth: '96px', height: '26px', fontSize: '11.5px' }, value: mod, onChange: (e) => setMod(e.target.value) },
                Object.entries(WSG_LOG_MODULE_LABELS).map(([k, lbl]) => h('option', { key: k, value: k }, lbl)),
              ),
              h('input', {
                className: 'dshwg-input',
                style: { flex: 1, minWidth: '140px', height: '26px', fontSize: '11.5px' },
                placeholder: '搜索关键词后回车…',
                value: query,
                onChange: (e) => setQuery(e.target.value),
                onKeyDown: (e) => { if (e.key === 'Enter') void loadLogs({ query: e.currentTarget.value }) },
              }),
            ) : h('span', { style: { fontSize: '12px', opacity: 0.72, flex: 1 } }, '当前项目活跃闭环的最近流转事件（按时间倒序）'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: loading || busy, onClick: () => loadLogs() }, loading ? '刷新中…' : '↻ 刷新'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'primary', disabled: busy, onClick: handleCopyDiag }, '复制脱敏诊断'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', disabled: busy, onClick: handleOpenDir }, '打开目录'),
            tab === 'ledger' ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: handleClear }, '清空') : null,
          ),
          notice ? h('div', { style: { fontSize: '12px', color: '#15803d' } }, notice) : null,
          err ? h('div', { style: { fontSize: '12px', color: '#dc2626' } }, err) : null,
          tab === 'ledger'
            ? h('div', { className: 'dshwg-log-list' },
              entries.length === 0
                ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '24px 0' } }, loading ? '正在读取日志…' : '暂无符合条件的日志记录')
                : entries.map((item) => {
                  const isOpen = expandedId === item.id
                  const tStr = item.at ? item.at.replace('T', ' ').slice(5, 19) : '-'
                  return h('div', { key: item.id, className: 'dshwg-log-row', 'data-level': item.level, onClick: () => setExpandedId(isOpen ? null : item.id) },
                    h('div', { className: 'dshwg-log-row-main' },
                      h('span', { className: 'dshwg-log-time' }, tStr),
                      h('span', { className: 'dshwg-pill', 'data-tone': item.level === 'error' ? 'err' : (item.level === 'warn' ? 'warn' : undefined) }, item.level.toUpperCase()),
                      h('span', { className: 'dshwg-pill' }, WSG_LOG_MODULE_LABELS[item.module] || item.module),
                      h('span', { className: 'dshwg-log-kind' }, item.kind),
                      h('span', { className: 'dshwg-log-summary', title: item.summary }, item.summary),
                    ),
                    isOpen ? h('pre', { className: 'dshwg-log-json', onClick: (e) => e.stopPropagation() }, JSON.stringify(item.raw, null, 2)) : null,
                  )
                }),
            )
            : h('div', { className: 'dshwg-log-list' },
              timeline.length === 0
                ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '24px 0' } }, '当前项目暂无活跃闭环时间线记录')
                : timeline.map((ev, idx) => h('div', { key: `${ev.at || idx}-${idx}`, className: 'dshwg-log-row', 'data-level': String(ev.event || '').includes('blocked') || String(ev.event || '').includes('breaker') ? 'warn' : 'info' },
                  h('div', { className: 'dshwg-log-row-main' },
                    h('span', { className: 'dshwg-log-time' }, ev.at ? new Date(ev.at).toLocaleTimeString() : '-'),
                    h('span', { className: 'dshwg-pill' }, ev.event || 'event'),
                    h('span', { className: 'dshwg-log-summary', title: ev.detail || '' }, ev.detail || ''),
                  ),
                )),
            ),
        ),
      )
    }

    function WsgContextScopeModal({ workspaceId = '', projectPath = '', projectTitle = '', onClose }) {
      const [subTab, setSubTab] = useState('skills')
      const [search, setSearch] = useState('')
      const [data, setData] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [err, setErr] = useState('')

      const fmtTok = (n) => {
        const v = Number(n) || 0
        return v >= 1000 ? `≈${(v / 1000).toFixed(1)}K tok` : `≈${v} tok`
      }

      const load = async () => {
        setLoading(true); setErr('')
        try {
          const qs = new URLSearchParams()
          if (projectPath) qs.set('projectPath', projectPath)
          if (workspaceId) qs.set('workspaceId', workspaceId)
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

      useEffect(() => { void load() }, [workspaceId, projectPath])

      const resolvedPath = data?.selectedProject?.path || projectPath || ''
      const pPolicy = data?.selectedProject?.policy || null
      const skills = Array.isArray(data?.skills) ? data.skills : []
      const mcps = Array.isArray(data?.mcpServers) ? data.mcpServers : []
      const budget = data?.tokenBudget || { enabledTokens: 0, savedTokens: 0, enabledSkillCount: 0, totalSkillCount: 0, enabledMcpCount: 0, totalMcpCount: 0 }
      const q = search.trim().toLowerCase()
      const filteredSkills = skills.filter((s) => !q || `${s.name} ${s.sourceLabel} ${s.description}`.toLowerCase().includes(q))
      const filteredMcps = mcps.filter((m) => !q || `${m.name} ${m.originLabel} ${(m.toolNames || []).join(' ')}`.toLowerCase().includes(q))

      const postScope = async (payload, okMsg = '已热生效') => {
        setBusy(true); setErr(''); setNotice('')
        try {
          const res = await fetch('/api/demiurge/context-scope', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ workspaceId, projectPath: resolvedPath, title: projectTitle || data?.selectedProject?.title || '', ...payload }),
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

      const switchMode = (kind, mode) => {
        if (kind === 'skills') {
          const prev = pPolicy?.skills || { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] }
          let enabledSkillKeys = [...(prev.enabledSkillKeys || [])]
          if (mode === 'allowlist' && enabledSkillKeys.length === 0) {
            const local = skills.filter((s) => s.scope === 'project' && s.enabled).map((s) => s.key)
            enabledSkillKeys = local.length > 0 ? local : skills.filter((s) => s.enabled).map((s) => s.key)
          }
          void postScope({ action: 'update-project', skills: { ...prev, mode, enabledSkillKeys } }, '已更新本项目技能加载模式')
        } else {
          const prev = pPolicy?.mcp || { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] }
          let enabledServerIds = [...(prev.enabledServerIds || [])]
          if (mode === 'allowlist' && enabledServerIds.length === 0) {
            enabledServerIds = mcps.filter((m) => m.enabled).map((m) => m.id)
          }
          void postScope({ action: 'update-project', mcp: { ...prev, mode, enabledServerIds } }, '已更新本项目 MCP 加载模式')
        }
      }

      const toggleSkill = (s) => {
        const next = !s.enabled
        const cur = pPolicy?.skills || { mode: 'inherit', enabledSkillKeys: [], disabledSkillKeys: [] }
        const mode = cur.mode === 'inherit' ? 'denylist' : cur.mode
        const en = new Set(cur.enabledSkillKeys || [])
        const dis = new Set(cur.disabledSkillKeys || [])
        if (mode === 'allowlist') {
          if (next) en.add(s.key)
          else en.delete(s.key)
        } else if (next) {
          dis.delete(s.key)
          if (!s.globalEnabled) en.add(s.key)
        } else {
          en.delete(s.key)
          dis.add(s.key)
        }
        void postScope({ action: 'update-project', skills: { mode, enabledSkillKeys: [...en], disabledSkillKeys: [...dis] } }, `${next ? '已启用' : '已屏蔽'}技能「${s.name}」`)
      }

      const toggleMcp = (m) => {
        const next = !m.enabled
        const cur = pPolicy?.mcp || { mode: 'inherit', enabledServerIds: [], disabledServerIds: [] }
        const mode = cur.mode === 'inherit' ? 'denylist' : cur.mode
        const en = new Set(cur.enabledServerIds || [])
        const dis = new Set(cur.disabledServerIds || [])
        if (mode === 'allowlist') {
          if (next) en.add(m.id)
          else en.delete(m.id)
        } else if (next) {
          dis.delete(m.id)
          if (!m.globalEnabled) en.add(m.id)
        } else {
          en.delete(m.id)
          dis.add(m.id)
        }
        void postScope({ action: 'update-project', mcp: { mode, enabledServerIds: [...en], disabledServerIds: [...dis] } }, `${next ? '已启用' : '已屏蔽'} MCP「${m.name}」`)
      }

      return h('div', { className: 'dshwg-modal-mask', onClick: onClose },
        h('div', { className: 'dshwg-modal', style: { width: '680px', maxHeight: '85vh' }, onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
              h('h3', null, `本项目动态加载（${projectTitle || data?.selectedProject?.title || '当前项目'}）`),
              h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, `已省 ${fmtTok(budget.savedTokens)}/轮`),
            ),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px' } },
            h('span', { className: 'dshwg-pill' }, `当前常驻 ${fmtTok(budget.enabledTokens)}`),
            h('div', { className: 'dshwg-seg' },
              h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': subTab === 'skills' ? 'true' : 'false', onClick: () => setSubTab('skills') }, `技能 (${budget.enabledSkillCount}/${budget.totalSkillCount})`),
              h('button', { type: 'button', className: 'dshwg-seg-btn', 'data-active': subTab === 'mcp' ? 'true' : 'false', onClick: () => setSubTab('mcp') }, `MCP (${budget.enabledMcpCount}/${budget.totalMcpCount})`),
            ),
            h('input', {
              className: 'dshwg-input',
              style: { flex: 1, minWidth: '140px', height: '26px', fontSize: '11.5px' },
              placeholder: '搜索名称或简介…',
              value: search,
              onChange: (e) => setSearch(e.target.value),
            }),
            data?.selectedProject?.configured ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              disabled: busy,
              onClick: () => postScope({ action: 'reset-project' }, '已恢复跟随全局'),
            }, '恢复全局') : null,
          ),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '11.5px' } },
            h('span', { style: { opacity: 0.72 } }, '加载模式：'),
            h('div', { className: 'dshwg-seg' },
              [['inherit', '跟随全局'], ['allowlist', '白名单精简'], ['denylist', '黑名单排除']].map(([mKey, mLabel]) => {
                const curMode = subTab === 'skills' ? (pPolicy?.skills?.mode || 'inherit') : (pPolicy?.mcp?.mode || 'inherit')
                return h('button', {
                  key: mKey,
                  type: 'button',
                  className: 'dshwg-seg-btn',
                  'data-active': curMode === mKey ? 'true' : 'false',
                  disabled: busy,
                  onClick: () => switchMode(subTab, mKey),
                }, mLabel)
              }),
            ),
            subTab === 'skills'
              ? h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: () => postScope({ action: 'update-project', skills: { mode: 'allowlist', enabledSkillKeys: [], disabledSkillKeys: [] } }, '已关闭本项目全部技能') }, '清空技能')
              : h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', 'data-variant': 'ghost', disabled: busy, onClick: () => postScope({ action: 'update-project', mcp: { mode: 'allowlist', enabledServerIds: [], disabledServerIds: [] } }, '已关闭本项目全部 MCP') }, '清空 MCP'),
          ),
          notice ? h('div', { style: { fontSize: '12px', color: '#15803d' } }, notice) : null,
          err ? h('div', { style: { fontSize: '12px', color: '#dc2626' } }, err) : null,
          h('div', { className: 'dshwg-log-list' },
            subTab === 'skills'
              ? (filteredSkills.length === 0
                ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '20px 0' } }, loading ? '正在扫描技能…' : '暂无技能')
                : filteredSkills.map((s) => h('label', { key: s.key, className: 'dshwg-log-row', style: { display: 'flex', alignItems: 'flex-start', gap: '8px', opacity: s.enabled ? 1 : 0.6 } },
                  h('input', { type: 'checkbox', checked: Boolean(s.enabled), disabled: busy, onChange: () => toggleSkill(s), style: { marginTop: '2px' } }),
                  h('div', { style: { flex: 1, minWidth: 0 } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                      h('span', { style: { fontWeight: 600 } }, s.name),
                      h('span', { className: 'dshwg-pill' }, s.sourceLabel),
                      h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, fmtTok(s.catalogTokens)),
                    ),
                    s.description ? h('div', { style: { fontSize: '11px', opacity: 0.78, marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: s.description }, s.description) : null,
                  ),
                )))
              : (filteredMcps.length === 0
                ? h('div', { style: { textAlign: 'center', fontSize: '12px', opacity: 0.65, padding: '20px 0' } }, loading ? '正在读取 MCP…' : '暂无已启用 MCP 服务器')
                : filteredMcps.map((m) => h('label', { key: m.id, className: 'dshwg-log-row', style: { display: 'flex', alignItems: 'flex-start', gap: '8px', opacity: m.enabled ? 1 : 0.6 } },
                  h('input', { type: 'checkbox', checked: Boolean(m.enabled), disabled: busy, onChange: () => toggleMcp(m), style: { marginTop: '2px' } }),
                  h('div', { style: { flex: 1, minWidth: 0 } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                      h('span', { style: { fontWeight: 600 } }, m.name),
                      h('span', { className: 'dshwg-pill' }, m.originLabel),
                      h('span', { className: 'dshwg-pill' }, `${m.toolCount || 0} tools`),
                      m.approxTokens > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, fmtTok(m.approxTokens)) : null,
                    ),
                  ),
                ))),
          ),
        ),
      )
    }

    // ── workspace-graph/canvas.js ──
    // Main Workspace Graph v2 canvas component (project-scoped multi-agent session canvas).
    //
    // Integrates:
    //   - P0: auto workspace switching, 1 real DSH session = 1 card, drag/pan/zoom, openSession
    //   - P1: port drag-to-connect (dashed brief default), click edge pill to toggle solid full,
    //         freshness indicator + one-click inject sync, cross-project reference & delegation
    //   - P2: fan-out multi-model create modal, worktree badge, CanvasGroup frames, Working filter
    //   - P3: lazy L2 turn rail (collapsible >6 turns), one-click fork from any turn,
    //         floating multi-turn cross-session composer bar

    const WSG_CARD_W = 268
    const WSG_CARD_H = 136
    const WSG_DRAFT_H = 208
    const WSG_NOOP_LIST_HOOK = () => []
    const WSG_NOOP_MAP_HOOK = () => ({})
    const WSG_NOOP_SUBSCRIBE = () => () => {}

    function wsgNormPath(p) {
      const raw = String(p || '').replace(/\\/g, '/').replace(/\/+$/, '')
      return /^[a-zA-Z]:\//.test(raw) ? raw.toLowerCase() : raw
    }

    function WorkspaceCanvasHeaderAction({ openCanvas }) {
      return h('button', {
        type: 'button',
        onClick: (event) => {
          event?.stopPropagation?.()
          openCanvas?.()
        },
        title: '打开全屏编排画布',
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          height: '26px',
          padding: '0 9px',
          borderRadius: '7px',
          border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.26))',
          background: 'var(--dsw-alias-button-elevated-fill, var(--dsw-alias-bg-base, transparent))',
          color: 'var(--dsw-alias-label-primary, inherit)',
          fontSize: '12px',
          fontWeight: 500,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        },
      },
      h(WorkspaceCanvasNavIcon),
      h('span', null, '编排画布'),
      )
    }

    /**
     * Lightweight redirector for the `conversation.view` ("编排画布") tab:
     * jumps straight into the unified full-screen `main` canvas panel, with a
     * short cooldown guard so returning to chat never bounces back.
     */
    let wsgLastExitedCanvasAt = 0
    function markExitedFullscreenCanvas() {
      wsgLastExitedCanvasAt = Date.now()
    }

    function WsgFullscreenTabRedirect({ openFullscreenCanvas }) {
      useEffect(() => {
        // Reset the underlying conversation tab back to "对话" (always the first fixed tab
        // in `[data-conversation-tabs]`) so clicking "← 返回对话" lands directly on chat.
        try {
          const chatTab = typeof document !== 'undefined'
            ? document.querySelector('[data-conversation-tabs] button[role="tab"]')
            : null
          if (chatTab && chatTab.getAttribute('aria-selected') !== 'true') {
            chatTab.click()
          }
        } catch { /* ignore */ }
        if (Date.now() - wsgLastExitedCanvasAt < 900) return
        openFullscreenCanvas?.()
      }, [openFullscreenCanvas])

      return h('div', { className: 'dshwg-empty', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', paddingTop: '64px' } },
        h('div', null, '正在打开全屏编排画布…'),
        h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-variant': 'primary',
          onClick: () => openFullscreenCanvas?.(),
        }, '打开全屏编排画布'),
      )
    }

    const WSG_PORT_SIDES = ['top', 'right', 'bottom', 'left']

    function wsgPortAnchor(pos, size, side) {
      if (side === 'top') return { x: pos.x + size.w / 2, y: pos.y, nx: 0, ny: -1 }
      if (side === 'bottom') return { x: pos.x + size.w / 2, y: pos.y + size.h, nx: 0, ny: 1 }
      if (side === 'left') return { x: pos.x, y: pos.y + size.h / 2, nx: -1, ny: 0 }
      return { x: pos.x + size.w, y: pos.y + size.h / 2, nx: 1, ny: 0 }
    }

    function wsgEvalCubic(p0, p1, p2, p3, t = 0.5) {
      const u = 1 - t
      const u2 = u * u
      const t2 = t * t
      return {
        x: u2 * u * p0.x + 3 * u2 * t * p1.x + 3 * u * t2 * p2.x + t2 * t * p3.x,
        y: u2 * u * p0.y + 3 * u2 * t * p1.y + 3 * u * t2 * p2.y + t2 * t * p3.y,
      }
    }

    function wsgDragLinkPath(x1, y1, nx1, ny1, x2, y2) {
      const dist = Math.hypot(x2 - x1, y2 - y1)
      const ctrl = Math.max(44, Math.min(160, dist * 0.42))
      const c1x = x1 + nx1 * ctrl
      const c1y = y1 + ny1 * ctrl
      const c2x = x2 - nx1 * Math.min(ctrl * 0.55, 70)
      const c2y = y2 - ny1 * Math.min(ctrl * 0.55, 70)
      return `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`
    }

    function wsgApplyCurveTarget(a1, cp1, cp2, pEnd, pillT, desiredMid) {
      const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, pillT)
      if (!desiredMid) {
        return {
          d: `M ${a1.x} ${a1.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${pEnd.x} ${pEnd.y}`,
          mx: natural.x,
          my: natural.y,
          naturalMx: natural.x,
          naturalMy: natural.y,
        }
      }
      const u = 1 - pillT
      const denom = 3 * u * u * pillT + 3 * u * pillT * pillT
      const k = denom > 0.05 ? (1 / denom) : (4 / 3)
      const sx = (desiredMid.x - natural.x) * k
      const sy = (desiredMid.y - natural.y) * k
      const c1 = { x: cp1.x + sx, y: cp1.y + sy }
      const c2 = { x: cp2.x + sx, y: cp2.y + sy }
      const exact = wsgEvalCubic(a1, c1, c2, pEnd, pillT)
      return {
        d: `M ${a1.x} ${a1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${pEnd.x} ${pEnd.y}`,
        mx: exact.x,
        my: exact.y,
        naturalMx: natural.x,
        naturalMy: natural.y,
      }
    }

    /**
     * Compute smart port selection, cubic bezier path, and exact midpoint for an edge
     * based on the relative positions of source & target cards and optional user drag offset.
     * Feedback edges arch cleanly around the outer perimeter (top/bottom or side) and stagger
     * automatically when multiple workers loop back to the same Lead Decision card.
     */
    function wsgComputeEdgeGeometry(p1, s1, p2, s2, edge, meta = {}) {
      const isFeedback = edge.kind === 'feedback'
      const c1x = p1.x + s1.w / 2
      const c1y = p1.y + s1.h / 2
      const c2x = p2.x + s2.w / 2
      const c2y = p2.y + s2.h / 2
      const dx = c2x - c1x
      const dy = c2y - c1y
      const gapX = Math.abs(dx) - (s1.w + s2.w) / 2
      const gapY = Math.abs(dy) - (s1.h + s2.h) / 2
      const midCenterY = (c1y + c2y) / 2
      const maxRightEdge = Math.max(p1.x + s1.w, p2.x + s2.w)
      const minLeftEdge = Math.min(p1.x, p2.x)

      const customOffset = meta.curveOffset || edge.curveOffset || null
      const dragMid = meta.dragMid || null

      let outSide = 'right'
      let inSide = 'left'
      let cp1 = null
      let cp2 = null
      let pillT = 0.5

      if (isFeedback) {
        const slot = meta.feedbackSlot ?? 0
        const slotCount = meta.feedbackSlotCount ?? 1
        let useRight = Math.abs(dy) > Math.abs(dx) * 1.45 && gapY > 10
        let useLeft = false
        let useBottom = meta.feedbackSide === 'bottom'

        // Honor persisted side choice when the user dragged this feedback arc across cards.
        if (dragMid) {
          if (dragMid.x > maxRightEdge + 18) {
            useRight = true
            useLeft = false
          } else if (dragMid.x < minLeftEdge - 18) {
            useRight = false
            useLeft = true
          } else {
            useRight = false
            useLeft = false
            useBottom = dragMid.y > midCenterY
          }
        } else if (customOffset?.side) {
          useRight = customOffset.side === 'right'
          useLeft = customOffset.side === 'left'
          useBottom = customOffset.side === 'bottom'
        }

        if (useRight || useLeft) {
          outSide = useLeft ? 'left' : 'right'
          inSide = useLeft ? 'left' : 'right'
          const a1 = wsgPortAnchor(p1, s1, outSide)
          const a2 = wsgPortAnchor(p2, s2, inSide)
          const arch = 76 + slot * 48
          const outerX = useLeft ? Math.min(a1.x, a2.x) - arch : Math.max(a1.x, a2.x) + arch
          const pEnd = { x: a2.x + a2.nx * 7, y: a2.y + a2.ny * 7 }
          cp1 = { x: outerX, y: a1.y }
          cp2 = { x: outerX, y: pEnd.y }
          pillT = (dragMid || customOffset) ? 0.5 : (slotCount > 1 ? Math.max(0.28, Math.min(0.72, 0.5 + (slot - (slotCount - 1) / 2) * 0.16)) : 0.5)
          const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, pillT)
          const desired = dragMid || (customOffset ? { x: natural.x + customOffset.x, y: natural.y + customOffset.y } : null)
          const res = wsgApplyCurveTarget(a1, cp1, cp2, pEnd, pillT, desired)
          return { ...res, outSide, inSide }
        }

        outSide = useBottom ? 'bottom' : 'top'
        inSide = useBottom ? 'bottom' : 'top'
        const a1 = wsgPortAnchor(p1, s1, outSide)
        const a2 = wsgPortAnchor(p2, s2, inSide)
        const pEnd = { x: a2.x + a2.nx * 7, y: a2.y + a2.ny * 7 }
        const gBounds = meta.groupBounds || null
        const arch = 56 + slot * 42
        const outerY = useBottom
          ? Math.max(a1.y, pEnd.y, gBounds ? gBounds.bottom : -Infinity) + arch
          : Math.min(a1.y, pEnd.y, gBounds ? gBounds.top : Infinity) - arch
        cp1 = { x: a1.x, y: outerY }
        cp2 = { x: pEnd.x, y: outerY }
        pillT = (dragMid || customOffset) ? 0.5 : (slotCount > 1 ? Math.max(0.26, Math.min(0.74, 0.5 + (slot - (slotCount - 1) / 2) * 0.18)) : 0.5)
        const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, pillT)
        const desired = dragMid || (customOffset ? { x: natural.x + customOffset.x, y: natural.y + customOffset.y } : null)
        const res = wsgApplyCurveTarget(a1, cp1, cp2, pEnd, pillT, desired)
        return { ...res, outSide, inSide }
      }

      // Forward / context / delegate edge: pick best side pair automatically from relative geometry,
      // avoiding ports whose corridor or vertical span is blocked by an intermediate sibling card.
      const obstacles = Array.isArray(meta.obstacles) ? meta.obstacles : []
      const corridorBlocked = (p, s, side) => {
        if (obstacles.length === 0) return false
        const a = wsgPortAnchor(p, s, side)
        const cx = a.x + a.nx * 32
        const cy = a.y + a.ny * 32
        const minX = Math.min(a.x, cx) - 8
        const maxX = Math.max(a.x, cx) + 8
        const minY = Math.min(a.y, cy) - 8
        const maxY = Math.max(a.y, cy) + 8
        for (const o of obstacles) {
          if (maxX > o.x && minX < o.x + o.w && maxY > o.y && minY < o.y + o.h) return true
        }
        return false
      }
      const hasBetweenVerticalObstacle = () => {
        if (obstacles.length === 0) return false
        const topY = Math.min(p1.y + s1.h, p2.y + s2.h)
        const botY = Math.max(p1.y, p2.y)
        if (botY <= topY + 6) return false
        const minX = Math.min(p1.x, p2.x) + 12
        const maxX = Math.max(p1.x + s1.w, p2.x + s2.w) - 12
        return obstacles.some((o) => o.y < botY - 4 && o.y + o.h > topY + 4 && o.x + o.w > minX && o.x < maxX)
      }

      const findHorizontalObstacles = () => {
        if (obstacles.length === 0) return []
        const leftX = Math.min(p1.x + s1.w, p2.x + s2.w)
        const rightX = Math.max(p1.x, p2.x)
        if (rightX <= leftX + 12) return []
        const bandTop = Math.min(p1.y, p2.y) - 6
        const bandBot = Math.max(p1.y + s1.h, p2.y + s2.h) + 6
        return obstacles.filter((o) => o.x + o.w > leftX + 8 && o.x < rightX - 8 && o.y + o.h > bandTop && o.y < bandBot)
      }

      const isLeftToRightColumn = dx > (s1.w + s2.w) * 0.45 && gapX > 36
      const isSameColumn = Math.abs(dx) < Math.min(s1.w, s2.w) * 0.65 && gapY > 0
      const horizBlocking = isLeftToRightColumn ? findHorizontalObstacles() : []
      if (isLeftToRightColumn && horizBlocking.length > 0) {
        // Horizontal cross-column edge blocked by intermediate card(s) (e.g. Lead -> C over E, or E -> R over C/T):
        // route cleanly around the outside (bottom or top) with staggered lane offset instead of cutting through cards.
        const blockTop = Math.min(...horizBlocking.map((o) => o.y), p1.y, p2.y)
        const blockBot = Math.max(...horizBlocking.map((o) => o.y + o.h), p1.y + s1.h, p2.y + s2.h)
        const gBounds = meta.groupBounds || null
        // Prefer bottom corridor so top remains clean for orange feedback loops, unless explicitly dragged above.
        let routeTop = meta.crossSide === 'top'
        if (dragMid) routeTop = dragMid.y < midCenterY
        else if (customOffset?.side === 'top') routeTop = true
        else if (customOffset?.side === 'bottom') routeTop = false
        const side = routeTop ? 'top' : 'bottom'
        const a1h = wsgPortAnchor(p1, s1, side)
        const a2h = wsgPortAnchor(p2, s2, side)
        const pEndH = { x: a2h.x + a2h.nx * 7, y: a2h.y + a2h.ny * 7 }
        const slot = meta.crossSlot ?? 0
        const laneOffset = 34 + slot * 26
        const outerY = routeTop
          ? Math.min(blockTop, gBounds ? gBounds.top : blockTop) - laneOffset
          : Math.max(blockBot, gBounds ? gBounds.bottom : blockBot) + laneOffset
        const cp1h = { x: a1h.x + (pEndH.x - a1h.x) * 0.14, y: outerY }
        const cp2h = { x: pEndH.x - (pEndH.x - a1h.x) * 0.14, y: outerY }
        const naturalH = wsgEvalCubic(a1h, cp1h, cp2h, pEndH, 0.5)
        const desiredH = dragMid || (customOffset ? { x: naturalH.x + customOffset.x, y: naturalH.y + customOffset.y } : null)
        const resH = wsgApplyCurveTarget(a1h, cp1h, cp2h, pEndH, 0.5, desiredH)
        return { ...resH, outSide: side, inSide: side }
      }
      if (isLeftToRightColumn) {
        // Lead/left column delegating to right column: always enter target's LEFT port so bottom cards connect cleanly.
        outSide = dy > s1.h * 0.85 ? 'bottom' : 'right'
        inSide = 'left'
      } else if (isSameColumn && hasBetweenVerticalObstacle()) {
        // Same-column skip edge (e.g. E -> C or E -> T skipping W): route cleanly along the outer side corridor!
        const a1r = wsgPortAnchor(p1, s1, 'right')
        const a2r = wsgPortAnchor(p2, s2, 'right')
        const a1l = wsgPortAnchor(p1, s1, 'left')
        const a2l = wsgPortAnchor(p2, s2, 'left')
        const skipRight = !obstacles.some((o) => o.x > Math.max(p1.x + s1.w, p2.x + s2.w) - 4 && o.x < Math.max(a1r.x, a2r.x) + 72 && o.y + o.h > Math.min(a1r.y, a2r.y) && o.y < Math.max(a1r.y, a2r.y))
        const side = skipRight ? 'right' : 'left'
        const a1s = skipRight ? a1r : a1l
        const a2s = skipRight ? a2r : a2l
        const pEndS = { x: a2s.x + a2s.nx * 7, y: a2s.y + a2s.ny * 7 }
        const laneOffset = 52 + Math.min(120, Math.abs(dy) * 0.08)
        const outerX = skipRight ? Math.max(a1s.x, pEndS.x) + laneOffset : Math.min(a1s.x, pEndS.x) - laneOffset
        const cp1s = { x: outerX, y: a1s.y }
        const cp2s = { x: outerX, y: pEndS.y }
        const naturalS = wsgEvalCubic(a1s, cp1s, cp2s, pEndS, 0.5)
        const desiredS = dragMid || (customOffset ? { x: naturalS.x + customOffset.x, y: naturalS.y + customOffset.y } : null)
        const resS = wsgApplyCurveTarget(a1s, cp1s, cp2s, pEndS, 0.5, desiredS)
        return { ...resS, outSide: side, inSide: side }
      } else if (gapX >= gapY) {
        outSide = dx >= 0 ? 'right' : 'left'
        inSide = dx >= 0 ? 'left' : 'right'
      } else {
        outSide = dy >= 0 ? 'bottom' : 'top'
        inSide = dy >= 0 ? 'top' : 'bottom'
      }
      if (obstacles.length > 0 && (corridorBlocked(p1, s1, outSide) || corridorBlocked(p2, s2, inSide))) {
        const candidates = [
          [outSide, inSide],
          [dy >= 0 ? 'bottom' : 'top', dy >= 0 ? 'top' : 'bottom'],
          [dx >= 0 ? 'right' : 'left', dx >= 0 ? 'left' : 'right'],
          ['bottom', 'left'],
          ['top', 'left'],
          ['right', 'top'],
          ['right', 'bottom'],
        ]
        for (const [oSide, iSide] of candidates) {
          if (!corridorBlocked(p1, s1, oSide) && !corridorBlocked(p2, s2, iSide)) {
            outSide = oSide
            inSide = iSide
            break
          }
        }
      }

      const a1 = wsgPortAnchor(p1, s1, outSide)
      const a2 = wsgPortAnchor(p2, s2, inSide)
      // Stop arrow cleanly at the outer rim of the 12px target port circle.
      const pEnd = { x: a2.x + a2.nx * 7, y: a2.y + a2.ny * 7 }
      const dist = Math.hypot(pEnd.x - a1.x, pEnd.y - a1.y)
      const ctrl = Math.max(46, Math.min(180, dist * 0.4))
      // Slightly bow bidirectional non-feedback edges apart so they never overlap each other.
      const bow = meta.hasReverse ? (outSide === 'right' || outSide === 'bottom' ? -26 : 26) : 0
      const perpX = outSide === 'top' || outSide === 'bottom' ? bow : 0
      const perpY = outSide === 'left' || outSide === 'right' ? bow : 0

      cp1 = { x: a1.x + a1.nx * ctrl + perpX, y: a1.y + a1.ny * ctrl + perpY }
      cp2 = { x: pEnd.x + a2.nx * ctrl + perpX, y: pEnd.y + a2.ny * ctrl + perpY }
      const natural = wsgEvalCubic(a1, cp1, cp2, pEnd, 0.5)
      const desired = dragMid || (customOffset ? { x: natural.x + customOffset.x, y: natural.y + customOffset.y } : null)
      const res = wsgApplyCurveTarget(a1, cp1, cp2, pEnd, 0.5, desired)
      return { ...res, outSide, inSide }
    }

    const WSG_RUN_STATUS_LABELS = {
      planning: '规划中',
      awaiting_approval: '待审批规划',
      executing: '并行执行中',
      reviewing: '汇聚审查中',
      deciding: '主决策评估中',
      paused: '已暂停',
      completed: '已结案',
      stopped: '已急停',
    }

    const WSG_AUTO_MODES = [
      ['manual', '手动', '手动模式：由你建节点与连线；启动闭环后自动挂橙色回流线，主决策直接派发既有节点'],
      ['semi_auto', '审批', '审批建点模式：主决策自动生成草稿卡片，逐个审核/改模型后批准启动'],
      ['full_auto', '全自动', '全自动模式：主决策自动拆解建点并闭环执行（受轮次与节点数上限保护）'],
    ]

    function wsgDeriveCurrentWorkspace(wsItems, sessById, fallbackProjects) {
      const rows = Object.values(sessById || {})
      let current = rows.find((r) => (r?.retainedBy?.mainView ?? 0) > 0) || null
      // Walk up parentId for subagent/side sessions.
      let guard = 0
      while (current?.parentId && sessById[current.parentId] && guard++ < 6) {
        current = sessById[current.parentId]
      }
      const currentSessionId = current?.id || null
      let workspaceId = null
      if (currentSessionId && wsItems.length > 0) {
        const found = wsItems.find((w) => Array.isArray(w.sessionIds) && w.sessionIds.includes(currentSessionId))
        if (found) workspaceId = found.workspaceId
        else if (current?.cwd) {
          const norm = wsgNormPath(current.cwd)
          const byPath = wsItems.find((w) => wsgNormPath(w.path) === norm)
          if (byPath) workspaceId = byPath.workspaceId
        }
      }
      if (!workspaceId && wsItems.length > 0) workspaceId = wsItems[0].workspaceId
      if (!workspaceId && fallbackProjects.length > 0) workspaceId = fallbackProjects[0].workspaceId
      return { workspaceId, currentSessionId }
    }

    function WorkspaceCanvasNavIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
        h('rect', { x: 1.5, y: 2, width: 4.5, height: 4, rx: 1 }),
        h('rect', { x: 10, y: 2, width: 4.5, height: 4, rx: 1 }),
        h('rect', { x: 5.75, y: 10, width: 4.5, height: 4, rx: 1 }),
        h('path', { d: 'M6 4h4M3.75 6v2.2L8 10M12.25 6v2.2L8 10' }),
      )
    }

    function WorkspaceOrchestrationView(props) {
      const {
        openSession,
        openNativeAside,
        closeFullscreenCanvas,
        getSessionsSvc,
        sessionsSvc,
        modelDirectories,
        SessionProvider,
        renderSlot,
        childSlotName,
        useProjection,
        t,
        useWorkspaces,
        useSessions,
        useSessionStatus,
        subscribeSessionAlerts,
        getSessionAlertsSnapshot,
        clearSessionAlert,
        sessionId: propSessionId,
      } = props || {}
      const [projects, setProjects] = useState([])
      const [preferredWs, setPreferredWs] = useState(() => getPreferredWorkspaceId())
      const [lockedWsId, setLockedWsId] = useState('')
      const [filterMode, setFilterMode] = useState('all')
      const [viewport, setViewport] = useState({ tx: 24, ty: 24, scale: 1 })
      const [selectedNodeId, setSelectedNodeId] = useState(null)
      const [inspectorTab, setInspectorTab] = useState('chat')
      const [inlinePicker, setInlinePicker] = useState(null) // { nodeId, kind: 'role' | 'model' } | null
      const [inlineBusyId, setInlineBusyId] = useState(null)
      const [addingFromId, setAddingFromId] = useState(null)
      const [selectedEdgeId, setSelectedEdgeId] = useState(null)
      const [inspectorPinned, setInspectorPinned] = useState(false)
      const [inspectorWidth, setInspectorWidth] = useState(() => {
        try {
          const saved = Number(window?.localStorage?.getItem('dsh.demiurge.wsg.inspectorWidth'))
          if (Number.isFinite(saved) && saved >= 300 && saved <= 1200) return saved
        } catch { /* ignore */ }
        return 480
      })
      const [resizing, setResizing] = useState(false)
      const bodyRef = useRef(null)
      const viewportElRef = useRef(null)
      const resizerCleanupRef = useRef(null)
      const externalAgentList = useSyncExternalStore(
        typeof subscribeAgents === 'function' ? subscribeAgents : WSG_NOOP_SUBSCRIBE,
        () => (typeof agents !== 'undefined' ? agents : null),
        () => null,
      )
      const [previewText, setPreviewText] = useState('')
      const [showCrossModal, setShowCrossModal] = useState(false)
      const [showCreateModal, setShowCreateModal] = useState(false)
      const [createPreset, setCreatePreset] = useState(null) // { upstreamId, role, pos }
      const [showPlanModal, setShowPlanModal] = useState(false)
      const [showRoutingModal, setShowRoutingModal] = useState(false)
      const [showGuideModal, setShowGuideModal] = useState(false)
      const [removeTarget, setRemoveTarget] = useState(null) // { node, title, supportsNativeArchive, supportsNativeDelete }
      const [removeBusy, setRemoveBusy] = useState(false)
      const [dismissedRunId, setDismissedRunId] = useState(null)
      const [forcingFeedback, setForcingFeedback] = useState(false)
      const [nodeSizes, setNodeSizes] = useState({}) // nodeId -> { w, h } measured from real DOM
      const nodeElsRef = useRef(new Map())
      const [toast, setToast] = useState('')
      const [panning, setPanning] = useState(false)
      const [dragLink, setDragLink] = useState(null) // { fromId, x1, y1, x2, y2 }
      const [expandedTurns, setExpandedTurns] = useState({}) // nodeId -> boolean
      const [expandedMiddle, setExpandedMiddle] = useState({}) // nodeId -> boolean
      const [turnsCache, setTurnsCache] = useState({}) // sessionId -> Turn[]
      const [turnsLoading, setTurnsLoading] = useState({}) // sessionId -> boolean
      const [pickedTurns, setPickedTurns] = useState({}) // `${sessionId}:${turn}` -> { sessionId, workspaceId, title, turn }
      const [composePrompt, setComposePrompt] = useState('')
      const [composing, setComposing] = useState(false)
      const [localCoords, setLocalCoords] = useState({}) // nodeId -> { x, y } during drag
      const [localEdgeMids, setLocalEdgeMids] = useState({}) // edgeId -> { x, y } absolute target mid during drag

      const panStartRef = useRef(null)
      const nodeDragRef = useRef(null)
      const groupDragRef = useRef(null)
      const dragRafRef = useRef(0)
      const pendingDragPatchRef = useRef({ coords: null, edgeMid: null, link: null, pan: null })
      const finalizeRef = useRef(null)
      const [hoveredNodeId, setHoveredNodeId] = useState(null)
      const [hoveredEdgeId, setHoveredEdgeId] = useState(null)
      const [showAllEdgeLabels, setShowAllEdgeLabels] = useState(false)
      const pendingFitAfterLayoutRef = useRef(false)
      const seenCompletedRunIdsRef = useRef(new Set())
      const seenApprovedReviewKeysRef = useRef(new Set())
      const [dismissedCompleteRunId, setDismissedCompleteRunId] = useState(null)
      const [rebuildTarget, setRebuildTarget] = useState(null)
      const [rebuildBusy, setRebuildBusy] = useState(false)
      const [showTemplatesModal, setShowTemplatesModal] = useState(false)
      const [reviewModalTab, setReviewModalTab] = useState(null)
      const [showLogsModal, setShowLogsModal] = useState(false)
      const [showContextScopeModal, setShowContextScopeModal] = useState(false)
      const [stoppingNodeId, setStoppingNodeId] = useState(null)
      const [draggingGroupId, setDraggingGroupId] = useState(null)
      const [flashNodeId, setFlashNodeId] = useState(null)
      const flashTimerRef = useRef(null)
      const [searchQuery, setSearchQuery] = useState('')
      const [searchOpen, setSearchOpen] = useState(false)
      const searchWrapRef = useRef(null)
      const [approvalOpen, setApprovalOpen] = useState(false)
      const approvalWrapRef = useRef(null)
      const linkDragRef = useRef(null)
      const edgeDragRef = useRef(null)
      const edgeGeometriesRef = useRef(new Map())
      const suppressEdgeClickRef = useRef(null)
      const quickAddNextNodeRef = useRef(null)
      const toastTimerRef = useRef(null)
      const viewportRef = useRef(viewport)
      viewportRef.current = viewport

      const showToast = (msg) => {
        setToast(msg)
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
        toastTimerRef.current = setTimeout(() => setToast(''), 2600)
      }

      useEffect(() => {
        ensureWorkspaceGraphStyles()
        try { if (typeof loadAgents === 'function') loadAgents() } catch { /* ignore */ }
        let alive = true
        fetchWorkspaceProjects(false).then((list) => { if (alive) setProjects(list) }).catch(() => {})
        const unsub = subscribePreferredWorkspace(() => {
          const next = getPreferredWorkspaceId()
          setPreferredWs(next)
          if (next) setLockedWsId(next)
        })
        return () => {
          alive = false
          unsub()
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
          if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
          resizerCleanupRef.current?.()
        }
      }, [])

      // Unconditional React Hook invocations (satisfies Rules of Hooks even when optional host hooks are absent).
      const useWorkspacesHook = typeof useWorkspaces === 'function' ? useWorkspaces : WSG_NOOP_LIST_HOOK
      const useSessionsHook = typeof useSessions === 'function' ? useSessions : WSG_NOOP_MAP_HOOK
      const useSessionStatusHook = typeof useSessionStatus === 'function' ? useSessionStatus : WSG_NOOP_MAP_HOOK
      const wsItems = useWorkspacesHook((s) => s?.items ?? []) || []
      const hostSessionsById = useSessionsHook((s) => s?.byId ?? {}) || {}
      const rawSessionStatus = useSessionStatusHook((s) => s)
      const getLiveSessionFact = (sid) => {
        if (!sid || !rawSessionStatus) return null
        if (typeof rawSessionStatus.get === 'function') return rawSessionStatus.get(sid) ?? null
        return rawSessionStatus[sid] ?? null
      }
      const [sessionAlerts, setSessionAlerts] = useState(() => (typeof getSessionAlertsSnapshot === 'function' ? getSessionAlertsSnapshot() : {}))
      useEffect(() => {
        if (typeof subscribeSessionAlerts !== 'function') return undefined
        setSessionAlerts(typeof getSessionAlertsSnapshot === 'function' ? getSessionAlertsSnapshot() : {})
        return subscribeSessionAlerts((next) => setSessionAlerts(next || {}))
      }, [subscribeSessionAlerts, getSessionAlertsSnapshot])
      const { workspaceId: autoWsId, currentSessionId: activeMainSessionId } = wsgDeriveCurrentWorkspace(wsItems, hostSessionsById, projects)
      const resolveNodeTitle = (node) => {
        if (node?.alias) return node.alias
        const liveTitle = node?.sessionId ? (hostSessionsById[node.sessionId]?.displayTitle || hostSessionsById[node.sessionId]?.title) : ''
        if (liveTitle && typeof liveTitle === 'string' && liveTitle.trim()) return liveTitle.trim()
        return node?.title || node?.sessionId || ''
      }
      const resolveNodeModelLabel = (node) => {
        const isDraft = node?.kind === 'planned-node'
        const liveRow = !isDraft && node?.sessionId ? hostSessionsById[node.sessionId] : null
        const sel = liveRow?.projectionValues?.modelSelection
        const livePick = sel?.next ?? sel?.lastUsed ?? null
        const rawProvider = isDraft
          ? (node?.route?.providerId || node?.provider || 'dsh')
          : (livePick?.provider || node?.provider || node?.route?.providerId || 'dsh')
        const rawModel = isDraft
          ? (node?.route?.model || node?.model || null)
          : (livePick?.model || node?.model || node?.route?.model || null)
        const extList = Array.isArray(externalAgentList) ? externalAgentList : []
        const matchedExternal = extList.find((a) => a?.provider === rawProvider)
        let agentLabel
        if (matchedExternal?.label) {
          agentLabel = matchedExternal.label
        } else if (rawProvider === 'codex-native' || (typeof nativeProviderId === 'string' && rawProvider === nativeProviderId)) {
          agentLabel = 'Codex'
        } else if (!rawProvider || rawProvider === 'dsh') {
          agentLabel = 'DSH本体'
        } else {
          // Any provider not in Demiurge's external agents list runs through DSH host native runtime.
          agentLabel = 'DSH本体'
        }
        return rawModel ? `${agentLabel} · ${rawModel}` : agentLabel
      }
      const currentSessionId = propSessionId || activeMainSessionId || null
      const activeWorkspaceId = lockedWsId || preferredWs || autoWsId || ''

      // Instant zero-latency project options from host `useWorkspaces` before backend responds.
      const projectOptions = useMemo(() => {
        if (projects.length > 0) return projects
        return (wsItems || []).map((w) => ({
          workspaceId: w.workspaceId,
          title: w.title || w.path || w.workspaceId,
          path: w.path || '',
          sessionCount: Array.isArray(w.sessionIds) ? w.sessionIds.length : 0,
          sessions: [],
        }))
      }, [projects, wsItems])

      const activeWsTitle = useMemo(() => {
        const found = projectOptions.find((p) => p.workspaceId === activeWorkspaceId)
        return found?.title || '当前项目'
      }, [projectOptions, activeWorkspaceId])

      const store = useMemo(() => (activeWorkspaceId ? getWorkspaceGraphStore(activeWorkspaceId) : null), [activeWorkspaceId])
      const [storeState, setStoreState] = useState(() => (store ? store.getSnapshot() : { status: 'idle', error: '', snapshot: null }))

      useEffect(() => {
        setSelectedNodeId(null)
        setSelectedEdgeId(null)
        setPreviewText('')
        setLocalCoords({})
        setShowPlanModal(false)
        if (!store) {
          setStoreState({ status: 'idle', error: '', snapshot: null })
          return undefined
        }
        setStoreState(store.getSnapshot())
        return store.subscribe(() => setStoreState(store.getSnapshot()))
      }, [store])

      const snapshot = storeState?.snapshot || null
      useEffect(() => {
        if (!selectedNodeId || typeof clearSessionAlert !== 'function') return
        const sel = snapshot?.nodes?.find((n) => n.id === selectedNodeId)
        if (sel?.sessionId) clearSessionAlert(sel.sessionId)
      }, [selectedNodeId, snapshot, clearSessionAlert])
      // Only fall back to host memory grid when backend explicitly failed (`error`),
      // so cold-start loading never flashes a scrambled temporary layout before saved coordinates arrive.
      const allNodes = useMemo(() => {
        if (snapshot?.nodes) return snapshot.nodes
        if (storeState?.status !== 'error') return []
        const ws = (wsItems || []).find((w) => w.workspaceId === activeWorkspaceId)
        if (!ws || !Array.isArray(ws.sessionIds)) return []
        return ws.sessionIds
          .map((sid) => hostSessionsById[sid])
          .filter((s) => s && s.origin !== 'subagent' && s.origin !== 'side')
          .map((s, idx) => ({
            id: `sess:${s.id}`,
            kind: 'session',
            sessionId: s.id,
            sourceWorkspaceId: ws.workspaceId,
            sourceWorkspaceTitle: ws.title || activeWsTitle,
            title: s.displayTitle || s.title || s.id.slice(0, 12),
            x: 48 + (idx % 3) * 300,
            y: 48 + Math.floor(idx / 3) * 176,
            hiddenOnCanvas: false,
            role: 'general',
            isolation: 'shared',
            status: s.running ? 'running' : 'idle',
            provider: s.provider || 'dsh',
            model: s.model || null,
          }))
      }, [snapshot, storeState?.status, wsItems, activeWorkspaceId, hostSessionsById, activeWsTitle])
      const allEdges = snapshot?.edges || []
      const allGroups = snapshot?.groups || []

      const nodesById = useMemo(() => {
        const map = new Map()
        for (const n of allNodes) map.set(n.id, n)
        return map
      }, [allNodes])

      // Collapse `planned-node` rework drafts onto their surviving target card for in-place approval.
      const pendingReworkByTargetId = useMemo(() => {
        const map = new Map()
        for (const n of allNodes) {
          if (!n || n.hiddenOnCanvas || n.kind !== 'planned-node' || !n.reuseNodeId) continue
          const target = nodesById.get(n.reuseNodeId)
          if (target && !target.hiddenOnCanvas && target.kind !== 'planned-node') {
            map.set(n.reuseNodeId, n)
          }
        }
        return map
      }, [allNodes, nodesById])

      const foldedReworkDraftIds = useMemo(() => {
        const ids = new Set()
        for (const draft of pendingReworkByTargetId.values()) ids.add(draft.id)
        return ids
      }, [pendingReworkByTargetId])

      const visibleNodes = useMemo(() => {
        return allNodes.filter((n) => {
          if (n.hiddenOnCanvas) return false
          if (foldedReworkDraftIds.has(n.id)) return false
          if (filterMode === 'working') return n.status === 'running'
          if (filterMode === 'external') return n.kind === 'external-session'
          return true
        })
      }, [allNodes, filterMode, foldedReworkDraftIds])

      const refSessionForCatalog = currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || ''
      const inlineAgentCatalog = useWsgAgentCatalog(modelDirectories, refSessionForCatalog)

      const visibleIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes])
      const visibleEdges = useMemo(() => allEdges.filter((e) => visibleIdSet.has(e.from) && visibleIdSet.has(e.to)), [allEdges, visibleIdSet])

      const getNodePos = (node) => localCoords[node.id] || { x: node.x || 0, y: node.y || 0 }
      const getNodeSize = (node) => {
        const measured = nodeSizes[node?.id]
        if (measured && measured.w > 0 && measured.h > 0) return measured
        return { w: WSG_CARD_W, h: node?.kind === 'planned-node' ? WSG_DRAFT_H : WSG_CARD_H }
      }

      // Measure real rendered DOM card sizes so group frames, ports, and edges align precisely.
      useEffect(() => {
        const measureAll = () => {
          let changed = false
          const next = {}
          for (const [id, el] of nodeElsRef.current.entries()) {
            if (!el || !el.isConnected) continue
            const w = el.offsetWidth
            const h = el.offsetHeight
            if (w > 0 && h > 0) next[id] = { w, h }
          }
          setNodeSizes((prev) => {
            const prevKeys = Object.keys(prev)
            const nextKeys = Object.keys(next)
            if (prevKeys.length === nextKeys.length) {
              for (const k of nextKeys) {
                if (!prev[k] || Math.abs(prev[k].w - next[k].w) > 1 || Math.abs(prev[k].h - next[k].h) > 1) {
                  changed = true
                  break
                }
              }
              if (!changed) return prev
            }
            return next
          })
        }
        const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(measureAll) : null
        if (typeof ResizeObserver !== 'function') {
          return () => { if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf) }
        }
        const ro = new ResizeObserver(measureAll)
        for (const el of nodeElsRef.current.values()) {
          if (el && el.isConnected) ro.observe(el)
        }
        return () => {
          if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
          ro.disconnect()
        }
      }, [visibleNodes, activeWorkspaceId, expandedTurns])

      // Convert screen pointer coords to canvas stage coordinates.
      const screenToStage = (clientX, clientY, rect) => {
        const vp = viewportRef.current
        return {
          x: (clientX - rect.left - vp.tx) / vp.scale,
          y: (clientY - rect.top - vp.ty) / vp.scale,
        }
      }

      const onViewportPointerDown = (e) => {
        // Middle mouse button (button === 1) pans anywhere on the canvas (including over nodes);
        // Left mouse button (button === 0) pans only on empty canvas space.
        const isMiddle = e.button === 1
        const isLeft = e.button === 0
        if (!isMiddle && !isLeft) return
        if (isMiddle) {
          e.preventDefault()
        } else {
          if (e.target.closest('.dshwg-node') || e.target.closest('.dshwg-edge-pill') || e.target.closest('.dshwg-group') || e.target.closest('.dshwg-composer-bar') || e.target.closest('.dshwg-hud')) return
          setInlinePicker(null)
          if (!inspectorPinned) {
            setSelectedNodeId(null)
            setSelectedEdgeId(null)
            setPreviewText('')
          }
        }
        panStartRef.current = { x: e.clientX, y: e.clientY, tx: viewportRef.current.tx, ty: viewportRef.current.ty }
        setPanning(true)
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
      }

      const flushScheduledDrag = () => {
        dragRafRef.current = 0
        const patch = pendingDragPatchRef.current
        if (patch.pan) {
          const pan = patch.pan
          patch.pan = null
          setViewport((prev) => ({ ...prev, tx: pan.tx, ty: pan.ty }))
        }
        if (patch.coords) {
          const coords = patch.coords
          patch.coords = null
          setLocalCoords((prev) => ({ ...prev, ...coords }))
        }
        if (patch.edgeMid) {
          const em = patch.edgeMid
          patch.edgeMid = null
          setLocalEdgeMids((prev) => ({ ...prev, [em.id]: { x: em.x, y: em.y } }))
        }
        if (patch.link) {
          const lnk = patch.link
          patch.link = null
          setDragLink(lnk)
        }
      }
      const scheduleDragPatch = (partial) => {
        const cur = pendingDragPatchRef.current
        if (partial.pan) cur.pan = partial.pan
        if (partial.coords) cur.coords = { ...(cur.coords || {}), ...partial.coords }
        if (partial.edgeMid) cur.edgeMid = partial.edgeMid
        if (partial.link) cur.link = partial.link
        if (!dragRafRef.current) {
          if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
            dragRafRef.current = window.requestAnimationFrame(flushScheduledDrag)
          } else {
            flushScheduledDrag()
          }
        }
      }

      const finalizePointerInteraction = (clientX = null, clientY = null, cancelled = false) => {
        if (dragRafRef.current && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(dragRafRef.current)
          dragRafRef.current = 0
        }
        pendingDragPatchRef.current = { coords: null, edgeMid: null, link: null, pan: null }
        if (panStartRef.current) {
          panStartRef.current = null
          setPanning(false)
        }
        const gdrag = groupDragRef.current
        if (gdrag) {
          groupDragRef.current = null
          setDraggingGroupId(null)
          if (gdrag.moved && !cancelled && store) {
            const items = gdrag.lastItems || []
            const ids = new Set(items.map((it) => it.nodeId))
            setLocalCoords((prev) => {
              const next = { ...prev }
              for (const id of ids) delete next[id]
              return next
            })
            if (items.length > 0) {
              store.nodeAction({ action: 'move-batch', items })
                .catch((err) => showToast(String(err?.message ?? err)))
            }
          } else if (!gdrag.moved && !cancelled) {
            setInlinePicker(null)
            if (!inspectorPinned) {
              setSelectedNodeId(null)
              setSelectedEdgeId(null)
              setPreviewText('')
            }
          }
        }
        const drag = nodeDragRef.current
        if (drag) {
          nodeDragRef.current = null
          if (drag.moved && store) {
            const { nodeId, lastX, lastY } = drag
            setLocalCoords((prev) => {
              const next = { ...prev }
              delete next[nodeId]
              return next
            })
            store.nodeAction({ action: 'move', nodeId, x: lastX, y: lastY }).catch((err) => showToast(String(err?.message ?? err)))
          } else if (!drag.moved && !cancelled) {
            // Only a pure click (without dragging) opens the right-side inspector panel.
            setSelectedNodeId(drag.nodeId)
            setSelectedEdgeId(null)
            setPreviewText('')
          }
        }
        const edrag = edgeDragRef.current
        if (edrag) {
          edgeDragRef.current = null
          const { edge, moved, lastMx, lastMy, naturalMx, naturalMy } = edrag
          setLocalEdgeMids((prev) => {
            if (!(edge.id in prev)) return prev
            const next = { ...prev }
            delete next[edge.id]
            return next
          })
          if (moved && !cancelled && store) {
            suppressEdgeClickRef.current = edge.id
            setTimeout(() => {
              if (suppressEdgeClickRef.current === edge.id) suppressEdgeClickRef.current = null
            }, 120)
            // Recompute natural midpoint for the final flipped side so releasing across cards never jumps!
            const finalGeom = edgeGeometriesRef.current?.get(edge.id)
            const baseNatX = finalGeom?.naturalMx ?? naturalMx
            const baseNatY = finalGeom?.naturalMy ?? naturalMy
            const offset = {
              x: Math.round(lastMx - baseNatX),
              y: Math.round(lastMy - baseNatY),
            }
            if (edge.kind === 'feedback' && finalGeom?.outSide) {
              offset.side = finalGeom.outSide
            }
            store.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch: { curveOffset: offset } })
              .catch((err) => showToast(String(err?.message ?? err)))
          }
        }
        const link = linkDragRef.current
        if (link) {
          linkDragRef.current = null
          setDragLink(null)
          if (!link.moved) {
            if (!cancelled && link.isAddable) {
              void quickAddNextNodeRef.current?.(link.node, link.side || 'right')
            }
          } else if (!cancelled && clientX !== null && clientY !== null) {
            const hitEl = typeof document !== 'undefined' ? document.elementFromPoint(clientX, clientY) : null
            const targetNodeEl = hitEl?.closest?.('.dshwg-node')
            const toNodeId = targetNodeEl?.getAttribute?.('data-node-id')
            if (toNodeId && toNodeId !== link.fromId && store) {
              store.edgeAction({ action: 'connect', from: link.fromId, to: toNodeId, mode: 'brief', injectNow: true })
                .then(() => showToast('已建立虚线（简介）连线并静默注入'))
                .catch((err) => showToast(String(err?.message ?? err)))
            }
          }
        }
      }

      finalizeRef.current = finalizePointerInteraction

      // Always track & release active drag/pan/link globally even if cursor leaves the viewport onto toolbar/inspector.
      useEffect(() => {
        if (typeof window === 'undefined') return undefined
        const onGlobalMove = (e) => {
          if (!panStartRef.current && !nodeDragRef.current && !groupDragRef.current && !linkDragRef.current && !edgeDragRef.current) return
          if (e.buttons === 0) {
            finalizeRef.current?.(null, null)
            return
          }
          const pan = panStartRef.current
          if (pan) {
            const nextTx = pan.tx + (e.clientX - pan.x)
            const nextTy = pan.ty + (e.clientY - pan.y)
            scheduleDragPatch({ pan: { tx: nextTx, ty: nextTy } })
            return
          }
          const edrag = edgeDragRef.current
          if (edrag) {
            const dx = (e.clientX - edrag.startX) / viewportRef.current.scale
            const dy = (e.clientY - edrag.startY) / viewportRef.current.scale
            if (!edrag.moved && Math.hypot(e.clientX - edrag.startX, e.clientY - edrag.startY) >= 5) {
              edrag.moved = true
            }
            if (edrag.moved) {
              edrag.lastMx = edrag.origMx + dx
              edrag.lastMy = edrag.origMy + dy
              scheduleDragPatch({ edgeMid: { id: edrag.edge.id, x: edrag.lastMx, y: edrag.lastMy } })
            }
            return
          }
          const gdrag = groupDragRef.current
          if (gdrag) {
            const dx = (e.clientX - gdrag.startX) / viewportRef.current.scale
            const dy = (e.clientY - gdrag.startY) / viewportRef.current.scale
            if (!gdrag.moved && Math.hypot(e.clientX - gdrag.startX, e.clientY - gdrag.startY) >= 4) {
              gdrag.moved = true
            }
            if (gdrag.moved) {
              const rdx = Math.round(dx)
              const rdy = Math.round(dy)
              const items = gdrag.origins.map((o) => ({ nodeId: o.nodeId, x: o.x + rdx, y: o.y + rdy }))
              gdrag.lastItems = items
              const coords = {}
              for (const it of items) coords[it.nodeId] = { x: it.x, y: it.y }
              scheduleDragPatch({ coords })
            }
            return
          }
          const drag = nodeDragRef.current
          if (drag) {
            const dx = (e.clientX - drag.startX) / viewportRef.current.scale
            const dy = (e.clientY - drag.startY) / viewportRef.current.scale
            if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= 5) {
              drag.moved = true
            }
            if (drag.moved) {
              const nextX = Math.round(drag.origX + dx)
              const nextY = Math.round(drag.origY + dy)
              drag.lastX = nextX
              drag.lastY = nextY
              scheduleDragPatch({ coords: { [drag.nodeId]: { x: nextX, y: nextY } } })
            }
            return
          }
          const link = linkDragRef.current
          if (link && viewportElRef.current) {
            if (!link.moved && Math.hypot(e.clientX - link.startX, e.clientY - link.startY) >= 5) {
              link.moved = true
            }
            if (link.moved) {
              const rect = viewportElRef.current.getBoundingClientRect()
              const pt = screenToStage(e.clientX, e.clientY, rect)
              scheduleDragPatch({ link: { fromId: link.fromId, x1: link.x1, y1: link.y1, nx1: link.nx1, ny1: link.ny1, x2: pt.x, y2: pt.y } })
            }
          }
        }
        const onGlobalUp = (e) => {
          if (panStartRef.current || nodeDragRef.current || groupDragRef.current || linkDragRef.current || edgeDragRef.current) {
            finalizeRef.current?.(e?.clientX ?? null, e?.clientY ?? null, e?.type === 'pointercancel')
          }
        }
        const onBlur = () => finalizeRef.current?.(null, null, true)
        window.addEventListener('pointermove', onGlobalMove, true)
        window.addEventListener('pointerup', onGlobalUp, true)
        window.addEventListener('pointercancel', onGlobalUp, true)
        window.addEventListener('blur', onBlur)
        return () => {
          window.removeEventListener('pointermove', onGlobalMove, true)
          window.removeEventListener('pointerup', onGlobalUp, true)
          window.removeEventListener('pointercancel', onGlobalUp, true)
          window.removeEventListener('blur', onBlur)
        }
      }, [store])

      // Native non-passive wheel handler: mouse wheel ALWAYS zooms around cursor (never pans vertically/horizontally).
      // Panning is exclusively middle-button drag anywhere or left-button drag on empty canvas space.
      useEffect(() => {
        const el = viewportElRef.current
        if (!el) return undefined
        const handleWheel = (e) => {
          if (e.target?.closest?.('.dshwg-turns-rail, .dshwg-inspector, .dshwg-modal, .dshwg-composer-bar, .dshwg-node-popover')) return
          e.preventDefault()
          const lineScale = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1)
          const dy = e.deltaY * lineScale
          if (!dy) return
          const isPinchOrCtrl = e.ctrlKey || e.metaKey
          const rect = el.getBoundingClientRect()
          const cx = e.clientX - rect.left
          const cy = e.clientY - rect.top
          const intensity = isPinchOrCtrl ? 0.008 : 0.0022
          const factor = Math.exp(-dy * intensity)
          setViewport((prev) => {
            const nextScale = Math.max(0.35, Math.min(2.0, Number((prev.scale * factor).toFixed(3))))
            const ratio = nextScale / prev.scale
            return {
              scale: nextScale,
              tx: cx - (cx - prev.tx) * ratio,
              ty: cy - (cy - prev.ty) * ratio,
            }
          })
        }
        const preventMiddleAutoScroll = (e) => {
          if (e.button === 1) e.preventDefault()
        }
        const handleKeyDown = (e) => {
          if (!(e.metaKey || e.ctrlKey)) return
          if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return
          if (e.key === '0') {
            e.preventDefault()
            setViewport({ tx: 24, ty: 24, scale: 1 })
          } else if (e.key === '=' || e.key === '+') {
            e.preventDefault()
            setViewport((prev) => ({ ...prev, scale: Math.min(2.0, Number((prev.scale * 1.12).toFixed(2))) }))
          } else if (e.key === '-') {
            e.preventDefault()
            setViewport((prev) => ({ ...prev, scale: Math.max(0.35, Number((prev.scale * 0.89).toFixed(2))) }))
          }
        }
        el.addEventListener('wheel', handleWheel, { passive: false })
        el.addEventListener('mousedown', preventMiddleAutoScroll)
        window.addEventListener('keydown', handleKeyDown)
        return () => {
          el.removeEventListener('wheel', handleWheel)
          el.removeEventListener('mousedown', preventMiddleAutoScroll)
          window.removeEventListener('keydown', handleKeyDown)
        }
      }, [])

      const onViewportPointerUp = (e) => {
        finalizePointerInteraction(e.clientX, e.clientY, e?.type === 'pointercancel')
      }

      const startNodeDrag = (e, node) => {
        // Allow middle mouse button to bubble to viewport for canvas panning even when pointer is over a node.
        if (e.button !== 0 || e.target.closest('button') || e.target.closest('input') || e.target.closest('select') || e.target.closest('.dshwg-node-popover') || e.target.closest('.dshwg-port') || e.target.closest('.dshwg-turns-rail')) return
        const pos = getNodePos(node)
        nodeDragRef.current = {
          nodeId: node.id,
          startX: e.clientX,
          startY: e.clientY,
          origX: pos.x,
          origY: pos.y,
          lastX: pos.x,
          lastY: pos.y,
          moved: false,
        }
      }

      const startPortLink = (e, node, side = 'right') => {
        if (e.button !== 0) return
        e.stopPropagation()
        const pos = getNodePos(node)
        const size = getNodeSize(node)
        const anchor = wsgPortAnchor(pos, size, side)
        linkDragRef.current = {
          fromId: node.id,
          node,
          side,
          isAddable: node.kind !== 'planned-node',
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
          x1: anchor.x,
          y1: anchor.y,
          nx1: anchor.nx,
          ny1: anchor.ny,
        }
      }

      const quickAddNextNode = async (node, side = 'right') => {
        if (!store || addingFromId) return
        const pos = getNodePos(node)
        const size = getNodeSize(node)
        const nextRole = node.role === 'decision'
          ? 'implementer'
          : (['implementer', 'researcher', 'tester'].includes(node.role) ? 'reviewer' : 'implementer')
        let baseX = pos.x + size.w + 136
        let baseY = pos.y
        let stepX = 0
        let stepY = Math.max(196, size.h + 52)
        if (side === 'left') {
          baseX = pos.x - size.w - 136
          baseY = pos.y
        } else if (side === 'bottom') {
          baseX = pos.x
          baseY = pos.y + size.h + 116
          stepX = size.w + 44
          stepY = 0
        } else if (side === 'top') {
          baseX = pos.x
          baseY = pos.y - size.h - 116
          stepX = size.w + 44
          stepY = 0
        }
        const existing = visibleNodes.filter((n) => n.id !== node.id)
        for (let i = 0; i < 12; i += 1) {
          const collides = existing.some((other) => {
            const op = getNodePos(other)
            const os = getNodeSize(other)
            return Math.abs(op.x - baseX) < size.w + 20 && Math.abs(op.y - baseY) < os.h + 20
          })
          if (!collides) break
          baseX += stepX
          baseY += stepY
        }
        const rp = snapshot?.routingPolicy || null
        const rolePolicy = wsgPickRoleRoute(rp, nextRole)
        const provider = rolePolicy?.provider || 'dsh'
        const model = rolePolicy?.model || null
        const reasoningEffort = rolePolicy?.reasoningEffort || null
        const roleLabel = WSG_ROLE_LABELS[nextRole] || '新会话'
        const siblingCount = allEdges.filter((ed) => ed.from === node.id).length + 1
        const title = `${roleLabel}节点 ${siblingCount}`
        setAddingFromId(`${node.id}:${side}`)
        try {
          await store.createSession({
            targetWorkspaceId: activeWorkspaceId,
            title,
            prompt: '',
            role: nextRole,
            isolation: 'shared',
            provider,
            model,
            reasoningEffort,
            upstreamEdges: [{ from: node.id, mode: 'brief' }],
            x: Math.round(baseX),
            y: Math.round(baseY),
          })
          showToast(`已添加「${title}」，可点击卡片直接切换角色与模型`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setAddingFromId(null)
        }
      }
      quickAddNextNodeRef.current = quickAddNextNode

      const focusNode = (target, { select = true } = {}) => {
        if (!target) return
        const el = viewportElRef.current
        const nodeId = target.id || (target.sessionId ? `sess:${target.sessionId}` : null)
        const live = nodeId ? allNodes.find((n) => n.id === nodeId) : null
        const x = Number.isFinite(target.x) ? target.x : (live ? getNodePos(live).x : NaN)
        const y = Number.isFinite(target.y) ? target.y : (live ? getNodePos(live).y : NaN)
        if (el && Number.isFinite(x) && Number.isFinite(y)) {
          const rect = el.getBoundingClientRect()
          const size = live ? getNodeSize(live) : { w: 268, h: 168 }
          const nextScale = Math.max(0.75, Math.min(1.05, viewportRef.current.scale || 1))
          const tx = Math.round(rect.width / 2 - (x + size.w / 2) * nextScale)
          const ty = Math.round(rect.height / 2 - (y + size.h / 2) * nextScale)
          setViewport({ tx, ty, scale: nextScale })
        }
        if (nodeId) {
          if (select) {
            setSelectedNodeId(nodeId)
            setSelectedEdgeId(null)
          }
          setFlashNodeId(nodeId)
          if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
          flashTimerRef.current = setTimeout(() => {
            setFlashNodeId((cur) => (cur === nodeId ? null : cur))
          }, 1800)
        }
      }

      useEffect(() => {
        if (!searchOpen || typeof window === 'undefined') return undefined
        const onDown = (e) => {
          if (!searchWrapRef.current?.contains?.(e.target)) setSearchOpen(false)
        }
        window.addEventListener('pointerdown', onDown, true)
        return () => window.removeEventListener('pointerdown', onDown, true)
      }, [searchOpen])

      useEffect(() => {
        if (!approvalOpen || typeof window === 'undefined') return undefined
        const onDown = (e) => {
          if (!approvalWrapRef.current?.contains?.(e.target)) setApprovalOpen(false)
        }
        window.addEventListener('pointerdown', onDown, true)
        return () => window.removeEventListener('pointerdown', onDown, true)
      }, [approvalOpen])

      const pendingApprovalNodes = useMemo(() => (
        allNodes.filter((n) => {
          if (!n || n.hiddenOnCanvas || n.kind === 'planned-node' || !n.sessionId) return false
          const fact = getLiveSessionFact(n.sessionId)
          const row = hostSessionsById[n.sessionId]
          return Boolean(fact?.pendingInteraction || row?.pendingInteraction)
        })
      ), [allNodes, rawSessionStatus, hostSessionsById])

      useEffect(() => {
        if (pendingApprovalNodes.length <= 1 && approvalOpen) setApprovalOpen(false)
      }, [pendingApprovalNodes.length, approvalOpen])

      const jumpToApprovalNode = (target) => {
        if (!target) return
        if (filterMode !== 'all') setFilterMode('all')
        setInspectorTab('chat')
        setApprovalOpen(false)
        focusNode(target, { select: true })
      }

      useEffect(() => () => {
        if (flashTimerRef.current) clearTimeout(flashTimerRef.current)
      }, [])

      const searchResults = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return []
        return allNodes
          .filter((n) => !n.hiddenOnCanvas)
          .filter((n) => {
            const hay = [
              resolveNodeTitle(n),
              n.alias,
              n.title,
              n.role,
              WSG_ROLE_LABELS[n.role] || '',
              n.provider,
              n.model,
              n.sourceWorkspaceTitle,
              n.sessionId,
            ].filter(Boolean).join(' ').toLowerCase()
            return hay.includes(q)
          })
          .slice(0, 12)
      }, [allNodes, searchQuery])

      useEffect(() => {
        if (!pendingFitAfterLayoutRef.current) return
        pendingFitAfterLayoutRef.current = false
        const raf = requestAnimationFrame(() => fitCanvasToNodes())
        return () => cancelAnimationFrame(raf)
      }, [snapshot])

      const fitCanvasToNodes = () => {
        const el = viewportElRef.current
        if (!el || visibleNodes.length === 0) {
          setViewport({ tx: 24, ty: 24, scale: 1 })
          return
        }
        let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
        for (const n of visibleNodes) {
          const p = getNodePos(n)
          const s = getNodeSize(n)
          minX = Math.min(minX, p.x)
          minY = Math.min(minY, p.y)
          maxX = Math.max(maxX, p.x + s.w)
          maxY = Math.max(maxY, p.y + s.h)
        }
        const rect = el.getBoundingClientRect()
        const pad = 76
        const bw = Math.max(1, maxX - minX)
        const bh = Math.max(1, maxY - minY)
        const scale = Math.max(0.4, Math.min(1.15, Number(Math.min((rect.width - pad * 2) / bw, (rect.height - pad * 2) / bh).toFixed(2))))
        const tx = Math.round((rect.width - bw * scale) / 2 - minX * scale)
        const ty = Math.round((rect.height - bh * scale) / 2 - minY * scale)
        setViewport({ tx, ty, scale })
      }

      const handleInlineRoleSelect = async (node, nextRole) => {
        if (!store || !node) return
        setInlineBusyId(node.id)
        try {
          if (node.kind === 'planned-node') {
            await store.runAction({ action: 'update-planned-node', nodeId: node.id, patch: { role: nextRole } })
          } else {
            await store.nodeAction({ action: 'update-meta', nodeId: node.id, patch: { role: nextRole } })
          }
          setInlinePicker(null)
          showToast(`已将「${resolveNodeTitle(node)}」切换为「${WSG_ROLE_LABELS[nextRole] || nextRole}」`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setInlineBusyId(null)
        }
      }

      const WSG_PERM_PILL_LABELS = {
        '': '默认',
        'read-only': '只读',
        'workspace-write': '可写',
        'danger-full-access': '完全',
      }
      const WSG_PERM_FULL_OPTIONS = [
        ['', '跟随 DSH 默认'],
        ['read-only', '只读'],
        ['workspace-write', '工作区可写'],
        ['danger-full-access', '完全权限'],
      ]
      const handleInlinePermissionSelect = async (node, nextPerm) => {
        if (!store || !node) return
        const normalized = nextPerm || null
        setInlineBusyId(node.id)
        try {
          store?.optimisticUpdate?.((snap) => ({
            ...snap,
            nodes: snap.nodes.map((n) => n.id === node.id ? { ...n, permissionPreset: normalized } : n),
          }))
          if (node.kind === 'planned-node') {
            await store.runAction({ action: 'update-planned-node', nodeId: node.id, patch: { permissionPreset: normalized } })
          } else {
            await store.nodeAction({ action: 'update-meta', nodeId: node.id, patch: { permissionPreset: normalized } })
          }
          setInlinePicker(null)
          const label = (WSG_PERM_FULL_OPTIONS.find(([v]) => v === (normalized || '')) || ['', '跟随 DSH 默认'])[1]
          showToast(`已将「${resolveNodeTitle(node)}」权限切换为「${label}」`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setInlineBusyId(null)
        }
      }

      const handleInlineModelSelect = async (node, nextRoute) => {
        if (!store || !node || !nextRoute) return
        const nextProvider = nextRoute.provider || 'dsh'
        const nextModel = nextRoute.model || null
        const nextEffort = nextRoute.reasoningEffort || null
        setInlineBusyId(node.id)
        try {
          if (node.kind === 'planned-node') {
            await store.runAction({ action: 'update-planned-node', nodeId: node.id, patch: { provider: nextProvider, model: nextModel, reasoningEffort: nextEffort } })
          } else {
            await store.nodeAction({ action: 'select-model', nodeId: node.id, provider: nextProvider, model: nextModel, reasoningEffort: nextEffort })
          }
          showToast(`已切换「${resolveNodeTitle(node)}」路由为 ${nextProvider}${nextModel ? ` · ${nextModel}` : ''}${nextEffort ? ` · ${nextEffort}` : ''}`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setInlineBusyId(null)
        }
      }

      const handleToggleEdgeMode = async (edge, targetMode = null) => {
        if (!store) return
        try {
          const next = targetMode || (edge.mode === 'full' ? 'brief' : 'full')
          await store.edgeAction({ action: 'toggle-mode', from: edge.from, to: edge.to, mode: next })
          setPreviewText('')
          // Auto-sync silently so the target session immediately receives the new brief/full payload.
          const syncRes = await store.edgeAction({ action: 'sync', from: edge.from, to: edge.to, wake: false })
          const bytes = syncRes?.result?.bytes ?? 0
          showToast(next === 'full' ? `已切换为实线（全文）并同步 (${bytes} B)` : `已切换为虚线（简介）并同步 (${bytes} B)`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        }
      }

      const handleSyncEdge = async (edge, wake = false) => {
        if (!store) return
        try {
          const res = await store.edgeAction({ action: 'sync', from: edge.from, to: edge.to, wake })
          const bytes = res?.result?.bytes ?? 0
          showToast(wake ? `已同步并唤醒目标 (${bytes} B)` : `已静默注入上下文 (${bytes} B)`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        }
      }

      const handlePreviewEdge = async (edge) => {
        if (!store) return
        try {
          const res = await store.edgeAction({ action: 'preview', from: edge.from, to: edge.to })
          setPreviewText(res?.preview?.text || '（无内容）')
        } catch (err) {
          showToast(String(err?.message ?? err))
        }
      }

      const handleRequestRemoveNode = async (node) => {
        if (!store || !node?.id) return
        if (node.kind === 'planned-node') {
          store.runAction({ action: 'reject-node', nodeId: node.id })
            .then(() => { if (selectedNodeId === node.id) setSelectedNodeId(null); showToast(`已跳过草稿「${node.title}」`) })
            .catch((err) => showToast(String(err?.message ?? err)))
          return
        }
        if (node.kind === 'external-session') {
          handleRemoveExternalNode(node)
          return
        }
        try {
          const res = await store.nodeAction({ action: 'inspect-remove', nodeId: node.id })
          const info = res?.result || {}
          if (!info.hasHistory) {
            if (selectedNodeId === node.id) setSelectedNodeId(null)
            await store.nodeAction({ action: 'archive-and-remove', nodeId: node.id, stopActivity: true })
            showToast(`已归档并移除空白会话「${resolveNodeTitle(node)}」`)
            return
          }
          setRemoveTarget({
            node,
            title: resolveNodeTitle(node),
            supportsNativeArchive: info.supportsNativeArchive !== false,
            supportsNativeDelete: Boolean(info.supportsNativeDelete),
          })
        } catch (err) {
          showToast(String(err?.message ?? err))
        }
      }

      const handleRemoveExternalNode = (node) => {
        if (!store || !node?.id) return
        const nid = node.id
        const sid = node.sessionId
        store.optimisticUpdate?.((snap) => ({
          ...snap,
          nodes: (snap.nodes || []).filter((n) => n.id !== nid),
          edges: (snap.edges || []).filter((e) => e.from !== nid && e.to !== nid),
        }))
        if (selectedNodeId === nid) setSelectedNodeId(null)
        if (selectedEdgeId && selectedEdge && (selectedEdge.from === nid || selectedEdge.to === nid)) {
          setSelectedEdgeId(null)
          setPreviewText('')
        }
        if (sid) {
          setPickedTurns((prev) => {
            const next = { ...prev }
            let changed = false
            for (const key of Object.keys(next)) {
              if (key.startsWith(`${sid}:`)) {
                delete next[key]
                changed = true
              }
            }
            return changed ? next : prev
          })
        }
        store.nodeAction({ action: 'remove-external', nodeId: nid })
          .then(() => showToast('已从当前画布移除跨项目节点（不影响原项目与原会话）'))
          .catch((err) => showToast(String(err?.message ?? err)))
      }

      const handleToggleTurns = async (node) => {
        if (!node.sessionId) return
        const nextOpen = !expandedTurns[node.id]
        setExpandedTurns((prev) => ({ ...prev, [node.id]: nextOpen }))
        if (nextOpen && !turnsCache[node.sessionId] && !turnsLoading[node.sessionId]) {
          setTurnsLoading((prev) => ({ ...prev, [node.sessionId]: true }))
          try {
            const turns = await fetchSessionTurns(node.sessionId)
            setTurnsCache((prev) => ({ ...prev, [node.sessionId]: turns }))
          } catch (err) {
            showToast(String(err?.message ?? err))
          } finally {
            setTurnsLoading((prev) => ({ ...prev, [node.sessionId]: false }))
          }
        }
      }

      const handleForkTurn = async (node, turn) => {
        if (!store || !node.sessionId) return
        try {
          await store.forkTurn({
            sessionId: node.sessionId,
            atSeq: turn.endSeq,
            title: `${String(resolveNodeTitle(node) || node.sessionId).slice(0, 18)} · 从第${turn.turn}轮分叉`,
          })
          showToast(`已从第 ${turn.turn} 轮分叉创建真实新会话`)
        } catch (err) {
          showToast(String(err?.message ?? err))
        }
      }

      const togglePickTurn = (node, turn) => {
        const key = `${node.sessionId}:${turn.turn}`
        setPickedTurns((prev) => {
          const next = { ...prev }
          if (next[key]) delete next[key]
          else next[key] = { sessionId: node.sessionId, workspaceId: node.sourceWorkspaceId || activeWorkspaceId, title: node.alias || node.title, turn: turn.turn }
          return next
        })
      }

      const pickedList = Object.values(pickedTurns)
      const handleComposeSubmit = async () => {
        if (!store || pickedList.length === 0) return
        setComposing(true)
        try {
          const bySession = new Map()
          for (const item of pickedList) {
            const entry = bySession.get(item.sessionId) || { sessionId: item.sessionId, workspaceId: item.workspaceId, mode: 'full', turns: [] }
            entry.turns.push(item.turn)
            bySession.set(item.sessionId, entry)
          }
          await store.composeTurns({
            title: `组合上下文 (${bySession.size} 会话)`,
            prompt: composePrompt.trim(),
            selections: [...bySession.values()],
          })
          setPickedTurns({})
          setComposePrompt('')
          showToast('已组合所选轮次并创建全新真实会话')
        } catch (err) {
          showToast(String(err?.message ?? err))
        } finally {
          setComposing(false)
        }
      }

      const plannedNodes = useMemo(() => allNodes.filter((n) => n.kind === 'planned-node' && !n.hiddenOnCanvas), [allNodes])
      const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) : null
      const selectedEdge = selectedEdgeId ? allEdges.find((e) => e.id === selectedEdgeId) : null
      const staleCount = snapshot?.stats?.staleEdges ?? 0
      const automationMode = snapshot?.automationMode || 'semi_auto'
      const activeRuns = Array.isArray(snapshot?.activeRuns) ? snapshot.activeRuns : (snapshot?.activeRun ? [snapshot.activeRun] : [])
      const [focusedRunId, setFocusedRunId] = useState(null)
      const activeRun = useMemo(() => {
        if (focusedRunId) {
          const hit = activeRuns.find((r) => r.id === focusedRunId)
          if (hit) return hit
        }
        return snapshot?.activeRun || activeRuns[0] || null
      }, [focusedRunId, activeRuns, snapshot?.activeRun])
      const pendingPlan = activeRun?.activePlan?.status === 'pending' ? activeRun.activePlan : null

      // Notify clearly once when a review approves or a closed-loop run completes.
      useEffect(() => {
        const run = activeRun
        if (run && run.status === 'completed' && !seenCompletedRunIdsRef.current.has(run.id)) {
          seenCompletedRunIdsRef.current.add(run.id)
          const summary = String(run.finalSummary || '').trim()
          const msg = summary
            ? `✓ 闭环任务已完成（共 ${run.round || 1} 轮）：${summary.slice(0, 72)}${summary.length > 72 ? '…' : ''}`
            : `✓ 闭环任务已完成（共 ${run.round || 1} 轮），请查看主决策最终交付`
          showToast(msg)
          try {
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification('闭环编排任务已完成', { body: summary || `已完成（共 ${run.round || 1} 轮）` })
            }
          } catch { /* ignore */ }
        }
        if (run && !['completed', 'stopped'].includes(run.status)) {
          for (const n of allNodes) {
            if (n?.role !== 'reviewer' || n?.lastHandoff?.verdict !== 'approve') continue
            const key = `${run.id}:${run.round}:${n.id}:${n.lastHandoff.submittedAt || ''}`
            if (seenApprovedReviewKeysRef.current.has(key)) continue
            seenApprovedReviewKeysRef.current.add(key)
            showToast(`✓ 审查节点「${resolveNodeTitle(n)}」已通过验收（approve），正在汇总给主决策结案`)
            break
          }
        }
      }, [activeRun?.id, activeRun?.status, activeRun?.round, activeRun?.finalSummary, allNodes])

      // Compute recursive bounding boxes for CanvasGroup frames (outer frames wrap nested child frames).
      const groupBoxes = useMemo(() => {
        const byId = new Map(allGroups.map((g) => [g.id, g]))
        const childrenByParent = new Map()
        for (const grp of allGroups) {
          const pid = grp.parentGroupId && byId.has(grp.parentGroupId) && grp.parentGroupId !== grp.id ? grp.parentGroupId : null
          if (pid) {
            const list = childrenByParent.get(pid) || []
            list.push(grp.id)
            childrenByParent.set(pid, list)
          }
        }
        const memo = new Map()
        const computeBox = (gid, stack = new Set()) => {
          if (memo.has(gid)) return memo.get(gid)
          if (stack.has(gid)) return null
          const grp = byId.get(gid)
          if (!grp) return null
          stack.add(gid)
          let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
          for (const m of visibleNodes) {
            if (m.groupId !== gid) continue
            const p = getNodePos(m)
            const s = getNodeSize(m)
            minX = Math.min(minX, p.x)
            minY = Math.min(minY, p.y)
            maxX = Math.max(maxX, p.x + s.w)
            maxY = Math.max(maxY, p.y + s.h)
          }
          for (const cid of childrenByParent.get(gid) || []) {
            const cbox = computeBox(cid, stack)
            if (!cbox) continue
            minX = Math.min(minX, cbox.x - 16)
            minY = Math.min(minY, cbox.y - 22)
            maxX = Math.max(maxX, cbox.x + cbox.w + 16)
            maxY = Math.max(maxY, cbox.y + cbox.h + 16)
          }
          stack.delete(gid)
          if (!Number.isFinite(minX)) { memo.set(gid, null); return null }
          let depth = Number.isFinite(grp.depth) ? grp.depth : 0
          if (!grp.depth && grp.parentGroupId && byId.has(grp.parentGroupId)) {
            let cur = grp.parentGroupId
            const seen = new Set([gid])
            while (cur && byId.has(cur) && !seen.has(cur)) {
              depth += 1
              seen.add(cur)
              cur = byId.get(cur).parentGroupId
            }
          }
          const box = { ...grp, depth, x: minX - 24, y: minY - 34, w: maxX - minX + 56, h: maxY - minY + 58 }
          memo.set(gid, box)
          return box
        }
        const boxes = []
        for (const grp of allGroups) {
          const box = computeBox(grp.id)
          if (box) boxes.push(box)
        }
        // Render outer frames before inner nested frames so child title pills stay clickable on top.
        boxes.sort((a, b) => (a.depth || 0) - (b.depth || 0))
        return boxes
      }, [allGroups, visibleNodes, localCoords, nodeSizes])

      // Precompute smart port routing, non-overlapping feedback arch tiers, and curve midpoints for all visible edges.
      const edgeGeometries = useMemo(() => {
        const map = new Map()
        const nonFeedbackPairs = new Set()
        for (const e of visibleEdges) {
          if (e.kind !== 'feedback') nonFeedbackPairs.add(`${e.from}->${e.to}`)
        }
        // Group feedback edges by target node and split top/bottom arch buckets by vertical center so multiple
        // parallel workers looping back to the same Lead Decision card form clean, non-overlapping perimeter arcs.
        const fbBuckets = new Map()
        for (const e of visibleEdges) {
          if (e.kind !== 'feedback') continue
          const fn = nodesById.get(e.from)
          const tn = nodesById.get(e.to)
          if (!fn || !tn) continue
          const p1 = getNodePos(fn); const s1 = getNodeSize(fn)
          const p2 = getNodePos(tn); const s2 = getNodeSize(tn)
          const c1y = p1.y + s1.h / 2
          const c2y = p2.y + s2.h / 2
          const side = c1y > c2y + s2.h * 0.55 ? 'bottom' : 'top'
          const key = `${e.to}:${side}`
          const list = fbBuckets.get(key) || []
          list.push({ id: e.id, y: c1y, x: p1.x })
          fbBuckets.set(key, list)
        }
        const fbMetaById = new Map()
        for (const [key, list] of fbBuckets.entries()) {
          const side = key.endsWith(':bottom') ? 'bottom' : 'top'
          // Sort inner-to-outer so closer nodes get tighter arches and farther nodes wrap cleanly outside.
          list.sort((a, b) => (side === 'bottom' ? b.y - a.y : a.y - b.y) || (a.x - b.x))
          list.forEach((item, idx) => {
            fbMetaById.set(item.id, { feedbackSide: side, feedbackSlot: idx, feedbackSlotCount: list.length })
          })
        }

        const allRects = visibleNodes.map((n) => {
          const p = getNodePos(n); const s = getNodeSize(n)
          return { id: n.id, groupId: n.groupId || null, x: p.x, y: p.y, w: s.w, h: s.h }
        })
        const boundsForGroup = (gid) => {
          const members = gid ? allRects.filter((r) => r.groupId === gid) : allRects
          const list = members.length > 0 ? members : allRects
          if (list.length === 0) return null
          return {
            left: Math.min(...list.map((r) => r.x)),
            right: Math.max(...list.map((r) => r.x + r.w)),
            top: Math.min(...list.map((r) => r.y)),
            bottom: Math.max(...list.map((r) => r.y + r.h)),
          }
        }
        let crossSlotCounter = 0
        for (const edge of visibleEdges) {
          const fn = nodesById.get(edge.from)
          const tn = nodesById.get(edge.to)
          if (!fn || !tn) continue
          const p1 = getNodePos(fn); const s1 = getNodeSize(fn)
          const p2 = getNodePos(tn); const s2 = getNodeSize(tn)
          const hasReverse = edge.kind !== 'feedback' && nonFeedbackPairs.has(`${edge.to}->${edge.from}`)
          const fbMeta = fbMetaById.get(edge.id) || {}
          const dragMid = localEdgeMids[edge.id] || null
          const obstacles = edge.kind === 'feedback' ? [] : allRects.filter((r) => r.id !== edge.from && r.id !== edge.to)
          const groupBounds = boundsForGroup(fn.groupId || tn.groupId || null)
          const isCrossCol = edge.kind !== 'feedback' && (p2.x - p1.x) > (s1.w + s2.w) * 0.7
          const crossSlot = isCrossCol ? (crossSlotCounter++ % 5) : 0
          map.set(edge.id, wsgComputeEdgeGeometry(p1, s1, p2, s2, edge, { hasReverse, dragMid, obstacles, groupBounds, crossSlot, ...fbMeta }))
        }
        return map
      }, [visibleEdges, nodesById, localCoords, localEdgeMids, nodeSizes])
      edgeGeometriesRef.current = edgeGeometries

      const activeRunStats = useMemo(() => {
        if (!activeRun) return null
        const expected = activeRun.roundTracker?.expectedWorkerIds || []
        const completed = activeRun.roundTracker?.completedWorkerIds || []
        const leadId = activeRun.leadNodeId
        const hasDownstream = expected.length > 0 || allEdges.some((e) => e.from === leadId || (e.to === leadId && e.kind === 'feedback'))
        return {
          expectedCount: expected.length,
          completedCount: completed.length,
          hasDownstream,
        }
      }, [activeRun, allEdges])

      const startResizerDrag = (e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        resizerCleanupRef.current?.()
        const startX = e.clientX
        const startWidth = inspectorWidth
        let latestWidth = startWidth
        const bodyRect = bodyRef.current?.getBoundingClientRect?.()
        const maxW = bodyRect ? Math.max(360, Math.round(bodyRect.width * 0.75)) : 960
        setResizing(true)
        const onMove = (ev) => {
          if (ev.buttons === 0) {
            cleanup()
            return
          }
          latestWidth = Math.max(300, Math.min(maxW, Math.round(startWidth + (startX - ev.clientX))))
          setInspectorWidth(latestWidth)
        }
        const cleanup = () => {
          resizerCleanupRef.current = null
          setResizing(false)
          try { window?.localStorage?.setItem('dsh.demiurge.wsg.inspectorWidth', String(latestWidth)) } catch { /* ignore */ }
          window.removeEventListener('pointermove', onMove, true)
          window.removeEventListener('pointerup', cleanup, true)
          window.removeEventListener('pointercancel', cleanup, true)
          window.removeEventListener('blur', cleanup)
        }
        resizerCleanupRef.current = cleanup
        window.addEventListener('pointermove', onMove, true)
        window.addEventListener('pointerup', cleanup, true)
        window.addEventListener('pointercancel', cleanup, true)
        window.addEventListener('blur', cleanup)
      }

      return h('div', { className: 'dshwg-root' },
        // Single-line compact toolbar (grouped with subtle dividers; never wraps into an awkward half-empty 2nd row)
        h('div', { className: 'dshwg-toolbar' },
          closeFullscreenCanvas ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            title: '返回当前对话',
            onClick: () => closeFullscreenCanvas(),
          }, '← 对话') : null,
          h('select', {
            className: 'dshwg-select',
            style: { maxWidth: '188px' },
            title: '切换当前项目编排画布',
            value: activeWorkspaceId,
            onChange: (e) => { setLockedWsId(e.target.value); setPreferredWorkspaceId(e.target.value) },
          },
          projectOptions.length === 0
            ? h('option', { value: activeWorkspaceId }, '加载中…')
            : projectOptions.map((p) => h('option', { key: p.workspaceId, value: p.workspaceId }, `${p.title} (${p.sessionCount})`)),
          ),
          h('span', { className: 'dshwg-tb-sep' }),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-variant': 'primary',
            title: '新建或委派真实会话节点（可跨项目委派）',
            onClick: () => { setCreatePreset(null); setShowCreateModal(true) },
          }, '+ 新建'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            title: '引入其他项目中的已有会话作为参考节点',
            onClick: async () => {
              const list = await fetchWorkspaceProjects(true).catch(() => projects)
              setProjects(list)
              setShowCrossModal(true)
            },
          }, '+ 跨项目'),
          h('span', { className: 'dshwg-tb-sep' }),
          h('div', { className: 'dshwg-seg', role: 'group', 'aria-label': '编排模式' },
            WSG_AUTO_MODES.map(([m, label, tip]) => h('button', {
              key: m,
              type: 'button',
              className: 'dshwg-seg-btn',
              'data-active': automationMode === m ? 'true' : 'false',
              title: tip,
              onClick: () => store?.runAction({ action: 'mode', automationMode: m }).then(() => showToast(`已切换为「${label}」模式`)).catch((e) => showToast(String(e?.message ?? e))),
            }, label)),
          ),
          h('span', { className: 'dshwg-tb-sep' }),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            title: '按分组与连接关系自动排版画布并居中显示',
            onClick: () => {
              pendingFitAfterLayoutRef.current = true
              store?.nodeAction({ action: 'auto-layout', mode: 'dag-lr' })
                .then(() => showToast('已自动整理并居中视图'))
                .catch((e) => { pendingFitAfterLayoutRef.current = false; showToast(String(e?.message ?? e)) })
            },
          }, '整理'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            title: '配置主决策/执行/审查角色的默认智能体、强/小模型分层策略与 Markdown 手册位置',
            onClick: () => setShowRoutingModal(true),
          }, '路由与手册'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            title: '将当前画布保存为可复用编排模板，或一键应用已保存模板',
            onClick: () => setShowTemplatesModal(true),
          }, '模板'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            title: '按当前项目动态勾选加载哪些 MCP 服务器与技能（未勾选不进系统提示词，真正省 Token）',
            onClick: () => setShowContextScopeModal(true),
          }, '上下文'),
          staleCount > 0 ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-active': 'true',
            title: '将全部已更新的上游连线上下文同步到下游',
            onClick: () => store?.edgeAction({ action: 'sync-all-stale' }).then((r) => showToast(`已同步 ${r?.result?.count ?? 0} 条连线`)).catch((e) => showToast(String(e?.message ?? e))),
          }, `↻ 同步(${staleCount})`) : null,
          h('div', { style: { display: 'inline-flex', gap: '5px', alignItems: 'center', marginLeft: 'auto', flexShrink: 0 } },
            h('div', { className: 'dshwg-search-wrap', ref: searchWrapRef },
              h('input', {
                type: 'text',
                className: 'dshwg-search-input',
                placeholder: '搜索会话/角色/模型…',
                'aria-label': '搜索画布会话',
                value: searchQuery,
                onFocus: () => setSearchOpen(true),
                onChange: (e) => {
                  setSearchQuery(e.target.value)
                  setSearchOpen(true)
                },
                onKeyDown: (e) => {
                  if (e.key === 'Escape') {
                    setSearchOpen(false)
                  } else if (e.key === 'Enter' && searchResults.length > 0) {
                    const hit = searchResults[0]
                    if (filterMode !== 'all') setFilterMode('all')
                    focusNode(hit)
                    setSearchOpen(false)
                  }
                },
              }),
              searchQuery ? h('button', {
                type: 'button',
                className: 'dshwg-search-clear',
                title: '清空搜索',
                onClick: () => { setSearchQuery(''); setSearchOpen(false) },
              }, '×') : null,
              searchOpen && searchQuery.trim()
                ? h('div', { className: 'dshwg-search-menu', role: 'listbox' },
                  searchResults.length === 0
                    ? h('div', { style: { padding: '8px', fontSize: '11.5px', opacity: 0.65, textAlign: 'center' } }, '未找到匹配的会话节点')
                    : searchResults.map((hit) => h('button', {
                      key: hit.id,
                      type: 'button',
                      className: 'dshwg-search-item',
                      onClick: () => {
                        if (filterMode !== 'all') setFilterMode('all')
                        focusNode(hit)
                        setSearchOpen(false)
                      },
                    },
                    h('span', { className: 'dshwg-dot', 'data-status': hit.status || 'idle', style: { flexShrink: 0 } }),
                    h('div', { style: { minWidth: 0, flex: 1 } },
                      h('div', { style: { fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, resolveNodeTitle(hit)),
                      h('div', { style: { fontSize: '10.5px', opacity: 0.68, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        `${WSG_ROLE_LABELS[hit.role] || '通用'}${hit.kind === 'external-session' && hit.sourceWorkspaceTitle ? ` · ${hit.sourceWorkspaceTitle}` : ''}${hit.model ? ` · ${hit.model}` : ''}`),
                    ))))
                : null,
            ),
            h('select', {
              className: 'dshwg-select',
              style: { width: 'auto', minWidth: '104px', maxWidth: '132px', padding: '0 26px 0 10px' },
              title: '筛选画布上显示的节点',
              value: filterMode,
              onChange: (e) => setFilterMode(e.target.value),
            },
            h('option', { value: 'all' }, '全部节点'),
            h('option', { value: 'working' }, '运行中'),
            h('option', { value: 'external' }, '仅跨项目'),
            ),
            h('button', {
              type: 'button',
              className: 'dshwg-btn dshwg-icon-btn',
              title: '刷新项目列表与画布状态',
              'aria-label': '刷新',
              onClick: () => {
                fetchWorkspaceProjects(true).then(setProjects).catch(() => {})
                store?.reload()
              },
            }, '↻'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              title: '查看插件运行日志、错误筛选、闭环时间线与脱敏诊断导出',
              onClick: () => setShowLogsModal(true),
            }, '日志'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn dshwg-icon-btn',
              title: '查看画布操作指引、四向端口、连线电流与闭环玩法',
              'aria-label': '操作指引',
              onClick: () => setShowGuideModal(true),
            }, '?'),
          ),
        ),

        toast ? h('div', { className: 'dshwg-toast' }, toast) : null,

        h('div', { className: 'dshwg-body', ref: bodyRef },
          // Left Column: pending-approval alert strip + closed-loop status bar + Infinite Canvas Viewport
          h('div', { className: 'dshwg-canvas-col' },
          pendingApprovalNodes.length > 0 ? h('div', {
            className: 'dshwg-approval-bar',
            ref: approvalWrapRef,
            role: 'alert',
            'data-approval-bar': 'true',
          },
          h('button', {
            type: 'button',
            className: 'dshwg-approval-bar-trigger',
            'data-approval-trigger': 'true',
            title: pendingApprovalNodes.length === 1
              ? '点击定位并打开该节点对话，处理问题或权限审批'
              : '点击展开待审批节点列表，选择条目定位并打开对话',
            onClick: () => {
              if (pendingApprovalNodes.length === 1) jumpToApprovalNode(pendingApprovalNodes[0])
              else setApprovalOpen((v) => !v)
            },
          },
          h('span', { className: 'dshwg-dot', 'data-status': 'approval', style: { flexShrink: 0 } }),
          h('span', { className: 'dshwg-approval-bar-label' },
            pendingApprovalNodes.length > 1 ? `待审批 (${pendingApprovalNodes.length})` : '待审批',
          ),
          h('span', { className: 'dshwg-approval-bar-title' },
            pendingApprovalNodes.length === 1
              ? `${resolveNodeTitle(pendingApprovalNodes[0])}（点击定位并打开对话处理）`
              : `有 ${pendingApprovalNodes.length} 个节点正在等待你的回答或审批`,
          ),
          ),
          pendingApprovalNodes.length === 1
            ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'primary',
              style: { flexShrink: 0 },
              onClick: () => jumpToApprovalNode(pendingApprovalNodes[0]),
            }, '定位并打开')
            : h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              style: { flexShrink: 0 },
              onClick: () => setApprovalOpen((v) => !v),
            }, approvalOpen ? '收起列表 ▴' : '展开列表 ▾'),
          approvalOpen && pendingApprovalNodes.length > 1
            ? h('div', { className: 'dshwg-approval-menu', role: 'listbox', 'data-approval-menu': 'true' },
              pendingApprovalNodes.map((item) => h('button', {
                key: item.id,
                type: 'button',
                className: 'dshwg-approval-item',
                'data-approval-item': item.id,
                onClick: () => jumpToApprovalNode(item),
              },
              h('span', { className: 'dshwg-dot', 'data-status': 'approval', style: { flexShrink: 0 } }),
              h('div', { style: { minWidth: 0, flex: 1 } },
                h('div', { style: { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, resolveNodeTitle(item)),
                h('div', { style: { fontSize: '10.5px', opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                  `${WSG_ROLE_LABELS[item.role] || '通用'}${item.model ? ` · ${item.model}` : ''}${item.kind === 'external-session' && item.sourceWorkspaceTitle ? ` · ${item.sourceWorkspaceTitle}` : ''}`),
              ),
              h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-state-warning-primary, #b45309)', flexShrink: 0 } }, '去处理 →'),
              )),
            )
            : null,
          ) : null,
          activeRun && (!['completed', 'stopped'].includes(activeRun.status) || dismissedRunId !== activeRun.id || pendingPlan || plannedNodes.length > 0) ? h('div', { className: 'dshwg-runbar' },
            activeRuns.length > 1 ? h('select', {
              className: 'dshwg-select',
              style: { width: 'auto', minWidth: '98px', maxWidth: '150px', height: '22px', fontSize: '11px', padding: '0 22px 0 6px', flexShrink: 0 },
              title: '切换当前查看/控制的闭环任务（支持多闭环并行与嵌套子闭环）',
              value: activeRun.id,
              onChange: (e) => setFocusedRunId(e.target.value),
            }, activeRuns.map((r) => h('option', { key: r.id, value: r.id }, `${r.depth ? `↳D${r.depth} ` : ''}${r.id} · ${r.round}/${r.maxRounds === 0 ? '∞' : r.maxRounds}轮 · ${WSG_RUN_STATUS_LABELS[r.status] || r.status}`))) : null,
            h('span', {
              className: 'dshwg-pill',
              'data-tone': activeRun.status === 'completed' ? 'ok' : (activeRun.status === 'paused' || activeRun.status === 'stopped' ? 'warn' : 'run'),
              style: { flexShrink: 0, cursor: 'pointer' },
              title: `闭环编排 · 第 ${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds} 轮（点击查看审查清单与耗时成本）`,
              onClick: () => setReviewModalTab(activeRun.reviewSummary?.totalIssues > 0 ? 'review' : 'telemetry'),
            },
            `${activeRun.parentRunId ? `子闭环 D${activeRun.depth || 1} · ` : ''}${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds}轮 · ${WSG_RUN_STATUS_LABELS[activeRun.status] || activeRun.status}${activeRun.reviewSummary?.blockerCount > 0 ? ` · ${activeRun.reviewSummary.blockerCount}阻断` : (activeRun.reviewSummary?.warnCount > 0 ? ` · ${activeRun.reviewSummary.warnCount}警告` : '')}`,
            ),
            activeRun.elapsedMs > 0 ? h('span', {
              className: 'dshwg-pill',
              style: { flexShrink: 0, cursor: 'pointer' },
              title: '累计耗时（点击查看各节点耗时与 Token 成本统计）',
              onClick: () => setReviewModalTab('telemetry'),
            }, `⏱ ${wsgFmtDuration(activeRun.elapsedMs)}`) : null,
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              style: activeRun.reviewSummary?.blockerCount > 0
                ? { flexShrink: 0, borderColor: 'rgba(220,38,38,.45)', color: '#dc2626' }
                : (activeRun.reviewSummary?.warnCount > 0 ? { flexShrink: 0, borderColor: 'rgba(217,119,6,.45)', color: '#b45309' } : { flexShrink: 0 }),
              title: '查看当前轮次审查问题清单、忽略次要警告结案、以及各节点耗时与 Token 成本',
              onClick: () => setReviewModalTab(activeRun.reviewSummary ? 'review' : 'telemetry'),
            }, activeRun.reviewSummary?.totalIssues > 0 ? `审查 (${activeRun.reviewSummary.totalIssues})` : '审查/成本'),
            activeRunStats && activeRunStats.expectedCount > 0 ? h('span', {
              className: 'dshwg-pill',
              'data-tone': activeRunStats.completedCount >= activeRunStats.expectedCount ? 'ok' : 'run',
              title: '本轮已提交交接的执行节点进度',
              style: { flexShrink: 0 },
            }, `${activeRunStats.completedCount}/${activeRunStats.expectedCount}`) : null,
            Array.isArray(activeRun.missingDeps) && activeRun.missingDeps.length > 0
              ? activeRun.missingDeps.map((dep) => h('button', {
                key: `recover-${dep.taskId}`,
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-recover-missing': dep.taskId,
                style: { flexShrink: 0, borderColor: 'rgba(217,119,6,.5)', color: 'var(--dsw-alias-state-warning-primary, #b45309)' },
                title: `下游节点（${(dep.waiters || []).join('、')}）正在等待已删除的任务「${dep.taskId}」；点击直接从原规划/手册补回草稿并自动重连（零额外 Token）`,
                onClick: () => {
                  store?.runAction({ action: 'recover-missing', runId: activeRun.id, taskId: dep.taskId })
                    .then((res) => {
                      const draftId = res?.result?.plannedNodeIds?.[0]
                      showToast(`已补回缺失节点「${dep.taskId}」草稿并重连下游依赖`)
                      if (draftId) {
                        const snapNode = (res?.snapshot?.nodes || []).find((n) => n.id === draftId)
                        if (snapNode) focusNode(snapNode)
                      }
                    })
                    .catch((e) => showToast(String(e?.message ?? e)))
                },
              }, `⚠ 补回缺失 (${dep.taskId})`))
              : null,
            h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: 0.78 }, title: activeRun.goal }, activeRun.goal),
            pendingPlan || plannedNodes.length > 0 ? h('div', { style: { display: 'inline-flex', gap: '4px', alignItems: 'center', flexShrink: 0 } },
              plannedNodes.length > 0 ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, `${pendingPlan?.mode === 'append' ? '增补草稿' : '草稿'} ${plannedNodes.length}`) : null,
              pendingPlan ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': 'primary',
                onClick: () => {
                  store?.runAction({ action: 'approve-plan', proposalId: pendingPlan.id })
                    .then((res) => showToast(`已批准${pendingPlan.mode === 'append' ? '增补并' : '并'}启动 ${res?.result?.workerNodeIds?.length ?? 0} 个执行节点`))
                    .catch((e) => showToast(String(e?.message ?? e)))
                },
              }, pendingPlan.mode === 'append' ? '批准增补' : '全部批准启动') : null,
              pendingPlan ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                onClick: () => setShowPlanModal(true),
              }, '总览/编辑') : null,
            ) : null,
            !['completed', 'stopped'].includes(activeRun.status) ? h('div', { style: { display: 'inline-flex', gap: '4px', flexShrink: 0 } },
              activeRunStats?.hasDownstream ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': activeRunStats.expectedCount > 0 && activeRunStats.completedCount >= activeRunStats.expectedCount ? 'primary' : undefined,
                disabled: forcingFeedback,
                title: '自动补齐橙色回流线，并将全部下游节点的最新结果汇总唤醒主决策审查',
                onClick: () => {
                  if (forcingFeedback) return
                  setForcingFeedback(true)
                  store?.runAction({ action: 'force-feedback', runId: activeRun.id })
                    .then(() => showToast('已汇总下游执行结果并唤醒主决策节点审查'))
                    .catch((e) => showToast(String(e?.message ?? e)))
                    .finally(() => setTimeout(() => setForcingFeedback(false), 1800))
                },
              }, forcingFeedback ? '触发中…' : '⚡ 汇总') : null,
              activeRun.status === 'paused'
                ? h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  onClick: () => store?.runAction({ action: 'resume', runId: activeRun.id })
                    .then((res) => {
                      const woke = (res?.result?.resumedTriggered || []).some((t) => t?.status === 'woke')
                      showToast(woke ? '已加 1 轮并自动唤醒下一环节继续' : '已恢复闭环编排并增加 1 轮上限')
                    })
                    .catch((e) => showToast(String(e?.message ?? e))),
                }, '继续(+1轮)')
                : h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'pause', runId: activeRun.id }).catch((e) => showToast(String(e?.message ?? e))) }, '暂停'),
              h('select', {
                className: 'dshwg-select',
                style: { width: 'auto', minWidth: '68px', height: '22px', fontSize: '11px', padding: '0 18px 0 6px' },
                title: '快捷修改当前闭环的最大轮次上限（含不限轮次 ∞）；暂停态下修改后自动恢复',
                value: String(activeRun.maxRounds ?? 3),
                onChange: (e) => {
                  const raw = e.target.value
                  if (raw === '__note__') {
                    setReviewModalTab('review')
                    return
                  }
                  const nextMax = Number(raw)
                  if (!Number.isFinite(nextMax)) return
                  const act = activeRun.status === 'paused' ? 'resume' : 'set-max-rounds'
                  store?.runAction({ action: act, runId: activeRun.id, maxRounds: nextMax })
                    .then(() => showToast(nextMax === 0
                      ? (act === 'resume' ? '已切换为不限轮次 (∞) 并恢复继续' : '已将最大轮次上限调整为不限 (∞)')
                      : (act === 'resume' ? `已调整上限至 ${nextMax} 轮并恢复继续` : `已将最大轮次上限调整为 ${nextMax} 轮`)))
                    .catch((err) => showToast(String(err?.message ?? err)))
                },
              },
              h('option', { value: '3' }, '上限 3轮'),
              h('option', { value: '5' }, '上限 5轮'),
              h('option', { value: '8' }, '上限 8轮'),
              h('option', { value: '10' }, '上限 10轮'),
              h('option', { value: '0' }, '不限 (∞)'),
              ![0, 3, 5, 8, 10].includes(Number(activeRun.maxRounds)) ? h('option', { value: String(activeRun.maxRounds) }, `上限 ${activeRun.maxRounds}轮`) : null,
              activeRun.status === 'paused' ? h('option', { value: '__note__' }, '带指令继续…') : null,
              ),
              h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: () => store?.runAction({ action: 'stop', runId: activeRun.id }).catch((e) => showToast(String(e?.message ?? e))) }, '急停'),
            ) : h('button', {
              type: 'button',
              className: 'dshwg-btn dshwg-icon-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              style: { flexShrink: 0, width: '22px', height: '22px' },
              title: '收起此条历史状态提示（不影响闭环记录）',
              onClick: () => setDismissedRunId(activeRun.id),
            }, '×'),
          ) : null,
          activeRun && activeRun.status === 'completed' && dismissedCompleteRunId !== activeRun.id ? h('div', { className: 'dshwg-complete-banner' },
            h('span', { className: 'dshwg-complete-icon', 'aria-hidden': 'true' }, '✓'),
            h('div', { className: 'dshwg-complete-body' },
              h('div', { className: 'dshwg-complete-title' },
                `闭环任务已完成（共 ${activeRun.round || 1} 轮）`,
              ),
              h('div', { className: 'dshwg-complete-summary', title: activeRun.finalSummary || activeRun.goal || '' },
                activeRun.finalSummary || `目标「${activeRun.goal || '当前任务'}」已通过审查并正式结案。`,
              ),
            ),
            activeRun.leadNodeId && nodesById.get(activeRun.leadNodeId) ? h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'primary',
              onClick: () => {
                const lead = nodesById.get(activeRun.leadNodeId)
                if (lead) {
                  focusNode(lead, { select: true })
                  setInspectorTab('chat')
                }
              },
            }, '查看主决策结论') : null,
            h('button', {
              type: 'button',
              className: 'dshwg-btn dshwg-icon-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              title: '收起完成提示',
              onClick: () => setDismissedCompleteRunId(activeRun.id),
            }, '×'),
          ) : null,
          // Infinite Canvas Viewport
          h('div', {
            ref: viewportElRef,
            className: 'dshwg-viewport',
            'data-panning': panning ? 'true' : 'false',
            onPointerDown: onViewportPointerDown,
            onPointerUp: onViewportPointerUp,
            onPointerCancel: onViewportPointerUp,
          },
          h('div', {
            className: 'dshwg-stage',
            style: { transform: `translate3d(${viewport.tx}px, ${viewport.ty}px, 0) scale(${viewport.scale})` },
          },
          // Group frames (drag frame or title pill to move the group and all nested child groups together)
          groupBoxes.map((grp) => h('div', {
            key: grp.id,
            className: 'dshwg-group',
            'data-group-id': grp.id,
            'data-depth': String(Math.min(2, grp.depth || 0)),
            'data-dragging': draggingGroupId === grp.id ? 'true' : 'false',
            title: '按住拖动可整体移动此闭环组框（含嵌套子组框）内的全部节点',
            style: { left: `${grp.x}px`, top: `${grp.y}px`, width: `${grp.w}px`, height: `${grp.h}px` },
            onPointerDown: (e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              // Recursively collect this group + all descendant nested child groups.
              const includedGroupIds = new Set([grp.id])
              let added = true
              while (added) {
                added = false
                for (const g of allGroups) {
                  if (g.parentGroupId && includedGroupIds.has(g.parentGroupId) && !includedGroupIds.has(g.id)) {
                    includedGroupIds.add(g.id)
                    added = true
                  }
                }
              }
              const members = visibleNodes.filter((n) => includedGroupIds.has(n.groupId))
              if (members.length === 0) return
              const origins = members.map((m) => {
                const p = getNodePos(m)
                return { nodeId: m.id, x: p.x, y: p.y }
              })
              groupDragRef.current = {
                groupId: grp.id,
                startX: e.clientX,
                startY: e.clientY,
                origins,
                lastItems: origins,
                moved: false,
              }
              setDraggingGroupId(grp.id)
              setInlinePicker(null)
            },
          }, h('span', { className: 'dshwg-group-label' }, grp.title))),

          // SVG Edge paths with directional arrowheads + animated current flow (1x1 overflow:visible keeps GPU light)
          h('svg', { className: 'dshwg-edges-svg', width: 1, height: 1, style: { overflow: 'visible' } },
            h('defs', null,
              [
                ['dshwg-arr-brief', '#64748b'],
                ['dshwg-arr-full', '#2563eb'],
                ['dshwg-arr-feedback', '#d97706'],
                ['dshwg-arr-stale', '#d97706'],
                ['dshwg-arr-drag', '#2563eb'],
              ].map(([id, color]) => h('marker', {
                key: id,
                id,
                viewBox: '0 0 10 10',
                refX: 8.5,
                refY: 5,
                markerWidth: 6.5,
                markerHeight: 6.5,
                orient: 'auto',
              }, h('path', { d: 'M 1 1.6 L 9 5 L 1 8.4 z', fill: color }))),
            ),
            visibleEdges.map((edge) => {
              const fromNode = nodesById.get(edge.from)
              const toNode = nodesById.get(edge.to)
              const geom = edgeGeometries.get(edge.id)
              if (!fromNode || !toNode || !geom) return null
              const isFull = edge.mode === 'full'
              const isFeedback = edge.kind === 'feedback'
              const isStale = edge.syncState === 'stale'
              const stroke = isFeedback ? '#d97706' : (isStale ? '#d97706' : (isFull ? '#2563eb' : '#64748b'))
              const flowStroke = isFeedback ? '#fbbf24' : (isStale ? '#f59e0b' : (isFull ? '#93c5fd' : '#60a5fa'))
              const markerId = isFeedback ? 'dshwg-arr-feedback' : (isStale ? 'dshwg-arr-stale' : (isFull ? 'dshwg-arr-full' : 'dshwg-arr-brief'))
              const focusNodeId = hoveredNodeId || selectedNodeId
              const focusEdgeId = hoveredEdgeId || selectedEdgeId
              const hasFocus = Boolean(focusNodeId || focusEdgeId)
              const isRelated = focusEdgeId
                ? edge.id === focusEdgeId
                : (focusNodeId ? (edge.from === focusNodeId || edge.to === focusNodeId) : false)
              const edgeOpacity = hasFocus ? (isRelated ? 1 : 0.16) : (isFeedback ? 0.96 : 0.78)
              const isFlowActive = fromNode.status === 'running'
                || fromNode.orchestrationState === 'running'
                || toNode.status === 'running'
                || toNode.orchestrationState === 'running'
              return h('g', { key: edge.id, className: 'dshwg-edge-group', style: { opacity: edgeOpacity } },
                h('path', {
                  d: geom.d,
                  fill: 'none',
                  stroke: 'transparent',
                  strokeWidth: 14,
                  style: { pointerEvents: 'stroke', cursor: 'pointer' },
                  onMouseEnter: () => setHoveredEdgeId(edge.id),
                  onMouseLeave: () => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev)),
                  onClick: (e) => {
                    e.stopPropagation()
                    setSelectedEdgeId(edge.id)
                    setSelectedNodeId(null)
                  },
                }),
                h('path', {
                  d: geom.d,
                  fill: 'none',
                  stroke,
                  strokeWidth: isRelated ? (isFeedback ? 2.8 : 2.8) : (isFeedback ? 2.2 : (isFull ? 2.4 : 1.7)),
                  strokeDasharray: isFeedback ? '6 4' : (isFull ? undefined : '6 5'),
                  markerEnd: `url(#${markerId})`,
                }),
                h('path', {
                  d: geom.d,
                  className: 'dshwg-edge-flow',
                  'data-kind': edge.kind || 'context',
                  'data-active': isFlowActive ? 'true' : 'false',
                  stroke: flowStroke,
                  strokeWidth: isFeedback ? 2.6 : (isFull ? 2.8 : 2.1),
                }),
              )
            }),
            dragLink ? h('path', {
              d: wsgDragLinkPath(dragLink.x1, dragLink.y1, dragLink.nx1 ?? 1, dragLink.ny1 ?? 0, dragLink.x2, dragLink.y2),
              fill: 'none',
              stroke: '#2563eb',
              strokeWidth: 2,
              strokeDasharray: '6 5',
              markerEnd: 'url(#dshwg-arr-drag)',
            }) : null,
          ),

          // Interactive Edge Midpoint Pills: show on-demand (hover/selected/feedback/stale/custom) for a clean canvas,
          // or show all when toggled in bottom-left HUD.
          visibleEdges.map((edge) => {
            const geom = edgeGeometries.get(edge.id)
            if (!geom) return null
            const isFeedback = edge.kind === 'feedback'
            const isFull = edge.mode === 'full'
            const focusNodeId = hoveredNodeId || selectedNodeId
            const isRelated = edge.id === hoveredEdgeId
              || edge.id === selectedEdgeId
              || Boolean(localEdgeMids[edge.id])
              || Boolean(focusNodeId && (edge.from === focusNodeId || edge.to === focusNodeId))
            const shouldShowPill = showAllEdgeLabels
              || isFeedback
              || edge.syncState === 'stale'
              || Boolean(edge.sourceTurns?.length)
              || Boolean(edge.curveOffset)
              || isRelated
            if (!shouldShowPill) return null
            return h('div', {
              key: `pill-${edge.id}`,
              className: 'dshwg-edge-pill',
              'data-mode': edge.mode,
              'data-kind': edge.kind || 'context',
              'data-state': edge.syncState,
              'data-dragging': localEdgeMids[edge.id] ? 'true' : 'false',
              style: { left: `${geom.mx}px`, top: `${geom.my}px` },
              onMouseEnter: () => setHoveredEdgeId(edge.id),
              onMouseLeave: () => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev)),
              title: isFeedback
                ? '按住拖动可自由调整回流标签与弧线（双击恢复默认）；轻点查看或修改回流设置'
                : '按住拖动可自由调整标签与曲线（双击恢复默认）；轻点切换 虚线（简介） / 实线（全文）',
              onPointerDown: (e) => {
                if (e.button !== 0 || e.target.closest('button')) return
                e.stopPropagation()
                edgeDragRef.current = {
                  edge,
                  startX: e.clientX,
                  startY: e.clientY,
                  origMx: geom.mx,
                  origMy: geom.my,
                  lastMx: geom.mx,
                  lastMy: geom.my,
                  naturalMx: geom.naturalMx,
                  naturalMy: geom.naturalMy,
                  moved: false,
                }
              },
              onDoubleClick: (e) => {
                if (e.target.closest('button')) return
                e.stopPropagation()
                if (edge.curveOffset) {
                  store?.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch: { curveOffset: null } })
                    .then(() => showToast('已恢复默认连线弧度'))
                    .catch((err) => showToast(String(err?.message ?? err)))
                }
              },
              onClick: (e) => {
                e.stopPropagation()
                if (suppressEdgeClickRef.current === edge.id) {
                  suppressEdgeClickRef.current = null
                  return
                }
                setSelectedEdgeId(edge.id)
                setSelectedNodeId(null)
                if (!isFeedback) handleToggleEdgeMode(edge)
              },
            },
            h('span', null, isFeedback
              ? `↺ 回流 ${edge.loopCount || 0}/${edge.maxLoops > 0 ? edge.maxLoops : '∞'}`
              : `${edge.trigger === 'auto_wake' ? '⚡ ' : ''}${isFull ? '━ 全文' : '┄ 简介'}`),
            edge.sourceTurns?.length ? h('span', { style: { opacity: 0.85 } }, `[T${edge.sourceTurns.join(',')}]`) : null,
            edge.syncState === 'stale' ? h('button', {
              type: 'button',
              className: 'dshwg-edge-pill-act',
              title: '源会话有更新，点击立即同步',
              onClick: (e) => { e.stopPropagation(); handleSyncEdge(edge, false) },
            }, '↻') : null,
            h('button', {
              type: 'button',
              className: 'dshwg-edge-pill-act',
              title: '断开连线',
              onClick: (e) => {
                e.stopPropagation()
                store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to }).catch((err) => showToast(String(err?.message ?? err)))
              },
            }, '×'),
            )
          }),

          // Session & Draft Node Cards
          visibleNodes.map((node) => {
            const pos = getNodePos(node)
            const isCurrent = Boolean(currentSessionId && node.sessionId === currentSessionId)
            const isSelected = selectedNodeId === node.id
            const isExternal = node.kind === 'external-session'
            const isPlanned = node.kind === 'planned-node'
            const sid = node.sessionId || ''
            const hostRow = !isPlanned && sid ? hostSessionsById[sid] : null
            const statusFact = !isPlanned && sid ? getLiveSessionFact(sid) : null
            const alertInfo = !isPlanned && sid ? sessionAlerts[sid] : null
            const isPendingApproval = !isPlanned && Boolean(statusFact?.pendingInteraction || hostRow?.pendingInteraction)
            const hasError = !isPlanned && Boolean(alertInfo || statusFact?.completionFailed || node.status === 'error')
            const rawWorking = !isPlanned && Boolean(statusFact?.running || hostRow?.running || node.status === 'running' || node.status === 'working' || node.status === 'streaming')
            const isSettling = rawWorking && node.orchestrationState === 'completed'
            const isWorking = rawWorking && !isSettling
            const isUnreadDone = !isPlanned && !rawWorking && !isPendingApproval && !hasError && Boolean(statusFact?.completionUnread)
            const reworkDraft = !isPlanned ? (pendingReworkByTargetId.get(node.id) || null) : null
            const dotStatus = isPlanned
              ? 'pending'
              : (isPendingApproval ? 'approval' : (hasError ? 'error' : (isWorking ? 'running' : (isSettling ? 'idle' : (isUnreadDone ? 'unread' : (node.status || 'idle'))))))
            const isActiveLead = Boolean(activeRun && !['completed', 'stopped'].includes(activeRun.status) && activeRun.leadNodeId === node.id)
            const turnsOpen = Boolean(expandedTurns[node.id])
            const turns = node.sessionId ? (turnsCache[node.sessionId] || []) : []
            const loading = node.sessionId ? Boolean(turnsLoading[node.sessionId]) : false
            const showAll = Boolean(expandedMiddle[node.id])
            const collapsedMid = turns.length > 6 && !showAll
            const displayTurns = collapsedMid ? [...turns.slice(0, 2), { __fold: turns.length - 4 }, ...turns.slice(-2)] : turns

            return h('div', {
              key: node.id,
              ref: (el) => {
                if (el) nodeElsRef.current.set(node.id, el)
                else nodeElsRef.current.delete(node.id)
              },
              className: 'dshwg-node',
              'data-node-id': node.id,
              'data-selected': isSelected ? 'true' : 'false',
              'data-current': isCurrent ? 'true' : 'false',
              'data-external': isExternal ? 'true' : 'false',
              'data-planned': isPlanned ? 'true' : 'false',
              'data-rework-pending': reworkDraft ? 'true' : 'false',
              'data-working': isWorking ? 'true' : 'false',
              'data-approval': isPendingApproval ? 'true' : 'false',
              'data-error': hasError ? 'true' : 'false',
              'data-flash': flashNodeId === node.id ? 'true' : 'false',
              onMouseEnter: () => setHoveredNodeId(node.id),
              onMouseLeave: () => setHoveredNodeId((prev) => (prev === node.id ? null : prev)),
              'data-popover-open': inlinePicker?.nodeId === node.id ? 'true' : 'false',
              style: { left: 0, top: 0, transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` },
              onPointerDown: (e) => startNodeDrag(e, node),
            },
            WSG_PORT_SIDES.map((side) => {
              const portBusy = addingFromId === `${node.id}:${side}`
              const dirName = side === 'top' ? '上方' : (side === 'bottom' ? '下方' : (side === 'left' ? '左侧' : '右侧'))
              return h('div', {
                key: `port-${side}`,
                className: 'dshwg-port',
                'data-side': side,
                'data-addable': isPlanned ? 'false' : 'true',
                'data-adding': portBusy ? 'true' : 'false',
                role: isPlanned ? undefined : 'button',
                'aria-label': isPlanned ? '通用连接端口' : `点击在${dirName}新建卡片，按住拖拽可连线`,
                title: isPlanned
                  ? '通用端口：按住拖拽可连线，也可接收其他卡片连入'
                  : `通用端口：轻点在${dirName}直接新建并连接卡片；按住拖拽可连到任意卡片`,
                onPointerDown: (e) => startPortLink(e, node, side),
              }, !isPlanned ? h('span', { className: 'dshwg-port-plus', 'aria-hidden': 'true' }, portBusy ? '…' : '+') : null)
            }),
            h('div', { className: 'dshwg-node-head' },
              h('span', { className: 'dshwg-dot', 'data-status': dotStatus }),
              h('span', { className: 'dshwg-node-title', title: resolveNodeTitle(node) }, resolveNodeTitle(node)),
              isPendingApproval
                ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'warn', title: '该会话正在等待你的权限审批或输入确认' }, '待审批')
                : (hasError
                  ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'error', title: alertInfo?.message || '本轮执行出现错误，点击卡片查看详情' }, '报错')
                  : (isWorking
                    ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 } },
                      h('span', { className: 'dshwg-working-badge' }, '工作中'),
                      h('button', {
                        type: 'button',
                        className: 'dshwg-node-stop',
                        disabled: stoppingNodeId === node.id,
                        title: '仅停止当前节点，不影响同轮其他并行节点',
                        'aria-label': '停止当前节点',
                        onPointerDown: (e) => e.stopPropagation(),
                        onClick: async (e) => {
                          e.stopPropagation()
                          if (!store || stoppingNodeId) return
                          setStoppingNodeId(node.id)
                          try {
                            await store.nodeAction({ action: 'stop', nodeId: node.id })
                            showToast(`已发送停止信号给「${resolveNodeTitle(node)}」`)
                          } catch (err) {
                            showToast(String(err?.message ?? err))
                          } finally {
                            setStoppingNodeId(null)
                          }
                        },
                      }, stoppingNodeId === node.id ? '…' : '■'))
                    : (isSettling
                      ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'muted', title: '本节点已提交交接并唤醒下游，当前仅在输出最后收尾文本' }, '收尾中')
                      : (isUnreadDone ? h('span', { className: 'dshwg-status-badge', 'data-tone': 'ok', title: '后台执行已完成，点击查看结果' }, '新完成') : null)))),
              h('button', {
                type: 'button',
                className: 'dshwg-node-remove',
                title: isPlanned
                  ? '跳过并移除此待审批草稿节点'
                  : (isExternal ? '从当前画布移除此跨项目节点（不影响原项目与原会话）' : '移除会话（空会话直接归档；已有记录会提示归档或保留）'),
                'aria-label': isPlanned ? '跳过并移除草稿' : (isExternal ? '从当前画布移除' : '删除或归档此会话'),
                onPointerDown: (e) => e.stopPropagation(),
                onClick: (e) => {
                  e.stopPropagation()
                  void handleRequestRemoveNode(node)
                },
              }, '×'),
            ),
            h('div', { className: 'dshwg-node-meta' },
              node.currentTaskId ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok', title: '任务手册编号' }, node.currentTaskId) : null,
              isPlanned ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, node.reuseNodeId ? '待审批返工' : '待审批') : null,
              isExternal ? h('span', { className: 'dshwg-pill', 'data-tone': 'ext' }, node.sourceWorkspaceTitle) : null,
              isCurrent ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, '当前会话') : null,
              h('button', {
                type: 'button',
                className: 'dshwg-pill dshwg-pill-btn',
                'data-tone': node.role === 'decision' ? 'run' : (node.role === 'reviewer' ? 'warn' : undefined),
                title: '点击直接切换角色',
                onPointerDown: (e) => e.stopPropagation(),
                onClick: (e) => {
                  e.stopPropagation()
                  setInlinePicker((cur) => (cur?.nodeId === node.id && cur.kind === 'role' ? null : { nodeId: node.id, kind: 'role' }))
                },
              },
                h('span', null, WSG_ROLE_LABELS[node.role || 'general'] || '通用'),
                h('span', { className: 'dshwg-pill-caret' }, '▾'),
              ),
              isActiveLead ? h('span', { className: 'dshwg-pill', 'data-tone': 'run', title: '当前闭环编排主控节点' }, `闭环主控 · 第 ${activeRun.round}/${activeRun.maxRounds === 0 ? '∞' : activeRun.maxRounds} 轮`) : null,
              reworkDraft ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn', title: '有新的返工指令等待你的审批（原地复用此会话）' }, `待审批返工 · 第 ${activeRun?.round || 1} 轮`) : null,
              node.orchestrationState === 'queued' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn', title: '已达到最大并发节点数，前序节点完成后将自动启动' }, '排队中') : null,
              node.orchestrationState === 'waiting_upstream' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, node.role === 'reviewer' ? '等待汇聚' : '待上游交付') : null,
              node.orchestrationState === 'pending_handoff' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '待交接') : null,
              node.orchestrationState === 'blocked' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, '阻塞') : null,
              h('button', {
                type: 'button',
                className: 'dshwg-pill dshwg-pill-btn',
                title: '点击直接切换智能体提供方与模型',
                onPointerDown: (e) => e.stopPropagation(),
                onClick: (e) => {
                  e.stopPropagation()
                  setInlinePicker((cur) => (cur?.nodeId === node.id && cur.kind === 'model' ? null : { nodeId: node.id, kind: 'model' }))
                },
              },
                h('span', null, resolveNodeModelLabel(node)),
                h('span', { className: 'dshwg-pill-caret' }, '▾'),
              ),
              h('button', {
                type: 'button',
                className: 'dshwg-pill dshwg-pill-btn',
                'data-permission-pill': node.id,
                'data-tone': node.permissionPreset === 'read-only' ? 'warn' : (node.permissionPreset === 'workspace-write' ? 'run' : undefined),
                title: `权限：${(WSG_PERM_FULL_OPTIONS.find(([v]) => v === (node.permissionPreset || '')) || ['', '跟随 DSH 默认'])[1]}（点击直接切换）`,
                onPointerDown: (e) => e.stopPropagation(),
                onClick: (e) => {
                  e.stopPropagation()
                  setInlinePicker((cur) => (cur?.nodeId === node.id && cur.kind === 'permission' ? null : { nodeId: node.id, kind: 'permission' }))
                },
              },
                h('span', null, WSG_PERM_PILL_LABELS[node.permissionPreset || ''] || '默认'),
                h('span', { className: 'dshwg-pill-caret' }, '▾'),
              ),
              node.isolation === 'worktree' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, 'WT') : null,
            ),
            inlinePicker?.nodeId === node.id ? h('div', {
              className: 'dshwg-node-popover',
              onPointerDown: (e) => e.stopPropagation(),
              onClick: (e) => e.stopPropagation(),
              onWheel: (e) => e.stopPropagation(),
            },
              h('div', { className: 'dshwg-node-popover-head' },
                h('span', null, inlinePicker.kind === 'role' ? '切换节点角色' : (inlinePicker.kind === 'permission' ? '切换节点权限' : '切换智能体与模型')),
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-variant': 'ghost',
                  onClick: () => setInlinePicker(null),
                }, '×'),
              ),
              inlinePicker.kind === 'role'
                ? h('div', { className: 'dshwg-role-grid' },
                  Object.entries(WSG_ROLE_LABELS).map(([roleKey, roleText]) => h('button', {
                    key: roleKey,
                    type: 'button',
                    className: 'dshwg-btn',
                    'data-size': 'xs',
                    'data-active': (node.role || 'general') === roleKey ? 'true' : 'false',
                    disabled: inlineBusyId === node.id,
                    onClick: () => { void handleInlineRoleSelect(node, roleKey) },
                  }, roleText)))
                : (inlinePicker.kind === 'permission'
                  ? h('div', { className: 'dshwg-role-grid' },
                    WSG_PERM_FULL_OPTIONS.map(([permKey, permText]) => h('button', {
                      key: permKey || 'default',
                      type: 'button',
                      className: 'dshwg-btn',
                      'data-size': 'xs',
                      'data-active': (node.permissionPreset || '') === permKey ? 'true' : 'false',
                      disabled: inlineBusyId === node.id,
                      onClick: () => { void handleInlinePermissionSelect(node, permKey) },
                    }, permText)))
                  : h(WsgAgentModelSelect, {
                    catalog: inlineAgentCatalog,
                    provider: node.provider || node.route?.providerId || 'dsh',
                    model: node.model || node.route?.model || '',
                    reasoningEffort: node.route?.reasoningEffort || '',
                    layout: 'labeled',
                    disabled: inlineBusyId === node.id,
                    onChange: (next) => { void handleInlineModelSelect(node, next) },
                  })),
            ) : null,
            reworkDraft && (reworkDraft.prompt || reworkDraft.reviewCriteria)
              ? h('div', { className: 'dshwg-node-prompt-preview', title: reworkDraft.reviewCriteria || reworkDraft.prompt }, reworkDraft.reviewCriteria || reworkDraft.prompt)
              : (isPlanned && (node.prompt || node.reviewCriteria)
                ? h('div', { className: 'dshwg-node-prompt-preview', title: node.reviewCriteria || node.prompt }, node.reviewCriteria || node.prompt)
                : null),
            reworkDraft
              ? h('div', { className: 'dshwg-node-actions' },
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-variant': 'primary',
                  onClick: (e) => {
                    e.stopPropagation()
                    store?.runAction({ action: 'approve-node', nodeId: reworkDraft.id })
                      .then(() => showToast(`已批准「${resolveNodeTitle(node)}」原地返工`))
                      .catch((err) => showToast(String(err?.message ?? err)))
                  },
                }, reworkDraft.role === 'reviewer' ? '批准挂接审查' : '批准返工'),
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  onClick: (e) => {
                    e.stopPropagation()
                    setSelectedEdgeId(null)
                    setInspectorTab('config')
                    setSelectedNodeId(reworkDraft.id)
                  },
                }, '编辑指令'),
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-variant': 'ghost',
                  onClick: (e) => {
                    e.stopPropagation()
                    store?.runAction({ action: 'reject-node', nodeId: reworkDraft.id })
                      .then(() => showToast(`已跳过「${resolveNodeTitle(node)}」本轮返工`))
                      .catch((err) => showToast(String(err?.message ?? err)))
                  },
                }, '跳过'),
              )
              : null,
            isPlanned
              ? h('div', { className: 'dshwg-node-actions' },
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  'data-variant': 'primary',
                  onClick: (e) => {
                    e.stopPropagation()
                    store?.runAction({ action: 'approve-node', nodeId: node.id })
                      .then((res) => {
                        const realId = res?.result?.nodeId
                        if (realId && selectedNodeId === node.id) setSelectedNodeId(realId)
                        showToast(`已批准「${node.title}」并升级为真实会话`)
                      })
                      .catch((err) => showToast(String(err?.message ?? err)))
                  },
                }, node.role === 'reviewer' ? '批准挂接' : '批准并执行'),
                h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  onClick: (e) => {
                    e.stopPropagation()
                    setSelectedEdgeId(null)
                    setInspectorTab('config')
                    setSelectedNodeId(node.id)
                  },
                }, '编辑配置'),
                node.playbookPath ? h('button', {
                  type: 'button',
                  className: 'dshwg-btn',
                  'data-size': 'xs',
                  title: '查看并编辑该节点的 Markdown 执行手册',
                  onClick: (e) => {
                    e.stopPropagation()
                    setSelectedEdgeId(null)
                    setInspectorTab('playbook')
                    setSelectedNodeId(node.id)
                  },
                }, '📄 手册') : null,
              )
              : h('div', { className: 'dshwg-node-actions' },
              node.playbookPath ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                title: '查看并编辑该节点的 Markdown 执行手册',
                onClick: (e) => {
                  e.stopPropagation()
                  setSelectedEdgeId(null)
                  setInspectorTab('playbook')
                  setSelectedNodeId(node.id)
                },
              }, '📄 手册') : null,
              node.sessionId ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                onClick: (e) => { e.stopPropagation(); openSession?.(node.sessionId) },
              }, '打开对话') : null,
              node.sessionId ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-active': turnsOpen ? 'true' : 'false',
                onClick: (e) => { e.stopPropagation(); handleToggleTurns(node) },
              }, turnsOpen ? '收起轮次' : '展开轮次') : null,
              node.sessionId && !isExternal ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                title: '原地重建此节点：保留位置、全部连线与手册，替换为全新干净会话',
                onClick: (e) => {
                  e.stopPropagation()
                  setRebuildTarget({ node, title: resolveNodeTitle(node) })
                },
              }, '↻ 重建') : null,
              (node.orchestrationState === 'pending_handoff' || (node.orchestrationState === 'running' && node.status !== 'running' && ['implementer', 'researcher', 'tester', 'reviewer'].includes(node.role))) ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': 'primary',
                title: '确认本节点已完成，放行推送给下游节点/审查节点',
                onClick: (e) => {
                  e.stopPropagation()
                  store?.runAction({ action: 'handoff', nodeId: node.id, status: 'done', forceWake: true })
                    .then(() => showToast('已放行交接并触发下游'))
                    .catch((err) => showToast(String(err?.message ?? err)))
                },
              }, '放行交接') : null,
              node.role === 'reviewer' && node.orchestrationState === 'waiting_upstream' ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                title: '跳过剩余上游等待，立即唤醒审查节点开始汇总审查',
                onClick: (e) => {
                  e.stopPropagation()
                  const upstreamEdge = allEdges.find((ed) => ed.to === node.id && ed.kind !== 'feedback')
                  if (!upstreamEdge) { showToast('未找到上游执行节点连线'); return }
                  const upNode = nodesById.get(upstreamEdge.from)
                  store?.runAction({
                    action: 'handoff',
                    nodeId: upstreamEdge.from,
                    status: 'done',
                    summary: upNode?.lastHandoff?.summary || '（用户手动触发立即开始审查）',
                    forceWake: true,
                  })
                    .then(() => showToast('已立即唤醒审查节点'))
                    .catch((err) => showToast(String(err?.message ?? err)))
                },
              }, '立即审查') : null,
              node.role === 'decision' && (!activeRun || ['completed', 'stopped'].includes(activeRun.status)) ? h('button', {
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-variant': 'primary',
                title: '以此节点为主决策节点开启闭环编排',
                onClick: (e) => {
                  e.stopPropagation()
                  store?.runAction({ action: 'start', leadNodeId: node.id, goal: resolveNodeTitle(node) })
                    .then(() => showToast('已开启闭环编排，主决策节点可调用 ws_propose_plan 拆解任务'))
                    .catch((err) => showToast(String(err?.message ?? err)))
                },
              }, '启动闭环') : null,
            ),
            turnsOpen ? h('div', {
              className: 'dshwg-turns-rail',
              onPointerDown: (e) => e.stopPropagation(),
              onWheel: (e) => e.stopPropagation(),
            },
              loading
                ? h('div', { style: { fontSize: '11px', opacity: 0.7 } }, '正在加载轮次…')
                : displayTurns.length === 0
                  ? h('div', { style: { fontSize: '11px', opacity: 0.7 } }, '暂无历史轮次')
                  : displayTurns.map((turnItem, idx) => {
                    if (turnItem.__fold) {
                      return h('button', {
                        key: `fold-${idx}`,
                        type: 'button',
                        className: 'dshwg-btn',
                        'data-size': 'xs',
                        onClick: () => setExpandedMiddle((prev) => ({ ...prev, [node.id]: true })),
                      }, `展开中间 ${turnItem.__fold} 轮`)
                    }
                    const pickKey = `${node.sessionId}:${turnItem.turn}`
                    const isPicked = Boolean(pickedTurns[pickKey])
                    return h('div', { key: turnItem.turn, className: 'dshwg-turn-chip', 'data-picked': isPicked ? 'true' : 'false' },
                      h('input', {
                        type: 'checkbox',
                        checked: isPicked,
                        title: '勾选用于跨轮次组合新建会话',
                        onChange: () => togglePickTurn(node, turnItem),
                      }),
                      h('div', { style: { minWidth: 0, flex: 1 } },
                        h('div', { style: { fontWeight: 600 } }, `T${turnItem.turn}: ${turnItem.promptPreview || '(空)'}`),
                        turnItem.responsePreview ? h('div', { style: { opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, turnItem.responsePreview) : null,
                      ),
                      h('button', {
                        type: 'button',
                        className: 'dshwg-btn',
                        'data-size': 'xs',
                        title: '从此轮精确分叉出新会话',
                        onClick: () => handleForkTurn(node, turnItem),
                      }, '分叉'),
                    )
                  }),
            ) : null,
            )
          }),
          ),

          visibleNodes.length === 0 ? h('div', { className: 'dshwg-empty', style: { position: 'relative', zIndex: 2, marginTop: '48px' } },
            (storeState.status === 'loading' || storeState.status === 'idle') ? '正在加载当前项目画布…' : '当前项目暂无可显示的会话节点，点击上方「+ 新建/委派会话」或「+ 跨项目会话」开始编排。',
          ) : null,

          // Floating L2 Multi-turn Composer Bar
          pickedList.length > 0 ? h('div', { className: 'dshwg-composer-bar', onPointerDown: (e) => e.stopPropagation() },
            h('span', { className: 'dshwg-pill', 'data-tone': 'run' }, `已选 ${pickedList.length} 轮`),
            h('input', {
              className: 'dshwg-input',
              style: { width: '240px', height: '28px' },
              placeholder: '输入基于这些轮次的新问题…',
              value: composePrompt,
              onChange: (e) => setComposePrompt(e.target.value),
            }),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-variant': 'primary',
              disabled: composing,
              onClick: handleComposeSubmit,
            }, composing ? '生成中…' : '组合新建会话'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              onClick: () => setPickedTurns({}),
            }, '清空'),
          ) : null,

          // Bottom-left floating legend & viewport controls
          h('div', { className: 'dshwg-hud', onPointerDown: (e) => e.stopPropagation() },
            h('span', { className: 'dshwg-hud-swatch', style: { color: '#64748b' }, title: '虚线表示只传摘要简介，点击胶囊可切全文' },
              h('span', { className: 'dshwg-hud-line', 'data-dash': 'true' }), '简介'),
            h('span', { className: 'dshwg-hud-swatch', style: { color: '#2563eb' }, title: '实线表示传递完整全文，支持深度审查' },
              h('span', { className: 'dshwg-hud-line' }), '全文'),
            h('span', { className: 'dshwg-hud-swatch', style: { color: '#d97706' }, title: '橙色弧线表示闭环回流主决策，电流指示流向' },
              h('span', { className: 'dshwg-hud-line', 'data-dash': 'true' }), '闭环回流'),
            h('span', { className: 'dshwg-hud-sep' }),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': showAllEdgeLabels ? undefined : 'ghost',
              title: showAllEdgeLabels ? '当前显示全部连线标签，点击切回「按需显示」（悬浮/选中节点或连线时显示）' : '当前为清爽模式（仅显示回流与悬浮/选中关联标签），点击显示全部标签',
              onClick: () => setShowAllEdgeLabels((v) => !v),
            }, showAllEdgeLabels ? '标签: 全部' : '标签: 按需'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              title: '自动缩放并居中展示画布上的全部卡片',
              onClick: fitCanvasToNodes,
            }, '适应画布'),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              'data-variant': 'ghost',
              title: '点击恢复 100% 默认缩放与位置',
              onClick: () => setViewport({ tx: 24, ty: 24, scale: 1 }),
            }, `${Math.round(viewport.scale * 100)}%`),
          ),
          ),
          ),

          // Draggable split resizer + Right-side Inspector
          (selectedNode || selectedEdge)
            ? h(React.Fragment, null,
              selectedNode ? h('div', {
                className: 'dshwg-resizer',
                'data-dragging': resizing ? 'true' : 'false',
                title: '左右拖动调整会话面板宽度（双击恢复默认）',
                onPointerDown: startResizerDrag,
                onDoubleClick: () => {
                  setInspectorWidth(480)
                  try { window?.localStorage?.removeItem('dsh.demiurge.wsg.inspectorWidth') } catch { /* ignore */ }
                },
              }) : null,
              h(WsgInspector, {
                node: selectedNode,
                edge: selectedEdge,
                store,
                initialTab: inspectorTab,
                nodesById,
                resolveTitle: resolveNodeTitle,
                previewText,
                getSessionsSvc,
                sessionsSvc,
                modelDirectories,
                refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
                SessionProvider,
                renderSlot,
                childSlotName,
                useProjection,
                t,
                onClose: () => { setSelectedNodeId(null); setSelectedEdgeId(null); setPreviewText('') },
                onOpenSession: (sid) => openSession?.(sid),
                onOpenNativeAside: (sid) => openNativeAside?.(sid),
                pinned: inspectorPinned,
                onTogglePin: () => setInspectorPinned((v) => !v),
                panelWidth: selectedNode ? inspectorWidth : null,
                onSendPrompt: async (sid, text) => {
                  await store?.sendToSession({ sessionId: sid, text })
                  showToast('消息已发送到目标会话')
                },
                onUpdateNodeMeta: (node, patch) => {
                  if (patch?.role !== undefined || patch?.permissionPreset !== undefined) {
                    store?.optimisticUpdate?.((snap) => ({
                      ...snap,
                      nodes: snap.nodes.map((n) => n.id === node.id ? {
                        ...n,
                        ...(patch.role !== undefined ? { role: patch.role } : {}),
                        ...(patch.permissionPreset !== undefined ? { permissionPreset: patch.permissionPreset || null } : {}),
                      } : n),
                    }))
                  }
                  return store?.nodeAction({ action: 'update-meta', nodeId: node.id, patch })
                    .then(() => {
                      if (patch?.permissionPreset !== undefined) {
                        const lbl = patch.permissionPreset === 'read-only' ? '只读' : (patch.permissionPreset === 'workspace-write' ? '工作区可写' : (patch.permissionPreset === 'danger-full-access' ? '完全权限' : '跟随 DSH 默认'))
                        showToast(`权限已切换为：${lbl}`)
                      }
                    })
                    .catch((e) => showToast(String(e?.message ?? e)))
                },
                onHideNode: (node) => {
                  store?.nodeAction({ action: 'hide', nodeId: node.id }).catch((e) => showToast(String(e?.message ?? e)))
                  setSelectedNodeId(null)
                },
                onUpdatePlannedNode: async (node, patch) => {
                  await store?.runAction({ action: 'update-planned-node', nodeId: node.id, patch })
                  showToast(`已保存草稿「${patch.title || node.title}」配置`)
                },
                onApprovePlannedNode: async (node) => {
                  const res = await store?.runAction({ action: 'approve-node', nodeId: node.id })
                  const realId = res?.result?.nodeId
                  if (realId) setSelectedNodeId(realId)
                  showToast(`已批准「${node.title}」并启动真实会话`)
                },
                onRejectPlannedNode: async (node) => {
                  await store?.runAction({ action: 'reject-node', nodeId: node.id })
                  setSelectedNodeId(null)
                  showToast(`已跳过草稿「${node.title}」`)
                },
                onToggleEdgeMode: handleToggleEdgeMode,
                onUpdateEdge: (edge, patch) => store?.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch }).catch((e) => showToast(String(e?.message ?? e))),
                onSyncEdge: handleSyncEdge,
                onPreviewEdge: handlePreviewEdge,
                onDisconnectEdge: (edge) => {
                  store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to }).catch((e) => showToast(String(e?.message ?? e)))
                  setSelectedEdgeId(null)
                },
              }),
            )
            : null,
        ),

        showCrossModal ? h(WsgCrossProjectModal, {
          projects,
          currentWorkspaceId: activeWorkspaceId,
          onClose: () => setShowCrossModal(false),
          onAdd: async (proj, sess) => {
            try {
              const realTitle = hostSessionsById[sess.sessionId]?.title || sess.title
              await store?.nodeAction({
                action: 'add-external',
                sourceWorkspaceId: proj.workspaceId,
                sourceWorkspaceTitle: proj.title,
                sessionId: sess.sessionId,
                title: realTitle,
              })
              showToast(`已引入跨项目会话「${realTitle}」`)
              setShowCrossModal(false)
            } catch (err) {
              showToast(String(err?.message ?? err))
            }
          },
        }) : null,

        showCreateModal ? h(WsgCreateSessionModal, {
          projects,
          currentWorkspaceId: activeWorkspaceId,
          nodes: allNodes,
          defaultUpstreamId: createPreset?.upstreamId ?? '',
          defaultRole: createPreset?.role || 'general',
          defaultPos: createPreset?.pos || null,
          routingPolicy: snapshot?.routingPolicy || null,
          modelDirectories,
          refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
          onClose: () => { setShowCreateModal(false); setCreatePreset(null) },
          onCreate: async (payload) => {
            const res = await store?.createSession(payload)
            const createdList = res?.result?.sessions ?? []
            const first = createdList[0] ?? null
            const count = createdList.length || 1
            if (first) {
              const snapNodes = res?.snapshot?.nodes ?? []
              const snapNode = snapNodes.find((n) => n.id === first.nodeId || (first.sessionId && n.sessionId === first.sessionId))
              if (filterMode !== 'all') setFilterMode('all')
              // Jump viewport smoothly to the newly created card (next frame so DOM layout is settled).
              const target = snapNode || { id: first.nodeId, sessionId: first.sessionId, x: first.x, y: first.y }
              if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => focusNode(target))
              } else {
                focusNode(target)
              }
            }
            showToast(
              res?.result?.run
                ? '已创建真实会话并启用闭环编排'
                : (count > 1 ? `已并发创建 ${count} 个真实对比会话` : '已创建并挂载真实会话'),
            )
          },
        }) : null,
        showPlanModal && pendingPlan ? h(WsgPlanApprovalModal, {
          proposal: pendingPlan,
          run: activeRun,
          modelDirectories,
          refSessionId: currentSessionId || allNodes[0]?.sessionId || '',
          onClose: () => setShowPlanModal(false),
          onApprove: async (payload) => {
            const res = await store?.runAction({ action: 'approve-plan', ...payload })
            const count = res?.result?.workerNodeIds?.length ?? 0
            showToast(`已按规划启动 ${count} 个执行节点`)
          },
          onReject: async (reason) => {
            await store?.runAction({ action: 'reject-plan', reason })
            showToast('已拒绝本次规划')
          },
        }) : null,
        showRoutingModal ? h(WsgRoutingPolicyModal, {
          policy: snapshot?.routingPolicy || null,
          playbookConfig: snapshot?.playbookConfig || null,
          playbookTarget: snapshot?.playbookTarget || null,
          projectMemoryStatus: snapshot?.projectMemoryStatus || null,
          store,
          modelDirectories,
          refSessionId: currentSessionId || allNodes.find((n) => n.sessionId)?.sessionId || '',
          onClose: () => setShowRoutingModal(false),
          onSave: async (policy) => {
            await store?.runAction({ action: 'routing-policy', policy })
            showToast('已保存角色默认路由分层策略')
          },
        }) : null,
        showGuideModal ? h(WsgQuickGuideModal, { onClose: () => setShowGuideModal(false) }) : null,
        showLogsModal ? h(WsgLogsModal, { workspaceId: activeWsId || '', onClose: () => setShowLogsModal(false) }) : null,
        showContextScopeModal ? h(WsgContextScopeModal, {
          workspaceId: activeWsId || '',
          projectPath: snapshot?.workspacePath || '',
          projectTitle: snapshot?.title || '',
          onClose: () => setShowContextScopeModal(false),
        }) : null,
        rebuildTarget ? h(WsgRebuildNodeModal, {
          node: rebuildTarget.node,
          title: rebuildTarget.title,
          agentCatalog: inlineAgentCatalog,
          busy: rebuildBusy,
          onClose: () => { if (!rebuildBusy) setRebuildTarget(null) },
          onConfirm: async (payload) => {
            setRebuildBusy(true)
            try {
              const res = await store?.nodeAction({ action: 'rebuild', ...payload })
              const newId = res?.result?.newNodeId
              if (selectedNodeId === rebuildTarget.node.id && newId) setSelectedNodeId(newId)
              setRebuildTarget(null)
              showToast(`已原地重建节点「${rebuildTarget.title}」并保留全部上下游连线`)
            } finally {
              setRebuildBusy(false)
            }
          },
        }) : null,
        showTemplatesModal ? h(WsgTemplatesModal, {
          store,
          activeRun,
          nodeCount: visibleNodes.filter((n) => n.kind !== 'planned-node').length,
          onApplied: (tpl, result) => {
            showToast(`已应用模板「${tpl.name}」（创建 ${result?.createdNodeIds?.length || 0} 个节点）`)
            pendingFitAfterLayoutRef.current = true
          },
          onClose: () => setShowTemplatesModal(false),
        }) : null,
        reviewModalTab ? h(WsgReviewAndTelemetryModal, {
          initialTab: reviewModalTab,
          store,
          activeRun,
          onJumpToNode: (nid) => {
            const target = nodesById.get(nid)
            if (target) {
              focusNode(target, { select: true })
              setInspectorTab('chat')
            }
          },
          onIgnoreAndFinish: async ({ runId, summary }) => {
            await store?.runAction({ action: 'finish', runId, summary })
            showToast('✓ 已结案完成当前闭环任务')
          },
          onResumeWithOptions: async ({ runId, maxRounds, extraNote }) => {
            const res = await store?.runAction({ action: 'resume', runId, maxRounds, extraNote })
            const woke = (res?.result?.resumedTriggered || []).some((t) => t?.status === 'woke')
            showToast(woke ? '已恢复闭环并唤醒主决策继续' : '已恢复闭环编排')
          },
          onClose: () => setReviewModalTab(null),
        }) : null,
        removeTarget ? h(WsgRemoveNodeModal, {
          node: removeTarget.node,
          title: removeTarget.title,
          supportsNativeArchive: removeTarget.supportsNativeArchive,
          supportsNativeDelete: removeTarget.supportsNativeDelete,
          busy: removeBusy,
          onClose: () => { if (!removeBusy) setRemoveTarget(null) },
          onHideOnly: async () => {
            const nid = removeTarget.node.id
            const t = removeTarget.title
            setRemoveTarget(null)
            if (selectedNodeId === nid) setSelectedNodeId(null)
            await store?.nodeAction({ action: 'hide', nodeId: nid }).catch((e) => showToast(String(e?.message ?? e)))
            showToast(`已从画布隐藏「${t}」（左侧会话仍保留）`)
          },
          onArchive: async () => {
            const nid = removeTarget.node.id
            const t = removeTarget.title
            setRemoveBusy(true)
            try {
              if (selectedNodeId === nid) setSelectedNodeId(null)
              await store?.nodeAction({ action: 'archive-and-remove', nodeId: nid, stopActivity: true })
              setRemoveTarget(null)
              showToast(`已通过 DSH 原生能力归档「${t}」`)
            } catch (err) {
              showToast(String(err?.message ?? err))
            } finally {
              setRemoveBusy(false)
            }
          },
          onDelete: async () => {
            const nid = removeTarget.node.id
            const t = removeTarget.title
            setRemoveBusy(true)
            try {
              if (selectedNodeId === nid) setSelectedNodeId(null)
              await store?.nodeAction({ action: 'delete-and-remove', nodeId: nid })
              setRemoveTarget(null)
              showToast(`已彻底删除会话「${t}」`)
            } catch (err) {
              showToast(String(err?.message ?? err))
            } finally {
              setRemoveBusy(false)
            }
          },
        }) : null,
      )
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'modelDirectories'],
      apply(ctx) {
        const form = ctx.configForms.get('demiurge')
        ctx.effect(() => ctx.locale.register(NS, { en, zh }))
        const tBound = () => ctx.locale.bind(NS)

        const safeInject = (name, register) => {
          try {
            return ctx.slots.inject(name, register)
          } catch (error) {
            reportClientError(name, error)
          }
        }

        // Resolve optional right-sidebar & workspace navigation services without
        // hard-requiring them so older builds and headless unit tests still load.
        let sidebarRightSvc = null
        let uiWorkspaceSvc = null
        let layoutSvc = null
        let contextMenusSvc = null
        let sessionsSvc = null
        const sessionAlertMap = new Map()
        const sessionAlertListeners = new Set()
        const notifySessionAlerts = () => {
          const snap = Object.fromEntries(sessionAlertMap.entries())
          for (const fn of sessionAlertListeners) {
            try { fn(snap) } catch { /* ignore */ }
          }
        }
        const subscribeSessionAlerts = (fn) => {
          sessionAlertListeners.add(fn)
          return () => { sessionAlertListeners.delete(fn) }
        }
        const getSessionAlertsSnapshot = () => Object.fromEntries(sessionAlertMap.entries())
        const clearSessionAlert = (sid) => {
          if (!sid || !sessionAlertMap.has(sid)) return
          sessionAlertMap.delete(sid)
          notifySessionAlerts()
        }
        const WSG_PANEL_ID = 'demiurge-ws-canvas'
        if (typeof ctx.inject === 'function') {
          try {
            ctx.inject(['remote'], (scope) => {
              const remote = scope.remote
              if (typeof remote?.$on === 'function') {
                scope.effect(() => remote.$on('api-session/error', (sessionIdOrEvent, rawMessage) => {
                  const isObj = sessionIdOrEvent !== null && typeof sessionIdOrEvent === 'object'
                  const sid = String(isObj ? (sessionIdOrEvent.sessionId ?? sessionIdOrEvent.id ?? '') : (sessionIdOrEvent ?? '')).trim()
                  if (!sid) return
                  const errText = isObj
                    ? (sessionIdOrEvent.message ?? sessionIdOrEvent.error?.message ?? sessionIdOrEvent.error)
                    : rawMessage
                  const msg = String(errText ?? '会话执行出错').slice(0, 240)
                  sessionAlertMap.set(sid, { message: msg, at: Date.now() })
                  notifySessionAlerts()
                }), 'demiurge: api-session error alerts')
              }
            })
          } catch { /* optional remote service */ }
          try {
            ctx.inject(['sessions'], (scope) => {
              sessionsSvc = scope.sessions ?? null
              scope.effect(() => () => { sessionsSvc = null })
            })
          } catch { /* optional service */ }
          try {
            ctx.inject(['sidebarRight'], (scope) => {
              sidebarRightSvc = scope.sidebarRight ?? null
              scope.effect(() => () => { sidebarRightSvc = null })
            })
          } catch { /* optional service */ }
          try {
            ctx.inject(['uiWorkspace'], (scope) => {
              uiWorkspaceSvc = scope.uiWorkspace ?? null
              scope.effect(() => () => { uiWorkspaceSvc = null })
            })
          } catch { /* optional service */ }
          try {
            ctx.inject(['layout'], (scope) => {
              layoutSvc = scope.layout ?? null
              scope.effect(() => () => { layoutSvc = null })
            })
          } catch { /* optional service */ }
          try {
            ctx.inject(['contextMenus'], (scope) => {
              contextMenusSvc = scope.contextMenus ?? null
              if (typeof contextMenusSvc?.register === 'function') {
                scope.effect(() => contextMenusSvc.register({
                  target: 'workspace',
                  id: 'demiurge-open-ws-canvas',
                  order: 40,
                  label: () => '在编排画布中打开',
                  onSelect: (target) => {
                    if (target?.workspaceId) setPreferredWorkspaceId(target.workspaceId)
                    try { layoutSvc?.selectPanel?.(WSG_PANEL_ID) } catch { /* ignore */ }
                  },
                }), 'demiurge: workspace context menu')
              }
              scope.effect(() => () => { contextMenusSvc = null })
            })
          } catch { /* optional service */ }
        }

        const openRealSession = (sessionId) => {
          try {
            if (typeof uiWorkspaceSvc?.openSession === 'function') {
              uiWorkspaceSvc.openSession(sessionId)
            }
          } catch { /* ignore on older hosts */ }
        }
        const openFullscreenCanvas = () => {
          try {
            layoutSvc?.selectPanel?.(WSG_PANEL_ID)
          } catch { /* ignore */ }
        }
        const closeFullscreenCanvas = () => {
          markExitedFullscreenCanvas()
          try {
            layoutSvc?.selectPanel?.(null)
          } catch { /* ignore */ }
        }
        const openNativeSessionAside = (sessionId) => {
          if (!sessionId) return
          try {
            const uri = `dsh-resource://subagentchat/session/${encodeURIComponent(sessionId)}`
            sidebarRightSvc?.openResource?.(uri, { kind: 'subagentchat', preferNewPane: true })
          } catch { /* ignore when right sidebar is unavailable */ }
        }

        safeInject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'demiurge',
          order: 36,
          label: () => tBound()('settings.nav'),
          locale: NS,
          inject: () => ({ form }),
        }, DemiurgeSettingsPage))
        safeInject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'demiurge',
        }, DemiurgeSettingsIcon))
        safeInject('conversation.input.model', () => ctx.slots.register({
          name: 'conversation.input.model',
          priority: -10,
          locale: NS,
          inject: (sessionId) => {
            const directory = ctx.modelDirectories.directoryFor(sessionId)
            return {
              directory: directory.store,
              load: () => directory.load(),
              select: (selection) => directory.select(selection),
            }
          },
        }, UnifiedModelSelector))
        safeInject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'demiurge-quota',
          order: 9999,
          locale: NS,
        }, ComposerQuotaBadge))
        safeInject('conversation.chat.user.before', () => ctx.slots.register({
          name: 'conversation.chat.user.before',
          id: 'demiurge-switch',
          select: () => null,
          locale: NS,
        }, ModelSwitchDivider))
        safeInject('conversation.chat.reasoning.body', () => ctx.slots.register({
          name: 'conversation.chat.reasoning.body',
          priority: 50,
          locale: NS,
        }, ToolActivityCard))
        safeInject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: 'demiurge-subagents',
          label: () => tBound()('subagents.heading'),
          order: 250,
          locale: NS,
        }, SubagentPanel))

        const getSessionsSvc = () => {
          try {
            return (typeof ctx.get === 'function' ? ctx.get('sessions') : null) ?? sessionsSvc
          } catch {
            return sessionsSvc
          }
        }
        const WSG_CHILD_SLOT_MAIN = 'demiurge.ws.conversation.main'
        const embeddedChatInjected = {
          openWorkspace: (workspaceId, adopt) => {
            try { uiWorkspaceSvc?.openWorkspace?.(workspaceId, adopt) } catch { /* ignore */ }
          },
        }
        // Warm the backend project+title cache quietly after startup so first click opens instantaneously.
        if (typeof setTimeout === 'function' && typeof window !== 'undefined' && typeof window.fetch === 'function') {
          const warmTimer = setTimeout(() => { void fetchWorkspaceProjects(false).catch(() => {}) }, 600)
          ctx.effect(() => () => clearTimeout(warmTimer), 'demiurge: ws-graph warmup')
        }
        safeInject(WSG_CHILD_SLOT_MAIN, () => ctx.slots.register({
          name: WSG_CHILD_SLOT_MAIN,
          locale: NS,
        }, WsgConversationSlotPanel))

        // ── Unified Full-Screen Orchestration Canvas ──

        // 1. Conversation tab ("编排画布"): immediately jumps straight to the full-screen canvas
        safeInject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: WSG_PANEL_ID,
          order: 25,
          locale: NS,
          label: () => '编排画布',
          inject: () => ({ openFullscreenCanvas }),
        }, (props) => h(WsgErrorBoundary, null, h(WsgFullscreenTabRedirect, {
          ...props,
          openFullscreenCanvas,
        }))))

        // 2. Session header action button ("编排画布"): jumps straight to the full-screen canvas
        safeInject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions',
          id: 'demiurge-ws-canvas-trigger',
          order: 15,
          locale: NS,
          inject: () => ({ openCanvas: openFullscreenCanvas }),
        }, (props) => h(WsgErrorBoundary, { seat: 'ws-canvas-header-action' }, h(WorkspaceCanvasHeaderAction, props))))

        // 3. The single unified full-screen Orchestration Canvas (`main` panel)
        safeInject('main', () => ctx.slots.register({
          name: 'main',
          key: WSG_PANEL_ID,
          locale: NS,
          children: { [WSG_CHILD_SLOT_MAIN]: { kind: 'single', scope: 'session', inject: embeddedChatInjected } },
        }, (props) => h(WsgErrorBoundary, null, h(WorkspaceOrchestrationView, {
          ...props,
          compact: false,
          openSession: openRealSession,
          openNativeAside: openNativeSessionAside,
          closeFullscreenCanvas,
          getSessionsSvc,
          sessionsSvc,
          modelDirectories: ctx.modelDirectories,
          childSlotName: WSG_CHILD_SLOT_MAIN,
          subscribeSessionAlerts,
          getSessionAlertsSnapshot,
          clearSessionAlert,
        }))))
      },
    }
  },
})
