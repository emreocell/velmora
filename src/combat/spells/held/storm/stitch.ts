/** Gök dikişi: toprakta açılan yarığın iki yakasını örülü yıldırım ipliğinden kemerler bağlar; iplik gerilince kemerler iner, yarık kapanır. */
import * as THREE from 'three';
import type { Rng } from '../../../../contracts';
import type { Part } from '../../../../fx/lanes';
import { NOISE2 } from '../../../../fx/particles/glsl';

const STEPS = 72;
/** Kemer başına tel: iki kalın örgü, bir mürekkep, iki kopuk kıvılcım */
const STRANDS = [{ tone: 0, wide: 1, coil: 0.5, wild: 0.35 }, { tone: 1, wide: 0.8, coil: -0.5, wild: 0.35 }, { tone: 0, wide: 0.26, coil: 1, wild: 0.8 }, { tone: 1, wide: 0.2, coil: -1.2, wild: 1.15 }] as const;
const ROWS = 110, COLS = [-1, -0.62, -0.3, 0, 0.3, 0.62, 1] as const;
const HALO = 3.2;

const THREAD_VERT = /* glsl */ `
attribute vec3 iLeft, iRight; attribute vec4 iArc, iTel; // boy, doğuş, iniş, en | ton, tohum, örgü, dağınıklık
uniform float uTime, uDraw, uPull, uHeight; uniform vec3 uLean; varying vec4 vRib; varying vec4 vLife; varying float vThin;
${NOISE2}
float kink(float x) { float i = floor(x), f = fract(x); return mix(hash21(vec2(i, 3.7)), hash21(vec2(i + 1., 3.7)), f) - .5; }
vec3 thread(float u, float down, float taut) {
  float beat = floor(uTime * 14.), s = iTel.y, arch = pow(max(sin(3.14159 * u), 0.), mix(.62, .9, taut)), span = distance(iLeft, iRight), size = iArc.w; vec3 mid = (iLeft + iRight) * .5, l = mix(iLeft, mid, .8 * down), r = mix(iRight, mid, .8 * down), way = normalize(iRight - iLeft);
  vec3 p = mix(l, r, u) + vec3(0., arch * mix(iArc.x, .3 + iArc.x * .03, down) + .16 * down, 0.) + uLean * arch * iArc.x * .22 * (1. - down), out_ = normalize(vec3(way.x * (u - .5) * 2., .6 + arch, way.z * (u - .5) * 2.));
  float free = (1. - .85 * taut) * (1. - down) * smoothstep(0., .06, u) * smoothstep(1., .94, u), jag = iTel.w * size * free, turn = u * (span + iArc.x * 2.) / (size * 3.4) + iTel.y * .1;
  p += out_ * (cos(turn) * iTel.z * size * mix(1., .55, taut) * (1. - down)) + uLean * (sin(turn) * iTel.z * size);
  p += out_ * jag * (kink(u * 13. + s * 9.) * 3.4 + kink(u * 37. + s * 5. + beat * 7.) * 1.5) + uLean * jag * kink(u * 17. + s * 3. + beat * 3.) * 3.;
  return p;
}
void main() {
  float u = position.x, age = uTime - iArc.y, down = clamp((uTime - iArc.z) / .16, 0., 1.), taut = smoothstep(uPull - .25, uPull, uTime); down *= down;
  vec3 p = thread(u, down, taut), q = thread(min(u + .012, 1.012), down, taut), eye = cameraPosition - p; float away = length(eye); vec3 side = cross(normalize(q - p), eye / away); side /= max(length(side), .25);
  float w = iArc.w * mix(1., .4, down), pixel = away * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(w, pixel * 1.7); p += side * position.y * drawn * ${HALO.toFixed(1)} * .5; p.y += .06 * down;
  float arcLong = length(iRight - iLeft) + iArc.x * 1.6; vRib = vec4(position.y * ${HALO.toFixed(1)}, u * arcLong / max(iArc.w, .05), u, iTel.y); vLife = vec4(age / uDraw, down, taut, iTel.x); vThin = min(1., w / drawn) * smoothstep(1.2, 3.5, away) * step(0., age);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const THREAD_FRAG = /* glsl */ `
