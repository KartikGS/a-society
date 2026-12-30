import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import type { WorkflowDefinition, WorkflowNode } from '../../shared/workflow-graph.js';
import { parseRoleIdentity } from '../../shared/role-id.js';
import { OWNER_BASE_ROLE_ID } from '../../shared/protocol-constants.js';
import {
  WORKFLOW_PARTS_DIRNAME,
  type WorkflowStateValidationInput,
  validateGraph,
  validateWorkflowEdgeFields,
  validateWorkflowNodeFields,
} from './workflow-graph-validator.js';

// This module must not import from runtime/src/context/: context/workflow-file.ts imports it.

export const RECORD_WORKFLOW_FILENAME = 'workflow.yaml';
export { WORKFLOW_PARTS_DIRNAME };

const PART_FILE_EXTENSION = '.yaml';

export interface RecordWorkflowSources {
  /** workflow.yaml text; null when the file is absent. */
  frame: string | null;
  /** Part file text by owner node id (file name without ".yaml"). */
  parts: ReadonlyMap<string, string>;
  /** workflow-parts/ entries that are not <node-id>.yaml files (subfolders, other names); names relative to the folder. Dotfiles are ignored, not stray. */
  strayEntries: readonly string[];
}

export type RecordWorkflowFile = { kind: 'frame' } | { kind: 'part'; nodeId: string };

export interface WorkflowWriter { nodeId: string; roleInstanceId: string; }

export interface ComposedWorkflow {
  /** The frame document with workflow.nodes and workflow.edges replaced by the combined graph. */
  document: { workflow: Record<string, unknown> };
  /** Part node id -> owner node id, for every applied part node. */
  partNodeOwners: ReadonlyMap<string, string>;
}

export type WorkflowComposition =
  | ({ kind: 'composed' } & ComposedWorkflow)
  | ({ kind: 'partial'; errors: string[] } & ComposedWorkflow)
  | { kind: 'unreadable'; errors: string[] };

export class WorkflowCompositionError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(`Workflow parts do not combine: ${errors.join('; ')}`);
    this.name = 'WorkflowCompositionError';
    this.errors = errors;
  }
}

/** The label every message about a record workflow file starts with: `workflow.yaml` or `workflow-parts/<id>.yaml`. */
export function recordWorkflowFileLabel(file: RecordWorkflowFile): string {
  return file.kind === 'frame'
    ? RECORD_WORKFLOW_FILENAME
    : `${WORKFLOW_PARTS_DIRNAME}/${file.nodeId}${PART_FILE_EXTENSION}`;
}

/** True when the role instance id's base role is `owner`. An unparseable role id is not an Owner. */
export function isOwnerRole(roleInstanceId: unknown): boolean {
  if (typeof roleInstanceId !== 'string') return false;
  try {
    return parseRoleIdentity(roleInstanceId).baseRoleId === OWNER_BASE_ROLE_ID;
  } catch {
    return false;
  }
}

function partNodeIdFromFileName(name: string): string | null {
  if (name.startsWith('.') || !name.endsWith(PART_FILE_EXTENSION)) return null;
  const nodeId = name.slice(0, -PART_FILE_EXTENSION.length);
  return nodeId.length > 0 ? nodeId : null;
}

/** Reads workflow.yaml and workflow-parts/ under the record folder. Missing folder: no parts. */
export function readRecordWorkflowSources(recordFolderPath: string): RecordWorkflowSources {
  const framePath = path.join(recordFolderPath, RECORD_WORKFLOW_FILENAME);
  const frame = fs.existsSync(framePath) ? fs.readFileSync(framePath, 'utf8') : null;

  const partsDir = path.join(recordFolderPath, WORKFLOW_PARTS_DIRNAME);
  const parts = new Map<string, string>();
  const strayEntries: string[] = [];

  let names: string[] = [];
  try {
    names = fs.readdirSync(partsDir);
  } catch {
    names = [];
  }

  for (const name of names.sort()) {
    if (name.startsWith('.')) continue;
    const entryPath = path.join(partsDir, name);
    const nodeId = partNodeIdFromFileName(name);
    let isFile = false;
    try {
      isFile = fs.statSync(entryPath).isFile();
    } catch {
      isFile = false;
    }
    if (nodeId !== null && isFile) {
      parts.set(nodeId, fs.readFileSync(entryPath, 'utf8'));
    } else {
      strayEntries.push(name);
    }
  }

  return { frame, parts, strayEntries };
}

