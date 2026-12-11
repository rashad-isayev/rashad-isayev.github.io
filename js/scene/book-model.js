import * as THREE from 'three';
import { paperTexture } from './textures.js';
import { board } from './geometry.js';
import { drawSpine, drawCover, drawEndpaper, drawPageEdge } from './book-faces.js';

/**
 * A bound book with a working front cover.
 *
 * Local "reading frame" (used for every part):
 *   x: from the spine (0) to the fore-edge (W)
 *   y: height, centred on the root (−H/2 … H/2)
 *   z: thickness; the front cover faces +z
 *
 * The hinge runs along the y axis through the middle of the page block
 * (x = 0, z = 0). Opening rotates the front cover, the front half of the
 * spine and the front half of the pages half a turn around that hinge, so the
 * book opens to its middle and both pages end up in the same plane (z = 0),
 * like a real spread.
 *
 * Construction follows a real case binding: boards with softly rounded
 * edges that overhang the text block by a few millimetres (the "squares"),
 * a rounded leather spine, a text block whose fore-edge is slightly concave,
 * headbands, a silk ribbon, and a coloured top edge.
 */
export class BookModel {
  constructor(id, design) {
    this.id = id;
    this.design = design;
    const { W, H, T, board: c } = design.dims;
    this.dims = { W, H, T, board: c };

    this.root = new THREE.Group();
    this.root.name = `book:${id}`;
    this.body = new THREE.Group();
    this.body.position.y = -H / 2;
    this.root.add(this.body);

    this.pivot = new THREE.Group(); // front cover + front half of spine and pages
    this.body.add(this.pivot);

    this.pageInset = 0.55; // the squares: boards overhang the pages
    this.spineGap = 0.06;
    this.materials = [];

    this.#build();
  }

