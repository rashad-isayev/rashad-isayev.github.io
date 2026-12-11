import * as THREE from 'three';
import { composeFace, paperEdgeTexture, paperTexture } from './textures.js';
import { endpaperDesign } from './book-designs.js';

/**
 * A physical book built from boxes, with a working front cover.
 *
 * Local "reading frame" (used for every part):
 *   x: from the spine (0) to the fore-edge (W)
 *   y: height, centred on the root (−H/2 … H/2)
 *   z: thickness; the front cover faces +z
 *
 * The hinge runs along the y axis through the middle of the page block
 * (x = 0, z = 0). Opening rotates the front cover *and the front half of the
 * pages* half a turn around that hinge, so the book opens to its middle and
 * both pages end up lying in the same plane (z = 0), like a real spread.
 *
 * Box face order in three.js: [+x, −x, +y, −y, +z, −z].
 */
export class BookModel {
  constructor(id, design) {
    this.id = id;
    this.design = design;
    const { W, H, T, board } = design.dims;
    this.dims = { W, H, T, board };

    this.root = new THREE.Group();
    this.root.name = `book:${id}`;
    this.body = new THREE.Group();
    this.body.position.y = -H / 2;
    this.root.add(this.body);

    this.pivot = new THREE.Group(); // front cover + front half of the pages
    this.body.add(this.pivot);

    this.pageInset = 0.32; // pages are slightly smaller than the boards
    this.spineGap = 0.06;
    this.materials = [];

    this.#build();
  }

