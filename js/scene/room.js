import * as THREE from 'three';
import { board, merge, at } from './geometry.js';
import { woodTextures } from './procedural/wood.js';
import { makeNoise } from './procedural/noise.js';
import { canvas, dataTexture, normalFromHeight } from './procedural/maps.js';
import { buildRow, B, PALETTE } from './shelf-books.js';
import { BOOK_OVERRIDES, ADDED_BOOKS } from '../content/library-books.js';
import { plasterTexture } from './textures.js';
import { seededRandom } from '../core/math.js';

/**
 * The room: a wall of built-in walnut bookcases, floor to ceiling.
 *
 * It is wider and taller than the screen on purpose. The visitor stands at
 * the centre bay, at eye level with the shelf that holds the four portfolio
 * books, and as they look around (see camera-rig.js) the rest of the case
 * comes into view: more bays to either side, the upper shelves and cornice
 * above, the lower shelves and the base cupboards below. Nothing ends at the
 * edge of the screen.
 *
 * Construction, as a cabinetmaker would build it:
 *   - a plinth, recessed for the feet, carrying base cupboards with
 *     frame-and-panel doors and slim brass pulls;
 *   - a deeper counter on top of the cupboards;
 *   - the open case: uprights (stiles) proud of the shelves, shelves with a
 *     deeper front lipping that hides a strip of warm light under each one,
 *     and back panels covered in grasscloth;
 *   - a top rail and stepped cornice meeting the ceiling.
 *
 * World units are centimetres. z = 0 is the front edge of the shelves; the
 * back panels are at z = −CASE.depth. The main shelf's top surface is y = 0.
 */
export const CASE = {
  floor: -142,
  ceiling: 128,
  depth: 30,
  board: 2.6, // shelf board
  lip: 4.2, // visible height of a shelf's front lipping
  stile: 3.8,
  centre: 48, // half the centre bay's inner width
  bay: 72, // inner width of the side bays
  sideBays: 2,
  rows: [-31, 0, 37, 74], // top surfaces of the open shelves
  counter: -62, // top of the cupboards' counter
  counterT: 3.2,
  top: 108, // underside of the top rail
};

/** The x extents of every bay, left to right: [{x0, x1, kind}]. */
export function bays() {
  const { centre, bay, stile, sideBays } = CASE;
  const out = [{ x0: -centre, x1: centre, kind: 'centre', index: 0 }];
  let edge = centre;
  for (let i = 1; i <= sideBays; i++) {
    const x0 = edge + stile;
    out.push({ x0, x1: x0 + bay, kind: 'side', index: i });
    out.unshift({ x0: -(x0 + bay), x1: -x0, kind: 'side', index: -i });
    edge = x0 + bay;
  }
  return out;
}

export function buildRoom(scene, designs) {
  const group = new THREE.Group();
  group.name = 'room';
  scene.add(group);

  const wood = woodTextures('walnut');
  const walnut = new THREE.MeshStandardMaterial({
    map: wood.map,
    normalMap: wood.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: wood.roughnessMap,
    roughness: 1,
    metalness: 0,
  });
  const brass = new THREE.MeshStandardMaterial({ color: '#b39260', roughness: 0.36, metalness: 1 });

  const allBays = bays();
  buildCarcass(group, walnut, allBays);
  buildBackPanels(group, allBays);
  buildCupboards(group, walnut, brass, allBays);
  buildShell(group, allBays);
  const { slots, catalogue } = fillShelves(group, designs, allBays, brass);

  return { group, slots, catalogue };
}

/* ------------------------------------------------------------------------ */

