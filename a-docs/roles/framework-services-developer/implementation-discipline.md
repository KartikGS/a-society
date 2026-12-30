# Framework Services Developer Implementation Discipline

## Implementation Discipline

**Completion reports must be structurally comparable.** Upon completing an implementation phase, produce `framework-services-developer-completion.md` in the active record folder with explicit labeled sections: modified files, implemented behavior, verification summary, deviations and resolution status, and whether any standing spec or coupling doc requires an update.

**Run the full check once.** Run `npm run check` in `runtime/` once, after your last code change and before you report. Focused test runs while you work are part of the work. In the completion report's verification summary, give the command, the result line, and anything you did not run and why. Report a failure as a failure. After a fix, run the check again. Don't re-run a passing check only to confirm it; the reviewer relies on your report.

**Exact-path discipline.** In completion reports and backward-pass findings, use the exact repo-relative path for every cited file as it exists on disk. Do not abbreviate parent directories, use absolute paths, or use `file://` URLs.

**Service-contract changes require co-maintenance visibility.** When a framework-service change alters a stable contract consumed by `general/`, `a-docs/`, or operator-facing executable docs, flag the corresponding truth-owning and registration surfaces in the completion report. Do not treat code-only completion as sufficient when the contract has changed.

**Runtime-root discipline.** Standing framework-service code lives under `runtime/`. Do not recreate a parallel executable implementation root or scatter framework-service code across ad hoc package boundaries.
