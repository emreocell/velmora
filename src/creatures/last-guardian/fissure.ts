import * as T from 'three';
import type { Terrain } from '../../contracts';
import { FOG, LIGHT, NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const GRID = 40, LIFT = 0.06;
const VERTEX = /* glsl */ `
  attribute vec2 disc; varying vec2 at; varying vec3 world;
  void main() { at = disc; world = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z -= .0006 * gl_Position.w; }`;
/** Merkezden kaçan çatallı yarıklar: kırık taş dudağı, koyu boşluk, dibinde akan kor. */
const FRAGMENT = /* glsl */ `
  uniform float open, heat, clock, radius, seed, arms; varying vec2 at; varying vec3 world;
  ${NOISE}${LIGHT}${FOG}
  float crack(vec2 p, float spin, float n) {   // en yakın ışının kenarına uzaklık, m
    float r = length(p), a = atan(p.y, p.x) + spin, cell = 6.28318 / n, id = floor(a / cell + .5), own = hash12(vec2(id + n, seed));
    float bend = (vnoise(vec2(r * .42, id * 3.7 + seed)) - .5) * 1.5 + (vnoise(vec2(r * 1.5, id * 5.1 + seed)) - .5) * .42 + (vnoise(vec2(r * 5., id + seed)) - .5) * .11;
    float off = (a - id * cell - (own - .5) * cell * .55) * r - bend * smoothstep(0., 3., r), end = radius * (.52 + .46 * own) * open;
    float w = mix(.05, .42, smoothstep(end, end * .1, r)) * (.6 + .7 * vnoise(vec2(r * 1.9, id + seed * 2.)));
    return abs(off) - w * smoothstep(end, end * .82, r) + smoothstep(end * .92, end, r) * .4;
  }
  void main() {
    vec2 p = at * radius; float r = length(p);
    float d = min(crack(p, seed, arms), crack(p, seed * 2.3 + 1.1, floor(arms * 1.6)) + .14 + .02 * r);
    if (d > .8) discard;
    float px = fwidth(d) + .015, gap = smoothstep(px, -px, d), lip = smoothstep(.42, .04, d) * (1. - gap), chip = vnoise(p * 3.4 + seed);
    float flow = vnoise(p * 1.6 - normalize(p + .001) * clock * .55), crust = smoothstep(.35, .72, vnoise(p * 4.2 + 3.) * .6 + flow * .5 + .25 * (1. - heat)), deep = smoothstep(.02, -.20, d);
    vec3 lava = mix(vec3(1.5, .26, .025), vec3(2.9, 1.35, .24), smoothstep(.35, .8, flow) * deep + .35 * deep);
    vec3 cold = vec3(.055, .038, .04) + uAmbientSky * .05, inside = mix(cold, mix(lava, vec3(.20, .045, .025), crust * .85), heat);
    vec3 stone = mix(vec3(.10, .085, .095), vec3(.30, .26, .25), chip) * (uAmbientSky + uSunColor * .35) + vec3(1.05, .34, .06) * heat * smoothstep(.36, .02, d) * (.55 + .5 * flow);
    vec3 c = mix(stone, inside, gap);
    float glow = heat * smoothstep(.8, .05, d) * .22;
    gl_FragColor = vec4(paintFog(c, world), max(gap, max(lip * smoothstep(.25, .6, chip + lip * .5), glow)) * smoothstep(1., .9, r / radius) * smoothstep(0., .06, open));
    #include <colorspace_fragment>
  }`;

/** Yere serilen kor yarıklar: vuruşla açılır, soğur, kapanır. */
export class Fissures {
  private readonly slots: Slot[];
  private next = 0;
  constructor(parent: T.Object3D, terrain: Terrain, count: number) { this.slots = Array.from({ length: count }, () => new Slot(parent, terrain)); }
  /** `life` sn sıcak kalır; sonsuz olan `hush` ile kapanır. */
  open(x: number, z: number, radius: number, life: number, arms = 6): void {
    const slot = this.slots[this.next]!;
    this.next = (this.next + 1) % this.slots.length;
    slot.lay(x, z, radius, life, arms, 1 + this.next * 2.37 + radius);
  }
  update(dt: number, clock: number): void { for (const s of this.slots) s.update(dt, clock); }
  hush(): void { for (const s of this.slots) s.life = Math.min(s.life, s.age); }
  clear(): void { for (const s of this.slots) { s.life = -9; s.mesh.visible = false; } this.next = 0; }
  dispose(): void { for (const s of this.slots) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); s.mesh.material.dispose(); } }
}
/** Korun sönüp yarığın kapanması, sn. */
const COOL = 2.4, CLOSE = 3.6;
class Slot {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  life = -9;
  age = 0;
  constructor(parent: T.Object3D, private readonly terrain: Terrain) {
    const g = new T.PlaneGeometry(2, 2, GRID, GRID), p = g.getAttribute('position'), disc = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { disc[i * 2] = p.getX(i); disc[i * 2 + 1] = p.getY(i); }
    g.setAttribute('disc', new T.BufferAttribute(disc, 2));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...paintUniforms, open: { value: 0 }, heat: { value: 1 }, clock: { value: 0 }, radius: { value: 1 }, seed: { value: 0 }, arms: { value: 6 } } }));
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    parent.add(this.mesh);
  }
  lay(x: number, z: number, radius: number, life: number, arms: number, seed: number): void {
    const p = this.mesh.geometry.getAttribute('position') as T.BufferAttribute, d = this.mesh.geometry.getAttribute('disc'), u = this.mesh.material.uniforms;
    for (let i = 0; i < p.count; i++) { const px = x + d.getX(i) * radius, pz = z + d.getY(i) * radius; p.setXYZ(i, px, this.terrain.heightAt(px, pz) + LIFT, pz); }
    p.needsUpdate = true;
    u.radius!.value = radius; u.arms!.value = arms; u.seed!.value = seed;
    this.age = 0;
    this.life = life;
  }
  update(dt: number, clock: number): void {
    const u = this.mesh.material.uniforms, over = (this.age += dt) - this.life;
    this.mesh.visible = over < CLOSE;
    if (!this.mesh.visible) return;
    u.open!.value = (1 - Math.exp(-this.age * 7)) * (1 - T.MathUtils.smoothstep(over, COOL * 0.6, CLOSE));
    u.heat!.value = 1 - T.MathUtils.smoothstep(over, 0, COOL);
    u.clock!.value = clock;
  }
}
