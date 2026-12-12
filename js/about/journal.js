import { JournalState } from './journal-state.js';
import { buildObject, setOpen, inkify, KEEPSAKE_SVG } from './objects.js';
import { prefersReducedMotion } from '../core/math.js';
import { attachInk } from './ink.js';

/**
 * Builds the About journal as composed pages and connects discoveries to
 * their consequences:
 *
 *   open an object ──▶ its fragment is revealed on the object itself
 *                  ├─▶ its paragraph is inked onto the facing page
 *                  ├─▶ a dated milestone appears in the chronology (p. 2)
 *                  ├─▶ a connection note appears once both halves are known
 *                  └─▶ a keepsake flies off to Chapter ∞ and fills a frame
 *   five keepsakes ──▶ the seal on Chapter ∞ can be broken
 *   seal broken     ──▶ the ambitions are written in, ending mid-sentence
 *
 * Effects on pages that are not in view are queued and played the moment
 * the visitor turns to them, so every consequence is actually seen.
 */
let state = null;
const getState = (journal) => (state ??= new JournalState(journal));
/** The journal's discoveries, once the About book has been opened (for the lamp). */
export const journalState = () => state;

/* Fixed page numbers (two pages per chapter after the two opening pages). */
const chapterPage = (i) => 3 + i * 2;
const FINAL_PAGE = (journal) => 3 + journal.chapters.length * 2;

export function buildJournal(journal, context) {
  const st = getState(journal);
  const ctl = new JournalController(journal, st, context);
  context.journal = ctl;
  context.onPageShown = (reader) => {
    if (reader.book.id === 'about') ctl.pageShown(reader);
  };
  // Invisible ink is laid over the finished pages, by page (see ink.js).
  const pageKeys = ['exlibris', 'chronology', ...journal.chapters.flatMap((c) => [c.id, `${c.id}/written`]), 'final', 'ambitions'];
  context.onPaginated = (reader) => {
    if (reader.book.id !== 'about') return;
    reader.pages.forEach((page, i) => attachInk(page, (journal.ink || []).filter((item) => item.page === pageKeys[i])));
  };

  const blocks = [
    { page: 'about about-exlibris', build: () => ctl.exLibris() },
    { page: 'about about-chronology', toc: true, build: () => ctl.chronology() },
  ];
  journal.chapters.forEach((chapter, i) => {
    blocks.push({
      page: 'about about-objects',
      id: chapter.id,
      chapter_entry: { title: chapter.title, kicker: `Chapter ${chapter.numeral}` },
      build: () => ctl.objectsPage(chapter, i),
    });
    blocks.push({ page: 'about about-written', build: () => ctl.writtenPage(chapter, i) });
  });
  blocks.push({
    page: 'about about-final',
    id: 'unwritten',
    chapter_entry: { title: 'Not yet written', kicker: 'Chapter ∞' },
    build: () => ctl.finalPage(),
  });
  blocks.push({ page: 'about about-unwritten', build: () => ctl.unwrittenPage() });
  return blocks;
}

class JournalController {
  constructor(journal, st, context) {
    this.journal = journal;
    this.state = st;
    this.context = context;
    this.reader = null;
    this.refs = { written: new Map(), milestones: new Map(), frames: new Map(), hints: new Map() };
  }

  /* ------------------------------------------------------------ pages */

