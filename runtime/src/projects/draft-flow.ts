import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { CURRENT_FLOW_STATE_VERSION, type FlowRun } from '../common/types.js';
import { getWorkspaceRoot } from '../common/workspace.js';
import { buildFlowId, syncRecordMetadataFromWorkflow } from './record-metadata.js';
import { getFlowRecordDir } from '../orchestration/state-paths.js';
import { canonicalWorkflowDefinitionPath, parseWorkflowFile } from '../context/workflow-file.js';

export function resolveProjectRoot(projectNamespace: string): string {
  return path.join(getWorkspaceRoot(), projectNamespace);
}

/** Notes only a draft flow needs; the project's own intake instructions come first. */
const DRAFT_INTAKE_NOTES = [
  'The runtime created this record folder and record.yaml so the first conversation is kept; do not edit record.yaml.',
  'Before any handoff, set the flow\'s real name, summary, and lead-level path in workflow.yaml.',
  'If the work stays Owner-only or conversational, write a summary artifact in this record folder and close the forward pass from this node.',
];
/** Used when the project's workflow has no owner-intake node with work of its own. */
const FALLBACK_INTAKE_WORK = ['Ask the human what they want to work on, then route it per the project\'s workflow.'];

/**
 * The work of the project's own owner-intake node. The draft node's `work` replaces the
 * canonical node's, so the draft carries it forward instead of restating intake guidance.
 */
export function canonicalIntakeWork(projectNamespace: string): string[] {
  const canonicalPath = canonicalWorkflowDefinitionPath(getWorkspaceRoot(), projectNamespace);
  if (!fs.existsSync(canonicalPath)) return FALLBACK_INTAKE_WORK;
  try {
    const doc = parseWorkflowFile(canonicalPath) as { workflow?: { nodes?: Array<{ id?: unknown; work?: unknown }> } };
    const work = doc.workflow?.nodes?.find((node) => node?.id === 'owner-intake')?.work;
    if (Array.isArray(work) && work.length > 0 && work.every((item) => typeof item === 'string')) return work;
  } catch {
    // An unreadable canonical workflow surfaces through workflow validation; the draft still starts.
  }
  return FALLBACK_INTAKE_WORK;
}

export function buildDraftWorkflowDocument(roleName: string, intakeWork: string[] = FALLBACK_INTAKE_WORK): string {
  return yaml.dump({
    workflow: {
      name: 'Draft Owner Intake',
      summary: 'Runtime-created draft flow for the first Owner conversation.',
      nodes: [
        {
          id: 'owner-intake',
          role: roleName,
          work: [...intakeWork, ...DRAFT_INTAKE_NOTES]
        }
      ],
      edges: []
    }
  }, { noRefs: true, lineWidth: 120 });
}

export function initializeDraftFlow(
  projectNamespace: string,
  roleName: string
): FlowRun {
  const flowId = buildFlowId();
  const workspaceRoot = getWorkspaceRoot();
  const recordFolderPath = getFlowRecordDir({ projectNamespace, flowId });
  fs.mkdirSync(recordFolderPath, { recursive: true });

  fs.writeFileSync(
    path.join(recordFolderPath, 'workflow.yaml'),
    buildDraftWorkflowDocument(roleName, canonicalIntakeWork(projectNamespace)),
    'utf8'
  );
  syncRecordMetadataFromWorkflow(recordFolderPath);

  return {
    flowId,
    workspaceRoot,
    projectNamespace,
    recordFolderPath,
    runningNodes: ['owner-intake'],
    awaitingHumanNodes: {},
    pendingHumanInputs: {},
    pendingHandoffApprovals: {},
    visitedNodeIds: [],
    completedHandoffs: [],
    receivingHandoff: {},
    historyHandoff: {},
    awaitingHandoff: [],
    status: 'running',
    stateVersion: CURRENT_FLOW_STATE_VERSION,
    feedbackContext: {
      kind: 'standard',
    }
  };
}
