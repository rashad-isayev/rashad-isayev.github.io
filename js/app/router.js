/**
 * Hash-based routes, so every section has its own address that survives a
 * refresh and works on GitHub Pages (which has no server-side routing).
 *
 *   #/              the bookshelf
 *   #/home          the Home book, open (likewise #/about, #/projects, #/blog)
 *   #/about/7       the About book, open at page 7
 *   #/read          the plain, fully accessible version of everything
 *   #/read/projects the plain version, scrolled to Projects
 */
export const BOOK_IDS = ['home', 'about', 'projects', 'blog'];

export function parseHash(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [first, second] = parts;
  if (first === 'read') return { view: 'plain', id: BOOK_IDS.includes(second) ? second : null };
  if (BOOK_IDS.includes(first)) {
    const page = Number.parseInt(second, 10);
    return { view: 'book', id: first, page: Number.isFinite(page) ? page : null };
  }
  return { view: 'shelf', id: null };
}

export class Router extends EventTarget {
  constructor() {
    super();
    this.route = parseHash();
    window.addEventListener('hashchange', () => {
      const prev = this.route;
      this.route = parseHash();
      this.dispatchEvent(new CustomEvent('change', { detail: { route: this.route, prev } }));
    });
  }

  go(path) {
    const target = path.startsWith('#') ? path : `#${path}`;
    if (location.hash === target) return;
    location.hash = target;
  }

  /** Update the address without creating a history entry (page turns). */
  replace(path) {
    const target = path.startsWith('#') ? path : `#${path}`;
    history.replaceState(null, '', target);
    this.route = parseHash(target);
  }
}