  exLibris() {
    const st = this.state;
    const el = div('exlibris');
    el.innerHTML = `
      <div class="exlibris__plate">
        <p class="exlibris__ex">Ex libris</p>
        <p class="exlibris__name hand">${this.journal.owner}</p>
      </div>
      <div class="exlibris__howto">
        <p class="journal-intro">This journal is not finished.</p>
        <p class="journal-intro">Things are tucked between its pages: a photograph, a letter, notes. Open them and the story gets written in.</p>
        <p class="journal-intro">One thing in every chapter is a keepsake. Its place is in the last chapter.</p>
        <p class="journal-intro journal-intro--lamp hand">And some of it was written for a different light.</p>
      </div>
      <button type="button" class="ribbon" data-action="read-all">
        <span class="ribbon__label">Read without exploring</span>
      </button>
      <button type="button" class="exlibris__reset" data-action="reset" ${st.progress.found ? '' : 'hidden'}>Start the journal over</button>`;
    el.querySelector('[data-action="read-all"]').addEventListener('click', () => this.readAll());
    el.querySelector('[data-action="reset"]').addEventListener('click', () => this.reset());
    this.refs.reset = el.querySelector('[data-action="reset"]');
    return el;
  }

  chronology() {
    const el = div('chrono');
    const items = this.journal.chapters.map(
      (c, i) => `<li><a href="#/about/${chapterPage(i)}" data-goto="${chapterPage(i)}">
          <span class="chrono__num">${c.numeral}</span><span class="chrono__name">${c.title}</span>
          <span class="contents__dots" aria-hidden="true"></span><span class="chrono__page">${chapterPage(i)}</span></a></li>`
    );
    items.push(`<li><a href="#/about/${FINAL_PAGE(this.journal)}" data-goto="${FINAL_PAGE(this.journal)}">
          <span class="chrono__num">∞</span><span class="chrono__name">Not yet written</span>
          <span class="contents__dots" aria-hidden="true"></span><span class="chrono__page">${FINAL_PAGE(this.journal)}</span></a></li>`);
    el.innerHTML = `
      <h2 class="chrono__title">Contents</h2>
      <ol class="chrono__contents">${items.join('')}</ol>
      <h3 class="chrono__subtitle">Chronology</h3>
      <ol class="chrono__line" aria-label="Chronology, filled in as you explore"></ol>`;
    const line = el.querySelector('.chrono__line');
    for (const o of this.state.objects.filter((x) => x.milestone)) {
      const li = document.createElement('li');
      li.className = 'chrono__item';
      line.appendChild(li);
      this.refs.milestones.set(o.id, li);
      if (this.state.isRevealed(o.id)) this.#fillMilestone(o, li, false);
      else li.innerHTML = `<span class="chrono__blank" aria-label="Not yet discovered"></span>`;
    }
    return el;
  }

  objectsPage(chapter, i) {
    const el = div('jpage');
    el.innerHTML = `
      <header class="jhead">
        <p class="jhead__kicker">Chapter ${chapter.numeral}</p>
        <h2 class="jhead__title">${chapter.title}</h2>
      </header>
      <div class="jobjects"></div>
      <p class="jhint hand" aria-live="polite"></p>`;
    const wrap = el.querySelector('.jobjects');
    chapter.objects.forEach((o, k) => {
      const slot = div(`jslot jslot--${k === 0 ? 'a' : 'b'}`);
      slot.appendChild(
        buildObject({ ...o, chapter: chapter.id }, { revealed: this.state.isRevealed(o.id), onOpen: (obj, objEl) => this.open(obj, objEl) })
      );
      if (o.keepsake) slot.classList.add('has-keepsake');
      wrap.appendChild(slot);
    });
    const hint = el.querySelector('.jhint');
    this.refs.hints.set(chapter.id, { hint, chapter });
    this.#updateHint(chapter);
    return el;
  }

