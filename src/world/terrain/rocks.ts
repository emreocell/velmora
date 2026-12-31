/** Arazi ızgarasının çizemediği kütleler: kuleler, doğal kemerler, deniz dişleri, buz kemerleri. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../../contracts';
import { BRUSH_GLSL } from './brush';
import type { HeightField } from './field';
import { LIGHT_GLSL, type WorldUniforms } from './light';

/** Kule: x, z, yarıçap, tepe (metre, mutlak), sivrilme (0 düz, 1 iğne) */
type Pillar = readonly [x: number, z: number, r: number, top: number, taper?: number, layers?: number];
/** Kemer: iki ayak, tepe, kalınlık */
type Arch = readonly [ax: number, az: number, bx: number, bz: number, top: number, thick: number];

/** Çanlar kayasının batı ayağı. Vadiye inerken yedi katmanı koru ki sonraki kayaların tohumu kaymasın. */
const BELL_FOOT = [-620, 226] as const;
const TEETH: Pillar[] = [
  [-640, 30, 14, 236], [-706, -48, 18, 268], [-812, -40, 15, 252], [-932, -26, 19, 276], [-946, 116, 16, 258], [-834, 262, 15, 248], [-664, 226, 13, 216], [-792, 296, 16, 226],
  [-746, 86, 7, 224], [-838, 8, 9, 242], [-902, 128, 11, 246], [-702, 174, 8, 204], [...BELL_FOOT, 10, 190, 0, 7], [-880, -66, 9, 214], [-958, 210, 12, 224], [-762, -88, 10, 206], [-590, 8, 9, 184],
];
const TEETH_ARCHES: Arch[] = [[-706, -48, -812, -40, 244, 13], [-616, 78, -622, 170, 214, 10], [-664, 226, ...BELL_FOOT, 188, 8], [-932, -26, -946, 116, 236, 12], [-834, 262, -792, 296, 208, 9]];
const COAST: Pillar[] = [
  [1118, 706, 14, 42], [1150, 742, 8, 24], [1104, 744, 5, 13], [1096, 908, 13, 38], [948, 916, 9, 22], [-424, 1122, 14, 34], [-462, 1148, 8, 19], [-392, 1140, 5, 11], [306, 1098, 10, 20], [330, 1112, 6, 11],
  [1072, -470, 13, 40], [1126, -536, 17, 52], [1106, -430, 7, 20], [1146, -210, 15, 48], [1166, -168, 8, 25], [1138, 96, 11, 34], [1160, 132, 6, 17],
];
const COAST_ARCHES: Arch[] = [[1012, 902, 1078, 918, 30, 8], [-548, 1112, -494, 1136, 25, 7], [1150, -30, 1168, 34, 34, 8]];
/** Kraterin taç dişleri: açı (derece), uzaklık, yarıçap, yerden boy */
const CROWN: readonly (readonly [number, number, number, number])[] = [[20, 136, 10, 58], [47, 140, 7, 38], [78, 134, 12, 72], [118, 138, 8, 46], [150, 136, 13, 80], [196, 140, 9, 50], [228, 135, 11, 66], [318, 138, 9, 44]];
const CRATER = { x: 0, z: -960 }, CROWN_TAPER = 0.8;
const ICE_ARCHES: Arch[] = [[846, -424, 904, -442, 34, 8], [712, -640, 770, -652, 27, 6.5], [968, -560, 1016, -606, 30, 8]];

export interface Collider { x: number; z: number; r: number; bottom: number; top: number }
export interface Rocks { group: THREE.Group; meshes: THREE.Mesh[]; colliders: Collider[]; /** Taşların malzemesi; eskisi bırakılır. */ paint(stone: THREE.Material): void; dispose(): void }

const hash = (x: number, y: number, z: number): number => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number): number => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k); let v = 0;
  for (let q = 0; q < 8; q++) v += hash(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)) * (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 4 ? c : 1 - c);
  return v * 2 - 1;
}

