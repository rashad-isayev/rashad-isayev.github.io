import { prefersReducedMotion } from '../core/math.js';

/**
 * Pages that write themselves (About only).
 *
 * After pagination every word of the text is wrapped in a span. Spans add
 * nothing to the layout, so the text is set exactly where it will end up and
 * nothing moves while it appears. A page not yet read starts with its words
 * transparent; once its spread has settled (the book fully open, the page
 * turn finished) the words come in one after another, each fading up like
 * ink soaking into the paper, a short wave running through the lines.
 *
 * Clicking or tapping the pages, or pressing a key, finishes the writing at
 * once. Pages already read are shown complete. With reduced motion the text
 * is simply there.
 */

const WORD_MS = 22; // between the start of one word and the next
const MAX_PAGE_MS = 1900; // a long page writes faster, never slower than this
const FADE_MS = 620; // how long one word takes to soak in

export class PageWriter {
  constructor() {
    this.read = new Set(); // keys of pages already written this visit
    this.ready = false; // the book is open and still
    this.reader = null;
    this.running = new Map(); // page -> timeout
    this.#bindSkip();
  }

  /** Called after pagination: wrap words, mark unread pages. */
  prepare(reader) {
    this.reader = reader;
    reader.pages.forEach((page, i) => {
      page.dataset.writeKey = `${reader.mode}:${i}`;
      const prose = page.querySelectorAll('.about-text');
      if (!prose.length) return;
      prose.forEach(wrapWords);
      page.classList.add('page--writes');
      const done = prefersReducedMotion() || this.read.has(page.dataset.writeKey);
      page.classList.toggle('is-unwritten', !done);
    });
  }

  /** The book finished opening (true) or started closing (false). */
  setReady(ready) {
    this.ready = ready;
    if (!ready) this.finishAll();
    else if (this.reader) this.shown(this.reader);
  }

  /** A spread has settled: write its unread pages, left then right. */
  shown(reader) {
    this.reader = reader;
    // Pages that were mid-writing and have now turned away are finished.
    // visiblePages() gives page numbers, which count from 1.
    const visible = reader.visiblePages().map((n) => reader.pages[n - 1]).filter(Boolean);
    for (const page of [...this.running.keys()]) if (!visible.includes(page)) this.#finish(page);
    if (!this.ready) return;
    let delay = 160;
    for (const page of visible) {
      if (!page.classList.contains('is-unwritten') || this.running.has(page)) continue;
      delay = this.#write(page, delay) + 120;
    }
  }

  finishAll() {
    for (const page of [...this.running.keys()]) this.#finish(page);
  }

  /** Starts writing `page` after `start` ms; returns when it will be done. */
  #write(page, start) {
    const words = page.querySelectorAll('.w');
    const step = Math.min(WORD_MS, MAX_PAGE_MS / Math.max(1, words.length));
    words.forEach((w, i) => (w.style.transitionDelay = `${Math.round(start + i * step)}ms`));
    page.classList.add('is-writing');
    // Next frame, so the delays are in place before the words turn visible.
    requestAnimationFrame(() => page.classList.remove('is-unwritten'));
    const end = start + words.length * step;
    this.running.set(page, setTimeout(() => this.#finish(page, false), end + FADE_MS));
    return end;
  }

  #finish(page, instant = true) {
    clearTimeout(this.running.get(page));
    this.running.delete(page);
    // Skipped or turned away: show the rest at once, without the fade.
    if (instant) {
      page.classList.add('is-instant');
      requestAnimationFrame(() => requestAnimationFrame(() => page.classList.remove('is-instant')));
    }
    page.classList.remove('is-unwritten', 'is-writing');
    for (const w of page.querySelectorAll('.w')) w.style.transitionDelay = '';
    this.read.add(page.dataset.writeKey);
  }

  #bindSkip() {
    const skip = () => {
      if (this.running.size) this.finishAll();
    };
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target.closest?.('.spread')) skip();
      },
      { capture: true }
    );
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift' || e.key === 'Tab') return;
      skip();
    });
  }
}

/** Wraps each word of an element's text in <span class="w">, once. */
function wrapWords(el) {
  if (el.dataset.wrapped) return;
  el.dataset.wrapped = '1';
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = node.textContent.split(/(\s+)/);
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
      else {
        const span = document.createElement('span');
        span.className = 'w';
        span.textContent = part;
        frag.appendChild(span);
      }
    }
    node.replaceWith(frag);
  }
}
