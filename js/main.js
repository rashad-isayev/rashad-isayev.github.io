import { supportsWebGL } from './scene/stage.js';
import { Router } from './app/router.js';
import { PlainReader } from './ui/plain-reader.js';
import { Navigation } from './ui/navigation.js';
import { Sound } from './ui/sound.js';
import home from './content/home.js';
import about from './content/about.js';
import { aboutWriter } from './about/volume.js';
import projects from './content/projects.js';
import blog from './content/blog.js';
import memories from './content/memories.js';
import { loadData, onDataChange } from './content/store.js';
import { refreshProjectsIfStale } from './content/projects-live.js';

/**
 * Entry point.
 * 1. Wait for the fonts used on book covers and pages (covers are drawn into
 *    textures, pages are measured for pagination, so both need real fonts).
 * 2. Build the 3D library — or, without WebGL, show the plain reader, which
 *    contains every book in full.
 */
const CONTENTS = { home, about, projects, blog, memories };

async function loadFonts() {
  const faces = [
    '400 18px Literata',
    'italic 400 18px Literata',
    '600 40px Literata',
    '700 40px Caveat',
    '500 40px "IBM Plex Mono"',
    '400 40px "IBM Plex Mono"',
  ];
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  await Promise.race([Promise.all(faces.map((f) => document.fonts.load(f))), timeout]);
}

async function boot() {
  // Fonts and the generated data (projects, articles, signatures) together.
  await Promise.all([loadFonts(), loadData()]);
  const router = new Router();
  const status = document.getElementById('sr-status');
  const sound = new Sound(document.getElementById('sound-toggle'));
  const context = {
    // Per-book page behaviour, set by the books that need it (About's
    // writing and invisible ink, Memories' signatures): pageHooks[bookId].
    pageHooks: {},
    sound: (name) => sound.play(name),
    // Lets pages (the About journal) tell screen-reader users what changed.
    announce: (message) => {
      status.textContent = '';
      requestAnimationFrame(() => (status.textContent = message));
    },
  };
  const plain = new PlainReader({ root: document.getElementById('plain-reader'), contents: CONTENTS, context });
  const nav = new Navigation({ router });

  if (!supportsWebGL()) {
    // No 3D available: the plain reader is the whole site, and the menu links
    // scroll to each book instead of opening it.
    document.body.dataset.mode = 'fallback';
    document.getElementById('stage').hidden = true;
    document.getElementById('sound-toggle').hidden = true;
    const showPlain = (route) => plain.show(route.id);
    router.addEventListener('change', (e) => showPlain(e.detail.route));
    showPlain(router.route);
    return;
  }

  const [{ App }, { ReaderManager }] = await Promise.all([import('./app/App.js'), import('./book/reader.js')]);

  const reader = new ReaderManager({
    contents: CONTENTS,
    router,
    ui: document.getElementById('reader-ui'),
    status,
    context,
  });

  // A fresher project list from GitHub, if the built one is old: applied the
  // next time Projects is opened (never under an open book).
  // Likewise for a data set that failed at first and loaded on a retry.
  onDataChange((name) => {
    reader.invalidate(name);
    plain.invalidate();
  });
  refreshProjectsIfStale();

  const app = new App({
    container: document.getElementById('stage'),
    router,
    hooks: { reader, onStateChange: (s) => nav.onBookState(s) },
  }).init();
  window.__library = app; // handy for debugging in the console
  app.controller.addEventListener('moment', (e) => {
    if (e.detail.direction > 0 || e.detail.name === 'slide') sound.play(e.detail.name);
  });

  // The About journal's ultraviolet lamp: loaded the first time About is
  // taken down, shown only while About lies open (js/about/uv/lamp.js).
  let lamp = null;
  const loadLamp = async () => {
    if (!lamp) {
      const { UvLamp } = await import('./about/uv/lamp.js');
      lamp ??= new UvLamp(app, context);
      app.lamp = lamp; // (for inspection in the console)
    }
    return lamp;
  };
  app.controller.addEventListener('state', async (e) => {
    const { state, id } = e.detail;
    if (id !== 'about') return;
    if (state === 'opening') loadLamp();
    if (state === 'open') {
      const l = await loadLamp();
      if (app.controller.state === 'open' && app.controller.active?.id === 'about') l.attach(app.books.get('about'));
    }
    if (state === 'closing' || state === 'idle') lamp?.detach();
    // The About pages write themselves in, but only once the book lies open.
    aboutWriter.setReady(state === 'open');
  });

  const applyView = (route) => {
    if (route.view === 'plain') plain.show(route.id);
    else plain.hide();
  };
  router.addEventListener('change', (e) => applyView(e.detail.route));
  applyView(router.route);

  document.body.dataset.mode = 'shelf';
  app.applyRoute(router.route, { initial: true });
  nav.showHintSoon();
}

boot();
