/** Seçkinlerin dövüşte saçtıkları: toz, kıymık, fırça yayı, yanan yol ve yerde koşan şok halkası. Hepsi bütün seçkinlere ortaktır. */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import type { GameContext, Rng } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import { Tongues, tongueSpec } from '../../fx/tongues';
import { Burst, type Matter } from '../koruyucu/burst';
import type { Elite, Stagecraft } from './elite';
import type { Kind } from './encounter';

const matter = (stone: string, dust: string, ink: string, edge: string, cell: number, color: string, size: number, glow = 0): Matter => ({ stone, dust, ink, edge, shed: { cell, color, size, flap: 3, glow }, scar: { deep: '#221a2c', lip: '#9c8a78' }, rubble: { flat: 0.7 } });
const MATTER: Record<Kind, Matter> = {
  'ink-hound': matter('#6b6078', '#584a78', '#2a1c4e', '#e2486a', CELL.wisp, '#3b2f78', 0.5), 'shell-back': matter('#6f8078', '#a8a48c', '#e9d2a2', '#d98a4e', CELL.chip, '#5f7a7c', 0.4),
  whisper: matter('#8078a0', '#b9b2dc', '#fff2cf', '#cfc4f2', CELL.wisp, '#ffe2a0', 0.4, 0.6), 'bell-warden': matter('#5c5862', '#8d8078', '#ffe0a8', '#ff8a3a', CELL.chip, '#4a4654', 0.4),
  'ice-fish': matter('#a9d4ea', '#dceefa', '#f4feff', '#7fd6f2', CELL.flake, '#dff6ff', 0.4), 'ember-crow': matter('#6d6270', '#a39298', '#ffe2a0', '#ff7a22', CELL.leaf, '#c9b8ae', 0.42),
};
/** Seçkinin fırlattığı en iri taş, m. */
const STONE = 0.17;
const NEUTRAL = MATTER['shell-back'];
const FLAMES = { room: 160, each: 6, spread: 0.75, high: 1.15 };

