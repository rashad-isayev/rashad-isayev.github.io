import { supportsWebGL } from './scene/stage.js';

/**
 * Entry point.
 * 1. Wait for the fonts used on book covers (they are drawn into textures).
 * 2. Build the 3D library, or fall back to the plain reader without WebGL.
 */
async function loadFonts() {
  const faces = [
    '600 40px Literata',
    'italic 400 40px Literata',
    '700 40px Caveat',
    '500 40px "IBM Plex Mono"',
    '400 40px "IBM Plex Mono"',
  ];
  const timeout = new Promise((resolve) => setTimeout(resolve, 2500));
  await Promise.race([Promise.all(faces.map((f) => document.fonts.load(f))), timeout]);
}

async function boot() {
  await loadFonts();
  const stage = document.getElementById('stage');
  if (!supportsWebGL()) {
    document.body.dataset.mode = 'plain';
    return;
  }
  const { App } = await import('./app/App.js');
  const app = new App({ container: stage }).init();
  window.__library = app; // handy for debugging in the console
  document.body.dataset.mode = 'shelf';
  app.applyRoute(app.router.route, { initial: true });
}

boot();
