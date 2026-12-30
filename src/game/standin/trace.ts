/** Altın tozundan siluet: noktalar dağınık gelir, bir insan olur, rüzgâra karışır. */
import * as THREE from 'three';
import type { GameContext } from '../../contracts';
import type { TraceBody, TracePose, TraceView } from '../traces';

type V = readonly [number, number, number];
interface Stance {
  chest: V; head: V; /** Omuzdan dirsek ve el: sol, sağ. */ arms: readonly (readonly [V, V])[]; /** Ayaklar. */ feet: readonly [V, V];
  /** Asanın dibi ve başı. */ staff: readonly [V, V]; /** Pelerinin arkaya savrulması, m. */ flow: number;
}
const STANCES: Record<TracePose, Stance> = {
  touch: { chest: [0, 1.33, -0.05], head: [0.02, 1.6, -0.13], arms: [[[-0.27, 1.14, -0.02], [-0.32, 0.98, -0.18]], [[0.24, 1.34, -0.33], [0.14, 1.42, -0.64]]], feet: [[-0.1, 0, 0.06], [0.11, 0, -0.1]], staff: [[-0.36, 0, -0.2], [-0.33, 1.98, -0.2]], flow: 0.05 },
  wait: { chest: [0, 1.36, 0], head: [0.01, 1.66, -0.03], arms: [[[-0.25, 1.12, -0.1], [-0.05, 1.14, -0.32]], [[0.25, 1.1, -0.1], [0.05, 1.24, -0.32]]], feet: [[-0.09, 0, -0.02], [0.1, 0, 0.05]], staff: [[0, 0, -0.36], [0, 1.98, -0.32]], flow: 0.22 },
  write: { chest: [0.02, 1.2, -0.2], head: [0.05, 1.44, -0.36], arms: [[[-0.3, 1, -0.28], [-0.18, 0.9, -0.55]], [[0.34, 1.02, -0.26], [0.18, 0.93, -0.58]]], feet: [[-0.12, 0, 0.08], [0.12, 0, 0]], staff: [[-0.62, 0, -0.1], [-0.52, 1.9, 0.16]], flow: 0 },
  walk: { chest: [0, 1.34, -0.08], head: [0, 1.62, -0.15], arms: [[[-0.27, 1.12, 0.1], [-0.26, 0.93, 0.02]], [[0.26, 1.14, -0.16], [0.28, 1.12, -0.44]]], feet: [[-0.08, 0.05, 0.38], [0.09, 0, -0.34]], staff: [[0.3, 0, -0.52], [0.29, 1.96, -0.42]], flow: 0.42 },
  stand: { chest: [0, 1.37, 0.02], head: [0, 1.68, 0.03], arms: [[[-0.32, 1.14, 0], [-0.52, 1.02, -0.2]], [[0.32, 1.14, 0], [0.52, 1.02, -0.2]]], feet: [[-0.11, 0, 0], [0.11, 0, 0]], staff: [[0.55, 0, -0.24], [0.54, 1.98, -0.22]], flow: 0.3 },
};
const HIP = 0.93, SHOULDER = 0.17;
/** Toz tanesi ve parıltı sayısı; tanenin çapı, m. */
const DUST = { high: 7600, mid: 4800, low: 2600, ultra: 7600 } as const, GLOW = 150, WARMTH = 46, GRAIN = 0.017, BLOOM = 0.34;

