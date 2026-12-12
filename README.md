# A Small Library — Rashad Isayev

**Live site:** https://rashad-isayev.github.io

My personal portfolio for **SITE 1101: Principles of Information Systems** at ADA University (Project 04). Instead of a conventional portfolio page, the site is a bookshelf seen in first person. Each section of the portfolio is a physical book: you take it off the shelf, it turns towards you, the cover opens and you read it.

> **Status:** the site, its interactions and its deployment are complete. Some personal text and photographs are still clearly marked placeholders (shown in brackets or as striped "Photo needed" boxes) until I add my own content.

## The concept

- **The bookshelf is the interface.** The site opens on the shelf with every book closed, not on a landing page or an open book. Four volumes of one bound series stand together between brass bookends: **I Home**, **II About**, **III Projects** and **IV Blog**.
- **First-person view.** You stand in front of a wall of built-in walnut bookcases, and the mouse sets where you look: the camera turns up to 7° left or right and 4.5° up or down around a fixed eye position, with no roll. The room stays still and is larger than the screen, so looking around reveals the neighbouring bays, the shelves above and below, and the cupboards. On touch screens you look around by dragging.
- **A believable room.** Walnut uprights, shelves with deep front lips hiding a strip of warm light, grasscloth back panels, frame-and-panel cupboards with brass pulls, a cornice. Several hundred other books in believable runs (numbered sets, cloth, jackets, paperbacks, archive boxes, stacks lying flat) fill the shelves.
- **One series, one design.** The four portfolio books share their size, quarter binding (dark goatskin spine and corners, cloth sides), raised bands, gilt lettering and volume numbers; only the cloth colour and thickness differ. Inside, they share one paper and one typographic system.
- **Books behave like objects.** Hovering slides a book a little forward. Clicking pulls it out of the shelf, brings it towards you, turns it to face you, and opens the cover. Closing (**Put back**, **Escape** or clicking the room) reverses the same movement.
- **Still a hardcover when open.** The boards overhang the paper, and their insides show the cover cloth turned in around the endpapers, so an open book is framed by its own binding. The page stacks lie flatter as the book opens, and the book leans back a little, as on a reading stand.
- **Real pages.** The text inside is real HTML, typeset like a book: a warm printing ink, oldstyle figures, hyphenation, indented paragraphs, dropped chapter openings, running heads (the volume on the left, the chapter on the right), folios and a table of contents. The paper is one generated sheet shared by the 3D page block and the HTML pages, lit from the same direction as the room, with a shadowed gutter.
- **Page turns.** A sheet lifts, crosses the spine and settles. It is posed frame by frame, and exactly one of its two faces is visible at any moment, so no page is ever seen mirrored.
- **The Blog** collects articles written in Markdown (see *Writing an article* below). Until the first one is published it opens on an empty contents page that says so.
- **The About book is a game of discovery** (see below).

## The About book: an interactive autobiography

The About book, *an unfinished autobiography*, is a journal with things tucked between its pages. Each chapter has two objects, and each one opens in its own way:

| Object | What happens |
|---|---|
| Photograph | turns over to show the note on its back |
| Hand-drawn map | the route is drawn and a pin drops on the destination |
| Envelope | the flap opens and the letter slides out |
| Folder | a paper-clipped document slides out |
| Unfinished sketch | its missing strokes are drawn in |
| Index cards | the stack fans out |
| Folded note | unfolds |
| Torn ticket | the scrap is fitted back into its gap |
| Margin note | a single word expands into a longer note |
| Pressed leaf | the tissue paper over it is lifted |

**What a discovery changes:**

- The matching paragraph is written, word by word, onto the facing page, which starts out blank and lined.
- Dated discoveries fill in the **chronology** at the front of the book.
- Some discoveries belong together. When both have been found, a handwritten note connecting them appears in the margin.
- One object in every chapter holds a **keepsake**, which flies off the page into the last chapter, **Chapter ∞, "Not yet written"**.
- When all five keepsakes are there, its wax seal can be broken. My ambitions are then written in, ending on a sentence that is deliberately left unfinished.

**The ultraviolet lamp.** Some lines in the journal are written in invisible ink. When the About book is open, a small UV lamp rests in a leather loop beside it, and the visitor reads the hidden writing by holding the lamp over the pages:

