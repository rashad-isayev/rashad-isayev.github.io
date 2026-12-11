/**
 * On-demand render loop.
 *
 * The scene is stationary most of the time, so nothing is drawn unless
 * something asks for it. Each updater returns `true` while it still needs
 * frames (a spring settling, an animation running). When every updater is
 * idle the loop stops completely, leaving the GPU and battery alone.
 */
export class Loop {
  constructor(render) {
    this.render = render;
    this.updaters = new Set();
    this.frame = 0;
    this.last = 0;
    this.tick = this.tick.bind(this);
  }

  /** Register `fn(dt, now) => boolean`; returns an unsubscribe function. */
  add(fn) {
    this.updaters.add(fn);
    this.invalidate();
    return () => this.updaters.delete(fn);
  }

  /** Request at least one more frame. */
  invalidate() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.frame = 0;
    // Clamp dt so a backgrounded tab does not produce a huge jump.
    const dt = this.last ? Math.min((now - this.last) / 1000, 1 / 24) : 1 / 60;
    let active = false;
    for (const fn of this.updaters) {
      if (fn(dt, now)) active = true;
    }
    this.render();
    if (active) {
      this.last = now;
      this.invalidate();
    } else {
      this.last = 0;
    }
  }
}
