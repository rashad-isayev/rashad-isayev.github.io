import { validateRecord } from './schema.js';
import { signatureSvg } from './ink.js';
import { MEMORIES } from './config.js';

/**
 * The moderation preview: review/?mark=<id> draws a submitted mark exactly
 * as the book will, from the signature file on its pull request's branch
 * (memories/<id>), or from main once it has been merged. Linked from every
 * Memories pull request. The file is checked like any other signature
 * before it is drawn, and only numbers ever reach the drawing.
 *
 * With &local=1 it reads content/memories/<id>.json from a local server
 * (npm run serve), to look at a file before committing it.
 */
const $ = (sel) => document.querySelector(sel);
const params = new URLSearchParams(location.search);
const id = params.get('mark') ?? '';
const raw = (ref) => `https://raw.githubusercontent.com/${MEMORIES.REPO}/${ref}/content/memories/${id}.json`;

function fail(text) {
  $('[data-name]').textContent = 'No mark to show';
  $('[data-meta]').textContent = text;
  $('[data-meta]').classList.add('error');
}

async function load() {
  if (!/^[a-f0-9]{16}$/.test(id)) return fail('This link does not name a mark.');
  const sources = params.get('local') ? [`../content/memories/${id}.json`] : [raw(`refs/heads/memories/${id}`), raw('refs/heads/main')];
  for (const url of sources) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const check = validateRecord(await res.json());
      if (check.error) return fail(`The file for this mark is not valid (${check.error}).`);
      return show(check.value);
    } catch {
      // try the next place
    }
  }
  fail('This mark was not found. Its pull request may have been closed, or the branch removed.');
}

function show(record) {
  const name = `${record.name.first} ${record.name.last}`;
  document.title = `Memories — a mark from ${name}`;
  $('[data-name]').textContent = name;
  $('[data-big]').replaceChildren(signatureSvg(record.strokes));
  $('[data-small]').replaceChildren(signatureSvg(record.strokes));
  const points = record.strokes.reduce((n, s) => n + s.length / 3, 0);
  $('[data-meta]').textContent = `The small mark on the left is the size it will have in the book. ${record.strokes.length} ${
    record.strokes.length === 1 ? 'stroke' : 'strokes'
  }, ${points} points; received ${record.submitted.slice(0, 10)}.`;
}

load();
