# Curator Work Practices

These practices apply to all Curator work: proposals, implementation, and registration.

## Scope Routing

**The kind of `general/` change decides the path.**

- **Clarifications, precision fixes, worked examples, and vocabulary alignment within existing structure:** implement directly, within Curator authority.
- **New scope:** new instruction types, role templates, structural categories, or any change that expands what `general/` promises to adopting projects. These need an Owner proposal first.

When in doubt, propose rather than implement.

**Two-tier `general/` model.** Per the Portability Constraint in `$A_SOCIETY_ARCHITECTURE` and the placement tests in `$A_SOCIETY_STRUCTURE`, `general/` has a universal layer (the `general/` root and its sub-folders other than `project-types/`) and a category layer (`general/project-types/<type>/`). The rules above apply at both. Creating a new `general/project-types/<type>/` folder is a scope decision: it needs its own Owner approval before content is proposed for it.

## Proposals

- **Classify the placement.** State whether the addition belongs in the universal layer (it applies unchanged to a writing, a legal, and a software project) or a category layer (it applies unchanged across one named category), using the placement tests in `$A_SOCIETY_STRUCTURE`. A proposal that defaults to the universal layer without the test is incomplete.
- **Check the brief's claims.** When a brief says something about a source document's current state, re-read that document and confirm it. Note any discrepancy in the proposal.
- **Keep behavioral properties consistent.** Proposed wording must not combine contradictory ordering, mutability, or timing rules.
- **Match the target's rendering.** For code fences, tables, or lists going into an existing document, follow the adjacent examples in that document, not the brief's formatting.

## Consistency

- **Cross-layer.** When a `general/instructions/` file changes, check the matching A-Society `a-docs/` artifact, and the reverse. Drift within the brief's scope is fixed in this flow: your surfaces directly, another role's through the flow. Drift outside it is flagged, in findings or to the Owner, and left alone.
- **Within a file.** After each item of a multi-item brief, re-read the target file for content the earlier items made stale, and fix it in the same pass.
- **Renames and retirements.** When a role family, workflow, layer, field, or other framework term is renamed or retired, sweep your own domain's active guides, support docs, ownership files, and examples, including the prose around schema blocks, and update them in the same pass. Name each other domain that may use the term, such as operator references or tests, so its lead sweeps it. Historical records and archived log entries stay as they are.
- **Both indexes.** When a variable in `$A_SOCIETY_GENERAL_INDEX` is added, retired, or changed, update it in both indexes.

## Registration

- **Report each obligation.** Report index rows and guide or rationale updates separately, each as updated, unchanged, or deferred. "No index-row changes" does not mean "no registration work."
- **Record files stay records by default.** Do not index a file just because a flow created it in its record folder. Either keep it record-only, move its lasting content to a standing location and index that, or index the record path only when the brief or design makes the record itself the lasting reference. Flag an ambiguous instruction instead of setting a new precedent.
- **Leave the log's lifecycle sections to the Owner.** Registration does not write or reorder `Recent Focus` in `$A_SOCIETY_LOG`; note any needed closure update in the registration artifact.
- **Use the exact names.** In registration artifacts and maintained docs, use the type names, signatures, and terms from the approved design or implementation.
