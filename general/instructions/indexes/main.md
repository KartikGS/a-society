# How to Create a File Path Index

## What Is a File Path Index?

A file path index is a single table that maps variable names to the current locations of key files in a project. It is the only place in the project where file paths are declared as facts. Everywhere else, files are referenced by their variable name.

```
| Variable           | Current Path                  | Description          |
|--------------------|-------------------------------|----------------------|
| $TOOLING_STANDARD  | docs/tooling/standard.md       | Canonical tool rules   |
```

Paths are **project-relative** — relative to the project root (the folder that contains `a-docs/`), not the workspace. Write `docs/tooling/standard.md`, not `<project>/docs/tooling/standard.md`. The runtime resolves each path under the project namespace, so the index stays correct even when the project lives in a different folder (for example, a git worktree).

When a file moves, one cell in this table changes. Every reference throughout the project — in every document, in every agent session — resolves correctly through the variable. Nothing else needs updating.

---

## Why Every Project Needs One

In any project with more than a handful of documents, files get reorganized. A folder structure that made sense at the start rarely survives intact. Documents move as the project matures, as new categories emerge, or as structural improvements are made.

Without an index, every move triggers a documentation sweep: find every reference to the old path, update it, hope nothing was missed. This is tedious, error-prone, and discourages necessary reorganization — projects keep files in suboptimal locations because moving them is too costly.

With an index, a file move is a one-row change. The sweep becomes a grep for the variable name, which takes seconds and produces a definitive list. Reorganization becomes cheap, so it actually happens.

**The index does not just fix broken links. It removes the reason links break in the first place.**

---

## Variable Naming Convention

Variables use `$SCREAMING_SNAKE_CASE` — all uppercase, words separated by underscores, prefixed with `$`.

**Naming rules:**
- Name the variable after what the file *is*, not where it currently *lives*. A file at `docs/tooling/standard.md` is `$TOOLING_STANDARD`, not `$DOCS_TOOLING_STANDARD`. When the file moves, the name still makes sense.
- Keep names short enough to be readable inline: `$TOOLING_STANDARD` is better than `$PROJECT_CANONICAL_TOOLING_REQUIREMENTS_STANDARD`.

---

## How to Write One

**Step 1 — Identify the files that are commonly cross-referenced.**
Read through your active documents and note which files appear as links more than once. These are your candidates. Also include any file that is part of a required reading list, even if not yet widely referenced.

**Step 2 — Assign a variable name to each.**
Follow the naming convention above. Name for what the file is, not where it lives.

**Step 3 — Build the table.**
Three columns: Variable, Current Path, Description. The description should be one clause — enough for an agent to confirm they have found the right file without opening it.

**Step 4 — Replace hardcoded paths in active documents.**
For each registered file, find all references to its path in active documents and replace them with the variable name. Historical artifacts (closed reports, archived docs) are exempt — do not edit immutable records.

**Step 5 — Register the index itself.**
Add the index file as an entry in its own table. An agent looking for the index should be able to find it through the same mechanism as everything else.

**Step 6 — Keep it out of required readings.**
No agent reads the index. The runtime lists the paths of the variables each role's loaded files use and gives every role a command to look up any other.

---

## Maintenance Rules

No agent reads the index to find a path. The runtime gives every role a lookup command: `get NAME` prints a path, and `add NAME <path> --description "<text>"` registers a file, printing the existing path instead when NAME is already registered; `--replace` changes it. The index file holds a one-line note that paths are project-relative, then the table.

- **Register before referencing.** An unregistered `$VARIABLE` resolves to nothing. Register a file that more than one document references, that is a canonical source, or that is likely to move; refer to any other file by its project-relative path.
- **Name what the file is, not where it lives,** and never rename a variable: a rename breaks every reference to it.
- **Moving a file:** run `add NAME <new path> --replace`, then grep active documents for the old path.
- **Retiring a variable:** grep active documents for it, update or remove each reference, then delete the row.
- **Table format:** three columns (Variable, Current Path, Description), one row per file, a one-clause description, and project-relative paths that never start with `/`. Historical records are never edited to match.
