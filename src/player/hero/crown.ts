/** Asanın süzülen başı: sırttaki sap dibinden yukarı toza çözülür, kalan halka omzun ardında yaylı gecikmeyle süzülür. Asa ele gelince halka uçar, sap ondan aşağı yeniden çizilir. Başka silah seçiliyken de yanındadır: küçük, sönük ve geride. */
import { Group, Quaternion, Vector2, Vector3, type Object3D } from 'three';
import type { Element, Rng } from '../../contracts';
import { ease, lerp, Spring, toward, wrap } from '../maths';
import type { Tier } from './arsenal';
import { Fume } from './fume';

/** Asanın dibi ve tepesi, kendi uzayında, m. */
const FOOT = -1.03, TOP = 0.98;
/** Kademenin halkası bu yükseklikten yukarısıdır, m; süzülürken bu ölçektedir. */
const NECK: Record<Tier, number> = { 1: 0.29, 2: 0.275, 3: 0.29, 4: 0.2 }, SIZE: Record<Tier, number> = { 1: 0.95, 2: 0.92, 3: 0.72, 4: 0.8 };
/** Sırtta bu kadar bekler; sap `melt` içinde, elden bırakılan asanınki `drop` içinde çözülür; ele gelirken `draw` içinde çizilir, sn. */
export const PACE = { rest: 2.5, melt: 0.85, drop: 0.2, draw: 0.13 } as const;
const UP = (NECK[1] - FOOT) / PACE.melt, AWAY = (NECK[1] - FOOT) / PACE.drop, DOWN = (TOP - FOOT) / PACE.draw;
/** Çözülen ve yeniden çizilen her metrede kopan tane. */
const GRAINS = { melt: 95, draw: 30 } as const;
/** Baş kemiğine göre yeri: sağa, yukarı, geriye, m; nişangâh başın sağından geçer, halka onun üstünde kalır. `saddle`: at sırtında kadraj daralır, sola geçer. `aside`: konuşmada ve nişanda sol omzun ardı. */
const SEAT = { home: new Vector3(0.27, 0.46, 0.24), saddle: new Vector3(-0.3, 0.36, 0.24), aside: new Vector3(-0.24, 0.3, 0.52) } as const, MOVES = 3.2;
/** Başka silah seçiliyken: sol omzun üstü, daha geride; kahraman yan dönünce de nişangâhın üstünden geçer. Ölçek, ışık ve yayların payı. */
const SPARE = { home: new Vector3(-0.36, 0.37, 0.4), saddle: new Vector3(-0.44, 0.16, 0.36), aside: new Vector3(-0.5, 0.02, 0.56), size: 0.74, light: 0.5, arcs: 0.18 } as const;
/** Yay: sıklık (Hz), sönüm; gövdeyle birlikte taşınan pay; en uzun gecikme, m; bundan uzağa taşınan ışınlanmıştır, m. */
const LAG = { hertz: 1.25, damping: 0.62, carry: 0.88, most: 0.34, settle: 3.5, leap: 3 } as const;
/** Nefes, dönüş (rad/sn; `linger` yüzü dönükken oyalanır, yanını çabuk geçer), gecikmeyle yatış (rad/m) ve sırttan kalkarken yukarı atılış (m/sn). */
const DRIFT = { bob: 0.028, rate: 1.5, spin: 0.8, linger: 0.75, lean: 1.1, hop: 1.5, still: 0.45, turn: 5 } as const, /** Seçilince parlayış, 1/sn. */ PRIDE = 6;
/** Kesik kenardaki kor: çözülürken ve süzülürken. */
const EMBER = { alive: 1, resting: 0.28 } as const;

/** Kesimin yönü: x bu yükseklikten aşağısı yok, y kenardaki kor. */
export type Cut = { value: Vector2 };
export type Spot = keyof typeof SEAT;
export interface CrownView { /** Asa elde, sapta ya da sunakta. */ held: boolean; /** Seçili silah asa. */ chosen: boolean; /** Asa kazanılmış; yoksa halka da yoktur. */ owned: boolean }

