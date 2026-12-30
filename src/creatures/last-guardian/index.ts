import * as T from 'three';
import type { Combatant, Damage } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import type { Matter } from '../koruyucu/burst';
import { Darts } from '../koruyucu/darts';
import { HOP, pulse, smooth, wrap, type Move } from '../koruyucu/encounter';
import { Legs } from '../koruyucu/legs';
import type { Zone } from '../koruyucu/zones';
import { Air } from './air';
import { DragonBody } from './body';
import { Fissures } from './fissure';
import { Blaze } from './blaze';
import { KNOTS } from './flames';
import { boulder, boulderPaint, cometPaint, cometShape } from './missiles';
import { BREATH, COMET, COMETS, MOVES, NOOSE, NOVA, NOVA_OPEN, PAW, ROCK, ROCKS, SEAL_HP, SWOOP, TAIL, VOLLEYS, type Volley } from './moves';
import { BEATS, MIRROR } from './poses';
import { Rays } from './rays';
import { Regalia } from './regalia';

export const STORM = 'last-guardian-storm', CROWN = 'last-guardian-crown';
/** Boynuz mühürleri: vuruşun sayıldığı uzaklık m, duruşa etkisi, hedef sayıldığı en büyük yükseklik m. */
const SEAL = { near: 2.6, strain: 0.26, low: 12, wind: 2 };
const MOUTH = [0, 15.5, -8.4] as const, CHEST = [0, 8.8, -4.9] as const, TAIL_TIP = [-15.6, 1.1, 1] as const;
/** Hamle bitince havada kalma payı. */
const STAY = 0.4;
const AIRBORNE = new Set(['swoop', 'ring']), GROUNDED = new Set(['claw', 'tail', 'nova', 'stagger', 'calm', 'phase', 'meteor']);
/** Açık göğüs aşamasında alanı bölen kalıcı yarıklar ve sırayla püsküren kolları. */
const RIFT = { radius: 25, arms: 8, every: 2.4, burn: { radius: 2, damage: 9, element: 'fire', life: 2.6, warn: 0.9 } } as const;
const FOREVER = 1e6;
const MATTER: Matter = {
  stone: '#57505a', dust: '#a8957f', ink: '#ffd9a0', edge: '#ffab45', shed: { cell: CELL.chip, color: '#8d7f74', size: 0.42 },
  scar: { deep: '#1a1216', lip: '#6d6060', heat: '#ff7a1c', glow: 1.4 }, rubble: { flat: 0.7 },
};

export class LastGuardian extends DragonBody {
  readonly maxHp = 7600;
  kind: string = STORM;
  readonly moves = MOVES;
  /** Dört boynuz mührü ve göğsün içi. */ readonly weakPoints = [0, 1, 2, 3, 4].map(() => new T.Vector3());
  readonly seals = new Float32Array(4);
  get parts(): Float32Array { return this.seals; }
  protected readonly grit = { hide: 0.44, soft: 1.5, tough: 330, down: 5.4 };
  protected readonly matter = MATTER;
  protected readonly gates = [0, 0.5];
  protected readonly fury = 1;
  private air!: Air;
  private regalia!: Regalia;
  private rays!: Rays;
  private fissures!: Fissures;
  private blaze!: Blaze;
  private comets!: Darts;
  private rocks!: Darts;
  private rift = 0;
  private readonly launch = new T.Vector3();
  private readonly finish = new T.Vector3();
  private readonly aim = new T.Vector3();
  private readonly mouth = new T.Vector3();
  private readonly touchdown = new T.Vector3();
  private readonly hub = new T.Vector3();
  private readonly swept = [false, false];
  /** Uzaktan yalnız sade üçgenler çizilir. */ private readonly lod: T.SkinnedMesh[] = [];

  constructor(origin = new T.Vector3(), public crownOnly = false) { super(origin); }

