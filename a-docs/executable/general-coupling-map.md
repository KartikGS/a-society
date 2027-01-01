# A-Society: Executable/General Coupling Map

This document is the standing reference for the coupling surface between A-Society's executable layer and its maintained documentation surfaces. It records:

1. format dependencies — which `general/` or `a-docs/` elements each executable capability depends on
2. guidance status — whether the relevant maintained guidance surfaces refer to that capability in project-agnostic, capability-based terms

---

## Format Dependencies

| Element | Dependency | Executable capability |
|---|---|---|
| Index table format | Yes | Path validation, the paths command (`get` and `add`), and context injection's variable paths |
| Runtime workflow YAML contract (`$A_SOCIETY_RUNTIME_WORKFLOW_CONTRACT`), including workflow parts | Yes | Workflow composition (`workflow.yaml` plus `workflow-parts/<node-id>.yaml`), workflow graph validation and write authorship (only Owner nodes change `workflow.yaml`; a node writes only its own part), node-entry injection (including the contract-injection trigger), active-flow routing, backward-pass planning, `human-colab` operator handoff- and closure-approval gate, `await-all-inputs` AND-join scheduling |
| Runtime records contract (`$A_SOCIETY_RUNTIME_RECORDS_CONTRACT`) | Yes | Draft flow creation, initialization flow creation, file-tool write scoping, host agent write scoping (agent mode), workflow-part placement, backward-pass artifact placement |
| `$A_SOCIETY_RUNTIME_ADOCS_MANIFEST` file format and `copy` source paths | Yes | Scaffolding and runtime health checks |
| `a-docs/roles/<role-id>/required-readings.yaml` schema | Yes | Runtime context injection |
| `a-docs/roles/<role-id>/ownership.yaml` `surfaces[].path` (described in `$INSTRUCTION_OWNERSHIP`) | Yes | Runtime health checks: every project file must fall under some role's surface. No other key is read, including the optional domain `summary` |
| `.a-society/skills/<name>/SKILL.md` frontmatter (`name`, `description`) | Yes | Skill library discovery, role configuration, context injection |
| MCP `tools/list` and `tools/call` wire formats, with deterministic namespaced tool ordering | Yes | MCP validate-on-save, tool snapshotting, namespaced tool execution, provider prompt-cache prefix stability |
| `.a-society/state/<project>/<flow>/roles/<roleKey>/capabilities.json` `mcpServers` field | Yes | Per-flow role configuration and MCP server selection |
| `a-docs/roles/<role-id>/` folder convention (a role is a directory containing `main.md`) | Yes | Project-settings role discovery |
| `.a-society/state/<project>/settings.json` schema (defined in `runtime/shared/project-settings.ts`) | Yes | Project-settings role defaults, tool-permission seeding and write-back, improvement/feedback auto-apply |
| `a_society_version` frontmatter in `CHANGELOG.md` and `a-docs/a-society-version.md` (described in `$INSTRUCTION_A_SOCIETY_VERSION_RECORD`) | Yes | Version comparison (Update offer and update-flow creation), initialization version stamping, runtime health checks |
| Provider prompt-cache request and usage fields (`cache_control`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `prompt_tokens_details.cached_tokens`) | Yes | Provider gateway prompt caching and cache observability |
| Host agent capability matrix (`$A_SOCIETY_EXECUTABLE_HOST_AGENTS`) and each adapter's supported version range (`runtime/src/providers/host-agents/`) | Yes | Host agent gateway (agent mode); a supported range changes only with matching evidence in the matrix |
| `$A_SOCIETY_UI_DEV_STYLE_GUIDE` token rule and token vocabulary (raw colors only in `runtime/ui/src/styles/base.css`; dark theme as a `data-theme` token swap) | Yes | UI styling gate (`npm run lint:css` via `runtime/.stylelintrc.json`) and operator-UI theming; the guide's token table and the `base.css` token set must change together |

Rows that depend on `a-docs/` content are still standing executable dependencies and require the same co-maintenance discipline as `general/` format changes.

---

## Guidance Status

| Maintained guidance surface | Executable capability | Status |
|---|---|---|
| `$INSTRUCTION_INDEX` | Path validation / path lookup and registration | Closed — tells roles to look up and register paths with the runtime's command, and never to read the index |
| `$INSTRUCTION_WORKFLOW_GRAPH` | Workflow graph validation / workflow composition / node-entry injection / backward-pass planning | Closed — points to `$A_SOCIETY_RUNTIME_WORKFLOW_CONTRACT` for runtime schema, interpretation, and workflow parts. Its advice to give each lead node a `work` bullet that names the runtime workflow contract relies on the runtime's contract-injection trigger (`runtime/src/context/session-entry.ts`); if that trigger changes, this guidance changes with it |
| `$INSTRUCTION_WORKFLOW_MODIFY` | Backward-pass planning | Closed — capability wording plus manual fallback |
| `$INSTRUCTION_WORKFLOW_COMPLEXITY` | Backward-pass planning | Closed — capability wording plus manual fallback |
| `$A_SOCIETY_RUNTIME_RECORDS_CONTRACT` | Flow record placement / backward-pass artifact placement | Closed — authoritative runtime contract for active record placement, writable scope, and metadata |
| `$A_SOCIETY_RUNTIME_WORKFLOW_CONTRACT` | Workflow graph validation / node-entry injection / backward-pass planning | Closed — authoritative runtime contract |
| `$A_SOCIETY_RUNTIME_ADOCS_MANIFEST` | Scaffolding / runtime health checks | Closed — authoritative runtime contract for the default scaffolded a-docs file set and health baseline |
| `$A_SOCIETY_RUNTIME_INVOCATION` | Operator-facing executable behavior | Closed — sole surviving default operator-facing reference |
| `$A_SOCIETY_EXECUTABLE_HOST_AGENTS` | Host agent gateway (agent mode) | Closed — capability evidence behind each adapter's supported version range; operator behavior is in `$A_SOCIETY_RUNTIME_INVOCATION` |
| `$INSTRUCTION_A_SOCIETY_VERSION_RECORD` | Version comparison | Closed — states the release-line update rule (an update is offered only when a project is behind by a release line) |
| `$INSTRUCTION_OWNERSHIP` | Runtime health checks (ownership coverage) | Closed — states that a project path no role file covers is a gap, found by a validation sweep |

---

## Change Taxonomy

| Type | Description | Initiating side | Required follow-through |
|---|---|---|---|
| **A** | A maintained format changes that an executable capability parses | `general/` or `a-docs/` | Affected executable implementation updated |
| **B** | A new standing executable capability is added | Executable layer | Coupling-map row added; standing guidance updated where relevant; operator reference added only if explicitly approved |
| **C** | An existing executable capability changes interface or behavior | Executable layer | Coupling-map row updated; affected guidance surfaces updated |
| **D** | A maintained document changes structure in a way scaffolding or runtime injection must reflect | `general/` or `a-docs/` | Executable implementation and coupling rows updated |
| **E** | A new upstream feedback contract is added | Either | Runtime feedback guidance, orchestration behavior, and operator-facing consent copy updated together |
| **F** | The backward-pass contract changes | `general/` or `a-docs/` | Backward-pass planning updated together |
