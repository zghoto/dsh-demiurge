# dsh-demiurge

One conversation across providers for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness).

DSH already lets a session change model route at any time, so the pieces this
plugin adds are the ones the host does not have:

- **`codex-native`** — a model route backed by a real `codex app-server`, using
  your own `~/.codex`: its MCP servers, its `AGENTS.md`, its connectors. DSH
  history reaches the model through `thread/inject_items`, so it is native
  history rather than a summary pasted in front of the prompt.
- **`switch_backend`** — move the next turn to another route without leaving the
  conversation.
- **`delegate`** — hand one self-contained task to a one-shot backend with a
  budgeted brief of the conversation.
- **`/backend`, `/backends`, `/demiurge-log`** — the same from the composer.
- **Native approval cards** — command, file-change, permission, and user-input
  requests use DSH's own approval UI, with exact operation-scoped session grants.
- **MCP configuration sync** — the settings page reads the MCP servers of every
  agent on the machine (DSH, Codex, Claude Code, ZCode, Qoder CLI, MiniMax,
  Antigravity, OpenCode) and lists each server with one tick box per agent
  underneath it; every server names the agents it came from, and same-name
  definitions are collapsed into one card that expands to one row per source.
  The agents a server already lives in start ticked. Ticking an agent writes that
  server into its own native configuration file, in that agent's own format.
  Up/down arrows on each card reorder the list, saved as `mcpOrder`.
  Each enabled MCP name also shows its detected tool count right below the
  name with a dropdown arrow; opening it lists the tool-name chips reported by
  the server's `tools/list`. Detection runs only while the MCP tab is open,
  probes one representative definition per name (preferring DSH, then
  Streamable HTTP, then direct agent CLIs and trying up to eight enabled
  variants), uses three workers with a 12 s timeout, skips disabled-only servers,
  and keeps a short-lived in-memory cache (5 minutes for success, 20 seconds for
  failures). The Refresh button bypasses that cache. Probes send only the
  standard MCP initialize/tools/list exchange; no tool is called and no server
  error output, arguments, headers or environment values are returned.
  Nothing is proxied and no secret reaches the browser: a definition moves from
  one file to another, every unrelated key, comment and `!!js` value stays
  byte-identical, and a same-name server with a different definition is never
  overwritten unless you allow it.
- **Unified MCP Hub gateway** — the default MCP tab hosts upstream `stdio` and Streamable HTTP servers in one shared connection pool (`$DSH_HOME/demiurge/mcp-hub.json`, `/api/demiurge/mcp/hub*`), dynamically registers tools into DSH without restarts, shares selectively to Codex & ACP agents with Schema Doctor sanitization and hide/bulk-connect controls; legacy `mcp-inject.json` is auto-migrated. Legacy detail below — the same page also preserves write-to-config mode that leaves every
  agent's configuration file alone. A ticked agent is handed the server when the
  plugin next creates its session: ACP agents get it in `session/new`, Codex as a
  thread-scoped `mcp_servers` override. Only agents this plugin starts can be
  ticked (uninstalled or non-started agents are not listed at all), the selection
  lives in `$DSH_HOME/demiurge/mcp-inject.json`, and a transport the agent
  does not advertise is left out. Injection is the default mode; writing
  configuration is the second tab. Checkboxes are always **targets** and are
  labelled `Inject into` / `Write to` next to the server's source badge:
  injecting lists only Codex and configured ACP agents this plugin starts,
  while writing lists every installed target including DSH. DSH itself is never
  an injection target — its configuration is a source; its MCP servers appear
  among the sources and can be written to DSH in the write mode.
