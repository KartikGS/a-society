---
a_society_version: "0.3.3"
---

<!-- On release, bump a_society_version above to match the newest released section below; the runtime reads it as the canonical current version. -->

# Changelog

All notable changes to A-Society will be documented here.

**Versioning.** Versions are `0.MINOR.PATCH` until 1.0. A minor release may change the `a-docs/` structure, templates, or contracts that initialized projects migrate to; the runtime offers **Update** when a project is behind by a minor version (from 1.0 on, by a major version). Patch releases need no `a-docs/` migration and never prompt an update.

---

## [Unreleased]

### Runtime

- **Workflow parts.** A flow's `workflow.yaml` now holds its lead level, and only Owner nodes may change it. Any other node adds the steps below itself in `workflow-parts/<node-id>.yaml`, which only that node writes. The runtime combines the two for routing, validation, the backward pass, and the graph, which grows when a lead adds its part. API mode rejects a bad workflow write before it lands; agent mode sends the role a repair message before its handoff is applied. See `runtime/contracts/workflow.md`.
- **Update** is offered only when a project is behind by a release line (the minor version while on 0.x, the major version from 1.0 on); patch releases no longer prompt.
- Feedback reports are now saved in the workspace's `.a-society/feedback/` folder instead of inside the checkout, and the chat shows where each report was saved, with a link to the submission steps. If you have reports in `a-society/feedback/` from an earlier version, move them out before your next `git pull`; see "Submitting a feedback report" in `runtime/INVOCATION.md`.
- `A_SOCIETY_WORKSPACE` sets the workspace folder explicitly, so a second checkout's runtime can run on another port against a separate workspace. `A_SOCIETY_OPEN_BROWSER=false` skips opening a browser tab at startup.
- **A new conversation per node.** By default a role starts a new conversation each time it enters a different node, and for its backward-pass meta-analysis step, with a fresh system prompt and the node's full entry message. The meta-analysis entry names the role's feed, so it can read its earlier turns. Returning to the same node keeps the conversation. Turn it off in Settings → Agent mode with **Start a new conversation for each node**; it applies to API and agent-mode flows.
- **Agent-mode compaction and context meter.** **Compact** runs Claude Code's `/compact` on the role's conversation instead of being refused. The context ring shows in agent mode, measured against the point where Claude Code compacts on its own (400,000 tokens, or `CLAUDE_CODE_AUTO_COMPACT_WINDOW`). Its tooltip shows the role's startup context size in every mode.
- **Paths command.** `runtime/bin/paths.mjs` resolves (`get NAME`) and registers (`add NAME <path>`, `--replace` to change) index variables, so no role reads the index. Each role's system prompt names the command and lists the paths of the variables its loaded files use, and node entry does the same for the node's readings and work. `get` runs without a permission prompt.
- The draft intake node carries the project's own `owner-intake` work from its workflow, followed by the draft's notes, instead of replacing it.
- Improvement and feedback choices no longer appear in the chat as if you had typed them.
- The runtime reads only per-role `a-docs/roles/<role>/required-readings.yaml`; a shared `roles/required-readings.yaml` is not read.
- `runtime/INVOCATION.md` states the update rule: finish open flows before updating A-Society, because flows saved in another state format are listed as incompatible.
- Flow links use only the `/projects/<project>/flows/<flow>` form; a `?project=…&flow=…` link no longer opens a flow.

### Library

