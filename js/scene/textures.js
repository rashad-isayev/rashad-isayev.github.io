import * as THREE from 'three';
import { seededRandom } from '../core/math.js';

/**
 * Procedural textures drawn on <canvas>.
 *
 * Every material in the room (oak, plaster, linen, leather, bookcloth, paper)
 * is generated here rather than loaded from image files. That keeps the
 * download small, avoids any licensing questions and lets each book's cover
 * be composed with real typography.
 *
 * Covers use a combined "surface" map: green = roughness, blue = metalness,
 * so gold foil can be shiny while the cloth around it stays matte.
 */

let maxAnisotropy = 4;
export function setMaxAnisotropy(n) {
  maxAnisotropy = Math.min(8, n || 4);
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  return c;
}

export function toTexture(canvas, { srgb = true, repeat = null, anisotropy = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (anisotropy) tex.anisotropy = maxAnisotropy;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.max(0, Math.min(255, Math.round(v + amt * 255))));
  return `rgb(${r},${g},${b})`;
}

/* --------------------------------------------------------------------------
   Material patterns (drawn into any 2D context region)
   -------------------------------------------------------------------------- */

/** Woven linen: fine crossing threads with irregular slubs. */
function paintLinen(ctx, w, h, color, rand, scale = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const step = 2.2 * scale;
  for (let y = 0; y < h; y += step) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, w, step * 0.5);
  }
  for (let x = 0; x < w; x += step) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, 0, step * 0.5, h);
  }
  // Slubs: short thicker threads that make linen look woven by hand.
  for (let i = 0; i < (w * h) / 900; i++) {
    const horizontal = rand() > 0.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    const len = (6 + rand() * 18) * scale;
    const x = rand() * w;
    const y = rand() * h;
    if (horizontal) ctx.fillRect(x, y, len, 1 * scale);
    else ctx.fillRect(x, y, 1 * scale, len);
  }
}

