# UI Developer Implementation Discipline

## Implementation Discipline

**Completion reports must be structurally comparable.** Upon completing an implementation phase, produce `ui-developer-completion.md` in the active record folder with explicit labeled sections: modified files, implemented behavior, verification summary, deviations and resolution status, and whether any standing spec or coupling doc requires an update.

**Run the full check once.** Run `npm run check` in `runtime/` once, after your last code change and before you report. Focused test runs while you work are part of the work. In the completion report's verification summary, give the command, the result line, and anything you did not run and why. Report a failure as a failure. After a fix, run the check again. Don't re-run a passing check only to confirm it; the reviewer relies on your report.

**Exact-path discipline.** In completion reports and backward-pass findings, use the exact repo-relative path for every cited file as it exists on disk. Do not abbreviate parent directories, use absolute paths, or use `file://` URLs.

**Server/WebSocket contract boundary is a hard stop.** The server API and WebSocket protocol are owned by the Orchestration Developer and governed by TA design. If a UI change requires a modification to the event types, message formats, or endpoint contracts defined in `runtime/shared/` (for example `operator-protocol.ts`, `types.ts`) or served from `runtime/src/server/`, surface the dependency to the TA before implementation. Do not implement the backend change; coordinate the cross-role dependency explicitly.

**UI state must not duplicate server-authoritative state.** Operator state that the server controls (session status, workflow node activation, handoff routing) should be reflected in the UI, not re-derived. If the UI needs state the server does not currently expose, surface this as a server-contract gap to the TA rather than computing it locally from side-channel evidence.

**One-shot diagnostic scripts do not belong at `runtime/ui/`.** Temporary diagnostics created to probe UI behavior must live in a dedicated diagnostics subdirectory, not alongside durable component files. Remove them before phase completion unless the approved design promotes them into standing test infrastructure.
