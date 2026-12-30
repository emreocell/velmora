import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng, Terrain } from '../../contracts';
import { openable } from '../../render/cutaway';
import { paintMaterial } from '../../render/paintMaterial';

const GRAVITY = 17, BOUNCE = 0.3, GRIP = 0.42, CUTS = 11;
/** Yerde kalış ve toprağa gömülüş, sn. */
const REST = 3.2, SINK = 1.4;
/** Kalkan levhanın fırlayışı, sn, ve yatma açısı, rad. */
const HEAVE = 0.13, TILT = 0.75;
/** Boyu bundan küçük parça bir kez seker, büyüğü oturur. */
const HEAVY = 0.55;

/** Yontma kesimin altı yüzü: eksen, uzaklık. */
const HEWN = [[1, 0, 0, 0.72], [-1, 0, 0, 0.66], [0, 1, 0, 0.55], [0, -1, 0, 0.6], [0, 0, 1, 0.62], [0, 0, -1, 0.68]] as const, SLANT = 0.09;

/** Düzlemlerle yontulmuş, kenarı yumuşak taş. `flat` yassıltır; `hewn` duvardan kopmuş köşeli kesme taştır. */
function rock(rng: Rng, flat: number, hewn: boolean): T.BufferGeometry {
  const ball = new T.IcosahedronGeometry(1, hewn ? 6 : 3);
  ball.deleteAttribute('normal');
  ball.deleteAttribute('uv');
  const g = mergeVertices(ball), p = g.getAttribute('position') as T.BufferAttribute, v = new T.Vector3();
  const slant = (): number => rng.range(-SLANT, SLANT);
  const cuts = hewn ? HEWN.map(([x, y, z, d]) => ({ n: new T.Vector3(x + slant(), y + slant(), z + slant()).normalize(), d })) : Array.from({ length: CUTS }, () => ({ n: new T.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize(), d: rng.range(0.52, 0.8) }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1;
    for (const c of cuts) { const k = c.n.dot(v); if (k > 0.05) r = Math.min(r, c.d / k); }
    v.multiplyScalar(r * 1.2);
    p.setXYZ(i, v.x, v.y * flat, v.z);
  }
  g.computeVertexNormals();
  ball.dispose();
  return g;
}

interface Piece { on: boolean; rising: boolean; born: number; size: number; floor: number; landed: number; readonly at: T.Vector3; readonly v: T.Vector3; readonly turn: T.Quaternion; readonly axis: T.Vector3; spin: number }

/** Uçuşan parçalar ve yerden kalkan levhalar. Dolunca en eskinin yerini alır; bir süre yerde kalır, sonra gömülür. */
export class Rubble {
  readonly object: T.InstancedMesh;
  private readonly pieces: Piece[];
  private next = 0;
  private clock = 0;
  private busy = false;
  private readonly m = new T.Matrix4();
  private readonly s = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly tint = new T.Color();

  constructor(parent: T.Object3D, private readonly rng: Rng, private readonly terrain: Terrain, capacity: number, private readonly color: T.Color, o: { flat?: number; glow?: string; transparent?: boolean; hewn?: boolean } = {}) {
    this.object = new T.InstancedMesh(rock(rng, o.flat ?? 0.8, o.hewn ?? false), openable(paintMaterial({ color: '#ffffff', space: 'object', brush: 0.7, brushScale: 0.7, rim: 0.8, ...(o.glow ? { emissive: o.glow, emissiveIntensity: 0.35 } : {}), ...(o.transparent ? { transparent: true, opacity: 0.86 } : {}) }), false), capacity);
    this.object.castShadow = this.object.receiveShadow = true;
    this.object.frustumCulled = false;
    this.pieces = Array.from({ length: capacity }, () => ({ on: false, rising: false, born: 0, size: 1, floor: 0, landed: -1, at: new T.Vector3(), v: new T.Vector3(), turn: new T.Quaternion(), axis: new T.Vector3(), spin: 0 }));
    for (let i = 0; i < capacity; i++) this.object.setColorAt(i, color);
    parent.add(this.object);
    this.clear();
  }

  /** Merkezden dışa savrulan `n` parça. `up` ve `out` hız, m/s. */
  burst(at: T.Vector3, n: number, radius: number, size: number, up: number, out: number, dir?: T.Vector3): void {
    const { rng } = this;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2), r = radius * Math.sqrt(rng.next()), k = rng.range(0.45, 1.1), p = this.take(size * rng.range(0.25, 1) ** 1.6);
      p.at.set(at.x + Math.cos(a) * r, at.y + 0.1, at.z + Math.sin(a) * r);
      p.v.set(Math.cos(a) * out * k, up * rng.range(0.4, 1.1), Math.sin(a) * out * k);
      if (dir) p.v.addScaledVector(dir, out * rng.range(0.5, 1.3));
      p.spin = rng.range(3, 11);
      p.rising = false;
    }
  }
  /** Çemberde dışa yatmış, yerden kalkan levhalar. */
  heave(at: T.Vector3, n: number, radius: number, size: number): void {
    const { rng } = this, first = rng.range(0, 6);
    for (let i = 0; i < n; i++) {
      const a = first + (i + rng.range(-0.3, 0.3)) * Math.PI * 2 / n, r = radius * rng.range(0.6, 1.05), p = this.take(size * rng.range(0.6, 1.15));
      p.at.set(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
      p.floor = p.at.y = this.terrain.heightAt(p.at.x, p.at.z);
      p.axis.set(-Math.sin(a), 0, Math.cos(a));
      p.turn.setFromAxisAngle(p.axis, -TILT * rng.range(0.5, 1.2)).multiply(this.q.setFromAxisAngle(this.s.set(0, 1, 0), rng.range(0, 6)));
      p.landed = this.clock;
      p.rising = true;
    }
  }
  update(dt: number): void {
    this.clock += dt;
    if (!this.busy) return;
    this.busy = false;
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i]!;
      if (!p.on) { this.object.setMatrixAt(i, this.m.makeScale(0, 0, 0)); continue; }
      this.busy = true;
      if (p.landed < 0) this.fly(p, dt);
      const lain = p.landed < 0 ? 0 : this.clock - p.landed, gone = T.MathUtils.smoothstep(lain, REST, REST + SINK), up = p.rising ? 1 - (1 - Math.min(1, lain / HEAVE)) ** 3 : 1;
      if (gone >= 1) p.on = false;
      const y = p.at.y + (p.rising ? (up - 0.8) * p.size * 0.7 : 0) - gone * p.size * 1.4;
      this.object.setMatrixAt(i, this.m.compose(this.s.set(p.at.x, y, p.at.z), p.turn, SCALE.setScalar(p.size * (p.on ? 1 : 0))));
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
  clear(): void {
    this.next = this.clock = 0;
    for (const [i, p] of this.pieces.entries()) { p.on = false; this.object.setMatrixAt(i, this.m.makeScale(0, 0, 0)); }
    this.object.instanceMatrix.needsUpdate = true;
  }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); (this.object.material as T.Material).dispose(); this.object.dispose(); }

  private take(size: number): Piece {
    const i = this.next, p = this.pieces[i]!, k = this.rng.range(0.72, 1.12);
    this.next = (i + 1) % this.pieces.length;
    this.busy = p.on = true;
    p.size = size;
    p.landed = -1;
    p.born = this.clock;
    p.axis.set(this.rng.range(-1, 1), this.rng.range(-1, 1), this.rng.range(-1, 1)).normalize();
    p.turn.setFromAxisAngle(p.axis, this.rng.range(0, 6));
    this.object.setColorAt(i, this.tint.copy(this.color).multiplyScalar(k));
    this.object.instanceColor!.needsUpdate = true;
    return p;
  }
  private fly(p: Piece, dt: number): void {
    p.v.y -= GRAVITY * dt;
    p.at.addScaledVector(p.v, dt);
    p.turn.premultiply(this.q.setFromAxisAngle(p.axis, p.spin * dt));
    const floor = this.terrain.heightAt(p.at.x, p.at.z) + p.size * 0.22;
    if (p.at.y > floor || p.v.y > 0) return;
    p.at.y = floor;
    if (p.size > HEAVY || p.v.y > -2.5) { p.landed = this.clock; return; }
    p.v.set(p.v.x * GRIP, -p.v.y * BOUNCE, p.v.z * GRIP);
    p.spin *= 0.5;
  }
}
const SCALE = new T.Vector3();
