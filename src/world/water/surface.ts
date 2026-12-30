/** Deniz ve göller tek örgüde: köşe başına su düzeyi ve koyuluk. Kıyı, arazinin gerçek derinliğinden çizilir. */
import * as THREE from 'three';
import type { Quality } from '../../contracts';
import { EBB_GLSL } from '../ebb/tide';
import { LAKES } from '../layout';
import { NUDGE_GLSL, WATER_GLSL, waterMaterial, type WaterUniforms } from './paint';

const SEA_REACH = 9000, LAKE_SPREAD = 1.35, LAKE_SIDES = 40;

const VERTEX = `attribute float aDark; varying vec3 vWorld; varying float vDark; ${NUDGE_GLSL}
void main() { vWorld = position; vDark = aDark; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); nudge(); }`;

const FRAGMENT = /* glsl */ `
varying vec3 vWorld; varying float vDark; ${WATER_GLSL} ${EBB_GLSL}
void main() {
  vec3 p = vWorld; if (uEbb.z > 0. && vDark < .001 && distance(p.xz, uEbb.xy) < EBB_EDGE) discard;
  vec2 uv = worldUv(p.xz), dx = dFdx(p.xz), dy = dFdy(p.xz); float inner = inWorld(uv), depth = mix(30., p.y - surfaceAt(p.xz).a, inner); if (depth < -.05) discard;
  float dist = distance(cameraPosition, p), scale = brushScale(dist) + .3, calm = mix(1., .4, vDark), wind = .6 + uWind.z * .5;
  vec2 drift = uWind.xy * uTime; vec4 one = brushAt(p.xz + drift * .55, dx, dy, scale), two = brushAt(p.zx * 1.23 - drift.yx * .4, dx.yx * 1.23, dy.yx * 1.23, scale); vec4 stroke = (one + two) * .5; float far = smoothstep(180., 1500., dist); stroke = mix(stroke, vec4(.5), far * .85); stroke.r = clamp(.5 + (stroke.r - .5) * 1.7 + (texture(uNoise, p.xz / 900. + drift * .001).r - .5) * far * .7, 0., 1.);
  vec2 swell = texture(uNoise, p.xz / 71. + drift * .006).rg + texture(uNoise, p.zx / 23. - drift * .013).ba - 1.; swell *= 1. - far; vec2 ripple = (swell * .2 + (stroke.gb - .5) * .22) * calm * wind;
  float off = (texture(uLand, mapUv(p.xz, 1025.)).b - .5) * 64. * step(vDark, .001) * inner, wobble = texture(uNoise, p.xz / 57.).g;
  float beat = fract(off / 9.5 + uTime * .075 + wobble * 1.7), surf = smoothstep(.0, .1, beat) * smoothstep(.42, .1, beat) * smoothstep(21., 5., off) * step(.05, off) * smoothstep(.3, .62, wobble + .18);
  float lip = smoothstep(.75 - vDark * .4, .05, depth + (wobble - .5) * .4 + sin(uTime * .8 + wobble * 9.) * .1) * (1. - vDark * .75); lip = max(lip, smoothstep(1.2 + dist * .012, .1, off + (wobble - .5) * 3.) * step(vDark, .001) * inner);
  gl_FragColor = paintWater(p, depth, vDark, ripple, stroke, max(surf * .62, lip * .85) * inner);
}`;

export function makeWaterSurface(uniforms: WaterUniforms, quality: Quality): THREE.Mesh {
  const pos: number[] = [], dark: number[] = [], index: number[] = [];
  const ring = (x: number, y: number, z: number, r: number, sides: number, shade: number): void => {
    const first = pos.length / 3; pos.push(x, y, z); dark.push(shade);
    for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; pos.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); dark.push(shade); index.push(first, first + 1 + ((i + 1) % sides), first + 1 + i); }
  };
  ring(0, 0, 0, SEA_REACH, 24, 0); for (const l of LAKES) ring(l.x, l.level, l.z, l.r * LAKE_SPREAD, LAKE_SIDES, Math.max(0.02, l.dark));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDark', new THREE.Float32BufferAttribute(dark, 1)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, waterMaterial(uniforms, quality, VERTEX, FRAGMENT)); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; mesh.name = 'su';
  return mesh;
}