- Click the lamp (or press **F**) and a gloved hand reaches in, draws it out of its loop and holds it, low on the right of the view. The lamp then points wherever the cursor is on the pages; a finger dragged across the page does the same on touch screens, and **W A S D** steer it from the keyboard.
- **F**, or a click on its switch, turns the light off and on; **Q**, or a click anywhere else on the lamp or hand, puts it back.
- The beam lands where the lamp's axis meets the paper, as a pool of violet light that is round when the lamp points straight down and longer when it rakes across the page. The ink shows only inside that pool, so a sentence half in the light is only half legible. Move the beam away, or switch off, and the writing is gone again.
- Writing held in the light for a moment is remembered as found, but it is never shown without the lamp. The plain version lists all of it under "Under the lamp".
- The lamp belongs to the About book alone: it appears only once About is open, its keys do nothing anywhere else, and closing the book puts it away. During a page turn the ink is hidden, so it never shows on a moving sheet.
- Which lines are written in invisible ink, where they sit on the page and how they are lettered is set in `js/content/about.js` (`JOURNAL.ink`).

**Settings and the non-game path:**

- Progress is saved in the browser (`localStorage`).
- A ribbon bookmark on the first page, **Read without exploring**, opens everything at once.
- The journal can be started over.
- There are no points, badges or scores: the reward is the story completing itself.

## Accessibility

- **Navigation that is always available.** One header (Home, About, Projects, Blog, Read plainly, sound, GitHub) and a one-line footer stay on screen whatever the 3D scene is doing.
- **The lamp without a mouse.** The lamp is also a real button (Tab reaches it, Enter picks it up), and the invisible writing is listed in the plain version, so nothing essential depends on it.
- **Addresses for every page.** Every book and page has its own address (`#/about/5`), so refreshing, sharing a link or using the back button works.
- **Keyboard:**
  - Tab moves through the books on the shelf, and Enter opens one.
  - Arrow keys, Page Up/Down and Home/End turn pages; Escape puts the book back.
  - Every hotspot in the About book is a real button.
- **A plain version.** **Read plainly** (`#/read`) shows every book, including the whole autobiography, as one ordinary scrollable document. It is also the entire site when the browser has no WebGL.
- **Reduced motion** is respected: the view does not move, books move almost instantly, no flourishes.
- **Small screens** get one page at a time, swipe to turn, and a touch-friendly control bar.
- **Music and sound** are off by default and switched on with one control in the header. The choice is remembered; when it is on, the music starts at the first click or key press, as browsers require.

## Technical architecture

Plain HTML, CSS and JavaScript (ES modules), with no build step. It is served as static files by GitHub Pages.

The **hybrid** approach:

- **Three.js (WebGL)** draws the room, shelves and books, with real geometry, lighting and shadows. Every material is generated in the browser at load time, so there are no texture images to download: walnut with growth rings, pores and colour streaks; cloth weave and goatskin grain; gilt lettering pressed into the covers; paper edges; grasscloth. Each comes with a normal map (relief that catches the light) and a roughness map, so foil shines while cloth and leather stay matte.
- **Built like furniture.** Boards are rounded-edge prisms whose texture coordinates run along their length, so the grain follows each piece. Books have rounded spines, boards that overhang the pages, a concave fore-edge, headbands and a stained top edge. Each shelf of the library is one mesh with one texture atlas, so hundreds of books cost a few draw calls.
- **Light.** A soft, shadow-casting key light from the upper left, a dim sky fill and a faint environment for reflections. The light from the strips under the shelves, and the soft shadows where panels meet shelves, are baked into the back panels.
- **CSS3DRenderer** places the book's pages, which are ordinary HTML elements, into the same 3D scene with the same camera. The text sits exactly on the 3D paper, yet stays selectable, accessible and searchable.
- **Rendering on demand.** Frames are drawn only while something moves. When the scene is still, nothing is rendered.
- **The lamp's own layer.** The HTML pages lie over the WebGL canvas, so anything in front of the book would be hidden behind them. The hand and lamp are therefore drawn on a second transparent canvas above the pages, through the same camera; the open book is drawn into that canvas's depth buffer only, so the lamp still goes behind the book where it should. The glove is modelled as a signed distance field (rounded capsules for each finger joint, blended into the palm) and turned into a mesh in the background, between frames, when About opens. The ink is an HTML layer on each page, masked to the beam's ellipse in page pixels.
- **The rest of the library.** The other books are generated from a table of bindings (cloth, quarter leather, sets, jackets, paperbacks, archive boxes), with plain or lettered spines, some leaning and some lying in stacks. Each has an id (`bay/row/position`), and `js/content/library-books.js` can give any of them a title, an author, a size, a colour or a binding, or add new ones.

