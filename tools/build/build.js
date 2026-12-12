#!/usr/bin/env node
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProjects } from './projects.js';
import { buildBlog } from './blog.js';
import { buildMemories } from './memories.js';

/**
 * Generates the site's data from the repository and GitHub:
 *
 *   data/projects.json      the independent projects (GitHub repositories)
 *   data/blog.json          the published articles, ready to typeset
 *   data/blog-search.json   the words of every article, for the search
 *   data/memories.json      the approved signatures, in order (names only)
 *   data/memories/N.json    their strokes, 48 at a time, loaded as needed
 *
 * Run it with `npm run build` (Node 20 or later, no packages needed). The
 * GitHub Actions deployment runs it before every publication; the files are
 * not kept in Git.
 *
 *   --skip-github   do not call GitHub; keep data/projects.json as it is
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'data');
const args = new Set(process.argv.slice(2));
const warnings = [];
const warn = (msg) => {
  warnings.push(msg);
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::${msg}` : `warning: ${msg}`);
};

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value)}\n`);
}

async function main() {
  const { blog, search } = await buildBlog(root);
  const memories = await buildMemories(root, { warn });
  let projects;
  if (args.has('--skip-github')) {
    const { readFile } = await import('node:fs/promises');
    projects = JSON.parse(await readFile(join(out, 'projects.json'), 'utf8').catch(() => '{"projects":[]}'));
  } else {
    projects = await buildProjects(root, { warn });
  }

  // One version for this set of files, so a page never mixes an old list of
  // signatures with new strokes (the browser asks for chunks by version).
  const version = createHash('sha256')
    .update(JSON.stringify([memories.manifest, memories.chunks]))
    .digest('hex')
    .slice(0, 12);

  await rm(join(out, 'memories'), { recursive: true, force: true });
  await writeJson(join(out, 'projects.json'), projects);
  await writeJson(join(out, 'blog.json'), blog);
  await writeJson(join(out, 'blog-search.json'), search);
  await writeJson(join(out, 'memories.json'), { ...memories.manifest, version });
  for (const [i, chunk] of memories.chunks.entries()) await writeJson(join(out, 'memories', `${i}.json`), chunk);

  console.log(
    `built: ${projects.projects.length} project(s)${projects.stale ? ' (kept from the previous sync)' : ''}, ` +
      `${blog.articles.length} article(s), ${memories.manifest.count} signature(s)` +
      (warnings.length ? `, ${warnings.length} warning(s)` : '')
  );
}

main().catch((e) => {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${e.message.replace(/\n/g, '%0A')}` : e.message);
  process.exit(1);
});
