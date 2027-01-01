---
title: Concepts
description: Mental models for a-docs, roles, workflows, flows, the backward pass, and why A-Society uses multiple agents instead of one.
sources:
  - "Concepts: a-docs/project-information/vision.md, a-docs/workflow/main.yaml, runtime/contracts/"
  - "Work delegation rule: general/instructions/agents.md (authoritative; this page summarizes)"
  - "Domain summaries: general/instructions/roles/ownership.md (authoritative)"
  - "Lead-level path and workflow parts: runtime/contracts/workflow.md (authoritative; this page summarizes)"
  - "Corrections by forward extension: runtime/contracts/handoff.md (authoritative; this page summarizes)"
  - "Feedback location and submission: runtime/INVOCATION.md (authoritative)"
---

This page explains the mental models behind A-Society. Understanding these will help you get the most out of the framework — and know when to follow a workflow versus when to step outside it.

---

## What is `a-docs/`?

`a-docs/` is the agent documentation layer for a project. It is a structured set of files that agents read to orient themselves to the project — without requiring the human to re-explain everything from scratch.

A complete `a-docs/` layer tells an arriving agent:

- What tools to use (no guessing, no defaulting to familiar choices)
- What the rules are (constraints, forbidden alternatives, non-negotiables)
- Who owns what (role boundaries, explicit not implied)
- Where to find things (key files registered in a discoverable index)
- How the work moves (workflows, handoffs, review gates, closure rules)
- What the project remembers (decisions, standing context, flow records)
- How to verify their work (compliance is checkable, not assumed)

**`a-docs/` is not a snapshot of a finished project.** It starts rough and improves alongside the project. A vague vision produces rough `a-docs/`; as the vision sharpens, any role that touches a surface can update it, and the documentation improves alongside the project.

### What's in a typical `a-docs/`

| Path | Contents |
|---|---|
| `agents.md` | Universal rules — constraints and conventions that apply to every agent regardless of role |
| `project-information/` | Vision, structure, architecture, and principles |
| `roles/` | Role definitions, ownership files, required readings |
| `indexes/` | File path index — single source of truth for all key paths |
| `workflow/` | Canonical workflow definition for the project |
| `communication/` | Conversation templates and coordination protocols |
| `improvement/` | Backward-pass and meta-analysis instructions |

---

## What are roles?

Roles are specialized agent perspectives. Each role brings a different type of expertise to the work. The roles in any given project are defined during initialization and tailored to that project — there is no fixed set that every project shares. Common archetypes are a coordinating role (an Owner-type), a documentation stewardship role, a design authority role, and one or more implementation roles, but the actual roles, their names, and their boundaries are project-specific.

Roles exist because **different types of expertise produce different perspectives**. An agent evaluating whether something belongs in the project is applying different judgment than the one who drafted it. A reviewer checking against acceptance criteria is thinking differently than the implementer who produced it. The combination of perspectives is what makes the output reliable.

Roles are not agents you instantiate yourself. The runtime manages which role is active and delivers that role's required context for the current node.

### Work is delegated by domain

Every role decides at its own level and hands work below that level to the role that owns it:

- **The Owner routes from the docs.** It talks your request through with you based on what the project's docs say, picks the **domain leads** the work belongs to, and states what each must achieve. A domain lead is a role the Owner hands work to, such as a design authority or a documentation steward. When the docs don't answer a question, a role asks the role that owns the answer instead of investigating that domain itself.
- **Each lead plans its own part.** It decides how its work is split among the roles under it and adds those steps to the flow.
- **Work is checked once and reviewed once.** When nothing goes wrong, a piece of work is checked only by the role that did it and by its reviewer. Roles above the reviewer rely on the reported result. When a check finds a problem, the roles go back and forth until it is fixed.

### The `roles/` folder

Each role in `a-docs/roles/` is a subfolder named in kebab-case after the role. Every role folder must contain exactly three files:

| File | Purpose |
|---|---|
| `main.md` | The role's identity, responsibilities, constraints, and working style |
| `ownership.yaml` | The file surfaces this role owns — paths or directories the role is responsible for keeping accurate. A domain lead's file also holds its domain summary. |
| `required-readings.yaml` | The `a-docs/` variables the runtime loads into the agent's context at session start |

### System prompt injection

When the runtime starts a role session, it builds a context bundle and injects it as the system prompt. The bundle contains:

