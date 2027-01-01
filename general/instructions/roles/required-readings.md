# How to Maintain Per-Role Required Readings

## What Is `required-readings.yaml`?

`required-readings.yaml` is a per-role, machine-readable startup-context file.

Each declared role keeps its own file at:

`a-docs/roles/<role-id>/required-readings.yaml`

The runtime loads the active role's file into every session of that role, so it lists only what the role needs at every node it runs, including backward-pass steps. Everything a single stage needs belongs in that node's `required_readings` in the workflow, which the runtime loads when the node starts.

---

## Why the File Is Split Per Role

Context should be role-specific.

If a document is required by five roles, list it in five role files. That duplication is intentional: it keeps the loading decision explicit and local to the role that needs the file.

Do not centralize startup context in a shared `roles/required-readings.yaml`. Shared context lists drift toward "load everything for everyone," which increases cost and latency.

---

## Where It Lives

Each role folder under `a-docs/roles/` should contain:

- `main.md` — the role's startup contract
- `required-readings.yaml` — the role's startup context authority
- `ownership.yaml` — the role's surface-accountability file
- any workflow-linked support docs specific to that role

The `roles/` folder itself should contain only role folders.

---

## The Schema

```yaml
role: role-id
required_readings:
  - $VARIABLE_NAME
  - $VARIABLE_NAME
```

### Field Definitions

- `role` — the kebab-case role identifier for the folder that owns this file
- `required_readings` — the ordered list of `$VARIABLE_NAME` references the runtime injects for that role at session start

Do **not** include runtime-owned contract documents in this file. The A-Society runtime injects its own standing contracts separately.

---

## Standard Entries

- **Every role:** list the project's `agents.md` first, then the role's `main.md` and `ownership.yaml`. `agents.md` carries the project-wide invariants, including the work-delegation invariant, so this is how every role receives them.
- **The Owner:** also list the project vision. No other role lists it.
- **Not here:** the index (the runtime gives every role a lookup command and the paths its loaded files use), the project log, the workflow definition, the domain leads' ownership files, and stage guidance. List those in the required readings of the nodes that use them, such as the Owner's intake node for the log, the workflow, and the leads' ownership files.

---

## Role ID Convention

Role IDs must be kebab-case everywhere the framework needs a machine-readable role identifier:

- role folder names
- `required-readings.yaml` `role` field
- `ownership.yaml` `role` field
- runtime role normalization
- any machine-readable role lookup derived from role names

### Rules

1. Lowercase the role name.
2. Replace spaces or other separators with `-`.
3. Remove leading or trailing separators.

### Examples

- `Owner` -> `owner`
- `Curator` -> `curator`
- `Technical Architect` -> `technical-architect`
- `Framework Services Developer` -> `framework-services-developer`
- `Orchestration Developer` -> `orchestration-developer`

---

## Authority & Maintenance

This file is the sole startup-context authority for its role.

- Do not declare required readings in role-file frontmatter.
- Do not declare required readings in `agents.md`.
- Do not rely on prose "read these files first" rituals when the runtime can load them directly.

If a role's `required-readings.yaml` drifts from the files that role actually needs to act safely, the project is in an inconsistent state.

### Maintenance Rules

1. When a role gains a new always-needed startup dependency, add it to that role's file.
2. When a role no longer needs a startup dependency, remove it rather than leaving it "just in case."
3. When a file is moved or retired, update the index first, then update any affected role files.
4. Put stage-specific guidance in the node's required readings, never here.
5. If a file is only needed by one role, list it only in that role's file.

---

## Runtime Context Rule

Files injected from the active role's `required-readings.yaml` count as already loaded. Role documents, bootstrap prompts, and `agents.md` must not instruct default rereads of those files or duplicate the list as prose.
