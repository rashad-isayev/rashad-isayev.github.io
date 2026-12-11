import { supportsWebGL } from './scene/stage.js';
import { Router } from './app/router.js';
import home from './content/home.js';
import about from './content/about.js';
import projects from './content/projects.js';

/**
 * Entry point.
 * 1. Wait for the fonts used on book covers and pages (covers are drawn into
 *    textures, pages are measured for pagination, so both need real fonts).
 * 2. Build the 3D library, or fall back to the plain reader without WebGL.
 */
export const CONTENTS = { home, about, projects };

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
  await loadFonts();
  const router = new Router();
  const stage = document.getElementById('stage');

  if (!supportsWebGL()) {
    document.body.dataset.mode = 'plain';
    return;
  }

  const [{ App }, { ReaderManager }] = await Promise.all([
    import('./app/App.js'),
    import('./book/reader.js'),
  ]);

  const reader = new ReaderManager({
    contents: CONTENTS,
    router,
    ui: document.getElementById('reader-ui'),
    status: document.getElementById('sr-status'),
    context: {},
  });

  const app = new App({ container: stage, router, hooks: { reader } }).init();
  window.__library = app; // handy for debugging in the console
  document.body.dataset.mode = 'shelf';
  app.applyRoute(router.route, { initial: true });
}

boot();
