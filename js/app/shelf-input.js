import * as THREE from 'three';

/**
 * Pointer and touch input for the shelf.
 *
 * Hover picking is done against invisible "slot" boxes that stay where each
 * book rests. The visible book slides forward when hovered, but its slot does
 * not move, so the cursor can never lose the book it is pointing at and the
 * hover cannot flicker on and off. Picking re-runs every frame the camera
 * moves, so it always matches what is on screen.
 *
 * Looking around: with a mouse, the cursor's position anywhere in the
 * window sets where the visitor looks (centre = straight ahead), so the view
 * follows the eyes rather than needing a drag. Leaving the window lets the
 * gaze drift back to neutral. On touch screens, dragging a finger looks
 * around and a tap selects a book.
 */
export class ShelfInput {
  constructor({ stage, rig, controller, books, loop, onSelect, onBackground }) {
    this.stage = stage;
    this.rig = rig;
    this.controller = controller;
    this.loop = loop;
    this.onSelect = onSelect;
    this.onBackground = onBackground;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.pointer = { x: 0, y: 0, inside: false };
    this.proxies = [];

    const mat = new THREE.MeshBasicMaterial({ visible: false });
    for (const [id, book] of books) {
      const s = book.slot;
      const depth = 6;
      const box = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.5, s.height + 0.6, depth), mat);
      box.position.set(s.x, s.y, s.z - depth / 2 + 1.2);
      box.userData.bookId = id;
      box.updateMatrixWorld();
      stage.scene.add(box);
      this.proxies.push(box);
    }

    this.#bind(stage.renderer.domElement.parentElement);
  }

  pick(clientX, clientY) {
    const rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.stage.camera);
    const hit = this.raycaster.intersectObjects(this.proxies, false)[0];
    return hit ? hit.object.userData.bookId : null;
  }

  /** Called every frame: keeps hover in sync with a moving camera. */
  update() {
    const c = this.controller;
    let id = null;
    if (this.pointer.inside && c.state === 'idle') id = this.pick(this.pointer.x, this.pointer.y);
    c.setHovered(id);
    document.body.dataset.pointer = id ? 'book' : '';
    return false;
  }

  #bind(el) {
    let touch = null;

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        if (!touch) return;
        const dx = e.clientX - touch.x;
        const dy = e.clientY - touch.y;
        if (!touch.dragging && Math.hypot(dx, dy) > 10) touch.dragging = true;
        if (touch.dragging) {
          // Drag left to look left, like turning your head.
          this.rig.look(-dx / (window.innerWidth * 0.45), dy / (window.innerHeight * 0.45));
          this.loop.invalidate();
        }
        return;
      }
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.inside = true;
      this.loop.invalidate();
    });

    el.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
      this.loop.invalidate();
    });

    // Gaze: follows the mouse over the whole window, including the menu bar.
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const rect = this.stage.renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      this.rig.look(nx, ny);
      this.loop.invalidate();
    });
    const relax = () => {
      this.rig.look(0, 0);
      this.pointer.inside = false;
      this.loop.invalidate();
    };
    document.documentElement.addEventListener('mouseleave', relax);
    window.addEventListener('blur', relax);

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') touch = { x: e.clientX, y: e.clientY, dragging: false };
    });

    el.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && touch) {
        const wasDrag = touch.dragging;
        touch = null;
        if (wasDrag) {
          this.rig.look(0, 0); // ease back to looking straight ahead
          this.loop.invalidate();
          return;
        }
      }
      if (e.button !== 0) return;
      if (e.target.closest?.('.spread, .reader-ui')) return; // clicks on the pages are the reader's
      if (this.controller.state === 'idle') {
        const id = this.pick(e.clientX, e.clientY);
        if (id) this.onSelect(id);
      } else if (this.controller.state === 'open') {
        this.onBackground?.();
      }
    });

    el.addEventListener('pointercancel', () => {
      touch = null;
      this.rig.look(0, 0);
      this.loop.invalidate();
    });
  }
}