  #mat(params) {
    const m = new THREE.MeshStandardMaterial(params);
    this.materials.push(m);
    return m;
  }

  /** A material from a drawn face: colour, relief and roughness/metal map. */
  #faceMat(face, extra = {}) {
    return this.#mat({
      map: face.map,
      normalMap: face.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: face.surface,
      metalnessMap: face.surface,
      roughness: 1,
      metalness: 1,
      ...extra,
    });
  }

  #build() {
    const d = this.design;
    const { W, H, T, board: c } = this.dims;

    const front = drawCover(d);
    const back = drawCover(d, { back: true });
    const spine = drawSpine(d, T);
    const endFront = drawEndpaper(d);
    const endBack = drawEndpaper(d, { spineRight: true });
    const edgeSide = drawPageEdge(d, { vertical: true });
    const edgeHead = drawPageEdge(d, { head: true });
    const edgeTail = drawPageEdge(d);

    const frontMat = this.#faceMat(front);
    const backMat = this.#faceMat(back);
    const spineMat = this.#faceMat(spine);
    const endFrontMat = this.#faceMat(endFront);
    const endBackMat = this.#faceMat(endBack);
    const paperMat = this.#mat({ map: paperTexture({ color: '#f4eee1', seed: d.seed }), roughness: 0.95, metalness: 0 });
    const sideMat = this.#faceMat(edgeSide);
    const headMat = this.#faceMat(edgeHead);
    const tailMat = this.#faceMat(edgeTail);

    const mesh = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    // --- Boards ------------------------------------------------------------
    const backBoard = mesh(coverBoard(W, H, c, { mirrored: true, outerSign: -1 }), [backMat, endBackMat]);
    backBoard.position.set(W / 2, H / 2, -T / 2 + c / 2);
    this.body.add(backBoard);

    const frontBoard = mesh(coverBoard(W, H, c, { mirrored: false, outerSign: 1 }), [frontMat, endFrontMat]);
    frontBoard.position.set(W / 2, H / 2, T / 2 - c / 2);
    this.pivot.add(frontBoard);

    // --- Rounded spine, in two halves ------------------------------------------
    const bulge = Math.min(0.75, 0.2 + T * 0.1);
    const spineBack = mesh(spineHalf(T, H, bulge, -1), spineMat);
    const spineFront = mesh(spineHalf(T, H, bulge, 1), spineMat);
    this.body.add(spineBack);
    this.pivot.add(spineFront);

    // --- Text block --------------------------------------------------------------
    const pi = this.pageInset;
    const s0 = this.spineGap;
    const pageW = W - s0 - pi;
    const pageH = H - 2 * pi;
    const halfT = T / 2 - c;
    this.page = { width: pageW, height: pageH, x0: s0 };

    const pageMats = [sideMat, sideMat, headMat, tailMat, paperMat, paperMat];
    const pagesBack = mesh(textBlock(pageW, pageH, halfT, -1), pageMats);
    pagesBack.position.set(s0 + pageW / 2, H / 2, -halfT / 2);
    this.body.add(pagesBack);
    const pagesFront = mesh(textBlock(pageW, pageH, halfT, 1), pageMats);
    pagesFront.position.set(s0 + pageW / 2, H / 2, halfT / 2);
    this.pivot.add(pagesFront);

    this.#buildHeadbands(pageH, halfT);
    this.#buildRibbon(d.ribbon);

    // Parts that move when the book lies open (see setOpenness).
    this.halfT = halfT;
    this.layers = { backBoard, frontBoard, spineBack, spineFront, pagesBack, pagesFront };
  }

  /**
   * An open book's two page stacks fan out and lie flatter than the closed
   * text block, so the boards show as a border around the paper. Here each
   * half of the block thins as the cover opens, the boards follow it up, and
   * the page surfaces stay exactly at z = 0, where the HTML pages are placed.
   */
  setOpenness(o) {
    const k = 1 - 0.72 * o;
    const c = this.dims.board;
    const h = this.halfT * k;
    const L = this.layers;
    L.pagesBack.scale.z = L.pagesFront.scale.z = k;
    L.pagesBack.position.z = -h / 2;
    L.pagesFront.position.z = h / 2;
    L.backBoard.position.z = -h - c / 2;
    L.frontBoard.position.z = h + c / 2;
    L.spineBack.scale.z = L.spineFront.scale.z = (h + c) / (this.halfT + c);
    for (const band of this.headbands) {
      band.scale.z = k;
      band.position.z = Math.sign(band.position.z) * (h / 2);
    }
  }

  /** Small striped silk headbands at the head and tail of the spine. */
  #buildHeadbands(pageH, halfT) {
    const { H } = this.dims;
    const tex = stripes(this.design.cloth, '#e9dfc8');
    const mat = this.#mat({ map: tex, roughness: 0.5, metalness: 0 });
    const geo = new THREE.CylinderGeometry(0.11, 0.11, halfT - 0.06, 10, 1);
    geo.rotateX(Math.PI / 2);
    this.headbands = [];
    for (const [parent, sign] of [[this.body, -1], [this.pivot, 1]]) {
      for (const y of [H / 2 + pageH / 2 + 0.02, H / 2 - pageH / 2 - 0.02]) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(this.spineGap + 0.14, y, (sign * halfT) / 2);
        parent.add(m);
        this.headbands.push(m);
      }
    }
  }

  /** A silk ribbon bookmark lying across the open spread. */
  #buildRibbon(color) {
    this.ribbons = new THREE.Group();
    const mat = this.#mat({ color, roughness: 0.42, metalness: 0, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 7), mat);
    m.position.set(1.1, -2.6, 0.03);
    m.rotation.z = 0.04;
    this.ribbons.add(m);
    this.ribbons.visible = false;
    this.body.add(this.ribbons);
  }

  /** Front cover angle: 0 = closed, π = fully open. */
  setCoverAngle(angle) {
    this.pivot.rotation.y = -angle;
    // The stacks settle flat only in the last part of the swing.
    const o = Math.min(1, Math.max(0, (angle / Math.PI - 0.55) / 0.45));
    this.setOpenness(o * o * (3 - 2 * o));
  }

  /** The series has no closure band; kept so the choreography stays generic. */
  setBandProgress() {}

  setRibbonsVisible(v) {
    if (this.ribbons) this.ribbons.visible = v;
  }
}

/* ------------------------------------------------------------------------ */

/**
 * A board (front or back cover) with rounded edges. Group 0 is the outside
 * (the cover art, which also wraps the edges), group 1 the inside (endpaper).
 */
function coverBoard(W, H, c, { mirrored, outerSign }) {
  const geo = board(W, H, c, { grain: 'y', radius: Math.min(0.12, c * 0.45), segments: 3 });
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / W + 0.5;
    uv.setXY(i, mirrored ? 1 - u : u, pos.getY(i) / H + 0.5);
  }
  return groupTriangles(geo, (n) => (n.z * outerSign < -0.5 ? 1 : 0), nor);
}

/** Reorders a non-indexed geometry's triangles into material groups. */
function groupTriangles(geo, classify, nor = geo.attributes.normal) {
  const tri = geo.attributes.position.count / 3;
  const n = new THREE.Vector3();
  const buckets = new Map();
  for (let t = 0; t < tri; t++) {
    n.set(0, 0, 0);
    for (let k = 0; k < 3; k++) n.x += nor.getX(t * 3 + k), n.y += nor.getY(t * 3 + k), n.z += nor.getZ(t * 3 + k);
    n.normalize();
    const g = classify(n);
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g).push(t);
  }
  const order = [...buckets.keys()].sort((a, b) => a - b);
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    const src = geo.attributes[name];
    const arr = new Float32Array(src.array.length);
    let o = 0;
    for (const g of order) {
      for (const t of buckets.get(g)) {
        arr.set(src.array.subarray(t * 3 * src.itemSize, (t + 1) * 3 * src.itemSize), o);
        o += 3 * src.itemSize;
      }
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, src.itemSize));
  }
  let start = 0;
  for (const g of order) {
    const count = buckets.get(g).length * 3;
    out.addGroup(start, count, g);
    start += count;
  }
  geo.dispose();
  return out;
}

