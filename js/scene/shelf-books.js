import * as THREE from 'three';
import { merge, at } from './geometry.js';
import { canvas, dataTexture } from './procedural/maps.js';
import { seededRandom } from '../core/math.js';

/**
 * The books that are there for the room, not for reading.
 *
 * A whole shelf row is ONE mesh with ONE texture atlas: every book draws its
 * spine into its own column of the atlas, and its boards and page edges map
 * to small swatches in the same image. A row of thirty books is therefore a
 * single draw call, which keeps the library cheap to render.
 *
 * Each book is a described object (see `B()` and js/content/library-books.js),
 * not a coloured box:
 *   - its cross-section has a rounded spine, boards with a little thickness
 *     and, on hardcovers, a page block set back from the boards' edges;
 *   - its head and tail show the page block framed by the two boards;
 *   - its spine is set the way that kind of binding is set: lettering in
 *     foil or ink, rules, a leather label, raised bands, a series panel, or
 *     nothing at all. Lettering on books without a title is drawn as lines
 *     of type too small to read from where the visitor stands, so the
 *     library looks lettered without inventing titles or authors. Give a
 *     book a title (library-books.js) and it is lettered for real.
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
  walnut: '#4e3626',
  claret: '#6d3236',
};

const PAGE = '#e9e0cb';
const FOIL = '#c6a465';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** How each binding is built: board thickness, spine roundness, corner radius. */
const BUILD = {
  cloth: { board: 0.26, bulge: 1, corner: 0.32, block: true },
  quarter: { board: 0.28, bulge: 1, corner: 0.34, block: true },
  leather: { board: 0.3, bulge: 1.15, corner: 0.38, block: true },
  set: { board: 0.27, bulge: 1, corner: 0.32, block: true },
  jacket: { board: 0.3, bulge: 0.55, corner: 0.2, block: true },
  paperback: { board: 0.05, bulge: 0.12, corner: 0.1, block: false },
  archive: { board: 0.2, bulge: 0, corner: 0.12, block: false },
};

/**
 * @param {object} o
 * @param {Array} o.items      left to right; see the kinds below
 * @param {number} o.x0        left end of the row (cm)
 * @param {number} o.y         shelf top surface
 * @param {number} o.z         plane of the book spines (front)
 * @param {number} o.seed
 * Item kinds:
 *   { book: true, T, H, D?, style, color, ... }   standing book (see B())
 *   { stack: [{T, H, D, style, color}], rot? }     books lying flat
 *   { space: cm }                                  empty shelf
 *   { slot: id, width }                            reserved (returns its x)
 *   { object: (x, y, z) => width }                 custom object
 * Returns every book placed, as `books`, so the catalogue can list them.
 */
