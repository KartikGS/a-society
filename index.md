# A-Society — General Library Index

The reusable `general/` library: instructions and templates. Initialization and update flows load this table as the library's catalog. Paths are relative to the project root (the folder that holds `a-docs/`); everyone else looks them up with the runtime's paths command.

---

## Index Table

| Variable | Current Path | Description |
|---|---|---|
| **Instructions** | | |
| `$INSTRUCTION_TOOLING` | `general/instructions/tooling.md` | How to create a tooling document for any project |
| `$INSTRUCTION_VISION` | `general/instructions/project-information/vision.md` | How to create a vision document for any project |
| `$INSTRUCTION_STRUCTURE` | `general/instructions/project-information/structure.md` | How to create a structure document for any project |
| `$INSTRUCTION_INDEX` | `general/instructions/indexes/main.md` | How to create a file path index for any project |
| `$INSTRUCTION_ADOCS_DESIGN` | `general/instructions/a-docs-design.md` | How to create and maintain an a-docs design-principles file for any project |
| `$INSTRUCTION_AGENTS` | `general/instructions/agents.md` | How to create an agents.md for any project — including the work-delegation invariant every project carries |
| `$INSTRUCTION_ROLES` | `general/instructions/roles/main.md` | How to create role documents — archetypes and templates |
| `$INSTRUCTION_REQUIRED_READINGS` | `general/instructions/roles/required-readings.md` | How to maintain per-role `required-readings.yaml` files — machine-readable startup context: only what a role needs at every node (`agents.md` first; the vision for the Owner only) |
| `$INSTRUCTION_OWNERSHIP` | `general/instructions/roles/ownership.md` | How to maintain per-role `ownership.yaml` files — distributed surface accountability and domain-lead summaries |
| `$INSTRUCTION_ARCHITECTURE` | `general/project-types/executable/instructions/project-information/architecture.md` | How to create an architecture document for projects with an executable layer |
| `$INSTRUCTION_LOG` | `general/instructions/project-information/log.md` | How to create a project log for any project |
| `$INSTRUCTION_PRINCIPLES` | `general/instructions/project-information/principles.md` | How to create a project principles document for any project |
| `$INSTRUCTION_A_SOCIETY_VERSION_RECORD` | `general/instructions/a-society-version-record.md` | How to create and maintain a project's A-Society version record — frontmatter format, who bumps it, and the release-line update rule |
| `$INSTRUCTION_WORKFLOW` | `general/instructions/workflow/main.md` | How to create a workflow document for any project |
| `$INSTRUCTION_WORKFLOW_GRAPH` | `general/instructions/workflow/graph.md` | How to create and maintain the executable workflow YAML — permanent definition, record snapshot, and leads' parts of a flow; enables programmatic backward pass ordering |
| `$INSTRUCTION_WORKFLOW_MODIFY` | `general/instructions/workflow/modify.md` | How to modify an existing workflow — single-graph model, evaluative principles, hard rules, and six-step modification procedure |
| `$INSTRUCTION_WORKFLOW_COMPLEXITY` | `general/instructions/workflow/complexity.md` | How to construct a complexity-proportional workflow — domain-lead routing, five complexity axes, three tiers, and workflow plan as approval gate |
| `$INSTRUCTION_DEVELOPMENT` | `general/project-types/executable/instructions/development/main.md` | How to create a development folder for projects with an executable layer — including the test-run rule and completion-report format |
| `$INSTRUCTION_GOVERNANCE` | `general/project-types/executable/instructions/governance/main.md` | How to create a governance folder for projects with an executable layer |
| `$INSTRUCTION_COMMUNICATION` | `general/instructions/communication/main.md` | How to create a communication folder for any project |
| `$INSTRUCTION_COMMUNICATION_CONVERSATION` | `general/instructions/communication/conversation/main.md` | How to create a conversation layer — artifact formats, templates, and lifecycle |
| `$INSTRUCTION_COMMUNICATION_COORDINATION` | `general/instructions/communication/coordination/main.md` | How to create coordination protocols — status models, handoff rules, feedback, and conflict resolution |
| `$INSTRUCTION_IMPROVEMENT` | `general/instructions/improvement/main.md` | How to create an improvement/ folder for any project |
| **a-docs Templates** | | |
| `$GENERAL_ADOCS_DESIGN` | `general/a-docs-design.md` | Ready-made a-docs design principles template — adopt in any project to govern how the a-docs layer is authored |
| **Role Templates** | | |
| `$GENERAL_OWNER_ROLE` | `general/roles/owner/main.md` | Ready-made Owner role template for any project |
| `$GENERAL_OWNER_BRIEF_WRITING` | `general/roles/owner/brief-writing.md` | Ready-made Owner brief-writing and constraint-writing support doc template |
| `$GENERAL_OWNER_REVIEW_BEHAVIOR` | `general/roles/owner/review-behavior.md` | Ready-made Owner contribution-review support doc template |
| `$GENERAL_OWNER_LOG_MANAGEMENT` | `general/roles/owner/log-management.md` | Ready-made Owner intake and log-management support doc template |
| `$GENERAL_OWNER_CLOSURE` | `general/roles/owner/forward-pass-closure.md` | Ready-made Owner forward-pass closure support doc template |
| `$GENERAL_TA_ROLE` | `general/project-types/executable/roles/technical-architect/main.md` | Ready-made Technical Architect (advisory-producing) role template for projects with an executable layer — executable domain lead: authority, boundaries, and workflow-linked support-doc routing |
| **Communication Templates** | | |
| `$GENERAL_OWNER_WORKFLOW_PLAN_TEMPLATE` | `general/communication/conversation/TEMPLATE-owner-workflow-plan.md` | Ready-made workflow plan template — instantiated at intake as `owner-workflow-plan.md` in the record folder; five complexity axes, tier, domains and leads, lead-level path, known unknowns |
| **Improvement Templates** | | |
| `$GENERAL_IMPROVEMENT` | `general/improvement/main.md` | Ready-made improvement philosophy template |
| `$GENERAL_IMPROVEMENT_META_ANALYSIS` | `general/improvement/meta-analysis.md` | Meta-analysis phase instructions — injected into backward pass agent sessions by the runtime; contains reflection categories, analysis quality guidance, and `meta-analysis-complete` signal schema |
