import { SITE } from './blocks.js';
import { DATA, FAILED, loadSignatureChunk } from './store.js';
import { escapeHtml as esc } from './markdown.js';
import { signatureSvg } from '../memories/ink.js';
import { SignaturePad } from '../memories/pad.js';
import { cleanName, cleanStrokes } from '../memories/schema.js';
import { prepareSubmission, copyText } from '../memories/submit.js';

/**
 * MEMORIES — Volume V, a guestbook.
 *
 * Visitors leave a drawn mark and a name. They send it as a GitHub issue,
 * which a GitHub Action turns into a pull request; once Rashad merges it,
 * the next deployment binds it into this book, in the order marks were
 * approved. Unapproved marks never appear.
 *
 * Signature pages hold 3 × 6 marks on a two-page spread and 2 × 5 on a
 * phone. The order never changes with the layout, only where the page
 * breaks fall. Strokes are fetched in small chunks as pages come into view,
 * so the book stays light however many marks it holds.
 */
export const INTRO = {
  over: 'Volume V',
  title: 'Memories',
  line: 'Leave a little trace of your visit.',
  // Proposed wording; replace freely.
  welcome:
    'This volume belongs to those who have passed through this library. Leave a mark of your visit, and perhaps it will find its place among these pages.',
};

const GRID_DOUBLE = { cols: 3, rows: 6 };
const GRID_SINGLE = { cols: 2, rows: 5 };
const entries = () => DATA.memories?.entries ?? [];
const fullName = (e) => `${e.first} ${e.last}`;

/* ------------------------------------------------------------ marks */

/** A small, steady irregularity for each mark, from its id. */
function jitter(id) {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = (shift) => (((h >>> shift) & 255) / 255) * 2 - 1;
  return { x: r(0) * 7, y: r(8) * 5, rot: r(16) * 2.6 };
}

function signaturePage(list, offset, grid, { isLast }) {
  const wrap = document.createElement('div');
  wrap.className = 'marks';
  wrap.style.setProperty('--cols', grid.cols);
  wrap.style.setProperty('--rows', grid.rows);
  const ol = document.createElement('ol');
  ol.className = 'marks__grid';
  ol.setAttribute('aria-label', `Marks ${offset + 1} to ${offset + list.length}`);
  ol.start = offset + 1;
  list.forEach((e, k) => {
    const li = document.createElement('li');
    li.className = 'marks__cell';
    const j = jitter(e.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sig';
    btn.dataset.index = String(offset + k);
    btn.style.setProperty('--jx', `${j.x.toFixed(1)}px`);
    btn.style.setProperty('--jy', `${j.y.toFixed(1)}px`);
    btn.style.setProperty('--jr', `${j.rot.toFixed(2)}deg`);
    btn.setAttribute('aria-label', `Mark left by ${fullName(e)}`);
    const name = document.createElement('span');
    name.className = 'sig__name';
    name.setAttribute('aria-hidden', 'true');
    name.textContent = fullName(e);
    btn.appendChild(name);
    li.appendChild(btn);
    ol.appendChild(li);
  });
  wrap.appendChild(ol);
  if (isLast) wrap.insertAdjacentHTML('beforeend', `<p class="marks__more"><a href="#/memories/sign" data-goto-sign>Leave your mark</a></p>`);
  // Tapping a mark shows its name; tapping elsewhere hides it again.
  ol.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.sig');
    for (const other of ol.querySelectorAll('.sig.is-named')) if (other !== btn) other.classList.remove('is-named');
    btn?.classList.toggle('is-named');
  });
  return wrap;
}

