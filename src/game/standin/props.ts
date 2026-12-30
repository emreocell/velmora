import * as THREE from 'three';
import { ball, fuse, PAINT, painted, put, tint, turned } from '../../player/sculpt';
import type { Prop, Spot } from '../things';
import { sunwort } from './herb';

const { sin, cos } = Math;

const sheet = (): THREE.BufferGeometry => {
  const g = new THREE.PlaneGeometry(0.5, 0.62, 12, 14), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * sin(p.getX(i) * 7) + 0.04 * cos(p.getY(i) * 6));
  g.computeVertexNormals();
  return tint(g, '#f6e8c4', '#cdb184');
};
const rough = (r: number, seed: number): THREE.BufferGeometry => {
  const g = ball(r, 26), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, k = 1 + 0.07 * sin(x * 3.1 + seed) * cos(y * 4.3 + seed * 2) + 0.05 * sin(z * 6.2 + y * 3 + seed); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
};
const stone = (seed: number): THREE.BufferGeometry[] => [tint(put(rough(0.5, seed), { at: [0, 0.72, 0], size: [0.82, 1.7, 0.42], turn: [0.05, 0, 0.06] }), '#b8ae9a', '#5e5a74'), tint(put(rough(0.3, seed + 3), { at: [0.42, 0.08, 0.12], size: [1.2, 0.6, 1] }), '#a79f8f', '#55526e'), tint(put(rough(0.24, seed + 5), { at: [-0.44, 0.06, -0.1], size: [1.2, 0.6, 1] }), '#a79f8f', '#55526e')];
const cairn = (seed: number): THREE.BufferGeometry[] => [0.36, 0.28, 0.21, 0.14].map((r, i) => tint(put(rough(r, seed + i), { at: [sin(i * 2.1) * 0.05, [0.16, 0.46, 0.7, 0.88][i]!, cos(i * 1.7) * 0.04], size: [1.15, 0.62, 1] }), '#bdb29c', '#6a647c'));

/** Uzaktan seçilsin diye asıllarından iri duran eşyalar. */
const LARGE = { 'half-drawing': 2.6, 'root-page': 1.7, 'bell-clapper': 1.9 } as Record<string, number>;
/** Gölgede de rengini koruyanlar. */
const OWN_LIGHT = { sunwort: '#4a2c00', 'half-drawing': '#7a6238', 'root-page': '#6a5a3c' } as Record<string, string>;
/** Gövdesi başka modelde olanlar: Camsırt'ın sırtındaki şişeler. Buradan yalnız ışıkları gelir. */
export const BODIED: ReadonlySet<string> = new Set(['oda-letter']);
/** Uçuşan kâğıt durağının bu kadar üstünde döner, m. */
const DRIFT = 1.6;
/** Eşya kimliğine göre parça listesi. */
export const SHAPES: Record<string, () => THREE.BufferGeometry[]> = {
  sunwort,
  'oda-staff': () => [tint(put(turned([[0.01, 0.82], [0.024, 0.6], [0.02, 0.2], [0.026, -0.2], [0.02, -0.6], [0.008, -0.82]], 10), { at: [0, 0.62, 0], turn: [0.55, 0, 0.35] }), PAINT.wood, PAINT.woodDark), tint(put(new THREE.TorusGeometry(0.12, 0.017, 9, 34, 5.4), { at: [-0.32, 1.4, 0.48], turn: [0.55, 0, 0.35] }), '#ffd98a', PAINT.brass)],
  'half-drawing': () => [sheet()],
  'root-page': () => [put(sheet(), { at: [0, 0.4, 0], turn: [-0.9, 0.3, 0.2] }), put(sheet(), { at: [0.12, 0.3, 0.1], turn: [-1.2, -0.5, 0] })],
  'bell-clapper': () => [tint(put(ball(0.13, 18), { at: [0, 0.2, 0], size: [1, 1.15, 1] }), '#e6b455', '#8a5428'), tint(put(turned([[0.01, 0.62], [0.035, 0.58], [0.028, 0.3], [0.04, 0.1], [0.01, 0.05]], 14), { at: [0, 0.22, 0], turn: [0, 0, 0.25] }), '#c98d3c', '#74452c')],
};
const GLOW: Record<Spot['kind'], number> = { take: 1, match: 1, /** Keşifler görevle karışmasın diye soluktur. */ read: 0.32, view: 0.32, talk: 0, ring: 0 };

/** Yerleri dolduran sade eşya ve keşif modelleri; üstlerinde ince bir ışık döner. */
export const standInProp = (spot: Spot): Prop => new Marker(spot);

