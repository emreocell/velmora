/** Akan su: dere şeritleri, şelale perdeleri ve dökülen yerin buğusu. */
import * as THREE from 'three';
import type { Quality } from '../../contracts';
import { LAKES, RIVER_LINES, WATERFALLS, type Waterfall } from '../layout';
import type { HeightField } from '../terrain/field';
import { LIGHT_GLSL } from '../terrain/light';
import { NUDGE_GLSL, WATER_GLSL, waterMaterial, type WaterUniforms } from './paint';

const ACROSS = 4, BANK = 2.4, STEEP = 0.7, CURTAIN_ROWS = 16, CURTAIN_REACH = 26, LEAP = 3.4, GRAVITY = 9.8, MIST_PER_FALL = 7;
/** Kara sudan çıkan dere, bu uzaklığa dek koyuluğunu taşır. */
const BLACK = LAKES.find((l) => l.dark === 1)!, DARK_REACH = 420;

const VERTEX = `attribute vec4 aFlow; attribute vec2 aWay; varying vec3 vWorld; varying vec4 vFlow; varying vec2 vWay; ${NUDGE_GLSL}
void main() { vWorld = position; vFlow = aFlow; vWay = aWay; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); nudge(); }`;

/** vFlow: boyunca metre, enine metre, enine -1..1, köpürme */
const STREAM = /* glsl */ `
varying vec3 vWorld; varying vec4 vFlow; varying vec2 vWay; ${WATER_GLSL}
void main() {
  vec3 p = vWorld; float depth = p.y - surfaceAt(p.xz).a; if (depth < -.12) discard;
  vec2 f = vec2(vFlow.x * .8 - uTime * mix(1.5, 4.5, vFlow.w), vFlow.y * 1.5), dx = dFdx(vFlow.xy) * vec2(.8, 1.5), dy = dFdy(vFlow.xy) * vec2(.8, 1.5); float scale = max(log2(distance(cameraPosition, p) * .8), 2.6);
  vec4 stroke = brushLevel(f, dx, dy, floor(scale)); vec4 slow = brushLevel(vec2(f.x * .6 + uTime * .3, f.y + 3.), dx, dy, floor(scale) + 1.); stroke = mix(stroke, slow, .4);
  vec2 side = vec2(-vWay.y, vWay.x), lean = (stroke.gb - .5) * .55; float rim = smoothstep(.45, .02, depth) * .5;
  float dark = mix(.42, 1., smoothstep(${DARK_REACH}., 120., distance(p.xz, vec2(${BLACK.x}, ${BLACK.z}))));
  gl_FragColor = paintWater(p, depth * (2.2 + 3. * slow.r), dark, vWay * lean.x + side * lean.y, stroke, max(rim, vFlow.w * (.55 + .5 * smoothstep(.45, .7, stroke.r))));
}`;

const FALL = /* glsl */ `
varying vec3 vWorld; varying vec4 vFlow; varying vec2 vWay; ${WATER_GLSL}
void main() {
  vec3 p = vWorld; float drop = vFlow.x, speed = 5. + sqrt(max(drop, 0.)) * 1.6; vec2 f = vec2(drop * .5 - uTime * speed * .5, vFlow.y * 1.9);
  vec4 veil = texture(uBrush, f / vec2(13., 9.)), fine = texture(uBrush, vec2(f.x * 1.4, f.y * 1.7 + 4.) / vec2(8., 6.)); float thread = veil.r * .6 + fine.r * .5, edge = 1. - abs(vFlow.z), foot = vFlow.w;
  float strand = texture(uNoise, vec2(vFlow.y * .11 + vWorld.x * .01, drop * .006 - uTime * .05)).b; thread = clamp(thread * .75 + (strand - .5) * 1.5 + .16, 0., 1.);
  float cover = smoothstep(.0, .35, edge * 1.1 - .1 + (thread - .5) * .9) * smoothstep(.1, .42, thread + smoothstep(9., 0., drop) * .4);
  vec3 n = normalize(vec3(vWay.x, .45, vWay.y) + vec3(-vWay.y, 0., vWay.x) * (veil.b - .5) * 1.8); float sun = sunAt(p + n * 3.);
  vec3 c = tone3(vec3(.1, .3, .36), vec3(.52, .72, .76), vec3(1., .98, .94), clamp(thread * 1.25 - .05 + foot * .3, 0., 1.)); vec3 lit = paintLight(c, n, sun, 1.) + c * uSkyLight * .35;
  gl_FragColor = vec4(applyAir(lit, p), cover * .96);
}`;

const MIST_VERTEX = `attribute vec4 aPuff; varying vec2 vAt; varying float vFade; varying vec3 vWorld; uniform float uTime;
void main() { float life = fract(uTime * .09 + aPuff.w); vec3 c = instanceMatrix[3].xyz + vec3(aPuff.x, aPuff.y + life * aPuff.z * .9, aPuff.x * .6 * sin(aPuff.w * 40.)); float s = aPuff.z * (.55 + life * .9); vAt = position.xy; vFade = sin(life * 3.14159);
  vec4 v = viewMatrix * vec4(c, 1.); v.xy += position.xy * s; vWorld = c; gl_Position = projectionMatrix * v; }`;
