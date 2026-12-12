/**
 * Invisible ink in the About book.
 *
 * A page can carry writing that only the ultraviolet flashlight shows
 * (content: ABOUT.ink in js/content/about.js). It lives in a layer over
 * the page, `.uv`, that is normally not drawn at all. While the lamp is lit
 * and aimed at the page, the layer is shown through an elliptical "lens"
 * the size and shape of the beam's footprint, with a soft edge: only what
 * lies inside the light can be read, a sentence half in the beam is half
 * legible, and when the beam moves on the writing is gone again.
 *
 * The lens is rotated to the footprint's angle; the writing inside it is
 * counter-rotated so it stays exactly where it is on the paper.
 *
 * The ink stays in the document for screen readers ("written in invisible
 * ink: …"), and the plain-text version lists it, so nothing essential ever
 * depends on finding it.
 */

/** A small original mark: an eye with three rays. It recurs where ink has been used. */
export const LAMP_MARK = `<svg viewBox="0 0 24 16" aria-hidden="true"><path d="M2 9c3-4 7-6 10-6s7 2 10 6c-3 4-7 6-10 6S5 13 2 9z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="12" cy="9" r="2.6" fill="currentColor"/><path d="M15.5 1.5l1.2-1.3M18.5 3l1.7-.9M20.8 5.4l1.8-.3" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg>`;

/**
 * Adds the ink layer to a page. `items` are the ABOUT.ink entries whose gap
 * (a `.ink-slot` left in the text after their paragraph) is on this page.
 */
export function attachInk(page, items) {
  page.querySelector(':scope > .uv')?.remove();
  page.querySelector(':scope > .lamp-cue')?.remove();
  if (!items.length) return;
  const uv = document.createElement('div');
  uv.className = 'uv';
  uv.innerHTML = `<div class="uv__lens"><div class="uv__ink"></div></div>`;
  const ink = uv.querySelector('.uv__ink');
  for (const item of items) {
    const el = document.createElement('div');
    el.className = `ink ink--${item.style ?? 'hand'}`;
    el.dataset.ink = item.id;
    el.dataset.indent = item.indent ?? 0;
    if (item.rotate) el.style.rotate = `${item.rotate}deg`;
    el.innerHTML = `<span class="visually-hidden">Written in invisible ink: </span>${item.text}`;
    ink.appendChild(el);
  }
  page.appendChild(uv);
  // The only sign in ordinary light: a small mark, faint in the foot margin.
  const cue = document.createElement('span');
  cue.className = 'lamp-cue';
  cue.setAttribute('aria-hidden', 'true');
  cue.innerHTML = LAMP_MARK;
  page.appendChild(cue);
}

/** Lays each note over the gap its paragraph left for it. */
function placeInk(page, ink) {
  for (const el of ink.children) {
    const slot = page.querySelector(`[data-ink-slot="${el.dataset.ink}"]`);
    if (!slot) continue;
    let x = 0;
    let y = 0;
    for (let n = slot; n && n !== page; n = n.offsetParent) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    const indent = Number(el.dataset.indent) * slot.offsetWidth;
    el.style.left = `${x + indent}px`;
    el.style.width = `${slot.offsetWidth - indent}px`;
    el.style.top = `${y + Math.max(0, (slot.offsetHeight - el.offsetHeight) / 2)}px`; // centred in the gap
  }
}

/**
 * Which notes the visitor has read under the lamp. Remembered between visits
 * (the writing itself is never shown without the lamp).
 */
const FOUND_KEY = 'rashad-library:about:ink';
export const inkMemory = {
  found: new Set(safeRead()),
  find(id) {
    if (this.found.has(id)) return false;
    this.found.add(id);
    try {
      localStorage.setItem(FOUND_KEY, JSON.stringify([...this.found]));
    } catch {}
    return true;
  },
};
function safeRead() {
  try {
    return JSON.parse(localStorage.getItem(FOUND_KEY) || '[]');
  } catch {
    return [];
  }
}

/**
 * Shows the ink layers of the visible pages through the beam.
 * @param {HTMLElement[]} pages   the visible page elements, with their offset in the spread
 * @param {object|null} beam      { x, y, rx, ry, angle, power } in spread pixels, or null
 * @returns {Array<{id, coverage}>} how much of each ink item is in the core of the light
 */
export function lightInk(pages, beam) {
  const lit = [];
  for (const { page, left } of pages) {
    const uv = page.querySelector(':scope > .uv');
    if (!uv) continue;
    if (!beam || beam.power < 0.01) {
      if (uv.style.display !== 'none') uv.style.display = 'none';
      continue;
    }
    const pw = page.offsetWidth;
    const ph = page.offsetHeight;
    const cx = beam.x - left;
    const cy = beam.y;
    const reach = Math.max(beam.rx, beam.ry) * 1.7;
    if (cx < -reach || cx > pw + reach || cy < -reach || cy > ph + reach) {
      if (uv.style.display !== 'none') uv.style.display = 'none';
      continue;
    }
    if (uv.style.display !== 'block') {
      uv.style.display = 'block';
      placeInk(page, uv.querySelector('.uv__ink'));
    }
    const { rx, ry, angle } = beam;
    const lens = uv.firstElementChild;
    const ink = lens.firstElementChild;
    lens.style.opacity = beam.power.toFixed(3);
    const place = (el, sx, sy) =>
      (el.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) rotate(${angle.toFixed(4)}rad) translate(${(-rx * sx).toFixed(1)}px,${(-ry * sy).toFixed(1)}px)`);
    lens.style.width = `${(2 * rx).toFixed(1)}px`;
    lens.style.height = `${(2 * ry).toFixed(1)}px`;
    place(lens, 1, 1);
    ink.style.width = `${pw}px`;
    ink.style.height = `${ph}px`;
    ink.style.transform = `translate(${rx.toFixed(1)}px,${ry.toFixed(1)}px) rotate(${(-angle).toFixed(4)}rad) translate(${(-cx).toFixed(1)}px,${(-cy).toFixed(1)}px)`;

    // Which writing is properly in the light (sampled over each item's box).
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const el of ink.children) {
      const x0 = el.offsetLeft;
      const y0 = el.offsetTop;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      let inside = 0;
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 3; j++) {
          const dx = x0 + ((i + 0.5) / 5) * w - cx;
          const dy = y0 + ((j + 0.5) / 3) * h - cy;
          const u = (dx * cos + dy * sin) / rx;
          const v = (-dx * sin + dy * cos) / ry;
          if (u * u + v * v < 0.5) inside++;
        }
      }
      lit.push({ id: el.dataset.ink, coverage: (inside / 15) * beam.power });
    }
  }
  return lit;
}

/** Hides every ink layer at once (lamp off, page turning, book closing). */
export function hideInk(root) {
  for (const uv of root.querySelectorAll('.uv')) uv.style.display = 'none';
}
