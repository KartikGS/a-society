import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import yaml from 'js-yaml';
import { afterEach, describe, expect, it } from 'vitest';
import {
  RECORD_WORKFLOW_FILENAME,
  WORKFLOW_PARTS_DIRNAME,
  WorkflowCompositionError,
  checkWorkflowAuthorship,
  classifyRecordWorkflowPath,
  composeRecordWorkflow,
  loadRecordWorkflow,
  readRecordWorkflowSources,
  validateRecordWorkflowChange,
  type RecordWorkflowSources,
  type WorkflowComposition,
} from '../../src/framework-services/workflow-parts.js';
import {
  validateGraph,
  type WorkflowStateValidationInput,
} from '../../src/framework-services/workflow-graph-validator.js';
import type { WorkflowNode } from '../../shared/workflow-graph.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** This flow's lead level (advisory §2.3 worked example). */
const FRAME = {
  workflow: {
    name: 'Work delegation',
    nodes: [
      { id: 'owner-intake', role: 'owner' },
      { id: 'ta-design', role: 'technical-architect' },
      { id: 'curator-work', role: 'curator' },
      { id: 'owner-framework-decision', role: 'owner' },
      { id: 'curator-finalize', role: 'curator' },
      { id: 'docs-work', role: 'technical-writer', 'await-all-inputs': true },
      { id: 'marketing-work', role: 'marketing-lead' },
      { id: 'owner-closure', role: 'owner' },
    ],
    edges: [
      { from: 'owner-intake', to: 'ta-design' },
      { from: 'owner-intake', to: 'curator-work' },
      { from: 'ta-design', to: 'docs-work' },
      { from: 'curator-work', to: 'owner-framework-decision' },
      { from: 'owner-framework-decision', to: 'curator-finalize' },
      { from: 'curator-finalize', to: 'docs-work' },
      { from: 'docs-work', to: 'marketing-work' },
      { from: 'marketing-work', to: 'owner-closure' },
    ],
  },
};

const TA_PART = {
  part: {
    nodes: [
      { id: 'framework-services-implementation', role: 'framework-services-developer' },
      { id: 'orchestration-implementation', role: 'orchestration-developer' },
      { id: 'ta-review', role: 'technical-architect' },
    ],
    edges: [
      { from: 'ta-design', to: 'framework-services-implementation' },
      { from: 'framework-services-implementation', to: 'orchestration-implementation' },
      { from: 'orchestration-implementation', to: 'ta-review' },
      { from: 'ta-review', to: 'docs-work' },
    ],
  },
};

/** L ("lead") has two exits, x and y. */
const TWO_EXIT_FRAME = {
  workflow: {
    name: 'Two exits',
    nodes: [
      { id: 'owner-intake', role: 'owner' },
      { id: 'lead', role: 'technical-architect' },
      { id: 'x', role: 'curator' },
      { id: 'y', role: 'technical-writer' },
      { id: 'owner-closure', role: 'owner' },
    ],
    edges: [
      { from: 'owner-intake', to: 'lead' },
      { from: 'lead', to: 'x' },
      { from: 'lead', to: 'y' },
      { from: 'x', to: 'owner-closure' },
      { from: 'y', to: 'owner-closure' },
    ],
  },
};

const dump = (value: unknown): string => yaml.dump(value);

function sources(frame: unknown, parts: Record<string, unknown> = {}, strayEntries: string[] = []): RecordWorkflowSources {
  return {
    frame: frame === null ? null : typeof frame === 'string' ? frame : dump(frame),
    parts: new Map(Object.entries(parts).map(([id, part]) => [id, typeof part === 'string' ? part : dump(part)])),
    strayEntries,
  };
}

function part(nodes: unknown[], edges: unknown[]): unknown {
  return { part: { nodes, edges } };
}