/** Puts the ink into a page's marks, fetching their strokes if needed. */
async function fill(page) {
  const cells = [...page.querySelectorAll('.sig:not([data-inked]), .sig[data-inked="failed"]')];
  if (!cells.length) return;
  const chunkSize = DATA.memories?.chunk ?? 48;
  for (const btn of cells) btn.dataset.inked = 'pending';
  const indices = cells.map((b) => Number(b.dataset.index));
  const chunks = [...new Set(indices.map((i) => Math.floor(i / chunkSize)))];
  const loaded = await Promise.all(chunks.map((n) => loadSignatureChunk(n)));
  const failed = new Set(chunks.filter((n, i) => loaded[i] === null));
  const byId = new Map(loaded.flatMap((d) => d ?? []).map((s) => [s.id, s.strokes]));
  const all = entries();
  for (const btn of cells) {
    const i = Number(btn.dataset.index);
    if (failed.has(Math.floor(i / chunkSize))) {
      btn.dataset.inked = 'failed'; // tried again when the page is next shown
      continue;
    }
    const e = all[i];
    const strokes = e && byId.get(e.id);
    const check = strokes && cleanStrokes(strokes);
    if (!check || check.error) {
      btn.dataset.inked = 'missing';
      continue;
    }
    btn.prepend(signatureSvg(check.strokes));
    btn.dataset.inked = 'yes';
  }
}

/* ---------------------------------------------------------- signing */

const MESSAGES = {
  ready: 'Draw your mark on the sheet above.',
  drawing: '',
  preview:
    'This is how your mark will appear in the book. Submitting opens GitHub in a new tab, where you send it with a GitHub account.',
  handoff: 'Complete your submission on GitHub. Your mark will appear in this volume once approved.',
  long: 'Your mark is too detailed to travel in a link, so it will be copied instead, ready to paste on GitHub.',
  copied:
    'Your mark has been copied. On GitHub, replace the text in the description box with it, then submit the issue. Your mark will appear in this volume once approved.',
  'copy-failed':
    'Your mark could not be copied automatically. Select all of the text below, copy it, and paste it over the text in the description box on GitHub.',
  name: 'Please write a first name and a surname, in letters only.',
  consent: 'Please tick the box to agree that your name and mark may be shown publicly.',
  empty: 'The sheet is still blank. Draw a mark first.',
};

/** The left page of the signing spread: who is signing, and on what terms. */
function signForm(state) {
  const el = document.createElement('div');
  el.className = 'sign-form';
  el.innerHTML = `
    <header class="chapter-head"><p class="chapter-head__kicker">The guestbook</p><h2 class="chapter-head__title">Leave your mark</h2></header>
    <p class="sign-form__lead">Write your name, then draw a small mark of your visit on the facing page: a flourish, an initial, a drawing, a signature of your own making.</p>
    <div class="sign-form__fields">
      <label class="field"><span class="field__label">First name</span>
        <input class="field__input" name="first" autocomplete="given-name" maxlength="40" spellcheck="false" required></label>
      <label class="field"><span class="field__label">Surname</span>
        <input class="field__input" name="last" autocomplete="family-name" maxlength="40" spellcheck="false" required></label>
    </div>
    <p class="sign-form__note">Any name you are happy to show will do. Marks are sent through GitHub, so you will need a GitHub account; nothing else is asked for. Please draw a decorative mark, not the signature you use at a bank or on legal papers.</p>
    <label class="consent">
      <input type="checkbox" name="consent">
      <span>I agree that my name and mark will be public: on GitHub as soon as I send them, where they stay even if declined or later removed, and in this book once approved.</span>
    </label>`;
  const first = el.querySelector('[name=first]');
  const last = el.querySelector('[name=last]');
  const consent = el.querySelector('[name=consent]');
  for (const input of [first, last]) {
    input.addEventListener('keydown', (e) => e.key !== 'Escape' && e.stopPropagation());
    input.addEventListener('input', () => state.update());
  }
  consent.addEventListener('change', () => state.update());
  state.form = { first, last, consent };
  return el;
}

