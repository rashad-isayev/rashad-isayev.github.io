import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { validateRecord } from '../../js/memories/schema.js';

/**
 * Approved Memories signatures: one JSON file per signature in
 * content/memories. A file is only here once its pull request has been
 * merged into main, so everything found is approved.
 *
 * Order is the order of approval, taken from Git: the time of the commit on
 * main's own line of history that added each file (the merge, or the
 * squashed commit). It does not depend on anything a visitor sent, and it
 * stays the same from one deployment to the next. Files not yet committed
 * (when previewing locally) come last.
 *
 * Every file is checked again here; one that fails is skipped with a
 * warning instead of being published.
 */
export const CHUNK = 48;

function approvalTimes(root) {
  const times = new Map();
  try {
    const out = execFileSync(
      'git',
      ['log', '--first-parent', '--diff-filter=A', '--name-only', '--format=@%ct', '--', 'content/memories'],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    let t = 0;
    for (const line of out.split('\n')) {
      if (line.startsWith('@')) t = Number(line.slice(1));
      else if (line.trim() && !times.has(line.trim())) times.set(line.trim(), t);
    }
  } catch {
    // Not a Git checkout: every file counts as unapproved-order (last).
  }
  return times;
}

export async function buildMemories(root, { warn = console.warn } = {}) {
  const dir = join(root, 'content', 'memories');
  let names = [];
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith('.json'));
  } catch {
    names = [];
  }
  const times = approvalTimes(root);
  const records = [];
  for (const name of names) {
    const path = `content/memories/${name}`;
    let record;
    try {
      record = JSON.parse(await readFile(join(dir, name), 'utf8'));
    } catch (e) {
      warn(`${path}: not valid JSON, skipped`);
      continue;
    }
    const check = validateRecord(record);
    if (check.error) {
      warn(`${path}: ${check.error}, skipped`);
      continue;
    }
    if (`${record.id}.json` !== name) {
      warn(`${path}: file name does not match its id, skipped`);
      continue;
    }
    records.push({ record, approved: times.get(path) ?? Number.MAX_SAFE_INTEGER, name });
  }
  records.sort((a, b) => a.approved - b.approved || a.name.localeCompare(b.name));

  const entries = records.map(({ record }) => ({ id: record.id, first: record.name.first, last: record.name.last }));
  const chunks = [];
  for (let i = 0; i < records.length; i += CHUNK) {
    chunks.push(records.slice(i, i + CHUNK).map(({ record }) => ({ id: record.id, strokes: record.strokes })));
  }
  return { manifest: { count: entries.length, chunk: CHUNK, entries }, chunks };
}