- **Work delegation by domain.** Each role decides at its own level and hands lower-level work to the role that owns it. The Owner routes from docs to domain leads, and each lead plans its own part of the flow. When nothing is wrong, work is checked only by the role that did it and by its reviewer, and roles above rely on the reported result. To migrate a project's `a-docs/`:
  - Add the work-delegation invariant from `general/instructions/agents.md` to `agents.md`. It counts as one invariant.
  - List `agents.md` first in every role's `required-readings.yaml`.
  - Add a domain summary to each domain lead's `ownership.yaml` in the new `summary` field: what the domain provides today, and where it ends. A domain lead is a role the Owner allocates work to. In an Owner-only Update flow, write a first summary for each lead from its docs; the lead corrects it the next time it finishes work.
  - Keep in each role's `required-readings.yaml` only what it needs at every node: `agents.md`, the role's `main.md` and `ownership.yaml`, and the vision for the Owner only. Move the index, the log, the workflow definition, and stage guidance to the `required_readings` of the nodes that use them, and list each domain lead's ownership file in the Owner's intake node.
  - Re-sync the Owner role and its support docs (brief writing, review behavior, log management, closure) with the general templates. The Owner works from docs, validates from leads' reports, and does not repeat reported checks. Its role doc no longer carries operating standards (now the complexity instruction's path standards) or a post-confirmation routing protocol (now intake guidance).
  - Re-copy the workflow-plan template. The plan now lists domains and leads instead of touched surfaces, and its path is lead-level.
  - In the workflow and in any project-local complexity guide, route intake to domain leads rather than to roles under them, and remove node work that repeats a check another node already reported.
  - Give each domain lead's node a `work` bullet that names the runtime workflow contract, so the lead receives it and can add the nodes for its own part of the flow.
  - Only Owner nodes may change a flow's `workflow.yaml`. If a non-Owner role in your project edits it today, that role must put its nodes in its own part of the flow instead. The runtime's repair message tells the role where.
  - Remove instructions in project docs that tell a role to repeat a check another role already reported, or not to rely on another role's report.
  - Executable projects: add the test-run rule to the testing standards. When nothing fails, the suite runs at most twice per piece of work, once by the implementer and once by the reviewer, and the reviewer may rely on an implementer's run that already covers what it reviews. Use the updated completion-report and test-run report format from `general/project-types/executable/instructions/development/main.md`.
- Owner log-management and closure templates, and the log instruction: verify the log's own taxonomy and current-state wording whenever project vocabulary changes, and fix small residuals in the flow instead of queuing them.
- **Corrections extend the flow forward.** A reviewing node that finds work to redo adds a fix node and a recheck node after itself, and the Owner adds them after its closure node; backward handoff is for quick questions. Updated in the workflow instruction, the closure template, and `runtime/contracts/handoff.md`.
- The index instruction's maintenance rules are short and use the paths command; a project's index holds a one-line note and the table, and no role lists it in its required readings.
- Meta-analysis: make a fix within your authority during the step, and record what you cannot fix in your findings instead of queuing it or starting an approval loop.
- The version-record instruction states the release-line update rule and is now listed in the general index.

### Project

- The documentation site (a-society.dev) now lives in this repository under `site/`.
- `CONTRIBUTING.md` accepts pull requests that add a feedback report.
- A-Society's own docs follow work delegation by domain. The Curator, Technical Architect, Technical Writer, and Marketing Lead each keep a domain summary, and the site explains delegation and workflow parts.
- A-Society's roles load only what they need at every node; stage documents load at their nodes. The Owner and Curator docs no longer repeat their workflow nodes, and the Curator's practices are one list for all its nodes. A new principle: docs and code describe only the current version, so the TA's legacy assessment document was removed.

---

## [0.3.3] — 2026-11-20

### Runtime

- Agent mode: role turns can run on a coding agent installed on your machine (Claude Code 2.1.304 up to 2.2.0) instead of API models. Set it in Settings → Agent mode; it applies to new flows, and existing flows keep the backend they started with. The agent uses its own skills, MCP servers, and context compaction; A-Society keeps the workflow, handoffs, records, and backward pass. Replies stream into the chat as they are written, and each role's model and effort come from project settings when enabled, otherwise from a per-flow choice (the agent's default is an option).
- Chat: assistant messages render a sanitized subset of inline HTML (`span`, `kbd`, `sub`, `sup`, `mark`, `details`/`summary`, `br`, with color-only inline styles), and long unbroken strings wrap instead of overflowing.

---

## [0.3.2] — 2026-09-19

### Runtime

- Operator UI refresh: Light/Dark/System theme toggle, panel sizes that persist and stack on narrow screens, in-app confirmation dialogs, GFM tables and syntax-highlighted code in agent output, and stacked toasts. Deleting a project now asks you to type its name to confirm. No flow, protocol, or state changes.
- UI styling moved to a semantic token system with a lint gate (`npm run lint:css`), and fonts are bundled instead of system-dependent. The UI Developer style guide was rewritten to match.

