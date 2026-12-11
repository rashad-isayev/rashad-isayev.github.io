import * as THREE from 'three';
import { board, merge, at } from './geometry.js';
import { canvas, dataTexture } from './procedural/maps.js';
import { seededRandom } from '../core/math.js';

/**
 * The books that are there for the room, not for reading.
 *
 * A whole shelf row is ONE mesh with ONE texture atlas: every book draws its
 * spine into its own column of the atlas, and its covers and page edges map
 * to small swatches in the same image. A row of thirty books is therefore a
 * single draw call, which keeps the library cheap to render.
 *
 * Bindings vary the way a real collection does: cloth with foil rules,
 * printed jackets, old leather with raised bands, paperbacks, numbered sets,
 * linen archive boxes. Colours stay within a restrained palette so the four
 * books of the portfolio series remain the clear focus.
 *
 * Spines carry only marks that make no claims: rules, numerals, volume
 * numbers, small printer's devices. There are no invented titles or authors.
 */
export const PALETTE = {
  ivory: '#e7dfcd',
  sand: '#d4c6a8',
  stone: '#b4a48a',
  sage: '#7f8b76',
  olive: '#5a6350',
  forest: '#34453b',
  ink: '#2c3747',
  slate: '#4a5560',
  oxblood: '#5e2f2b',
  tan: '#8b5e40',
  terracotta: '#a4694a',
  charcoal: '#2a2928',
  mist: '#c5c8c0',
  ochre: '#b08a4a',
};

const PAGE = '#eae1cc';
const FOIL = '#c9a663';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/**
 * @param {object} o
 * @param {Array} o.items      left to right; see the kinds below
 * @param {number} o.x0        left end of the row (cm)
 * @param {number} o.y         shelf top surface
 * @param {number} o.z         plane of the book spines (front)
 * @param {number} o.seed
 * Item kinds:
 *   { book: true, T, H, D?, style, color, n? }          standing book
 *   { stack: [{T, H, D, style, color}], rot? }          books lying flat
 *   { space: cm }                                       empty shelf
 *   { slot: id, width }                                 reserved (returns its x)
 *   { object: (x, y, z) => width }                      custom object
 */
