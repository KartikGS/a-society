/**
 * Manual compaction in agent mode: the runtime asks the coding agent to compact the
 * role's conversation and records the size it reports.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_FLOW_STATE_VERSION } from '../../src/common/types.js';
import type { FlowRun, RoleSession } from '../../src/common/types.js';
import { clearWorkspaceRoot, setWorkspaceRoot } from '../../src/common/workspace.js';
import { getFlowRecordDir } from '../../src/orchestration/state-paths.js';
import * as SessionStore from '../../src/orchestration/store.js';
import { clearProbeCache } from '../../src/providers/host-agents/version.js';
import { compactHostRoleConversation } from '../../src/server/runtime-session/manual-compaction.js';
import { updateAgentModeSettings } from '../../src/settings/settings-store.js';
import { RecordingOperatorSink } from '../recording-operator-sink.js';

const FAKE_CLAUDE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../providers/host-agents/fake-claude.mjs');
const projectNamespace = 'host-proj';
const ref = { projectNamespace, flowId: 'host-compaction-flow' };
const CONVERSATION = '55555555-5555-4555-8555-555555555555';

const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'a-society-host-compaction-'));
const fakeState = path.join(workspaceRoot, 'fake-claude-state');
const savedEnv = { ...process.env };

function flowRun(): FlowRun {
  return {
    flowId: ref.flowId,
    workspaceRoot,
    projectNamespace,
    recordFolderPath: getFlowRecordDir(ref),
    runningNodes: [],
    awaitingHumanNodes: {},
    pendingHumanInputs: {},
    pendingHandoffApprovals: {},
    visitedNodeIds: ['review'],
    completedHandoffs: [],
    receivingHandoff: {},
    historyHandoff: {},
    awaitingHandoff: [],
    status: 'running',
    stateVersion: CURRENT_FLOW_STATE_VERSION,
    feedbackContext: { kind: 'standard' },
    turnBackend: { kind: 'host', agentId: 'claude-code' },
  };
}

function saveSession(withConversation: boolean): void {
  const session: RoleSession = {
    roleName: 'technical-architect',
    logicalSessionId: `${ref.flowId}__technical-architect`,
    transcriptHistory: [{ role: 'user', content: 'Review.' }, { role: 'assistant', content: 'Reviewed.' }],
    isActive: false,
    currentNodeId: 'review',
    latestContextUsage: 300_000,
    ...(withConversation ? {
      hostSession: { agentId: 'claude-code', conversationId: CONVERSATION, deliveredCount: 2, deliveredTailLength: 9, startedAt: '2027-01-01T00:00:00.000Z' },
    } : {}),
  };
  SessionStore.saveRoleSession(session, ref);
}

function compact(sink: RecordingOperatorSink) {
  return compactHostRoleConversation({
    flowRun: flowRun(),
    flowRef: ref,
    roleName: 'technical-architect',
    roleInstanceId: 'technical-architect',
    agentId: 'claude-code',
    signal: new AbortController().signal,
    operatorRenderer: sink,
  });
}

beforeEach(() => {
  setWorkspaceRoot(workspaceRoot);
  for (const dir of ['.a-society', 'fake-claude-state', projectNamespace]) {
    fs.rmSync(path.join(workspaceRoot, dir), { recursive: true, force: true });
  }
  fs.mkdirSync(path.join(workspaceRoot, projectNamespace), { recursive: true });
  updateAgentModeSettings({ mode: 'host', hostAgentId: 'claude-code', executablePath: FAKE_CLAUDE });
  clearProbeCache();
  SessionStore.init();
  fs.mkdirSync(getFlowRecordDir(ref), { recursive: true });
  SessionStore.saveFlowRun(flowRun());
  process.env.FAKE_CLAUDE_STATE = fakeState;
  process.env.FAKE_CLAUDE_COMPACT_POST_TOKENS = '4700';
});

afterEach(() => {
  process.env = { ...savedEnv };
});

afterAll(() => {
  fs.rmSync(workspaceRoot, { recursive: true, force: true });
  clearWorkspaceRoot();
});

describe('agent-mode manual compaction', { timeout: 30_000 }, () => {
  it('compacts the role conversation and records the reported size', async () => {
    saveSession(true);
    fs.mkdirSync(fakeState, { recursive: true });
    fs.writeFileSync(path.join(fakeState, `${CONVERSATION}.json`), JSON.stringify([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }]));
    const sink = new RecordingOperatorSink();

    const result = await compact(sink);

    expect(result).toEqual({ compacted: true });
    expect(sink.events.map((event) => event.kind)).toEqual(['session.compaction_started', 'session.compacted']);
    expect(sink.events[1]).toMatchObject({ kind: 'session.compacted', role: 'technical-architect', nodeId: 'review', contextUsage: 4700 });
    expect(SessionStore.loadRoleSession('technical-architect', ref)?.latestContextUsage).toBe(4700);
  });

  it('refuses when the role has no coding-agent conversation yet', async () => {
    saveSession(false);
    const sink = new RecordingOperatorSink();

    const result = await compact(sink);

    expect(result.compacted).toBe(false);
    expect(result.reason).toContain('has no Claude Code conversation to compact yet');
    expect(sink.events.map((event) => event.kind)).toEqual(['session.compaction_failed']);
  });

  it('reports a conversation the coding agent no longer has', async () => {
    saveSession(true);
    const sink = new RecordingOperatorSink();

    const result = await compact(sink);

    expect(result.compacted).toBe(false);
    expect(result.reason).toContain('no longer has this role\'s conversation');
    expect(SessionStore.loadRoleSession('technical-architect', ref)?.latestContextUsage).toBe(300_000);
  });
});