  protected setup(): void {
    this.view.root.traverse((o) => { if (o.userData.lodCount) this.lod.push(o as T.SkinnedMesh); });
    const { ctx, view } = this, { scene, terrain } = ctx, hurt = (d: { damage: number; element: Damage['element'] }, at: T.Vector3, dir: T.Vector3): void => { if (this.prey) this.deal(this.prey, d.damage, d.element, this.aim.copy(at).sub(dir), 0.35); };
    this.air = new Air(ctx);
    this.regalia = new Regalia(scene, view);
    this.rays = new Rays(scene);
    this.fissures = new Fissures(scene, terrain, 5);
    this.blaze = new Blaze(scene);
    this.comets = new Darts(scene, terrain, cometShape(), cometPaint(), 16, hurt, (at) => this.ignite(at));
    this.rocks = new Darts(scene, terrain, boulder(), boulderPaint(), 20, (d, at, dir) => { hurt(d, at, dir); this.burst.rubble.burst(at, 9, 0.8, 0.5, 5, 6); }, (at) => { this.burst.slam(at, 1.7, 0.4); ctx.cameraFx.shake(0.18, 0.2); });
    this.comets.object.castShadow = false;
    const limb = (hip: string, knee: string, foot: string, s: string, team: number) => ({ hip: hip + s, knee: knee + s, foot: foot + s, team });
    this.legs = new Legs(view, [limb('kol', 'onkol', 'pence', '_n', 0), limb('kol', 'onkol', 'pence', '_p', 1), limb('but', 'diz', 'ayak', '_n', 1), limb('but', 'diz', 'ayak', '_p', 0)], { reach: 2.7, lift: 1.5, time: [0.26, 0.62], curl: 0.5, stretch: 1.4 },
      (at, i) => { this.burst.dust(at, 1.2, i < 2 ? 5 : 3, 1.9, 3, 1); ctx.cameraFx.shake(0.07, 0.12); });
  }
  protected restore(): void {
    const crown = this.crownOnly;
    this.kind = crown ? CROWN : STORM;
    this.phase = crown ? 1 : 0;
    this.seals.fill(crown ? 0 : SEAL_HP);
    this.aloft = this.left = false;
    this.lift = this.flap = 0;
    this.rift = 0;
    this.air.release();
    this.air.set(crown ? 'crown' : 'storm');
    this.regalia.reset(crown);
    for (const x of [this.rays, this.fissures, this.comets, this.rocks]) x.clear();
    this.blaze.clear();
    this.legs!.reset();
  }

  // ── Can, mühür, aşama ─────────────────────────────────────────────────────────────────────────────────────

  get opened(): boolean { return this.clip === 'stagger' || (this.move?.name === 'nova' && this.elapsed > NOVA_OPEN && this.since < 0.1); }
  activePoint(i: number): boolean {
    if (!this.alive || this.clip === 'phase') return false;
    return i === 4 ? this.opened : !this.opened && this.seals[i]! > 0 && this.weakPoints[i]!.y - this.ground() < SEAL.low;
  }
  hit(d: Damage): void {
    const fresh = this.alive && this.clip !== 'phase' && d.source === 'player' && !this.opened;
    super.hit(d);
    if (!fresh || !this.alive || this.clip === 'phase') return;
    let best = -1, near = SEAL.near;
    for (let i = 0; i < 4; i++) { const away = this.weakPoints[i]!.distanceTo(d.point); if (this.seals[i]! > 0 && away < near) { near = away; best = i; } }
    if (best < 0) return;
    this.seals[best] = Math.max(0, this.seals[best]! - d.amount * (d.element === 'wind' ? SEAL.wind : 1));
    this.burst.sparks(this.weakPoints[best]!, 12, 8);
    if (!this.seals[best]) this.shatter(best);
  }
  /** Mühür parçalanır; dördü birden kırılınca fırtına susar, dev çöker. */
  private shatter(i: number): void {
    this.broke(i);
    if (!this.seals.some((s) => s > 0)) this.collapse(); else { this.strain(SEAL.strain); if (this.poise >= 1) this.collapse(); }
  }
  protected broke(i: number): void {
    const at = this.weakPoints[i]!, last = !this.seals.some((s) => s > 0);
    this.ctx.audio.play(last ? 'storm.clear' : 'seal.release', { at });
    this.burst.sparks(at, 34, 13);
    this.ctx.cameraFx.shake(0.4, 0.3);
  }
  /** Fırtına biter, taç doğar: ilk canın sonu dövüşün sonu değildir. */
  protected subside(): void {
    if (this.kind === CROWN) { super.subside(); return; }
    const { ctx, position, height, radius, maxHp } = this;
    const storm: Combatant = { id: STORM, kind: STORM, team: this.team, position, height, radius, maxHp, hp: 0, alive: false, hit() {} };
    ctx.events.emit('combat:death', { target: storm });
    this.kind = CROWN;
    this.seals.fill(0);
    this.hp = this.maxHp;
    this.advance();
  }
  protected rouse(phase: number): void { if (this.kind === STORM && phase > 0) this.subside(); else super.rouse(phase); }
  protected onPhase(phase: number): void {
    const { burst, position, ctx } = this;
    this.air.set('crown');
    this.aloft = false;
    burst.slam(position, 8, 1);
    this.fissures.open(position.x, position.z, 15, 5, 9);
    ctx.atmosphere.impulse(position.x, position.z, 34, 3, 1.6);
    ctx.cameraFx.shake(0.9, 1.5);
    if (phase < 2) return;
    this.fissures.open(this.home.x, this.home.z, RIFT.radius, FOREVER, RIFT.arms);
    for (let i = 0; i < 6; i++) { this.around(this.tip, this.position, 7 + i, i * 1.05); burst.rubble.burst(this.tip, 6, 1.6, 0.7, 11, 3); }
  }
  protected onCollapse(): void {
    this.aloft = false;
    this.ahead(this.tip, 7);
    this.tip.y = this.ground(this.tip.x, this.tip.z);
    this.burst.slam(this.tip, 5, 0.9);
    this.onBone(this.tip, 'gogus', ...CHEST);
    this.burst.sparks(this.tip, 50, 12);
    this.burst.rubble.burst(this.tip, 14, 1.6, 0.6, 5, 7);
  }

