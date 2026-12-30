/** Ödül ışığı: gökten inen boyalı huzme, yerde çizilen halka, silahın çevresinde dönerek yükselen yıldız tozu. Tek çizim ağacı, açılışta kurulur. */
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector3, Vector4, type PointLight, type Side } from 'three';
import { poolOf } from '../combat/pool';
import type { GameContext, Weapon } from '../contracts';
import type { Gift, GearTier } from '../story/rewards';

/** Huzme ve halka ölçüleri, m. */
const BEAM = { height: 11, top: 1.5, foot: 0.95, sides: 48 }, RING = 4.6, LIFTED = 0.06;
const MOTES = 150;
const LAMP = { power: 4, reach: 11, height: 2.3, ahead: 1.7 };
/** Işığın içi ve kenarı: kademeyle altından geceye; kıyafette kumaşın kendi renginden. */
const TINTS: Record<Weapon | 2 | 3 | 4, readonly [string, string]> = {
  2: ['#ffe2a0', '#ff9b3d'], 3: ['#f3f7a8', '#5fbf5a'], 4: ['#cfd6ff', '#7a4fe0'], sword: ['#ffe2a0', '#ff9b3d'], staff: ['#ffe2a0', '#ff9b3d'], bow: ['#ffe2a0', '#ff9b3d'],
};
const ROBES: Record<GearTier, readonly [string, string]> = { 1: ['#ffe2a0', '#ff9b3d'], 2: ['#ffe9b8', '#2f9a8c'], 3: ['#ffe3b0', '#5a6cf0'], 4: ['#d3dcff', '#5d3fe6'] };

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const BEAM_VERTEX = /* glsl */ `
varying vec2 vAt; varying float vFace;
void main() { vAt = uv; vec4 view = modelViewMatrix * vec4(position, 1.0); vFace = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz))); gl_Position = projectionMatrix * view; }`;
/** Işık fırça vuruşlarıyla iner: uzun şeritler, yumuşak kenar, yere varınca açılan ayak. */
const BEAM_FRAGMENT = /* glsl */ `
varying vec2 vAt; varying float vFace; uniform float uTime, uDrop, uShare; uniform vec3 uCore, uEdge; ${NOISE}
void main() {
  // Kenar pikselinde ara değer sıfırın altına düşebilir; üs alınamaz.
  float face = max(vFace, 0.0), turn = abs(vAt.x - 0.5) * 52.0, high = vAt.y, foot = 1.0 - uDrop, swirl = turn + high * 5.0;
  float brush = noise(vec2(swirl, high * 2.2 + uTime * 0.7)) * 0.65 + noise(vec2(swirl * 2.7, high * 5.0 + uTime * 1.3)) * 0.35;
  float streak = smoothstep(0.42, 0.86, brush), front = smoothstep(foot - 0.02, foot + 0.16, high + brush * 0.08);
  float body = pow(face, 1.7) * (0.2 + 0.75 * streak) * front * (1.0 - smoothstep(0.35, 1.0, high));
  body += front * (1.0 - smoothstep(foot, foot + 0.12, high)) * pow(face, 1.2) * 0.5 * (1.0 - uDrop);
  gl_FragColor = vec4(mix(uEdge, uCore, clamp(streak * 0.8 + 0.2, 0.0, 1.0)) * body * uShare, 1.0);
}`;
const RING_VERTEX = /* glsl */ `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** Yerdeki mühür: elle çizilmiş gibi kalınlığı değişen iki halka, aralarında takımyıldız, dışarı koşan dalga. */
const RING_FRAGMENT = /* glsl */ `
varying vec2 vAt; uniform float uTime, uDrop, uShare; uniform vec3 uCore, uEdge; ${NOISE}
float stroke(float r, float at, float wide) { return smoothstep(wide, wide * 0.25, abs(r - at)); }
void main() {
  float r = length(vAt), a = atan(vAt.y, vAt.x), turn = a / 6.2831853 + 0.5, drawn = smoothstep(turn - 0.04, turn + 0.02, uDrop * 1.1);
  float wobble = (noise(vec2(a * 3.0, 4.0)) - 0.5) * 0.018, wide = 0.010 + 0.012 * noise(vec2(a * 5.0, 1.0));
  float ink = stroke(r, 0.52 + wobble, wide) + 0.6 * stroke(r, 0.40 - wobble, wide * 0.6);
  float cell = (a + uTime * 0.12) * 12.0 / 6.2831853, near = abs(fract(cell) - 0.5) * 2.0 * 0.5236 * 0.46, seat = 0.46 + (hash(vec2(floor(cell), 2.0)) - 0.5) * 0.06;
  float star = exp(-length(vec2(near, (r - seat) * 1.0)) * 70.0) * 1.6;
  float ripple = stroke(r, mix(0.2, 1.0, fract(uTime * 0.55)), 0.05) * (1.0 - fract(uTime * 0.55)) * 0.35 * uDrop;
  float pool = exp(-r * r * 5.5) * 0.55 * (0.75 + 0.25 * noise(vAt * 9.0 + uTime * 0.2)) * uDrop;
  gl_FragColor = vec4((mix(uEdge, uCore, 0.75) * (ink * drawn + star * drawn) + mix(uEdge, uCore, exp(-r * 3.0)) * (pool + ripple)) * uShare * smoothstep(1.0, 0.8, r), 1.0);
}`;
const MOTE_VERTEX = /* glsl */ `
attribute vec4 aSeed; varying vec2 vLook; uniform float uTime, uDrop, uShare, uScale;
void main() {
  float life = fract(aSeed.x + uTime * (0.22 + 0.2 * aSeed.y)), angle = aSeed.z * 6.2831853 + uTime * (1.1 + aSeed.y) + life * 5.0, wide = mix(1.15, 0.32, smoothstep(0.0, 0.8, life)) * (0.7 + 0.6 * aSeed.w);
  vec4 view = modelViewMatrix * vec4(cos(angle) * wide, life * 2.9, sin(angle) * wide, 1.0);
  float shine = smoothstep(0.0, 0.15, life) * smoothstep(1.0, 0.6, life);
  vLook = vec2(shine * (0.7 + 0.3 * sin(uTime * 9.0 + aSeed.z * 40.0)) * uDrop * uShare, step(0.72, aSeed.w));
  gl_Position = projectionMatrix * view; gl_PointSize = (0.03 + 0.075 * pow(aSeed.w, 3.0)) * (0.5 + 0.5 * shine) * uScale * projectionMatrix[1][1] / gl_Position.w;
}`;
const MOTE_FRAGMENT = /* glsl */ `
varying vec2 vLook; uniform vec3 uCore, uEdge;
void main() {
  vec2 p = abs(gl_PointCoord - 0.5) * 2.0; float reach = max(0.0, 1.0 - length(p));
  float star = reach * reach * (smoothstep(0.16 * reach, 0.0, p.x) + smoothstep(0.16 * reach, 0.0, p.y)) + pow(reach, 5.0) * 1.6;
  gl_FragColor = vec4(mix(uCore, uEdge, vLook.y * 0.6) * star * vLook.x * 1.4, 1.0);
}`;

export class Glow {
  private readonly group = new Group();
  private readonly uniforms = { uTime: { value: 0 }, uDrop: { value: 0 }, uShare: { value: 0 }, uScale: { value: 1 }, uCore: { value: new Color() }, uEdge: { value: new Color() } };
  private readonly ring: Mesh;
  private readonly owned: { dispose(): void }[] = [];
  private lamp: PointLight | null = null;

  constructor(private readonly ctx: GameContext) {
    const paint = (vertexShader: string, fragmentShader: string, side: Side = DoubleSide): ShaderMaterial => { const m = new ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, blending: AdditiveBlending, transparent: true, depthWrite: false, side }); this.owned.push(m); return m; };
    // Huzmenin yalnız arka yüzü boyanır: ışık kahramanın ardında durur, önünü soldurmaz.
    const tube = new CylinderGeometry(BEAM.top, BEAM.foot, BEAM.height, BEAM.sides, 1, true), beam = new Mesh(tube, paint(BEAM_VERTEX, BEAM_FRAGMENT, BackSide)); beam.position.y = BEAM.height / 2 - 0.2;
    const plate = new PlaneGeometry(RING, RING); this.ring = new Mesh(plate, paint(RING_VERTEX, RING_FRAGMENT));
    const dust = new BufferGeometry(), rng = ctx.rng.fork('odul-tozu'), seeds = new Float32Array(MOTES * 4).map(() => rng.next());
    dust.setAttribute('position', new BufferAttribute(new Float32Array(MOTES * 3), 3)); dust.setAttribute('aSeed', new BufferAttribute(seeds, 4));
    const motes = new Points(dust, paint(MOTE_VERTEX, MOTE_FRAGMENT)); motes.onBeforeRender = (r) => { this.uniforms.uScale.value = r.getViewport(port).w; };
    this.owned.push(tube, plate, dust);
    for (const o of [beam, this.ring, motes]) { o.frustumCulled = false; this.group.add(o); }
    this.group.name = 'odul-isigi'; this.group.visible = false; ctx.scene.add(this.group);
  }

  open(at: Vector3, gift: Gift, tier: GearTier): void {
    const { group, ring, uniforms, ctx } = this, [core, edge] = gift === 'cape' ? ROBES[tier] : TINTS[tier === 1 ? gift : tier];
    uniforms.uTime.value = uniforms.uDrop.value = uniforms.uShare.value = 0; uniforms.uCore.value.set(core); uniforms.uEdge.value.set(edge);
    group.position.copy(at); group.visible = true;
    ring.quaternion.setFromUnitVectors(FACING, ctx.terrain.normalAt(at.x, at.z, up)); ring.position.set(0, LIFTED, 0);
    this.lamp ??= poolOf(ctx).takeLamp();
    this.lamp.color.set(core); this.lamp.distance = LAMP.reach;
  }
  /** `ahead` kahramanın önü; `drop` ışığın inişi ve `share` parlaklığı, 0..1. */
  update(dt: number, ahead: Vector3, drop: number, share: number): void {
    const { uniforms, lamp, group } = this; uniforms.uTime.value += dt; uniforms.uDrop.value = drop; uniforms.uShare.value = share;
    if (!lamp) return;
    lamp.position.copy(group.position).addScaledVector(ahead, LAMP.ahead); lamp.position.y += LAMP.height; lamp.intensity = LAMP.power * drop * share;
  }
  close(): void { this.group.visible = false; if (this.lamp) { poolOf(this.ctx).giveLamp(this.lamp); this.lamp = null; } }
  dispose(): void { this.close(); this.group.removeFromParent(); for (const o of this.owned) o.dispose(); }
}
const port = new Vector4(), up = new Vector3(), FACING = new Vector3(0, 0, 1);
