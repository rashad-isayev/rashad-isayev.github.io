import * as THREE from 'three';
import { oakTexture, plasterTexture, nicheBackTexture, nicheSideTexture, fillerSpineTexture, composeFace } from './textures.js';
import { seededRandom } from '../core/math.js';

/**
 * The room: a plaster wall with a shelf niche, three oak shelf boards, the
 * books that are only there for atmosphere, a brass bookend, a short stack of
 * books lying flat and a ceramic vessel.
 *
 * World units are centimetres. The wall face is z = 0; the niche goes back to
 * z = −NICHE.depth. The main shelf's top surface is y = 0.
 */
export const NICHE = {
  halfWidth: 50,
  depth: 32,
  bottom: -46,
  top: 72,
  board: 2.4,
  shelves: [0, 34], // top surfaces of the open shelf boards
  cabinetTop: -2.4, // closed oak cabinet below the main shelf
};

/** The interactive books' order and spacing on the main shelf. */
const MAIN_ROW = [
  { kind: 'filler', T: 2.6, H: 22.8, color: '#7d4e3a', bands: 2 },
  { kind: 'filler', T: 3.6, H: 24.6, color: '#d6cdbb', bands: 0 },
  { kind: 'filler', T: 2.2, H: 21.0, color: '#5f6b6d', bands: 2 },
  { kind: 'filler', T: 4.0, H: 25.6, color: '#3f4a3c', bands: 1 },
  { kind: 'filler', T: 2.8, H: 23.2, color: '#b9a58a', bands: 2 },
  { kind: 'filler', T: 1.8, H: 20.4, color: '#6d5f73', bands: 0 },
  { kind: 'filler', T: 3.2, H: 24.0, color: '#8a7b68', bands: 2 },
  { kind: 'filler', T: 2.5, H: 22.2, color: '#2e3440', bands: 1 },
  { kind: 'filler', T: 3.0, H: 21.6, color: '#c4b49a', bands: 0 },
  { kind: 'leaning', T: 2.4, H: 23.0, color: '#a3816a', bands: 2 },
  { kind: 'book', id: 'home' },
  { kind: 'filler', T: 3.1, H: 21.4, color: '#a89f8e', bands: 2 },
  { kind: 'book', id: 'about' },
  { kind: 'book', id: 'projects' },
  { kind: 'bookend' },
];

export function buildRoom(scene, designs) {
  const group = new THREE.Group();
  group.name = 'room';
  scene.add(group);

  const oak = oakTexture();
  const oakMat = new THREE.MeshStandardMaterial({ map: oak, roughness: 0.62, metalness: 0 });
  const plaster = plasterTexture();
  plaster.repeat.set(4, 4);
  const wallMat = new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.97, metalness: 0 });

  const { halfWidth: hw, depth, bottom, top, board, shelves } = NICHE;
  const nicheH = top - bottom;

  // --- Wall around the niche ------------------------------------------
  const wallPiece = (w, h, x, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    m.position.set(x, y, 0);
    m.receiveShadow = true;
    group.add(m);
  };
  const far = 400;
  wallPiece(far - hw, 2 * far, -(hw + (far - hw) / 2), 0);
  wallPiece(far - hw, 2 * far, hw + (far - hw) / 2, 0);
  wallPiece(2 * hw, far - top, 0, top + (far - top) / 2);
  wallPiece(2 * hw, far + bottom, 0, bottom - (far + bottom) / 2);

  // --- Niche interior --------------------------------------------------
  const backMat = new THREE.MeshStandardMaterial({
    map: nicheBackTexture({ width: 2 * hw, height: nicheH, shelfTops: shelves.map((s) => s - bottom), boardThickness: board }),
    roughness: 0.97,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, nicheH), backMat);
  back.position.set(0, bottom + nicheH / 2, -depth);
  back.receiveShadow = true;
  group.add(back);

  const sideMat = new THREE.MeshStandardMaterial({ map: nicheSideTexture(), roughness: 0.97 });
  for (const dir of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(depth, nicheH), sideMat);
    side.position.set(dir * hw, bottom + nicheH / 2, -depth / 2);
    side.rotation.y = -dir * Math.PI / 2;
    side.receiveShadow = true;
    group.add(side);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, depth), sideMat);
  ceiling.position.set(0, top, -depth / 2);
  ceiling.rotation.x = Math.PI / 2;
  group.add(ceiling);

  // A slim oak lip framing the niche gives the opening a crafted edge.
  const lip = (w, h, x, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.2), oakMat);
    m.position.set(x, y, -0.6);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  lip(1.2, nicheH + 1.2, -hw + 0.6 - 1.2, bottom + nicheH / 2);
  lip(1.2, nicheH + 1.2, hw - 0.6 + 1.2, bottom + nicheH / 2);

  // --- Shelf boards ----------------------------------------------------
  for (const y of shelves) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2 * hw, board, depth + 0.8), oakMat);
    m.position.set(0, y - board / 2, -depth / 2 + 0.4);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // --- Books and objects ---------------------------------------------------
  const slots = layoutMainShelf(group, designs);
  dressUpperShelf(group);
  buildCabinet(group, oakMat);
  dressRightOfMainShelf(group);

  return { group, slots };
}