/** Absolute path -> record workflow file, a stray entry inside workflow-parts/, or null when unrelated. */
export function classifyRecordWorkflowPath(
  recordFolderPath: string,
  absolutePath: string
): RecordWorkflowFile | { kind: 'stray'; name: string } | null {
  const recordDir = path.resolve(recordFolderPath);
  const target = path.resolve(absolutePath);

  if (target === path.join(recordDir, RECORD_WORKFLOW_FILENAME)) {
    return { kind: 'frame' };
  }

  const partsDir = path.join(recordDir, WORKFLOW_PARTS_DIRNAME);
  const relative = path.relative(partsDir, target);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }

  const segments = relative.split(path.sep);
  if (segments[0].startsWith('.')) return null;

  if (segments.length === 1) {
    const nodeId = partNodeIdFromFileName(segments[0]);
    if (nodeId !== null) return { kind: 'part', nodeId };
  }
  return { kind: 'stray', name: segments.join('/') };
}

/** §2.5 authorship table; [] when allowed. */
export function checkWorkflowAuthorship(file: RecordWorkflowFile, writer: WorkflowWriter): string[] {
  const writerIsOwner = isOwnerRole(writer.roleInstanceId);
  const label = recordWorkflowFileLabel(file);

  if (file.kind === 'frame') {
    if (writerIsOwner) return [];
    return [
      `${label}: only Owner nodes change workflow.yaml. Node "${writer.nodeId}" adds the part of the flow below itself in ${recordWorkflowFileLabel({ kind: 'part', nodeId: writer.nodeId })}.`,
    ];
  }

  if (writerIsOwner) {
    return [`${label}: Owner nodes change workflow.yaml, not workflow parts.`];
  }
  if (writer.nodeId !== file.nodeId) {
    return [
      `${label}: node "${writer.nodeId}" may write only ${recordWorkflowFileLabel({ kind: 'part', nodeId: writer.nodeId })}.`,
    ];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Combining
// ---------------------------------------------------------------------------

interface ParsedPart {
  ownerId: string;
  label: string;
  nodes: Record<string, unknown>[];
  edges: { from: string; to: string }[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

/** R0: shape rules. Returns the parsed part, or the errors. */
function parsePart(ownerId: string, text: string): ParsedPart | { errors: string[] } {
  const label = recordWorkflowFileLabel({ kind: 'part', nodeId: ownerId });
  let doc: unknown;
  try {
    doc = yaml.load(text);
  } catch (err) {
    return { errors: [`${label}: YAML parse error: ${(err as Error).message}`] };
  }

  if (!isPlainObject(doc) || Object.keys(doc).length !== 1 || !('part' in doc)) {
    return { errors: [`${label}: the file must have exactly one top-level key, "part".`] };
  }
  const part = doc.part;
  if (!isPlainObject(part)) {
    return { errors: [`${label}: part must be an object with "nodes" and "edges".`] };
  }

  const errors: string[] = [];
  const invalidKeys = Object.keys(part).filter((key) => key !== 'nodes' && key !== 'edges');
  if (invalidKeys.length > 0) {
    errors.push(`${label}: part contains invalid keys: ${invalidKeys.join(', ')}`);
  }
  for (const key of ['nodes', 'edges'] as const) {
    if (!Array.isArray(part[key])) {
      errors.push(`${label}: part.${key} must be an array`);
    }
  }
  if (Array.isArray(part.nodes)) {
    part.nodes.forEach((node, i) => {
      errors.push(...validateWorkflowNodeFields(node, `${label}: part.nodes[${i}]`));
    });
  }
  if (Array.isArray(part.edges)) {
    part.edges.forEach((edge, i) => {
      errors.push(...validateWorkflowEdgeFields(edge, `${label}: part.edges[${i}]`));
    });
  }
  if (errors.length > 0) return { errors };

  return {
    ownerId,
    label,
    nodes: part.nodes as Record<string, unknown>[],
    edges: (part.edges as Record<string, unknown>[]).map((edge) => ({
      from: edge.from as string,
      to: edge.to as string,
    })),
  };
}

function nodeIdOf(node: unknown): string | null {
  return isPlainObject(node) && typeof node.id === 'string' ? node.id : null;
}

function edgeEnds(edge: unknown): { from: string; to: string } | null {
  if (!isPlainObject(edge) || typeof edge.from !== 'string' || typeof edge.to !== 'string') return null;
  return { from: edge.from, to: edge.to };
}

/** The nodes `nodeId` hands off to in the current graph, in edge order. */
function exitsOf(edges: readonly unknown[], nodeId: string): string[] {
  const exits: string[] = [];
  for (const edge of edges) {
    const ends = edgeEnds(edge);
    if (ends && ends.from === nodeId && !exits.includes(ends.to)) exits.push(ends.to);
  }
  return exits;
}

/** R1–R5 against the current graph. */
function checkPartRules(part: ParsedPart, nodes: readonly unknown[], edges: readonly unknown[]): string[] {
  const { ownerId, label } = part;
  const errors: string[] = [];

  // R1
  const owner = nodes.find((node) => nodeIdOf(node) === ownerId) as Record<string, unknown> | undefined;
  if (owner && isOwnerRole(owner.role)) {
    errors.push(`${label}: "${ownerId}" is an Owner node; Owner nodes change workflow.yaml directly.`);
  }

  // R2
  const graphIds = new Set(nodes.map(nodeIdOf).filter((id): id is string => id !== null));
  const partIds = new Set<string>();
  const reportedDuplicates = new Set<string>();
  for (const node of part.nodes) {
    const id = node.id as string;
    if (partIds.has(id)) {
      if (!reportedDuplicates.has(id)) {
        errors.push(`${label}: node id "${id}" appears more than once.`);
        reportedDuplicates.add(id);
      }
      continue;
    }
    partIds.add(id);
    if (graphIds.has(id)) {
      errors.push(`${label}: node id "${id}" is already in the flow.`);
    }
  }

  // R3
  for (const node of part.nodes) {
    if (isOwnerRole(node.role)) {
      errors.push(`${label}: node "${node.id as string}" has role "${node.role as string}"; a part cannot contain Owner nodes.`);
    }
  }

  // R4
  const exits = exitsOf(edges, ownerId);
  const exitList = exits.length > 0 ? exits.join(', ') : '(none)';
  const seenEdges = new Set<string>();
  for (const edge of part.edges) {
    const key = `${edge.from}=>${edge.to}`;
    if (seenEdges.has(key)) {
      errors.push(`${label}: edge ${edge.from} -> ${edge.to} appears more than once.`);
      continue;
    }
    seenEdges.add(key);
    if (edge.from !== ownerId && !partIds.has(edge.from)) {
      errors.push(`${label}: edge ${edge.from} -> ${edge.to} must start at "${ownerId}" or at a node in this part.`);
    }
    if (!partIds.has(edge.to) && !exits.includes(edge.to)) {
      errors.push(`${label}: edge ${edge.from} -> ${edge.to} must end at a node in this part or at an exit of "${ownerId}": ${exitList}.`);
    }
  }

  // R5
  for (const id of partIds) {
    if (!part.edges.some((edge) => edge.to === id)) {
      errors.push(`${label}: node "${id}" has no inbound edge in this part.`);
    }
    if (!part.edges.some((edge) => edge.from === id)) {
      errors.push(`${label}: node "${id}" has no outbound edge in this part.`);
    }
  }

  return errors;
}

function composeParts(
  frameWorkflow: Record<string, unknown>,
  partTexts: ReadonlyMap<string, string>
): Exclude<WorkflowComposition, { kind: 'unreadable' }> {
  const nodes: unknown[] = Array.isArray(frameWorkflow.nodes) ? [...frameWorkflow.nodes] : [];
  let edges: unknown[] = Array.isArray(frameWorkflow.edges) ? [...frameWorkflow.edges] : [];
  const partNodeOwners = new Map<string, string>();
  const errors: string[] = [];

  const pending = new Map<string, ParsedPart>();
  for (const ownerId of [...partTexts.keys()].sort()) {
    const parsed = parsePart(ownerId, partTexts.get(ownerId)!);
    if ('errors' in parsed) {
      errors.push(...parsed.errors);
    } else {
      pending.set(ownerId, parsed);
    }
  }

  let applied = true;
  while (applied && pending.size > 0) {
    applied = false;
    for (const ownerId of [...pending.keys()].sort()) {
      const ownerIndex = nodes.findIndex((node) => nodeIdOf(node) === ownerId);
      if (ownerIndex < 0) continue;
      const part = pending.get(ownerId)!;
      pending.delete(ownerId);

      const ruleErrors = checkPartRules(part, nodes, edges);
      if (ruleErrors.length > 0) {
        errors.push(...ruleErrors);
        continue;
      }

      const exits = exitsOf(edges, ownerId);
      const targeted = new Set(part.edges.map((edge) => edge.to).filter((to) => exits.includes(to)));
      edges = edges.filter((edge) => {
        const ends = edgeEnds(edge);
        return !(ends && ends.from === ownerId && targeted.has(ends.to));
      });
      edges.push(...part.edges.map((edge) => ({ from: edge.from, to: edge.to })));
      nodes.splice(ownerIndex + 1, 0, ...part.nodes);
      for (const node of part.nodes) partNodeOwners.set(node.id as string, ownerId);
      applied = true;
    }
  }

  for (const ownerId of [...pending.keys()].sort()) {
    errors.push(`${recordWorkflowFileLabel({ kind: 'part', nodeId: ownerId })}: the flow has no node "${ownerId}".`);
  }

  const document = { workflow: { ...frameWorkflow, nodes, edges } };
  return errors.length > 0
    ? { kind: 'partial', errors, document, partNodeOwners }
    : { kind: 'composed', document, partNodeOwners };
}

/** §2.3 and §2.4 R0–R5. Pure; does not run validateGraph. */
export function composeRecordWorkflow(sources: RecordWorkflowSources): WorkflowComposition {
  if (sources.frame === null) {
    return { kind: 'unreadable', errors: [`${RECORD_WORKFLOW_FILENAME}: file does not exist`] };
  }

  let frameDoc: unknown;
  try {
    frameDoc = yaml.load(sources.frame);
  } catch (err) {
    return { kind: 'unreadable', errors: [`${RECORD_WORKFLOW_FILENAME}: YAML parse error: ${(err as Error).message}`] };
  }

  if (!isPlainObject(frameDoc) || !isPlainObject(frameDoc.workflow)) {
    return { kind: 'unreadable', errors: [`${RECORD_WORKFLOW_FILENAME}: must contain a workflow object`] };
  }

  if (sources.parts.size === 0) {
    return {
      kind: 'composed',
      document: frameDoc as { workflow: Record<string, unknown> },
      partNodeOwners: new Map(),
    };
  }

  return composeParts(frameDoc.workflow, sources.parts);
}

/** Combined record workflow (no canonical merge, no schema validation).
 *  No part files: the frame's workflow object exactly as today.
 *  'partial': throws WorkflowCompositionError.
 *  'unreadable': throws Error with today's resolveFlowWorkflow messages:
 *  "Workflow file not found in <recordFolderPath>" and
 *  "Workflow file at <path> must contain a workflow object"; a YAML error propagates as today. */
export function loadRecordWorkflow(recordFolderPath: string): WorkflowDefinition {
  const sources = readRecordWorkflowSources(recordFolderPath);
  if (sources.frame === null) {
    throw new Error(`Workflow file not found in ${recordFolderPath}`);
  }

  const frameDoc: unknown = yaml.load(sources.frame);
  if (!isPlainObject(frameDoc) || !frameDoc.workflow || typeof frameDoc.workflow !== 'object') {
    throw new Error(
      `Workflow file at ${path.join(recordFolderPath, RECORD_WORKFLOW_FILENAME)} must contain a workflow object`
    );
  }

  const frameWorkflow = frameDoc.workflow as Record<string, unknown>;
  if (sources.parts.size === 0) {
    return frameWorkflow as unknown as WorkflowDefinition;
  }

  const composition = composeParts(frameWorkflow, sources.parts);
  if (composition.kind === 'partial') {
    throw new WorkflowCompositionError(composition.errors);
  }
  return composition.document.workflow as unknown as WorkflowDefinition;
}

// ---------------------------------------------------------------------------
// Change validation
// ---------------------------------------------------------------------------

/** R6: a part node cannot turn off a canonical human-colab gate. */
function checkCanonicalHumanColab(
  composed: ComposedWorkflow,
  canonicalNodes: readonly WorkflowNode[]
): string[] {
  const gated = new Set(
    canonicalNodes
      .filter((node) => node && typeof node === 'object' && node['human-colab'] === true)
      .map((node) => node.id)
  );
  const errors: string[] = [];
  const nodes = Array.isArray(composed.document.workflow.nodes) ? composed.document.workflow.nodes : [];
  for (const node of nodes) {
    const id = nodeIdOf(node);
    if (id === null) continue;
    const ownerId = composed.partNodeOwners.get(id);
    if (ownerId === undefined || !gated.has(id)) continue;
    if ((node as Record<string, unknown>)['human-colab'] === false) {
      errors.push(
        `${recordWorkflowFileLabel({ kind: 'part', nodeId: ownerId })}: node "${id}" cannot turn off human-colab; its canonical definition requires human approval.`
      );
    }
  }
  return errors;
}

function withFileContent(
  sources: RecordWorkflowSources,
  file: RecordWorkflowFile,
  content: string | null
): RecordWorkflowSources {
  if (file.kind === 'frame') {
    return { ...sources, frame: content };
  }
  const parts = new Map(sources.parts);
  if (content === null) {
    parts.delete(file.nodeId);
  } else {
    parts.set(file.nodeId, content);
  }
  return { ...sources, parts };
}

function workflowErrors(
  sources: RecordWorkflowSources,
  flowState: WorkflowStateValidationInput | null,
  canonicalNodes: readonly WorkflowNode[]
): string[] {
  const composition = composeRecordWorkflow(sources);
  if (composition.kind === 'unreadable') return composition.errors;
  return [
    ...(composition.kind === 'partial' ? composition.errors : []),
    ...validateGraph(composition.document, undefined, flowState),
    ...checkCanonicalHumanColab(composition, canonicalNodes),
  ];
}

/** §2.5 change validation, including R6. */
export function validateRecordWorkflowChange(args: {
  sources: RecordWorkflowSources;
  file: RecordWorkflowFile;
  content: string | null;
  baselineContent: string | null;
  writer: WorkflowWriter | null;
  flowState: WorkflowStateValidationInput | null;
  canonicalNodes: readonly WorkflowNode[];
}): string[] {
  const { sources, file, content, baselineContent, writer, flowState, canonicalNodes } = args;

  if (writer) {
    const authorshipErrors = checkWorkflowAuthorship(file, writer);
    if (authorshipErrors.length > 0) return authorshipErrors;
  }

  const withErrors = workflowErrors(withFileContent(sources, file, content), flowState, canonicalNodes);
  if (withErrors.length === 0) return [];

  const baseErrors = new Set(workflowErrors(withFileContent(sources, file, baselineContent), flowState, canonicalNodes));
  const ownPrefix = `${recordWorkflowFileLabel(file)}:`;
  return withErrors.filter((error) => error.startsWith(ownPrefix) || !baseErrors.has(error));
}
