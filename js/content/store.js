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

export async function loadData() {
  const [projects, blog, memories] = await Promise.all([getJson('data/projects.json'), getJson('data/blog.json'), getJson('data/memories.json')]);
  DATA.projects = projects;
  DATA.blog = blog;
  DATA.memories = memories;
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
  if (!chunks.has(n)) chunks.set(n, getJson(`data/memories/${n}.json?v=${v}`).then((d) => d ?? []));
  return chunks.get(n);
}