/** Uprights, shelves with lipping, counter, top rail and cornice: one mesh. */
function buildCarcass(group, walnut, allBays) {
  const { depth, board: bt, lip, stile, rows, counter, counterT, top, ceiling } = CASE;
  const parts = [];
  let seed = 1;
  const add = (sx, sy, sz, x, y, z, grain, radius = 0.22) =>
    parts.push({ geometry: board(sx, sy, sz, { grain, radius, seed: seed++ }), matrix: at(x, y, z) });

  const left = allBays[0].x0 - stile;
  const right = allBays[allBays.length - 1].x1 + stile;
  const caseBottom = counter;
  const caseTop = top + 12;

  // Uprights: one between every pair of bays and at both ends, 1 cm proud of the shelves.
  const stileXs = [allBays[0].x0 - stile / 2, ...allBays.map((b) => b.x1 + stile / 2)];
  for (const x of stileXs) add(stile, caseTop - caseBottom, depth + 1.0, x, (caseTop + caseBottom) / 2, -depth / 2 + 0.5, 'y', 0.3);

  // Shelves: a board, with a deeper front lip that hides the light strip.
  for (const b of allBays) {
    const w = b.x1 - b.x0;
    const cx = (b.x0 + b.x1) / 2;
    for (const y of rows) {
      add(w, bt, depth - 1.6, cx, y - bt / 2, -depth / 2 - 0.8, 'x', 0.12);
      add(w, lip, 1.6, cx, y - lip / 2, -0.8, 'x', 0.25);
    }
  }

  // Counter over the cupboards: deeper, with a softly rounded front edge.
  add(right - left + 6, counterT, depth + 13, (left + right) / 2, counter - counterT / 2, -depth / 2 + 5.5, 'x', 0.9);

  // Top rail, then a stepped cornice up to the ceiling.
  add(right - left, 12, depth + 1.0, (left + right) / 2, top + 6, -depth / 2 + 0.5, 'x', 0.3);
  add(right - left + 3, 2.4, depth + 3.5, (left + right) / 2, top + 13.2, -depth / 2 + 1.75, 'x', 0.6);
  add(right - left + 6, ceiling - (top + 14.4), depth + 5, (left + right) / 2, (ceiling + top + 14.4) / 2, -depth / 2 + 2.5, 'x', 0.3);

  const mesh = new THREE.Mesh(merge(parts), walnut);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Warm light strips under every shelf, behind the lipping (seen from below
  // on the shelves above eye level).
  const strip = new THREE.MeshBasicMaterial({ color: '#fff1d8' });
  const stripParts = [];
  for (const b of allBays) {
    for (const y of rows.slice(1)) {
      const g = new THREE.BoxGeometry(b.x1 - b.x0 - 4, 0.25, 0.9);
      stripParts.push({ geometry: g, matrix: at((b.x0 + b.x1) / 2, y - bt - 0.15, -2.4) });
    }
  }
  group.add(new THREE.Mesh(merge(stripParts), strip));
}

/**
 * Grasscloth back panels. The light from the strip under each shelf is
 * baked in as an emissive wash (strongest a hand's width below the shelf,
 * fading downwards), and the occlusion where the panel meets the shelves
 * and uprights is painted into its colour.
 */
function buildBackPanels(group, allBays) {
  const { depth, counter, top } = CASE;
  const height = top - counter;
  const textures = new Map();
  for (const b of allBays) {
    const w = b.x1 - b.x0;
    const key = Math.round(w);
    if (!textures.has(key)) textures.set(key, backPanelTextures(w, height));
    const t = textures.get(key);
    const mat = new THREE.MeshStandardMaterial({
      map: t.map,
      normalMap: t.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      emissive: '#ffcf96',
      emissiveMap: t.wash,
      emissiveIntensity: b.kind === 'centre' ? 0.22 : 0.18,
      roughness: 0.92,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, height), mat);
    m.position.set((b.x0 + b.x1) / 2, counter + height / 2, -depth);
    m.receiveShadow = true;
    group.add(m);
  }
}

function backPanelTextures(w, h) {
  const ppc = 4;
  const W = Math.round(w * ppc);
  const H = Math.round(h * ppc);
  const { rows, counter, top, board: bt } = CASE;
  const toY = (y) => (top - y) * ppc;
  const rand = seededRandom(Math.round(w * 13));
  const { noise2 } = makeNoise(17);

  // Colour: warm stone grasscloth with horizontal fibres.
  const color = canvas(W, H);
  const ctx = color.getContext('2d');
  ctx.fillStyle = '#4b5a4c';
  ctx.fillRect(0, 0, W, H);
  const height = new Float32Array(W * H).fill(0.5);
  for (let y = 0; y < H; y++) {
    const fibre = noise2(0.5, y * 0.9, 4, 1e6) * 0.5 + noise2(3.1, y * 2.3, 4, 1e6) * 0.5;
    for (let x = 0; x < W; x++) {
      const n = noise2(x * 0.02, y * 0.9, 1e6, 1e6);
      height[y * W + x] = fibre * 0.6 + n * 0.4;
    }
    const a = (fibre - 0.5) * 0.18;
    ctx.fillStyle = a > 0 ? `rgba(230,236,214,${a * 0.7})` : `rgba(20,26,18,${-a})`;
    ctx.fillRect(0, y, W, 1);
  }
  // Vertical seams between grasscloth widths every ~91 cm are hidden by
  // the uprights; slubs give the weave its hand-made irregularity.
  for (let i = 0; i < W * H * 0.0015; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(220,228,200,0.1)' : 'rgba(15,20,12,0.16)';
    ctx.fillRect(rand() * W, rand() * H, 8 + rand() * 40, 1);
  }

  // Occlusion: under each shelf, above each shelf (behind the books) and at the uprights.
  const shelfTops = [...rows, counter];
  for (const y of shelfTops) {
    const under = toY(y - bt);
    if (y !== counter) {
      const g = ctx.createLinearGradient(0, under, 0, under + 7 * ppc);
      g.addColorStop(0, 'rgba(12,14,9,0.45)');
      g.addColorStop(1, 'rgba(12,14,9,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, under, W, 7 * ppc);
    }
    const above = toY(y);
    const g2 = ctx.createLinearGradient(0, above, 0, above - 12 * ppc);
    g2.addColorStop(0, 'rgba(12,14,9,0.42)');
    g2.addColorStop(1, 'rgba(12,14,9,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, above - 12 * ppc, W, 12 * ppc);
  }
  {
    const g = ctx.createLinearGradient(0, 0, 0, 10 * ppc);
    g.addColorStop(0, 'rgba(12,14,9,0.45)');
    g.addColorStop(1, 'rgba(12,14,9,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 10 * ppc);
  }
  for (const side of [0, 1]) {
    const x0 = side ? W : 0;
    const x1 = side ? W - 9 * ppc : 9 * ppc;
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(12,14,9,0.32)');
    g.addColorStop(1, 'rgba(12,14,9,0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(x0, x1), 0, 9 * ppc, H);
  }

  // Light wash from the strip under each shelf (and the top rail).
  const wash = canvas(W, H);
  const wctx = wash.getContext('2d');
  wctx.fillStyle = '#000';
  wctx.fillRect(0, 0, W, H);
  for (const y of [...rows.slice(1), top]) {
    const under = toY(y === top ? top : y - bt);
    const reach = 30 * ppc;
    const g = wctx.createLinearGradient(0, under, 0, under + reach);
    g.addColorStop(0, 'rgba(255,255,255,0.25)');
    g.addColorStop(0.16, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    wctx.fillStyle = g;
    wctx.fillRect(0, under, W, reach);
  }
  // Fade the wash towards the uprights.
  wctx.globalCompositeOperation = 'destination-in';
  const side = wctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.25)');
  side.addColorStop(0.18, 'rgba(0,0,0,1)');
  side.addColorStop(0.82, 'rgba(0,0,0,1)');
  side.addColorStop(1, 'rgba(0,0,0,0.25)');
  wctx.fillStyle = side;
  wctx.fillRect(0, 0, W, H);
  wctx.globalCompositeOperation = 'destination-over';
  wctx.fillStyle = '#000';
  wctx.fillRect(0, 0, W, H);

  return {
    map: dataTexture(color, { repeat: false }),
    wash: dataTexture(wash, { repeat: false }),
    normalMap: dataTexture(normalFromHeight(height, W, H, 1.6, false), { srgb: false, repeat: false }),
  };
}

/* ------------------------------------------------------------------------ */

/** Base cupboards: frame-and-panel doors, brass bar pulls, recessed plinth. */
function buildCupboards(group, walnut, brass, allBays) {
  const { floor, counter, counterT, depth, stile } = CASE;
  const plinth = 10;
  const front = 7.6; // door faces stand forward of the open shelves
  const yTop = counter - counterT - 0.4;
  const yBot = floor + plinth;
  const h = yTop - yBot;
  const parts = [];
  const pulls = [];
  let seed = 100;

  const left = allBays[0].x0 - stile;
  const right = allBays[allBays.length - 1].x1 + stile;

  // Carcass front between doors and the recessed plinth.
  parts.push({ geometry: board(right - left, h + 0.4, 2, { grain: 'x', seed: seed++ }), matrix: at((left + right) / 2, yBot + h / 2, front - 3) });
  parts.push({ geometry: board(right - left, plinth, 2, { grain: 'x', seed: seed++ }), matrix: at((left + right) / 2, floor + plinth / 2, front - 8) });
  parts.push({ geometry: board(right - left, plinth + 0.1, depth + 8, { grain: 'x', seed: seed++ }), matrix: at((left + right) / 2, floor + plinth / 2, front - 9 - (depth + 8) / 2) });

  const door = (x0, x1, handleSide) => {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    const cy = yBot + h / 2;
    const fr = 6.5; // frame width
    const t = 2.0;
    const z = front - 1;
    const add = (sx, sy, sz, x, y, zz, grain, r = 0.18) => parts.push({ geometry: board(sx, sy, sz, { grain, radius: r, seed: seed++ }), matrix: at(x, y, zz) });
    add(fr, h, t, x0 + fr / 2, cy, z, 'y'); // stiles
    add(fr, h, t, x1 - fr / 2, cy, z, 'y');
    add(w - 2 * fr, fr, t, cx, yBot + h - fr / 2, z, 'x'); // rails
    add(w - 2 * fr, fr, t, cx, yBot + fr / 2, z, 'x');
    // The panel sits a few millimetres back, with a raised field.
    add(w - 2 * fr + 0.4, h - 2 * fr + 0.4, 1.0, cx, cy, z - 0.55, 'y', 0.1);
    add(w - 2 * fr - 4.0, h - 2 * fr - 4.0, 1.0, cx, cy, z - 0.25, 'y', 0.6);
    // Slim brass bar pull, near the meeting edge, upper third.
    const px = handleSide > 0 ? x1 - fr / 2 : x0 + fr / 2;
    const bar = new THREE.CylinderGeometry(0.42, 0.42, 16, 20);
    pulls.push({ geometry: bar, matrix: at(px, yTop - 22, z + 2.6) });
    for (const dy of [-6.5, 6.5]) {
      const post = new THREE.CylinderGeometry(0.3, 0.36, 2.2, 14);
      pulls.push({ geometry: post, matrix: at(px, yTop - 22 + dy, z + 1.5, Math.PI / 2) });
    }
  };

  const gap = 0.3;
  for (const b of allBays) {
    const x0 = b.x0 - stile / 2 + gap;
    const x1 = b.x1 + stile / 2 - gap;
    if (b.kind === 'centre') {
      const mid = (x0 + x1) / 2;
      door(x0, mid - gap / 2, 1);
      door(mid + gap / 2, x1, -1);
    } else {
      door(x0, x1, b.index < 0 ? 1 : -1);
    }
  }

  const doors = new THREE.Mesh(merge(parts), walnut);
  doors.castShadow = doors.receiveShadow = true;
  group.add(doors);
  const handles = new THREE.Mesh(merge(pulls), brass);
  handles.castShadow = true;
  group.add(handles);
}

/** Plaster walls around the case, the ceiling and an oak floor. */
function buildShell(group, allBays) {
  const { floor, ceiling, stile } = CASE;
  const plaster = plasterTexture({ color: '#e6ddcf' });
  plaster.repeat.set(3, 3);
  const wallMat = new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.96 });
  const left = allBays[0].x0 - stile;
  const right = allBays[allBays.length - 1].x1 + stile;
  const far = 420;
  for (const [x0, x1] of [[-far, left], [right, far]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, ceiling - floor), wallMat);
    m.position.set((x0 + x1) / 2, (ceiling + floor) / 2, -CASE.depth - 2);
    m.receiveShadow = true;
    group.add(m);
  }
  const ceilingMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * far, 400), wallMat);
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.set(0, ceiling, 160);
  group.add(ceilingMesh);

  const oak = woodTextures('oak', { size: 512, seed: 9 });
  const floorMat = new THREE.MeshStandardMaterial({ map: oak.map, roughnessMap: oak.roughnessMap, roughness: 1, color: '#9c8a74' });
  const floorGeo = new THREE.PlaneGeometry(2 * far, 400);
  const uv = floorGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (2 * far) / 60, uv.getY(i) * 400 / 30);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, floor, 160);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);
}

