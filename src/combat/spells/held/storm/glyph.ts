/** Göğe yıldırımla yazılan dev yazı: vuruş vuruş açılır, bitince hedefin üstüne devrilir, yere kor mühür diye basılır ve çizgilerinden ışık duvarı kalkar. */
import * as THREE from 'three';
import type { Part } from '../../../../fx/lanes';
import { NOISE2 } from '../../../../fx/particles/glsl';

const STEPS = 34;
const LAYERS = 5;
/** Şeridin vuruştan taşan payı: kuru kenar ve hale için yer */
const BOLD = 2.5;
/** Vuruş: denetim noktaları (x,y çiftleri, birim düzlem), en, yazılış aralığı (0..1), ton (0 altın, 1 mor) */
interface Stroke { path: readonly number[]; width: number; from: number; to: number; tone: number }
const STROKES: readonly Stroke[] = [
  { path: [-0.98, 0.5, -1.02, -0.12, -0.62, -0.66, 0, -0.7, 0.66, -0.66, 1.0, -0.1, 0.94, 0.44], width: 0.2, from: 0, to: 0.3, tone: 0 }, // büyük çanak
  { path: [0.94, 0.44, 0.9, 0.78, 0.56, 0.8, 0.52, 0.5, 0.5, 0.3, 0.7, 0.24, 0.74, 0.4], width: 0.13, from: 0.3, to: 0.42, tone: 0 }, // sağ kıvrım
  { path: [-0.98, 0.5, -0.92, 0.86, -0.6, 0.94, -0.42, 0.72], width: 0.12, from: 0.44, to: 0.52, tone: 0.2 }, // sol kanca
  { path: [-0.62, 0.02, -0.2, 0.16, 0.12, -0.08, 0.52, 0.06], width: 0.15, from: 0.54, to: 0.66, tone: 0 }, // dalgalı kuşak
  { path: [-0.02, -0.02, -0.12, 0.36, -0.36, 0.4, -0.24, 0.92], width: 0.12, from: 0.68, to: 0.76, tone: 0.1 }, // sol dal
  { path: [0.02, 0.12, 0.08, 0.42, 0.3, 0.52, 0.2, 1.06], width: 0.11, from: 0.77, to: 0.84, tone: 0.1 }, // sağ dal
  { path: [-0.5, -0.98, -0.42, -0.9, -0.36, -0.86, -0.24, -0.84], width: 0.12, from: 0.86, to: 0.9, tone: 0 }, { path: [0.22, -0.86, 0.34, -0.88, 0.42, -0.92, 0.52, -1.02], width: 0.12, from: 0.91, to: 0.95, tone: 0 }, // iki kısa çizgi
  { path: [-1.14, 0.7, -1.62, -0.36, -0.94, -1.36, 0.1, -1.3], width: 0.035, from: 0.1, to: 0.5, tone: 1 }, { path: [1.16, -0.66, 1.62, 0.3, 0.98, 1.3, 0.06, 1.34], width: 0.035, from: 0.3, to: 0.7, tone: 1 }, { path: [-0.94, 1, -0.66, 1.22, -0.4, 1.3, -0.14, 1.34], width: 0.03, from: 0.6, to: 0.8, tone: 1 }, // kırık çember
];
/** Son çizgi: gökten inip yazıyı bitirir */
export const STEM: Stroke = { path: [0, 1.7, 0.03, 0.8, -0.03, -0.4, 0, -1.55], width: 0.24, from: 1, to: 1.12, tone: 0 };

const PLACE = /* glsl */ `
attribute vec3 aAt; attribute vec4 aInk; attribute vec2 aMark; attribute float aLand; // düzlemdeki yer ve en | yanda, boyda, yazılış, ton | tohum, boy | yer yüksekliği
uniform vec3 uFoot, uRight, uAway; uniform float uSize, uFall, uLand, uTime; varying vec4 vInk; varying vec3 vMark;
vec3 seat(vec2 q) { float s = sin(uFall), c = cos(uFall); vec3 p = uFoot + uRight * q.x * uSize + (vec3(0., 1., 0.) * c - uAway * s) * (q.y + 1.) * uSize; p.y = mix(p.y, aLand + .16, uLand); return p; }`;
const INK_VERT = /* glsl */ `${PLACE}
attribute float aLayer; uniform float uFront; varying float vLayer;
void main() { vInk = aInk; vMark = vec3(aMark, length(aAt.xy)); vLayer = aLayer; vec3 p = seat(aAt.xy); p += uAway * aLayer * .05 * uSize * (1. - uLand) * cos(uFall); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_Position.z -= .0012 * uLand * gl_Position.w;
  if (uFront > 0.) { vec4 near = projectionMatrix * vec4(0., 0., max(v.z, -uFront), 1.); gl_Position.z = near.z / near.w * gl_Position.w; } }`;
