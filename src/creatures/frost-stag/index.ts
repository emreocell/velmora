import * as T from 'three';
import type { Damage } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import type { Matter } from '../koruyucu/burst';
import { Darts, type DartSpec } from '../koruyucu/darts';
import { Instances } from '../koruyucu/effects';
import { Guardian, HOP, pulse, smooth, type Move, THIRDS } from '../koruyucu/encounter';
import { Legs, type Stride } from '../koruyucu/legs';
import { Mood } from '../koruyucu/mood';
import { Spikes } from '../koruyucu/spikes';
import type { SkinnedView } from '../koruyucu/view';
import { Floes } from './floes';
import { iceMaterial, LANCE, shard } from './ice';
import { Beam, Herd } from './light';
import { BEATS, POSES } from './poses';

type Vec = readonly [number, number, number];
/** Düğümün taşıdığı hasar ve isabet payı, m. */
const KNOT = { hp: 150, reach: 2 };
const KNOTS: readonly Vec[] = [[-1.51, 10.94, -2.78], [1.51, 10.94, -2.78], [-4.36, 11.21, -0.1], [4.36, 11.21, -0.1]];
/** Düğüm halkası: [ağ, boy, açı, eğim]. */
const PIECES: readonly (readonly [number, number, number, number])[] = [[0, 1, 0, 0.05], [1, 1.05, 2.5, -0.1], [1, 0.98, 4.1, 0.12], [2, 1.2, 5.2, -0.3], [2, 0.86, 1.5, 0.4]];
/** Halkanın sardığı boynuz dalının yönü: iç ve dış düğüm. */
const BRANCH: readonly Vec[] = [[0.95, 0.12, 0.74], [0.84, 0.32, 0.62]];
const HALO = 0.74, GLOW = '#5c9a94', LID = 0.98;
const WALK: Stride = { reach: 1.9, lift: 0.75, time: [0.24, 0.5], curl: 0.9 }, GALLOP: Stride = { reach: 3.4, lift: 1.5, time: [0.13, 0.2], curl: 1.5 };
const CHARGE = { speed: 25, run: 1.05, over: 7, reach: 3.3, steer: 0.5, crack: 0.085 };
const LEAP = { off: 0.72, high: 6.5, stand: 5 };
const STOMP = { at: 4.2, rings: [5.5, 9, 12.5, 16], step: 0.24 };
const SWEEP = { time: 1.05, half: 9, reach: 1.7 };
const SPIKE = { damage: 14, high: 2.4, reach: 0.42 };
const SHARD: DartSpec = { speed: 30, damage: 10, element: 'frost', reach: 0.6, life: 2.4, wait: 0.55, size: 1.5, roll: 2 };
const SHARDS = [6, 9, 11];
const GHOST = { damage: 18, reach: 3, high: 6 };
/** Kırılan buzda duran üşür. */
const CHILL = { damage: 3, element: 'frost', life: 5, warn: 0.9, height: 1 } as const;
const LAKE = 30, DUSK = { dark: 0.72, gale: 0.5 };
const MATTER: Matter = {
  stone: '#a9cfe6', dust: '#e6f0fa', ink: '#f6fcff', edge: '#a8e6f2', shed: { cell: CELL.flake, color: '#eef4ff', size: 0.34, flap: 3 },
  scar: { deep: '#123a58', lip: '#d6ecf6' }, rubble: { flat: 0.7, glow: '#2c6d8f' },
};
const UP = new T.Vector3(0, 1, 0);

