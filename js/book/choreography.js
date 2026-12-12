import * as THREE from 'three';
import { ease, progress, lerp } from '../core/math.js';

/**
 * The whole "take a book from the shelf and open it" movement as ONE function
 * of a single number t (0 = on the shelf, 1 = open in front of the reader).
 *
 * Because every frame is derived from t, opening and closing are exact
 * mirror images (closing simply runs t backwards), and an interrupted
 * movement can be reversed from wherever it is without any jump.
 *
 *   0.00 – 0.22  slide straight out of the row, clear of the neighbours
 *   0.16 – 0.64  travel towards the reader along an arc while turning from
 *                spine-out to cover-facing
 *   0.58 – 0.68  (journal only) the elastic band slips off
 *   0.62 – 0.90  the front cover swings open; the book shifts so the spread
 *                is centred
 *   0.86 – 1.00  the pages come up and the room dims behind the book
 */
export const PHASES = {
  extract: [0, 0.22],
  travel: [0.16, 0.64],
  turn: [0.24, 0.64],
  band: [0.58, 0.68],
  cover: [0.62, 0.9],
  reveal: [0.86, 1],
};

const _p1 = new THREE.Vector3();
const _ctrl = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const OUT = new THREE.Vector3(0, 0, 1); // out of the shelf, towards the room
const READING_LEAN = 7; // degrees

/**
 * @param {BookModel} book
 * @param {number} t      0..1
 * @param {number} hover  0..1, only meaningful while t is 0
 * @param {object} reading { closed: Vector3, open: Vector3, quaternion: Quaternion }
 */
export function applyPose(book, t, hover, reading) {
  const rest = book.rest;
  const { W } = book.dims;

  // 1. Extraction (plus the hover nudge, which blends into it).
  const ext = ease.inOutCubic(progress(t, ...PHASES.extract));
  const outDist = lerp(hover * 3.2, W + 3, ext);
  _p1.copy(rest.position).addScaledVector(OUT, outDist);
  _p1.y += 0.35 * Math.sin(ext * Math.PI * 0.5);

  // 2. Travel along a quadratic Bézier arc to the reading position.
  const tr = ease.inOutCubic(progress(t, ...PHASES.travel));
  const cv = ease.inOutCubic(progress(t, ...PHASES.cover));
  const target = _b.copy(reading.closed).lerp(reading.open, cv);
  _ctrl.copy(_p1).lerp(reading.closed, 0.5);
  _ctrl.y += 7;
  _ctrl.z += 4;
  // B(s) = (1−s)²·P1 + 2(1−s)s·C + s²·T
  const s = tr;
  _a.copy(_p1).multiplyScalar((1 - s) * (1 - s))
    .addScaledVector(_ctrl, 2 * (1 - s) * s)
    .addScaledVector(target, s * s);
  book.root.position.copy(_a);

  // 3. Turn to face the reader (starts a little after the book is free).
  const turn = ease.inOutSine(progress(t, ...PHASES.turn));
  _q.copy(rest.quaternion).slerp(reading.quaternion, turn);
  book.root.quaternion.copy(_q);

  // 4. Band, cover, ribbons.
  book.setBandProgress(ease.inOutSine(progress(t, ...PHASES.band)));
  book.setCoverAngle(Math.PI * cv);
  book.setRibbonsVisible(cv > 0.92);

  return {
    reveal: ease.outCubic(progress(t, ...PHASES.reveal)),
    dim: ease.inOutSine(progress(t, 0.5, 0.95)),
  };
}

/** Human-readable name of the current phase (exposed for testing/debugging). */
export function phaseName(t, direction) {
  if (direction === 0) return t >= 1 ? 'open' : 'idle';
  if (direction > 0) {
    if (t < PHASES.extract[1]) return 'extracting';
    if (t < PHASES.cover[0]) return 'travelling';
    if (t < PHASES.reveal[0]) return 'opening';
    return 'revealing';
  }
  if (t > PHASES.reveal[0]) return 'settling-pages';
  if (t > PHASES.cover[0]) return 'closing';
  if (t > PHASES.extract[1]) return 'returning';
  return 'reshelving';
}

/**
 * Where an open book should hang in front of the camera.
 *
 * Wide screens frame the whole spread, centred on the spine. Narrow screens
 * frame one page of the same spread at a time: the book is placed closer so
 * that one page fills the view, and it slides sideways as a whole (covers,
 * pages, text) to bring its left or right page to the centre. `slide` says
 * which: −1 frames the right-hand page, +1 the left-hand page, values in
 * between are on the way. The spine sits at `centre + right · slide · W/2`.
 */
export function computeReadingPose(book, rig, size, { narrow, navPx = 52, footerPx = 40, barPx = 52 }) {
  const { W, H } = book.dims;
  const n = rig.neutral;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(rig.camera.fov / 2));
  const usableH = Math.max(0.4, (size.height - navPx - footerPx - barPx - 24) / size.height);
  const spreadW = narrow ? W * 1.04 : 2 * W + 0.8;
  const dist = Math.max(
    (H + 0.6) / (2 * tanHalf * usableH),
    spreadW / (2 * tanHalf * size.aspect * (narrow ? 0.96 : 0.94))
  );
  // Nudge down so the book sits centred between nav (top) and footer (bottom).
  const pxPerCm = size.height / (2 * dist * tanHalf);
  const centreShift = ((navPx - footerPx - barPx) / 2) / pxPerCm;

  const centre = new THREE.Vector3()
    .copy(n.position)
    .addScaledVector(n.forward, dist)
    .addScaledVector(n.up, -centreShift);
  const closed = centre.clone().addScaledVector(n.right, -W / 2);
  const open = centre.clone();
  // The book leans back a few degrees, as on a reading stand: the cover's
  // border and the top edge of the page stack come into view above the paper.
  const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -THREE.MathUtils.degToRad(READING_LEAN));
  const quaternion = n.quaternion.clone().multiply(lean);
  return { closed, open, centre, right: n.right.clone(), half: W / 2, quaternion, distance: dist, pxPerCm, narrow };
}

/** Moves the open position to a slide value (see computeReadingPose). */
export function setReadingSlide(reading, slide) {
  reading.slide = slide;
  reading.open.copy(reading.centre).addScaledVector(reading.right, reading.narrow ? slide * reading.half : 0);
}
