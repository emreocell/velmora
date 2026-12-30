import * as T from 'three';
import type { Skeleton } from './skeleton';

/** Bir bacak: kalça, diz ve ayak kemiği. Aynı takımdakiler birlikte adım atar. */
export interface LegSpec { hip: string; knee: string; foot: string; team: number }
export interface Stride {
  /** Ayağın yerinden bu kadar uzaklaşınca adım atılır, m. */ reach: number;
  /** Adımda ayağın kalkışı, m. */ lift: number;
  /** En kısa ve en uzun adım, sn. */ time: readonly [number, number];
  /** Kalkan ayağın öne bükülmesi, rad. */ curl?: number;
  /** Uzağa uzanan bacak en çok bu kat uzar. */ stretch?: number;
}
interface Leg extends LegSpec {
  readonly home: T.Vector3; readonly anchor: T.Vector3; readonly from: T.Vector3; swing: number; span: number; lifted: number;
  readonly thigh: T.Vector3; readonly shin: T.Vector3;
  upper: number; lower: number; upperAt: number; lowerAt: number; bend: number; aside: number; placed: boolean; held: boolean;
}
const AHEAD = 0.55, EPS = 0.01, LOOSE = 0.05;
const clamp = T.MathUtils.clamp, wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Basan ayak yerinde kalır, gövde üstünden geçer; uzaklaşınca adım atar. Yön, dönüş ve eğim kendiliğinden doğru çıkar.
 * `weight` 0 iken bacağı poz sürer (uçuş, şaha kalkış); `hold` ayağı istenen yere koyar.
 */
export class Legs {
  readonly weight: Float32Array;
  private readonly legs: Leg[];
  private readonly goal = new T.Vector3();
  private readonly m = new T.Matrix4();
  private readonly q = new T.Quaternion();
  private readonly q2 = new T.Quaternion();
  private readonly s = new T.Vector3();
  private readonly e = new T.Euler();
  private last = 0;

  constructor(private readonly view: Skeleton, specs: readonly LegSpec[], public stride: Stride, private readonly landed?: (at: T.Vector3, leg: number) => void) {
    this.weight = new Float32Array(specs.length).fill(1);
    this.legs = specs.map((spec) => {
      const u = view.rest(spec.knee).clone(), l = view.rest(spec.foot).clone(), home = new T.Vector3();
      for (let b: T.Object3D | null = view.bone(spec.foot); b && (b as T.Bone).isBone; b = b.parent) home.add(view.rest(b.name));
      const upperAt = Math.atan2(u.z, u.y), lowerAt = Math.atan2(l.z, l.y);
      return { ...spec, home, thigh: u, shin: l, anchor: new T.Vector3(), from: new T.Vector3(), swing: -1, span: 1, lifted: 0, upper: Math.hypot(u.y, u.z), lower: Math.hypot(l.y, l.z), upperAt, lowerAt, bend: Math.sign(wrap(upperAt - Math.atan2(u.z + l.z, u.y + l.y))) || 1, aside: u.x + l.x, placed: false, held: false };
    });
  }
  /** Bir ayağın dünyadaki yeri. */
  foot(i: number): T.Vector3 { return this.legs[i]!.anchor; }
  /** Ayakların ve dizlerin dünyadaki yeri ve kalınlığı; sayısını verir. */
  joints(out: T.Vector4[], girth: number): number {
    this.legs.forEach((l, i) => [l.foot, l.knee].forEach((name, j) => { const e = this.view.bone(name).matrixWorld.elements; (out[i * 2 + j] ??= new T.Vector4()).set(e[12]!, e[13]!, e[14]!, girth); }));
    return this.legs.length * 2;
  }
  reset(): void { for (const l of this.legs) { l.placed = l.held = false; l.swing = -1; } }
  /** Bu kare ayağı yerdeki `at` noktasına basar; bırakılınca oradan adım atar. */
  hold(i: number, at: T.Vector3): void { const l = this.legs[i]!; l.anchor.copy(at); l.held = l.placed = true; l.swing = -1; l.lifted = 0; }