- **DSH's own servers** — the DSH target reads both the retired
  `@deepseek-ai/dsh-mcp-client` rows and the `@deepseek-ai/dsh-mcp-manager/server`
  rows a converted profile uses, and appends new rows in the shape the profile
  already has. The active profile is resolved from the running Host, not from a
  shell default: `dshProfileDir`, then `DSH_PROFILE_DIR`, then the profile
  directory passed in Desktop's process arguments (`process.argv`), then
  `DSH_PROFILE` / `--profile`, then the working directory (otherwise the old
  `web` default). A row whose connection fields carry `!!js` (a secret taken from an
  environment variable) is not listed: it is code, not data, so it can neither be
  copied into another agent nor handed to a session.
- **Quota badge** — the composer shows the latest 5-hour and weekly usage while
  the native route is selected. An ACP route that answers its own
  `account/usage_stats` extension gets the same badge from that answer — one line
  per grant, named by model when the account has no recurring window. A turn the
  account is not entitled to run is reported in the transcript as a reason
  instead of the agent's raw 403.
- **Tool activity cards** — native tool calls render as compact cards inside the
  existing reasoning disclosure, so the host never executes them twice.
- **The agent's own plan, in DSH** — an ACP agent's task list (ACP `plan`
  updates, or its own todo tool call) is written to the host's `todo_write`, so
  the plan shows with DSH's own visuals instead of staying inside the agent.
- **Background work keeps the turn open** — a tool call an agent launches with
  `run_in_background` closes at once and reports later, as updates on the same
  session. The turn stays open for that report, so the result lands in the turn
  that started it instead of the next one.
- **Paragraphs survive tool calls** — one text block spans an ACP turn, so an
  agent that resumes its answer after a tool call without the blank line the
  previous segment needed gets one; a boundary it broke itself is left alone.
- **Republished configuration** — an agent that pushes `config_option_update`
  mid-session replaces the models it advertised at `session/new` with the full
  set it just published. A host selection the agent no longer offers keeps the
  turn on the agent's own model instead of failing it.
- **Provider settings panel** — one column: a strip of routes on top, then the
  selected route's status, basics, environment and model cards at full width,
  so nothing is squeezed into a narrow right-hand pane. The native Codex route
  shows its version, auth state, usage-access toggle, executable, `CODEX_HOME`,
  launch args and environment; each ACP executable gets the same cards with its
  own fields. The environment card is collapsible and starts closed, so the
  model list is not pushed off the page. Everything is written through one
  revision-fenced settings mutation.
- **Agent templates** — the Add provider control is a template menu: Codex
  (selects the built-in native route), Codex ACP (via the
  `@agentclientprotocol/codex-acp` adapter), Claude Code (via the
  `claude-code-acp` adapter), Google Antigravity, Kimi Code, MiniMax Code, Grok
  Build, Qoder CLI and Qoder CLI CN. Choosing one prefills the name, command,
  arguments and template hints; every field stays editable, and a custom blank
  ACP agent is still one click away. Existing agents created before templates
  existed match their template by command line for hints.
