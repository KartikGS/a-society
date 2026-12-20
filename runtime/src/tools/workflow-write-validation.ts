import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import type { FlowRef, FlowRun } from '../common/types.js';
import type { WorkflowNode } from '../../shared/workflow-graph.js';
import { getWorkspaceRoot } from '../common/workspace.js';
import { validateGraph } from '../framework-services/workflow-graph-validator.js';
import {
  WORKFLOW_PARTS_DIRNAME,
  classifyRecordWorkflowPath,
  readRecordWorkflowSources,
  validateRecordWorkflowChange,
  type WorkflowWriter,
} from '../framework-services/workflow-parts.js';
import * as SessionStore from '../orchestration/store.js';
import { getFlowRecordDir } from '../orchestration/state-paths.js';
import { CANONICAL_WORKFLOW_FILENAME, canonicalWorkflowDefinitionPath } from '../context/workflow-file.js';

/** The record's workflow.yaml and the project's canonical definition. Workflow parts sit under the record folder. */
export function workflowFilePaths(flowRef: FlowRef): { recordWorkflowPath: string; canonicalWorkflowPath: string } {
  return {
    recordWorkflowPath: path.resolve(getFlowRecordDir(flowRef), CANONICAL_WORKFLOW_FILENAME),
    canonicalWorkflowPath: path.resolve(canonicalWorkflowDefinitionPath(path.resolve(getWorkspaceRoot()), flowRef.projectNamespace)),
  };
}

/** True for the canonical definition, the record's workflow.yaml, a workflow part, or any other entry inside workflow-parts/. */
export function isWorkflowFilePath(flowRef: FlowRef, resolvedPath: string): boolean {
  const target = path.resolve(resolvedPath);
  if (target === workflowFilePaths(flowRef).canonicalWorkflowPath) return true;
  return classifyRecordWorkflowPath(getFlowRecordDir(flowRef), target) !== null;
}

function readTextOrNull(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

/** The canonical workflow's nodes, or [] when that file is missing or unparseable. */
function loadCanonicalNodes(flowRef: FlowRef): WorkflowNode[] {
  const content = readTextOrNull(workflowFilePaths(flowRef).canonicalWorkflowPath);
  if (content === null) return [];
  try {
    const doc = yaml.load(content) as { workflow?: { nodes?: unknown } } | null;
    const nodes = doc && typeof doc === 'object' ? doc.workflow?.nodes : undefined;
    return Array.isArray(nodes) ? (nodes as WorkflowNode[]) : [];
  } catch {
    return [];
  }
}

/**
 * Validates proposed workflow content; `null` content means the file is deleted.
 * The canonical definition is checked on its own. A record workflow file (workflow.yaml
 * or a workflow part) is checked as part of the flow's combined workflow, against the
 * latest flow state, and for the writer's authority when the writer is known.
 * `baselineContent` defaults to the file as it is on disk now.
 */
export function validateWorkflowFileContent(
  content: string | null,
  resolvedPath: string,
  flowRef: FlowRef,
  options: { writer?: WorkflowWriter | null; baselineContent?: string | null } = {}
): string[] {
  const target = path.resolve(resolvedPath);

  if (target === workflowFilePaths(flowRef).canonicalWorkflowPath) {
    if (content === null) return ['workflow file was deleted'];
    let doc: unknown;
    try {
      doc = yaml.load(content);
    } catch (err) {
      return [`YAML parse error: ${(err as Error).message}`];
    }
    return validateGraph(doc, undefined, null);
  }

  const recordDir = getFlowRecordDir(flowRef);
  const file = classifyRecordWorkflowPath(recordDir, target);
  if (file === null) return [];
  if (file.kind === 'stray') {
    return [`${WORKFLOW_PARTS_DIRNAME}/${file.name}: ${WORKFLOW_PARTS_DIRNAME}/ holds only <node-id>.yaml files.`];
  }

  let flowState: FlowRun | null = null;
  try {
    flowState = SessionStore.loadFlowRun(flowRef);
  } catch (err) {
    return [`Cannot load latest flow state for workflow validation: ${(err as Error).message}`];
  }
  if (!flowState) {
    return ['Cannot load latest flow state for workflow validation: flow state was not found'];
  }

  const baselineContent = options.baselineContent !== undefined ? options.baselineContent : readTextOrNull(target);
  return validateRecordWorkflowChange({
    sources: readRecordWorkflowSources(recordDir),
    file,
    content,
    baselineContent,
    writer: options.writer ?? null,
    flowState,
    canonicalNodes: loadCanonicalNodes(flowRef),
  });
}

// Agent mode only: record workflow files whose latest change passed validation, by
// absolute path and content hash (null: the file was deleted). Another node's turn
// that sees the same content then knows the change was accepted, not unauthorized.
const acceptedWorkflowFiles = new Map<string, string | null>();

export function noteAcceptedWorkflowFile(absolutePath: string, contentHash: string | null): void {
  acceptedWorkflowFiles.set(path.resolve(absolutePath), contentHash);
}

export function isAcceptedWorkflowFile(absolutePath: string, contentHash: string | null): boolean {
  const key = path.resolve(absolutePath);
  return acceptedWorkflowFiles.has(key) && acceptedWorkflowFiles.get(key) === contentHash;
}

/** Tests only. */
export function resetAcceptedWorkflowFiles(): void {
  acceptedWorkflowFiles.clear();
}
