# A-Society: Executable Architecture

This document is the single standing design reference for A-Society's executable layer, rooted in `runtime/`. It defines the runtime's internal structure, TypeScript surfaces, capability inventory, role boundaries, and the governance rules for extending and maintaining it. Detailed executable/documentation coupling lives in `$A_SOCIETY_EXECUTABLE_COUPLING_MAP`.

---

## 1. Standing Model

- `runtime/` is the standing executable root. All standing executable implementation belongs under it.
- `runtime/INVOCATION.md` is the sole default operator-facing executable reference.
- The runtime provides the operator-facing web server and browser UI, and runs each role turn through one of two **turn backends**:
  - **API** — the runtime calls LLM APIs directly and runs its own tool loop (provider gateway).
  - **Host agent** (agent mode) — a supported host coding agent the operator already uses runs the turn headlessly, with its own tools, model, permissions, and compaction, resumed by conversation id (host agent gateway).
- A flow's backend is fixed when the flow is created. Everything above a role turn — context injection, handoff interpretation, scheduling, human gates, closure, backward-pass planning — is shared by both backends.
- A runtime process has two **roots**, both fixed at startup:
  - The **framework root** is the A-Society checkout the runtime runs from (the parent of its `runtime/` folder). It supplies every runtime contract, the a-docs manifest, the current framework version (`CHANGELOG.md`), and the general index.
  - The **workspace root** holds the projects and the workspace's `.a-society/` folder: flow state, settings, secrets, skills, and generated feedback reports.
  - The workspace defaults to the parent of a checkout named `a-society`. `A_SOCIETY_WORKSPACE` sets it explicitly.
  - The runtime refuses to start in two cases: the workspace contains an `a-society` folder other than its own checkout, or its checkout sits inside the workspace under any other name. Two checkouts therefore never share one workspace's state, and a framework checkout inside a workspace is always that workspace's `a-society` project.
  - A second checkout used for development is an ordinary project of the main runtime's workspace. Flows on it run on the main runtime's contracts, which match the code executing them.
- The executable layer has two standing capability families:
  - deterministic framework services
  - orchestration and operator-facing runtime behavior

---

## 2. Package & Runtime Topology

`runtime/` is a **single npm package** — one `package.json`, one TypeScript solution. The server and browser UI co-deploy and co-version; there is no workspace/monorepo split. Introducing workspaces, or adopting a meta-framework that replaces the runtime's own HTTP/WebSocket server, requires Owner approval justified by a need the current single-package model cannot meet (e.g., independent versioning or publishing). The default direction is to **extend** the existing React + Vite + `tsc` setup, not replace it.

`runtime/` has three peer implementation surfaces:

| Surface | Path | Contents |
|---|---|---|
| Server | `runtime/src/` | Node/server executable code, organized by capability folder |
| Browser UI | `runtime/ui/` | Operator-facing browser UI, Vite-bundled |
| Shared (isomorphic) | `runtime/shared/` | Browser-safe code imported by **both** server and UI |

Root-level files: `runtime/INVOCATION.md` (operator entry), package/build/environment files, and `runtime/contracts/` (runtime-injected contracts).

**Shared vs common — the placement rule:** isomorphic code used by both the server and the UI lives in `runtime/shared/`, a top-level peer — *not* nested under `runtime/src/` (the server tree) or `runtime/ui/` (the browser tree). Server-internal cross-cutting code that the UI does not use stays under `runtime/src/common/`. The distinction is exact:

- `runtime/shared/` — shared across the **server and UI surfaces**.
- `runtime/src/common/` — common across **server subsystems** (may use Node APIs; never imported by the UI).

---

## 3. TypeScript Surfaces & Build/Typecheck Gates

Four compile surfaces are governed by a TypeScript **solution** file `runtime/tsconfig.json` (project references only):

| Project | Config | Resolution / libs | Includes |
|---|---|---|---|
| Server | `runtime/tsconfig.node.json` | NodeNext, Node globals | `src/`, `test/` (excluding `test/ui/components/`) |
| Browser UI | `runtime/tsconfig.app.json` | Bundler, `react-jsx`, DOM libs | `ui/src/` |
| Shared | `runtime/tsconfig.shared.json` | **pure ES2022 — no DOM, no Node types** | `shared/` |
| UI component tests | `runtime/tsconfig.test-ui.json` | Bundler, `react-jsx`, DOM libs (jsdom at run time) | `test/ui/components/` |

The node and app projects both reference the shared project; the test-ui project references shared and app. Compiling `runtime/shared/` without DOM or Node libraries makes browser-safety **structural**: a `node:*` import or a `document` reference in shared code fails to compile, independent of any lint rule.

