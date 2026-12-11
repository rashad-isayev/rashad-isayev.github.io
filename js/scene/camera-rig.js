import * as THREE from 'three';
import { Spring, clamp, lerp } from '../core/math.js';

/**
 * First-person viewpoint.
 *
 * The visitor stands still in front of the bookcase; only their gaze moves.
 * The cursor sets where they look: the camera turns around its own position
 * (yaw left/right, pitch up/down, never roll), so the room stays fixed in
 * space and turning towards an edge brings new parts of it into view.
 * A head movement of about a centimetre accompanies the turn, as it does
 * when a real person looks around; it adds a trace of parallax between the
 * shelf lips and the books behind them without becoming a sideways slide.
 *
 * Every value goes through a critically damped spring (frame-rate
 * independent), so movement starts and stops smoothly and never overshoots.
 * Influence fades almost to zero while a book is being read, and to zero
 * when the visitor prefers reduced motion.
 */
const MAX_YAW = THREE.MathUtils.degToRad(7);
const MAX_PITCH = THREE.MathUtils.degToRad(4.5);
const HEAD_SHIFT_X = 1.1; // cm
const HEAD_SHIFT_Y = 0.6; // cm
const LOOK_AT_Y = 12.5;
const LOOK_AT_Z = -12;

// Calm near the centre, so small hand movements do not make the view swim.
const shape = (n) => n * (0.35 + 0.65 * Math.abs(n));

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.lookX = new Spring(0, 0.5);
    this.lookY = new Spring(0, 0.5);
    this.influence = new Spring(1, 0.6);
    this.reduced = false;

    this.neutral = {
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      forward: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    this._yaw = new THREE.Quaternion();
    this._pitch = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);
    this._side = new THREE.Vector3(1, 0, 0);
    this._v = new THREE.Vector3();
  }

  /**
   * Chooses the standing position for the current screen shape: wide screens
   * see the whole niche, tall phone screens step back and centre the books.
   */
  frame(aspect, focusX = 0) {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const frameH = 74;
    const frameW = clamp(74 * aspect, 50, 132);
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
    // Yaw turns around the world's vertical axis and pitch around the
    // camera's own horizontal axis, as a head does: the horizon never tilts.
    this._yaw.setFromAxisAngle(this._up, -x * MAX_YAW);
    this._pitch.setFromAxisAngle(this._side, y * MAX_PITCH);
    this.camera.quaternion.copy(this._yaw).multiply(n.quaternion).multiply(this._pitch);
    this.camera.position
      .copy(n.position)
      .addScaledVector(n.right, x * HEAD_SHIFT_X)
      .addScaledVector(n.up, y * HEAD_SHIFT_Y);
    this.camera.updateMatrixWorld();
  }
}