1. **Role announcement** — identifies the role and the project
2. **Runtime session contracts** — the handoff protocol and records protocol, enforced by the runtime for all roles
3. **Required readings** — every file listed in the role's `required-readings.yaml`, resolved from the index and loaded in full

Required readings are specified as index variables (e.g. `$MY_PROJECT_VISION`) rather than raw paths. The runtime resolves each variable against `a-docs/indexes/main.md` and injects the file content directly. The agent enters the session with these files already loaded — it does not need to read them on its first turn.

### Ownership validation

Each role's `ownership.yaml` declares a list of surfaces — file paths or directory prefixes the role owns. The runtime validates at health-check time that every tracked file in the project is covered by at least one role's ownership surface. Any file not claimed by a role is flagged as an error. This prevents responsibility gaps from forming silently.

### Domain summaries

Each domain lead keeps a `summary` field in its own `ownership.yaml`: a few plain sentences on what its domain provides today, and where the domain ends if a neighbor is easy to confuse with it. The lead updates it when finished work changes what the domain provides. The Owner's intake node loads every lead's ownership file, and the Owner routes requests from these summaries, so it doesn't have to read a domain's work to decide where a request goes. The runtime's ownership check reads only `surfaces`.

### Non-overlapping required readings

The runtime also checks that node-level `required_readings` (per-node context declared in `workflow.yaml`) do not duplicate files already loaded as part of a role's startup context. If a workflow node requests a variable that the role's `required-readings.yaml` already covers, the runtime flags it as a redundant injection error. This keeps the context bundle minimal and avoids confusion from repeated injections.

---

## What are workflows?

A workflow is the **designed process** by which agents with different expertise collaborate on a unit of work. A-Society uses three kinds of workflow YAML file:

| File | Purpose |
|---|---|
| `a-docs/workflow/main.yaml` | The canonical workflow definition: the standing workflow map and node-contract source for the project. |
| `.a-society/state/{project}/{flow-id}/record/workflow.yaml` | The flow's **lead level**: which domain leads take part, how their parts join, and the Owner checkpoints. Only Owner nodes change it. |
| `.a-society/state/{project}/{flow-id}/record/workflow-parts/<node-id>.yaml` | A **workflow part**: the steps one node adds below itself, for example a domain lead bringing in the roles under it. Only that node writes it. |

The runtime combines `workflow.yaml` with every part into the flow's workflow, and routes, validates, draws the graph, and orders the backward pass from that combined workflow. It resolves node contracts by `node.id`: it starts with the canonical node and applies any fields present on the matching flow node as overrides. The flow's `edges` are authoritative for the active flow.

### How a lead shapes its part

A lead writes its part before it hands off into that part. The part ends at the same nodes the lead itself hands off to. Changing those end points, or bringing in an Owner node, goes back to the Owner. A lead may revise its part later, but it can't remove nodes or edges the flow has already used. Because each part has its own file, two leads working in parallel never overwrite each other. The runtime checks every change to a workflow file: in API mode a bad write is rejected before it lands, and in agent mode the role gets a repair message before its handoff is applied. Full rules: [runtime workflow contract](https://github.com/KartikGS/a-society/blob/main/runtime/contracts/workflow.md).

### Workflow-level keys

<table>
<colgroup><col style="width: 14rem" /><col /></colgroup>
<thead><tr><th>Key</th><th>Description</th></tr></thead>
<tbody>
<tr><td><code>name</code></td><td>Required. Human-readable name for the workflow.</td></tr>
<tr><td><code>summary</code></td><td>Optional. What this workflow is for.</td></tr>
<tr><td><code>nodes</code></td><td>Required. Non-empty array of role steps.</td></tr>
<tr><td><code>edges</code></td><td>Required. Array of directed forward edges.</td></tr>
</tbody>
</table>

Unknown top-level keys fail validation.

### Node keys

Each node in `workflow.nodes` is a role step. A node carries only what the runtime acts on: identity, first-entry context, and two behavioral flags. Inputs, outputs, and transitions are not authored fields; the runtime derives them from `edges` and live handoff state.