/* ------------------------------------------------------------------------ */

/**
 * Books and the few objects that share the shelves. The centre bay's main
 * shelf holds the four portfolio volumes in a run of other books; everything
 * else is the owner's library, arranged the way real shelves end up after
 * years: runs of a set, a row of mixed cloth, a few jackets, paperbacks,
 * archive boxes, a stack lying flat, a book leaning into a gap, and the odd
 * object.
 *
 * Every book gets an id ("bay/row/n") and can be given a title, author,
 * size or binding in js/content/library-books.js.
 */
function fillShelves(group, designs, allBays, brass) {
  const rand = seededRandom(5);
  const slots = {};
  const catalogue = [];
  const { rows, counter } = CASE;
  const spineZ = -1.0;

  for (const b of allBays) {
    const isCentre = b.kind === 'centre';
    const ppc = isCentre ? 16 : Math.abs(b.index) === 1 ? 12 : 9;
    const shelfRows = [counter, ...rows];
    shelfRows.forEach((y, ri) => {
      const clear = (ri < shelfRows.length - 1 ? shelfRows[ri + 1] - CASE.board : CASE.top) - y;
      const w = b.x1 - b.x0;
      let items;
      if (isCentre && y === 0) {
        items = mainShelf(designs, group, brass, y, spineZ);
      } else if (y === counter) {
        items = counterItems(rand, w, group, y);
      } else {
        items = collection(rand, w - 0.6, Math.min(clear - 1.5, 31), group, brass, y, spineZ);
      }
      items = catalogueRow(items, `${b.index}/${ri}`, rand);
      const row = buildRow({ items, x0: b.x0 + 0.3, y, z: spineZ, seed: Math.floor(rand() * 1e6), ppc });
      group.add(row.group);
      for (const book of row.books) {
        catalogue.push({
          id: book.id,
          shelf: `${b.index}/${ri}`,
          x: +book.cx.toFixed(1),
          style: book.style,
          T: book.T,
          H: book.H,
          D: +book.D.toFixed(1),
          color: book.color,
          layout: book.layout ?? null,
          title: book.title ?? null,
          author: book.author ?? null,
          lean: book.rz ?? 0,
          lying: !!book.lying,
          interaction: book.interaction ?? null,
        });
      }
      if (isCentre && y === 0) {
        for (const id of Object.keys(designs)) {
          const { T, H, W } = designs[id].dims;
          slots[id] = { x: row.reserved[id] + T / 2, y: y + H / 2 + 0.02, z: -0.9, width: T, height: H, depth: W };
        }
      }
    });
  }
  return { slots, catalogue };
}