  #mat(params) {
    const m = new THREE.MeshStandardMaterial(params);
    this.materials.push(m);
    return m;
  }

  #faceMaterial(face) {
    return this.#mat({
      map: face.map,
      roughnessMap: face.surface,
      metalnessMap: face.surface,
      roughness: 1,
      metalness: 1,
    });
  }

  #build() {
    const d = this.design;
    const { W, H, T, board: c } = this.dims;
    const seed = [...this.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);

    // --- Faces ---------------------------------------------------------
    const plain = composeFace({ w: 6, h: 6, material: d.material, color: d.color, roughness: d.roughness, seed, ppc: 30 });
    plain.map.wrapS = plain.map.wrapT = THREE.RepeatWrapping;
    const edgeMat = this.#mat({ map: plain.map, roughness: d.roughness, metalness: 0 });

    const front = composeFace({ w: W, h: H, material: d.material, color: d.color, roughness: d.roughness, seed: seed + 1, design: d.front });
    const back = composeFace({ w: W, h: H, material: d.material, color: d.color, roughness: d.roughness, seed: seed + 2, design: d.back });
    const spine = composeFace({ w: T, h: H, material: d.material, color: d.color, roughness: d.roughness, seed: seed + 3, ppc: 60, design: d.spine });
    const endpaper = composeFace({
      w: W, h: H, material: 'paper', color: d.endpaper.color, roughness: 0.95, seed: seed + 4, ppc: 24,
      design: endpaperDesign(d.endpaper.pattern),
    });

    const frontMat = this.#faceMaterial(front);
    const backMat = this.#faceMaterial(back);
    const endMat = this.#mat({ map: endpaper.map, roughness: 0.95, metalness: 0 });

    // The spine is split in two halves along its thickness so the front half
    // can travel with the cover. Each half shows its half of the artwork.
    const spineHalf = (offset) => {
      const map = spine.map.clone();
      const surf = spine.surface.clone();
      for (const t of [map, surf]) {
        t.repeat.set(0.5, 1);
        t.offset.set(offset, 0);
        t.needsUpdate = true;
      }
      return this.#mat({ map, roughnessMap: surf, metalnessMap: surf, roughness: 1, metalness: 1 });
    };

    const paperMat = this.#mat({
      map: paperTexture({ color: d.paper, seed, grid: this.id === 'projects', ruled: this.id === 'about' }),
      roughness: 0.96,
      metalness: 0,
    });
    const edgeV = this.#mat({ map: paperEdgeTexture({ seed, vertical: true, color: d.edge }), roughness: 0.95, metalness: 0 });
    const edgeH = this.#mat({ map: paperEdgeTexture({ seed: seed + 1, vertical: false, color: d.edge }), roughness: 0.95, metalness: 0 });

    const box = (w, h, depth, materials) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // --- Back board, back half of spine, back half of pages (static) ----
    const backBoard = box(W, H, c, [edgeMat, edgeMat, edgeMat, edgeMat, endMat, backMat]);
    backBoard.position.set(W / 2, H / 2, -T / 2 + c / 2);
    this.body.add(backBoard);

    // The spine halves stop just short of the hinge plane so, once the book is
    // open, nothing but paper shows along the gutter.
    const spineDepth = 0.3;
    const spineT = T / 2 - 0.05;
    const spineBack = box(spineDepth, H, spineT, [edgeMat, spineHalf(0), edgeMat, edgeMat, edgeMat, edgeMat]);
    spineBack.position.set(-spineDepth / 2, H / 2, -T / 2 + spineT / 2);
    this.body.add(spineBack);

    const pi = this.pageInset;
    const s0 = this.spineGap;
    const pageW = W - s0 - pi;
    const pageH = H - 2 * pi;
    const halfT = T / 2 - c;
    this.page = { width: pageW, height: pageH, x0: s0 };

    const pagesBack = box(pageW, pageH, halfT, [edgeV, edgeMat, edgeH, edgeH, paperMat, paperMat]);
    pagesBack.position.set(s0 + pageW / 2, H / 2, -halfT / 2);
    this.body.add(pagesBack);

    // --- Front board, front half of spine, front half of pages (pivot) ---
    const frontBoard = box(W, H, c, [edgeMat, edgeMat, edgeMat, edgeMat, frontMat, endMat]);
    frontBoard.position.set(W / 2, H / 2, T / 2 - c / 2);
    this.pivot.add(frontBoard);

    const spineFront = box(spineDepth, H, spineT, [edgeMat, spineHalf(0.5), edgeMat, edgeMat, edgeMat, edgeMat]);
    spineFront.position.set(-spineDepth / 2, H / 2, T / 2 - spineT / 2);
    this.pivot.add(spineFront);

    const pagesFront = box(pageW, pageH, halfT, [edgeV, edgeMat, edgeH, edgeH, paperMat, paperMat]);
    pagesFront.position.set(s0 + pageW / 2, H / 2, halfT / 2);
    this.pivot.add(pagesFront);

    // --- Optional details ------------------------------------------------
    if (d.band) this.#buildBand(d.band);
    if (d.ribbons) this.#buildRibbons(d.ribbons);
    if (d.tabs) this.#buildTabs(d.tabs, halfT);
  }

  /** Elastic closure band (About journal): slides off before the cover opens. */
  #buildBand(color) {
    const { W, H, T } = this.dims;
    const mat = this.#mat({ color, roughness: 0.75, metalness: 0, transparent: true });
    this.band = new THREE.Group();
    const strap = (w, h, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, H / 2, z);
      m.castShadow = true;
      this.band.add(m);
    };
    const bx = W - 1.7;
    strap(0.8, H + 0.12, 0.09, bx, T / 2 + 0.045);
    strap(0.8, H + 0.12, 0.09, bx, -T / 2 - 0.045);
    this.band.userData.material = mat;
    this.body.add(this.band);
  }

  /** Two ribbon bookmarks hanging from the head of the spine (seen when open). */
  #buildRibbons(colors) {
    this.ribbons = new THREE.Group();
    colors.forEach((color, i) => {
      const mat = this.#mat({ color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 6), mat);
      m.position.set(0.9 + i * 1.0, -2.4 + i * 0.6, 0.03);
      m.rotation.z = 0.05 - i * 0.09;
      this.ribbons.add(m);
    });
    this.ribbons.visible = false;
    this.body.add(this.ribbons);
  }

  /** Index tabs rising from the top of the pages (Projects notebook). */
  #buildTabs(colors, halfT) {
    const { H } = this.dims;
    this.tabs = new THREE.Group();
    colors.forEach((color, i) => {
      const mat = this.#mat({ color, roughness: 0.6, metalness: 0 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.5, 0.05), mat);
      m.position.set(2.2 + i * 2.6, H - this.pageInset + 0.55, -halfT * (0.25 + i * 0.25));
      m.castShadow = true;
      this.tabs.add(m);
    });
    this.body.add(this.tabs);
  }

  /** Front cover angle: 0 = closed, π = fully open. */
  setCoverAngle(angle) {
    this.pivot.rotation.y = -angle;
  }

  /** 0 = band in place, 1 = slipped off the book. */
  setBandProgress(p) {
    if (!this.band) return;
    this.band.position.x = p * 3.2;
    this.band.userData.material.opacity = 1 - p;
    this.band.visible = p < 0.999;
  }

  setRibbonsVisible(v) {
    if (this.ribbons) this.ribbons.visible = v;
  }
}
