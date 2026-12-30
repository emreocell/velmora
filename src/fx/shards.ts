/** Göğe çizilmiş mührün kırık parçaları: içi koyu cam, damarı altın, kavisli levhalar. Düşer, saplanır, közlenip dağılır. */
import * as THREE from 'three';
import { Lanes, type Air, type Part } from './lanes';
import { NOISE2 } from './particles/glsl';

export interface ShardSpec {
  from: THREE.Vector3; to: THREE.Vector3;
  delay: number; /** Düşme süresi, sn */ fall: number; size: number; yaw: number;
  /** Saplandığında dikeyden yatıklığı, radyan */ lean: number; stay: number;
}
export const shardSpec = (): ShardSpec => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), delay: 0, fall: 0.5, size: 2, yaw: 0, lean: 0.4, stay: 2 });

const STEPS = 30;
const AROUND = 16;
const HALF_ARC = 0.52;
const INNER = 0.62;
const THICK = 0.085;
/** Kesitin köşesi: 0'a yaklaştıkça dikdörtgen, 1'de elips */
const ROUND = 0.42;
/** Dağılma süresi, sn */
const CRUMBLE = '1.3';

const wobble = (t: number, k: number): number => Math.sin(t * 5.3 + k) * 0.5 + Math.sin(t * 12.7 + k * 2.3) * 0.32 + Math.sin(t * 27.1 + k * 4.1) * 0.18;
const squared = (v: number): number => Math.sign(v) * Math.abs(v) ** ROUND;