export class FrostStag extends Guardian {
  readonly kind = 'frost-stag';
  readonly model = this.kind;
  readonly height = 13;
  readonly radius = 5;
  readonly maxHp = 7500;
  readonly moves: Move[] = [
    { name: 'gore', lead: 0.95, recovery: 0.7, radius: 7.8, damage: 16, element: 'frost', far: 9, air: 'never', ring: 'none', chain: 'gore2', weight: 1.2 },
    { name: 'gore2', lead: 0.55, recovery: 0.7, radius: 7.8, damage: 15, element: 'frost', link: true, ring: 'none', chain: 'toss' },
    { name: 'toss', lead: 1.1, recovery: 1.45, radius: 3.4, damage: 24, element: 'frost', link: true, lock: 0.8 },
    { name: 'charge', lead: 1.35, recovery: 2.2, radius: 3, damage: 30, element: 'frost', near: 10, far: 40, air: 'never', ring: 'none', lock: 0.86, foresee: 0.3, chain: 'charge2', weight: 1.4 },
    { name: 'charge2', lead: 0.95, recovery: 2.4, radius: 3, damage: 28, element: 'frost', link: true, ring: 'none', lock: 0.84, foresee: 0.35 },
    { name: 'leap', lead: 1.55, recovery: 1.5, radius: 4.6, damage: 27, element: 'frost', near: 8, far: 30, air: 'never', lock: 0.62, foresee: 0.4 },
    { name: 'rear', lead: 1.75, recovery: 1.8, radius: 5.4, damage: 26, element: 'frost', far: 13, ring: 'self', around: true, weight: 0.9 },
    { name: 'beam', lead: 1.55, recovery: 1.95, radius: 2, damage: 20, element: 'frost', near: 7, far: 40, lock: 0.8, foresee: 0.2, weight: 0.9 },
    { name: 'shards', lead: 1.1, recovery: 1.35, radius: 2, damage: 10, element: 'frost', near: 6, far: 42, ring: 'none', weight: 0.9 },
    { name: 'kick', lead: 0.6, recovery: 0.85, radius: 7.2, damage: 20, element: null, far: 9, air: 'never', ring: 'none', behind: true, weight: 4 },
    { name: 'herd', lead: 1.5, recovery: 1.5, radius: 6, damage: 18, element: 'frost', near: 4, far: 40, phase: 1, around: true, weight: 1.3 },
  ];
  readonly weakPoints = KNOTS.map(() => new T.Vector3());
  /** Düğümlerin kalan canı. */ readonly knots = new Float32Array(KNOTS.length);
  get parts(): Float32Array { return this.knots; }
  protected readonly poses = POSES;
  protected readonly beats = BEATS;
  protected readonly gait = { near: 7, far: 17, speed: 5, side: 0.8, turn: 1.9, leash: 29 };
  protected readonly grit = { hide: 0.42, soft: 1.5, tough: 320, down: 5.2 };
  protected readonly gates = THIRDS;
  protected readonly matter = MATTER;
  protected readonly pivot = 4.4;
  private skin!: SkinnedView;
  private rings!: Instances<T.Material>[];
  private spikes!: Spikes;
  private darts!: Darts;
  private floes!: Floes;
  private beam!: Beam;
  private herd!: Herd;
  private mood!: Mood;
  private run = 0;
  private stung = 0;
  private readonly launch = new T.Vector3();
  private readonly tip = new T.Vector3();
  private readonly aim = new T.Vector3();
  private readonly ray = new T.Vector3();
  private readonly q = new T.Quaternion();
  private readonly head = new T.Quaternion();
  private readonly wrapAt = new T.Quaternion();
  private readonly e = new T.Euler();
  private readonly basis = new T.Matrix4();

