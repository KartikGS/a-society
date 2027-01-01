#!/usr/bin/env node
// Resolves and registers `$VARIABLE` paths in a project's index, so no agent reads the
// whole index to find one path.
//
//   node paths.mjs [--project <dir>] get <NAME>
//   node paths.mjs [--project <dir>] add <NAME> <path> [--description <text>] [--replace] [--general]
//
// <NAME> may be written with or without the leading `$`. <dir> is the project root (the folder
// that holds a-docs/); it defaults to the current directory. Paths are project-relative.
// `get` looks in a-docs/indexes/main.md, then in index.md (the general-library index).
// `add` writes to a-docs/indexes/main.md, or to index.md with --general.
/* global process */
import fs from 'node:fs';
import path from 'node:path';

const ROW = /^\|\s*`(\$[\w-]+)`\s*\|\s*`([^`]*)`\s*\|/;

function usage(message) {
  if (message) process.stderr.write(`${message}\n`);
  process.stderr.write(
    'usage: paths.mjs [--project <dir>] get <NAME>\n' +
    '       paths.mjs [--project <dir>] add <NAME> <path> [--description <text>] [--replace] [--general]\n'
  );
  process.exit(2);
}

function takeOption(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return null;
  const value = args[index + 1];
  if (value === undefined || value.startsWith('--')) usage(`${name} needs a value`);
  args.splice(index, 2);
  return value;
}

function takeFlag(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return false;
  args.splice(index, 1);
  return true;
}

function variableName(raw) {
  const name = raw.startsWith('$') ? raw : `$${raw}`;
  if (!/^\$[A-Z][A-Z0-9_]*$/.test(name)) usage(`not a variable name: ${raw}`);
  return name;
}

function findRow(lines, name) {
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(ROW);
    if (match && match[1] === name) return { index, path: match[2] };
  }
  return null;
}

function readLines(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : null;
}

function escapeCell(text) {
  return text.replace(/\|/g, '\\|').trim();
}

function get(name, indexes) {
  for (const file of indexes) {
    const lines = readLines(file);
    const row = lines && findRow(lines, name);
    if (row) {
      process.stdout.write(`${row.path}\n`);
      process.exit(0);
    }
  }
  process.stderr.write(`not found: ${name}\n`);
  process.exit(1);
}

function add(name, newPath, file, description, replace) {
  const lines = readLines(file);
  if (!lines) {
    process.stderr.write(`no index at ${file}\n`);
    process.exit(1);
  }
  const row = findRow(lines, name);
  if (row) {
    if (row.path === newPath && description === null) {
      process.stdout.write(`already exists: ${name} ${row.path}\n`);
      process.exit(0);
    }
    if (!replace) {
      process.stdout.write(`already exists: ${name} ${row.path}\n`);
      process.stderr.write('pass --replace to change it\n');
      process.exit(1);
    }
    const kept = lines[row.index].split('|').slice(3, -1).join('|').trim();
    lines[row.index] = `| \`${name}\` | \`${newPath}\` | ${description === null ? kept : escapeCell(description)} |`;
    fs.writeFileSync(file, lines.join('\n'));
    process.stdout.write(`replaced: ${name} ${newPath} (was ${row.path})\n`);
    process.exit(0);
  }
  let last = -1;
  lines.forEach((line, index) => {
    if (line.startsWith('|')) last = index;
  });
  if (last === -1) {
    process.stderr.write(`the index at ${file} has no table to add to\n`);
    process.exit(1);
  }
  lines.splice(last + 1, 0, `| \`${name}\` | \`${newPath}\` | ${escapeCell(description ?? '')} |`);
  fs.writeFileSync(file, lines.join('\n'));
  process.stdout.write(`added: ${name} ${newPath}\n`);
  process.exit(0);
}

const args = process.argv.slice(2);
const projectRoot = path.resolve(takeOption(args, '--project') ?? process.cwd());
const description = takeOption(args, '--description');
const replace = takeFlag(args, '--replace');
const general = takeFlag(args, '--general');
const [command, rawName, targetPath, ...extra] = args;
const internalIndex = path.join(projectRoot, 'a-docs', 'indexes', 'main.md');
const generalIndex = path.join(projectRoot, 'index.md');

if (command === 'get') {
  if (!rawName || targetPath !== undefined) usage();
  get(variableName(rawName), [internalIndex, generalIndex]);
} else if (command === 'add') {
  if (!rawName || !targetPath || extra.length > 0) usage();
  const newPath = targetPath.replace(/^\.\//, '');
  if (path.isAbsolute(newPath)) usage('the path must be project-relative');
  add(variableName(rawName), newPath, general ? generalIndex : internalIndex, description, replace);
} else {
  usage(command ? `unknown command: ${command}` : undefined);
}