  writtenPage(chapter) {
    const el = div('jwritten');
    el.innerHTML = `<p class="jwritten__numeral">${chapter.numeral}.</p><div class="jwritten__text"></div><div class="jwritten__margin"></div><div class="jwritten__lines" aria-hidden="true"></div>`;
    const text = el.querySelector('.jwritten__text');
    const margin = el.querySelector('.jwritten__margin');
    this.refs.written.set(chapter.id, { text, margin, el });
    for (const o of chapter.objects) {
      if (this.state.isRevealed(o.id)) text.appendChild(this.#paragraph(o, false));
    }
    for (const c of this.journal.connections.filter((x) => x.chapter === chapter.id)) {
      if (this.state.connectionVisible(c)) margin.appendChild(this.#connection(c, false));
    }
    this.#updateWrittenEmpty(chapter.id);
    return el;
  }

  finalPage() {
    const st = this.state;
    const el = div('jfinal');
    el.innerHTML = `
      <header class="jhead">
        <p class="jhead__kicker">Chapter ∞</p>
        <h2 class="jhead__title">Not yet written</h2>
      </header>
      <ul class="frames" aria-label="Keepsakes"></ul>
      <div class="seal-wrap">
        <button type="button" class="seal" aria-describedby="seal-note">
          <span class="visually-hidden">Break the seal</span>
          <span class="seal__half seal__half--l" aria-hidden="true"></span>
          <span class="seal__half seal__half--r" aria-hidden="true"></span>
          <span class="seal__mark" aria-hidden="true">R·I</span>
        </button>
        <p class="seal__note hand" id="seal-note" aria-live="polite"></p>
      </div>`;
    const frames = el.querySelector('.frames');
    for (const key of st.allKeepsakes) {
      const li = document.createElement('li');
      li.className = 'frame';
      li.dataset.keepsake = key;
      li.innerHTML = `<span class="frame__slot">${KEEPSAKE_SVG[key]}</span><span class="frame__name">${this.journal.keepsakes[key]}</span>`;
      if (st.keepsakes.includes(key)) li.classList.add('is-filled');
      frames.appendChild(li);
      this.refs.frames.set(key, li);
    }
    this.refs.seal = el.querySelector('.seal');
    this.refs.sealNote = el.querySelector('.seal__note');
    this.refs.seal.addEventListener('click', () => this.breakSeal());
    this.#updateSeal(false);
    return el;
  }

  unwrittenPage() {
    const el = div('junwritten');
    el.innerHTML = `<div class="junwritten__text"></div><div class="jwritten__lines" aria-hidden="true"></div>`;
    this.refs.unwritten = el.querySelector('.junwritten__text');
    if (this.state.sealBroken) this.#writeAmbitions(false);
    else this.refs.unwritten.innerHTML = `<p class="junwritten__waiting hand">This page is waiting.</p>`;
    return el;
  }

  /* --------------------------------------------------------- actions */

  open(o, el) {
    const st = this.state;
    if (!st.reveal(o.id)) return;
    this.context.sound?.('reveal');
    setOpen(el, true);
    setTimeout(() => el.querySelector('.jobj__content')?.focus({ preventScroll: true }), 650);

    const written = this.refs.written.get(o.chapter);
    if (written) {
      const p = this.#paragraph(o, true);
      written.text.appendChild(p);
      this.#updateWrittenEmpty(o.chapter);
      this.#inkWhenVisible(p, 700);
    }
    const ms = this.refs.milestones.get(o.id);
    if (ms) this.#fillMilestone(o, ms, true);

    for (const c of this.journal.connections) {
      if (c.requires.includes(o.id) && st.connectionVisible(c)) {
        const target = this.refs.written.get(c.chapter);
        if (target) {
          const note = this.#connection(c, true);
          target.margin.appendChild(note);
          this.#inkWhenVisible(note, 1600);
        }
      }
    }

    if (o.keepsake) {
      this.#flyKeepsake(o.keepsake, el);
      const frame = this.refs.frames.get(o.keepsake);
      if (frame) {
        frame.classList.add('is-filled', 'is-pending');
        this.#queue(frame, () => frame.classList.remove('is-pending'));
      }
      this.#updateSeal(true);
    }
    this.#updateHint(this.journal.chapters.find((c) => c.id === o.chapter));
    if (this.refs.reset) this.refs.reset.hidden = false;
  }

  breakSeal() {
    if (!this.state.breakSeal()) {
      this.refs.seal.classList.remove('is-shaking');
      void this.refs.seal.offsetWidth;
      this.refs.seal.classList.add('is-shaking');
      return;
    }
    this.context.sound?.('seal');
    this.refs.seal.closest('.seal-wrap').classList.add('is-broken');
    this.refs.sealNote.textContent = '';
    this.#writeAmbitions(true);
  }

  readAll() {
    this.state.revealAll();
    this.reader?.remount(this.reader.mode);
  }

  reset() {
    this.state.reset();
    this.reader?.remount(this.reader.mode);
  }

  /* ------------------------------------------------ reader integration */

  pageShown(reader) {
    this.reader = reader;
    for (const page of reader.spread.querySelectorAll('.spread__slot > .page')) {
      for (const el of page.querySelectorAll('.is-pending')) this.#play(el);
    }
  }

  /* --------------------------------------------------------- helpers */

  #paragraph(o, pending) {
    const p = document.createElement('p');
    p.className = 'jwritten__para';
    p.dataset.from = o.id;
    p.innerHTML = o.written;
    if (pending) p.classList.add('is-hidden');
    return p;
  }

  #connection(c, pending) {
    const n = document.createElement('p');
    n.className = 'jconnection hand';
    n.innerHTML = `<span class="jconnection__arrow" aria-hidden="true">↳</span> ${c.note}`;
    if (pending) n.classList.add('is-hidden');
    return n;
  }

