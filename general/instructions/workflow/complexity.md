# How to Construct a Complexity-Proportional Workflow

*This document is a companion to `$INSTRUCTION_WORKFLOW` and `$INSTRUCTION_WORKFLOW_MODIFY`. Read those documents to understand workflow creation and static modification. Read this document at intake — when the Owner must decide the lead-level path a given task requires.*

This is the reusable complexity-routing model. Projects should usually instantiate it in a project-local operational workflow or complexity document and route live execution through that local doc rather than pointing agents here directly.

---

## The Problem

A complexity-blind workflow applies uniform overhead to every task. The same role sequence is forced onto a two-line maintenance fix and a multi-domain structural change. For simple tasks, the workflow becomes more expensive than the work itself; for complex tasks, the fixed sequence still misses the real question: which domains and authorities are actually in play?

The solution is **proportional, delegated workflow construction**. The same governing principles and hard rules apply to every flow. The Owner derives the lead-level path from the domains the work affects; each domain lead derives its own part from the surfaces it touches. Both add only the gates the work actually needs.

---

## The Dynamic Complexity Model

At intake, the Owner asks the human what they want to work on, talks it through from what the docs say, conducts a complexity analysis, and writes a workflow plan at the domain-lead level: the affected domains, the lead for each, what each lead must deliver, and any Owner gates. Each lead plans its own part when it is engaged — the surfaces it touches, the roles under it, and any design, implementation, review, or registration nodes. For trivial tasks, the flow may be Owner-only or one lead between intake and closure. For complex, multi-domain tasks, it may include parallel lead tracks and joins.

The workflow is not a fixed template applied uniformly. It is **constructed per task**, governed by the same hard rules, and scaled to the task's actual demands.

Three principles govern the model:

**1. Domain-first routing.** Before choosing a tier, identify which domains the task affects, from the domain leads' summaries. The Owner does not predict the files, nodes, or artifacts inside a domain; the lead identifies them. Workflow shape is derived from the domains and their surfaces, not from habit or from a default phase sequence.

**2. Start from the smallest legal path.** The default path is `Owner intake -> domain-lead work -> Owner closure`. Add nodes only when they add unique value that the smaller path cannot provide safely.

**3. Gates are conditional, not ceremonial.** Add a design, review, approval, or registration node only when it contributes unique decision value, unique review value, or unique stewardship value. Do not preserve a gate merely because a previous workflow version had one. This applies at every level: the Owner adds Owner gates, and each lead adds nodes in its own part.

**4. Three standards, in order.** Shape each path toward comprehensive work (every touched standing surface has a role that reports it as updated, unchanged, or deferred to its owner), then cost (each role gets only the context and checks it needs to act safely), then latency (no unneeded serial steps; parallel tracks only where the work is independent). When they conflict, the earlier one wins.

---

## Structural Readiness Assessment

Before conducting complexity analysis, the Owner runs a structural readiness assessment. This assessment determines whether the task can be handled by the existing structure at all. It is a gate: a task that fails it does not proceed to complexity analysis or tier selection.

There are three sequential checks.

**Check 1 — Feasibility**

Is the task possible at all? If no: tell the user directly, explain why (invariant violation, scope conflict, structural impossibility), and probe for the underlying need. Do not route.

**Check 2 — Structural Routability**

Can the task be handled by the existing structure? Two dimensions, both must be true:

- *Role authority:* Does some defined role own or have standing authority over each affected domain?
- *Workflow routability:* Can the work be served by the project's existing workflow families and node types?

If either dimension fails, a structural gap exists.

**Check 3 — Frequency Assessment** *(only when a gap is found in Check 2)*

How often will this task or similar tasks recur? This determines whether the appropriate response is to build a fuller standing workflow branch or role, or to handle the task as a scoped one-off exception with explicit Owner direction. This is a sizing question, not a feasibility question — ask it only after a gap is confirmed.

**Handling by Outcome**