function flowState(overrides: Partial<WorkflowStateValidationInput> = {}): WorkflowStateValidationInput {
  return {
    runningNodes: [],
    awaitingHumanNodes: {},
    pendingHumanInputs: {},
    pendingHandoffApprovals: {},
    visitedNodeIds: [],
    completedHandoffs: [],
    receivingHandoff: {},
    awaitingHandoff: [],
    ...overrides,
  };
}

function edgesOf(result: WorkflowComposition): string[] {
  if (result.kind === 'unreadable') throw new Error(`unexpected unreadable: ${result.errors.join('; ')}`);
  return (result.document.workflow.edges as { from: string; to: string }[]).map((e) => `${e.from}->${e.to}`);
}

function nodeIdsOf(result: WorkflowComposition): string[] {
  if (result.kind === 'unreadable') throw new Error(`unexpected unreadable: ${result.errors.join('; ')}`);
  return (result.document.workflow.nodes as { id: string }[]).map((n) => n.id);
}

function errorsOf(result: WorkflowComposition): string[] {
  return result.kind === 'composed' ? [] : result.errors;
}

const tempDirs: string[] = [];
function tempRecord(frame: unknown, parts: Record<string, unknown> = {}): string {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'workflow-parts-'));
  tempDirs.push(dir);
  if (frame !== null) {
    fs.writeFileSync(path.join(dir, RECORD_WORKFLOW_FILENAME), typeof frame === 'string' ? frame : dump(frame));
  }
  if (Object.keys(parts).length > 0) {
    fs.mkdirSync(path.join(dir, WORKFLOW_PARTS_DIRNAME));
    for (const [id, content] of Object.entries(parts)) {
      fs.writeFileSync(path.join(dir, WORKFLOW_PARTS_DIRNAME, `${id}.yaml`), typeof content === 'string' ? content : dump(content));
    }
  }
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// Combining
// ---------------------------------------------------------------------------