---

## [0.3.1] — 2026-07-19

### Runtime

- Project settings: per-project defaults that seed new flows — per-role model/skills/MCP, tool permission level and commands, improvement type, and feedback. Set via the ⋮ menu on initialized projects; per-flow choices override.
- Flow creation is now a REST call — `POST /api/projects/:projectNamespace/flows` with a `mode` of `initialized`, `takeover`, `greenfield`, or `update` — replacing the WebSocket `start_*` messages. This restores symmetry with flow/project deletion and gives creation proper HTTP failure semantics (400 invalid mode, 404 missing project, 409 no usable model / no available update).

---

## [0.3.0] — 2026-06-21

### Library

- File path indexes are now **project-relative**: index path cells are relative to the project root (the folder containing `a-docs/`), not the workspace. Projects must rewrite their `a-docs/indexes/main.md` (and any general index) path cells to drop the project-folder prefix — e.g. `my-project/a-docs/agents.md` becomes `a-docs/agents.md` — and add a note that paths are project-relative. The runtime resolves paths under the project namespace, which keeps indexes correct across git worktrees and renamed project folders.
- Workflow node schema reduced to what the runtime acts on. Removed the authored node keys `invariants`, `escalation`, `inputs`, and `outputs`. Added two optional boolean flags: `human-colab` (the human stays in the decision — the node's forward handoff is staged for operator approval) and `await-all-inputs` (strict AND-join — the runtime holds the node until every inbound edge's handoff completes). Unknown node keys fails validation, so projects must strip the dropped keys from `a-docs/workflow/main.yaml`.

### Runtime

- Framework version tracking: the canonical version is declared in this changelog's `a_society_version` frontmatter, and each initialized project records the version it conforms to in `a-docs/a-society-version.md` frontmatter (stamped at initialization, validated by health checks).
- Update flow: `GET /api/projects` now reports per-project `updateAvailable`; the project selector shows an Update button when a project is behind, launching an Owner-only update flow that migrates the `a-docs/` to the current version. The optional feedback step runs with an `update` feedback context.

---

## [0.2.0] — 2026-06-14

### Runtime

- `prompt-human` resume support: inbound handoffs and targeted human replies can now resume suspended human-prompt nodes.
- Role Configuration: role instances can now be configured with model, skill, and MCP selections before execution.
- Skills management: Settings now supports importing, listing, and deleting local skills from `.a-society/skills/`.
- MCP integration: Settings can register stdio or HTTP MCP servers, and role instances can expose selected MCP tools through normal permission prompts.
- Automatic Role Configuration: optional per-dimension auto-selection lets agents choose models, skills, and MCP servers when enabled, with manual fallback.

---

## [0.1.0] — 2026-06-08

Initial release.

### Runtime

- Local web server with browser UI at `http://localhost:3000`
- Project selector with three paths: initialized projects, uninitialized projects, and create new
- Settings panel for model configuration — provider, API key, model ID, and optional base URL; stays open until a model is active
- Owner chat mode for project initialization — scaffolds `a-docs/` and runs an interactive Owner-led flow that fills it with real project truth
- Graph mode for active flows — React Flow visualization of the workflow with color-coded node states (ready, running, awaiting human, completed)
- Role-based workflow execution with session continuity across server restarts
- Same-node resume — paused role sessions are preserved and resumed with the exact transcript intact
- Per-flow tool permission modes: No Access, Partial Access, and Full Access
- Improvement protocol — backward-pass meta-analysis on flow completion with optional upstream feedback
- OpenTelemetry support for traces, metrics, and logs via OTLP/HTTP

### Library

- Instruction library in `general/instructions/` covering vision, structure, agents, indexes, workflow, records, roles, improvement, communication, and governance
- Universal role templates: Owner (full support doc set including brief-writing, review behavior, log management, closure, and TA advisory review)
- Technical Architect role template under `general/project-types/executable/`
- Improvement philosophy and meta-analysis templates
- Communication templates for inter-agent handoffs and coordination protocols
