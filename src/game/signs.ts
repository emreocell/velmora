/** Dünyadaki tebeşir işaretleri: kiminle konuşulacak, kim kovulacak, nereye vurulacak, hangi çan çalınacak, çizim nerede tutulacak. */
import { CustomBlending, InstancedBufferAttribute, InstancedMesh, Matrix4, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import type { Bells } from './bells';
import type { Encounters } from './encounters';
import { guardianName, type Foe } from './foe';
import type { Journey } from './journey';
import type { People } from './people';
import { flatDistance } from './places';
import { ICE_FISH, type Thaw } from './thaw';
import type { Things } from './things';
import { PEOPLE } from './tuning';

export type SignKind = 'talk' | 'foe' | 'strike' | 'bell' | 'sky';
const KIND: Record<SignKind, number> = { talk: 0, foe: 1, strike: 2, bell: 3, sky: 4 };
/** İşaretin yarı boyu, m. */
const SIZE: Record<SignKind, number> = { talk: 0.3, foe: 0.42, strike: 1.1, bell: 0.9, sky: 0.7 };
/** Başın üstünde bırakılan pay, m. */
const ABOVE: Record<SignKind, number> = { talk: 0.62, foe: 0.75, strike: 0, bell: 4.6, sky: 1.5 };
const MOST = 16;
/** Ekrandaki yıldız bundan yakında söner, yerini dünyadaki işaret alır, m. */
export const HANDOVER = { near: 13, far: 19 };
/** Kovulacak düşmanın ve vurulacak yerin işareti bu kadar uzaktan görünür, m. */
const FOE_SEEN = 130, HALF = 0.5, OVER_ICE = 0.9;
/** Duvar ya da tepe ardındaki düşmanın işareti içi boş, küçük ve soluktur; gölgelendiricide `VEILED` türüdür. */
const VEILED = 1.25, VEILED_SIZE = 0.85, VEILED_ALPHA = 0.7;
/** Görüş düşman başına bu aralıkla sınanır, sn; gövdenin bu yüksekliğine bakılır, ışının son payı sayılmaz, m. */
const LOOK_EVERY = 0.25, CHEST = 0.7, SHORT = 0.5;

export interface SignHost { ctx: GameContext; journey: Journey; people: People; encounters: Encounters; bells: Bells; things: Things; thaw: Thaw; /** Bu adımda ipucu veriliyor. */ shows(step: string): boolean }
export interface Sign { kind: SignKind; x: number; y: number; z: number; alpha: number; /** Görüş kesik. */ veiled: boolean }

const fade = (d: number, near: number, far: number): number => Math.min(1, Math.max(0, (far - d) / (far - near)));

export class Signs {
  /** Bu karedeki işaretler; `count` tanesi geçerli. */
  readonly list: Sign[] = Array.from({ length: MOST }, () => ({ kind: 'talk', x: 0, y: 0, z: 0, alpha: 0, veiled: false }));
  count = 0;
  private readonly look = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  private readonly mesh: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly at = new Matrix4();
  private readonly sight = new WeakMap<Foe, { at: number; veiled: boolean }>();
  private readonly eye = new Vector3(); private readonly way = new Vector3(); private readonly ground = new Vector3();
  private time = 0;

  constructor(private readonly host: SignHost) {
    const quad = new PlaneGeometry(2, 2);
    quad.setAttribute('look', this.look);
    this.mesh = new InstancedMesh(quad, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }), MOST);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    host.ctx.scene.add(this.mesh);
  }

  update(time: number, player: Vector3, enabled: boolean, combat: boolean): void {
    this.count = 0;
    this.time = time;
    if (enabled) this.gather(player, combat);
    const { mesh, look, at } = this;
    for (let i = 0; i < this.count; i++) {
      const s = this.list[i]!;
      mesh.setMatrixAt(i, at.makeTranslation(s.x, s.y, s.z));
      look.setXYZ(i, s.veiled ? VEILED : KIND[s.kind], s.alpha, SIZE[s.kind] * (s.veiled ? VEILED_SIZE : 1));
    }
    mesh.count = this.count;
    mesh.visible = this.count > 0;
    if (!this.count) return;
    mesh.instanceMatrix.needsUpdate = look.needsUpdate = true;
    mesh.material.uniforms.time!.value = time;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }

  private gather(player: Vector3, combat: boolean): void {
    const { journey, people, encounters, bells, things } = this.host, { guardian } = encounters;
    if (guardian) {
      const open = guardian.foe.weakPoints;
      if (open) for (const p of open) this.put('strike', p, 1);
      if (!open?.length && guardian.kind === 'cliff-crane') this.nearestBell(bells, player);
      return;
    }
    for (const { when } of journey.needs) {
      const npc = when.on === 'talk' ? when.npc : when.on === 'flag' && when.flag === 'sky.torn' ? 'oda' : null, person = npc && !combat ? people.find(npc) : null;
      if (person?.body) this.put('talk', person.view.position, fade(flatDistance(person.view.position, player), HANDOVER.near, HANDOVER.far), person.body.tall ?? PEOPLE.tall);
      if (when.on === 'defeat' && !guardianName(when.target)) for (const f of encounters.foes) if (f.kind === when.target && f.alive) {
        const veiled = this.veiled(f);
        this.put('foe', f.position, fade(flatDistance(f.position, player), FOE_SEEN * HALF, FOE_SEEN) * (veiled ? VEILED_ALPHA : 1), f.height, veiled);
      }
    }
    if (journey.waiting('defeat', ICE_FISH)) for (const { position, height } of this.host.thaw.closed()) this.put('strike', position, fade(flatDistance(position, player), FOE_SEEN * HALF, FOE_SEEN), height + OVER_ICE);
    if (this.host.shows('windteeth.chimed')) this.put('bell', bells.next.position, 1);
    for (const s of things.left) if (s.kind === 'match') this.put('sky', s.position, fade(flatDistance(s.position, player), HANDOVER.near, HANDOVER.far));
  }
  /** Kamerayla düşmanın göğsü arasında duvar ya da tepe var mı. */
  private veiled(foe: Foe): boolean {
    let seen = this.sight.get(foe);
    if (!seen) this.sight.set(foe, seen = { at: -Infinity, veiled: false });
    if (Math.abs(this.time - seen.at) < LOOK_EVERY) return seen.veiled;
    const { camera, terrain, solids } = this.host.ctx, { eye, way } = this;
    eye.setFromMatrixPosition(camera.matrixWorld);
    way.copy(foe.position).sub(eye).y += foe.height * CHEST;
    const far = way.length() - SHORT;
    way.normalize();
    seen.at = this.time;
    return seen.veiled = far > 0 && (solids.raycast(eye, way, far, 0) < far || terrain.raycast(eye, way, far, this.ground) !== null);
  }
  private nearestBell(bells: Bells, player: Vector3): void {
    let best: Vector3 | null = null;
    for (const { position } of bells.spots) if (!best || flatDistance(position, player) < flatDistance(best, player)) best = position;
    if (best) this.put('bell', best, 1);
  }
  private put(kind: SignKind, p: Vector3, alpha: number, tall = 0, veiled = false): void {
    if (alpha <= 0 || this.count === MOST) return;
    const s = this.list[this.count++]!;
    s.kind = kind; s.x = p.x; s.y = p.y + tall + ABOVE[kind]; s.z = p.z; s.alpha = alpha; s.veiled = veiled;
  }
}

