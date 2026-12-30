/** Boyanmış şimşek: ak çekirdek, altın ya da mor gövde, kopuk mürekkep kenar, yumuşak ışık payı. Gövdeden çatallanan ağaç ya da iki nokta arası kırık hat. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

const VERT = /* glsl */ `
attribute vec3 aTan; attribute vec4 aRib, aTint; // yan, en, açılma sırası, boy | ton, tohum, uçtaki incelme, soluk
uniform float uHeight, uWide; varying vec4 vRib; varying vec3 vTint; varying float vThin;
void main() {
  vec3 p = position, eye = cameraPosition - p; float away = length(eye); vec3 side = cross(normalize(aTan), eye / away); side /= max(length(side), .2);
  float w = aRib.y * uWide, pixel = away * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(w, pixel * 1.6); p += side * aRib.x * drawn * ${'HALO'} * .5;
  vRib = vec4(aRib.x * ${'HALO'}, aRib.w, aRib.z, aTint.y); vTint = vec3(aTint.x, aTint.z, aTint.w); vThin = min(1., w / drawn) * smoothstep(.8, 2.6, away); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const HALO_WIDTH = '3.4';
const FRAG = /* glsl */ `
uniform float uReveal, uFade, uPower, uTime; varying vec4 vRib; varying vec3 vTint; varying float vThin;
${NOISE2}
void main() {
  if (vRib.z > uReveal) discard;
  float x = vRib.y, seed = vRib.w, jitter = noise2(vec2(x * .7 + seed, seed)) - .5, v = vRib.x + jitter * .4, d = abs(v), fine = noise2(vec2(x * 1.7 + seed, v * 3. + seed)), hair = noise2(vec2(x * .5 - seed, v * 9.));
  float gone = 1. - uFade, tip = exp(-(uReveal - vRib.z) * 22.) * step(uReveal, .995), body = smoothstep(1., .78, d + (fine - .5) * .55 + gone * 1.1 * (.5 + hair)), core = smoothstep(.56, .3, d + (hair - .5) * .6 + gone * .5);
  vec3 dark = mix(vec3(.72, .26, .04), vec3(.24, .08, .58), vTint.x), mid = mix(vec3(1.2, .52, .08), vec3(.55, .26, 1.3), vTint.x), hot = mix(vec3(1.75, 1.42, .78), vec3(1.5, 1.25, 2.), vTint.x);
  vec3 c = mix(dark, mid, smoothstep(.95, .55, d + (fine - .5) * .5)); c = mix(c, hot, core); float ink = smoothstep(.6, .82, d + (hair - .5) * .3) * smoothstep(.5, .56, noise2(vec2(x * .22 + seed * 2., sign(v) * 4.))); c = mix(c, vec3(.05, .025, .06), ink * .9 * (1. - tip));
  float a = body * vThin * vTint.z, soft = pow(max(0., 1. - abs(vRib.x) / ${HALO_WIDTH}), 2.6) * .34 * uFade * vThin * vTint.z * vTint.y; if (a + soft < .003) discard;
  gl_FragColor = vec4(c * a * uPower * (1. + tip * 1.5) + mix(vec3(1., .5, .14), vec3(.5, .22, 1.), vTint.x) * soft * uPower * (1. - a), a * .96);
  #include <colorspace_fragment>
}`;
const ORDER = 18;
const STEPS_MAX = 40;
const FORKS = 6;

export interface TreeShape { long: number; width: number; /** Çatal sayısı */ levels: number; /** Çatalın açıklığı, rad */ spread: number; /** Yön kırılması */ rough: number; /** Mor dal olasılığı */ violet: number }
export interface LineShape { width: number; end: number; rough: number; tone: number; from?: number; to?: number; /** Soluk teller */ alpha?: number }

export class LightTree implements Part {
  readonly object: THREE.Mesh;
  /** Açılma 0..1, sağlamlık 1..0, parlaklık, kalınlık */
  reveal = 0; fade = 1; power = 1; wide = 1;
  private count = 0; private indices = 0; private time = 0;
  private readonly pos: THREE.BufferAttribute; private readonly tan: THREE.BufferAttribute; private readonly rib: THREE.BufferAttribute; private readonly tint: THREE.BufferAttribute; private readonly idx: THREE.BufferAttribute;
  private readonly u = { uHeight: { value: 720 }, uWide: { value: 1 }, uReveal: { value: 0 }, uFade: { value: 1 }, uPower: { value: 1 }, uTime: { value: 0 } };
  private readonly walk = new Float32Array((STEPS_MAX + 1) * 3);
  private readonly material: THREE.ShaderMaterial;
  constructor(private readonly points = 1500) {
    const make = (n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(points * 2 * n), n).setUsage(THREE.DynamicDrawUsage); const g = new THREE.BufferGeometry();
    this.pos = make(3); this.tan = make(3); this.rib = make(4); this.tint = make(4); this.idx = new THREE.BufferAttribute(new Uint16Array(points * 6), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos).setAttribute('aTan', this.tan).setAttribute('aRib', this.rib).setAttribute('aTint', this.tint).setIndex(this.idx); g.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT.replaceAll('HALO', HALO_WIDTH), fragmentShader: FRAG, uniforms: this.u, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide });
    this.object = new THREE.Mesh(g, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER; this.object.visible = false;
    this.object.onBeforeRender = (r) => { this.u.uHeight.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }
  /** Yeni çizim: eski hatlar silinir. */
  begin(): void { this.count = this.indices = 0; }
  /** Yazılanı ekran kartına gönderir. */
  commit(): void { this.object.geometry.setDrawRange(0, this.indices); for (const a of [this.pos, this.tan, this.rib, this.tint, this.idx]) { a.clearUpdateRanges(); a.addUpdateRange(0, a === this.idx ? this.indices : this.count * 2 * a.itemSize); a.needsUpdate = true; } }

  /** İki nokta arası kırık hat. */
  line(a: THREE.Vector3, b: THREE.Vector3, s: LineShape, rng: Rng): void {
    const w = this.walk, n = 32, span = a.distanceTo(b); w.set([a.x, a.y, a.z]); w.set([b.x, b.y, b.z], n * 3); let amp = span * s.rough;
    for (let step = n; step > 1; step >>= 1, amp *= 0.55) for (let i = step >> 1; i < n; i += step) for (let k = 0; k < 3; k++) w[i * 3 + k] = (w[(i - (step >> 1)) * 3 + k]! + w[(i + (step >> 1)) * 3 + k]!) / 2 + rng.range(-1, 1) * amp;
    this.ribbon(n, s.width, s.end, s.from ?? 0, s.to ?? 1, s.tone, rng.range(0, 40), s.alpha ?? 1);
  }
  /** Kökten yukarı çatallanan ağaç; `way` birim. */
  tree(root: THREE.Vector3, way: THREE.Vector3, s: TreeShape, rng: Rng): void { this.bough(root.x, root.y, root.z, way.x, way.y, way.z, s.long, s.width, 0, 0, s, 0, rng); }

  private bough(x: number, y: number, z: number, dx: number, dy: number, dz: number, long: number, width: number, level: number, born: number, s: TreeShape, tone: number, rng: Rng): void {
    const n = Math.max(5, Math.min(STEPS_MAX, Math.round(long / Math.max(0.16, width * 0.8)))), step = long / n, w = this.walk, last = level >= s.levels, end = born + (1 - born) * (last ? 1 : 0.42); let vx = 0, vy = 0, vz = 0;
    for (let i = 0; i <= n; i++) {
      w[i * 3] = x; w[i * 3 + 1] = y; w[i * 3 + 2] = z; if (i === n) break;
      if (i % 2 === 0) { vx = rng.range(-1, 1) * s.rough; vy = rng.range(-1, 1) * s.rough * 0.7; vz = rng.range(-1, 1) * s.rough; } dx += vx * 0.45; dy += vy * 0.45 + 0.03; dz += vz * 0.45; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      x += (dx + vx) * step; y += (dy + vy) * step; z += (dz + vz) * step;
    }
    this.ribbon(n, width, last ? 0 : width * 0.72, born, end, tone, rng.range(0, 40), 1); if (last) return;
    const turn = rng.range(0, Math.PI * 2), kids = Math.min(FORKS, level === 0 ? 4 : rng.next() < 0.45 ? 3 : 2);
    for (let i = 0; i < kids; i++) { // uçtan ve gövdenin ortasından
      const back = i < 2 ? 0 : Math.round(n * rng.range(0.25, 0.6)), at = (n - back) * 3, spin = turn + (i / kids) * Math.PI * 2 + rng.range(-0.5, 0.5), open = s.spread * (i === 0 ? 0.45 : rng.range(0.8, 1.25)), c = Math.cos(open), e = Math.sin(open);
      let ux = Math.cos(spin), uy = 0, uz = Math.sin(spin); const dot = ux * dx + uz * dz; ux -= dot * dx; uy -= dot * dy; uz -= dot * dz; const l = Math.hypot(ux, uy, uz) || 1;
      this.kid(at, dx * c + (ux / l) * e, dy * c + (uy / l) * e, dz * c + (uz / l) * e, long * rng.range(0.62, 0.95) * (i < 2 ? 1 : 0.7), width * (i === 0 ? 0.72 : rng.range(0.42, 0.62)), level + (i < 2 ? 1 : 2), born + (end - born) * (1 - back / n), s, rng.next() < s.violet && level > 0 ? 1 : tone, rng, i === kids - 1);
    }
  }
  /** Alt dal `walk` belleğini ezer; çatal yerleri önce alınır. */
  private readonly queue: number[][] = [];
  private kid(at: number, dx: number, dy: number, dz: number, long: number, width: number, level: number, born: number, s: TreeShape, tone: number, rng: Rng, flush: boolean): void {
    this.queue.push([this.walk[at]!, this.walk[at + 1]!, this.walk[at + 2]!, dx, dy, dz, long, width, level, born, tone]); if (!flush) return;
    for (const k of this.queue.splice(0)) this.bough(k[0]!, k[1]!, k[2]!, k[3]!, k[4]!, k[5]!, k[6]!, k[7]!, k[8]!, k[9]!, s, k[10]!, rng);
  }
  private ribbon(n: number, w0: number, w1: number, t0: number, t1: number, tone: number, seed: number, alpha: number): void {
    if (this.count + n + 1 > this.points) return; const w = this.walk, first = this.count; let far = 0;
    for (let i = 0; i <= n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n, i + 1) * 3, o = i * 3, s = i / n, width = w0 + (w1 - w0) * s; if (i) far += Math.hypot(w[o]! - w[o - 3]!, w[o + 1]! - w[o - 2]!, w[o + 2]! - w[o - 1]!);
      for (let k = -1; k < 2; k += 2) { const v = this.count * 2 + (k + 1) / 2; this.pos.setXYZ(v, w[o]!, w[o + 1]!, w[o + 2]!); this.tan.setXYZ(v, w[b]! - w[a]!, w[b + 1]! - w[a + 1]!, w[b + 2]! - w[a + 2]!); this.rib.setXYZW(v, k, width, t0 + (t1 - t0) * s, far / Math.max(w0, 0.05)); this.tint.setXYZW(v, tone, seed, w1 === 0 ? 1 - s * s : 1, alpha); }
      this.count++; if (i) { const q = (first + i - 1) * 2; for (const j of [0, 1, 2, 2, 1, 3]) this.idx.setX(this.indices++, q + j); }
    }
  }

  update(dt: number): void { this.time += dt; const u = this.u; u.uTime.value = this.time; u.uReveal.value = this.reveal; u.uFade.value = this.fade; u.uPower.value = this.power; u.uWide.value = this.wide; this.object.visible = this.reveal > 0 && this.fade > 0.01 && this.power > 0.01; }
  clear(): void { this.reveal = this.time = 0; this.fade = this.power = this.wide = 1; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
