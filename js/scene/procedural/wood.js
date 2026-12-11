import { makeNoise } from './noise.js';
import { canvas, dataTexture, normalFromHeight } from './maps.js';

/**
 * Procedural wood, generated once at load time.
 *
 * The texture's U axis runs ALONG the grain and V across it. Board geometry
 * (see geometry.js) maps U onto each board's length, so grain always follows
 * the piece of furniture the way it would in solid timber or veneer.
 *
 * What makes it read as wood rather than noise:
 *  - growth rings: dark latewood lines whose spacing and shape are warped by
 *    slow noise, so they drift, pinch and widen like flat-sawn figure;
 *  - pores: short dark dashes stretched along the grain, which also become
 *    tiny dents in the normal map and rougher spots in the roughness map;
 *  - long colour streaks and broad tonal variation, as in real boards.
 *
 * One tile covers `tile` centimetres (along × across) and repeats seamlessly.
 */
const SPECIES = {
  walnut: {
    light: [98, 68, 47],
    mid: [74, 50, 35],
    dark: [42, 28, 20],
    streak: [58, 44, 40], // walnut's slightly violet-grey streaks
    rings: 16,
    warp: 0.14,
    pores: 0.55,
    roughness: [0.5, 0.68],
  },
  oak: {
    light: [190, 160, 122],
    mid: [168, 136, 99],
    dark: [120, 92, 62],
    streak: [150, 124, 92],
    rings: 14,
    warp: 0.12,
    pores: 0.4,
    roughness: [0.58, 0.74],
  },
};

const cache = new Map();

export function woodTextures(species = 'walnut', { size = 1024, seed = 5 } = {}) {
  const key = `${species}-${size}-${seed}`;
  if (cache.has(key)) return cache.get(key);
  const sp = SPECIES[species];
  const { noise2, fbm } = makeNoise(seed);
  // The tile is 60 × 30 cm, so half as many pixels across the grain keeps them square.
  const W = size;
  const H = size / 2;
  const color = canvas(W, H);
  const cctx = color.getContext('2d');
  const img = cctx.createImageData(W, H);
  const rough = canvas(W, H);
  const rctx = rough.getContext('2d');
  const rimg = rctx.createImageData(W, H);
  const height = new Float32Array(W * H);

  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < H; y++) {
    const v = y / H; // across the grain
    for (let x = 0; x < W; x++) {
      const u = x / W; // along the grain
      // Slowly wandering ring coordinate.
      const warp = (fbm(u * 3, v * 2, 3, 2, 3) - 0.5) * sp.warp * 2 + (noise2(u * 8, v * 1, 8, 1) - 0.5) * sp.warp * 0.5;
      const r = (v + warp) * sp.rings;
      const f = r - Math.floor(r);
      // Latewood: a darker band that fades quickly on one side (asymmetric, like real rings).
      const late = smooth(0.0, 0.08, f) * (1 - smooth(0.08, 0.42, f));
      // Long streaks running with the grain.
      const streak = noise2(u * 2, v * 40, 2, 40);
      // Broad tonal variation.
      const tone = fbm(u * 2, v * 3, 2, 3, 3);
      // Pores: short dashes along the grain.
      const pn = noise2(u * 90, v * 240, 90, 240);
      const pore = smooth(0.78 - sp.pores * 0.1, 0.9, pn);

      let t = 0.45 + (tone - 0.5) * 0.9;
      let R = mix(sp.mid[0], sp.light[0], t);
      let G = mix(sp.mid[1], sp.light[1], t);
      let B = mix(sp.mid[2], sp.light[2], t);
      const s = smooth(0.55, 0.85, streak) * 0.45;
      R = mix(R, sp.streak[0], s);
      G = mix(G, sp.streak[1], s);
      B = mix(B, sp.streak[2], s);
      const d = late * 0.3 + pore * 0.3;
      R = mix(R, sp.dark[0], d);
      G = mix(G, sp.dark[1], d);
      B = mix(B, sp.dark[2], d);

      const i = (y * W + x) * 4;
      img.data[i] = R;
      img.data[i + 1] = G;
      img.data[i + 2] = B;
      img.data[i + 3] = 255;

      height[y * W + x] = 0.6 - pore * 0.5 - late * 0.12;
      const ro = mix(sp.roughness[0], sp.roughness[1], pore * 0.9 + late * 0.2);
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = ro * 255;
      rimg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const normal = normalFromHeight(height, W, H, 3.2);

  const out = {
    map: dataTexture(color),
    roughnessMap: dataTexture(rough, { srgb: false }),
    normalMap: dataTexture(normal, { srgb: false }),
    tile: [60, 30], // cm along × across the grain
  };
  cache.set(key, out);
  return out;
}
