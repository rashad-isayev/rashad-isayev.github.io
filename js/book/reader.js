import { CSS3DObject } from 'three';
import { paginate } from './paginate.js';
import { prefersReducedMotion } from '../core/math.js';

/**
 * The reading surface of an opened book.
 *
 * The two pages are ordinary HTML elements, placed by CSS3DRenderer exactly
 * on top of the blank 3D pages, in the same space and through the same camera.
 * They fade up as the cover settles, so the physical book becomes readable
 * without being swapped for a separate overlay.
 *
 * Page model: a book is always a run of two-page spreads, pages 1–2, 3–4…,
 * whatever the screen. `index` is the 0-based index of the right-hand page,
 * so the left-hand page is `index − 1` (and its page number is `index`).
 * Wide screens frame the whole spread. Narrow screens frame one page of it,
 * the `focus` ('left' or 'right'): moving to the other page of the same
 * spread slides the whole book sideways (BookController.setFocus), moving to
 * another spread turns a sheet as on a wide screen, and the book then slides
 * to frame the new page. Narrow screens also set the type a little larger
 * (layout 'single'), which may change how many pages a book has; the reader
 * keeps its place by page content when that happens.
 *
 * Turning a page moves a "leaf" (two faces, back to back) around the gutter
 * with a CSS 3D rotation. Page elements are moved, never copied, so anything
 * the visitor has done on a page (an opened letter, a flipped photograph)
 * stays as they left it.
 */
const PAGE_PX_HEIGHT = 760;
const TURN_MS = 820;

