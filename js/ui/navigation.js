/**
 * The site menu: marks the current section (aria-current) and shows a quiet
 * "Choose a book" hint on the first visit until a book has been opened.
 */
export class Navigation {
  constructor({ router }) {
    this.router = router;
    this.links = [...document.querySelectorAll('[data-nav]')];
    this.hint = document.getElementById('stage-hint');
    this.openedOnce = false;
    router.addEventListener('change', () => this.update());
    this.update();
  }

  update() {
    const route = this.router.route;
    const current = route.view === 'plain' ? 'read' : route.id;
    for (const a of this.links) {
      if (a.dataset.nav === current) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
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
