/**
 * Physical identity of each selectable book: size, binding material and the
 * typography stamped on its spine and covers.
 *
 * Dimensions are in centimetres. W = board width (spine to fore-edge),
 * H = height, T = thickness. Each design function receives the drawing API
 * from textures.js (coordinates in centimetres from the face's top-left).
 */

const FOIL = '#cfae6a';
const SERIF = 'Literata';
const HAND = 'Caveat';
const MONO = '"IBM Plex Mono"';

export const BOOK_DESIGNS = {
  /* ------------------------------------------------------------------ */
  home: {
    dims: { W: 15.5, H: 23.5, T: 2.4, board: 0.28 },
    material: 'linen',
    color: '#22304d',
    roughness: 0.92,
    paper: '#f7f3ea',
    edge: '#efe8d8',
    endpaper: { color: '#c9d0da', pattern: 'diamonds' },
    spine({ text, line, w, h, rect }) {
      const rules = (y, dir) => {
        line(0.25, y, w - 0.25, y, { color: FOIL, width: 0.05, kind: 'foil' });
        line(0.25, y + 0.22 * dir, w - 0.25, y + 0.22 * dir, { color: FOIL, width: 0.025, kind: 'foil' });
      };
      rules(1.3, 1);
      rules(h - 1.3, -1);
      text('RASHAD ISAYEV', w / 2, h * 0.43, {
        font: SERIF, size: 0.92, weight: 600, color: FOIL, tracking: 0.2, rotate: Math.PI / 2, kind: 'foil',
      });
      rect(w / 2 - 0.12, h * 0.73, 0.24, 0.24, { fill: FOIL, kind: 'foil' });
      text('HOME', w / 2, h - 2.75, { font: SERIF, size: 0.5, weight: 600, color: FOIL, tracking: 0.14, kind: 'foil' });
    },
    front({ text, rect, circle, w, h }) {
      rect(1.0, 1.0, w - 2, h - 2, { stroke: 'rgba(0,0,0,0.32)', lineWidth: 0.07 });
      rect(1.06, 1.06, w - 2, h - 2, { stroke: 'rgba(255,255,255,0.06)', lineWidth: 0.04 });
      circle(w / 2, h * 0.37, 2.5, { stroke: FOIL, lineWidth: 0.06, kind: 'foil' });
      circle(w / 2, h * 0.37, 2.75, { stroke: FOIL, lineWidth: 0.025, kind: 'foil' });
      text('R  I', w / 2, h * 0.37 + 0.08, { font: SERIF, size: 1.7, weight: 500, color: FOIL, kind: 'foil' });
      text('Home', w / 2, h * 0.37 + 4.4, { font: SERIF, size: 1.05, style: 'italic', weight: 400, color: FOIL, kind: 'foil' });
      text('RASHAD ISAYEV', w / 2, h - 2.4, { font: SERIF, size: 0.5, weight: 600, tracking: 0.32, color: FOIL, kind: 'foil' });
    },
    back({ rect, w, h }) {
      rect(1.0, 1.0, w - 2, h - 2, { stroke: 'rgba(0,0,0,0.28)', lineWidth: 0.07 });
    },
  },

  /* ------------------------------------------------------------------ */
  about: {
    dims: { W: 17.5, H: 25, T: 4.6, board: 0.24 },
    material: 'leather',
    color: '#9b6b41',
    roughness: 0.62,
    paper: '#f3ead8',
    edge: '#eadfc8',
    endpaper: { color: '#c4a77b', pattern: 'kraft' },
    band: '#3b2a1e',
    ribbons: ['#7a2e2a', '#c39a3c'],
    spine({ text, line, label, w, h, rect }) {
      const thread = '#e2cfa8';
      line(0.32, 0.4, 0.32, h - 0.4, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      line(w - 0.32, 0.4, w - 0.32, h - 0.4, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      // Raised bands across the spine.
      for (const y of [2.3, 10.2, 16.6, 22.4]) {
        rect(0.5, y - 0.18, w - 1, 0.36, { fill: 'rgba(40,20,5,0.28)' });
        rect(0.5, y - 0.18, w - 1, 0.1, { fill: 'rgba(255,230,200,0.14)' });
      }
      label(0.62, 3.2, w - 1.24, 6.1, { color: '#f0e6d0' });
      text('About', w / 2, 5.25, { font: HAND, size: 1.45, weight: 700, color: '#2a2520' });
      text('an unfinished', w / 2, 6.9, { font: HAND, size: 0.62, weight: 500, color: '#5d554b' });
      text('autobiography', w / 2, 7.65, { font: HAND, size: 0.62, weight: 500, color: '#5d554b' });
      text('R. ISAYEV', w / 2, 13.4, { font: SERIF, size: 0.62, weight: 600, tracking: 0.18, rotate: Math.PI / 2, color: 'rgba(45,22,6,0.55)' });
      text('I', w / 2, 19.5, { font: SERIF, size: 0.9, weight: 600, color: 'rgba(45,22,6,0.5)' });
    },
    front({ line, text, tone, w, h }) {
      const thread = '#e2cfa8';
      const i = 0.55;
      line(i, i, w - i, i, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      line(i, h - i, w - i, h - i, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      line(w - i, i, w - i, h - i, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      line(1.1, i, 1.1, h - i, { color: 'rgba(40,20,5,0.25)', width: 0.08 });
      text('unfinished', w - 2.2, h - 2.2, { font: SERIF, size: 0.72, style: 'italic', weight: 500, align: 'right', color: 'rgba(45,22,6,0.42)' });
      // Wear at the corners and fore-edge, where hands hold it.
      tone(w - 0.9, 0, 0.9, h, 'rgba(255,225,190,0.06)');
      tone(w - 2.4, h - 1.8, 2.4, 1.8, 'rgba(255,225,190,0.05)');
    },
    back({ line, w, h }) {
      const thread = '#e2cfa8';
      const i = 0.55;
      line(i, i, w - i, i, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      line(i, h - i, w - i, h - i, { color: thread, width: 0.05, dash: [0.32, 0.2] });
      line(i, i, i, h - i, { color: thread, width: 0.05, dash: [0.32, 0.2] });
    },
  },

  /* ------------------------------------------------------------------ */
  projects: {
    dims: { W: 19.5, H: 27, T: 3.4, board: 0.3 },
    material: 'cloth',
    color: '#6c7a67',
    roughness: 0.88,
    paper: '#f5f5f0',
    edge: '#ecebe3',
    endpaper: { color: '#eef0ea', pattern: 'grid' },
    tabs: ['#c79a3a', '#3f7f86', '#a64b38'],
    spine({ text, label, rect, w, h }) {
      label(0.42, 2.0, w - 0.84, 13.2, { color: '#f4f1e8', radius: 0.05 });
      text('PROJECTS', w / 2, 7.9, { font: MONO, size: 0.9, weight: 500, tracking: 0.32, rotate: Math.PI / 2, color: '#262626' });
      text('SITE 1101', w / 2, 14.4, { font: MONO, size: 0.36, weight: 400, color: '#4a4a4a' });
      const cols = BOOK_DESIGNS.projects.tabs;
      cols.forEach((c, i) => rect(0.42, h - 6.4 + i * 0.55, w - 0.84, 0.32, { fill: c }));
      text('Nº 03', w / 2, h - 2.4, { font: MONO, size: 0.5, weight: 500, color: '#eae6da', kind: 'smooth' });
    },
    front({ text, label, line, rect, w, h, ctx, px }) {
      // Embossed grid in the cloth.
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = px(0.03);
      for (let x = 1; x < w; x += 1) { ctx.beginPath(); ctx.moveTo(px(x), 0); ctx.lineTo(px(x), px(h)); ctx.stroke(); }
      for (let y = 1; y < h; y += 1) { ctx.beginPath(); ctx.moveTo(0, px(y)); ctx.lineTo(px(w), px(y)); ctx.stroke(); }
      ctx.restore();
      // Corner protectors at the fore-edge.
      ctx.save();
      ctx.fillStyle = '#353b33';
      ctx.beginPath(); ctx.moveTo(px(w), 0); ctx.lineTo(px(w - 3), 0); ctx.lineTo(px(w), px(3)); ctx.fill();
      ctx.beginPath(); ctx.moveTo(px(w), px(h)); ctx.lineTo(px(w - 3), px(h)); ctx.lineTo(px(w), px(h - 3)); ctx.fill();
      ctx.restore();

      const lx = 2.6, ly = 3.6, lw = w - 5.2, lh = 8.2;
      label(lx, ly, lw, lh, { color: '#f4f1e8', radius: 0.06 });
      rect(lx + 0.35, ly + 0.35, lw - 0.7, lh - 0.7, { stroke: 'rgba(38,38,38,0.55)', lineWidth: 0.035 });
      text('PROJECTS', lx + 0.9, ly + 1.55, { font: MONO, size: 1.15, weight: 500, tracking: 0.32, align: 'left', color: '#262626' });
      const field = (label_, value, y) => {
        text(label_, lx + 0.9, y, { font: MONO, size: 0.36, weight: 400, align: 'left', color: '#6b6b6b' });
        text(value, lx + 3.2, y - 0.05, { font: HAND, size: 0.78, weight: 600, align: 'left', color: '#233357' });
        line(lx + 3.0, y + 0.3, lx + lw - 0.9, y + 0.3, { color: 'rgba(38,38,38,0.35)', width: 0.025, dash: [0.08, 0.1] });
      };
      field('SUBJECT', 'Principles of Information Systems', ly + 3.4);
      field('OWNER', 'Rashad Isayev', ly + 4.85);
      field('VOLUME', '01 — Fall 2026', ly + 6.3);
    },
    back({ ctx, px, w, h }) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.045)';
      ctx.lineWidth = px(0.03);
      for (let x = 1; x < w; x += 1) { ctx.beginPath(); ctx.moveTo(px(x), 0); ctx.lineTo(px(x), px(h)); ctx.stroke(); }
      for (let y = 1; y < h; y += 1) { ctx.beginPath(); ctx.moveTo(0, px(y)); ctx.lineTo(px(w), px(y)); ctx.stroke(); }
      ctx.restore();
    },
  },
};

/** Endpaper (inside of the covers) patterns. */
export function endpaperDesign(pattern) {
  return ({ ctx, px, w, h, rand }) => {
    ctx.save();
    if (pattern === 'diamonds') {
      ctx.fillStyle = 'rgba(35,51,87,0.22)';
      for (let y = 0.6; y < h; y += 1.1) {
        for (let x = (Math.round(y / 1.1) % 2) * 0.55 + 0.3; x < w; x += 1.1) {
          ctx.beginPath();
          ctx.moveTo(px(x), px(y - 0.18));
          ctx.lineTo(px(x + 0.12), px(y));
          ctx.lineTo(px(x), px(y + 0.18));
          ctx.lineTo(px(x - 0.12), px(y));
          ctx.fill();
        }
      }
    } else if (pattern === 'grid') {
      ctx.strokeStyle = 'rgba(70,110,120,0.22)';
      ctx.lineWidth = px(0.015);
      for (let x = 0; x < w; x += 0.5) { ctx.beginPath(); ctx.moveTo(px(x), 0); ctx.lineTo(px(x), px(h)); ctx.stroke(); }
      for (let y = 0; y < h; y += 0.5) { ctx.beginPath(); ctx.moveTo(0, px(y)); ctx.lineTo(px(w), px(y)); ctx.stroke(); }
    } else if (pattern === 'kraft') {
      for (let i = 0; i < w * h * 8; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(90,60,20,0.08)' : 'rgba(255,240,210,0.08)';
        ctx.fillRect(px(rand() * w), px(rand() * h), px(0.3 + rand() * 0.6), px(0.02));
      }
    }
    ctx.restore();
  };
}