| Outcome | Action |
|---|---|
| Impossible | Tell user directly, explain why, probe for underlying need. Do not route. |
| Structurally ready | Proceed with complexity analysis as normal. |
| Structural gap found | Apply Structural Gap Protocol (see below). |
| User overrides structural gap | Document the gap and risk explicitly in the workflow plan as a known constraint. Proceed only with explicit user direction. |

**Structural Gap Protocol**

When a structural gap is found and the user wants to proceed with addressing it:

1. Tell the user what specifically is missing — a role with appropriate authority, a workflow node type, or both.
2. Describe what setup would involve.
3. Get explicit user permission before changing the project structure.
4. Handle the setup inside the current flow by updating the standing structure the task needs.
5. If the structural change is small enough that the task can safely continue after setup, continue the task in the same flow.
6. If the task cannot safely continue after setup, add the deferred task to Next Priorities in the project log with a dependency note. The task re-enters intake as a later flow after setup is complete.

---

## Complexity Axes

At intake, the Owner evaluates the task against five axes:

| Axis | Question |
|---|---|
| **1. Domain spread** | Does this touch one domain or multiple? |
| **2. Shared artifact impact** | Does it modify any public, shared, or load-bearing artifact? |
| **3. Dependency between steps** | Do later steps depend on decisions made in earlier steps? |
| **4. Reversibility** | Can the change be easily undone? |
| **5. Scope size** | How many domains, systems, or roles are affected? |

Each axis is a signal, not a binary threshold. The Owner reads the combination to assess where the task falls on the complexity spectrum and routes accordingly.

---

## Producing a Workflow Plan

The workflow plan is the Owner's intake artifact. Use `$GENERAL_OWNER_WORKFLOW_PLAN_TEMPLATE` as the base; place the instantiated plan in the record folder as `owner-workflow-plan.md`.

A workflow plan must specify:

1. **Complexity assessment** — a summary of the five-axis evaluation.
2. **Routing decision** — which tier the task routes to, and why.
3. **Domains and leads** — which domains the work affects, the lead who owns each, and what each lead must deliver.
4. **Path definition** — the domain leads and Owner gates, in order or in parallel. Start from the smallest legal path; leads add the nodes under them.
5. **Known unknowns** — downstream decisions better made by a later role once engaged.

The workflow plan is always the first authorization point for the flow. Additional approval or review nodes are required only when the affected domains and risk profile call for them.

**Plan artifact validation:** After the plan is drafted and before writing any downstream brief, the Owner must confirm that `owner-workflow-plan.md` exists in the record folder and that its YAML frontmatter satisfies all required fields per `$GENERAL_OWNER_WORKFLOW_PLAN_TEMPLATE`.

---

## Gate Triggers

The Owner and each lead use these triggers, each within its own part of the flow, when deciding whether the smallest legal path needs additional nodes:

- **Design node:** add when standing design does not already govern the work, when the change alters boundaries or contracts, or when multiple implementers need a shared design.
- **Independent approval or review node:** add when the work changes shared promises, shared library surfaces, another role's owned truth surfaces, or any other high-impact area where the same role should not both authorize and verify its own change.
- **Registration or stewardship node:** add when a separate role owns indexes, guides, or other stewardship surfaces that must be updated in-band with the work.
- **Parallel tracks and join:** add when multiple tracks are independent enough to proceed concurrently and later converge. When a single role's scope within the flow spans genuinely independent sub-domains, split those sub-domains into separate parallel tracks rather than forcing a sequential single-role path. Ask: could two agents work on these simultaneously without producing a conflict or dependency? If yes, split the track and assign a dedicated lead per sub-domain.

If none of these triggers apply, do not add the node.

---

## Workflow Tiers

There are three tiers. The Owner selects the appropriate tier at intake based on the complexity analysis and the affected domains.

### Tier 1 — Direct Flow

**Signals:**
- Domain spread: single domain
- Shared artifact impact: low, or confined to surfaces owned by one role
- Dependency between steps: low
- Reversibility: high
- Scope size: one role or one tightly bounded ownership area

**Path:** Owner intake -> direct work by one domain lead -> Owner closure.

