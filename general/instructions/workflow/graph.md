# How to Create an Executable Workflow Definition

*Read `$INSTRUCTION_WORKFLOW` for workflow-design guidance. Read this document to encode that design as executable workflow YAML. The runtime workflow contract owns the authoritative schema, node-entry injection behavior, role-instance syntax, and handoff semantics.*

---

## What This Is

A workflow YAML definition is the machine-readable representation of a workflow. The permanent definition carries standing node contracts; the record snapshot scopes that definition down to the active path for one flow instance.

Use it for two related artifacts:

- **Permanent workflow definitions** — the standing project workflow files
- **Record-folder workflow snapshots** — the flow-specific `workflow.yaml` file inside an active record folder

The permanent definition expresses the reusable workflow shape. The record snapshot captures the actual active path for one flow instance.

---

## Why It Exists

**1. Executable node context.** The permanent workflow definition is the standing source of node-specific guidance. The workflow YAML represents that context for runtime delivery at node entry.

**2. Deterministic active-path execution.** Backward-pass planning and active-flow routing derive role order from the same record snapshot the forward pass executes from.

**3. Lead-shaped paths.** Domain leads add their own parts of the active flow, as the runtime workflow contract defines, so the runtime never has to reconstruct the path from prose.

---

## Canonical Files

Use these conventions:

- **Permanent workflow definition:** `workflow/main.yaml`
- **Record snapshot:** `.a-society/state/<project>/<flow-id>/record/workflow.yaml` — the flow's lead-level path. Each domain lead's part of the flow is kept beside it, and the runtime combines them, as the runtime workflow contract defines.

---

## Runtime Contract

The runtime workflow contract is the single source for:

- YAML fields accepted by the runtime validator
- canonical workflow vs. record-snapshot merge behavior
- node-specific `required_readings` injection behavior
- role-instance syntax for parallel same-base-role sessions
- handoff target semantics for `workflow.yaml` node ids

---

## What Each Layer Uses

### Permanent workflow definition

Use the runtime workflow contract's full schema as needed. This is the reusable source that explains the workflow's standing node contracts, behavioral node flags, and session model.

In each domain lead's node, include a `work` bullet that names the runtime workflow contract — for example, "When your part needs nodes below you, add them following the runtime workflow contract before handing off." The runtime delivers the contract at node entry when a node's work names it, and a lead needs it to shape its part.

### Record-folder `workflow.yaml`

Use the runtime workflow contract's record-snapshot rules, and scope the snapshot to the active flow instance:

- include only the nodes and edges the flow actually traverses or may still traverse
- treat the record snapshot, combined with the leads' parts, as authoritative for runtime topology and handoff routing in that instance
- omit node-contract fields unless the active flow needs an explicit per-flow override beyond the permanent definition

---

## Maintenance Rules

Update the permanent YAML definition when:

- a structural node is added, removed, renamed, or reassigned
- a handoff path is added, removed, or redirected
- a node contract changes
- a node behavioral flag or session-model rule changes

The Owner updates the record snapshot when:

- the lead-level path changes mid-flow
- the active flow needs a node-level override for an unvisited future node beyond the permanent definition

A domain lead adds or revises its own part of the flow when it needs nodes below itself. It changes only that part; only the Owner changes the lead-level path.

Do not edit already visited node overrides in the record snapshot unless the project explicitly allows that kind of mutation and records the reason.

---

## Relationship to `$INSTRUCTION_WORKFLOW`

`$INSTRUCTION_WORKFLOW` owns the design guidance: what a workflow is, how to think about nodes and transitions, and what a project needs procedurally.

This file owns the reusable instruction to encode a workflow as executable data. The runtime workflow contract owns the runtime-specific schema and interpretation rules.
