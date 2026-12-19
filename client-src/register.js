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
