import * as THREE from 'three';
import { Spring, clamp, lerp } from '../core/math.js';

/**
 * First-person viewpoint.
 *
 * The visitor stands in front of the shelf. The cursor sets where they are
 * looking: the camera turns a few degrees towards it (yaw/pitch) and the head
 * shifts a couple of centimetres in the same direction. The rotation alone
 * would look like a flat pan; the small shift is what makes the near shelf
 * edge move against the books and the back wall, i.e. real parallax.
 *
 * Every value goes through a critically damped spring, so movement starts
 * and stops smoothly and never overshoots. Influence drops while a book is
 * being read, and to zero when the visitor prefers reduced motion.
 */
const MAX_YAW = 0.085; // ≈ 4.9°
const MAX_PITCH = 0.055; // ≈ 3.2°
const HEAD_SHIFT_X = 2.4; // cm
const HEAD_SHIFT_Y = 1.3; // cm
const LOOK_AT_Y = 12.5;
const LOOK_AT_Z = -12;

const shape = (n) => n * (0.45 + 0.55 * Math.abs(n)); // calm near the centre

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.lookX = new Spring(0, 0.42);
    this.lookY = new Spring(0, 0.42);
    this.influence = new Spring(1, 0.6);
    this.reduced = false;

    this.neutral = {
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      forward: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this._v = new THREE.Vector3();
  }

  /**
   * Chooses the standing position for the current screen shape: wide screens
   * see the whole niche, tall phone screens step back and centre the books.
   */
  frame(aspect, focusX = 0) {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const frameH = 58;
    const frameW = clamp(58 * aspect, 44, 104);
    const dist = Math.max(frameH / (2 * tanHalf), frameW / (2 * tanHalf * aspect));
    const portrait = clamp((1.3 - aspect) / 0.8, 0, 1);
    const tx = lerp(0, focusX, portrait);

    const target = new THREE.Vector3(tx, LOOK_AT_Y, LOOK_AT_Z);
    const position = new THREE.Vector3(tx, LOOK_AT_Y + 8.5 * (dist / 90), LOOK_AT_Z + dist);
    const m = new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0));

    const n = this.neutral;
    n.position.copy(position);
    n.quaternion.setFromRotationMatrix(m);
    n.forward.set(0, 0, -1).applyQuaternion(n.quaternion);
    n.right.set(1, 0, 0).applyQuaternion(n.quaternion);
    n.up.set(0, 1, 0).applyQuaternion(n.quaternion);
    this.apply();
  }

  /** nx, ny in −1..1 (ny positive = up). Pass 0, 0 to return to neutral. */
  look(nx, ny) {
    this.lookX.target = clamp(nx, -1, 1);
    this.lookY.target = clamp(ny, -1, 1);
  }

  /** 1 on the shelf, ~0.2 while reading, 0 with reduced motion. */
  setInfluence(v) {
    this.influence.target = this.reduced ? 0 : v;
  }

  setReducedMotion(reduced) {
    this.reduced = reduced;
    if (reduced) {
      this.influence.snap(0);
      this.lookX.snap(0);
      this.lookY.snap(0);
      this.apply();
    }
  }

  update(dt) {
    let moving = this.lookX.update(dt);
    moving = this.lookY.update(dt) || moving;
    moving = this.influence.update(dt) || moving;
    if (moving) this.apply();
    return moving;
  }

  apply() {
    const k = this.influence.value;
    const x = shape(this.lookX.value) * k;
    const y = shape(this.lookY.value) * k;
    const n = this.neutral;
    this._e.set(y * MAX_PITCH, -x * MAX_YAW, 0, 'YXZ');
    this._q.setFromEuler(this._e);
    this.camera.quaternion.copy(n.quaternion).multiply(this._q);
    this.camera.position
      .copy(n.position)
      .addScaledVector(n.right, x * HEAD_SHIFT_X)
      .addScaledVector(n.up, y * HEAD_SHIFT_Y);
    this.camera.updateMatrixWorld();
  }
}
