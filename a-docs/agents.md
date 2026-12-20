
# A-Society: Agent Orientation

This file is the entry point for any agent working on the A-Society project. Read it first. Read it fully. Do not begin work until context is confirmed.

---

## What Is This Project?

A-Society is a reusable, portable agentic harness for project work: structured memory, role-based workflows, runtime orchestration, verification, and self-improvement. It combines reusable project standards with an executable runtime so initialized projects can run agent work through explicit roles, preserve flow records, and improve from feedback across project types.

---

## Authority & Conflict Resolution

When two sources give conflicting guidance, resolve in this order:

1. The project vision (`$A_SOCIETY_VISION`) — direction and scope
2. The structure document (`$A_SOCIETY_STRUCTURE`) — placement and organization
3. The role document — behavioral authority within a session
4. This file — orientation and role assignment

If the conflict cannot be resolved using these sources: stop and ask the human.

---

## Invariants

- **Do not invent rules.** If a rule is not written in `a-society/`, assume it does not exist. Ask rather than invent.
- **Do not drift scope.** The framework covers all projects. The universal layer of `general/` accepts only content that applies without modification to every project type. Content that applies across a recognizable category of projects but not universally belongs under `general/project-types/<type>/`, and adding a new project-type category requires explicit Owner approval. Project-specific content belongs in that project's own `a-docs/`.
- **Do not modify project-specific content.** Files under `llm-journey/` or any other project folder are not within the scope of an A-Society agent session.
- **Keep the main checkout on `main`.** When a dev checkout exists (for example `a-society-dev/`), A-Society development flows target it. The `a-society/` checkout the main runtime runs from stays on `main` and is not a development target; see "Running a development runtime" in `$A_SOCIETY_RUNTIME_INVOCATION`.
- **Use standing documents as task authority.** When performing new work, follow the current directions in standing documents, not closed historical records. Standards change over time, and historical records are immutable traceability artifacts. Consult records only for active-flow inputs, historical traceability, or when a record is explicitly designated as the authoritative long-lived reference.
- **Historical artifacts are immutable.** Once an artifact is superseded and archived, do not rewrite it to match newer conventions.
- **Delegate by domain; do it once, review it once; trust reports.**
  - Decide at your own level and hand work below it to the role that owns it. The Owner works from the docs, including the domain leads' summaries, and allocates work to those leads; each lead splits its work among the roles under it, shapes its own part of the flow, and keeps its summary current. When the docs don't answer a question, ask the role that owns the answer rather than investigating its domain.
  - When nothing is wrong, work is checked only by the role that did it and by its reviewer; roles above the reviewer accept the reported result. When a check fails, go back and forth until it is fixed.
  - Report what you checked and what happened; never report a failure as a pass. Rely on other roles' reports, and raise risks you see in your own domain rather than hunting for them in others'. Comprehensive work means the responsible role reports each touched surface as updated, unchanged, or deferred, not that every level re-checks it. Fix hiccups as they surface. Gates stay on irreversible or outward-facing actions, such as publishing, deleting, or migrating data, and on human approvals.