/* ------------------------------------------------------------------------ */

const fillerMaterials = new Map();
function fillerMesh({ T, H, D = 18 + (H - 20) * 0.6, color, bands, seed }) {
  const key = `${color}-${bands}-${T}-${H}`;
  let spineMat = fillerMaterials.get(key);
  if (!spineMat) {
    const tex = fillerSpineTexture({ w: T, h: H, color, seed, bands });
    spineMat = new THREE.MeshStandardMaterial({ map: tex.map, roughness: 0.9 });
    fillerMaterials.set(key, spineMat);
  }
  const sideMat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const pageMat = new THREE.MeshStandardMaterial({ color: '#e9e0cc', roughness: 0.95 });
  // Spine faces +z (towards the room); pages show on top and at the back.
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(T, H, D), [sideMat, sideMat, pageMat, pageMat, spineMat, pageMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, depth: D };
}

function layoutMainShelf(group, designs) {
  const rand = seededRandom(21);
  const slots = {};
  const shelfTop = NICHE.shelves[0];
  let x = -NICHE.halfWidth + 0.3;
  let leaning = null;

  for (const item of MAIN_ROW) {
    if (item.kind === 'filler') {
      const { mesh, depth } = fillerMesh({ ...item, seed: Math.floor(rand() * 1000) });
      const spineZ = -0.6 - rand() * 0.9;
      mesh.position.set(x + item.T / 2, shelfTop + item.H / 2, spineZ - depth / 2);
      group.add(mesh);
      x += item.T + 0.08 + rand() * 0.1;
    } else if (item.kind === 'leaning') {
      // Leaves a gap and leans into it, resting against the next book.
      leaning = { item, x };
      x += item.T + 3.6;
    } else if (item.kind === 'book') {
      const { T, H, W } = designs[item.id].dims;
      slots[item.id] = {
        x: x + T / 2,
        y: shelfTop + H / 2 + 0.02,
        z: -0.9, // spine plane
        width: T,
        height: H,
        depth: W,
      };
      x += T + 0.16;
    } else if (item.kind === 'bookend') {
      addBookend(group, x + 0.05, shelfTop);
      x += 3;
    }
  }

  if (leaning) {
    const { item } = leaning;
    const { mesh, depth } = fillerMesh({ ...item, seed: 99 });
    const pivotX = leaning.x + item.T; // bottom-right edge rests on the shelf
    const restAgainst = slots.home.x - slots.home.width / 2 - 0.05;
    const angle = Math.asin(Math.min(0.5, (restAgainst - pivotX) / item.H));
    const pivot = new THREE.Group();
    pivot.position.set(pivotX, shelfTop, -1.2 - depth / 2);
    pivot.rotation.z = -angle;
    mesh.position.set(-item.T / 2, item.H / 2, 0);
    pivot.add(mesh);
    group.add(pivot);
  }

  return slots;
}

/** A half-disc of brushed brass holding the row upright. */
function addBookend(group, x, shelfTop) {
  const mat = new THREE.MeshStandardMaterial({ color: '#b8904f', roughness: 0.34, metalness: 1 });
  const r = 7.5;
  const geo = new THREE.CylinderGeometry(r, r, 2.2, 48, 1, false, 0, Math.PI);
  const m = new THREE.Mesh(geo, mat);
  // Turn the cylinder's axis to point along x: flat side down, curve upwards.
  m.rotation.z = Math.PI / 2;
  m.position.set(x + 1.1, shelfTop, -10);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
}

