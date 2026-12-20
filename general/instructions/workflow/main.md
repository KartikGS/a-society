# How to Create a Workflow Document

## What Is a Workflow Definition?

A workflow definition describes the repeatable process by which work moves through a project — from raw input to verified, closed output. It answers:

> "How does work get done here? What nodes exist, how does work move between them, and who owns each one?"

It is not a role document. It is not a requirements template. It is the living map of the project's execution loop — the definition every agent consults when they ask "what do I do next?"

It is also the policy surface for node-linked support docs. If a role needs a companion document at proposal time, review time, implementation, or closure, the workflow is the place that says "read this now." The workflow's YAML definition is the executable source for node contracts, support-doc injection cues, role-session identity syntax, and handoff routing semantics.

A workflow definition is read at workflow entry and referenced during execution. It is encoded as YAML so the runtime can execute, inject, and verify the process. It must be specific enough to prevent guessing and stable enough to survive many flows without requiring constant updates.

---

## Why Every Project Needs One

Without a workflow definition, agents improvise process. They infer what "done" means, guess transition rules, and make up sequencing logic. The result is inconsistency that compounds across runs:

- One agent marks a task done before verification; another reopens it.
- Transition artifacts show up in different formats depending on who wrote them.
- No one agrees on when to escalate vs. proceed.
- Each new run re-litigates process decisions that were already made.

A workflow definition converts implicit process knowledge into explicit, referenceable rules. Once written, every agent — regardless of role or run — operates from the same playbook.

**Without a workflow definition, process is negotiated at runtime. With one, it is declared in advance.**

---

## Surface-Driven Workflow Design

Design workflows from the surfaces the work touches, not from inherited phase loops. Each level answers that question for its own scope:

- the Owner asks: "Which domains will this flow change, and which leads own them?"
- each domain lead asks: "Which surfaces in my domain will this change, and which roles under me own them?"

The Owner does not predict the files, nodes, or artifacts inside a domain.

Start from the smallest legal path:

`Owner intake -> domain-lead work -> Owner closure`

Then add nodes only when they contribute unique value that this minimal path cannot provide safely:

- **Design or advisory node** — when standing design does not already govern the work, when boundaries or contracts are changing, or when multiple implementers need a shared design before execution
- **Independent approval or review node** — when the work changes shared promises, shared-library surfaces, another role's owned truth surfaces, or any other high-impact area where the same role should not both authorize and verify its own change
- **Registration or stewardship node** — when a separate role owns indexes, guides, or similar stewardship surfaces that must be updated in-band with the work
- **Parallel tracks and joins** — when multiple tracks are independent enough to run concurrently and later converge

A workflow node that adds no unique decision value, execution value, or closure value should not exist.

This keeps workflows structurally complete without forcing unnecessary gates into every flow.

---

## The Workflow as a Graph

A workflow is a **graph**: a named set of nodes connected by transitions.

**Node** — an agent performing a task. A node's authored contract is deliberately small:
- **Role** — which role runs this node
- **Required readings** *(when applicable)* — any node-linked support docs the role must load before acting
- **Work** — what the agent does at this node, including any node-specific guidance and local cautions
- **Human-collaborative flag** *(when applicable)* — marks a node where the human must stay in the decision; the runtime injects a collaboration directive and asks the operator to approve the node's forward handoff before it commits
- **All-inputs flag** *(when applicable)* — marks an AND-join: the node becomes runnable only once every inbound handoff is complete

A node's **inputs**, **outputs**, and **transitions** are *not* authored fields. They are derived from the graph's edges and the live handoff state, and the runtime injects that picture at node entry. Reason in terms of inputs and outputs when *designing* the graph, but express them as edges — not as node text.

**Transition (edge)** — the forward rule by which work moves between nodes. Every transition has a **transition condition**: the criterion that determines when work passes from one node to the next. Runtime workflow graphs are DAGs; do not model clarification or correction by adding a reverse edge from the downstream node back to the upstream node.

