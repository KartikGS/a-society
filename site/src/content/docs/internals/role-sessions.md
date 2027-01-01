---
title: Role Sessions
description: How role sessions are stored — the RoleSession object, transcript history, feed items, and compaction archives.
sources:
  - "Authoritative: a-docs/executable/architecture.md (Technical Architect) and the runtime source; this page is a non-authoritative walkthrough"
---

> These pages describe the current implementation for readers who want to look under the hood. They may lag behind code changes. The authoritative design reference is the [executable architecture](https://github.com/KartikGS/a-society/blob/main/a-docs/executable/architecture.md) in the repository, and the code is authoritative for exact names and fields.

Each role instance in a flow gets its own persisted session. Sessions are stored under the flow's state directory:

```
{stateRoot}/{projectNamespace}/{flowId}/roles/{roleInstanceId}/
  transcript.json   ← RoleSession object (system prompt + full conversation history)
  feed.json         ← FeedItem array (operator-facing UI feed)
```

The state root is `{workspaceRoot}/.a-society/state`.

Agent-mode flows also write `host-system-prompt.md` here: the role's context bundle, passed to the coding agent by file on every turn. The agent keeps its own conversation, which the runtime resumes by id on each turn.

`SessionStore.saveRoleSession` serializes to `transcript.json`. `SessionStore.loadRoleSession` reads it back. The role key is the `instanceRoleId` (e.g. `owner`, `curator`, `owner_2`).

---

## The `RoleSession` object

```ts
interface RoleSession {
  roleName: string;
  logicalSessionId: string;
  transcriptHistory: RuntimeMessageParam[];
  currentNodeContext?: { nodeId: string; exchanges: RuntimeMessageParam[] };
  compactionArchives?: CompactionArchive[];
  isActive: boolean;
  currentNodeId?: string;
  systemPrompt?: string;
  latestContextUsage?: number;
}
```

### `roleName`

The role instance ID (e.g. `owner`, `curator_2`). Used to derive the storage key.

### `logicalSessionId`

`"{flowId}__{roleInstanceId}"` — a stable identifier scoped to the flow and role. Used as a label in telemetry and logs.

### `transcriptHistory`

The history of the role's current conversation. Stored as `RuntimeMessageParam[]`:

```ts
type RuntimeMessageParam =
  | { role: 'user';                content: string }
  | { role: 'assistant';           content: string }
  | { role: 'assistant_tool_calls'; calls: ToolCall[]; text?: string }
  | { role: 'tool_result';         callId: string; toolName: string; content: string; isError: boolean };
```

By default a role starts a new conversation at each node it enters and for its meta-analysis step: the history, the system prompt, and the agent-mode host conversation are reset, and the feed and compaction archives are kept. With **Start a new conversation for each node** turned off, the session carries across nodes and the history accumulates.

### `currentNodeContext`

Tracks the messages exchanged at the current node, separate from the full `transcriptHistory`. Used as the input to compaction — the current node's exchanges are fed into an LLM turn that produces a summary. That summary, combined with programmatic flow context, replaces the entire `transcriptHistory` as a single message. Prior nodes' history is not summarized — it is discarded (archived in `compactionArchives` for debugging only).

Structure: `{ nodeId: string; exchanges: RuntimeMessageParam[] }`.

### `systemPrompt`

The context bundle injected as the system prompt. Built by `ContextInjectionService.buildContextBundle` when a conversation starts, and stored so a resume does not rebuild it. Contains:
- Role announcement and record folder path
- Runtime session contracts (handoff and records protocols)
- All required readings from the role's `required-readings.yaml`, resolved through the index
- The paths command, and the paths of the variables those files use

### `isActive`

`true` while a turn is in progress. Set to `false` when the turn completes or the node is suspended. The runtime checks this to detect sessions that were mid-turn when the server was killed.

### `latestContextUsage`

The context window token count from the most recent completed turn. It drives the operator's context meter, and in API mode the auto-compaction check uses it to decide whether to compact before the next turn.

### `compactionArchives`

Array of compaction records. Each entry is:

```ts
{
  id: string;              // UUID
  trigger: 'manual' | 'auto';
  nodeId: string;          // node that was active when compaction ran
  compactedAt: string;     // ISO timestamp
  archivedTranscriptHistory: RuntimeMessageParam[];  // the history that was replaced
  replacementMessage: RuntimeMessageParam;           // the summary message that replaced it
}
```

When compaction runs, the full `transcriptHistory` (including the current node's exchanges) is archived here, and the entire history is replaced with a single summary message. The original history is retained in the archive for debugging.

---

## The operator feed (`feed.json`)

`feed.json` stores `FeedItem[]` — the items shown in the UI's role feed panel. This is separate from `transcript.json`. It is a projected, UI-facing view of what happened, not the raw conversation.

```ts
interface FeedItem {
  id: string;
  type: FeedItemType;
  label: string;
  text: string;
}
```

`FeedItemType` values include `assistant`, `user`, `event`, `error`, `handoff`, `resume`, `repair`, `tool`, `tool-success`, `tool-error`, and `activation`.

The feed is built from `OperatorEvent` emissions as the orchestrator runs. On reconnect, `SessionStore.loadAllRoleFeeds` reads all `feed.json` files and the server sends a `feed_replay` message to restore the UI state.

---

## Session lifecycle

1. **First node entry** — if no session exists, a new `RoleSession` is created with empty `transcriptHistory`. The context bundle is built and stored in `systemPrompt`. The node-entry user message (containing the workflow contract and any required readings) is appended.

2. **Later node** (same role) — by default the session starts a new conversation: an empty history and a rebuilt system prompt, then the node-entry message. With the setting off, the node-entry message is appended to the existing history.

3. **Interrupt and resume** — if a turn was in-flight when the server stopped, `isActive` will be `true` on load and the last message in history will be an `assistant` message. The runtime appends an `INTERRUPTED_TURN_CONTINUATION_MESSAGE` prompt to recover.

4. **Meta-analysis** — by default the step starts a new conversation, and its entry message names the role's `feed.json`, so the role can read its earlier turns and ground its findings in them. With the setting off, the step continues the role's forward-pass conversation. The feedback role (`a-society-feedback`) always gets a fresh session.