/** The sheet lifts slowly, crosses the gutter quickly and settles gently. */
function easeTurn(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class ReaderManager {
  constructor({ contents, router, ui, status, context }) {
    this.contents = contents; // id → { title, blocks }
    this.router = router;
    this.ui = ui;
    this.status = status;
    this.context = context; // shared with pages that build their own DOM (About)
    this.readers = new Map();
    this.stale = new Set();
    this.current = null;
    this.#bindUi();
    this.#bindKeys();
  }

  /* ------------------------------------------------ controller hooks */

  prepare(book, controller, page) {
    let reader = this.readers.get(book.id);
    if (!reader) {
      reader = new BookReader({ book, content: this.contents[book.id], manager: this });
      this.readers.set(book.id, reader);
    }
    this.current = reader;
    this.controller = controller;
    reader.mount(controller.narrow ? 'single' : 'double');
    // Open at the page asked for (a link), or where the reader left off.
    const n = reader.pageFor(page);
    if (n) {
      reader.focus = reader.sideOf(n);
      reader.show(reader.indexForPage(n));
    }
    controller.setFocus(reader.focus, { instant: true });
    reader.applyFocus();
  }

  get narrow() {
    return !!this.controller?.narrow;
  }

  setReveal(book, p) {
    this.readers.get(book.id)?.setReveal(p);
  }

  opened(page) {
    const r = this.current;
    if (!r) return;
    const n = r.pageFor(page);
    if (n && (r.indexForPage(n) !== r.index || r.sideOf(n) !== r.focus)) {
      r.focus = r.sideOf(n);
      this.controller.setFocus(r.focus, { instant: true });
      r.show(r.indexForPage(n));
    }
    r.setInteractive(true);
    this.ui.hidden = false;
    this.#syncUi();
    r.spread.focus({ preventScroll: true });
    this.#announce();
  }

  closing() {
    this.ui.hidden = true;
    this.current?.setInteractive(false);
    this.current?.finishTurn();
  }

  closed() {
    this.current?.unmount();
    if (this.current && this.stale.has(this.current.book.id)) {
      this.stale.delete(this.current.book.id);
      this.current.invalidate();
    }
    this.current = null;
  }

  /**
   * New data for a book (a refreshed project list). A book on the shelf is
   * laid out afresh next time it is opened; an open book is left exactly as
   * it is until it is put back, so nothing moves under the reader.
   */
  invalidate(id) {
    const reader = this.readers.get(id);
    if (!reader) return;
    if (this.current === reader) this.stale.add(id);
    else reader.invalidate();
  }

  relayout() {
    const r = this.current;
    if (!r || !this.controller) return;
    const mode = this.controller.narrow ? 'single' : 'double';
    if (mode !== r.mode) {
      r.remount(mode);
      this.controller.setFocus(r.focus, { instant: true });
    }
    r.applyFocus();
    this.#syncUi();
  }

  update() {
    return false;
  }

  /* ---------------------------------------------------------- actions */

  /**
   * One step forwards (1) or backwards (−1): the next spread on a wide
   * screen, the next page on a narrow one.
   */
  async turn(dir) {
    const r = this.current;
    if (!r || !r.interactive || r.busy || !r.canTurn(dir)) return;
    if (!this.narrow) {
      if (await r.turn(dir)) {
        r.focus = dir > 0 ? 'left' : 'right';
        this.#afterTurn();
      }
      return;
    }
    // Narrow: the other page of this spread is one slide away.
    if ((dir > 0 && r.focus === 'left') || (dir < 0 && r.focus === 'right')) {
      await this.#slideTo(dir > 0 ? 'right' : 'left');
      return;
    }
    await this.#turnAndSlide(dir, null, dir > 0 ? 'left' : 'right');
  }

  /** Go to a page number, or to a chapter by its id (an article's slug). */
  async goTo(page) {
    const r = this.current;
    if (!r || !r.interactive || r.busy) return;
    const n = r.pageFor(page);
    if (!n) return;
    const target = r.indexForPage(n);
    const side = r.sideOf(n);
    if (target === r.index) {
      if (this.narrow && side !== r.focus) await this.#slideTo(side);
      else if (!this.narrow) r.focus = side;
      return;
    }
    const dir = Math.sign(target - r.index);
    if (!this.narrow) {
      if (await r.turn(dir, target)) {
        r.focus = side;
        this.#afterTurn();
      }
      return;
    }
    await this.#turnAndSlide(dir, target, side);
  }

  /** Narrow screens: move the book to frame its other page. No sheet turns. */
  async #slideTo(side) {
    const r = this.current;
    r.busy = true;
    r.focus = side;
    r.applyFocus({ moving: true });
    await this.controller.setFocus(side);
    r.busy = false;
    if (this.current !== r) return;
    r.applyFocus();
    r.notifyShown();
    this.#afterTurn();
  }

  /**
   * Narrow screens: turn a sheet to another spread and, as it crosses the
   * spine, slide the book to frame the page that is wanted.
   */
  async #turnAndSlide(dir, target, side) {
    const r = this.current;
    r.busy = true;
    r.focus = side;
    r.applyFocus({ moving: true });
    const slide = this.controller.setFocus(side, { delay: prefersReducedMotion() ? 0 : 0.25 });
    const turned = await r.turn(dir, target);
    await slide;
    r.busy = false;
    if (this.current !== r) return;
    r.applyFocus();
    if (turned) this.#afterTurn();
  }

  #afterTurn() {
    const r = this.current;
    // Articles keep their own address (#/blog/a-slug) wherever they fall,
    // so a shared link survives new articles and other screen sizes.
    const chapter = r.chapterAt(Math.max(...r.visiblePages()));
    this.router.replace(`/${r.book.id}/${chapter?.link ? chapter.id : r.firstVisiblePage()}`);
    this.#syncUi();
    this.#announce();
  }

  #syncUi() {
    const r = this.current;
    if (!r) return;
    const folio = this.ui.querySelector('[data-role="folio"]');
    const [a, b] = r.visiblePages();
    folio.textContent = b ? `pp. ${a}–${b} of ${r.pages.length}` : `p. ${a} of ${r.pages.length}`;
    this.ui.dataset.focus = this.narrow ? r.focus : '';
    this.ui.querySelector('[data-action="prev"]').disabled = !r.canTurn(-1);
    this.ui.querySelector('[data-action="next"]').disabled = !r.canTurn(1);
    const contents = this.ui.querySelector('[data-action="contents"]');
    contents.hidden = r.contentsPage == null;
  }

  #announce() {
    const r = this.current;
    const [a, b] = r.visiblePages();
    this.status.textContent = `${r.content.title}: ${b ? `pages ${a} and ${b}` : `page ${a}`} of ${r.pages.length}.`;
  }

  #bindUi() {
    this.ui.addEventListener('click', (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'prev') this.turn(-1);
      if (action === 'next') this.turn(1);
      if (action === 'contents' && this.current?.contentsPage) this.goTo(this.current.contentsPage);
      if (action === 'close') this.router.go('/');
    });
  }

  #bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (!this.current?.interactive) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const map = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 };
      if (map[e.key]) {
        e.preventDefault();
        this.turn(map[e.key]);
      } else if (e.key === 'Home') {
        e.preventDefault();
        this.goTo(1);
      } else if (e.key === 'End') {
        e.preventDefault();
        this.goTo(this.current.pages.length);
      }
    });
  }
}

/* ======================================================================== */

