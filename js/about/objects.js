/**
 * The things tucked between the pages of the About journal.
 *
 * Every object is a real <button> (keyboard, touch and screen readers can
 * open it) plus a sibling region with what it reveals. Each kind reveals in
 * a way that suits what it physically is:
 *
 *   photo      flips over to show the handwriting on the back
 *   map        a route draws itself and the pin drops on the destination
 *   envelope   the flap opens and the letter slides out
 *   document   a paper-clipped page slides out of its folder
 *   drawing    an unfinished sketch completes its missing strokes
 *   cards      a stack of index cards fans out
 *   note       a folded note unfolds
 *   fragment   a torn scrap moves into the gap it was torn from
 *   annotation a word in the margin expands into a longer note
 *   glassine   the tissue paper over a pressed leaf is lifted
 *
 * Opening is one-way: the page keeps what was found, so the journal visibly
 * fills up as it is explored.
 */

const VERBS = {
  photo: 'Turn over',
  map: 'Follow',
  envelope: 'Open',
  document: 'Slide out',
  drawing: 'Finish',
  cards: 'Spread out',
  note: 'Unfold',
  fragment: 'Fit back',
  annotation: 'Read',
  glassine: 'Lift the tissue from',
};

const KINDS = {
  photo: (o) => ({
    front: `<span class="photo__frame">${
      o.image?.src
        ? `<img src="${o.image.src}" alt="" width="300" height="225">`
        : `<span class="photo-ph photo__ph" data-todo><span>Photo needed:<br>${o.image?.alt ?? 'a photograph'}</span></span>`
    }</span><span class="photo__corner photo__corner--tl"></span><span class="photo__corner photo__corner--br"></span>`,
    content: `<div class="photo__back"><p class="hand">${o.reveal}</p></div>`,
  }),

  map: (o) => ({
    front: `
      <svg class="map__svg" viewBox="0 0 300 190" aria-hidden="true">
        <path class="map__coast" d="M8 150 C40 120 70 140 92 112 S140 70 170 84 S228 60 262 36 L292 20" />
        <path class="map__coast map__coast--2" d="M30 178 C80 160 120 174 160 150 S240 140 290 118" />
        <g class="map__hatch"><path d="M200 120 l14 -8 M210 128 l14 -8 M220 136 l14 -8" /></g>
        <circle class="map__dot" cx="56" cy="64" r="5" />
        <path class="map__route" d="M56 64 C100 30 150 150 236 96" />
        <g class="map__pin" transform="translate(236 96)"><path d="M0 0 C-9 -12 -9 -22 0 -26 C9 -22 9 -12 0 0 Z" /><circle cy="-18" r="3.2" /></g>
      </svg>
      <span class="map__label map__label--from hand">${o.from}</span>
      <span class="map__label map__label--to hand">${o.to}</span>`,
    content: `<p class="map__note hand">${o.reveal}</p>`,
  }),

  envelope: (o) => ({
    front: `<span class="env__back"></span><span class="env__letter-peek"></span><span class="env__front"><span class="env__to hand">For ${o.to}</span></span><span class="env__flap"></span><span class="env__seal"></span>`,
    content: `<div class="env__letter"><p class="env__salutation hand">Dear reader,</p><p>${o.reveal}</p></div>`,
  }),

  document: (o) => ({
    front: `<span class="doc__folder"></span><span class="doc__paper"><span class="doc__title">${o.title}</span><span class="doc__lines"></span></span><span class="doc__clip"></span><span class="doc__folder-front"></span>`,
    content: `<div class="doc__body"><p class="doc__heading">${o.title}</p><p>${o.reveal}</p></div>`,
  }),

  drawing: (o) => ({
    front: `
      <svg class="sketch" viewBox="0 0 300 200" aria-hidden="true">
        <g class="sketch__done">
          <path d="M40 160 H260" /><path d="M80 160 V112 H220 V160" />
          <path d="M70 46 H230 V112 H70 Z" />
        </g>
        <g class="sketch__todo">
          <path d="M86 60 H214 V100 H86 Z" /><path d="M100 74 H150 M100 86 H180" />
          <path d="M240 160 c0 -20 4 -34 14 -40 c6 10 4 28 -2 40" /><path d="M150 112 V128 M128 128 H172" />
          <path d="M40 60 c10 -20 26 -26 30 -8" />
        </g>
      </svg>`,
    content: `<ul class="sketch__labels hand">${o.labels.map((l, i) => `<li class="sketch__label sketch__label--${i}">${l}</li>`).join('')}</ul><p class="sketch__note hand">${o.reveal}</p>`,
  }),

  cards: (o) => ({
    front: `${o.cards.map((_, i) => `<span class="card card--${i}"><span class="card__rule"></span></span>`).join('')}<span class="cards__band"></span>`,
    content: `<ol class="cards__open">${o.cards.map((c, i) => `<li class="card-open card-open--${i}">${c}</li>`).join('')}</ol><p class="cards__note">${o.reveal}</p>`,
  }),

  note: (o) => ({
    front: `<span class="note__folded"><span class="note__crease"></span><span class="hand note__label">read me</span></span>`,
    content: `<div class="note__sheet"><span class="note__panel note__panel--top"></span><span class="note__panel note__panel--bottom"></span><p class="hand">${o.reveal}</p></div>`,
  }),

  fragment: (o) => ({
    front: `<span class="ticket"><span class="ticket__title">${o.title}</span><span class="ticket__gap"></span></span><span class="ticket__scrap"></span>`,
    content: `<p class="ticket__note">${o.reveal}</p>`,
  }),

  annotation: (o) => ({
    front: `<span class="margin__star">✱</span><span class="margin__word hand">${o.short}</span>`,
    content: `<p class="margin__long hand">${o.reveal}</p>`,
  }),

  glassine: (o) => ({
    front: `
      <svg class="leaf__svg" viewBox="0 0 160 200" aria-hidden="true">
        <path class="leaf__blade" d="M80 186 C30 150 18 80 80 14 C142 80 130 150 80 186 Z" />
        <path class="leaf__vein" d="M80 186 V30 M80 140 L52 112 M80 116 L108 88 M80 92 L56 70 M80 160 L104 136" />
      </svg>
      <span class="glassine__tissue"></span>`,
    content: `<p class="glassine__note hand">${o.reveal}</p>`,
  }),
};