  // ── Hamleler ──────────────────────────────────────────────────────────────────────────────────────────────

  play(name: string): void {
    super.play(name);
    this.launch.copy(this.position);
    this.swept.fill(false);
    if (GROUNDED.has(name)) this.aloft = false;
    if (AIRBORNE.has(name)) this.aloft = true;
    if (name === 'idle') this.aloft = this.aloft ? this.flying || this.brain.chance(STAY) : this.flying;
    if (!this.move) return;
    const { x, z } = this.target, side = (x - this.position.x) * Math.cos(this.yaw) - (z - this.position.z) * Math.sin(this.yaw);
    this.left = this.move.link ? !this.left : side < 0;
    this.swing = side < 0 ? 1 : -1;
  }
  protected stance(): string {
    if (this.clip === 'idle') return this.lift > 1.5 || this.aloft ? 'fly' : this.phase ? 'taht' : 'idle';
    const name = this.clip + MIRROR;
    return this.left && name in BEATS ? name : this.clip;
  }
  get turns(): number { return +this.aloft | (+this.left << 1) | (+(this.swing > 0) << 2); }
  set turns(bits: number) { this.aloft = !!(bits & 1); this.left = !!(bits & 2); this.swing = bits & 4 ? 1 : -1; }
  private around(out: T.Vector3, from: T.Vector3, r: number, a: number): T.Vector3 { out.set(from.x + Math.sin(a) * r, 0, from.z + Math.cos(a) * r); out.y = this.ground(out.x, out.z); return out; }

