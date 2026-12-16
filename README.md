# A Small Library — Rashad Isayev

**Live site:** https://rashad-isayev.github.io

My personal portfolio for **SITE 1101: Principles of Information Systems** at ADA University (Project 04). Instead of a conventional portfolio page, the site is a bookshelf seen in first person. Each section of the portfolio is a physical book: you take it off the shelf, it turns towards you, the cover opens and you read it.

> **Status:** the site, its interactions and its deployment are complete. Some personal text and photographs are still clearly marked placeholders (shown in brackets or as striped "Photo needed" boxes) until I add my own content.

## Run it on your own computer

You need [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org) 20 or later. There is nothing else to install and nothing to configure.

```bash
git clone https://github.com/rashad-isayev/rashad-isayev.github.io.git
cd rashad-isayev.github.io
npm start
```

Then open **http://localhost:8765** in your browser. Press `Ctrl+C` in the terminal to stop.

- **Port already in use?** Choose another: `npm start -- 3000`, then open http://localhost:3000.
- **Changed some code?** Reload the page. If you changed anything in `content/`, stop and run `npm start` again.
- **Run the tests:** `npm test`.

## The concept

- **The bookshelf is the interface.** The site opens on the shelf with every book closed, not on a landing page or an open book. Five volumes of one bound series stand together in an ordinary row of books: **I Home**, **II About**, **III Projects**, **IV Blog** and **V Memories**.
- **First-person view.** You stand in front of a wall of built-in walnut bookcases, and the mouse sets where you look: the camera turns up to 7° left or right and 4.5° up or down around a fixed eye position, with no roll. The room stays still and is larger than the screen, so looking around reveals the neighbouring bays, the shelves above and below, and the cupboards. On touch screens you look around by dragging.
- **A believable room.** Walnut uprights, shelves with deep front lips hiding a strip of warm light, grasscloth back panels, frame-and-panel cupboards with brass pulls, a cornice. Several hundred other books in believable runs (numbered sets, cloth, jackets, paperbacks, archive boxes, stacks lying flat) fill the shelves.
- **One series, one design.** The five portfolio books share their size, quarter binding (dark goatskin spine and corners, cloth sides), raised bands, gilt lettering and volume numbers; only the cloth colour and thickness differ. Inside, they share one paper and one typographic system: Literata for the text, Caveat only for real handwriting (signatures, invisible ink) and IBM Plex Mono only for technical details. The type scale, indent, label style, caption style, chapter drop and printed-photo frame are design tokens set once on `.spread` in `css/book.css`; each volume adds only its accent colour, and Projects a slightly smaller body size. Every paragraph of prose has a first-line indent, the first after a heading too; captions, labels, notes and the rest of a paragraph carried over from the previous page are flush. The paginator measures pages with exactly the margins and type of the reader, so lines break in the same places in both.
- **Books behave like objects.** Hovering slides a book a little forward. Clicking pulls it out of the shelf, brings it towards you, turns it to face you, and opens the cover. Closing (**Put back**, **Escape** or clicking the room) reverses the same movement.
- **Still a hardcover when open.** The boards overhang the paper, and their insides show the cover cloth turned in around the endpapers, so an open book is framed by its own binding. The page stacks lie flatter as the book opens, and the book leans back a little, as on a reading stand.
- **Real pages.** The text inside is real HTML, typeset like a book: a warm printing ink, oldstyle figures, hyphenation, indented paragraphs, dropped chapter openings, running heads (the volume on the left, the chapter on the right), folios and a table of contents. The paper is one generated sheet shared by the 3D page block and the HTML pages, lit from the same direction as the room, with a shadowed gutter.
- **Page turns.** A sheet lifts, crosses the spine and settles. It is posed frame by frame, and exactly one of its two faces is visible at any moment, so no page is ever seen mirrored.
- **Projects** has two parts: the three SITE 1101 course projects, written by hand, and my public GitHub repositories, read automatically every hour and given a page each.
- **The Blog** is one anthology: every Markdown file in `content/blog/` becomes a chapter with its own address (`#/blog/<slug>`). Its contents page has a search field. Until the first article is published it says so.
- **Memories** is a guestbook. Visitors draw a small mark of their own and sign it with a name, then send it as a GitHub issue; a GitHub Action checks it and opens a pull request, and only the marks I merge appear in the book. No server or database is involved.
- How to manage all three is in **[docs/managing-content.md](docs/managing-content.md)**.
- **The About book writes itself and hides a few things** (see below).

