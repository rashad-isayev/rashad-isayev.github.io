/**
 * Which GitHub repositories become Projects, and in what order. Shared by
 * the site build (tools/build/projects.js), which writes the catalogue, and
 * by the browser (js/content/projects-live.js), which may refresh it.
 */
export const OWNER = 'rashad-isayev';
export const SITE_REPO = `${OWNER}.github.io`;
export const FEATURE_TOPICS = ['featured', 'portfolio'];

/**
 * Every public repository of the owner counts, except forks, archived ones,
 * empty ones, the profile README repository, this site itself and any the
 * owner has excluded (content/projects/overrides.json, or the topic
 * `portfolio-hide`).
 */
export function isEligible(repo, excluded = []) {
  if (!repo || repo.private || repo.fork || repo.archived || repo.disabled) return false;
  if (repo.owner?.login && repo.owner.login.toLowerCase() !== OWNER) return false;
  const name = String(repo.name).toLowerCase();
  if (name === OWNER || name === SITE_REPO) return false;
  if (repo.size === 0) return false; // nothing pushed yet
  if ((repo.topics ?? []).includes('portfolio-hide')) return false;
  return !excluded.map((n) => n.toLowerCase()).includes(name);
}

/** The fields of a GitHub API repository the Projects book uses. */
export function fromApi(repo) {
  return {
    name: repo.name,
    title: repo.name,
    description: repo.description ?? '',
    url: repo.html_url,
    homepage: /^https?:\/\//.test(repo.homepage ?? '') ? repo.homepage : '',
    language: repo.language ?? '',
    languages: repo.language ? [repo.language] : [],
    topics: (repo.topics ?? []).filter((t) => !['portfolio-hide'].includes(t)),
    created: repo.created_at,
    updated: repo.pushed_at ?? repo.updated_at,
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    license: repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : '',
    branch: repo.default_branch,
    featured: (repo.topics ?? []).some((t) => FEATURE_TOPICS.includes(t)),
  };
}

/** Featured first, then the owner's explicit order, then most recently worked on. */
export function sortProjects(list) {
  const rank = (p) => (Number.isFinite(p.order) ? p.order : Infinity);
  return [...list].sort(
    (a, b) =>
      Number(b.featured) - Number(a.featured) ||
      rank(a) - rank(b) ||
      String(b.updated).localeCompare(String(a.updated)) ||
      a.name.localeCompare(b.name)
  );
}
