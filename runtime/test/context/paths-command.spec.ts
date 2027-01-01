import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { clearWorkspaceRoot, setWorkspaceRoot } from '../../src/common/workspace.js';
import { loadProjectIndex, PATHS_COMMAND_SCRIPT, referencedVariablePaths, renderVariablePaths } from '../../src/context/paths.js';

const INTERNAL_INDEX = [
  '# Index',
  '',
  '| Variable | Current Path | Description |',
  '|---|---|---|',
  '| `$DEMO_AGENTS` | `a-docs/agents.md` | Agent orientation |',
  '| `$DEMO_LOG` | `a-docs/log.md` | Project log |',
  '',
  'Trailing notes.',
  '',
].join('\n');
const GENERAL_INDEX = '| Variable | Current Path | Description |\n|---|---|---|\n| `$INSTRUCTION_DEMO` | `general/demo.md` | How to demo |\n';

const tempDirs = new Set<string>();

function makeProject(): string {
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'a-society-paths-command-'));
  tempDirs.add(workspaceRoot);
  const projectRoot = path.join(workspaceRoot, 'demo');
  fs.mkdirSync(path.join(projectRoot, 'a-docs', 'indexes'), { recursive: true });
  fs.writeFileSync(path.join(projectRoot, 'a-docs', 'indexes', 'main.md'), INTERNAL_INDEX);
  fs.writeFileSync(path.join(projectRoot, 'index.md'), GENERAL_INDEX);
  return projectRoot;
}

function run(projectRoot: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [PATHS_COMMAND_SCRIPT, '--project', projectRoot, ...args], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

afterEach(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
  tempDirs.clear();
  clearWorkspaceRoot();
});

describe('paths command', () => {
  it('gets a path with or without the leading $, from either index', () => {
    const projectRoot = makeProject();
    expect(run(projectRoot, 'get', 'DEMO_LOG')).toMatchObject({ status: 0, stdout: 'a-docs/log.md\n' });
    expect(run(projectRoot, 'get', '$DEMO_LOG').stdout).toBe('a-docs/log.md\n');
    expect(run(projectRoot, 'get', 'INSTRUCTION_DEMO').stdout).toBe('general/demo.md\n');
  });

  it('defaults the project to the current directory', () => {
    const projectRoot = makeProject();
    expect(execFileSync(process.execPath, [PATHS_COMMAND_SCRIPT, 'get', 'DEMO_AGENTS'], { cwd: projectRoot, encoding: 'utf8' })).toBe('a-docs/agents.md\n');
  });

  it('reports a missing variable with exit code 1', () => {
    expect(run(makeProject(), 'get', 'DEMO_NOPE')).toMatchObject({ status: 1, stderr: 'not found: $DEMO_NOPE\n' });
  });

  it('adds a new row after the last table row', () => {
    const projectRoot = makeProject();
    expect(run(projectRoot, 'add', 'DEMO_PLAN', 'a-docs/plan.md', '--description', 'Plan | draft')).toMatchObject({ status: 0, stdout: 'added: $DEMO_PLAN a-docs/plan.md\n' });
    const lines = fs.readFileSync(path.join(projectRoot, 'a-docs', 'indexes', 'main.md'), 'utf8').split('\n');
    expect(lines[6]).toBe('| `$DEMO_PLAN` | `a-docs/plan.md` | Plan \\| draft |');
    expect(lines.at(-2)).toBe('Trailing notes.');
    expect(run(projectRoot, 'get', 'DEMO_PLAN').stdout).toBe('a-docs/plan.md\n');
  });

  it('adds to the general index with --general', () => {
    const projectRoot = makeProject();
    run(projectRoot, 'add', 'INSTRUCTION_MORE', 'general/more.md', '--general');
    expect(fs.readFileSync(path.join(projectRoot, 'index.md'), 'utf8')).toContain('| `$INSTRUCTION_MORE` | `general/more.md` |  |');
  });

  it('returns the existing path instead of overwriting, and replaces only with --replace', () => {
    const projectRoot = makeProject();
    expect(run(projectRoot, 'add', 'DEMO_LOG', 'a-docs/log.md')).toMatchObject({ status: 0, stdout: 'already exists: $DEMO_LOG a-docs/log.md\n' });
    expect(run(projectRoot, 'add', 'DEMO_LOG', 'a-docs/new-log.md')).toMatchObject({
      status: 1,
      stdout: 'already exists: $DEMO_LOG a-docs/log.md\n',
      stderr: 'pass --replace to change it\n',
    });
    expect(run(projectRoot, 'add', 'DEMO_LOG', 'a-docs/new-log.md', '--replace')).toMatchObject({ status: 0, stdout: 'replaced: $DEMO_LOG a-docs/new-log.md (was a-docs/log.md)\n' });
    expect(fs.readFileSync(path.join(projectRoot, 'a-docs', 'indexes', 'main.md'), 'utf8')).toContain('| `$DEMO_LOG` | `a-docs/new-log.md` | Project log |');
  });

  it('rejects an absolute path and a malformed name', () => {
    const projectRoot = makeProject();
    expect(run(projectRoot, 'add', 'DEMO_X', '/etc/passwd').status).toBe(2);
    expect(run(projectRoot, 'get', 'lower-case').status).toBe(2);
  });
});

describe('variable paths for loaded text', () => {
  it('lists only registered variables the texts mention, once, in mention order', () => {
    const projectRoot = makeProject();
    setWorkspaceRoot(path.dirname(projectRoot));
    const index = loadProjectIndex('demo');
    expect(referencedVariablePaths(['Read $DEMO_LOG, then $UNKNOWN_VAR.', 'Also $INSTRUCTION_DEMO and $DEMO_LOG.'], index)).toEqual([
      ['$DEMO_LOG', 'a-docs/log.md'],
      ['$INSTRUCTION_DEMO', 'general/demo.md'],
    ]);
    expect(renderVariablePaths(['no variables here'], 'demo', index)).toEqual([]);
    expect(renderVariablePaths(['See $DEMO_AGENTS.'], 'demo', index)).toEqual([
      `Paths, relative to ${projectRoot}, for the variables used above:`,
      '$DEMO_AGENTS a-docs/agents.md',
    ]);
  });
});

describe('paths lookup needs no consent', () => {
  it('auto-allows only the get form of the paths command', async () => {
    const { isAutoAllowedBashCommand } = await import('../../src/improvement/consent-gate.js');
    expect(isAutoAllowedBashCommand(`node ${PATHS_COMMAND_SCRIPT} --project /ws/demo get DEMO_LOG`)).toBe(true);
    expect(isAutoAllowedBashCommand(`node ${PATHS_COMMAND_SCRIPT} get DEMO_LOG`)).toBe(true);
    expect(isAutoAllowedBashCommand(`node ${PATHS_COMMAND_SCRIPT} --project /ws/demo add DEMO_LOG a-docs/x.md`)).toBe(false);
    expect(isAutoAllowedBashCommand(`node ${PATHS_COMMAND_SCRIPT} get DEMO_LOG; rm -rf x`)).toBe(false);
    expect(isAutoAllowedBashCommand('node /elsewhere/paths.mjs get DEMO_LOG')).toBe(false);
  });
});
