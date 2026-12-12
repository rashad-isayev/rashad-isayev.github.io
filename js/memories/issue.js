import { encodeInk } from './schema.js';

/**
 * A Memories submission travels as a GitHub issue. This file writes that
 * issue (in the browser) and reads it back (in the GitHub Action that turns
 * it into a pull request), so both sides agree on one format:
 *
 *   <!-- memories-submission -->
 *   …a few lines for the person reading the issue…
 *   ```json
 *   { "memories": 1, "first": "…", "last": "…", "consent": true, "ink": "…" }
 *   ```
 *
 * Reading never trusts the issue: it needs the marker, exactly one JSON
 * block, and a size GitHub itself would allow; the JSON is then checked by
 * validateSubmission in schema.js.
 */
export const MARKER = '<!-- memories-submission -->';
export const TITLE_PREFIX = 'Memories: a mark from';
export const BODY_LIMIT = 65536; // GitHub's own limit for an issue body

const FENCE = /```json[^\n]*\n([\s\S]*?)\n```/g;

export function issueTitle(first, last) {
  return `${TITLE_PREFIX} ${first} ${last}`;
}

export function issueBody({ first, last, strokes }) {
  const payload = JSON.stringify({ memories: 1, first, last, consent: true, ink: encodeInk(strokes) });
  return [
    MARKER,
    'A mark for the Memories guestbook in Rashad Isayev’s library. It is checked automatically and then reviewed by hand; it appears in the book only once it is approved.',
    '',
    'Please submit this issue as it is. The block below is the drawing itself, as numbers.',
    '',
    '```json',
    payload,
    '```',
    '',
  ].join('\n');
}

/** The one submission in an issue body, parsed, or { error }. */
export function parseIssueBody(body) {
  if (typeof body !== 'string' || !body.includes(MARKER)) return { error: 'not-a-submission' };
  if (body.length > BODY_LIMIT) return { error: 'too-long' };
  const blocks = [...body.replace(/\r\n/g, '\n').matchAll(FENCE)];
  if (blocks.length === 0) return { error: 'no-data' };
  if (blocks.length > 1) return { error: 'several-blocks' };
  try {
    return { value: JSON.parse(blocks[0][1].trim()) };
  } catch {
    return { error: 'not-json' };
  }
}
