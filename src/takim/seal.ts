/** Yerdeki mühür: altın çizgisi önde olanın puanıyla tamamlanır, çevresindeki tebeşir halkası tutan takımın rengini alır. */
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { GameContext, Terrain } from '../contracts';
import { HalfSeal } from '../game/halfseal';
import { SEAL } from './balance';
import type { Hold } from './rules';
import { TEAM_COLOR } from './ui/front';

/** Mührün en dış çizgisi yarıçapının bu payındadır; o çizgi tam çemberin sınırına oturur. */
const OUTLINE = 0.975;
/** Renk halkası: sınırdan pay, eni, yerden yüksekliği (m), dilim sayısı. */
const BAND = { off: 0.12, wide: 0.42, lift: 0.16, slices: 96 } as const;
/** Rengin oturma hızı (1/sn); boş, tutulan ve çekişilen halkanın gücü. */
const EASE = 5, POWER = { idle: 0.32, held: 1, fought: 0.85 } as const;
const CHALK = new Color('#fff3c9'), SIDES = TEAM_COLOR.map((c) => new Color(c));

const VERTEX = /* glsl */ `varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = /* glsl */ `
varying vec2 at; uniform vec3 tint, other; uniform float power, fought, clock;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() {
  float side = abs(at.y * 2. - 1.), edge = .62 + .34 * noise(vec2(at.x * 60., 3.)), body = smoothstep(edge, edge - .3, side);
  float dry = .55 + .45 * smoothstep(.2, .6, noise(vec2(at.x * 210., at.y * 3.)));
  vec3 ink = mix(tint, other, fought * step(.5, fract(at.x * 12. + clock * .12)));
  gl_FragColor = vec4(ink, body * dry * power * (.86 + .14 * sin(clock * 2.2)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class SealView {
  private readonly half: HalfSeal;
  private readonly look = { tint: { value: CHALK.clone() }, other: { value: SIDES[1]!.clone() }, power: { value: 0 }, fought: { value: 0 }, clock: { value: 0 } };
  private readonly band: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly centre = new Vector3();
  private ground: Terrain | null = null;

  constructor(private readonly ctx: GameContext) {
    this.half = new HalfSeal(ctx, SEAL.radius / OUTLINE); const g = new BufferGeometry(), uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= BAND.slices; i++) { uv.push(i / BAND.slices, 0, i / BAND.slices, 1); if (i < BAND.slices) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    g.setIndex(index); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('position', new Float32BufferAttribute(new Float32Array((BAND.slices + 1) * 6), 3));
    this.band = new Mesh(g, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.look, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.band.frustumCulled = false; this.band.renderOrder = 2; this.band.visible = false; ctx.scene.add(this.band);
  }
  /** Arena değişince yeni zemine serilir. */
  private lay(ground: Terrain): void {
    if (ground === this.ground) return; this.ground = ground; this.half.lay(this.centre.set(0, ground.heightAt(0, 0), 0)); const p = this.band.geometry.getAttribute('position');
    for (let i = 0; i <= BAND.slices; i++) { const a = (i / BAND.slices) * Math.PI * 2; for (const k of [0, 1]) { const r = SEAL.radius + BAND.off + k * BAND.wide, x = Math.sin(a) * r, z = Math.cos(a) * r; p.setXYZ(i * 2 + k, x, ground.heightAt(x, z) + BAND.lift, z); } }
    p.needsUpdate = true;
  }
  /** `done`: öndeki takımın payı, 0..1. */
  update(dt: number, on: boolean, ground: Terrain, hold: Hold, done: number): void {
    this.band.visible = on; if (!on) { this.half.hide(); return; } this.lay(ground); const { look } = this, k = 1 - Math.exp(-EASE * dt), both = hold === 2, held = hold === 0 || hold === 1;
    look.clock.value += dt; look.tint.value.lerp(held ? SIDES[hold]! : both ? SIDES[0]! : CHALK, k); look.fought.value = both ? 1 : 0; look.power.value += ((both ? POWER.fought : held ? POWER.held : POWER.idle) - look.power.value) * k;
    this.half.show(this.ctx.camera.position.distanceTo(this.centre), held, done); this.half.update(dt);
  }
  dispose(): void { this.half.dispose(); this.band.removeFromParent(); this.band.geometry.dispose(); this.band.material.dispose(); }
}