const MIST = /* glsl */ `
varying vec2 vAt; varying float vFade; varying vec3 vWorld; uniform sampler2D uNoise; ${LIGHT_GLSL}
void main() {
  float d = length(vAt), puff = texture(uNoise, vAt * .22 + vWorld.xz * .013).r, a = smoothstep(1., .15, d + (puff - .5) * 1.1) * vFade * .34; if (a < .01) discard;
  gl_FragColor = vec4(applyAir(vec3(.95, .96, 1.) * (uSkyLight + uSunColor * .3 * sunAt(vWorld)), vWorld), a);
}`;

interface Strip { pos: number[]; flow: number[]; way: number[]; index: number[] }
const strip = (): Strip => ({ pos: [], flow: [], way: [], index: [] });
function row(s: Strip, at: readonly [number, number, number], way: readonly [number, number], half: number, along: number, froth: number, join: boolean): void {
  const first = s.pos.length / 3;
  for (let i = 0; i <= ACROSS; i++) { const k = (i / ACROSS) * 2 - 1; s.pos.push(at[0] - way[1] * k * half, at[1], at[2] + way[0] * k * half); s.flow.push(along, k * half, k, froth); s.way.push(way[0], way[1]); }
  if (join) for (let i = 0; i < ACROSS; i++) { const a = first + i, b = a - ACROSS - 1; s.index.push(b, a, b + 1, b + 1, a, a + 1); }
}
function geometry(s: Strip): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(s.flow, 4)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(s.way, 2)); g.setIndex(s.index);
  return g;
}

function ribbons(): THREE.BufferGeometry {
  const s = strip();
  for (const r of RIVER_LINES) {
    let along = 0, calm = 0, joined = false;
    r.pts.forEach((p, i) => {
      const a = r.pts[Math.max(0, i - 1)]!, b = r.pts[Math.min(r.pts.length - 1, i + 1)]!, dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, l = Math.hypot(dx, dz) || 1; const step = i ? Math.hypot(p[0]! - a[0]!, p[1]! - a[1]!) : 0; const slope = i && step ? (a[2]! - p[2]!) / step : 0;
      along += step; calm = slope > STEEP ? 1 : calm * Math.exp(-step / 9);
      row(s, [p[0]!, p[2]!, p[1]!], [dx / l, dz / l], p[3]! / 2 + BANK, along, Math.min(1, Math.max(calm * 0.9, slope * 2.2)), joined && slope <= STEEP); joined = true;
    });
  }
  return geometry(s);
}

/** Su dudağından fırlar; altındaki kaya öne çıkarsa onun önünden akar. */
function curtain(s: Strip, f: Waterfall, field: HeightField): void {
  const height = f.top - f.bottom + 0.6, way = [f.dirX, f.dirZ] as const; let reach = 0;
  for (let j = 0; j <= CURTAIN_ROWS; j++) {
    const k = j / CURTAIN_ROWS, drop = height * k * k * (0.45 + 0.55 * k), y = f.top + 0.15 - drop; reach = Math.max(reach, LEAP * Math.sqrt((2 * drop) / GRAVITY) * 0.6);
    while (reach < CURTAIN_REACH && field.groundAt(f.x + way[0] * reach, f.z + way[1] * reach) > y - 0.5) reach += 0.5;
    row(s, [f.x + way[0] * reach, y, f.z + way[1] * reach], way, (f.width / 2) * (0.82 + 0.4 * k), drop, Math.max(0, 1 - (1 - k) * height / 7), j > 0);
  }
}

export interface Streams { group: THREE.Group; dispose(): void }
export function makeStreams(field: HeightField, uniforms: WaterUniforms, quality: Quality): Streams {
  const falls = strip(); for (const f of WATERFALLS) curtain(falls, f, field);
  const flat = new THREE.Mesh(ribbons(), waterMaterial(uniforms, quality, VERTEX, STREAM)), veil = new THREE.Mesh(geometry(falls), waterMaterial(uniforms, quality, VERTEX, FALL));
  const quad = new THREE.PlaneGeometry(2, 2), puffs = new Float32Array(WATERFALLS.length * MIST_PER_FALL * 4), mist = new THREE.InstancedMesh(quad, waterMaterial(uniforms, quality, MIST_VERTEX, MIST), WATERFALLS.length * MIST_PER_FALL), m = new THREE.Matrix4();
  WATERFALLS.forEach((f, i) => {
    const size = Math.min(13, 2.5 + (f.top - f.bottom) * 0.36); let out = 2; while (out < CURTAIN_REACH && field.groundAt(f.x + f.dirX * out, f.z + f.dirZ * out) > f.bottom + 0.5) out += 1;
    for (let q = 0; q < MIST_PER_FALL; q++) { const k = i * MIST_PER_FALL + q; mist.setMatrixAt(k, m.makeTranslation(f.x + f.dirX * (out + 2), f.bottom, f.z + f.dirZ * (out + 2))); puffs.set([((q * 0.618) % 1 - 0.5) * f.width * 1.7, 0.5, size * (0.6 + ((q * 0.37) % 1) * 0.7), (q * 0.381) % 1], k * 4); }
  });
  quad.setAttribute('aPuff', new THREE.InstancedBufferAttribute(puffs, 4));
  const group = new THREE.Group(); group.name = 'akarsular'; [flat, veil, mist].forEach((o, i) => { o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 2 + i; group.add(o); });
  return { group, dispose: () => { for (const o of [flat, veil, mist]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } mist.dispose(); } };
}