```
index.html            page shell: menu, stage, reader controls, plain reader, footer
css/                  base (tokens, menu, footer), stage, book pages, About journal, plain reader
js/main.js            entry point: fonts, routing, 3D or plain fallback
js/core/math.js       easing, springs (critically damped), small helpers
js/app/               App (wires everything), render loop, hash router, pointer/touch input
js/scene/             renderer + CSS3D layer, room (bookcase, cupboards, objects),
                      shelf rows, lighting, camera rig, book model and series designs,
                      cover artwork, geometry helpers
js/scene/procedural/  noise, wood, paper and normal-map generation
js/book/              opening/closing choreography, interaction state machine,
                      pagination, reader (page placement and page turns)
js/about/             About journal: discovery state, the ten objects, progression logic,
                      invisible ink (ink.js); uv/: the lamp, the gloved hand and their layer
js/content/           the text of the four books (edit these to change the content);
                      blog/posts.js holds the articles, markdown.js renders them
js/ui/                menu state, keyboard buttons over the books, plain reader, music and sound
assets/               fonts (self-hosted, OFL), the music recording and the favicon
vendor/three/         Three.js r187 bundle (+ CSS3DRenderer, RoomEnvironment), MIT
tools/                local dev server; script that rebuilds the vendor bundle;
                      music/: the score and piano synthesiser for the background music
```

**Key design decisions:**

- **One choreography function.** A book's whole journey, from shelf to open, is a function of a single number `t` from 0 to 1. Opening plays `t` forwards and closing plays it backwards, so the two always match, and a book can reverse mid-movement without jumping.
- **An explicit state machine.** The states are `idle → opening → open → closing`. It ignores duplicate clicks, and when you choose another book it queues that book until the current one is back on the shelf.
- **Stable hover.** Hover is detected against fixed, invisible boxes at each book's shelf position, not against the moving book. A book that slides forward can therefore never slide out from under the cursor and flicker.
- **Typeset pagination.** Content is flowed into fixed-size pages and split between words, so pages fill like a typeset book. The table of contents is filled in once page numbers are known.

## Writing an article

Articles live in `js/content/blog/posts.js`. Add an entry with a `slug`, `title`, `date` (YYYY-MM-DD), optional `category`, a one-sentence `summary` and the `body` in Markdown (paragraphs, `##` headings, emphasis, links, images, quotations, lists, code blocks). The Blog book sorts articles by date, lists them on its contents page and flows each one across as many pages as it needs. Images go in `assets/images/blog/`.

## Running locally

Any static file server works. The one included disables caching, so module changes always show:

```bash
python3 tools/serve.py 8765
```

Then open http://localhost:8765.

## Deployment

The site is deployed by **GitHub Pages** from the `main` branch, root folder (`.nojekyll` is included so the files are served as they are). Every push to `main` updates https://rashad-isayev.github.io.

## Credits

- **[Three.js](https://threejs.org)** r187, MIT License. See `vendor/three/LICENSE`.
- **Fonts**, all under the SIL Open Font License 1.1 (licence texts in `assets/fonts/`), self-hosted from the Fontsource packages:
  - [Literata](https://github.com/googlefonts/literata) by TypeTogether;
  - [Caveat](https://github.com/googlefonts/caveat) by Impallari Type;
  - [IBM Plex Mono](https://github.com/IBM/plex) by IBM.
- **Original work for this project:** all textures, illustrations, the keepsake drawings and the sound effects, generated in code, so no third-party images or audio are used.
- **Music:** *Reading Room*, an original piece for solo piano composed for this site. The score and the synthesised piano that performs it are in `tools/music/compose.mjs`; `sh tools/music/build.sh` renders and encodes `assets/audio/reading-room.m4a`. The composition and recording are original to this repository and are distributed with it.

Built with the help of an AI coding assistant (Claude Code), as permitted by the course. The design decisions and their reasoning are recorded in the commit history.
