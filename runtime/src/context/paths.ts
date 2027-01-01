import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getWorkspaceRoot } from '../common/workspace.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** The command agents run to resolve or register a `$VARIABLE` path: `runtime/bin/paths.mjs`. */
export const PATHS_COMMAND_SCRIPT = path.resolve(__dirname, '../../bin/paths.mjs');

const INDEX_ROW = /^\|\s*`(\$[\w-]+)`\s*\|\s*`(.*?)`/;
/** A `$VARIABLE` token as docs write it: a `$`, then an uppercase letter, then uppercase letters, digits or `_`. */
const VARIABLE_TOKEN = /\$[A-Z][A-Z0-9_]*\b/g;

function readIndexTable(indexFile: string): Map<string, string> {
  const table = new Map<string, string>();
  if (!fs.existsSync(indexFile)) return table;
  for (const line of fs.readFileSync(indexFile, 'utf8').split('\n')) {
    const match = line.match(INDEX_ROW);
    if (match && match[2] && !table.has(match[1])) table.set(match[1], match[2]);
  }
  return table;
}

/**
 * Every registered variable and its project-relative path: the project's internal index
 * (`a-docs/indexes/main.md`) first, then its general-library index (`index.md`).
 *
 * Index paths are project-relative (e.g. `a-docs/agents.md`) and are resolved under the
 * project namespace, so the same index resolves correctly regardless of the folder the
 * project lives in (e.g. a git worktree with a different folder name).
 */
export function loadProjectIndex(projectNamespace: string): Map<string, string> {
  const projectRoot = path.join(getWorkspaceRoot(), projectNamespace);
  const table = readIndexTable(path.join(projectRoot, 'a-docs', 'indexes', 'main.md'));
  for (const [variable, relativePath] of readIndexTable(path.join(projectRoot, 'index.md'))) {
    if (!table.has(variable)) table.set(variable, relativePath);
  }
  return table;
}

/**
 * Resolves a framework variable (e.g., "$A_SOCIETY_AGENTS") to an absolute path through
 * the project's indexes, so the runtime never hardcodes framework paths.
 */
export function resolveVariableFromIndex(
  variable: string,
  projectNamespace: string,
  index: Map<string, string> = loadProjectIndex(projectNamespace)
): string | null {
  const relativePath = index.get(variable);
  return relativePath ? path.join(getWorkspaceRoot(), projectNamespace, relativePath) : null;
}

/** The registered variables `texts` mention, in first-mention order, with their project-relative paths. */
export function referencedVariablePaths(texts: string[], index: Map<string, string>): Array<[string, string]> {
  const seen = new Map<string, string>();
  for (const text of texts) {
    for (const token of text.match(VARIABLE_TOKEN) ?? []) {
      const relativePath = index.get(token);
      if (relativePath && !seen.has(token)) seen.set(token, relativePath);
    }
  }
  return [...seen];
}

/** True for `node <paths script> [--project <dir>] get NAME`: a read-only lookup that needs no consent. */
export function isPathsGetCommand(tokens: string[]): boolean {
  let rest = tokens;
  if (rest[0] !== 'node' || rest[1] !== PATHS_COMMAND_SCRIPT) return false;
  rest = rest.slice(2);
  if (rest[0] === '--project') {
    if (!rest[1] || rest[1].startsWith('-')) return false;
    rest = rest.slice(2);
  }
  return rest.length === 2 && rest[0] === 'get' && /^\$?[A-Z][A-Z0-9_]*$/.test(rest[1]);
}

/** A Claude Code allow rule for every `get` lookup in one project. */
export function pathsGetAllowRule(projectRoot: string): string {
  return `node ${PATHS_COMMAND_SCRIPT} --project ${projectRoot} get *`;
}

/** The shell command, with absolute paths, that resolves or registers variables for one project. */
export function pathsCommand(projectNamespace: string): string {
  const projectRoot = path.join(getWorkspaceRoot(), projectNamespace);
  return `node ${PATHS_COMMAND_SCRIPT} --project ${projectRoot}`;
}

/**
 * Lines naming the path of each registered variable the texts mention, followed by the
 * lookup command for any other variable. Empty when no registered variable is mentioned.
 */
export function renderVariablePaths(texts: string[], projectNamespace: string, index: Map<string, string>): string[] {
  const entries = referencedVariablePaths(texts, index);
  if (entries.length === 0) return [];
  return [
    `Paths, relative to ${path.join(getWorkspaceRoot(), projectNamespace)}, for the variables used above:`,
    ...entries.map(([variable, relativePath]) => `${variable} ${relativePath}`),
  ];
}
