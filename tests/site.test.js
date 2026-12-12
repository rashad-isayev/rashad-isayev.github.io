/**
 * Regression tests for the parts of the site that run without a browser:
 * Markdown rendering (safety included), the Blog build, and the Memories
 * submission format and records. Run with `npm test` (Node 20 or later,
 * no packages). Blog articles are temporary fixtures written to a scratch
 * folder; nothing is added to the real book.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { markdown as blocks, safeUrl, escapeHtml } from '../js/content/markdown.js';

/** The rendered blocks of an article, as one string. */
const markdown = (src) => blocks(src).join('\n');
import { parseFrontMatter } from '../tools/build/front-matter.js';
import { buildBlog } from '../tools/build/blog.js';
import { buildMemories } from '../tools/build/memories.js';
import { issueBody, parseIssueBody } from '../js/memories/issue.js';
import { validateSubmission, validateRecord, signatureId, encodeInk, decodeInk } from '../js/memories/schema.js';
import { prepareSubmission } from '../js/memories/submit.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const STROKES = [[100, 100, 50, 220, 160, 60, 340, 120, 55], [400, 200, 40, 520, 260, 45]];

/* ------------------------------------------------------------ Markdown */

test('Markdown escapes HTML and refuses unsafe links', () => {
  const html = markdown('Hello <script>alert(1)</script> and [x](javascript:alert(1)) ![i](javascript:x)');
  assert.ok(!html.includes('<script'), 'raw HTML is escaped');
  assert.ok(!/href="javascript:/i.test(html), 'javascript: links are dropped');
  assert.ok(!/src="javascript:/i.test(html), 'javascript: images are dropped');
  assert.equal(escapeHtml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.ok(safeUrl('https://example.com/a'));
});

test('Markdown renders headings, lists, quotations, code and tables', () => {
  const html = markdown(['## A heading', '', 'Text with **bold**.', '', '- one', '- two', '', '> quoted', '', '```js', 'let a = 1 < 2;', '```', '', '| a | b |', '|---|---|', '| 1 | 2 |'].join('\n'));
  assert.match(html, /<h3[^>]*>A heading<\/h3>|<h[2-4][^>]*>A heading/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<li>one<\/li>/);
  assert.match(html, /<blockquote>/);
  assert.match(html, /let a = 1 &lt; 2;/);
  assert.match(html, /<table/);
});

/* ---------------------------------------------------------------- Blog */

test('front matter: values, quoted strings, lists and booleans', () => {
  const { data, body } = parseFrontMatter('---\ntitle: "On: colons"\ntags: [a, b]\ndraft: false\nlist:\n  - x\n  - y\n---\nBody');
  assert.deepEqual(data, { title: 'On: colons', tags: ['a', 'b'], draft: false, list: ['x', 'y'] });
  assert.equal(body, 'Body');
});

async function withBlog(files, fn) {
  const dir = await mkdtemp(join(tmpdir(), 'blog-fixture-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      await mkdir(dirname(join(dir, 'content', 'blog', name)), { recursive: true });
      await writeFile(join(dir, 'content', 'blog', name), text);
    }
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('the Blog build publishes articles, leaves drafts out and sorts newest first', async () => {
  await withBlog(
    {
      '2026/older.md': '---\ntitle: Older\ndate: 2026-01-02\nsummary: First\n---\nSome *text*.',
      '2027/newer.md': '---\ntitle: Newer\ndate: 2027-03-04\ncategory: Notes\n---\nMore text.',
      'draft.md': '---\ntitle: Not yet\ndate: 2027-01-01\ndraft: true\n---\nHidden.',
      '_ignored.md': 'not an article',
    },
    async (dir) => {
      const { blog, search } = await buildBlog(dir);
      assert.deepEqual(blog.articles.map((a) => a.title), ['Newer', 'Older']);
      assert.ok(!JSON.stringify(blog).includes('Not yet'), 'drafts are not published');
      assert.ok(search.some((s) => s.text.includes('More text')), 'search covers the article text');
    }
  );
});

test('the Blog build refuses broken articles instead of publishing them', async () => {
  await withBlog({ 'bad.md': '---\ntitle: Bad date\ndate: 2027-02-30\n---\nText' }, async (dir) => {
    await assert.rejects(() => buildBlog(dir), /problem/);
  });
  await withBlog({ 'nofm.md': 'No front matter here' }, async (dir) => {
    await assert.rejects(() => buildBlog(dir), /front matter/);
  });
});

test('an empty blog builds to an empty list', async () => {
  await withBlog({}, async (dir) => {
    const { blog } = await buildBlog(dir);
    assert.deepEqual(blog.articles, []);
  });
});

/* ------------------------------------------------------------ Memories */

test('a submission survives the issue body round trip', () => {
  const body = issueBody({ first: 'Ada', last: 'Lovelace', strokes: STROKES });
  const parsed = parseIssueBody(body);
  assert.ok(parsed.value, parsed.error);
  const checked = validateSubmission(parsed.value);
  assert.ok(checked.value, checked.error);
  assert.deepEqual(checked.value, { first: 'Ada', last: 'Lovelace', strokes: STROKES });
  assert.deepEqual(decodeInk(encodeInk(STROKES)), STROKES);
});

test('malformed submissions are refused', () => {
  const ok = { memories: 1, first: 'Ada', last: 'Lovelace', consent: true, ink: encodeInk(STROKES) };
  assert.equal(validateSubmission({ ...ok, consent: false }).error, 'consent');
  assert.equal(validateSubmission({ ...ok, extra: 1 }).error, 'unexpected-fields');
  assert.equal(validateSubmission({ ...ok, first: '' }).error, 'name');
  assert.equal(validateSubmission({ ...ok, first: '<script>' }).error, 'name');
  assert.ok(validateSubmission({ ...ok, ink: '!!!' }).error);
  assert.ok(validateSubmission({ ...ok, ink: encodeInk([[10, 10, 50, 12, 11, 50]]) }).error, 'a dot is not a mark');
  assert.equal(parseIssueBody('no marker').error, 'not-a-submission');
  const two = issueBody({ first: 'A', last: 'B', strokes: STROKES }) + '\n```json\n{}\n```\n';
  assert.equal(parseIssueBody(two).error, 'several-blocks');
});

test('the same name and drawing always give the same signature id', async () => {
  const a = await signatureId({ first: 'Ada', last: 'Lovelace', strokes: STROKES });
  const b = await signatureId({ first: 'ada', last: 'LOVELACE', strokes: STROKES });
  assert.match(a, /^[a-f0-9]{16}$/);
  assert.equal(a, b);
});

test('a short mark fits in a prefilled GitHub issue link', () => {
  const s = prepareSubmission({ first: 'Ada', last: 'Lovelace', strokes: STROKES });
  assert.ok(s.url?.startsWith('https://github.com/rashad-isayev/rashad-isayev.github.io/issues/new?'));
});

test('every approved signature in the repository is valid and is published', async () => {
  const dir = join(root, 'content', 'memories');
  const names = (await readdir(dir)).filter((n) => n.endsWith('.json'));
  assert.ok(names.length >= 1, 'at least the owner’s own signature is approved');
  for (const name of names) {
    const record = JSON.parse(await readFile(join(dir, name), 'utf8'));
    const v = validateRecord(record);
    assert.ok(v.value, `${name}: ${v.error}`);
    assert.equal(`${record.id}.json`, name);
  }
  const warnings = [];
  const { manifest } = await buildMemories(root, { warn: (w) => warnings.push(w) });
  assert.equal(manifest.count, names.length);
  assert.deepEqual(warnings, []);
});
