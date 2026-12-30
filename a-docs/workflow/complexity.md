# A-Society: Workflow Complexity Guidance

This document is the A-Society-specific intake sizing reference for Owner-led workflow routing. It instantiates the reusable model from `$INSTRUCTION_WORKFLOW_COMPLEXITY` for work inside this repository.

Read this at Owner intake, before creating `owner-workflow-plan.md`.

---

## What It Owns

This document owns:

- the five intake axes as they are applied inside A-Society
- the tier-selection rules for direct, targeted, and coordinated paths through A-Society's single canonical workflow
- the A-Society-specific gate triggers that determine when Curator, Technical Architect, Technical Writer, and Marketing Lead nodes are required
- the relationship between workflow sizing, `$A_SOCIETY_RUNTIME_RECORDS_CONTRACT`, and `$A_SOCIETY_COMM_TEMPLATE_PLAN`

It does not replace `$INSTRUCTION_WORKFLOW_COMPLEXITY`. The general instruction remains the reusable library source; this file is the internal project instantiation.

---

## Intake Axes

Assess each triggered work item against these five axes:

1. **Domain spread** — how many A-Society domains the work touches (`general/`, `a-docs/`, `runtime/`, `site/`, or multi-domain combinations)
2. **Shared artifact impact** — whether the work changes standing shared artifacts, reusable library surfaces, operator-facing executable references, or role-routing policy
3. **Step dependency** — whether later steps depend on design or approval decisions made earlier in the flow
4. **Reversibility** — how safely the work can be undone if the approach proves wrong
5. **Scope size** — how many domains, roles, and maintained surfaces are affected

The plan template at `$A_SOCIETY_COMM_TEMPLATE_PLAN` provides the required fields and allowed values.

---

## Domain-Lead Routing First

Before choosing a tier, identify the domains the work affects and their leads, from the leads' domain summaries and ownership files. Do not predict the files, nodes, or artifacts inside a domain.

The Owner sets the lead-level path in the record `workflow.yaml`: the domain leads, the Owner gates, and where each lead's part ends. Each lead adds the nodes under it, following `$A_SOCIETY_RUNTIME_WORKFLOW_CONTRACT`. A lead's part cannot contain an Owner node, so Owner gates go in the lead-level path. A lead that needs a different end point or an Owner gate hands back to the Owner.

At A-Society intake, these trigger checks matter most:

- **Curator required:** when the work affects the reusable library or A-Society's documentation stewardship, such as indexes, conversation templates, improvement docs, or feedback reports. Put `curator-registration` in the lead-level path when another lead's work is likely to add, rename, or retire registered files; when a lead reports a registration need the path lacks, route it before closing.
- **Technical Architect required:** when the work affects the executable domain — runtime behavior, its contracts, or its operator-facing surface. The TA decides whether design is needed and which developer tracks run.
- **Technical Writer required:** when the flow changes anything a first-time operator sees or does — install, upgrade, and startup; commands and runtime signals operators act on; settings and UI behavior; supported agents and providers; any concept a site page explains — or touches `site/` or the install path. Not required for internal refactors, test-only changes, or `a-docs/` and `general/` maintenance that no site page describes.
- **Marketing Lead required:** only when the human asks for outreach work — venue research, a launch or announcement plan, drafts, account setup, or publishing approved content — or when a flow changes `$A_SOCIETY_VISION` or the README's framing after positioning has been established. Never engaged in ordinary flows. When the same flow changes user-visible behavior, docs-work runs before marketing-work, so nothing is announced before its docs are current.

Owner review is required when the work changes project direction, modifies shared framework promises, adds to `general/`, or otherwise creates a high-impact case where the same role should not both authorize and verify its own change.

If none of those triggers apply, do not force the extra node into the path.

---

## Tier Selection in A-Society

### Tier 1 — Direct Flow

Use Tier 1 when the work is tightly bounded to one domain lead's path and no extra gate adds unique value.