/** Fırça vuruşu: akkor omurga, kopuk kuru kenar, mor taşma; yerde kora, sonra kömüre döner */
const INK_FRAG = /* glsl */ `
uniform float uWrite, uFade, uTime, uPower, uCool, uThin, uLand, uSeed; varying vec4 vInk; varying vec3 vMark; varying float vLayer;
${NOISE2}
void main() {
  float x = vMark.y, s = vMark.x + uSeed, side = vInk.x, late = uWrite - vInk.z; if (late < 0.) discard; bool back = vLayer > .5;
  float flash = floor(uTime * 16.), kink = (noise2(vec2(x * 5. + s, 1.)) - .5) * .22 + (noise2(vec2(x * 4. + s, flash)) - .5) * .12 * (1. - uLand), v = side * 1.7 + kink, d = abs(v) * mix(2.6, 1., smoothstep(0., .03, late)), hair = noise2(vec2(x * 1.1 + s, v * 8.)), fine = noise2(vec2(x * 2.3 - s, v * 17.)), dry = smoothstep(.45, 1., vInk.y) * .5 + .12, gone = 1. - uFade;
  float edge = d + (hair - .5) * (.3 + dry) + (fine - .5) * .3 + gone * 1.3 * (.3 + hair), body = smoothstep(1., .8, edge), core = smoothstep(.5, .1, abs(v - .12) + (hair - .5) * .7 + (fine - .5) * .3 + uThin * .4 + gone * .5), tip = exp(-late * 26.), beat = noise2(vec2(x * 3. - uTime * 5., s));
  vec3 dark = mix(vec3(.5, .15, .04), vec3(.16, .05, .42), vInk.w), mid = mix(mix(vec3(1.3, .5, .1), vec3(1.2, .74, .24), smoothstep(-.6, .5, v)), vec3(.6, .3, 1.4), vInk.w), hot = mix(vec3(1.85, 1.5, .86), vec3(1.5, 1.25, 2.), vInk.w);
  vec3 c = mix(dark, mid, smoothstep(.98, .6, edge)); c = mix(c, hot, core * (.72 + .5 * beat)); c = mix(c, vec3(.07, .025, .12), smoothstep(.72, .92, edge) * smoothstep(.42, .55, noise2(vec2(x * 1.3 + s, sign(v) * 3.))) * .85); c = mix(c, hot * 1.15, tip);
  vec3 ember = mix(vec3(.07, .03, .035), vec3(1.25, .36, .06), smoothstep(.42 + .5 * uCool, .62 + .5 * uCool, hair * .6 + fine * .4 + core * .2)); c = mix(c, ember, uLand * smoothstep(0., .5, uCool));
  float a = body * mix(1., .55, uThin), soft = pow(max(0., 1. - abs(side)), 2.4) * .42 * uFade * (1. - uCool) * (1. - .6 * uThin); vec3 haze = mix(vec3(.62, .26, 1.1), vec3(1., .5, .16), smoothstep(.2, .7, 1. - abs(side)));
  if (back) { a *= .5; c = mix(vec3(.24, .09, .6), vec3(.6, .32, 1.3), core); soft *= .4; }
  if (a + soft < .004) discard; gl_FragColor = vec4((c * a + haze * soft * (1. - a)) * uPower, a * .97);
  #include <colorspace_fragment>
}`;
const WALL_VERT = /* glsl */ `${PLACE}
attribute float aRise; uniform float uWall; varying float vRise;
void main() { vInk = aInk; vMark = vec3(aMark, length(aAt.xy)); vRise = aRise; vec3 p = seat(aAt.xy); float high = uWall * (.5 + .9 * fract(sin(aMark.x * 7.7) * 91.)); p.y += aRise * high - .2; p.xz += (uRight.xz * aAt.x - uAway.xz * aAt.y) * aRise * aRise * .16 * uSize; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const WALL_FRAG = /* glsl */ `
uniform float uGlow, uTime, uSeed; varying vec4 vInk; varying vec3 vMark; varying float vRise;
${NOISE2}
void main() {
  float x = vMark.y, s = vMark.x + uSeed, flow = noise2(vec2(x * 3.2 + s, vRise * 1.4 - uTime * 2.4)), hair = noise2(vec2(x * 17. + s + vRise * 1.2, vRise * 1.1 - uTime * 3.6)), tall = flow * .75 + hair * .4, lick = smoothstep(tall + .08, tall - .32, vRise), a = lick * (.3 + .7 * smoothstep(.35, .7, hair)) * uGlow * pow(max(0., 1. - vRise), .7); // kenar örneklemesi 1'i aşabilir
  if (a < .004) discard; vec3 c = mix(vec3(1.7, 1.1, .46), vec3(.62, .28, 1.3), smoothstep(.12, .62, vRise + (hair - .5) * .3)); c = mix(c, vec3(1.9, 1.6, 1.1), smoothstep(.22, 0., vRise)); gl_FragColor = vec4(c * a, a * .5);
  #include <colorspace_fragment>
}`;

/** Üçlü denetim noktalı eğri zinciri; `t` 0..1 boyunca yer ve yön */
const follow = (path: readonly number[], t: number, o: { x: number; y: number; dx: number; dy: number }): void => {
  const n = (path.length / 2 - 1) / 3, i = Math.min(n - 1, Math.floor(t * n)), k = t * n - i, m = 1 - k, q = (j: number, a: number): number => path[(i * 3 + j) * 2 + a]!;
  const at = (a: number): number => m * m * m * q(0, a) + 3 * m * m * k * q(1, a) + 3 * m * k * k * q(2, a) + k * k * k * q(3, a), way = (a: number): number => m * m * (q(1, a) - q(0, a)) + 2 * m * k * (q(2, a) - q(1, a)) + k * k * (q(3, a) - q(2, a)); o.x = at(0); o.y = at(1); const dx = way(0), dy = way(1), l = Math.hypot(dx, dy) || 1; o.dx = dx / l; o.dy = dy / l;
};
const o = { x: 0, y: 0, dx: 0, dy: 0 };
/** Fırçanın baskısı: ince girer, karnı kalın, kuyruğu savrulur */
const press = (t: number): number => (0.35 + 0.65 * Math.min(1, t * 6)) * (1 - 0.72 * Math.max(0, (t - 0.72) / 0.28) ** 1.6) * (0.86 + 0.14 * Math.sin(t * 9));

export class Glyph implements Part {
  readonly object = new THREE.Group();
  /** Yazılış 0..1,12; devrilme açısı (rad); yere oturma 0..1; sağlamlık; parlaklık; soğuma; incelme; duvarın boyu (m) ve ışığı */
  write = 0; fall = 0; land = 0; fade = 1; power = 1; cool = 0; thin = 0; wall = 0; glow = 0;
  /** Sıfırdan büyükse yazı gözden bu kadar ötedeki her şeyin önüne geçer: dibindeki ağacın yaprakları arasından yanar, m */
  front = 0;
  readonly foot = new THREE.Vector3(); private readonly right = new THREE.Vector3(); private readonly away = new THREE.Vector3(); size = 1;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly ink = new THREE.BufferGeometry(); private readonly curtain = new THREE.BufferGeometry(); private readonly materials: THREE.ShaderMaterial[] = [];
  constructor(rich: boolean) {
    const u = (value: unknown): THREE.IUniform => ({ value }); this.uniforms = { uFoot: u(this.foot), uRight: u(this.right), uAway: u(this.away) }; for (const k of ['uSize', 'uFall', 'uLand', 'uTime', 'uWrite', 'uFade', 'uPower', 'uCool', 'uThin', 'uSeed', 'uWall', 'uGlow', 'uFront']) this.uniforms[k] = u(0);
    this.build(this.ink, rich ? [1, 0] : [0], true); this.build(this.curtain, [0], false);
    for (const [geometry, vertexShader, fragmentShader, order] of [[this.ink, INK_VERT, INK_FRAG, 17], [this.curtain, WALL_VERT, WALL_FRAG, 16]] as const) { const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geometry, m); mesh.frustumCulled = false; mesh.renderOrder = order; this.materials.push(m); this.object.add(mesh); }
    this.object.visible = false;
  }
  private build(g: THREE.BufferGeometry, layers: readonly number[], flat: boolean): void {
    const at: number[] = [], ink: number[] = [], mark: number[] = [], extra: number[] = [], faces: number[] = [], across = flat ? LAYERS : 2;
    for (const layer of layers) for (const [k, s] of [...STROKES, STEM].entries()) {
      if (!flat && s.tone === 1) continue; let far = 0, px = s.path[0]!, py = s.path[1]!;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS; follow(s.path, t, o); far += Math.hypot(o.x - px, o.y - py); px = o.x; py = o.y; const w = s.width * press(t) * BOLD;
        for (let c = 0; c < across; c++) { const v = flat ? (c / (across - 1)) * 2 - 1 : 0; at.push(o.x - o.dy * v * w * 0.5, o.y + o.dx * v * w * 0.5, 0); ink.push(v, t, s.from + (s.to - s.from) * t, s.tone); mark.push(k * 3.7, far * 6); extra.push(flat ? layer : c); }
        if (i) for (let c = 0; c + 1 < across; c++) { const q = at.length / 3 - across * 2 + c; faces.push(q, q + 1, q + across, q + across, q + 1, q + across + 1); }
      }
    }
    for (const [name, data, n] of [['position', at, 3], ['aAt', at, 3], ['aInk', ink, 4], ['aMark', mark, 2], [flat ? 'aLayer' : 'aRise', extra, 1], ['aLand', new Array<number>(at.length / 3).fill(0), 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n)); g.setIndex(faces);
  }
  /** Ayağı `foot`ta, yüzü `-away` yönünde diker; `ground` devrilince oturacağı yüksekliği verir. */
  place(foot: THREE.Vector3, right: THREE.Vector3, away: THREE.Vector3, size: number, seed: number): void { this.foot.copy(foot); this.right.copy(right); this.away.copy(away); this.size = size; const u = this.uniforms; u.uSize!.value = size; u.uSeed!.value = (seed * 0.77) % 17; u.uTime!.value = 0; this.object.visible = true; }
  /** Devrildiğinde kaplayacağı toprağın biçimi */
  drape(foot: THREE.Vector3, size: number, ground: (x: number, z: number) => number): void { for (const g of [this.ink, this.curtain]) { const at = g.getAttribute('aAt'), land = g.getAttribute('aLand') as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) { const x = at.getX(i) * size, y = (at.getY(i) + 1) * size; land.setX(i, ground(foot.x + this.right.x * x - this.away.x * y, foot.z + this.right.z * x - this.away.z * y)); } land.needsUpdate = true; } }
  /** Yazan ucun havadaki yeri; hiçbir vuruşun içinde değilse `null`. */
  pen(write: number, out: THREE.Vector3): THREE.Vector3 | null { for (const s of STROKES) if (s.tone < 1 && write >= s.from && write <= s.to) { follow(s.path, (write - s.from) / (s.to - s.from), o); return this.seat(o.x, o.y, out); } return null; }
  /** Birim düzlemdeki noktanın dünyadaki yeri, o anki devrilişle */
  seat(x: number, y: number, out: THREE.Vector3): THREE.Vector3 { const up = (y + 1) * this.size, s = Math.sin(this.fall); out.copy(this.foot).addScaledVector(this.right, x * this.size).addScaledVector(this.away, -s * up); out.y += Math.cos(this.fall) * up; return out; }
  /** Yazının üstünde gezen nokta: `share` 0..1 vuruşlar boyunca */
  along(share: number, out: THREE.Vector3): THREE.Vector3 { const k = Math.min(0.9999, share) * 8, s = STROKES[Math.floor(k)]!; follow(s.path, k % 1, o); return this.seat(o.x, o.y, out); }
  update(dt: number): void { const u = this.uniforms; u.uTime!.value += dt; u.uSize!.value = this.size; u.uWrite!.value = this.write; u.uFall!.value = this.fall; u.uLand!.value = this.land; u.uFade!.value = this.fade; u.uPower!.value = this.power; u.uCool!.value = this.cool; u.uThin!.value = this.thin; u.uWall!.value = this.wall; u.uGlow!.value = this.glow; u.uFront!.value = this.front; this.object.children[1]!.visible = this.glow > 0.01; }
  clear(): void { this.object.visible = false; this.write = this.fall = this.land = this.cool = this.thin = this.wall = this.glow = this.front = 0; this.fade = this.power = 1; }
  dispose(): void { this.object.removeFromParent(); this.ink.dispose(); this.curtain.dispose(); for (const m of this.materials) m.dispose(); }
}
