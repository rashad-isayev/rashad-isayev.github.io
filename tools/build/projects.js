import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { OWNER, isEligible, fromApi, sortProjects } from '../../js/content/project-rules.js';
import { safeUrl } from '../../js/content/markdown.js';

/**
 * Independent projects: the owner's public GitHub repositories, read from
 * the GitHub REST API and written into a static catalogue.
 *
 * - Every page of the repository list is read (100 at a time).
 * - For each eligible repository the languages are read, and an optional
 *   portfolio.json at the top of the repository adds a display title, a
 *   longer description, a cover, screenshots, a live link or featuring.
 * - content/projects/overrides.json can override any of that, exclude a
 *   repository or set the order, without touching the repository itself.
 *
 * If GitHub cannot be read, the previous catalogue is kept (from the live
 * site, or from the last local build), so a failed sync never empties the
 * book.
 */
const API = 'https://api.github.com';
const IMAGE = /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i;
const TEXT_MAX = 2000;

function headers() {
  const h = { Accept: 'application/vnd.github+json', 'User-Agent': `${OWNER}-portfolio-build`, 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function getJson(url, { optional = false } = {}) {
  const res = await fetch(url, { headers: url.startsWith(API) ? headers() : { 'User-Agent': `${OWNER}-portfolio-build` } });
  if (optional && res.status === 404) return { data: null, res };
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return { data: await res.json(), res };
}

async function listRepos() {
  const repos = [];
  let url = `${API}/users/${OWNER}/repos?type=owner&per_page=100&sort=pushed`;
  for (let guard = 0; url && guard < 50; guard++) {
    const { data, res } = await getJson(url);
    if (!Array.isArray(data)) throw new Error('unexpected repository list');
    repos.push(...data);
    url = res.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
  }
  return repos;
}

/** Turns an image path from a repository into an https address, or null. */
function imageUrl(src, repo) {
  if (typeof src !== 'string' || !IMAGE.test(src)) return null;
  if (/^https:\/\//i.test(src)) return src;
  const path = safeUrl(src, { image: true });
  if (!path || !repo?.branch) return null;
  return `https://raw.githubusercontent.com/${OWNER}/${encodeURIComponent(repo.name)}/${encodeURIComponent(repo.branch)}/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
}

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/**
 * The extra fields a repository's portfolio.json (or an override) may set.
 * Anything else, or anything of the wrong kind, is ignored with a warning.
 */
export function readExtras(json, repo, where, warn) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    if (json != null) warn(`${where}: not a JSON object, ignored`);
    return {};
  }
  const known = new Set(['title', 'description', 'cover', 'coverAlt', 'screenshots', 'featured', 'live', 'hidden', 'order']);
  for (const k of Object.keys(json)) if (!known.has(k)) warn(`${where}: unknown field "${k}" ignored`);
  const out = {};
  const title = text(json.title, 80);
  if (title) out.title = title;
  const description = text(json.description, TEXT_MAX);
  if (description) out.text = description.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (json.cover !== undefined) {
    const src = imageUrl(json.cover, repo);
    if (src) out.cover = { src, alt: text(json.coverAlt, 160) ?? `${title ?? repo.name}: cover image` };
    else warn(`${where}: cover must be an image path in the repository or an https image address`);
  }
  if (json.screenshots !== undefined) {
    if (!Array.isArray(json.screenshots)) warn(`${where}: screenshots must be a list`);
    else {
      out.screenshots = json.screenshots
        .slice(0, 6)
        .map((s, i) => {
          const item = typeof s === 'string' ? { src: s } : s ?? {};
          const src = imageUrl(item.src, repo);
          if (!src) {
            warn(`${where}: screenshot ${i + 1} is not an image path or https image address`);
            return null;
          }
          return { src, caption: text(item.caption, 200) ?? '', alt: text(item.alt, 160) ?? text(item.caption, 160) ?? `${repo.name}: screenshot ${i + 1}` };
        })
        .filter(Boolean);
    }
  }
  if (typeof json.featured === 'boolean') out.featured = json.featured;
  if (typeof json.hidden === 'boolean') out.hidden = json.hidden;
  if (Number.isFinite(json.order)) out.order = json.order;
  if (json.live !== undefined) {
    if (typeof json.live === 'string' && /^https:\/\/[^\s<>"]+$/i.test(json.live)) out.homepage = json.live;
    else warn(`${where}: live must be an https address`);
  }
  return out;
}

async function readOverrides(root, warn) {
  try {
    const json = JSON.parse(await readFile(join(root, 'content', 'projects', 'overrides.json'), 'utf8'));
    return {
      exclude: Array.isArray(json.exclude) ? json.exclude.filter((n) => typeof n === 'string') : [],
      featured: Array.isArray(json.featured) ? json.featured.filter((n) => typeof n === 'string') : [],
      repos: json.repos && typeof json.repos === 'object' ? json.repos : {},
    };
  } catch (e) {
    if (e.code !== 'ENOENT') warn(`content/projects/overrides.json: ${e.message}`);
    return { exclude: [], featured: [], repos: {} };
  }
}

async function previousCatalog(root, warn) {
  const url = process.env.PREVIOUS_CATALOG_URL;
  if (url) {
    try {
      const res = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.projects)) return json;
      }
    } catch (e) {
      warn(`could not read the previous catalogue from ${url}: ${e.message}`);
    }
  }
  try {
    const json = JSON.parse(await readFile(join(root, 'data', 'projects.json'), 'utf8'));
    if (Array.isArray(json?.projects)) return json;
  } catch {
    /* none */
  }
  return null;
}

export async function buildProjects(root, { warn = console.warn } = {}) {
  const overrides = await readOverrides(root, warn);
  let repos;
  try {
    repos = await listRepos();
  } catch (e) {
    warn(`GitHub could not be read (${e.message}); keeping the previous project catalogue.`);
    const prev = await previousCatalog(root, warn);
    if (prev) return { ...prev, stale: true };
    warn('no previous catalogue either: Independent Projects will be empty until the next successful sync.');
    return { generatedAt: null, owner: OWNER, excluded: overrides.exclude, projects: [], stale: true };
  }

  const projects = [];
  const hidden = [];
  for (const repo of repos.filter((r) => isEligible(r, overrides.exclude))) {
    const entry = fromApi(repo);
    try {
      const { data } = await getJson(repo.languages_url);
      const langs = Object.entries(data ?? {}).sort((a, b) => b[1] - a[1]).map(([name]) => name);
      if (langs.length) entry.languages = langs.slice(0, 5);
    } catch (e) {
      warn(`${repo.name}: languages not read (${e.message})`);
    }
    let fromRepo = {};
    try {
      const { data } = await getJson(
        `https://raw.githubusercontent.com/${OWNER}/${encodeURIComponent(repo.name)}/${encodeURIComponent(repo.default_branch)}/portfolio.json`,
        { optional: true }
      );
      fromRepo = readExtras(data, entry, `${repo.name}/portfolio.json`, warn);
    } catch (e) {
      warn(`${repo.name}/portfolio.json: ${e.message}`);
    }
    const local = readExtras(overrides.repos[repo.name] ?? null, entry, `overrides.json → ${repo.name}`, warn);
    const merged = { ...entry, ...fromRepo, ...local };
    if (overrides.featured.includes(repo.name)) merged.featured = true;
    if (merged.hidden) {
      hidden.push(repo.name);
      continue;
    }
    delete merged.hidden;
    projects.push(merged);
  }

  return {
    generatedAt: new Date().toISOString(),
    owner: OWNER,
    // Also tells the browser's own refresh which repositories to leave out.
    excluded: [...overrides.exclude, ...hidden],
    projects: sortProjects(projects),
  };
}