- `npm run check` runs `eslint` → `stylelint` (`lint:css`) → `tsc -b` → `vite build` → `vitest`, so **all four surfaces are typecheck-gated** and the styling token rule is lint-gated; `npm run build` typechecks before `vite build`.
- ESLint is **type-aware for both server and UI** — browser files reference `tsconfig.app.json` so type-aware rules (e.g., no-floating-promises) reach `ui/src/`; component-test files reference `tsconfig.test-ui.json`. Browser files additionally run `eslint-plugin-jsx-a11y` (recommended rules), making baseline accessibility structural.
- **Stylelint gates the token system.** `runtime/.stylelintrc.json` forbids raw color values (hex, named colors, color functions) in every stylesheet except `ui/src/styles/base.css`, making the single-source token rule (§8) structural rather than instructional.
- **Bundling never typechecks.** Vite (`root: ui`) bundles the UI via esbuild, which strips types. Type safety is the `tsc -b` gate's responsibility, never the bundler's.

---

## 4. Isomorphic-Import Boundary

Enforced jointly by the tsconfig include boundaries (§3) and an ESLint `no-restricted-imports` rule:

- `runtime/ui/` may import `runtime/ui/**` and `runtime/shared/**`. It may **not** import `runtime/src/**`.
- `runtime/src/` may import `runtime/src/**` and `runtime/shared/**`.
- `runtime/shared/` may import only `runtime/shared/**` — no `node:*`, no server subsystems, no UI.

Server-contract and domain types shared with the UI are defined in `runtime/shared/` and consumed by both sides. The UI reflects server-authoritative state; it does not re-derive it (see the UI Developer implementation discipline).

---

## 5. Role Split

| Role | Owns |
|---|---|
| Framework Services Developer | Deterministic executable framework services and their internal implementation details |
| Orchestration Developer | Session lifecycle, context injection, handoff routing, provider integration (including host-agent adapters), the operator-facing server surface (HTTP/WebSocket protocol and operator backend), project-level settings (per-project role/permission/improvement defaults), observability, and `$A_SOCIETY_RUNTIME_INVOCATION` |
| UI Developer | Operator-facing browser UI implementation under `runtime/ui/` (consumes the server/WebSocket contract; does not modify `runtime/src/`) |
| Technical Architect | Executable design and the standing executable docs in `a-docs/executable/`. It also decides how executable work is split among the developers, shapes the executable part of each flow, and runs the integration review, including operator-reference parity |
| Curator | Indexes and the registration of executable references |

---

## 6. Capability Inventory

### Deterministic Framework Services

| Capability | Responsibility |
|---|---|
| Scaffolding | Create a project's `a-docs/` structure from `$A_SOCIETY_RUNTIME_ADOCS_MANIFEST` |
| Workflow composition | Combine a flow's record `workflow.yaml` (the lead level) with its workflow parts (`workflow-parts/<node-id>.yaml`), applying each part below its owner node |
| Workflow graph validation | Validate workflow graph structure and schema constraints, the workflow-part rules, and which node may change which record workflow file: only Owner nodes change `workflow.yaml`, and a node writes only its own part |
| Backward-pass planning | Compute backward-pass traversal order and findings-location data from the flow's combined workflow |
| Path validation | Check that indexed paths resolve to existing files |
| Path lookup and registration | The paths command roles run (`runtime/bin/paths.mjs`): `get` prints a variable's path from the project's indexes, and `add` registers a file, refusing to change an existing row without `--replace` |
| Version comparison | Compare a project's recorded A-Society version with the framework's current version. An update is offered only when the project is behind by a release line: the minor version while the major version is 0, the major version from 1.0 on |

### Orchestration Capabilities

