# A-Society Runtime Workflow Contract

Use these rules when creating, updating, repairing, or interpreting `workflow.yaml` and workflow parts. Do not copy this contract into record folders.

## Workflow Files

Use these workflow YAML surfaces:

- **Canonical workflow definition:** `[project]/a-docs/workflow/main.yaml`
- **Record workflow snapshot:** `.a-society/state/[project]/[flow-id]/record/workflow.yaml` — the flow's lead level. Only Owner nodes change it.
- **Workflow parts:** `.a-society/state/[project]/[flow-id]/record/workflow-parts/<node-id>.yaml` — the part of the flow that node `<node-id>` adds below itself. Only that node writes it.

The canonical definition is the standing workflow map and node-contract source. The record snapshot and the workflow parts together are the active flow's topology: the nodes and edges this flow traverses or may still traverse. The runtime combines them into one workflow. In this contract, "the active workflow" means that combination.

Resolve node contracts by `node.id`: start with the canonical node, then apply any fields present on the matching node in the active workflow as overrides. The active workflow's `edges` are authoritative for the active flow.

---

## YAML Schema

```yaml
workflow:
  name: <string>
  summary: <string>                 # optional
  nodes:
    - id: <string>
      role: <string>
      required_readings:            # optional
        - $VARIABLE_NAME
      work:                         # optional
        - <string>
      human-colab: <boolean>        # optional; default false
      await-all-inputs: <boolean>   # optional; default false
  edges:
    - from: <node-id>
      to: <node-id>
```

A node carries only what the runtime acts on: its identity (`id`, `role`), the first-entry context it needs (`required_readings`, `work`), and two behavioral flags (`human-colab`, `await-all-inputs`). A node's inputs, outputs, and transitions are not authored fields — they are derived from `edges` and the live handoff state, and injected at node entry. Put node-specific guidance and cautions in `work`.

Validation rules:

- `workflow.name` is required and must be a non-empty string.
- `workflow` accepts only `name`, `summary`, `nodes`, and `edges`. Unknown top-level keys fail validation.
- `workflow.nodes` is required and must be a non-empty array.
- Every node requires non-empty string `id` and `role`.
- A node accepts only `id`, `role`, `required_readings`, `work`, `human-colab`, and `await-all-inputs`. Unknown node keys fail validation.
- `role` is a role instance id: lowercase kebab-case with an optional numeric `_N` suffix, such as `owner`, `technical-architect`, or `owner_2`.
- Node ids must be unique.
- The first declared node must have `id: owner-intake`.
- `required_readings` and `work` must be arrays of non-empty strings when present.
- `human-colab` and `await-all-inputs` must be booleans when present.
- `workflow.edges` is required and must be an array.
- An edge accepts only `from` and `to`, and both must match node ids.
- Edges define the forward DAG topology. Do not add reverse `to` -> `from` edges to model clarification or correction.
- Every forward edge already permits runtime backward handoffs from its `to` node to its `from` node.
- The graph must be acyclic.

Strict validation additionally requires a single `owner` start node whose id is `owner-intake`, and an `owner` terminal node. A single-node workflow is valid only when that node's id is `owner-intake` and its role id is `owner`.

---

## Who Shapes the Flow

- **Owner nodes** (base role `owner`) set the lead level in `workflow.yaml`: which domain leads take part, how their parts join, and the Owner checkpoints.
- **Any other node** may add the part of the flow below itself in `workflow-parts/<its-node-id>.yaml`. A domain lead uses this to bring in the roles under it. Shape your part before handing off into it. You may revise it later, but you can't remove nodes or edges the flow has already used.
- Only Owner nodes change `workflow.yaml`, and no node writes another node's part.
- The runtime enforces this. In API mode it rejects the write. In agent mode the role gets a repair message after its turn and must fix or undo the change before its handoff is applied.

---

## Workflow Parts