- **Multiple accounts per agent** — one provider is one account. For templates
  whose CLI isolates accounts, adding the same template again (from the Add
  provider menu or **Add another account** in the template card) creates a new
  provider with its own isolated sign-in:
  - **MiniMax Code** — the first route uses the CLI default profile (`~/.minimax`);
    every later route gets its own `--profile <provider-id>` (`~/.minimax-<id>`).
    Sign-in opens `mcode login --profile <id>`, and status reads that profile's
    OAuth store.
  - **Qoder CLI / Qoder CLI CN** — the first route uses the default CLI config
    (`~/.qoder` / `~/.qoder-cn`); every later route gets its own
    `--config-dir <agentAccountsDir>/<provider-id>` folder. Sign-in, status and
    the ACP session all use that folder.
  - **Google Antigravity** — the first route uses the default CLI home; every
    later route gets its own `HOME` and `USERPROFILE` at
    `<agentAccountsDir>/<provider-id>` plus
    `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`, so its sign-in is kept in that
    account's own file token store instead of the shared OS keyring. Sign-in,
    status (`agy login --status`) and ACP all run with that environment.
  - **Codex ACP** — the built-in native Codex card remains one route with one
    `CODEX_HOME`. Its **Add another Codex account** button (or choosing the
    Codex ACP template) adds a separate Codex ACP provider; every Codex ACP
    provider is isolated and gets its own `CODEX_HOME` at
    `<agentAccountsDir>/<provider-id>`. Sign-in runs `codex login` with that
    `CODEX_HOME`, status is read from `codex login status` under the same
    environment, and the ACP session runs through `codex-acp`. Requires
    `npm install -g @agentclientprotocol/codex-acp` and an installed `codex`
    CLI (already required for the native route). The adapter version can be
    seen in the provider's Check result.

  Each account keeps an independent name, id, environment, enabled switch,
  check result and model list, and can be renamed or deleted without touching
  the others. The account option is ordinary argument text (MiniMax, Qoder) or
  environment text (Antigravity, Codex ACP) and stays editable. Templates
  without built-in CLI account isolation (Claude Code, Kimi Code, Grok Build)
  still share the CLI default account when added again; the template card says
  so, and you can add that CLI's own profile/config arguments or environment
  variables manually. The native Codex route itself remains one built-in route
  (single `CODEX_HOME`); Codex ACP is how additional Codex accounts become
  separate providers.
- **Readiness checks** — each ACP agent's status card has **Check**, **Sign in**
  and **Test run** buttons and shows one of five states: Not installed, Not
  checked, Sign-in required, Check failed, or Ready. Check resolves the
  executable on PATH, reads its version, runs the template's sign-in status
  probe where one exists, and opens a throwaway ACP session in a temporary
  working directory without sending a prompt. Probes include Antigravity's
  `agy login --status`, Codex ACP's `codex login status` under the provider's
  own `CODEX_HOME`, Qoder's `status --output json` (reads `logged_in` and the
  username), and MiniMax Code's OAuth state file under
  `~/.minimax/auth/prod/<region>/mcode-public/auth-state.json` (honouring
  `--profile`, since `mcode login` has no status flag). Test run sends one tiny
  prompt through the configured agent to verify the account and model; it may
  consume a small amount of quota. Sign-in opens the template's login command
  in a terminal with the provider's own environment (private home/`CODEX_HOME`
  included) and leaves the credentials with the vendor CLI. The browser
  sends the staged fields, so unsaved edits are what gets checked. Results are
  stored per command line in `$DSH_HOME/demiurge/agent-checks.json`, so
  closing and reopening the settings page or restarting DSH restores the last
  checked state; editing command, arguments or environment goes back to Not
  checked.
- **Enable switch** — ACP agents have an Enabled checkbox. Turning it off keeps
  the agent and its settings but unregisters its model route on the next save;
  turning it back on restores the route without re-entering anything.
- **Executable agents** — add any ACP-compatible executable on the plugin's own
  row in the settings dialog's navigation; it becomes a normal provider/model
  route. Everything the composer shows comes from the agent's own `session/new`:
  the model list (a real `session/set_model` switch), the thinking control
  (`thought_level` — MiniMax Code publishes `thinkingEffort` with
  default/low/medium/high/xhigh/max) as the reasoning picker, and
  `promptCapabilities.image` as the attachment gate. The effort is applied with
  `session/set_config_option` on the same session, after the model switch. An
  agent that advertises one model per thinking level — Antigravity lists
  `gemini-4-hydrogen-high`, `-low`, … and offers the same levels as
  `thought_level` — is folded into one row: the level a turn asks for picks the
  id sent with `session/set_model`, so the model id and the thinking option can
  never disagree. A lone id that merely ends in a level keeps its own row.
- **Unified composer selector** — choose DSH host (all native providers), the
  native Codex CLI, or configured ACP executable agents, then pick model and
  reasoning effort without leaving the conversation.

## Install

```sh
dsh plugin --profile desktop add /absolute/path/to/dsh-demiurge
```