| Capability | Responsibility |
|---|---|
| Operator interface | Local runtime server startup (including framework-root and workspace-root resolution), browser UI serving, WebSocket protocol, and operator-facing flow controls |
| Runtime session backend | Stored-flow lifecycle, WebSocket-backed session replay, operator commands, runtime event routing, consent transitions, and flow-state projection |
| Flow orchestration | Forward-pass routing, pause handling, trigger execution, and terminal-state handling |
| Context injection | Required-reading resolution, turn-context assembly, and the paths of the variables the loaded files use |
| Session store | Durable runtime state, session persistence, and status tracking |
| Provider gateway | Direct LLM-provider interaction and error normalization |
| Host agent gateway | Headless role-turn execution on a supported host coding agent: adapter registry and version gate, per-turn permission flags, per-turn model/effort selection, conversation continuity, compaction on request, token-level text streaming, stream-event mapping, rebuilding denied `Write`/`Edit` calls against the file on disk for consent previews, and error normalization into the provider gateway's error types |
| Operator document view | Read-only documents for the operator's in-app document panel: file-write consent change previews, held only on the pending in-flight consent request, and text-file reads confined to the flow's record folder and project folder, with path and realpath containment, a 512 KiB limit, and binary rejection. API-mode writes apply only against the file content the preview was computed from |
| Handoff interpretation | Parsing and validating machine-readable handoff blocks |
| Observability | Telemetry, runtime metrics, and diagnostics for executable behavior |
| Project settings | Per-project defaults for role configuration (API model/skills/MCP, and per-host agent-mode model/effort), tool-permission seeding, and improvement/feedback gate pre-decisions; role defaults fill role selections the flow has not made yet, before the per-flow gates, in both API and agent mode; consent write-back |

---

## 7. Runtime Server Shape

The browser backend lives under `runtime/src/server/`.

- `server.ts` is the composition layer: it initializes stores, builds the HTTP and WebSocket server, registers routes, parses socket messages, and delegates runtime behavior. It is **not** the home for all backend behavior.
- Standalone route and transport helpers remain direct `server/` modules when they are small and bounded.
- WebSocket-backed flow session behavior lives under `runtime/src/server/runtime-session/`. That subdomain owns session lifecycle, operator commands, runtime event routing, consent state transitions, feed replay, flow-state projection, human-input target resolution, stale-consent repair, and shared session types.

---

## 8. Styling Model

- UI styles live under `runtime/ui/src/styles/` as **area files** — `base.css` (design tokens + shared UI chrome) plus per-area files such as `chat.css`, `feed.css`, `composer.css`, `role-config.css`, `workspace.css`, `graph.css`, `settings.css`, `project-settings.css`, `toast.css`, `document.css`, and `responsive.css` — combined through a single `@import` entry. One cascade is preserved, specificity stays predictable, and an agent working a UI feature reads only the relevant area file rather than the full stylesheet.
- **Raw color values exist only in `base.css`.** All other stylesheets consume semantic tokens via `var(--token)`; the rule is enforced by the stylelint gate (§3). The dark theme is a single `:root[data-theme="dark"]` token-redefinition block in `base.css` — per-selector dark overrides in area files are a structural mistake.
- **Theme resolution is JS-owned.** A pre-paint script in `ui/index.html` stamps `data-theme` on `<html>` (localStorage preference falling back to `prefers-color-scheme`); the `useTheme` hook and the sidebar `ThemeToggle` (Light/Dark/System) keep it in sync. Stylesheets never branch on `prefers-color-scheme` directly.
- **Fonts are bundled**, not fetched: `@fontsource` packages imported in `ui/src/main.tsx` and emitted by Vite, so the UI renders identically offline and across platforms. No font/asset CDNs.
- The authority for design tokens, palette, typography, class naming, radius/motion, breakpoints, dialogs, and iconography is the UI Developer `style-guide.md`. The style guide governs *content*; this document governs *file organization and enforcement* (area-split, single import cascade, token gate).

---

## 9. Operator-Surface Rule

- `$A_SOCIETY_RUNTIME_INVOCATION` is the sole default operator-facing executable reference.
- It is authored and updated by the Orchestration Developer as an implementation deliverable.
- It is registered by the Curator. When a flow changes it, the Technical Architect's integration review checks it against the implementation.
- No separate tooling invocation reference survives by default.
- The Framework Services Developer does not own a standing operator-facing reference unless a future Owner-approved design explicitly creates one.

---

## 10. Co-Maintenance Dependencies

The executable layer depends on stable contracts in both `general/` and `a-docs/`. Standing dependencies include:

- the index table format used by path validation
- the runtime workflow YAML contract, including workflow parts, used by workflow composition, workflow graph validation, node-entry injection, active-flow routing, and backward-pass planning
- the per-role `required-readings.yaml` schema used by runtime context injection
- the per-role `ownership.yaml` `surfaces[].path` field used by the runtime health checks' ownership coverage
- the `a-docs/roles/<role-id>/` folder convention (a role is a directory containing `main.md`) used by project-settings role discovery
- the `a_society_version` frontmatter key in `CHANGELOG.md` and in each project's `a-docs/a-society-version.md`, used by version comparison and initialization version stamping

These dependencies and their guidance status are tracked in `$A_SOCIETY_EXECUTABLE_COUPLING_MAP`.