A part file adds nodes and edges below one node, its *owner*: the node the file is named after.

```yaml
part:
  nodes:
    - id: <string>
      role: <role-instance-id>
      required_readings: [<$VAR>]   # optional
      work: [<string>]              # optional
      human-colab: <boolean>        # optional
      await-all-inputs: <boolean>   # optional
  edges:
    - from: <node-id>
      to: <node-id>
```

Rules, where *the owner* is the node the file is named after:

- The owner must be a node in the active workflow and must not be an Owner node.
- `part` accepts only `nodes` and `edges`, both arrays. Part nodes take the same fields and value rules as workflow nodes.
- Part node ids must be new to the flow. A part never contains a node whose base role is `owner`.
- Each part edge starts at the owner or at a part node. It ends at a part node or at one of the owner's **exits**: the nodes the owner hands off to in the active workflow without this part.
- Every part node needs at least one inbound and one outbound part edge.
- A part edge into an exit replaces the owner's direct edge to that exit. To keep the direct edge as well, list it in the part. A direct edge to an exit the part never reaches stays.
- A part node whose canonical definition has `human-colab: true` keeps it.
- A node inside a part may add its own part below itself in the same way.
- The active workflow must pass every rule in this contract, including the flow-state rules under Handoff Routing.
- To drop a part you have not handed off into yet, write it with empty `nodes` and `edges`.

Example. `workflow.yaml` has the edge `ta-design -> docs-work`. Node `ta-design` writes `workflow-parts/ta-design.yaml`:

```yaml
part:
  nodes:
    - id: orchestration-implementation
      role: orchestration-developer
    - id: ta-review
      role: technical-architect
  edges:
    - from: ta-design
      to: orchestration-implementation
    - from: orchestration-implementation
      to: ta-review
    - from: ta-review
      to: docs-work
```

The only exit of `ta-design` is `docs-work`, and the part reaches it, so the direct edge `ta-design -> docs-work` is replaced. The active workflow runs `ta-design -> orchestration-implementation -> ta-review -> docs-work`, and the two part nodes sit directly after `ta-design` in the node list. Because `orchestration-implementation` and `ta-review` are canonical node ids, they take their canonical `required_readings` and `work`.

---

## Snapshot and Part Rules

Use record `workflow.yaml` and the workflow parts as the active-path snapshot.

- Include only the nodes and edges this flow traverses or may still traverse.
- Keep node entries topology-first by default: `id`, `role`, and needed edges.
- Add node-contract fields only when the active flow needs an override or when the runtime-created draft needs enough first-entry guidance for the Owner to act.
- List every real review, approval, registration, or closure checkpoint as its own node, at the level that owns it. Do not rely on implied checkpoints.
- Update `workflow.yaml` or your part before emitting a handoff to any node that depends on the change.

---

## Node-Entry Injection

By default each node starts a new conversation for its role, so the role sees its startup context and this node only. When the node starts, or a new conversation re-enters it, the node-entry user message includes the resolved node contract:

- `required_readings` — resolved through the project's index and included as file blocks, followed by the paths of the variables those files and the `work` bullets use. A role re-entering a node within the same conversation already has them and gets only the current task inputs.
- `work` — the node's task bullets.
- this contract, when one of the node's `work` bullets mentions `workflow.yaml`, a workflow part, or the runtime workflow contract.
- the live handoff picture — inbound handoffs received (with artifact contents), inbound not yet received, and outbound edges sent / not yet sent — all derived from `edges` and handoff state.
- a human-collaboration directive when the node sets `human-colab: true`.

Do not use node-specific `required_readings` for files already loaded at role startup or for runtime-managed session contracts.

---

## Human-Collaborative Nodes (`human-colab`)

A node with `human-colab: true` is one where the human must stay in the decision. The runtime applies two behaviors:

1. **Entry directive.** On first node entry the runtime injects a standing instruction that this is a human-collaborative node: keep the human in the decision loop, surface the proposed decision before proceeding, and do not treat the node's work as final without explicit human direction or approval.
2. **Approval gate.** When the node emits a forward handoff, or, as the last owner node, `forward-pass-closed`, the runtime does not commit it immediately. It stages the emitted target(s) and artifact path(s), or the closure and its optional `artifact_path`. It suspends the node awaiting an operator decision and asks the operator to approve or decline. A closure is staged only after the closure checks pass (last owner node, no open work, runtime health checks). An invalid closure is still sent back to the role without asking the operator.
   - **Approve:** the staged handoff is committed exactly as emitted, without re-running the role. A staged closure closes the forward pass exactly as an ungated closure does, including the backward-pass handover. The closure checks run again first; if they now fail, the approval is refused and the closure stays staged.
   - **Decline:** the staged handoff or closure is discarded and the node is parked awaiting plain human input; the operator drives the next step (typically by sending guidance, which resumes the role to produce a revised handoff or closure).

The gate applies only to forward handoffs and `forward-pass-closed`. Backward correction handoffs, `await-handoff`, and `prompt-human` are never gated. A single approval decision covers the whole emitted handoff set, including parallel fan-out. Staged approvals are persisted and survive a runtime restart.

---

## Input Joins (`await-all-inputs`)

By default a join node becomes runnable as soon as any one inbound handoff is deliverable, and the role decides whether to wait for the rest (for example by emitting `await-handoff`).

A node with `await-all-inputs: true` is a strict AND-join: the runtime does not make it runnable until every inbound edge's handoff is complete. Author this only when every inbound edge is guaranteed to complete on the active path — an inbound edge that is pruned or never delivered will block the node indefinitely.

---

## Role Instances

Use the node `role` field as the role-session identity.

Use numbered role instance ids when two nodes share the same base role but must have separate runtime histories:

- `domain-lead_1`
- `domain-lead_2`
- `owner_1`
- `owner_2`

The suffix pattern is `role-id_N`, where `N` is a positive numeric suffix. The runtime loads the base role authority and base role required readings, while preserving a separate session identity and transcript for the numbered role instance.

Node `work` bullets such as "Domain Lead A" or "Domain Lead B" are descriptive only. They do not create separate runtime sessions.

Edges may connect neighboring nodes with the same role instance. The runtime treats the second node as a continuation of the same flow-scoped role-instance session and injects that node's current task inputs before the role continues.

If two nodes share the same role instance and become runnable at the same time, the runtime claims only the earliest runnable node for that role instance. Later same-role-instance nodes wait in derived scheduler state, or in the runner's initial-node list during startup/recovery, until the role instance is no longer running or awaiting human input.

If a flow needs separate runtime histories for the same base role, use separate numbered role instances. If distinct role instances are used, they may run in parallel.

---

## Handoff Routing

The handoff block's `target_node_id` must match a node id in the active workflow.

When exactly one node should receive control, emit a single handoff object. When parallel branches should start, emit one handoff entry per target node. The handoff syntax itself is defined in `runtime/contracts/handoff.md`; this file defines how those target node ids relate to the active workflow.

When the path changes mid-flow, the node that owns the change updates `workflow.yaml` (Owner nodes) or its own part before emitting handoffs that depend on it.

When changing `workflow.yaml` or a part after a flow has already started, preserve every node and active handoff edge that runtime state still references. The active workflow must include nodes referenced by `runningNodes`, `awaitingHumanNodes`, `pendingHumanInputs`, `pendingHandoffApprovals`, `pendingClosureApproval`, `visitedNodeIds`, `awaitingHandoff`, `completedHandoffs`, and `receivingHandoff`. Completed handoff keys must still exist as forward edges. Active receiving handoff keys must still connect adjacent nodes in either direction, so backward correction handoffs remain valid. Nodes waiting for human input or for handoff or closure approval must keep the same role instance id.