export function buildObject(o, { revealed, onOpen }) {
  const kind = KINDS[o.kind];
  const k = kind(o);
  const el = document.createElement('div');
  el.className = `jobj jobj--${o.kind}`;
  el.dataset.id = o.id;
  el.dataset.name = o.name;
  const contentId = `jobj-${o.id}-${Math.random().toString(36).slice(2, 7)}`;
  el.innerHTML = `
    <button type="button" class="jobj__trigger" aria-expanded="false" aria-controls="${contentId}">
      <span class="visually-hidden">${VERBS[o.kind]} ${o.name}</span>
      <span class="jobj__visual" aria-hidden="true">${k.front}</span>
    </button>
    <div class="jobj__content" id="${contentId}" tabindex="-1">${k.content}</div>`;

  const trigger = el.querySelector('.jobj__trigger');
  if (revealed) setOpen(el, false);
  trigger.addEventListener('click', () => {
    if (!el.classList.contains('is-open')) return onOpen(o, el);
    // A photograph can be turned back and forth once it has been found.
    if (o.kind === 'photo') el.classList.toggle('is-front');
  });
  return el;
}

/** Puts the object in its revealed state; `animate` plays its reveal. */
export function setOpen(el, animate = true) {
  el.classList.toggle('no-anim', !animate);
  el.classList.add('is-open');
  const trigger = el.querySelector('.jobj__trigger');
  trigger.setAttribute('aria-expanded', 'true');
  trigger.querySelector('.visually-hidden').textContent =
    el.classList.contains('jobj--photo') ? `Turn ${el.dataset.name} over again` : `Opened: ${el.dataset.name}`;
  if (!el.classList.contains('jobj--photo')) trigger.tabIndex = -1;
}

/** Small drawings of the five keepsakes (used for the flight and the frames). */
export const KEEPSAKE_SVG = {
  stamp: `<svg viewBox="0 0 48 56" aria-hidden="true"><path class="ks-edge" d="M4 4h40v48H4z"/><rect x="9" y="9" width="30" height="38" fill="#b9573a"/><circle cx="24" cy="24" r="8" fill="#f2d9b0"/><path d="M12 42h24" stroke="#f2d9b0" stroke-width="2"/></svg>`,
  key: `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="16" cy="28" r="10" fill="none" stroke="#b8904f" stroke-width="5"/><path d="M26 28h24M42 28v8M48 28v6" stroke="#b8904f" stroke-width="5" stroke-linecap="round"/></svg>`,
  pin: `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="20" fill="#2f5f6b" stroke="#b8904f" stroke-width="3"/><path d="M28 16l3.5 8 8.5.8-6.4 5.6 2 8.4L28 34.4 20.4 38.8l2-8.4L16 24.8l8.5-.8z" fill="#f1e5c8"/></svg>`,
  ticket: `<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M2 4h60v10a6 6 0 000 12v10H2V26a6 6 0 000-12z" fill="#e7cf8a" stroke="#a1823b" stroke-width="1.5"/><path d="M44 6v28" stroke="#a1823b" stroke-dasharray="3 3"/><path d="M10 14h26M10 22h18" stroke="#7a6127" stroke-width="2"/></svg>`,
  leaf: `<svg viewBox="0 0 48 60" aria-hidden="true"><path d="M24 56C8 44 4 22 24 4c20 18 16 40 0 52z" fill="#8d9b55"/><path d="M24 56V10M24 40l-8-8M24 32l8-8M24 24l-6-6" stroke="#5d6b33" stroke-width="1.5" fill="none"/></svg>`,
};

/**
 * Restrained ink writing: words appear one after another, slightly blurred
 * and pale at first, as if the ink were still settling.
 */
export function inkify(el, { delay = 0, step = 42 } = {}) {
  let i = 0;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const parts = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(part));
          } else {
            const s = document.createElement('span');
            s.className = 'ink-word';
            s.style.animationDelay = `${delay + i++ * step}ms`;
            s.textContent = part;
            frag.appendChild(s);
          }
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    }
  };
  walk(el);
  el.classList.add('is-inking');
  return delay + i * step + 600;
}