- **Forward handoff** — work passes from the edge's `from` node to its `to` node when the transition condition is satisfied.
- **Backward clarification or correction handoff** — every forward edge inherently allows the downstream node to hand off backward to its immediate upstream node and wait for a reply without completing. The downstream node enters a waiting state until the response arrives, then resumes. This is runtime handoff behavior, not a separate reverse edge and not an edge-level option. Define when roles may use this behavior in the project's coordination protocol.

**Parallel fork** — a node may have multiple outgoing transitions that fire simultaneously, producing parallel execution branches. Use when work can proceed concurrently across different roles or role-session identities before converging downstream.

**Role-session identity** — a distinct execution session for a role that shares the same base role authority as another node. Use separate role-session identities when two nodes with the same base role may be active at the same time and need separate histories. The workflow YAML must encode them with explicit role-session identifiers; descriptive node notes do not create separate executable sessions.

**Join** — a node that converges multiple incoming transitions. A join node may activate as soon as any incoming handoff arrives, even when other expected inputs are still pending. The role evaluates the currently received inputs against the node contract and each outgoing transition's requirements. It may wait for more inputs, request corrections, or hand off to one or more next nodes when the current inputs are sufficient for those targets. The workflow should make expected inputs and outgoing requirements explicit; the assigned role makes the sufficiency decision from that contract.

**Graph** — the complete workflow definition: the named set of nodes and transitions describing how work moves from entry to completion.

**Flow** — one traversal of a workflow graph. When the same workflow runs multiple times simultaneously — parallel client engagements, concurrent assignments, simultaneous studies — each run is a separate flow. Each flow is identified by a **flow ID**.

**Flow ID format:** `[short-slug]-[sequential-number]` (e.g., `acme-001`, `rebrand-003`). The slug is a human-readable label for the flow; the number disambiguates across time. The project defines its own slug vocabulary.

The simplest workflow — a linear sequence of nodes, running once at a time — is a linear graph with a single active flow. It is the default case. Most of what follows describes how to build that case. Extended patterns (concurrent flows and branching) are described at the end of this document.

---

## The Owner as Workflow Entry and Terminal Node

The **Owner** is both the universal entry point and the terminal node for every workflow.

**Entry:** a flow begins at the Owner entry node. The runtime loads the active flow context for the Owner, and the user's request arrives as chat input to the Owner session. The Owner talks the request through with the human from what the docs say, identifies the affected domain leads, sets the lead-level path, and routes work to those leads. Each lead shapes its own part of the path.

**Terminal:** every workflow surfaces back to the Owner on completion. The closing role in a workflow does not silently close — it hands the result to the Owner. The Owner acknowledges completion, logs it, and determines whether any follow-up is needed. This closed loop ensures the Owner is always aware of what has been finished.

This means:
- **The Owner reads the full workflow map; each lead reads its own part.** A domain lead reads the nodes in its domain when it shapes its part of the flow. Other agents receive well-formed input artifacts at their nodes — they see their node contract (input, work, output), not the entire graph.
- **The Owner routes work to domain leads.** The Owner turns the user's request into the trigger input, sets the lead-level path, and hands work to the leads; each lead routes work inside its own part.
- **Freeform work is valid.** The Owner can engage in discussion, direction-setting, or exploratory thinking without entering any workflow. Not every interaction needs a workflow.

### Routing means routing, not doing

The Owner routes work into the workflow. The Owner does not collapse all nodes into itself.

When the human directs a change — even a small one — that change should enter the workflow at the appropriate trigger point so that the designed role separation is preserved. The Owner receives the human's direction, formulates it as a trigger input, and hands it off to the role that owns the entry node. Each subsequent node brings its own expertise and perspective.

