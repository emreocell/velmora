import * as THREE from 'three';
import type { Rng } from '../contracts';
import { AirPaint } from '../fx/flight';
import { airs } from '../fx/flight/airs';
import { Furrow } from './furrow';
import { clamp, lerp, smooth } from './maths';

const PUFFS = 360;
const RIBBON = 84;
const RIBBON_STEP = 1 / 60;
/** Uçuş basamağına göre asa izi: boyu (nokta), eni ve parlaklığının payı, ikinci iplik, saniyede dökülen yıldız. */
const TRAILS = [
  { length: 34, width: 1, light: 1, braid: 0, stars: 0 }, { length: 50, width: 2.2, light: 1.7, braid: 0, stars: 0 },
  { length: 64, width: 4.2, light: 2, braid: 1, stars: 0 }, { length: RIBBON, width: 5.2, light: 2.3, braid: 1, stars: 34 },
] as const;
/** Yıldız asanın bu kadar çevresine dökülür, m, ve hızın bu payını taşır. */
const SHED = { spread: 0.5, lift: 0.35, carry: 0.25, size: 0.6 };
/** Hız çizgileri hız payının bu kadarından sonra belirir. */
const STREAK_FROM = 0.2;
/** Işığı sönen asanın hava boyasında kalan hızı. */
const FAINT = 0.45;
/** Bulut denizinin üstünde yarık bu yükseklikten başlar, bu kadar yakında tamdır, m. */
const CLOUD_FROM = 11, CLOUD_FULL = 3;
/** Havada doğan topağın zemini yoktur. */
const NO_FLOOR = -1e4;

const KIND = { dust: 0, grass: 1, spray: 2, /** Bulut topağı: toz gibi asılı kalır, su gibi beyazdır. */ mist: 3, /** Dört uçlu ışık. */ star: 4 } as const;
export type PuffKind = keyof typeof KIND;