  protected act(m: Move, since: number, dt: number): void {
    const { name } = m, volley = VOLLEYS[name];
    if (volley) this.volley(m, volley, dt);
    else if (name.startsWith('claw')) this.strikeDown(since, dt, PAW.stand);
    else if (name === 'stomp') this.strikeDown(since, dt, PAW.stand - 0.6);
    else if (name === 'tail') this.lash(m, since, dt);
    else if (name === 'breath') this.exhale(m, since, dt);
    else if (name === 'swoop') this.swoop(m, since, dt);
    else if (name === 'ring') this.noose(m, since, dt);
    else if (name === 'comets') { this.push(0, 0, dt, 3); COMETS.at.forEach((t, i) => { if (this.at(t)) this.spit(i); }); }
    else if (name === 'meteor') { this.push(0, 0, dt, 3); if (this.at(-0.75)) this.uproot(); }
    else if (name === 'nova') this.nova(m, since, dt);
  }
  /** Gövdeyi pençenin yetişeceği yere götürür: önce ağır, sonra bir anda. */
  private strikeDown(since: number, dt: number, stand: number): void {
    const away = Math.hypot(this.target.x - this.position.x, this.target.z - this.position.z) - stand, yaw = this.bearing(this.target), gone = since > -PAW.time && since < 0;
    const v = gone ? T.MathUtils.clamp(away / Math.max(0.05, -since) * 1.4, 0, PAW.fast) : since < -PAW.time ? T.MathUtils.clamp(away * 0.9, -2.5, 5) : 0;
    this.push(-Math.sin(yaw) * v, -Math.cos(yaw) * v, dt, gone ? 26 : 7);
  }
  private lash(m: Move, since: number, dt: number): void {
    this.push(0, 0, dt, 4);
    const k = since - TAIL.from;
    if (k > 0 && k < TAIL.time) this.yaw = wrap(this.yaw + this.swing * Math.PI * 2 * dt / TAIL.time);
    if (since < 0 || k > TAIL.time) return;
    if (this.sweepHit(m, TAIL.reach, Math.PI, HOP)) this.ctx.cameraFx.shake(0.5, 0.3);
    if (!pulse(this.time, 0.03, dt)) return;
    this.onBone(this.tip, 'kuyruk4', ...TAIL_TIP);
    this.tip.y = this.ground(this.tip.x, this.tip.z);
    this.burst.dust(this.tip, 1.6, 3, 2.8, 5, 2);
    this.burst.rubble.burst(this.tip, 2, 1.2, 0.5, 6, 7);
  }
  private exhale(m: Move, since: number, dt: number): void {
    const away = this.gap() - 13;
    this.ahead(this.aim, 1).sub(this.position).multiplyScalar(since < -0.2 ? T.MathUtils.clamp(away, -3, 3) : 0);
    this.push(this.aim.x, this.aim.z, dt, 5);
    if (since < 0) { if (since > -0.8 && pulse(this.time, 0.05, dt)) { this.onBone(this.mouth, 'bas', ...MOUTH); this.burst.sparks(this.mouth, 2, 3); } return; }
    if (since > BREATH.time) return;
    const k = since / BREATH.time, turn = this.swing * BREATH.half * (1 - 2 * smooth(k, 0.05, 0.95)), d = T.MathUtils.lerp(BREATH.near, BREATH.far, Math.sin(k * Math.PI));
    this.ahead(this.touchdown, d, turn);
    this.touchdown.y = this.ground(this.touchdown.x, this.touchdown.z);
    this.sweepHit(m, d + m.radius, 0.2, 6, turn);
    if (pulse(this.time, BREATH.every, dt)) { this.zones.add('kor', this.touchdown.x, this.touchdown.z, BREATH.burn); this.burst.scars.add(this.touchdown.x, this.touchdown.z, 2.2); this.ctx.cameraFx.shake(0.12, 0.2); }
    if (pulse(this.time, 0.05, dt)) { this.burst.sparks(this.touchdown, 5, 9); }
  }
  /** Yükselir, geri çekilir, sonra alev püskürterek hedefin üstünden geçer. */
  private swoop(m: Move, since: number, dt: number): void {
    const { target, launch, finish } = this;
    if (since < SWOOP.from) {
      const yaw = this.bearing(target), back = T.MathUtils.clamp(SWOOP.away - this.gap(), -4, 9);
      this.push(Math.sin(yaw) * back, Math.cos(yaw) * back, dt, 2.5);
      launch.copy(this.position);
      return;
    }
    if (this.before - (m.lead + SWOOP.from) < 0) {
      this.yaw = this.bearing(target);
      this.ahead(finish, SWOOP.past).sub(this.position).add(target).sub(this.home).setY(0).clampLength(0, this.gait.leash - 1).add(this.home);
      for (let i = 0; i < 6; i++) { this.tip.lerpVectors(launch, finish, 0.25 + i * 0.13); this.tip.y = this.ground(this.tip.x, this.tip.z); this.rays.warn(this.tip, 3.2, 0.42 + i * 0.09, 2); }
    }
    // Hedefin üstünden tam vuruş anında geçer; sonra yavaşlayıp yükselir.
    const k = since < 0 ? 0.5 * (1 + since / -SWOOP.from) ** 1.25 : 0.5 + 0.5 * (1 - (1 - Math.min(1, since / 0.8)) ** 1.8);
    this.aim.copy(this.position);
    this.position.x = since < 0 ? T.MathUtils.lerp(launch.x, target.x, k * 2) : T.MathUtils.lerp(target.x, finish.x, k * 2 - 1);
    this.position.z = since < 0 ? T.MathUtils.lerp(launch.z, target.z, k * 2) : T.MathUtils.lerp(target.z, finish.z, k * 2 - 1);
    this.velocity.set(0, 0, 0);
    if (Math.abs(since) < 0.24 && !this.touched) { const p = this.prey; this.tip.copy(this.position).setY(this.position.y + 4); if (p && Math.hypot(p.position.x - this.position.x, p.position.z - this.position.z) < SWOOP.half && p.position.y < this.position.y + 14) { this.touched = true; this.deal(p, m.damage, m.element, this.aim); } }
    if (since > 0.5) return;
    this.onBone(this.mouth, 'bas', ...MOUTH);
    this.ahead(this.touchdown, 14);
    this.touchdown.y = this.ground(this.touchdown.x, this.touchdown.z);
    if (!pulse(this.time, SWOOP.every, dt)) return;
    const side = (Math.floor(this.time / SWOOP.every) % 3 - 1) * 1.5;
    this.tip.set(this.touchdown.x + Math.cos(this.yaw) * side, this.touchdown.y, this.touchdown.z - Math.sin(this.yaw) * side);
    this.zones.add('kor', this.tip.x, this.tip.z, SWOOP.burn);
    this.burst.sparks(this.tip, 6, 9);
  }
  /** Alev halkası uçan oyuncunun çevresinde kapanır; altından ya da üstünden çıkılır. */
  private noose(m: Move, since: number, dt: number): void {
    this.push(0, 0, dt, 2);
    const k = (since - NOOSE.from) / NOOSE.time, [hoop] = this.blaze.hoops, p = this.player;
    if (k < 0) { this.hub.copy(this.target).setY(this.target.y + 1); return; }
    if (k > 1) return;
    const r = T.MathUtils.lerp(NOOSE.wide, NOOSE.shut, smooth(k, 0.15, 1)), lean = 0.32;
    if (p) this.hub.addScaledVector(this.aim.copy(p.position).setY(p.position.y + 1).sub(this.hub), 1 - Math.exp(-0.9 * dt));
    hoop.path.forEach((v, i) => { const a = i / (KNOTS - 1) * Math.PI * 2; v.set(this.hub.x + Math.sin(a) * r, this.hub.y + Math.sin(a + this.yaw) * r * lean, this.hub.z + Math.cos(a) * r); });
    const { prey } = this;
    if (!prey || this.touched || k < 0.35) return;
    const away = Math.hypot(prey.position.x - this.hub.x, prey.position.z - this.hub.z);
    if (Math.abs(away - r) < NOOSE.thick && Math.abs(prey.position.y + 1 - this.hub.y) < NOOSE.thick * 1.3) { this.touched = true; this.deal(prey, m.damage, m.element, this.hub); }
  }
  private spit(shot: number): void {
    const p = this.foe(shot), n = COMETS.each[this.phase]!;
    this.onBone(this.mouth, 'bas', ...MOUTH);
    for (let i = 0; i < n; i++) {
      this.aim.copy(p?.position ?? this.target).addScaledVector(this.toward, 0.25).sub(this.mouth);
      const u = (i - (n - 1) / 2) * COMETS.fan + (shot - 1) * 0.05, { x, z } = this.aim, time = this.aim.length() / COMET.speed;
      this.aim.set(x * Math.cos(u) - z * Math.sin(u), this.aim.y + 0.5 * COMET.gravity! * time * time, x * Math.sin(u) + z * Math.cos(u));
      this.comets.throw(COMET, this.mouth, this.aim);
    }
    this.burst.sparks(this.mouth, 14, 9);
    this.burst.dust(this.mouth, 0.6, 4, 2.4, 5, 1);
    this.rig.kick('bas', 3); this.rig.kick('boyun2', 2);
    if (shot) this.ctx.audio.play(`${this.kind}.comets`, { at: this.mouth });
  }
  private ignite(at: T.Vector3): void {
    this.tip.copy(at).setY(this.ground(at.x, at.z));
    this.zones.add('kor', at.x, at.z, COMETS.burn);
    this.burst.slam(this.tip, 1.8, 0.35);
    this.burst.sparks(this.tip, 20, 10);
    this.ctx.cameraFx.shake(0.2, 0.2);
  }
  /** Yerden sökülen kayalar çevresinde asılı kalır, sonra tek tek üstüne gelir. */
  private uproot(): void {
    const n = ROCKS[this.phase]!;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) * 2 - 1;
      this.ahead(this.aim, 6.5 - 5 * Math.abs(u));
      this.tip.set(this.aim.x + Math.cos(this.yaw) * u * 13, 0, this.aim.z - Math.sin(this.yaw) * u * 13);
      this.tip.y = this.ground(this.tip.x, this.tip.z);
      this.burst.rubble.burst(this.tip, 3, 1.2, 0.5, 6, 3);
      this.burst.dust(this.tip, 1, 3, 2.2, 3, 3);
      this.tip.y += 6.5 + 6 * (1 - u * u) + Math.sin(i * 3);
      this.rocks.throw(ROCK, this.tip, this.aim.copy(this.target).sub(this.tip), 0.17 * i);
    }
    this.ctx.cameraFx.shake(0.5, 0.8);
  }
  /** İşaretler oyuncunun önüne ve çevresine sırayla düşer. */
  private volley(m: Move, v: Volley, dt: number): void {
    this.push(0, 0, dt, 3);
    const n = v.count[this.phase]!;
    for (let i = 0; i < n; i++) {
      if (!this.at(v.from + i * v.gap)) continue;
      const near = i % 3 === 0, p = this.foe(i);
      this.tip.copy(p?.position ?? this.target).addScaledVector(this.toward, near ? 0.45 : 0.2);
      if (!near) { const a = i * 2.4 + this.time, r = v.spread * (0.45 + 0.55 * Math.abs(Math.sin(i * 4.7))); this.tip.x += Math.sin(a) * r; this.tip.z += Math.cos(a) * r; }
      const floor = this.ground(this.tip.x, this.tip.z), high = p && this.flying ? p.position.y : floor;
      this.tip.y = high;
      this.rays.warn(this.tip, m.radius, v.warn, v.tone);
      this.aim.set(this.tip.x + Math.sin(i * 1.9) * v.slant, high + v.high, this.tip.z + Math.cos(i * 1.3) * v.slant - v.slant * 0.5);
      this.rays.drop(v.kind, this.aim, this.tip, v.warn, undefined, (at) => this.struck(m, v, at, at.y - this.ground(at.x, at.z) < 1));
    }
  }
  private struck(m: Move, v: Volley, at: T.Vector3, low: boolean): void {
    const { ctx, burst } = this, bolt = v.kind === 'bolt';
    if (this.alive) this.blastHit(at, m.radius, m.damage, m.element);
    burst.sparks(at, bolt ? 18 : 10, 10);
    if (bolt) { ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.65); ctx.cameraFx.shake(0.28, 0.2); ctx.audio.play(`${this.kind}.bolt`, { at }); }
    if (!low) return;
    burst.slam(at, bolt ? 2.1 : 1.3, bolt ? 0.4 : 0.15);
    if (bolt) ctx.marks.add({ kind: 'glass', x: at.x, z: at.z, radius: 1.7, strength: 0.7, seed: Math.round(this.time * 60) });
  }
  /** Göğüs açılırken savunmasızdır; sonra iki halka yerden yayılır, üstünden zıplanır. */
  private nova(m: Move, since: number, dt: number): void {
    this.push(0, 0, dt, 4);
    if (since < 0) { if (pulse(this.time, 0.05, dt)) { this.onBone(this.tip, 'gogus', ...CHEST); this.around(this.aim, this.tip, 7, this.time * 9); this.burst.streak(this.aim.setY(this.tip.y + 4 * Math.sin(this.time * 13)), this.tip, 0.25, 0.4, 0.2); } return; }
    const p = this.prey;
    for (const i of [0, 1] as const) {
      const r = NOVA.from + (since - i * NOVA.gap) * NOVA.speed, hoop = this.blaze.hoops[i];
      if (since < i * NOVA.gap || r > NOVA.far) continue;
      hoop.path.forEach((v, j) => { this.around(v, this.position, r, j / (KNOTS - 1) * Math.PI * 2); v.y += 0.55; });
      if (p && !this.swept[i] && Math.abs(this.gap(p) - r) < NOVA.thick && p.position.y - this.ground(p.position.x, p.position.z) < HOP) { this.swept[i] = true; this.deal(p, m.damage, m.element, this.position); }
    }
  }
  protected touch(_z: Zone): void { this.ctx.cameraFx.shake(0.15, 0.2); }

  protected impact(m: Move): void {
    const { burst, ctx } = this;
    if (m.name.startsWith('claw')) this.slamPaw(m, this.paw.copy(this.landing(PAW.reach)), 1);
    else if (m.name === 'stomp') {
      this.slamPaw(m, this.paw.copy(this.landing(PAW.reach)), 1.7);
      for (let i = 0; i < 7; i++) { this.around(this.tip, this.paw, 4 + 1.7 * i % 6, i * 2.4 + this.yaw); this.zones.add('kor', this.tip.x, this.tip.z, { radius: 1.6, damage: 9, element: 'fire', life: 2.6 + 0.2 * i, warn: 0.35 + 0.07 * i }); }
    } else if (m.name === 'tail') {
      this.tip.copy(this.position).setY(this.position.y + 1.6);
      for (const i of [0, 1]) burst.arc(this.tip, 12.5 - i * 3, -this.yaw + i * 2, 5.4 * -this.swing, 1.5 - 0.5 * i, { draw: 0.3, fade: 0.5, flat: 0.5, grow: 1.12 });
      ctx.atmosphere.impulse(this.position.x, this.position.z, 17, 2, 0.6);
    } else if (m.name === 'nova') { burst.slam(this.position, 7, 0.8); ctx.cameraFx.shake(0.8, 0.6); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.5); } else if (m.name === 'swoop') { ctx.cameraFx.shake(0.75, 0.5); ctx.atmosphere.impulse(this.target.x, this.target.z, 18, 3, 0.8); } else ctx.cameraFx.shake(0.3, 0.4);
  }
  private slamPaw(m: Move, at: T.Vector3, force: number): void {
    const { burst, ctx } = this;
    this.blastHit(at, m.radius, m.damage, m.element, 5);
    burst.slam(at, m.radius, Math.min(1, 0.75 * force));
    burst.rubble.burst(at, 16, m.radius * 0.7, 0.65, 8, 6);
    burst.shed(at, 10, 7);
    this.fissures.open(at.x, at.z, 6.5 * force, 2.6 + force, 6);
    ctx.marks.add({ kind: 'crater', x: at.x, z: at.z, radius: m.radius * 0.8, strength: 0.7, seed: Math.round(this.time * 60) });
    ctx.atmosphere.impulse(at.x, at.z, 13, 2.2, 0.6);
    ctx.cameraFx.shake(0.6 * force, 0.45);
    ctx.cameraFx.punch(-4 * force, 0.24);
  }

  // ── Dünya ─────────────────────────────────────────────────────────────────────────────────────────────────

  protected simulate(dt: number): void {
    const { move: m, since, blaze, zones, time } = this, name = m?.name;
    this.air.update(dt, this.home, time);
    this.rays.update(dt, time);
    this.fissures.update(dt, time);
    this.comets.update(dt, this.alive ? this.player : undefined, this.alive ? this.prey : undefined);
    this.rocks.update(dt, this.alive ? this.player : undefined, this.alive ? this.prey : undefined);
    if (this.alive && this.player) this.weather(dt);
    if (this.clip === 'calm') { this.air.set('calm'); this.fissures.hush(); this.rays.clear(); }
    const blazing = (name === 'breath' && since > 0 && since < BREATH.time) || (name === 'swoop' && since > SWOOP.from + 0.12 && since < 0.45);
    if (blazing) { this.onBone(this.mouth, 'bas', ...MOUTH); blaze.stream(this.mouth, this.touchdown, name === 'breath' ? since / 0.22 : (since - SWOOP.from - 0.12) / 0.2, name === 'breath' ? 6 : 4); }
    const nooseOn = name === 'ring' && since > NOOSE.from && since < NOOSE.from + NOOSE.time, ringing = (i: number): boolean => (nooseOn && i === 0) || (name === 'nova' && since > i * NOVA.gap && since < i * NOVA.gap + (NOVA.far - NOVA.from) / NOVA.speed);
    blaze.update(dt, time, blazing, ringing(0), ringing(1), zones.live);
    if (zones.live.length && pulse(time, 0.1, dt)) { const z = zones.live[Math.floor(time * 10) % zones.live.length]!; if (z.age > z.warn && z.age < z.life - 0.6) { this.burst.sparks(z.at, 2, 4); this.burst.dust(z.at, z.radius * 0.6, 1, 2.4, 0.8, 2.6); } }
    (this.comets.object.material as T.ShaderMaterial).uniforms.clock!.value = time;
  }
  /** Fırtınada uzak şimşekler; açık göğüs aşamasında yarıklardan püskürme. */
  private weather(dt: number): void {
    if (this.kind === STORM && pulse(this.time, 2.7, dt)) {
      const a = this.time * 2.7, r = 75 + 25 * Math.sin(this.time * 5);
      this.around(this.tip, this.home, r, a);
      this.rays.drop('bolt', this.aim.copy(this.tip).add(this.finish.set(12 * Math.sin(a * 3), 62, 0)), this.tip, 0, 15);
      this.ctx.atmosphere.flash = Math.max(this.ctx.atmosphere.flash, 0.3);
    }
    if (this.phase < 2 || this.clip === 'phase' || !pulse(this.time, RIFT.every, dt)) return;
    const arm = this.rift++ * 3 % RIFT.arms / RIFT.arms * Math.PI * 2;
    for (let d = 7; d < RIFT.radius; d += 4.2) { this.around(this.tip, this.home, d, arm + 0.05 * Math.sin(d)); this.zones.add('kor', this.tip.x, this.tip.z, RIFT.burn); this.rays.warn(this.tip, 1.7, RIFT.burn.warn, 2); }
  }

  // ── Beden ─────────────────────────────────────────────────────────────────────────────────────────────────

  protected pose(dt: number): void {
    const far = this.ctx.camera.position.distanceToSquared(this.position) > 90 ** 2;
    for (const m of this.lod) m.geometry.setDrawRange(0, far ? m.userData.lodCount as number : Infinity);
    const { regalia, clip, elapsed, phase } = this, down = this.grit.down, open = clip === 'stagger' ? smooth(elapsed, 0.15, 0.6) * (1 - smooth(elapsed, down - 0.5, down)) : clip === 'phase' ? smooth(elapsed, 0.6, 1) : this.move?.name === 'nova' ? smooth(elapsed, 0.2, 0.7) * (1 - smooth(this.since, 0.2, 0.9)) : 0;
    this.energy = 0.5 + 0.2 * phase + 0.6 * this.windup + 0.5 * open + (this.move?.name === 'breath' ? 0.4 : 0);
    [[2.75, 20.4, -3.28], [5.37, 18.94, -5.36]].forEach(([x, y, z], i) => { this.point(i, 'bas', x!, y!, z!); this.point(i + 2, 'bas', -x!, y!, z!); });
    this.point(4, 'gogus', ...CHEST);
    regalia.show = Math.max(open, phase === 2 ? 0.45 : 0);
    regalia.worn = 1 - this.calm;
    regalia.update(dt, this.time, this.kind === CROWN, this.seals, (out, x, y, z) => this.onBone(out, 'bas', x, y, z));
  }

  dispose(): void {
    this.air.release();
    for (const x of [this.air, this.regalia, this.rays, this.fissures, this.blaze, this.comets, this.rocks]) x.dispose();
    super.dispose();
  }
}
