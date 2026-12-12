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
(`courseProjects`). They never depend on GitHub, so they are always shown.
Each is one entry: `title`, `kicker`, `text` (a list of paragraphs, the first
set as the lead), `video` (a YouTube link, opened in a new tab beside a small
YouTube mark) and two `photos` (`src` is a WebP file in
`assets/images/projects/` without the extension, plus its `width`, `height`,
`alt` and `caption`). Photographs are shown whole at one height, never cropped.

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

Memories runs entirely on GitHub: Pages for the book, Issues for submissions,
Actions to check them and open pull requests, and pull requests for your
decision. There is no server, database or outside service.

### How a mark travels

1. A visitor opens Memories → *Leave your mark*, writes a first name and
   surname (any name they like), draws a mark, previews it and ticks the
   box agreeing that it will be public.
2. *Submit for approval* opens GitHub's **new issue** page in a new tab with
   everything filled in. The visitor submits the issue with their GitHub
   account; the book tells them to complete the step there, and never claims
   more than that.
   - A very detailed mark (more than about 1,200 points) is too long for a
     link. The book then copies the submission instead and opens the issue
     form; the visitor pastes it over the text in the description box. If
     copying is not allowed, the text is shown to select and copy by hand.
3. The **Memories submission** workflow
   ([`memories-submit.yml`](https://github.com/rashad-isayev/rashad-isayev.github.io/blob/main/.github/workflows/memories-submit.yml))
   starts when the issue is opened:
   - *validate* (read-only) finds the one block of data in the issue and
     checks every field, the drawing and the per-account limits;
   - *publish* creates the branch `memories/<id>` containing exactly one new
     file, `content/memories/<id>.json`, opens a pull request to `main`,
     asks you to review it, labels the issue `memories-pending`, and replies:
     "Your mark has been received and is awaiting moderation…" with the link.
4. You look at the mark (below) and **merge** the pull request to approve
   it, or **close** it to decline.
5. The **Memories moderation** workflow
   ([`memories-moderate.yml`](https://github.com/rashad-isayev/rashad-isayev.github.io/blob/main/.github/workflows/memories-moderate.yml))
   then labels the issue `memories-approved` or `memories-rejected`, thanks
   the visitor, closes the issue and deletes the branch. (If that ever
   does not happen, run **Actions → Memories moderation → Run workflow**
   with the pull request's number.) A merge also
   starts **Build and deploy**, and the mark is in the book a minute or two
   later.

Nothing is ever approved or merged automatically.

### Why a GitHub account is needed

A static site cannot write to GitHub by itself without putting a key in the
browser, where anyone could take it. Having the visitor open the issue with
their own account keeps every credential out of the site, gives each
submission an accountable author, and lets the workflow run on GitHub's own
short-lived `GITHUB_TOKEN`. The cost is that visitors without a GitHub
account cannot leave a mark.

### Reviewing a submission

- **Notifications.** You are asked to review each signature pull request,
  so it reaches you as a review request (e-mail and the GitHub
  notifications inbox, depending on your
  [notification settings](https://github.com/settings/notifications)).
  To also hear about every new submission issue, make sure you are watching
  the repository with **All Activity**
  ([Watch → All Activity](https://github.com/rashad-isayev/rashad-isayev.github.io)).
- **See the mark.** Every pull request links to *See the mark*:
  `https://rashad-isayev.github.io/review/?mark=<id>` draws the file from
  the pull request's branch with the book's own code, full size and at the
  size it will have on a page. Nothing from the visitor is shown except the
  numbers of the drawing and the name.
- **Signature check.** Each pull request gets a **Memories check** run,
  which confirms that it only adds one valid signature file, using the
  checking code from `main`. Because the pull request was opened by a
  workflow, GitHub holds this run until you allow it: on the pull request,
  click **Approve workflows to run** (in the box at the bottom of the
  *Conversation* tab), and the check runs within a minute. It reads the
  file only and has no secrets, so approving it is safe. The submission
  workflow has already checked the same file before opening the pull
  request; this is the independent second look.
- **Approve:** merge the pull request (any merge method; a squash keeps the
  history tidy). The `main` ruleset needs an approving review from someone
  other than the author; the author is the GitHub Actions bot, so you can
  approve it yourself, or merge as an administrator with *bypass rules*.
- **Decline:** close the pull request without merging. To reconsider later,
  use *Restore branch* on the closed pull request and reopen it.

### Labels

| Label | Meaning |
|---|---|
| `memories` | Any Memories submission (issue or pull request) |
| `memories-pending` | A pull request is waiting for your decision |
| `memories-approved` | Merged; in the book |
| `memories-rejected` | Declined |
| `memories-invalid` | The issue was not a valid submission; the visitor was told why |
| `memories-duplicate` | The same mark is already in the book, waiting, or was declined before |
| `memories-processing-failed` | Something went wrong on GitHub's side; retry it (below) |

### If processing failed

The visitor is told their mark was received and will be looked at, and the
run is marked failed in [Actions](https://github.com/rashad-isayev/rashad-isayev.github.io/actions/workflows/memories-submit.yml).
Once the cause has passed (usually a GitHub outage), open **Actions →
Memories submission → Run workflow** and enter the issue number. Running it
again is always safe: an existing branch, pull request, label or comment is
reused, never duplicated. A branch `memories/<id>` that holds anything other
than that one signature file is never touched; the run fails and leaves it
for you to look at.

### Required repository settings

- **Settings → Actions → General → Workflow permissions:** *Read repository
  contents and packages permissions* (the default; each workflow asks for
  exactly what it needs), and **Allow GitHub Actions to create and approve
  pull requests** ticked. GitHub requires the second for a workflow to open
  a pull request; these workflows never approve anything.
- **Issues** enabled (Settings → General → Features).
- The **Protect main** ruleset stays as it is: it keeps the workflow from
  writing to `main` or merging its own pull requests.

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
a hash of the name and the drawing, which is how duplicates are recognised;
`submitted` is the time GitHub recorded the issue, not anything the visitor
sent.

In the issue, the same numbers travel packed as `"ink"`: each stroke's
points as differences from the previous point, written as base64url text,
strokes separated by `.`. That keeps the largest possible mark under 50,000
characters, inside GitHub's 65,536-character issue limit
(`js/memories/schema.js`, `encodeInk`).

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
the next deployment. Its earlier copies remain in the repository's history,
in the pull request and in the visitor's issue; deleting the file does not
erase those. (You can also delete the issue itself as an administrator,
from the issue's sidebar.)

### Privacy

- Only a name (any name the visitor chooses) and the drawing are collected,
  plus whatever GitHub shows about the account that opened the issue.
- Visitors are told, and must agree, that the name and mark become public on
  GitHub as soon as they are sent, and stay there even if declined or later
  removed, and in the book once approved. They are warned to draw a
  decorative mark, not a signature they use at a bank or on legal papers.

### Abuse protection

Checked by the workflow from `main`'s code, whatever the issue contains (the
website's own checks are only a convenience):

- Only issues containing the submission marker start a run; others are
  ignored without a runner even starting.
- Exactly one JSON block with exactly the expected fields; names up to 40
  characters of letters, spaces, `.`, `'`, `’`, `-` (no digits, `@`, `#` or
  links); up to 60 strokes and 6,000 points, whole-number coordinates inside
  the grid, pressure 0–100; tiny or empty marks refused; issue bodies over
  GitHub's limit refused.
- Per account: at most 3 marks waiting for approval and 5 submissions in 24
  hours (you are exempt). GitHub accounts make spam harder, not impossible:
  you can block a user from your
  [account settings](https://github.com/settings/blocked_users), which also
  stops them opening issues here.
- Duplicate marks are recognised by their id and never get a second pull
  request.
- The workflow can only create `memories/<id>` branches, add
  `content/memories/<id>.json` and comment on issues in this repository. The
  issue's text is never run, never put into a shell command, a workflow
  expression, a branch name or a file path.
- Each job has a five-minute limit and only the permissions it needs; the
  read-only check is separate from the step that writes.
- The deployment validates every signature file again and skips any that
  are invalid.

### Trying it locally

`node tools/memories/process-submission.js validate|publish|moderate` is what
the workflows run; it needs the environment GitHub Actions provides. To look
at a signature file on disk, start the local server and open
`http://localhost:8765/review/?mark=<id>&local=1`.
