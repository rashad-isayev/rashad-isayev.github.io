import { SITE } from './blocks.js';
import { DATA, loadSignatureChunk } from './store.js';
import { escapeHtml as esc } from './markdown.js';
import { signatureSvg } from '../memories/ink.js';
import { SignaturePad } from '../memories/pad.js';
import { cleanName, cleanStrokes } from '../memories/schema.js';
import { available, submitMark, loadTurnstile } from '../memories/submit.js';
import { MEMORIES } from '../memories/config.js';

/**
 * MEMORIES — Volume V, a guestbook.
 *
 * Visitors leave a drawn mark and a name. Each one is sent as a pull
 * request; once Rashad merges it, the next deployment binds it into this
 * book, in the order marks were approved. Unapproved marks never appear.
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
  const cells = [...page.querySelectorAll('.sig:not([data-inked])')];
  if (!cells.length) return;
  const chunkSize = DATA.memories?.chunk ?? 48;
  for (const btn of cells) btn.dataset.inked = 'pending';
  const indices = cells.map((b) => Number(b.dataset.index));
  const chunks = [...new Set(indices.map((i) => Math.floor(i / chunkSize)))];
  const loaded = await Promise.all(chunks.map((n) => loadSignatureChunk(n)));
  const byId = new Map(loaded.flat().map((s) => [s.id, s.strokes]));
  const all = entries();
  for (const btn of cells) {
    const e = all[Number(btn.dataset.index)];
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
  preview: 'This is how your mark will appear in the book.',
  submitting: 'Sending your mark…',
  sent: 'Your mark has been submitted. It will find its place in this volume once approved.',
  duplicate: 'This mark has already been submitted, and is waiting for approval.',
  invalid: 'This mark could not be accepted. Please check your name and try drawing it again.',
  busy: 'Several marks have just been sent from here. Please try again a little later.',
  failed: 'Your mark could not be sent just now. Nothing was lost: please try again in a moment.',
  unavailable: 'The guestbook is not taking new marks just yet. You can still draw and preview yours.',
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
    <p class="sign-form__note">Any name you are happy to show is fine. Nothing else is asked for: no e-mail, no account.</p>
    <p class="sign-form__note">Please draw a decorative mark, not the signature you use for a bank or on legal papers.</p>
    <label class="consent">
      <input type="checkbox" name="consent">
      <span>I agree that my name and mark will be public: on GitHub as soon as I send them (even if they are never approved), and in this book once approved.</span>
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
  el.dataset.state = available() ? 'ready' : 'unavailable';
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
    <div class="sign-sheet__tools" data-show="preview" hidden>
      <button type="button" class="text-button" data-do="back">Keep drawing</button>
      <button type="button" class="text-button text-button--strong" data-do="send">Submit for approval</button>
    </div>
    <div class="sign-sheet__challenge"></div>
    <p class="sign-sheet__status" role="status" aria-live="polite"></p>`;
  const canvas = el.querySelector('canvas');
  const preview = el.querySelector('.sign-sheet__preview');
  const status = el.querySelector('.sign-sheet__status');
  const toolsDraw = el.querySelector('[data-show=draw]');
  const toolsPreview = el.querySelector('[data-show=preview]');
  const challenge = el.querySelector('.sign-sheet__challenge');
  const pad = new SignaturePad(canvas, { context });
  let token = null;
  let widget = null;

  const say = (key) => (status.textContent = MESSAGES[key] ?? '');
  const setState = (s) => {
    el.dataset.state = s;
    const previewing = ['preview', 'submitting', 'sent', 'duplicate', 'invalid', 'busy', 'failed'].includes(s);
    canvas.hidden = previewing;
    preview.hidden = !previewing;
    toolsDraw.hidden = previewing;
    toolsPreview.hidden = !previewing || s === 'sent' || s === 'duplicate';
    toolsPreview.querySelector('[data-do=send]').disabled = s === 'submitting' || !available();
    pad.disabled = previewing;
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

  pad.addEventListener('start', () => say('drawing'));
  pad.addEventListener('change', () => {
    if (el.dataset.state === 'ready' || el.dataset.state === 'unavailable') say(pad.empty ? (available() ? 'ready' : 'unavailable') : 'drawing');
  });
  el.addEventListener('click', async (e) => {
    const action = e.target.closest('[data-do]')?.dataset.do;
    if (!action) return;
    e.stopPropagation();
    if (action === 'undo') pad.undo();
    if (action === 'clear') pad.clear();
    if (action === 'preview') {
      const c = check();
      if (c.error) return say(c.error);
      preview.replaceChildren(signatureSvg(c.strokes));
      preview.insertAdjacentHTML('beforeend', `<p class="sign-sheet__who">${esc(`${c.first} ${c.last}`)}</p>`);
      setState('preview');
      say(available() ? 'preview' : 'unavailable');
      const ts = available() ? await loadTurnstile() : null;
      if (ts && !widget) {
        widget = ts.render(challenge, {
          sitekey: MEMORIES.TURNSTILE_SITE_KEY,
          appearance: 'interaction-only',
          callback: (t) => (token = t),
          'expired-callback': () => (token = null),
        });
      }
    }
    if (action === 'back') {
      setState(available() ? 'ready' : 'unavailable');
      say(pad.empty ? 'ready' : 'drawing');
    }
    if (action === 'send') {
      const c = check();
      if (c.error) {
        setState('ready');
        return say(c.error);
      }
      if (MEMORIES.TURNSTILE_SITE_KEY && !token) return say('preview');
      setState('submitting');
      say('submitting');
      const result = await submitMark({ ...c, token });
      setState(result.state === 'unavailable' ? 'preview' : result.state);
      say(result.state);
      if (widget != null && window.turnstile) {
        window.turnstile.reset(widget);
        token = null;
      }
      if (result.state === 'sent') state.form && (state.form.consent.checked = false);
      context.announce?.(MESSAGES[result.state]);
    }
  });
  state.update = () => {
    if (el.dataset.state === 'ready' || el.dataset.state === 'unavailable') say(pad.empty ? (available() ? 'ready' : 'unavailable') : 'drawing');
  };
  state.pad = pad;
  say(available() ? 'ready' : 'unavailable');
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
            count ? `${count === 1 ? 'One mark has' : `${count} marks have`} been left so far.` : 'No marks have been left yet. The first page is waiting.'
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
          <p class="title-page__imprint">${SITE.name}</p>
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