/**
 * Gives every book on a row its id, finishes its description (how its
 * spine is set, whether light has faded it) and applies the owner's
 * overrides and additions from library-books.js.
 */
function catalogueRow(items, shelf, rand) {
  const out = [];
  let n = 0;
  const name = (book) => {
    book.id = `${shelf}/${n++}`;
    dress(book, rand);
    const o = BOOK_OVERRIDES[book.id];
    if (o) Object.assign(book, o);
    return book;
  };
  for (const item of items) {
    if (item.book) {
      const book = name(item);
      if (!book.hidden) out.push(book);
      for (const add of ADDED_BOOKS.filter((a) => a.after === book.id)) {
        out.push(dress({ book: true, id: `${book.id}+`, ...add }, rand));
      }
    } else if (item.stack) {
      item.stack = item.stack.map((b) => name({ ...b })).filter((b) => !b.hidden);
      if (item.stack.length) out.push(item);
    } else {
      out.push(item);
    }
  }
  return out;
}

/** Decides, once, how a book's spine is set, unless it has been told. */
function dress(book, rand) {
  const r = rand();
  if (!book.layout) {
    if (book.style === 'cloth' || book.style === 'quarter') book.layout = r < 0.56 ? 'lettered' : r < 0.78 ? 'label' : 'plain';
    else if (book.style === 'jacket') book.layout = r < 0.3 ? 'band' : r < 0.55 ? 'accent' : 'lettered';
    else if (book.style === 'paperback') book.layout = r < 0.45 ? 'band' : 'lettered';
  }
  if (!book.finish && (book.style === 'cloth' || book.style === 'quarter')) {
    const f = rand();
    book.finish = f < 0.55 ? 'foil' : f < 0.85 ? 'ink' : 'blind';
  }
  if (book.faded == null && book.style !== 'paperback' && book.style !== 'archive') book.faded = rand() < 0.22 ? +(0.06 + rand() * 0.12).toFixed(2) : 0;
  if (book.toned == null) book.toned = book.style === 'leather' || rand() < 0.25;
  if (book.style === 'quarter' && !book.cover) book.cover = rand() < 0.5 ? PALETTE.stone : PALETTE.sand;
  return book;
}

