/**
 * Small numeric helpers shared by the camera, the book choreography and the
 * reading system. Kept dependency-free so they are easy to reason about.
 */

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Position of v between a and b, clamped to 0..1. */
export const progress = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

export const ease = {
  linear: (t) => t,
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outSine: (t) => Math.sin((t * Math.PI) / 2),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
};

/**
 * Critically damped spring towards a target (after Game Programming Gems 4,
 * "Critically Damped Ease-In/Ease-Out Smoothing"). Gives natural acceleration
 * and deceleration without overshoot. `state.v` holds the velocity.
 */
export function smoothDamp(current, target, state, smoothTime, dt, maxSpeed = Infinity) {
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let change = current - target;
  const maxChange = maxSpeed * smoothTime;
  change = clamp(change, -maxChange, maxChange);
  const adjustedTarget = current - change;
  const temp = (state.v + omega * change) * dt;
  state.v = (state.v - omega * temp) * exp;
  let out = adjustedTarget + (change + temp) * exp;
  // Prevent overshooting the original target.
  if ((target - current > 0) === (out > target)) {
    out = target;
    state.v = (out - target) / dt;
  }
  return out;
}

/** A scalar that follows a target with smoothDamp; reports when it has settled. */
export class Spring {
  constructor(value = 0, smoothTime = 0.3) {
    this.value = value;
    this.target = value;
    this.smoothTime = smoothTime;
    this.state = { v: 0 };
  }
  update(dt) {
    this.value = smoothDamp(this.value, this.target, this.state, this.smoothTime, dt);
    if (this.settled) {
      this.value = this.target;
      this.state.v = 0;
      return false;
    }
    return true;
  }
  get settled() {
    return Math.abs(this.value - this.target) < 1e-4 && Math.abs(this.state.v) < 1e-3;
  }
  snap(v) {
    this.value = this.target = v;
    this.state.v = 0;
  }
}

/** Deterministic pseudo-random generator so procedural textures are stable. */
export function seededRandom(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
