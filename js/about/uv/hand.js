import * as THREE from 'three';
import { sdfGeometry, smin, capsule, ellipsoid, roundBox } from './sdf-mesh.js';
import { addRelief, COTTON, KNIT } from './surface.js';

/**
 * The visitor's right hand, closed round the lamp, in an archivist's cotton
 * glove, with the cuff of a knitted sleeve.
 *
 * Gloves because this is how old papers are handled, and because a glove
 * reads as anyone's hand. The colour is a constant (GLOVE) if that ever
 * needs to change.
 *
 * "Grip frame" (cm), shared with the lamp (lamp.js):
 *   +y  along the barrel towards the lamp's head (the thumb side of the fist)
 *   +x  the back of the hand; the palm presses on the barrel from this side
 *   −z  the front of the fist, where the knuckles are
 * The fingers wrap round the front of the barrel, down its far side and
 * back to the heel of the palm; the thumb lies along the top of the
 * barrel with its pad on the switch. The wrist leaves the fist backwards,
 * bent a little towards the palm and the little finger (FOREARM), as it is
 * when a torch is held out in front and pointed.
 */
export const GLOVE = '#dcd5c5';
const SLEEVE = '#2d3340';

/** Direction from the wrist towards the elbow, in the grip frame. */
export const FOREARM = new THREE.Vector3(-0.28, -0.4, 0.87).normalize();
const WRIST = new THREE.Vector3(2.55, -0.4, 4.6);

function handField() {
  const parts = [];
  // Palm: the back of the hand, slightly domed, and the fleshy parts of the
  // palm that close round the barrel (thenar by the thumb, hypothenar at the heel).
  const back = roundBox([2.55, -0.25, 1.55], [1.15, 3.55, 3.75], 1.0);
  const dome = ellipsoid([2.7, -0.2, 1.6], [1.25, 3.7, 3.8]);
  const thenar = ellipsoid([2.25, 2.25, 3.0], [1.35, 1.6, 2.1]);
  const heel = ellipsoid([0.85, -1.0, 2.55], [1.25, 3.2, 1.05]);
  const wristA = capsule([2.55, 0.45, 4.2], [2.55 + FOREARM.x * 5, 0.45 + FOREARM.y * 5, 4.2 + FOREARM.z * 5], 1.62, 1.55);
  const wristB = capsule([2.55, -1.35, 4.2], [2.55 + FOREARM.x * 5, -1.35 + FOREARM.y * 5, 4.2 + FOREARM.z * 5], 1.62, 1.55);

  // Fingers: index at the top (nearest the head) to little finger at the
  // bottom; each wraps the barrel in a plane across it.
  const FINGERS = [
    { y: 2.45, fan: 0.1, s: 1.0, mcp: [2.25, -2.05], pip: [-1.5, -2.4], dip: [-2.25, 0.45], tip: [-0.85, 1.9] },
    { y: 0.5, fan: 0, s: 1.03, mcp: [2.3, -2.3], pip: [-1.62, -2.58], dip: [-2.36, 0.55], tip: [-0.8, 2.0] },
    { y: -1.45, fan: -0.08, s: 0.96, mcp: [2.25, -2.15], pip: [-1.52, -2.42], dip: [-2.24, 0.52], tip: [-0.82, 1.94] },
    { y: -3.15, fan: -0.22, s: 0.84, mcp: [2.12, -1.85], pip: [-1.36, -2.14], dip: [-2.04, 0.42], tip: [-0.88, 1.76] },
  ];
  const fingers = FINGERS.map((f) => {
    const p = (xz, step = 0) => [xz[0], f.y + (f.fan - 0.04) * step, xz[1]]; // fingers splay a little along their length
    const r = f.s;
    const prox = capsule(p(f.mcp), p(f.pip, 1), 1.0 * r, 0.93 * r);
    const mid = capsule(p(f.pip, 1), p(f.dip, 2), 0.92 * r, 0.86 * r);
    const dist = capsule(p(f.dip, 2), p(f.tip, 3), 0.85 * r, 0.74 * r);
    const knuckle = ellipsoid(p([f.mcp[0] + 0.25, f.mcp[1] - 0.15]), [1.05 * r, 0.98 * r, 1.0 * r]);
    const pipJoint = ellipsoid(p([f.pip[0] - 0.05, f.pip[1] - 0.12], 1), [0.98 * r, 0.95 * r, 0.98 * r]);
    return { prox, mid, dist, knuckle, pipJoint };
  });

  const thumbMeta = capsule([2.85, 1.7, 3.5], [2.5, 3.65, 1.65], 1.28, 1.08);
  const thumbProx = capsule([2.5, 3.65, 1.65], [2.2, 5.0, 0.8], 1.02, 0.94);
  const thumbDist = capsule([2.2, 5.0, 0.8], [2.0, 6.05, 0.42], 0.92, 0.8);

  return (x, y, z) => {
    let palm = smin(back(x, y, z), dome(x, y, z), 0.8);
    palm = smin(palm, thenar(x, y, z), 1.0);
    palm = smin(palm, heel(x, y, z), 0.9);
    palm = smin(palm, smin(wristA(x, y, z), wristB(x, y, z), 1.4), 1.4);
    let d = palm;
    for (const f of fingers) {
      let finger = smin(f.prox(x, y, z), f.mid(x, y, z), 0.3);
      finger = smin(finger, f.dist(x, y, z), 0.25);
      finger = smin(finger, f.pipJoint(x, y, z), 0.3);
      // Each finger grows out of the palm at its knuckle; fingers pressed
      // together keep a crease between them (a hard min).
      const rooted = smin(smin(palm, f.knuckle(x, y, z), 0.7), f.prox(x, y, z), 0.75);
      d = Math.min(d, rooted, smin(finger, palm, 0.22));
    }
    let thumb = smin(thumbMeta(x, y, z), thumbProx(x, y, z), 0.4);
    thumb = smin(thumb, thumbDist(x, y, z), 0.3);
    d = Math.min(d, smin(thumb, palm, 1.1));
    return d;
  };
}

