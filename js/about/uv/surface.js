/**
 * Fine surface relief drawn in the shader, so small objects seen close up
 * (the lamp's knurled grip, the cotton of the glove, the sleeve's knit)
 * have texture without image files. The relief is computed from the
 * object-space position and turned into a bumped normal with screen-space
 * derivatives.
 */
const NOISE = /* glsl */ `
  float uvHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float uvNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(uvHash(i), uvHash(i + vec3(1,0,0)), f.x), mix(uvHash(i + vec3(0,1,0)), uvHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(uvHash(i + vec3(0,0,1)), uvHash(i + vec3(1,0,1)), f.x), mix(uvHash(i + vec3(0,1,1)), uvHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  vec3 uvBump(vec3 surfPos, vec3 n, float h) {
    vec3 sx = dFdx(surfPos); vec3 sy = dFdy(surfPos);
    vec3 r1 = cross(sy, n); vec3 r2 = cross(n, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * n - grad);
  }
`;

/**
 * @param {THREE.Material} material
 * @param {string} height GLSL expression for the relief, in terms of `p`
 *   (object-space position, cm); the result is in cm-ish units.
 */
export function addRelief(material, height, strength = 1) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObjPos;\n${NOISE}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         { vec3 p = vObjPos; float h = (${height}) * ${strength.toFixed(4)}; normal = uvBump(-vViewPosition, normal, h); }`
      );
  };
  material.customProgramCacheKey = () => height + strength;
  return material;
}

/** Cotton jersey: fine, slightly irregular fibres. */
export const COTTON = '0.010 * uvNoise(p * 26.0) + 0.006 * uvNoise(p * 61.0)';

/** Machine knit: rows of stitches with some fuzz. */
export const KNIT = '0.016 * abs(sin(p.y * 9.0 + 2.2 * uvNoise(p * 3.0))) * (0.6 + 0.4 * uvNoise(p * 14.0)) + 0.006 * uvNoise(p * 48.0)';

/**
 * Diamond knurling on a cylinder along y, between y0 and y1 (cm),
 * 48 ridges round the circumference.
 */
export const knurl = (y0, y1) =>
  `(step(${y0.toFixed(2)}, p.y) * step(p.y, ${y1.toFixed(2)})) * 0.012 * (abs(fract(atan(p.z, p.x) * 7.6394 + p.y * 6.5) - 0.5) + abs(fract(atan(p.z, p.x) * 7.6394 - p.y * 6.5) - 0.5))`;
