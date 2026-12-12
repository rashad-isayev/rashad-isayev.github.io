/**
 * The one definition of a Memories signature, shared by the browser (to
 * check a mark before sending it), the GitHub Action that turns a
 * submission issue into a pull request (which trusts nothing the issue
 * says) and the site build (which checks every merged file again before it
 * is published).
 *
 * A signature is never stored as an image or SVG. It is a list of strokes,
 * each a flat list of whole numbers [x, y, p, x, y, p, …]: x and y on a
 * fixed 1000 × 400 grid, p the pen pressure from 0 to 100. The site draws
 * them with its own code, so a submission can carry nothing but numbers.
 */
export const SCHEMA = 1;
export const GRID = { w: 1000, h: 400 };
export const LIMITS = {
  name: 40, // characters, each of first name and surname
  strokes: 60,
  pointsPerStroke: 800,
  points: 6000, // across all strokes
  ink: 50000, // characters of a submission's encoded strokes (see encodeInk)
};

// Letters from any script, combining marks, spaces, hyphens, apostrophes
// and full stops. No digits, @ or slashes, so a name cannot be a link.
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;

export function cleanName(value) {
  if (typeof value !== 'string') return null;
  const s = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s || [...s].length > LIMITS.name || !NAME.test(s)) return null;
  return s;
}

/** Checks the strokes; returns them as clean integer arrays, or an error. */
export function cleanStrokes(strokes) {
  if (!Array.isArray(strokes) || strokes.length === 0) return { error: 'empty' };
  if (strokes.length > LIMITS.strokes) return { error: 'too-many-strokes' };
  let total = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const out = [];
  for (const stroke of strokes) {
    if (!Array.isArray(stroke) || stroke.length % 3 !== 0 || stroke.length < 3) return { error: 'bad-stroke' };
    const n = stroke.length / 3;
    if (n > LIMITS.pointsPerStroke) return { error: 'too-many-points' };
    total += n;
    if (total > LIMITS.points) return { error: 'too-many-points' };
    const clean = new Array(stroke.length);
    for (let i = 0; i < stroke.length; i += 3) {
      const [x, y, p] = [stroke[i], stroke[i + 1], stroke[i + 2]];
      if (![x, y, p].every(Number.isInteger)) return { error: 'bad-point' };
      if (x < 0 || x > GRID.w || y < 0 || y > GRID.h || p < 0 || p > 100) return { error: 'out-of-bounds' };
      clean[i] = x;
      clean[i + 1] = y;
      clean[i + 2] = p;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    out.push(clean);
  }
  // A dot or a tiny scratch is not a mark.
  if (total < 4 || Math.max(maxX - minX, maxY - minY) < 40) return { error: 'empty' };
  return { strokes: out };
}

/* ---------------------------------------------------------------- ink
 * In a submission, the strokes travel as "ink": the same numbers, packed
 * small enough to fit in a link. Each stroke becomes base64url text of its
 * points as differences from the point before (zigzag varints), and strokes
 * are joined with "." — about four characters a point. The largest mark the
 * pad allows (6000 points) packs into under 48,100 characters, well inside
 * the 65,536 a GitHub issue can hold.
 */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_INDEX = Object.fromEntries([...B64].map((c, i) => [c, i]));

function toBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 4) / 3));
    for (let k = 0; k < chars; k++) out += B64[(n >> (18 - 6 * k)) & 63];
  }
  return out;
}

function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const bytes = [];
  for (let i = 0; i < text.length; i += 4) {
    const chunk = text.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) n = (n << 6) | (k < chunk.length ? B64_INDEX[chunk[k]] : 0);
    const count = chunk.length - 1;
    for (let k = 0; k < count; k++) bytes.push((n >> (16 - 8 * k)) & 255);
  }
  return bytes;
}

const zig = (n) => (n < 0 ? -2 * n - 1 : 2 * n);
const unzig = (n) => (n & 1 ? -(n + 1) / 2 : n / 2);

