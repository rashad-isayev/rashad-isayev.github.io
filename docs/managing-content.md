# Managing the library's content

Projects, Blog and Memories grow without editing any JavaScript. Everything is
stored in this repository or read from GitHub; there is no database. Each
change goes live through the **Build and deploy** workflow
(`.github/workflows/deploy.yml`), which runs on every push to `main`, about
once an hour, and on demand (Actions → *Build and deploy* → *Run workflow*).
A deployment usually takes one to two minutes; the hourly run can be delayed
by GitHub when Actions is busy.

To preview locally: `npm run build`, then `python3 tools/serve.py 8765`.

---

## Volume III — Projects

### Course projects

The three SITE 1101 projects are written by hand in `js/content/projects.js`
(`COURSE`). They never depend on GitHub, so they are always shown.

### Independent projects (automatic)

Every public repository of **rashad-isayev** appears in the second part of
the book, one chapter each, unless it is:

- a fork, archived, disabled or empty;
- the profile repository (`rashad-isayev/rashad-isayev`) or this site's own;
- tagged with the topic `portfolio-hide`;
- listed in `content/projects/overrides.json` → `exclude`.

What is shown comes from GitHub: name, description, languages, topics, dates,
stars, forks, licence, the repository link and the *Website* link if set.
Nothing is invented: a field GitHub doesn't have is simply left out.

**Order.** Repositories with the topic `featured` or `portfolio` (or listed
in `overrides.json` → `featured`) come first, then the rest by their last
push, newest first. An `order` number (below) puts a repository in a fixed
place within its group (lower comes first).

**When changes appear.** The catalogue (`data/projects.json`) is regenerated
at every deployment, so a new or changed repository appears within about an
hour, or straight away if you run the workflow by hand. A deleted or
privatised repository disappears at the next successful build. A visitor's
browser also refreshes the list from GitHub's API (at most once an hour,
cached) when the published catalogue is more than two hours old; it never
rearranges an open book, only the next one opened. If GitHub cannot be
reached, the build keeps the catalogue that is already online instead of
publishing an empty one.

### Optional: `portfolio.json` in a repository

Add a `portfolio.json` file at the top of any repository to give it more
than GitHub knows. Every field is optional:

```json
{
  "title": "Display title",
  "description": "A longer description, a few sentences.",
  "cover": "docs/cover.png",
  "coverAlt": "What the cover image shows",
  "screenshots": [
    { "src": "docs/screen-1.png", "caption": "The main screen", "alt": "…" }
  ],
  "featured": true,
  "live": "https://example.com"
}
```

- Image paths are relative to the repository root (served from
  `raw.githubusercontent.com`) or full `https://` image addresses. Only
  `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif` and `.avif` files are accepted.
- `live` must be an `https://` address.
- The file is read as data only: unknown fields are ignored, text is shown as
  plain text (never as HTML), and invalid values are skipped with a warning
  in the workflow log.

### Optional: `content/projects/overrides.json` in this repository

The same fields can be set here without touching the other repository, plus
`hidden` and `order`. Values here win over `portfolio.json`.

```json
{
  "exclude": ["some-old-experiment"],
  "featured": ["proofskill"],
  "repos": {
    "cp-trainer": { "title": "CP Trainer", "order": 1 },
    "100daysofcode": { "hidden": true }
  }
}
```

---

## Volume IV — Blog

### Writing an article

Put a Markdown file anywhere under `content/blog/`, for example
`content/blog/2026/my-first-article.md`, starting with front matter:

```markdown
---
title: "Article title"
slug: article-title
date: 2026-12-12
category: Technology
summary: "One sentence for the contents page and search."
tags:
  - programming
  - design
cover: ./images/article-cover.jpg
coverAlt: "What the cover shows"
draft: false
---

The first paragraph is set as the article's lead.

## A section heading

More text…
```

| Field | Required | Notes |
|---|---|---|
| `title` | yes | |
| `date` | yes | A real date, `YYYY-MM-DD`. Articles are ordered newest first. |
| `slug` | no | The article's address, `#/blog/<slug>`. Lowercase letters, digits and hyphens. Defaults to the file name. Must be unique. |
| `category` | no | Shown above the title and searchable. |
| `summary` | no | Shown in the contents and search results. |
| `tags` | no | A list of words; searchable. |
| `cover`, `coverAlt` | no | An image shown at the start of the article. |
| `draft` | no | `true` keeps the article out of the book and the search index. |