## The About book: an autobiography that writes itself

The About book is Volume II of the same series as Home, set in the same editorial design: a title page and contents, then five chapters (Origins, From Curiosity to Code, Influences, A New Environment, Beyond Academics) with their section headings and nine photographs, printed on the pages with a narrow white border. Every paragraph has a first-line indent, and a paragraph broken across pages keeps at least two lines on each side.

**Self-writing pages.** The first time a spread is shown, once the book lies open and the page turn has settled, its text writes itself onto the paper: word after word fades up like ink soaking in, left page then right, in about two seconds a page. The words are already set in their final places, so nothing moves while they appear. A click or tap on the pages, or any key, finishes the writing at once; pages already read are shown complete; with reduced motion the text is simply there. (`js/about/writer.js`)

**The ultraviolet flashlight** is the book's one game. A few notes are written in invisible ink in small gaps left in the text, and only the flashlight shows them. When the About book is open, the flashlight rests in a leather loop beside it:

- On a touch screen a small "Tap to equip" note stands by the resting flashlight (it goes while the flashlight is held and returns when it is put back), and a tap anywhere on or just around the flashlight picks it up.
- Click it (or press **F**) and a gloved hand comes in from the lower right, always in front of the book, draws it out of its loop and holds it low on the right of the view. It then points wherever the cursor is on the pages, over the glove and lamp included: once held, they take no pointer input at all, so every corner of both pages can be reached. A finger dragged across the page does the same on touch screens, and **W A S D** steer it from the keyboard.
- While it is held, two small buttons beside the page controls switch the light (**F**) and return the lamp (**Q**); they work the same with a mouse or a finger. Putting it back is the same movement as picking it up, reversed.
- The beam lands where the flashlight's axis meets the paper, as a round pool of violet light of a fixed size, only a little longer where it rakes across the page. The ink shows only inside that pool: the visible light and the mask that reveals the ink share one centre, radius and falloff, so a sentence half in the light is only half legible. Move the beam away, or switch off, and the writing is gone again.
- Notes held in the light for a moment are remembered as found (`localStorage`), but they are never shown without the flashlight. The plain version lists them.
- The flashlight belongs to the About book alone: it appears only once About is open, its keys do nothing anywhere else, and closing the book puts it away. During a page turn the ink is hidden, so it never shows on a moving sheet.
- There are no points, badges or scores.

**Editing the book.** Everything is in `js/content/about.js`: the title page, the chapters in reading order (each a list of paragraphs, section headings, photographs and the places where hidden notes go), and, kept apart from the text, the invisible-ink notes themselves. Photographs are WebP files in `assets/images/about/`, cropped and stripped of their metadata. Adding a chapter or a hidden note is one more entry in a list.

## Accessibility

- **Navigation that is always available.** One header (Home, About, Projects, Blog, Memories, Read plainly, sound, GitHub) and a one-line footer stay on screen whatever the 3D scene is doing. On phones and narrow tablets (820px and below) the header becomes a menu bar: a Menu button that opens the links as a panel, the name of the current book, and the sound and GitHub icons.
- **The flashlight without a mouse.** The flashlight is also a real button (Tab reaches it, Enter picks it up), and the invisible writing is listed in the plain version, so nothing essential depends on it.
- **Addresses for every page.** Every book and page has its own address (`#/about/5`), so refreshing, sharing a link or using the back button works.
- **Keyboard:**
  - Tab moves through the books on the shelf, and Enter opens one.
  - Arrow keys, Page Up/Down and Home/End turn pages; Escape puts the book back.
  - The About book's flashlight is a real button, and its keys work without a mouse.
