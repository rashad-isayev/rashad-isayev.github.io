import { readdir, readFile } from 'node:fs/promises';
import { join, relative, dirname, basename, sep } from 'node:path';
import { parseFrontMatter } from './front-matter.js';
import { markdown, plainText, safeUrl } from '../../js/content/markdown.js';

/**
 * Blog articles: every Markdown file under content/blog (any depth, so
 * content/blog/2027/an-article.md works), except README.md and files whose
 * names start with "_". Drafts are left out entirely.
 *
 * Problems that would publish a broken article (missing title, a bad date,
 * two articles with the same slug) stop the build with a clear message, and
 * the site that is already online stays as it is.
 */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FIELDS = new Set(['title', 'slug', 'date', 'category', 'summary', 'tags', 'cover', 'coverAlt', 'draft']);

async function findMarkdown(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await findMarkdown(path)));
    else if (e.name.endsWith('.md') && e.name !== 'README.md' && !e.name.startsWith('_')) out.push(path);
  }
  return out;
}

const isRealDate = (s) => DATE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export async function buildBlog(root) {
  const files = (await findMarkdown(join(root, 'content', 'blog'))).sort();
  const errors = [];
  const articles = [];
  const seen = new Map();

  for (const file of files) {
    const rel = relative(root, file).split(sep).join('/');
    const fail = (msg) => errors.push(`${rel}: ${msg}`);
    let parsed;
    try {
      parsed = parseFrontMatter(await readFile(file, 'utf8'));
    } catch (e) {
      fail(e.message);
      continue;
    }
    const { data, body } = parsed;
    if (!data) {
      fail('missing front matter (--- … --- at the top of the file)');
      continue;
    }
    for (const key of Object.keys(data)) if (!FIELDS.has(key)) fail(`unknown front-matter field "${key}"`);
    if (data.draft === true) continue;
    if (data.draft !== undefined && typeof data.draft !== 'boolean') fail('draft must be true or false');

    const title = typeof data.title === 'string' ? data.title.trim() : '';
    if (!title) fail('title is required');
    const date = String(data.date ?? '');
    if (!isRealDate(date)) fail(`date must be a real date written YYYY-MM-DD (got "${date}")`);
    const slug = String(data.slug ?? basename(file, '.md')).trim();
    if (!SLUG.test(slug)) fail(`slug "${slug}" may use only lowercase letters, digits and single hyphens`);
    if (seen.has(slug)) fail(`slug "${slug}" is already used by ${seen.get(slug)}`);
    seen.set(slug, rel);
    const tags = data.tags ?? [];
    if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) fail('tags must be a list of words');
    for (const key of ['category', 'summary', 'coverAlt']) {
      if (data[key] !== undefined && typeof data[key] !== 'string') fail(`${key} must be text`);
    }
    if (!body.trim()) fail('the article has no text');

    const base = dirname(rel);
    let cover = null;
    if (data.cover) {
      const src = safeUrl(String(data.cover), { base, image: true });
      if (!src) fail(`cover "${data.cover}" is not a usable image path`);
      else cover = { src, alt: data.coverAlt ?? '' };
    }

    articles.push({
      slug,
      title,
      date,
      category: data.category?.trim() ?? '',
      summary: data.summary?.trim() ?? '',
      tags: tags.map((t) => t.trim()).filter(Boolean),
      cover,
      blocks: markdown(body, { base }),
      text: plainText(body),
    });
  }

  if (errors.length) {
    const err = new Error(`The blog has ${errors.length} problem(s):\n  - ${errors.join('\n  - ')}`);
    err.list = errors;
    throw err;
  }

  articles.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const search = articles.map(({ slug, title, summary, category, tags, text, date }) => ({ slug, title, date, summary, category, tags, text }));
  return {
    blog: { articles: articles.map(({ text, ...a }) => a) },
    search,
  };
}
