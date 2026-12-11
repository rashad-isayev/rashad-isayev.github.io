import * as THREE from 'three';

/**
 * Geometry helpers for furniture and books.
 *
 *  - `board()` is a box whose long edges are rounded (real joinery is never
 *    razor sharp: a 2–3 mm radius is what catches the light along a shelf
 *    lip), with texture coordinates laid out in centimetres so the wood grain
 *    runs along the board and every board has the same grain scale.
 *  - `merge()` combines many meshes' geometry into one, so a whole row of
 *    books or a cabinet front draws in a single call.
 */
const AXES = ['x', 'y', 'z'];

/**
 * @param {number} sx, sy, sz  size in cm
 * @param {object} o
 * @param {'x'|'y'|'z'} o.grain  axis the grain runs along
 * @param {number} o.radius      edge radius (cm)
 * @param {number[]} o.tile      texture tile size [along, across] in cm
 * @param {number} o.seed        shifts the texture so boards are not identical
 */
export function board(sx, sy, sz, { grain = 'x', radius = 0.25, tile = [60, 30], seed = 0, segments = 3 } = {}) {
  const size = { x: sx, y: sy, z: sz };
  // (a, b, grain) must be a cyclic order of x, y, z so the mapping is a rotation, not a mirror.
  const [a, b] = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] }[grain];
  const wa = size[a];
  const wb = size[b];
  const r = Math.min(radius, wa / 2 - 0.001, wb / 2 - 0.001);

  const len = size[grain];
  const geo = roundedProfile(wa, wb, len, r, segments);
  // Profile x → axis a, profile y → axis b, length z → grain axis.
  const m = new THREE.Matrix4();
  const basis = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  m.makeBasis(basis[a], basis[b], basis[grain]);
  geo.applyMatrix4(m);
  grainUV(geo, grain, tile, seed);
  return geo;
}

/**
 * A prism with a rounded-rectangle cross-section (wa × wb, corner radius r)
 * running along z for `len`. Normals on the rounded edges are exact (radial),
 * so they shade smoothly instead of showing facets.
 */
function roundedProfile(wa, wb, len, r, seg) {
  const pts = [];
  const nrm = [];
  const corners = [
    [wa / 2 - r, -wb / 2 + r, -Math.PI / 2],
    [wa / 2 - r, wb / 2 - r, 0],
    [-wa / 2 + r, wb / 2 - r, Math.PI / 2],
    [-wa / 2 + r, -wb / 2 + r, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      nrm.push([Math.cos(a), Math.sin(a)]);
    }
  }
  const position = [];
  const normal = [];
  const z0 = -len / 2;
  const z1 = len / 2;
  const n = pts.length;
  // Side walls.
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const [ax, ay] = pts[k];
    const [bx, by] = pts[j];
    const [anx, any] = nrm[k];
    const [bnx, bny] = nrm[j];
    position.push(ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z0, bx, by, z1, ax, ay, z1);
    normal.push(anx, any, 0, bnx, bny, 0, bnx, bny, 0, anx, any, 0, bnx, bny, 0, anx, any, 0);
  }
  // End caps.
  const contour = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  for (let [i0, i1, i2] of tris) {
    // Make every cap triangle counter-clockwise seen from +z.
    const cross = (pts[i1][0] - pts[i0][0]) * (pts[i2][1] - pts[i0][1]) - (pts[i1][1] - pts[i0][1]) * (pts[i2][0] - pts[i0][0]);
    if (cross < 0) [i1, i2] = [i2, i1];
    position.push(...pts[i0], z1, ...pts[i1], z1, ...pts[i2], z1);
    normal.push(0, 0, 1, 0, 0, 1, 0, 0, 1);
    position.push(...pts[i0], z0, ...pts[i2], z0, ...pts[i1], z0);
    normal.push(0, 0, -1, 0, 0, -1, 0, 0, -1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return g;
}

/** Texture coordinates in centimetres: U along the grain, V across it. */
export function grainUV(geo, grain, [along, across] = [60, 30], seed = 0) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  const gi = AXES.indexOf(grain);
  const ou = ((seed * 0.6180339) % 1) * 7;
  const ov = ((seed * 0.4142135) % 1) * 3;
  const p = [0, 0, 0];
  const n = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    p[0] = pos.getX(i); p[1] = pos.getY(i); p[2] = pos.getZ(i);
    n[0] = Math.abs(nor.getX(i)); n[1] = Math.abs(nor.getY(i)); n[2] = Math.abs(nor.getZ(i));
    const others = [0, 1, 2].filter((k) => k !== gi);
    if (n[gi] > 0.7) {
      // End grain: a cut across the fibres.
      uv[i * 2] = p[others[0]] / across + ou;
      uv[i * 2 + 1] = p[others[1]] / across + ov;
    } else {
      const o = n[others[0]] < n[others[1]] ? others[0] : others[1];
      uv[i * 2] = p[gi] / along + ou;
      uv[i * 2 + 1] = p[o] / across + ov;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/**
 * Merges geometries (each optionally transformed by a matrix and assigned a
 * material index) into one non-indexed geometry with material groups.
 * @param {{geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4, material?: number}[]} parts
 */
export function merge(parts) {
  const prepared = parts.map((part) => {
    let g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    return { g, material: part.material ?? 0 };
  });
  // Group by material so each material is one contiguous range.
  prepared.sort((a, b) => a.material - b.material);
  let count = 0;
  for (const { g } of prepared) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const hasColor = prepared.some(({ g }) => g.attributes.color);
  const col = hasColor ? new Float32Array(count * 3).fill(1) : null;
  const out = new THREE.BufferGeometry();
  let offset = 0;
  let groupStart = 0;
  let groupMat = prepared[0]?.material ?? 0;
  for (const { g, material } of prepared) {
    const n = g.attributes.position.count;
    if (material !== groupMat) {
      out.addGroup(groupStart, offset - groupStart, groupMat);
      groupStart = offset;
      groupMat = material;
    }
    pos.set(g.attributes.position.array, offset * 3);
    nor.set(g.attributes.normal.array, offset * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, offset * 2);
    if (col && g.attributes.color) col.set(g.attributes.color.array, offset * 3);
    offset += n;
    g.dispose();
  }
  out.addGroup(groupStart, offset - groupStart, groupMat);
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

/** Translation (+ optional Euler rotation) as a matrix, for merge(). */
export function at(x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  return m;
}
