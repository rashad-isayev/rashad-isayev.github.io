import * as THREE from 'three';
import { RoomEnvironment } from 'three';
import { buildTorch, LENS_Y } from './torch.js';
import { buildHand, FOREARM } from './hand.js';
import { lightInk, hideInk, inkMemory } from '../ink.js';
import { SERIES } from '../../scene/book-faces.js';
import { prefersReducedMotion } from '../../core/math.js';

/**
 * The ultraviolet lamp of the About journal: a physical object the visitor
 * picks up, holds in their own (gloved) hand, switches on and points at the
 * pages to read what is written in invisible ink.
 *
 * It exists only while the About book is fully open. It rests in a leather
 * loop on the journal's fore-edge (below the book on narrow screens).
 *
 *   resting ──pick up──▶ picking ──▶ held (off / on) ──put down──▶ returning ──▶ resting
 *
 * Controls are the lamp itself: click it (or press F) to pick it up and
 * switch it on; F, or a click on its switch, turns the light off and on; Q,
 * or a click anywhere else on the lamp or hand, puts it back. While it is
 * held it points wherever the pointer is on the pages (or a finger drags,
 * or W A S D steer it).
 *
 * Rendering: the HTML pages lie over the WebGL canvas, so anything in front
 * of the book would be hidden by them. The hand and lamp are therefore drawn
 * on a second transparent canvas above the pages, through the same camera.
 * The open book is drawn into that canvas's depth buffer only, so the lamp
 * goes behind the book where it should, and a shadow-catching sheet on the
 * page plane lets the hand cast its shadow onto the paper.
 *
 * The beam is a line from the lens along the lamp's axis; where it meets
 * the page it makes an ellipse (narrow head-on, longer when the light rakes
 * across), and that ellipse, in page pixels, is what ink.js shows the
 * hidden writing through.
 */
const HALF_ANGLE = THREE.MathUtils.degToRad(9.5);
const PICK_S = 1.25;
const RETURN_S = 1.05;
const LEAVE_S = 0.4;
const UP = new THREE.Vector3(0, 1, 0);
/** The lamp's direction, in the camera's frame, when it points at the middle of the book. */
const NEUTRAL_AIM = new THREE.Vector3(-0.35, 0.3, -0.9).normalize();

/** Rotation taking local a→A exactly and local b→B as nearly as it can. */
function alignTwo(a, b, A, B) {
  const frame = (u, v) => {
    const e1 = u.clone().normalize();
    const e2 = v.clone().addScaledVector(e1, -v.dot(e1)).normalize();
    return new THREE.Matrix4().makeBasis(e1, e2, new THREE.Vector3().crossVectors(e1, e2));
  };
  const local = frame(a, b);
  const world = frame(A, B);
  return new THREE.Quaternion().setFromRotationMatrix(world.multiply(local.transpose()));
}