Typical Tier 1 characteristics:

- one role or one tightly bounded ownership area
- no parallel tracks
- no Curator stewardship trigger
- no executable design or independent review trigger
- no `general/` addition or project-direction decision

Expected path: Owner intake -> direct owner/domain work -> Owner closure -> backward pass.

### Tier 2 — Targeted Routed Flow

Use Tier 2 when the work is still mostly linear but needs one additional gate type beyond direct execution.

Typical Tier 2 characteristics:

- one primary domain path
- one optional Curator stewardship step, or one optional TA design/review step, or one optional Owner approval step
- clear sequence at intake
- no meaningful parallelism benefit

Expected path: Owner intake -> targeted domain path -> Owner closure.

Examples:

- Owner -> Curator -> Owner for stewardship or registration work
- Owner -> Curator -> Owner review -> Curator -> Owner for `general/` additions
- Owner -> TA -> Owner when the work stays in the executable domain; the TA adds the developer and review nodes it needs
- Owner -> Technical Writer -> Owner for changes to the public documentation site alone
- Owner -> Marketing Lead -> Owner for outreach work

### Tier 3 — Coordinated Flow

Use Tier 3 when the work truly requires multiple coordinated tracks or multiple gate types.

Typical Tier 3 characteristics:

- structural or high-impact changes spanning framework and executable domains
- parallel lead tracks
- Curator stewardship plus executable implementation in the same flow
- joins, multiple role families, or significant cross-domain coordination

Expected path: the Owner activates the domain leads inside `$A_SOCIETY_WORKFLOW`, in parallel where their domains are independent until a join; each lead activates the nodes under it.

---

## A-Society-Specific Constraints

These constraints narrow the tier options inside this project:

- **Domain-lead routing comes first:** Use the leads' domain summaries and ownership files to identify which domains are affected before selecting the tier.
- **Curator is not the default documentation hop:** Engage the Curator only when Curator-owned stewardship surfaces are touched or when the flow explicitly routes a proposal/registration node through Curator authority. Public documentation site work goes to the Technical Writer.
- **Executable scope is not framework-only scope:** If the work changes executable design, implementation, operator-facing executable behavior, or stable executable contracts, route it to the TA; the TA activates the developer nodes.
- **`general/` additions still require Owner decision:** Work that adds to `general/` cannot go straight from Curator proposal to implementation without an explicit Owner decision node.
- **Record artifacts are mandatory at intake:** `owner-workflow-plan.md` and `workflow.yaml` are always required at A-Society intake. Tier changes alter the downstream path; they do not waive the intake artifacts.
- **Parallel same-base-role tracks require runtime role instances:** If two nodes with the same base role may be active at the same time, follow `$A_SOCIETY_RUNTIME_WORKFLOW_CONTRACT` for role-instance naming in `workflow.yaml`. Descriptive node notes do not create separate runtime sessions.
- **Developer tracks are the TA's call:** the Owner routes executable work to the TA, and the TA decides which developer tracks run, in parallel or in sequence.

---

## Required Intake Outputs

At Owner intake:

1. Work inside the runtime-provided active record folder under `.a-society/state/<project>/<flow-id>/record/`
2. Produce `owner-workflow-plan.md` from `$A_SOCIETY_COMM_TEMPLATE_PLAN`
3. Set the lead-level path in `workflow.yaml`; each lead adds the nodes for its own part
4. Verify all plan fields are non-null before issuing any downstream brief or handoff artifact

`$A_SOCIETY_RUNTIME_RECORDS_CONTRACT` governs record-folder placement and writable scope. `$A_SOCIETY_COMM_TEMPLATE_PLAN` governs the workflow plan schema and prose fields.

---

## Relationship to the General Instruction

`$INSTRUCTION_WORKFLOW_COMPLEXITY` remains the reusable library instruction for any adopting project.

This A-Society document exists so the framework's own internal workflows do not point directly at a general-library instruction when they need project-specific operational guidance.
