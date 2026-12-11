/**
 * "Reading Room" — the library's background music.
 *
 * An original composition for solo piano, written for this site, and the
 * small synthesiser that performs it. Running this script writes the
 * recording as a WAV file; tools/music/build.sh encodes it for the web.
 *
 *   node tools/music/compose.mjs out.wav
 *
 * The piece: F major, 4/4, 66 bpm, 24 bars (about 87 seconds).
 *   A  (bars 1–8)   the theme over a gently broken left hand
 *   B  (bars 9–16)  a contrasting phrase that rises, then settles on C
 *   A' (bars 17–24) the theme again, sparer, ending on B♭ so that the
 *                   return to the first bar (IV → I) is the loop point.
 * The file is rendered with its reverb tail after the loop point; the site
 * starts each repetition exactly LOOP seconds after the last, letting the
 * previous tail ring into it, as a pianist repeating a piece would.
 *
 * Composition, instrument and recording are original work for this
 * repository and may be distributed with it.
 */
import { writeFileSync } from 'node:fs';

const SR = 44100;
const BPM = 66;
const BEAT = 60 / BPM;
const BARS = 24;
export const LOOP = BARS * 4 * BEAT;
const TAIL = 7;

/* ------------------------------------------------------------- the score */

// Left-hand voicings, low to high (MIDI note numbers).
const V = {
  Fmaj7: [41, 48, 57, 64],
  Am7: [45, 52, 60, 67],
  Dm7: [38, 45, 53, 60],
  Bbmaj7: [46, 53, 57, 62],
  Gm7: [43, 50, 58, 65],
  Csus4: [36, 43, 53, 60],
  C: [36, 43, 52, 60],
  C7: [36, 43, 52, 58],
  Dm9: [38, 45, 53, 64],
  FoverA: [45, 48, 53, 60],
  Ebmaj7: [39, 46, 55, 62],
  Bb: [46, 53, 58, 62],
};

// One entry per bar; a pair means two chords, two beats each.
const HARMONY = [
  'Fmaj7', 'Am7', 'Dm7', 'Bbmaj7', 'Gm7', ['Csus4', 'C'], 'Am7', 'Bbmaj7',
  'Dm9', 'Bbmaj7', 'FoverA', 'Gm7', 'Ebmaj7', 'Bb', 'Gm7', ['Csus4', 'C7'],
  'Fmaj7', 'Am7', 'Dm7', 'Bbmaj7', 'Gm7', ['Csus4', 'C'], 'Am7', 'Bbmaj7',
];

// Melody: [beat, note, length in beats] per bar.
const MELODY = [
  // A
  [[0, 76, 1.5], [1.5, 77, 0.5], [2, 72, 2]],
  [[1, 69, 1], [2, 72, 1], [3, 76, 1]],
  [[0, 74, 2], [2, 72, 1], [3, 69, 1]],
  [[0, 69, 4]],
  [[0, 70, 1.5], [1.5, 72, 0.5], [2, 74, 1], [3, 77, 1]],
  [[0, 77, 2], [2, 76, 2]],
  [[0, 72, 1.5], [1.5, 76, 0.5], [2, 79, 2]],
  [[0, 77, 1], [1, 76, 1], [2, 74, 2]],
  // B
  [[1, 81, 1], [2, 79, 1], [3, 77, 1]],
  [[0, 76, 2], [2, 74, 1], [3, 77, 1]],
  [[0, 76, 1], [1, 77, 3]],
  [[0, 74, 1.5], [1.5, 72, 0.5], [2, 70, 1], [3, 74, 1]],
  [[0, 74, 2], [2, 70, 2]],
  [[0, 77, 1.5], [1.5, 74, 0.5], [2, 72, 2]],
  [[0, 70, 1], [1, 74, 1], [2, 77, 1], [3, 81, 1]],
  [[0, 79, 2], [2, 76, 2]],
  // A' — the theme with its ornaments taken away
  [[0, 76, 3]],
  [[2, 72, 2]],
  [[0, 74, 2], [2, 69, 2]],
  [[0, 69, 4]],
  [[0, 70, 2], [2, 74, 2]],
  [[0, 77, 2], [2, 76, 2]],
  [[0, 72, 2], [2, 79, 2]],
  [[0, 77, 2], [2, 74, 2]],
];

