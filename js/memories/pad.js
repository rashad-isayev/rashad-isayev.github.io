import { GRID, LIMITS } from './schema.js';
import { strokePath, INK } from './ink.js';

/**
 * The signing pad: a sheet of the book's paper on which a visitor draws
 * with mouse, finger or stylus.
 *
 * Points are kept on the signature grid (1000 × 400), whatever the pad's
 * size on screen. A stylus gives real pressure; a mouse or finger gets a
 * pressure from its speed (slower is heavier), as ink pools when a pen
 * slows down. While the pen is down the pad keeps the pointer to itself,
 * so drawing never turns a page, moves the view or closes the book.
 */
export class SignaturePad extends EventTarget {
  constructor(canvas, { context } = {}) {
    super();
    this.canvas = canvas;
    this.context = context;
    this.strokes = [];
    this.current = null;
    this.ctx = canvas.getContext('2d');
    this.#bind();
    this.resize();
  }

  get empty() {
    return this.strokes.length === 0;
  }

  get pointCount() {
    return this.strokes.reduce((n, s) => n + s.length / 3, 0);
  }

  resize() {
    const w = this.canvas.offsetWidth || 400;
    const h = this.canvas.offsetHeight || 160;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1) * 1.5; // the page is shown scaled; draw a little sharper
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.redraw();
  }

  undo() {
    this.strokes.pop();
    this.redraw();
    this.#changed();
  }

  clear() {
    this.strokes = [];
    this.redraw();
    this.#changed();
  }

  redraw() {
    const { ctx, canvas } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width / GRID.w, 0, 0, canvas.height / GRID.h, 0, 0);
    ctx.fillStyle = INK;
    for (const s of this.strokes) ctx.fill(new Path2D(strokePath(s)));
    if (this.current) ctx.fill(new Path2D(strokePath(this.current)));
  }

  #changed() {
    this.dispatchEvent(new Event('change'));
  }

  #point(e) {
    // offsetX/Y are in the canvas's own layout pixels, even though the page
    // is drawn in 3D: the browser maps the pointer through the transforms.
    const x = Math.round((e.offsetX / this.canvas.offsetWidth) * GRID.w);
    const y = Math.round((e.offsetY / this.canvas.offsetHeight) * GRID.h);
    return { x: Math.max(0, Math.min(GRID.w, x)), y: Math.max(0, Math.min(GRID.h, y)), t: e.timeStamp };
  }

  #pressure(e, pt) {
    if (e.pointerType === 'pen' && e.pressure > 0) return Math.round(Math.min(1, e.pressure) * 100);
    const prev = this.last;
    if (!prev) return 62;
    const speed = Math.hypot(pt.x - prev.x, pt.y - prev.y) / Math.max(1, pt.t - prev.t); // grid units per ms
    const target = Math.max(22, Math.min(88, 86 - speed * 26));
    return Math.round(prev.p * 0.65 + target * 0.35);
  }

  #add(e) {
    const pt = this.#point(e);
    const prev = this.last;
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 2.5) return;
    if (this.current.length / 3 >= LIMITS.pointsPerStroke || this.pointCount + this.current.length / 3 >= LIMITS.points) return;
    pt.p = this.#pressure(e, pt);
    this.current.push(pt.x, pt.y, pt.p);
    this.last = pt;
  }

  #bind() {
    const c = this.canvas;
    const stop = (e) => e.stopPropagation();
    c.addEventListener('pointerdown', (e) => {
      stop(e);
      if (e.button !== 0 || this.disabled) return;
      if (this.strokes.length >= LIMITS.strokes) return;
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      if (this.context) this.context.gestureLock = true;
      this.current = [];
      this.last = null;
      this.#add(e);
      this.redraw();
      this.dispatchEvent(new Event('start'));
    });
    c.addEventListener('pointermove', (e) => {
      stop(e);
      if (!this.current) return;
      const events = e.getCoalescedEvents?.() ?? [e];
      for (const ev of events.length ? events : [e]) this.#add(ev);
      this.redraw();
    });
    const end = (e) => {
      stop(e);
      if (!this.current) return;
      if (this.current.length) this.strokes.push(this.current);
      this.current = null;
      this.last = null;
      // Released on the next tick, after the reader has seen (and ignored)
      // this pointerup.
      setTimeout(() => this.context && (this.context.gestureLock = false), 0);
      this.redraw();
      this.#changed();
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('click', stop);
    c.addEventListener('lostpointercapture', (e) => this.current && end(e));
  }
}
