import * as THREE from 'three';
import { createStage } from '../scene/stage.js';
import { buildRoom } from '../scene/room.js';
import { buildLighting } from '../scene/lighting.js';
import { CameraRig } from '../scene/camera-rig.js';
import { BookModel } from '../scene/book-model.js';
import { BOOK_DESIGNS } from '../scene/book-designs.js';
import { setMaxAnisotropy } from '../scene/textures.js';
import { setAnisotropy } from '../scene/procedural/maps.js';
import { publishPaperToCss } from '../scene/procedural/paper.js';
import { BookController } from '../book/controller.js';
import { ShelfInput } from './shelf-input.js';
import { ShelfButtons } from '../ui/shelf-buttons.js';
import { Router } from './router.js';
import { Loop } from './loop.js';
import { prefersReducedMotion } from '../core/math.js';

/**
 * Wires the 3D library together: renderers, room, lighting, the first-person
 * camera, the books, their state machine, input and the address bar.
 */
export class App {
  constructor({ container, router = new Router(), hooks = {} }) {
    this.container = container;
    this.router = router;
    this.hooks = hooks; // { reader, onStateChange }
    this.books = new Map();
  }

  init() {
    const stage = (this.stage = createStage(this.container));
    setMaxAnisotropy(stage.renderer.capabilities.getMaxAnisotropy());
    setAnisotropy(stage.renderer.capabilities.getMaxAnisotropy());
    publishPaperToCss(); // the HTML pages print on the same sheet as the 3D book

    this.lighting = buildLighting(stage.scene, { quality: stage.isCoarse ? 'low' : 'high' });
    const { slots, catalogue } = buildRoom(stage.scene, BOOK_DESIGNS);
    this.slots = slots;
    this.catalogue = catalogue; // every decorative book, by id (see js/content/library-books.js)

    for (const [id, design] of Object.entries(BOOK_DESIGNS)) {
      const book = new BookModel(id, design);
      const slot = slots[id];
      book.slot = slot;
      book.root.position.set(slot.x, slot.y, slot.z - 0.3);
      book.root.rotation.y = Math.PI / 2;
      book.rest = { position: book.root.position.clone(), quaternion: book.root.quaternion.clone() };
      stage.scene.add(book.root);
      this.books.set(id, book);
    }

    this.#buildDimmer();

    this.rig = new CameraRig(stage.camera);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.rig.setReducedMotion(reduced.matches);
    reduced.addEventListener('change', () => this.rig.setReducedMotion(reduced.matches));

    this.loop = new Loop(() => stage.render());

    this.controller = new BookController({
      books: this.books,
      rig: this.rig,
      stage,
      onFrame: (book, { reveal, dim }) => {
        this.dimmer.material.opacity = dim * 0.5;
        this.dimmer.visible = dim > 0.001;
        this.hooks.reader?.setReveal(book, reveal);
      },
    });
    this.controller.addEventListener('state', (e) => this.#onState(e.detail));
    this.controller.addEventListener('hover', () => this.loop.invalidate());
    this.controller.addEventListener('focus', () => this.loop.invalidate());

    this.input = new ShelfInput({
      stage,
      rig: this.rig,
      controller: this.controller,
      books: this.books,
      loop: this.loop,
      onSelect: (id) => this.router.go(`/${id}`),
      onBackground: () => this.router.go('/'),
    });

    this.buttons = new ShelfButtons({
      container: document.getElementById('shelf-buttons'),
      books: this.books,
      controller: this.controller,
      camera: stage.camera,
      onSelect: (id) => this.router.go(`/${id}`),
    });

    this.loop.add((dt) => {
      const moving = this.rig.update(dt);
      this.input.update();
      if (moving) this.buttons.update(stage.size);
      return moving;
    });
    this.loop.add((dt) => this.controller.update(dt));
    this.loop.add((dt) => this.hooks.reader?.update?.(dt) ?? false);

    const focusX = (slots.home.x + slots.memories.x) / 2;
    stage.onResize((size) => {
      this.rig.frame(size.aspect, focusX);
      this.controller.relayout();
      this.hooks.reader?.relayout?.();
      this.buttons.update(size);
      stage.markShadowsDirty();
      this.loop.invalidate();
    });
    window.addEventListener('resize', () => stage.resize());

    this.router.addEventListener('change', (e) => this.applyRoute(e.detail.route));
    window.addEventListener('keydown', (e) => {
      this.lastInput = 'keyboard';
      this.#onKey(e);
    });
    window.addEventListener('pointerdown', () => (this.lastInput = 'pointer'), { capture: true });

    stage.resize();
    stage.markShadowsDirty();
    this.loop.invalidate();
    return this;
  }

  /** Bring the scene in line with the address bar. */
  applyRoute(route, { initial = false } = {}) {
    if (route.view === 'book') {
      this.pendingPage = route.page;
      // Same book already open: an edited page number just turns to that page.
      const c = this.controller;
      if (c.state === 'open' && c.active?.id === route.id) {
        if (route.page) this.hooks.reader?.goTo(route.page);
        return;
      }
      this.controller.open(route.id, { instant: initial && prefersReducedMotion() });
    } else {
      this.controller.close();
    }
    this.loop.invalidate();
  }

  /** A dark veil between the shelf and the open book, so the page stands out. */
  #buildDimmer() {
    const mat = new THREE.MeshBasicMaterial({ color: '#17120e', transparent: true, opacity: 0, depthWrite: false });
    this.dimmer = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat);
    this.dimmer.position.set(0, 0, 9);
    this.dimmer.visible = false;
    this.dimmer.renderOrder = 1;
    this.stage.scene.add(this.dimmer);
  }

  #onState({ state, prev, id }) {
    const mode = state === 'idle' ? 'shelf' : 'reading';
    document.body.dataset.mode = mode;
    document.body.dataset.state = state;
    this.hooks.onStateChange?.({ state, prev, id, single: this.controller.single });

    if (state === 'opening' && prev === 'idle') this.hooks.reader?.prepare(this.books.get(id), this.controller, this.pendingPage);
    if (state === 'open') this.hooks.reader?.opened(this.pendingPage);
    if (state === 'closing') this.hooks.reader?.closing();
    if (state === 'idle') {
      this.hooks.reader?.closed();
      // Closed by something other than the address bar: keep the URL honest.
      if (this.router.route.view === 'book' && !this.controller.queued) this.router.go('/');
      // Return keyboard focus to the book that was put back.
      if (this.lastInput === 'keyboard') this.buttons.focus(id);
    }
    this.loop.invalidate();
  }

  #onKey(e) {
    // Escape in a text field (the Blog's search, a name in Memories) only
    // leaves the field; it does not put the book away.
    if (e.key === 'Escape' && e.target.closest?.('input, textarea, select')) {
      e.target.blur();
      return;
    }
    if (e.key === 'Escape' && this.controller.state !== 'idle') {
      e.preventDefault();
      this.router.go('/');
    }
  }
}