/** Light that adds to whatever is behind it, on a transparent canvas. */
function additive(mat, src = THREE.OneFactor) {
  Object.assign(mat, {
    blending: THREE.CustomBlending,
    blendSrc: src,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    transparent: true,
    depthWrite: false,
  });
  return mat;
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const clamp01 = (t) => Math.min(1, Math.max(0, t));

export class UvLamp {
  constructor(app, context) {
    this.app = app;
    this.context = context;
    this.stage = app.stage;
    this.camera = app.stage.camera;
    this.state = 'hidden';
    this.on = false;
    this.power = 0; // eased light level, 0…1
    this.book = null;
    this.anim = null;
    this.hover = null;
    this.aim = { target: new THREE.Vector3(), smooth: new THREE.Vector3(), vel: new THREE.Vector3(), keys: new Set(), has: false };
    this.dwell = new Map();
    // Where the forearm runs from the wrist, in the camera's frame.
    this.forearm = new THREE.Vector3(0.72, -0.4, 0.56).normalize();
    this.grip = alignTwo(UP, FOREARM, NEUTRAL_AIM, this.forearm);
    this.#build();
  }

  /* ================================================================ setup */

  #build() {
    const renderer = (this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }));
    renderer.setPixelRatio(this.stage.renderer.getPixelRatio());
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.className = 'stage__lamp';
    canvas.setAttribute('aria-hidden', 'true');
    this.stage.css.domElement.after(canvas);

    const scene = (this.scene = new THREE.Scene());
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();
    // The room's light: warm, from the window at the upper left.
    scene.add(new THREE.HemisphereLight('#fff1dc', '#5d4c3c', 0.5));
    const key = (this.key = new THREE.DirectionalLight('#ffe2b8', 1.55));
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -26;
    key.shadow.camera.right = key.shadow.camera.top = 26;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 220;
    key.shadow.bias = -0.0006;
    key.shadow.radius = 6;
    scene.add(key, key.target);
    // Violet light from the lens, falling on the glove and the head of the lamp.
    this.uvLight = new THREE.PointLight('#8f62ff', 0, 14, 2);
    scene.add(this.uvLight);

    // The lamp and the hand share one frame (the grip frame, see hand.js).
    this.rig = new THREE.Group();
    this.torch = buildTorch();
    this.rig.add(this.torch.group);
    this.torch.group.traverse((o) => o.isSprite && additive(o.material, THREE.SrcAlphaFactor));
    const hand = buildHand();
    this.hand = hand.group;
    this.hand.visible = false;
    this.handReady = false;
    hand.ready.then(() => {
      this.handReady = true;
      // A click that came before the hand was ready still counts.
      if (this.queuedPick !== undefined && this.state === 'resting') this.pickUp(this.queuedPick);
      this.queuedPick = undefined;
      this.app.loop.invalidate();
    });
    this.rig.add(this.hand);
    scene.add(this.rig);

    // Things that belong to the open book: its depth, the leather loop the
    // lamp rests in, and the sheet that catches the hand's shadow.
    this.anchor = new THREE.Group();
    this.anchor.matrixAutoUpdate = false;
    scene.add(this.anchor);
    this.occluders = new THREE.Group();
    scene.add(this.occluders);
    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.2, depthWrite: false }));
    this.catcher.receiveShadow = true;
    this.anchor.add(this.catcher);
    this.loop = this.#buildLoop();
    this.anchor.add(this.loop);

    this.beam = this.#buildBeam();
    scene.add(this.beam);

    this.raycaster = new THREE.Raycaster();
    this.#buildUi();
    this.stage.onResize(() => this.#resize());
    this.#resize();
  }

  #buildLoop() {
    // A loop of the journal's own leather, stitched to the back board's edge.
    const leather = new THREE.MeshStandardMaterial({ color: SERIES.leather, roughness: 0.62, metalness: 0 });
    const band = new THREE.Mesh(
      new THREE.LatheGeometry([[1.19, -0.42], [1.31, -0.42], [1.33, -0.36], [1.33, 0.36], [1.31, 0.42], [1.19, 0.42]].map(([r, y]) => new THREE.Vector2(r, y)), 48),
      leather
    );
    const strap = new THREE.Mesh(new THREE.BoxGeometry(1, 0.84, 0.14), leather);
    band.castShadow = strap.castShadow = true;
    const g = new THREE.Group();
    g.add(band, strap);
    g.userData = { band, strap };
    return g;
  }

  #buildBeam() {
    // A faint cone of violet light from the lens to the page.
    const geo = new THREE.CylinderGeometry(1, 0.0, 1, 40, 1, true);
    geo.translate(0, -0.5, 0); // apex at the origin, opening towards −y
    geo.rotateX(Math.PI); // …towards +y
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uPower: { value: 0 }, uColor: { value: new THREE.Color('#7a52ff') } },
      vertexShader: /* glsl */ `
        varying float vAlong; varying vec3 vN; varying vec3 vView;
        void main() {
          vAlong = position.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vView = normalize(-mv.xyz);
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uPower; uniform vec3 uColor;
        varying float vAlong; varying vec3 vN; varying vec3 vView;
        void main() {
          float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.6);
          float fade = (1.0 - smoothstep(0.0, 1.0, vAlong)) * smoothstep(0.0, 0.04, vAlong);
          gl_FragColor = vec4(uColor * (0.055 * edge * fade * uPower), 1.0);
        }`,
    });
    const m = new THREE.Mesh(geo, additive(mat));
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = 4;
    return m;
  }

  #buildUi() {
    const stageEl = this.stage.renderer.domElement.parentElement;
    // A small, quiet hint beside the lamp while the pointer is on it.
    this.hint = document.createElement('p');
    this.hint.className = 'lamp-hint';
    this.hint.setAttribute('aria-hidden', 'true');
    stageEl.appendChild(this.hint);
    // For keyboards and screen readers: a real button over the lamp.
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'lamp-button';
    this.button.setAttribute('aria-describedby', 'lamp-help');
    this.button.hidden = true;
    this.button.addEventListener('click', () => (this.state === 'resting' ? this.pickUp(true) : this.state === 'held' ? this.putDown() : null));
    const help = document.createElement('p');
    help.id = 'lamp-help';
    help.className = 'visually-hidden';
    help.textContent = 'An ultraviolet lamp for reading invisible ink in this book. F picks it up and switches it on or off, W A S D aim it, Q puts it back.';
    stageEl.append(this.button, help);
  }

  #resize() {
    const s = this.stage.size;
    this.renderer.setPixelRatio(this.stage.renderer.getPixelRatio());
    this.renderer.setSize(s.width, s.height, false);
    if (this.book) this.#placeOnBook();
  }

  /* ============================================================ lifecycle */

  /** The About book has opened: the lamp appears in its loop. */
  attach(book) {
    if (this.book === book && this.state !== 'hidden') return;
    this.book = book;
    this.state = 'resting';
    this.on = false;
    this.power = 0;
    this.anim = null;
    this.aim.has = false;
    this.#placeOnBook();
    this.#bindInput();
    this.#watchFocus(true);
    this.unloop?.();
    this.unloop = this.app.loop.add((dt) => this.update(dt));
    this.renderer.domElement.style.display = 'block';
    requestAnimationFrame(() => this.renderer.domElement.classList.add('is-visible'));
    this.button.hidden = false;
    this.#syncButton();
  }

  /** About is closing: switch off, put everything away, stop listening. */
  detach() {
    if (this.state === 'hidden' || this.state === 'leaving') return;
    this.#setOn(false, { silent: true });
    this.leavingWithHand = this.hand.visible;
    this.state = 'leaving';
    this.anim = { kind: 'leave', t: 0, dur: prefersReducedMotion() ? 0.01 : LEAVE_S, from: this.#currentPose() };
    this.renderer.domElement.classList.remove('is-visible');
    this.button.hidden = true;
    this.hint.classList.remove('is-shown');
    this.#unbindInput();
    this.#watchFocus(false);
    this.queuedPick = undefined;
    this.app.loop.invalidate();
  }

  /**
   * Narrow screens: the book slides to show its other page. A resting lamp
   * fades out with the page it lay on and reappears on the foot of the page
   * now in view; a held lamp keeps its place and aims at that page.
   */
  #watchFocus(on) {
    const c = this.app.controller;
    if (!on) {
      if (this.focusWatch) {
        c.removeEventListener('focus', this.focusWatch.focus);
        c.removeEventListener('slid', this.focusWatch.slid);
      }
      this.focusWatch = null;
      return;
    }
    if (this.focusWatch) return;
    const canvas = this.renderer.domElement;
    const focus = () => {
      if (!this.book) return;
      if (this.state === 'resting' && c.slide) canvas.classList.remove('is-visible');
      else this.#placeOnBook();
    };
    const slid = () => {
      if (!this.book) return;
      this.#placeOnBook();
      if (this.state !== 'leaving' && this.state !== 'hidden') canvas.classList.add('is-visible');
      this.app.loop.invalidate();
    };
    this.focusWatch = { focus, slid };
    c.addEventListener('focus', focus);
    c.addEventListener('slid', slid);
  }

  #finishLeaving() {
    this.state = 'hidden';
    this.anim = null;
    this.hand.visible = false;
    this.beam.visible = false;
    this.renderer.domElement.style.display = 'none';
    this.unloop?.();
    this.unloop = null;
    this.context.gestureLock = false;
    document.body.classList.remove('is-holding-lamp');
    const reader = this.app.hooks.reader?.current;
    if (reader) hideInk(reader.spread);
    this.#spot(null);
    this.book = null;
  }

  /* ============================================================== actions */

  pickUp(switchOn = true) {
    if (this.state !== 'resting') return;
    if (!this.handReady) {
      this.queuedPick = switchOn;
      return;
    }
    this.state = 'picking';
    this.pendingOn = switchOn;
    if (!this.aim.has) this.#defaultAim();
    this.anim = { kind: 'pick', t: 0, dur: prefersReducedMotion() ? 0.01 : PICK_S };
    this.hand.visible = true;
    this.context.sound?.('draw');
    this.app.rig.setInfluence(0); // hold the gaze still while aiming
    document.body.classList.add('is-holding-lamp');
    this.#syncButton();
    this.app.loop.invalidate();
  }

  toggle() {
    if (this.state !== 'held') return;
    this.#setOn(!this.on);
  }

  putDown() {
    if (this.state !== 'held') return;
    this.#setOn(false);
    this.state = 'returning';
    this.anim = { kind: 'return', t: 0, dur: prefersReducedMotion() ? 0.01 : RETURN_S, from: this.#currentPose() };
    this.context.gestureLock = false;
    this.#syncButton();
    this.app.loop.invalidate();
  }

  #setOn(on, { silent = false } = {}) {
    if (this.on === on) return;
    this.on = on;
    if (!silent) {
      this.context.sound?.('switch');
      this.context.announce?.(on ? 'The ultraviolet lamp is on. Writing in invisible ink shows where it shines.' : 'The lamp is off.');
    }
    document.body.classList.toggle('is-lamp-on', on);
    this.app.loop.invalidate();
  }

  #syncButton() {
    const label = {
      resting: 'Ultraviolet lamp: pick it up and switch it on (F)',
      held: 'Put the ultraviolet lamp back (Q). F switches it on and off.',
    }[this.state];
    if (label) this.button.setAttribute('aria-label', label);
  }

  /* ================================================================ poses */

  /**
   * Where the lamp rests, in the book's frame: upright in a loop on the
   * fore-edge of the back board, or lying below the book when the edge is
   * off screen (single-page view on a narrow screen).
   */
  #placeOnBook() {
    const book = this.book;
    const { W, H } = book.dims;
    book.root.updateWorldMatrix(true, true);
    const board = book.layers.backBoard;
    const inv = new THREE.Matrix4().copy(book.root.matrixWorld).invert();
    const boardPos = new THREE.Vector3().setFromMatrixPosition(board.matrixWorld).applyMatrix4(inv);
    const zMid = boardPos.z;

    // How much room is there to the right of the book?
    const reading = this.app.controller.reading;
    const tanX = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect;
    const halfVisible = reading.distance * tanX;
    const narrow = this.app.controller.narrow;
    const onLeft = narrow && this.app.controller.focus === 'left'; // the left page is in view
    const bookRight = narrow ? W / 2 : W; // from the centre of view
    const side = halfVisible - bookRight > 6.4;
    this.mode = side ? 'side' : 'foot';

    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    if (side) {
      // Upright, head up, standing just off the fore-edge.
      const x = new THREE.Vector3(0.6, 0, -0.8);
      const y = new THREE.Vector3(0, 1, 0);
      basis.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
      p.set(W + 2.75, -H / 2 + 8.4, zMid);
    } else {
      // Lying along the foot of the page in view, head towards the spine.
      const x = new THREE.Vector3(0, onLeft ? -1 : 1, 0);
      const y = new THREE.Vector3(onLeft ? 1 : -1, 0, 0);
      basis.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
      p.set(onLeft ? -(W - 7.2) : W - 7.2, -H / 2 - 2.7, zMid);
    }
    q.setFromRotationMatrix(basis);
    this.restLocal = { p, q };

    // The leather loop round the barrel near its tail, strapped to the board.
    const { band, strap } = this.loop.userData;
    const axis = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const bandPos = p.clone().addScaledVector(axis, -4.9);
    band.position.copy(bandPos);
    band.quaternion.copy(q);
    if (side) {
      const from = W - 0.25;
      const to = bandPos.x - 1.3;
      strap.scale.set(to - from + 0.3, 1, 1);
      strap.position.set((from + to) / 2, bandPos.y, zMid);
      strap.rotation.set(0, 0, 0);
    } else {
      const from = -H / 2 + 0.25;
      const to = bandPos.y + 1.3;
      strap.scale.set(from - to + 0.3, 1, 1);
      strap.position.set(bandPos.x, (from + to) / 2, zMid);
      strap.rotation.set(0, 0, Math.PI / 2);
    }

    // The sheet that catches the hand's shadow covers the open pages.
    const spreadW = narrow ? W : 2 * W;
    this.catcher.scale.set(spreadW + 1, H + 1, 1);
    this.catcher.position.set(narrow ? (onLeft ? -W / 2 : W / 2) : 0, 0, 0.05);

    this.#buildOccluders();
    this.#defaultAim();
  }

  /** The open book, drawn only into the depth buffer of the lamp's canvas. */
  #buildOccluders() {
    this.occluders.clear();
    const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
    const L = this.book.layers;
    for (const src of [L.backBoard, L.pagesBack, L.spineBack, L.frontBoard, L.pagesFront, L.spineFront]) {
      const m = new THREE.Mesh(src.geometry, depthOnly);
      m.matrixAutoUpdate = false;
      m.userData.src = src;
      m.renderOrder = -1;
      this.occluders.add(m);
    }
  }

  /** Where the lamp is held: low on the right, in the camera's frame. */
  #heldAnchor(out) {
    const cam = this.camera;
    const narrow = cam.aspect < 1;
    const d = narrow ? Math.min(56, this.app.controller.reading.distance * 0.9) : Math.min(44, Math.max(30, this.app.controller.reading.distance * 0.8));
    const tanY = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const ax = (narrow ? 0.72 : 0.66) * d * tanY * cam.aspect;
    const ay = -(narrow ? 0.6 : 0.7) * d * tanY;
    out.set(ax, ay, -d);
    // The hand follows the aim a little (the arm moves, not only the wrist).
    if (this.aimLocalCam) {
      out.x += THREE.MathUtils.clamp(this.aimLocalCam.x - ax * 0.3, -12, 12) * 0.12;
      out.y += THREE.MathUtils.clamp(this.aimLocalCam.y - ay * 0.3, -12, 12) * 0.1;
    }
    return out.applyMatrix4(cam.matrixWorld);
  }

  /** Lamp pointing at the aim target, back of the hand up. */
  #heldPose() {
    const p = this.#heldAnchor(new THREE.Vector3());
    const y = this.aim.smooth.clone().sub(p).normalize();
    // The lamp points at the target; the forearm runs back from the wrist
    // towards the lower right, out of view. Those two directions fix the
    // hand's orientation (see hand.js for the grip frame).
    // The grip is set once for a lamp pointing at the middle of the book
    // (camera frame); aiming elsewhere turns it by the shortest rotation,
    // as a wrist does, so the hand never rolls over.
    const cq = this.camera.quaternion;
    const yCam = y.clone().applyQuaternion(cq.clone().invert());
    const swivel = new THREE.Quaternion().setFromUnitVectors(NEUTRAL_AIM, yCam);
    const q = cq.clone().multiply(swivel).multiply(this.grip);
    return { p, q };
  }

  #restPose() {
    const m = this.book.root.matrixWorld;
    const p = this.restLocal.p.clone().applyMatrix4(m);
    const q = new THREE.Quaternion().setFromRotationMatrix(m).multiply(this.restLocal.q);
    return { p, q };
  }

  /** Off-screen to the lower right, where the hand comes from and goes back to. */
  #offscreen(pose) {
    const cam = this.camera;
    const p = pose.p.clone().applyMatrix4(cam.matrixWorldInverse);
    p.x += 9;
    p.y -= 16;
    p.z += 9;
    p.applyMatrix4(cam.matrixWorld);
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion), -0.5);
    return { p, q: tilt.multiply(pose.q.clone()) };
  }

  #currentPose() {
    return { p: this.rig.position.clone(), q: this.rig.quaternion.clone() };
  }

  /* ================================================================ frame */

  update(dt) {
    if (!this.book) return false;
    const reader = this.app.hooks.reader?.current;
    this.book.root.updateWorldMatrix(true, true);
    this.anchor.matrix.copy(this.book.root.matrixWorld);
    this.anchor.matrixWorldNeedsUpdate = true;
    for (const o of this.occluders.children) o.matrix.copy(o.userData.src.matrixWorld);
    this.camera.updateMatrixWorld();

    let busy = false;

    // Aim: keys steer the target; it is smoothed so the beam glides.
    if (this.state === 'held' || this.state === 'picking') {
      if (this.aim.keys.size) {
        const k = this.aim.keys;
        const speed = 16 * dt;
        this.#nudgeAim((k.has('d') ? speed : 0) - (k.has('a') ? speed : 0), (k.has('w') ? speed : 0) - (k.has('s') ? speed : 0));
        busy = true;
      }
      const s = this.aim.smooth;
      const before = s.clone();
      const w = prefersReducedMotion() ? 40 : 14;
      s.lerp(this.aim.target, 1 - Math.exp(-w * dt));
      if (s.distanceToSquared(before) > 1e-6) busy = true;
      this.aimLocalCam = s.clone().applyMatrix4(this.camera.matrixWorldInverse);
    }

    // Pose of lamp and hand.
    let pose;
    this.lastDt = dt;
    let handOn = this.state === 'picking' || this.state === 'held' || this.state === 'returning' || (this.state === 'leaving' && this.leavingWithHand);
    if (this.anim) {
      const a = this.anim;
      a.t = Math.min(1, a.t + dt / a.dur);
      busy = true;
      if (a.kind === 'pick') pose = this.#pickPose(a.t);
      else if (a.kind === 'return') pose = this.#returnPose(a);
      else if (a.kind === 'leave') {
        const off = this.#offscreen(a.from);
        const e = easeOut(a.t);
        pose = { p: a.from.p.clone().lerp(off.p, this.hand.visible ? e : 0), q: a.from.q.clone() };
      }
      if (a.t >= 1) this.#animDone(a);
      if (this.state === 'hidden') return false; // put away: nothing more to draw
    } else if (this.state === 'held') {
      pose = this.#heldPose();
    } else {
      pose = this.#restPose();
      handOn = false;
    }
    if (pose) {
      this.rig.position.copy(pose.p);
      this.rig.quaternion.copy(pose.q);
    }
    this.hand.visible = handOn && this.handReady;

    // Light.
    const target = this.on && this.state === 'held' ? 1 : 0;
    if (Math.abs(this.power - target) > 0.002) {
      this.power += (target - this.power) * (1 - Math.exp(-(target ? 9 : 14) * dt));
      busy = true;
    } else this.power = target;
    this.torch.setPower(this.power);

    this.#updateBeam(reader);
    this.#updateUi();

    // Key light follows the book, from the room's window side.
    const c = new THREE.Vector3().setFromMatrixPosition(this.book.root.matrixWorld);
    this.key.target.position.copy(c);
    this.key.position.copy(c).add(new THREE.Vector3(-0.55, 0.5, 0.67).multiplyScalar(80));
    this.key.target.updateMatrixWorld();

    this.renderer.render(this.scene, this.camera);
    return busy;
  }

  /** Reach, grip, draw it up out of the loop, then bring it round to point at the page. */
  #pickPose(t) {
    const rest = this.#restPose();
    const axis = UP.clone().applyQuaternion(rest.q);
    const drawn = { p: rest.p.clone().addScaledVector(axis, 6.5), q: rest.q };
    const held = this.#heldPose();
    if (t < 0.34) {
      // The hand reaches in; the lamp stays in its loop.
      this.handOnly = true;
      const off = this.#offscreen(rest);
      const e = easeOut(t / 0.34);
      const p = off.p.clone().lerp(rest.p, e);
      const q = off.q.clone().slerp(rest.q, e);
      this.#placeHandApart(p, q, rest);
      return rest;
    }
    this.handOnly = false;
    this.#joinHand();
    if (t < 0.52) {
      if (!this.drew) {
        this.drew = true;
        this.context.sound?.('reveal');
      }
      const e = ease((t - 0.34) / 0.18);
      return { p: rest.p.clone().lerp(drawn.p, e), q: rest.q.clone() };
    }
    const e = ease((t - 0.52) / 0.48);
    // An arc: lift a little on the way round.
    const p = drawn.p.clone().lerp(held.p, e);
    const lift = UP.clone().applyQuaternion(this.camera.quaternion).multiplyScalar(Math.sin(Math.PI * e) * 2.5);
    p.add(lift);
    return { p, q: drawn.q.clone().slerp(held.q, e) };
  }

  /** The reverse: bring it back, slide it into the loop, let go, withdraw the hand. */
  #returnPose(a) {
    const t = a.t;
    const rest = this.#restPose();
    const axis = UP.clone().applyQuaternion(rest.q);
    const drawn = { p: rest.p.clone().addScaledVector(axis, 6.5), q: rest.q };
    if (t < 0.5) {
      this.#joinHand();
      const e = ease(t / 0.5);
      const p = a.from.p.clone().lerp(drawn.p, e);
      p.add(UP.clone().applyQuaternion(this.camera.quaternion).multiplyScalar(Math.sin(Math.PI * e) * 2));
      return { p, q: a.from.q.clone().slerp(drawn.q, e) };
    }
    if (t < 0.68) {
      this.#joinHand();
      if (!this.slid) {
        this.slid = true;
        this.context.sound?.('reveal');
      }
      const e = ease((t - 0.5) / 0.18);
      return { p: drawn.p.clone().lerp(rest.p, e), q: rest.q.clone() };
    }
    const e = ease((t - 0.68) / 0.32);
    const off = this.#offscreen(rest);
    this.#placeHandApart(rest.p.clone().lerp(off.p, e), rest.q.clone().slerp(off.q, e), rest);
    return rest;
  }

  /** While reaching or withdrawing, the hand moves on its own, the lamp stays put. */
  #placeHandApart(p, q, lampPose) {
    if (this.hand.parent !== this.scene) this.scene.add(this.hand);
    this.hand.position.copy(p);
    this.hand.quaternion.copy(q);
    void lampPose;
  }

  #joinHand() {
    if (this.hand.parent !== this.rig) {
      this.rig.add(this.hand);
      this.hand.position.set(0, 0, 0);
      this.hand.quaternion.identity();
    }
  }

  #animDone(a) {
    this.anim = null;
    this.drew = this.slid = false;
    if (a.kind === 'pick') {
      this.#joinHand();
      this.state = 'held';
      if (this.pendingOn) this.#setOn(true);
      this.context.announce?.('You are holding the ultraviolet lamp. Point it at the pages; F switches it on and off, Q puts it back.');
    } else if (a.kind === 'return') {
      this.#joinHand();
      this.hand.visible = false;
      this.state = 'resting';
      this.app.rig.setInfluence(0.05);
      document.body.classList.remove('is-holding-lamp');
    } else if (a.kind === 'leave') {
      this.#finishLeaving();
    }
    this.#syncButton();
  }

  /* ================================================================= beam */

  #updateBeam(reader) {
    const lit = this.power > 0.01 && this.state === 'held';
    this.beam.visible = false;
    this.uvLight.intensity = 0;
    if (!lit || !reader) {
      if (reader) hideInk(reader.spread);
      this.#spot(null);
      this.dwell.clear();
      return;
    }
    const lens = this.torch.lensLocal.clone().applyMatrix4(this.#rigMatrix());
    const dir = UP.clone().applyQuaternion(this.rig.quaternion);
    this.uvLight.position.copy(lens).addScaledVector(dir, 1.2);
    this.uvLight.intensity = 18 * this.power;

    // Into the book's frame, where the pages lie in the plane z = 0.03.
    const inv = new THREE.Matrix4().copy(this.book.root.matrixWorld).invert();
    const L = lens.clone().applyMatrix4(inv);
    const D = dir.clone().transformDirection(inv);
    if (D.z > -0.05) return; // pointing away from the page
    const t = (0.03 - L.z) / D.z;
    const hit = L.clone().addScaledVector(D, t);

    // The cone, drawn from the lens to the paper.
    const r = t * Math.tan(HALF_ANGLE);
    const hitWorld = hit.clone().applyMatrix4(this.book.root.matrixWorld);
    const len = lens.distanceTo(hitWorld);
    this.beam.visible = true;
    this.beam.position.copy(lens);
    this.beam.quaternion.setFromUnitVectors(UP, dir);
    this.beam.scale.set(r, len, r);
    this.beam.material.uniforms.uPower.value = this.power;

    if (reader.turning) {
      // The writing is never shown on a moving sheet.
      hideInk(reader.spread);
      this.#spot(null);
      return;
    }
    const scale = reader.scale; // cm per CSS pixel
    const spreadW = reader.pageW * 2 + reader.gutter;
    const cos = Math.abs(D.z);
    const beam = {
      x: hit.x / scale + spreadW / 2,
      y: 380 - hit.y / scale,
      rx: r / cos / scale,
      ry: r / scale,
      angle: Math.atan2(-D.y, D.x),
      power: this.power,
    };
    const pages = [];
    for (const slot of [reader.left, reader.right]) {
      const page = slot.firstElementChild;
      if (page) pages.push({ page, left: slot.offsetLeft });
    }
    this.#spot(reader.spread, beam);
    const seen = lightInk(pages, beam);
    this.#noticeInk(seen);
  }

  /** The light on the paper itself, on every page (ink.js adds the writing). */
  #spot(spread, beam) {
    let el = this.spotEl;
    if (!beam) {
      if (el) el.style.display = 'none';
      return;
    }
    if (!el) {
      el = this.spotEl = document.createElement('div');
      el.className = 'uv-spot';
      el.setAttribute('aria-hidden', 'true');
    }
    if (el.parentElement !== spread) spread.appendChild(el);
    el.style.display = 'block';
    const w = 3.4 * beam.rx;
    const h = 3.4 * beam.ry;
    el.style.width = `${w.toFixed(1)}px`;
    el.style.height = `${h.toFixed(1)}px`;
    el.style.opacity = beam.power.toFixed(3);
    el.style.transform = `translate(${beam.x.toFixed(1)}px,${beam.y.toFixed(1)}px) rotate(${beam.angle.toFixed(4)}rad) translate(${(-w / 2).toFixed(1)}px,${(-h / 2).toFixed(1)}px)`;
  }

  #rigMatrix() {
    return new THREE.Matrix4().compose(this.rig.position, this.rig.quaternion, this.rig.scale);
  }

  /** Writing held in the light for a moment counts as found (remembered, never shown without the lamp). */
  #noticeInk(seen) {
    const st = inkMemory;
    const dt = this.lastDt || 1 / 60;
    for (const { id, coverage } of seen) {
      if (coverage < 0.45) {
        this.dwell.delete(id);
        continue;
      }
      const t = (this.dwell.get(id) || 0) + dt;
      this.dwell.set(id, t);
      if (t > 0.6 && st.findInk(id)) {
        this.context.announce?.('Something written in invisible ink can be read under the lamp.');
      }
    }
  }

  /* =================================================================== UI */

  #updateUi() {
    // Keep the lamp's button (focus ring) and hint over the lamp on screen.
    const box = new THREE.Box3().setFromObject(this.torch.group);
    const corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z).project(this.camera));
    const s = this.stage.size;
    const xs = corners.map((c) => (c.x * 0.5 + 0.5) * s.width);
    const ys = corners.map((c) => (-c.y * 0.5 + 0.5) * s.height);
    const x0 = Math.max(0, Math.min(...xs));
    const x1 = Math.min(s.width, Math.max(...xs));
    const y0 = Math.max(0, Math.min(...ys));
    const y1 = Math.min(s.height, Math.max(...ys));
    Object.assign(this.button.style, { transform: `translate(${x0}px, ${y0}px)`, width: `${Math.max(0, x1 - x0)}px`, height: `${Math.max(0, y1 - y0)}px` });
    this.hint.style.transform = `translate(${Math.round(x0 - 12)}px, ${Math.round(y0 + 0.3 * (y1 - y0))}px) translate(-100%, -50%)`;
  }

  /* ================================================================ input */

  #bindInput() {
    if (this.listeners) return;
    const stageEl = this.stage.renderer.domElement.parentElement;
    const L = (this.listeners = []);
    const on = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts);
      L.push(() => target.removeEventListener(type, fn, opts));
    };
    let swallowClick = false;
    let touchAim = null;

    on(window, 'pointermove', (e) => {
      if (e.pointerType === 'touch') {
        if (touchAim && this.state === 'held') this.#aimAt(e.clientX, e.clientY - 70);
        return;
      }
      const over = this.#pick(e.clientX, e.clientY);
      this.#setHover(over);
      // Over the lamp or hand itself the aim holds still (pointing the lamp
      // at a spot under itself would only chase the pointer).
      if (!over && (this.state === 'held' || this.state === 'picking')) this.#aimAt(e.clientX, e.clientY);
    });
    on(
      window,
      'pointerdown',
      (e) => {
        if (!stageEl.contains(e.target) || e.target.closest?.('.reader-ui')) return;
        const hit = this.#pick(e.clientX, e.clientY);
        if (hit) {
          e.stopPropagation();
          return;
        }
        if (e.pointerType !== 'mouse' && this.state === 'held') {
          // A finger on the page steers the beam instead of turning the page.
          touchAim = e.pointerId;
          this.context.gestureLock = true;
          this.#aimAt(e.clientX, e.clientY - 70);
        }
      },
      { capture: true }
    );
    on(
      window,
      'pointerup',
      (e) => {
        if (touchAim === e.pointerId) {
          touchAim = null;
          setTimeout(() => (this.context.gestureLock = false), 0);
        }
        if (e.button !== 0 || !stageEl.contains(e.target)) return;
        const hit = this.#pick(e.clientX, e.clientY);
        if (!hit) return;
        e.stopPropagation(); // not a click on the background (which would close the book)
        swallowClick = true;
        setTimeout(() => (swallowClick = false), 0);
        if (hit === 'busy') return; // moving: the click is the lamp's, but does nothing
        if (this.state === 'resting') this.pickUp(true);
        else if (this.state === 'held') hit === 'switch' ? this.toggle() : this.putDown();
      },
      { capture: true }
    );
    on(
      window,
      'click',
      (e) => {
        if (swallowClick) {
          e.stopPropagation();
          e.preventDefault();
        }
      },
      { capture: true }
    );
    on(window, 'keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      if (k === 'f') {
        e.preventDefault();
        if (e.repeat) return;
        if (this.state === 'resting') this.pickUp(true);
        else this.toggle();
      } else if (k === 'q' && this.state === 'held') {
        e.preventDefault();
        this.putDown();
      } else if ('wasd'.includes(k) && k.length === 1 && this.state === 'held') {
        e.preventDefault();
        this.aim.keys.add(k);
        this.app.loop.invalidate();
      }
    });
    on(window, 'keyup', (e) => this.aim.keys.delete(e.key.toLowerCase()));
    on(window, 'blur', () => this.aim.keys.clear());
  }

  #unbindInput() {
    for (const off of this.listeners || []) off();
    this.listeners = null;
    this.aim.keys.clear();
    this.#setHover(null);
  }

  /** What part of the lamp (or hand) is under the pointer: 'switch', 'lamp' or null. */
  #pick(clientX, clientY) {
    if (this.state === 'hidden' || this.state === 'leaving') return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    this.rig.updateMatrixWorld(true);
    const targets = [this.torch.group];
    if (this.hand.visible) targets.push(this.hand);
    const hit = this.raycaster.intersectObjects(targets, true).find((h) => h.object.visible && h.object.isMesh);
    if (!hit) return null;
    if (this.state === 'picking' || this.state === 'returning') return 'busy';
    if (this.state !== 'held') return 'lamp';
    // The thumb rests on the switch, so a click on the thumb works it too.
    this.switchMesh ??= this.torch.group.getObjectByName('switch');
    const sw = this.switchMesh.getWorldPosition(new THREE.Vector3());
    return /switch/.test(hit.object.name) || hit.point.distanceTo(sw) < 1.9 ? 'switch' : 'lamp';
  }

  #setHover(h) {
    if (h === 'busy') h = null;
    if (this.hover === h) return;
    this.hover = h;
    this.torch.setHighlight(h ? 1 : 0);
    document.body.dataset.lamp = h || '';
    const text = !h ? '' : this.state === 'resting' ? 'Ultraviolet lamp <kbd>F</kbd>' : h === 'switch' ? 'Switch <kbd>F</kbd>' : 'Put it back <kbd>Q</kbd>';
    if (text) this.hint.innerHTML = text;
    this.hint.classList.toggle('is-shown', !!h);
    this.app.loop.invalidate();
  }

  /* ================================================================= aim */

  /** Points the lamp at whatever part of the pages is under (clientX, clientY). */
  #aimAt(clientX, clientY) {
    if (!this.book) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const inv = new THREE.Matrix4().copy(this.book.root.matrixWorld).invert();
    const o = this.raycaster.ray.origin.clone().applyMatrix4(inv);
    const d = this.raycaster.ray.direction.clone().transformDirection(inv);
    if (Math.abs(d.z) < 1e-4) return;
    const t = (0.03 - o.z) / d.z;
    if (t < 0) return;
    this.#setAim(o.x + d.x * t, o.y + d.y * t);
  }

  #nudgeAim(dx, dy) {
    const inv = new THREE.Matrix4().copy(this.book.root.matrixWorld).invert();
    const local = this.aim.target.clone().applyMatrix4(inv);
    this.#setAim(local.x + dx, local.y + dy);
  }

  /** Sets the aim to a point on the pages (book frame), kept on the paper. */
  #setAim(x, y) {
    const { width: pw, height: ph, x0 } = this.book.page;
    // On a narrow screen the beam stays on the page in view.
    const c = this.app.controller;
    const onLeft = c.narrow && c.focus === 'left';
    const minX = c.narrow && !onLeft ? x0 : -(x0 + pw);
    const maxX = onLeft ? -x0 : x0 + pw;
    const local = new THREE.Vector3(THREE.MathUtils.clamp(x, minX + 0.5, maxX - 0.5), THREE.MathUtils.clamp(y, -ph / 2 + 0.5, ph / 2 - 0.5), 0.03);
    this.aim.target.copy(local.applyMatrix4(this.book.root.matrixWorld));
    if (!this.aim.has) this.aim.smooth.copy(this.aim.target);
    this.aim.has = true;
    this.app.loop.invalidate();
  }

  #defaultAim() {
    const { width: pw, x0 } = this.book.page;
    this.aim.has = false;
    const c = this.app.controller;
    this.#setAim(c.narrow && c.focus === 'left' ? -(x0 + pw * 0.5) : x0 + pw * 0.5, 0);
  }
}
