import * as THREE from 'three';
import { CSS3DRenderer, RoomEnvironment } from 'three';

/**
 * Creates the two renderers that share one scene and one camera:
 *  - WebGLRenderer draws the room, the shelf and the books;
 *  - CSS3DRenderer places the real HTML pages of an opened book in the same
 *    3D space, so text stays selectable, accessible and sharp.
 *
 * Units are centimetres: a book is ~24 units tall.
 */
export function createStage(container) {
  const isCoarse = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Shadows are re-rendered only when something moves (see markShadowsDirty).
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.className = 'stage__canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.prepend(renderer.domElement);

  const css = new CSS3DRenderer();
  css.domElement.className = 'stage__pages';
  container.appendChild(css.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d8cfc1');

  // A soft, neutral environment for subtle reflections on foil, brass and leather.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(36, 1, 2, 800);

  const resizeListeners = new Set();
  const size = { width: 1, height: 1, aspect: 1 };

  function resize() {
    size.width = container.clientWidth || window.innerWidth;
    size.height = container.clientHeight || window.innerHeight;
    size.aspect = size.width / size.height;
    renderer.setSize(size.width, size.height, false);
    css.setSize(size.width, size.height);
    camera.aspect = size.aspect;
    camera.updateProjectionMatrix();
    for (const fn of resizeListeners) fn(size);
  }

  return {
    renderer,
    css,
    scene,
    camera,
    size,
    isCoarse,
    resize,
    onResize(fn) {
      resizeListeners.add(fn);
    },
    markShadowsDirty() {
      renderer.shadowMap.needsUpdate = true;
    },
    render() {
      renderer.render(scene, camera);
      css.render(scene, camera);
    },
  };
}

export function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}
