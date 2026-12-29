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