function dressRightOfMainShelf(group) {
  const shelfTop = NICHE.shelves[0];
  const stack = [
    { w: 27, d: 20, t: 3.2, color: '#3f4a3c', rot: 0.03 },
    { w: 24, d: 17.5, t: 2.5, color: '#d6cdbb', rot: -0.05 },
    { w: 21, d: 15.5, t: 2.0, color: '#7d4e3a', rot: 0.08 },
  ];
  let y = shelfTop;
  stack.forEach((b, i) => {
    const cover = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.88 });
    const pages = new THREE.MeshStandardMaterial({ color: '#ebe2cf', roughness: 0.95 });
    const spine = composeFace({ w: b.w, h: b.t, material: 'cloth', color: b.color, seed: 40 + i, ppc: 16 });
    const spineMat = new THREE.MeshStandardMaterial({ map: spine.map, roughness: 0.88 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.t, b.d), [pages, pages, cover, cover, spineMat, pages]);
    m.position.set(27 + i * 0.6, y + b.t / 2, -b.d / 2 - 2.2);
    m.rotation.y = b.rot;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    y += b.t;
  });

  // A matte stoneware vessel on the stack.
  const profile = [
    [0, 0], [2.6, 0], [3.1, 0.4], [3.6, 2.0], [3.7, 4.2], [3.2, 6.6], [2.2, 8.0], [1.9, 9.0], [2.1, 9.4], [1.7, 9.4], [1.5, 8.6], [0, 8.6],
  ].map(([px, py]) => new THREE.Vector2(px, py));
  const vessel = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 48),
    new THREE.MeshStandardMaterial({ color: '#e6e0d4', roughness: 0.7, metalness: 0 })
  );
  vessel.position.set(30, y, -12);
  vessel.castShadow = vessel.receiveShadow = true;
  group.add(vessel);
}

function dressUpperShelf(group) {
  const rand = seededRandom(77);
  const shelfTop = NICHE.shelves[1];
  const colors = ['#5f6b6d', '#d6cdbb', '#8a7b68', '#3f4a3c', '#b9a58a', '#7d4e3a', '#2e3440', '#c4b49a', '#6d5f73', '#a3816a'];
  let x = -NICHE.halfWidth + 0.3;
  for (let i = 0; i < 15; i++) {
    const T = 1.8 + rand() * 2.6;
    const H = 20 + rand() * 7;
    const { mesh, depth } = fillerMesh({ T, H, color: colors[i % colors.length], bands: Math.floor(rand() * 3), seed: 200 + i });
    mesh.position.set(x + T / 2, shelfTop + H / 2, -0.8 - rand() * 1.2 - depth / 2);
    group.add(mesh);
    x += T + 0.1;
  }
  // A short horizontal stack on the right.
  let y = shelfTop;
  for (let i = 0; i < 4; i++) {
    const t = 2 + rand() * 1.5;
    const w = 22 - i * 1.5;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, t, 16 - i),
      new THREE.MeshStandardMaterial({ color: colors[(i * 3) % colors.length], roughness: 0.9 })
    );
    m.position.set(26, y + t / 2, -12);
    m.rotation.y = (rand() - 0.5) * 0.15;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    y += t;
  }
}

/** Closed oak cabinet doors below the open shelves, with small brass pulls. */
function buildCabinet(group, oakMat) {
  const { halfWidth: hw, bottom, cabinetTop } = NICHE;
  const h = cabinetTop - bottom;
  const gap = 0.35;
  const doorW = hw - gap * 1.5;
  const pull = new THREE.MeshStandardMaterial({ color: '#b8904f', roughness: 0.34, metalness: 1 });
  for (const dir of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - gap * 2, 1.8), oakMat);
    door.position.set(dir * (gap / 2 + doorW / 2), bottom + h / 2, -1.2);
    door.castShadow = door.receiveShadow = true;
    group.add(door);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.4, 24), pull);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(dir * 3.2, cabinetTop - 6, 0.3);
    knob.castShadow = true;
    group.add(knob);
  }
  // Dark reveal behind the door gaps.
  const reveal = new THREE.Mesh(new THREE.PlaneGeometry(2 * hw, h), new THREE.MeshStandardMaterial({ color: '#2b2219', roughness: 1 }));
  reveal.position.set(0, bottom + h / 2, -2.2);
  group.add(reveal);
}