/** The right page: the sheet to draw on, and what happens next. */
function signSheet(state, context) {
  const el = document.createElement('div');
  el.className = 'sign-sheet';
  el.dataset.state = 'ready';
  el.innerHTML = `
    <div class="sign-sheet__paper">
      <canvas class="sign-sheet__pad" aria-label="Drawing sheet for your mark. Draw with a mouse, finger or stylus."></canvas>
      <div class="sign-sheet__preview" hidden></div>
      <span class="sign-sheet__line" aria-hidden="true"></span>
    </div>
    <div class="sign-sheet__tools" data-show="draw">
      <button type="button" class="text-button" data-do="undo">Undo the last stroke</button>
      <button type="button" class="text-button" data-do="clear">Clear</button>
      <button type="button" class="text-button text-button--strong" data-do="preview">Preview</button>
    </div>
    <div class="sign-sheet__tools" data-show="send" hidden>
      <button type="button" class="text-button" data-do="back">Keep drawing</button>
      <a class="text-button text-button--strong" data-do="open" target="_blank" rel="noopener">Submit for approval</a>
      <button type="button" class="text-button text-button--strong" data-do="copy">Submit for approval</button>
    </div>
    <p class="sign-sheet__status" role="status" aria-live="polite"></p>
    <textarea class="sign-sheet__copy" readonly hidden aria-label="Your submission, to copy and paste on GitHub"></textarea>`;
  const canvas = el.querySelector('canvas');
  const preview = el.querySelector('.sign-sheet__preview');
  const status = el.querySelector('.sign-sheet__status');
  const toolsDraw = el.querySelector('[data-show=draw]');
  const toolsSend = el.querySelector('[data-show=send]');
  const open = toolsSend.querySelector('[data-do=open]');
  const copy = toolsSend.querySelector('[data-do=copy]');
  const area = el.querySelector('.sign-sheet__copy');
  const pad = new SignaturePad(canvas, { context });
  let prepared = null;

  const say = (key) => (status.textContent = MESSAGES[key] ?? '');
  // ready: drawing · preview: the finished mark, ready to send · handoff:
  // GitHub was opened with the mark filled in · copied / copy-failed: the
  // mark was too long for a link and travels by copy and paste.
  const setState = (s) => {
    el.dataset.state = s;
    const drawing = s === 'ready';
    canvas.hidden = !drawing;
    preview.hidden = drawing;
    toolsDraw.hidden = !drawing;
    toolsSend.hidden = drawing;
    pad.disabled = !drawing;
    const handedOff = s === 'handoff' || s === 'copied' || s === 'copy-failed';
    const viaLink = Boolean(prepared?.url);
    open.hidden = !(viaLink || handedOff);
    copy.hidden = viaLink || handedOff;
    if (prepared) open.href = viaLink ? prepared.url : prepared.blankUrl;
    open.textContent = handedOff ? 'Open GitHub again' : 'Submit for approval';
    if (handedOff && !viaLink) open.textContent = 'Open GitHub';
    area.hidden = s !== 'copy-failed';
  };
  const check = () => {
    const first = cleanName(state.form?.first.value ?? '');
    const last = cleanName(state.form?.last.value ?? '');
    if (!first || !last) return { error: 'name' };
    if (!state.form.consent.checked) return { error: 'consent' };
    const s = cleanStrokes(pad.strokes);
    if (s.error) return { error: 'empty' };
    return { first, last, strokes: s.strokes };
  };
  const toPreview = (c) => {
    prepared = prepareSubmission(c);
    preview.replaceChildren(signatureSvg(c.strokes));
    preview.insertAdjacentHTML('beforeend', `<p class="sign-sheet__who">${esc(`${c.first} ${c.last}`)}</p>`);
    setState('preview');
    say(prepared.url ? 'preview' : 'long');
  };

  pad.addEventListener('start', () => say('drawing'));
  pad.addEventListener('change', () => el.dataset.state === 'ready' && say(pad.empty ? 'ready' : 'drawing'));
  area.addEventListener('keydown', (e) => e.key !== 'Escape' && e.stopPropagation());
  area.addEventListener('focus', () => area.select());
  el.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-do]')?.dataset.do;
    if (!action) return;
    e.stopPropagation();
    if (action === 'undo') pad.undo();
    if (action === 'clear') pad.clear();
    if (action === 'preview') {
      const c = check();
      if (c.error) return say(c.error);
      toPreview(c);
    }
    if (action === 'back') {
      setState('ready');
      say(pad.empty ? 'ready' : 'drawing');
    }
    if (action === 'open') {
      // The link itself opens GitHub in a new tab; the page only notes it.
      // After a copy, it is the plain "new issue" page and needs nothing.
      if (el.dataset.state === 'copied' || el.dataset.state === 'copy-failed') return;
      const c = check();
      if (c.error) {
        e.preventDefault();
        setState('ready');
        return say(c.error);
      }
      // Built again from the form as it is now, in case the name changed.
      prepared = prepareSubmission(c);
      if (!prepared.url) {
        e.preventDefault();
        setState('preview');
        return say('long');
      }
      open.href = prepared.url;
      setState('handoff');
      say('handoff');
      context.announce?.(MESSAGES.handoff);
    }
    if (action === 'copy') {
      const c = check();
      if (c.error) {
        setState('ready');
        return say(c.error);
      }
      prepared = prepareSubmission(c);
      area.value = prepared.body;
      if (await copyText(prepared.body)) {
        setState('copied');
        say('copied');
        const tab = window.open(prepared.blankUrl, '_blank');
        if (tab) tab.opener = null;
      } else {
        setState('copy-failed');
        say('copy-failed');
        area.focus();
      }
      context.announce?.(status.textContent);
    }
  });
  state.update = () => {
    if (el.dataset.state === 'ready') say(pad.empty ? 'ready' : 'drawing');
  };
  state.pad = pad;
  say('ready');
  return el;
}