/** Halkadan kopmuş dilim: kenarları yumuşak dönen, uçları eğri kırılmış taş. Bütün normaller ortaktır. */
const slab = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [], put = (a: number, r: number, y: number): void => { pos.push(Math.sin(a) * r, y, Math.cos(a) * r - 0.8); };
  for (let i = 0; i <= STEPS; i++) {
    const t = 0.5 - 0.5 * Math.cos((i / STEPS) * Math.PI), s = t * 2 - 1, inner = THREE.MathUtils.lerp(INNER, 0.95, t ** 2.2) + wobble(t, 1) * 0.022, outer = 1 + wobble(t, 4) * 0.018, slim = i === 0 || i === STEPS ? 0.8 : 1;
    for (let j = 0; j < AROUND; j++) {
      const f = (j / AROUND) * Math.PI * 2, u = squared(Math.cos(f)) * slim * 0.5 + 0.5, v = squared(Math.sin(f)) * slim, torn = THREE.MathUtils.lerp(0.2, -0.13, t) * u + wobble(u * 1.6 + v * 0.3, i < STEPS / 2 ? 2 : 7) * 0.05;
      put(s * HALF_ARC + torn * Math.abs(s) ** 3, THREE.MathUtils.lerp(inner, outer, u), v * THICK * (0.85 + wobble(t * 1.3 + u, 9) * 0.22));
      if (i < STEPS) { const a = i * AROUND + j, b = i * AROUND + (j + 1) % AROUND; idx.push(a, a + AROUND, b, b, a + AROUND, b + AROUND); }
    }
  }
  const first = pos.length / 3, tail = STEPS * AROUND; put(-HALF_ARC + 0.1, (INNER + 1) / 2, 0); put(HALF_ARC - 0.06, 0.975, 0);
  for (let j = 0; j < AROUND; j++) { const k = (j + 1) % AROUND; idx.push(first, j, k, first + 1, tail + k, tail + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
};

const VERT = /* glsl */ `
attribute vec4 aFrom, aTo, aForm; // yer+doğum | yer+düşme | boy,yön,yatıklık,ömür
uniform float uTime; varying vec3 vLocal, vN, vWorld; varying vec4 vLife; varying float vSize;
void main() {
  float age = uTime - aFrom.w, k = clamp(age / aTo.w, 0., 1.), gone = clamp((age - aTo.w - aForm.w) / ${CRUMBLE}, 0., 1.);
  if (age < 0. || gone >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float fall = pow(k, 2.3), seed = fract(dot(aFrom.xyz, vec3(.31, .17, .43))) * 40., tilt = mix(.12, 1.5708 - aForm.z, smoothstep(0., .85, k)) + sin(seed) * .4 * (1. - fall), yaw = aForm.y + (1. - fall) * 1.7;
  vec3 q = position * aForm.x, n = normal; q.x *= .85 + .5 * fract(seed * 3.7);
  float stand = 1.15 + .5 * fract(seed * 5.3), cs = cos(stand), sn = sin(stand); q.xz = mat2(cs, sn, -sn, cs) * q.xz; n.xz = mat2(cs, sn, -sn, cs) * n.xz; // ucu üstüne diker
  cs = cos(tilt); sn = sin(tilt); q.yz = mat2(cs, sn, -sn, cs) * q.yz; n.yz = mat2(cs, sn, -sn, cs) * n.yz; cs = cos(yaw); sn = sin(yaw); q.xz = mat2(cs, sn, -sn, cs) * q.xz; n.xz = mat2(cs, sn, -sn, cs) * n.xz;
  vWorld = mix(aFrom.xyz, aTo.xyz, fall) + q; vLocal = position; vSize = aForm.x; vN = n; vLife = vec4(k, age - aTo.w, gone, seed); gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

const FRAG = /* glsl */ `
uniform vec3 uSun, uSky, uSunDir, uLight; varying vec3 vLocal, vN, vWorld; varying vec4 vLife; varying float vSize;
${NOISE2}
float crack(vec2 p, float wide) { float d = abs(noise2(p) - .5), soft = fwidth(d); return smoothstep(wide + soft, wide * .3, d); }
void main() {
  float ang = atan(vLocal.x, vLocal.z + .8), r = length(vec2(vLocal.x, vLocal.z + .8)), seed = vLife.w, hot = exp(-max(vLife.y, 0.) * 1.5);
  vec2 uv = vec2(ang * 3., r * 4.) + seed, metre = vec2(ang + vLocal.y * .5, r + vLocal.y * 1.4) * vSize; float wear = fbm2(uv * 1.7);
  float crust = noise2(metre * vec2(5., 8.)) * .4 + noise2(metre * 2.) * .25 + wear * .45 - vLife.z * 1.15; // damar damar ufalanır
  if (vLife.z > 0. && crust < 0.) discard;
  float broad = noise2(vec2(metre.x * .8 + metre.y * .5, metre.y * 2.2) + seed), hair = noise2(vec2(metre.x * 2.2 + metre.y, metre.y * 13.) + seed), brush = broad * .6 + hair * .4; // geniş darbe, içinde kıl izi
  vec3 n = normalize(vN + (vec3(broad, hair, wear) - .5) * .55), eye = normalize(cameraPosition - vWorld); float sun = dot(n, uSunDir), lit = smoothstep(-.15, .75, sun + (brush - .5) * .5), rim = pow(1. - abs(dot(n, eye)), 2.5);
  vec3 stone = mix(vec3(.075, .055, .075), vec3(.25, .165, .15), smoothstep(.3, .72, brush)); stone = mix(stone, vec3(.56, .38, .27), smoothstep(.62, .95, lit * .75 + brush * .35));
  vec3 c = stone * (uSky * mix(vec3(1.1, .75, .55), vec3(.95, .95, .92), n.y * .5 + .5) + uSun * lit * .85) + mix(vec3(.30, .22, .5), uSun * .4, lit) * rim * .35;
  vec2 bent = metre + (vec2(noise2(metre * 1.9 + seed), noise2(metre * 1.9 - seed)) - .5) * 1.1; // kırık damar: önce eğilir, sonra incelip kopar
  float trunk = crack(bent * .62 + seed, .009), twig = crack(bent * 1.7 - seed, .011), alive = smoothstep(.42, .62, noise2(metre * .9 + seed * 1.3));
  c *= 1. - .45 * max(crack(bent * .62 + seed, .06), .6 * crack(bent * 1.7 - seed, .06)); // damarın oturduğu yarık
  float gold = max(trunk * smoothstep(.3, .5, noise2(metre * 2.3 - seed)), twig * alive * .8);
  c = mix(c, uLight * mix(.5, 2.4, hot) * (.5 + .8 * hair), gold);
  if (!gl_FrontFacing) c = vec3(.42, .12, .07) * (.5 + brush); // ufalanırken içi köz görünür
  c = mix(c, vec3(1.6, .5, .1) * (.5 + brush), smoothstep(0., .06, vLife.z) * smoothstep(.07, .0, crust));
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

const enum L { from, to, form }

export class Shards implements Part {
  readonly object: THREE.Mesh;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, light: THREE.ColorRepresentation = '#ff9f38') {
    this.lanes = new Lanes(slab(), ['aFrom', 'aTo', 'aForm'], capacity); const tone = (c = '#ffffff'): THREE.IUniform => ({ value: new THREE.Color(c) });
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uSun: tone(), uSky: tone(), uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: new THREE.Color(light) } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false;
  }

  add(s: ShardSpec): void { const l = this.lanes, i = l.next(); l.put(L.from, i, s.from.x, s.from.y, s.from.z, this.time + s.delay); l.put(L.to, i, s.to.x, s.to.y, s.to.z, s.fall); l.put(L.form, i, s.size, s.yaw, s.lean, s.stay); }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