- **A plain version.** **Read plainly** (`#/read`) shows every book, including the whole autobiography, as one ordinary scrollable document. It is also the entire site when the browser has no WebGL.
- **Reduced motion** is respected: the view does not move, books move almost instantly, no flourishes.
- **Small screens** read the same two-page spreads, one page at a time: the open book is brought closer and slides sideways to show its left or right page, and a sheet turns only when the next page is on another spread. Swipe or tap the arrows to move; a resize or a turned phone keeps the page being read.
- **Music and sound** are off by default and switched on with one control in the header. The choice is remembered; when it is on, the music starts at the first click or key press, as browsers require.

## Technical architecture

Plain HTML, CSS and JavaScript (ES modules), served as static files by GitHub Pages. No framework and no database: a small Node script (`tools/build/build.js`, no dependencies) turns the repository's content and my GitHub repositories into JSON files under `data/` when the site is deployed.

The **hybrid** approach:

- **Three.js (WebGL)** draws the room, shelves and books, with real geometry, lighting and shadows. Every material is generated in the browser at load time, so there are no texture images to download: walnut with growth rings, pores and colour streaks; cloth weave and goatskin grain; gilt lettering pressed into the covers; paper edges; grasscloth. Each comes with a normal map (relief that catches the light) and a roughness map, so foil shines while cloth and leather stay matte.
- **Built like furniture.** Boards are rounded-edge prisms whose texture coordinates run along their length, so the grain follows each piece. Books have rounded spines, boards that overhang the pages, a concave fore-edge, headbands and a stained top edge. Each shelf of the library is one mesh with one texture atlas, so hundreds of books cost a few draw calls.
- **Light.** A soft, shadow-casting key light from the upper left, a dim sky fill and a faint environment for reflections. The light from the strips under the shelves, and the soft shadows where panels meet shelves, are baked into the back panels.
- **CSS3DRenderer** places the book's pages, which are ordinary HTML elements, into the same 3D scene with the same camera. The text sits exactly on the 3D paper, yet stays selectable, accessible and searchable.
- **Rendering on demand.** Frames are drawn only while something moves. When the scene is still, nothing is rendered.
- **The lamp's own layer.** The HTML pages lie over the WebGL canvas, so anything in front of the book would be hidden behind them. The hand and lamp are therefore drawn on a second transparent canvas above the pages, through the same camera; the open book is drawn into that canvas's depth buffer only while the lamp rests in its loop. Once the hand takes it, everything it carries is held on the visitor's side of the paper (the anchor is pushed along the line of sight until it clears the page, which the reading pose tilts towards the eye), so nothing of it can be cut by the book. The glove is modelled as a signed distance field (rounded capsules for each finger joint, blended into the palm) and turned into a mesh in the background, between frames, when About opens. The ink is an HTML layer on each page, masked to the beam's footprint in page pixels; the glow is drawn inside each page with the same footprint, so it is clipped by the page edge like real light.
- **The rest of the library.** The other books are generated from a table of bindings (cloth, quarter leather, sets, jackets, paperbacks, archive boxes), with plain or lettered spines, some leaning and some lying in stacks. Each has an id (`bay/row/position`), and `js/content/library-books.js` can give any of them a title, an author, a size, a colour or a binding, or add new ones.

