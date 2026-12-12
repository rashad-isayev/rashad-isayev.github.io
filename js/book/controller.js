import { Spring, clamp, ease, prefersReducedMotion } from '../core/math.js';
import { applyPose, computeReadingPose, phaseName, setReadingSlide } from './choreography.js';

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
const SLIDE_SECONDS = 0.42; // narrow screens: moving the book to its other page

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
    // Narrow screens frame one page of the spread at a time; `focus` says
    // which ('left' or 'right'). The spread itself is the same as on a wide
    // screen: only where the book hangs in front of the reader changes.
    this.narrow = false;
    this.focus = 'left';
    this.slide = null; // { from, to, t, delay, resolve } while the book moves sideways
    this.reading = null;
    this.hover = new Map([...books.keys()].map((id) => [id, new Spring(0, 0.12)]));
  }

  /** Kept for older callers: true when one page is framed at a time. */
  get single() {
    return this.narrow;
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

  /**
   * Frame the left or right page of the open spread (narrow screens). The
   * whole book slides; returns a promise for the end of the movement.
   * `delay` (seconds) lets a page turn get under way first.
   */
  setFocus(side, { instant = false, delay = 0 } = {}) {
    const changed = side !== this.focus;
    this.focus = side;
    if (!this.reading) return Promise.resolve();
    const to = side === 'left' ? 1 : -1;
    this.slide?.resolve();
    this.slide = null;
    if (!this.narrow || instant || prefersReducedMotion() || this.state !== 'open') {
      setReadingSlide(this.reading, to);
      if (this.active && this.state === 'open') this.#pose();
      if (changed) this.#emit('focus', { side });
      return Promise.resolve();
    }
    if (this.reading.slide === to) return Promise.resolve();
    const done = new Promise((resolve) => {
      this.slide = { from: this.reading.slide, to, t: 0, delay, resolve };
    });
    this.#emit('focus', { side });
    return done;
  }

  #layoutReading() {
    const size = this.stage.size;
    const book = this.active;
    const navPx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 52;
    const opts = { navPx, footerPx: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--footer-h')) || 30 };
    // Two pages side by side unless that makes the text too small to read.
    let pose = computeReadingPose(book, this.rig, size, { ...opts, narrow: false });
    const textPx = (18 * pose.pxPerCm * book.page.height) / 760;
    // One page at a time, if that is what it takes to read comfortably, and
    // only when it actually brings the page closer: on a short, wide screen
    // (a phone on its side) the height limits the book either way, and the
    // whole spread is the better view.
    if (size.aspect < 0.9 || textPx < 13.5) {
      const near = computeReadingPose(book, this.rig, size, { ...opts, narrow: true });
      this.narrow = near.pxPerCm > pose.pxPerCm * 1.15;
      if (this.narrow) pose = near;
    } else this.narrow = false;
    // A resize mid-slide lands where the slide was going.
    if (this.slide) {
      const { resolve } = this.slide;
      this.slide = null;
      resolve();
    }
    setReadingSlide(pose, this.focus === 'left' ? 1 : -1);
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

    if (this.slide && this.active) {
      const sl = this.slide;
      if (sl.delay > 0) sl.delay -= dt;
      else {
        sl.t = Math.min(1, sl.t + dt / SLIDE_SECONDS);
        setReadingSlide(this.reading, sl.from + (sl.to - sl.from) * ease.inOutCubic(sl.t));
        if (this.direction === 0) this.#pose();
        if (sl.t >= 1) {
          this.slide = null;
          sl.resolve();
          this.#emit('slid', { side: this.focus });
        }
      }
      active = true;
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
        this.slide?.resolve();
        this.slide = null;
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
