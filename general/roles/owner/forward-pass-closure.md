# Owner Forward Pass Closure

## Close From Reports

Each lead's report accounts for the touched surfaces in its domain — updated, unchanged, or deferred to a named owner — with what was checked and the result. Close from those reports: do not re-run checks or re-read work product to confirm them. When a report leaves a surface or a result unaccounted for, ask the lead before closing.

## Residuals: Fix In-Flow or Queue

Review and closure often surface residuals: a stale sentence, a mismatched label, a small gap next to the flow's own edits. Decide for each one whether to fix it now or queue it.

- **Fix in-flow.** When a residual is small, clearly scoped, and sits in a surface the flow already touched, add a fix node for the owning lead after the closure node, followed by a new Owner closure node. Do not file it as a Next Priorities item.
- **Queue as Next Priorities** only when the residual needs its own design, falls outside the flow's touched surfaces, or the human explicitly chooses to defer it.

The human may always choose to defer a residual, even one that qualifies for an in-flow fix. Offer the in-flow fix as the default; do not block closure on it against the human's choice.

## Forward Pass Closure Discipline

When a closing flow leaves work that qualifies for Next Priorities, add or merge those entries before filing the closure artifact. The closure artifact should describe the already-updated project state.

When a flow leaves a known residual in place, either because the human deferred it or because it was queued, label that status explicitly in the closure artifact. Name what remains deferred and why, so a reader can tell an approved deferral from an implementation miss.

After the leads' reports confirm the flow's changes, sweep overlapping Next Priorities entries and update, narrow, or remove them before declaring closure.

When the flow changed project vocabulary, complete the standing-log verification from the Owner log-management guidance before declaring closure: the log's taxonomy and its current-state wording must match the new vocabulary.

For flows with parallel tracks, verify that convergence artifacts use portable repo-relative paths rather than machine-specific absolute paths or `file://` URLs.
