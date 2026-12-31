/** Kameranın çevresindeki otun yatışı: yürüyenler aralar, itmeler dalga olarak yayılır, yay gibi geri döner.
 *  Doku: RG yatış (m), BA hız. Bitki gölgelendiricileri bunu `uBend` ile okur. */
import { HalfFloatType, LinearFilter, type Texture, Vector2, Vector4, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Combatant, GameContext, Quality } from '../contracts';
import { Pass } from './fullscreen';
import { paintUniforms } from './uniforms';

const RES: Record<Quality, number> = { low: 192, mid: 384, high: 384, ultra: 1024 };
const SIZE = 192, MAX_IMPULSES = 8, MAX_WALKERS = 12, WALKER_RANGE = 60;
const TEAMS = ['player', 'enemy', 'neutral'] as const;

const FRAGMENT = /* glsl */`
uniform sampler2D uPrev; uniform vec2 uShift; uniform vec2 uOrigin; uniform float uDt;
uniform int uImpulses, uWalkers;
uniform vec4 uImpulse[${MAX_IMPULSES}]; uniform vec2 uAge[${MAX_IMPULSES}]; uniform vec4 uWalker[${MAX_WALKERS}];
// Yay iterken sert, bırakınca gevşektir: geçilen yer birkaç saniye açık kalır.
const float STIFF = 34., SLACK = 5., DAMP = 5.2, REACH = 1.05, MAX_BEND = 1.35;
void main(){
  vec2 uv = vUv + uShift;
  vec4 s = uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1. ? vec4(0) : texture(uPrev, uv);
  vec2 p = uOrigin + vUv * ${SIZE.toFixed(1)}, goal = vec2(0);
  for (int i = 0; i < uImpulses; i++) {
    vec4 m = uImpulse[i]; if (m.z <= 0.) continue;
    vec2 d = p - m.xy; float r = length(d), k = uAge[i].x / uAge[i].y; if (r > m.z * 1.25 || k >= 1.) continue;
    vec2 dir = d / max(r, .05);
    if (m.w > 0.) {
      float front = m.z * (1. - pow(1. - min(1., k * 2.2), 2.)), w = m.z * .12 + .6;
      float edge = (r - front) / w, ring = exp(-edge * edge), trail = smoothstep(front + w, front - w, r) * .55;
      goal += dir * m.w * (ring * 1.3 + trail) * (1. - k) * smoothstep(1.25, .8, r / m.z);
    } else goal += dir * m.w * smoothstep(0., .25, k) * smoothstep(1., .82, k) * smoothstep(1.2, .1, r / m.z);
  }
  float crush = 0.;
  for (int i = 0; i < uWalkers; i++) {
    vec4 w = uWalker[i]; if (w.z <= 0.) continue;
    vec2 d = p - w.xy; float r = length(d), k = 1. - smoothstep(w.z, w.z + REACH, r);
    goal += d / max(r, .05) * k * MAX_BEND; crush = max(crush, k);
  }
  goal *= min(1., MAX_BEND / max(length(goal), .001));
  vec2 v = s.zw + (goal - s.xy) * mix(mix(SLACK, STIFF, min(1., length(goal) * 4.)), 160., crush) * uDt;
  v *= exp(-mix(DAMP, 16., crush) * uDt);
  outColor = vec4(clamp(s.xy + v * uDt, -MAX_BEND, MAX_BEND), v);
}`;

interface Impulse { x: number; z: number; radius: number; amount: number; seconds: number; age: number }