class Marker implements Prop {
  readonly object = new THREE.Group();
  private readonly body: THREE.Mesh | null = null;
  private readonly paint = painted({ vertexColors: true, side: THREE.DoubleSide });
  private readonly glint: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Alınacak eşyanın üstünde yükselen ışık; uzaktan bulunur, yanına varınca söner. */
  private readonly beam: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private readonly spins: boolean;

  constructor(private readonly spot: Spot) {
    let seed = 0;
    for (const c of spot.key) seed = (seed * 31 + c.charCodeAt(0)) % 997;
    const parts = spot.loose ? null : SHAPES[spot.id]?.() ?? (spot.id.startsWith('stone.') ? stone(seed) : spot.kind === 'match' || BODIED.has(spot.id) ? null : cairn(seed));
    this.spins = spot.id === 'half-drawing';
    if (parts) {
      const own = OWN_LIGHT[spot.id];
      if (own) this.paint.emissive.set(own);
      this.body = new THREE.Mesh(fuse(parts), this.paint);
      this.body.castShadow = this.body.receiveShadow = true;
      this.body.rotation.y = seed;
      this.body.scale.setScalar(LARGE[spot.id] ?? 1);
      if (this.spins) this.body.position.y = DRIFT;
      this.object.add(this.body);
    }
    this.glint = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { time: { value: 0 }, power: { value: 1 }, seed: { value: seed } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.glint.position.y = this.spins ? DRIFT : spot.kind === 'take' ? 0.75 : 1.15;
    this.glint.renderOrder = 5;
    this.object.add(this.glint);
    if (spot.kind !== 'take') return;
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, uniforms: { time: { value: 0 }, seed: { value: seed } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 4;
    this.object.add(this.beam);
  }
  update(time: number, found: boolean): void {
    const u = this.glint.material.uniforms;
    u.time!.value = time;
    if (this.beam) this.beam.material.uniforms.time!.value = time;
    u.power!.value = found ? 0 : GLOW[this.spot.kind];
    if (this.spins && this.body) this.body.rotation.set(sin(time * 1.3) * 0.5, time * 1.1, sin(time * 0.9) * 0.4);
  }
  dispose(): void { this.object.removeFromParent(); this.body?.geometry.dispose(); this.paint.dispose(); this.glint.geometry.dispose(); this.glint.material.dispose(); this.beam?.geometry.dispose(); this.beam?.material.dispose(); }
}
/** Dik duran, hep kameraya dönük şerit: 9 m boy, uzakta genişler. */
const BEAM_VERTEX = /* glsl */ `
varying vec2 vUv; varying float vNear;
void main() {
  vUv = position.xy;
  vec3 base = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, to = cameraPosition - base; float d = length(to.xz);
  vec3 side = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-5, 0.0, 0.0));
  vNear = smoothstep(5.0, 11.0, d);
  gl_Position = projectionMatrix * viewMatrix * vec4(base + side * position.x * (0.6 + d * 0.009) + vec3(0.0, position.y * 9.0, 0.0), 1.0);
}`;
const BEAM_FRAGMENT = /* glsl */ `
varying vec2 vUv; varying float vNear; uniform float time, seed;
void main() {
  float x = abs(vUv.x), y = vUv.y, fade = smoothstep(0.0, 0.05, y) * pow(1.0 - y, 1.3);
  float wave = 0.82 + 0.18 * sin(y * 22.0 - time * 2.6 + seed);
  float core = smoothstep(0.2, 0.0, x), soft = pow(max(0.0, 1.0 - x), 2.0);
  float c = (core * 0.75 + soft * 0.42) * fade * wave * mix(0.25, 1.0, vNear);
  // Kenarı koyu altındır: açık göğün ve ekinin önünde de seçilir.
  gl_FragColor = vec4(mix(vec3(1.0, 0.5, 0.06), vec3(1.0, 0.88, 0.5), core) * c * 1.3, min(1.0, c * 1.1));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * 0.75; c.z += 0.3; gl_Position = projectionMatrix * c; }';
const FRAGMENT = /* glsl */ `
varying vec2 vUv; uniform float time, power, seed;
void main() {
  float r = length(vUv), a = atan(vUv.y, vUv.x), c = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = fract(time * 0.23 + float(i) * 0.2 + seed), t = float(i) * 2.4 + time * 0.5 + seed;
    vec2 p = vUv - vec2(cos(t) * 0.5 * (1.0 - k * 0.4), k * 1.5 - 0.75);
    c += (smoothstep(0.045, 0.0, length(p)) + smoothstep(0.11, 0.0, abs(p.x) * 5.0 + abs(p.y)) * 0.7) * sin(k * 3.1416);
  }
  c += smoothstep(1.0, 0.0, r) * smoothstep(1.0, 0.0, r) * 0.13 * (0.8 + 0.2 * sin(time * 2.0 + a));
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * c * power, c * power * 0.15);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