uniform float uFade, uCool, uPower; varying vec4 vRib, vLife; varying float vThin;
${NOISE2}
void main() {
  if (vRib.z > vLife.x) discard; float x = vRib.y, seed = vRib.w, tone = vLife.w, v = vRib.x + (noise2(vec2(x * .8 + seed, seed)) - .5) * .35, d = abs(v), hair = noise2(vec2(x * .35 - seed, v * 7.)), fine = noise2(vec2(x * 1.5 + seed, v * 3.));
  float tip = exp(-(vLife.x - vRib.z) * 5.) * step(vLife.x, 1.6), gone = 1. - uFade, body = smoothstep(1., .76, d + (fine - .5) * .5 + gone * 1.2 * (.4 + hair)), core = smoothstep(.62, .3, d + (hair - .5) * .7 + gone * .6 + .4 * uCool), lit = v > 0. ? 1. : .72;
  vec3 dark = mix(vec3(.62, .2, .03), vec3(.2, .06, .5), tone), mid = mix(vec3(1.25, .56, .1), vec3(.58, .27, 1.35), tone), hot = mix(vec3(1.8, 1.45, .82), vec3(1.5, 1.22, 2.), tone);
  vec3 c = mix(dark, mid, smoothstep(.95, .5, d + (fine - .5) * .5)) * lit; c = mix(c, hot, clamp(core + .5 * vLife.z * smoothstep(.8, .3, d) * (1. - vLife.y), 0., 1.)); c = mix(c, vec3(.05, .02, .07), smoothstep(.66, .86, d + (hair - .5) * .3) * .85 * (1. - tip)); c = mix(c, vec3(.42, .13, .05), .6 * uCool);
  float a = body * vThin, soft = pow(max(0., 1. - abs(vRib.x) / ${HALO.toFixed(1)}), 2.6) * .3 * uFade * vThin * (1. - uCool); if (a + soft < .003) discard;
  gl_FragColor = vec4(c * a * uPower * (1. + 1.3 * tip) + mix(vec3(1., .5, .14), vec3(.5, .22, 1.), tone) * soft * uPower * (1. - a), a * .96);
  #include <colorspace_fragment>
}`;
const GASH_VERT = /* glsl */ `
attribute vec4 aSide; // çizgiye dik yön (xz), sütun, çizgide yer
attribute vec3 aRun; // yarım en, açılış, kapanış
uniform float uTime; varying vec2 vAt; varying float vOpen, vHalf;
void main() { float open = smoothstep(0., .16, uTime - aRun.y) * (1. - smoothstep(0., .2, uTime - aRun.z)); vOpen = open; vHalf = aRun.x; vAt = aSide.zw; vec3 p = position; p.xz += aSide.xy * aSide.z * aRun.x * (.2 + .8 * open); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z -= .0006 * gl_Position.w; }`;
const GASH_FRAG = /* glsl */ `
uniform float uTime, uFade, uSeed; varying vec2 vAt; varying float vOpen, vHalf;
${NOISE2}
void main() {
  float y = vAt.y, rag = (noise2(vec2(y * .55, uSeed + sign(vAt.x) * 5.)) - .5) * .6 + (noise2(vec2(y * 2.3 + vAt.x * 2., uSeed - sign(vAt.x) * 9.)) - .5) * .3 + (noise2(vec2(y * 11., vAt.x * 9. + uSeed)) - .5) * .16, d = abs(vAt.x) + rag * .7 + .2, lip = (1. - d); if (vHalf < .01 || lip < 0.) discard;
  float deep = smoothstep(.0, .55, lip), flow = noise2(vec2(vAt.x * 5. + y * .3, y * .7 - uTime * 5.)), hair = noise2(vec2(vAt.x * 26. + flow * 4., y * 1.1 - uTime * 3.));
  float vein = smoothstep(.1, .0, abs(flow - .5)) * smoothstep(.3, .7, hair), core = smoothstep(.34, .0, abs(vAt.x + rag * .5) - .06 * hair); vec3 c = mix(vec3(.15, .06, .08), vec3(.05, .015, .14), deep); c = mix(c, vec3(.34, .12, .82), smoothstep(.4, .75, flow * .6 + hair * .4) * deep * .8);
  c = mix(c, vec3(.75, .4, 1.7), vein * deep); c = mix(c, vec3(1.7, 1.2, .62), core * core * (.55 + .6 * hair)); c = mix(c, vec3(1.3, .5, .14), smoothstep(.075, .02, abs(lip - .07)) * smoothstep(.35, .6, hair)); // dipte akkor, dudakta kopuk kor
  float seam = 1. - vOpen; c = mix(c, vec3(1.5, .85, .32), .7 * seam); float a = smoothstep(0., .05, lip) * smoothstep(0., .1, vOpen + smoothstep(.6, .75, lip) * uFade) * uFade; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

export interface Arc { left: THREE.Vector3; right: THREE.Vector3; tall: number; born: number; falls: number; width: number }
export interface Rift { x: number; y: number; z: number; sx: number; sz: number; half: number; opens: number; shuts: number; run: number }

export class Stitch implements Part {
  readonly object = new THREE.Group();
  /** Sağlamlık 1..0, soğuma 0..1, parlaklık */
  fade = 1; cool = 0; power = 1;
  private time = 0; private count = 0;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly threads = new THREE.InstancedBufferGeometry(); private readonly gash = new THREE.BufferGeometry();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly rift: Rift = { x: 0, y: 0, z: 0, sx: 0, sz: 0, half: 0, opens: 0, shuts: 0, run: 0 };
  constructor(private readonly arcs: number, private readonly strands: number) {
    const u = (value: unknown): THREE.IUniform => ({ value }), line: number[] = [], faces: number[] = [], n = arcs * strands;
    this.uniforms = { uTime: u(0), uDraw: u(0.12), uPull: u(9), uHeight: u(720), uLean: u(new THREE.Vector3()), uFade: u(1), uCool: u(0), uPower: u(1), uSeed: u(0) };
    for (let i = 0; i <= STEPS; i++) { line.push(i / STEPS, -1, 0, i / STEPS, 1, 0); if (i) { const q = i * 2; faces.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
    this.threads.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)).setIndex(faces); for (const [name, size] of [['iLeft', 3], ['iRight', 3], ['iArc', 4], ['iTel', 4]] as const) this.threads.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(n * size), size)); this.threads.instanceCount = 0;
    const cols = COLS.length, total = (ROWS + 1) * cols, sheet: number[] = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c + 1 < cols; c++) { const q = r * cols + c; sheet.push(q, q + 1, q + cols, q + cols, q + 1, q + cols + 1); }
    for (const [name, size] of [['position', 3], ['aSide', 4], ['aRun', 3]] as const) this.gash.setAttribute(name, new THREE.BufferAttribute(new Float32Array(total * size), size)); this.gash.setIndex(sheet);
    for (const [geometry, vertexShader, fragmentShader, order] of [[this.gash, GASH_VERT, GASH_FRAG, 3], [this.threads, THREAD_VERT, THREAD_FRAG, 18]] as const) {
      const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geometry, m); mesh.frustumCulled = false; mesh.renderOrder = order; this.materials.push(m); this.object.add(mesh);
      mesh.onBeforeRender = (r) => { this.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
    }
    this.object.visible = false;
  }
  /** Yeni dikiş; `lean` kemerlerin yattığı yön, `pull` ipliğin gerildiği an (sn). */
  begin(lean: THREE.Vector3, draw: number, pull: number, seed: number): void { const u = this.uniforms; u.uLean!.value.copy(lean); u.uDraw!.value = draw; u.uPull!.value = pull; u.uSeed!.value = (seed * 1.37) % 29; this.time = 0; this.count = 0; }
  arc(o: Arc, rng: Rng): void {
    const [l, r, a, t] = ['iLeft', 'iRight', 'iArc', 'iTel'].map((n) => this.threads.getAttribute(n) as THREE.InstancedBufferAttribute) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    for (let k = 0; k < this.strands && this.count < this.arcs * this.strands; k++, this.count++) { const s = STRANDS[k]!, i = this.count; l.setXYZ(i, o.left.x, o.left.y, o.left.z); r.setXYZ(i, o.right.x, o.right.y, o.right.z); a.setXYZW(i, o.tall * (1 + 0.03 * k), o.born + 0.012 * k, o.falls, o.width * s.wide); t.setXYZW(i, s.tone, rng.range(0, 20), s.coil / s.wide, s.wild / s.wide); }
  }
  /** Yarığı döşer; `at` 0..1 için satırı doldurur. */
  lay(at: (share: number, o: Rift) => void): void {
    const pos = this.gash.getAttribute('position'), side = this.gash.getAttribute('aSide'), run = this.gash.getAttribute('aRun'), o = this.rift;
    for (let r = 0, i = 0; r <= ROWS; r++) { at(r / ROWS, o); for (const c of COLS) { pos.setXYZ(i, o.x, o.y, o.z); side.setXYZW(i, o.sx, o.sz, c, o.run); run.setXYZ(i++, o.half, o.opens, o.shuts); } }
    this.threads.instanceCount = this.count; for (const g of [this.threads, this.gash]) for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).needsUpdate = true; this.object.visible = true;
  }
  update(dt: number): void { this.time += dt; const u = this.uniforms; u.uTime!.value = this.time; u.uFade!.value = this.fade; u.uCool!.value = this.cool; u.uPower!.value = this.power; }
  clear(): void { this.object.visible = false; this.time = this.cool = 0; this.fade = this.power = 1; }
  dispose(): void { this.object.removeFromParent(); this.threads.dispose(); this.gash.dispose(); for (const m of this.materials) m.dispose(); }
}