/* ---------------------------------------------------------- performance */

let seed = 20261212;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const jitter = (a) => (rand() * 2 - 1) * a;

const notes = [];
const play = (time, midi, beats, vel, pedalEnd) => {
  notes.push({
    t: Math.max(0, time + jitter(0.012)),
    midi,
    end: Math.max(time + beats * BEAT, pedalEnd), // the pedal holds notes to the end of the harmony
    vel: Math.min(1, Math.max(0.1, vel + jitter(0.04))),
  });
};

HARMONY.forEach((h, bar) => {
  const t0 = bar * 4 * BEAT;
  const section = bar < 8 ? 'A' : bar < 16 ? 'B' : 'A2';
  const lhScale = section === 'A2' ? 0.82 : section === 'B' ? 1.05 : 1;
  const halves = Array.isArray(h) ? h.map((c, i) => [c, i * 2, 2]) : [[h, 0, 4]];
  for (const [chord, b0, len] of halves) {
    const v = V[chord];
    const pedalEnd = t0 + (b0 + len) * BEAT + 0.05;
    const pattern = len === 4 ? [0, 1, 2, 3, 2, 1, 2, 3] : [0, 1, 2, 3];
    pattern.forEach((idx, k) => {
      const vel = (k === 0 ? 0.42 : 0.27 + (idx === 3 ? 0.03 : 0)) * lhScale;
      play(t0 + (b0 + k * 0.5) * BEAT, v[idx], len - k * 0.5, vel, pedalEnd);
    });
  }
  const barEnd = t0 + 4 * BEAT + 0.05;
  for (const [beat, midi, len] of MELODY[bar]) {
    const accent = beat === 0 ? 0.06 : 0;
    const vel = (section === 'A2' ? 0.44 : 0.52) + accent;
    play(t0 + beat * BEAT, midi, len, vel, Math.min(barEnd, t0 + (beat + len) * BEAT + 0.6));
  }
});

/* ----------------------------------------------------------- instrument */

const total = Math.ceil((LOOP + TAIL) * SR);
const L = new Float32Array(total);
const R = new Float32Array(total);

function renderNote({ t, midi, end, vel }) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  const Binh = 0.00018 * 2 ** ((midi - 48) / 20); // string stiffness → stretched partials
  const T0 = Math.min(9, Math.max(1.1, 4.4 * (261.6 / f) ** 0.55)); // lower strings ring longer
  const release = 0.28;
  const start = Math.round(t * SR);
  const dur = Math.min(end - t + release * 4, 6 * T0);
  const n = Math.min(total - start, Math.round(dur * SR));
  if (n <= 0) return;
  const relAt = Math.round((end - t) * SR);
  const pan = Math.max(-0.35, Math.min(0.35, (midi - 62) / 40));
  const gl = Math.cos((pan + 1) * Math.PI / 4);
  const gr = Math.sin((pan + 1) * Math.PI / 4);
  const buf = new Float32Array(n);

  for (let p = 1; p <= 16; p++) {
    const fp = p * f * Math.sqrt(1 + Binh * p * p);
    if (fp > 14000) break;
    // Brighter when struck harder; the hammer strikes near 1/8 of the
    // string, which weakens partials around the 8th.
    let a = (1 / p ** 1.15) * Math.exp(-(p - 1) * (0.62 - 0.38 * vel)) * Math.abs(Math.sin(Math.PI * p * 0.123));
    a *= vel ** 1.3;
    const tau = T0 / (1 + 0.55 * (p - 1) ** 1.1);
    for (const detune of [-0.00032, 0.00029]) {
      const w = (2 * Math.PI * fp * (1 + detune)) / SR;
      const c2 = 2 * Math.cos(w);
      const ph = rand() * Math.PI * 2;
      let y1 = Math.sin(ph - w);
      let y2 = Math.sin(ph - 2 * w);
      const k1 = Math.exp(-1 / (tau * SR));
      const k2 = Math.exp(-1 / (tau * 3.2 * SR)); // the slower "aftersound"
      let e1 = 0.72 * a;
      let e2 = 0.28 * a;
      for (let i = 0; i < n; i++) {
        const y = c2 * y1 - y2;
        y2 = y1;
        y1 = y;
        buf[i] += y * (e1 + e2);
        e1 *= k1;
        e2 *= k2;
      }
    }
  }
  // Felt hammer: a very short, soft thump of filtered noise.
  let lp = 0;
  const hammerN = Math.round(0.014 * SR);
  for (let i = 0; i < hammerN && i < n; i++) {
    lp += 0.08 * ((rand() * 2 - 1) - lp);
    buf[i] += lp * 0.05 * vel * (1 - i / hammerN);
  }
  // Attack and damper envelopes.
  const att = Math.round(0.004 * SR);
  const kr = Math.exp(-1 / (release * SR));
  let rel = 1;
  for (let i = 0; i < n; i++) {
    let g = i < att ? i / att : 1;
    if (i >= relAt) {
      rel *= kr;
      g *= rel;
    }
    const v = buf[i] * g;
    L[start + i] += v * gl;
    R[start + i] += v * gr;
  }
}