class BookReader {
  constructor({ book, content, manager }) {
    this.book = book;
    this.content = content;
    this.manager = manager;
    this.mode = null;
    this.index = 1;
    this.focus = 'left';
    this.busy = false; // a slide or a turn is under way (narrow screens)
    this.pages = [];
    this.interactive = false;
    this.turning = null;

    const { width: pw, height: ph, x0 } = book.page;
    this.scale = ph / PAGE_PX_HEIGHT; // world centimetres per CSS pixel
    this.pageW = Math.round(pw / this.scale);
    this.gutter = Math.round((2 * x0) / this.scale);

    this.spread = document.createElement('div');
    this.spread.className = `spread spread--${book.id}`;
    this.spread.tabIndex = -1;
    this.spread.setAttribute('role', 'region');
    this.spread.setAttribute('aria-roledescription', 'book');
    this.spread.setAttribute('aria-label', `${content.title} book`);
    this.spread.style.width = `${this.pageW * 2 + this.gutter}px`;
    this.spread.style.height = `${PAGE_PX_HEIGHT}px`;
    this.spread.style.setProperty('--page-w', `${this.pageW}px`);
    this.spread.style.setProperty('--gutter', `${this.gutter}px`);
    this.spread.innerHTML = `
      <div class="spread__slot spread__slot--left"></div>
      <div class="spread__slot spread__slot--right"></div>
      <button type="button" class="spread__corner spread__corner--prev" tabindex="-1" aria-hidden="true" data-turn="-1"></button>
      <button type="button" class="spread__corner spread__corner--next" tabindex="-1" aria-hidden="true" data-turn="1"></button>`;
    this.left = this.spread.querySelector('.spread__slot--left');
    this.right = this.spread.querySelector('.spread__slot--right');

    this.object = new CSS3DObject(this.spread);
    this.object.scale.setScalar(this.scale);
    this.object.position.set(0, 0, 0.03);

    this.#bindPointer();
  }

  /* ----------------------------------------------------------- layout */

  mount(mode) {
    if (this.mode !== mode) this.#paginate(mode);
    this.book.root.add(this.object);
    this.setReveal(0);
    this.show(this.index);
  }

  /**
   * The type size changes (the screen became narrow or wide): lay the book
   * out again and keep the place. The page being read is followed by its
   * first element, so the same text stays in view even when page numbers
   * shift; the page's side follows from where it lands.
   */
  remount(mode) {
    this.finishTurn();
    const n = this.focusPage();
    const marker = this.pages[n - 1]?.querySelector('.page__body > *');
    this.#paginate(mode);
    let found = marker ? this.pages.findIndex((p) => p.contains(marker)) + 1 : 0;
    if (!found) found = Math.min(n, this.pages.length);
    this.focus = this.sideOf(found);
    this.show(this.indexForPage(found));
  }

  unmount() {
    this.book.root.remove(this.object);
    this.spread.style.display = 'none';
  }