Set `codexBin` to override automatic discovery. The plugin checks `PATH` first,
then the ChatGPT and Codex apps in `/Applications` and `~/Applications` on macOS.
For multiple Codex accounts, install the Codex ACP adapter:
`npm install -g @agentclientprotocol/codex-acp`.

## What it does and does not do

| | |
|---|---|
| Codex's own MCP servers and tools | ✅ used, because the real CLI runs |
| Codex's `AGENTS.md` | ✅ loaded by Codex itself |
| Switching model route mid-conversation | ✅ history untouched, next turn only |
| Switching agent preset | ❌ the host locks a preset after the first turn |
| Codex desktop plugins | ❌ unverified; only `~/.codex` MCP servers and ChatGPT connectors were observed working |
| Parallel & closed-loop orchestration | ✅ built-in Workspace Orchestration Canvas (nested loops, playbooks, `PROJECT_MEMORY.md`, `AGENTS.md`) |

Tool calls Codex makes for its own tools are mirrored into the transcript as
collapsible activity blocks. Codex has already executed them, so the host is
never asked to run them a second time. Every agent runs its own tools and its
own MCP servers; the bridge advertises no host tool to a child. Sharing a server
between agents is a configuration task, and it lives in Settings → MCP.

A turn also stays open while the agent reports a subagent still running — a
background one closes its tool call the moment it is launched, so only the
agent's own delegation view says the work is in flight. What the subagent reports
back lands in the turn that started it instead of the next one.

## Configuration

Every key is documented in [`cordis.patch.yml`](cordis.patch.yml). The ones
worth knowing:

- `codexEnabled` — `false` deletes the Codex route. It is an external CLI this
  plugin starts, not a host model, so the settings page deletes and restores it
  from the card's own ×: the plugin unregisters `codex-native`, closes the CLI
  process, and the route leaves the model picker, `switch_backend` and the quota
  badge. Absent means enabled.
- `codexBin` — absolute path to `codex`; `null` enables automatic discovery.
- Codex models always come from the real `codex app-server` `model/list` response,
  including display names, input modalities, reasoning efforts, and defaults.
- `handoffTokenCap` / `handoffByteCap` — history budget. Whole items are dropped,
  never cut in half, and the coverage note lists what was left out. The work
  reserve (a quarter of the window, at least 16k) is released once the native
  thread reports its own context usage: that session compacts itself. Tool
  activity — calls, and their outputs or failures — is replayed as text, so a
  model that takes over knows what was already run. The newest tool outcome
  outranks older paragraphs when the budget is tight.
- Omitted items stay readable to the host: the plugin keeps the last 400 texts
  per session (32k chars each), and the host's own `handoff_read({itemId})`
  returns one of them on demand. A child agent has no channel to that tool, so
  the coverage note lists the dropped ids only.
- Attachments: images in the newest user message are forwarded. For Codex they
  become `{type:'image', url}` data-URL items on `turn/start` — the shape the CLI
  accepts (probed on 0.174.0; `local_image`/`image_url` are rejected and the host
  names the variants `text|image|localImage|audio|localAudio|skill|mention`). For
  an ACP agent they become `{type:'image', data, mimeType}` blocks, and only when
  that agent advertises `promptCapabilities.image`. Nothing is sent blindly: the
  model's own `inputModalities` decides, and a drop is recorded as
  `images-not-forwarded` with the reason. Each forwarded image reserves 8k tokens
  of the history budget (files would reserve 4k, but the app-server has no file
  part, so files stay ledger-only as `attachments-not-forwarded`).
  Per-image and per-turn byte ceilings (4 MB / 12 MB) keep one JSON-RPC frame
  inside the wire limit.