/* ------------------------------------------------------------- book */

function buildMemories(context, { mode = 'double' } = {}) {
  const list = entries();
  const grid = mode === 'single' ? GRID_SINGLE : GRID_DOUBLE;
  const per = grid.cols * grid.rows;
  const state = { update() {} };

  context.pageHooks.memories = {
    onPagePlaced(reader, page) {
      fill(page);
    },
    onPageShown(reader) {
      // Size the drawing sheet once it is really on the page.
      if (reader.pages.some((p) => p.isConnected && p.querySelector('canvas'))) state.pad?.resize();
    },
  };

  const count = list.length;
  const blocks = [
    {
      page: 'memories-intro',
      html: `
        <div class="memories-intro">
          <p class="memories-intro__text">${INTRO.welcome}</p>
          <p class="memories-intro__count">${
            FAILED.has('memories')
              ? 'The marks could not be fetched just now. They will be bound in when this book is opened again.'
              : count
                ? `${count === 1 ? 'One mark has' : `${count} marks have`} been left so far.`
                : 'No marks have been left yet. The first page is waiting.'
          }</p>
          <p class="memories-intro__link"><a href="#/memories/sign" data-goto-sign>Leave your mark</a></p>
        </div>`,
    },
    {
      page: 'title',
      html: `
        <div class="title-page">
          <p class="title-page__over">${INTRO.over}</p>
          <h1 class="title-page__name">${INTRO.title}</h1>
          <p class="title-page__line">${INTRO.line}</p>
          <div class="title-page__rule" aria-hidden="true"></div>
          <p class="title-page__imprint">${SITE.name}<br>A Personal Collection</p>
        </div>`,
    },
  ];
  const pages = Math.ceil(count / per);
  for (let n = 0; n < pages; n++) {
    const slice = list.slice(n * per, (n + 1) * per);
    blocks.push({
      page: 'marks',
      id: n === 0 ? 'marks' : undefined,
      build: () => signaturePage(slice, n * per, grid, { isLast: n === pages - 1 }),
    });
  }
  // The signing spread opens on a left-hand page, so its two halves face
  // each other.
  if ((2 + pages) % 2 === 1) blocks.push({ blank: true }); // the signing spread opens on a left page
  blocks.push({ page: 'sign', id: 'sign', build: () => signForm(state) });
  blocks.push({ page: 'sign-sheet', build: () => signSheet(state, context) });
  return blocks;
}

function plainMemories() {
  const el = document.createElement('div');
  const list = entries();
  el.innerHTML = `
    <p class="plain__line"><em>${INTRO.line}</em></p>
    <p>${INTRO.welcome}</p>
    ${
      list.length
        ? `<p>Marks have been left by:</p><ol class="plain__names">${list.map((e) => `<li>${esc(fullName(e))}</li>`).join('')}</ol>`
        : '<p>No marks have been left yet.</p>'
    }
    <p>Leaving a mark means drawing it, which is done in the book itself: <a href="#/memories/sign">open Memories at the signing page</a>.</p>`;
  return el;
}

export default {
  id: 'memories',
  title: 'Memories',
  blocks: buildMemories,
  plain: plainMemories,
};