/** Gövdenin yüzeyine yayılmış noktalar. */
function figure(pose: TracePose, count: number, rnd: () => number): Float32Array {
  const s = STANCES[pose], out = new Float32Array(count * 3), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  const bone = (from: V, to: V, r0: number, r1: number) => (): void => {
    a.set(...from); b.set(...to); const t = rnd(), angle = rnd() * Math.PI * 2, r = r0 + (r1 - r0) * t;
    up.subVectors(b, a).normalize(); side.set(-up.z, 0.001, up.x).normalize(); if (Math.abs(up.y) > 0.98) side.set(1, 0, 0);
    p.lerpVectors(a, b, t).addScaledVector(side, Math.cos(angle) * r).addScaledVector(up.cross(side).normalize(), Math.sin(angle) * r);
  };
  const orb = (at: V, r: V) => (): void => { const y = rnd() * 2 - 1, angle = rnd() * Math.PI * 2, flat = Math.sqrt(1 - y * y); p.set(at[0] + Math.cos(angle) * flat * r[0], at[1] + y * r[1], at[2] + Math.sin(angle) * flat * r[2]); };
  const { chest: c, head: h } = s, hip: V = [c[0] * 0.3, HIP, 0.02], shoulder = (i: number): V => [c[0] + (i ? SHOULDER : -SHOULDER), c[1] + 0.08, c[2]];
  /** Omuzdan baldıra inen pelerin: arkası dolu, önü açık. */
  const cloak = (): void => {
    const v = rnd() ** 0.85, turn = (rnd() - 0.5) * 3.9, r = 0.19 + 0.24 * v + 0.02 * Math.sin(turn * 5) * v, back = s.flow * v * v;
    p.set(c[0] * (1 - v) + Math.sin(turn) * r, c[1] + 0.12 - v * (c[1] - 0.16), c[2] * (1 - v) + Math.cos(turn) * r * 0.85 + back);
  };
  const skirt = (): void => { const v = rnd(), turn = rnd() * Math.PI * 2, r = 0.13 + 0.13 * v, mid = (s.feet[0][2] + s.feet[1][2]) / 2; p.set(Math.sin(turn) * r, HIP + 0.06 - v * 0.66, Math.cos(turn) * r * (1 + v * 0.5) + mid * v); };
  /** Sırta inen kalın örgü. */
  const braid = (): void => { const v = rnd(), r = 0.05 * (1 - v * 0.55) * (1 + 0.25 * Math.sin(v * 46)), turn = rnd() * Math.PI * 2; p.set(h[0] + 0.03 * Math.sin(v * 5) + Math.cos(turn) * r, h[1] + 0.02 - v * 0.62, h[2] + 0.13 + 0.12 * Math.sin(v * 2.2) + s.flow * v * v * 0.8 + Math.sin(turn) * r); };
  const ear = (i: number) => (): void => { const v = rnd(), x = i ? 1 : -1; p.set(h[0] + x * (0.095 + 0.15 * v), h[1] - 0.005 + 0.06 * v + (rnd() - 0.5) * 0.05 * (1 - v), h[2] + 0.03 + 0.05 * v); };
  const crook = (): void => { const v = rnd() * 4.6, r = 0.11, [x, y, z] = s.staff[1]; p.set(x + Math.cos(v) * r - r, y + Math.sin(v) * r, z + (rnd() - 0.5) * 0.02); };
  const parts: readonly (readonly [number, () => void])[] = [
    [9, orb(h, [0.093, 0.122, 0.108])], [5, orb([h[0], h[1] + 0.03, h[2] + 0.03], [0.112, 0.118, 0.118])], [5, braid], [1.3, ear(0)], [1.3, ear(1)],
    [2, bone([c[0], c[1] + 0.12, c[2]], [h[0], h[1] - 0.1, h[2]], 0.05, 0.045)], [12, bone([c[0], c[1] + 0.1, c[2]], hip, 0.15, 0.115)], [26, cloak], [13, skirt],
    ...[0, 1].flatMap((i): (readonly [number, () => void])[] => { const [elbow, hand] = s.arms[i]!; return [[4.5, bone(shoulder(i), elbow, 0.055, 0.042)], [4, bone(elbow, hand, 0.045, 0.026)], [1.6, orb(hand, [0.032, 0.045, 0.045])], [3, bone([i ? 0.08 : -0.08, 0.5, s.feet[i]![2] * 0.4], s.feet[i]!, 0.06, 0.045)], [1.4, orb([s.feet[i]![0], s.feet[i]![1] + 0.04, s.feet[i]![2] - 0.06], [0.045, 0.04, 0.11])]]; }),
    [7, bone(...s.staff, 0.012, 0.014)], [3, crook],
  ];
  const whole = parts.reduce((n, [w]) => n + w, 0);
  for (let i = 0; i < count; i++) {
    let left = ((i + 0.5) / count) * whole;
    (parts.find(([w]) => (left -= w) <= 0) ?? parts[0]!)[1]();
    p.toArray(out, i * 3);
  }
  return out;
}

