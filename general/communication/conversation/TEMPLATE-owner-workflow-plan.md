---
type: owner-workflow-plan
date: "YYYY-MM-DD"
complexity:
  # Allowed values for each axis: low | moderate | elevated | high
  # Each value measures complexity signal: high = this axis is a strong complexity driver
  # For reversibility: high = poorly reversible (high concern); low = easily undone (low concern)
  domain_spread: null
  shared_artifact_impact: null
  step_dependency: null
  reversibility: null
  scope_size: null
tier: null        # Allowed: 1 | 2 | 3
path: []          # Lead-level path: ordered role names (the Owner and domain leads); must be non-empty
known_unknowns: [] # List of strings; empty list [] is valid if none
---

> **Template** — do not modify this file. When instantiating, omit this header block. Create from this template into the active record folder as `owner-workflow-plan.md`. All five `complexity` axis fields, `tier`, and `path` must be filled in — a plan with any `null` or missing required value is incomplete and does not satisfy the Phase 0 gate.

> **Completion gate:** This plan must exist before any downstream handoff artifact is written. Implementation does not begin until it exists.

---

**Subject:** [Brief identifier for the work item]
**Type:** Owner Workflow Plan
**Date:** YYYY-MM-DD

---

## Complexity Assessment

| Axis | Signal | Level |
|---|---|---|
| **1. Domain spread** | [What domains or areas this touches] | [low \| moderate \| elevated \| high] |
| **2. Shared artifact impact** | [Which shared artifacts are affected and how] | [low \| moderate \| elevated \| high] |
| **3. Step dependency** | [Whether later steps depend on decisions made in earlier steps] | [low \| moderate \| elevated \| high] |
| **4. Reversibility** | [Whether the change can be easily undone — high = poorly reversible] | [low \| moderate \| elevated \| high] |
| **5. Scope size** | [Number of domains, roles, and systems affected] | [low \| moderate \| elevated \| high] |

**Verdict:** [Tier 1 / Tier 2 / Tier 3] — [One-sentence rationale.]

---

## Routing Decision

[Which tier and why. Reference the elevated axes that drove the decision. If a project invariant or domain ownership rule overrides the complexity-derived tier, name it explicitly.]

---

## Domains and Leads

[List the domains the work affects, the lead who owns each (from the leads' domain summaries), and what each lead must deliver. Do not list files, nodes, or artifacts inside a domain; each lead identifies those.]

- [Domain] — [domain lead] — [what the lead delivers]

---

## Path Definition

[List the domain leads and Owner gates, in order or in parallel. Start from the smallest legal path. Each lead adds the nodes under it when it is engaged.]

1. [Owner or domain lead] — [what it does]

---

## Known Unknowns

[Downstream decisions better deferred to the engaged role once it has context, including how each lead will shape its part of the flow. Write "None" explicitly — this confirms deliberate assessment, not omission.]