- `modelOverrides` — per-model numbers for the non-native routes; empty by
  design. Every field defaults to what the agent itself reports (a model's
  context window, its image input, its reasoning efforts), and an override only
  exists for what an agent omits or gets wrong:
  ```yaml
  modelOverrides:
    minimax-code:
      minimax/MiniMax-M4: { contextWindow: 400000, image: true, reasoningEfforts: [low, high] }
  ```
  Only fields the route can actually apply are honoured. An ACP agent can be
  told: `contextWindow` goes out as `session/set_config_option`. `codex-native`
  exposes nothing — `model/list` reports no window and `turn/start` has no window
  or output knob, so the settings page shows that catalog read-only instead of
  offering a knob that changes nothing. `null`/absent/empty always means "follow
  the official value", so a wrong entry is deleted rather than patched.
  Settings → Providers → Models lists every model on one collapsed line; opening
  a line shows the official values as placeholders, and editing switches that
  row to `overridden`. Up/down arrows on each row move it in the list; the order
  is saved as `modelOrder` and the composer picker follows it, with newly
  advertised models appended in catalog order. One button next to the fetch
  button switches every model of the route on or off. The 「获取模型列表」 button
  fetches only the route on screen, and the result is kept in `modelCachePath`:
  opening a route reads that last fetched list, so a restart still shows the
  models without starting any agent, and only the button starts the agent again.
  The merge happens once, in `lib/model-overrides.mjs`, so the composer catalog,
  the turn and the settings page agree.
- `modelDisabled` — provider id → model ids switched off in Settings → Providers
  → Models. A deactivated model stays in the catalog and in the settings list,
  but the composer model picker does not offer it:
  ```yaml
  modelDisabled:
    minimax-code: [minimax/MiniMax-M3.1-Flash]
  ```
- `modelOrder` — provider id → model ids in the order set with the up/down arrows;
  ids not listed follow in catalog order:
  ```yaml
  modelOrder:
    codex-native: [gpt-6.2-astra, gpt-6.2-sol]
  ```
- `mcpOrder` — MCP server ids in the order set with the up/down arrows on
  Settings → MCP; ids not listed follow in backend order:
  ```yaml
  mcpOrder: [zotero, exa]
  ```
- No route supports native video input: every Codex model reports
  `inputModalities: [text, image]`, and ACP's `promptCapabilities` has no video
  content type (`image`, `audio`, `embeddedContext` only). A video would have to
  reach an agent as a file or as extracted frames.
- `mirrorTools` — set `false` to keep Codex tool calls out of the transcript.
- MCP sync has no configuration of its own: Settings → MCP reads each agent's
  own file (`~/.codex/config.toml`, `~/.claude.json`, the DSH profile, …) and
  writes the agent you tick back into that same file. The injection mode next to
  it writes no agent file at all.
- `mcpInjectPath` — where the injected-server selection is kept; `null` uses
  `$DSH_HOME/demiurge/mcp-inject.json`.
- `dshProfileDir` — optional override for the DSH profile whose MCP rows are
  read as a source (the folder containing `cordis.patch.yml`). When absent the
  running profile is auto-detected from the Host environment/arguments as
  described above, so Desktop reads `profiles/desktop` instead of falling back
  to `profiles/web`.
  MCP routes: `GET /api/demiurge/mcp` (matrix + injection state),
  `POST …/mcp/sync`, `POST …/mcp/inject`, and `POST …/mcp/tools`
  (`{ keys, refresh? }`, up to eight variant keys). The tools route resolves
  the raw definitions server-side and answers `{ ok, tools: [names], count,
  source, key, at, cached }`; a failed probe is HTTP 200 with `{ ok: false,
  error }`, and no secrets or raw stderr are returned.
- `sandbox` — `null` follows the DSH permission picker.
- `approvalPolicy` — `null` follows the DSH permission picker; otherwise `never`,
  `on-request`, or `unless-trusted`. DSH's `ask` maps to `on-request` and `never`
  to `never`, so approval cards appear exactly when the host itself would ask.
- `approvalStorePath` — session grant file; `null` uses
  `$DSH_HOME/demiurge/approvals.json`.