The host agent gateway also depends on an external contract: each supported host CLI's headless flags and output schema. That dependency is version-ranged in each adapter (the runtime refuses a host version outside its tested range) and evidenced in `$A_SOCIETY_EXECUTABLE_HOST_AGENTS`; it is not a documentation coupling and does not appear in the coupling map.

---

## 11. Placement Rules

- `runtime/` is the standing executable root; all standing executable implementation belongs under it.
- `runtime/` has three peer implementation surfaces: `runtime/src/` (server), `runtime/ui/` (browser UI), `runtime/shared/` (isomorphic, browser-safe, shared by both).
- Isomorphic code used by both server and UI belongs in `runtime/shared/`, not nested under `runtime/src/` or `runtime/ui/`. Server-internal cross-cutting code stays under `runtime/src/common/`.
- Standing executable design and coupling references live under `a-docs/executable/`.
- `runtime/INVOCATION.md` is the root operator-facing entry point; additional runtime-owned agent/session contracts belong under `runtime/contracts/`.
- `runtime/src/` is organized by executable capability, not a flat file list. Standard capability folders: `orchestration/`, `context/`, `framework-services/`, `improvement/`, `projects/`, `server/`, `providers/`, `tools/`, `observability/`, `settings/`, `common/`. Host-agent adapters live under `runtime/src/providers/host-agents/`, one subfolder per host.
- Within `runtime/src/server/`, `server.ts` remains a composition layer for HTTP/WebSocket setup, route registration, socket-message parsing, and delegation. Do not re-accumulate runtime session lifecycle, command handling, event routing, or consent transitions in `server.ts`.
- Cohesive server subdomains may use nested folders under `runtime/src/server/`; the standing runtime-session subdomain belongs under `runtime/src/server/runtime-session/`.
- Source tests mirror capability folders when a capability has more than one test file. UI logic specs live in `runtime/test/ui/` (node environment); UI component specs live in `runtime/test/ui/components/` (jsdom, Testing Library + axe), typechecked by the test-ui project (§3).
- A new top-level folder under `runtime/` or `runtime/src/` requires a real capability boundary. `runtime/ui/` and `runtime/shared/` qualify as such boundaries; do not create folders for one-off naming preferences.
- Commands that roles run directly live in `runtime/bin/` as plain Node scripts with no build step (today the paths command).
- Root contracts and flat `runtime/src/` files are not valid placement for new work; use the capability folders and `runtime/contracts/`.

---

## 12. Ownership Rules

- Framework Services Developer owns deterministic executable framework services.
- Orchestration Developer owns orchestration behavior, the operator-facing server surface, and `$A_SOCIETY_RUNTIME_INVOCATION`; `runtime/ui/` is owned by the UI Developer.
- UI Developer owns the operator-facing browser UI implementation under `runtime/ui/`.
- Curator owns indexes and the registration of executable references.
- Technical Architect owns executable design, boundary decisions, and the standing executable docs in `a-docs/executable/`. It also owns the split of executable work among the developers, the executable part of each flow, and the integration review, including operator-reference parity.
- Owner sets executable requirements and closes the forward pass. It validates executable outcomes from the Technical Architect's report and does not repeat its checks.

---

## 13. Registration Rules

When an executable flow changes a standing executable surface, registration must consider:

1. `$A_SOCIETY_INDEX`
2. Relevant role ownership files
3. `$A_SOCIETY_EXECUTABLE_COUPLING_MAP`
4. `$A_SOCIETY_RUNTIME_INVOCATION`, when the operator-facing executable surface changed

`$A_SOCIETY_LOG` lifecycle sections remain Owner-owned at closure.

---

## 14. Extension Rules

When a flow adds a new standing executable capability or changes the executable role split:

- the Technical Architect must define or confirm the executable boundary
- the relevant role docs must be updated or confirmed
- the coupling map must be updated for new or changed stable dependencies
- any new operator-facing reference must be explicitly Owner-approved; it does not appear by default

---

## Standing References

- `$A_SOCIETY_EXECUTABLE_COUPLING_MAP` — maintained executable/documentation coupling surface
- `$A_SOCIETY_EXECUTABLE_HOST_AGENTS` — host coding agent capability matrix for the host agent gateway
- `$A_SOCIETY_RUNTIME_INVOCATION` — operator-facing runtime behavior reference
- `$A_SOCIETY_RUNTIME_WORKFLOW_CONTRACT` — runtime-owned workflow YAML schema and node-entry injection contract
- `$A_SOCIETY_RUNTIME_RECORDS_CONTRACT` — runtime-owned flow record placement, metadata, and writable-scope contract
- `$A_SOCIETY_RUNTIME_ADOCS_MANIFEST` — runtime-owned a-docs scaffold and health-check contract