  protected setup(): void {
    const { ctx } = this, { scene, terrain } = ctx, skin = this.skin = this.view as SkinnedView, part = (name: string): T.BufferGeometry => skin.extras.get(name)!.clone();
    this.rings = [0, 1, 2].map((i) => new Instances<T.Material>(scene, part(`muhur${i}`), KNOTS.length * 2, 1, skin.sealPaint(GLOW)));
    this.spikes = new Spikes(scene, [0, 1, 2].map(shard), iceMaterial, terrain, 40, 1, (at, size) => this.pierce(at, size));
    this.darts = new Darts(scene, terrain, shard(LANCE).rotateX(Math.PI / 2), iceMaterial(), 30, (d, at, dir) => this.prey && this.deal(this.prey, d.damage, d.element, this.aim.copy(at).sub(dir), 0.25), (at) => this.burst.sparks(at, 4, 4));
    this.floes = new Floes(scene, terrain, LAKE);
    this.beam = new Beam(scene, skin.uniforms.clock);
    this.herd = new Herd(scene, skin.silhouette(), this.floor, (at) => this.trample(at), (at) => this.burst.dust(at, 0.8, 1, 1.5, 1.6, 0.9));
    this.mood = new Mood(ctx.atmosphere);
    const limb = (s: string, side: string, team: number) => ({ hip: `${s}_ust${side}`, knee: `${s}_alt${side}`, foot: `${s}_el${side}`, team });
    this.legs = new Legs(this.view, [limb('on', '_n', 0), limb('on', '_p', 1), limb('arka', '_n', 1), limb('arka', '_p', 0)], { ...WALK }, (at) => {
      const fast = this.run > 0;
      this.burst.dust(at, 0.4, fast ? 4 : 2, fast ? 2.2 : 0.9, fast ? 3 : 1, 0.9);
      this.rig.kick('kok', 0, 0, fast ? -2.6 : -0.7);
      if (fast) this.burst.rubble.burst(at, 3, 0.5, 0.4, 6, 3);
    });
  }
  protected restore(): void {
    this.knots.fill(KNOT.hp);
    this.run = this.stung = 0;
    this.mood.release();
    this.darts.clear();
    this.spikes.clear();
    this.herd.clear();
    this.beam.hide();
    this.floes.clear();
    this.floes.lay(this.home.x, this.home.z);
    this.legs!.reset();
  }
  play(name: string): void {
    super.play(name);
    this.run = 0;
    this.launch.copy(this.position);
  }
  hit(d: Damage): void {
    super.hit(d);
    if (!this.alive || d.source !== 'player' || this.clip === 'phase') return;
    let best = KNOT.reach, i = -1;
    this.weakPoints.forEach((p, k) => { const far = p.distanceTo(d.point); if (this.knots[k]! > 0 && far < best) { best = far; i = k; } });
    if (i < 0) return;
    this.knots[i] = Math.max(0, this.knots[i]! - d.amount);
    if (this.knots[i]) return;
    this.broke(i);
    this.collapse();
  }
  protected broke(i: number): void {
    const at = this.weakPoints[i]!;
    this.ctx.audio.play('stag.knot', { at });
    this.burst.sparks(at, 26, 10);
    this.burst.rubble.burst(at, 9, 0.5, 0.4, 5, 5);
  }

  /** Yerden fırlayan buz, üstünde duranı yaralar. */
  private pierce(at: T.Vector3, size: number): void {
    this.burst.dust(at, 0.3, 1, 1.2, 1.6, 1);
    if (this.time - this.stung > 0.5 && this.blastHit(at, 0.7 + size * SPIKE.reach * 0.6, SPIKE.damage, 'frost', SPIKE.high)) this.stung = this.time;
  }
  private trample(at: T.Vector3): boolean {
    return this.alive && this.blastHit(at, GHOST.reach, GHOST.damage, 'frost', GHOST.high);
  }
  protected simulate(dt: number): void {
    this.mood.update(dt);
    this.spikes.update(dt);
    this.darts.update(dt, this.alive ? this.player : undefined, this.alive ? this.prey : undefined);
    this.herd.update(dt);
    this.floes.update(dt);
    if (this.clip === 'calm') { this.mood.dark = this.mood.gale = this.floes.target = 0; this.spikes.hush(); }
  }