describe('composeRecordWorkflow: combining', () => {
  it('applies the worked example: edges, node order, and part node owners', () => {
    const result = composeRecordWorkflow(sources(FRAME, { 'ta-design': TA_PART }));
    expect(result.kind).toBe('composed');
    expect(edgesOf(result)).toEqual([
      'owner-intake->ta-design',
      'owner-intake->curator-work',
      'curator-work->owner-framework-decision',
      'owner-framework-decision->curator-finalize',
      'curator-finalize->docs-work',
      'docs-work->marketing-work',
      'marketing-work->owner-closure',
      'ta-design->framework-services-implementation',
      'framework-services-implementation->orchestration-implementation',
      'orchestration-implementation->ta-review',
      'ta-review->docs-work',
    ]);
    expect(nodeIdsOf(result)).toEqual([
      'owner-intake',
      'ta-design',
      'framework-services-implementation',
      'orchestration-implementation',
      'ta-review',
      'curator-work',
      'owner-framework-decision',
      'curator-finalize',
      'docs-work',
      'marketing-work',
      'owner-closure',
    ]);
    if (result.kind === 'unreadable') throw new Error('unreachable');
    expect([...result.partNodeOwners.entries()]).toEqual([
      ['framework-services-implementation', 'ta-design'],
      ['orchestration-implementation', 'ta-design'],
      ['ta-review', 'ta-design'],
    ]);
    expect(validateGraph(result.document)).toEqual([]);
  });

  it('keeps the direct L -> exit edge when the part lists it', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      lead: part(
        [{ id: 'p', role: 'framework-services-developer' }],
        [{ from: 'lead', to: 'p' }, { from: 'p', to: 'x' }, { from: 'lead', to: 'x' }]
      ),
    }));
    expect(result.kind).toBe('composed');
    expect(edgesOf(result)).toContain('lead->x');
    expect(edgesOf(result)).toContain('p->x');
  });

  it('keeps the direct edge to an exit the part never reaches', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      lead: part(
        [{ id: 'p', role: 'framework-services-developer' }],
        [{ from: 'lead', to: 'p' }, { from: 'p', to: 'x' }]
      ),
    }));
    expect(result.kind).toBe('composed');
    expect(edgesOf(result)).not.toContain('lead->x');
    expect(edgesOf(result)).toContain('lead->y');
    expect(edgesOf(result)).toContain('p->x');
  });

  it('applies a nested part regardless of file-name order', () => {
    // "aa-inner" sorts before its owner's part "lead", so it applies on a later pass.
    const outer = part(
      [{ id: 'aa-inner', role: 'orchestration-developer' }],
      [{ from: 'lead', to: 'aa-inner' }, { from: 'aa-inner', to: 'x' }]
    );
    const inner = part(
      [{ id: 'deep', role: 'ui-developer' }],
      [{ from: 'aa-inner', to: 'deep' }, { from: 'deep', to: 'x' }]
    );
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, { lead: outer, 'aa-inner': inner }));
    expect(result.kind).toBe('composed');
    expect(edgesOf(result)).toContain('aa-inner->deep');
    expect(edgesOf(result)).toContain('deep->x');
    expect(edgesOf(result)).not.toContain('aa-inner->x');
    expect(nodeIdsOf(result)).toEqual(['owner-intake', 'lead', 'aa-inner', 'deep', 'x', 'y', 'owner-closure']);
    if (result.kind === 'unreadable') throw new Error('unreachable');
    expect(result.partNodeOwners.get('deep')).toBe('aa-inner');
    expect(result.partNodeOwners.get('aa-inner')).toBe('lead');
    expect(validateGraph(result.document)).toEqual([]);
  });

  it('applies two sibling parts', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      x: part([{ id: 'x-impl', role: 'orchestration-developer' }], [{ from: 'x', to: 'x-impl' }, { from: 'x-impl', to: 'owner-closure' }]),
      y: part([{ id: 'y-impl', role: 'ui-developer' }], [{ from: 'y', to: 'y-impl' }, { from: 'y-impl', to: 'owner-closure' }]),
    }));
    expect(result.kind).toBe('composed');
    expect(edgesOf(result)).toEqual([
      'owner-intake->lead',
      'lead->x',
      'lead->y',
      'x->x-impl',
      'x-impl->owner-closure',
      'y->y-impl',
      'y-impl->owner-closure',
    ]);
    if (result.kind === 'unreadable') throw new Error('unreachable');
    expect(validateGraph(result.document)).toEqual([]);
  });

  it('passes the frame document through unchanged when there are no part files', () => {
    const malformed = {
      workflow: {
        name: '',
        nodes: [{ id: 'owner-intake', role: 'owner', bogus: 1 }, { id: 'n', role: 'Bad Role' }],
        edges: [{ from: 'owner-intake', to: 'missing' }],
      },
    };
    const text = dump(malformed);
    const result = composeRecordWorkflow(sources(text));
    expect(result.kind).toBe('composed');
    if (result.kind === 'unreadable') throw new Error('unreachable');
    expect(result.document).toEqual(yaml.load(text));
    expect(validateGraph(result.document)).toEqual(validateGraph(yaml.load(text)));
  });

  it('an empty part changes nothing', () => {
    const result = composeRecordWorkflow(sources(FRAME, { 'ta-design': part([], []) }));
    expect(result.kind).toBe('composed');
    expect(result.kind !== 'unreadable' && result.document.workflow.nodes).toEqual(FRAME.workflow.nodes);
    expect(result.kind !== 'unreadable' && result.document.workflow.edges).toEqual(FRAME.workflow.edges);
  });

  it('reports a missing, unparseable, or non-workflow frame as unreadable', () => {
    expect(composeRecordWorkflow(sources(null))).toEqual({ kind: 'unreadable', errors: ['workflow.yaml: file does not exist'] });
    const parse = composeRecordWorkflow(sources('workflow: [unclosed'));
    expect(parse.kind).toBe('unreadable');
    expect(errorsOf(parse)[0]).toMatch(/^workflow\.yaml: YAML parse error: /);
    expect(composeRecordWorkflow(sources({ other: 1 }))).toEqual({
      kind: 'unreadable',
      errors: ['workflow.yaml: must contain a workflow object'],
    });
  });
});

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

