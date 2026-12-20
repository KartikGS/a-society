/**
 * Integration test: workflow parts in API mode, through the production orchestrator path
 * with a scripted OpenAI-compatible provider.
 *
 *  1. A lead writes its own part with write_file and hands off into it. The handoff routes
 *     to the part node, the part node gets its canonical required_readings, and the
 *     downstream AND-join waits for the part's last node.
 *  2. A part broken out of band (not through a write tool) surfaces as a repair when the
 *     lead's handoff loads the workflow.
 *  3. A non-Owner node's write to workflow.yaml is refused through the gateway, which proves
 *     the gateway passes the writer on to the workflow check.
 */

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FlowOrchestrator } from '../../src/orchestration/orchestrator.js';
import * as SessionStore from '../../src/orchestration/store.js';
import { clearWorkspaceRoot, setWorkspaceRoot } from '../../src/common/workspace.js';
import { getFlowRecordDir } from '../../src/orchestration/state-paths.js';
import { CURRENT_FLOW_STATE_VERSION } from '../../src/common/types.js';
import { RecordingOperatorSink } from '../recording-operator-sink.js';
import { runStoredFlowUntil } from './orchestrator-test-utils.js';
import { listenOnLocalhost, seedTestModelSettings } from './settings-test-utils.js';

const projectNamespace = 'parts-project';
const flowId = 'parts-flow';
const ref = { projectNamespace, flowId };
const ROLES = ['owner', 'lead', 'impl', 'other'];
const IMPL_READING = 'Implementation reading for the impl role.';

const CANONICAL = `workflow:
  name: canonical
  nodes:
    - id: owner-intake
      role: owner
    - id: lead
      role: lead
    - id: impl
      role: impl
      required_readings:
        - $IMPL_READING
    - id: other
      role: other
    - id: owner-closure
      role: owner
      await-all-inputs: true
  edges:
    - from: owner-intake
      to: lead
    - from: lead
      to: owner-closure
`;

// The lead level: lead and other both join owner-closure. impl is not in it.
const FRAME = `workflow:
  name: parts-flow
  nodes:
    - id: owner-intake
      role: owner
    - id: lead
      role: lead
    - id: other
      role: other
    - id: owner-closure
      role: owner
  edges:
    - from: owner-intake
      to: lead
    - from: owner-intake
      to: other
    - from: lead
      to: owner-closure
    - from: other
      to: owner-closure
`;

const LEAD_PART = `part:
  nodes:
    - id: impl
      role: impl
  edges:
    - from: lead
      to: impl
    - from: impl
      to: owner-closure
`;

type Reply = { text: string } | { toolCall: { name: string; input: Record<string, unknown> } };

let workspaceRoot: string;
let recordDir: string;
let server: http.Server;
let replies: Array<(body: string) => Reply>;
let requestBodies: string[];

function sse(res: http.ServerResponse, reply: Reply): void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const chunk = 'text' in reply
    ? { choices: [{ delta: { content: reply.text }, finish_reason: 'stop' }] }
    : {
      choices: [{
        delta: {
          tool_calls: [{
            index: 0,
            id: `call_${requestBodies.length}`,
            type: 'function',
            function: { name: reply.toolCall.name, arguments: JSON.stringify(reply.toolCall.input) },
          }],
        },
        finish_reason: 'tool_calls',
      }],
    };
  res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  res.write('data: [DONE]\n\n');
  res.end();
}

function handoff(target: string, artifact: string): string {
  return `Done.\n\`\`\`handoff\ntarget_node_id: '${target}'\nartifact_path: '${artifact}'\n\`\`\``;
}

const PROMPT_HUMAN = 'Waiting.\n```handoff\ntype: prompt-human\n```';