/** Ayak, iniş ve yer yakın uçuş tozu; asanın ışık şeridi; uçuş boyası ve bulut yarığı. Hepsi sabit havuz. */
export class Wake {
  readonly object = new THREE.Group();
  private readonly quad = new THREE.InstancedBufferGeometry();
  private readonly at = instanced(PUFFS, 4);
  private readonly look = instanced(PUFFS, 4);
  private readonly floor = instanced(PUFFS, 1);
  private readonly puffs = Array.from({ length: PUFFS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 1, life: 1, size: 1, spin: 0, turn: 0, kind: 0, floor: 0 }));
  private cursor = 0;
  private readonly puffPaint: THREE.ShaderMaterial;
  private readonly trail = new THREE.BufferGeometry();
  private readonly trailPoints = Array.from({ length: RIBBON }, () => ({ p: new THREE.Vector3(), power: 0, mark: 0 }));
  /** Uçuşun basamağı, 1..4. */ wing = 1;
  private mark = 0;
  private shed = 0;
  private readonly trailPaint: THREE.ShaderMaterial;
  private trailClock = 0;
  private readonly air: AirPaint;
  private readonly rift = new Furrow(true);

  private rng: Rng;

  constructor(private readonly seed: Rng) {
    this.rng = seed.fork('toz');
    const corners = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
    this.quad.setAttribute('position', corners);
    this.quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.quad.setAttribute('at', this.at);
    this.quad.setAttribute('look', this.look);
    this.quad.setAttribute('ground', this.floor);
    this.puffPaint = new THREE.ShaderMaterial({ vertexShader: PUFF_VERTEX, fragmentShader: PUFF_FRAGMENT, transparent: true, depthWrite: false });
    this.object.add(loose(this.quad, this.puffPaint, 3));

    this.trail.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBON * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.trail.setAttribute('power', new THREE.BufferAttribute(new Float32Array(RIBBON * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < RIBBON - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    this.trail.setIndex(index);
    this.trailPaint = new THREE.ShaderMaterial({ vertexShader: TRAIL_VERTEX, fragmentShader: TRAIL_FRAGMENT, uniforms: { light: { value: 1 }, braid: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.object.add(loose(this.trail, this.trailPaint, 4));

    this.air = new AirPaint(seed.fork('hava'));
    this.object.add(this.air.object, this.rift.mesh);
    this.reset();
  }

  /** `spread` yana, `lift` yukarı savrulma; `drift` kaynağın hızı. */
  burst(kind: PuffKind, count: number, at: THREE.Vector3, spread: number, lift: number, drift: THREE.Vector3, size = 1): void {
    const r = this.rng;
    for (let i = 0; i < count; i++) {
      const p = this.puffs[this.cursor]!, a = r.next() * Math.PI * 2, out = spread * Math.sqrt(r.next());
      this.cursor = (this.cursor + 1) % PUFFS;
      const grass = kind === 'grass', spray = kind === 'spray', star = kind === 'star';
      p.kind = KIND[kind];
      p.floor = kind === 'mist' || star ? NO_FLOOR : at.y;
      p.p.set(at.x + Math.cos(a) * 0.28, at.y + r.range(0.02, 0.18), at.z + Math.sin(a) * 0.28);
      p.v.set(Math.cos(a) * out + drift.x, lift * r.range(0.4, 1.1), Math.sin(a) * out + drift.z);
      p.age = 0;
      p.life = grass || star ? r.range(0.7, 1.5) : spray ? r.range(0.35, 0.8) : r.range(0.55, 1.15);
      p.size = size * (grass ? r.range(0.05, 0.1) : spray ? r.range(0.12, 0.42) : r.range(0.2, 0.46));
      p.turn = r.next() * Math.PI * 2;
      p.spin = r.range(-1, 1) * (grass ? 9 : 1.2);
    }
  }

  /** `rush` 0..1 hız payı; rüzgâr çizgisini açar. `glow` 0..1 asanın gücü; soluk azaldıkça iz seyrelir. */
  update(dt: number, wind: THREE.Vector3, tail: THREE.Vector3, flow: THREE.Vector3, speed: number, rush: number, glow = 1): void {
    this.movePuffs(dt, wind);
    this.drawTrail(dt, tail, smooth(6, 20, speed) * glow);
    this.shed += TRAILS[this.wing - 1]!.stars * smooth(8, 24, speed) * glow * dt;
    if (this.shed >= 1) { this.shed = 0; this.burst('star', 1, tail, SHED.spread, SHED.lift, shedding.copy(flow).multiplyScalar(SHED.carry), SHED.size); }
    this.air.update(dt, tail, flow, speed * lerp(FAINT, 1, glow), smooth(STREAK_FROM, 1, rush) * glow);
    this.rift.update(dt, tail, flow, airs.level, airs.flying && airs.cloud ? smooth(CLOUD_FROM, CLOUD_FULL, airs.clearance) * smooth(6, 14, speed) : 0);
  }

  reset(): void {
    this.rng = this.seed.fork('toz');
    for (const p of this.puffs) p.age = p.life = 1;
    for (const t of this.trailPoints) t.power = 0;
    this.cursor = this.trailClock = this.mark = this.shed = 0;
    this.air.reset(); this.rift.reset();
    this.quad.instanceCount = 0;
    this.trail.setDrawRange(0, 0);
  }
  dispose(): void {
    for (const d of [this.quad, this.trail, this.puffPaint, this.trailPaint, this.air, this.rift]) d.dispose();
    this.object.removeFromParent();
  }

  private movePuffs(dt: number, wind: THREE.Vector3): void {
    let n = 0;
    for (const p of this.puffs) {
      if (p.age >= p.life) continue;
      p.age += dt;
      const star = p.kind === KIND.star, airy = star || p.kind === KIND.dust || p.kind === KIND.mist, drag = Math.exp(-(airy ? 3.4 : 1.6) * dt), fall = airy ? 0 : p.kind === KIND.spray ? 9 : 3.2, k = clamp(p.age / p.life, 0, 1);
      p.v.x = wind.x * 0.35 + (p.v.x - wind.x * 0.35) * drag;
      p.v.z = wind.z * 0.35 + (p.v.z - wind.z * 0.35) * drag;
      p.v.y = p.v.y * drag - fall * dt;
      p.p.addScaledVector(p.v, dt);
      p.turn += p.spin * dt;
      const size = p.kind === KIND.grass ? p.size : star ? p.size * (1 - 0.6 * k) : p.size * (0.55 + 1.9 * Math.sqrt(k));
      this.at.setXYZW(n, p.p.x, p.p.y, p.p.z, size);
      this.look.setXYZW(n, p.turn, p.kind, p.kind === KIND.grass ? 1 - smooth(0.75, 1, k) : (1 - k) ** 1.4 * smooth(0, 0.08, k), p.size * 31);
      this.floor.setX(n, p.floor);
      n++;
    }
    this.quad.instanceCount = n;
    this.at.needsUpdate = this.look.needsUpdate = this.floor.needsUpdate = true;
  }

  private drawTrail(dt: number, tail: THREE.Vector3, power: number): void {
    const pts = this.trailPoints, { length, width, light, braid } = TRAILS[this.wing - 1]!, { uniforms } = this.trailPaint;
    uniforms.light!.value = light; uniforms.braid!.value = braid;
    this.trailClock += dt;
    while (this.trailClock >= RIBBON_STEP) {
      this.trailClock -= RIBBON_STEP;
      const last = pts.pop()!;
      last.p.copy(tail);
      last.power = power;
      last.mark = this.mark += RIBBON_STEP;
      pts.unshift(last);
    }
    pts[0]!.p.copy(tail);
    const pos = this.trail.attributes.position as THREE.BufferAttribute, pow = this.trail.attributes.power as THREE.BufferAttribute;
    let alive = 0;
    for (let i = 0; i < length; i++) {
      const p = pts[i]!, fade = 1 - i / (length - 1), w = (0.02 + 0.07 * Math.sin(Math.min(1, (1 - fade) * 5) * Math.PI * 0.5) * fade) * width;
      const q = pts[Math.min(length - 1, i + 1)]!, o = pts[Math.max(0, i - 1)]!;
      side.subVectors(o.p, q.p).cross(UP);
      const n = side.length();
      side.multiplyScalar(n > 1e-5 ? w / n : 0);
      pos.setXYZ(i * 2, p.p.x + side.x, p.p.y + side.y, p.p.z + side.z);
      pos.setXYZ(i * 2 + 1, p.p.x - side.x, p.p.y - side.y, p.p.z - side.z);
      pow.setXYZ(i * 2, p.power * fade, 1, p.mark);
      pow.setXYZ(i * 2 + 1, p.power * fade, -1, p.mark);
      if (p.power > 0.01) alive = i + 1;
    }
    this.trail.setDrawRange(0, Math.max(0, alive - 1) * 6);
    pos.needsUpdate = pow.needsUpdate = true;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const side = new THREE.Vector3(), shedding = new THREE.Vector3();
const instanced = (count: number, size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
const loose = (g: THREE.BufferGeometry, m: THREE.Material, order: number): THREE.Mesh => {
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
};
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

const PUFF_VERTEX = /* glsl */ `
attribute vec4 at; attribute vec4 look; attribute float ground;
varying vec2 vP; varying vec4 vLook; varying float vRise;
void main() {
  vP = position.xy; vLook = look;
  float c = cos(look.x), s = sin(look.x);
  vec2 q = position.xy * (look.y == 1.0 ? vec2(0.28, 1.0) : vec2(1.0));
  vec4 mv = viewMatrix * vec4(at.xyz, 1.0);
  vec2 arm = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * at.w;
  mv.xy += arm;
  if (look.y == 4.0) vLook.z *= smoothstep(3.0, 8.0, -mv.z); // göz önündeki yıldız topağa dönmesin
  vRise = (at.y - ground + dot(arm, vec2(viewMatrix[1][0], viewMatrix[1][1]))) / at.w; // yere kesilmeden söner
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vLook; varying float vRise;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
void main() {
  float d = length(vP);
  if (vLook.y == 1.0) {
    if (abs(vP.x) > 1.0 - vP.y * vP.y) discard;
    gl_FragColor = vec4(mix(vec3(0.27, 0.22, 0.06), vec3(0.72, 0.38, 0.12), fract(vLook.w)), vLook.z);
  } else if (vLook.y == 4.0) {
    vec2 q = abs(vP);
    float arms = max(0.0, 1.0 - d) * 0.05 / (q.x * q.y * 6.0 + 0.05), heart = smoothstep(0.42, 0.0, d);
    float a = min(1.0, arms * arms * 0.9 + heart) * vLook.z;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(mix(vec3(1.0, 0.6, 0.3), vec3(0.5, 0.74, 1.0), step(0.5, fract(vLook.w * 3.7))), vec3(1.6, 1.5, 1.25), heart), a);
  } else {
    float n = noise(vP * 2.2 + vLook.w * 7.0) * 0.65 + noise(vP * 5.0 - vLook.w * 3.0) * 0.35;
    float a = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.9) * smoothstep(1.0, 0.7, d) * smoothstep(0.0, 0.55, vRise) * vLook.z * (vLook.y > 1.0 ? 0.62 : 0.4);
    if (a < 0.004) discard;
    // Üstü sıcak ışık, altı mor gölge.
    float up = smoothstep(-0.7, 0.7, vP.y + n - 0.5);
    gl_FragColor = vec4(vLook.y > 1.0 ? mix(vec3(0.42, 0.44, 0.66), vec3(1.0, 0.86, 0.78), up) : mix(vec3(0.38, 0.21, 0.19), vec3(0.78, 0.46, 0.27), up), a);
  }
  ${OUT}
}`;
const TRAIL_VERTEX = /* glsl */ `
attribute vec3 power; varying vec3 vPower;
// Kameranın dibinden geçen parça kalın bir ışık kılıcına dönmesin.
void main() { vec4 mv = viewMatrix * vec4(position, 1.0); vPower = vec3(power.x * smoothstep(1.5, 6.5, -mv.z), power.yz); gl_Position = projectionMatrix * mv; }`;
const TRAIL_FRAGMENT = /* glsl */ `
varying vec3 vPower; uniform float light, braid;
// Kenar örneğinde ara değer 1'i aşar; eksi taban pow'da geçersiz sayı üretir.
float strand(float at) { return pow(max(0.0, 1.0 - abs(vPower.y - at) * (1.0 + 1.3 * braid)), 2.4); }
void main() {
  float turn = sin(vPower.z * 17.0) * 0.5 * braid, core = strand(turn), twin = strand(-turn) * braid;
  vec3 warm = mix(vec3(1.0, 0.42, 0.08), vec3(1.7, 1.35, 0.75), core * core), cool = mix(vec3(0.1, 0.4, 1.0), vec3(0.8, 1.4, 1.6), twin * twin);
  gl_FragColor = vec4((warm * core + cool * twin) / max(core + twin, 1e-4), min(0.92, vPower.x * min(1.0, core + twin) * 0.5 * light));
  ${OUT}
}`;