  protected act(m: Move, since: number, dt: number): void {
    const { name } = m;
    if (name.startsWith('gore') || name === 'toss') this.gore(m, since, dt);
    else if (name.startsWith('charge')) this.gallop(m, since, dt);
    else if (name === 'leap') this.vault(since, dt);
    else if (name === 'beam') this.sweepLight(m, since, dt);
    else {
      this.push(0, 0, dt, 5);
      if (name === 'kick' && since > -0.05 && since < 0.12) this.sweepHit(m, m.radius, 0.85, HOP * 2.4, Math.PI);
      if (name === 'rear' && since > -0.9 && since < -0.2 && pulse(this.time, 0.1, dt)) this.burst.shed(this.ahead(this.tip, 2).setY(this.position.y + 8), 3, 2);
      if (name === 'shards' && since < 0) this.gatherIce(since);
    }
  }
  /** Adımla sokulur, taç yeri tarar. */
  private gore(m: Move, since: number, dt: number): void {
    const away = this.gap() - 5.4, v = since > -0.28 && since < 0.1 ? 11 * T.MathUtils.clamp(away / 2, 0, 1) : since < 0 ? T.MathUtils.clamp(away, -1, 1) * 4 : 0;
    this.ahead(this.aim, 1).sub(this.position);
    this.push(this.aim.x * v, this.aim.z * v, dt, since > -0.28 ? 14 : 5);
    if (m.name === 'toss') return;
    if (since >= -0.06 && since < 0.2) this.sweepHit(m, m.radius, 1.45, 3);
    if (!this.at(-0.08)) return;
    const side = m.name === 'gore' ? 1 : -1;
    this.tip.copy(this.position).setY(this.position.y + 1.5);
    this.burst.arc(this.tip, 7, -this.yaw - Math.PI / 2 - 1.5 * side, 3 * side, 1.2, { grow: 1.15, draw: 0.17, fade: 0.38, flat: 0.4 });
    this.burst.arc(this.tip, 8.6, -this.yaw - Math.PI / 2 - 1.3 * side, 2.7 * side, 0.5, { grow: 1.2, draw: 0.2, fade: 0.42, rise: 0.7 });
    this.ctx.cameraFx.shake(0.22, 0.2);
  }
  /** Eğilir, eşelenir; sonra buzu yararak düz koşar. */
  private gallop(m: Move, since: number, dt: number): void {
    if (since < 0) {
      this.push(0, 0, dt, 6);
      if (since < -0.25 && pulse(this.time, 0.32, dt)) { this.onBone(this.tip, 'on_el_p', 0.9, 0.2, -1.2); this.burst.dust(this.tip, 0.4, 5, 1.5, 4, 1.2); this.burst.rubble.burst(this.tip, 3, 0.3, 0.3, 4, 3); }
      return;
    }
    const on = since < CHARGE.run && this.position.distanceTo(this.launch) < Math.max(14, this.aim.copy(this.target).sub(this.launch).length() + CHARGE.over);
    this.run = on ? 1 : Math.max(0, this.run - dt * 2.4);
    if (on && this.player && since < 0.45) this.turnTo(this.bearing(), dt, CHARGE.steer);
    this.ahead(this.aim, 1).sub(this.position);
    this.push(this.aim.x * (on ? CHARGE.speed : 0), this.aim.z * (on ? CHARGE.speed : 0), dt, on ? 9 : 3.2);
    if (!on) { if (this.run > 0.2 && pulse(this.time, 0.07, dt)) this.burst.dust(this.ahead(this.tip, 2), 1.6, 3, 2.4, 5, 1.4); return; }
    this.ahead(this.tip, 3.2);
    if (!this.touched && this.blastHit(this.tip, CHARGE.reach, m.damage, m.element, 5)) { this.touched = true; this.ctx.cameraFx.shake(0.6, 0.35); }
    if (!pulse(this.time, CHARGE.crack, dt)) return;
    const side = pulse(this.time, CHARGE.crack * 2, dt) ? 1 : -1, a = this.yaw + side * 1.75;
    this.tip.set(this.position.x - Math.sin(a) * 2.7, this.position.y, this.position.z - Math.cos(a) * 2.7);
    this.spikes.grow(this.tip.x, this.tip.z, 1.9 + 1.1 * Math.abs(Math.sin(this.time * 31)), a + Math.PI, 0.75, -0.25, 1.7);
    this.burst.rubble.burst(this.tip, 3, 0.6, 0.42, 6, 5);
    this.burst.dust(this.tip, 0.8, 3, 2.6, 4, 1.7);
    this.burst.scars.add(this.position.x, this.position.z, 3);
    this.ctx.cameraFx.shake(0.2, 0.15);
  }
  private vault(since: number, dt: number): void {
    this.push(0, 0, dt, 6);
    if (since < -LEAP.off) { this.launch.copy(this.position); return; }
    if (since > 0) return;
    const k = (since + LEAP.off) / LEAP.off, yaw = this.yaw;
    this.aim.set(this.target.x + Math.sin(yaw) * LEAP.stand, 0, this.target.z + Math.cos(yaw) * LEAP.stand);
    this.position.x = T.MathUtils.lerp(this.launch.x, this.aim.x, k);
    this.position.z = T.MathUtils.lerp(this.launch.z, this.aim.z, k);
    this.position.y = this.ground() + LEAP.high * 4 * k * (1 - k);
  }
  /** Işığın yerdeki izi hedefin bir yanından ötekine geçer; ardından buz fışkırır. */
  private sweepLight(m: Move, since: number, dt: number): void {
    this.push(0, 0, dt, 5);
    const k = T.MathUtils.clamp(since / SWEEP.time, 0, 1), live = since > -0.12 && since < SWEEP.time + 0.15, off = SWEEP.half * (2 * smooth(k, 0, 1) - 1), up = this.flying ? this.target.y + 0.8 : 0;
    this.ray.set(this.target.x - Math.cos(this.yaw) * off, 0, this.target.z + Math.sin(this.yaw) * off);
    this.ray.y = up || this.ground(this.ray.x, this.ray.z);
    this.crown(this.tip);
    if (!live) { if (since < 0) this.beam.show(this.tip, this.aim.copy(this.tip).setY(this.tip.y + 7), 0.7 * this.windup, 0.6 + this.windup); else this.beam.hide(); return; }
    this.beam.show(this.tip, this.ray, 1, 0.75);
    const p = this.prey;
    if (p && !this.touched && this.ray.distanceTo(this.aim.copy(p.position).setY(p.position.y + 0.6)) < SWEEP.reach + 0.6) { this.touched = true; this.deal(p, m.damage, m.element, this.position, 0.35); }
    if (up || since < 0 || !pulse(this.time, 0.075, dt)) return;
    this.burst.dust(this.ray, 0.5, 2, 1.8, 3, 2);
    this.burst.sparks(this.ray, 4, 6);
    this.spikes.grow(this.ray.x, this.ray.z, 2.1 + Math.sin(this.time * 40) * 0.5, this.time * 9, 0.3, 0.25, 1.9);
  }
  private gatherIce(since: number): void {
    if (!this.at(-0.75)) return;
    const n = SHARDS[this.phase]!;
    this.crown(this.tip);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) - 0.5, side = u * 11;
      this.aim.set(this.tip.x + Math.cos(this.yaw) * side, this.tip.y + 2.4 - 7 * u * u, this.tip.z - Math.sin(this.yaw) * side);
      const foe = this.foe(i);
      this.darts.throw(SHARD, this.aim, this.ray.copy(foe && foe === this.mate ? foe.position : this.target).sub(this.aim), -since * 0.15 + 0.11 * i, foe);
    }
  }
  private crown(out: T.Vector3): T.Vector3 { return this.onBone(out, 'bas', 0, 12.2, -1.6); }

  protected impact(m: Move): void {
    const { burst, ctx, spikes, tip } = this;
    if (m.name === 'toss') {
      this.ahead(tip, 5.6);
      this.blastHit(tip, m.radius, m.damage, m.element, 5);
      burst.slam(tip, 2.6, 0.5);
      for (let i = 0; i < 5 + 3 * this.phase; i++) { this.ahead(this.aim, 6.5 + i * 1.9, 0.09 * Math.sin(i * 2.7)); spikes.grow(this.aim.x, this.aim.z, 1.8 + i * 0.32, this.yaw + Math.PI, 0.35, i * 0.07 - 0.2, 1.8); }
      burst.arc(this.aim.copy(tip).setY(tip.y + 3), 5, -this.yaw, 3.4, 1, { tilt: 1.3, grow: 1.3, draw: 0.14 });
      ctx.cameraFx.shake(0.4, 0.3);
    } else if (m.name.startsWith('charge')) { this.launch.copy(this.position); ctx.cameraFx.shake(0.3, 0.3); burst.dust(this.position, 2.5, 12, 2.8, 6); } else if (m.name === 'leap') {
      this.ahead(tip, LEAP.stand);
      this.blastHit(tip, m.radius, m.damage, m.element, 4);
      this.crash(tip, m.radius, 13);
    } else if (m.name === 'rear') {
      this.ahead(tip, STOMP.at);
      this.blastHit(tip, m.radius, m.damage, m.element, 4);
      this.crash(tip, 3.6, 9);
      STOMP.rings.slice(0, 2 + 2 * this.phase).forEach((r, i) => spikes.ring(tip, r, Math.round(r * 1.5), 1.7 + 0.35 * i, 0.45, STOMP.step * (i + 0.4), 1.6, i * 1.1));
    } else if (m.name === 'kick') { this.ahead(tip, 4.6, Math.PI); burst.dust(tip, 1.2, 9, 2.4, 6); burst.rubble.burst(tip, 9, 1, 0.5, 6, 6, this.aim.subVectors(tip, this.position).normalize()); ctx.cameraFx.shake(0.3, 0.2); } else if (m.name === 'herd') {
      this.herd.call(this.target, this.yaw);
      burst.arc(this.position, 6, 0, 5.8, 1.1, { grow: 2, fade: 0.8, rise: 1.5 });
      burst.dust(this.position, 6, 12, 3, 6, 0.8);
    }
  }
  /** Buzun kırılması: yarık, dışa yatan iri levhalar, kar bulutu. */
  private crash(at: T.Vector3, radius: number, n: number): void {
    const { burst, ctx } = this;
    burst.slam(at, radius, 0.95);
    this.spikes.ring(at, radius * 0.95, n, 3.4, 0.62, -0.3, 3);
    this.spikes.ring(at, radius * 0.6, Math.round(n * 0.7), 2, 0.4, -0.3, 2.6, 0.5);
    this.zones.add('chill', at.x, at.z, { radius: radius * 0.9, ...CHILL });
    ctx.marks.add({ kind: 'frost', x: at.x, z: at.z, radius: radius * 1.6, strength: 0.9, seed: Math.round(this.time * 60) });
    ctx.atmosphere.impulse(at.x, at.z, 12, 2, 0.6);
    ctx.cameraFx.shake(0.7, 0.45);
    ctx.cameraFx.punch(-4, 0.25);
  }
  protected onPhase(): void {
    this.mood.dark = DUSK.dark;
    this.mood.gale = DUSK.gale;
    this.floes.target = 1;
    this.crash(this.position, 7, 16);
    this.spikes.ring(this.position, 12, 18, 3.6, 0.7, 0.15, 2.6);
    this.burst.dust(this.position, 6, 26, 4, 12, 2.6);
  }
  protected onCollapse(): void {
    this.beam.hide();
    this.herd.clear();
    this.burst.slam(this.ahead(this.tip, 3), 3.4, 0.5);
    this.burst.shed(this.weakPoints[0]!, 18, 5);
  }
  protected recoil(d: Damage, k: number): void {
    const side = Math.sin(this.yaw) * d.dir.z - Math.cos(this.yaw) * d.dir.x;
    this.rig.kick('gogus', 1.2 * k, 1.4 * side * k, 1.6 * side * k);
    this.rig.kick('boyun1', 2.4 * k, 2.6 * side * k, 0);
    this.rig.kick('bas', -2 * k, 3 * side * k, 1.5 * side * k);
    this.rig.kick('kok', 0, 0.7 * side * k, -1.2 * k);
  }

  protected place(dt: number): void {
    if (this.clip !== 'leap' || this.since > 0 || this.since < -LEAP.off) { const g = this.ground(); this.position.y = dt ? T.MathUtils.damp(this.position.y, g, 14, dt) : g; }
  }
  protected animate(dt: number): void {
    const { rig, time: t, clip, since } = this, legs = this.legs!, rest = this.calm, breath = Math.sin(t * (1.6 - 0.6 * rest)), fast = this.run;
    const reared = clip === 'rear' ? smooth(since, -0.9, -0.7) * (1 - smooth(since, -0.14, 0)) : clip === 'phase' ? smooth(this.elapsed, 0.4, 0.6) * (1 - smooth(this.elapsed, 1.75, 1.85)) : clip === 'herd' ? smooth(since, -1.4, -1.2) * (1 - smooth(since, 0, 0.12)) : 0;
    const air = clip === 'leap' ? smooth(since, -LEAP.off, -LEAP.off + 0.1) * (1 - smooth(since, -0.04, 0.06)) : 0, down = clip === 'stagger' ? 1 : clip === 'calm' ? 1 : 0, kick = clip === 'kick' ? smooth(since, -0.35, -0.2) * (1 - smooth(since, 0.35, 0.6)) : 0;
    const paw = clip.startsWith('charge') && since < -0.15 ? Math.max(0, Math.sin(t * Math.PI * 2 / 0.32)) : 0, k = dt ? 1 - Math.exp(-16 * dt) : 1;
    [1 - Math.max(reared, air, down), 1 - Math.max(reared, air, down, paw), 1 - Math.max(air, down, kick), 1 - Math.max(air, down, kick)].forEach((w, i) => { legs.weight[i]! += (w - legs.weight[i]!) * k; });
    Object.assign(legs.stride, fast > 0.4 ? GALLOP : WALK);
    if (paw) { rig.lay('on_ust_p', 0.5 * paw); rig.lay('on_alt_p', -1.1 * paw); rig.lay('on_el_p', -0.7 * paw); }
    if (reared) { rig.lay('on_ust_n', 0.22 * Math.sin(t * 6) * reared); rig.lay('on_ust_p', 0.22 * Math.sin(t * 6 + 2.4) * reared); }
    const lope = Math.sin(t * 15) * fast;
    rig.lay('gogus', 0.012 * breath + 0.07 * lope); rig.lay('boyun1', 0.02 * breath - 0.1 * lope); rig.lay('boyun2', 0.02 * breath);
    const p = this.player, look = clip === 'idle' && p ? T.MathUtils.clamp(Math.atan2(p.position.y + 1 - this.position.y - 9, Math.max(6, this.gap())), -0.6, 0.6) : 0;
    rig.lay('bas', 0.35 * look + 0.03 * Math.sin(t * 1.43 - 0.5), 0.05 * Math.sin(t * 0.7), 0.04 * Math.sin(t * 0.53) * (1 - rest)); rig.lay('boyun1', 0.3 * look);
    for (let i = 1; i < 4; i++) rig.lay(`kuyruk${i}`, 0.05 * Math.sin(t * 1.1 - i * 0.7), (0.05 + 0.045 * i) * Math.sin(t * 1.6 - i * 0.9) * (1 - 0.7 * rest));
    rig.lay('kapak', 0, 0, -LID * Math.max(smooth(rest, 0.15, 0.7), Math.max(0, Math.sin(t * 0.63) - 0.97) / 0.03));
  }
  /** Boynuz dalını saran kırık halka; hasar aldıkça parçaları açılır, kırılınca düşer. */
  private drawKnot(i: number, rest: number): void {
    const s = i % 2 ? 1 : -1, b = BRANCH[+(i > 1)]!, loose = 1 - this.knots[i]! / KNOT.hp;
    this.wrapAt.setFromUnitVectors(UP, this.aim.set(b[0] * s, b[1], b[2]).normalize()).premultiply(this.head);
    for (const [mesh, scale, angle, tilt] of PIECES) {
      this.e.set(tilt * (1 + 2 * loose), angle + this.time * (0.22 + 0.1 * mesh) * s, tilt * (1 + 3 * loose), 'XYZ');
      this.rings[mesh]!.addTurned(this.weakPoints[i]!, this.q.setFromEuler(this.e).premultiply(this.wrapAt), HALO * scale * (1 + 0.35 * loose) * (1 - rest), 0xffffff);
    }
  }
  protected pose(): void {
    const rest = this.calm;
    let left = 0;
    this.energy = this.opened ? 1.4 : 0.75 + 0.4 * this.windup + 0.25 * this.phase;
    for (const r of this.rings) r.clearInstances();
    this.head.setFromRotationMatrix(this.basis.multiplyMatrices(this.group.matrixWorld, this.view.joints[this.view.index('bas')]!));
    KNOTS.forEach((k, i) => {
      this.point(i, 'bas', ...k);
      left += this.knots[i]! / KNOT.hp / KNOTS.length;
      if (this.knots[i] && rest < 1) this.drawKnot(i, rest);
    });
    this.skin.aurora.value = (0.3 + 0.5 * left + 0.25 * this.phase) * (1 - 0.45 * rest);
    if (this.clip !== 'beam') this.beam.hide();
  }
  dispose(): void {
    this.mood.release();
    for (const x of [...this.rings, this.spikes, this.darts, this.floes, this.beam, this.herd]) x.dispose();
    super.dispose();
  }
}