describe('composeRecordWorkflow: part rules', () => {
  const L = 'workflow-parts/lead.yaml:';
  const compose = (p: unknown) => composeRecordWorkflow(sources(TWO_EXIT_FRAME, { lead: p }));

  it('R0: YAML must parse', () => {
    const result = compose('part: [unclosed');
    expect(result.kind).toBe('partial');
    expect(errorsOf(result)).toHaveLength(1);
    expect(errorsOf(result)[0]).toMatch(/^workflow-parts\/lead\.yaml: YAML parse error: /);
  });

  it('R0: exactly one top-level key, "part"', () => {
    expect(errorsOf(compose({ part: { nodes: [], edges: [] }, extra: 1 }))).toEqual([
      `${L} the file must have exactly one top-level key, "part".`,
    ]);
    expect(errorsOf(compose({ nodes: [], edges: [] }))).toEqual([
      `${L} the file must have exactly one top-level key, "part".`,
    ]);
  });

  it('R0: part accepts only nodes and edges, both arrays', () => {
    expect(errorsOf(compose({ part: 'x' }))).toEqual([`${L} part must be an object with "nodes" and "edges".`]);
    expect(errorsOf(compose({ part: { nodes: [], edges: [], name: 'x' } }))).toEqual([`${L} part contains invalid keys: name`]);
    expect(errorsOf(compose({ part: { nodes: {}, edges: [] } }))).toEqual([`${L} part.nodes must be an array`]);
    expect(errorsOf(compose({ part: { nodes: [] } }))).toEqual([`${L} part.edges must be an array`]);
  });

  it('R0: node and edge fields reuse the workflow field checks with the part prefix', () => {
    const result = compose(part(
      [{ id: 'p', role: 'Bad Role', 'human-colab': 'yes', notes: 'x' }],
      [{ from: 'lead', to: 'p', label: 'x' }, { from: '', to: 'x' }]
    ));
    expect(errorsOf(result)).toEqual([
      `${L} part.nodes[0] contains invalid keys: notes`,
      expect.stringMatching(/^workflow-parts\/lead\.yaml: part\.nodes\[0\]\.role Invalid role id "Bad Role"/),
      `${L} part.nodes[0].human-colab must be a boolean if present`,
      `${L} part.edges[0] contains invalid keys: label`,
      `${L} part.edges[1].from must be a non-empty string`,
    ]);
    // A part with shape errors is skipped.
    expect(nodeIdsOf(result)).not.toContain('p');
  });

  it('R1: a part for an Owner node', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      'owner-intake': part([{ id: 'p', role: 'curator' }], [{ from: 'owner-intake', to: 'p' }, { from: 'p', to: 'lead' }]),
    }));
    expect(errorsOf(result)).toEqual([
      'workflow-parts/owner-intake.yaml: "owner-intake" is an Owner node; Owner nodes change workflow.yaml directly.',
    ]);
  });

  it('R2: duplicate ids within the part, and ids already in the flow', () => {
    expect(errorsOf(compose(part(
      [{ id: 'p', role: 'curator' }, { id: 'p', role: 'curator' }],
      [{ from: 'lead', to: 'p' }, { from: 'p', to: 'x' }]
    )))).toEqual([`${L} node id "p" appears more than once.`]);
  });

  it('R2: an id collision with the frame', () => {
    expect(errorsOf(compose(part(
      [{ id: 'y', role: 'curator' }],
      [{ from: 'lead', to: 'y' }, { from: 'y', to: 'x' }]
    )))).toEqual([`${L} node id "y" is already in the flow.`]);
  });

  it('R2: an id collision with another part', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      x: part([{ id: 'shared', role: 'curator' }], [{ from: 'x', to: 'shared' }, { from: 'shared', to: 'owner-closure' }]),
      y: part([{ id: 'shared', role: 'curator' }], [{ from: 'y', to: 'shared' }, { from: 'shared', to: 'owner-closure' }]),
    }));
    expect(result.kind).toBe('partial');
    expect(errorsOf(result)).toEqual(['workflow-parts/y.yaml: node id "shared" is already in the flow.']);
    expect(edgesOf(result)).toContain('x->shared');
  });

  it('R3: a part cannot contain Owner nodes', () => {
    expect(errorsOf(compose(part(
      [{ id: 'p', role: 'owner_2' }],
      [{ from: 'lead', to: 'p' }, { from: 'p', to: 'x' }]
    )))).toEqual([`${L} node "p" has role "owner_2"; a part cannot contain Owner nodes.`]);
  });

  it('R4: edge start, edge end, and duplicate edges', () => {
    expect(errorsOf(compose(part(
      [{ id: 'p', role: 'curator' }],
      [{ from: 'lead', to: 'p' }, { from: 'x', to: 'p' }, { from: 'p', to: 'owner-closure' }, { from: 'lead', to: 'p' }]
    )))).toEqual([
      `${L} edge x -> p must start at "lead" or at a node in this part.`,
      `${L} edge p -> owner-closure must end at a node in this part or at an exit of "lead": x, y.`,
      `${L} edge lead -> p appears more than once.`,
    ]);
  });

  it('R5: every part node needs an inbound and an outbound part edge', () => {
    expect(errorsOf(compose(part(
      [{ id: 'p', role: 'curator' }, { id: 'q', role: 'curator' }],
      [{ from: 'lead', to: 'p' }, { from: 'q', to: 'x' }]
    )))).toEqual([
      `${L} node "p" has no outbound edge in this part.`,
      `${L} node "q" has no inbound edge in this part.`,
    ]);
  });

  it('a part for an unknown node', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      ghost: part([{ id: 'p', role: 'curator' }], [{ from: 'ghost', to: 'p' }, { from: 'p', to: 'x' }]),
    }));
    expect(result.kind).toBe('partial');
    expect(errorsOf(result)).toEqual(['workflow-parts/ghost.yaml: the flow has no node "ghost".']);
    expect(nodeIdsOf(result)).toEqual(TWO_EXIT_FRAME.workflow.nodes.map((n) => n.id));
  });

  it('partial carries the frame plus the parts that applied', () => {
    const result = composeRecordWorkflow(sources(TWO_EXIT_FRAME, {
      x: part([{ id: 'x-impl', role: 'curator' }], [{ from: 'x', to: 'x-impl' }, { from: 'x-impl', to: 'owner-closure' }]),
      y: part([{ id: 'y-impl', role: 'owner' }], [{ from: 'y', to: 'y-impl' }, { from: 'y-impl', to: 'owner-closure' }]),
    }));
    expect(result.kind).toBe('partial');
    expect(nodeIdsOf(result)).toContain('x-impl');
    expect(nodeIdsOf(result)).not.toContain('y-impl');
    expect(edgesOf(result)).toContain('y->owner-closure');
  });
});