/** Yere serili halka: alçak, kıvrılan bir dalga; üstünden atlanır. */
const AROUND = 120, ROWS = 4, CREST = 0.95, LEAN = 0.7;
const WAVE_VERTEX = /* glsl */ `attribute vec2 way; varying vec2 vWay; varying vec3 vAt; void main() { vWay = way; vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const WAVE_FRAGMENT = /* glsl */ `
uniform vec3 ink, edge; uniform float left, clock; varying vec2 vWay; varying vec3 vAt;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() {
  float s = vWay.x, h = vWay.y, run = noise(vec2(s * 3.1, h * 2.2 - clock * 3.)) * .6 + noise(vec2(s * 9., h * 5. + clock)) * .4;
  float torn = smoothstep(.0, .3, (1. - h) * 1.15 + run - .72), foot = smoothstep(0., .1, h);
  float a = torn * mix(.55, 1., foot) * left; if (a < .02) discard;
  vec3 c = mix(edge, ink, smoothstep(.35, .75, run + h * .35));
  c = mix(c * .55, c, smoothstep(.05, .5, h)) + edge * smoothstep(.75, 1., h + run * .3) * .7;
  gl_FragColor = vec4(c, a * .92);
  #include <colorspace_fragment>
}`;
class Shock {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  who: Elite | null = null;
  private far = 1;
  constructor(private readonly ctx: GameContext) {
    const g = new BufferGeometry(), n = (AROUND + 1) * ROWS, way: number[] = [], index: number[] = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i <= AROUND; i++) { way.push((i / AROUND) * 40, j / (ROWS - 1)); if (j && i) { const k = j * (AROUND + 1) + i; index.push(k - AROUND - 2, k - 1, k - AROUND - 1, k - AROUND - 1, k - 1, k); } }
    g.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('way', new Float32BufferAttribute(way, 2)); g.setIndex(index);
    this.mesh = new Mesh(g, new ShaderMaterial({ vertexShader: WAVE_VERTEX, fragmentShader: WAVE_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ink: { value: new Color() }, edge: { value: new Color() }, left: { value: 0 }, clock: { value: 0 } } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6;
  }
  start(who: Elite, far: number, { ink, edge }: Matter): void { this.who = who; this.far = far; const u = this.mesh.material.uniforms; u.ink!.value.set(ink); u.edge!.value.set(edge); this.mesh.visible = true; }
  update(dt: number): void {
    const { who, mesh, ctx: { terrain } } = this; if (!who) return;
    const mark = who.marks[0]!, u = mesh.material.uniforms;
    if (who.state !== 'attack' || !who.marked) { if ((u.left!.value -= dt * 5) <= 0) { this.who = null; mesh.visible = false; } return; }
    const k = mark.r / this.far, high = CREST * Math.min(1, k * 6) * (1 - 0.35 * k), p = mesh.geometry.getAttribute('position');
    u.clock!.value += dt; u.left!.value = 1 - 0.25 * k;
    for (let i = 0; i <= AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2, sin = Math.sin(a), cos = Math.cos(a), y = terrain.heightAt(mark.x + sin * mark.r, mark.z + cos * mark.r);
      for (let j = 0; j < ROWS; j++) { const h = j / (ROWS - 1), r = mark.r - LEAN * (1 - h * h) * high + 0.25 * h * h; p.setXYZ(j * (AROUND + 1) + i, mark.x + sin * r, y - 0.05 + h * high, mark.z + cos * r); }
    }
    p.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const at = new Vector3();
export class Effects implements Stagecraft {
  private readonly burst: Burst;
  private readonly flames = new Tongues(FLAMES.room);
  private readonly flame = tongueSpec({ life: 0.75, drag: 1.5 });
  private readonly shocks: Shock[];
  private readonly rng: Rng;

  constructor(ctx: GameContext, parent: Object3D) {
    this.rng = ctx.rng.fork('seckin');
    this.burst = new Burst(ctx, parent, NEUTRAL);
    this.shocks = [new Shock(ctx), new Shock(ctx)];
    parent.add(this.flames.object, ...this.shocks.map((s) => s.mesh));
  }
  slam({ form }: Elite, where: Vector3, radius: number, force: number): void { this.burst.tint(MATTER[form]); this.strike(where, radius, force); }
  /** Seçkinin vuruşu koruyucununkinin küçüğüdür: taşı yumruk kadar, tozu alçaktır. */
  private strike(where: Vector3, radius: number, force: number): void {
    const { burst } = this, turn = this.rng.range(0, 6);
    burst.scars.add(where.x, where.z, radius);
    burst.rubble.heave(where, 5, radius * 0.6, 0.2 + 0.18 * force);
    burst.rubble.burst(where, Math.round(5 + 9 * force), radius * 0.7, STONE, 3.4 + 2.6 * force, 2.2 + 2 * force);
    burst.dust(where, radius * 0.6, Math.round(6 + 8 * force), 1.2 + force, 3 + 3 * force, 0.8);
    burst.sparks(where, Math.round(14 * force), 7);
    burst.arc(where, radius * 0.85, turn, 4.6, 0.3 + 0.25 * force, { rise: 0.35, grow: 1.25, flat: 0.35, fade: 0.4 });
    burst.shed(at.copy(where).setY(where.y + 0.6), 6, 3.5);
  }
  ring(who: Elite, radius: number): void {
    const { burst, shocks } = this, { form, position } = who;
    burst.tint(MATTER[form]); burst.dust(position, who.radius, 14, 2.4, 7); burst.sparks(at.copy(position).setY(position.y + 0.4), 16, 8);
    burst.arc(at.setY(position.y + who.height * 0.6), who.radius * 1.4, this.rng.range(0, 6), 5.4, 0.5, { grow: 2.4, fade: 0.4, draw: 0.14 });
    (shocks.find((s) => !s.who) ?? shocks[0]!).start(who, radius, MATTER[form]);
  }
  ignite(_who: Elite, where: Vector3): void {
    const { rng, flame: f } = this;
    for (let i = 0; i < FLAMES.each; i++) {
      const a = rng.range(0, 6.3), r = FLAMES.spread * Math.sqrt(rng.next());
      Object.assign(f, { x: where.x + Math.cos(a) * r, y: where.y - 0.05, z: where.z + Math.sin(a) * r, vy: rng.range(0.3, 0.9), dx: rng.range(-0.25, 0.25), dz: rng.range(-0.25, 0.25), length: FLAMES.high * rng.range(0.6, 1.15), width: rng.range(0.4, 0.7), delay: rng.range(0, 0.4), curl: rng.range(-1.1, 1.1), heat: rng.range(0.8, 1.2) });
      this.flames.add(f);
    }
  }
  blink({ form, height }: Elite, where: Vector3): void { this.burst.tint(MATTER[form]); at.copy(where).setY(where.y + height * 0.5); this.burst.shed(at, 14, 4); this.burst.arc(at, 1.1, this.rng.range(0, 6), 5.2, 0.45, { tilt: 0.9, grow: 1.7, fade: 0.35 }); }
  broken({ form, position, height, radius }: Elite): void {
    const { burst } = this; burst.tint(MATTER[form]); at.copy(position).setY(position.y + height * 0.6);
    burst.sparks(at, 26, 9); burst.shed(at, 16, 6); for (let i = 0; i < 2; i++) burst.arc(at, radius * 1.7, i * 2.6, 4.4, 0.5, { tilt: 0.9 - i * 1.5, grow: 1.9, fade: 0.45 });
  }
  dig({ form, position, radius }: Elite): void { this.burst.tint(MATTER[form]); this.burst.dust(position, radius, 8, 1.8, 4); this.burst.rubble.burst(position, 7, radius, 0.4, 5, 4); this.burst.shed(position, 10, 5); }
  update(dt: number): void { this.burst.update(dt); this.flames.update(dt); for (const s of this.shocks) s.update(dt); }
  dispose(): void { this.burst.dispose(); this.flames.dispose(); for (const s of this.shocks) s.dispose(); }
}