/** The main shelf: a run of books with the four volumes in it, a stack and a stone. */
function mainShelf(designs, group, brass, y, z) {
  const P = PALETTE;
  const items = [
    B(2.7, 24.8, 'cloth', P.ink, { layout: 'lettered' }), B(3.0, 22.6, 'quarter', P.walnut, { cover: P.stone }), B(2.3, 23.6, 'cloth', P.olive, { layout: 'plain' }),
    B(2.0, 21.2, 'jacket', P.sand, { accent: P.oxblood, layout: 'band' }),
    B(2.4, 23.4, 'cloth', P.slate, { layout: 'label' }), B(3.2, 24.6, 'cloth', P.stone), B(2.1, 21.8, 'jacket', P.charcoal, { accent: P.terracotta, layout: 'accent' }),
    B(3.6, 25.8, 'leather', '#5a3a28', { bands: 5 }), B(2.6, 23.2, 'cloth', P.sage, { finish: 'ink' }), B(1.8, 20.6, 'paperback', P.ochre, { layout: 'lettered' }),
    B(2.9, 24.0, 'set', P.forest, { n: 1 }), B(2.9, 24.0, 'set', P.forest, { n: 2 }), B(2.9, 24.0, 'set', P.forest, { n: 3 }),
    B(2.2, 22.4, 'cloth', P.tan, { layout: 'plain' }),
  ];
  // The four volumes stand in the run like any other books on the shelf:
  // no gap, no bookends of their own. The run carries on after them and is
  // held by a single bookend further along.
  for (const id of Object.keys(designs)) items.push({ slot: id, width: designs[id].dims.T + 0.14 });
  items.push(
    B(2.5, 23.6, 'cloth', P.stone, { finish: 'ink' }),
    B(3.1, 24.4, 'cloth', P.olive, { layout: 'label' }),
    B(2.0, 21.4, 'jacket', P.ivory, { accent: P.ink, layout: 'accent' }),
    B(2.7, 24.0, 'cloth', P.slate),
    B(2.3, 22.6, 'cloth', P.sage, { layout: 'plain' }),
    B(1.7, 20.8, 'paperback', P.terracotta, { accent: P.sand, layout: 'band' }),
  );
  items.push({ object: (x) => bookend(group, brass, x + 0.3, y, z, -1) });
  items.push({ space: 5 });
  items.push({
    stack: [
      { T: 3.0, H: 27, D: 20, style: 'cloth', color: P.charcoal, layout: 'lettered' },
      { T: 2.4, H: 24.5, D: 18, style: 'cloth', color: P.stone, layout: 'plain' },
      { T: 2.0, H: 22, D: 16, style: 'jacket', color: P.sand, accent: P.oxblood, layout: 'band' },
    ],
    rot: 0.03,
  });
  // A smooth stone on the stack: weight and a natural form among the books.
  items.push({ object: (x) => stone(group, x - 13.5, y + 7.4, z - 10, 8.5) && 0 });
  return items;
}