  /** Pozdan ve gövdenin yerinden sonra, `settle`den önce. */
  update(dt: number, group: T.Object3D, velocity: T.Vector3, heightAt: (x: number, z: number) => number): void {
    const { stride: s } = this, speed = Math.hypot(velocity.x, velocity.z), sin = Math.sin(group.rotation.y), cos = Math.cos(group.rotation.y);
    const span = clamp(s.reach / Math.max(speed, 0.1), s.time[0], s.time[1]);
    let busy = -1, worst = 0, due = -1;
    for (const l of this.legs) if (l.swing >= 0) busy = l.team;
    this.legs.forEach((l, i) => {
      if (l.held) return;
      const { x, z } = l.home;
      this.goal.set(group.position.x + x * cos + z * sin + velocity.x * span * AHEAD, 0, group.position.z - x * sin + z * cos + velocity.z * span * AHEAD);
      this.goal.y = heightAt(this.goal.x, this.goal.z);
      if (!l.placed || this.weight[i]! < LOOSE) { l.anchor.copy(this.goal); l.placed = true; l.swing = -1; l.lifted = 0; }
      const off = Math.hypot(this.goal.x - l.anchor.x, this.goal.z - l.anchor.z);
      if (l.swing < 0) { if (off > worst) { worst = off; due = l.team; } } else this.swing(l, i, dt);
    });
    if (busy < 0 && worst > s.reach * (due === this.last ? 1.25 : 1)) {
      this.last = due;
      for (const l of this.legs) if (l.team === due && !l.held) { l.swing = 0; l.span = span; l.from.copy(l.anchor); }
    }
    this.legs.forEach((l, i) => { this.solve(l, this.weight[i]!, group); l.held = false; });
  }
  private swing(l: Leg, i: number, dt: number): void {
    l.swing += dt / l.span;
    const k = Math.min(1, l.swing), ease = k * k * (3 - 2 * k);
    l.anchor.lerpVectors(l.from, this.goal, ease);
    l.lifted = Math.sin(Math.PI * k);
    l.anchor.y += l.lifted * this.stride.lift;
    if (k < 1) return;
    l.swing = -1; l.lifted = 0;
    this.landed?.(l.anchor, i);
  }
  /** Kalça ve dizi ayağı hedefe götürecek kadar büker. */
  private solve(l: Leg, k: number, group: T.Object3D): void {
    const { view, goal } = this, hip = view.bone(l.hip), knee = view.bone(l.knee), foot = view.bone(l.foot);
    if (this.stride.stretch) { knee.position.copy(l.thigh); foot.position.copy(l.shin); }
    if (k <= 0.001) return;
    goal.copy(l.anchor); goal.y += l.home.y;
    hip.parent!.updateWorldMatrix(true, false);
    goal.applyMatrix4(this.m.copy(hip.parent!.matrixWorld).invert()).sub(hip.position);
    const x = goal.x - l.aside, y = -Math.hypot(x, goal.y), { z } = goal, far = Math.hypot(y, z), longer = 1 + (clamp(far / (l.upper + l.lower - EPS), 1, this.stride.stretch ?? 1) - 1) * k;
    const upper = l.upper * longer, lower = l.lower * longer, d = clamp(far, Math.abs(upper - lower) + EPS, upper + lower - EPS);
    if (longer > 1) { knee.position.multiplyScalar(longer); foot.position.multiplyScalar(longer); }
    const to = Math.atan2(z, y), up = to + l.bend * Math.acos(clamp((upper ** 2 + d * d - lower ** 2) / (2 * upper * d), -1, 1));
    const low = Math.atan2(Math.sin(to) * d - Math.sin(up) * upper, Math.cos(to) * d - Math.cos(up) * upper), a = up - l.upperAt, b = low - l.lowerAt - a;
    hip.quaternion.slerp(this.q.setFromEuler(this.e.set(a, 0, Math.atan2(x, -goal.y), 'YXZ')), k);
    knee.quaternion.slerp(this.q.setFromEuler(this.e.set(b, 0, 0)), k);
    knee.updateWorldMatrix(true, false);
    knee.matrixWorld.decompose(this.s, this.q, this.s);
    this.q2.setFromEuler(this.e.set(-(this.stride.curl ?? 0.6) * l.lifted, group.rotation.y, 0, 'YXZ'));
    foot.quaternion.slerp(this.q.invert().multiply(this.q2), k);
  }
}