function seedProject(): void {
  const projectRoot = path.join(workspaceRoot, projectNamespace);
  const aDocs = path.join(projectRoot, 'a-docs');
  const indexRows = ['| `$A_SOCIETY_AGENTS` | `a-docs/agents.md` |', '| `$IMPL_READING` | `a-docs/impl-reading.md` |'];
  for (const role of ROLES) {
    const roleDir = path.join(aDocs, 'roles', role);
    fs.mkdirSync(roleDir, { recursive: true });
    const variable = `$ROLE_${role.toUpperCase()}`;
    fs.writeFileSync(path.join(roleDir, 'required-readings.yaml'), `role: ${role}\nrequired_readings:\n  - $A_SOCIETY_AGENTS\n  - ${variable}\n`);
    fs.writeFileSync(path.join(roleDir, 'main.md'), `${role} role doc`);
    fs.writeFileSync(path.join(roleDir, 'ownership.yaml'), `role: ${role}\nsurfaces: []\n`);
    indexRows.push(`| \`${variable}\` | \`a-docs/roles/${role}/main.md\` |`);
  }
  fs.mkdirSync(path.join(aDocs, 'indexes'), { recursive: true });
  fs.writeFileSync(path.join(aDocs, 'indexes', 'main.md'), `${indexRows.join('\n')}\n`);
  fs.writeFileSync(path.join(aDocs, 'agents.md'), 'Hello agents');
  fs.writeFileSync(path.join(aDocs, 'impl-reading.md'), IMPL_READING);
  fs.mkdirSync(path.join(aDocs, 'workflow'), { recursive: true });
  fs.writeFileSync(path.join(aDocs, 'workflow', 'main.yaml'), CANONICAL);
}

function seedFlow(): void {
  recordDir = getFlowRecordDir(ref);
  fs.mkdirSync(recordDir, { recursive: true });
  fs.writeFileSync(path.join(recordDir, 'workflow.yaml'), FRAME);
  fs.writeFileSync(path.join(recordDir, 'brief.md'), 'Brief.');
  fs.writeFileSync(path.join(recordDir, 'impl-done.md'), 'Impl done.');
  SessionStore.init();
  // owner-intake routed to lead and other; other has already handed off to owner-closure.
  SessionStore.saveFlowRun({
    flowId,
    workspaceRoot,
    projectNamespace,
    recordFolderPath: recordDir,
    runningNodes: ['lead'],
    awaitingHumanNodes: {},
    pendingHumanInputs: {},
    pendingHandoffApprovals: {},
    completedHandoffs: ['owner-intake=>lead', 'owner-intake=>other', 'other=>owner-closure'],
    visitedNodeIds: ['owner-intake', 'other'],
    receivingHandoff: {},
    historyHandoff: {},
    awaitingHandoff: [],
    status: 'running',
    stateVersion: CURRENT_FLOW_STATE_VERSION,
  });
}

const rel = (...segments: string[]) => path.relative(workspaceRoot, path.join(recordDir, ...segments));

beforeEach(async () => {
  workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'workflow-parts-test-'));
  setWorkspaceRoot(workspaceRoot);
  requestBodies = [];
  replies = [];
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (data) => { body += data; });
    req.on('end', () => {
      requestBodies.push(body);
      const next = replies.shift();
      sse(res, next ? next(body) : { text: PROMPT_HUMAN });
    });
  });
  const port = await listenOnLocalhost(server);
  seedTestModelSettings(path.join(workspaceRoot, '.a-society'), { providerBaseUrl: `http://127.0.0.1:${port}/v1` });
  seedProject();
  seedFlow();
});

afterEach(() => {
  server.close();
  fs.rmSync(workspaceRoot, { recursive: true, force: true });
  clearWorkspaceRoot();
});