function counterItems(rand, w, group, y) {
  const P = PALETTE;
  if (rand() > 0.55) return [{ space: w * (0.2 + rand() * 0.4) }, { object: (x) => vessel(group, x, y, -6, Math.floor(rand() * 3)) }];
  return [
    { space: w * (0.15 + rand() * 0.4) },
    { stack: [{ T: 3.2, H: 29, D: 22, style: 'cloth', color: P.slate }, { T: 2.6, H: 26, D: 20, style: 'jacket', color: P.ivory, accent: P.ochre }], rot: -0.05 },
  ];
}

/** A shelf's worth of the owner's library, made of plausible runs. */
function collection(rand, width, maxH, group, brass, y, z) {
  const P = PALETTE;
  const items = [];
  let used = 0;
  const fits = (dw) => used + dw <= width;
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const h = (lo, hi) => Math.min(maxH, lo + rand() * (hi - lo));
  const t = (lo, hi) => +(lo + rand() * (hi - lo)).toFixed(2);
  const push = (item, dw) => {
    items.push(item);
    used += dw;
  };
  const clothColours = [P.slate, P.stone, P.sage, P.olive, P.ink, P.oxblood, P.tan, P.sand, P.charcoal, P.mist, P.forest, P.claret, P.walnut];
  let guard = 0;
  let last = null; // last standing book pushed, so a gap can make it lean

  while (used < width - 3 && guard++ < 200) {
    const r = rand();
    if (r < 0.16) {
      // A numbered set: same colour and height.
      const n = 3 + Math.floor(rand() * 6);
      const T = t(2.4, 3.6);
      const H = h(22, 27);
      const color = pick([P.forest, P.ink, P.oxblood, P.olive, P.slate, P.tan, P.claret]);
      const labelColor = rand() > 0.5 ? undefined : pick([P.charcoal, P.oxblood, P.forest]);
      for (let i = 1; i <= n && fits(T + 0.15); i++) push((last = B(T, H, 'set', color, { n: i, labelColor })), T + 0.15);
    } else if (r < 0.48) {
      // Mixed hardbacks: mostly cloth, now and then a leather or quarter binding.
      const n = 3 + Math.floor(rand() * 7);
      for (let i = 0; i < n; i++) {
        const T = t(1.6, 4.0);
        if (!fits(T + 0.15)) break;
        const style = pick(['cloth', 'cloth', 'cloth', 'quarter', 'leather']);
        push((last = B(T, h(19, 27.5), style, style === 'leather' ? pick([P.walnut, '#5a3a28', P.oxblood, P.charcoal]) : pick(clothColours))), T + 0.15);
      }
    } else if (r < 0.66) {
      const n = 2 + Math.floor(rand() * 5);
      for (let i = 0; i < n; i++) {
        const T = t(2.0, 4.4);
        if (!fits(T + 0.15)) break;
        push((last = B(T, h(21, 26), 'jacket', pick([P.ivory, P.sand, P.stone, P.charcoal, P.slate, P.terracotta, P.mist]), { accent: pick([P.terracotta, P.ink, P.forest, P.ochre, P.oxblood]) })), T + 0.15);
      }
    } else if (r < 0.76) {
      const n = 4 + Math.floor(rand() * 6);
      const H = h(17.5, 19.5);
      for (let i = 0; i < n; i++) {
        const T = t(1.0, 2.2);
        if (!fits(T + 0.12)) break;
        push((last = B(T, H + rand() * 0.6, 'paperback', pick([P.ivory, P.ochre, P.terracotta, P.slate, P.sage, P.mist]), { accent: pick([P.terracotta, P.ink, P.forest]) })), T + 0.12);
      }
    } else if (r < 0.83 && maxH > 27) {
      const n = 1 + Math.floor(rand() * 3);
      const color = pick([P.stone, P.slate, P.sand]);
      for (let i = 0; i < n; i++) {
        if (!fits(9.6)) break;
        push(B(9.2, Math.min(maxH, 27.5), 'archive', color, { D: 25, n: String.fromCharCode(65 + Math.floor(rand() * 20)) + ' ' + (1 + Math.floor(rand() * 9)) }), 9.4);
      }
      last = null;
    } else if (r < 0.91) {
      const W = h(22, 28);
      if (!fits(W + 1)) break;
      const n = 2 + Math.floor(rand() * 3);
      const stack = Array.from({ length: n }, (_, i) => ({ T: t(2, 3.6), H: W - i * (rand() * 2), D: W * 0.72, style: pick(['cloth', 'jacket', 'cloth']), color: pick(clothColours), accent: pick([P.ink, P.oxblood, P.ochre]) }));
      push({ stack, rot: (rand() - 0.5) * 0.1 }, W + 0.6);
      last = null;
      if (rand() > 0.6 && fits(6)) {
        const top = stack.reduce((s, b) => s + b.T, 0);
        push({ object: (x) => (vessel(group, x - W / 2 - 0.6, y + top, z - 9, Math.floor(rand() * 3)), 0) }, 0);
      }
    } else {
      // A gap. Either a bookend holds the run, or the last book has slipped
      // and leans into the gap against its neighbour.
      if (!fits(9)) break;
      if (last && last.style !== 'archive' && rand() < 0.55) {
        const T = t(1.8, 3.2);
        const H = h(20, 26);
        const lean = 0.12 + rand() * 0.16;
        // The width it takes: the kick-out at its foot plus its own thickness.
        const foot = (last.H < H * Math.cos(lean) ? last.H * Math.tan(lean) : H * Math.sin(lean)) + T * Math.cos(lean) + 0.1;
        if (!fits(foot + 3)) break;
        push(B(T, H, pick(['cloth', 'cloth', 'jacket']), pick(clothColours), { lean, accent: pick([P.ink, P.ochre]) }), foot);
        const gap = 3 + rand() * 6;
        push({ space: Math.min(gap, width - used) }, Math.min(gap, width - used));
      } else {
        push({ object: (x) => bookend(group, brass, x + 0.3, y, z, -1) }, 0.6);
        push({ space: 5 + rand() * 6 }, 5);
      }
      last = null;
    }
  }
  return items;
}