An Owner that receives direction and immediately implements it has bypassed every downstream perspective the workflow was designed to include. The result may be fast, but it is not structurally verified — no second role checked the work, no node contract validated the transition, no expert other than the Owner applied their judgment.

The workflow exists because the project decided that completeness requires multiple perspectives. Human-directed work is not exempt from that decision.

---

## What Belongs in a Workflow Document

A workflow definition should contain only the standing execution data the runtime and roles need:

- **Workflow identity** — name, summary, and any use-when or companion-doc references.
- **Nodes** — node id, role, node-specific required readings, work (which absorbs node guidance and local cautions), and the optional human-collaborative and all-inputs flags.
- **Edges** — source node and target node. Inputs, outputs, and transitions are derived from edges, not authored on the node.
- **Backward-pass declaration** — participating roles and findings destinations. Do not specify traversal ordering locally; the runtime derives ordering from the active flow graph and the project's improvement contracts.

Project-wide rules — invariants, escalation paths, authority — belong in the project's standing governance and principles documents, not duplicated into the workflow definition. The workflow definition carries node contracts, topology, and the closure obligations the terminal node must satisfy.

Set the human-collaborative flag on a node when the human must stay in the decision: the runtime injects a collaboration directive and asks the operator to approve the node's forward handoff before it commits. Set the all-inputs flag on a convergence node that must wait for every inbound handoff before it runs.

Keep node work lightweight. Artifact formats, status models, and detailed coordination protocols belong in communication or artifact-specific documents, not in the workflow definition. What does belong here is the node-entry cue that activates a support doc: the workflow says when a role must read it.

---

## What Does NOT Belong

- **Role definitions** — who the agents are and what they own belongs in role documents
- **Tool declarations** — what software to use belongs in a tooling document
- **Project vision** — why the project exists belongs in a vision document
- **Specific artifact templates** — how to format a plan, report, requirement, or handoff belongs in the project's template surface; produced artifacts belong in the active record folder
- **Historical records** — completed flow artifacts live in runtime-managed record folders, not inside `workflow/`

If the workflow definition grows sections that describe specific artifact formats or role-specific behaviors in depth, those sections belong in template, artifact-guidance, or role surfaces outside `workflow/`. The workflow definition describes the process; other surfaces describe the artifacts produced by that process.

---

## Folder Structure

A workflow area is a small standing folder. The canonical structure is:

```
workflow/
└── main.yaml            ← canonical workflow definition
```

If an artifact type needs a reusable template or formatting reference, store that standing reference in the project's template surface and have the relevant workflow node point to it as node-specific guidance.

---

## How to Write One

**Step 1 — Define the nodes.**
List every node that a unit of work passes through. Derive this list from the touched permanent surfaces and the gates the work actually needs. For each node: name it, assign an owner role, list required readings, define the work performed there (folding in any node-specific guidance and cautions), set the human-collaborative flag if the human must stay in the node's decision, and set the all-inputs flag on AND-join nodes that must wait for every inbound handoff. If a node has no owner, it is not a node — it is a gap.

**Step 2 — Define transitions as edges.**
For each handoff, add an edge from the source node to the target node, and define the transition condition (when does the handoff fire), what the carried artifact must contain, and what the receiving role checks before acting. Capture the condition in the source node's work, not as a separate authored node field.

**Step 3 — Record project-wide rules where they belong.**
Invariants, non-negotiables, and escalation triggers are project governance, not workflow-definition fields. Keep them in the project's principles, governance, role, and conflict-resolution documents, and reference them from a node's work when that node must honor a specific rule. The workflow definition stays focused on node contracts and topology.

**Step 4 — Define the forward pass closure step.**
Name the closure obligations for this workflow — what the terminal Owner node must confirm and execute before declaring the forward pass closed. Keep the closure rules in the workflow definition itself rather than splitting them into a separate routing surface.

**Step 5 — Identify artifact references.**
What artifact types does this project produce? For each type that needs a template or governance rules, identify the standing template or guidance surface and link it from the relevant workflow node.

