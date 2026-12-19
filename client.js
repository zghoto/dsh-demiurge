window.__ModuleLoader__.load({
  id: 'dsh-demiurge',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useSyncExternalStore, useState, useEffect, useRef, useMemo, useCallback } = React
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
      'graph.tabLabel': 'Blueprint',
      'graph.title': 'Delegation Blueprint',
      'graph.openCanvas': 'Open blueprint',
      'graph.openAsideHint': 'Open or focus the Delegation Blueprint panel',
      'graph.noSession': 'Open a conversation to view its delegation blueprint.',
      'graph.concurrency': 'Concurrency',
      'graph.maxParallel': 'Max parallel blueprint nodes',
      'graph.maxParallelHint': 'How many delegated task nodes may run at the same time (1–8, default 3).',
      'graph.runAll': 'Run blueprint',
      'graph.addNode': 'Add task',
      'graph.addChild': 'Add child task',
      'graph.newTaskTitle': 'New task',
      'graph.layoutHorizontal': 'Horizontal',
      'graph.layoutVertical': 'Vertical',
      'graph.trash': 'Trash',
      'graph.restore': 'Restore',
      'graph.rootLabel': 'Main conversation',
      'graph.status.idle': 'Idle',
      'graph.status.waiting_deps': 'Waiting',
      'graph.status.running': 'Running',
      'graph.status.waiting_user': 'Needs reply',
      'graph.status.paused': 'Paused',
      'graph.status.completed': 'Done',
      'graph.status.failed': 'Failed',
      'graph.engine.dsh': 'DSH host (continuable)',
      'graph.edgeBriefHint': 'Dashed edge: budgeted summary (click to switch to full context)',
      'graph.edgeFullHint': 'Solid edge: full output/context (click to switch to budgeted summary)',
      'graph.waitingShort': 'Reply',
      'graph.inbox': 'Inbox',
      'graph.inboxPending': 'Waiting for your reply',
      'graph.inboxReplyPlaceholder': 'Type a reply to resume this node…',
      'graph.reply': 'Reply',
      'graph.proposalPending': 'Pending approval',
      'graph.proposalConfirmRun': 'Confirm & run',
      'graph.proposalConfirm': 'Confirm only',
      'graph.proposalRetract': 'Retract',
      'graph.start': 'Start',
      'graph.resume': 'Resume',
      'graph.stop': 'Stop',
      'graph.newVersion': 'New version',
      'graph.openChat': 'Open chat',
      'graph.delete': 'Delete',
      'graph.fieldTitle': 'Title',
      'graph.fieldRoute': 'Agent route',
      'graph.fieldModel': 'Model',
      'graph.fieldPrompt': 'Task instructions',
      'graph.toggleFlag': 'Toggle flag',
      'graph.deps': 'Upstream dependencies',
      'graph.modeBrief': 'Brief',
      'graph.modeFull': 'Full',
      'graph.switchMode': 'Toggle',
      'graph.addDepPlaceholder': 'Add upstream node…',
      'graph.versions': 'Versions',
      'graph.noOutput': 'No output yet.',
      'graph.followUpPlaceholder': 'Send a follow-up to continue this node…',
      'graph.send': 'Send',
      'graph.passNote': 'Pass note to another node',
      'graph.noteTargetPlaceholder': 'Select target node…',
      'graph.wantReply': 'Auto-reply',
      'graph.notePlaceholder': 'Write a note (steers if running, wakes if idle)…',
      'graph.sendNote': 'Pass note',
      'graph.nodesUnit': 'node(s)',
      'graph.tool.delegate': 'Delegated task',
      'graph.tool.propose': 'Blueprint proposal',
      'graph.tool.note': 'Node note',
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
      'graph.tabLabel': '委派图谱',
      'graph.title': '可视化委派蓝图',
      'graph.openCanvas': '查看蓝图',
      'graph.openAsideHint': '打开或定位右侧可视化委派蓝图面板',
      'graph.noSession': '请先打开一个对话以查看它的委派蓝图。',
      'graph.concurrency': '并发',
      'graph.maxParallel': '蓝图最大并发节点数',
      'graph.maxParallelHint': '同一时间最多并行运行的委派任务节点数（1–8，默认 3）。',
      'graph.runAll': '运行蓝图',
      'graph.addNode': '新建任务',
      'graph.addChild': '新增子节点',
      'graph.newTaskTitle': '新任务节点',
      'graph.layoutHorizontal': '横排',
      'graph.layoutVertical': '竖排',
      'graph.trash': '回收站',
      'graph.restore': '恢复',
      'graph.rootLabel': '主对话',
      'graph.status.idle': '未开始',
      'graph.status.waiting_deps': '等待前置',
      'graph.status.running': '运行中',
      'graph.status.waiting_user': '等你回复',
      'graph.status.paused': '已暂停',
      'graph.status.completed': '已完成',
      'graph.status.failed': '失败',
      'graph.engine.dsh': 'DSH 宿主原生（可续聊）',
      'graph.edgeBriefHint': '虚线：仅传递预算摘要（点击切换为实线全文）',
      'graph.edgeFullHint': '实线：传递完整输出/上下文（点击切换为虚线摘要）',
      'graph.waitingShort': '等你',
      'graph.inbox': '收件箱',
      'graph.inboxPending': '等待你的回复',
      'graph.inboxReplyPlaceholder': '输入回复并继续该节点…',
      'graph.reply': '回复',
      'graph.proposalPending': '待确认方案',
      'graph.proposalConfirmRun': '确认并运行',
      'graph.proposalConfirm': '仅确认入图',
      'graph.proposalRetract': '撤回',
      'graph.start': '启动',
      'graph.resume': '继续',
      'graph.stop': '停止',
      'graph.newVersion': '开新版本',
      'graph.openChat': '打开对话',
      'graph.delete': '删除',
      'graph.fieldTitle': '节点标题',
      'graph.fieldRoute': '委派路由（Agent）',
      'graph.fieldModel': '模型',
      'graph.fieldPrompt': '任务指令',
      'graph.toggleFlag': '切换标记',
      'graph.deps': '上游依赖连线',
      'graph.modeBrief': '摘要',
      'graph.modeFull': '全文',
      'graph.switchMode': '切换虚/实',
      'graph.addDepPlaceholder': '添加上游依赖节点…',
      'graph.versions': '版本记录',
      'graph.noOutput': '暂无输出。',
      'graph.followUpPlaceholder': '输入追问以续聊该节点…',
      'graph.send': '发送',
      'graph.passNote': '跨节点递纸条',
      'graph.noteTargetPlaceholder': '选择接收节点…',
      'graph.wantReply': '完成后回传',
      'graph.notePlaceholder': '写一张纸条（在跑会实时插话，空闲会唤醒）…',
      'graph.sendNote': '递纸条',
      'graph.nodesUnit': '个节点',
      'graph.tool.delegate': '委派任务',
      'graph.tool.propose': '蓝图规划方案',
      'graph.tool.note': '跨节点纸条',
    }

    // The settings page is drawn with the Host's own settings metrics and
    // tokens (same type scale, 32px controls, card stroke/fill, button fills),
    // so it reads as a native page instead of a plugin's own look. Hover and
    // focus states cannot be expressed inline, hence one stylesheet.
    const STYLE_ID = 'dsh-demiurge-settings'
    const STYLE = `.dshbb-section{max-width:940px;width:100%;display:flex;flex-direction:column;gap:14px;padding-bottom:24px;color:var(--dsw-alias-label-primary)}
.dshbb-section--mcp{max-width:none}
.dshbb-header{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dshbb-title{margin:0;font-size:16px;font-weight:500;line-height:24px;color:var(--dsw-alias-label-primary)}
.dshbb-intro{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}
.dshbb-notice{margin:0;font-size:12px;line-height:18px}
.dshbb-notice[data-tone=success]{color:var(--dsw-alias-state-success-primary)}
.dshbb-notice[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
.dshbb-tabs{display:inline-flex;gap:2px;padding:2px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover)}
.dshbb-tab{box-sizing:border-box;height:26px;padding:0 12px;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}
@media (hover:hover){.dshbb-tab:hover{color:var(--dsw-alias-label-primary)}}
.dshbb-tab[aria-selected=true]{background:var(--dsw-alias-settings-card-fill);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 .5px var(--dsw-alias-border-l4)}
.dshbb-strip{display:flex;gap:8px;flex-wrap:wrap;align-items:stretch}
.dshbb-item{display:grid;gap:2px;min-width:168px;padding:8px 12px;text-align:start;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsh-alias-bg-layer-1);color:inherit;font:inherit;cursor:pointer}
@media (hover:hover){.dshbb-item:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshbb-item[aria-current=true]{border-color:var(--dsw-alias-state-business-primary);box-shadow:inset 0 0 0 .5px var(--dsw-alias-state-business-primary)}
.dshbb-itemWrap{position:relative;display:flex;min-width:168px}
.dshbb-itemWrap .dshbb-item{flex:1;min-width:0;width:100%}
.dshbb-itemWrap:has(.dshbb-itemRemove) .dshbb-item{padding-right:30px}
.dshbb-itemRemove{position:absolute;top:5px;right:5px;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:15px;line-height:20px;cursor:pointer}
.dshbb-itemRemove:disabled{cursor:default;opacity:.5}
@media (hover:hover){.dshbb-itemRemove:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-state-error-primary)}}
.dshbb-itemName{font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary)}
.dshbb-itemMeta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshbb-card{display:flex;flex-direction:column;gap:12px;padding:14px 16px;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}
.dshbb-cardHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;padding:0;border:none;background:0 0;color:inherit;font:inherit;text-align:start}
button.dshbb-cardHead{cursor:pointer}
.dshbb-cardBody{display:flex;flex-direction:column;gap:12px}
.dshbb-caret{display:inline-flex;align-items:center;justify-content:center;flex:none;width:16px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);transition:transform .12s}
.dshbb-caret[data-open=true]{transform:rotate(90deg)}
.dshbb-statusRow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshbb-chip{display:inline-flex;align-items:center;padding:2px 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:999px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshbb-chip[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
.dshbb-chip[data-tone=warn]{color:var(--dsw-alias-state-error-primary)}
.dshbb-path{font-family:var(--ds-font-family-code,monospace);font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);word-break:break-all}
.dshbb-group{display:flex;flex-direction:column;gap:12px}
.dshbb-groupTitle{margin:0;font-size:12px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshbb-field{display:flex;flex-direction:column;gap:6px;min-width:0}
.dshbb-label{font-size:12px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-secondary)}
.dshbb-hint{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshbb-value{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}
.dshbb-input{box-sizing:border-box;width:100%;height:32px;padding:0 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px}
.dshbb-input:focus{border-color:var(--dsw-alias-state-business-primary);outline:none}
.dshbb-input::placeholder{color:var(--dsw-alias-label-dimmed)}
.dshbb-input:disabled{opacity:.6;cursor:default}
textarea.dshbb-input{height:auto;padding:6px 10px;resize:vertical}
select.dshbb-input{appearance:none;cursor:pointer;max-width:240px;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");background-position:right 12px center;background-repeat:no-repeat;background-size:12px 12px}
.dshbb-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dshbb-templateSelect{width:auto;max-width:260px;align-self:center}
.dshbb-agentStatus{display:flex;flex-direction:column;gap:10px}
.dshbb-agentActions{display:flex;gap:6px;flex-wrap:wrap}
.dshbb-agentTemplate{display:flex;flex-direction:column;gap:4px;padding:10px 14px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dshbb-agentTemplateHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshbb-link{font-size:12px;line-height:18px;color:var(--dsw-alias-state-business-primary);text-decoration:underline}
.dshbb-code{font-family:var(--ds-font-family-code,monospace);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dshbb-agentDetails{display:flex;flex-direction:column;gap:4px}
.dshbb-checkbox{width:16px;height:16px;accent-color:var(--dsw-alias-state-business-primary);cursor:pointer}
.dshbb-button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:36px;padding:0 14px;border:none;border-radius:var(--dsw-radius-md);font:inherit;font-size:14px;line-height:22px;cursor:pointer}
.dshbb-button:disabled{opacity:.4;cursor:default}
.dshbb-button[data-variant=primary]{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
@media (hover:hover){.dshbb-button[data-variant=primary]:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}
.dshbb-button[data-variant=secondary]{border:.5px solid var(--dsw-alias-border-l3);background:0 0;color:var(--dsw-alias-label-primary)}
@media (hover:hover){.dshbb-button[data-variant=secondary]:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-solid)}}
.dshbb-button[data-variant=danger]{background:0 0;color:var(--dsw-alias-state-error-primary)}
@media (hover:hover){.dshbb-button[data-variant=danger]:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}}
.dshbb-button[data-size=small]{height:28px;padding:0 10px;border-radius:var(--dsw-radius-sm);font-size:12px;line-height:18px}
.dshbb-modelList{display:flex;flex-direction:column;gap:6px}
.dshbb-modelRow{display:grid;gap:8px;padding:8px 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dshbb-modelHead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dshbb-modelToggle{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:20px;cursor:pointer}
@media (hover:hover){.dshbb-modelToggle:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshbb-modelToggle[aria-expanded=true]{transform:rotate(90deg)}
.dshbb-modelRow[data-model-active=false] .dshbb-modelName{opacity:.55}
.dshbb-modelMove{display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:22px;cursor:pointer}
@media (hover:hover){.dshbb-modelMove:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dshbb-modelMove:disabled{opacity:.3;cursor:default}
.dshbb-switch{position:relative;display:inline-flex;flex:none;width:32px;height:18px}
.dshbb-switch input{position:absolute;inset:0;z-index:1;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.dshbb-switchTrack{width:32px;height:18px;border-radius:999px;background:var(--dsw-alias-border-l4);transition:background .12s}
.dshbb-switchThumb{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 0 0 .5px rgba(0,0,0,.2);transition:transform .12s}
.dshbb-switch input:checked~.dshbb-switchTrack{background:var(--dsw-alias-state-business-primary)}
.dshbb-switch input:checked~.dshbb-switchThumb{transform:translateX(14px)}
.dshbb-switch input:disabled~.dshbb-switchTrack{opacity:.5}
.dshbb-modelName{font-family:var(--ds-font-family-code,monospace);font-size:13px;line-height:20px}
.dshbb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 12px}
.dshbb-mcpList{display:flex;flex-direction:column;gap:10px}
.dshbb-mcpRow{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:12px 14px;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}
.dshbb-mcpHead{display:flex;align-items:flex-start;gap:8px;min-width:0;max-width:100%}
.dshbb-mcpHeadMain{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.dshbb-mcpTitleRow{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-width:0}
.dshbb-mcpMoves{margin-left:auto;display:inline-flex;align-items:center;gap:2px;flex:none}
.dshbb-mcpMove{display:inline-flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:22px;cursor:pointer}
@media (hover:hover){.dshbb-mcpMove:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}
.dshbb-mcpMove:disabled{opacity:.3;cursor:default}
.dshbb-mcpName{font-family:var(--ds-font-family-code,monospace);font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}
.dshbb-mcpMeta{display:flex;gap:6px;flex-wrap:wrap;min-width:0;max-width:100%;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;word-break:break-word}
.dshbb-mcpMeta>span{min-width:0;max-width:100%;overflow-wrap:anywhere;word-break:break-word}
.dshbb-mcpAgents{display:flex;flex-wrap:wrap;gap:6px}
.dshbb-mcpAgent{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:999px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px;cursor:pointer}
@media (hover:hover){.dshbb-mcpAgent:hover:not([data-mcp-state=unavailable]){background:var(--dsw-alias-interactive-bg-hover)}}
.dshbb-mcpAgent[data-mcp-state=conflict]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.dshbb-mcpAgent[data-mcp-state=unavailable]{opacity:.5;cursor:default}
.dshbb-mcpAgentTag{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.dshbb-mcpGroup{display:flex;flex-direction:column;overflow:hidden;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}
.dshbb-mcpGroupHead{display:flex;align-items:flex-start;gap:8px;width:100%;box-sizing:border-box;padding:4px 10px 4px 0}
.dshbb-mcpGroupMain{display:flex;flex-direction:column;flex:1;min-width:0}
.dshbb-mcpGroupHead .dshbb-mcpMoves{margin-top:8px}
.dshbb-mcpGroupToggle{display:flex;align-items:center;gap:8px;flex:1;min-width:0;flex-wrap:wrap;padding:8px 6px 8px 14px;border:none;border-radius:var(--dsw-radius-lg);background:0 0;color:inherit;font:inherit;text-align:start;cursor:pointer}
@media (hover:hover){.dshbb-mcpGroupToggle:hover{background:var(--dsw-alias-interactive-bg-hover)}}
.dshbb-mcpGroupHead .dshbb-mcpCount{margin-left:auto}
.dshbb-mcpGroupBody{display:flex;flex-direction:column;gap:8px;padding:0 14px 14px}
.dshbb-mcpVariant{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1)}
.dshbb-mcpCount{margin-left:auto;flex:none;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshbb-mcpTargetsLabel{display:inline-flex;align-items:center;font-size:11px;line-height:18px;color:var(--dsw-alias-label-tertiary);margin-right:2px}
.dshbb-mcpToolsSection{display:flex;flex-direction:column;gap:5px;min-width:0;max-width:100%}
.dshbb-mcpToolsLine{display:flex;align-items:center;min-width:0}
.dshbb-mcpToolsToggle{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;max-width:100%;padding:1px 3px 1px 0;border:none;border-radius:var(--dsw-radius-sm);background:0 0;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:12px;line-height:18px;text-align:start;cursor:pointer}
@media (hover:hover){.dshbb-mcpToolsToggle:hover{color:var(--dsw-alias-label-primary)}}
.dshbb-mcpToolsLabel{min-width:0;overflow-wrap:anywhere}
.dshbb-mcpToolsArrow{display:inline-flex;align-items:center;justify-content:center;flex:none;width:14px;height:16px;font-size:10px;line-height:16px;transition:transform .12s}
.dshbb-mcpToolsArrow[data-open=true]{transform:rotate(180deg)}
.dshbb-mcpToolsStatus{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dshbb-mcpToolsPanel{display:flex;flex-wrap:wrap;gap:5px;max-height:240px;overflow:auto;box-sizing:border-box;width:100%;padding:6px 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1)}
.dshbb-mcpToolChip{display:inline-flex;align-items:center;max-width:100%;padding:2px 7px;border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-settings-card-fill);color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code,monospace);font-size:11px;line-height:16px;overflow-wrap:anywhere;word-break:break-word}
.dshbb-mcpToolNote{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.dshbb-mcpSource{display:inline-flex;align-items:center;padding:1px 8px;border:.5px solid var(--dsw-alias-border-l4);border-radius:999px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}`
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
    let inFlight = null
    let timer = null
    const listeners = new Set()
    const getSnapshot = () => snapshots.get(wanted) ?? null
    const getServerSnapshot = () => null
    const notify = () => { for (const listener of [...listeners]) listener() }
    const refresh = (provider = wanted) => {
      if (inFlight !== null) return inFlight
      if (typeof window.fetch !== 'function') return Promise.resolve()
      inFlight = (async () => {
        try {
          const response = await window.fetch(`/api/backend-bridge/quota?provider=${encodeURIComponent(provider)}`, {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) return
          const next = await response.json()
          if (next && typeof next === 'object') {
            snapshots.set(next.providerId ?? provider, next)
            if ((next.providerId ?? provider) === wanted) notify()
          }
        } catch {
          // Keep the last snapshot; a temporary disconnect must not blank the badge.
        } finally {
          inFlight = null
        }
      })()
      return inFlight
    }
    // Called during render: idempotent, and after the first load the snapshot is
    // already present so no second request is made for the same route.
    const wantProvider = (provider) => {
      if (provider === wanted) return
      wanted = provider
      notify()
      refresh(provider)
    }
    const onVisibility = () => { if (document.visibilityState === 'visible') refresh() }
    // The event object would land in `provider` and ask for an account that
    // does not exist, while holding the in-flight slot a real refresh needs.
    const onFocus = () => { refresh() }
    const start = () => {
      if (timer !== null) return
      timer = setInterval(refresh, 30_000)
      window.addEventListener('focus', onFocus)
      document.addEventListener('visibilitychange', onVisibility)
      refresh()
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
      // The selected route decides which account is read; without a projection
      // the badge falls back to the one subscription route this build knows.
      if (typeof provider === 'string' && provider.length > 0) wantProvider(provider)
      const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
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
        'data-backend-bridge-quota': tone,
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
        'data-backend-bridge-quota-window': remainingTone(window),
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
          'data-backend-bridge-quota-tick': resetPercent(window),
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
        'data-backend-bridge-switch': `${match[1]} -> ${match[2]}`,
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
        'data-backend-bridge-subagent-card': card.status,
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
        'data-backend-bridge-tool-card': card.failed ? 'failed' : 'ok',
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
    const subagentListeners = new Set()
    const notifySubagents = () => { for (const listener of [...subagentListeners]) listener() }
    const subagentSnapshot = (sessionId) => subagentSnapshots.get(sessionId) ?? EMPTY_SUBAGENTS
    const setSubagents = (sessionId, patch) => {
      subagentSnapshots.set(sessionId, { ...subagentSnapshot(sessionId), ...patch })
      notifySubagents()
    }
    const loadSubagents = async (sessionId) => {
      if (typeof window.fetch !== 'function') return
      try {
        const response = await window.fetch(`/api/backend-bridge/subagents?sessionId=${encodeURIComponent(sessionId)}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = await response.json()
        setSubagents(sessionId, {
          list: Array.isArray(payload?.subagents) ? payload.subagents : [],
          status: 'ready',
          error: '',
        })
      } catch (error) {
        // Keep the last list; a temporary disconnect must not blank the panel.
        setSubagents(sessionId, { status: 'error', error: error?.message ?? String(error) })
      }
    }
    const loadSubagentDetail = async (sessionId, id) => {
      const detail = { ...subagentSnapshot(sessionId).detail, [id]: { status: 'loading', updates: [], reason: null } }
      setSubagents(sessionId, { detail })
      try {
        const response = await window.fetch(`/api/backend-bridge/subagents?sessionId=${encodeURIComponent(sessionId)}&id=${encodeURIComponent(id)}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = await response.json()
        const transcript = payload?.transcript ?? {}
        detail[id] = transcript.available === true
          ? { status: 'ready', updates: Array.isArray(transcript.updates) ? transcript.updates : [], reason: null }
          : { status: 'unavailable', updates: [], reason: typeof transcript.reason === 'string' ? transcript.reason : 'unknown' }
      } catch {
        detail[id] = { status: 'unavailable', updates: [], reason: 'request-failed' }
      }
      setSubagents(sessionId, { detail: { ...detail } })
    }
    const subscribeSubagents = (sessionId, listener) => {
      subagentListeners.add(listener)
      if (subagentListeners.size === 1) void loadSubagents(sessionId)
      return () => { subagentListeners.delete(listener) }
    }

    function SubagentPanel(props = {}) {
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const snapshot = useSyncExternalStore(
        (listener) => subscribeSubagents(sessionId, listener),
        () => subagentSnapshot(sessionId),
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
          'data-backend-bridge-subagent-transcript': item.id,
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
        'data-backend-bridge-subagent': item.id,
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
        'data-backend-bridge-subagents': String(list.length),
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
          const response = await window.fetch('/api/backend-bridge/agents', {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          if (!payload || typeof payload !== 'object') throw new Error('invalid agents response')
          agents = Array.isArray(payload.agents) ? payload.agents : []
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
          const response = await window.fetch('/api/backend-bridge/models/disabled', {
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

    function UnifiedModelSelector({ sessionId, directory, load, select, useProjection, t, locked }) {
      const list = useSyncExternalStore(subscribeAgents, () => agents, () => null)
      const agentsState = useSyncExternalStore(subscribeAgents, () => agentsStatus, () => 'idle')
      const agentsFailure = useSyncExternalStore(subscribeAgents, () => agentsError, () => '')
      const disabledModels = useSyncExternalStore(subscribeVisibility, () => modelVisibility, () => EMPTY_VISIBILITY)
      const modelOrders = useSyncExternalStore(subscribeVisibility, () => modelOrderState, () => EMPTY_VISIBILITY)
      const state = useSyncExternalStore(
        (listener) => directory.subscribe(listener),
        () => directory.getSnapshot(),
        () => directory.getSnapshot(),
      )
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
          'data-backend-bridge-model': key,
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
          'data-backend-bridge-unified': 'trigger',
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
          'data-backend-bridge-unified': 'menu',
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
                'data-backend-bridge-agent': agent.key,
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
                    (state.failures ?? []).map((failure) => statusLine(`${failure.name}: ${failure.message}`)),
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
                  'data-backend-bridge-effort': '',
                  disabled: pending !== null,
                  onClick: () => void choose(focusedModel.provider, focusedModel.id, undefined),
                  style: rowStyle,
                }, t('agents.default')),
                effortsOf(focusedModel).map((effort) => h('button', {
                  key: effort.id,
                  type: 'button',
                  role: 'option',
                  'aria-selected': currentEffort === effort.id,
                  'data-backend-bridge-effort': effort.id,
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
    function BackendBridgeSettingsPage({ form, t }) {
      ensureStyle()
      const snapshot = useSyncExternalStore(
        (listener) => form.subscribe(listener),
        () => form.getSnapshot(),
        () => form.getSnapshot(),
      )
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
      const [graphMaxParallel, setGraphMaxParallel] = useState(() => {
        const raw = Number(snapshot.value?.graphMaxParallel)
        return Number.isFinite(raw) ? Math.max(1, Math.min(8, Math.round(raw))) : 3
      })
      const [graphParallelEdited, setGraphParallelEdited] = useState(false)
      const [modelDisabled, setModelDisabled] = useState({})
      const [modelOrder, setModelOrder] = useState({})
      const [openModels, setOpenModels] = useState({})
      const [tab, setTab] = useState('providers')
      const [mcp, setMcp] = useState(null)
      const [mcpStatus, setMcpStatus] = useState('idle')
      const [mcpOverwrite, setMcpOverwrite] = useState(false)
      const [mcpPending, setMcpPending] = useState(null)
      const [mcpError, setMcpError] = useState('')
      // 'write' puts a server into an agent's own configuration; 'inject' hands it
      // to the agent's sessions instead and leaves that file alone.
      const [mcpMode, setMcpMode] = useState('inject')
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
        setDraftRevision(snapshot.revision)
      }, [accepted, dirty, snapshot.revision])

      useEffect(() => {
        let cancelled = false
        const load = async () => {
          try {
            const response = await window.fetch('/api/backend-bridge/providers', { cache: 'no-store', credentials: 'same-origin' })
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
          const response = await window.fetch('/api/backend-bridge/mcp', { cache: 'no-store', credentials: 'same-origin' })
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
      useEffect(() => { void loadMcp() }, [])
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
              const response = await window.fetch('/api/backend-bridge/mcp/tools', {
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
        if (tab !== 'mcp' || mcpStatus !== 'ready' || !Array.isArray(mcp?.servers) || mcp.servers.length === 0) return undefined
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
        if (mcpMode === 'inject') {
          const response = await window.fetch('/api/backend-bridge/mcp/inject', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ target, key: server.key, enabled }),
          })
          const payload = await response.json().catch(() => ({}))
          if (!response.ok || payload?.error) throw new Error(payload?.error || t('mcp.injectError'))
          return
        }
        const response = await window.fetch('/api/backend-bridge/mcp/sync', {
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
          const response = await window.fetch(`/api/backend-bridge/models${query}`, {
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
        return h('p', { role: 'status', className: 'dshbb-hint' },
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
          const response = await window.fetch('/api/backend-bridge/agent-detect', {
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
          const response = await window.fetch('/api/backend-bridge/agent-install', {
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
          const response = await window.fetch('/api/backend-bridge/agent-login', {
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
        className: 'dshbb-input',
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
            className: 'dshbb-input',
            onChange: (event) => setOverride(provider, row.id, 'image',
              event.target.value === 'official' ? undefined : event.target.value === 'yes'),
          },
          h('option', { value: 'official' }, t('models.official')),
          h('option', { value: 'yes' }, t('models.yes')),
          h('option', { value: 'no' }, t('models.no')))))
        }
        if (can('reasoningEfforts')) {
          fields.push(field(t('models.efforts'), h('input', {
            value: (override.reasoningEfforts ?? []).join(','),
            placeholder: (row.official?.reasoningEfforts ?? []).join(',') || t('models.officialNone'),
            disabled: saving,
            className: 'dshbb-input',
            onChange: (event) => setOverride(provider, row.id, 'reasoningEfforts',
              event.target.value.split(',').map((id) => id.trim()).filter((id) => id.length > 0)),
          })))
        }
        // One line per model: a caret that opens the parameters, the name, and
        // the switch that decides whether the picker offers the model at all.
        return h('div', {
          'data-model-row': `${provider}/${row.id}`,
          'data-model-active': active ? 'true' : 'false',
          className: 'dshbb-modelRow',
        },
          h('div', { className: 'dshbb-modelHead' },
            h('button', {
              type: 'button',
              className: 'dshbb-modelToggle',
              'data-model-toggle': `${provider}/${row.id}`,
              'aria-expanded': open ? 'true' : 'false',
              'aria-label': t(open ? 'models.collapse' : 'models.expand'),
              disabled: saving,
              onClick: () => setOpenModels((current) => ({
                ...current,
                [modelOpenKey(provider, row.id)]: !open,
              })),
            }, '\u25b8'),
            h('code', { className: 'dshbb-modelName' }, row.name || row.id),
            h('span', { className: 'dshbb-hint' }, row.id),
            h('span', { className: 'dshbb-modelMoves', style: { marginLeft: 'auto', display: 'inline-flex', gap: '2px' } },
              h('button', {
                type: 'button',
                className: 'dshbb-modelMove',
                'data-model-up': `${provider}/${row.id}`,
                'aria-label': t('models.moveUp'),
                title: t('models.moveUp'),
                disabled: saving || index <= 0,
                onClick: () => moveModel(provider, models, index, -1),
              }, '\u2191'),
              h('button', {
                type: 'button',
                className: 'dshbb-modelMove',
                'data-model-down': `${provider}/${row.id}`,
                'aria-label': t('models.moveDown'),
                title: t('models.moveDown'),
                disabled: saving || index >= models.length - 1,
                onClick: () => moveModel(provider, models, index, 1),
              }, '\u2193')),
            h('span', { className: 'dshbb-hint' },
              (row.applied ?? []).length > 0 ? t('models.overridden') : t('models.official')),
            h('span', { className: 'dshbb-hint' }, active ? t('models.active') : t('models.inactive')),
            h('label', { className: 'dshbb-switch', title: t('models.activeHint') },
              h('input', {
                type: 'checkbox',
                role: 'switch',
                'data-model-active-toggle': `${provider}/${row.id}`,
                'aria-label': `${row.name || row.id} · ${t('models.active')}`,
                checked: active,
                disabled: saving,
                onChange: (event) => setModelActive(provider, row.id, event.target.checked),
              }),
              h('span', { className: 'dshbb-switchTrack' }),
              h('span', { className: 'dshbb-switchThumb' }))),
          !open ? null
            : fields.length === 0
              // A route whose wire has no per-model field: the catalog is read-only.
              ? h('p', { 'data-model-readonly': provider, className: 'dshbb-hint' },
                `${t('models.readOnly')} ${row.official?.contextWindow ?? '—'} · ${t('models.image')}: ${row.official?.image ? t('models.yes') : t('models.no')} · ${t('models.efforts')}: ${(row.official?.reasoningEfforts ?? []).join(',') || '—'}`)
              : h('div', { className: 'dshbb-grid', 'data-model-body': `${provider}/${row.id}` }, ...fields))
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
        return h('section', { className: 'dshbb-card', 'data-section': 'models' },
          h('div', { className: 'dshbb-cardHead' },
            h('span', { className: 'dshbb-groupTitle' }, t('models.title')),
            h('span', { className: 'dshbb-hint', style: { flex: 1 } }, statusText),
            fetchedAt
              ? h('span', { className: 'dshbb-hint', 'data-model-fetched': provider },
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
            ? h('p', { 'data-model-single': provider, className: 'dshbb-hint' }, t('models.single'))
            : null,
          ordered.length
            ? h('div', { className: 'dshbb-modelList' },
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
        ]
        void form.mutate(ops, draftRevision).then((ok) => {
          setStatus(ok ? 'saved' : 'error')
          if (ok) {
            setDirty(false)
            loadAgents()
            void loadModelVisibility()
            // The 官方/已覆盖 tag and the official numbers come from this route,
            // so a saved override only shows after the list is read again.
            if (modelState[activeId]?.route) void loadModels(activeId, false)
          } else {
            setDraftRevision(form.getSnapshot().revision)
          }
        }).catch(() => setStatus('error')).finally(() => setSaving(false))
      }

      const field = (label, control, hint) => h('label', { className: 'dshbb-field' },
        h('span', { className: 'dshbb-label' }, label),
        control,
        hint ? h('span', { className: 'dshbb-hint' }, hint) : null)
      const textField = (label, value, onChange, hint, placeholder) => field(label,
        h('input', { value, onChange: (event) => onChange(event.target.value), disabled: saving, placeholder, className: 'dshbb-input' }), hint)
      const areaField = (label, value, onChange, rows, hint) => field(label,
        h('textarea', { value, onChange: (event) => onChange(event.target.value), rows, disabled: saving, className: 'dshbb-input' }), hint)
      const button = (label, variant, props) => h('button', {
        type: 'button',
        className: 'dshbb-button',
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
      const providerStrip = h('div', { className: 'dshbb-strip', role: 'tablist', 'aria-label': t('providers.title') },
        rows.map((row) => {
          const index = draft.findIndex((agent) => agent.id === row.id)
          return h('div', { key: row.id || row.name, className: 'dshbb-itemWrap' },
            h('button', {
              type: 'button',
              role: 'tab',
              className: 'dshbb-item',
              'data-provider-row': row.id,
              'aria-current': row.id === activeId ? 'true' : undefined,
              onClick: () => setSelected(row.id),
            },
            h('span', { className: 'dshbb-itemName' }, row.name),
            h('span', { className: 'dshbb-itemMeta' }, subtitleOf(row.id))),
            // Every route this plugin owns is deletable from its own card. The
            // Codex route is an external CLI too, so it carries the same cross.
            row.kind === 'acp'
              ? (index >= 0
                ? h('button', {
                  type: 'button',
                  className: 'dshbb-itemRemove',
                  'data-provider-remove': row.id,
                  title: t('settings.removeHint'),
                  'aria-label': `${t('settings.remove')} ${row.name}`,
                  disabled: saving,
                  onClick: () => removeAgent(index),
                }, '\u00d7')
                : null)
              : h('button', {
                type: 'button',
                className: 'dshbb-itemRemove',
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
          className: 'dshbb-input dshbb-templateSelect',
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
        return h('section', { className: 'dshbb-card', 'data-section': key },
          collapsible
            ? h('button', {
              type: 'button',
              className: 'dshbb-cardHead',
              'data-section-toggle': key,
              'aria-expanded': open ? 'true' : 'false',
              disabled: saving,
              onClick: () => setOpenSections((current) => ({ ...current, [key]: !open })),
            },
            h('span', { className: 'dshbb-caret', 'data-open': open ? 'true' : 'false' }, '\u25b8'),
            h('span', { className: 'dshbb-groupTitle' }, title),
            h('span', { className: 'dshbb-hint', style: { marginLeft: 'auto' } }, summary))
            : h('div', { className: 'dshbb-cardHead' },
              h('span', { className: 'dshbb-groupTitle' }, title)),
          !collapsible || open ? h('div', { className: 'dshbb-cardBody' }, body) : null)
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
      const mcpInject = mcp?.inject ?? { targets: {}, selected: {} }
      const mcpInjectable = (target) => mcpInject.targets?.[target.id]?.applicable === true
      // Only targets that can actually take the change are listed: a write needs
      // an installed agent, and an injection needs one this plugin starts.
      const mcpVisibleTargets = mcpTargets.filter((target) => (
        mcpMode === 'inject' ? mcpInjectable(target) : target.available !== false
      ))
      const mcpInjected = (server, target) => (mcpInject.selected?.[target.id] ?? []).includes(server.key)
      const mcpStateOf = (server, target) => {
        if (mcpMode !== 'inject') return server.cells?.[target.id]?.state ?? 'absent'
        if (!mcpInjectable(target)) return 'unavailable'
        return mcpInjected(server, target) ? 'enabled' : 'absent'
      }
      const mcpStateLabel = (state) => state === 'enabled' ? t('mcp.enabled')
        : state === 'disabled' ? t('mcp.disabledState')
        : state === 'conflict' ? t('mcp.conflict')
        : state === 'unavailable' ? t('mcp.unavailable')
        : t('mcp.absent')
      const mcpCellTitle = (server, target) => {
        const state = mcpStateOf(server, target)
        if (mcpMode === 'inject') {
          const label = state === 'unavailable' ? t('mcp.notLaunched')
            : state === 'enabled' ? t('mcp.injected') : t('mcp.notInjected')
          return `${server.id} · ${target.label}: ${label}`
        }
        return `${server.id} · ${target.label}: ${mcpStateLabel(state)}${target.error ? ` · ${target.error}` : ''}`
      }
      const changeMcpCell = (server, target, enabled) => {
        if (mcpMode === 'inject') {
          // Nothing is written to a file, so there is no same-name conflict to unlock.
          if (!mcpInjectable(target) || mcpInjected(server, target) === enabled) return
          void runMcpChanges([{ server, target: target.id, enabled }])
          return
        }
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
          return h('div', { className: 'dshbb-mcpToolsLine', style },
            h('span', { className: 'dshbb-mcpToolsStatus', 'data-mcp-tools-loading': groupId }, t('mcp.toolsLoading')))
        }
        if (state.status === 'disabled') {
          return h('div', { className: 'dshbb-mcpToolsLine', style },
            h('span', { className: 'dshbb-mcpToolsStatus', 'data-mcp-tools-disabled': groupId }, t('mcp.toolsDisabled')))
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
        return h('div', { className: 'dshbb-mcpToolsSection', style },
          h('button', {
            type: 'button',
            className: 'dshbb-mcpToolsToggle',
            'data-mcp-tools-toggle': groupId,
            'data-mcp-tools-state': failed ? 'error' : 'ready',
            'aria-expanded': open ? 'true' : 'false',
            title: detail,
            onClick: toggle,
          },
            h('span', {
              className: 'dshbb-mcpToolsLabel',
              ...(failed ? {} : { 'data-mcp-tools-count': String(count) }),
            }, failed ? t('mcp.toolsError') : mcpToolCountLabel(count)),
            h('span', {
              className: 'dshbb-mcpToolsArrow',
              'data-open': open ? 'true' : 'false',
              'aria-hidden': 'true',
            }, '\u25be')),
          open
            ? h('div', { className: 'dshbb-mcpToolsPanel', 'data-mcp-tools-panel': groupId },
              failed
                ? h('span', { className: 'dshbb-mcpToolNote', 'data-mcp-tools-error': groupId },
                  t('mcp.toolsErrorDetail', { error: detail }))
                : tools.length > 0
                  ? tools.map((name) => h('code', {
                    key: name,
                    className: 'dshbb-mcpToolChip',
                    'data-mcp-tool': name,
                    title: name,
                  }, name))
                  : h('span', { className: 'dshbb-mcpToolNote', 'data-mcp-tools-empty': groupId }, t('mcp.toolsEmpty')))
            : null)
      }
      // One chip per target. In write mode a ticked chip means the server is
      // written into that agent's own configuration, and the agents the variant
      // came from start ticked. In inject mode it means the plugin hands the
      // server to that agent's sessions instead, leaving the file alone.
      const mcpAgentChip = (server, target) => {
        const state = mcpStateOf(server, target)
        const locked = mcpBusy || state === 'unavailable'
          || (mcpMode !== 'inject' && (target.available === false || (state === 'conflict' && !mcpOverwrite)))
        const tag = state === 'unavailable' && mcpMode === 'inject' ? t('mcp.notLaunched')
          : (state === 'conflict' || state === 'unavailable' || state === 'disabled') ? mcpStateLabel(state)
          : null
        return h('label', {
          key: target.id,
          className: 'dshbb-mcpAgent',
          'data-mcp-cell': server.key + ':' + target.id,
          'data-mcp-state': state,
          title: mcpCellTitle(server, target),
        },
          h('input', {
            type: 'checkbox',
            className: 'dshbb-checkbox',
            'data-mcp-toggle': server.key + ':' + target.id,
            'data-mcp-target': target.id,
            'aria-label': server.id + ' · ' + target.label,
            checked: state === 'enabled',
            disabled: locked,
            onChange: (event) => changeMcpCell(server, target, event.target.checked),
          }),
          h('span', null, target.label),
          tag ? h('span', { className: 'dshbb-mcpAgentTag' }, tag) : null)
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
        className: 'dshbb-mcpSource',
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
      const mcpMoves = (id, index) => h('span', { className: 'dshbb-mcpMoves' },
        h('button', {
          type: 'button',
          className: 'dshbb-mcpMove',
          'data-mcp-up': id,
          'aria-label': t('models.moveUp'),
          title: t('models.moveUp'),
          disabled: mcpBusy || index <= 0,
          onClick: () => moveMcpGroup(index, -1),
        }, '\u2191'),
        h('button', {
          type: 'button',
          className: 'dshbb-mcpMove',
          'data-mcp-down': id,
          'aria-label': t('models.moveDown'),
          title: t('models.moveDown'),
          disabled: mcpBusy || index >= orderedMcpGroups.length - 1,
          onClick: () => moveMcpGroup(index, 1),
        }, '\u2193'))
      const mcpRow = (server, nested = false) => h('div', {
        key: server.key,
        className: nested ? 'dshbb-mcpVariant' : 'dshbb-mcpRow',
        'data-mcp-row': server.key,
        'data-mcp-id': server.id,
        'data-mcp-type': server.type,
      },
        h('div', { className: 'dshbb-mcpHead' },
          h('div', { className: 'dshbb-mcpHeadMain' },
            h('div', { className: 'dshbb-mcpTitleRow' },
              h('span', { className: 'dshbb-mcpName', 'data-mcp-name': server.id }, server.id),
              mcpSourceBadge(server.key, [server], 'data-mcp-source'),
              h('span', { className: 'dshbb-mcpMeta' },
                h('span', { 'data-mcp-type-label': server.type }, server.type),
                server.summary ? h('span', { 'data-mcp-summary': server.summary, 'data-mcp-description': 'true' }, server.summary) : null)),
            nested ? null : mcpToolsSection(server.id)),
          nested ? null : mcpMoves(server.id, orderedMcpGroups.findIndex((group) => group.id === server.id))),
        h('div', { className: 'dshbb-mcpAgents', 'data-mcp-agents': server.key },
          h('span', { className: 'dshbb-mcpTargetsLabel', 'data-mcp-targets-label': server.key },
            mcpMode === 'inject' ? t('mcp.targetsInject') : t('mcp.targetsWrite')),
          mcpVisibleTargets.map((target) => mcpAgentChip(server, target))))
      // Same-name variants share one collapsed card; a single variant is its own
      // card and stays open.
      const mcpGroup = (group, index) => {
        if (group.variants.length === 1) return mcpRow(group.variants[0])
        const open = mcpOpen[group.id] === true
        return h('div', { key: group.id, className: 'dshbb-mcpGroup', 'data-mcp-group': group.id },
          h('div', { className: 'dshbb-mcpGroupHead' },
            h('div', { className: 'dshbb-mcpGroupMain' },
              h('button', {
                type: 'button',
                className: 'dshbb-mcpGroupToggle',
                'data-mcp-group-toggle': group.id,
                'aria-expanded': open ? 'true' : 'false',
                onClick: () => setMcpOpen((current) => ({ ...current, [group.id]: !open })),
              },
                h('span', { className: 'dshbb-caret', 'data-open': open ? 'true' : 'false' }, '\u25b8'),
                h('span', { className: 'dshbb-mcpName', 'data-mcp-group-name': group.id }, group.id),
                mcpSourceBadge(group.id, group.variants, 'data-mcp-group-sources'),
                h('span', { className: 'dshbb-mcpCount', 'data-mcp-group-count': group.id },
                  t('mcp.definitions', { count: group.variants.length }))),
              mcpToolsSection(group.id, true)),
            mcpMoves(group.id, index)),
          open
            ? h('div', { className: 'dshbb-mcpGroupBody', 'data-mcp-group-body': group.id },
              group.variants.map((server) => mcpRow(server, true)))
            : null)
      }
      const mcpModeButton = (id, label) => h('button', {
        type: 'button',
        role: 'tab',
        className: 'dshbb-tab',
        'data-mcp-mode': id,
        'aria-selected': mcpMode === id ? 'true' : 'false',
        disabled: mcpBusy,
        onClick: () => setMcpMode(id),
      }, label)
      const mcpPane = h('div', { className: 'dshbb-group', 'data-mcp-tab': 'true' },
        h('div', { className: 'dshbb-header' },
          h('div', { className: 'dshbb-tabs', role: 'tablist' },
            mcpModeButton('inject', t('mcp.modeInject')),
            mcpModeButton('write', t('mcp.modeWrite'))),
          h('span', { className: 'dshbb-chip', 'data-mcp-count': 'true' },
            t('mcp.count', { count: mcpServers.length, targets: mcpVisibleTargets.length })),
          h('span', { style: { flex: 1 } }),
          mcpMode === 'inject' ? null : h('label', { className: 'dshbb-toggle', title: t('mcp.overwriteHint') },
            h('input', {
              type: 'checkbox',
              className: 'dshbb-checkbox',
              'data-mcp-overwrite': 'true',
              checked: mcpOverwrite,
              disabled: mcpBusy,
              onChange: (event) => setMcpOverwrite(event.target.checked),
            }),
            h('span', { className: 'dshbb-label' }, t('mcp.overwrite'))),
          button(t('mcp.refresh'), 'secondary', {
            'data-size': 'small',
            'data-mcp-refresh': 'true',
            disabled: mcpBusy || mcpStatus === 'loading',
            onClick: () => refreshMcp(),
          })),
        h('p', { className: 'dshbb-hint', 'data-mcp-scope-hint': mcpMode },
          t(mcpMode === 'inject' ? 'mcp.scopeHintInject' : 'mcp.scopeHintWrite')),
        mcpStatusText ? h('p', { role: 'status', className: 'dshbb-hint', 'data-mcp-status': mcpStatus }, mcpStatusText) : null,
        mcpError ? h('p', { role: 'alert', className: 'dshbb-notice', 'data-tone': 'error', 'data-mcp-error': 'true' }, mcpError) : null,
        h('div', { className: 'dshbb-mcpList', 'data-mcp-list': 'true' }, orderedMcpGroups.map((group, index) => mcpGroup(group, index))))

      const nativeSummary = h('div', { className: 'dshbb-statusRow' },
        h('span', { className: 'dshbb-chip' }, codexVersion ?? t('providers.versionUnknown')),
        h('span', { className: 'dshbb-chip', 'data-tone': codexAuthenticated ? 'ok' : 'warn' },
          codexAuthenticated ? t('providers.authenticated') : t('providers.anonymous')),
        h('span', { className: 'dshbb-path' }, codexStatus?.status?.home ?? ''))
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
        return card('status', t('providers.status'), h('div', { className: 'dshbb-agentStatus' },
          native && !check ? nativeSummary : h('div', { className: 'dshbb-statusRow' },
            h('span', {
              className: 'dshbb-chip',
              'data-agent-status': statusKey,
              'data-tone': agentStatusTone(statusKey),
            }, agentStatusLabel(statusKey)),
            check?.program?.found && check.program.version
              ? h('span', { className: 'dshbb-chip', 'data-agent-version': 'true' }, `${t('providers.version')} ${check.program.version}`)
              : null,
            check ? h('span', { className: 'dshbb-chip', 'data-agent-login-state': check.login?.state ?? 'unknown' },
              `${t('providers.signIn')}: ${loginStateLabel}`) : null,
            check?.at ? h('span', { className: 'dshbb-hint' }, t('providers.lastChecked', { time: formatTime(check.at) })) : null),
          h('div', { className: 'dshbb-agentActions' },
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
          update ? h('p', { role: 'status', className: 'dshbb-hint', 'data-agent-update-result': update.status }, updateText(update)) : null,
          notice ? h('p', { className: 'dshbb-hint', role: 'status', 'data-agent-notice': 'true' }, notice) : null,
          statusDetails.length > 0
            ? h('div', { className: 'dshbb-agentDetails' },
              statusDetails.map((line, index) => h('p', {
                key: String(index), className: 'dshbb-hint', 'data-agent-detail': 'true',
              }, line)))
            : null))
      }
      const codexPane = h('div', { className: 'dshbb-group', 'data-provider-pane': nativeId },
        statusCard(codexAgent, templateOf(codexAgent), `${codexCommand} login`),
        h('p', { className: 'dshbb-hint', 'data-codex-multi-hint': 'true' }, t('providers.codexMultiHint')),
        card('basics', t('providers.basics'), h('div', { className: 'dshbb-grid' },
          textField(t('providers.displayName'), codex.displayName, (value) => updateCodex({ displayName: value })),
          h('label', { className: 'dshbb-toggle' },
            h('span', { className: 'dshbb-field' },
              h('span', { className: 'dshbb-label' }, t('providers.usageAccess')),
              h('span', { className: 'dshbb-hint' }, t('providers.usageAccessHint'))),
            h('input', {
              type: 'checkbox',
              className: 'dshbb-checkbox',
              checked: codex.accountAccess,
              disabled: saving,
              onChange: (event) => updateCodex({ accountAccess: event.target.checked }),
            })))),
        card(`env:${nativeId}`, t('providers.environment'), h('div', { className: 'dshbb-group' },
          h('div', { className: 'dshbb-grid' },
            textField(t('settings.command'), codex.bin, (value) => updateCodex({ bin: value }), t('providers.codexBinHint'), codexCommand),
            textField(t('providers.home'), codex.home, (value) => updateCodex({ home: value }), t('providers.homeHint'), '~/.codex')),
          field(t('providers.isolated'), h('input', { value: '', disabled: true, placeholder: '—', className: 'dshbb-input' }), t('providers.isolatedHint')),
          areaField(t('providers.launchArgs'), codex.args, (value) => updateCodex({ args: value }), 2, t('providers.launchArgsHint')),
          areaField(t('settings.env'), codex.env, (value) => updateCodex({ env: value }), 3, t('providers.envHint'))),
        [codexCommand, codex.home.trim() || '~/.codex'].join(' · ')))

      const agentPane = agentIndex < 0
        ? h('p', { className: 'dshbb-hint' }, t('providers.select'))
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
          return h('div', { className: 'dshbb-group', 'data-provider-pane': agent.id },
            template ? h('div', { className: 'dshbb-agentTemplate', 'data-agent-template-info': template.id },
              h('div', { className: 'dshbb-agentTemplateHead' },
                h('span', { className: 'dshbb-chip' }, `${t('providers.template')}: ${template.name}`),
                template.installUrl
                  ? h('a', {
                    className: 'dshbb-link',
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
              templateDescription ? h('p', { className: 'dshbb-hint' }, templateDescription) : null,
              h('p', {
                className: 'dshbb-hint',
                'data-agent-account': template.account?.kind ?? 'shared',
                'data-agent-account-value': accountSelection?.value ?? 'default',
              }, `${t('providers.account')}: ${accountLabel}`),
              h('p', { className: 'dshbb-hint', 'data-agent-account-hint': 'true' }, accountHint),
              template.installCommand ? h('code', { className: 'dshbb-code' }, t('providers.installCommand', { command: template.installCommand })) : null,
              template.loginCommand ? h('p', { className: 'dshbb-hint' },
                isolatedLogin
                  ? t('providers.loginRunIsolated', { command: effectiveLogin })
                  : t('providers.loginRun', { command: effectiveLogin })) : null,
              template?.id === 'claude-code' ? h('p', { className: 'dshbb-hint' }, templateLoginHint) : null)
            : null,
            statusCard(agent, template, templateLoginHint),
            card('basics', t('providers.basics'), h('div', { className: 'dshbb-grid' },
              textField(t('settings.name'), agent.name, (value) => updateAgent(agentIndex, { name: value })),
              textField(t('settings.id'), agent.id, (value) => updateAgent(agentIndex, { id: value })),
              h('label', { className: 'dshbb-toggle', style: { gridColumn: '1 / -1' } },
                h('span', { className: 'dshbb-field' },
                  h('span', { className: 'dshbb-label' }, t('providers.enabled')),
                  h('span', { className: 'dshbb-hint' }, t('providers.enabledHint'))),
                h('input', {
                  type: 'checkbox',
                  className: 'dshbb-checkbox',
                  'data-agent-enabled': agent.id,
                  checked: agent.enabled !== false,
                  disabled: saving,
                  onChange: (event) => updateAgent(agentIndex, { enabled: event.target.checked }),
                })))),
            card(`env:${agent.id}`, t('providers.environment'), h('div', { className: 'dshbb-group' },
              textField(t('settings.command'), agent.command, (value) => updateAgent(agentIndex, { command: value }), t('providers.binHint')),
              areaField(t('settings.args'), textLines(agent.args), (value) => updateAgent(agentIndex, { args: parseLines(value) }), 2),
              areaField(t('settings.env'), Object.entries(agent.env ?? {}).map(([key, entry]) => `${key}=${entry}`).join('\n'),
                (value) => updateAgent(agentIndex, { env: parseEnv(value) }), 3),
              areaField(t('settings.models'), (agent.models ?? []).map((model) => [model.id, model.name ?? '', (model.reasoningEfforts ?? []).join(',')].join('|')).join('\n'),
                (value) => updateAgent(agentIndex, { models: parseModels(value) }), 3, t('providers.modelsHint'))),
            agent.command || '—'))
        })()

      const tabButton = (id, label) => h('button', {
        type: 'button',
        role: 'tab',
        className: 'dshbb-tab',
        'data-settings-tab': id,
        'aria-selected': tab === id ? 'true' : 'false',
        onClick: () => setTab(id),
      }, label)

      return h('section', {
        'data-backend-bridge-settings': tab,
        'data-mcp-active': tab === 'mcp' ? 'true' : 'false',
        className: `dshbb-section${tab === 'mcp' ? ' dshbb-section--mcp' : ''}`,
      },
        h('div', { className: 'dshbb-header' },
          h('h3', { className: 'dshbb-title' }, t(tab === 'mcp' ? 'mcp.title' : 'providers.title')),
          h('div', { className: 'dshbb-tabs', role: 'tablist' },
            tabButton('providers', t('providers.title')),
            tabButton('mcp', t('tabs.mcp'))),
          h('span', { style: { flex: 1 } }),
          tab === 'providers' && status === 'saved' ? h('span', { role: 'status', className: 'dshbb-notice', 'data-tone': 'success' }, t('settings.saved')) : null,
          tab === 'providers' && status === 'error' ? h('span', { role: 'alert', className: 'dshbb-notice', 'data-tone': 'error' }, t('settings.error')) : null,
          tab === 'providers' || dirty ? button(saving ? t('settings.saving') : t('settings.save'), 'primary', {
            // Always clickable while the namespace is writable: pressing it
            // without edits still writes the current values, which is how a
            // stale draft gets repaired.
            disabled: saving || !snapshot.writable,
            onClick: save,
          }) : null),
        h('p', { className: 'dshbb-intro' }, t(tab === 'mcp'
          ? (mcpMode === 'inject' ? 'mcp.injectHint' : 'mcp.hint')
          : 'providers.hint')),
        tab === 'mcp' ? mcpPane : h('div', { className: 'dshbb-group' },
          providerStrip,
          codex.enabled && nativeEdited ? h('p', { className: 'dshbb-hint', role: 'status' }, t('providers.saveFirst')) : null,
          activeId === nativeId ? codexPane : agentPane,
          modelsPane(activeId),
          card('blueprint-concurrency', t('graph.title'), h('div', { className: 'dshbb-grid' },
            field(t('graph.maxParallel'), h('select', {
              className: 'dshbb-input',
              'data-graph-max-parallel': 'true',
              disabled: saving,
              value: String(graphMaxParallel),
              onChange: (event) => {
                setGraphParallelEdited(true)
                mark(() => setGraphMaxParallel(Math.max(1, Math.min(8, Number(event.target.value) || 3))))
              },
            }, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => h('option', { key: n, value: String(n) }, String(n)))),
            t('graph.maxParallelHint'))), `${graphMaxParallel} / 8`)))
    }

    // Settings-panel row icon: one route forking into two providers.
    function BackendBridgeSettingsIcon(props) {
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

    // ── graph/layout.js ──
    // Pure contour-based compact tree layout + orthogonal/curved SVG edge routing +
    // drag drop-target & sibling displacement calculations for the delegation canvas.
    //
    // Zero DOM or React dependencies: directly unit-testable in Node and inlined
    // into `client.js` by `client-src/build.mjs`.

    const CARD_WIDTH = 248
    const CARD_HEIGHT = 116
    const ROOT_WIDTH = 220
    const ROOT_HEIGHT = 82
    const DEPTH_GAP = 64
    const CROSS_GAP = 28

    /** Card dimensions for a node id/kind. */
    function cardSizeOf(node) {
      if (node?.kind === 'root') return { w: ROOT_WIDTH, h: ROOT_HEIGHT }
      return { w: CARD_WIDTH, h: CARD_HEIGHT }
    }

    /**
     * Compute a compact, crossing-free hierarchical tree layout along a unified
     * depth/cross axis pair so both vertical (top-to-bottom) and horizontal
     * (left-to-right) layouts share one deterministic contour algorithm.
     *
     * Returns `{ positions: Map<id, {x,y,w,h,depth}>, width, height, treeEdges, depEdges, visibleIds }`.
     */
    function layoutBlueprint(nodes, layout = 'vertical') {
      const horizontal = layout === 'horizontal'
      const byId = new Map()
      const childrenOf = new Map()
      for (const node of nodes ?? []) {
        if (!node || node.archived) continue
        byId.set(node.id, node)
        childrenOf.set(node.id, [])
      }
      const roots = []
      for (const node of byId.values()) {
        const parent = node.parentId && byId.has(node.parentId) ? node.parentId : null
        if (parent && parent !== node.id) {
          childrenOf.get(parent).push(node)
        } else {
          roots.push(node)
        }
      }
      const sortSiblings = (list) => list.sort((a, b) => {
        if (a.id === 'N0') return -1
        if (b.id === 'N0') return 1
        return (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0)
      })
      sortSiblings(roots)
      for (const list of childrenOf.values()) sortSiblings(list)

      const spanOf = (node) => {
        const size = cardSizeOf(node)
        return horizontal ? { depth: size.w, cross: size.h } : { depth: size.h, cross: size.w }
      }

      // Recursive contour calculation: each subtree returns:
      //   - `contour`: Array<{ lo, hi }> relative to subtree's cross origin, indexed by relative depth
      //   - `rel`: Map<nodeId, { depthOffset, crossOffset }>
      const buildSubtree = (node, visibleSet) => {
        visibleSet.add(node.id)
        const span = spanOf(node)
        const half = span.cross / 2
        const kids = node.collapsed ? [] : (childrenOf.get(node.id) ?? [])
        if (kids.length === 0) {
          return {
            contour: [{ lo: -half, hi: half }],
            rel: new Map([[node.id, { depthOffset: 0, crossOffset: 0 }]]),
          }
        }

        const childTrees = kids.map((child) => buildSubtree(child, visibleSet))
        const placedCross = []
        /** Merged contour of placed children, indexed by child-local depth (0 = direct child). */
        const merged = []

        for (let i = 0; i < childTrees.length; i++) {
          const ct = childTrees[i]
          let shift = 0
          if (i > 0) {
            let required = -Infinity
            const overlap = Math.min(merged.length, ct.contour.length)
            for (let d = 0; d < overlap; d++) {
              const need = merged[d].hi + CROSS_GAP - ct.contour[d].lo
              if (need > required) required = need
            }
            shift = Number.isFinite(required) ? required : (merged[0]?.hi ?? 0) + CROSS_GAP - (ct.contour[0]?.lo ?? 0)
          }
          placedCross.push(shift)
          for (let d = 0; d < ct.contour.length; d++) {
            const seg = { lo: ct.contour[d].lo + shift, hi: ct.contour[d].hi + shift }
            if (d < merged.length) {
              merged[d].lo = Math.min(merged[d].lo, seg.lo)
              merged[d].hi = Math.max(merged[d].hi, seg.hi)
            } else {
              merged.push(seg)
            }
          }
        }

        // Center parent over the midpoint between its first and last direct children.
        const center = (placedCross[0] + placedCross[placedCross.length - 1]) / 2
        const rel = new Map([[node.id, { depthOffset: 0, crossOffset: 0 }]])
        const depthStep = span.depth + DEPTH_GAP
        for (let i = 0; i < childTrees.length; i++) {
          const childShift = placedCross[i] - center
          for (const [id, pos] of childTrees[i].rel) {
            rel.set(id, {
              depthOffset: pos.depthOffset + depthStep,
              crossOffset: pos.crossOffset + childShift,
            })
          }
        }
        const contour = [
          { lo: -half, hi: half },
          ...merged.map((seg) => ({ lo: seg.lo - center, hi: seg.hi - center })),
        ]
        return { contour, rel }
      }

      const visibleIds = new Set()
      const positions = new Map()
      let forestCursor = 0
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity

      for (const root of roots) {
        const tree = buildSubtree(root, visibleIds)
        const minCross = Math.min(...tree.contour.map((seg) => seg.lo))
        const maxCross = Math.max(...tree.contour.map((seg) => seg.hi))
        const offsetCross = forestCursor - minCross
        forestCursor = offsetCross + maxCross + CROSS_GAP * 2

        for (const [id, relPos] of tree.rel) {
          const node = byId.get(id)
          const size = cardSizeOf(node)
          const cx = horizontal ? relPos.depthOffset + size.w / 2 : relPos.crossOffset + offsetCross
          const cy = horizontal ? relPos.crossOffset + offsetCross : relPos.depthOffset + size.h / 2
          const x = Math.round(cx - size.w / 2)
          const y = Math.round(cy - size.h / 2)
          positions.set(id, { x, y, w: size.w, h: size.h, cx: x + size.w / 2, cy: y + size.h / 2 })
          if (x < minX) minX = x
          if (y < minY) minY = y
          if (x + size.w > maxX) maxX = x + size.w
          if (y + size.h > maxY) maxY = y + size.h
        }
      }

      // Normalize coordinates so the canvas starts at a tidy positive margin.
      const pad = 48
      if (positions.size > 0) {
        const dx = pad - minX
        const dy = pad - minY
        for (const box of positions.values()) {
          box.x += dx
          box.y += dy
          box.cx += dx
          box.cy += dy
        }
        maxX += dx + pad
        maxY += dy + pad
      } else {
        maxX = 640
        maxY = 360
      }

      const treeEdges = []
      const depEdges = []
      for (const id of visibleIds) {
        const node = byId.get(id)
        const toBox = positions.get(id)
        if (!node || !toBox) continue
        if (node.parentId && visibleIds.has(node.parentId)) {
          const fromBox = positions.get(node.parentId)
          const parentDep = (node.deps ?? []).find((dep) => dep.from === node.parentId)
          treeEdges.push({
            id: `tree:${node.parentId}->${id}`,
            from: node.parentId,
            to: id,
            mode: parentDep?.mode ?? 'brief',
            hasExplicitDep: Boolean(parentDep),
            d: orthogonalTreePath(fromBox, toBox, horizontal),
          })
        }
        for (const dep of node.deps ?? []) {
          if (!dep?.from || dep.from === node.parentId || !visibleIds.has(dep.from)) continue
          const fromBox = positions.get(dep.from)
          if (!fromBox) continue
          depEdges.push({
            id: `dep:${dep.from}->${id}`,
            from: dep.from,
            to: id,
            mode: dep.mode === 'full' ? 'full' : 'brief',
            d: curvedDepPath(fromBox, toBox, horizontal),
          })
        }
      }

      return {
        positions,
        width: Math.max(480, Math.round(maxX)),
        height: Math.max(320, Math.round(maxY)),
        treeEdges,
        depEdges,
        visibleIds,
      }
    }

    /** Crisp rounded orthogonal path connecting parent card to child card. */
    function orthogonalTreePath(from, to, horizontal = false) {
      if (horizontal) {
        const x1 = from.x + from.w
        const y1 = from.cy
        const x2 = to.x
        const y2 = to.cy
        const midX = Math.round((x1 + x2) / 2)
        return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
      }
      const x1 = from.cx
      const y1 = from.y + from.h
      const x2 = to.cx
      const y2 = to.y
      const midY = Math.round((y1 + y2) / 2)
      return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`
    }

    /** Smooth cubic Bezier arc for cross-branch DAG dependency edges. */
    function curvedDepPath(from, to, horizontal = false) {
      if (horizontal) {
        const x1 = from.x + from.w
        const y1 = from.cy
        const x2 = to.x
        const y2 = to.cy
        const span = Math.max(40, Math.abs(x2 - x1) * 0.45)
        return `M ${x1} ${y1} C ${x1 + span} ${y1}, ${x2 - span} ${y2}, ${x2} ${y2}`
      }
      const x1 = from.cx
      const y1 = from.y + from.h
      const x2 = to.cx
      const y2 = to.y
      const span = Math.max(40, Math.abs(y2 - y1) * 0.45)
      return `M ${x1} ${y1} C ${x1} ${y1 + span}, ${x2} ${y2 - span}, ${x2} ${y2}`
    }

    /**
     * Given a dragged node's scene coordinates `(px, py)`, find the drop target
     * (either re-parenting onto a card or reordering among siblings).
     */
    function resolveDropTarget(dragNodeId, px, py, nodes, positions, layout = 'vertical') {
      if (!dragNodeId || dragNodeId === 'N0') return null
      const byId = new Map((nodes ?? []).map((n) => [n.id, n]))
      const isDescendant = (candidateId) => {
        let cursor = candidateId
        const seen = new Set()
        while (cursor && !seen.has(cursor)) {
          if (cursor === dragNodeId) return true
          seen.add(cursor)
          cursor = byId.get(cursor)?.parentId ?? null
        }
        return false
      }
      for (const [id, box] of positions.entries()) {
        if (id === dragNodeId || isDescendant(id)) continue
        if (px >= box.x - 10 && px <= box.x + box.w + 10 && py >= box.y - 10 && py <= box.y + box.h + 10) {
          return { kind: 'reparent', parentId: id, box }
        }
      }
      // Check sibling slot insertion near the dragged node's current parent row/column.
      const dragged = byId.get(dragNodeId)
      if (!dragged?.parentId) return null
      const siblings = (nodes ?? [])
        .filter((n) => !n.archived && n.parentId === dragged.parentId && n.id !== dragNodeId && positions.has(n.id))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      if (siblings.length === 0) return null
      const horizontal = layout === 'horizontal'
      let order = siblings.length
      for (let i = 0; i < siblings.length; i++) {
        const box = positions.get(siblings[i].id)
        const coord = horizontal ? py : px
        const mid = horizontal ? box.cy : box.cx
        if (coord < mid) { order = i; break }
      }
      return { kind: 'reorder', parentId: dragged.parentId, order }
    }

    /** Compute pan/zoom transform that fits the whole blueprint comfortably in a viewport. */
    function fitViewport(graphWidth, graphHeight, viewWidth, viewHeight) {
      const vw = Math.max(320, viewWidth || 800)
      const vh = Math.max(240, viewHeight || 520)
      const scale = Math.max(0.35, Math.min(1.05, Math.min((vw - 40) / Math.max(1, graphWidth), (vh - 40) / Math.max(1, graphHeight))))
      const tx = Math.round((vw - graphWidth * scale) / 2)
      const ty = Math.round(Math.max(16, (vh - graphHeight * scale) / 2))
      return { tx, ty, zoom: Math.round(scale * 100) / 100 }
    }

    // ── graph/styles.js ──
    // Stylesheet for the visual delegation blueprint, injected once into <head>.
    // Uses DSH `--dsw-alias-*` semantic tokens so light and dark themes stay native.

    const GRAPH_STYLE_ID = 'dsh-demiurge-graph-styles'
    const GRAPH_CSS = `
    .dshbg-root {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 360px;
      width: 100%;
      background: var(--dsw-alias-bg-base, transparent);
      color: var(--dsw-alias-label-primary, inherit);
      font-size: 13px;
      position: relative;
      overflow: hidden;
      user-select: none;
    }
    .dshbg-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.04));
      z-index: 4;
    }
    .dshbg-title {
      font-weight: 650;
      font-size: 13px;
      margin-right: 4px;
    }
    .dshbg-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 500;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.26));
      color: var(--dsw-alias-label-secondary, #64748b);
      background: var(--dsw-alias-bg-base, transparent);
    }
    .dshbg-pill[data-tone="ok"] { color: #16a34a; border-color: rgba(22,163,74,.38); }
    .dshbg-pill[data-tone="run"] { color: #2563eb; border-color: rgba(37,99,235,.4); }
    .dshbg-pill[data-tone="warn"] { color: #d97706; border-color: rgba(217,119,6,.45); }
    .dshbg-pill[data-tone="err"] { color: #dc2626; border-color: rgba(220,38,38,.45); }
    .dshbg-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 9px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
      background: var(--dsw-alias-bg-base, transparent);
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      line-height: 1.3;
      cursor: pointer;
    }
    .dshbg-btn:hover:not(:disabled) {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));
    }
    .dshbg-btn:disabled { opacity: .48; cursor: default; }
    .dshbg-btn[data-variant="primary"] {
      background: var(--dsw-alias-brand-primary, #2563eb);
      border-color: transparent;
      color: #fff;
    }
    .dshbg-btn[data-variant="primary"]:hover:not(:disabled) { opacity: .92; }
    .dshbg-btn[data-variant="danger"] {
      color: #dc2626;
      border-color: rgba(220,38,38,.35);
    }
    .dshbg-body {
      flex: 1;
      min-height: 0;
      display: flex;
      position: relative;
      overflow: hidden;
    }
    .dshbg-viewport {
      flex: 1;
      min-width: 0;
      height: 100%;
      position: relative;
      overflow: hidden;
      cursor: grab;
      background-image: radial-gradient(var(--dsw-alias-border-l4, rgba(127,127,127,.22)) 1px, transparent 1px);
      background-size: 20px 20px;
    }
    .dshbg-viewport[data-panning="true"] { cursor: grabbing; }
    /* Two-layer pan/scale split: pan translates with will-change, scene scales without
       forcing an independent raster layer so macOS WebKit text stays crisp at any zoom. */
    .dshbg-pan {
      position: absolute;
      left: 0;
      top: 0;
      will-change: transform;
      transform-origin: 0 0;
    }
    .dshbg-scene {
      position: relative;
      transform-origin: 0 0;
    }
    .dshbg-edges {
      position: absolute;
      left: 0;
      top: 0;
      overflow: visible;
      pointer-events: none;
    }
    .dshbg-edge {
      fill: none;
      stroke: var(--dsw-alias-border-l2, rgba(127,127,127,.55));
      stroke-width: 1.6;
      pointer-events: stroke;
      cursor: pointer;
    }
    .dshbg-edge[data-mode="brief"] { stroke-dasharray: 5 4; }
    .dshbg-edge[data-mode="full"] { stroke-width: 2.1; stroke: var(--dsw-alias-brand-primary, #2563eb); }
    .dshbg-edge[data-kind="dep"] { opacity: .68; }
    .dshbg-edge[data-highlight="true"] { opacity: 1; stroke: var(--dsw-alias-brand-primary, #2563eb); stroke-width: 2.4; }
    .dshbg-card {
      position: absolute;
      box-sizing: border-box;
      border-radius: 11px;
      border: 1.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
      background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-base, #fff));
      padding: 9px 11px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      cursor: pointer;
      box-shadow: 0 2px 10px rgba(0,0,0,.06);
      transition: left .24s ease, top .24s ease, border-color .15s ease, box-shadow .15s ease;
    }
    .dshbg-card[data-dragging="true"] {
      transition: none;
      opacity: .88;
      z-index: 20;
      box-shadow: 0 10px 28px rgba(0,0,0,.18);
    }
    .dshbg-card[data-selected="true"] {
      border-color: var(--dsw-alias-brand-primary, #2563eb);
      box-shadow: 0 0 0 2px rgba(37,99,235,.22);
    }
    .dshbg-card[data-drop-target="true"] {
      border-color: #16a34a;
      box-shadow: 0 0 0 3px rgba(22,163,74,.28);
    }
    .dshbg-card[data-kind="root"] {
      background: var(--dsw-alias-bg-module-platform, rgba(37,99,235,.06));
      border-style: solid;
    }
    .dshbg-card[data-status="running"] { border-color: #2563eb; }
    .dshbg-card[data-status="waiting_user"] { border-color: #d97706; }
    .dshbg-card[data-status="completed"] { border-color: rgba(22,163,74,.65); }
    .dshbg-card[data-status="failed"] { border-color: rgba(220,38,38,.75); }
    .dshbg-cardHead {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .dshbg-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      flex: none;
      background: #94a3b8;
    }
    .dshbg-dot[data-status="running"] { background: #2563eb; animation: dshbg-pulse 1.4s ease-in-out infinite; }
    .dshbg-dot[data-status="waiting_deps"] { background: #0284c7; }
    .dshbg-dot[data-status="waiting_user"] { background: #d97706; }
    .dshbg-dot[data-status="completed"] { background: #16a34a; }
    .dshbg-dot[data-status="failed"] { background: #dc2626; }
    .dshbg-dot[data-status="paused"] { background: #64748b; }
    @keyframes dshbg-pulse {
      0%, 100% { background-color: #2563eb; }
      50% { background-color: #93c5fd; }
    }
    .dshbg-cardId {
      font-family: var(--ds-font-family-code, ui-monospace, monospace);
      font-size: 11px;
      color: var(--dsw-alias-label-tertiary, #94a3b8);
      flex: none;
    }
    .dshbg-cardTitle {
      font-weight: 620;
      font-size: 12.5px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
    }
    .dshbg-cardMeta {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      font-size: 11px;
      color: var(--dsw-alias-label-secondary, #64748b);
    }
    .dshbg-tag {
      padding: 1px 6px;
      border-radius: 5px;
      font-size: 10.5px;
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.12));
      color: var(--dsw-alias-label-secondary, #64748b);
      max-width: 140px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .dshbg-cardSummary {
      font-size: 11.5px;
      line-height: 1.38;
      color: var(--dsw-alias-label-secondary, #64748b);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-word;
    }
    .dshbg-addChild {
      position: absolute;
      right: -11px;
      bottom: -11px;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.4));
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, inherit);
      font-size: 14px;
      line-height: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      opacity: 0;
      transition: opacity .15s ease;
    }
    .dshbg-card:hover .dshbg-addChild,
    .dshbg-card[data-selected="true"] .dshbg-addChild { opacity: 1; }
    .dshbg-inboxBadge {
      position: absolute;
      top: -8px;
      right: 8px;
      padding: 1px 7px;
      border-radius: 999px;
      background: #d97706;
      color: #fff;
      font-size: 10.5px;
      font-weight: 600;
    }
    .dshbg-proposals {
      position: absolute;
      left: 12px;
      bottom: 12px;
      max-width: min(460px, calc(100% - 24px));
      max-height: 46%;
      overflow: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      z-index: 6;
    }
    .dshbg-proposalCard {
      border: 1.5px dashed var(--dsw-alias-brand-primary, #2563eb);
      border-radius: 10px;
      padding: 10px 12px;
      background: var(--dsw-alias-bg-base, #fff);
      box-shadow: 0 6px 20px rgba(0,0,0,.12);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .dshbg-drawer {
      width: 330px;
      max-width: 48%;
      border-left: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
      background: var(--dsw-alias-bg-base, #fff);
      display: flex;
      flex-direction: column;
      overflow: auto;
      padding: 12px;
      gap: 10px;
      user-select: text;
      z-index: 5;
    }
    .dshbg-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .dshbg-label {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--dsw-alias-label-secondary, #64748b);
    }
    .dshbg-input, .dshbg-select, .dshbg-textarea {
      width: 100%;
      box-sizing: border-box;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.32));
      background: var(--dsw-alias-bg-module-platform, transparent);
      color: var(--dsw-alias-label-primary, inherit);
      padding: 5px 8px;
      font: inherit;
      font-size: 12px;
    }
    .dshbg-textarea { resize: vertical; min-height: 68px; line-height: 1.45; }
    .dshbg-pre {
      margin: 0;
      padding: 8px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.05));
      font-family: var(--ds-font-family-code, ui-monospace, monospace);
      font-size: 11px;
      line-height: 1.45;
      max-height: 220px;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .dshbg-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    `

    function ensureGraphStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(GRAPH_STYLE_ID)) return
      const style = document.createElement('style')
      style.id = GRAPH_STYLE_ID
      style.textContent = GRAPH_CSS
      document.head.appendChild(style)
    }

    // ── graph/store.js ──
    // Incremental browser store for one session's visual delegation blueprint.
    //
    // Features:
    //   - Native SSE subscription (`/api/backend-bridge/graph/stream`) with exponential
    //     backoff reconnect & `sinceRev` resume; no high-frequency polling
    //   - rAF-batched `DeltaBatcher` (inspired by Agent-Parliaments) so parallel
    //     agent streaming updates flush at most once per animation frame
    //   - Gesture-yield coordinator (inspired by dsh-talk-map): defers non-urgent
    //     snapshot merges while the user is actively panning, zooming, or dragging
    //   - Visibility-aware pause/resume so hidden tabs consume near-zero resources

    const EMPTY_GRAPH_STATE = {
      status: 'idle',
      error: '',
      graph: null,
      streamPreviews: {},
      streamActivities: {},
      outputCache: {},
    }

    const graphStores = new Map()

    // Shared passive gesture tracker: while the user is interacting with the canvas,
    // snapshot merges wait until 240ms after the last pointer/wheel event.
    let lastGestureAt = 0
    let gestureInstalled = false
    const gestureFlushers = new Set()
    let gestureTimer = null

    function markCanvasGesture() {
      lastGestureAt = Date.now()
      if (gestureTimer) clearTimeout(gestureTimer)
      gestureTimer = setTimeout(() => {
        gestureTimer = null
        for (const fn of [...gestureFlushers]) fn()
      }, 240)
    }

    function isGestureActive() {
      return Date.now() - lastGestureAt < 220
    }

    function ensureGestureListeners() {
      if (gestureInstalled || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
      gestureInstalled = true
      // Only mark gestures when pointer/wheel interacts with our canvas viewport.
      const onEvent = (event) => {
        if (event?.target?.closest?.('.dshbg-viewport')) markCanvasGesture()
      }
      window.addEventListener('wheel', onEvent, { passive: true })
      window.addEventListener('pointermove', (event) => {
        if (event.buttons > 0) onEvent(event)
      }, { passive: true })
    }

    function getGraphStore(sessionId) {
      const key = String(sessionId ?? '').trim()
      let store = graphStores.get(key)
      if (store) return store

      let state = { ...EMPTY_GRAPH_STATE }
      const listeners = new Set()
      let es = null
      let reconnectTimer = null
      let reconnectDelay = 1000
      let pendingSnapshot = null
      let pendingDeltas = new Map()
      let rafId = null
      let visHandler = null

      const emit = () => {
        for (const listener of [...listeners]) listener()
      }

      const applySnapshot = (graph) => {
        if (!graph || typeof graph !== 'object') return
        if (state.graph && Number(graph.rev) < Number(state.graph.rev)) return
        // Clear stream previews for nodes that are no longer running.
        const nextPreviews = { ...state.streamPreviews }
        const nextActivities = { ...state.streamActivities }
        for (const node of graph.nodes ?? []) {
          if (node.status !== 'running') {
            delete nextPreviews[node.id]
            delete nextActivities[node.id]
          }
        }
        state = {
          ...state,
          status: 'ready',
          error: '',
          graph,
          streamPreviews: nextPreviews,
          streamActivities: nextActivities,
        }
        emit()
      }

      const flushDeferred = () => {
        if (pendingSnapshot && !isGestureActive()) {
          const snap = pendingSnapshot
          pendingSnapshot = null
          applySnapshot(snap)
        }
      }

      const scheduleDeltaFlush = () => {
        if (rafId !== null) return
        const run = () => {
          rafId = null
          if (pendingDeltas.size === 0) return
          const nextPreviews = { ...state.streamPreviews }
          const nextActivities = { ...state.streamActivities }
          for (const [nodeId, delta] of pendingDeltas.entries()) {
            if (typeof delta.preview === 'string') nextPreviews[nodeId] = delta.preview
            if (typeof delta.activity === 'string') nextActivities[nodeId] = delta.activity
          }
          pendingDeltas = new Map()
          state = { ...state, streamPreviews: nextPreviews, streamActivities: nextActivities }
          emit()
        }
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          rafId = window.requestAnimationFrame(run)
        } else {
          rafId = setTimeout(run, 16)
        }
      }

      const fetchSnapshot = async () => {
        if (!key || typeof window === 'undefined' || typeof window.fetch !== 'function') return
        if (state.status === 'idle') {
          state = { ...state, status: 'loading' }
          emit()
        }
        try {
          const response = await window.fetch(`/api/backend-bridge/graph?sessionId=${encodeURIComponent(key)}`, {
            cache: 'no-store',
            credentials: 'same-origin',
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          applySnapshot(payload)
        } catch (error) {
          state = { ...state, status: state.graph ? 'ready' : 'error', error: String(error?.message ?? error) }
          emit()
        }
      }

      const closeStream = () => {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
        if (es) { try { es.close() } catch { /* ignore */ } es = null }
      }

      const openStream = () => {
        if (!key || listeners.size === 0) return
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
        if (typeof window === 'undefined' || typeof window.EventSource !== 'function') {
          void fetchSnapshot()
          return
        }
        closeStream()
        const sinceRev = state.graph?.rev ?? 0
        const url = `/api/backend-bridge/graph/stream?sessionId=${encodeURIComponent(key)}&sinceRev=${sinceRev}`
        const source = new window.EventSource(url, { withCredentials: true })
        es = source
        source.addEventListener('snapshot', (event) => {
          reconnectDelay = 1000
          try {
            const parsed = JSON.parse(event.data)
            if (isGestureActive()) pendingSnapshot = parsed
            else applySnapshot(parsed)
          } catch { /* ignore malformed frame */ }
        })
        source.addEventListener('delta', (event) => {
          try {
            const parsed = JSON.parse(event.data)
            for (const item of parsed?.items ?? []) {
              if (!item?.nodeId) continue
              const prev = pendingDeltas.get(item.nodeId) ?? {}
              pendingDeltas.set(item.nodeId, { ...prev, ...item })
            }
            scheduleDeltaFlush()
          } catch { /* ignore */ }
        })
        source.addEventListener('ready', () => {
          reconnectDelay = 1000
          if (!state.graph) void fetchSnapshot()
        })
        source.onerror = () => {
          if (es !== source) return
          closeStream()
          if (listeners.size === 0) return
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null
            openStream()
          }, reconnectDelay)
          reconnectDelay = Math.min(15_000, reconnectDelay * 2)
        }
      }

      const post = async (path, body) => {
        const response = await window.fetch(path, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId: key, ...body }),
        })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok || payload?.ok === false) {
          throw new Error(payload?.error || `HTTP ${response.status}`)
        }
        if (payload?.graph) applySnapshot(payload.graph)
        return payload
      }

      const loadOutput = async (nodeId, v) => {
        const cacheKey = `${nodeId}:v${v || 0}`
        const response = await window.fetch(
          `/api/backend-bridge/graph/output?sessionId=${encodeURIComponent(key)}&nodeId=${encodeURIComponent(nodeId)}&v=${Number(v) || 0}`,
          { cache: 'no-store', credentials: 'same-origin' },
        )
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload?.error || `HTTP ${response.status}`)
        state = {
          ...state,
          outputCache: { ...state.outputCache, [cacheKey]: payload },
        }
        emit()
        return payload
      }

      store = {
        getSnapshot: () => state,
        subscribe(listener) {
          ensureGestureListeners()
          listeners.add(listener)
          gestureFlushers.add(flushDeferred)
          if (listeners.size === 1) {
            if (!state.graph) void fetchSnapshot()
            openStream()
            if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
              visHandler = () => {
                if (document.visibilityState === 'hidden') closeStream()
                else { void fetchSnapshot(); openStream() }
              }
              document.addEventListener('visibilitychange', visHandler)
            }
          }
          return () => {
            listeners.delete(listener)
            if (listeners.size === 0) {
              gestureFlushers.delete(flushDeferred)
              closeStream()
              if (visHandler && typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', visHandler)
                visHandler = null
              }
            }
          }
        },
        refresh: fetchSnapshot,
        mutateNode: (body) => post('/api/backend-bridge/graph/node', body),
        run: (body) => post('/api/backend-bridge/graph/run', body),
        resolveProposal: (body) => post('/api/backend-bridge/graph/proposal', body),
        sendNote: (body) => post('/api/backend-bridge/graph/note', body),
        answerInbox: (body) => post('/api/backend-bridge/graph/inbox', body),
        loadOutput,
      }
      graphStores.set(key, store)
      return store
    }

    // ── graph/tool-card.js ──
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

    function BlueprintToolCard(props = {}) {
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

    // ── graph/canvas.js ──
    // Visual delegation blueprint canvas (Blueprint-style interactive task tree +
    // DAG dependency edges + gray proposal approval + human inbox + continuable chat).

    const GRAPH_TAB_ID = 'dsh-demiurge:blueprint'
    const GRAPH_TAB_KIND = 'demiurge-blueprint'

    const STATUS_TONE = {
      idle: undefined,
      waiting_deps: 'run',
      running: 'run',
      waiting_user: 'warn',
      paused: undefined,
      completed: 'ok',
      failed: 'err',
    }

    function formatElapsed(startedAt, endedAt) {
      if (!Number.isFinite(startedAt)) return ''
      const end = Number.isFinite(endedAt) ? endedAt : Date.now()
      const sec = Math.max(0, Math.round((end - startedAt) / 100) / 10)
      return sec >= 60 ? `${Math.floor(sec / 60)}m${Math.round(sec % 60)}s` : `${sec}s`
    }

    function subagentChatUri(parentSessionId, childSessionId) {
      const query = new URLSearchParams({ parent: parentSessionId, mode: 'continuable' })
      return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId)}?${query}`
    }

    function BlueprintHeaderAction(props = {}) {
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const store = sessionId ? getGraphStore(sessionId) : null
      const snap = useSyncExternalStore(
        (listener) => (store ? store.subscribe(listener) : () => {}),
        () => (store ? store.getSnapshot() : EMPTY_GRAPH_STATE),
        () => EMPTY_GRAPH_STATE,
      )
      const stats = snap.graph?.stats
      const running = stats?.running ?? 0
      const total = stats?.total ?? 0
      const pending = (stats?.pendingProposals ?? 0) + (stats?.pendingInbox ?? 0)
      const openAside = typeof props.openAside === 'function' ? props.openAside : null
      if (!openAside) return null

      return h('button', {
        type: 'button',
        'data-demiurge-blueprint-trigger': 'true',
        title: t('graph.openAsideHint'),
        onClick: (event) => { event.stopPropagation(); openAside(sessionId) },
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '3px 8px',
          borderRadius: 7,
          border: '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3))',
          background: pending > 0 ? 'rgba(217,119,6,.12)' : (running > 0 ? 'rgba(37,99,235,.12)' : 'transparent'),
          color: pending > 0 ? '#d97706' : (running > 0 ? '#2563eb' : 'var(--dsw-alias-label-secondary, inherit)'),
          fontSize: 12,
          cursor: 'pointer',
        },
      },
      h('span', null, t('graph.tabLabel')),
      total > 0 ? h('span', { style: { fontWeight: 600 } }, running > 0 ? `${running}/${total}` : String(total)) : null,
      pending > 0 ? h('span', {
        style: {
          padding: '0 5px',
          borderRadius: 999,
          background: '#d97706',
          color: '#fff',
          fontSize: 10.5,
          fontWeight: 650,
        },
      }, String(pending)) : null)
    }

    const BaseComponent = React.Component ?? class {}
    class BlueprintErrorBoundary extends BaseComponent {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      componentDidCatch(error) {
        try {
          void window.fetch('/api/backend-bridge/client-error', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              seat: 'demiurge-blueprint',
              message: String(error?.message ?? error).slice(0, 600),
              stack: String(error?.stack ?? '').slice(0, 1200),
            }),
          }).catch(() => {})
        } catch { /* ignore reporting errors */ }
      }
      render() {
        if (this.state.error) {
          return h('div', {
            className: 'dshbg-root',
            role: 'alert',
            style: { padding: 16, gap: 10, justifyContent: 'center', alignItems: 'center' },
          },
          h('p', { style: { margin: 0, color: '#dc2626', fontSize: 13 } },
            `委派图谱渲染异常：${String(this.state.error?.message ?? this.state.error)}`),
          h('button', {
            type: 'button',
            className: 'dshbg-btn',
            onClick: () => this.setState({ error: null }),
          }, '重试'))
        }
        return this.props.children
      }
    }

    function DelegationBlueprintView(props = {}) {
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const compact = props.compact === true
      const openNativeChat = typeof props.openNativeChat === 'function' ? props.openNativeChat : null

      useEffect(() => { ensureGraphStyles() }, [])

      const store = sessionId ? getGraphStore(sessionId) : null
      const state = useSyncExternalStore(
        (listener) => (store ? store.subscribe(listener) : () => {}),
        () => (store ? store.getSnapshot() : EMPTY_GRAPH_STATE),
        () => EMPTY_GRAPH_STATE,
      )

      const [selectedId, setSelectedId] = useState('N0')
      const [viewport, setViewport] = useState({ tx: 28, ty: 24, zoom: 1 })
      const [panning, setPanning] = useState(false)
      const [dragState, setDragState] = useState(null) // { nodeId, x, y, drop }
      const [notice, setNotice] = useState('')
      const [busyOp, setBusyOp] = useState('')
      const [showArchive, setShowArchive] = useState(false)
      const [routes, setRoutes] = useState([])
      const [editDraft, setEditDraft] = useState(null)
      const [followUpText, setFollowUpText] = useState('')
      const [noteTarget, setNoteTarget] = useState('')
      const [noteText, setNoteText] = useState('')
      const [noteWantReply, setNoteWantReply] = useState(true)
      const [inboxDrafts, setInboxDrafts] = useState({})
      const [newDepFrom, setNewDepFrom] = useState('')
      const [newDepMode, setNewDepMode] = useState('brief')

      const viewportRef = useRef(null)
      const panStartRef = useRef(null)
      const fittedSessionRef = useRef('')

      // Load available Demiurge routes (Codex + ACP + DSH) once for route dropdowns.
      useEffect(() => {
        if (typeof window === 'undefined' || typeof window.fetch !== 'function') return undefined
        let cancelled = false
        window.fetch('/api/backend-bridge/agents', { cache: 'no-store', credentials: 'same-origin' })
          .then((res) => (res.ok ? res.json() : null))
          .then((payload) => {
            if (cancelled || !payload) return
            const list = [{ id: 'dsh', engine: 'dsh', label: t('graph.engine.dsh'), models: [] }]
            for (const agent of payload.agents ?? []) {
              if (!agent?.provider) continue
              list.push({
                id: agent.provider,
                engine: agent.provider === payload.nativeProviderId ? 'codex-native' : 'acp',
                label: agent.label || agent.provider,
                models: Array.isArray(agent.models) ? agent.models : [],
              })
            }
            setRoutes(list)
          })
          .catch(() => {})
        return () => { cancelled = true }
      }, [])

      const graph = state.graph
      const nodes = graph?.nodes ?? []
      const layoutMode = graph?.layout ?? 'vertical'
      const layout = layoutBlueprint(nodes, layoutMode)

      const selectedNode = nodes.find((node) => node.id === selectedId) ?? nodes[0] ?? null

      // Sync editor draft when selection changes.
      useEffect(() => {
        if (!selectedNode || selectedNode.kind === 'root') {
          setEditDraft(null)
          return
        }
        setEditDraft({
          id: selectedNode.id,
          title: selectedNode.title ?? '',
          brief: selectedNode.brief ?? '',
          prompt: selectedNode.prompt ?? '',
          providerId: selectedNode.route?.providerId ?? 'dsh',
          engine: selectedNode.route?.engine ?? 'dsh',
          model: selectedNode.route?.model ?? '',
          inheritContext: selectedNode.route?.inheritContext === true,
        })
      }, [selectedNode?.id, selectedNode?.updatedAt])

      // Auto-fit once per opened session.
      useEffect(() => {
        if (!graph || fittedSessionRef.current === sessionId) return
        fittedSessionRef.current = sessionId
        const rect = viewportRef.current?.getBoundingClientRect?.()
        if (rect && rect.width > 0 && rect.height > 0) {
          setViewport(fitViewport(layout.width, layout.height, rect.width, rect.height))
        }
      }, [sessionId, Boolean(graph)])

      // Load full output on demand when selecting a finished node.
      useEffect(() => {
        if (!store || !selectedNode || selectedNode.kind === 'root' || !selectedNode.activeVersion) return
        const cacheKey = `${selectedNode.id}:v${selectedNode.activeVersion}`
        if (!state.outputCache[cacheKey]) {
          void store.loadOutput(selectedNode.id, selectedNode.activeVersion).catch(() => {})
        }
      }, [sessionId, selectedNode?.id, selectedNode?.activeVersion, selectedNode?.status])

      if (!sessionId) {
        return h('div', { className: 'dshbg-root', style: { padding: 16 } },
          h('p', { className: 'dshbg-label' }, t('graph.noSession')))
      }

      const runAction = async (label, fn) => {
        setBusyOp(label)
        setNotice('')
        try {
          await fn()
        } catch (error) {
          setNotice(String(error?.message ?? error))
        } finally {
          setBusyOp('')
        }
      }

      const handleFit = () => {
        const rect = viewportRef.current?.getBoundingClientRect?.()
        setViewport(fitViewport(layout.width, layout.height, rect?.width ?? 800, rect?.height ?? 520))
      }

      const handleWheel = (event) => {
        if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) > 0) {
          event.preventDefault?.()
          const factor = event.deltaY < 0 ? 1.09 : 0.92
          setViewport((cur) => {
            const nextZoom = Math.max(0.25, Math.min(1.8, Math.round(cur.zoom * factor * 100) / 100))
            return { ...cur, zoom: nextZoom }
          })
        }
      }

      const handleViewportPointerDown = (event) => {
        if (event.button !== 0) return
        if (event.target?.closest?.('.dshbg-card') || event.target?.closest?.('.dshbg-proposals')) return
        setPanning(true)
        panStartRef.current = { x: event.clientX, y: event.clientY, tx: viewport.tx, ty: viewport.ty }
      }

      const handleViewportPointerMove = (event) => {
        const start = panStartRef.current
        if (start) {
          const nextTx = Math.round(start.tx + (event.clientX - start.x))
          const nextTy = Math.round(start.ty + (event.clientY - start.y))
          setViewport((cur) => ({ ...cur, tx: nextTx, ty: nextTy }))
          return
        }
        if (dragState) {
          const rect = viewportRef.current?.getBoundingClientRect?.()
          if (!rect) return
          const sx = (event.clientX - rect.left - viewport.tx) / viewport.zoom
          const sy = (event.clientY - rect.top - viewport.ty) / viewport.zoom
          const moved = Math.hypot(sx - dragState.startX, sy - dragState.startY)
          if (!dragState.active && moved < 6) return
          const drop = resolveDropTarget(dragState.nodeId, sx, sy, nodes, layout.positions, layoutMode)
          setDragState({ ...dragState, active: true, x: sx, y: sy, drop })
        }
      }

      const handleViewportPointerUp = () => {
        if (panStartRef.current) {
          panStartRef.current = null
          setPanning(false)
        }
        if (dragState) {
          const { nodeId, drop, active } = dragState
          setDragState(null)
          if (active && drop && store) {
            if (drop.kind === 'reparent') {
              void runAction('move', () => store.mutateNode({ action: 'move', nodeId, parentId: drop.parentId }))
            } else if (drop.kind === 'reorder') {
              void runAction('move', () => store.mutateNode({ action: 'move', nodeId, parentId: drop.parentId, order: drop.order }))
            }
          }
        }
      }

      const addChildUnder = (parentId) => {
        if (!store) return
        void runAction('add', async () => {
          const res = await store.mutateNode({
            action: 'add',
            node: {
              parentId,
              title: t('graph.newTaskTitle'),
              brief: '',
              prompt: '',
              route: { engine: 'dsh', providerId: 'dsh', model: null, inheritContext: false },
              deps: parentId === 'N0' ? [{ from: 'N0', mode: 'brief', order: 0 }] : [{ from: parentId, mode: 'brief', order: 0 }],
            },
          })
          if (res?.result?.id) setSelectedId(res.result.id)
        })
      }

      const saveDraft = () => {
        if (!store || !editDraft) return
        const routeEntry = routes.find((item) => item.id === editDraft.providerId)
        void runAction('save', () => store.mutateNode({
          action: 'update',
          nodeId: editDraft.id,
          patch: {
            title: editDraft.title,
            brief: editDraft.brief,
            prompt: editDraft.prompt,
            route: {
              engine: routeEntry?.engine ?? editDraft.engine ?? 'dsh',
              providerId: editDraft.providerId || 'dsh',
              model: editDraft.model || null,
              inheritContext: editDraft.inheritContext === true,
            },
          },
        }))
      }

      const toggleEdgeMode = (edge) => {
        if (!store) return
        const nextMode = edge.mode === 'full' ? 'brief' : 'full'
        void runAction('dep', () => store.mutateNode({
          action: 'dep-set',
          nodeId: edge.to,
          from: edge.from,
          mode: nextMode,
        }))
      }

      const stats = graph?.stats ?? { total: 0, running: 0, completed: 0, failed: 0, pendingProposals: 0, pendingInbox: 0, concurrency: { running: 0, limit: 3 } }
      const statusLabelOf = (status) => t(`graph.status.${status}`)
      const engineLabelOf = (route) => {
        if (!route || route.engine === 'dsh') return 'DSH'
        if (route.engine === 'codex-native') return 'Codex'
        return route.providerId || 'ACP'
      }

      const routeModels = (providerId) => routes.find((item) => item.id === providerId)?.models ?? []
      const selectedInbox = (graph?.inbox ?? []).filter((item) => item.nodeId === selectedNode?.id && item.status === 'pending')
      const selectedOutputKey = selectedNode?.activeVersion ? `${selectedNode.id}:v${selectedNode.activeVersion}` : ''
      const selectedOutput = selectedOutputKey ? state.outputCache[selectedOutputKey] : null

      return h('section', { className: 'dshbg-root', 'data-demiurge-blueprint': sessionId },
        // ── Toolbar ──
        h('div', { className: 'dshbg-toolbar' },
          h('span', { className: 'dshbg-title' }, t('graph.title')),
          h('span', { className: 'dshbg-pill', 'data-tone': stats.running > 0 ? 'run' : undefined },
            `${t('graph.concurrency')}: ${stats.concurrency?.running ?? stats.running}/${stats.concurrency?.limit ?? 3}`),
          stats.completed > 0 ? h('span', { className: 'dshbg-pill', 'data-tone': 'ok' }, `${t('graph.status.completed')} ${stats.completed}`) : null,
          stats.pendingInbox > 0 ? h('span', { className: 'dshbg-pill', 'data-tone': 'warn' }, `${t('graph.inbox')} ${stats.pendingInbox}`) : null,
          h('span', { style: { flex: 1 } }),
          h('button', {
            type: 'button',
            className: 'dshbg-btn',
            'data-variant': 'primary',
            'data-graph-run-all': 'true',
            disabled: Boolean(busyOp) || stats.total === 0,
            onClick: () => { void runAction('frontier', () => store.run({ action: 'frontier', rootNodeId: 'N0' })) },
          }, t('graph.runAll')),
          h('button', {
            type: 'button',
            className: 'dshbg-btn',
            'data-graph-add-root-child': 'true',
            disabled: Boolean(busyOp),
            onClick: () => addChildUnder(selectedNode?.id ?? 'N0'),
          }, `+ ${t('graph.addNode')}`),
          h('button', {
            type: 'button',
            className: 'dshbg-btn',
            'data-graph-layout': layoutMode,
            onClick: () => { void runAction('layout', () => store.mutateNode({ action: 'layout', layout: layoutMode === 'vertical' ? 'horizontal' : 'vertical' })) },
          }, layoutMode === 'vertical' ? t('graph.layoutHorizontal') : t('graph.layoutVertical')),
          h('button', {
            type: 'button',
            className: 'dshbg-btn',
            onClick: handleFit,
          }, `${Math.round(viewport.zoom * 100)}%`),
          (graph?.archivedNodes?.length ?? 0) > 0 ? h('button', {
            type: 'button',
            className: 'dshbg-btn',
            onClick: () => setShowArchive((v) => !v),
          }, `${t('graph.trash')} (${graph.archivedNodes.length})`) : null),

        notice ? h('div', {
          role: 'alert',
          style: { padding: '5px 12px', fontSize: 12, color: '#dc2626', borderBottom: '1px solid rgba(220,38,38,.25)' },
        }, notice) : null,

        // ── Main body: Canvas + Inspector drawer ──
        h('div', { className: 'dshbg-body' },
          h('div', {
            ref: viewportRef,
            className: 'dshbg-viewport',
            'data-panning': panning ? 'true' : 'false',
            onWheel: handleWheel,
            onPointerDown: handleViewportPointerDown,
            onPointerMove: handleViewportPointerMove,
            onPointerUp: handleViewportPointerUp,
            onPointerLeave: handleViewportPointerUp,
          },
          // Two-layer pan/scale scene
          h('div', {
            className: 'dshbg-pan',
            style: { transform: `translate3d(${viewport.tx}px, ${viewport.ty}px, 0)` },
          },
          h('div', {
            className: 'dshbg-scene',
            style: { width: layout.width, height: layout.height, transform: `scale(${viewport.zoom})` },
          },
          // SVG edge layer
          h('svg', { className: 'dshbg-edges', width: layout.width, height: layout.height },
            layout.treeEdges.map((edge) => h('path', {
              key: edge.id,
              d: edge.d,
              className: 'dshbg-edge',
              'data-kind': 'tree',
              'data-mode': edge.mode,
              'data-highlight': (edge.from === selectedId || edge.to === selectedId) ? 'true' : 'false',
              onClick: (event) => { event.stopPropagation(); toggleEdgeMode(edge) },
            }, h('title', null, edge.mode === 'full' ? t('graph.edgeFullHint') : t('graph.edgeBriefHint')))),
            layout.depEdges.map((edge) => h('path', {
              key: edge.id,
              d: edge.d,
              className: 'dshbg-edge',
              'data-kind': 'dep',
              'data-mode': edge.mode,
              'data-highlight': (edge.from === selectedId || edge.to === selectedId) ? 'true' : 'false',
              onClick: (event) => { event.stopPropagation(); toggleEdgeMode(edge) },
            }, h('title', null, `${edge.from} → ${edge.to} · ${edge.mode === 'full' ? t('graph.edgeFullHint') : t('graph.edgeBriefHint')}`)))),

          // Node cards layer
          nodes.filter((node) => layout.positions.has(node.id)).map((node) => {
            const box = layout.positions.get(node.id)
            const isDragging = dragState?.active === true && dragState?.nodeId === node.id
            const isDropTarget = dragState?.active === true && dragState?.drop?.kind === 'reparent' && dragState.drop.parentId === node.id
            const preview = state.streamPreviews[node.id] || node.latestSummary || node.brief || ''
            const activity = state.streamActivities[node.id] || node.activity || ''
            const elapsed = formatElapsed(node.startedAt, node.endedAt)
            return h('div', {
              key: node.id,
              className: 'dshbg-card',
              'data-node-id': node.id,
              'data-kind': node.kind,
              'data-status': node.status,
              'data-selected': selectedNode?.id === node.id ? 'true' : 'false',
              'data-dragging': isDragging ? 'true' : 'false',
              'data-drop-target': isDropTarget ? 'true' : 'false',
              style: {
                left: isDragging ? Math.round(dragState.x - box.w / 2) : box.x,
                top: isDragging ? Math.round(dragState.y - box.h / 2) : box.y,
                width: box.w,
                minHeight: box.h,
              },
              onClick: (event) => { event.stopPropagation(); setSelectedId(node.id) },
              onDoubleClick: (event) => {
                event.stopPropagation()
                if (node.route?.engine === 'dsh' && node.childSessionId && openNativeChat) {
                  openNativeChat(subagentChatUri(sessionId, node.childSessionId))
                }
              },
              onPointerDown: (event) => {
                if (node.kind === 'root' || event.button !== 0 || event.target?.closest?.('button')) return
                event.stopPropagation()
                setSelectedId(node.id)
                setDragState({ nodeId: node.id, active: false, startX: box.cx, startY: box.cy, x: box.cx, y: box.cy, drop: null })
              },
            },
            node.pendingInboxCount > 0 ? h('span', { className: 'dshbg-inboxBadge' }, `${t('graph.waitingShort')} ${node.pendingInboxCount}`) : null,
            h('div', { className: 'dshbg-cardHead' },
              h('span', { className: 'dshbg-dot', 'data-status': node.status }),
              h('span', { className: 'dshbg-cardId' }, node.id),
              h('span', { className: 'dshbg-cardTitle', title: node.title }, node.title),
              node.flag === 1 ? h('span', { style: { color: '#d97706' } }, '★') : null,
              node.flag === 2 ? h('span', { style: { color: '#dc2626' } }, '!') : null),
            h('div', { className: 'dshbg-cardMeta' },
              h('span', { className: 'dshbg-tag' }, engineLabelOf(node.route)),
              node.route?.model ? h('span', { className: 'dshbg-tag' }, node.route.model) : null,
              node.kind !== 'root' ? h('span', null, statusLabelOf(node.status)) : null,
              node.versionCount > 1 ? h('span', null, `v${node.activeVersion}/${node.versionCount}`) : null,
              elapsed ? h('span', { style: { marginLeft: 'auto' } }, elapsed) : null),
            (activity || preview) ? h('div', { className: 'dshbg-cardSummary' }, activity ? `${activity} · ${preview}` : preview) : null,
            h('button', {
              type: 'button',
              className: 'dshbg-addChild',
              title: t('graph.addChild'),
              'aria-label': t('graph.addChild'),
              onClick: (event) => { event.stopPropagation(); addChildUnder(node.id) },
            }, '+'))
          }))),

          // Pending AI proposals (gray preview overlay)
          (graph?.proposals?.length ?? 0) > 0 ? h('div', { className: 'dshbg-proposals', 'data-graph-proposals': 'true' },
            graph.proposals.map((proposal) => h('div', { key: proposal.id, className: 'dshbg-proposalCard' },
              h('div', { className: 'dshbg-row' },
                h('strong', { style: { fontSize: 12.5 } }, `${proposal.id} · ${proposal.title}`),
                h('span', { className: 'dshbg-pill', 'data-tone': 'warn', style: { marginLeft: 'auto' } }, t('graph.proposalPending'))),
              h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11.5, color: 'var(--dsw-alias-label-secondary, #64748b)' } },
                (proposal.ops ?? []).map((op, index) => h('div', { key: op.key || index },
                  `• [${op.action}] ${op.title} (${op.route?.providerId ?? 'dsh'}${op.route?.model ? '/' + op.route.model : ''})`))),
              h('div', { className: 'dshbg-row' },
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': 'primary',
                  disabled: Boolean(busyOp),
                  onClick: () => { void runAction('confirm', () => store.resolveProposal({ action: 'confirm', proposalId: proposal.id, runNow: true })) },
                }, t('graph.proposalConfirmRun')),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  disabled: Boolean(busyOp),
                  onClick: () => { void runAction('confirm', () => store.resolveProposal({ action: 'confirm', proposalId: proposal.id, runNow: false })) },
                }, t('graph.proposalConfirm')),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': 'danger',
                  disabled: Boolean(busyOp),
                  onClick: () => { void runAction('retract', () => store.resolveProposal({ action: 'retract', proposalId: proposal.id })) },
                }, t('graph.proposalRetract')))))) : null),

          // ── Right Inspector Drawer ──
          !compact && selectedNode ? h('aside', { className: 'dshbg-drawer', 'data-graph-inspector': selectedNode.id },
            h('div', { className: 'dshbg-row' },
              h('strong', { style: { fontSize: 13 } }, `${selectedNode.id} · ${selectedNode.title}`),
              h('span', { className: 'dshbg-pill', 'data-tone': STATUS_TONE[selectedNode.status], style: { marginLeft: 'auto' } },
                selectedNode.kind === 'root' ? t('graph.rootLabel') : statusLabelOf(selectedNode.status))),

            // Action bar for task nodes
            selectedNode.kind !== 'root' ? h('div', { className: 'dshbg-row' },
              selectedNode.status === 'running' || selectedNode.status === 'waiting_deps'
                ? h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': 'danger',
                  disabled: Boolean(busyOp),
                  onClick: () => { void runAction('stop', () => store.run({ action: 'stop', nodeId: selectedNode.id })) },
                }, t('graph.stop'))
                : h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': 'primary',
                  disabled: Boolean(busyOp),
                  onClick: () => { void runAction('start', () => store.run({ action: 'start', nodeId: selectedNode.id, force: true })) },
                }, selectedNode.versionCount > 0 ? t('graph.resume') : t('graph.start')),
              selectedNode.versionCount > 0 && selectedNode.status !== 'running'
                ? h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  disabled: Boolean(busyOp),
                  onClick: () => { void runAction('rerun', () => store.run({ action: 'rerun', nodeId: selectedNode.id, force: true })) },
                }, t('graph.newVersion'))
                : null,
              selectedNode.route?.engine === 'dsh' && selectedNode.childSessionId && openNativeChat
                ? h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  onClick: () => openNativeChat(subagentChatUri(sessionId, selectedNode.childSessionId)),
                }, t('graph.openChat'))
                : null,
              h('button', {
                type: 'button',
                className: 'dshbg-btn',
                'data-variant': 'danger',
                style: { marginLeft: 'auto' },
                disabled: Boolean(busyOp),
                onClick: () => {
                  void runAction('archive', async () => {
                    await store.mutateNode({ action: 'archive', nodeId: selectedNode.id })
                    setSelectedId('N0')
                  })
                },
              }, t('graph.delete'))) : null,

            // Pending inbox items for this node
            selectedInbox.length > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 8, border: '1px solid rgba(217,119,6,.4)', background: 'rgba(217,119,6,.06)' } },
              h('span', { className: 'dshbg-label', style: { color: '#d97706' } }, t('graph.inboxPending')),
              selectedInbox.map((item) => h('div', { key: item.id, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                h('div', { style: { fontSize: 12 } }, item.text),
                h('div', { className: 'dshbg-row' },
                  h('input', {
                    className: 'dshbg-input',
                    style: { flex: 1 },
                    placeholder: t('graph.inboxReplyPlaceholder'),
                    value: inboxDrafts[item.id] ?? '',
                    onChange: (event) => setInboxDrafts((cur) => ({ ...cur, [item.id]: event.target.value })),
                  }),
                  h('button', {
                    type: 'button',
                    className: 'dshbg-btn',
                    'data-variant': 'primary',
                    disabled: !(inboxDrafts[item.id] ?? '').trim() || Boolean(busyOp),
                    onClick: () => {
                      const ans = (inboxDrafts[item.id] ?? '').trim()
                      void runAction('inbox', async () => {
                        await store.answerInbox({ inboxId: item.id, answer: ans })
                        setInboxDrafts((cur) => ({ ...cur, [item.id]: '' }))
                      })
                    },
                  }, t('graph.reply')))))) : null,

            // Node editor fields
            editDraft ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
              h('label', { className: 'dshbg-field' },
                h('span', { className: 'dshbg-label' }, t('graph.fieldTitle')),
                h('input', {
                  className: 'dshbg-input',
                  value: editDraft.title,
                  onChange: (event) => setEditDraft({ ...editDraft, title: event.target.value }),
                })),
              h('label', { className: 'dshbg-field' },
                h('span', { className: 'dshbg-label' }, t('graph.fieldRoute')),
                h('select', {
                  className: 'dshbg-select',
                  value: editDraft.providerId,
                  onChange: (event) => {
                    const nextId = event.target.value
                    const found = routes.find((r) => r.id === nextId)
                    setEditDraft({ ...editDraft, providerId: nextId, engine: found?.engine ?? 'dsh', model: '' })
                  },
                },
                (routes.length > 0 ? routes : [{ id: 'dsh', label: 'DSH' }]).map((route) => h('option', { key: route.id, value: route.id }, route.label)))),
              routeModels(editDraft.providerId).length > 0 ? h('label', { className: 'dshbg-field' },
                h('span', { className: 'dshbg-label' }, t('graph.fieldModel')),
                h('select', {
                  className: 'dshbg-select',
                  value: editDraft.model,
                  onChange: (event) => setEditDraft({ ...editDraft, model: event.target.value }),
                },
                h('option', { value: '' }, t('agents.default')),
                routeModels(editDraft.providerId).map((m) => h('option', { key: m.id, value: m.id }, m.name || m.id)))) : null,
              h('label', { className: 'dshbg-field' },
                h('span', { className: 'dshbg-label' }, t('graph.fieldPrompt')),
                h('textarea', {
                  className: 'dshbg-textarea',
                  value: editDraft.prompt,
                  onChange: (event) => setEditDraft({ ...editDraft, prompt: event.target.value }),
                })),
              h('div', { className: 'dshbg-row' },
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  disabled: Boolean(busyOp),
                  onClick: saveDraft,
                }, t('settings.save')),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  onClick: () => { void runAction('flag', () => store.mutateNode({ action: 'update', nodeId: selectedNode.id, patch: { flag: ((selectedNode.flag ?? 0) + 1) % 3 } })) },
                }, t('graph.toggleFlag')))) : null,

            // Dependency edges editor
            selectedNode.kind !== 'root' ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5 } },
              h('span', { className: 'dshbg-label' }, t('graph.deps')),
              (selectedNode.deps ?? []).map((dep) => h('div', { key: dep.from, className: 'dshbg-row', style: { fontSize: 12 } },
                h('span', null, `${dep.from} (${dep.mode === 'full' ? t('graph.modeFull') : t('graph.modeBrief')})`),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  onClick: () => { void runAction('dep', () => store.mutateNode({ action: 'dep-set', nodeId: selectedNode.id, from: dep.from, mode: dep.mode === 'full' ? 'brief' : 'full' })) },
                }, t('graph.switchMode')),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': 'danger',
                  onClick: () => { void runAction('dep', () => store.mutateNode({ action: 'dep-remove', nodeId: selectedNode.id, from: dep.from })) },
                }, '×'))),
              h('div', { className: 'dshbg-row' },
                h('select', {
                  className: 'dshbg-select',
                  style: { flex: 1 },
                  value: newDepFrom,
                  onChange: (event) => setNewDepFrom(event.target.value),
                },
                h('option', { value: '' }, t('graph.addDepPlaceholder')),
                nodes.filter((n) => n.id !== selectedNode.id).map((n) => h('option', { key: n.id, value: n.id }, `${n.id} · ${n.title}`))),
                h('select', {
                  className: 'dshbg-select',
                  style: { width: 84 },
                  value: newDepMode,
                  onChange: (event) => setNewDepMode(event.target.value),
                },
                h('option', { value: 'brief' }, t('graph.modeBrief')),
                h('option', { value: 'full' }, t('graph.modeFull'))),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  disabled: !newDepFrom || Boolean(busyOp),
                  onClick: () => {
                    void runAction('dep', async () => {
                      await store.mutateNode({ action: 'dep-set', nodeId: selectedNode.id, from: newDepFrom, mode: newDepMode })
                      setNewDepFrom('')
                    })
                  },
                }, '+'))) : null,

            // Version selector + output preview + continuable follow-up
            selectedNode.kind !== 'root' && selectedNode.versionCount > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
              h('div', { className: 'dshbg-row' },
                h('span', { className: 'dshbg-label' }, t('graph.versions')),
                (selectedNode.versions ?? []).map((ver) => h('button', {
                  key: ver.v,
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': ver.v === selectedNode.activeVersion ? 'primary' : undefined,
                  onClick: () => { void runAction('ver', () => store.mutateNode({ action: 'version', nodeId: selectedNode.id, v: ver.v })) },
                }, `v${ver.v}`))),
              selectedNode.latestError ? h('pre', { className: 'dshbg-pre', style: { color: '#dc2626' } }, selectedNode.latestError) : null,
              h('pre', { className: 'dshbg-pre' },
                state.streamPreviews[selectedNode.id] || selectedOutput?.output || selectedNode.latestSummary || t('graph.noOutput')),
              h('div', { className: 'dshbg-row' },
                h('input', {
                  className: 'dshbg-input',
                  style: { flex: 1 },
                  placeholder: t('graph.followUpPlaceholder'),
                  value: followUpText,
                  onChange: (event) => setFollowUpText(event.target.value),
                }),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  'data-variant': 'primary',
                  disabled: !followUpText.trim() || Boolean(busyOp),
                  onClick: () => {
                    const text = followUpText.trim()
                    void runAction('followup', async () => {
                      await store.run({ action: 'followup', nodeId: selectedNode.id, text })
                      setFollowUpText('')
                    })
                  },
                }, t('graph.send')))) : null,

            // Cross-node pass note
            nodes.length > 2 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2))', paddingTop: 8 } },
              h('span', { className: 'dshbg-label' }, t('graph.passNote')),
              h('div', { className: 'dshbg-row' },
                h('select', {
                  className: 'dshbg-select',
                  style: { flex: 1 },
                  value: noteTarget,
                  onChange: (event) => setNoteTarget(event.target.value),
                },
                h('option', { value: '' }, t('graph.noteTargetPlaceholder')),
                nodes.filter((n) => n.kind !== 'root' && n.id !== selectedNode.id).map((n) => h('option', { key: n.id, value: n.id }, `${n.id} · ${n.title}`))),
                h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5 } },
                  h('input', { type: 'checkbox', checked: noteWantReply, onChange: (event) => setNoteWantReply(event.target.checked) }),
                  t('graph.wantReply'))),
              h('div', { className: 'dshbg-row' },
                h('input', {
                  className: 'dshbg-input',
                  style: { flex: 1 },
                  placeholder: t('graph.notePlaceholder'),
                  value: noteText,
                  onChange: (event) => setNoteText(event.target.value),
                }),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  disabled: !noteTarget || !noteText.trim() || Boolean(busyOp),
                  onClick: () => {
                    const text = noteText.trim()
                    void runAction('note', async () => {
                      await store.sendNote({ from: selectedNode.id, to: noteTarget, text, reply: noteWantReply })
                      setNoteText('')
                    })
                  },
                }, t('graph.sendNote')))) : null,

            // Trash restore drawer
            showArchive && (graph?.archivedNodes?.length ?? 0) > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5, borderTop: '1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.2))', paddingTop: 8 } },
              h('span', { className: 'dshbg-label' }, t('graph.trash')),
              graph.archivedNodes.map((item) => h('div', { key: item.id, className: 'dshbg-row', style: { fontSize: 12 } },
                h('span', { style: { flex: 1 } }, `${item.id} · ${item.title}`),
                h('button', {
                  type: 'button',
                  className: 'dshbg-btn',
                  onClick: () => { void runAction('restore', () => store.mutateNode({ action: 'restore', nodeId: item.id })) },
                }, t('graph.restore'))))) : null) : null))
    }

    // ── workspace-graph/styles.js ──
    // Stylesheet for Workspace Graph v2 (project-scoped multi-agent session canvas).
    // Reuses DSH `--dsw-alias-*` tokens so light and dark themes blend natively.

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
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border-bottom: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.04));
      z-index: 6;
    }
    .dshwg-select {
      height: 28px;
      padding: 0 8px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
      background: var(--dsw-alias-bg-base, transparent);
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      max-width: 240px;
    }
    .dshwg-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 28px;
      padding: 0 9px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
      background: var(--dsw-alias-bg-base, transparent);
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
      white-space: nowrap;
    }
    .dshwg-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.1)); }
    .dshwg-btn[data-variant="primary"] {
      background: var(--dsw-alias-button-primary-bg, #2563eb);
      color: var(--dsw-alias-button-primary-text, #fff);
      border-color: transparent;
    }
    .dshwg-btn[data-variant="primary"]:hover { opacity: .92; }
    .dshwg-btn[data-active="true"] {
      border-color: #2563eb;
      color: #2563eb;
      background: rgba(37,99,235,.08);
    }
    .dshwg-btn[data-size="xs"] { height: 22px; padding: 0 7px; font-size: 11px; border-radius: 5px; }
    .dshwg-btn:disabled { opacity: .5; cursor: not-allowed; }
    .dshwg-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.26));
      color: var(--dsw-alias-label-secondary, #64748b);
      background: var(--dsw-alias-bg-base, transparent);
    }
    .dshwg-pill[data-tone="run"] { color: #2563eb; border-color: rgba(37,99,235,.4); background: rgba(37,99,235,.07); }
    .dshwg-pill[data-tone="warn"] { color: #d97706; border-color: rgba(217,119,6,.45); background: rgba(217,119,6,.08); }
    .dshwg-pill[data-tone="ok"] { color: #16a34a; border-color: rgba(22,163,74,.4); background: rgba(22,163,74,.07); }
    .dshwg-pill[data-tone="ext"] { color: #7c3aed; border-color: rgba(124,58,237,.38); background: rgba(124,58,237,.08); }
    .dshwg-body {
      flex: 1;
      min-height: 0;
      display: flex;
      position: relative;
    }
    .dshwg-viewport {
      flex: 1;
      min-width: 0;
      min-height: 0;
      position: relative;
      overflow: hidden;
      cursor: grab;
      background-image: radial-gradient(var(--dsw-alias-border-l4, rgba(127,127,127,.22)) 1px, transparent 1px);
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
    .dshwg-group {
      position: absolute;
      border-radius: 14px;
      border: 1.5px dashed rgba(37,99,235,.32);
      background: rgba(37,99,235,.03);
      pointer-events: none;
    }
    .dshwg-group-label {
      position: absolute;
      top: -11px;
      left: 12px;
      padding: 1px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      color: #2563eb;
      background: var(--dsw-alias-bg-base, #fff);
      border: 1px solid rgba(37,99,235,.32);
    }
    .dshwg-node {
      position: absolute;
      width: 248px;
      border-radius: 12px;
      border: 1.5px solid var(--dsw-alias-border-l3, rgba(127,127,127,.28));
      background: var(--dsw-alias-bg-base, #fff);
      box-shadow: 0 2px 10px rgba(0,0,0,.06);
      padding: 10px 11px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      cursor: pointer;
      transition: border-color .14s ease, box-shadow .14s ease;
    }
    .dshwg-node:hover { border-color: rgba(37,99,235,.55); }
    .dshwg-node[data-selected="true"] {
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37,99,235,.18), 0 6px 18px rgba(0,0,0,.1);
    }
    .dshwg-node[data-current="true"] {
      border-color: #16a34a;
      box-shadow: 0 0 0 2px rgba(22,163,74,.18), 0 6px 18px rgba(0,0,0,.09);
    }
    .dshwg-node[data-external="true"] {
      border-style: dashed;
      border-color: rgba(124,58,237,.55);
    }
    .dshwg-node-head {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .dshwg-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
      background: #94a3b8;
    }
    .dshwg-dot[data-status="running"] { background: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.22); }
    .dshwg-dot[data-status="idle"] { background: #16a34a; }
    .dshwg-dot[data-status="error"] { background: #dc2626; }
    .dshwg-node-title {
      flex: 1;
      min-width: 0;
      font-weight: 600;
      font-size: 12.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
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
      align-items: center;
      gap: 4px;
      padding-top: 4px;
      border-top: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.16));
    }
    .dshwg-port {
      position: absolute;
      top: 56px;
      width: 14px;
      height: 14px;
      box-sizing: border-box;
      border-radius: 50%;
      transform: translateY(-50%);
      background: var(--dsw-alias-bg-base, #fff);
      border: 2px solid #2563eb;
      cursor: crosshair;
      z-index: 3;
      transition: transform .12s ease, background .12s ease;
    }
    .dshwg-port:hover { transform: translateY(-50%) scale(1.22); background: #2563eb; }
    .dshwg-port[data-side="left"] { left: -7px; }
    .dshwg-port[data-side="right"] { right: -7px; }
    .dshwg-edge-pill {
      position: absolute;
      transform: translate(-50%, -50%);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      z-index: 4;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.32));
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, inherit);
      box-shadow: 0 1px 6px rgba(0,0,0,.09);
      white-space: nowrap;
    }
    .dshwg-edge-pill[data-mode="full"] {
      border-color: #2563eb;
      background: #2563eb;
      color: #fff;
    }
    .dshwg-edge-pill[data-state="stale"] {
      border-color: #d97706;
    }
    .dshwg-edge-pill-act {
      border: none;
      background: transparent;
      color: inherit;
      cursor: pointer;
      font-size: 11px;
      padding: 0 2px;
      line-height: 1;
      opacity: .85;
    }
    .dshwg-edge-pill-act:hover { opacity: 1; transform: scale(1.15); }
    .dshwg-turns-rail {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed var(--dsw-alias-border-l4, rgba(127,127,127,.26));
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
      gap: 5px;
      padding: 4px 6px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
      background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.05));
      font-size: 11px;
      line-height: 1.35;
    }
    .dshwg-turn-chip[data-picked="true"] {
      border-color: #2563eb;
      background: rgba(37,99,235,.09);
    }
    .dshwg-inspector {
      width: 286px;
      flex-shrink: 0;
      border-left: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
      background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.03));
      padding: 12px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      user-select: text;
    }
    .dshwg-inspector h4 { margin: 0; font-size: 13px; font-weight: 650; }
    .dshwg-field { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; }
    .dshwg-field label { color: var(--dsw-alias-label-secondary, #64748b); font-weight: 500; }
    .dshwg-input, .dshwg-textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, inherit);
      font: inherit;
      font-size: 12px;
    }
    .dshwg-textarea { min-height: 68px; resize: vertical; }
    .dshwg-pre {
      margin: 0;
      padding: 8px;
      border-radius: 7px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.22));
      background: var(--dsw-alias-bg-base, #fff);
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
      gap: 6px;
      padding: 8px 12px;
      border-radius: 12px;
      border: 1.5px solid #2563eb;
      background: var(--dsw-alias-bg-base, #fff);
      box-shadow: 0 8px 28px rgba(0,0,0,.16);
      z-index: 8;
      max-width: 92%;
    }
    .dshwg-modal-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(15,23,42,.38);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 20;
      padding: 16px;
    }
    .dshwg-modal {
      width: min(560px, 96%);
      max-height: 86%;
      overflow-y: auto;
      border-radius: 14px;
      border: 1px solid var(--dsw-alias-border-l3, rgba(127,127,127,.3));
      background: var(--dsw-alias-bg-base, #fff);
      color: var(--dsw-alias-label-primary, #111827);
      padding: 16px;
      box-shadow: 0 18px 48px rgba(0,0,0,.22);
      display: flex;
      flex-direction: column;
      gap: 10px;
      user-select: text;
    }
    .dshwg-modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .dshwg-modal-head h3 { margin: 0; font-size: 14px; font-weight: 650; }
    .dshwg-list-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 9px;
      border-radius: 8px;
      border: 1px solid var(--dsw-alias-border-l4, rgba(127,127,127,.24));
      background: var(--dsw-alias-bg-module-platform, rgba(127,127,127,.04));
    }
    .dshwg-toast {
      position: absolute;
      top: 52px;
      left: 50%;
      transform: translateX(-50%);
      padding: 5px 12px;
      border-radius: 999px;
      background: #1e293b;
      color: #fff;
      font-size: 12px;
      box-shadow: 0 4px 16px rgba(0,0,0,.2);
      z-index: 25;
      pointer-events: none;
    }
    .dshwg-empty {
      padding: 28px;
      text-align: center;
      color: var(--dsw-alias-label-secondary, #64748b);
      font-size: 12.5px;
    }
    `

    function ensureWorkspaceGraphStyles() {
      if (typeof document === 'undefined' || !document.head) return
      if (document.getElementById(WSG_STYLE_ID)) return
      const style = document.createElement('style')
      style.id = WSG_STYLE_ID
      style.textContent = WSG_CSS
      document.head.appendChild(style)
    }

    // ── workspace-graph/store.js ──
    // Browser store for Workspace Graph v2 (`/api/backend-bridge/ws-graph*`).
    // Subscribes via SSE keyed by `workspaceId` with exponential backoff reconnect.

    const WSG_EMPTY = {
      status: 'idle',
      error: '',
      snapshot: null,
    }

    const wsgStores = new Map()
    let wsgProjectsCache = { at: 0, items: [] }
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
      const res = await window.fetch(url, {
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', ...(opts.headers ?? {}) },
        ...opts,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    }

    async function fetchWorkspaceProjects(force = false) {
      if (!force && wsgProjectsCache.items.length > 0 && Date.now() - wsgProjectsCache.at < 15_000) {
        return wsgProjectsCache.items
      }
      const url = force ? '/api/backend-bridge/ws-graph/projects?force=1' : '/api/backend-bridge/ws-graph/projects'
      const data = await wsgFetchJson(url, { method: 'GET' })
      const items = Array.isArray(data?.projects) ? data.projects : []
      wsgProjectsCache = { at: Date.now(), items }
      return items
    }

    async function fetchSessionTurns(sessionId) {
      const data = await wsgFetchJson(`/api/backend-bridge/ws-graph/turns?sessionId=${encodeURIComponent(sessionId)}`, { method: 'GET' })
      return Array.isArray(data?.turns) ? data.turns : []
    }

    function getWorkspaceGraphStore(workspaceId) {
      const key = String(workspaceId ?? '').trim()
      let store = wsgStores.get(key)
      if (store) return store

      let state = { ...WSG_EMPTY }
      const listeners = new Set()
      let es = null
      let reconnectTimer = null
      let reconnectDelay = 1200

      const emit = () => {
        for (const fn of [...listeners]) fn()
      }

      const applySnapshot = (snapshot) => {
        if (!snapshot || typeof snapshot !== 'object') return
        if (state.snapshot && Number(snapshot.rev) < Number(state.snapshot.rev)) return
        state = { status: 'ready', error: '', snapshot }
        emit()
      }

      const load = async () => {
        if (!key) return
        if (!state.snapshot) {
          state = { ...state, status: 'loading', error: '' }
          emit()
        }
        try {
          const snap = await wsgFetchJson(`/api/backend-bridge/ws-graph?workspaceId=${encodeURIComponent(key)}`, { method: 'GET' })
          applySnapshot(snap)
        } catch (error) {
          state = { ...state, status: 'error', error: String(error?.message ?? error) }
          emit()
        }
      }

      const closeStream = () => {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
        if (es) { try { es.close() } catch { /* ignore */ } es = null }
      }

      const openStream = () => {
        if (!key || es || typeof EventSource === 'undefined') return
        const sinceRev = Number(state.snapshot?.rev ?? 0) || 0
        const url = `/api/backend-bridge/ws-graph/stream?workspaceId=${encodeURIComponent(key)}&sinceRev=${sinceRev}`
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

      const post = async (path, body) => {
        const data = await wsgFetchJson(path, {
          method: 'POST',
          body: JSON.stringify({ workspaceId: key, ...body }),
        })
        if (data?.snapshot) applySnapshot(data.snapshot)
        return data
      }

      // Apply instant local snapshot mutations for zero-latency dragging, edge toggle & delete.
      const optimisticUpdate = (updater) => {
        if (!state.snapshot) return
        const nextSnap = updater(state.snapshot)
        if (nextSnap) {
          state = { ...state, snapshot: nextSnap }
          emit()
        }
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
          if (payload?.action === 'move' && Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
            optimisticUpdate((snap) => ({
              ...snap,
              nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, x: Math.round(payload.x), y: Math.round(payload.y), pinnedPosition: true } : n),
            }))
          } else if (payload?.action === 'hide') {
            optimisticUpdate((snap) => ({
              ...snap,
              nodes: snap.nodes.map((n) => n.id === payload.nodeId ? { ...n, hiddenOnCanvas: true } : n),
            }))
          }
          return post('/api/backend-bridge/ws-graph/node', payload)
        },
        edgeAction: (payload) => {
          if (payload?.action === 'disconnect') {
            optimisticUpdate((snap) => ({
              ...snap,
              edges: snap.edges.filter((e) => !(e.from === payload.from && e.to === payload.to)),
            }))
          } else if (payload?.action === 'toggle-mode') {
            optimisticUpdate((snap) => ({
              ...snap,
              edges: snap.edges.map((e) => {
                if (!(e.from === payload.from && e.to === payload.to)) return e
                const nextMode = payload.mode === 'full' || payload.mode === 'brief'
                  ? payload.mode
                  : (e.mode === 'full' ? 'brief' : 'full')
                return { ...e, mode: nextMode }
              }),
            }))
          }
          return post('/api/backend-bridge/ws-graph/edge', payload)
        },
        createSession: (payload) => post('/api/backend-bridge/ws-graph/session/create', payload),
        sendToSession: (payload) => post('/api/backend-bridge/ws-graph/session/send', payload),
        forkTurn: (payload) => post('/api/backend-bridge/ws-graph/turns/fork', payload),
        composeTurns: (payload) => post('/api/backend-bridge/ws-graph/turns/compose', payload),
      }

      wsgStores.set(key, store)
      return store
    }

    // ── workspace-graph/modals.js ──
    // Modals and inspector panel for Workspace Graph v2.

    const WSG_ROLES = [
      ['general', '通用'],
      ['architect', '架构'],
      ['implementer', '实现'],
      ['reviewer', '审查'],
      ['researcher', '调研'],
      ['tester', '测试'],
    ]

    function WsgCrossProjectModal({ projects, currentWorkspaceId, onClose, onAdd }) {
      const [query, setQuery] = useState('')
      const q = query.trim().toLowerCase()
      const otherProjects = (projects || []).filter((p) => p.workspaceId !== currentWorkspaceId)

      return h('div', { className: 'dshwg-modal-backdrop', onClick: onClose },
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
                h('div', { style: { fontSize: '12px', fontWeight: 650, color: '#7c3aed' } }, `${proj.title} (${hits.length})`),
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
              )
            }),
        ),
      )
    }

    function WsgCreateSessionModal({ projects, currentWorkspaceId, nodes, defaultUpstreamId, onClose, onCreate }) {
      const [title, setTitle] = useState('')
      const [prompt, setPrompt] = useState('')
      const [targetWorkspaceId, setTargetWorkspaceId] = useState(currentWorkspaceId || '')
      const [role, setRole] = useState('general')
      const [isolation, setIsolation] = useState('shared')
      const [fanOut, setFanOut] = useState(false)
      const [provider, setProvider] = useState('dsh')
      const [model, setModel] = useState('')
      const [fanOutSpec, setFanOutSpec] = useState('dsh\ncodex-native')
      const [upstreamId, setUpstreamId] = useState(defaultUpstreamId || '')
      const [upstreamMode, setUpstreamMode] = useState('brief')
      const [busy, setBusy] = useState(false)
      const [err, setErr] = useState('')

      const submit = async () => {
        setBusy(true)
        setErr('')
        try {
          const fanOutRoutes = fanOut
            ? fanOutSpec.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
              const [prov, mdl] = line.split(':').map((s) => s.trim())
              return { provider: prov || 'dsh', model: mdl || null, isolation, label: line }
            })
            : null
          await onCreate({
            targetWorkspaceId: targetWorkspaceId || currentWorkspaceId,
            title: title.trim(),
            prompt: prompt.trim(),
            provider: provider.trim() || 'dsh',
            model: model.trim() || null,
            role,
            isolation,
            fanOutRoutes,
            upstreamEdges: upstreamId ? [{ from: upstreamId, mode: upstreamMode }] : [],
          })
          onClose()
        } catch (e) {
          setErr(String(e?.message ?? e))
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'dshwg-modal-backdrop', onClick: onClose },
        h('div', { className: 'dshwg-modal', onClick: (e) => e.stopPropagation() },
          h('div', { className: 'dshwg-modal-head' },
            h('h3', null, fanOut ? '多模型并行扇出（Fan-out）' : '新建并委派真实会话'),
            h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '取消'),
          ),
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
              h('select', { className: 'dshwg-input', value: role, onChange: (e) => setRole(e.target.value) },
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
          ),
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
            '开启多模型并行对比（同一任务派生多个真实会话）',
          ),
          fanOut
            ? h('div', { className: 'dshwg-field' },
              h('label', null, '每行一个路由（provider 或 provider:model）'),
              h('textarea', { className: 'dshwg-textarea', value: fanOutSpec, onChange: (e) => setFanOutSpec(e.target.value) }),
            )
            : h('div', { style: { display: 'flex', gap: '8px' } },
              h('div', { className: 'dshwg-field', style: { flex: 1 } },
                h('label', null, 'Provider'),
                h('input', { className: 'dshwg-input', value: provider, onChange: (e) => setProvider(e.target.value), placeholder: 'dsh / codex-native / agy' }),
              ),
              h('div', { className: 'dshwg-field', style: { flex: 1 } },
                h('label', null, 'Model（可选）'),
                h('input', { className: 'dshwg-input', value: model, onChange: (e) => setModel(e.target.value), placeholder: '留空使用默认' }),
              ),
            ),
          err ? h('div', { style: { color: '#dc2626', fontSize: '12px' } }, err) : null,
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
            h('button', { type: 'button', className: 'dshwg-btn', onClick: onClose }, '取消'),
            h('button', { type: 'button', className: 'dshwg-btn', 'data-variant': 'primary', disabled: busy, onClick: submit },
              busy ? '创建中…' : (fanOut ? '并发创建并运行' : '创建真实会话'),
            ),
          ),
        ),
      )
    }

    function WsgInspector({
      node,
      edge,
      nodesById,
      resolveTitle,
      previewText,
      onClose,
      onOpenSession,
      onSendPrompt,
      onUpdateNodeMeta,
      onHideNode,
      onToggleEdgeMode,
      onUpdateEdge,
      onSyncEdge,
      onPreviewEdge,
      onDisconnectEdge,
    }) {
      const [quickPrompt, setQuickPrompt] = useState('')
      const [busy, setBusy] = useState(false)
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
            h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onDisconnectEdge(edge) }, '断开此连线'),
          ),
          previewText ? h('pre', { className: 'dshwg-pre' }, previewText) : null,
        )
      }

      if (!node) return null

      const send = async () => {
        const text = quickPrompt.trim()
        if (!text || !node.sessionId) return
        setBusy(true)
        try {
          await onSendPrompt(node.sessionId, text)
          setQuickPrompt('')
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'dshwg-inspector' },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
          h('h4', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, titleOf(node, node.id)),
          h('button', { type: 'button', className: 'dshwg-btn', 'data-size': 'xs', onClick: onClose }, '关闭'),
        ),
        h('div', { className: 'dshwg-node-meta' },
          h('span', { className: 'dshwg-pill', 'data-tone': node.status === 'running' ? 'run' : 'ok' }, node.status || 'idle'),
          node.kind === 'external-session'
            ? h('span', { className: 'dshwg-pill', 'data-tone': 'ext' }, `跨项目 · ${node.sourceWorkspaceTitle}`)
            : null,
          node.isolation === 'worktree' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, 'Worktree') : null,
        ),
        node.sessionId ? h('button', {
          type: 'button',
          className: 'dshwg-btn',
          'data-variant': 'primary',
          onClick: () => onOpenSession(node.sessionId),
        }, '打开真实对话') : null,
        h('div', { className: 'dshwg-field' },
          h('label', null, '节点角色'),
          h('select', {
            className: 'dshwg-input',
            value: node.role || 'general',
            onChange: (e) => onUpdateNodeMeta(node, { role: e.target.value }),
          }, WSG_ROLES.map(([k, v]) => h('option', { key: k, value: k }, v))),
        ),
        h('div', { className: 'dshwg-field' },
          h('label', null, '快捷追问 / 委派消息'),
          h('textarea', {
            className: 'dshwg-textarea',
            value: quickPrompt,
            onChange: (e) => setQuickPrompt(e.target.value),
            placeholder: '直接发送给该真实会话…',
          }),
          h('button', { type: 'button', className: 'dshwg-btn', disabled: busy || !quickPrompt.trim(), onClick: send },
            busy ? '发送中…' : '发送消息',
          ),
        ),
        h('button', { type: 'button', className: 'dshwg-btn', onClick: () => onHideNode(node) }, '从画布隐藏（不删会话）'),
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

    const WSG_CARD_W = 248
    const WSG_CARD_H = 112

    function wsgBezierPath(x1, y1, x2, y2) {
      const dx = Math.max(48, Math.abs(x2 - x1) * 0.45)
      return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
    }

    function wsgDeriveCurrentWorkspaceId(useWorkspacesHook, useSessionsHook, fallbackProjects) {
      let wsItems = []
      let sessById = {}
      try {
        if (typeof useWorkspacesHook === 'function') {
          wsItems = useWorkspacesHook((s) => s?.items ?? []) || []
        }
      } catch { wsItems = [] }
      try {
        if (typeof useSessionsHook === 'function') {
          sessById = useSessionsHook((s) => s?.byId ?? {}) || {}
        }
      } catch { sessById = {} }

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
          const norm = String(current.cwd).replace(/\\/g, '/').replace(/\/+$/, '')
          const byPath = wsItems.find((w) => String(w.path || '').replace(/\\/g, '/').replace(/\/+$/, '') === norm)
          if (byPath) workspaceId = byPath.workspaceId
        }
      }
      if (!workspaceId && wsItems.length > 0) workspaceId = wsItems[0].workspaceId
      if (!workspaceId && fallbackProjects.length > 0) workspaceId = fallbackProjects[0].workspaceId
      return { workspaceId, currentSessionId, wsItems }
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
      const { openSession, useWorkspaces, useSessions, sessionId: propSessionId, compact = false } = props || {}
      const [projects, setProjects] = useState([])
      const [preferredWs, setPreferredWs] = useState(() => getPreferredWorkspaceId())
      const [lockedWsId, setLockedWsId] = useState('')
      const [filterMode, setFilterMode] = useState('all')
      const [viewport, setViewport] = useState({ tx: 24, ty: 24, scale: 1 })
      const [selectedNodeId, setSelectedNodeId] = useState(null)
      const [selectedEdgeId, setSelectedEdgeId] = useState(null)
      const [previewText, setPreviewText] = useState('')
      const [showCrossModal, setShowCrossModal] = useState(false)
      const [showCreateModal, setShowCreateModal] = useState(false)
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

      const panStartRef = useRef(null)
      const nodeDragRef = useRef(null)
      const linkDragRef = useRef(null)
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
        }
      }, [])

      const { workspaceId: autoWsId, currentSessionId: activeMainSessionId } = wsgDeriveCurrentWorkspaceId(useWorkspaces, useSessions, projects)
      let hostSessionsById = {}
      try {
        if (typeof useSessions === 'function') hostSessionsById = useSessions((s) => s?.byId ?? {}) || {}
      } catch { hostSessionsById = {} }
      const resolveNodeTitle = (node) => {
        if (node?.alias) return node.alias
        const liveTitle = node?.sessionId ? (hostSessionsById[node.sessionId]?.title || hostSessionsById[node.sessionId]?.displayTitle) : ''
        if (liveTitle && typeof liveTitle === 'string' && liveTitle.trim()) return liveTitle.trim()
        return node?.title || node?.sessionId || ''
      }
      const currentSessionId = propSessionId || activeMainSessionId || null
      const activeWorkspaceId = lockedWsId || preferredWs || autoWsId || ''

      const store = useMemo(() => (activeWorkspaceId ? getWorkspaceGraphStore(activeWorkspaceId) : null), [activeWorkspaceId])
      const [storeState, setStoreState] = useState(() => (store ? store.getSnapshot() : { status: 'idle', error: '', snapshot: null }))

      useEffect(() => {
        if (!store) return undefined
        setStoreState(store.getSnapshot())
        return store.subscribe(() => setStoreState(store.getSnapshot()))
      }, [store])

      const snapshot = storeState?.snapshot || null
      const allNodes = snapshot?.nodes || []
      const allEdges = snapshot?.edges || []
      const allGroups = snapshot?.groups || []

      const nodesById = useMemo(() => {
        const map = new Map()
        for (const n of allNodes) map.set(n.id, n)
        return map
      }, [allNodes])

      const visibleNodes = useMemo(() => {
        return allNodes.filter((n) => {
          if (n.hiddenOnCanvas) return false
          if (filterMode === 'working') return n.status === 'running'
          if (filterMode === 'external') return n.kind === 'external-session'
          return true
        })
      }, [allNodes, filterMode])

      const visibleIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes])
      const visibleEdges = useMemo(() => allEdges.filter((e) => visibleIdSet.has(e.from) && visibleIdSet.has(e.to)), [allEdges, visibleIdSet])

      const getNodePos = (node) => localCoords[node.id] || { x: node.x || 0, y: node.y || 0 }

      // Convert screen pointer coords to canvas stage coordinates.
      const screenToStage = (clientX, clientY, rect) => {
        const vp = viewportRef.current
        return {
          x: (clientX - rect.left - vp.tx) / vp.scale,
          y: (clientY - rect.top - vp.ty) / vp.scale,
        }
      }

      const onViewportPointerDown = (e) => {
        if (e.button !== 0) return
        if (e.target.closest('.dshwg-node') || e.target.closest('.dshwg-edge-pill') || e.target.closest('.dshwg-composer-bar')) return
        setSelectedNodeId(null)
        setSelectedEdgeId(null)
        setPreviewText('')
        panStartRef.current = { x: e.clientX, y: e.clientY, tx: viewportRef.current.tx, ty: viewportRef.current.ty }
        setPanning(true)
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
      }

      const onViewportPointerMove = (e) => {
        const pan = panStartRef.current
        if (pan) {
          const nextTx = pan.tx + (e.clientX - pan.x)
          const nextTy = pan.ty + (e.clientY - pan.y)
          setViewport((prev) => ({ ...prev, tx: nextTx, ty: nextTy }))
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
            setLocalCoords((prev) => ({ ...prev, [drag.nodeId]: { x: nextX, y: nextY } }))
          }
          return
        }
        const link = linkDragRef.current
        if (link) {
          const rect = e.currentTarget.getBoundingClientRect()
          const pt = screenToStage(e.clientX, e.clientY, rect)
          setDragLink({ ...link, x2: pt.x, y2: pt.y })
        }
      }

      const onViewportPointerUp = (e) => {
        if (panStartRef.current) {
          panStartRef.current = null
          setPanning(false)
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
          }
        }
        const link = linkDragRef.current
        if (link) {
          linkDragRef.current = null
          setDragLink(null)
          const hitEl = typeof document !== 'undefined' ? document.elementFromPoint(e.clientX, e.clientY) : null
          const targetNodeEl = hitEl?.closest?.('.dshwg-node')
          const toNodeId = targetNodeEl?.getAttribute?.('data-node-id')
          if (toNodeId && toNodeId !== link.fromId && store) {
            store.edgeAction({ action: 'connect', from: link.fromId, to: toNodeId, mode: 'brief', injectNow: true })
              .then(() => showToast('已建立虚线（简介）连线并静默注入'))
              .catch((err) => showToast(String(err?.message ?? err)))
          }
        }
      }

      const onWheel = (e) => {
        if (e.target?.closest?.('.dshwg-turns-rail, .dshwg-inspector, .dshwg-modal, .dshwg-composer-bar')) return
        const delta = e.deltaY > 0 ? 0.92 : 1.08
        setViewport((prev) => ({
          ...prev,
          scale: Math.max(0.35, Math.min(2.0, Number((prev.scale * delta).toFixed(2)))),
        }))
      }

      const startNodeDrag = (e, node) => {
        if (e.button !== 0 || e.target.closest('button') || e.target.closest('input') || e.target.closest('.dshwg-port') || e.target.closest('.dshwg-turns-rail')) return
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
        setSelectedNodeId(node.id)
        setSelectedEdgeId(null)
        setPreviewText('')
      }

      const startPortLink = (e, node) => {
        e.stopPropagation()
        const pos = getNodePos(node)
        const link = {
          fromId: node.id,
          x1: pos.x + WSG_CARD_W,
          y1: pos.y + WSG_CARD_H / 2,
          x2: pos.x + WSG_CARD_W + 24,
          y2: pos.y + WSG_CARD_H / 2,
        }
        linkDragRef.current = link
        setDragLink(link)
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
            title: `${node.title.slice(0, 18)} · 从第${turn.turn}轮分叉`,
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

      const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) : null
      const selectedEdge = selectedEdgeId ? allEdges.find((e) => e.id === selectedEdgeId) : null
      const staleCount = snapshot?.stats?.staleEdges ?? 0

      // Compute bounding boxes for CanvasGroup frames.
      const groupBoxes = useMemo(() => {
        const boxes = []
        for (const grp of allGroups) {
          const members = visibleNodes.filter((n) => n.groupId === grp.id)
          if (members.length === 0) continue
          let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity
          for (const m of members) {
            const p = getNodePos(m)
            minX = Math.min(minX, p.x)
            minY = Math.min(minY, p.y)
            maxX = Math.max(maxX, p.x + WSG_CARD_W)
            maxY = Math.max(maxY, p.y + WSG_CARD_H)
          }
          boxes.push({ ...grp, x: minX - 18, y: minY - 22, w: maxX - minX + 36, h: maxY - minY + 38 })
        }
        return boxes
      }, [allGroups, visibleNodes, localCoords])

      return h('div', { className: 'dshwg-root' },
        // Top Toolbar
        h('div', { className: 'dshwg-toolbar' },
          h('select', {
            className: 'dshwg-select',
            value: activeWorkspaceId,
            onChange: (e) => { setLockedWsId(e.target.value); setPreferredWorkspaceId(e.target.value) },
          },
          projects.length === 0
            ? h('option', { value: activeWorkspaceId }, activeWorkspaceId || '加载项目中…')
            : projects.map((p) => h('option', { key: p.workspaceId, value: p.workspaceId }, `${p.title} (${p.sessionCount})`)),
          ),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-variant': 'primary',
            onClick: () => setShowCreateModal(true),
          }, '+ 新建/委派会话'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            onClick: async () => {
              const list = await fetchWorkspaceProjects(true).catch(() => projects)
              setProjects(list)
              setShowCrossModal(true)
            },
          }, '+ 跨项目会话'),
          h('button', {
            type: 'button',
            className: 'dshwg-btn',
            onClick: () => store?.nodeAction({ action: 'auto-layout', mode: 'dag-lr' }),
          }, '自动整理'),
          staleCount > 0 ? h('button', {
            type: 'button',
            className: 'dshwg-btn',
            'data-active': 'true',
            onClick: () => store?.edgeAction({ action: 'sync-all-stale' }).then((r) => showToast(`已同步 ${r?.result?.count ?? 0} 条连线`)),
          }, `↻ 同步待更新 (${staleCount})`) : null,
          h('div', { style: { display: 'inline-flex', gap: '4px', marginLeft: 'auto' } },
            [['all', '全部'], ['working', '运行中'], ['external', '跨项目']].map(([k, label]) =>
              h('button', {
                key: k,
                type: 'button',
                className: 'dshwg-btn',
                'data-size': 'xs',
                'data-active': filterMode === k ? 'true' : 'false',
                onClick: () => setFilterMode(k),
              }, label),
            ),
            h('button', {
              type: 'button',
              className: 'dshwg-btn',
              'data-size': 'xs',
              onClick: () => {
                fetchWorkspaceProjects(true).then(setProjects).catch(() => {})
                store?.reload()
              },
            }, '刷新'),
          ),
        ),

        toast ? h('div', { className: 'dshwg-toast' }, toast) : null,

        h('div', { className: 'dshwg-body' },
          // Infinite Canvas Viewport
          h('div', {
            className: 'dshwg-viewport',
            'data-panning': panning ? 'true' : 'false',
            onPointerDown: onViewportPointerDown,
            onPointerMove: onViewportPointerMove,
            onPointerUp: onViewportPointerUp,
            onPointerCancel: onViewportPointerUp,
            onWheel,
          },
          h('div', {
            className: 'dshwg-stage',
            style: { transform: `translate(${viewport.tx}px, ${viewport.ty}px) scale(${viewport.scale})` },
          },
          // Group frames
          groupBoxes.map((grp) => h('div', {
            key: grp.id,
            className: 'dshwg-group',
            style: { left: `${grp.x}px`, top: `${grp.y}px`, width: `${grp.w}px`, height: `${grp.h}px` },
          }, h('span', { className: 'dshwg-group-label' }, grp.title))),

          // SVG Edge paths
          h('svg', { className: 'dshwg-edges-svg', width: 4000, height: 4000 },
            visibleEdges.map((edge) => {
              const fromNode = nodesById.get(edge.from)
              const toNode = nodesById.get(edge.to)
              if (!fromNode || !toNode) return null
              const p1 = getNodePos(fromNode)
              const p2 = getNodePos(toNode)
              const d = wsgBezierPath(p1.x + WSG_CARD_W, p1.y + WSG_CARD_H / 2, p2.x, p2.y + WSG_CARD_H / 2)
              const isFull = edge.mode === 'full'
              const isStale = edge.syncState === 'stale'
              const stroke = isStale ? '#d97706' : (isFull ? '#2563eb' : '#64748b')
              return h('path', {
                key: edge.id,
                d,
                fill: 'none',
                stroke,
                strokeWidth: isFull ? 2.4 : 1.8,
                strokeDasharray: isFull ? undefined : '6 5',
              })
            }),
            dragLink ? h('path', {
              d: wsgBezierPath(dragLink.x1, dragLink.y1, dragLink.x2, dragLink.y2),
              fill: 'none',
              stroke: '#2563eb',
              strokeWidth: 2,
              strokeDasharray: '6 5',
            }) : null,
          ),

          // Interactive Edge Midpoint Pills (click to toggle dashed brief <-> solid full)
          visibleEdges.map((edge) => {
            const fromNode = nodesById.get(edge.from)
            const toNode = nodesById.get(edge.to)
            if (!fromNode || !toNode) return null
            const p1 = getNodePos(fromNode)
            const p2 = getNodePos(toNode)
            const mx = (p1.x + WSG_CARD_W + p2.x) / 2
            const my = (p1.y + WSG_CARD_H / 2 + p2.y + WSG_CARD_H / 2) / 2
            const isFull = edge.mode === 'full'
            return h('div', {
              key: `pill-${edge.id}`,
              className: 'dshwg-edge-pill',
              'data-mode': edge.mode,
              'data-state': edge.syncState,
              style: { left: `${mx}px`, top: `${my}px` },
              title: '点击切换 虚线（简介） / 实线（全文）',
              onClick: (e) => {
                e.stopPropagation()
                setSelectedEdgeId(edge.id)
                setSelectedNodeId(null)
                handleToggleEdgeMode(edge)
              },
            },
            h('span', null, isFull ? '━ 全文' : '┄ 简介'),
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
                store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to })
              },
            }, '×'),
            )
          }),

          // Session Node Cards
          visibleNodes.map((node) => {
            const pos = getNodePos(node)
            const isCurrent = Boolean(currentSessionId && node.sessionId === currentSessionId)
            const isSelected = selectedNodeId === node.id
            const isExternal = node.kind === 'external-session'
            const turnsOpen = Boolean(expandedTurns[node.id])
            const turns = node.sessionId ? (turnsCache[node.sessionId] || []) : []
            const loading = node.sessionId ? Boolean(turnsLoading[node.sessionId]) : false
            const showAll = Boolean(expandedMiddle[node.id])
            const collapsedMid = turns.length > 6 && !showAll
            const displayTurns = collapsedMid ? [...turns.slice(0, 2), { __fold: turns.length - 4 }, ...turns.slice(-2)] : turns

            return h('div', {
              key: node.id,
              className: 'dshwg-node',
              'data-node-id': node.id,
              'data-selected': isSelected ? 'true' : 'false',
              'data-current': isCurrent ? 'true' : 'false',
              'data-external': isExternal ? 'true' : 'false',
              style: { left: `${pos.x}px`, top: `${pos.y}px` },
              onPointerDown: (e) => startNodeDrag(e, node),
            },
            h('div', { className: 'dshwg-port', 'data-side': 'left', title: '接收上游上下文' }),
            h('div', {
              className: 'dshwg-port',
              'data-side': 'right',
              title: '拖拽到其他会话创建虚线（简介）连线',
              onPointerDown: (e) => startPortLink(e, node),
            }),
            h('div', { className: 'dshwg-node-head' },
              h('span', { className: 'dshwg-dot', 'data-status': node.status || 'idle' }),
              h('span', { className: 'dshwg-node-title', title: resolveNodeTitle(node) }, resolveNodeTitle(node)),
            ),
            h('div', { className: 'dshwg-node-meta' },
              isExternal ? h('span', { className: 'dshwg-pill', 'data-tone': 'ext' }, node.sourceWorkspaceTitle) : null,
              isCurrent ? h('span', { className: 'dshwg-pill', 'data-tone': 'ok' }, '当前会话') : null,
              h('span', { className: 'dshwg-pill' }, `${node.provider || 'dsh'}${node.model ? ` · ${node.model}` : ''}`),
              node.isolation === 'worktree' ? h('span', { className: 'dshwg-pill', 'data-tone': 'warn' }, 'WT') : null,
            ),
            h('div', { className: 'dshwg-node-actions' },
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
                  : displayTurns.map((t, idx) => {
                    if (t.__fold) {
                      return h('button', {
                        key: `fold-${idx}`,
                        type: 'button',
                        className: 'dshwg-btn',
                        'data-size': 'xs',
                        onClick: () => setExpandedMiddle((prev) => ({ ...prev, [node.id]: true })),
                      }, `展开中间 ${t.__fold} 轮`)
                    }
                    const pickKey = `${node.sessionId}:${t.turn}`
                    const isPicked = Boolean(pickedTurns[pickKey])
                    return h('div', { key: t.turn, className: 'dshwg-turn-chip', 'data-picked': isPicked ? 'true' : 'false' },
                      h('input', {
                        type: 'checkbox',
                        checked: isPicked,
                        title: '勾选用于跨轮次组合新建会话',
                        onChange: () => togglePickTurn(node, t),
                      }),
                      h('div', { style: { minWidth: 0, flex: 1 } },
                        h('div', { style: { fontWeight: 600 } }, `T${t.turn}: ${t.promptPreview || '(空)'}`),
                        t.responsePreview ? h('div', { style: { opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t.responsePreview) : null,
                      ),
                      h('button', {
                        type: 'button',
                        className: 'dshwg-btn',
                        'data-size': 'xs',
                        title: '从此轮精确分叉出新会话',
                        onClick: () => handleForkTurn(node, t),
                      }, '分叉'),
                    )
                  }),
            ) : null,
            )
          }),
          ),

          visibleNodes.length === 0 ? h('div', { className: 'dshwg-empty', style: { position: 'relative', zIndex: 2, marginTop: '48px' } },
            storeState.status === 'loading' ? '正在加载当前项目会话…' : '当前项目暂无可显示的会话节点，点击上方「+ 新建/委派会话」或「+ 跨项目会话」开始编排。',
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
          ),

          // Right-side Inspector (hidden in compact right-pane mode unless explicitly selected)
          (!compact || selectedNode || selectedEdge) && (selectedNode || selectedEdge)
            ? h(WsgInspector, {
              node: selectedNode,
              edge: selectedEdge,
              nodesById,
              resolveTitle: resolveNodeTitle,
              previewText,
              onClose: () => { setSelectedNodeId(null); setSelectedEdgeId(null); setPreviewText('') },
              onOpenSession: (sid) => openSession?.(sid),
              onSendPrompt: async (sid, text) => {
                await store?.sendToSession({ sessionId: sid, text })
                showToast('消息已发送到目标会话')
              },
              onUpdateNodeMeta: (node, patch) => store?.nodeAction({ action: 'update-meta', nodeId: node.id, patch }),
              onHideNode: (node) => {
                store?.nodeAction({ action: 'hide', nodeId: node.id })
                setSelectedNodeId(null)
              },
              onToggleEdgeMode: handleToggleEdgeMode,
              onUpdateEdge: (edge, patch) => store?.edgeAction({ action: 'update', from: edge.from, to: edge.to, patch }),
              onSyncEdge: handleSyncEdge,
              onPreviewEdge: handlePreviewEdge,
              onDisconnectEdge: (edge) => {
                store?.edgeAction({ action: 'disconnect', from: edge.from, to: edge.to })
                setSelectedEdgeId(null)
              },
            })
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
          defaultUpstreamId: selectedNodeId || (currentSessionId ? `sess:${currentSessionId}` : ''),
          onClose: () => setShowCreateModal(false),
          onCreate: async (payload) => {
            const res = await store?.createSession(payload)
            const count = res?.result?.sessions?.length ?? 1
            showToast(count > 1 ? `已并发创建 ${count} 个真实对比会话` : '已创建并挂载真实会话')
          },
        }) : null,
      )
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'remote', 'modelDirectories'],
      apply(ctx) {
        const form = ctx.configForms.get('demiurge')
        ctx.effect(() => ctx.locale.register(NS, { en, zh }))
        const tBound = () => ctx.locale.bind(NS)

        const safeInject = (name, register) => {
          try {
            return ctx.slots.inject(name, register)
          } catch (error) {
            try {
              void window.fetch('/api/backend-bridge/client-error', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  seat: name,
                  message: String(error?.message ?? error).slice(0, 600),
                  stack: String(error?.stack ?? '').slice(0, 1200),
                }),
              }).catch(() => {})
            } catch { /* reporting must never throw */ }
          }
        }

        // Resolve optional right-sidebar & workspace navigation services without
        // hard-requiring them so older builds and headless unit tests still load.
        let sidebarRightSvc = null
        let uiWorkspaceSvc = null
        let layoutSvc = null
        let contextMenusSvc = null
        const WSG_PANEL_ID = 'demiurge-ws-canvas'
        const WSG_TAB_ID = 'demiurge-ws-tab'
        const WSG_TAB_KIND = 'demiurge-ws-tab'
        if (typeof ctx.inject === 'function') {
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

        const openNativeChat = (uri) => {
          try {
            sidebarRightSvc?.openResource?.(uri, { kind: 'subagentchat', preferNewPane: true })
          } catch { /* ignore when right sidebar is unavailable */ }
        }
        const openBlueprintAside = () => {
          try {
            if (typeof sidebarRightSvc?.openTab === 'function') {
              sidebarRightSvc.openTab(GRAPH_TAB_KIND, { revealIfOpened: true })
            }
          } catch (error) {
            try {
              void window.fetch('/api/backend-bridge/client-error', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  seat: 'openBlueprintAside',
                  message: String(error?.message ?? error).slice(0, 600),
                  stack: String(error?.stack ?? '').slice(0, 1200),
                }),
              }).catch(() => {})
            } catch { /* ignore */ }
          }
        }

        safeInject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'backend-bridge',
          order: 36,
          label: () => tBound()('settings.nav'),
          locale: NS,
          inject: () => ({ form }),
        }, BackendBridgeSettingsPage))
        safeInject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'backend-bridge',
        }, BackendBridgeSettingsIcon))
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
          id: 'backend-bridge-quota',
          order: 9999,
          locale: NS,
        }, ComposerQuotaBadge))
        safeInject('conversation.chat.user.before', () => ctx.slots.register({
          name: 'conversation.chat.user.before',
          id: 'backend-bridge-switch',
          select: () => null,
          locale: NS,
        }, ModelSwitchDivider))
        safeInject('conversation.chat.reasoning.body', () => ctx.slots.register({
          name: 'conversation.chat.reasoning.body',
          priority: 50,
          locale: NS,
        }, ToolActivityCard))
        safeInject('conversation.session.header.actions.subagent.footer', () => ctx.slots.register({
          name: 'conversation.session.header.actions.subagent.footer',
          id: 'backend-bridge-subagents',
          locale: NS,
        }, SubagentPanel))

        // ── Visual Delegation Blueprint seats (zero-invasion native slots) ──

        // 1. Full-width conversation view tab ("委派图谱" / "Blueprint")
        safeInject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'demiurge-blueprint',
          order: 25,
          locale: NS,
          label: () => tBound()('graph.tabLabel'),
          inject: () => ({ openNativeChat }),
        }, (props) => h(BlueprintErrorBoundary, null, h(DelegationBlueprintView, props))))

        // 2. Session header trigger badge with live running/inbox counts
        safeInject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions',
          id: 'demiurge-blueprint-trigger',
          order: 60,
          locale: NS,
          inject: () => ({ openAside: openBlueprintAside }),
        }, BlueprintHeaderAction))

        // 3. Inline message-stream cards for delegate / propose_nodes / pass_note
        for (const toolName of ['delegate', 'propose_nodes', 'pass_note']) {
          safeInject('tool.call.toolview', () => ctx.slots.register({
            name: 'tool.call.toolview',
            key: toolName,
            locale: NS,
            inject: () => ({ openBlueprint: openBlueprintAside }),
          }, BlueprintToolCard))
        }

        // 4. Right-sidebar dockable/floating companion pane (keepMounted + sessionId key)
        if (typeof ctx.inject === 'function') {
          try {
            ctx.inject(['sidebarRightTabs'], (scope) => {
              scope.effect(() => scope.sidebarRightTabs.register({
                id: GRAPH_TAB_ID,
                kind: GRAPH_TAB_KIND,
                keepMounted: true,
                title: () => tBound()('graph.tabLabel'),
                guide: [{
                  id: 'demiurge-blueprint',
                  order: 90,
                  title: () => tBound()('graph.tabLabel'),
                  description: () => tBound()('graph.openAsideHint'),
                }],
              }), 'demiurge: blueprint right tab')

              scope.effect(() => safeInject('sidebar.right.pane.tab', () => scope.slots.register({
                name: 'sidebar.right.pane.tab',
                key: GRAPH_TAB_ID,
                locale: NS,
              }, (props) => h(BlueprintErrorBoundary, null, h(DelegationBlueprintView, {
                ...props,
                key: (props && props.sessionId) || '__global__',
                compact: false,
                openNativeChat,
              })))), 'demiurge: blueprint right tab body')

              scope.effect(() => scope.sidebarRightTabs.register({
                id: WSG_TAB_ID,
                kind: WSG_TAB_KIND,
                keepMounted: true,
                title: () => '编排画布',
                guide: [{
                  id: WSG_TAB_ID,
                  order: 91,
                  title: () => '编排画布',
                  description: () => '按项目查看全部真实会话、拖线传递简介/全文与跨项目委派',
                }],
              }), 'demiurge: ws canvas right tab')

              scope.effect(() => safeInject('sidebar.right.pane.tab', () => scope.slots.register({
                name: 'sidebar.right.pane.tab',
                key: WSG_TAB_ID,
                locale: NS,
              }, (props) => h(BlueprintErrorBoundary, null, h(WorkspaceOrchestrationView, {
                ...props,
                compact: true,
                openSession: openRealSession,
              })))), 'demiurge: ws canvas right tab body')
            })
          } catch { /* right sidebar unavailable on older hosts */ }
        }

        // 5. Project-scoped full-screen Orchestration Canvas (`main` + `sidebar.panellist`)
        safeInject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: WSG_PANEL_ID,
          order: 35,
          label: () => '编排画布',
          locale: NS,
        }, WorkspaceCanvasNavIcon))

        safeInject('main', () => ctx.slots.register({
          name: 'main',
          key: WSG_PANEL_ID,
          locale: NS,
        }, (props) => h(BlueprintErrorBoundary, null, h(WorkspaceOrchestrationView, {
          ...props,
          compact: false,
          openSession: openRealSession,
        }))))
      },
    }
  },
})
