/**
 * A very small GitHub REST client for the Memories workflows: the token
 * comes from the workflow (GITHUB_TOKEN), and every request is made to this
 * repository only. Temporary failures are retried a few times, with a
 * growing pause; anything else is thrown for the caller to report.
 */
export class GitHub {
  constructor({ token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPOSITORY, api = process.env.GITHUB_API_URL || 'https://api.github.com' } = {}) {
    if (!token) throw new Error('GITHUB_TOKEN is not set');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error('GITHUB_REPOSITORY is not set');
    this.token = token;
    this.repo = repo;
    this.owner = repo.split('/')[0];
    this.api = api.replace(/\/$/, '');
  }

  /** A request to /repos/<this repo><path>. Resolves to { status, data }. */
  async request(method, path, body, { ok = [] } = {}) {
    const url = `${this.api}/repos/${this.repo}${path}`;
    let attempt = 0;
    for (;;) {
      attempt++;
      let res;
      try {
        res = await fetch(url, {
          method,
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${this.token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'memories-guestbook',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch (e) {
        if (attempt < 4) {
          await pause(attempt);
          continue;
        }
        throw new Error(`${method} ${path}: ${e.message}`);
      }
      const text = await res.text();
      const data = text ? safeJson(text) : null;
      if (res.ok || ok.includes(res.status)) return { status: res.status, data };
      const retry = res.status >= 500 || res.status === 429 || (res.status === 403 && /rate limit/i.test(text));
      if (retry && attempt < 4) {
        await pause(attempt);
        continue;
      }
      const err = new Error(`${method} ${path}: ${res.status} ${data?.message ?? ''}`.trim());
      err.status = res.status;
      throw err;
    }
  }

  get(path, opts) {
    return this.request('GET', path, null, opts);
  }

  /** Every page of a list (GitHub returns at most 100 at a time). */
  async list(path, { max = 1000 } = {}) {
    const out = [];
    for (let page = 1; out.length < max; page++) {
      const sep = path.includes('?') ? '&' : '?';
      const { data } = await this.get(`${path}${sep}per_page=100&page=${page}`);
      if (!Array.isArray(data) || data.length === 0) break;
      out.push(...data);
      if (data.length < 100) break;
    }
    return out;
  }
}

const pause = (attempt) => new Promise((r) => setTimeout(r, 1500 * 2 ** (attempt - 1)));

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 200) };
  }
}