/** Pebbled leather with soft mottling and a little wear. */
function paintLeather(ctx, w, h, color, rand, scale = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  // Large, soft variations in tone.
  for (let i = 0; i < 26; i++) {
    const r = (40 + rand() * 120) * scale;
    const x = rand() * w;
    const y = rand() * h;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() > 0.5;
    g.addColorStop(0, light ? 'rgba(255,230,200,0.07)' : 'rgba(40,20,5,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Pebble grain.
  for (let i = 0; i < (w * h) / 22; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = (0.6 + rand() * 1.6) * scale;
    ctx.fillStyle = rand() > 0.55 ? 'rgba(255,240,220,0.06)' : 'rgba(30,15,0,0.09)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Fine bookcloth (Projects notebook): tight weave, slightly dusty. */
function paintBookcloth(ctx, w, h, color, rand, scale = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  const step = 1.6 * scale;
  for (let y = 0; y < h; y += step) {
    ctx.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.05})`;
    ctx.fillRect(0, y, w, step * 0.45);
  }
  for (let x = 0; x < w; x += step * 1.3) {
    ctx.fillStyle = `rgba(255,255,255,${0.02 + rand() * 0.03})`;
    ctx.fillRect(x, 0, step * 0.4, h);
  }
  for (let i = 0; i < (w * h) / 300; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(rand() * w, rand() * h, 1.5 * scale, 1.5 * scale);
  }
}

const PAINTERS = { linen: paintLinen, leather: paintLeather, cloth: paintBookcloth };

/* --------------------------------------------------------------------------
   Room textures
   -------------------------------------------------------------------------- */

/** White oak: long straight grain with the short silvery rays typical of quarter-sawn oak. */
export function oakTexture({ seed = 3, width = 1024, height = 256, color = '#c7a47a' } = {}) {
  const rand = seededRandom(seed);
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, shade(color, 0.02));
  grad.addColorStop(0.5, color);
  grad.addColorStop(1, shade(color, -0.03));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 150; i++) {
    const y0 = rand() * height;
    const amp = 1 + rand() * 5;
    const freq = (0.5 + rand() * 2) / width;
    const phase = rand() * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.3 ? `rgba(90,58,28,${0.05 + rand() * 0.13})` : `rgba(255,236,205,${0.05 + rand() * 0.08})`;
    ctx.lineWidth = 0.5 + rand() * 1.6;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 16) {
      const y = y0 + Math.sin(x * freq * Math.PI * 2 + phase) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Medullary rays ("fleck").
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(255,240,215,${0.05 + rand() * 0.08})`;
    const x = rand() * width;
    const y = rand() * height;
    ctx.fillRect(x, y, 6 + rand() * 26, 1 + rand() * 1.5);
  }
  return toTexture(c);
}

/** Limewash plaster: mostly flat with soft, cloudy variation. */
export function plasterTexture({ seed = 7, size = 512, color = '#ebe5db' } = {}) {
  const rand = seededRandom(seed);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 60; i++) {
    const r = 30 + rand() * 120;
    const x = rand() * size;
    const y = rand() * size;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(120,100,80,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    // Draw wrapped so the texture tiles seamlessly.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) ctx.fillRect(x - r + dx, y - r + dy, r * 2, r * 2);
  }
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 6;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, { repeat: [1, 1] });
}

/**
 * The back of the shelf niche, with ambient occlusion painted in: darker
 * directly under each shelf board and towards the corners.
 */
export function nicheBackTexture({ width, height, shelfTops, boardThickness, color = '#e3dcd0' }) {
  const ppc = 6; // pixels per centimetre
  const c = makeCanvas(width * ppc, height * ppc);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  const toPx = (yCm) => (height - yCm) * ppc; // yCm measured from the niche bottom
  for (const top of shelfTops) {
    const under = toPx(top - boardThickness);
    const g = ctx.createLinearGradient(0, under, 0, under + 14 * ppc);
    g.addColorStop(0, 'rgba(60,45,30,0.38)');
    g.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, under, c.width, 14 * ppc);
    const above = toPx(top);
    const g2 = ctx.createLinearGradient(0, above, 0, above - 5 * ppc);
    g2.addColorStop(0, 'rgba(60,45,30,0.22)');
    g2.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, above - 5 * ppc, c.width, 5 * ppc);
  }
  for (const side of [0, 1]) {
    const x0 = side ? c.width : 0;
    const g = ctx.createLinearGradient(x0, 0, side ? c.width - 10 * ppc : 10 * ppc, 0);
    g.addColorStop(0, 'rgba(60,45,30,0.25)');
    g.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(side ? c.width - 10 * ppc : 0, 0, 10 * ppc, c.height);
  }
  return toTexture(c, { anisotropy: false });
}

/** Soft occlusion for the niche side walls and ceiling (darker towards the back). */
export function nicheSideTexture({ color = '#e3dcd0' } = {}) {
  const c = makeCanvas(256, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, shade(color, -0.12));
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 64);
  return toTexture(c, { anisotropy: false });
}

/** Light "cookie" for the key light: the window the afternoon sun comes through. */
export function windowCookieTexture() {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, s, s);
  ctx.filter = 'blur(4px)';
  const pane = (x, y, w, h) => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#fff6e6');
    g.addColorStop(1, '#ffe7c4');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };
  // Four tall panes separated by mullions.
  const m = 26;
  const x0 = 120, y0 = 70, w = (s - 240 - m) / 2, h = (s - 140 - m) / 2;
  pane(x0, y0, w, h);
  pane(x0 + w + m, y0, w, h);
  pane(x0, y0 + h + m, w, h);
  pane(x0 + w + m, y0 + h + m, w, h);
  ctx.filter = 'none';
  // Leaves of a plant outside the window, as faint soft shadows.
  ctx.filter = 'blur(10px)';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  const rand = seededRandom(11);
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    const x = 300 + rand() * 180;
    const y = 300 + rand() * 180;
    ctx.ellipse(x, y, 18 + rand() * 18, 6 + rand() * 6, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'none';
  return toTexture(c, { anisotropy: false });
}

/* --------------------------------------------------------------------------
   Book textures
   -------------------------------------------------------------------------- */

/** Page-block edges: many fine, slightly irregular sheets of paper. */
export function paperEdgeTexture({ seed = 5, vertical = true, color = '#efe7d6' } = {}) {
  const rand = seededRandom(seed);
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 1.5) {
    ctx.fillStyle = `rgba(110,90,60,${0.04 + rand() * 0.1})`;
    if (vertical) ctx.fillRect(i, 0, 0.7, 256);
    else ctx.fillRect(0, i, 256, 0.7);
  }
  return toTexture(c, { repeat: [1, 1] });
}