  #fillMilestone(o, li, animate) {
    li.innerHTML = `<span class="chrono__dot"></span><span class="chrono__when hand">${o.milestone.when}</span><span class="chrono__what hand">${o.milestone.what}</span>`;
    li.classList.add('is-filled');
    if (animate) {
      li.classList.add('is-hidden');
      this.#inkWhenVisible(li, 300);
    }
  }

  /** Ink the element now if its page is on screen, otherwise when it is. */
  #inkWhenVisible(el, delay = 0) {
    el.classList.add('is-pending');
    el._play = () => {
      el.classList.remove('is-hidden');
      inkify(el, { delay });
    };
    if (el.isConnected && el.closest('.spread__slot')) this.#play(el);
  }

  #queue(el, fn) {
    el._play = fn;
    if (el.isConnected && el.closest('.spread__slot')) this.#play(el);
  }

  #play(el) {
    el.classList.remove('is-pending');
    const fn = el._play;
    el._play = null;
    fn?.();
  }

  #updateWrittenEmpty(chapterId) {
    const w = this.refs.written.get(chapterId);
    if (w) w.el.classList.toggle('is-empty', w.text.childElementCount === 0);
  }

  #updateHint(chapter) {
    const ref = this.refs.hints.get(chapter.id);
    if (!ref) return;
    const left = chapter.objects.filter((o) => !this.state.isRevealed(o.id)).length;
    ref.hint.textContent =
      left === 0 ? 'Nothing else is tucked in here.' : left === 1 ? 'One more thing is tucked in here.' : 'Two things are tucked in here.';
  }

  #updateSeal(animate) {
    const st = this.state;
    const { seal, sealNote } = this.refs;
    if (!seal) return;
    const wrap = seal.closest('.seal-wrap');
    wrap.classList.toggle('is-broken', st.sealBroken);
    wrap.classList.toggle('is-ready', st.canBreakSeal && !st.sealBroken);
    seal.disabled = st.sealBroken;
    const missing = st.allKeepsakes.length - st.keepsakes.length;
    const text = st.sealBroken
      ? ''
      : missing === 0
        ? 'Everything is here. Break the seal.'
        : `${missing} keepsake${missing === 1 ? '' : 's'} still missing.`;
    sealNote.textContent = text;
    if (animate && missing === 0) this.#queue(wrap, () => wrap.classList.add('is-calling'));
  }

  #writeAmbitions(animate) {
    const box = this.refs.unwritten;
    if (!box) return;
    box.innerHTML = `
      ${this.journal.ambitions.map((a) => `<p class="junwritten__para">${a}</p>`).join('')}
      <p class="junwritten__para junwritten__last">${this.journal.unfinished}<span class="pen" aria-hidden="true"></span></p>
      <p class="visually-hidden">The rest of this page is still being written.</p>`;
    if (animate) {
      box.classList.add('is-hidden');
      this.#inkWhenVisible(box, 900);
    }
  }

  /** A keepsake lifts off the object and slips out at the fore-edge. */
  #flyKeepsake(key, objEl) {
    const spread = objEl.closest('.spread');
    if (!spread) return;
    this.context.announce?.(`Found ${this.journal.keepsakes[key]}. It has been placed in the last chapter.`);
    const note = document.createElement('p');
    note.className = 'keepsake-note hand';
    note.textContent = `${this.journal.keepsakes[key]}, tucked into the last chapter →`;
    objEl.closest('.jpage')?.appendChild(note);
    if (prefersReducedMotion()) return;
    const ks = document.createElement('div');
    ks.className = 'keepsake-flight';
    ks.innerHTML = KEEPSAKE_SVG[key];
    const { x, y } = offsetWithin(objEl, spread);
    ks.style.left = `${x + objEl.offsetWidth / 2 - 28}px`;
    ks.style.top = `${y + objEl.offsetHeight / 2 - 28}px`;
    spread.appendChild(ks);
    const dx = spread.offsetWidth + 60 - (x + objEl.offsetWidth / 2);
    const anim = ks.animate(
      [
        { transform: 'translate(0,0) scale(0.4) rotate(0deg)', opacity: 0 },
        { transform: 'translate(0,-46px) scale(1.15) rotate(-8deg)', opacity: 1, offset: 0.3 },
        { transform: 'translate(0,-46px) scale(1.1) rotate(-6deg)', opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, -10px) scale(0.6) rotate(24deg)`, opacity: 0 },
      ],
      { duration: 2000, delay: 500, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'both' }
    );
    anim.finished.then(() => ks.remove()).catch(() => ks.remove());
  }
}

function div(className) {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

/** Position of el in the (untransformed) coordinate space of ancestor. */
function offsetWithin(el, ancestor) {
  let x = 0;
  let y = 0;
  let node = el;
  while (node && node !== ancestor) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent;
  }
  return { x, y };
}

/* ======================================================================== */

/** The whole autobiography as plain, linear text (no discovering needed). */
export function renderJournalPlain(journal) {
  const el = document.createElement('div');
  el.className = 'plain-journal';
  const milestones = journal.chapters.flatMap((c) => c.objects.filter((o) => o.milestone).map((o) => o.milestone));
  el.innerHTML = `
    <p><em>In the bookshelf version this is a journal to explore; here everything is open.</em></p>
    ${journal.chapters
      .map(
        (c) => `
      <h3 class="plain__chapter"><span class="plain__kicker">Chapter ${c.numeral}</span>${c.title}</h3>
      ${c.objects.map((o) => `<p>${o.written}</p><p class="plain-journal__fragment">${o.reveal}</p>`).join('')}
      ${journal.connections.filter((x) => x.chapter === c.id).map((x) => `<p class="plain-journal__fragment">${x.note}</p>`).join('')}`
      )
      .join('')}
    ${(journal.ink || []).length ? `<h3 class="plain__chapter"><span class="plain__kicker">Under the lamp</span>Written in invisible ink</h3>
    <ul>${journal.ink.map((i) => `<li>${i.text}</li>`).join('')}</ul>` : ''}
    <h3 class="plain__chapter"><span class="plain__kicker">Chronology</span>Milestones</h3>
    <ul>${milestones.map((m) => `<li>${m.when} — ${m.what}</li>`).join('')}</ul>
    <h3 class="plain__chapter"><span class="plain__kicker">Chapter ∞</span>Not yet written</h3>
    ${journal.ambitions.map((a) => `<p>${a}</p>`).join('')}
    <p>${journal.unfinished}…</p>`;
  return el;
}