/* ------------------------------------------------------------------------ */

const bookendGeo = (() => {
  // An L of folded brass sheet: an upright plate and a foot that slides under the books.
  const up = board(0.45, 15, 11, { grain: 'y', radius: 0.12 });
  const foot = board(9, 0.25, 11, { grain: 'x', radius: 0.08 });
  return { up, foot };
})();

/** Returns the width it takes on the shelf. `facing` 1 = books to its right. */
function bookend(group, brass, x, y, z, facing) {
  const g = merge([
    { geometry: bookendGeo.up, matrix: at(x, y + 7.5, z - 7.5) },
    { geometry: bookendGeo.foot, matrix: at(x + facing * 4.6, y + 0.125, z - 7.5) },
  ]);
  const m = new THREE.Mesh(g, brass);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return 0.6;
}

/* ------------------------------------------------------------------------ */

/**
 * Glazed stoneware: one shared texture with the things that make a glaze
 * read as fired clay rather than paint (a speckled body, glaze pooling
 * darker towards the foot, an unglazed foot ring).
 */
let ceramicMaps = null;
function ceramic() {
  if (ceramicMaps) return ceramicMaps;
  const W = 256;
  const H = 256;
  const { fbm } = makeNoise(31);
  const rand = seededRandom(77);
  const color = canvas(W, H);
  const rough = canvas(W, H);
  const ctx = color.getContext('2d');
  const rctx = rough.getContext('2d');
  const img = ctx.createImageData(W, H);
  const rimg = rctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const v = y / H; // 0 = foot (LatheGeometry v runs bottom → top)
    for (let x = 0; x < W; x++) {
      const n = fbm(x / 26, y / 9, 256 / 26, 256 / 9, 4);
      let tone = 0.94 + (n - 0.5) * 0.12;
      let r = 0.6;
      if (v > 0.93) {
        // Unglazed foot: drier, warmer clay.
        tone *= 0.86;
        r = 0.92;
      } else if (v > 0.8) tone *= 0.94; // glaze pooling near the foot
      const i = ((H - 1 - y) * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * Math.min(1, tone));
      img.data[i + 3] = 255;
      rimg.data[i] = 0;
      rimg.data[i + 1] = Math.round(255 * (r + (n - 0.5) * 0.12));
      rimg.data[i + 2] = 0;
      rimg.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  // Iron speckles in the clay body show through the glaze.
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(70,50,35,${0.2 + rand() * 0.4})`;
    ctx.fillRect(rand() * W, rand() * H, 1 + rand(), 1 + rand());
  }
  ceramicMaps = { map: dataTexture(color), roughnessMap: dataTexture(rough, { srgb: false }) };
  return ceramicMaps;
}

const VESSELS = [
  // Stoneware bottle, oatmeal glaze.
  { colour: '#d9cfbd', profile: [[0, 0], [2.4, 0], [2.6, 0.25], [3.1, 0.6], [3.6, 2.0], [3.75, 4.2], [3.3, 6.6], [2.3, 8.0], [1.95, 8.9], [2.1, 9.3], [1.9, 9.45], [1.6, 9.2], [1.5, 8.6], [0, 8.5]] },
  // Low bowl, dark tenmoku glaze.
  { colour: '#4a4038', profile: [[0, 0], [2.6, 0], [2.8, 0.35], [3.4, 0.6], [4.8, 1.1], [6.0, 2.4], [6.6, 4.0], [6.45, 4.15], [6.2, 4.0], [5.6, 2.7], [4.2, 1.5], [0, 1.15]] },
  // Tall cylinder vase, celadon.
  { colour: '#a7b2a0', profile: [[0, 0], [2.7, 0], [2.9, 0.25], [3.25, 0.6], [3.35, 13.6], [3.1, 14.1], [2.85, 13.85], [2.75, 13.2], [0, 13.0]] },
];

function vessel(group, x, y, z, kind = 0) {
  const v = VESSELS[kind % VESSELS.length];
  const geo = new THREE.LatheGeometry(v.profile.map(([px, py]) => new THREE.Vector2(px, py)), 48);
  const { map, roughnessMap } = ceramic();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: v.colour, map, roughnessMap, roughness: kind === 1 ? 0.6 : 0.85, metalness: 0 }));
  m.position.set(x + 4, y, z);
  m.rotation.y = x * 0.37;
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return 9;
}

/**
 * A smooth river stone: an ellipsoid pushed in and out by low-frequency
 * noise so it is never quite symmetrical, flattened underneath where it
 * rests, in a fine-grained grey with faint mineral banding.
 */
function stone(group, x, y, z, size = 7) {
  const geo = new THREE.SphereGeometry(1, 64, 40);
  const { noise2, fbm } = makeNoise(53);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.x);
    const n = noise2(a * 1.3 + 4, v.y * 1.6 + 4, 1e6, 1e6) - 0.5;
    v.multiplyScalar(1 + n * 0.16);
    v.set(v.x * size * 0.5, v.y * size * 0.24, v.z * size * 0.36);
    if (v.y < -size * 0.15) v.y = -size * 0.15 + (v.y + size * 0.15) * 0.25; // the flat it rests on
    minY = Math.min(minY, v.y);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // Faint banding and speckle in the stone itself.
  const W = 256;
  const c = canvas(W, W / 2);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, W / 2);
  for (let yy = 0; yy < W / 2; yy++) {
    for (let xx = 0; xx < W; xx++) {
      const n = fbm(xx / 32, yy / 16, W / 32, 8, 4);
      const band = Math.sin(yy * 0.22 + n * 6) * 0.5 + 0.5;
      const t = 0.82 + (n - 0.5) * 0.22 + band * 0.05;
      const i = (yy * W + xx) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * Math.min(1, t));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rand = seededRandom(9);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rand() * W, rand() * (W / 2), 1, 1);
  }
  const mat = new THREE.MeshStandardMaterial({ color: '#b3aa9c', map: dataTexture(c), roughness: 0.7, metalness: 0 });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y - minY, z);
  m.rotation.set(0, 0.5, 0.04);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return size;
}
