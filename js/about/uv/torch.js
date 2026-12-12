import * as THREE from 'three';
import { addRelief, knurl } from './surface.js';

/**
 * A small ultraviolet lamp, about 15 cm long: a turned aluminium body with a
 * hard-anodised graphite finish and a knurled grip, a ribbed head, a muted
 * brass bezel round a violet filter glass, and a rubber side switch where
 * the thumb rests.
 *
 * Built along +y (tail at −5.9, lens at +9.45) in the grip frame of hand.js,
 * so hand and lamp share one frame and simply move together.
 */
export const LENS_Y = 9.42;
export const SWITCH = new THREE.Vector3(1.3, 5.0, 0.15);

/** Outline of the lamp, tail to head: [radius, y]. */
const BODY = [
  [0, -5.9], [0.86, -5.9], [1.04, -5.86], [1.12, -5.76], [1.14, -5.6], [1.14, -5.46],
  [1.08, -5.42], [1.08, -5.34], [1.16, -5.3], [1.16, 4.82],
  [1.11, 4.86], [1.11, 4.98], [1.16, 5.02], [1.16, 5.3], [1.11, 5.34], [1.11, 5.44], [1.17, 5.48],
  [1.22, 5.7], [1.33, 6.15], [1.42, 6.5], [1.45, 6.62],
  // cooling fins round the head
  [1.45, 6.8], [1.37, 6.84], [1.37, 7.02], [1.45, 7.06], [1.45, 7.22], [1.37, 7.26], [1.37, 7.44],
  [1.45, 7.48], [1.45, 7.64], [1.37, 7.68], [1.37, 7.86], [1.45, 7.9], [1.45, 8.9], [1.2, 8.92], [0, 8.92],
];
const BEZEL = [
  [1.16, 8.88], [1.46, 8.88], [1.5, 8.94], [1.52, 9.08], [1.52, 9.4], [1.48, 9.5], [1.38, 9.54], [1.24, 9.54], [1.18, 9.48], [1.16, 9.4],
];

const lathe = (points, segments = 72) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);

export function buildTorch() {
  const group = new THREE.Group();
  group.name = 'uv-lamp';

  const anodised = addRelief(
    new THREE.MeshStandardMaterial({ color: '#2b2d31', metalness: 0.82, roughness: 0.44 }),
    knurl(-4.7, 3.7),
    1
  );
  const brass = new THREE.MeshStandardMaterial({ color: '#a08250', metalness: 1, roughness: 0.34 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#1b1b1d', metalness: 0, roughness: 0.78 });
  const reflectorMat = new THREE.MeshStandardMaterial({ color: '#c9c6d4', metalness: 1, roughness: 0.18 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#3b2a63',
    metalness: 0,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.72,
    emissive: new THREE.Color('#7a4dff'),
    emissiveIntensity: 0,
  });
  const emitter = new THREE.MeshBasicMaterial({ color: '#2a2433' });

  const add = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(lathe(BODY), anodised, 'body');
  add(lathe(BEZEL), brass, 'bezel');

  // Inside the head: a polished reflector and the emitter at its focus.
  const reflector = add(lathe([[0.32, 8.62], [0.7, 8.86], [1.02, 9.18], [1.16, 9.36]], 48), reflectorMat, 'reflector');
  reflector.material.side = THREE.DoubleSide;
  const led = add(new THREE.BoxGeometry(0.32, 0.06, 0.32), emitter, 'emitter');
  led.position.y = 8.66;
  const lens = add(new THREE.CircleGeometry(1.19, 48), glass, 'lens');
  lens.rotation.x = -Math.PI / 2;
  lens.position.y = LENS_Y;

  // The switch: a ring boss with a domed rubber boot, on the side the thumb rests.
  const boss = add(new THREE.CylinderGeometry(0.5, 0.56, 0.16, 32), anodised, 'switch-boss');
  boss.rotation.z = -Math.PI / 2;
  boss.position.set(1.18, SWITCH.y, 0);
  const boot = add(new THREE.SphereGeometry(0.42, 32, 16), rubber, 'switch');
  boot.scale.set(0.42, 1, 1);
  boot.position.set(1.26, SWITCH.y, 0);
  boss.rotation.y = boot.rotation.y = Math.atan2(SWITCH.z, SWITCH.x);

  // A short lanyard loop through the tail cap.
  const loop = add(new THREE.TorusGeometry(0.42, 0.06, 8, 24), brass, 'lanyard-ring');
  loop.position.set(0, -6.1, 0);
  loop.rotation.y = Math.PI / 2;

  const glow = makeGlow();
  glow.position.y = LENS_Y + 0.05;
  group.add(glow);

  let power = 0;
  return {
    group,
    lensLocal: new THREE.Vector3(0, LENS_Y, 0),
    materials: [anodised, brass, rubber, reflectorMat, glass, emitter],
    /** 0 = off, 1 = on (fades in between). */
    setPower(p) {
      power = p;
      glass.emissiveIntensity = 0.85 * p;
      emitter.color.set('#2a2433').lerp(new THREE.Color('#e3d6ff'), p);
      glow.material.opacity = 0.75 * p;
      glow.visible = p > 0.01;
    },
    get power() {
      return power;
    },
    /** A faint lift in the light on the lamp when the pointer is over it. */
    setHighlight(h) {
      anodised.emissive.setRGB(0.05 * h, 0.045 * h, 0.04 * h);
      brass.emissive.setRGB(0.07 * h, 0.05 * h, 0.03 * h);
    },
  };
}

/** The soft violet bloom of the lit lens, seen from in front or the side. */
function makeGlow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(236,226,255,1)');
  g.addColorStop(0.18, 'rgba(170,130,255,0.65)');
  g.addColorStop(0.5, 'rgba(110,70,230,0.16)');
  g.addColorStop(1, 'rgba(90,50,210,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  sprite.scale.set(3.6, 3.6, 1);
  sprite.visible = false;
  sprite.renderOrder = 5;
  return sprite;
}
