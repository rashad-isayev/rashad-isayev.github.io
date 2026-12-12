/**
 * The generated data the books are typeset from (see tools/build/build.js):
 * the project catalogue, the published articles and the approved
 * signatures. Each file is optional: if one cannot be loaded, its book says
 * so quietly and everything else works.
 */
export const DATA = {
  projects: null, // { generatedAt, projects: [...] }
  blog: null, // { articles: [...] }
  memories: null, // { count, chunk, entries: [...], version }
};

/** Data sets that could not be loaded (as opposed to loaded and empty). */
export const FAILED = new Set();

const listeners = new Set();

/** Called with the name of a data set whenever it changes after loading. */
export function onDataChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setData(name, value) {
  DATA[name] = value;
  for (const fn of listeners) fn(name);
}

async function getJson(path, timeout = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    // no-cache: revalidate with the server, so a new article or signature
    // shows as soon as it is deployed (GitHub Pages answers 304 otherwise).
    const res = await fetch(path, { cache: 'no-cache', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn(`[library] ${path} could not be loaded (${e.message}).`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** GitHub Pages' CDN keeps each URL for ten minutes, private windows
 *  included, so a manifest asked for by its bare name can be the one from
 *  before the last deploy. A query that changes every minute asks the CDN
 *  for a copy at most a minute old; the files are small. (Signature chunks
 *  already carry the manifest's version in their URL.) */
const fresh = (path) => `${path}?m=${Math.floor(Date.now() / 60000)}`;

const FILES = { projects: 'data/projects.json', blog: 'data/blog.json', memories: 'data/memories.json' };

export async function loadData() {
  const names = Object.keys(FILES);
  const values = await Promise.all(names.map((n) => getJson(fresh(FILES[n]))));
  names.forEach((n, i) => {
    DATA[n] = values[i];
    if (values[i] === null) {
      FAILED.add(n);
      retry(n);
    }
  });
}

/** Tries a failed data set again a few times, more slowly each time; a
 *  success replaces it (and its book is rebuilt the next time it opens). */
function retry(name, attempt = 1) {
  if (attempt > 4) return;
  setTimeout(async () => {
    const value = await getJson(fresh(FILES[name]), 12000);
    if (value === null) return retry(name, attempt + 1);
    FAILED.delete(name);
    setData(name, value);
  }, 2000 * 2 ** attempt);
}

/** The search index is only fetched the first time someone searches. */
let searchIndex = null;
export function loadSearchIndex() {
  searchIndex ??= getJson('data/blog-search.json').then((d) => d ?? []);
  return searchIndex;
}

/** One chunk of signature strokes (48 signatures), cached. */
const chunks = new Map();
export function loadSignatureChunk(n) {
  const v = DATA.memories?.version ?? '0';
  // A chunk that failed is not remembered, so the next look tries again;
  // null (failed) is kept distinct from [] (loaded).
  if (!chunks.has(n))
    chunks.set(
      n,
      getJson(`data/memories/${n}.json?v=${v}`).then((d) => {
        if (d === null) chunks.delete(n);
        return d;
      })
    );
  return chunks.get(n);
}