  #paginate(mode) {
    this.mode = mode;
    this.spread.classList.toggle('is-single', mode === 'single');
    const content = this.content;
    const result = paginate({
      blocks: typeof content.blocks === 'function' ? content.blocks(this.manager.context, { mode }) : content.blocks,
      bookId: this.book.id,
      title: content.title,
      width: this.pageW,
      height: PAGE_PX_HEIGHT,
      mode,
      context: this.manager.context,
    });
    this.pages = result.pages;
    this.chapters = result.chapters;
    const contentsIndex = this.pages.findIndex((p) => p.dataset.contents || p.dataset.toc);
    this.contentsPage = contentsIndex >= 0 ? contentsIndex + 1 : null;
    this.pages.forEach((p) => {
      p.addEventListener('click', (e) => {
        const link = e.target.closest('[data-goto], [data-goto-contents], [data-goto-sign]');
        if (!link) return;
        e.preventDefault();
        if (link.dataset.goto) this.manager.goTo(Number(link.dataset.goto));
        else if (link.hasAttribute('data-goto-contents')) this.manager.goTo('contents');
        else this.manager.goTo('sign');
      });
    });
    this.index = Math.min(this.index, this.pages.length - 1);
    if (this.index % 2 === 0) this.index = Math.max(1, this.index - 1);
    this.#hook('onPaginated');
  }

  /** A page number for a number, or for a chapter id or page id. */
  pageFor(ref) {
    if (ref == null || ref === '') return null;
    if (typeof ref === 'number' || /^\d+$/.test(ref)) return Number(ref);
    if (ref === 'contents') return this.contentsPage;
    const chapter = this.chapters.find((c) => c.id === ref);
    if (chapter) return chapter.page;
    const i = this.pages.findIndex((p) => p.id === `${this.book.id}-${ref}`);
    return i >= 0 ? i + 1 : null;
  }

  /** The chapter a page belongs to (the last one starting on or before it). */
  chapterAt(n) {
    let found = null;
    for (const c of this.chapters) if (c.page <= n) found = c;
    return found;
  }

  /** Lay the book out again (new data arrived while it was on the shelf). */
  invalidate() {
    this.mode = null;
  }

  /** Index of the right-hand page of the spread holding page n (1-based). */
  indexForPage(n) {
    const i = Math.min(Math.max(1, n), this.pages.length) - 1;
    return i % 2 === 1 ? i : Math.min(i + 1, this.pages.length - 1);
  }

  /** Odd pages are left-hand pages, even pages right-hand ones. */
  sideOf(n) {
    return n % 2 === 1 ? 'left' : 'right';
  }

  get narrow() {
    return this.manager.narrow;
  }

  /** The page being read: the one framed on a narrow screen, remembered on a wide one. */
  focusPage() {
    return this.focus === 'right' ? this.index + 1 : this.index;
  }

  /** Page numbers in view. */
  visiblePages() {
    if (this.narrow) return [this.focusPage()];
    return [this.index, this.index + 1];
  }

  firstVisiblePage() {
    return this.visiblePages()[0];
  }

  /** Is there anything that way? A step is a spread wide, or a page narrow. */
  canTurn(dir) {
    if (this.narrow) {
      if (dir > 0 && this.focus === 'left') return this.index < this.pages.length;
      if (dir < 0 && this.focus === 'right') return true;
    }
    const next = this.index + dir * 2;
    return next >= 1 && next < this.pages.length;
  }

  show(index) {
    this.index = index;
    this.#place(this.left, this.pages[index - 1], 'verso');
    this.#place(this.right, this.pages[index], 'recto');
    this.applyFocus();
    this.#hook('onPageShown');
  }

  /** A slide has settled: book-specific behaviour for the page now in view. */
  notifyShown() {
    this.#hook('onPageShown');
  }

  /**
   * Narrow screens: the page out of view can be neither clicked nor reached
   * with Tab, and the page corners sit at the edges of the page in view.
   * While the book moves, both pages are left alone.
   */
  applyFocus({ moving = false } = {}) {
    const narrow = this.narrow;
    this.spread.classList.toggle('is-narrow', narrow);
    this.spread.classList.toggle('focus-left', narrow && this.focus === 'left');
    this.spread.classList.toggle('focus-right', narrow && this.focus === 'right');
    this.left.inert = narrow && !moving && this.focus !== 'left';
    this.right.inert = narrow && !moving && this.focus !== 'right';
    this.spread.querySelector('.spread__corner--prev').hidden = !this.canTurn(-1);
    this.spread.querySelector('.spread__corner--next').hidden = !this.canTurn(1);
  }

  /** Book-specific page behaviour (About's writing, Memories' signatures). */
  #hook(name, arg) {
    this.manager.context?.pageHooks?.[this.book.id]?.[name]?.(this, arg);
  }

  #place(slot, page, side) {
    slot.replaceChildren();
    if (!page) return;
    this.#hook('onPagePlaced', page);
    page.classList.remove('page--verso', 'page--recto');
    page.classList.add(`page--${side}`);
    slot.appendChild(page);
  }

  setReveal(p) {
    this.spread.style.display = p <= 0.001 ? 'none' : '';
    // Opacity flattens 3D children, so it is removed once fully visible.
    this.spread.style.opacity = p >= 0.999 ? '' : String(p);
  }

  setInteractive(v) {
    this.interactive = v;
    this.spread.classList.toggle('is-interactive', v);
    this.spread.inert = !v;
  }

  /* ------------------------------------------------------------- turn */

  /**
   * Turn one leaf forwards (dir = 1) or backwards (dir = −1). With `target`,
   * jump straight to that spread (the leaf shows the destination page).
   */
  async turn(dir, target = null) {
    if (this.turning || !dir) return false;
    const to = target ?? this.index + dir * 2;
    if (to < 1 || to >= this.pages.length) return false;

    const reduced = prefersReducedMotion();
    const leaf = document.createElement('div');
    leaf.className = 'leaf';
    leaf.innerHTML = `<div class="leaf__face leaf__face--front"><div class="leaf__shade"></div></div>
                      <div class="leaf__face leaf__face--back"><div class="leaf__shade"></div></div>`;
    const front = leaf.querySelector('.leaf__face--front');
    const back = leaf.querySelector('.leaf__face--back');
    const blank = () => {
      const b = document.createElement('div');
      b.className = `page page--${this.book.id} page--blank page--verso`;
      b.style.width = `${this.pageW}px`;
      b.style.height = `${PAGE_PX_HEIGHT}px`;
      return b;
    };
    const putIn = (face, page, side) => {
      if (!page) return face.prepend(blank());
      this.#hook('onPagePlaced', page);
      page.classList.remove('page--verso', 'page--recto');
      page.classList.add(`page--${side}`);
      face.prepend(page);
    };

    if (dir > 0) {
      putIn(front, this.pages[this.index], 'recto');
      putIn(back, this.pages[to - 1], 'verso');
      this.#place(this.right, this.pages[to], 'recto');
    } else {
      putIn(back, this.pages[this.index - 1], 'verso');
      putIn(front, this.pages[to], 'recto');
      this.#place(this.left, this.pages[to - 1], 'verso');
    }
    this.spread.appendChild(leaf);
    this.spread.classList.add('is-turning');
    this.manager.context?.sound?.('page');

    // The leaf is driven frame by frame rather than by a CSS animation. Inside
    // CSS3DRenderer's camera transform, browsers do not reliably honour
    // backface-visibility, so both faces of the leaf were painted at once and
    // the reverse page showed through mirrored. Here exactly one face is
    // visible at any moment, chosen from the leaf's angle: the front until the
    // leaf stands upright over the gutter, the back after it.
    const frontShade = front.querySelector('.leaf__shade');
    const backShade = back.querySelector('.leaf__shade');
    const from = dir > 0 ? 0 : -180;
    const end = dir > 0 ? -180 : 0;
    const duration = reduced ? 0 : TURN_MS;
    const pose = (t) => {
      const e = easeTurn(t);
      const angle = from + (end - from) * e;
      const lift = 0.8 + 16 * Math.sin(Math.PI * e); // clears the stationary pages
      leaf.style.transform = `translateZ(${lift.toFixed(2)}px) rotateY(${angle.toFixed(3)}deg)`;
      const showFront = angle > -90;
      // Opacity, not visibility: content inside a page (an opened photograph
      // in the About journal) may set visibility: visible on itself, which
      // would override a hidden face; nothing can override opacity: 0.
      front.style.opacity = showFront ? '1' : '0';
      back.style.opacity = showFront ? '0' : '1';
      // Light falls off as the sheet turns away from the window side.
      const tilt = Math.sin(Math.PI * e);
      frontShade.style.opacity = (showFront ? 0.5 * tilt : 0).toFixed(3);
      backShade.style.opacity = (showFront ? 0 : 0.38 * tilt).toFixed(3);
    };
    pose(0);

    let finish;
    const done = new Promise((resolve) => (finish = resolve));
    const turning = { leaf, to, dir, jump: false };
    this.turning = turning;
    const t0 = performance.now();
    const frame = (now) => {
      const t = duration && !turning.jump ? Math.min(1, (now - t0) / duration) : 1;
      pose(t);
      if (t < 1) requestAnimationFrame(frame);
      else finish();
    };
    if (duration) requestAnimationFrame(frame);
    else frame(t0);
    turning.finishNow = () => {
      turning.jump = true;
      pose(1);
      finish();
    };
    await done;
    this.#completeTurn();
    return true;
  }

  #completeTurn() {
    if (!this.turning) return;
    const { leaf, to } = this.turning;
    this.turning = null;
    leaf.remove();
    this.spread.classList.remove('is-turning');
    this.show(to);
  }

  /** Jump to the end of a running turn (e.g. the book is being closed). */
  finishTurn() {
    if (this.turning) {
      this.turning.finishNow();
      this.#completeTurn();
    }
  }

  /* ----------------------------------------------------- pointer/touch */

  #bindPointer() {
    this.spread.addEventListener('click', (e) => {
      const corner = e.target.closest('[data-turn]');
      if (corner) this.manager.turn(Number(corner.dataset.turn));
    });
    // Swipe to turn on touch screens.
    let start = null;
    // (A page may claim the finger for something else, such as aiming the
    // About journal's lamp: context.gestureLock.)
    this.spread.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || this.manager.context?.gestureLock) return;
      start = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    this.spread.addEventListener('pointerup', (e) => {
      if (!start || this.manager.context?.gestureLock) {
        start = null;
        return;
      }
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const quick = performance.now() - start.t < 700;
      start = null;
      if (quick && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) this.manager.turn(dx < 0 ? 1 : -1);
    });
  }
}