export class BendField {
  private readonly impulses: Impulse[] = Array.from({ length: MAX_IMPULSES }, () => ({ x: 0, z: 0, radius: 0, amount: 0, seconds: 1, age: 1 }));
  private readonly found: Combatant[] = [];
  private readonly origin = new Vector2(NaN, NaN);
  private read: WebGLRenderTarget;
  private write: WebGLRenderTarget;
  private readonly pass = new Pass('eğim', {
    uPrev: { value: null as Texture | null }, uShift: { value: new Vector2() }, uOrigin: { value: new Vector2() }, uDt: { value: 0 },
    uImpulses: { value: 0 }, uWalkers: { value: 0 },
    uImpulse: { value: Array.from({ length: MAX_IMPULSES }, () => new Vector4()) }, uAge: { value: Array.from({ length: MAX_IMPULSES }, () => new Vector2(1, 1)) },
    uWalker: { value: Array.from({ length: MAX_WALKERS }, () => new Vector4()) },
  }, FRAGMENT);
  private readonly detach: () => void;

  /** Sözleşmede itmeleri okuyacak alan yok; bu yüzden atmosphere.impulse sarılır, asıl çağrı korunur. */
  constructor(private readonly ctx: GameContext) {
    this.read = this.target(ctx.quality); this.write = this.target(ctx.quality);
    const air = ctx.atmosphere, original = air.impulse;
    air.impulse = (x, z, radius, amount, seconds) => { original.call(air, x, z, radius, amount, seconds); this.push(x, z, radius, amount, seconds); };
    this.detach = () => { air.impulse = original; };
    this.reset();
  }

  setQuality(q: Quality): void {
    if (this.read.width === RES[q]) return;
    this.read.setSize(RES[q], RES[q]); this.write.setSize(RES[q], RES[q]);
    this.reset();
  }

  private target(q: Quality): WebGLRenderTarget {
    return new WebGLRenderTarget(RES[q], RES[q], { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  }

  private push(x: number, z: number, radius: number, amount: number, seconds: number): void {
    // Yer yoksa en eskisi düşer.
    const slot = this.impulses.reduce((a, b) => (b.age / b.seconds > a.age / a.seconds ? b : a));
    Object.assign(slot, { x, z, radius, amount, seconds: Math.max(0.05, seconds), age: 0 });
  }

  update(renderer: WebGLRenderer, dt: number): void {
    const u = this.pass.uniforms, cam = this.ctx.camera.position, texel = SIZE / this.read.width;
    const ox = Math.round((cam.x - SIZE / 2) / texel) * texel, oz = Math.round((cam.z - SIZE / 2) / texel) * texel;
    if (Number.isNaN(this.origin.x)) this.origin.set(ox, oz);
    u.uShift.value.set((ox - this.origin.x) / SIZE, (oz - this.origin.y) / SIZE);
    this.origin.set(ox, oz);
    u.uOrigin.value.copy(this.origin); u.uDt.value = dt;
    let active = 0;
    for (const m of this.impulses) {
      m.age += dt;
      if (m.age >= m.seconds || m.radius <= 0) continue;
      u.uImpulse.value[active]!.set(m.x, m.z, m.radius, m.amount);
      u.uAge.value[active++]!.set(m.age, m.seconds);
    }
    u.uImpulses.value = active;
    let n = 0;
    for (const team of TEAMS) for (const c of this.ctx.combat.query(cam, WALKER_RANGE, team, this.found)) {
      if (n < MAX_WALKERS && c.position.y - this.ctx.terrain.heightAt(c.position.x, c.position.z) < 1) u.uWalker.value[n++]!.set(c.position.x, c.position.z, c.radius, 0);
    }
    u.uWalkers.value = n;
    u.uPrev.value = this.read.texture;
    this.pass.draw(renderer, this.write);
    renderer.setRenderTarget(null);
    [this.read, this.write] = [this.write, this.read];
    paintUniforms.uBend.value = this.read.texture;
    paintUniforms.uBendAt.value.set(ox, oz, 1 / SIZE);
  }

  reset(): void {
    for (const m of this.impulses) m.age = m.seconds;
    this.origin.set(NaN, NaN);
    for (const t of [this.read, this.write]) { this.ctx.renderer.setRenderTarget(t); this.ctx.renderer.clear(); }
    this.ctx.renderer.setRenderTarget(null);
  }

  dispose(): void { this.detach(); this.read.dispose(); this.write.dispose(); this.pass.dispose(); }
}
