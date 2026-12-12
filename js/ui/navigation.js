/**
 * The site menu: marks the current section (aria-current) and shows a quiet
 * "Choose a book" hint on the first visit until a book has been opened.
 *
 * On phones (css/base.css, 820px and below) the links fold into a menu that
 * opens under the bar; the bar itself names the current book. The menu
 * closes on a choice, on Escape, on a tap outside it, and when the screen
 * grows past the phone layout.
 */
const PHONE = '(max-width: 820px)';

export class Navigation {
  constructor({ router }) {
    this.router = router;
    this.links = [...document.querySelectorAll('[data-nav]')];
    this.hint = document.getElementById('stage-hint');
    this.current = document.getElementById('nav-current');
    this.toggle = document.getElementById('menu-toggle');
    this.scrim = document.getElementById('menu-scrim');
    this.header = this.toggle?.closest('.site-nav');
    this.openedOnce = false;
    router.addEventListener('change', () => {
      this.update();
      this.setMenu(false);
    });
    this.#bindMenu();
    this.update();
  }

  update() {
    const route = this.router.route;
    const current = route.view === 'plain' ? 'read' : route.id;
    let name = '';
    for (const a of this.links) {
      if (a.dataset.nav === current) {
        a.setAttribute('aria-current', 'page');
        name = a.getAttribute('aria-label') || a.textContent.trim();
      } else a.removeAttribute('aria-current');
    }
    if (this.current) this.current.textContent = name || 'The library';
  }

  /** Opens or closes the phone menu. */
  setMenu(open) {
    if (!this.toggle) return;
    open = !!open && matchMedia(PHONE).matches;
    this.toggle.setAttribute('aria-expanded', String(open));
    this.toggle.setAttribute('aria-label', open ? 'Close the menu' : 'Open the menu');
    this.header.classList.toggle('is-menu-open', open);
    this.scrim.hidden = !open;
  }

  #bindMenu() {
    if (!this.toggle) return;
    this.toggle.addEventListener('click', () => {
      const open = this.toggle.getAttribute('aria-expanded') !== 'true';
      this.setMenu(open);
      if (open) this.links[0]?.focus({ preventScroll: true });
    });
    for (const a of this.links) a.addEventListener('click', () => this.setMenu(false));
    this.scrim.addEventListener('click', () => this.setMenu(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.toggle.getAttribute('aria-expanded') === 'true') {
        e.stopPropagation();
        this.setMenu(false);
        this.toggle.focus();
      }
    }, true);
    matchMedia(PHONE).addEventListener?.('change', () => this.setMenu(false));
    this.setMenu(false);
  }

  onBookState({ state }) {
    if (state === 'opening') {
      this.openedOnce = true;
      this.hint?.classList.remove('is-visible');
    }
  }

  showHintSoon() {
    if (!this.hint) return;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    this.hint.textContent = touch ? 'Tap a book to open it' : 'Choose a book';
    setTimeout(() => {
      if (!this.openedOnce && this.router.route.view === 'shelf') this.hint.classList.add('is-visible');
    }, 1800);
  }
}
