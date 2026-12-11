/**
 * Small, fast noise functions for generating textures on the CPU.
 *
 * All noise here is periodic: it repeats exactly every `period` lattice
 * cells, so textures built from it tile without visible seams.
 */
export function makeNoise(seed = 1) {
  // A shuffled permutation table gives each lattice point a stable random value.
  const perm = new Uint8Array(512);
  const values = new Float32Array(256);
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) values[i] = rnd();

  const fade = (t) => t * t * (3 - 2 * t);
  const mod = (a, n) => ((a % n) + n) % n;

  /** Value noise in [0, 1], repeating every px × py cells. */
  function noise2(x, y, px = 256, py = 256) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = fade(x - xi);
    const ty = fade(y - yi);
    const x0 = mod(xi, px) & 255;
    const x1 = mod(xi + 1, px) & 255;
    const y0 = mod(yi, py) & 255;
    const y1 = mod(yi + 1, py) & 255;
    const v00 = values[perm[perm[x0] + y0]];
    const v10 = values[perm[perm[x1] + y0]];
    const v01 = values[perm[perm[x0] + y1]];
    const v11 = values[perm[perm[x1] + y1]];
    const a = v00 + (v10 - v00) * tx;
    const b = v01 + (v11 - v01) * tx;
    return a + (b - a) * ty;
  }

  /** Fractal sum of octaves, normalised to roughly [0, 1]. */
  function fbm(x, y, px, py, octaves = 4) {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += amp * noise2(x * f, y * f, px * f, py * f);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return sum / norm;
  }

  return { noise2, fbm, random: rnd };
}