export function buildRow({ items, x0, y, z, seed = 1, ppc = 16 }) {
  const rand = seededRandom(seed);
  const specs = [];
  const reserved = {};
  let x = x0;

  for (const item of items) {
    if (item.space) {
      x += item.space;
    } else if (item.slot) {
      reserved[item.slot] = x;
      x += item.width;
    } else if (item.object) {
      x += item.object(x, y, z);
    } else if (item.stack) {
      let sy = y;
      const maxW = Math.max(...item.stack.map((b) => b.H));
      item.stack.forEach((b, i) => {
        const D = b.D ?? b.H * 0.72;
        specs.push({
          ...b,
          D,
          lying: true,
          cx: x + maxW / 2 + (rand() - 0.5) * 1.2,
          cy: sy + b.T / 2,
          cz: z - D / 2 - 0.6 - rand() * 1.2,
          ry: (item.rot ?? 0) + (rand() - 0.5) * 0.08 * (i + 1),
        });
        sy += b.T;
      });
      x += maxW + 0.6;
    } else if (item.book) {
      const D = item.D ?? 13 + item.H * 0.35;
      specs.push({ ...item, D, cx: x + item.T / 2, cy: y + item.H / 2, cz: z - D / 2 - rand() * 1.1 });
      x += item.T + 0.05 + rand() * 0.12;
    }
  }

  // ---- Texture atlas -------------------------------------------------------
  const pad = 2;
  let atlasW = 0;
  let atlasH = 0;
  for (const s of specs) {
    s.pw = Math.ceil(s.T * ppc);
    s.ph = Math.ceil(s.H * ppc);
    atlasW += s.pw + pad * 2 + 10; // spine + cover swatch column
    atlasH = Math.max(atlasH, s.ph + pad * 2);
  }
  atlasH = Math.max(atlasH + 24, 64);
  atlasW = Math.max(16, atlasW);
  const color = canvas(atlasW, atlasH);
  const surf = canvas(atlasW, atlasH);
  const ctx = color.getContext('2d');
  const sctx = surf.getContext('2d');
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, atlasW, atlasH);
  sctx.fillStyle = 'rgb(0,235,0)'; // matte by default (G = roughness)
  sctx.fillRect(0, 0, atlasW, atlasH);

  // Page-edge swatch along the bottom strip: fine sheet lines.
  const pageY = atlasH - 20;
  for (let i = 0; i < atlasW; i += 2) {
    ctx.fillStyle = `rgba(110,90,60,${0.05 + rand() * 0.08})`;
    ctx.fillRect(i, pageY, 1, 20);
  }

  let ax = 0;
  for (const s of specs) {
    s.ax = ax + pad;
    s.ay = pad;
    drawSpine(ctx, sctx, s, ppc, rand);
    // Cover swatch: a strip of the binding's colour next to the spine.
    s.sx = s.ax + s.pw + pad;
    ctx.fillStyle = s.cover ?? s.color;
    ctx.fillRect(s.sx, s.ay, 8, s.ph);
    ax += s.pw + pad * 2 + 10;
  }

  const map = dataTexture(color, { repeat: false });
  const surface = dataTexture(surf, { srgb: false, repeat: false });
  map.anisotropy = surface.anisotropy = 8;

  // ---- Geometry ------------------------------------------------------------
  const parts = [];
  const footprints = [];
  for (const s of specs) {
    const r = Math.min(0.45, s.T * 0.2);
    const g = board(s.T, s.H, s.D, { grain: 'y', radius: s.style === 'archive' ? 0.15 : r, segments: 3 });
    remapUV(g, s, atlasW, atlasH, pageY);
    let m;
    if (s.lying) {
      // Lay it down: the spine still faces the room.
      m = at(s.cx, s.cy, s.cz, 0, s.ry, Math.PI / 2);
      footprints.push({ x: s.cx, z: s.cz, w: s.H, d: s.D, ry: s.ry });
    } else {
      m = at(s.cx, s.cy, s.cz);
      footprints.push({ x: s.cx, z: s.cz, w: s.T, d: s.D, ry: 0 });
    }
    parts.push({ geometry: g, matrix: m });
  }

  const group = new THREE.Group();
  if (parts.length) {
    const geometry = merge(parts);
    const material = new THREE.MeshStandardMaterial({
      map,
      roughnessMap: surface,
      metalnessMap: surface,
      roughness: 1,
      metalness: 1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.add(contactShadow(footprints, x0 - 2, x + 2, y, z));
  return { group, reserved, end: x };
}

/** Maps a book's faces into its atlas regions by face direction. */
function remapUV(g, s, aw, ah, pageY) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    const px = pos.getX(i);
    const py = pos.getY(i);
    let u;
    let v;
    if (nz > 0.25) {
      // Spine (wrapping round the rounded corners).
      u = (s.ax + ((px + s.T / 2) / s.T) * s.pw) / aw;
      v = 1 - (s.ay + (1 - (py + s.H / 2) / s.H) * s.ph) / ah;
    } else if (Math.abs(nx) > 0.6) {
      u = (s.sx + 4) / aw;
      v = 1 - (s.ay + (1 - (py + s.H / 2) / s.H) * s.ph) / ah;
    } else {
      // Page edges (top, bottom, back).
      u = (s.ax + 2 + ((px + s.T / 2) / s.T) * Math.max(4, s.pw - 4)) / aw;
      v = 1 - (pageY + 10 + Math.abs(ny) * 4) / ah;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/* ------------------------------------------------------------------------ */

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, amt) {
  const [r, g, b] = hexRgb(hex).map((v) => Math.round(Math.max(0, Math.min(255, v + amt * 255))));
  return `rgb(${r},${g},${b})`;
}
const isDark = (hex) => {
  const [r, g, b] = hexRgb(hex);
  return r * 0.3 + g * 0.59 + b * 0.11 < 110;
};

/** Draws one spine at (s.ax, s.ay) in the atlas, in the style requested. */
function drawSpine(ctx, sctx, s, ppc, rand) {
  const { ax, ay, pw, ph } = s;
  const P = (cm) => cm * ppc;
  const base = s.color;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ax, ay, pw, ph);
  ctx.clip();
  sctx.save();
  sctx.beginPath();
  sctx.rect(ax, ay, pw, ph);
  sctx.clip();

  // Material texture.
  ctx.fillStyle = base;
  ctx.fillRect(ax, ay, pw, ph);
  const weave = s.style === 'jacket' || s.style === 'paperback' ? 0.02 : 0.05;
  for (let yy = ay; yy < ay + ph; yy += 2) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * weave})`;
    ctx.fillRect(ax, yy, pw, 1);
  }
  // Rounded spine: light falls off towards both edges.
  const g = ctx.createLinearGradient(ax, 0, ax + pw, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.22)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.04)');
  g.addColorStop(0.6, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = g;
  ctx.fillRect(ax, ay, pw, ph);
  // Wear at head and tail.
  for (const yy of [ay, ay + ph - 3]) {
    ctx.fillStyle = 'rgba(255,240,220,0.08)';
    ctx.fillRect(ax, yy, pw, 3);
  }

  const light = isDark(base) ? 'rgba(236,226,206,0.85)' : 'rgba(40,34,28,0.78)';
  const foil = (draw) => {
    ctx.fillStyle = FOIL;
    ctx.strokeStyle = FOIL;
    draw(ctx);
    sctx.fillStyle = 'rgb(0,70,255)';
    sctx.strokeStyle = 'rgb(0,70,255)';
    draw(sctx);
  };
  const cx = ax + pw / 2;
  const word = (c, text, y, size, { rotate = false, font = 'Literata', weight = 500, track = 0.15 } = {}) => {
    c.save();
    c.translate(cx, y);
    if (rotate) c.rotate(Math.PI / 2);
    c.font = `${weight} ${P(size)}px ${font}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if ('letterSpacing' in c) c.letterSpacing = `${P(size * track)}px`;
    c.fillText(text, 0, 0);
    c.restore();
  };

  switch (s.style) {
    case 'cloth': {
      foil((c) => {
        c.fillRect(ax + 2, ay + P(1.4), pw - 4, Math.max(1, P(0.06)));
        c.fillRect(ax + 2, ay + P(1.7), pw - 4, Math.max(1, P(0.03)));
        c.fillRect(ax + 2, ay + ph - P(1.4), pw - 4, Math.max(1, P(0.06)));
        if (s.n) word(c, String(s.n), ay + ph - P(3.2), 0.55);
        else c.fillRect(cx - P(0.12), ay + P(3.6), P(0.24), P(0.24));
      });
      break;
    }
    case 'set': {
      // Matching volumes: dark title panel near the head, numeral below.
      ctx.fillStyle = shade(base, -0.12);
      ctx.fillRect(ax + 2, ay + P(2.4), pw - 4, P(3.2));
      foil((c) => {
        c.fillRect(ax + 2, ay + P(2.4), pw - 4, 1);
        c.fillRect(ax + 2, ay + P(5.6), pw - 4, 1);
        c.fillRect(ax + 2, ay + P(0.9), pw - 4, 1);
        c.fillRect(ax + 2, ay + ph - P(0.9), pw - 4, 1);
        word(c, ROMAN[(s.n ?? 1) - 1] ?? String(s.n), ay + P(7.2), 0.6);
      });
      break;
    }
    case 'leather': {
      // Raised bands, darker compartments, a lettering piece.
      const bands = [0.12, 0.3, 0.48, 0.66, 0.84];
      for (const f of bands) {
        const yy = ay + ph * f;
        ctx.fillStyle = 'rgba(30,15,5,0.35)';
        ctx.fillRect(ax, yy - P(0.2), pw, P(0.4));
        ctx.fillStyle = 'rgba(255,230,200,0.16)';
        ctx.fillRect(ax, yy - P(0.2), pw, P(0.1));
      }
      ctx.fillStyle = shade(base, -0.1);
      ctx.fillRect(ax + 2, ay + ph * 0.14, pw - 4, ph * 0.14);
      foil((c) => {
        c.fillRect(ax + 3, ay + ph * 0.14 + 2, pw - 6, 1);
        c.fillRect(ax + 3, ay + ph * 0.28 - 3, pw - 6, 1);
        c.fillRect(cx - P(0.1), ay + ph * 0.21 - P(0.1), P(0.2), P(0.2));
      });
      break;
    }
    case 'jacket': {
      // Printed paper jacket: a colour band and a small device.
      ctx.fillStyle = s.accent ?? shade(base, -0.2);
      ctx.fillRect(ax, ay + ph * 0.62, pw, ph * 0.1);
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(cx, ay + ph - P(1.5), Math.min(pw * 0.28, P(0.45)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(ax + pw * 0.3, ay + P(1.6), pw * 0.4, Math.max(1, P(0.05)));
      break;
    }
    case 'paperback': {
      ctx.fillStyle = s.accent ?? '#9c3d2e';
      ctx.fillRect(ax, ay + P(0.8), pw, P(1.6));
      ctx.fillStyle = light;
      ctx.fillRect(ax + pw * 0.35, ay + ph - P(2.4), pw * 0.3, pw * 0.3);
      break;
    }
    case 'archive': {
      // Linen-covered box with a card label holder.
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let xx = ax; xx < ax + pw; xx += 3) ctx.fillRect(xx, ay, 1, ph);
      const lw = Math.min(pw * 0.6, P(6));
      const lh = P(4);
      const lx = cx - lw / 2;
      const ly = ay + ph * 0.32;
      ctx.fillStyle = '#efe7d6';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = 'rgba(40,34,28,0.75)';
      ctx.font = `500 ${P(1.2)}px "IBM Plex Mono"`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(s.n ?? ''), cx, ly + lh / 2);
      ctx.strokeStyle = '#a58650';
      ctx.lineWidth = P(0.12);
      ctx.strokeRect(lx - P(0.2), ly - P(0.2), lw + P(0.4), lh + P(0.4));
      sctx.fillStyle = 'rgb(0,90,200)';
      sctx.fillRect(lx - P(0.3), ly - P(0.3), lw + P(0.6), P(0.2));
      // Finger hole.
      ctx.fillStyle = 'rgba(20,15,10,0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, ay + ph * 0.75, P(1.2), P(0.7), 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();
  sctx.restore();
}

/**
 * Soft darkening where books meet the shelf (ambient occlusion), drawn once
 * per row as a blurred alpha mask under the books' footprints.
 */
function contactShadow(footprints, xMin, xMax, y, zFront) {
  const depth = 34;
  const ppc = 6;
  const w = Math.max(8, Math.ceil((xMax - xMin) * ppc));
  const h = Math.ceil(depth * ppc);
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.filter = `blur(${ppc * 0.8}px)`;
  ctx.fillStyle = '#fff';
  for (const f of footprints) {
    ctx.save();
    // Canvas top = back of the shelf (the plane is laid face up).
    ctx.translate((f.x - xMin) * ppc, (f.z - (zFront + 0.5 - depth)) * ppc);
    ctx.rotate(-f.ry);
    ctx.fillRect((-f.w / 2 - 0.3) * ppc, (-f.d / 2 - 0.3) * ppc, (f.w + 0.6) * ppc, (f.d + 0.6) * ppc);
    ctx.restore();
  }
  ctx.filter = 'none';
  const mat = new THREE.MeshBasicMaterial({
    color: '#1a120b',
    alphaMap: new THREE.CanvasTexture(c), // white = shadow
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(xMax - xMin, depth), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set((xMin + xMax) / 2, y + 0.03, zFront + 0.5 - depth / 2);
  plane.renderOrder = 1;
  return plane;
}

/** A handful of helpers for describing rows compactly. */
export const B = (T, H, style, color, extra = {}) => ({ book: true, T, H, style, color, ...extra });
export const randomRun = (rand, count, styles, colors, { hMin = 20, hMax = 28, tMin = 1.6, tMax = 4.2 } = {}) =>
  Array.from({ length: count }, () =>
    B(
      +(tMin + rand() * (tMax - tMin)).toFixed(2),
      +(hMin + rand() * (hMax - hMin)).toFixed(1),
      styles[Math.floor(rand() * styles.length)],
      colors[Math.floor(rand() * colors.length)]
    )
  );
