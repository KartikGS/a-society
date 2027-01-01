# A-Society Runtime Invocation

## Startup

### `npm --prefix ./a-society/runtime start`

Starts the local runtime UI server, prints the resolved workspace and A-Society checkout, attempts to open the browser (unless `A_SOCIETY_OPEN_BROWSER=false`), and prints the local URL to `stderr`.

Run from the workspace root:

```bash
npm --prefix ./a-society/runtime start
```

Default URL:

`http://localhost:3000`

Optionally choose the port with:

`A_SOCIETY_UI_PORT`

Example:

```bash
A_SOCIETY_UI_PORT=4010 npm --prefix ./a-society/runtime start
```

The runtime has two roots:

- The **A-Society checkout** is the folder its `runtime/` sits in. The runtime contracts, the a-docs manifest, the current framework version (`CHANGELOG.md`), and the general index come from there.
- The **workspace** holds your projects and the runtime's `.a-society/` folder: flow state, settings, secrets, skills, and feedback reports.

By default the workspace is the parent of the checkout, which must then be named `a-society`. That is the layout `install.sh` creates.

`A_SOCIETY_WORKSPACE` sets the workspace explicitly. It must be an absolute path to an existing folder.

The runtime refuses to start in two cases: the workspace contains an `a-society` folder that is not this checkout, or this checkout sits inside the workspace under any other name. Two runtimes therefore never share one workspace's state.

At startup the runtime prints `[runtime/server] Workspace: <path>` and `[runtime/server] A-Society checkout: <path>` to `stderr`.

`A_SOCIETY_OPEN_BROWSER=false` stops the browser tab from opening.

If the selected port is already in use, the runtime prints a clear error and exits non-zero.

### Running a development runtime

1. Develop A-Society in a second checkout, never in the `a-society/` checkout your runtime runs from. Keep that checkout on `main`: update it with `git -C a-society pull`, then restart the main runtime.
2. Create the dev checkout next to `a-society/`, either as a clone (`git clone https://github.com/KartikGS/a-society.git a-society-dev`) or as a worktree (`git -C a-society worktree add ../a-society-dev -b <branch>`).
3. Work on it from your main runtime like any project. Its flows write to `a-society-dev/`, and their records go under `.a-society/state/a-society-dev/`. They run on the main runtime's contracts, which match the code executing them. The dev checkout's own contracts take effect only in a dev runtime.
4. To try the dev checkout's runtime, run from the workspace root:
   ```bash
   npm --prefix ./a-society-dev/runtime install
   npm --prefix ./a-society-dev/runtime run build:ui
   mkdir -p "$HOME/a-society-scratch"
   A_SOCIETY_WORKSPACE="$HOME/a-society-scratch" A_SOCIETY_UI_PORT=3100 npm --prefix ./a-society-dev/runtime start
   ```
   - Keep the scratch folder outside your main workspace; otherwise the main runtime lists it as a project.
   - For a throwaway run, use `A_SOCIETY_WORKSPACE="$(mktemp -d)"`.
   - Both variables may instead go in `a-society-dev/runtime/.env`, with an absolute path.
5. The dev runtime reads and writes only the scratch workspace's `.a-society/`. It never touches your main workspace's state, settings, or secrets.
   - The scratch workspace starts empty. Add a project folder (`mkdir "$HOME/a-society-scratch/demo"`), and configure a model in Settings or turn on agent mode.
   - To reuse your models, copy `settings.json` and `secrets.json` from your main workspace's `.a-society/` into the scratch workspace's `.a-society/` yourself.
6. A dev checkout started without `A_SOCIETY_WORKSPACE` refuses to start, because its folder is not named `a-society`. One pointed at your main workspace also refuses, because that workspace belongs to `a-society/`.

### Model Configuration

