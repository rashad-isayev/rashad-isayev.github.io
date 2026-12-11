# A Small Library — Rashad Isayev

**Live site:** https://rashad-isayev.github.io

My personal portfolio for **SITE 1101: Principles of Information Systems** at ADA University (Project 04). Instead of a conventional portfolio page, the site is a bookshelf seen in first person. Each section of the portfolio is a physical book: you take it off the shelf, it turns towards you, the cover opens and you read it.

> **Status:** the site, its interactions and its deployment are complete. Some personal text and photographs are still clearly marked placeholders (shown in brackets or as striped "Photo needed" boxes) until I add my own content.

## The concept

- **The bookshelf is the interface.** The first thing you see is the shelf, not a landing page. Three books stand among other books: **Home**, **About** and **Projects**.
- **First-person view.** Moving the mouse turns your head slightly, like looking along a real shelf. Near and far objects move differently (true parallax), so the books show their depth. On touch screens you look around by dragging.
- **Books behave like objects.** Hovering slides a book a little forward. Clicking pulls it out of the shelf, brings it towards you, turns it to face you, and opens the cover. Closing (**Put back**, **Escape** or clicking the room) reverses the same movement.
- **Real pages.** The text inside is real HTML, laid out on two facing pages with folios, running heads and a table of contents. Pages turn as leaves around the spine.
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

**Settings and the non-game path:**

- Progress is saved in the browser (`localStorage`).
- A ribbon bookmark on the first page, **Read without exploring**, opens everything at once.
- The journal can be started over.
- There are no points, badges or scores: the reward is the story completing itself.

## Accessibility

- **Navigation that is always available.** A menu (Home, About, Projects, Read plainly), a footer and a GitHub link stay on screen whatever the 3D scene is doing.
- **Addresses for every page.** Every book and page has its own address (`#/about/5`), so refreshing, sharing a link or using the back button works.
- **Keyboard:**
  - Tab moves through the books on the shelf, and Enter opens one.
  - Arrow keys, Page Up/Down and Home/End turn pages; Escape puts the book back.
  - Every hotspot in the About book is a real button.
- **A plain version.** **Read plainly** (`#/read`) shows every book, including the whole autobiography, as one ordinary scrollable document. It is also the entire site when the browser has no WebGL.
- **Reduced motion** is respected: no head movement, near-instant book movement, no flourishes.
- **Small screens** get one page at a time, swipe to turn, and a touch-friendly control bar.
- **Sound effects** are off by default and can be switched on in the menu.

## Technical architecture

Plain HTML, CSS and JavaScript (ES modules), with no build step. It is served as static files by GitHub Pages.

The **hybrid** approach:

- **Three.js (WebGL)** draws the room, shelf and books, with real geometry, lighting and shadows. All surfaces (oak, plaster, linen, leather, book cloth, paper edges) are painted procedurally on canvases at load time, so there are no texture images to download.
- **CSS3DRenderer** places the book's pages, which are ordinary HTML elements, into the same 3D scene with the same camera. The text sits exactly on the 3D paper, yet stays selectable, accessible and searchable.
- **Rendering on demand.** Frames are drawn only while something moves. When the scene is still, nothing is rendered.

```
index.html            page shell: menu, stage, reader controls, plain reader, footer
css/                  base (tokens, menu, footer), stage, book pages, About journal, plain reader
js/main.js            entry point: fonts, routing, 3D or plain fallback
js/core/math.js       easing, springs (critically damped), small helpers
js/app/               App (wires everything), render loop, hash router, pointer/touch input
js/scene/             renderer + CSS3D layer, room and shelf, lighting, camera rig,
                      book geometry, book designs, procedural textures
js/book/              opening/closing choreography, interaction state machine,
                      pagination, reader (page placement and page turns)
js/about/             About journal: discovery state, the ten objects, progression logic
js/content/           the text of the three books (edit these to change the content)
js/ui/                menu state, keyboard buttons over the books, plain reader, sound
assets/               fonts (self-hosted, OFL) and the favicon
vendor/three/         Three.js r187 bundle (+ CSS3DRenderer, RoomEnvironment), MIT
tools/                local dev server; script that rebuilds the vendor bundle
```

**Key design decisions:**

- **One choreography function.** A book's whole journey, from shelf to open, is a function of a single number `t` from 0 to 1. Opening plays `t` forwards and closing plays it backwards, so the two always match, and a book can reverse mid-movement without jumping.
- **An explicit state machine.** The states are `idle → opening → open → closing`. It ignores duplicate clicks, and when you choose another book it queues that book until the current one is back on the shelf.
- **Stable hover.** Hover is detected against fixed, invisible boxes at each book's shelf position, not against the moving book. A book that slides forward can therefore never slide out from under the cursor and flicker.
- **Typeset pagination.** Content is flowed into fixed-size pages and split between words, so pages fill like a typeset book. The table of contents is filled in once page numbers are known.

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
- **Original work for this project:** all textures, illustrations, the keepsake drawings and the sound effects. They are generated in code, so no third-party images or audio are used.

Built with the help of an AI coding assistant (Claude Code), as permitted by the course. The design decisions and their reasoning are recorded in the commit history.