- `modelCachePath` — where the settings page keeps the last fetched model list
  per route; `null` uses `$DSH_HOME/demiurge/models.json`.
- `acpIdleShutdownMs` — how long an ACP executable session stays resident after
  its last turn. `0` keeps it until the plugin unloads.
- `agents` — ACP executable entries (`id`, `name`, `command`, `args`, `env`,
  `models`, `enabled`, `template`). Edit this list under Settings → Executable
  agents. `models` is only a fallback: an agent that advertises models in its
  `session/new` response wins. `enabled: false` keeps the entry configured but
  skips registering it as a route. `template` is the common-agent template that
  prefilled the row; it is only used to show install/sign-in hints and choose
  the sign-in command, and the actual command line always wins for launching.
  The Add provider menu offers Codex (native route), Codex ACP, Claude Code,
  Google Antigravity, Kimi Code, MiniMax Code, Grok Build, Qoder CLI and Qoder
  CLI CN.
  Shipped defaults: MiniMax Code (`mcode acp`), Qoder CLI (`qodercli --acp`) and
  Qoder CLI CN (`qoderclicn --acp`).

  For multi-account templates, account isolation is stored directly in `args`:
  MiniMax routes append `--profile <name>` (probed through
  `~/.minimax-<name>`); Qoder routes prepend `--config-dir <folder>`.
  Antigravity routes store isolation in `env` (`HOME`, `USERPROFILE`,
  `AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1`); Codex ACP routes store `CODEX_HOME` in
  `env`. Added Antigravity/Codex ACP accounts use
  `<agentAccountsDir>/<provider-id>` as their home; the Codex ACP template is
  always isolated, while the first Antigravity route uses the CLI default home.
  `GET /api/demiurge/providers` returns the account folder root as
  `agentAccountsDir` for the settings page. Login and status commands use the
  same account arguments and environment, so each provider signs in and reports
  status for its own account; the login terminal receives the provider's `env`
  (and creates an isolated home folder if needed).
- `agentAccountsDir` — root directory for per-account folders created by the
  settings page: Qoder config directories, Antigravity isolated homes and
  Codex ACP `CODEX_HOME` directories. Each provider uses
  `<root>/<provider-id>`. `null` uses `$DSH_HOME/demiurge/accounts`.

  The readiness check is exposed as `POST /api/demiurge/agent-detect`
  (`{ agent, action: 'detect' | 'test' }`) and sign-in terminal launch as
  `POST /api/demiurge/agent-login` (`{ agent }`). Both accept the staged
  agent fields from the settings page; detection never registers a route or
  writes into the project directory. `GET /api/demiurge/providers`
  returns the stored checks as `agentChecks` keyed by the agent's command-line
  signature.
- `agentChecksPath` — where the last readiness check per agent signature is
  stored so it survives closing the settings page and restarting DSH; `null`
  uses `$DSH_HOME/demiurge/agent-checks.json`.

  Qoder publishes two packages at the same version with separate accounts:
  `@qoder-ai/qodercli` (international) and `@qodercn-ai/qoderclicn` (China, phone
  sign-in). They install side by side as `qodercli` and `qoderclicn`, and are
  configured here as two independent routes. An agent needs its package plus a
  one-time sign-in (`mcode login`; `qodercli` / `qoderclicn`, or
  `QODER_PERSONAL_ACCESS_TOKEN` in `env`). Until then `listModels` records
  `acp-catalog-failed` in the ledger with the agent's own message and the route
  falls back to a single `default` model.

  On Windows these are `.cmd` shims, which the sandboxed subprocess launcher
  cannot execute from a bare argv; the plugin reads the node entry out of the
  shim and starts node on it directly.

  An agent that publishes only `currentModelId` (both Qoder builds) gets exactly
  one selectable entry and keeps model choice to itself; switching models stays
  with its own `/model` command.