Commit and push to `main`; the article is in the Blog about two minutes
later. Editing a file updates the article; deleting it removes the article.
Files whose names start with `_`, and `README.md` files, are ignored.

If a file has a problem (missing title, an impossible date, a duplicate slug,
an unknown field), the deployment stops and the workflow log lists every
problem, so a broken article never replaces the live site.

**Drafts are not private.** This repository is public, so a draft file can
be read on GitHub by anyone, even though it is not in the book. Keep
unfinished private writing elsewhere.

### What Markdown can do

Paragraphs, `##`/`###` headings, *emphasis*, **bold**, `inline code`,
links, lists (bulleted and numbered), quotations, fenced code blocks
(` ```js `), tables, images and simple maths (`$x^2$` inline, `$$ … $$` on
its own lines, shown as typeset text). Raw HTML is not rendered: it shows as
text. Links must be `https:`, `http:`, `mailto:` or relative; anything else
(such as `javascript:`) is dropped.

### Images

Put images next to the article, for example `content/blog/2026/images/`,
and refer to them relative to the article file:

```markdown
![A description for screen readers](./images/photo.jpg "An optional caption")
```

The text in quotes becomes the printed caption.

### Search and links

The contents page has a search field. It looks through titles, summaries,
categories, tags and the whole text, ignoring case and accents; every word
typed must appear. Results show the date, category, an excerpt and the page,
and open the article directly. An article's address (`#/blog/<slug>`) stays
the same however the pages are laid out, so it can be shared.

---

## Volume V — Memories

### How it works

1. A visitor opens Memories and chooses *Leave your mark*.
2. They type a first name and surname (any name they like), draw a mark,
   preview it and agree that it will be public.
3. The page sends the mark to the **submission endpoint**, a small Cloudflare
   Worker (`services/memories-endpoint/`).
4. The endpoint checks everything again, then, as a GitHub App, creates a
   branch `memories/<id>` with one file, `content/memories/<id>.json`, and
   opens a pull request to `main`.
5. Only when the endpoint confirms the pull request exists does the visitor
   see "Your mark has been submitted. It will find its place in this volume
   once approved."
6. You review the pull request. **Merge** it to approve: the deployment that
   follows adds the mark to the book. **Close** it to reject: it never
   appears. Nothing is ever merged automatically.

The **Memories check** workflow runs on every such pull request. It uses the
checking code from `main` (not from the pull request), has no secrets, and
fails if the pull request changes anything except adding valid
`content/memories/<id>.json` files.

### The files

Each mark is its own small JSON file, so simultaneous submissions never
conflict:

```json
{
  "schema": 1,
  "id": "3f9a1c0e2b7d4a65",
  "name": { "first": "…", "last": "…" },
  "submitted": "2026-12-12T10:00:00.000Z",
  "strokes": [[x, y, pressure, x, y, pressure, …], …]
}
```

Coordinates are whole numbers on a 1000 × 400 grid and pressure is 0–100, so
a mark looks the same at any size. The site draws marks itself from these
numbers; no SVG, HTML or images are ever accepted from visitors. The `id` is
derived from the name and the drawing, which is how duplicates are refused.

### Order and pages

Marks appear in the order they were **approved**, taken from `main`'s Git
history (the commit that added each file), not from the visitor's clock.
A two-page spread holds 3 × 6 marks per page; on phones a page holds 2 × 5.
New marks are added after the last one, and new pages appear as pages fill;
existing marks never move. The book loads marks in batches of 48 as their
pages come into view, so it works with thousands of them. Hover, focus or
tap a mark to see its name.

### Removing an approved mark

Delete its file from `content/memories/` and push to `main`. It is gone from
the next deployment. Its earlier copies remain in the repository's history
and in the closed pull request on GitHub; deleting the file does not erase
those.

### Privacy

- Only a name (any name the visitor chooses) and the drawing are collected:
  no e-mail, no account, no tracking.
- Visitors are told, and must agree, that the name and mark become public on
  GitHub as soon as they are sent, even if never approved, and in the book
  once approved. They are warned to draw a decorative mark, not a signature
  they use for banking or legal papers.
- The endpoint logs only which step failed and GitHub's status code, never
  names or drawings.

### Abuse protection

In the page and again, authoritatively, in the endpoint:

- Strict schema: only the expected fields; names up to 40 letters (letters,
  spaces, `.`, `'`, `-`), up to 60 strokes and 6,000 points, whole-number
  coordinates inside the grid, requests up to 64 KB. Tiny or empty marks are
  refused.
- Cloudflare **Turnstile** (a privacy-friendly, free bot check) when its keys
  are configured.
- **Rate limit:** three submissions per minute per address (Cloudflare's
  built-in rate-limiting binding).
- **Origin allowlist:** only `https://rashad-isayev.github.io` may send.
- **Duplicate refusal:** the same name and drawing cannot be sent twice.
- The endpoint can only ever create `memories/<id>` branches, write
  `content/memories/<id>.json` and open a pull request in this one
  repository; the visitor cannot choose a repository, branch or path.
- The deployment validates every signature file again and skips any that
  are invalid.

---

## Setting up the submission endpoint

Until this is done, Memories shows the collection and lets visitors draw and
preview, but says it is not taking new marks yet. Everything below is free
on GitHub and on Cloudflare's free plan.

### 1. Create the GitHub App

1. GitHub → **Settings → Developer settings → GitHub Apps → New GitHub App**.
2. Name: e.g. `rashad-isayev-memories`. Homepage URL:
   `https://rashad-isayev.github.io`. Untick **Webhook → Active**.
3. **Repository permissions:** *Contents: Read and write*, *Pull requests:
   Read and write*. Leave everything else at *No access*. (*Metadata:
   Read-only* is added automatically.)
4. **Where can this GitHub App be installed?** *Only on this account*.
   Create the App and note its **App ID**.
5. **Generate a private key** (it downloads a `.pem` file). Convert it to the
   PKCS#8 form the Worker reads:

   ```bash
   openssl pkcs8 -topk8 -nocrypt -in ~/Downloads/<app-name>.*.private-key.pem -out memories-key.pem
   ```

6. **Install App** → your account → **Only select repositories** →
   `rashad-isayev.github.io`. The address of the installation page ends in
   the **installation ID** (`…/settings/installations/<id>`).

The App can only touch this repository, and every token it uses lasts one
hour. The `main` branch is protected by a ruleset that requires a pull
request and an approval for anyone but you, so the App cannot write to
`main` or merge its own pull requests.

### 2. Create a Turnstile widget (recommended)

Cloudflare dashboard → **Turnstile → Add widget**: domain
`rashad-isayev.github.io`, mode *Managed*. Note the **site key** (public) and
**secret key** (private).

### 3. Deploy the Worker

```bash
cd services/memories-endpoint
```

```bash
npx wrangler login
```

```bash
npx wrangler secret put GITHUB_APP_ID
```

```bash
npx wrangler secret put GITHUB_APP_INSTALLATION_ID
```

```bash
npx wrangler secret put GITHUB_APP_PRIVATE_KEY < ../../memories-key.pem
```

```bash
npx wrangler secret put TURNSTILE_SECRET
```

```bash
npx wrangler deploy
```

`wrangler` prompts for each value; secrets are stored encrypted by
Cloudflare and never appear in this repository. The deploy prints the
Worker's address, e.g. `https://memories-endpoint.<you>.workers.dev`.
Then delete the key files (`memories-key.pem` and the downloaded `.pem`)
from your computer, or keep them somewhere safe outside this folder.

### 4. Point the site at it

In `js/memories/config.js` set the two **public** values:

```js
export const MEMORIES = {
  ENDPOINT: 'https://memories-endpoint.<you>.workers.dev/',
  TURNSTILE_SITE_KEY: '<site key>',
};
```

Commit and push. Memories now accepts marks.

To test locally, run `npx wrangler dev` in `services/memories-endpoint`
(with the secrets in a `.dev.vars` file, which Git ignores), add
`http://localhost:8765` to `ALLOWED_ORIGINS` in `wrangler.toml`, and set
`ENDPOINT` to `http://localhost:8787/` while you test.
