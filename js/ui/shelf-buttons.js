import * as THREE from 'three';

/**
 * One real <button> per book, laid exactly over the book on screen.
 *
 * They are invisible to the mouse (the 3D picking handles that) but they give
 * keyboard and screen-reader users the same books: Tab moves between them,
 * focus slides the book forward like hovering does, Enter takes it down, and
 * the focus ring is drawn around the book's actual position.
 */
const LABELS = {
  home: { name: 'Home', hint: 'volume I, an introduction' },
  about: { name: 'About', hint: 'volume II, an autobiography' },
  projects: { name: 'Projects', hint: 'volume III, course and independent projects' },
  blog: { name: 'Blog', hint: 'volume IV, articles' },
  memories: { name: 'Memories', hint: 'volume V, a guestbook for visitors' },
};

export class ShelfButtons {
  constructor({ container, books, controller, camera, onSelect }) {
    this.books = books;
    this.camera = camera;
    this.buttons = new Map();
    this._v = new THREE.Vector3();

    for (const [id, book] of books) {
      const label = LABELS[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shelf-button';
      btn.setAttribute('aria-label', `Open the ${label.name} book — ${label.hint}`);
      btn.innerHTML = `<span class="shelf-button__label" aria-hidden="true">${label.name}</span>`;
      btn.addEventListener('focus', () => controller.setHovered(id));
      btn.addEventListener('blur', () => controller.setHovered(null));
      btn.addEventListener('click', () => onSelect(id));
      container.appendChild(btn);
      this.buttons.set(id, { btn, book });
    }
  }

  /** Project each book's resting box to screen space and cover it. */
  update(size) {
    for (const { btn, book } of this.buttons.values()) {
      const s = book.slot;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const dx of [-0.5, 0.5]) {
        for (const dy of [-0.5, 0.5]) {
          this._v.set(s.x + dx * s.width, s.y + dy * s.height, s.z).project(this.camera);
          const x = (this._v.x * 0.5 + 0.5) * size.width;
          const y = (-this._v.y * 0.5 + 0.5) * size.height;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
      }
      btn.style.transform = `translate(${minX.toFixed(1)}px, ${minY.toFixed(1)}px)`;
      btn.style.width = `${(maxX - minX).toFixed(1)}px`;
      btn.style.height = `${(maxY - minY).toFixed(1)}px`;
    }
  }

  focus(id) {
    this.buttons.get(id)?.btn.focus({ preventScroll: true });
  }
}