export class Crown {
  /** Halkanın ortası; kahraman köküne bağlıdır. */ readonly float = new Group();
  /** Asanın süzülürken bağlandığı yer: tutma noktası halkanın altındadır. */ readonly seat = new Group();
  readonly fume: Fume;
  tier: Tier = 1; element: Element | null = null; spot: Spot = 'home'; /** 1: dönmez. */ calm = 0; /** Çanta: seçili asa hep bütün. */ whole = false; /** Çizilmeyen asanın yayları da yoktur. */ veiled = false;
  private rested = 0; private aloft = false; private time = 0; private angle = 0; private leash = 0; private fresh = true; private spill = 0; /** 1 asa seçili, 0 yedekte. */ private pride = 1;
  private readonly at = [0, 1, 2].map(() => new Spring(0, LAG.hertz, LAG.damping)) as [Spring, Spring, Spring];
  private readonly offset = SEAT.home.clone(); private readonly last = new Vector3();

  constructor(private readonly cut: Cut, rng: Rng) { this.fume = new Fume(rng); this.float.add(this.seat); cut.value.set(FOOT, 0); }

  /** Yalnız halka kaldı ve sırttan ayrıldı. */ get floating(): boolean { return this.aloft; }
  /** Hiç görünmüyor. */ get gone(): boolean { return this.cut.value.x >= TOP; }
  /** Sap eksik: gölge düşürmez. */ get bare(): boolean { return this.cut.value.x > 0; }

  /** Asanın ışığından kalan pay. */ get light(): number { return lerp(SPARE.light, 1, this.pride); }
  private solid(v: CrownView): boolean { return v.held || (this.whole && v.chosen); }
  private aim(v: CrownView): number { return this.solid(v) ? FOOT : v.chosen || v.owned ? NECK[this.tier] : TOP; }
  /** Dinlenme süresi geçince kesimi yürütür; asa ele gelince hemen geri çizer. */
  step(dt: number, v: CrownView): void {
    const { value } = this.cut, aim = this.aim(v), was = value.x, solid = this.solid(v); this.rested = solid ? 0 : this.rested + dt;
    if (aim < value.x) value.x = Math.max(aim, value.x - DOWN * dt); else if (!v.chosen || this.rested > PACE.rest || value.x > FOOT) value.x = Math.min(aim, value.x + (v.chosen ? UP : AWAY) * dt);
    this.aloft = !solid && (this.aloft || !v.chosen || value.x >= NECK[this.tier]) && !this.gone; value.y = toward(value.y, value.x !== was ? EMBER.alive : value.x > FOOT ? EMBER.resting : 0, dt * 4);
  }
  /** Işınlanma: canlandırmasız son hâl. */
  snap(v: CrownView): void { this.cut.value.set(this.aim(v), 0); this.rested = this.solid(v) ? 0 : PACE.rest; this.pride = Number(v.chosen); this.aloft = !this.solid(v) && !this.gone; if (this.aloft) this.cut.value.y = EMBER.resting; this.fresh = true; this.fume.clear(); }

