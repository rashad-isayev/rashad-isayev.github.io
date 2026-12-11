import { Spring, clamp, prefersReducedMotion } from '../core/math.js';
import { applyPose, computeReadingPose, phaseName } from './choreography.js';

/**
 * Interaction state machine for the books.
 *
 *   idle ──open──▶ opening ──(t=1)──▶ open ──close──▶ closing ──(t=0)──▶ idle
 *                    ▲  │                                  │  ▲
 *                    │  └──────────── close ───────────────┘  │
 *                    └───────────────── open (same book) ─────┘
 *
 * Only one book is ever "active". Requests that do not fit the current state
 * are either ignored (a second click while a book flies) or turned into a
 * graceful reversal (Escape halfway through opening simply plays it back).
 * Asking for a different book while one is out queues it: the current book is
 * put back first, then the next one is taken down.
 *
 * Hover is separate: every book has its own spring (0 = resting, 1 = slid
 * forward), and hovering is only accepted while the state is idle.
 */
const OPEN_SECONDS = 2.5;
const CLOSE_SECONDS = 1.9;

export class BookController extends EventTarget {
  constructor({ books, rig, stage, onFrame }) {
    super();
    this.books = books; // Map id → BookModel
    this.rig = rig;
    this.stage = stage;
    this.onFrame = onFrame;

    this.state = 'idle';
    this.active = null;
    this.t = 0;
    this.direction = 0;
    this.queued = null;
    this.speed = 1;
    this.hovered = null;
    this.single = false;
    this.reading = null;
    this.hover = new Map([...books.keys()].map((id) => [id, new Spring(0, 0.12)]));
  }

  get phase() {
    return phaseName(this.t, this.direction);
  }

  /* -------------------------------------------------------------- hover */

  setHovered(id) {
    if (this.state !== 'idle') id = null;
    if (id === this.hovered) return;
    if (this.hovered) this.hover.get(this.hovered).target = 0;
    this.hovered = id;
    if (id) this.hover.get(id).target = 1;
    this.#emit('hover', { id });
  }

  /* --------------------------------------------------------- open/close */

  open(id, { instant = false } = {}) {
    const book = this.books.get(id);
    if (!book) return;

    if (this.state === 'idle') {
      this.setHovered(null);
      this.active = book;
      this.queued = null;
      this.#layoutReading();
      this.#go('opening', +1, instant);
      return;
    }
    if (this.active === book) {
      if (this.state === 'closing') this.#go('opening', +1);
      this.queued = null;
      return;
    }
    // Another book is out: put it back first.
    this.queued = id;
    this.close();
  }

  close() {
    if (this.state === 'opening' || this.state === 'open') {
      this.#go('closing', -1);
    }
  }

  /** Recompute where the open book hangs (after a resize or mode change). */
  relayout() {
    if (!this.active) return;
    this.#layoutReading();
    this.#pose();
  }

  #layoutReading() {
    const size = this.stage.size;
    const book = this.active;
    const navPx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 52;
    const opts = { navPx, footerPx: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--footer-h')) || 30 };
    // Two pages side by side unless that makes the text too small to read.
    let pose = computeReadingPose(book, this.rig, size, { ...opts, single: false });
    const textPx = (18 * pose.pxPerCm * book.page.height) / 760;
    this.single = size.aspect < 0.9 || textPx < 13.5;
    if (this.single) pose = computeReadingPose(book, this.rig, size, { ...opts, single: true });
    this.reading = pose;
  }

  #go(state, direction, instant = false) {
    const prev = this.state;
    this.state = state;
    this.direction = direction;
    this.speed = instant || prefersReducedMotion() ? 6 : 1;
    // While reading, the gaze settles so the page holds still under the eyes.
    this.rig.setInfluence(direction > 0 ? 0.05 : 1);
    this.#emit('state', { state, prev, id: this.active?.id });
  }

  /* -------------------------------------------------------------- frame */

  update(dt) {
    let active = false;

    for (const [id, spring] of this.hover) {
      if (spring.update(dt)) {
        active = true;
        if (!this.active || this.active.id !== id) this.#poseResting(this.books.get(id), spring.value);
      }
    }

    if (this.direction !== 0 && this.active) {
      const duration = this.direction > 0 ? OPEN_SECONDS : CLOSE_SECONDS;
      const before = this.t;
      this.t = clamp(this.t + (this.direction * dt * this.speed) / duration, 0, 1);
      this.#pose();
      this.#crossings(before, this.t);
      active = true;

      if (this.t >= 1 && this.direction > 0) {
        this.direction = 0;
        this.state = 'open';
        this.#emit('state', { state: 'open', prev: 'opening', id: this.active.id });
      } else if (this.t <= 0 && this.direction < 0) {
        const id = this.active.id;
        this.direction = 0;
        this.state = 'idle';
        this.#poseResting(this.active, 0);
        this.active = null;
        this.#emit('state', { state: 'idle', prev: 'closing', id });
        if (this.queued) {
          const next = this.queued;
          this.queued = null;
          this.open(next);
        }
      }
    }
    if (active) this.stage.markShadowsDirty();
    return active;
  }

  #pose() {
    const book = this.active;
    const out = applyPose(book, this.t, this.hover.get(book.id).value, this.reading);
    this.onFrame?.(book, out, this.t);
  }

  #poseResting(book, hover) {
    applyPose(book, 0, hover, this.reading || { closed: book.rest.position, open: book.rest.position, quaternion: book.rest.quaternion });
  }

  /** Fire events when the movement passes the moments that make a sound. */
  #crossings(a, b) {
    const marks = [
      [0.02, 'slide'],
      [0.64, 'cover'],
      [0.9, 'settle'],
    ];
    for (const [m, name] of marks) {
      if ((a < m && b >= m) || (a > m && b <= m)) this.#emit('moment', { name, direction: Math.sign(b - a) });
    }
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
