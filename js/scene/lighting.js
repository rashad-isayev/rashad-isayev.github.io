import * as THREE from 'three';
import { windowCookieTexture } from './textures.js';

/**
 * Late-afternoon light in a quiet study.
 *
 *  - Key: warm sunlight through a window at the upper left, projected through
 *    a "cookie" texture so it falls on the wall and shelf as window panes.
 *    It is the only shadow-casting light.
 *  - Sky: a soft hemisphere light, warm from above and darker from below.
 *  - Fill: a faint cool light from the right so shadows are never black.
 */
export function buildLighting(scene, { quality = 'high' } = {}) {
  const hemi = new THREE.HemisphereLight('#fff3e2', '#9a8268', 1.15);
  scene.add(hemi);

  const key = new THREE.SpotLight('#ffe2b8', 5.2, 0, 0.42, 0.55, 0);
  key.position.set(-150, 135, 170);
  key.target.position.set(4, 12, -14);
  key.map = windowCookieTexture();
  key.castShadow = true;
  key.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
  key.shadow.camera.near = 120;
  key.shadow.camera.far = 420;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.04;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight('#dbe4ff', 0.55);
  fill.position.set(120, 40, 160);
  scene.add(fill);

  // Dimmed while a book is being read, so the page is the brightest thing.
  return {
    key,
    hemi,
    fill,
    setReading(amount) {
      key.intensity = 5.2 * (1 - 0.35 * amount);
      hemi.intensity = 1.15 * (1 - 0.25 * amount);
    },
  };
}