  /** Halkanın süzülmeye başladığı yer: sırttaki asanın halkası neredeyse orası. */
  launch(staff: Object3D, middle: number): void {
    staff.updateWorldMatrix(true, false); this.seat.position.y = -middle; p.set(0, middle, 0).applyMatrix4(staff.matrixWorld); this.at.forEach((s, i) => s.set(p.getComponent(i))); this.at[1].velocity = DRIFT.hop; this.leash = Infinity; this.fresh = false;
    staff.getWorldQuaternion(q); this.float.parent!.getWorldQuaternion(root).invert(); this.float.quaternion.copy(root).multiply(q); this.float.position.copy(p); this.float.parent!.worldToLocal(this.float.position); this.float.scale.setScalar(1); this.float.updateWorldMatrix(false, true);
    this.last.set(Infinity, 0, 0); this.angle = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
  }
  /** `staff` çözülürken tane saçar, süzülürken halkayı yürütür. */
  update(dt: number, v: CrownView, staff: Object3D, head: Object3D, middle: number): void {
    const was = this.cut.value.x; this.step(dt, v); this.pride = lerp(this.pride, Number(v.chosen), ease(PRIDE, dt)); const now = this.cut.value.x; this.time += dt;
    if (now !== was && staff.visible) { staff.updateWorldMatrix(true, false); for (this.spill += Math.abs(now - was) * (now > was ? GRAINS.melt : GRAINS.draw); this.spill >= 1; this.spill--) this.fume.shed(staff.matrixWorld, lerp(was, now, (this.spill * 0.618) % 1)); }
    if (this.aloft) this.hover(dt, head, middle);
    this.fume.arcs = this.veiled ? 0 : lerp(this.fume.arcs, this.aloft && now <= NECK[this.tier] ? (v.chosen ? 1 : SPARE.arcs) : 0, ease(this.aloft ? 2.5 : 45, dt)); this.fume.update(dt, this.element, this.float.matrixWorld);
  }
  private hover(dt: number, head: Object3D, middle: number): void {
    const { float, offset, last, at } = this, parent = float.parent!; this.seat.position.y = -middle; offset.lerp((this.pride > 0.5 ? SEAT : SPARE)[this.spot], this.fresh ? 1 : ease(MOVES, dt));
    parent.getWorldQuaternion(root); ahead.set(0, 0, -1).applyQuaternion(root); const yaw = Math.atan2(-ahead.x, -ahead.z), c = Math.cos(yaw), s = Math.sin(yaw);
    head.getWorldPosition(want); want.x += offset.x * c + offset.z * s; want.z += -offset.x * s + offset.z * c; want.y += offset.y + DRIFT.bob * Math.sin(this.time * DRIFT.rate);
    if (last.x === Infinity) last.copy(want); const leapt = this.fresh || last.distanceTo(want) > LAG.leap; if (leapt) { at.forEach((k, i) => k.set(want.getComponent(i))); this.leash = LAG.most; }
    for (let i = 0; i < 3; i++) { const k = at[i]!, to = want.getComponent(i); if (!leapt) k.value += (to - last.getComponent(i)) * LAG.carry; p.setComponent(i, k.step(to, dt)); } last.copy(want);
    p.sub(want); const far = p.length(); this.leash = this.leash === Infinity ? Math.max(far, LAG.most) : lerp(this.leash, LAG.most, ease(LAG.settle, dt)); if (far > this.leash) { p.multiplyScalar(this.leash / far); for (let i = 0; i < 3; i++) at[i]!.value = want.getComponent(i) + p.getComponent(i); }
    if (this.calm > 0.5) this.angle += wrap(yaw + DRIFT.still - this.angle); else this.angle += DRIFT.spin * (1 - DRIFT.linger * Math.cos(2 * (this.angle - yaw))) * dt;
    q.setFromAxisAngle(UPWARD, this.angle); axis.set(-p.z, 0, p.x); const lean = axis.length() * DRIFT.lean; if (lean > 1e-4) q.premultiply(turn.setFromAxisAngle(axis.normalize(), -lean)); // gecikince üstü geride kalır
    float.position.copy(p).add(want); parent.worldToLocal(float.position); float.quaternion.slerp(root.invert().multiply(q), leapt ? 1 : ease(DRIFT.turn, dt)); float.scale.setScalar(lerp(float.scale.x, SIZE[this.tier] * lerp(SPARE.size, 1, this.pride), leapt ? 1 : ease(DRIFT.turn, dt))); this.fresh = false; float.updateWorldMatrix(false, true);
  }
  dispose(): void { this.fume.dispose(); this.float.removeFromParent(); }
}
const UPWARD = new Vector3(0, 1, 0), p = new Vector3(), want = new Vector3(), ahead = new Vector3(), axis = new Vector3(), q = new Quaternion(), root = new Quaternion(), turn = new Quaternion();
