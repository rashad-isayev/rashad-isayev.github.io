import * as THREE from 'three';
import { createStage } from '../scene/stage.js';
import { buildRoom } from '../scene/room.js';
import { buildLighting } from '../scene/lighting.js';
import { CameraRig } from '../scene/camera-rig.js';
import { BookModel } from '../scene/book-model.js';
import { BOOK_DESIGNS } from '../scene/book-designs.js';
import { setMaxAnisotropy } from '../scene/textures.js';
import { Loop } from './loop.js';
import { prefersReducedMotion } from '../core/math.js';

/**
 * Wires the 3D library together: renderers, room, lighting, the first-person
 * camera and the three selectable books.
 */
export class App {
  constructor({ container }) {
    this.container = container;
    this.books = new Map();
  }

  init() {
    const stage = (this.stage = createStage(this.container));
    setMaxAnisotropy(stage.renderer.capabilities.getMaxAnisotropy());

    this.lighting = buildLighting(stage.scene, { quality: stage.isCoarse ? 'low' : 'high' });
    const { slots } = buildRoom(stage.scene, BOOK_DESIGNS);
    this.slots = slots;

    for (const [id, design] of Object.entries(BOOK_DESIGNS)) {
      const book = new BookModel(id, design);
      const slot = slots[id];
      book.slot = slot;
      book.root.position.set(slot.x, slot.y, slot.z - 0.3);
      book.root.rotation.y = Math.PI / 2;
      stage.scene.add(book.root);
      this.books.set(id, book);
    }

    this.rig = new CameraRig(stage.camera);
    this.rig.setReducedMotion(prefersReducedMotion());
    const focusX = (slots.home.x + slots.projects.x) / 2;
    stage.onResize((size) => {
      this.rig.frame(size.aspect, focusX);
      stage.markShadowsDirty();
      this.loop.invalidate();
    });

    this.loop = new Loop(() => stage.render());
    this.loop.add((dt) => this.rig.update(dt));

    this.#bindPointer();
    window.addEventListener('resize', () => stage.resize());
    stage.resize();
    stage.markShadowsDirty();
    this.loop.invalidate();
    return this;
  }

  #bindPointer() {
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -((e.clientY / window.innerHeight) * 2 - 1);
      this.rig.look(nx, ny);
      this.loop.invalidate();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
      this.rig.look(0, 0);
      this.loop.invalidate();
    });
    window.addEventListener('blur', () => {
      this.rig.look(0, 0);
      this.loop.invalidate();
    });
  }
}

export { THREE };