for (const note of notes) renderNote(note);

/* ---------------------------------------------------------------- room */

// A softened top end (a felt-damped upright in a furnished room)…
for (const ch of [L, R]) {
  let s = 0;
  const a = 1 - Math.exp((-2 * Math.PI * 5200) / SR);
  for (let i = 0; i < ch.length; i++) ch[i] = s += a * (ch[i] - s);
}

// …and a Freeverb-style reverb: parallel damped combs, then allpasses.
function reverb(input, spread) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({ buf: new Float32Array(d + spread), i: 0, store: 0 }));
  const alls = [556, 441, 341, 225].map((d) => ({ buf: new Float32Array(d + spread), i: 0 }));
  const feedback = 0.86;
  const damp = 0.42;
  const out = new Float32Array(input.length);
  for (let n = 0; n < input.length; n++) {
    const x = input[n] * 0.015;
    let acc = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.store = y * (1 - damp) + c.store * damp;
      c.buf[c.i] = x + c.store * feedback;
      if (++c.i >= c.buf.length) c.i = 0;
      acc += y;
    }
    for (const a of alls) {
      const b = a.buf[a.i];
      a.buf[a.i] = acc + b * 0.5;
      if (++a.i >= a.buf.length) a.i = 0;
      acc = b - acc;
    }
    out[n] = acc;
  }
  return out;
}
const wetL = reverb(L, 0);
const wetR = reverb(R, 23);
const wet = 0.34;
for (let i = 0; i < total; i++) {
  L[i] = L[i] * 0.86 + wetL[i] * wet;
  R[i] = R[i] * 0.86 + wetR[i] * wet;
}

/* ------------------------------------------------------------- master */

let peak = 0;
for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const gain = 0.7 / peak; // about −3 dBFS
const fadeTail = Math.round(TAIL * SR);
const pcm = Buffer.alloc(44 + total * 4);
for (let i = 0; i < total; i++) {
  // The tail after the loop point dies away to silence by the end of the file.
  const fade = i > total - fadeTail ? (total - i) / fadeTail : 1;
  const l = Math.max(-1, Math.min(1, L[i] * gain * fade));
  const r = Math.max(-1, Math.min(1, R[i] * gain * fade));
  pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
}
pcm.write('RIFF', 0);
pcm.writeUInt32LE(36 + total * 4, 4);
pcm.write('WAVE', 8);
pcm.write('fmt ', 12);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(2, 22);
pcm.writeUInt32LE(SR, 24);
pcm.writeUInt32LE(SR * 4, 28);
pcm.writeUInt16LE(4, 32);
pcm.writeUInt16LE(16, 34);
pcm.write('data', 36);
pcm.writeUInt32LE(total * 4, 40);

const out = process.argv[2] || 'reading-room.wav';
writeFileSync(out, pcm);
console.log(`${notes.length} notes, loop ${LOOP.toFixed(4)} s, file ${(total / SR).toFixed(2)} s → ${out}`);
