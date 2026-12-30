/** Dövüşte büyünün yol vermesi: koruyucunun göğsünün ve kahramanın önüne düşen boya seyrelir, koruyucu hazırlanırken izler söner. Büyünün kendisi, yeri ve zamanı değişmez. */
import * as THREE from 'three';
import type { Part } from '../../fx/lanes';
import { cutaway } from '../../render/cutaway';
import type { Pool } from '../pool';

/** Bir parçanın perdesi. `show` bütünün örtüsü, `guard` koruyucu dövüşünün payı; ikisi de 0..1. `sky` parça gök kubbesidir. */
export interface Veil { sky: boolean; show: { value: number }; guard: { value: number } }
/** xyz koruyucunun göğsü, w yarı eni, m. Süren büyü yazar. */
export const chest = { value: new THREE.Vector4(0, 0, 0, 1) };

/** Kamera uzayında: kahramanın gövdesine inen dar yol ve göğse açılan koni. Kahramanın ayağı dibindeki ve ardındaki boya kalır: bedeni ışığın önünde durur. */
const THIN = /* glsl */`
varying vec3 vVeil; flat varying vec3 vHero; flat varying vec4 vGiant; uniform float uShow, uGuard;
float veil() {
  if (uGuard <= 0.) return uShow;
  vec3 hero = vHero, giant = vGiant.xyz;
  float t = dot(vVeil, hero) / dot(hero, hero), g = dot(vVeil, giant) / dot(giant, giant);
  vec3 aside = vVeil - hero * clamp(t, 0., 1.); aside.y *= .6;
  float body = (1. - smoothstep(.45, 1.3, length(aside))) * smoothstep(.1, .9, (1. - t) * length(hero));
  float breast = (1. - smoothstep(.5, 1.05, distance(vVeil, giant * g) / (vGiant.w * max(g, .1)))) * (1. - smoothstep(.8, .98, g));
  return uShow * (1. - uGuard * max(HERO_CLEAR * body, .62 * breast));
}`;
const MAIN = /void\s+main\s*\(\s*\)/;
const VERTEX = /* glsl */`
void main() { boya(); vVeil = vec3(gl_Position.x / projectionMatrix[0][0], gl_Position.y / projectionMatrix[1][1], -gl_Position.w); vHero = (viewMatrix * vec4(uCutHero.xyz, 1.)).xyz; vGiant = vec4((viewMatrix * vec4(uChest.xyz, 1.)).xyz, uChest.w); }`;
/** Saydam boya ön çarpımlıdır; derinlik de yazıyorsa (duman topağı, buz dağı) eriyen yeri büsbütün boş kalır. Örtücü olan ince taneyle seyrelir, fırça süzgeci taneyi eritir. */
const FRAGMENT = { clear: 'gl_FragColor *= veil();', cloudy: 'float left = veil(); if (left < .3) discard; gl_FragColor *= left;', solid: 'float left = veil(); if (left < .995 && left < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) discard;' };

const drape = (m: THREE.Material, v: Veil): void => {
  if (m.blending === THREE.CustomBlending) return; // bütün ekranı kaplayan anlık çakış
  const own = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey(), end = !m.transparent ? FRAGMENT.solid : m.depthWrite ? FRAGMENT.cloudy : FRAGMENT.clear;
  m.customProgramCacheKey = () => `${key}-perde`;
  m.onBeforeCompile = (s, r) => {
    own(s, r); Object.assign(s.uniforms, { uShow: v.show, uGuard: v.guard, uChest: chest, uCutHero: cutaway.hero });
    s.vertexShader = `varying vec3 vVeil; flat varying vec3 vHero; flat varying vec4 vGiant; uniform vec4 uChest, uCutHero;\n${s.vertexShader.replace(MAIN, 'void boya()')}${VERTEX}`;
    s.fragmentShader = `#define HERO_CLEAR ${end === FRAGMENT.clear ? '.88' : '1.'}\n${THIN}\n${s.fragmentShader.replace(MAIN, 'void boya()')}\nvoid main() { boya(); ${end} }`;
  };
};
const veils = new WeakMap<Part, Veil>();
/** Yeni doğan parçaya perdesini takar; gölgelendirici derlenmeden önce çağrılır. */
export const veiled = <T extends Part>(part: T): T => {
  const v: Veil = { sky: false, show: { value: 1 }, guard: { value: 0 } }; veils.set(part, v);
  part.object.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [(o as THREE.Mesh).material].flat()) drape(m, v); });
  return part;
};
export const veilOf = (part: Part): Veil | undefined => veils.get(part);

/** Işık payının yarı eni ve yarı boyu, kahramanın ardındaki yeri, m; en parlak yeri. `near` metreden uzakta duran kamerada en çok `far` katına çıkar: küçülen kahraman seçilsin. */
const HALO = { wide: 0.8, tall: 1.35, behind: 0.45, power: 0.2, near: 6, far: 2.2 };
const HALO_VERTEX = /* glsl */`
uniform vec4 uCutHero; varying vec2 vP; varying float vFar;
void main() { vP = position.xy; vec4 v = viewMatrix * vec4(uCutHero.xyz, 1.); vFar = clamp(-v.z / ${HALO.near.toFixed(1)}, 1., ${HALO.far}); v.xyz += normalize(v.xyz) * ${HALO.behind}; v.xy += position.xy * vec2(${HALO.wide}, ${HALO.tall}) * sqrt(vFar); gl_Position = uCutHero.w > .01 ? projectionMatrix * v : vec4(2., 2., 2., 1.); }`;
const HALO_FRAGMENT = /* glsl */`
uniform vec4 uCutHero; varying vec2 vP; varying float vFar;
void main() { float a = atan(vP.y, vP.x), r = length(vP) * (1. + .05 * sin(a * 5. + 1.) + .03 * sin(a * 13.)), k = max(0., 1. - r); gl_FragColor = vec4(vec3(1., .86, .62) * (k * k * ${HALO.power} * vFar * uCutHero.w), 0.); }`;
/** Dev dövüşünde kahramanın ardında duran ince ışık: koyu yerde bedeni kaybolmaz. Yerini ve gücünü kameranın yazdığından okur. */
class Halo implements Part {
  readonly object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: HALO_VERTEX, fragmentShader: HALO_FRAGMENT, transparent: true, premultipliedAlpha: true, depthWrite: false, uniforms: { uCutHero: cutaway.hero } }));
  constructor() { this.object.frustumCulled = false; this.object.renderOrder = -1; this.object.name = 'kahraman-isigi'; }
  clear(): void {}
  update(): void {}
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}
const lit = new WeakSet<Pool>();
/** Işık payını havuza bir kez koyar; havuzla birlikte bırakılır. */
export const lightHero = (pool: Pool): void => { if (lit.has(pool)) return; lit.add(pool); const halo = pool.take('hero-halo', () => new Halo()); pool.give(halo); halo.object.visible = true; };
