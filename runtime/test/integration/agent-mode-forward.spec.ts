/**
 * Integration test: forward-pass role turns on a host agent (agent mode).
 *
 * Drives the production orchestrator path against the fake `claude` CLI, with no
 * model configured. Covers:
 *
 *  1. Linear handoff: one host conversation per role, prompt by stdin, bundle by file
 *  2. prompt-human resume (new orchestrator, cold): same conversation, only the reply is sent
 *  3. Handoff repair loop: the repair message is the only text sent on the retry
 *  4. workflow.yaml left invalid after a turn: repair before the handoff is applied
 *  5. Permission denial: granted → retry with the new grant; denied → node parks
 *  6. Stop mid-turn, then resume: delivered messages are never re-sent
 *  7. Lost host conversation: a new conversation seeded with the runtime transcript
 *  8. Readiness: an unsupported host version refuses the turn
 *  9. Host model gate: auto → host default; manual → park, then the selection's flags;
 *     a project default wins over a per-flow selection
 * 10. Streaming: token deltas reach the transcript once, blocks separated by a blank line
 * 11. Workflow parts after a turn: own invalid part, non-Owner workflow.yaml edit, stray
 *     entries, one repair per attempt, and attribution of another node's file changes
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FlowOrchestrator } from '../../src/orchestration/orchestrator.js';
import * as SessionStore from '../../src/orchestration/store.js';
import { clearWorkspaceRoot, setWorkspaceRoot } from '../../src/common/workspace.js';
import { getFlowRecordDir, getRoleStateFilePath } from '../../src/orchestration/state-paths.js';
import { updateAgentModeSettings, updateAutomationSettings } from '../../src/settings/settings-store.js';
import { saveHostModelSelection } from '../../src/orchestration/host-role-model.js';
import { saveProjectSettings } from '../../src/projects/project-settings-store.js';
import { defaultProjectSettings } from '../../shared/project-settings.js';
import { clearProbeCache } from '../../src/providers/host-agents/version.js';
import crypto from 'node:crypto';
import { HOST_RECOVERY_PREAMBLE, HOST_SYSTEM_PROMPT_FILE, createHostTurnExecutor } from '../../src/common/host-role-turn.js';
import { noteAcceptedWorkflowFile, resetAcceptedWorkflowFiles } from '../../src/tools/workflow-write-validation.js';
import { pathsGetAllowRule } from '../../src/context/paths.js';
import type { RoleSession, RuntimeMessageParam } from '../../src/common/types.js';
import { CONSENT_CHECK_RESULT, CURRENT_FLOW_STATE_VERSION, defaultConsentState } from '../../src/common/types.js';
import type { ConsentCheckRequest, ConsentCheckResult, ConsentGate, ConsentRequest, FlowRun } from '../../src/common/types.js';
import { AWAITING_HUMAN_REASON, CONSENT_RESPONSE_DECISION } from '../../shared/protocol-constants.js';
import { ConsentGateImpl } from '../../src/improvement/consent-gate.js';
import { RecordingOperatorSink } from '../recording-operator-sink.js';

const FAKE_CLAUDE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../providers/host-agents/fake-claude.mjs');
const projectNamespace = 'host-proj';
const flowId = 'host-flow';
const ref = { projectNamespace, flowId };

const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'a-society-agent-mode-'));
const projectRoot = path.join(workspaceRoot, projectNamespace);
const fakeState = path.join(workspaceRoot, 'fake-claude-state');
const scriptFile = path.join(workspaceRoot, 'fake-claude-script.json');
const savedEnv = { ...process.env };

const workflow = `workflow:
  name: host-flow
  nodes:
    - id: owner-intake
      role: owner
    - id: ta
      role: ta
  edges:
    - from: owner-intake
      to: ta
`;

let recordDir: string;
let artifact: string;
let artifactRel: string;

function handoffTo(target: string, artifactPath: string): string {
  return `Done.\n\`\`\`handoff\ntarget_node_id: '${target}'\nartifact_path: '${artifactPath}'\n\`\`\``;
}

const PROMPT_HUMAN = 'Need input.\n```handoff\ntype: prompt-human\n```';

function seedProject(): void {
  const rolesDir = path.join(projectRoot, 'a-docs', 'roles');
  for (const role of ['owner', 'ta']) {
    fs.mkdirSync(path.join(rolesDir, role), { recursive: true });
    fs.writeFileSync(path.join(rolesDir, role, 'required-readings.yaml'), `role: ${role}\nrequired_readings: []\n`);
    fs.writeFileSync(path.join(rolesDir, role, 'main.md'), `${role} role`);
    fs.writeFileSync(path.join(rolesDir, role, 'ownership.yaml'), `role: ${role}\nsurfaces: []\n`);
  }
  fs.mkdirSync(path.join(projectRoot, 'a-docs', 'indexes'), { recursive: true });
  fs.writeFileSync(path.join(projectRoot, 'a-docs', 'indexes', 'main.md'), '');
}

function writeScript(turns: unknown[]): void {
  fs.writeFileSync(scriptFile, JSON.stringify({ turns }));
}

interface Invocation { args: string[]; stdin: string; cwd: string }

function invocations(): Invocation[] {
  const file = path.join(fakeState, 'invocations.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Invocation);
}

function flagValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
}

function flagValues(args: string[], flag: string): string[] {
  const start = args.indexOf(flag) + 1;
  if (start === 0) return [];
  const end = args.findIndex((arg, index) => index >= start && arg.startsWith('--'));
  return args.slice(start, end === -1 ? undefined : end);
}

function conversationOf(invocation: Invocation): string | undefined {
  return flagValue(invocation.args, '--resume') ?? flagValue(invocation.args, '--session-id');
}

function saveFlow(overrides: Partial<FlowRun> = {}): void {
  SessionStore.saveFlowRun({
    flowId,
    workspaceRoot,
    projectNamespace,
    recordFolderPath: recordDir,
    runningNodes: ['owner-intake'],
    awaitingHumanNodes: {},
    pendingHumanInputs: {},
    pendingHandoffApprovals: {},
    completedHandoffs: [],
    visitedNodeIds: [],
    receivingHandoff: {},
    historyHandoff: {},
    awaitingHandoff: [],
    status: 'running',
    stateVersion: CURRENT_FLOW_STATE_VERSION,
    turnBackend: { kind: 'host', agentId: 'claude-code' },
    ...overrides,
  });
}

async function waitUntil(predicate: () => boolean, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      const flow = SessionStore.loadFlowRun(ref);
      throw new Error(`Timed out waiting for flow state: ${JSON.stringify({ awaiting: flow?.awaitingHumanNodes, running: flow?.runningNodes, hostCalls: invocations().length })}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function runUntil(
  predicate: (flow: FlowRun) => boolean,
  options: { orchestrator?: FlowOrchestrator; consentGate?: ConsentGate; whileRunning?: (o: FlowOrchestrator) => Promise<void> } = {}
): Promise<{ sink: RecordingOperatorSink; flow: FlowRun }> {
  const sink = new RecordingOperatorSink();
  const orchestrator = options.orchestrator ?? new FlowOrchestrator(sink);
  const run = orchestrator.runStoredFlow(projectNamespace, flowId, undefined, options.consentGate);
  try {
    if (options.whileRunning) await options.whileRunning(orchestrator);
    await waitUntil(() => predicate(SessionStore.loadFlowRun(ref)!));
  } finally {
    // Completing the flow ends the run loop; restore it so a later run can resume the flow.
    await SessionStore.updateFlowRun((flow) => { flow.status = 'completed'; }, ref);
    orchestrator.wake();
    await run;
    await SessionStore.updateFlowRun((flow) => { flow.status = 'running'; }, ref);
  }
  return { sink, flow: SessionStore.loadFlowRun(ref)! };
}

const awaiting = (nodeId: string) => (flow: FlowRun) => Boolean(flow.awaitingHumanNodes[nodeId]);

function session(role: string) {
  return SessionStore.loadRoleSession(role, ref)!;
}

class RecordingConsentGate implements ConsentGate {
  readonly requests: ConsentCheckRequest[] = [];
  constructor(private readonly decision: ConsentCheckResult) {}
  async check(request: ConsentCheckRequest): Promise<ConsentCheckResult> {
    this.requests.push(request);
    return this.decision;
  }
  respond(): void {}
  setMode(): void {}
  getState() { return defaultConsentState(); }
  getInFlightRequests() { return []; }
}

beforeEach(() => {
  setWorkspaceRoot(workspaceRoot);
  fs.rmSync(path.join(workspaceRoot, '.a-society'), { recursive: true, force: true });
  fs.rmSync(fakeState, { recursive: true, force: true });
  fs.rmSync(projectRoot, { recursive: true, force: true });
  seedProject();
  updateAgentModeSettings({ mode: 'host', hostAgentId: 'claude-code', executablePath: FAKE_CLAUDE });
  // Auto model selection resolves to the host default, so the host model gate never parks.
  updateAutomationSettings({ models: 'auto' });
  clearProbeCache();
  SessionStore.init();
  recordDir = getFlowRecordDir(ref);
  fs.mkdirSync(recordDir, { recursive: true });
  fs.writeFileSync(path.join(recordDir, 'workflow.yaml'), workflow);
  artifact = path.join(recordDir, '01-owner-brief.md');
  artifactRel = path.relative(workspaceRoot, artifact);
  process.env.FAKE_CLAUDE_STATE = fakeState;
  process.env.FAKE_CLAUDE_SCRIPT = scriptFile;
  delete process.env.FAKE_CLAUDE_VERSION;
});

afterEach(() => {
  process.env = { ...savedEnv };
  resetAcceptedWorkflowFiles();
});

afterAll(() => {
  fs.rmSync(workspaceRoot, { recursive: true, force: true });
  clearWorkspaceRoot();
});

describe('agent mode forward pass', { timeout: 30_000 }, () => {
  it('hands off between roles, one host conversation per role, with no model configured', async () => {
    writeScript([
      { reply: handoffTo('ta', artifactRel), writeFiles: [{ path: artifact, content: 'Brief.' }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();

    const { flow, sink } = await runUntil(awaiting('ta'), { consentGate: new RecordingConsentGate(CONSENT_CHECK_RESULT.PROCEED) });

    expect(flow.completedHandoffs).toContain('owner-intake=>ta');
    const [owner, ta] = invocations();
    expect(invocations()).toHaveLength(2);

    expect(owner.args).toContain('--session-id');
    expect(fs.realpathSync(owner.cwd)).toBe(fs.realpathSync(projectRoot));
    expect(flagValues(owner.args, '--add-dir')).toEqual([path.resolve(recordDir)]);
    expect(flagValues(owner.args, '--allowedTools')).toEqual([
      `Read(/${workspaceRoot}/**)`,
      `Bash(${pathsGetAllowRule(projectRoot)})`,
    ]);
    expect(flagValue(owner.args, '--permission-mode')).toBe('default');

    const promptFile = getRoleStateFilePath(ref, 'owner', HOST_SYSTEM_PROMPT_FILE);
    expect(flagValue(owner.args, '--append-system-prompt-file')).toBe(promptFile);
    expect(fs.readFileSync(promptFile, 'utf8')).toBe(session('owner').systemPrompt);
    expect(owner.args.join(' ')).not.toContain(owner.stdin);

    expect(conversationOf(ta)).not.toBe(conversationOf(owner));
    expect(session('owner').hostSession?.conversationId).toBe(conversationOf(owner));
    expect(session('owner').transcriptHistory.at(-1)).toEqual({ role: 'assistant', content: handoffTo('ta', artifactRel) });
    expect(sink.events).toContainEqual({ kind: 'usage.host_rate_limit', role: 'owner', fiveHour: 0.1, sevenDay: 0.05 });
  });

  it('resumes the same conversation after prompt-human, sending only the reply, from a fresh orchestrator', async () => {
    writeScript([
      { reply: PROMPT_HUMAN },
      { reply: handoffTo('ta', artifactRel), writeFiles: [{ path: artifact, content: 'Brief.' }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();
    await runUntil(awaiting('owner-intake'));

    await SessionStore.updateFlowRun((flow) => {
      flow.pendingHumanInputs['owner-intake'] = { text: 'Use the short format.', receivedAt: new Date().toISOString() };
    }, ref);
    await runUntil(awaiting('ta'));

    const [first, second] = invocations();
    expect(second.args).toContain('--resume');
    expect(conversationOf(second)).toBe(conversationOf(first));
    expect(second.stdin).toBe('Use the short format.');
    expect(flagValue(second.args, '--append-system-prompt-file')).toBe(flagValue(first.args, '--append-system-prompt-file'));
  });

  it('sends only the repair message when the reply has no handoff', async () => {
    writeScript([
      { reply: 'I forgot the handoff block.' },
      { reply: handoffTo('ta', artifactRel), writeFiles: [{ path: artifact, content: 'Brief.' }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();

    const { sink } = await runUntil(awaiting('ta'));

    const [first, repair] = invocations();
    expect(conversationOf(repair)).toBe(conversationOf(first));
    expect(repair.stdin).not.toContain(first.stdin);
    expect(repair.stdin.length).toBeGreaterThan(0);
    expect(sink.events.some((event) => event.kind === 'repair.requested' && event.nodeId === 'owner-intake')).toBe(true);
  });

  it('asks for a workflow repair when a turn leaves workflow.yaml invalid', async () => {
    const workflowPath = path.join(recordDir, 'workflow.yaml');
    writeScript([
      { reply: handoffTo('ta', artifactRel), writeFiles: [{ path: workflowPath, content: 'workflow: [' }, { path: artifact, content: 'Brief.' }] },
      { match: 'invalid', reply: handoffTo('ta', artifactRel), writeFiles: [{ path: workflowPath, content: workflow }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();

    const { sink, flow } = await runUntil(awaiting('ta'));

    const [, repair] = invocations();
    expect(repair.stdin).toContain(`Your changes left ${workflowPath} invalid:`);
    expect(repair.stdin).toContain('YAML parse error');
    expect(sink.events.some((event) => event.kind === 'repair.requested' && event.code === 'workflow_validation')).toBe(true);
    expect(flow.completedHandoffs).toContain('owner-intake=>ta');
  });

  it('retries with the granted permission after a host denial', async () => {
    const target = path.join(projectRoot, 'notes.md');
    writeScript([
      { reply: 'Could not write.', denials: [{ tool_name: 'Write', tool_input: { file_path: target, content: 'x' } }, { tool_name: 'Read', tool_input: { file_path: '/etc/hosts' } }] },
      { match: 'granted permission', reply: handoffTo('ta', artifactRel), writeFiles: [{ path: artifact, content: 'Brief.' }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();
    const gate = new RecordingConsentGate(CONSENT_CHECK_RESULT.PROCEED);

    await runUntil(awaiting('ta'), { consentGate: gate });

    expect(gate.requests).toEqual([{
      toolName: 'write_file',
      input: { path: path.relative(workspaceRoot, target) },
      preview: { path: path.relative(workspaceRoot, target), before: null, after: 'x', origin: 'host-attempt' },
      nodeId: 'owner-intake',
      role: 'owner',
    }]);
    const [, retry] = invocations();
    expect(retry.stdin).toContain(`The operator granted permission for: write ${path.relative(workspaceRoot, target)}.`);
    expect(retry.stdin).toContain('updated permissions');
    expect(flagValues(retry.args, '--allowedTools')).toContain(`Edit(/${target})`);
  });

  it('runs auto-mode flows with the host deciding, never prompting the operator for denials', async () => {
    writeScript([
      { reply: handoffTo('ta', artifactRel), writeFiles: [{ path: artifact, content: 'Brief.' }], denials: [{ tool_name: 'Bash', tool_input: { command: 'git push --force' } }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow({ turnBackend: { kind: 'host', agentId: 'claude-code', permissions: 'auto' } });
    const gate = new RecordingConsentGate(CONSENT_CHECK_RESULT.PROCEED);

    const { flow } = await runUntil(awaiting('ta'), { consentGate: gate });

    const [owner] = invocations();
    expect(flagValue(owner.args, '--permission-mode')).toBe('auto');
    expect(flagValues(owner.args, '--allowedTools')).toEqual([`Read(/${workspaceRoot}/**)`]);
    expect(gate.requests).toEqual([]);
    expect(flow.completedHandoffs).toContain('owner-intake=>ta');
  });

  it('parks the node when the operator denies the permission', async () => {
    writeScript([
      { reply: 'Blocked.', denials: [{ tool_name: 'Bash', tool_input: { command: 'npm test' } }] },
    ]);
    saveFlow();
    const gate = new RecordingConsentGate(CONSENT_CHECK_RESULT.DENY);

    const { flow } = await runUntil(awaiting('owner-intake'), { consentGate: gate });

    expect(flow.awaitingHumanNodes['owner-intake'].reason).toBe(AWAITING_HUMAN_REASON.CONSENT_DENIED);
    expect(invocations()).toHaveLength(1);
  });

  it('grants a compound command piece by piece, and pauses if the host still refuses it', async () => {
    const command = 'npm test 2>&1 | tail -5';
    const denial = { tool_name: 'Bash', tool_input: { command } };
    writeScript([
      { reply: 'Blocked.', denials: [denial] },
      { match: 'granted permission', reply: 'Still blocked.', denials: [denial] },
    ]);
    saveFlow();
    const gate = new RecordingConsentGate(CONSENT_CHECK_RESULT.PROCEED);

    const { flow, sink } = await runUntil(awaiting('owner-intake'), { consentGate: gate });

    const [, retry] = invocations();
    expect(flagValues(retry.args, '--allowedTools')).toEqual(expect.arrayContaining([
      `Bash(${command})`,
      'Bash(npm test)',
      'Bash(tail -5)',
    ]));
    // One prompt only: the repeat denial is reported instead of prompting again.
    expect(gate.requests).toHaveLength(1);
    expect(invocations()).toHaveLength(2);
    expect(flow.awaitingHumanNodes['owner-intake'].reason).toBe(AWAITING_HUMAN_REASON.CONSENT_DENIED);
    expect(sink.events).toContainEqual(expect.objectContaining({
      kind: 'repair.requested',
      code: 'host_permission_unmatched',
      summary: expect.stringContaining(`Claude Code still refused run \`${command}\` after it was granted`),
    }));
  });

  it('never re-sends delivered messages after a stop', async () => {
    writeScript([
      { hang: true },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();

    await runUntil(awaiting('owner-intake'), {
      whileRunning: async (orchestrator) => {
        await waitUntil(() => invocations().length === 1 && orchestrator.hasActiveTurn({ nodeId: 'owner-intake' }));
        orchestrator.abortActiveTurn({ nodeId: 'owner-intake' });
      },
    });
    expect(session('owner').hostSession?.deliveredCount).toBe(1);

    await SessionStore.updateFlowRun((flow) => {
      flow.pendingHumanInputs['owner-intake'] = { text: 'Please continue.', receivedAt: new Date().toISOString() };
    }, ref);
    await runUntil((flow) => invocations().length === 2 && Boolean(flow.awaitingHumanNodes['owner-intake']) && !flow.pendingHumanInputs['owner-intake']);

    const [first, second] = invocations();
    expect(conversationOf(second)).toBe(conversationOf(first));
    // The human reply merges into the already-delivered entry message; only the new text is sent.
    expect(second.stdin).toBe('Please continue.');
  });

  it('starts a new conversation seeded with the transcript when the host lost the old one', async () => {
    writeScript([{ reply: PROMPT_HUMAN }]);
    saveFlow({ runningNodes: [], awaitingHumanNodes: { 'owner-intake': { role: 'owner', reason: 'prompt-human' } }, visitedNodeIds: ['owner-intake'] });
    const lostId = '33333333-3333-4333-8333-333333333333';
    SessionStore.saveRoleSession({
      roleName: 'owner',
      logicalSessionId: `${flowId}__owner`,
      transcriptHistory: [
        { role: 'user', content: 'Original entry message.' },
        { role: 'assistant', content: 'Earlier reply.' },
      ],
      isActive: true,
      currentNodeId: 'owner-intake',
      hostSession: { agentId: 'claude-code', conversationId: lostId, deliveredCount: 2, deliveredTailLength: 14, startedAt: '2026-10-01T00:00:00.000Z' },
    }, ref);
    await SessionStore.updateFlowRun((flow) => {
      flow.pendingHumanInputs['owner-intake'] = { text: 'Here is the answer.', receivedAt: new Date().toISOString() };
    }, ref);

    await runUntil((flow) => invocations().length === 2 && Boolean(flow.awaitingHumanNodes['owner-intake']) && !flow.pendingHumanInputs['owner-intake']);

    const [lost, fresh] = invocations();
    expect(flagValue(lost.args, '--resume')).toBe(lostId);
    expect(fresh.args).toContain('--session-id');
    expect(conversationOf(fresh)).not.toBe(lostId);
    expect(fresh.stdin.startsWith(HOST_RECOVERY_PREAMBLE)).toBe(true);
    expect(fresh.stdin).toContain('--- user ---\nOriginal entry message.');
    expect(fresh.stdin).toContain('--- assistant ---\nEarlier reply.');
    expect(fresh.stdin.endsWith('Here is the answer.')).toBe(true);
    expect(session('owner').hostSession?.conversationId).toBe(conversationOf(fresh));
  });

  it('refuses the turn when the installed host version is unsupported', async () => {
    process.env.FAKE_CLAUDE_VERSION = '2.2.0';
    writeScript([{ reply: PROMPT_HUMAN }]);
    saveFlow();

    const { sink, flow } = await runUntil(awaiting('owner-intake'));

    expect(invocations()).toHaveLength(0);
    expect(flow.awaitingHumanNodes['owner-intake'].reason).toBe(AWAITING_HUMAN_REASON.AUTONOMOUS_ABORT);
    expect(sink.errors.some((message) => message.includes('outside the supported range'))).toBe(true);
  });

  const awaitingFor = (nodeId: string, reason: string) => (flow: FlowRun) => flow.awaitingHumanNodes[nodeId]?.reason === reason;

  it('runs with the host default when model automation is auto', async () => {
    writeScript([{ reply: PROMPT_HUMAN }]);
    saveFlow();

    const { sink } = await runUntil(awaitingFor('owner-intake', AWAITING_HUMAN_REASON.PROMPT_HUMAN));

    const [call] = invocations();
    expect(call.args).not.toContain('--model');
    expect(call.args).not.toContain('--effort');
    expect(sink.requests).toContainEqual({ role: 'owner', provider: 'Claude Code', model: 'host default' });
  });

  it('parks at role configuration under manual selection, then runs with the chosen model and effort', async () => {
    updateAutomationSettings({ models: 'manual' });
    writeScript([{ reply: PROMPT_HUMAN }]);
    saveFlow();

    const parked = await runUntil(awaitingFor('owner-intake', AWAITING_HUMAN_REASON.ROLE_CONFIGURATION));
    expect(invocations()).toHaveLength(0);
    expect(parked.sink.events).toContainEqual({
      kind: 'human.awaiting_input', nodeId: 'owner-intake', role: 'owner', reason: AWAITING_HUMAN_REASON.ROLE_CONFIGURATION,
    });

    saveHostModelSelection(ref, 'owner', { hostAgentId: 'claude-code', model: 'sonnet', effort: 'high', selectedAt: new Date().toISOString() });
    const { sink } = await runUntil(awaitingFor('owner-intake', AWAITING_HUMAN_REASON.PROMPT_HUMAN));

    const [call] = invocations();
    expect(flagValue(call.args, '--model')).toBe('sonnet');
    expect(flagValue(call.args, '--effort')).toBe('high');
    expect(sink.requests).toContainEqual({ role: 'owner', provider: 'Claude Code', model: 'Sonnet · effort high' });
  });

  it('keeps a valid per-flow selection over the project role default', async () => {
    saveHostModelSelection(ref, 'owner', { hostAgentId: 'claude-code', model: 'sonnet', effort: null, selectedAt: new Date().toISOString() });
    saveProjectSettings(projectNamespace, {
      ...defaultProjectSettings(),
      enabled: true,
      roles: { owner: { hostModels: { 'claude-code': { model: 'opus', effort: null } } } },
    });
    writeScript([{ reply: PROMPT_HUMAN }]);
    saveFlow();

    await runUntil(awaitingFor('owner-intake', AWAITING_HUMAN_REASON.PROMPT_HUMAN));

    expect(flagValue(invocations()[0].args, '--model')).toBe('sonnet');
  });

  it('shows the denied Write rebuilt against the file as the consent prompt preview', async () => {
    const target = path.join(projectRoot, 'notes.md');
    fs.writeFileSync(target, 'old notes\n');
    writeScript([
      { reply: 'Could not write.', denials: [{ tool_name: 'Edit', tool_input: { file_path: target, old_string: 'old', new_string: 'new', replace_all: false } }] },
      { match: 'granted permission', reply: handoffTo('ta', artifactRel), writeFiles: [{ path: artifact, content: 'Brief.' }] },
      { reply: PROMPT_HUMAN },
    ]);
    saveFlow();
    const requested: ConsentRequest[] = [];
    const served: unknown[] = [];
    const gate: ConsentGateImpl = new ConsentGateImpl(defaultConsentState(), {
      emit(event) {
        if (event.kind !== 'consent.requested') return;
        requested.push(event.request);
        if (event.request.kind === 'file-write' && event.request.preview) {
          served.push(gate.getChangePreview(event.request.preview.id));
        }
        queueMicrotask(() => gate.respond(CONSENT_RESPONSE_DECISION.ALLOW_ONCE, event.request.role));
      },
      requestSent() {},
      receivingResponse() {},
      responseEnd() {},
      sendError() {},
    });

    await runUntil(awaiting('ta'), { consentGate: gate });

    expect(requested).toHaveLength(1);
    const request = requested[0];
    expect(request).toMatchObject({ kind: 'file-write', preview: { changeKind: 'modify', origin: 'host-attempt' } });
    expect(served).toEqual([{
      ref: request.kind === 'file-write' ? request.preview : undefined,
      change: { path: path.relative(workspaceRoot, target), before: 'old notes\n', after: 'new notes\n', origin: 'host-attempt' },
    }]);
    if (request.kind === 'file-write' && request.preview) {
      expect(gate.getChangePreview(request.preview.id)).toBeNull();
    }
  });

  it('streams token deltas into the transcript once, separating blocks with a blank line', async () => {
    writeScript([{ preface: 'Looking.', toolUses: [{ name: 'Read', input: { file_path: '/x' } }], deltas: ['Need ', 'input.'], reply: PROMPT_HUMAN }]);
    saveFlow();

    await runUntil(awaitingFor('owner-intake', AWAITING_HUMAN_REASON.PROMPT_HUMAN));

    expect(session('owner').transcriptHistory.at(-1)).toEqual({ role: 'assistant', content: `Looking.\n\n${PROMPT_HUMAN}` });
  });
});

describe('agent mode workflow parts', { timeout: 30_000 }, () => {
  // owner-intake fans out to ta and curator; both hand off to owner-closure.
  const partsWorkflow = `workflow:
  name: host-flow
  nodes:
    - id: owner-intake
      role: owner
    - id: ta
      role: ta
    - id: curator
      role: curator
    - id: owner-closure
      role: owner
  edges:
    - from: owner-intake
      to: ta
    - from: owner-intake
      to: curator
    - from: ta
      to: owner-closure
    - from: curator
      to: owner-closure
`;
  const partFor = (owner: string, nodeId: string) => `part:
  nodes:
    - id: ${nodeId}
      role: ${nodeId}
  edges:
    - from: ${owner}
      to: ${nodeId}
    - from: ${nodeId}
      to: owner-closure
`;
  const partPath = (nodeId: string) => path.join(recordDir, 'workflow-parts', `${nodeId}.yaml`);
  const sha = (text: string) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
  const workflowRepairs = (sink: RecordingOperatorSink) =>
    sink.events.filter((event) => event.kind === 'repair.requested' && event.code === 'workflow_validation');

  beforeEach(() => {
    fs.writeFileSync(path.join(recordDir, 'workflow.yaml'), partsWorkflow);
  });

  /** One host turn for node `ta`, driven directly so the test controls which nodes are running. */
  async function runTaTurn(runningNodes: string[]): Promise<RecordingOperatorSink> {
    saveFlow({ runningNodes, visitedNodeIds: ['owner-intake'], completedHandoffs: ['owner-intake=>ta', 'owner-intake=>curator'] });
    const sink = new RecordingOperatorSink();
    const session: RoleSession = { roleName: 'ta', logicalSessionId: `${flowId}__ta`, transcriptHistory: [], isActive: true };
    const history: RuntimeMessageParam[] = [{ role: 'user', content: 'Start.' }];
    await createHostTurnExecutor({
      context: {
        agentId: 'claude-code', session, saveSession: () => {}, flowRef: ref, workspaceRoot, projectRoot,
        recordFolderPath: recordDir, model: null, effort: null,
      },
      roleInstanceId: 'ta', systemPrompt: 'ta bundle', history, signal: undefined, operatorRenderer: sink,
      consentGate: undefined, nodeId: 'ta', outputStream: undefined, onConversationMessages: undefined, onAssistantTextDelta: undefined,
    })();
    return sink;
  }

  it('asks for a repair when the node leaves its own part invalid, then accepts the fix', async () => {
    const invalid = partFor('ta', 'impl').replace('      to: owner-closure', '      to: owner-intake');
    writeScript([
      { reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('ta'), content: invalid }] },
      { match: 'invalid', reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('ta'), content: partFor('ta', 'impl') }] },
    ]);

    const sink = await runTaTurn(['ta']);

    const [, repair] = invocations();
    expect(invocations()).toHaveLength(2);
    expect(repair.stdin).toContain(`Your changes left ${partPath('ta')} invalid:`);
    expect(repair.stdin).toContain('workflow-parts/ta.yaml: edge impl -> owner-intake must end at a node in this part or at an exit of "ta": owner-closure.');
    expect(workflowRepairs(sink)).toHaveLength(1);
    expect(workflowRepairs(sink)[0]).toMatchObject({ summary: 'Workflow file left invalid after the turn', nodeId: 'ta' });
  });

  it('asks a non-Owner node that edits workflow.yaml to restore it', async () => {
    const workflowPath = path.join(recordDir, 'workflow.yaml');
    writeScript([
      { reply: PROMPT_HUMAN, writeFiles: [{ path: workflowPath, content: partsWorkflow.replace('name: host-flow', 'name: renamed') }] },
      { match: 'may not change', reply: PROMPT_HUMAN, writeFiles: [{ path: workflowPath, content: partsWorkflow }] },
    ]);

    const sink = await runTaTurn(['ta']);

    const [, repair] = invocations();
    expect(repair.stdin).toBe(
      `You changed ${workflowPath}, which node "ta" may not change:\n` +
      'workflow.yaml: only Owner nodes change workflow.yaml. Node "ta" adds the part of the flow below itself in workflow-parts/ta.yaml.\n' +
      'Restore the file to how it was before your change, then emit your handoff.'
    );
    expect(workflowRepairs(sink)).toEqual([expect.objectContaining({ summary: 'Workflow file changed by a node that may not change it' })]);
  });

  it('asks for removal of a stray entry created in workflow-parts/', async () => {
    const stray = path.join(recordDir, 'workflow-parts', 'notes.md');
    writeScript([
      { reply: PROMPT_HUMAN, writeFiles: [{ path: stray, content: 'notes' }] },
      { reply: PROMPT_HUMAN },
    ]);

    const sink = await runTaTurn(['ta']);

    const [, repair] = invocations();
    expect(repair.stdin).toBe(`You created ${stray}. workflow-parts/ holds only <node-id>.yaml files; remove it before emitting your handoff.`);
    expect(workflowRepairs(sink)).toHaveLength(1);
  });

  it('emits exactly one repair.requested per attempt, with every repair in one message', async () => {
    const workflowPath = path.join(recordDir, 'workflow.yaml');
    writeScript([
      {
        reply: PROMPT_HUMAN,
        writeFiles: [
          { path: partPath('ta'), content: 'part: [' },
          { path: workflowPath, content: partsWorkflow.replace('name: host-flow', 'name: renamed') },
          { path: path.join(recordDir, 'workflow-parts', 'sub', 'x.yaml'), content: 'x' },
        ],
      },
      { reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('ta'), content: partFor('ta', 'impl') }, { path: workflowPath, content: partsWorkflow }] },
    ]);

    const sink = await runTaTurn(['ta']);

    expect(workflowRepairs(sink)).toEqual([expect.objectContaining({ summary: 'Workflow file left invalid after the turn' })]);
    const [, repair] = invocations();
    expect(repair.stdin).toContain(`Your changes left ${partPath('ta')} invalid:`);
    expect(repair.stdin).toContain(`You changed ${workflowPath}, which node "ta" may not change:`);
    expect(repair.stdin).toContain(`You created ${path.join(recordDir, 'workflow-parts', 'sub')}.`);
    expect(invocations()).toHaveLength(2);
  });

  describe("attribution of another node's part", () => {
    const curatorPart = partFor('curator', 'curator-sub');
    // The curator's part as it was when ta's turn started; restoring means writing it back.
    const curatorOriginal = partFor('curator', 'curator-original');
    const authorshipRepair = () =>
      `You changed ${partPath('curator')}, which node "ta" may not change:\n` +
      'workflow-parts/curator.yaml: node "ta" may write only workflow-parts/ta.yaml.\n' +
      'Restore the file to how it was before your change, then emit your handoff.';

    beforeEach(() => {
      fs.mkdirSync(path.dirname(partPath('curator')), { recursive: true });
      fs.writeFileSync(partPath('curator'), curatorOriginal);
      writeScript([
        { reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('curator'), content: curatorPart }] },
        { reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('curator'), content: curatorOriginal }] },
      ]);
    });

    it('does not ask for a repair while that node is running', async () => {
      const sink = await runTaTurn(['ta', 'curator']);
      expect(invocations()).toHaveLength(1);
      expect(workflowRepairs(sink)).toEqual([]);
    });

    it("does not ask for a repair when that node's change was accepted before this turn's check", async () => {
      noteAcceptedWorkflowFile(partPath('curator'), sha(curatorPart));
      const sink = await runTaTurn(['ta']);
      expect(invocations()).toHaveLength(1);
      expect(workflowRepairs(sink)).toEqual([]);
    });

    it('asks for a repair for the same change, unaccepted, with that node not running', async () => {
      const sink = await runTaTurn(['ta']);
      expect(invocations()).toHaveLength(2);
      expect(invocations()[1].stdin).toBe(authorshipRepair());
      expect(fs.readFileSync(partPath('curator'), 'utf8')).toBe(curatorOriginal);
      expect(workflowRepairs(sink)).toEqual([expect.objectContaining({ summary: 'Workflow file changed by a node that may not change it' })]);
    });

    it('asks again while the role leaves the change in place, and stops once it restores the file', async () => {
      writeScript([
        { reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('curator'), content: curatorPart }] },
        { reply: PROMPT_HUMAN },
        { reply: PROMPT_HUMAN, writeFiles: [{ path: partPath('curator'), content: curatorOriginal }] },
      ]);

      const sink = await runTaTurn(['ta']);

      // The second attempt changed nothing, but the change from the first is still in place.
      expect(invocations()).toHaveLength(3);
      expect(invocations()[1].stdin).toBe(authorshipRepair());
      expect(invocations()[2].stdin).toBe(authorshipRepair());
      expect(fs.readFileSync(partPath('curator'), 'utf8')).toBe(curatorOriginal);
      expect(workflowRepairs(sink)).toHaveLength(2);
    });

    it('credits a workflow.yaml change to a running Owner node', async () => {
      const workflowPath = path.join(recordDir, 'workflow.yaml');
      writeScript([
        { reply: PROMPT_HUMAN, writeFiles: [{ path: workflowPath, content: partsWorkflow.replace('name: host-flow', 'name: renamed') }] },
        { reply: PROMPT_HUMAN },
      ]);
      const sink = await runTaTurn(['ta', 'owner-closure']);
      expect(invocations()).toHaveLength(1);
      expect(workflowRepairs(sink)).toEqual([]);
    });
  });
});
