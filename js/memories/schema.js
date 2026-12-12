/**
 * The one definition of a Memories signature, shared by the browser (to
 * check a mark before sending it), the submission endpoint (which trusts
 * nothing the browser says) and the site build (which checks every merged
 * file again before it is published).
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
  bytes: 64 * 1024, // the whole request body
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

/** What a visitor sends: { first, last, strokes, consent: true }. */
export function validateSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'bad-request' };
  const allowed = new Set(['first', 'last', 'strokes', 'consent', 'token', 'schema']);
  if (Object.keys(body).some((k) => !allowed.has(k))) return { error: 'bad-request' };
  if (body.consent !== true) return { error: 'consent' };
  const first = cleanName(body.first);
  const last = cleanName(body.last);
  if (!first || !last) return { error: 'name' };
  const s = cleanStrokes(body.strokes);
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