/** Yontulmuş kesit: rastgele düzlemlerin en yakını. Tabakalar arasında düzlemler kayar, raf oluşur. */
function chisel(rng: Rng, layers: number): (angle: number, t: number) => number {
  const planes = Array.from({ length: 9 }, (_, i) => ({ a: ((i + rng.range(-0.35, 0.35)) / 9) * Math.PI * 2, d: rng.range(0.78, 1.08), lean: rng.range(-0.12, 0.12), shelf: Array.from({ length: layers + 1 }, () => rng.range(-0.13, 0.1)) }));
  const cuts = Array.from({ length: layers + 1 }, (_, i) => (i + rng.range(-0.3, 0.3)) / layers);
  return (angle, t) => {
    let layer = 0; while (layer < layers && t > cuts[layer + 1]!) layer++;
    let r = 1.35; for (const p of planes) { const c = Math.cos(angle - p.a); if (c > 0.2) r = Math.min(r, (p.d + p.lean * t + p.shelf[layer]!) / c); }
    return r;
  };
}

/** Halka dizisinden kapalı yüzey; `ring(t)` merkez ve iki ekseni doldurur. */
function sweep(rings: number, segments: number, place: (t: number, angle: number, out: THREE.Vector3) => void): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [], p = new THREE.Vector3();
  for (let j = 0; j <= rings; j++) for (let i = 0; i < segments; i++) { place(j / rings, (i / segments) * Math.PI * 2, p); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) { const a = j * segments + i, b = j * segments + ((i + 1) % segments); index.push(a, a + segments, b, b, a + segments, b + segments); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index);
  return g;
}
/** Normal yumuşak kalır: yontuğun kenarı boyayla okunur, üçgenle değil. */
const finish = (g: THREE.BufferGeometry): THREE.BufferGeometry => { g.computeVertexNormals(); return g; };

const FOOT = 14;
/** Yamaç arkasında kalan kütleler boyanmadan elensin. */
const AFTER_LAND = 1;
function pillar(field: HeightField, rng: Rng, [x, z, r, top, taper = 0, bands]: Pillar, found: Collider[]): THREE.BufferGeometry {
  const bottom = field.groundAt(x, z) - FOOT, h = top - bottom, layers = Math.max(4, Math.round(h / 11)), cut = chisel(rng, bands ?? layers), leanX = rng.range(-0.05, 0.05) * h, leanZ = rng.range(-0.05, 0.05) * h, waist = rng.range(0.35, 0.65), cap = rng.range(0.6, 0.86), oval = rng.range(0.74, 1.2);
  found.push({ x, z, r: r * 1.15, bottom, top });
  return finish(sweep(Math.min(46, layers * 3 + 4), 26, (t, angle, out) => {
    const crown = t > 0.965 ? Math.max(0.02, Math.sqrt(Math.max(0, (1 - t) / 0.035))) : 1; const width = r * (1.3 * (1 - t) ** 3 + 0.76 + 0.24 * Math.abs(t - waist) / waist * (t > waist ? cap : 1)) * crown * (1 - taper * t ** 1.3);
    const y = bottom + h * Math.min(1, t * 1.004), rough = 1 + noise(Math.cos(angle) * 2.1 + x, y * 0.09, Math.sin(angle) * 2.1 + z) * 0.13, d = cut(angle, t) * width * rough;
    out.set(x + Math.cos(angle) * d * oval + leanX * t * t, y + noise(angle * 3, t * 9, x) * 1.1 * crown, z + Math.sin(angle) * d / oval + leanZ * t * t);
  }));
}

function arch(field: HeightField, rng: Rng, [ax, az, bx, bz, top, thick]: Arch, found: Collider[]): THREE.BufferGeometry {
  const ya = field.groundAt(ax, az) - FOOT, yb = field.groundAt(bx, bz) - FOOT, span = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / span, uz = (bz - az) / span, cut = chisel(rng, 13), skew = rng.range(-0.12, 0.12), seed = rng.range(0, 90);
  for (const [x, z, y] of [[ax, az, ya], [bx, bz, yb]] as const) found.push({ x, z, r: thick * 1.4, bottom: y, top });
  const SQUARE = 0.62; const at = (t: number, out: THREE.Vector3): THREE.Vector3 => { const a = Math.PI * t, c = -Math.cos(a), s = Math.sin(a) ** SQUARE, k = 0.5 + 0.5 * Math.sign(c) * Math.abs(c) ** 0.8 + skew * Math.sin(a) ** 2, foot = t < 0.5 ? ya : yb; return out.set(ax + ux * span * k, foot + (top - thick - foot) * s + noise(t * 5, seed, 0) * 3, az + uz * span * k); };
  const c = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(-uz, 0, ux);
  return finish(sweep(56, 18, (t, angle, out) => {
    at(t, c); at(Math.min(1, t + 0.01), d).sub(at(Math.max(0, t - 0.01), up)).normalize(); up.crossVectors(side, d).normalize();
    const leg = Math.abs(t - 0.5) * 2, w = thick * (0.72 + 0.75 * leg * leg + 0.16 * noise(t * 9, seed, 3)) * cut(angle, t) * (1 + noise(Math.cos(angle) * 2 + seed, t * 16, Math.sin(angle) * 2) * 0.15);
    out.copy(c).addScaledVector(side, Math.cos(angle) * w * 0.82).addScaledVector(up, Math.sin(angle) * w);
  }));
}

