import * as THREE from 'three';

/**
 * Turns a signed distance function into a smooth triangle mesh (surface
 * nets), with normals from the field's gradient and a baked ambient
 * occlusion term in the vertex colours.
 *
 * Used for the first-person hand: modelling a hand as one smooth field
 * (phalanges, palm and wrist blended into each other) gives a single
 * seamless surface, where a hand assembled from separate primitives shows
 * its joins.
 *
 * The grid is evaluated a few slices at a time between frames, so building
 * the mesh never stalls an animation.
 */
export async function sdfGeometry(sdf, { min, max, cell, budgetMs = 8 }) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const field = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);

  // 1. Sample the field, a slice at a time.
  let k = 0;
  while (k < nz) {
    const t0 = performance.now();
    while (k < nz && performance.now() - t0 < budgetMs) {
      const z = min[2] + k * cell;
      for (let j = 0; j < ny; j++) {
        const y = min[1] + j * cell;
        let idx = at(0, j, k);
        for (let i = 0; i < nx; i++) field[idx++] = sdf(min[0] + i * cell, y, z);
      }
      k++;
    }
    if (k < nz) await idle();
  }

  // 2. One vertex per cell that the surface passes through, at the mean of
  //    its edge crossings.
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cellAt = (i, j, kk) => i + (nx - 1) * (j + (ny - 1) * kk);
  const pos = [];
  const corner = new Float32Array(8);
  const EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7], // along x
    [0, 2], [1, 3], [4, 6], [5, 7], // along y
    [0, 4], [1, 5], [2, 6], [3, 7], // along z
  ];
  for (let kk = 0; kk < nz - 1; kk++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = field[at(i + (c & 1), j + ((c >> 1) & 1), kk + ((c >> 2) & 1))];
          corner[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (const [a, b] of EDGES) {
          const va = corner[a];
          const vb = corner[b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
          n++;
        }
        cellVert[cellAt(i, j, kk)] = pos.length / 3;
        pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (kk + sz / n) * cell);
      }
    }
  }
  await idle();

  // 3. A quad across every grid edge the surface crosses, joining the four
  //    cells around that edge.
  const index = [];
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    index.push(a, b, c, a, c, d);
  };
  for (let kk = 1; kk < nz - 1; kk++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const v0 = field[at(i, j, kk)] < 0;
        if (v0 !== field[at(i + 1, j, kk)] < 0) quad(cellVert[cellAt(i, j - 1, kk - 1)], cellVert[cellAt(i, j, kk - 1)], cellVert[cellAt(i, j, kk)], cellVert[cellAt(i, j - 1, kk)]);
        if (v0 !== field[at(i, j + 1, kk)] < 0) quad(cellVert[cellAt(i - 1, j, kk - 1)], cellVert[cellAt(i, j, kk - 1)], cellVert[cellAt(i, j, kk)], cellVert[cellAt(i - 1, j, kk)]);
        if (v0 !== field[at(i, j, kk + 1)] < 0) quad(cellVert[cellAt(i - 1, j - 1, kk)], cellVert[cellAt(i, j - 1, kk)], cellVert[cellAt(i, j, kk)], cellVert[cellAt(i - 1, j, kk)]);
      }
    }
  }
  // Quads at the very edge of the grid are skipped above (their neighbours
  // fall outside it); the hand's cut-off wrist sits inside the sleeve there.
  await idle();

  // 4. Settle each vertex onto the surface, take its normal from the field's
  //    gradient, and estimate how enclosed it is (creases between fingers,
  //    the palm under the curled fingers) for ambient occlusion.
  const count = pos.length / 3;
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const e = cell * 0.5;
  const grad = (x, y, z, out) => {
    const gx = sdf(x + e, y, z) - sdf(x - e, y, z);
    const gy = sdf(x, y + e, z) - sdf(x, y - e, z);
    const gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    out[0] = gx / l;
    out[1] = gy / l;
    out[2] = gz / l;
  };
  const g = [0, 0, 0];
  let v = 0;
  while (v < count) {
    const t0 = performance.now();
    for (; v < count && performance.now() - t0 < budgetMs; v++) {
      let x = pos[v * 3];
      let y = pos[v * 3 + 1];
      let z = pos[v * 3 + 2];
      grad(x, y, z, g);
      const d = sdf(x, y, z);
      x -= g[0] * d;
      y -= g[1] * d;
      z -= g[2] * d;
      pos[v * 3] = x;
      pos[v * 3 + 1] = y;
      pos[v * 3 + 2] = z;
      grad(x, y, z, g);
      normal.set(g, v * 3);
      let occ = 0;
      let w = 1;
      for (let s = 1; s <= 5; s++) {
        const h = 0.16 * s;
        occ += w * Math.max(0, h - sdf(x + g[0] * h, y + g[1] * h, z + g[2] * h));
        w *= 0.72;
      }
      const ao = Math.min(1, Math.max(0.32, 1 - 1.25 * occ));
      color[v * 3] = color[v * 3 + 1] = color[v * 3 + 2] = ao;
    }
    if (v < count) await idle();
  }

  // Wind every triangle to face along its vertex normals.
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3;
    const b = index[t + 1] * 3;
    const c = index[t + 2] * 3;
    const ux = pos[b] - pos[a];
    const uy = pos[b + 1] - pos[a + 1];
    const uz = pos[b + 2] - pos[a + 2];
    const wx = pos[c] - pos[a];
    const wy = pos[c + 1] - pos[a + 1];
    const wz = pos[c + 2] - pos[a + 2];
    const cx = uy * wz - uz * wy;
    const cy = uz * wx - ux * wz;
    const cz = ux * wy - uy * wx;
    if (cx * normal[a] + cy * normal[a + 1] + cz * normal[a + 2] < 0) {
      const tmp = index[t + 1];
      index[t + 1] = index[t + 2];
      index[t + 2] = tmp;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

const idle = () =>
  new Promise((resolve) => (window.requestIdleCallback ? requestIdleCallback(() => resolve(), { timeout: 50 }) : setTimeout(resolve, 0)));

/* --------------------------------------------------------- primitives */

/** Polynomial smooth minimum: blends two surfaces over a distance k. */
export function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** A capsule from a to b whose radius tapers from r1 to r2. */
export function capsule(a, b, r1, r2 = r1) {
  const [ax, ay, az] = a;
  const bx = b[0] - ax;
  const by = b[1] - ay;
  const bz = b[2] - az;
  const bb = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    let h = (px * bx + py * by + pz * bz) / bb;
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h);
  };
}

/** An ellipsoid (a close, cheap approximation of the true distance). */
export function ellipsoid(c, r) {
  const [cx, cy, cz] = c;
  const [rx, ry, rz] = r;
  return (x, y, z) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const k0 = Math.hypot(px, py, pz);
    const k1 = Math.hypot(px / rx, py / ry, pz / rz);
    return (k0 * (k0 - 1)) / (k1 || 1e-6);
  };
}

/** An axis-aligned box with rounded edges. */
export function roundBox(c, half, r) {
  const [cx, cy, cz] = c;
  const hx = half[0] - r;
  const hy = half[1] - r;
  const hz = half[2] - r;
  return (x, y, z) => {
    const qx = Math.abs(x - cx) - hx;
    const qy = Math.abs(y - cy) - hy;
    const qz = Math.abs(z - cz) - hz;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}