let geometryPromise = null;
/** The hand's mesh is generated once, in the background, the first time it is wanted. */
export function handGeometry() {
  geometryPromise ??= sdfGeometry(handField(), { min: [-3.7, -5.6, -3.9], max: [4.5, 7.4, 8.8], cell: 0.16 });
  return geometryPromise;
}

/** A knitted sleeve from the wrist out of view, with a ribbed cuff. */
function sleeveGeometry() {
  const length = 46;
  const segs = 64;
  const rings = 60;
  const pos = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const along = t * length;
    const cuff = along < 4.2;
    const radius = 2.7 + Math.min(1, along / 18) * 0.8 + (along < 0.4 ? -0.18 * (1 - along / 0.4) : 0);
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      // Ribbing on the cuff; a few soft folds where the sleeve bunches above it.
      const rib = cuff ? 0.07 * Math.sign(Math.sin(a * 22)) * Math.abs(Math.sin(a * 22)) ** 0.5 : 0;
      const fold = along > 4 && along < 14 ? 0.12 * Math.sin(a * 3 + along * 0.6) * Math.sin(((along - 4) / 10) * Math.PI) : 0;
      const rr = radius + rib + fold;
      pos.push(Math.cos(a) * rr * 0.94, Math.sin(a) * rr * 1.08, along);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * (segs + 1) + s;
      const b = a + segs + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Builds the hand (once its mesh is ready) and the sleeve, in the grip frame.
 * Returns { group, ready } where `ready` resolves when the hand can be shown.
 */
export function buildHand() {
  const group = new THREE.Group();
  group.name = 'hand';

  const glove = addRelief(
    new THREE.MeshPhysicalMaterial({ color: GLOVE, roughness: 0.9, metalness: 0, vertexColors: true, sheen: 0.55, sheenRoughness: 0.75, sheenColor: new THREE.Color('#fffaf0') }),
    COTTON,
    1
  );
  const wool = addRelief(
    new THREE.MeshPhysicalMaterial({ color: SLEEVE, roughness: 0.95, metalness: 0, sheen: 0.45, sheenRoughness: 0.9, sheenColor: new THREE.Color('#9aa3b5') }),
    KNIT,
    1
  );

  // The sleeve runs from just past the wrist along the forearm.
  const sleeve = new THREE.Mesh(sleeveGeometry(), wool);
  sleeve.position.copy(WRIST).addScaledVector(FOREARM, 2.1);
  sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), FOREARM);
  sleeve.castShadow = true;
  group.add(sleeve);
  // The inside of the cuff, seen past the wrist.
  const inside = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 2.5, 48),
    new THREE.MeshStandardMaterial({ color: '#191c22', roughness: 1, side: THREE.DoubleSide })
  );
  inside.scale.set(0.94, 1.08, 1);
  inside.position.copy(sleeve.position).addScaledVector(FOREARM, 0.05);
  inside.quaternion.copy(sleeve.quaternion);
  group.add(inside);

  const ready = handGeometry().then((geometry) => {
    const mesh = new THREE.Mesh(geometry, glove);
    mesh.castShadow = true;
    mesh.name = 'glove';
    group.add(mesh);
    return group;
  });
  return { group, ready, materials: [glove, wool] };
}