/** Uzakta küçülüp kaybolmasın: bu uzaklıktan sonra ekrandaki boyu sabittir, m. */
const STEADY = 11;
const VERTEX = /* glsl */ `
attribute vec3 look; varying vec2 vUv; varying vec2 vLook; uniform float time;
void main() {
  vUv = position.xy; vLook = look.xy;
  vec4 c = viewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = look.z * max(1.0, -c.z / ${STEADY.toFixed(1)} * (look.x == 2.0 ? 0.55 : 1.0));
  if (look.x != 2.0) c.y += size * 0.12 * sin(time * 2.4 + instanceMatrix[3].x);
  c.xy += position.xy * size;
  gl_Position = projectionMatrix * c;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vUv; varying vec2 vLook; uniform float time;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float talk(vec2 p) {
  float tail = max(abs(p.x + 0.16 + (p.y + 0.3) * 0.25) - 0.17 * clamp((p.y + 0.72) / 0.42, 0.0, 1.0), abs(p.y + 0.42) - 0.3);
  return min(box(p - vec2(0.0, 0.12), vec2(0.72, 0.44), 0.34), tail);
}
float bell(vec2 p) {
  float wide = 0.2 + 0.1 * smoothstep(0.5, 0.2, p.y) + 0.2 * smoothstep(0.0, -0.35, p.y), body = max(abs(p.x) - wide * sqrt(clamp((0.55 - p.y) / 0.3, 0.0, 1.0)), abs(p.y - 0.08) - 0.44);
  return min(min(body, line(p, vec2(-0.5, -0.38), vec2(0.5, -0.38)) - 0.05), length(p - vec2(0.0, -0.56)) - 0.11);
}
void main() {
  float kind = vLook.x, edge = fwidth(vUv.x) * 1.2, wob = noise(vUv * 5.0) * 0.05 - 0.025, d = 9.0, hole = 9.0;
  vec2 p = vUv + wob;
  vec3 chalk = vec3(1.0, 0.95, 0.8);
  if (kind < 0.5) {
    d = talk(p);
    for (int i = 0; i < 3; i++) hole = min(hole, length(p - vec2(float(i - 1) * 0.36, 0.12)) - 0.1 - 0.03 * sin(time * 3.0 - float(i)));
  } else if (kind < 1.5) {
    d = min(line(p, vec2(-0.5, 0.34), vec2(0.0, -0.24)), line(p, vec2(0.0, -0.24), vec2(0.5, 0.34))) - 0.13;
    chalk = vec3(1.0, 0.5, 0.26);
    if (kind > 1.1) { d = abs(d + 0.012) - 0.036; chalk = vec3(0.95, 0.66, 0.5); }
  } else if (kind < 2.5) {
    float breath = 0.62 + 0.09 * sin(time * 4.0), r = length(p), a = atan(p.y, p.x) + time * 0.5, q = abs(mod(a, 1.5708) - 0.7854);
    d = min(abs(r - breath) - 0.045, max(q * r - 0.05, abs(r - breath - 0.12) - 0.13));
    chalk = vec3(1.0, 0.78, 0.3);
  } else if (kind < 3.5) d = bell(p);
  else {
    vec2 s = abs(p); float star = pow(s.x + 1e-4, 0.5) + pow(s.y + 1e-4, 0.5) - 0.78;
    d = min(star * 0.45, abs(length(p) - 0.78) - 0.03);
  }
  float grain = 0.86 + 0.14 * noise(vUv * 26.0), ink = smoothstep(edge, -edge, d) * smoothstep(-edge, edge, hole);
  // Çevresindeki lacivert leke işareti açık göğün önünde de okutur.
  float shade = smoothstep(0.26, -0.06, d) * 0.62, alpha = max(ink, shade) * vLook.y;
  gl_FragColor = vec4(mix(vec3(0.05, 0.06, 0.17) * shade, chalk * grain * 1.15, ink) * vLook.y, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
