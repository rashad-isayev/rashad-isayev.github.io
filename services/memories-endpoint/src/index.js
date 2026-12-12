/**
 * Memories submission endpoint (Cloudflare Worker).
 *
 * It does one thing: turn a visitor's mark into a pull request on the
 * portfolio repository, for the owner to approve or close. It cannot do
 * anything else with GitHub: the repository, the base branch, the branch
 * name pattern and the one folder it writes to are fixed below, and the
 * visitor's data only ever becomes numbers and two names inside one JSON
 * file.
 *
 * Request: POST, JSON { schema: 1, first, last, strokes, consent: true,
 * token? } from an allowed origin. Answers: 201 { ok: true } once the pull
 * request exists; 400/403/413/415 for bad requests; 409 if the same mark
 * was already submitted; 429 when one address sends too many; 502/503 when
 * GitHub or the configuration fails. Error bodies never carry details.
 *
 * Secrets (set with `wrangler secret put`, never in this file):
 *   GITHUB_APP_ID, GITHUB_APP_INSTALLATION_ID, GITHUB_APP_PRIVATE_KEY,
 *   TURNSTILE_SECRET (optional, recommended)
 * Variables (wrangler.toml): ALLOWED_ORIGINS
 * Binding (wrangler.toml): RATE_LIMITER
 */
import { LIMITS, SCHEMA, validateSubmission, signatureId } from '../../../js/memories/schema.js';

const OWNER = 'rashad-isayev';
const REPO = 'rashad-isayev.github.io';
const BASE = 'main';
const DIR = 'content/memories';
const API = 'https://api.github.com';

const json = (status, body, cors = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    const allowed = String(env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!allowed.includes(origin)) return json(403, { ok: false, error: 'origin' });
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json(405, { ok: false, error: 'method' }, cors);
    if (!/^application\/json\b/i.test(request.headers.get('Content-Type') ?? '')) return json(415, { ok: false, error: 'type' }, cors);
    if (Number(request.headers.get('Content-Length') ?? 0) > LIMITS.bytes) return json(413, { ok: false, error: 'size' }, cors);

    // One address may send a few marks a minute, no more.
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (env.RATE_LIMITER) {
      const { success } = await env.RATE_LIMITER.limit({ key: ip });
      if (!success) return json(429, { ok: false, error: 'busy' }, cors);
    }

    const raw = await request.text();
    if (raw.length > LIMITS.bytes) return json(413, { ok: false, error: 'size' }, cors);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, { ok: false, error: 'json' }, cors);
    }
    if (body?.schema !== SCHEMA) return json(400, { ok: false, error: 'schema' }, cors);
    const check = validateSubmission(body);
    if (check.error) return json(400, { ok: false, error: check.error }, cors);

    if (env.TURNSTILE_SECRET) {
      const human = await verifyTurnstile(env.TURNSTILE_SECRET, body.token, ip);
      if (!human) return json(403, { ok: false, error: 'challenge' }, cors);
    }

    if (!env.GITHUB_APP_ID || !env.GITHUB_APP_INSTALLATION_ID || !env.GITHUB_APP_PRIVATE_KEY) {
      return json(503, { ok: false, error: 'unavailable' }, cors);
    }

    try {
      const status = await openPullRequest(env, check.value);
      if (status === 'duplicate') return json(409, { ok: false, error: 'duplicate' }, cors);
      return json(201, { ok: true }, cors);
    } catch (e) {
      // Only the step and the HTTP status are logged, never names or marks.
      console.error(`submission failed: ${e.message}`);
      return json(502, { ok: false, error: 'github' }, cors);
    }
  },
};

async function verifyTurnstile(secret, token, ip) {
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  form.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const out = await res.json();
    return out.success === true;
  } catch {
    return false;
  }
}

/* --------------------------------------------------------------- GitHub */