describe('workflow parts (API mode)', { timeout: 20_000 }, () => {
  it('routes a handoff into the part a lead wrote, with canonical readings and the AND-join', async () => {
    replies = [
      () => ({ toolCall: { name: 'write_file', input: { path: rel('workflow-parts', 'lead.yaml'), content: LEAD_PART } } }),
      () => ({ text: handoff('impl', rel('brief.md')) }),
      () => ({ text: handoff('owner-closure', rel('impl-done.md')) }),
      () => ({ text: PROMPT_HUMAN }),
    ];
    const sink = new RecordingOperatorSink();

    await runStoredFlowUntil(new FlowOrchestrator(sink), workspaceRoot, projectNamespace, flowId,
      () => Boolean(SessionStore.loadFlowRun(ref)?.awaitingHumanNodes['owner-closure']));

    expect(fs.readFileSync(path.join(recordDir, 'workflow-parts', 'lead.yaml'), 'utf8')).toBe(LEAD_PART);
    const flow = SessionStore.loadFlowRun(ref)!;
    expect(flow.completedHandoffs).toEqual(expect.arrayContaining(['lead=>impl', 'impl=>owner-closure']));
    expect(flow.completedHandoffs).not.toContain('lead=>owner-closure');

    // The part node's canonical required_readings reach its node entry.
    const implSession = SessionStore.loadRoleSession('impl', ref)!;
    expect(JSON.stringify(implSession.transcriptHistory)).toContain(IMPL_READING);

    // owner-closure (await-all-inputs) starts only after the part's last node handed off.
    const implHandoff = sink.events.findIndex((event) => event.kind === 'handoff.applied' && event.fromNodeId === 'impl');
    const closureActive = sink.events.findIndex((event) => event.kind === 'role.active' && event.nodeId === 'owner-closure');
    const implActive = sink.events.findIndex((event) => event.kind === 'role.active' && event.nodeId === 'impl');
    expect(implActive).toBeGreaterThanOrEqual(0);
    expect(implHandoff).toBeGreaterThan(implActive);
    expect(closureActive).toBeGreaterThan(implHandoff);
  });

  it('surfaces a part broken out of band as a repair at handoff', async () => {
    const brokenPart = LEAD_PART.replace('      role: impl', '      role: owner');
    replies = [
      () => {
        // Out of band: not through a write tool, so no write-time check ran.
        fs.mkdirSync(path.join(recordDir, 'workflow-parts'), { recursive: true });
        fs.writeFileSync(path.join(recordDir, 'workflow-parts', 'lead.yaml'), brokenPart);
        return { text: handoff('impl', rel('brief.md')) };
      },
      () => {
        fs.writeFileSync(path.join(recordDir, 'workflow-parts', 'lead.yaml'), LEAD_PART);
        return { text: handoff('impl', rel('brief.md')) };
      },
      () => ({ text: PROMPT_HUMAN }),
    ];
    const sink = new RecordingOperatorSink();

    await runStoredFlowUntil(new FlowOrchestrator(sink), workspaceRoot, projectNamespace, flowId,
      () => Boolean(SessionStore.loadFlowRun(ref)?.awaitingHumanNodes['impl']));

    const repair = sink.events.find((event) => event.kind === 'repair.requested' && event.nodeId === 'lead');
    expect(repair).toMatchObject({ code: 'workflow_parse' });
    const leadHistory = JSON.stringify(SessionStore.loadRoleSession('lead', ref)!.transcriptHistory);
    expect(leadHistory).toContain("The flow's workflow parts do not combine");
    expect(leadHistory).toContain('workflow-parts/lead.yaml: node \\"impl\\" has role \\"owner\\"; a part cannot contain Owner nodes.');
    expect(leadHistory).toContain('Fix the named part file, not workflow.yaml, and restate your handoff.');
    expect(SessionStore.loadFlowRun(ref)!.completedHandoffs).toContain('lead=>impl');
  });

  it('refuses a non-Owner node\'s write to workflow.yaml through the gateway', async () => {
    // Valid content: only the writer's authorship can refuse it, so the gateway must pass the writer on.
    const renamed = FRAME.replace('name: parts-flow', 'name: renamed');
    replies = [
      () => ({ toolCall: { name: 'write_file', input: { path: rel('workflow.yaml'), content: renamed } } }),
      () => ({ text: PROMPT_HUMAN }),
    ];
    const sink = new RecordingOperatorSink();

    await runStoredFlowUntil(new FlowOrchestrator(sink), workspaceRoot, projectNamespace, flowId,
      () => Boolean(SessionStore.loadFlowRun(ref)?.awaitingHumanNodes['lead']));

    expect(fs.readFileSync(path.join(recordDir, 'workflow.yaml'), 'utf8')).toBe(FRAME);
    // The model received the refusal as the write's tool result.
    expect(requestBodies[1]).toContain('cannot be written by this node');
    expect(requestBodies[1]).toContain('only Owner nodes change workflow.yaml');
  });
});