const VERTEX = /* glsl */ `
attribute vec4 seed; attribute float grain; uniform float life, time, tall; uniform vec3 tail, tip; uniform float held; varying vec2 vLight;
void main() {
  float come = smoothstep(0.0, 0.3, life - seed.x * 0.1), go = smoothstep(0.66, 1.0, life + (seed.y - 0.5) * 0.14 + position.y * 0.03);
  vec3 swirl = vec3(sin(seed.x * 40.0 + time * 1.3), cos(seed.y * 37.0 + time), sin(seed.z * 43.0 - time * 1.1));
  vec3 p = position + swirl * (0.004 + 0.5 * (1.0 - come) * (1.0 - come) * (0.3 + seed.z)) + vec3(0.0, -0.35 * (1.0 - come) * seed.w, 0.0);
  p += go * go * vec3(0.7 * seed.x - 0.15, 0.55 + 0.9 * seed.y, 0.5 * seed.z) + swirl * go * 0.16;
  vec4 at = modelViewMatrix * vec4(p, 1.0);
  float light = come * (1.0 - go);
  if (grain < 0.0) { // Asanın üstünde kayan ısı.
    float run = fract(seed.x + time * 0.22 * (0.6 + seed.y)), warm = smoothstep(0.0, 0.16, life) * (1.0 - smoothstep(0.72, 1.0, life));
    at = viewMatrix * vec4(mix(tail, tip, pow(run, 0.6)) + swirl * 0.03, 1.0); light = warm * held * (0.35 + 0.65 * run);
  }
  gl_Position = projectionMatrix * at;
  gl_PointSize = max(1.0, abs(grain) * (0.7 + 0.6 * seed.w) * tall * projectionMatrix[1][1] / -at.z);
  vLight = vec2(light * (0.62 + 0.38 * sin(time * (3.0 + 5.0 * seed.z) + seed.x * 60.0)), abs(grain));
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vLight;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, big = step(0.05, vLight.y), shape = mix(smoothstep(1.0, 0.25, r), exp(-r * r * 4.5) * (1.0 - r), big);
  if (r > 1.0) discard;
  vec3 c = mix(vec3(1.0, 0.74, 0.3), vec3(1.0, 0.93, 0.7), 1.0 - r) * mix(1.15, 0.13, big);
  float a = shape * vLight.x;
  gl_FragColor = vec4(c * a, a * mix(0.5, 0.0, big));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const makeTrace = (ctx: GameContext, pose: TracePose): TraceBody => new GoldTrace(ctx, pose);

class GoldTrace implements TraceBody {
  readonly object = new THREE.Group();
  private readonly uniforms = { life: { value: 0 }, time: { value: 0 }, tall: { value: 450 }, tail: { value: new THREE.Vector3() }, tip: { value: new THREE.Vector3() }, held: { value: 0 } };
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly size = new THREE.Vector2();

  constructor(private readonly ctx: GameContext, pose: TracePose) {
    const rng = ctx.rng.fork(`iz-${pose}`), next = (): number => rng.next(), dust = DUST[ctx.quality], all = dust + GLOW + WARMTH, g = new THREE.BufferGeometry();
    const at = new Float32Array(all * 3), seed = new Float32Array(all * 4), grain = new Float32Array(all);
    at.set(figure(pose, dust, next)); at.set(figure(pose, GLOW, next), dust * 3);
    for (let i = 0; i < all; i++) { grain[i] = i < dust ? GRAIN : i < dust + GLOW ? BLOOM : -BLOOM * 0.6; for (let k = 0; k < 4; k++) seed[i * 4 + k] = next(); }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('seed', new THREE.BufferAttribute(seed, 4)).setAttribute('grain', new THREE.BufferAttribute(grain, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.points.frustumCulled = false; this.points.renderOrder = 7;
    this.object.add(this.points);
  }
  update(dt: number, { life, staff }: TraceView): void {
    const { uniforms: u } = this;
    u.life.value = life; u.time.value += dt; u.tall.value = this.ctx.renderer.getDrawingBufferSize(this.size)?.y / 2 || u.tall.value; u.held.value = staff ? 1 : 0;
    if (staff) { u.tail.value.copy(staff[0]); u.tip.value.copy(staff[1]); }
  }
  dispose(): void { this.points.geometry.dispose(); this.points.material.dispose(); }
}
