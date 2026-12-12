#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { validateRecord } from '../../js/memories/schema.js';

/**
 * Checks a Memories pull request before it is merged. Run by the
 * "Memories check" workflow from the trusted main branch, against the pull
 * request's files (never with any secret, never executing them):
 *
 *   node tools/build/check-memories.js <pr-checkout> <base-sha>
 *
 * A signature pull request must only add files in content/memories, each a
 * valid signature named after its id.
 */
const [dir, base] = process.argv.slice(2);
if (!dir || !base) {
  console.error('usage: check-memories.js <pr-checkout> <base-sha>');
  process.exit(2);
}
const changes = execFileSync('git', ['-C', dir, 'diff', '--name-status', '--no-renames', `${base}...HEAD`], { encoding: 'utf8' })
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((l) => l.split('\t'));

const problems = [];
const touchesMemories = changes.some(([, path]) => path.startsWith('content/memories/'));
if (!touchesMemories) {
  console.log('No signature files in this pull request.');
  process.exit(0);
}
for (const [status, path] of changes) {
  if (!/^content\/memories\/[a-f0-9]{16}\.json$/.test(path)) {
    problems.push(`${path}: a signature pull request may only add content/memories/<id>.json files`);
    continue;
  }
  if (status !== 'A') {
    problems.push(`${path}: changes an existing signature (${status}); signatures are only ever added`);
    continue;
  }
  let record;
  try {
    record = JSON.parse(await readFile(join(dir, path), 'utf8'));
  } catch {
    problems.push(`${path}: not valid JSON`);
    continue;
  }
  const check = validateRecord(record);
  if (check.error) problems.push(`${path}: ${check.error}`);
  else if (!path.endsWith(`/${record.id}.json`)) problems.push(`${path}: file name does not match its id`);
  else console.log(`ok  ${path}  (${record.name.first} ${record.name.last}, ${record.strokes.length} strokes)`);
}
if (problems.length) {
  for (const p of problems) console.error(process.env.GITHUB_ACTIONS ? `::error::${p}` : p);
  process.exit(1);
}