- `hostHeapGuardMb` — refuse a new Codex turn above this host heap usage, so the
  host fails with a readable error instead of a hard out-of-memory exit. `0`
  disables the guard.
- `hostHealthIntervalMs` / `hostStallMs` / `hostHeapStepMb` — sample the host
  process into the ledger. An entry is written only when the heap moved by
  `hostHeapStepMb` or the event loop drifted by `hostStallMs`. `0` for the
  interval disables the sampler. It records how much and when, never which
  plugin caused it.

## Development

```sh
npm test             # every suite; spends no Codex quota
npm run test:mapper   # replays scripts/fixtures/*.jsonl through the mapper
npm run test:approval # approval mapping, grants, and idle-timeout regression
npm run test:host     # host routes, process lifetime, heap guard
  npm run test:agent-check # agent templates, readiness checks, login launcher
  npm run test:mcp      # every agent's MCP config format, round trip, conflicts
  npm run test:mcp-tools # MCP tools/list probes, transports, redaction, cache
npm run test:host-monitor # heap and event-loop sampling contract
npm run test:acp      # ACP executable adapter, settings registration, permissions
npm run test:client   # quota badge, tool card, settings page, MCP matrix
npm run e2e:abort     # aborts a real Codex turn; spends quota
npm run e2e:approval  # captures a real approval request and denies it; spends quota
```

The suites drive a fake app-server, so they run without DSH and without an
account.

An end-to-end check against a real Codex, in an isolated profile:

```sh
dsh plugin --profile headless add /absolute/path/to/dsh-demiurge
dsh --profile headless --patch scripts/e2e-codex-native.patch.yml "say READY"
```

The patch overlay points the profile's default model at `codex-native`, so the
profile itself stays untouched.

## Known limits

- The process runs in the background without a console window on Windows. It
  exits as soon as no model calls are active, including after a catalog-only
  `model/list`. Other active sessions are not interrupted.
- History is injected at turn boundaries only. Injecting mid-turn makes Codex
  re-sample.
- A failed injection drops the thread mapping rather than retrying, because a
  retry could duplicate history.
- Switching routes makes the host compact history with the *previous* route
  first, so the previous route must still have a working adapter.
- `outputSchema` is forwarded unchanged to `turn/start` when a caller supplies
  it. DSH 0.3+ `GenerateOptions` supports structured output natively; when absent,
  there is no composer control for it. A real 0.174.0 probe passed a raw schema
  through this adapter and received conforming JSON. The old
  `ActiveTurnOutputSchemaMismatch` came from a probe that started several turns
  on one active thread without waiting for completion.
- `mcpServer/elicitation/request` maps form schemas to DSH questions and coerces
  answers back to the declared types. `openai/userVerification` is declined;
  its real flow is a separate verification protocol.
- Session grants are exact-operation matches, not blanket permissions. Use
  `/backend-approvals clear` to revoke them.
- The native CLI follows the host's permission picker by default: the sandbox
  and approval policy of each turn are read from the session's `sandbox/mode`
  and `approval/policy` state. Override it for future turns with
  `/backend-approval-policy on-request read-only` (or `workspace-write`), and
  return to following the picker with `/backend-approval-policy host`.
- Tool activity is still stored as a reasoning block because the host executes
  every `tool-call` block. The Client renderer upgrades marked native activity
  to a card only when the disclosure is expanded.
- The quota badge polls the authenticated same-origin `connection.fetch` route
  `/api/demiurge/quota` every 30 seconds and keeps the last snapshot during
  a disconnect. Unauthenticated requests receive 401 from the shared API carrier.
- ACP executable agents are a transport bridge, not a full port of T3code's
  orchestration runtime. They own their tools and sessions; DSH receives text,
  reasoning, tool activity, model options, and permission requests. Host tools,
  terminal/fs client capabilities, ACP elicitation, and native resume are not
  proxied.

License: MIT
