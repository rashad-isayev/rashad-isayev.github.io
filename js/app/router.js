/**
 * Hash-based routes, so every section has its own address that survives a
 * refresh and works on GitHub Pages (which has no server-side routing).
 *
 *   #/              the bookshelf
 *   #/home          the Home book, open (likewise #/about, #/projects, #/blog)
 *   #/about/7       the About book, open at page 7
 *   #/blog/a-slug   the Blog, open at the article with that slug (any
 *                   book: a chapter or page id instead of a number)
 *   #/read          the plain, fully accessible version of everything
 *   #/read/projects the plain version, scrolled to Projects
 */
export const BOOK_IDS = ['home', 'about', 'projects', 'blog', 'memories'];

export function parseHash(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [first, second] = parts;
  if (first === 'read') return { view: 'plain', id: BOOK_IDS.includes(second) ? second : null };
  if (BOOK_IDS.includes(first)) {
    if (/^\d+$/.test(second ?? '')) return { view: 'book', id: first, page: Number(second) };
    const anchor = /^[a-z0-9][a-z0-9-]{0,80}$/i.test(second ?? '') ? second.toLowerCase() : null;
    return { view: 'book', id: first, page: anchor };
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