/** Buz kemeri; taşın boyası arazininkidir (`paintedCrag`). */
const ICE_FRAGMENT = /* glsl */ `
varying vec3 vWorld, vNormal;
${BRUSH_GLSL}${LIGHT_GLSL}
void main() {
  vec3 p = vWorld, n = normalize(vNormal), side = abs(n), dx = dFdx(p), dy = dFdy(p); float dist = distance(cameraPosition, p), scale = brushScale(dist), steep = smoothstep(.85, .55, n.y);
  vec4 wall = side.x > side.z ? brushWall(p.zy, dx.zy, dy.zy, scale) : brushWall(p.xy, dx.xy, dy.xy, scale), stroke = mix(brushAt(p.xz, dx.xz, dy.xz, scale), wall, steep);
  vec3 facet = normalize(n + vec3(stroke.g - .5, .5 - stroke.b, stroke.b - .5) * .7), v = normalize(p - cameraPosition);
  vec3 c = tone3(vec3(.07, .25, .4), vec3(.34, .6, .76), vec3(.9, .95, 1.), clamp(.55 + (stroke.r - .5) * .9 + n.y * .35, 0., 1.)); c = mix(c, vec3(.08, .46, .52), smoothstep(7., 0., p.y) * .6 * steep);
  float sun = sunAt(p + n * 2.); vec3 lit = paintLight(c, facet, sun, 1.) + vec3(.06, .22, .26) * uSunColor * pow(max(dot(v, uSunDir), 0.), 3.) * .3;
  gl_FragColor = vec4(applyAir(lit, p), 1.);
}`;

export function makeRocks(field: HeightField, rng: Rng, world: WorldUniforms): Rocks {
  const colliders: Collider[] = [], group = new THREE.Group(); group.name = 'kayalar';
  const ice = new THREE.ShaderMaterial({ uniforms: world, fragmentShader: ICE_FRAGMENT, vertexShader: 'varying vec3 vWorld, vNormal; void main() { vWorld = position; vNormal = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }' });
  const crown = CROWN.map(([deg, d, r, h]): Pillar => { const a = (deg * Math.PI) / 180, x = CRATER.x + Math.cos(a) * d, z = CRATER.z + Math.sin(a) * d; return [x, z, r * 1.25, field.groundAt(x, z) + h, CROWN_TAPER]; });
  const cluster = (pillars: Pillar[], arches: Arch[]): THREE.Mesh => { const parts = [...pillars.map((p) => pillar(field, rng, p, colliders)), ...arches.map((a) => arch(field, rng, a, colliders))], mesh = new THREE.Mesh(mergeGeometries(parts), ice); parts.forEach((g) => g.dispose()); mesh.matrixAutoUpdate = false; mesh.renderOrder = AFTER_LAND; mesh.castShadow = true; return mesh; };
  const stones = [cluster(TEETH, TEETH_ARCHES), cluster(COAST, COAST_ARCHES), cluster(crown, [])], meshes = [...stones, cluster([], ICE_ARCHES)]; group.add(...meshes);
  let stone: THREE.Material | null = null;
  return {
    group, meshes, colliders,
    paint: (m) => { stone?.dispose(); stone = m; for (const s of stones) s.material = m; },
    dispose: () => { meshes.forEach((m) => m.geometry.dispose()); stone?.dispose(); ice.dispose(); },
  };
}