<table>
<colgroup><col style="width: 14rem" /><col /></colgroup>
<thead><tr><th>Key</th><th>Description</th></tr></thead>
<tbody>
<tr><td><code>id</code></td><td>Required. Unique node identifier. The first node must be <code>owner-intake</code>.</td></tr>
<tr><td><code>role</code></td><td>Required. Role instance id, such as <code>owner</code>, <code>technical-architect</code>, or <code>owner_2</code>. The base role must match a folder under <code>a-docs/roles/</code>.</td></tr>
<tr><td><code>required_readings</code></td><td>Optional. Index variables loaded into the agent's context when this node starts. Stage-specific documents belong here, not in the role's startup readings, and must not duplicate them.</td></tr>
<tr><td><code>work</code></td><td>Optional. Task bullets, node-specific guidance, and cautions for this node.</td></tr>
<tr><td><code>human-colab</code></td><td>Optional boolean. When <code>true</code>, the runtime injects a human-collaboration directive and gates forward handoffs on operator approval.</td></tr>
<tr><td><code>await-all-inputs</code></td><td>Optional boolean. When <code>true</code>, the node does not become runnable until every inbound edge has delivered a handoff.</td></tr>
</tbody>
</table>

Unknown node keys fail validation.

### Edge keys

Each edge in `workflow.edges` connects one node to another in the forward DAG.

| Key | Description |
|---|---|
| `from` | Source node `id` |
| `to` | Destination node `id` |

Edges define topology only. They do not carry an `artifact` field. Artifact paths are supplied by handoff blocks at runtime.

The graph must be acyclic. Every forward edge also permits runtime backward handoffs from the `to` node back to the `from` node, so reverse edges should not be authored for clarification or correction.

### Runtime behavior

When a node starts, the runtime injects the resolved node contract: node `work`, node-specific `required_readings` with the paths of the variables they use, and the live handoff picture. The live handoff picture includes received artifact contents, inbound handoffs not yet received, and outbound edges already sent or not yet sent.

The workflow must start at a single Owner node with `id: owner-intake` and must end at an Owner node. A single-node workflow is valid only when that node is `owner-intake` with role `owner`.