describe('readRecordWorkflowSources and classifyRecordWorkflowPath', () => {
  it('reads the frame and parts, reports stray entries, and ignores dotfiles', () => {
    const dir = tempRecord(TWO_EXIT_FRAME, { lead: part([], []) });
    const partsDir = path.join(dir, WORKFLOW_PARTS_DIRNAME);
    fs.writeFileSync(path.join(partsDir, 'notes.md'), 'hello');
    fs.writeFileSync(path.join(partsDir, '.DS_Store'), '');
    fs.mkdirSync(path.join(partsDir, 'sub'));

    const result = readRecordWorkflowSources(dir);
    expect(result.frame).toBe(dump(TWO_EXIT_FRAME));
    expect([...result.parts.keys()]).toEqual(['lead']);
    expect(result.strayEntries).toEqual(['notes.md', 'sub']);
  });

  it('treats a missing frame and a missing parts folder as absent', () => {
    const dir = tempRecord(null);
    expect(readRecordWorkflowSources(dir)).toEqual({ frame: null, parts: new Map(), strayEntries: [] });
  });

  it('classifies frame, part, stray, dotfile, and unrelated paths', () => {
    const dir = '/tmp/record';
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow.yaml')).toEqual({ kind: 'frame' });
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow-parts/ta-design.yaml')).toEqual({ kind: 'part', nodeId: 'ta-design' });
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow-parts/notes.md')).toEqual({ kind: 'stray', name: 'notes.md' });
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow-parts/sub/a.yaml')).toEqual({ kind: 'stray', name: 'sub/a.yaml' });
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow-parts/.yaml')).toBeNull();
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow-parts/.DS_Store')).toBeNull();
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/workflow-parts')).toBeNull();
    expect(classifyRecordWorkflowPath(dir, '/tmp/record/ta-advisory.md')).toBeNull();
    expect(classifyRecordWorkflowPath(dir, '/tmp/other/workflow.yaml')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Authorship and change validation
// ---------------------------------------------------------------------------

describe('checkWorkflowAuthorship', () => {
  const owner = { nodeId: 'owner-intake', roleInstanceId: 'owner' };
  const ta = { nodeId: 'ta-design', roleInstanceId: 'technical-architect' };

  it('workflow.yaml: an Owner node may write it', () => {
    expect(checkWorkflowAuthorship({ kind: 'frame' }, owner)).toEqual([]);
    expect(checkWorkflowAuthorship({ kind: 'frame' }, { nodeId: 'owner-closure', roleInstanceId: 'owner_2' })).toEqual([]);
  });

  it('workflow.yaml: any other node may not', () => {
    expect(checkWorkflowAuthorship({ kind: 'frame' }, ta)).toEqual([
      'workflow.yaml: only Owner nodes change workflow.yaml. Node "ta-design" adds the part of the flow below itself in workflow-parts/ta-design.yaml.',
    ]);
  });

  it('a role id that does not parse counts as non-Owner', () => {
    expect(checkWorkflowAuthorship({ kind: 'frame' }, { nodeId: 'n', roleInstanceId: 'Owner!' })).toHaveLength(1);
  });

  it('a part: an Owner node may not write it', () => {
    expect(checkWorkflowAuthorship({ kind: 'part', nodeId: 'ta-design' }, owner)).toEqual([
      'workflow-parts/ta-design.yaml: Owner nodes change workflow.yaml, not workflow parts.',
    ]);
  });

  it('a part: another node may not write it', () => {
    expect(checkWorkflowAuthorship({ kind: 'part', nodeId: 'curator-work' }, ta)).toEqual([
      'workflow-parts/curator-work.yaml: node "ta-design" may write only workflow-parts/ta-design.yaml.',
    ]);
  });

  it('a part: its own non-Owner node may write it', () => {
    expect(checkWorkflowAuthorship({ kind: 'part', nodeId: 'ta-design' }, ta)).toEqual([]);
  });
});

describe('validateRecordWorkflowChange', () => {
  const ta = { nodeId: 'ta-design', roleInstanceId: 'technical-architect' };
  const taFile = { kind: 'part', nodeId: 'ta-design' } as const;

  function change(overrides: Partial<Parameters<typeof validateRecordWorkflowChange>[0]>): string[] {
    return validateRecordWorkflowChange({
      sources: sources(FRAME),
      file: taFile,
      content: dump(TA_PART),
      baselineContent: null,
      writer: ta,
      flowState: flowState(),
      canonicalNodes: [],
      ...overrides,
    });
  }

  it('accepts a valid part from its owner node', () => {
    expect(change({})).toEqual([]);
  });

  it('returns authorship errors first and stops', () => {
    expect(change({ file: { kind: 'frame' }, content: 'not: [valid' })).toEqual([
      'workflow.yaml: only Owner nodes change workflow.yaml. Node "ta-design" adds the part of the flow below itself in workflow-parts/ta-design.yaml.',
    ]);
  });

  it('skips authorship when the writer is unknown', () => {
    expect(change({ file: { kind: 'part', nodeId: 'curator-work' }, writer: null, content: dump(part([], [])) })).toEqual([]);
  });

  it('R6: a part cannot turn off a canonical human-colab gate', () => {
    const gatedPart = part(
      [{ id: 'gated', role: 'curator', 'human-colab': false }],
      [{ from: 'ta-design', to: 'gated' }, { from: 'gated', to: 'docs-work' }]
    );
    const canonicalNodes: WorkflowNode[] = [{ id: 'gated', role: 'curator', 'human-colab': true }];
    expect(change({ content: dump(gatedPart), canonicalNodes })).toEqual([
      'workflow-parts/ta-design.yaml: node "gated" cannot turn off human-colab; its canonical definition requires human approval.',
    ]);
    // Same change against a canonical node without the gate passes.
    expect(change({ content: dump(gatedPart), canonicalNodes: [{ id: 'gated', role: 'curator' }] })).toEqual([]);
  });

  it('rejects removing a part node the flow state references', () => {
    const errors = change({
      sources: sources(FRAME, { 'ta-design': TA_PART }),
      content: dump(part([], [])),
      baselineContent: dump(TA_PART),
      flowState: flowState({ visitedNodeIds: ['framework-services-implementation'] }),
    });
    expect(errors).toContain(
      'workflow state references node "framework-services-implementation" from visitedNodeIds, but workflow.nodes does not include it'
    );
  });

  it('rejects reshaping after the direct edge was used', () => {
    const errors = change({ flowState: flowState({ completedHandoffs: ['ta-design=>docs-work'] }) });
    expect(errors).toEqual([
      'workflow state completedHandoffs contains "ta-design=>docs-work", but workflow.edges does not include that edge',
    ]);
  });

  it('runs validateGraph on the combined workflow', () => {
    // Each rule passes on its own, but p -> p2 -> p is a cycle in the combined graph.
    const dangling = part(
      [{ id: 'p', role: 'curator' }, { id: 'p2', role: 'curator' }],
      [{ from: 'ta-design', to: 'p' }, { from: 'p', to: 'p2' }, { from: 'p2', to: 'p' }]
    );
    const errors = change({ content: dump(dangling) });
    expect(errors.some((e) => e.startsWith('Workflow graph must be acyclic'))).toBe(true);
  });

  describe('step-4 delta (discriminating fixtures)', () => {
    const brokenCuratorPart = part(
      [{ id: 'curator-helper', role: 'curator' }],
      [{ from: 'curator-work', to: 'curator-helper' }, { from: 'curator-helper', to: 'docs-work' }]
    );
    const brokenCuratorError =
      'workflow-parts/curator-work.yaml: edge curator-helper -> docs-work must end at a node in this part or at an exit of "curator-work": owner-framework-decision.';

    it('(a) another part already has an error and the writer\'s change is valid -> []', () => {
      expect(change({ sources: sources(FRAME, { 'curator-work': brokenCuratorPart }) })).toEqual([]);
    });

    it('(b) another part already has an error and the writer\'s change adds a different error -> only the writer\'s error', () => {
      const ownBroken = part([{ id: 'p', role: 'curator' }], [{ from: 'ta-design', to: 'p' }]);
      const errors = change({ sources: sources(FRAME, { 'curator-work': brokenCuratorPart }), content: dump(ownBroken) });
      expect(errors).toEqual(['workflow-parts/ta-design.yaml: node "p" has no outbound edge in this part.']);
      expect(errors).not.toContain(brokenCuratorError);
    });

    it('(c) the writer\'s own file already had an error at baseline and the change keeps it -> still reported', () => {
      const ownBroken = part([{ id: 'p', role: 'curator' }], [{ from: 'ta-design', to: 'p' }]);
      const ownBrokenRenamedWork = part(
        [{ id: 'p', role: 'curator', work: ['now with work'] }],
        [{ from: 'ta-design', to: 'p' }]
      );
      expect(change({
        sources: sources(FRAME, { 'ta-design': ownBroken }),
        content: dump(ownBrokenRenamedWork),
        baselineContent: dump(ownBroken),
      })).toEqual(['workflow-parts/ta-design.yaml: node "p" has no outbound edge in this part.']);
    });

    it('the other part\'s own check still reports its error', () => {
      expect(validateRecordWorkflowChange({
        sources: sources(FRAME, { 'curator-work': brokenCuratorPart }),
        file: { kind: 'part', nodeId: 'curator-work' },
        content: dump(brokenCuratorPart),
        baselineContent: null,
        writer: { nodeId: 'curator-work', roleInstanceId: 'curator' },
        flowState: flowState(),
        canonicalNodes: [],
      })).toEqual([brokenCuratorError]);
    });
  });

  it('frame changes from an Owner keep today\'s validateGraph messages when there are no parts', () => {
    const owner = { nodeId: 'owner-intake', roleInstanceId: 'owner' };
    const badFrame = { workflow: { name: 'x', nodes: [{ id: 'owner-intake', role: 'owner' }, { id: 'a', role: 'curator' }], edges: [{ from: 'owner-intake', to: 'a' }] } };
    expect(validateRecordWorkflowChange({
      sources: sources(FRAME),
      file: { kind: 'frame' },
      content: dump(badFrame),
      baselineContent: dump(FRAME),
      writer: owner,
      flowState: null,
      canonicalNodes: [],
    })).toEqual(validateGraph(badFrame));
  });

  it('deleting workflow.yaml is reported against the frame', () => {
    expect(validateRecordWorkflowChange({
      sources: sources(FRAME),
      file: { kind: 'frame' },
      content: null,
      baselineContent: dump(FRAME),
      writer: { nodeId: 'owner-intake', roleInstanceId: 'owner' },
      flowState: null,
      canonicalNodes: [],
    })).toEqual(['workflow.yaml: file does not exist']);
  });
});

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

describe('loadRecordWorkflow', () => {
  it('returns the combined graph when the parts compose', () => {
    const workflow = loadRecordWorkflow(tempRecord(FRAME, { 'ta-design': TA_PART }));
    expect(workflow.nodes.map((n) => n.id)).toContain('ta-review');
    expect(workflow.edges).toContainEqual({ from: 'ta-review', to: 'docs-work' });
    expect(workflow.edges).not.toContainEqual({ from: 'ta-design', to: 'docs-work' });
  });

  it('returns the frame workflow object as today when there are no parts', () => {
    expect(loadRecordWorkflow(tempRecord(FRAME))).toEqual(FRAME.workflow);
  });

  it('throws WorkflowCompositionError when a part fails', () => {
    const dir = tempRecord(FRAME, { ghost: part([], []) });
    let thrown: unknown;
    try {
      loadRecordWorkflow(dir);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(WorkflowCompositionError);
    expect((thrown as WorkflowCompositionError).errors).toEqual(['workflow-parts/ghost.yaml: the flow has no node "ghost".']);
  });

  it('keeps today\'s messages for a missing or malformed frame', () => {
    const missing = tempRecord(null);
    expect(() => loadRecordWorkflow(missing)).toThrow(`Workflow file not found in ${missing}`);
    const malformed = tempRecord({ other: 1 });
    expect(() => loadRecordWorkflow(malformed)).toThrow(
      `Workflow file at ${path.join(malformed, 'workflow.yaml')} must contain a workflow object`
    );
    expect(() => loadRecordWorkflow(tempRecord('workflow: [unclosed'))).toThrow(yaml.YAMLException);
  });
});
