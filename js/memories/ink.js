import { GRID } from './schema.js';

/**
 * Draws a signature as ink: each stroke becomes a filled outline whose width
 * follows the pen pressure (or, with a mouse or finger, how slowly it moved),
 * with round ends, like a fountain pen's line.
 *
 * The same path is used everywhere: on the signing pad (as a canvas Path2D)
 * and in the book (as SVG). Only numbers from a validated signature reach
 * it, so the output can only ever be a path.
 */
export const INK = '#1d2233';
const BASE = 7.5; // line width in grid units at medium pressure

const f = (n) => Math.round(n * 10) / 10;

export function strokePath(stroke, base = BASE) {
  const pts = [];
  for (let i = 0; i < stroke.length; i += 3) pts.push({ x: stroke[i], y: stroke[i + 1], w: base * (0.4 + (0.95 * stroke[i + 2]) / 100) });
  if (!pts.length) return '';
  if (pts.length === 1 || pts.every((p) => Math.hypot(p.x - pts[0].x, p.y - pts[0].y) < 1)) {
    const { x, y, w } = pts[0];
    const r = w / 2;
    return `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  }
  // A light smoothing of the raw points, which keeps the hand's character.
  const s = pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    const a = pts[i - 1];
    const b = pts[i + 1];
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4, w: (a.w + 2 * p.w + b.w) / 4 };
  });
  const left = [];
  const right = [];
  for (let i = 0; i < s.length; i++) {
    const a = s[Math.max(0, i - 1)];
    const b = s[Math.min(s.length - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const r = s[i].w / 2;
    left.push({ x: s[i].x - ty * r, y: s[i].y + tx * r });
    right.push({ x: s[i].x + ty * r, y: s[i].y - tx * r });
  }
  const side = (list) => {
    let d = '';
    for (let i = 1; i < list.length - 1; i++) {
      const m = { x: (list[i].x + list[i + 1].x) / 2, y: (list[i].y + list[i + 1].y) / 2 };
      d += `Q${f(list[i].x)} ${f(list[i].y)} ${f(m.x)} ${f(m.y)}`;
    }
    const last = list[list.length - 1];
    return `${d}L${f(last.x)} ${f(last.y)}`;
  };
  const rEnd = f(s[s.length - 1].w / 2);
  const rStart = f(s[0].w / 2);
  const back = right.reverse();
  return (
    `M${f(left[0].x)} ${f(left[0].y)}${side(left)}` +
    `A${rEnd} ${rEnd} 0 0 1 ${f(back[0].x)} ${f(back[0].y)}${side(back)}` +
    `A${rStart} ${rStart} 0 0 1 ${f(left[0].x)} ${f(left[0].y)}Z`
  );
}

/** A whole signature as an SVG element (safe: built from numbers only). */
export function signatureSvg(strokes, { title } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${GRID.w} ${GRID.h}`);
  svg.setAttribute('class', 'sig__ink');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (title) svg.dataset.title = title;
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', strokes.map((s) => strokePath(s)).join(''));
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}
