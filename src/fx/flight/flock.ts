/** Uçana katılan beyaz kuşlar: bir süre yanında kanat çırpar, patlamada ya da fazla sokulunca dağılır. */
import { BufferAttribute, DoubleSide, InstancedBufferGeometry, ShaderMaterial, Vector3, type InstancedBufferAttribute, type Mesh } from 'three';
import type { Rng } from '../../contracts';
import { airs } from './airs';
import { airy, FINISH, seats } from './brush';

const COUNT = 13;
/** Katılmak için gereken süre (sn), hız (m/s) ve yükseklik (m); birlikte uçuş ve dağılma süresi, ara. */
const JOIN = { after: 3, speed: 11, above: 9 }, TOGETHER = 13, SCATTER = 4.5, AGAIN = 10;
/** Ürküten yakınlık, m; ürkünce kaçış hızı, m/s; kuşun hedefe asılışı ve hız uyumu, 1/sn. */
const SHY = 1.5, FLEE = 13, PULL = 2.6, MATCH = 2.2;
/** Doğdukları yer: uçanın arkasında ve altında, m. */
const BEHIND = 26, BELOW = 7;
/** Kanat kesitleri: x açıklık, önü, arkası. */
const WING = [[0, 0.17, -0.2], [0.2, 0.26, -0.22], [0.46, 0.27, -0.12], [0.78, 0.13, -0.13], [1.08, -0.1, -0.2], [1.2, -0.22, -0.24]] as const;

const goal = new Vector3(), ahead = new Vector3(), right = new Vector3(), gap = new Vector3();

export class Flock {
  readonly mesh: Mesh;
  private readonly shape = wings();
  private readonly paint = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, side: DoubleSide });
  private readonly at: InstancedBufferAttribute = seats(COUNT, 4);
  private readonly way: InstancedBufferAttribute = seats(COUNT, 4);
  private readonly birds;
  private state: 'away' | 'with' | 'scatter' = 'away';
  private age = AGAIN - JOIN.after;
  private shown = 0;

  constructor(rng: Rng) {
    this.birds = Array.from({ length: COUNT }, (_, i) => {
      const row = Math.ceil((i + 1) / 2), wing = i % 2 ? 1 : -1;
      return { p: new Vector3(), v: new Vector3(), flap: rng.next() * 6, pace: rng.range(0.85, 1.2), size: rng.range(0.8, 1.15), lean: 0,
        // Eğri bir V: uçan, kolların ucunun arasında kalır.
        seat: new Vector3(wing * (2.6 + row * 1.25) + rng.range(-0.5, 0.5), rng.range(-0.6, 1.5) + row * 0.12, 7 - row * 1.4 + rng.range(-0.7, 0.7)) };
    });
    this.shape.setAttribute('at', this.at); this.shape.setAttribute('way', this.way);
    this.shape.instanceCount = COUNT;
    this.mesh = airy(this.shape, this.paint, 2);
    this.mesh.visible = false;
  }

  update(dt: number, hero: Vector3, flow: Vector3, speed: number): void {
    this.age += dt;
    const open = airs.flying && speed > JOIN.speed && airs.clearance > JOIN.above;
    if (this.state === 'away') { if (!open) this.age = Math.min(this.age, AGAIN - JOIN.after); else if (this.age > AGAIN) this.join(hero, flow); }
    else if (this.state === 'with' && (this.age > TOGETHER || airs.burst > 0 || airs.spin > 0 || !airs.flying || airs.clearance < SHY * 2)) this.turn('scatter');
    else if (this.state === 'scatter' && this.age > SCATTER) this.turn('away');
    this.shown += ((this.state === 'with' ? 1 : 0) - this.shown) * (1 - Math.exp(-(this.state === 'with' ? 2.5 : 0.9) * dt));
    this.mesh.visible = this.state !== 'away';
    if (this.mesh.visible) this.fly(dt, hero, flow);
  }
  reset(): void { this.turn('away'); this.age = AGAIN - JOIN.after; this.shown = 0; this.mesh.visible = false; }
  dispose(): void { this.shape.dispose(); this.paint.dispose(); }

  private turn(state: 'away' | 'with' | 'scatter'): void { this.state = state; this.age = 0; }
  private aim(flow: Vector3): void { ahead.copy(flow).normalize(); right.set(-ahead.z, 0, ahead.x).normalize(); }
  private join(hero: Vector3, flow: Vector3): void {
    this.turn('with'); this.aim(flow);
    for (const b of this.birds) {
      b.p.copy(hero).addScaledVector(ahead, -BEHIND + b.seat.z * 2).addScaledVector(right, b.seat.x * 2.6); b.p.y += b.seat.y * 2 - BELOW;
      b.v.copy(flow).multiplyScalar(1.35);
    }
  }
  private fly(dt: number, hero: Vector3, flow: Vector3): void {
    this.aim(flow);
    const fleeing = this.state === 'scatter';
    this.birds.forEach((b, i) => {
      const beat = b.flap * b.pace;
      gap.subVectors(b.p, hero);
      if (fleeing) {
        goal.copy(gap).setY(gap.y * 0.4 + 3.5).normalize().multiplyScalar(FLEE * b.pace).addScaledVector(flow, 0.5);
        b.v.lerp(goal, 1 - Math.exp(-3.2 * dt));
      } else {
        goal.copy(hero).addScaledVector(right, b.seat.x + 0.5 * Math.sin(beat * 0.31)).addScaledVector(ahead, b.seat.z + 0.8 * Math.sin(beat * 0.19 + i)); goal.y += b.seat.y + 0.4 * Math.sin(beat * 0.27);
        goal.sub(b.p).multiplyScalar(PULL).clampLength(0, 16).add(flow);
        b.v.lerp(goal, 1 - Math.exp(-MATCH * b.pace * dt));
        const near = gap.length();
        if (near < SHY * 1.6) b.p.addScaledVector(gap, ((SHY * 1.6 - near) / Math.max(0.2, near)) * dt * 4);
      }
      const side = b.v.x * right.x + b.v.z * right.z;
      b.lean += (Math.max(-1, Math.min(1, side * 0.12)) - b.lean) * (1 - Math.exp(-4 * dt));
      b.p.addScaledVector(b.v, dt);
      b.flap += dt * (fleeing ? 17 : 8 + 5 * Math.max(0, Math.sin(b.flap * 0.11 + i)));
      this.at.setXYZW(i, b.p.x, b.p.y, b.p.z, b.size * (0.45 + 0.55 * this.shown));
      this.way.setXYZW(i, Math.atan2(-b.v.x, -b.v.z), b.lean, b.flap, Math.min(1, this.shown * 1.6));
    });
    this.at.needsUpdate = this.way.needsUpdate = true;
  }
}