Role instance ids control session identity. Two nodes with the same role instance are serialized, and by default each starts a new conversation (see [Runtime Guide — One conversation per node](/docs/runtime-guide#one-conversation-per-node)). Numbered role instances like `owner_2` or `domain-lead_1` use the same base role authority and required readings, but keep separate transcripts and may run independently.

A workflow does not prevent you from working outside it. The coordinating role can choose to handle something directly. But when a flow runs through the designed workflow, you get structural verification: the right expertise applied at the right time, with handoffs and closure checks enforced.

---

## What is a flow?

A flow is a single unit of work routed through the workflow. It has:

- A **record folder** in `.a-society/state/{project}/{flow-id}/record/` with a unique timestamp ID
- A `record.yaml` with the flow ID, name, and summary
- A `workflow.yaml` with the flow's lead-level path, and a `workflow-parts/` folder for any parts leads add
- Artifact files produced during the flow

The forward pass is the work-delivery phase. The backward pass is the reflection phase.

Flows are immutable once closed. You can read them for context, but you don't rewrite them to match newer conventions — they are historical traceability artifacts.

### Handoffs

Each node ends by emitting a handoff block. The runtime parses this block and routes accordingly. There are two forms:

**Target handoff** — routes work to a direct neighbor node:
```yaml
target_node_id: some-node
artifact_path: path/to/artifact.md
```
The artifact file must already exist on disk before the handoff is emitted — the runtime verifies this and rejects the handoff if the file is missing. Artifact paths must also be unique across the flow's history; an artifact used in a previous handoff cannot be reused.

A node can only hand off to its direct neighbors — immediate successors (forward) or predecessors it has already received work from (backward). Attempting to skip nodes is rejected.

**Typed signal handoffs** — special control signals:

| Signal | When to use |
|---|---|
| `forward-pass-closed` | The last Owner node closes the forward pass once the roles' reports account for every touched surface |
| `prompt-human` | The node needs human input before it can continue — the node pauses and waits |
| `await-handoff` | The node has sent a backward correction to a predecessor and is now waiting for the revised forward handoff in return |

### Partial fan-out

A node does not have to hand off to all its successors at once. If a node has multiple outgoing edges and only satisfies some of them in a given turn, the runtime re-activates it when the remaining edges still need to be resolved. This means a node can complete work in phases — handing off to one successor now and returning later to hand off to another.

### Role serialization

Only one node per role instance runs at a time. If two runnable nodes share the same role instance, the scheduler holds the second until the first completes. This keeps each role's session history coherent.

### Corrections extend the flow

When a review finds work that must be redone, the reviewing role adds two steps after itself: a fix for the role that did the work, and a recheck for itself. A failed review then reads as implement → review → fix → recheck, and each step starts with its own context. A role adds these steps in its own part of the flow; the Owner adds them after its own node.

### Backward handoff and stale artifacts

A node can also hand off backward to its immediate predecessor, for a quick question or when you ask for it. The runtime:

1. Re-activates the predecessor with the correction artifact
2. Marks the current node as `awaiting-handoff` — it suspends and waits for a revised forward handoff in return
3. Un-completes the predecessor's original outgoing edge so the revised work can flow forward again

While a backward correction is in flight, the original forward artifact from the predecessor is treated as **stale** — the runtime will not deliver it to the current node until the backward handoff has been resolved and a fresh forward handoff arrives. This prevents the node from acting on superseded work.

### Node suspension states

A node can be suspended for several reasons:

| State | Cause |
|---|---|
| Awaiting human input | Agent emitted `prompt-human`, or the runtime stopped it for another reason (consent denied, interrupted turn, autonomous abort) |
| Awaiting handoff | Agent emitted `await-handoff` after sending a backward correction — waiting for the predecessor's revised response |

---

## What is the backward pass?

After the forward pass closes, the runtime offers three choices — **graph-based**, **parallel**, or **none**. Both meta-analysis and feedback are optional. Your choice applies only to the current flow.

### Meta-analysis phase

Every role that participated in the forward pass — including the Owner — runs a findings session. Each role reflects on what happened during their forward-pass work using the meta-analysis instructions in `a-docs/improvement/meta-analysis.md`. The reflection is grounded in specific moments from execution: conflicting instructions, missing information, unclear guidance, scope ambiguities, workflow friction, and role file gaps.

Each role writes its findings to a deterministic path: `{record-folder}/findings/{role-instance-id}-findings.md`. The path is assigned by the runtime — roles cannot choose a different location.

A meta-analysis session starts a new conversation and is pointed at the role's feed, the record of its turns in the flow, so the agent can ground its findings in the tool calls, decisions, and errors it actually made. With one conversation per role for the whole flow (see [One conversation per node](/docs/runtime-guide#one-conversation-per-node)), it continues the role's forward-pass conversation instead.

**Direct corrections:** During meta-analysis, each role can directly update the standing surfaces it owns when the correction is clear and unambiguous. These are local a-docs fixes — not deferred, not escalated, just corrected in place. Historical record artifacts are immutable and cannot be rewritten.

### Graph-based vs parallel mode

**Graph-based** — the runtime computes the backward-pass order from the flow's workflow (`workflow.yaml` combined with its parts). Roles run in reverse order of their first appearance in the forward pass: roles that ran later go first, earlier roles go later. As each role completes its findings session, those findings are injected into its direct predecessors in the forward-pass role graph when they run. Each role sees the findings from its immediate downstream neighbors — not the full set of all findings.

**Parallel** — all non-Owner roles run their findings sessions concurrently, with no cross-injection between peers. After all of them complete, the Owner runs with all non-Owner findings injected.

Graph-based is appropriate when the forward-pass had meaningful dependencies between roles and you want each role's reflection to be informed by what its downstream counterpart observed. Parallel is faster and appropriate when the roles worked independently.

### Feedback phase

After all meta-analysis sessions complete, the runtime pauses and asks separately whether to run a feedback pass. This is a second, independent consent gate.

The feedback phase runs a dedicated role in a **fresh session** — not any of the project roles, and not the Owner. This session is given a runtime-provided system prompt (not the project's a-docs context) and receives all findings files from the just-completed meta-analysis as its source material.

The feedback session's purpose is entirely different from meta-analysis. It is not about local a-docs maintenance — that belongs in meta-analysis. It is about what the A-Society framework itself should change: additions to `general/`, runtime or tooling improvements, cross-project patterns or anti-patterns, framework-level documentation gaps. Each candidate improvement in the artifact is classified as **Universal** (applies to all project types), **Category-shaped** (applies to a recognizable class of projects), or **Project-specific** (only relevant to this project).

The report is saved in your workspace at `.a-society/feedback/{project}-{kind}-{flow-id}.md`, outside the A-Society checkout. In both API and agent mode, only the feedback step can write there. You read it, decide what's worth sharing, redact anything sensitive, and optionally submit it as a pull request that adds the file to the `feedback/` folder of the A-Society repository. The runtime does not submit anything; the report includes a suggested PR title and body. See [Runtime Guide — Feedback reports](/docs/runtime-guide#feedback-reports).
