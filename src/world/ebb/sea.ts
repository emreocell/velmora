/** Çekilen koyun suyu: gelgit 1'den azken ana denizin yerini alan ızgara. Yüzü su düzeyini izler, ucunda köpük kumun üstünde yürür. */
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import type { Quality } from '../../contracts';
import { NUDGE_GLSL, WATER_GLSL, waterMaterial, type WaterUniforms } from '../water/paint';
import { EBB_GLSL, EDGE, HEART } from './tide';

const CELL = 8;

const VERTEX = `varying vec3 vWorld; ${EBB_GLSL} ${NUDGE_GLSL}
void main() { vWorld = vec3(position.x, seaLevel(position.xz), position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); nudge(); }`;

const FRAGMENT = /* glsl */ `
varying vec3 vWorld; ${WATER_GLSL} ${EBB_GLSL}
void main() {
  vec3 p = vWorld; if (distance(p.xz, uEbb.xy) > EBB_EDGE) discard;
  float deep = p.y - surfaceAt(p.xz).a; if (deep < -.4) discard;
  float dist = distance(cameraPosition, p), wobble = texture(uNoise, p.xz / 57.).g, lace = texture(uNoise, p.xz / 11. + uTime * .006).r, small = texture(uNoise, p.zx / 4.3 - uTime * .011).g;
  // Uç, dil dil ilerler ve her solukta biraz geri çekilir.
  float swash = sin(uTime * .85 + wobble * 11. + p.z * .05), front = deep + (wobble - .5) * .3 + (lace - .5) * .14 + (.045 + .05 * uEbb.w) * swash; if (front < 0.) discard;
  float scale = brushScale(dist) + .3; vec2 dx = dFdx(p.xz), dy = dFdy(p.xz), drift = uWind.xy * uTime + vec2(-uTime * 1.6 * uEbb.w, 0.);
  vec4 stroke = (brushAt(p.xz + drift * .55, dx, dy, scale) + brushAt(p.zx * 1.23 - drift.yx * .4, dx.yx * 1.23, dy.yx * 1.23, scale)) * .5; float far = smoothstep(180., 1500., dist); stroke = mix(stroke, vec4(.5), far * .85); stroke.r = clamp(.5 + (stroke.r - .5) * 1.7, 0., 1.);
  vec2 swell = (texture(uNoise, p.xz / 71. + drift * .006).rg + texture(uNoise, p.zx / 23. - drift * .013).ba - 1.) * (1. - far), ripple = (swell * .2 + (stroke.gb - .5) * .22) * (.6 + uWind.z * .5) * smoothstep(0., .5, front);
  // Köpük: uçta kalın dudak, arkasında sönen iki dantel, dönüşte kabaran sırt.
  float width = 1. + dist * .006, lip = smoothstep(.13 * width, .02, front) * (.65 + .5 * uEbb.w), net = smoothstep(.13, .02, abs(lace - .5)) + smoothstep(.1, .02, abs(small - .5)) * .7;
  float trail = net * smoothstep(1.5 + uEbb.w, .1, front) * (.4 + .35 * uEbb.w), wave = fract(front * 1.6 - uTime * (.1 + .22 * uEbb.w) + wobble * 1.3), roller = smoothstep(.0, .08, wave) * smoothstep(.3, .08, wave) * smoothstep(1.9, .3, front) * smoothstep(.35, .6, wobble + .15) * (.35 + .5 * uEbb.w);
  gl_FragColor = paintWater(p, front * 1.1, 0., ripple, stroke, max(lip, max(trail, roller)));
}`;

export function makeEbbSea(uniforms: WaterUniforms, quality: Quality): Mesh {
  const n = Math.ceil((EDGE * 2) / CELL), at = new Float32Array((n + 1) ** 2 * 3), index: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) at.set([HEART.x - EDGE + i * CELL, 0, HEART.z - EDGE + j * CELL], (j * (n + 1) + i) * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (Math.hypot((i + 0.5) * CELL - EDGE, (j + 0.5) * CELL - EDGE) > EDGE + CELL) continue;
    const a = j * (n + 1) + i; index.push(a, a + n + 1, a + n + 2, a, a + n + 2, a + 1);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setIndex(index);
  const mesh = new Mesh(g, waterMaterial(uniforms, quality, VERTEX, FRAGMENT)); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; mesh.name = 'çekilen su'; mesh.visible = false;
  return mesh;
}