/** Blank page surface seen while a book opens (the HTML page lies on top of it). */
export function paperTexture({ color = '#f6f1e7', seed = 9, ruled = false, grid = false } = {}) {
  const rand = seededRandom(seed);
  const c = makeCanvas(256, 360);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(120,100,70,${rand() * 0.04})`;
    ctx.fillRect(rand() * c.width, rand() * c.height, 1, 1);
  }
  if (grid) {
    ctx.strokeStyle = 'rgba(80,110,120,0.16)';
    ctx.lineWidth = 0.6;
    for (let x = 0; x < c.width; x += 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
    for (let y = 0; y < c.height; y += 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }
  }
  if (ruled) {
    ctx.strokeStyle = 'rgba(80,90,120,0.12)';
    for (let y = 40; y < c.height - 20; y += 12) { ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(c.width - 18, y); ctx.stroke(); }
  }
  return toTexture(c);
}

/**
 * Composes one face of a book (spine, front or back cover, endpaper).
 *
 * @param {object} o
 * @param {number} o.w, o.h        face size in centimetres
 * @param {string} o.material      'linen' | 'leather' | 'cloth' | 'paper'
 * @param {string} o.color         base colour
 * @param {number} o.roughness     roughness of the base material, 0..1
 * @param {(api) => void} [o.design] draws typography and decoration
 * @returns {{ map: THREE.Texture, surface: THREE.Texture }}
 */
export function composeFace({ w, h, material, color, roughness = 0.85, seed = 1, ppc = 40, design }) {
  const rand = seededRandom(seed);
  const cw = Math.round(w * ppc);
  const ch = Math.round(h * ppc);
  const c = makeCanvas(cw, ch);
  const ctx = c.getContext('2d');
  const painter = PAINTERS[material];
  if (painter) painter(ctx, cw, ch, color, rand, ppc / 40);
  else {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, cw, ch);
  }

  // Surface map: G = roughness, B = metalness.
  const s = makeCanvas(cw, ch);
  const sctx = s.getContext('2d');
  sctx.fillStyle = `rgb(0,${Math.round(roughness * 255)},0)`;
  sctx.fillRect(0, 0, cw, ch);

  if (design) {
    design(makeDesignApi(ctx, sctx, cw, ch, ppc, rand));
  }

  // Gentle edge darkening: board edges and corners always read slightly darker.
  const vignette = (x0, y0, x1, y1, w0, h0) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), w0, h0);
  };
  const e = Math.min(cw, ch) * 0.04;
  vignette(0, 0, e, 0, e, ch);
  vignette(cw, 0, cw - e, 0, e, ch);
  vignette(0, 0, 0, e, cw, e);
  vignette(0, ch, 0, ch - e, cw, e);

  return { map: toTexture(c), surface: toTexture(s, { srgb: false }) };
}

/**
 * Drawing helpers for book designs. Coordinates are in centimetres from the
 * top-left of the face; `foil` marks drawn areas as shiny metal.
 */
function makeDesignApi(ctx, sctx, cw, ch, ppc, rand) {
  const px = (cm) => cm * ppc;

  function mark(drawFn, kind) {
    // kind: 'foil' (metallic, smooth), 'blind' (matte, untouched), 'smooth' (non-metal, smoother)
    if (kind === 'foil') {
      sctx.save();
      sctx.fillStyle = 'rgb(0,90,255)';
      sctx.strokeStyle = 'rgb(0,90,255)';
      drawFn(sctx);
      sctx.restore();
    } else if (kind === 'smooth') {
      sctx.save();
      sctx.fillStyle = 'rgb(0,150,0)';
      sctx.strokeStyle = 'rgb(0,150,0)';
      drawFn(sctx);
      sctx.restore();
    }
  }

  return {
    ctx,
    w: cw / ppc,
    h: ch / ppc,
    px,
    rand,
    /** Text, optionally rotated a quarter turn clockwise (spine titles). */
    text(str, x, y, { font, size, color, weight = 500, style = 'normal', align = 'center', tracking = 0, rotate = 0, kind = null, baseline = 'middle' }) {
      const draw = (c) => {
        c.save();
        c.translate(px(x), px(y));
        if (rotate) c.rotate(rotate);
        c.font = `${style} ${weight} ${px(size)}px ${font}`;
        c.textAlign = align;
        c.textBaseline = baseline;
        if ('letterSpacing' in c) c.letterSpacing = `${px(tracking)}px`;
        c.fillText(str, 0, 0);
        c.restore();
      };
      ctx.save();
      ctx.fillStyle = color;
      draw(ctx);
      ctx.restore();
      mark(draw, kind);
    },
    rect(x, y, w, h, { fill = null, stroke = null, lineWidth = 0.05, kind = null, radius = 0 }) {
      const draw = (c, useColors) => {
        c.save();
        c.beginPath();
        if (radius) c.roundRect(px(x), px(y), px(w), px(h), px(radius));
        else c.rect(px(x), px(y), px(w), px(h));
        if (fill) { if (useColors) c.fillStyle = fill; c.fill(); }
        if (stroke) { if (useColors) c.strokeStyle = stroke; c.lineWidth = px(lineWidth); c.stroke(); }
        c.restore();
      };
      draw(ctx, true);
      mark((c) => draw(c, false), kind);
    },
    line(x1, y1, x2, y2, { color, width = 0.04, kind = null, dash = null }) {
      const draw = (c, useColors) => {
        c.save();
        if (useColors) c.strokeStyle = color;
        c.lineWidth = px(width);
        if (dash) c.setLineDash(dash.map(px));
        c.beginPath();
        c.moveTo(px(x1), px(y1));
        c.lineTo(px(x2), px(y2));
        c.stroke();
        c.restore();
      };
      draw(ctx, true);
      mark((c) => draw(c, false), kind);
    },
    circle(x, y, r, { fill = null, stroke = null, lineWidth = 0.04, kind = null }) {
      const draw = (c, useColors) => {
        c.save();
        c.beginPath();
        c.arc(px(x), px(y), px(r), 0, Math.PI * 2);
        if (fill) { if (useColors) c.fillStyle = fill; c.fill(); }
        if (stroke) { if (useColors) c.strokeStyle = stroke; c.lineWidth = px(lineWidth); c.stroke(); }
        c.restore();
      };
      draw(ctx, true);
      mark((c) => draw(c, false), kind);
    },
    /** A pasted paper label: paper colour, slight shadow, its own fibres. */
    label(x, y, w, h, { color = '#f1eadb', radius = 0.08 } = {}) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = px(0.08);
      ctx.shadowOffsetY = px(0.03);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(px(x), px(y), px(w), px(h), px(radius));
      ctx.fill();
      ctx.restore();
      for (let i = 0; i < (w * h) * 60; i++) {
        ctx.fillStyle = `rgba(120,100,70,${rand() * 0.06})`;
        ctx.fillRect(px(x) + rand() * px(w), px(y) + rand() * px(h), 1.2, 1.2);
      }
      sctx.save();
      sctx.fillStyle = 'rgb(0,225,0)';
      sctx.fillRect(px(x), px(y), px(w), px(h));
      sctx.restore();
    },
    /** Darker/lighter tone painted over the material (wear, deboss, shading). */
    tone(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(px(x), px(y), px(w), px(h));
    },
    rgba,
    shade,
  };
}

/** Plain spine for a non-interactive "filler" book on the shelf. */
export function fillerSpineTexture({ w, h, color, seed, bands = 0, material = 'cloth' }) {
  return composeFace({
    w, h, material, color, seed, ppc: 18, roughness: 0.9,
    design: ({ line, w: fw, h: fh, shade: sh, rand }) => {
      const bandColor = rand() > 0.5 ? sh(color, 0.12) : sh(color, -0.12);
      for (let i = 0; i < bands; i++) {
        const y = i % 2 === 0 ? 1.4 + i * 0.35 : fh - 1.4 - i * 0.35;
        line(0.2, y, fw - 0.2, y, { color: bandColor, width: 0.12 });
      }
    },
  });
}