/**
 * Half of a rounded spine: a quarter-ellipse of leather from the middle of
 * the spine (z = 0) to the joint with the board (z = ±T/2). `side` is +1 for
 * the front half, −1 for the back. Texture u runs across the whole spine
 * (0 = back joint, 0.5 = middle, 1 = front joint), so the two halves share
 * one spine drawing.
 */
function spineHalf(T, H, bulge, side) {
  const N = 10;
  const bz = T / 2;
  const pts = [];
  let len = 0;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * (Math.PI / 2);
    const x = -0.12 - bulge * Math.cos(a);
    const z = side * bz * Math.sin(a);
    if (i > 0) len += Math.hypot(x - pts[i - 1].x, z - pts[i - 1].z);
    const nx = -Math.cos(a) / bulge;
    const nz = (side * Math.sin(a)) / bz;
    const nl = Math.hypot(nx, nz);
    pts.push({ x, z, nx: nx / nl, nz: nz / nl, s: len });
  }
  const position = [];
  const normal = [];
  const uv = [];
  const U = (p) => 0.5 + side * 0.5 * (p.s / len);
  const push = (p, y, n, u, v) => {
    position.push(p.x, y, p.z);
    normal.push(...n);
    uv.push(u, v);
  };
  // Outer leather surface.
  for (let i = 0; i < N; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const na = [a.nx, 0, a.nz];
    const nb = [b.nx, 0, b.nz];
    const quad = [[a, 0, na], [b, 0, nb], [b, H, nb], [a, 0, na], [b, H, nb], [a, H, na]];
    if (side < 0) [quad[1], quad[2]] = [quad[2], quad[1]], [quad[4], quad[5]] = [quad[5], quad[4]];
    for (const [p, y, n] of quad) push(p, y, n, U(p), y / H);
  }
  // Head and tail caps (a fan from the inner corner), flat leather.
  const inner = { x: 0, z: 0, s: 0 };
  const corner = { x: 0, z: side * bz, s: 0 };
  for (const [y, ny] of [[H, 1], [0, -1]]) {
    const ring = [inner, ...pts, corner];
    for (let i = 1; i < ring.length - 1; i++) {
      let tri = [inner, ring[i], ring[i + 1]];
      // Keep counter-clockwise winding seen from outside.
      const cross = (tri[1].x - tri[0].x) * (tri[2].z - tri[0].z) - (tri[1].z - tri[0].z) * (tri[2].x - tri[0].x);
      if ((cross > 0) === (ny > 0)) tri = [tri[0], tri[2], tri[1]];
      for (const p of tri) push(p, y, [0, ny, 0], 0.5, 0.01);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Half of the text block. Its fore-edge is gently concave, deepest at the
 * middle of the book (z = 0), as it is in any rounded-and-backed binding.
 * Edge UVs are scaled to centimetres so the fine sheet lines stay the same
 * size whatever the book's dimensions.
 */
function textBlock(w, h, t, side) {
  const geo = new THREE.BoxGeometry(w, h, t, 1, 1, 6);
  const pos = geo.attributes.position;
  const depth = 0.22;
  for (let i = 0; i < pos.count; i++) {
    const zAbs = pos.getZ(i) * side + t / 2; // 0 at the middle of the book … t at the board
    const f = 1 - Math.min(1, zAbs / t) ** 2;
    if (pos.getX(i) > 0) pos.setX(i, pos.getX(i) - depth * f);
    else pos.setX(i, pos.getX(i) - depth * f * 0.6); // the spine side follows the rounding
  }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv;
  const scale = [
    [t / 8, h / 8], [t / 8, h / 8], // fore-edge, spine side
    [w / 8, t / 8], [w / 8, t / 8], // head, tail
    [1, 1], [1, 1], // paper
  ];
  geo.groups.forEach((g, gi) => {
    const seen = new Set();
    for (let i = g.start; i < g.start + g.count; i++) {
      const vi = geo.index.getX(i);
      if (seen.has(vi)) continue;
      seen.add(vi);
      uv.setXY(vi, uv.getX(vi) * scale[gi][0], uv.getY(vi) * scale[gi][1]);
    }
  });
  return geo;
}

function stripes(a, b) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 4;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 16; i += 2) {
    ctx.fillStyle = (i / 2) % 2 ? a : b;
    ctx.fillRect(i, 0, 2, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 3);
  return t;
}