**Step 6 — Cut what does not belong.**
A workflow definition that describes role responsibilities, vision, or tool choices in detail has drifted into other documents' territory. Extract those sections and link to the appropriate files. A role document that enumerates node-triggered "before X, read Y" cues has drifted in the other direction; move those cues back into the workflow.

---

## Routing Complexity at Intake

When routing incoming work into an existing workflow, the Owner determines the proportional path through the graph — not all work warrants the full pipeline. For the five complexity axes, the three-tier routing model, and the intake routing procedure: see `$INSTRUCTION_WORKFLOW_COMPLEXITY`.

This instruction defines the reusable model. A mature project should usually instantiate it in a project-local operational complexity document and have the canonical workflow definition reference that local document, rather than sending agents directly to the general instruction during execution.

---

## Modifying an Existing Workflow

When an existing workflow needs to change — adding a new flow type, modifying a node, changing a transition, or adjusting a node flag — do not edit the active workflow definition casually. A workflow modification is a structured operation: it must be proposed, reviewed, and approved before implementation.

For the complete modification procedure, the single-graph model, evaluative principles, and hard rules: see `$INSTRUCTION_WORKFLOW_MODIFY`.

---

## Format Rules

- **Process-first, not role-first.** Describe what happens to work, not what roles do. Roles are described in role documents.
- **One-line summary at the top.** Every workflow definition should carry a one-line summary — typically in the YAML `summary` field — stating what kind of work it processes. The runtime and record surfaces can use this summary as a durable label for the flow.
- **Node-first structure.** Organize the workflow around named node contracts with explicit outgoing transitions. Number nodes only when order itself carries meaning; do not rely on phase numbering as the primary model.
- **Named rules.** Give each project rule a short name (e.g., "Traceability Invariant") in your governance docs so agents can cite it precisely in node work and reports.
- **One canonical graph.** Prefer one canonical workflow definition whose record snapshots activate only the relevant nodes and edges for each flow.
- **Stable by design.** A workflow document that changes every week is a sign the process has not been decided — not a sign it is being maintained. Decide the process, then write it down.

---

## Examples Across Project Types

### Software project
- **Nodes**: Requirements (BA) → Technical Planning (Tech Lead) → Implementation (Sub-agents) → Verification (Tech Lead/Coordinator) → Acceptance (BA)
- **Key rule**: Feature code is never written by the planning role — it is always delegated.
- **Key transition**: Planning → Implementation requires a plan artifact; Implementation → Verification requires a completion report.

### Research project
- **Nodes**: Question framing → Literature review → Analysis → Synthesis → Output
- **Key rule**: No conclusions are drawn without evidence artifacts.
- **Key transition**: Each node produces a dated artifact that the next node reads as input.

### Editorial / writing project
- **Nodes**: Brief → Draft → Review → Revision → Final
- **Key rule**: Reviewer comments are tracked as discrete items, each accepted or rejected explicitly.
- **Key transition**: Draft → Review requires a complete draft; Review → Revision requires a marked-up artifact with classified comments.

---

## What Makes a Workflow Document Fail

**Too abstract.** A workflow that says "work proceeds through stages" without naming the nodes or the transitions between them gives agents nothing to act on.

**Merged with role documents.** When *process rules* — invariants, transition conditions, escalation paths — are embedded in role documents, they diverge. Each role file holds its own version of the process, updated independently. The assembled process can only be reconstructed by reading every role document in sequence — and even then, the versions may conflict. Role documents should reference the workflow document for process rules; they should not contain them.

**No agreed rules.** Without explicit, named project rules in governance, every edge case becomes a negotiation. The first time a constraint is challenged, the team discovers they never actually agreed on it.

**Updated reactively.** Workflow documents should be updated when the process is deliberately changed — not after every flow that exposed a gap. Reactive updates produce a patchwork of special cases rather than a coherent process.
