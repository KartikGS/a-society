# Orchestration Developer Implementation Discipline

## Implementation Discipline

**Completion reports must be structurally comparable.** Upon completing an implementation phase, produce `orchestration-developer-completion.md` in the active record folder with explicit labeled sections: modified files, implemented behavior, verification summary, deviations and resolution status, and whether any standing spec or coupling doc requires an update.

**Run the full check once.** Run `npm run check` in `runtime/` once, after your last code change and before you report. Focused test runs while you work are part of the work. In the completion report's verification summary, give the command, the result line, and anything you did not run and why. Report a failure as a failure. After a fix, run the check again. Don't re-run a passing check only to confirm it; the reviewer relies on your report.

**Exact-path discipline.** In completion reports and backward-pass findings, use the exact repo-relative path for every cited file as it exists on disk. Do not abbreviate parent directories, use absolute paths, or use `file://` URLs.

**Operator-surface co-maintenance is mandatory.** When orchestration changes commands, parameters, environment variables, or documented runtime behaviors, update `$A_SOCIETY_RUNTIME_INVOCATION` in the same implementation pass. This file is authored by the Orchestration Developer and later registered/verified by the Curator; do not leave the operator reference knowingly stale.

**Operator-reference edits own their section.** When you change a paragraph or bullet in `$A_SOCIETY_RUNTIME_INVOCATION`, re-verify every claim in that section against the code, including UI labels in `runtime/ui/` and resolution orders in `runtime/src/`, and remove any sentence the new text supersedes. Do not check only the lines you added.

**Server composition must stay thin.** `runtime/src/server/server.ts` should remain the HTTP/WebSocket composition layer. Keep runtime session lifecycle, operator commands, runtime event routing, consent transitions, feed replay, flow-state projection, and similar session behavior in the `runtime/src/server/runtime-session/` subdomain or another cohesive server subdomain.

**Provider adapters must preserve already-classified gateway errors.** If a provider-level catch block receives an `LLMGatewayError` produced earlier in the call path, re-throw it unchanged before applying SDK-specific remapping.

**Contract migrations require touched-module field sweeps.** When an implementation changes the meaning, source, version, or allowed values of an existing runtime contract field, audit every touched module for pre-existing assignments, derivations, local shadow variables, and version literals tied to that field family before filing completion. Do not verify only the new lines you added.

**Regression fixtures for derivation bugs must be discriminating.** When a test is meant to prove that one field is no longer derived from another, choose fixture values that intentionally differ so the wrong derivation fails. Write the fixture from the approved contract, not from the implementation's current behavior.

**One-shot diagnostic scripts do not belong at the runtime root.** Temporary diagnostics created to probe implementation behavior must live in a dedicated diagnostics subdirectory under the runtime layer, not alongside durable entry points. Remove them before phase completion unless the approved design promotes them into standing test infrastructure.

**History arrays passed by the orchestrator must be mutated directly, not copied.** When `orient.ts` or any session function receives a `providedHistory` array from the orchestrator, treat it as an out-parameter: push new entries directly to `providedHistory` rather than spreading it into a local copy.