export function encodeInk(strokes) {
  return strokes
    .map((stroke) => {
      const bytes = [];
      let prev = [0, 0, 0];
      for (let i = 0; i < stroke.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          let v = zig(stroke[i + k] - prev[k]);
          while (v >= 128) {
            bytes.push((v & 127) | 128);
            v >>>= 7;
          }
          bytes.push(v);
        }
        prev = [stroke[i], stroke[i + 1], stroke[i + 2]];
      }
      return toBase64Url(bytes);
    })
    .join('.');
}

/** The strokes packed in a piece of ink, or null. Only checks the packing:
 *  the numbers still go through cleanStrokes. */
export function decodeInk(ink) {
  if (typeof ink !== 'string' || !ink || ink.length > LIMITS.ink) return null;
  const parts = ink.split('.');
  if (parts.length > LIMITS.strokes) return null;
  const strokes = [];
  for (const part of parts) {
    const bytes = fromBase64Url(part);
    if (!bytes || !bytes.length) return null;
    const values = [];
    let v = 0;
    let shift = 0;
    for (const b of bytes) {
      if (shift > 14) return null; // no number here needs more than 3 bytes
      v |= (b & 127) << shift;
      if (b & 128) shift += 7;
      else {
        values.push(unzig(v));
        v = 0;
        shift = 0;
      }
    }
    if (shift || values.length % 3) return null;
    const stroke = [];
    let prev = [0, 0, 0];
    for (let i = 0; i < values.length; i += 3) {
      prev = [prev[0] + values[i], prev[1] + values[i + 1], prev[2] + values[i + 2]];
      stroke.push(...prev);
    }
    strokes.push(stroke);
  }
  return strokes;
}

/**
 * A submission, as written into a GitHub issue:
 *   { "memories": 1, "first": "…", "last": "…", "consent": true, "ink": "…" }
 * Checked field by field; anything unexpected is refused.
 */
export function validateSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'not-an-object' };
  const keys = Object.keys(body).sort().join(',');
  if (keys !== 'consent,first,ink,last,memories') return { error: 'unexpected-fields' };
  if (body.memories !== SCHEMA) return { error: 'unknown-version' };
  if (body.consent !== true) return { error: 'consent' };
  const first = cleanName(body.first);
  const last = cleanName(body.last);
  if (!first || !last) return { error: 'name' };
  const decoded = decodeInk(body.ink);
  if (!decoded) return { error: 'bad-ink' };
  const s = cleanStrokes(decoded);
  if (s.error) return s;
  return { value: { first, last, strokes: s.strokes } };
}

/** A signature file as it is stored in content/memories/<id>.json. */
export function validateRecord(record) {
  if (!record || typeof record !== 'object') return { error: 'not an object' };
  const keys = Object.keys(record).sort().join(',');
  if (keys !== 'id,name,schema,strokes,submitted') return { error: `unexpected fields (${keys})` };
  if (record.schema !== SCHEMA) return { error: 'unknown schema' };
  if (typeof record.id !== 'string' || !/^[a-f0-9]{16}$/.test(record.id)) return { error: 'bad id' };
  if (typeof record.submitted !== 'string' || Number.isNaN(Date.parse(record.submitted))) return { error: 'bad date' };
  const n = record.name;
  if (!n || typeof n !== 'object' || Object.keys(n).sort().join(',') !== 'first,last') return { error: 'bad name' };
  if (!cleanName(n.first) || !cleanName(n.last)) return { error: 'bad name' };
  const s = cleanStrokes(record.strokes);
  if (s.error) return { error: `strokes: ${s.error}` };
  return { value: record };
}

/** A stable id for a signature: the same name and drawing give the same id. */
export async function signatureId({ first, last, strokes }, subtle = globalThis.crypto.subtle) {
  const bytes = new TextEncoder().encode(JSON.stringify([first.toLowerCase(), last.toLowerCase(), strokes]));
  const hash = new Uint8Array(await subtle.digest('SHA-256', bytes));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