function wings(): InstancedBufferGeometry {
  const pos: number[] = [], index: number[] = [];
  for (const s of [-1, 1]) {
    const base = pos.length / 3;
    for (const [x, front, back] of WING) pos.push(s * x, 0.02, -front, s * x, 0, -back);
    for (let i = 0; i < WING.length - 1; i++) { const k = base + i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  // Gövde: gagadan kuyruğa iğ; kuyruk yelpaze.
  const body = pos.length / 3;
  pos.push(0, 0.02, -0.52, -0.09, 0.02, -0.12, 0.09, 0.02, -0.12, 0, 0.1, -0.12, 0, -0.08, -0.08, 0, 0.02, 0.36, -0.13, 0.01, 0.62, 0.13, 0.01, 0.62);
  for (const [a, b, c] of [[0, 1, 3], [0, 3, 2], [0, 4, 1], [0, 2, 4], [1, 5, 3], [3, 5, 2], [1, 4, 5], [4, 2, 5], [5, 6, 7]] as const) index.push(body + a, body + b, body + c);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index);
  return g;
}

const VERTEX = /* glsl */ `
attribute vec4 at, way; varying float vTip, vUp, vFade;
void main() {
  float s = abs(position.x), beat = sin(way.z), late = sin(way.z - 0.9);
  // Omuz iner, uç gecikerek izler.
  vec3 p = vec3(position.x * (1.0 - 0.12 * abs(beat)), position.y + s * (0.16 + 0.55 * beat) + max(0.0, s - 0.5) * (late - beat) * 0.6, position.z + 0.12 * s * late);
  p.y -= 0.04 * beat;
  float cr = cos(way.y), sr = sin(way.y), cy = cos(way.x), sy = sin(way.x);
  p.xy = mat2(cr, -sr, sr, cr) * p.xy;
  p.xz = mat2(cy, -sy, sy, cy) * p.xz;
  vTip = s; vUp = position.y * 4.0 + 0.25 * beat + 0.5 * (1.0 - s); vFade = way.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + p * at.w, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying float vTip, vUp, vFade;
void main() {
  vec3 c = mix(vec3(0.46, 0.52, 0.70), vec3(1.0, 0.95, 0.86), clamp(vUp * (gl_FrontFacing ? 1.0 : 0.72), 0.0, 1.0));
  gl_FragColor = vec4(mix(c, vec3(0.20, 0.21, 0.30), smoothstep(0.92, 1.12, vTip)), vFade);
  ${FINISH}
}`;