This may be Owner-only or may involve one domain lead, depending on which domain the work affects. No extra design, approval, or registration node is required unless a gate trigger applies.

### Tier 2 — Targeted Routed Flow

**Signals:**
- Domain spread: one domain, possibly touching a second through stewardship
- Shared artifact impact: moderate
- Dependency between steps: some, but the flow is still mostly linear
- Reversibility: moderate
- Scope size: one primary domain-lead track plus one optional design, review, or registration gate

**Path:** Owner intake -> targeted domain path -> Owner closure.

The targeted domain path may include one optional design node, one optional independent review or approval node, or one optional registration node. Tier 2 is still intentionally narrow: avoid adding parallel tracks unless they are materially beneficial.

### Tier 3 — Coordinated Flow

**Signals:**
- Domain spread: multiple domains or role families
- Shared artifact impact: high
- Dependency between steps: significant
- Reversibility: low
- Scope size: multiple tracks, joins, or coordination-heavy execution

**Path:** Owner intake -> coordinated multi-role path -> Owner closure.

Tier 3 is for flows that truly need parallel tracks, joins, multiple gate types, or significant cross-domain coordination. It is not the default just because more than one role is involved.

---

## Lead-Shaped Paths

The Owner defines the lead-level path at intake and marks open decisions as known unknowns in the workflow plan. Only the Owner changes the lead-level path.

Each domain lead shapes its own part of the flow: before handing off into that part, it adds the nodes and edges below it, following the runtime workflow contract, and changes nothing outside it. The nodes it adds are for roles under it, never the Owner. The part ends at the nodes the lead itself hands off to; changing those end points goes back to the Owner. A node inside a lead's part may shape a part below itself in the same way. The lead states in its handoff artifact which nodes it added and why. Work it finds in another lead's domain goes to that lead, or back to the Owner to route.

This is not permission to defer structure indefinitely. Each role must define the next handoff before producing it. An undefined next step at a handoff point is a gap — it must be surfaced explicitly rather than improvised.

---

## Hard Rules — Applicability

All hard rules from `$INSTRUCTION_WORKFLOW_MODIFY` apply unchanged to the dynamic complexity model. Tier selection does not suspend any rule; it determines which artifacts and handoffs are present, not whether the rules govern them.

| Rule | How it applies to all tiers |
|---|---|
| 1. Every handoff produces a written artifact | The workflow plan is the first artifact. Every handoff that occurs must still carry an artifact. |
| 2. Authorization before implementation | Satisfied at all tiers: the workflow plan is always the first authorization point; higher-impact work adds an independent approval or review node when the affected domains or touched surfaces require it. |
| 3. Each step owned by exactly one role | Applies unchanged. |
| 4. Workflow indexed before referenced | Applies unchanged. |
| 5. No step requires context not produced by a prior step | Applies unchanged. |
| 6. Role-defined, not agent-defined | Applies unchanged. |
| 7. Records immutable once produced | Applies unchanged. |

---

## Role Surface Decomposition

When a single role's scope consistently spans genuinely independent sub-domains across multiple flows, this is a standing signal that the role's permanent surface warrants decomposition. A role surface should be split when two conditions are both true:

1. **Independence:** The sub-domains can be worked concurrently by separate agents without conflict.
2. **Recurrence:** The combination recurs across flows often enough that a permanent split reduces routing friction rather than adding it.

When both conditions are met, the appropriate action is a structural decision: add a new specialist role, narrow the existing role's ownership file, and update ownership surfaces accordingly. This is an Owner-level architectural decision and requires its own intake flow rather than being resolved inline within an unrelated flow.

The inverse also applies: if a role's surface has shrunk or its sub-domains have converged, evaluate merging rather than preserving artificial separation.

---

## Refinement Over Time

The five complexity axes and three tiers represent the best current model for proportional workflow construction. They will be refined as flows reveal where the model fails — cases where an omitted gate produced rework, or where an extra gate added cost without adding value.

Refinements are proposed and approved through the standard workflow. The model is a living instrument; it is not frozen.