export function buildRow({ items, x0, y, z, seed = 1, ppc = 16 }) {
  const rand = seededRandom(seed);
  const specs = [];
  const reserved = {};
  let x = x0;
  let prev = null; // the last standing book, for leaning against

  for (const item of items) {
    if (item.space) {
      x += item.space;
      prev = null;
    } else if (item.slot) {
      reserved[item.slot] = x;
      x += item.width;
      prev = { H: 24 };
    } else if (item.object) {
      x += item.object(x, y, z);
      prev = null;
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
      prev = null;
    } else if (item.book) {
      const D = item.D ?? 13 + item.H * 0.35;
      const cz = z - D / 2 - (item.back ?? rand() * 1.1);
      const lean = prev && item.lean ? item.lean : 0;
      if (lean) {
        // Leaning to the left against its neighbour, bottom kicked out into
        // the gap: pivot on the bottom-left corner until the book's left face
        // touches the neighbour's top corner (or its own top corner touches
        // a taller neighbour).
        const cos = Math.cos(lean);
        const sin = Math.sin(lean);
        const xb = x + (prev.H < item.H * cos ? prev.H * Math.tan(lean) : item.H * sin);
        specs.push({
          ...item,
          D,
          cx: xb + (item.T / 2) * cos - (item.H / 2) * sin,
          cy: y + (item.T / 2) * sin + (item.H / 2) * cos,
          cz,
          rz: lean,
          footX: xb + item.T / 2,
        });
        x = xb + item.T * cos + 0.1;
        prev = null;
      } else {
        specs.push({ ...item, D, cx: x + item.T / 2, cy: y + item.H / 2, cz });
        x += item.T + 0.05 + rand() * 0.12;
        prev = item;
      }
    }
  }

  // ---- Texture atlas -------------------------------------------------------
  // Each book owns a column: its spine (pw × ph), then a cover swatch, and a
  // head/tail swatch in the strip along the bottom of the atlas.
  const pad = 2;
  const edgeH = 24;
  let atlasW = 0;
  let atlasH = 0;
  for (const s of specs) {
    s.pw = Math.ceil(s.T * ppc);
    s.ph = Math.ceil(s.H * ppc);
    atlasW += s.pw + pad * 2 + 10;
    atlasH = Math.max(atlasH, s.ph + pad * 2);
  }
  atlasH = Math.max(atlasH + edgeH + 4, 64);
  atlasW = Math.max(16, atlasW);
  const color = canvas(atlasW, atlasH);
  const surf = canvas(atlasW, atlasH);
  const ctx = color.getContext('2d');
  const sctx = surf.getContext('2d');
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, atlasW, atlasH);
  sctx.fillStyle = 'rgb(0,235,0)'; // matte by default (G = roughness, B = metalness)
  sctx.fillRect(0, 0, atlasW, atlasH);
  const edgeY = atlasH - edgeH;

  let ax = 0;
  for (const s of specs) {
    s.ax = ax + pad;
    s.ay = pad;
    s.ey = edgeY;
    drawSpine(ctx, sctx, s, ppc, rand);
    drawEdges(ctx, s, edgeH, rand);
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
    const g = bookGeometry(s);
    remapUV(g, s, atlasW, atlasH, edgeH);
    let m;
    if (s.lying) {
      // Lay it down: the spine still faces the room.
      m = at(s.cx, s.cy, s.cz, 0, s.ry, Math.PI / 2);
      footprints.push({ x: s.cx, z: s.cz, w: s.H, d: s.D, ry: s.ry });
    } else {
      m = at(s.cx, s.cy, s.cz, 0, 0, s.rz ?? 0);
      footprints.push({ x: s.footX ?? s.cx, z: s.cz, w: s.T, d: s.D, ry: 0 });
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
  return { group, reserved, end: x, books: specs };
}

/* ---------------------------------------------------------------- geometry */

/**
 * A book as a prism along its height whose cross-section is drawn the way a
 * bound book is made: a rounded spine, two boards, and (for hardcovers) a
 * page block set slightly back from the boards' fore-edges, with the slight
 * hollow a rounded-and-backed text block has.
 */
function bookGeometry(s) {
  const { T, H, D } = s;
  const b = BUILD[s.style] ?? BUILD.cloth;
  const r = Math.min(b.corner, T * 0.2);
  const bulge = Math.min(0.32, (0.07 * T + 0.04) * b.bulge);
  const bt = Math.min(b.board, T * 0.15);
  const pts = [];
  const nrm = [];
  const push = (x, z, nx, nz) => {
    const l = Math.hypot(nx, nz) || 1;
    pts.push([x, z]);
    nrm.push([nx / l, nz / l]);
  };
  const half = T / 2;
  const zs = D / 2; // spine plane
  const zf = -D / 2; // fore-edge
  // Fore-edge, left board corner.
  push(-half, zf + 0.06, -1, -0.4);
  // Left side towards the spine.
  push(-half, zs - r, -1, 0);
  // Left spine corner.
  for (let i = 1; i <= 3; i++) {
    const a = Math.PI - (i / 3) * (Math.PI / 2);
    push(-half + r + Math.cos(a) * r, zs - r + Math.sin(a) * r, Math.cos(a), Math.sin(a));
  }
  // The rounded spine.
  const sw = T - 2 * r;
  const n = 8;
  for (let i = 1; i < n; i++) {
    const u = -1 + (2 * i) / n;
    const dz = (-4 * bulge * u) / sw;
    push(u * (sw / 2), zs + bulge * (1 - u * u), -dz, 1);
  }
  // Right spine corner.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 - (i / 3) * (Math.PI / 2);
    push(half - r + Math.cos(a) * r, zs - r + Math.sin(a) * r, Math.cos(a), Math.sin(a));
  }
  push(half, zs - r, 1, 0);
  push(half, zf + 0.06, 1, -0.4);
  if (b.block) {
    // Board edge, then the page block, set back and slightly hollow.
    push(half - bt, zf, 0.2, -1);
    push(half - bt, zf + 0.22, 1, 0);
    for (let i = 1; i < 6; i++) {
      const u = 1 - (2 * i) / 6;
      push(u * (half - bt), zf + 0.22 + 0.12 * (1 - u * u), 0, -1);
    }
    push(-(half - bt), zf + 0.22, -1, 0);
    push(-(half - bt), zf, -0.2, -1);
  }

  const position = [];
  const normal = [];
  const y0 = -H / 2;
  const y1 = H / 2;
  const count = pts.length;
  for (let k = 0; k < count; k++) {
    const j = (k + 1) % count;
    const [ax, az] = pts[k];
    const [bx, bz] = pts[j];
    let [anx, anz] = nrm[k];
    let [bnx, bnz] = nrm[j];
    // Hard edges where the outline turns sharply (board edge, page block):
    // there the wall uses its own flat normal instead of the smoothed one.
    const fx = bz - az;
    const fz = -(bx - ax);
    const fl = Math.hypot(fx, fz) || 1;
    let nfx = fx / fl;
    let nfz = fz / fl;
    if (nfx * (anx + bnx) + nfz * (anz + bnz) < 0) {
      nfx = -nfx;
      nfz = -nfz;
    }
    if (anx * nfx + anz * nfz < 0.7) [anx, anz] = [nfx, nfz];
    if (bnx * nfx + bnz * nfz < 0.7) [bnx, bnz] = [nfx, nfz];
    position.push(ax, y0, az, ax, y1, az, bx, y1, bz, ax, y0, az, bx, y1, bz, bx, y0, bz);
    normal.push(anx, 0, anz, anx, 0, anz, bnx, 0, bnz, anx, 0, anz, bnx, 0, bnz, bnx, 0, bnz);
  }
  const contour = pts.map(([px, pz]) => new THREE.Vector2(px, pz));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  for (const [i0, i1, i2] of tris) {
    position.push(pts[i0][0], y1, pts[i0][1], pts[i1][0], y1, pts[i1][1], pts[i2][0], y1, pts[i2][1]);
    normal.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    position.push(pts[i0][0], y0, pts[i0][1], pts[i1][0], y0, pts[i1][1], pts[i2][0], y0, pts[i2][1]);
    normal.push(0, -1, 0, 0, -1, 0, 0, -1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  fixWinding(g);
  return g;
}

/** Flips any triangle whose winding disagrees with its normals (so it faces outwards). */
function fixWinding(g) {
  const p = g.attributes.position.array;
  const nr = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i];
    const uy = p[i + 4] - p[i + 1];
    const uz = p[i + 5] - p[i + 2];
    const vx = p[i + 6] - p[i];
    const vy = p[i + 7] - p[i + 1];
    const vz = p[i + 8] - p[i + 2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const dot = cx * (nr[i] + nr[i + 3] + nr[i + 6]) + cy * (nr[i + 1] + nr[i + 4] + nr[i + 7]) + cz * (nr[i + 2] + nr[i + 5] + nr[i + 8]);
    if (dot < 0) {
      for (let k = 0; k < 3; k++) {
        [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
        [nr[i + 3 + k], nr[i + 6 + k]] = [nr[i + 6 + k], nr[i + 3 + k]];
      }
    }
  }
}

/** Maps a book's faces into its atlas regions by face direction. */
function remapUV(g, s, aw, ah, edgeH) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const fx = Math.min(1, Math.max(0, (px + s.T / 2) / s.T));
    let u;
    let v;
    if (Math.abs(ny) > 0.6) {
      // Head and tail: across the thickness, and along the depth so the
      // leaves show their fine lines.
      u = (s.ax + fx * s.pw) / aw;
      v = 1 - (s.ey + 2 + (1 - (pz + s.D / 2) / s.D) * (edgeH - 6)) / ah;
    } else if (nz > 0.25) {
      // Spine (wrapping round the rounded corners).
      u = (s.ax + fx * s.pw) / aw;
      v = 1 - (s.ay + (1 - (py + s.H / 2) / s.H) * s.ph) / ah;
    } else if (Math.abs(nx) > 0.6 && Math.abs(px) > s.T / 2 - 0.05) {
      u = (s.sx + 4) / aw;
      v = 1 - (s.ay + (1 - (py + s.H / 2) / s.H) * s.ph) / ah;
    } else {
      // Fore-edge of the page block.
      u = (s.ax + fx * s.pw) / aw;
      v = 1 - (s.ey + edgeH / 2) / ah;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/* ---------------------------------------------------------------- drawing */

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, amt) {
  const [r, g, b] = hexRgb(hex).map((v) => Math.round(Math.max(0, Math.min(255, v + amt * 255))));
  return `rgb(${r},${g},${b})`;
}
const luma = (hex) => {
  const [r, g, b] = hexRgb(hex);
  return r * 0.3 + g * 0.59 + b * 0.11;
};

/**
 * The head and tail: the page block framed by the two boards' edges.
 * Some older books have a toned top edge.
 */
function drawEdges(ctx, s, edgeH, rand) {
  const { ax, pw, ey } = s;
  const b = BUILD[s.style] ?? BUILD.cloth;
  const rim = Math.max(1, Math.round((b.board / s.T) * pw));
  ctx.fillStyle = s.edge ?? PAGE;
  ctx.fillRect(ax, ey, pw, edgeH);
  // Fine lines of the leaves, slightly irregular.
  for (let x = ax + rim; x < ax + pw - rim; x += 1) {
    ctx.fillStyle = `rgba(110,90,60,${0.04 + rand() * 0.1})`;
    ctx.fillRect(x, ey, 1, edgeH);
  }
  if (s.toned) {
    ctx.fillStyle = 'rgba(120,96,60,0.16)';
    ctx.fillRect(ax, ey, pw, edgeH);
  }
  // Board edges either side, and the binding turned over at the spine.
  const board = s.cover ?? s.color;
  ctx.fillStyle = shade(board, -0.05);
  ctx.fillRect(ax, ey, rim, edgeH);
  ctx.fillRect(ax + pw - rim, ey, rim, edgeH);
  ctx.fillStyle = shade(s.color, -0.08);
  ctx.fillRect(ax, ey, pw, 3);
}

/**
 * Lines of type too small to read. Each word is a run of letter-sized marks
 * (capitals a little taller than lower case, the odd ascender, narrow gaps
 * between letters and wider ones between words), so from the visitor's
 * distance a spine reads as lettered, the way real titles do, without
 * spelling anything. `vertical` runs top to bottom, as titles on narrow
 * spines do.
 */
function lettering(ctx, { x, y, length, size, vertical = true, words, rand, alpha = 0.9, caps = rand() < 0.5 }) {
  const glyphs = [];
  let total = 0;
  for (let w = 0; w < words; w++) {
    const n = 2 + Math.floor(rand() * 7);
    for (let i = 0; i < n; i++) {
      const tall = caps || i === 0 || rand() < 0.18;
      const g = { len: size * (0.42 + rand() * 0.3), h: size * (tall ? 0.72 : 0.52), gap: size * 0.1 };
      glyphs.push(g);
      total += g.len + g.gap;
    }
    glyphs[glyphs.length - 1].gap = size * 0.5;
    total += size * 0.4;
  }
  const scale = total > length ? length / total : 1;
  let p = -(total * scale) / 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  for (const g of glyphs) {
    const len = g.len * scale;
    const h = g.h * Math.min(1, scale * 1.4);
    // Letters sit on a common baseline (the right edge, read down the spine).
    if (vertical) ctx.fillRect(x + size * 0.36 - h, y + p, h, len);
    else ctx.fillRect(x + p, y + size * 0.36 - h, len, h);
    p += len + g.gap * scale;
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
  ctx.fill();
}

/** Real lettering, for books that have been given a title. */
function title(ctx, text, { x, y, size, vertical, maxLength, font = 'Literata', weight = 500 }) {
  ctx.save();
  ctx.translate(x, y);
  if (vertical) ctx.rotate(Math.PI / 2);
  let px = size;
  ctx.font = `${weight} ${px}px ${font}`;
  while (ctx.measureText(text).width > maxLength && px > 4) {
    px *= 0.92;
    ctx.font = `${weight} ${px}px ${font}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Draws one spine at (s.ax, s.ay) in the atlas, in the style requested. */
function drawSpine(ctx, sctx, s, ppc, rand) {
  const { ax, ay, pw, ph } = s;
  const P = (cm) => cm * ppc;
  const base = s.color;
  const dark = luma(base) < 120;
  const ink = dark ? 'rgba(236,226,206,0.88)' : 'rgba(36,30,24,0.82)';
  const blind = dark ? 'rgba(0,0,0,0.3)' : 'rgba(60,44,28,0.22)';
  ctx.save();
  ctx.beginPath();
  ctx.rect(ax, ay, pw, ph);
  ctx.clip();
  sctx.save();
  sctx.beginPath();
  sctx.rect(ax, ay, pw, ph);
  sctx.clip();

  // ---- Material ----------------------------------------------------------
  ctx.fillStyle = base;
  ctx.fillRect(ax, ay, pw, ph);
  if (s.style === 'leather') {
    // Grain: small irregular pores and creases.
    for (let i = 0; i < pw * ph * 0.06; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,235,210,0.05)';
      ctx.fillRect(ax + rand() * pw, ay + rand() * ph, 1 + rand() * 2, 1);
    }
    sctx.fillStyle = 'rgb(0,175,0)';
    sctx.fillRect(ax, ay, pw, ph);
  } else if (s.style === 'jacket' || s.style === 'paperback') {
    for (let yy = ay; yy < ay + ph; yy += 3) {
      ctx.fillStyle = `rgba(0,0,0,${rand() * 0.015})`;
      ctx.fillRect(ax, yy, pw, 1);
    }
    if (s.style === 'jacket') {
      sctx.fillStyle = 'rgb(0,200,0)';
      sctx.fillRect(ax, ay, pw, ph);
    }
  } else {
    // Book cloth: a fine weave.
    for (let yy = ay; yy < ay + ph; yy += 2) {
      ctx.fillStyle = `rgba(0,0,0,${0.02 + rand() * 0.04})`;
      ctx.fillRect(ax, yy, pw, 1);
    }
    for (let xx = ax; xx < ax + pw; xx += 2) {
      ctx.fillStyle = `rgba(255,255,255,${rand() * 0.025})`;
      ctx.fillRect(xx, ay, 1, ph);
    }
  }
  // Light has faded some spines unevenly over the years.
  if (s.faded) {
    const g = ctx.createLinearGradient(0, ay, 0, ay + ph);
    g.addColorStop(0, `rgba(235,225,205,${s.faded})`);
    g.addColorStop(0.7, `rgba(235,225,205,${s.faded * 0.5})`);
    g.addColorStop(1, 'rgba(235,225,205,0)');
    ctx.fillStyle = g;
    ctx.fillRect(ax, ay, pw, ph);
  }
  // Rounded spine: light falls off towards both edges.
  const g = ctx.createLinearGradient(ax, 0, ax + pw, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.2)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.035)');
  g.addColorStop(0.62, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(ax, ay, pw, ph);
  // Rubbing at head and tail.
  if (s.style !== 'paperback' && s.style !== 'archive') {
    for (const [yy, dir] of [[ay, 1], [ay + ph, -1]]) {
      const gg = ctx.createLinearGradient(0, yy, 0, yy + dir * P(0.5));
      gg.addColorStop(0, 'rgba(255,240,220,0.12)');
      gg.addColorStop(1, 'rgba(255,240,220,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(ax, Math.min(yy, yy + dir * P(0.5)), pw, P(0.5));
    }
  }

  // ---- Finishing -----------------------------------------------------------
  const cx = ax + pw / 2;
  const foil = (draw) => {
    ctx.fillStyle = FOIL;
    draw(ctx);
    sctx.fillStyle = 'rgb(0,80,255)';
    draw(sctx);
  };
  const tone = (style, draw) => {
    if (style === 'foil') foil(draw);
    else {
      ctx.fillStyle = style === 'blind' ? blind : ink;
      draw(ctx);
    }
  };
  const rules = (style, at, double = false) =>
    tone(style, (c) => {
      for (const yy of at) {
        c.fillRect(ax + 1, yy, pw - 2, Math.max(1, P(0.05)));
        if (double) c.fillRect(ax + 1, yy + P(0.18), pw - 2, Math.max(1, P(0.025)));
      }
    });
  const size = Math.min(P(0.42), pw * 0.36);
  const spineTitle = (style, from, length) =>
    tone(style, (c) =>
      s.title
        ? title(c, s.title, { x: cx, y: from + length / 2, size: Math.min(pw * 0.62, P(0.7)), vertical: true, maxLength: length })
        : lettering(c, { x: cx, y: from + length / 2, length, size, words: 2 + Math.floor(rand() * 3), rand })
    );
  const author = (style, yy, length) =>
    tone(style, (c) =>
      s.author
        ? title(c, s.author, { x: cx, y: yy, size: Math.min(pw * 0.5, P(0.45)), vertical: true, maxLength: length })
        : lettering(c, { x: cx, y: yy, length, size: size * 0.8, words: 1 + Math.floor(rand() * 2), rand })
    );
  const imprint = (style, yy) =>
    tone(style, (c) => lettering(c, { x: cx, y: yy, length: Math.min(pw * 0.7, P(1.6)), size: Math.min(P(0.26), pw * 0.22), vertical: false, words: 1, rand }));

  const L = s.layout;
  switch (s.style) {
    case 'cloth':
    case 'quarter': {
      const t = s.finish ?? 'foil';
      if (L === 'plain') {
        if (rand() > 0.5) rules('blind', [ay + P(1.1), ay + ph - P(1.1)]);
      } else if (L === 'label') {
        // A darker label near the head, lettered across.
        const lh = Math.min(P(3.2), ph * 0.14);
        const ly = ay + ph * (0.1 + rand() * 0.04);
        ctx.fillStyle = s.labelColor ?? shade(base, -0.14);
        ctx.fillRect(ax + 1, ly, pw - 2, lh);
        rules('foil', [ly + P(0.15), ly + lh - P(0.2)]);
        foil((c) => lettering(c, { x: cx, y: ly + lh * 0.5, length: pw * 0.7, size: Math.min(P(0.3), lh * 0.2), vertical: false, words: 1, rand }));
        if (rand() > 0.4) rules(t, [ay + ph - P(1.2)]);
      } else {
        // Lettered down the spine between fillets.
        rules(t, [ay + P(1.0 + rand() * 0.5), ay + ph - P(1.0)], rand() > 0.6);
        spineTitle(t, ay + ph * (0.14 + rand() * 0.06), ph * (0.42 + rand() * 0.16));
        if (rand() > 0.35) author(t, ay + ph * 0.8, ph * 0.12);
        if (rand() > 0.6) imprint(t, ay + ph - P(2.0));
      }
      break;
    }
    case 'set': {
      // Matching volumes: a panel near the head, the volume number below.
      ctx.fillStyle = s.labelColor ?? shade(base, -0.12);
      ctx.fillRect(ax + 1, ay + P(2.4), pw - 2, P(3.2));
      rules('foil', [ay + P(2.4), ay + P(5.55), ay + P(0.9), ay + ph - P(0.9)]);
      foil((c) => {
        lettering(c, { x: cx, y: ay + P(4.0), length: pw * 0.68, size: Math.min(P(0.28), pw * 0.16), vertical: false, words: 1, rand });
        c.font = `500 ${P(0.6)}px Literata`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        if ('letterSpacing' in c) c.letterSpacing = `${P(0.08)}px`;
        c.fillText(ROMAN[(s.n ?? 1) - 1] ?? String(s.n), cx, ay + P(7.2));
      });
      break;
    }
    case 'leather': {
      // Raised bands dividing the spine into panels; a label in the second.
      const nb = s.bands ?? 5;
      const top = 0.08;
      const bottom = 0.9;
      const step = (bottom - top) / nb;
      for (let i = 0; i <= nb; i++) {
        const yy = ay + ph * (top + i * step);
        ctx.fillStyle = 'rgba(25,12,4,0.38)';
        ctx.fillRect(ax, yy - P(0.22), pw, P(0.44));
        ctx.fillStyle = 'rgba(255,228,196,0.16)';
        ctx.fillRect(ax, yy - P(0.22), pw, P(0.12));
      }
      rules(s.finish ?? 'foil', Array.from({ length: nb + 1 }, (_, i) => ay + ph * (top + i * step) + P(0.32)));
      const ly = ay + ph * (top + step) + P(0.4);
      const lh = ph * step - P(0.8);
      ctx.fillStyle = s.labelColor ?? (luma(base) < 80 ? PALETTE.claret : '#2b2220');
      ctx.fillRect(ax + 2, ly, pw - 4, lh);
      foil((c) => {
        if (s.title) title(c, s.title, { x: cx, y: ly + lh / 2, size: Math.min(P(0.42), lh * 0.3), vertical: false, maxLength: pw * 0.8 });
        else {
          lettering(c, { x: cx, y: ly + lh * 0.38, length: pw * 0.72, size: Math.min(P(0.28), lh * 0.16), vertical: false, words: 1, rand });
          lettering(c, { x: cx, y: ly + lh * 0.66, length: pw * 0.5, size: Math.min(P(0.22), lh * 0.13), vertical: false, words: 1, rand });
        }
      });
      break;
    }
    case 'jacket': {
      // A printed jacket: the title down the spine, the author, an imprint at the tail.
      const accent = s.accent ?? shade(base, -0.2);
      if (L === 'band') {
        ctx.fillStyle = accent;
        ctx.fillRect(ax, ay + ph * 0.66, pw, ph * 0.08);
      }
      ctx.fillStyle = L === 'accent' ? accent : ink;
      const t0 = ay + ph * (0.1 + rand() * 0.05);
      const len = ph * (0.38 + rand() * 0.14);
      if (s.title) title(ctx, s.title, { x: cx, y: t0 + len / 2, size: Math.min(pw * 0.6, P(0.75)), vertical: true, maxLength: len, weight: 600 });
      else lettering(ctx, { x: cx, y: t0 + len / 2, length: len, size: Math.min(P(0.5), pw * 0.4), words: 2 + Math.floor(rand() * 2), rand });
      ctx.fillStyle = ink;
      if (s.author) title(ctx, s.author, { x: cx, y: t0 + len + ph * 0.08, size: Math.min(pw * 0.45, P(0.42)), vertical: true, maxLength: ph * 0.12 });
      else lettering(ctx, { x: cx, y: t0 + len + ph * 0.08, length: ph * 0.1, size: size * 0.75, words: 2, rand, alpha: 0.7 });
      lettering(ctx, { x: cx, y: ay + ph - P(1.6), length: Math.min(pw * 0.66, P(1.4)), size: Math.min(P(0.24), pw * 0.2), vertical: false, words: 1, rand, alpha: 0.75 });
      break;
    }
    case 'paperback': {
      if (L === 'band') {
        ctx.fillStyle = s.accent ?? '#9c3d2e';
        ctx.fillRect(ax, ay + P(0.6), pw, P(1.3));
      }
      ctx.fillStyle = ink;
      const t0 = ay + ph * 0.16;
      const len = ph * 0.5;
      if (s.title) title(ctx, s.title, { x: cx, y: t0 + len / 2, size: Math.min(pw * 0.6, P(0.55)), vertical: true, maxLength: len });
      else lettering(ctx, { x: cx, y: t0 + len / 2, length: len, size: Math.min(P(0.36), pw * 0.36), words: 2 + Math.floor(rand() * 3), rand });
      lettering(ctx, { x: cx, y: ay + ph * 0.8, length: ph * 0.1, size: Math.min(P(0.28), pw * 0.28), words: 1, rand, alpha: 0.75 });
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
      // Finger pull.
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

/**
 * Describes one standing book.
 * @param {number} T thickness, H height (cm)
 * @param {'cloth'|'quarter'|'leather'|'set'|'jacket'|'paperback'|'archive'} style binding
 * @param {string} color binding colour
 * @param {object} extra optional: D depth, layout ('lettered' | 'label' | 'plain' | 'band' | 'accent'),
 *   finish ('foil' | 'ink' | 'blind'), accent, labelColor, cover (side colour of a quarter binding),
 *   n (number in a set), bands, faded (0–0.3), toned, lean (radians), title, author
 */
export const B = (T, H, style, color, extra = {}) => ({ book: true, T, H, style, color, ...extra });
