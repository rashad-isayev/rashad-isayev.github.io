import { DATA, setData } from './store.js';
import { OWNER, isEligible, fromApi, sortProjects } from './project-rules.js';

/**
 * Keeps the Projects book close to GitHub between deployments.
 *
 * The catalogue the site is built with is refreshed by a scheduled
 * deployment about once an hour. If the one this visitor received is older
 * than two hours (a delayed or failed sync), the browser asks GitHub's
 * public API once for the current list, merges it in, and remembers the
 * answer for an hour so repeat visits do not ask again (the public API
 * allows 60 requests an hour per visitor).
 *
 * Nothing changes under an open book: the store only notifies, and the
 * reader lays Projects out again the next time it is taken off the shelf.
 */
const STALE_MS = 2 * 60 * 60 * 1000;
const CACHE_KEY = 'rashad-library:github-repos';
const CACHE_MS = 60 * 60 * 1000;

async function fetchRepos() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.repos;
  } catch {
    /* ignore */
  }
  const repos = [];
  let url = `https://api.github.com/users/${OWNER}/repos?type=owner&per_page=100&sort=pushed`;
  for (let guard = 0; url && guard < 10; guard++) {
    const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    repos.push(...(await res.json()));
    url = res.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
  }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), repos }));
  } catch {
    /* storage full or blocked: fine */
  }
  return repos;
}

export async function refreshProjectsIfStale() {
  const catalogue = DATA.projects;
  const age = catalogue?.generatedAt ? Date.now() - Date.parse(catalogue.generatedAt) : Infinity;
  if (age < STALE_MS) return false;
  let repos;
  try {
    repos = await fetchRepos();
  } catch (e) {
    console.info(`[library] GitHub refresh skipped (${e.message}); showing the built catalogue.`);
    return false;
  }
  const known = new Map((catalogue?.projects ?? []).map((p) => [p.name, p]));
  const projects = repos
    .filter((r) => isEligible(r, catalogue?.excluded ?? []))
    .map((r) => {
      const fresh = fromApi(r);
      const old = known.get(r.name);
      // Keep what only the build knows (portfolio.json, overrides, languages).
      if (!old) return fresh;
      return { ...old, description: old.text ? old.description : fresh.description, stars: fresh.stars, forks: fresh.forks, updated: fresh.updated, topics: fresh.topics };
    });
  setData('projects', { ...catalogue, projects: sortProjects(projects), generatedAt: new Date().toISOString(), live: true });
  return true;
}