```
index.html            page shell: menu, stage, reader controls, plain reader, footer
css/                  base (tokens, menu, footer), stage, book pages, About book, plain reader
js/main.js            entry point: fonts, routing, 3D or plain fallback
js/core/math.js       easing, springs (critically damped), small helpers
js/app/               App (wires everything), render loop, hash router, pointer/touch input
js/scene/             renderer + CSS3D layer, room (bookcase, cupboards, objects),
                      shelf rows, lighting, camera rig, book model and series designs,
                      cover artwork, geometry helpers
js/scene/procedural/  noise, wood, paper and normal-map generation
js/book/              opening/closing choreography, interaction state machine,
                      pagination, reader (page placement and page turns)
js/about/             About book: page building (volume.js), self-writing pages (writer.js),
                      invisible ink (ink.js); uv/: the flashlight, the gloved hand and their layer
js/content/           the text of the five books; store.js loads the generated data,
                      markdown.js renders articles safely, blog-search.js searches them,
                      project-rules.js decides which repositories appear
js/memories/          guestbook: signature schema and checks, drawing pad, ink, the issue format,
                      the GitHub hand-off, and the moderation preview (review.js)
js/ui/                menu state, keyboard buttons over the books, plain reader, music and sound
assets/               fonts (self-hosted, OFL), the music recording and the favicon
vendor/three/         Three.js r187 bundle (+ CSS3DRenderer, RoomEnvironment), MIT
content/              blog/ articles (Markdown), memories/ approved signatures (JSON),
                      projects/overrides.json
data/                 generated by the build, not committed
tools/                build/ the content build and the signature check; memories/ turns submission
                      issues into pull requests; local dev server;
                      vendor bundle script; music/ the score and piano synthesiser
review/               the page linked from each signature pull request, to see the mark
.github/              workflows: deploy.yml (build + Pages), memories-submit.yml (issue → pull request),
                      memories-moderate.yml (closes the loop), memories-check.yml (validates signature files);
                      ISSUE_TEMPLATE/memories-submission.md
docs/                 managing-content.md
```

**Key design decisions:**

- **One choreography function.** A book's whole journey, from shelf to open, is a function of a single number `t` from 0 to 1. Opening plays `t` forwards and closing plays it backwards, so the two always match, and a book can reverse mid-movement without jumping.
- **An explicit state machine.** The states are `idle → opening → open → closing`. It ignores duplicate clicks, and when you choose another book it queues that book until the current one is back on the shelf.
- **Stable hover.** Hover is detected against fixed, invisible boxes at each book's shelf position, not against the moving book. A book that slides forward can therefore never slide out from under the cursor and flicker.
- **Typeset pagination.** Content is flowed into fixed-size pages and split between words, so pages fill like a typeset book. The table of contents is filled in once page numbers are known.

## Deployment

GitHub Actions builds and publishes the site (`.github/workflows/deploy.yml`):

- on every push to `main` (new articles, merged signatures, code);
- about once an hour, to pick up repository changes for Projects (it publishes only when the catalogue actually changed);
- by hand, from the Actions tab (*Build and deploy → Run workflow*).

The workflow runs only on `main`'s own code and needs no secret: GitHub's automatic read-only token is enough to list public repositories. If GitHub cannot be read, the build keeps the catalogue already online rather than publishing an empty one. Signature pull requests are checked separately by `memories-check.yml`, which uses the checking code from `main`, has no secrets and only reads the files.

Memories submissions use only GitHub: a visitor opens an issue, `memories-submit.yml` validates it with read-only access and then opens a pull request with GitHub's automatic token, and `memories-moderate.yml` updates the issue when I merge or close it. Neither ever merges or approves. How to review, retry and remove marks is in `docs/managing-content.md`.

## Credits

- **[Three.js](https://threejs.org)** r187, MIT License. See `vendor/three/LICENSE`.
- **Fonts**, all under the SIL Open Font License 1.1 (licence texts in `assets/fonts/`), self-hosted from the Fontsource packages:
  - [Literata](https://github.com/googlefonts/literata) by TypeTogether;
  - [Caveat](https://github.com/googlefonts/caveat) by Impallari Type;
  - [IBM Plex Mono](https://github.com/IBM/plex) by IBM.
- **Original work for this project:** all textures, illustrations and the sound effects, generated in code, so no third-party images or audio are used.
- **Music:** *Reading Room*, an original piece for solo piano composed for this site. The score and the synthesised piano that performs it are in `tools/music/compose.mjs`; `sh tools/music/build.sh` renders and encodes `assets/audio/reading-room.m4a`. The composition and recording are original to this repository and are distributed with it.

Built with the help of an AI coding assistant (Claude Code), as permitted by the course. The design decisions and their reasoning are recorded in the commit history.