async function openPullRequest(env, { first, last, strokes }) {
  const id = await signatureId({ first, last, strokes });
  const branch = `memories/${id}`;
  const path = `${DIR}/${id}.json`;
  const token = await installationToken(env);
  const gh = (method, url, body) =>
    fetch(`${API}${url}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'memories-endpoint',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const repo = `/repos/${OWNER}/${REPO}`;

  // Already approved?
  const existing = await gh('GET', `${repo}/contents/${path}?ref=${BASE}`);
  if (existing.status === 200) return 'duplicate';

  const ref = await gh('GET', `${repo}/git/ref/heads/${BASE}`);
  if (!ref.ok) throw new Error(`read ${BASE}: ${ref.status}`);
  const { object } = await ref.json();

  const created = await gh('POST', `${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: object.sha });
  if (created.status === 422) return 'duplicate'; // the branch exists: already waiting for approval
  if (!created.ok) throw new Error(`create branch: ${created.status}`);

  try {
    const record = { schema: SCHEMA, id, name: { first, last }, submitted: new Date().toISOString(), strokes };
    const put = await gh('PUT', `${repo}/contents/${path}`, {
      message: `Memories: a mark from ${first} ${last.charAt(0)}.`,
      content: base64(formatRecord(record)),
      branch,
    });
    if (!put.ok) throw new Error(`write file: ${put.status}`);

    const pr = await gh('POST', `${repo}/pulls`, {
      title: `Memories: a mark from ${first} ${last}`,
      head: branch,
      base: BASE,
      maintainer_can_modify: true,
      body: [
        'A visitor left a mark in **Memories**. It appears in the book only if this pull request is merged.',
        '',
        `- Name: ${first} ${last}`,
        `- Strokes: ${strokes.length}, points: ${strokes.reduce((n, s) => n + s.length / 3, 0)}`,
        `- File: \`${path}\``,
        '',
        'Merge to approve; close to reject (closing does not erase it from GitHub’s history). The **Memories check** run on this pull request validates the file.',
      ].join('\n'),
    });
    if (!pr.ok) throw new Error(`open pull request: ${pr.status}`);
    return 'created';
  } catch (e) {
    // Leave nothing half-made behind.
    await gh('DELETE', `${repo}/git/refs/heads/${branch}`).catch(() => {});
    throw e;
  }
}

/** The stored file: readable fields, one stroke per line. */
function formatRecord(r) {
  const strokes = r.strokes.map((s) => `    ${JSON.stringify(s)}`).join(',\n');
  return `{\n  "schema": ${r.schema},\n  "id": ${JSON.stringify(r.id)},\n  "name": ${JSON.stringify(r.name)},\n  "submitted": ${JSON.stringify(r.submitted)},\n  "strokes": [\n${strokes}\n  ]\n}\n`;
}

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/* ------------------------------------------- GitHub App authentication */

let cached = null; // { token, expires }

/**
 * A short-lived installation token for this one repository, with only the
 * two permissions the endpoint needs. The App's private key never leaves
 * the Worker; the token lasts an hour and is reused until shortly before
 * it expires.
 */
async function installationToken(env) {
  if (cached && cached.expires - Date.now() > 5 * 60 * 1000) return cached.token;
  const jwt = await appJwt(env.GITHUB_APP_ID, env.GITHUB_APP_PRIVATE_KEY);
  const res = await fetch(`${API}/app/installations/${env.GITHUB_APP_INSTALLATION_ID}/access_tokens`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${jwt}`,
      'User-Agent': 'memories-endpoint',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ repositories: [REPO], permissions: { contents: 'write', pull_requests: 'write' } }),
  });
  if (!res.ok) throw new Error(`installation token: ${res.status}`);
  const out = await res.json();
  cached = { token: out.token, expires: Date.parse(out.expires_at) };
  return cached.token;
}

async function appJwt(appId, pem) {
  const b64url = (data) =>
    btoa(typeof data === 'string' ? data : String.fromCharCode(...new Uint8Array(data)))
      .replace(/=+$/, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) }));
  const der = Uint8Array.from(
    atob(
      String(pem)
        .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
        .replace(/\s+/g, '')
    ),
    (c) => c.charCodeAt(0)
  );
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(sig)}`;
}