The runtime server can start without a model, but runtime work cannot proceed until the operator either configures and activates at least one model in the Settings UI or turns on [agent mode](#agent-mode) with a ready coding agent.

- Provider, model ID, base URL, and API key are configured in Settings
- Saving a model runs a small sample request before persisting the configuration; validation failures are shown to the operator
- Anthropic thinking effort can be set to `none` to omit the Anthropic `output_config.effort` request parameter for models that do not support it
- Anthropic models expose a prompt cache TTL setting: `5m` by default, or `1h` for long-lived cache entries. The setting is persisted on every model but only Anthropic requests use explicit cache controls.
- The Settings modal stays open until a usable active model exists or agent mode has a ready coding agent
- The runtime model is chosen in Settings; environment variables in `.env` do not select it

### Agent Mode

Agent mode runs each role turn on a coding agent installed on the operator's machine instead of the runtime's own API calls. It is set in Settings under `Agent mode`. Supported agents: **Claude Code**, versions `2.1.304` up to (not including) `2.2.0`.

- The runtime launches the installed `claude` CLI headlessly (`claude -p`), once per turn, as the operator signed in to it. It never reads, stores, or passes credentials. Billing follows the CLI's own sign-in; if `ANTHROPIC_API_KEY` is set in the runtime's environment, Claude Code uses that key instead of a subscription sign-in.
- `Check agent` reports whether the CLI is installed (on `PATH`, or at the optional executable path), whether its version is in the supported range, and its sign-in method and plan. The check runs again before every turn, because the CLI updates itself; a turn on an unsupported version is refused with the supported range in the message.
- The backend is fixed per flow when the flow is created and recorded as `turnBackend` in `flow.json` (flows without it run on API models). Changing the setting affects new flows only; existing flows keep the backend they started with.
- Each role instance runs on a host model and effort chosen per role: Claude Code offers `Opus`, `Sonnet`, `Haiku`, `Fable` (passed as `--model`) and effort `low`, `medium`, `high`, `xhigh`, `max` (passed as `--effort`), or `Host default` for either. The choice resolves in this order: the flow's saved selection → the project-level role default for the active agent (see [Project-level settings](#project-level-settings)), saved as the flow's selection → when automation for models is `Auto`, the host default → otherwise the role configuration prompt asks for it. As in API mode, a project default applies only to role instances that have no valid saved selection yet; a saved selection naming a model or effort the agent no longer offers, or a different agent, counts as none. The selection is saved as `roles/<roleKey>/host-model.json`. Backward-pass and feedback turns use the saved selection, or the host default when there is none. If `CLAUDE_CODE_EFFORT_LEVEL` is set in the runtime's environment, it overrides the selected effort.
- The agent manages its own skills, MCP servers, web search, and automatic compaction. The runtime's skills and MCP role configuration and its own auto-compaction do not apply to agent-mode flows; manual compaction does (see [Context compaction](#context-compaction)). Project-level role defaults for API model, skills, and MCP apply to API flows only.
- The agent's reply streams into the feed as it is written (`--include-partial-messages`), like API turns.
- The runtime still owns the workflow, handoffs and their validation, records, closure, the backward pass, and feedback.
- Each role conversation is resumed by id on every turn, and by default a role starts a new one at each node (see [Role conversation per node](#role-conversation-per-node)). Only messages the agent has not yet received are sent (node entry, human reply, repair, continuation); the role's context bundle is passed as a file (`roles/<roleKey>/host-system-prompt.md`) on every turn. If the agent no longer has the conversation (for example after its own session cleanup), the runtime starts a new one seeded with its transcript record, up to 60 KiB.
- The agent works in the project folder and may write there and in the record folder; it may read anywhere in the workspace. The workspace's feedback folder (`.a-society/feedback/`) is writable only for the feedback step.
- A turn that leaves `workflow.yaml` or a workflow part (`workflow-parts/<node-id>.yaml`) invalid, or that changes a workflow file its node may not change, gets a repair message before its handoff is applied.
- The composer footer shows the agent's plan usage (5-hour and 7-day windows) next to the context ring. In agent mode the ring measures the role's context against the point where Claude Code compacts on its own: 400,000 tokens, or `CLAUDE_CODE_AUTO_COMPACT_WINDOW` when it is set in the runtime's environment to 100,000 or more.

### Role Configuration

Each role instance can be configured once per flow:

- The first time a role instance is activated in a flow, the runtime suspends that node as awaiting human input with reason `role-configuration` when there is anything for the operator to choose
- The role configuration banner shows only the subsections that apply: Model when more than one model is configured, Skills when the workspace has at least one valid skill, and MCP servers when servers are configured
- The operator submits the role configuration once; the selected model applies to that role instance's turns, improvement-phase turns, and compaction turns; selected skills and MCP servers apply to model turns for that role instance, including improvement-phase turns
- Once the role is fully configured, a `Role Configuration` result feed item shows its complete effective configuration by **name** — the model, skills, and MCP servers it will run with, whether decided manually or automatically. The awaiting prompt is carried by the interactive banner only and produces no feed item of its own
- Model selection is persisted as `roles/<roleKey>/model.json`; selected optional capabilities are persisted as `roles/<roleKey>/capabilities.json`
- A node awaiting `role-configuration` does not accept a text reply
- With exactly one configured model and no skills or MCP servers, no role configuration is requested and the active model is used
- In agent-mode flows the banner offers the agent's models and effort levels (with `Host default`) instead of API models, and no skills or MCP servers
- If a selected model is later deleted or becomes unusable while multiple models remain configured, the role re-prompts at its next activation; if a selected skill or MCP server is later removed, it is dropped at use time without re-prompting
- When project-level settings configure a role's model, skills, or MCP servers, those are written as the flow's selection before this prompt is evaluated, suppressing the prompt for the configured dimensions (see [Project-level settings](#project-level-settings))

#### Automatic selection

Model, skills, and MCP-server selection can each be switched from manual prompting to automatic selection — independently — via a toggle in the matching Settings tab (`Models`, `Skills`, `MCP`). The mode is global per dimension (it applies to every role instance) and defaults to **manual**, preserving the prompt-based behavior above.

- When a dimension is set to **automatic** and a role instance reaches it undecided, the runtime runs one independent selection turn — like compaction, a system-mode turn on the **active model** — briefed with the role's own workflow-snapshot nodes (their guidance, inputs, work, and outputs) so it can match capabilities to the role's responsibilities, and persists the choice so the manual gate reads that dimension as decided and the node is not suspended for it
- This runs at most once per role instance per flow: once a dimension is decided, every later activation of that role instance (any of its nodes) reuses the persisted choice without another turn
- The turn's input is only the dimensions that actually need a decision: models are included only when more than one is configured (a single model is used as-is, with no turn); skills and MCP servers are included only when at least one is configured. If no dimension needs an automatic decision, no turn runs at all
- Dimensions are independent: e.g. Model and Skills can stay manual while MCP is automatic. The node then suspends for `role-configuration` showing only the manual dimensions, and the operator's submit never overwrites a dimension that was already decided automatically
- The turn appears in the role feed as a single, always status-only strip — running, then green on success or red if it falls back. The chosen configuration is shown by name in the `Role Configuration` result bubble once the role is fully configured: immediately after the turn in a pure-auto run, or after the operator's manual submit when a manual dimension still follows
- Failure is two-tier: malformed model output is corrected with a bounded re-prompt; a transport error (network/timeout) or exhausted retries leaves the affected dimensions undecided and falls back to the manual `role-configuration` prompt — automation never blocks a flow on its own failure

Skills are folders at `{workspace}/.a-society/skills/<name>/`, each with a `SKILL.md` (name + description frontmatter, markdown body) and optional bundled resources (`scripts/`, `references/`, `assets/`). The runtime injects only selected skill names, descriptions, and `SKILL.md` paths into the role's system prompt; the agent reads the body and any `references/` on demand with `read_file`, and runs any bundled `scripts/` through the consent-gated `run_command` (bash) tool. The runtime never auto-executes skill scripts — but an imported skill may include runnable code, so import from trusted sources. Skills are imported (not created) in Settings under `Skills`.

### MCP Servers

MCP servers are configured in Settings under `MCP`.

- Server names must match `^[a-z0-9-]{1,32}$` because they become the namespace segment in model-visible tool names
- Stdio servers store command, args, and env-var names in settings; env-var values are stored in `.a-society/secrets.json`
- HTTP servers store URL and header names in settings; header values are stored in `.a-society/secrets.json`
- Saving a server connects to it and runs `tools/list`; failures block the save, and discovered tool names are stored for display and role configuration
- Selected tools are exposed as `mcp__<server>__<tool>`
- If a selected server is unreachable when a role first needs it, that server's tools are absent for the role and the role feed records an MCP notice
- If a server dies mid-flow, the tool remains in the role's frozen tool snapshot and returns an error result when called

### Web Search Connectivity

Web search is Tavily-backed. Enabling it in Settings requires a Tavily API key, and successful tool calls require outbound HTTPS access from the runtime process to:

`https://api.tavily.com/search`

If the runtime is launched from a sandboxed command environment without network access, `web_search` calls fail with a network error even when the API key is valid. Start the runtime from a normal operator terminal, or grant network access to the runtime process before relying on web search.

---

## UI Modes

The browser UI has two operator modes.

### Operator UI shell

Shell behavior common to both modes:

- **Theme** — a Light / Dark / System control sits in the sidebar dock next to Settings. The preference persists in the browser (`localStorage`); System follows the OS theme live. The page is stamped before first paint, so there is no theme flash on load.
- **Layout** — the sidebar/graph/chat panes are resizable with minimum widths, and the layout persists across reloads in the browser. Below 1100px the graph and chat stack vertically; below 720px the project sidebar becomes an overlay drawer opened from the workspace toolbar.
- **Connection** — when the WebSocket to the runtime drops, a "Reconnecting to runtime…" pill appears top-center and controls disable until the socket reconnects (automatic, 1 s retry).
- **Notifications** — errors and settings-save confirmations appear as stacked toasts (top-right); errors persist longer and can be dismissed.
- **Confirmations** — destructive actions (deleting flows, models, skills, MCP servers) confirm in an in-app dialog. **Deleting a project requires typing the project folder name** before the confirm button enables.
- **Chat rendering** — assistant markdown supports GFM tables, strikethrough, and task lists with syntax-highlighted code blocks; links in agent output open in a new tab so the console is never navigated away.

### 1. Project Selector and Owner Chat

Fresh starts open in the project selector. The selector has these startup paths:

- Existing projects with `a-docs/`
- Existing projects without `a-docs/`
- Create a new project
- Update an initialized project whose `a-docs/` are behind the current framework's release line (see [Framework version and the update flow](#framework-version-and-the-update-flow))

Selecting a project with `a-docs/` starts the normal stored Owner draft flow.

Selecting a project without `a-docs/` or creating a new project runs scaffold first, creates a runtime-owned initialization record folder under `.a-society/state/<project>/<flow-id>/record/` with a single-node Owner workflow, injects initialization guidance and the A-Society general index as active artifacts, and then runs that stored flow.

### Framework version and the update flow

The canonical current framework version is declared in `CHANGELOG.md` YAML frontmatter (`a_society_version`). Each initialized project records the version its `a-docs/` conform to in `a-docs/a-society-version.md` frontmatter (same key). The version is stamped automatically at initialization and is a compulsory, parseable surface validated by runtime health checks.

`GET /api/projects` reports, per initialized project, its recorded `aDocsVersion`, the `currentVersion`, and `updateAvailable`. An update is available only when the project is behind by a **release line**: the minor version while the major version is 0, and the major version from 1.0 on. Patch differences never offer an update. For example, 0.3.0 is current with 0.3.3 but behind 0.4.0; 1.2.0 is current with 1.9.0 but behind 2.0.0. Starting an update flow is refused under the same rule. When an update is available, the project selector shows an **Update** button next to the project's settings (⋮) control.

Choosing Update starts an Owner-only update flow. Like initialization, it creates a runtime-owned record folder with a single-node Owner workflow, but it does **not** scaffold or modify the project's `a-docs/`. It injects the runtime update guide, an update brief (recording from/to versions and the changelog), and the A-Society general index. The Owner migrates the `a-docs/` to the target version and bumps `a_society_version` in `a-docs/a-society-version.md`. On forward-pass closure the `a-docs/` are validated like any other flow, and the optional feedback step runs with an `update`-kind feedback context.

Finish a project's open flows before updating A-Society: the runtime reads flow state only in its current format, and a flow saved in another format is listed as incompatible and cannot be opened. To keep working on an older version, run it from a separate clone.

The runtime injects `$A_SOCIETY_RUNTIME_RECORDS_CONTRACT` with the handoff contract in every managed session. It defines flow record placement, metadata, and writable scope.

- The runtime streams assistant text into the chat panel
- Runtime notices appear inline in the same operator feed
- Human replies are entered in the browser instead of terminal `readline`

The chat view remains active only until the first workflow node starts.

### 2. Graph Mode

The UI switches to graph mode on the first `role.active` operator event. `role.active` is emitted when a node is claimed and entered, not when a handoff merely makes that node ready.

- The workflow graph becomes the primary surface. It shows the record's `workflow.yaml` combined with the parts leads add in `workflow-parts/`, so the graph grows when a lead adds its part.
- Active (running), awaiting-human, backward, and completed nodes are color-coded; every other node, including one that is ready but not yet claimed, shows as pending
- The live operator feed remains available beside the graph
- Human replies are routed to the role/node chat that requested input

When a project has existing flow state, the client lists the project's saved flows in the left pane. Selecting a flow opens it as an in-app tab and scopes the URL to that active tab.

### Project-level settings

Each initialized project in the selector has a settings (⋮) control that opens a **project settings** modal (titled with the project name). A master **Enable project settings** toggle gates everything below; when off, the project behaves exactly as the per-flow defaults. Settings persist to `{workspace}/.a-society/state/<project>/settings.json`.

- **Roles** — per role, choose a default Model and optionally fix Skills and MCP servers. A configured dimension is written as the flow's selection for that role, when the flow has no selection for that role yet, before the activation gate, so the per-flow role-configuration prompt is suppressed for it; dimensions left unset fall back to the manual/automatic gate. Model/skill/MCP references are re-validated at use time and dropped if the underlying entry is removed. While agent mode is on, the role panel instead sets a **Host model** (and **Effort**) default for the selected agent, stored as `hostModels` per agent; `Use per-flow default` leaves it to the flow's role configuration. An unknown model or effort is ignored at use time.
- **Permission → Tools** — choose the project permission level (No / Partial / Full access) and edit the allowed bash commands. These seed each new flow's `consentState` at creation. While enabled, the chat-footer mode dropdown and the consent prompt's `Allow … for this project` button also write back to the project, so future flows inherit the change.
- **Permission → Improvement · Feedback** — preset the improvement mode (No improvement / Graph-based / Parallel) and feedback (Yes / No). When set, the matching end-of-flow gate is applied automatically and its modal is skipped; `Ask each flow` keeps the prompt. Graph/parallel improvement and feedback generation still require a usable model and fall back to the prompt when none is configured.
- **Delete project** lives at the bottom of this modal; the per-row delete (×) is removed for initialized projects (uninitialized projects keep it). Deletion asks the operator to type the project folder name in the confirmation dialog before it proceeds.

The active tab is mirrored in the URL as `/projects/:projectNamespace/flows/:flowId`. Switching tabs updates that route; loading the route reopens that flow.

---

## Operator Event Model

The browser UI replaces the old stderr/stdout split with a WebSocket event stream plus streamed assistant text.

### Server messages

- `init` — discovered projects
- `flow_summaries` — saved flow records for a selected project
- `operator_event` — flow lifecycle, role activation, tool calls, handoffs, repair requests, human-input pauses, and token summaries; includes `flowRef`
- `wait_start` / `wait_stop` — waiting for first token from the provider; includes `flowRef`
- `output_text` — assistant/model text streamed as it arrives; includes `flowRef`
- `flow_state` — full `FlowRun` snapshot after handoff changes, plus `backwardActive`; includes `flowRef`
- `error` — non-fatal server/runtime errors; includes `flowRef`
- `flow_complete` — emitted when orchestration fully completes; includes `flowRef`

### Human input behavior

When the runtime emits a `type: prompt-human` handoff signal, the runtime persists that node under `awaitingHumanNodes`. The operator replies in the browser from the requesting role/node chat, and the runtime resumes the same session without dropping out to a separate terminal prompt.

If more than one role instance is awaiting input, the browser message must identify the target role instance or node.

Human replies are queued durably on the flow and consumed by that flow's single live runner. The runner drains runnable work, sleeps when no work is available, and wakes when a queued reply arrives; it does not create a second runner for the same flow just to process operator input.

The runtime writes a queued human reply only if the targeted node or improvement role is still awaiting non-consent human input, or the targeted node is still suspended in `awaitingHandoff`, in the latest persisted flow state. If the node was already woken by handoff or otherwise stopped accepting input, the reply is rejected instead of leaving stale `pendingHumanInputs`.

A node awaiting a `prompt-human` reply can also be woken by a deliverable inbound handoff. If a human reply is already queued for that node, the queued human reply is consumed first and the inbound handoff is not injected into that human-input turn. If no human reply is queued, the inbound handoff wakes the same node, clears its awaiting-human suspension for the turn, and appends the normal reopened-node handoff packet before the model continues.

A node suspended with `await-handoff` can also receive targeted human input. Queued human input has priority over received handoffs: the runtime resumes the node with the human reply, removes the `awaitingHandoff` suspension, and does not inject inbound handoff artifacts into that human-input turn.

**Approvals.** A node with `human-colab: true` asks the operator before its forward handoff commits, with one artifact link per target, and, when it is the last owner node, before it closes the forward pass, with a link to the closure artifact when the signal names an `artifact_path`. A closure is only offered for approval after the closure checks pass; approving runs them again and is refused, leaving the closure staged, if they now fail. `Approve` commits the handoff or closure as emitted without re-running the role; `Decline` discards it and parks the node for guidance, which resumes the role to produce a revised handoff or closure. Staged approvals are persisted in `flow.json` (`pendingHandoffApprovals`, `pendingClosureApproval`) and survive a restart; the flow must be resumed before deciding. A node awaiting an approval does not accept a text reply.

Artifact links open in the document panel, which shows text files only from the flow's record folder and the project folder (symlinks are resolved before that check), up to 512 KiB; markdown files are rendered, other text is shown as plain text, and anything else shows the reason it cannot be shown. The panel reads `GET /api/flows/<project>/<flowId>/file?path=<path>` and `GET /api/flows/<project>/<flowId>/change-previews/<id>`; both are read-only and always answer with a document body that carries either the content or the reason it is unavailable.

When the forward pass closes, the runtime persists `status: awaiting_improvement_choice` in `flow.json`. The browser shows the improvement-mode modal from that persisted state and sends a dedicated improvement-choice message. This is runtime-level input, not a role/node `prompt-human` reply.

### Tool permission modes

The chat footer exposes three per-flow tool permission modes:

- `No Access` — permission-required tools ask each time; stored flow grants are ignored
- `Partial Access` — stored flow grants are honored: all edits if previously granted, and exact bash commands previously granted for this flow
- `Full Access` — permission-required tools run without prompting

File writes (`edit_file`, `write_file`) prompt with the target path and offer `Allow`, `Allow all edits for this flow` (`Allow all edits for this project` when project-level settings are enabled), or `Deny`. When the change can be shown, the prompt also has a **View change** link, which opens the document panel in place of the graph with a line diff of the file's current content against the new content. Viewing is optional; `Allow` and `Deny` behave the same either way. In API mode the runtime applies exactly the previewed change: if the file changed after the prompt was prepared, the write is not applied and the role is told to read the file again and retry. Writes to `workflow.yaml` or a workflow part are checked first. A write that would leave the workflow invalid, or that the node may not make, is rejected with the reason, and nothing is written. In agent mode the preview is the agent's denied `Write`/`Edit` rebuilt against the file on disk (several denials for one file are applied in order); allowing still grants the file for the rest of the turn, and the agent redoes the write itself. `MultiEdit`, `NotebookEdit`, binary files, and files or changes over 512 KiB show the path only. Previews are held in memory only while the prompt is pending.

Bash commands prompt with the exact command and offer `Allow this command`, `Allow this command for this flow` (`Allow this command for this project` when project-level settings are enabled), or `Deny`. Simple safe read-only commands such as `ls` do not prompt.

MCP tool calls prompt by default with `<server> · <tool>` and an argument preview. `Allow this tool for this flow` stores a per-tool grant under `consentState.mcp.allowedTools`; MCP read-only hints are not auto-allowed.

Permission state is stored on the active `FlowRun` as `consentState` in `flow.json`.

In agent mode the modes are applied as the agent's own permissions for each turn, with its permission prompts turned off: `No Access` allows reads only, `Partial Access` allows edits in the working folders plus the granted commands and MCP tools, and `Full Access` allows edits and all shell commands (file edits stay confined to the working folders). When the agent reports a denied write, command, or MCP call, the runtime shows the usual permission prompt after the turn; if the operator allows it, the turn is retried with the new permission, and if the operator denies it, the node pauses for guidance. A granted shell command is passed to the agent as a rule for the whole command plus one for each piece of a compound command (split on `;`, `&&`, `||`, `|`), because the agent checks pieces one by one. If the agent still refuses a granted request on the retry, the node pauses with a repair notice instead of retrying again. The agent itself may run some read-only commands without asking.

Agent mode can instead hand tool permissions to the agent: under Settings → Agent mode → Tool permissions, choose "Claude Code decides (auto mode)". Flows created with it run Claude Code with `--permission-mode auto`; Claude Code approves or refuses each action with its own auto-mode rules (see `claude auto-mode config`), may edit outside the working folders and run shell and network commands, and the runtime never prompts. The composer shows `Auto (agent decides)` instead of the permission dropdown. The choice is fixed per flow at creation (recorded as `turnBackend.permissions: "auto"` in `flow.json`); flows without it use the permission levels above.

When project-level settings are enabled, this mode and the granted bash commands are seeded from the project at flow creation, the footer's mode dropdown writes the project default, and the consent prompt's allow button reads `Allow … for this project` and persists the grant to the project (see [Project-level settings](#project-level-settings)).

---

## Session Startup and Continuity

### Required reading is loaded once at startup

When a session begins, the runtime resolves the active role instance to its base role and loads that base role's file from `a-docs/roles/<base-role-id>/required-readings.yaml` into the system prompt. These files are already loaded into the session at first turn. Role docs and bootstrap prompts must not instruct the model to reread those files by default.

After the required readings, the system prompt gives the role a paths command and the paths of the registered variables its loaded files use. Node entry does the same for the variables in the node's readings and work. The command resolves or registers any other variable without reading the index:

```bash
node <runtime>/bin/paths.mjs --project <project-root> get NAME
node <runtime>/bin/paths.mjs --project <project-root> add NAME <project-relative-path> --description "<text>" [--replace] [--general]
```

`get` checks `a-docs/indexes/main.md`, then `index.md`, and exits 1 when the variable is not registered. `add` writes to `a-docs/indexes/main.md` (or `index.md` with `--general`); when NAME is already registered it prints the existing path instead, and exits 1 if the path differs unless `--replace` is given. `get` runs without a permission prompt in both modes; `add` follows the flow's permission mode.

The chat's context ring tooltip shows the role's startup context: the size of its system prompt, in KB and estimated tokens.

Role ids ending in `_<number>` are separate role instances. For example, `owner_1` and `owner_2` both load `owner` required readings, but they use separate runtime sessions.

### Stored-flow startup only

The runtime does not bootstrap from empty orchestration state. A project must have a persisted flow before orchestration starts:

- initialized projects use a stored draft flow created by the server
- initialization runs use a stored single-node Owner flow created after scaffold

The runtime starts from persisted `runningNodes`. Fresh draft and initialization flows persist `owner-intake` in `runningNodes`; cold resume reuses the nodes that were already in `runningNodes` before the previous process died. The runner takes those initial running nodes, clears them from persisted state, and then claims them as live work. After those initial nodes drain, runnable work is derived from the flow state: pending human input, inbound handoffs, and visited nodes that still owe outgoing handoffs.

### Flow state scheduler fields

Forward-pass flow state persists only durable scheduler facts:

- `runningNodes` — nodes currently claimed by live runtime turns
- `awaitingHumanNodes` — nodes suspended for targeted operator input
- `pendingHumanInputs` — durable operator replies queued for the single flow runner to consume
- `receivingHandoff` / `awaitingHandoff` — durable handoff delivery and handoff suspension state

There is no persisted ready queue. At runner startup, persisted `runningNodes` are taken as initial work and cleared before live claims are made. Live operator replies wake the existing runner instead of re-entering cold-resume recovery.

### Same-node `prompt-human` resume

When a `type: prompt-human` handoff pauses execution, the active role-scoped transcript is preserved. On resume at the same node, the runtime reuses that same node session and appends only the new human reply.

If that same `prompt-human` node receives a handoff before a human reply is queued, the runtime treats the handoff as the wake-up signal instead of an interrupted-turn continuation. The existing role-scoped transcript and current-node conversation context are preserved, and the runtime appends a reopened-node packet containing the inbound handoff context.

### Role conversation per node

By default a role instance starts a new conversation each time it enters a different node, and for its backward-pass meta-analysis step. The meta-analysis entry names the role's `roles/<roleKey>/feed.json`, so the role can read its earlier turns and ground its findings in them. The new conversation gets a fresh system prompt and the node's full entry message, including its `required_readings`, even on a revisit. The node's feed in the chat keeps the whole history. Returning to the same node, as in a `prompt-human` resume, keeps the conversation.

Turn this off in Settings under `Agent mode` with `Start a new conversation for each node`. It applies to API and agent-mode flows alike, from each role's next node. With it off:

- when the same role instance appears again at a later node, the runtime reuses the flow-scoped role-instance session and appends a node-transition packet; the current node inputs are authoritative even though earlier discussion remains available
- when a backward handoff reopens a node for the same role instance, the runtime keeps the session and appends a reopened-node packet before continuing
- meta-analysis continues the role's forward-pass conversation

### Same-role-instance scheduling

Concurrent execution of the same role instance is serialized because a role instance has one flow-scoped session. If multiple runnable nodes share a role instance, the runtime claims only the earliest runnable node for that role instance; later same-role-instance work remains derivable from flow state or the runner's initial-node list until that role instance is free. Distinct role instances may run in parallel, including instances that share the same base role such as `owner_1` and `owner_2`.

### Context compaction

The runtime tracks the latest reported context usage per role session. When usage reaches the auto-compaction threshold, compaction runs immediately before that role's next model turn. This applies consistently across forward flow turns, backward-pass meta-analysis turns, and feedback turns.

Manual compaction from the browser uses the same model-request lifecycle as a normal role turn: `request_sent`, `receiving_response`, and `response_end`. The stop control can abort the compaction turn through the role's active abort controller.

Compaction archives the raw transcript in the role session, replaces active model input with a runtime-authored restoration message, resets the displayed context usage for that role, and preserves the compacted event as an audit/feed item.

In agent-mode flows the coding agent compacts its own context automatically, and the runtime never does. A manual compaction runs Claude Code's `/compact` on the role's conversation (`claude -p --resume <id>` with `/compact` on stdin) and records the context size Claude Code reports afterwards. It is refused when the role has no conversation yet, and Claude Code may decline a conversation too short to compact; if Claude Code no longer has the conversation, the role's next turn starts a new one.

---

## Role Conversations

The chat pane has a tab for each role instance in the flow's workflow (`workflow.yaml` combined with its workflow parts) and for any other role that has a feed. The Owner's tab is selected by default. A dot marks a role whose node is running or awaiting the operator, or, during the backward pass, a role whose improvement step is running.

Selecting a tab shows that role's feed: its messages, tool activity, and runtime notices. A role with no feed items yet shows an empty feed. Feeds are persisted per role in `roles/<roleKey>/feed.json` and replayed after a reconnect or a server restart. Clicking a node in the graph does not open a conversation.

---

## Runtime Signals

The runtime injects and consumes the machine-readable handoff contract from `$A_SOCIETY_RUNTIME_HANDOFF_CONTRACT`.

- `type: prompt-human` pauses the emitting node for targeted browser-entered human input
- `type: forward-pass-closed` ends the forward pass and pauses the flow at `awaiting_improvement_choice`; its optional `artifact_path` names the closure artifact. On a `human-colab` node the closure is first staged for operator approval (see [Human input behavior](#human-input-behavior))
- `type: meta-analysis-complete` is consumed during backward-pass orchestration
- `type: backward-pass-complete` closes the backward pass after the final feedback step

During backward-pass meta-analysis, the runtime assigns each role a deterministic findings path under the active record folder's `findings/` subfolder, using `<role-slug>-findings.md`. A meta-analysis session must write to that assigned path and return the same repo-relative path in `findings_path`.

When the runtime is waiting for human input, the UI keeps the current flow state and resumes the same role-instance-scoped session after a reply is submitted to the requesting role instance or node.

---

## Feedback Reports

### Where reports are saved

- If you approve feedback after the backward pass (or the project preset approves it), the feedback agent writes one report to `{workspace}/.a-society/feedback/<project>-<kind>-<flow-id>.md`. `<kind>` is `flow`, `update`, `initialization-greenfield`, or `initialization-takeover`.
- Reports stay outside the A-Society checkout, so the checkout stays clean and `git pull` keeps working.
- In both API and agent mode, only the feedback step can write to this folder.
- Nothing is sent anywhere. Submitting a report is a separate step you take yourself.
- When the report is saved, the flow's chat shows its full path, a **Copy path** button, and a link to the steps below.

### Submitting a feedback report

Reports are submitted as a pull request that adds the file to the `feedback/` folder of `KartikGS/a-society`. A-Society never uses your GitHub credentials; you run these steps yourself.

1. **Review the report.** Remove anything you don't want public: project names, paths, code, and customer or personal details. The pull request is public. The report's *Suggested PR Share Text* section gives a title and body you can use.
2. **Get a clone you can push from.** Do not use the `a-society/` checkout your runtime runs from; it stays on `main`.
   - *Without push access:* fork `KartikGS/a-society` on GitHub, then clone your fork outside your workspace:
     ```bash
     git clone https://github.com/<you>/a-society.git a-society-fork
     cd a-society-fork
     git remote add upstream https://github.com/KartikGS/a-society.git
     ```
     For later reports: `git fetch upstream`.
   - *Maintainers:* use a dev checkout (commit or stash your work first), then `git fetch origin`.
3. **Add the report on a new branch:**
   ```bash
   git switch -c feedback/<report-name> upstream/main   # maintainers: origin/main
   cp <workspace>/.a-society/feedback/<report-name>.md feedback/
   git add feedback/<report-name>.md
   git commit -m "feedback: add <report-name>"
   git push -u origin feedback/<report-name>
   ```
4. **Open the pull request** against `main` of `KartikGS/a-society`. GitHub shows a *Compare & pull request* button for the pushed branch; alternatively run `gh pr create --repo KartikGS/a-society --fill`. Use the share text from step 1.
5. **After it is merged,** your next `git pull` in `a-society/` brings the report in as a tracked file. You may then delete your local copy from `.a-society/feedback/`.

**Reports from earlier versions** were saved inside the checkout at `a-society/feedback/`. Before you pull again, move your own untracked reports out of it; `git -C a-society status --short -- feedback/` lists them with `??`. From the workspace root, run `mkdir -p .a-society/feedback && mv a-society/feedback/<report-name>.md .a-society/feedback/`, then submit them as above.

---

## State Location and Resume

- State directory: `{workspace}/.a-society/state`
- Settings directory: `{workspace}/.a-society`
- Feedback reports: `{workspace}/.a-society/feedback/`

The runtime persists flow state and role sessions under `{workspace}/.a-society/state/{projectNamespace}/{flowId}/`.

Per-project: `{workspace}/.a-society/state/{projectNamespace}/settings.json` — project-level settings (per-role model/skill/MCP defaults, permission seed, improvement/feedback defaults), applied to new flows only while its `enabled` flag is set.

Per-flow layout:

- `flow.json` — persisted `FlowRun`
- `roles/<roleKey>/feed.json` — persisted per-role browser feed (`FeedItem[]`) for replay after reconnect or server restart
- `roles/<roleKey>/transcript.json` — persisted role-instance-scoped session transcript for that role
- `roles/<roleKey>/model.json` — persisted per-role model selection for that flow (present once the operator has chosen a model for the role)
- `roles/<roleKey>/host-system-prompt.md` — agent-mode flows only: the role's context bundle, passed to the coding agent by file on every turn
- `roles/<roleKey>/capabilities.json` — persisted per-role selected skills and MCP servers for that flow, with per-dimension `skillsDecided` / `mcpDecided` provenance so skills and MCP can be resolved independently (manual or automatic); present once either dimension has been decided, including explicit empty selections

Resume behavior:

- Existing `FlowRun` state is read from `{workspace}/.a-society/state/{projectNamespace}/{flowId}/flow.json`
- Selecting a flow opens it in graph mode
- The browser feed is replayed from `{workspace}/.a-society/state/{projectNamespace}/{flowId}/roles/<roleKey>/feed.json` when available
- Role-scoped session continuity is preserved from persisted role transcript files
- Persisted `runningNodes` are taken as initial runner work and cleared before live claims are made

---

## Telemetry and Observability

Telemetry behavior is controlled by the following environment variables:

| Variable | Default | Description |
|---|---|---|
| `A_SOCIETY_TELEMETRY_ENABLED` | `true` | Set to `false` to disable telemetry bootstrapping |
| `A_SOCIETY_OTLP_ENDPOINT` | (none) | OTLP/HTTP collector endpoint |
| `A_SOCIETY_OTLP_HEADERS` | (none) | Comma-separated key=value pairs for OTLP export headers |
| `A_SOCIETY_OTLP_METRICS_INTERVAL` | `60000` | Metrics export interval in milliseconds |
| `A_SOCIETY_TELEMETRY_PAYLOAD_CAPTURE` | `false` | If `true`, capture full prompts and turns as telemetry events |
| `A_SOCIETY_ENVIRONMENT` | `production` | Sets the `deployment.environment` resource attribute |

If telemetry configuration is malformed or the SDK fails to initialize, the runtime warns on `stderr` and continues without exported telemetry.

Provider spans report prompt-cache usage when the provider returns cache counters:

- `gen_ai.usage.cache_read.input_tokens` — input tokens served from provider prompt cache
- `gen_ai.usage.cache_creation.input_tokens` — input tokens written into provider prompt cache; reported by Anthropic when present

Project-mode role turns opt into prompt caching. System-mode turns such as compaction and automatic capability selection do not write cache by default.

---

## Local Collector Example

```bash
export A_SOCIETY_OTLP_ENDPOINT=http://localhost:4318
export A_SOCIETY_OTLP_METRICS_INTERVAL=10000
```
