/** Büyük, çanaklı, kıvrık yapraklar: alev çiçeği, buz nilüferi, buz dalgası, kuş tüyü. Gerçek 3B yüzey olduğundan yandan da görünür. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Lanes, template, type Air, type Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { FIRE_LEAF, GLASS_LEAF, ICE_LEAF } from './leaf-paint';

export interface PetalSpec {
  root: THREE.Vector3;
  /** Yaprağın çıktığı yön ve yatacağı yön; ikisi de birim, birbirine dik */ up: THREE.Vector3; out: THREE.Vector3;
  length: number; width: number;
  /** Dipte yatıklık, boyunca artan eğim, uçtaki ters kıvrım; radyan */ lean: number; bend: number; tip: number;
  /** Enine çanaklık */ cup: number;
  delay: number; grow: number; stay: number; fade: number;
  /** 0 koyu, 1 olağan, 1.5 ak */ heat: number;
}
export const petalSpec = (o: Partial<PetalSpec>): PetalSpec => template({
  root: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), out: new THREE.Vector3(1, 0, 0), length: 1, width: 0.4, lean: 0.4, bend: 0.8, tip: -0.6, cup: 0.35, delay: 0, grow: 0.3, stay: 0.6, fade: 0.6, heat: 1, ...o,
});

const VERT = /* glsl */ `
attribute vec4 aRoot, aUp, aOut, aBend, aLife; // kök+doğum | yön+boy | yatış+en | dip,eğim,uç,çanak | büyü,kal,sön,ısı
uniform float uTime, uSway; uniform mat4 uFrame;
varying vec4 vRun; varying vec4 vLeaf; varying vec3 vWorld, vNormal;
const int STEPS = 9;
void main() {
  float age = uTime - aRoot.w;
  if (age < 0. || age >= aLife.x + aLife.y + aLife.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = min(age / aLife.x, 1.), gone = clamp((age - aLife.x - aLife.y) / aLife.z, 0., 1.), seed = fract(dot(aRoot.xyz + aOut.xyz, vec3(1.7, 2.9, 4.3)) + aUp.w * .37) * 40.;
  float grown = 1. - pow(1. - g, 3.) + .22 * sin(g * 3.14159) * g, open = mix(.12, 1., smoothstep(0., 1.5, age / aLife.x)) + .05 * age;
  float s = position.x, len = aUp.w * mix(.08, 1., grown) * (1. + .12 * gone * uSway), a = 0.; vec3 U = mat3(uFrame) * aUp.xyz, O = mat3(uFrame) * aOut.xyz, p = (uFrame * vec4(aRoot.xyz, 1.)).xyz, t = U;
  for (int i = 0; i < STEPS; i++) {
    float x = s * (float(i) + .5) / float(STEPS); a = open * (aBend.x + aBend.y * x) + aBend.z * x * x * x * grown + uSway * x * .3 * sin(x * 5. - uTime * 5.5 + seed);
    t = U * cos(a) + O * sin(a); p += t * len * s / float(STEPS);
  }
  vec3 side = cross(U, O), n = O * cos(a) - U * sin(a);
  float w = aOut.w * mix(.3, 1., grown) * pow(s + .02, .7) * pow(1. - s, .95) * (1. - .45 * smoothstep(.6, .95, s)) * 2.1, v = position.y, ripple = sin(s * 9. + v * 2. - uTime * 4. * uSway + seed) * .1;
  p += side * v * w * .5 - n * (aBend.w * (v * v - .35) + ripple * v) * w * .5;
  vNormal = normalize(n + side * v * aBend.w * 1.6); vWorld = p; vRun = vec4(s, v, gone, seed); vLeaf = vec4(aUp.w / aOut.w, aLife.w, g, min(age, 9.));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const PAINT = { fire: FIRE_LEAF, feather: `#define FEATHER\n${FIRE_LEAF}`, ice: ICE_LEAF, glass: GLASS_LEAF } as const;
export type LeafKind = keyof typeof PAINT;

const LONG = 26;
const ACROSS = 6;
/** x 0..1 boy, y -1..1 en */
const leafGeometry = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= LONG; i++) for (let j = 0; j <= ACROSS; j++) {
    pos.push(i / LONG, (j / ACROSS) * 2 - 1, 0); if (i < LONG && j < ACROSS) { const o = i * (ACROSS + 1) + j, q = o + ACROSS + 1; idx.push(o, o + 1, q, q, o + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
};

const enum L { root, up, out, bend, life }
const ORDER = { fire: 13, feather: 13, ice: 12, glass: 12 } as const;

// İki çatlak katının ortak hücre merkezleri. Negatif kenar ve komşular için pay bırak.
const CELL_SIDE = 192, CELL_PAD = 8;
interface Cells { target: THREE.WebGLRenderTarget; users: number }
const cached = new WeakMap<THREE.WebGLRenderer, Cells>();
function iceCells(renderer: THREE.WebGLRenderer): Cells {
  const shared = cached.get(renderer);
  if (shared) { shared.users++; return shared; }
  const target = new THREE.WebGLRenderTarget(CELL_SIDE, CELL_SIDE, {
    depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${NOISE2} void main() { gl_FragColor = vec4(hash22(floor(gl_FragCoord.xy) - ${CELL_PAD}.), 0., 1.); }`,
  });
  const quad = new FullScreenQuad(material), previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(previous);
  quad.dispose(); material.dispose();
  const cells = { target, users: 1 };
  cached.set(renderer, cells);
  return cells;
}

export class Petals implements Part {
  readonly object: THREE.Mesh;
  /** Bütün yaprakları taşıyan çerçeve: uçan kuşun tüyleri bununla yürür */
  readonly frame = new THREE.Matrix4();
  /** Çınlama: yaprakların kendi ışığına eklenir */
  flash = 0;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  private readonly cells: Cells | null;

  constructor(capacity: number, kind: LeafKind, order = ORDER[kind], private readonly renderer?: THREE.WebGLRenderer) {
    this.cells = kind === 'ice' && renderer ? iceCells(renderer) : null;
    this.lanes = new Lanes(leafGeometry(), ['aRoot', 'aUp', 'aOut', 'aBend', 'aLife'], capacity); const fire = kind === 'fire' || kind === 'feather';
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: NOISE2 + PAINT[kind], transparent: true, premultipliedAlpha: true, depthWrite: fire, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uSway: { value: fire ? 1 : 0 }, uFlash: { value: 0 }, uFrame: { value: this.frame }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    if (this.cells) { this.material.defines.ICE_CELLS = CELL_PAD; this.material.uniforms.uCells = { value: this.cells.target.texture }; }
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = order;
  }

  add(s: PetalSpec): void {
    this.lanes.span.add(this.time + s.delay, s.grow + s.stay + s.fade);
    const l = this.lanes, i = l.next();
    l.put(L.root, i, s.root.x, s.root.y, s.root.z, this.time + s.delay); l.put(L.up, i, s.up.x, s.up.y, s.up.z, s.length); l.put(L.out, i, s.out.x, s.out.y, s.out.z, s.width);
    l.put(L.bend, i, s.lean, s.bend, s.tip, s.cup); l.put(L.life, i, s.grow, s.stay, s.fade, s.heat);
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); const u = this.material.uniforms; u.uTime!.value = this.time; u.uFlash!.value = this.flash; this.lanes.flush(); }
  clear(): void { this.time = this.flash = 0; this.frame.identity(); this.lanes.clear(); }
  dispose(): void {
    this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose();
    if (this.cells && this.renderer && --this.cells.users === 0) { this.cells.target.dispose(); cached.delete(this.renderer); }
  }
}
