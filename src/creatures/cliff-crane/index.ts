import * as T from 'three';
import type { Damage } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import { HOP, Guardian, pulse, smooth, type Move, THIRDS } from '../koruyucu/encounter';
import type { Matter } from '../koruyucu/burst';
import { Darts, type DartSpec } from '../koruyucu/darts';
import { Legs } from '../koruyucu/legs';
import { Mood } from '../koruyucu/mood';
import { Zones, type Zone } from '../koruyucu/zones';
import { featherPaint, featherShape } from './feather';
import { Funnels } from './funnel';
import { BEATS, POSES } from './poses';

/** Uçuş yüksekliği: oyuncu yerdeyken, uçan oyuncunun altında kaldığı pay, en alçak ve en yüksek, m. */
const SKY = { cruise: 5.5, under: 4, low: 3, high: 17 };
/** Yerdeyken havalanma payı, aşamaya göre. */
const TAKEOFF = [0.3, 0.62, 0.7];
const DIVE = { height: 12, fall: 0.3, stuck: 1.3, stand: 5.4, sunk: -2.1 };
/** Dinlenme uzayında gaga ucu ve göğüs. */
const BEAK = [0, 11.5, -4.9] as const, CHEST = [0, 7.54, -2.94] as const;
const LUNGE = 15, SPIN = 0.46, SWEEP = { reach: 7.6, last: 0.34 };
const FAN = { second: 0.48, count: [7, 11, 14], spread: 0.95, near: 0.05 };
const RAIN = { count: [16, 26], high: 13, wide: 9 };
const TWISTER = { height: 15, radius: 2.3, life: 9, seek: 5.5, damage: 13, roam: 14 };
/** Uzakta dönen büyük hortum; yalnız ikinci aşamada. */
const DISTANT = { away: 95, height: 78, radius: 15 };
const FLAP = { idle: 5.4, hard: 8.5 };
const STORM = { dark: 0.42, gale: 1.1 };
const BELL_GLOW = 5;
const FAN_DART: DartSpec = { speed: 31, damage: 9, element: 'wind', reach: 0.55, life: 2.2, roll: 5 };
const RAIN_DART: DartSpec = { speed: 27, damage: 12, element: 'wind', reach: 0.8, life: 2.4 };
const MATTER: Matter = {
  stone: '#b9a58c', dust: '#d9c8ad', ink: '#fffaf0', edge: '#e9f2fb', shed: { cell: CELL.leaf, color: '#f3ecdf', size: 0.42, flap: 5 },
  scar: { deep: '#2b2436', lip: '#cdb898' }, rubble: { flat: 0.62 },
};

export class CliffCrane extends Guardian {
  readonly kind = 'cliff-crane';
  readonly model = this.kind;
  readonly height = 13;
  readonly radius = 4;
  protected override readonly girth = 0.35;
  readonly maxHp = 9600;
  readonly moves: Move[] = [
    { name: 'peck', lead: 0.85, recovery: 0.55, radius: 2.2, damage: 13, element: null, far: 9, air: 'never', chain: 'peck2', weight: 1.2, foresee: 0.15, lock: 0.8 },
    { name: 'peck2', lead: 0.42, recovery: 0.5, radius: 2.2, damage: 12, element: null, link: true, chain: 'peck3', lock: 0.7, foresee: 0.1 },
    { name: 'peck3', lead: 0.98, recovery: 1.35, radius: 3, damage: 22, element: null, link: true, lock: 0.82, foresee: 0.2 },
    { name: 'sweep', lead: 0.95, recovery: 1.05, radius: SWEEP.reach, damage: 18, element: 'wind', far: 8, air: 'never', around: true, ring: 'self' },
    { name: 'dive', lead: 1.55, recovery: 1.95, radius: 3.6, damage: 28, element: 'wind', near: 7, far: 34, foresee: 0.32, lock: 0.74, chain: 'dive2', weight: 1.3 },
    { name: 'dive2', lead: 1.05, recovery: 2.1, radius: 3.6, damage: 26, element: 'wind', link: true, foresee: 0.3, lock: 0.66 },
    { name: 'fan', lead: 1.05, recovery: 1.15, radius: 2, damage: 9, element: 'wind', near: 9, far: 38, ring: 'none', foresee: 0.1 },
    { name: 'gust', lead: 1.15, recovery: 1, radius: 6, damage: 13, element: 'wind', near: 5, far: 34, ring: 'none', weight: 0.8 },
    { name: 'talon', lead: 0.95, recovery: 1.1, radius: 3.2, damage: 21, element: 'wind', far: 42, air: 'only', ring: 'none', weight: 1.7, foresee: 0.3, lock: 0.7, around: true },
    { name: 'rain', lead: 1.5, recovery: 1.3, radius: RAIN.wide, damage: 12, element: 'wind', near: 4, far: 40, phase: 1, around: true, weight: 1.1 },
  ];
  readonly weakPoints = [new T.Vector3()];
  protected readonly poses = POSES;
  protected readonly beats = BEATS;
  protected readonly gait = { near: 6, far: 15, speed: 5.2, side: 0.75, turn: 2.6, leash: 27 };
  protected readonly grit = { hide: 0.42, soft: 1.5, tough: 300, down: 5 };
  protected readonly gates = THIRDS;
  protected readonly matter = MATTER;
  protected readonly pivot = 6;
  private bell = 0;
  private aloft = false;
  private flap = 0;
  private air = 0;
  private reversed = false;
  private readonly calmWind = new T.Vector2();
  private readonly launch = new T.Vector3();
  private readonly landing = new T.Vector3();
  private readonly tip = new T.Vector3();
  private readonly aim = new T.Vector3();
  private readonly far = new T.Vector3();
  private darts!: Darts;
  private funnels!: Funnels;
  private mood!: Mood;

  protected setup(): void {
    const { ctx } = this;
    this.darts = new Darts(ctx.scene, ctx.terrain, featherShape(), featherPaint(), 90, (d, at, dir) => this.prey && this.deal(this.prey, d.damage, d.element, this.aim.copy(at).sub(dir), 0.3), (at) => this.burst.dust(at, 0.2, 2, 0.8, 1.5));
    this.funnels = new Funnels(ctx.scene, 5);
    this.mood = new Mood(ctx.atmosphere);
    const limb = (s: string, team: number) => ({ hip: `but${s}`, knee: `diz${s}`, foot: `ayak${s}`, team });
    this.legs = new Legs(this.view, [limb('_n', 0), limb('_p', 1)], { reach: 1.5, lift: 0.95, time: [0.2, 0.42], curl: 0.9 }, (at) => this.burst.dust(at, 0.3, 2, 0.9, 1.2, 0.6));
    this.hooks.push(ctx.events.on('story:flag', (e) => { if (e.flag === 'windteeth.bells') this.ringBell(); }));
  }
  protected restore(): void {
    this.bell = this.flap = this.air = 0;
    this.aloft = false;
    this.reverse(false);
    this.mood.release();
    this.darts.clear();
    this.legs!.reset();
  }
  get turns(): number { return +this.aloft | (+this.reversed << 1); }
  set turns(bits: number) { this.aloft = !!(bits & 1); this.reverse(!!(bits & 2)); }
  private reverse(on: boolean): void {
    if (on === this.reversed) return;
    const { wind } = this.ctx.atmosphere;
    if (on) this.calmWind.set(wind.x, wind.z);
    wind.x = this.calmWind.x * (on ? -1 : 1);
    wind.z = this.calmWind.y * (on ? -1 : 1);
    this.reversed = on;
  }
  arrive(height: number): void { this.aloft = true; this.position.y += height; }
  /** Çan sesi ses avcısının kulağını yakar: dengesi bir anda bozulur. */
  ringBell(): void {
    if (!this.alive || this.clip === 'phase') return;
    this.bell = BELL_GLOW;
    this.ctx.audio.play('windteeth.bell', { at: this.position });
    this.collapse();
  }
  play(name: string): void {
    super.play(name);
    if (name === 'bell') { this.ringBell(); return; }
    this.launch.copy(this.position);
    if (name === 'idle' && this.player) this.aloft = this.flying || this.brain.chance(TAKEOFF[this.phase]!);
    if (name === 'peck' || name === 'sweep' || name === 'stagger' || name === 'calm') this.aloft = false;
    if (name === 'fan' || name === 'rain' || name === 'talon' || name === 'phase') this.aloft = true;
  }
  protected stance(): string { return this.clip === 'idle' && (this.aloft || this.air > 0.5) ? 'fly' : this.clip; }

  protected simulate(dt: number): void {
    this.bell = Math.max(0, this.bell - dt);
    this.mood.update(dt);
    this.darts.update(dt, this.alive ? this.player : undefined, this.alive ? this.prey : undefined);
    if (this.alive && this.phase && this.player && !this.zones.live.length && this.clip === 'idle') this.twister(this.position, 0);
    if (this.clip === 'calm') {
      this.reverse(false);
      this.mood.dark = this.mood.gale = 0;
      this.position.x = T.MathUtils.damp(this.position.x, this.home.x, 1.1, dt);
      this.position.z = T.MathUtils.damp(this.position.z, this.home.z, 1.1, dt);
    }
    this.funnels.begin();
    for (const z of this.zones.live) {
      const k = Zones.size(z);
      this.funnels.add(z.at, TWISTER.height, TWISTER.radius, k);
      if (k > 0.3 && pulse(this.time, 0.09, dt)) this.burst.whirl(z.at, z.radius, 2, 6);
    }
    if (this.mood.dark > 0) this.funnels.add(this.far.set(this.home.x - DISTANT.away * 0.8, this.home.y - 12, this.home.z - DISTANT.away * 0.6), DISTANT.height, DISTANT.radius, 0.85);
    this.funnels.end(this.time);
  }
  protected touch(z: Zone): void { z.life = Math.min(z.life, z.age + 0.8); this.ctx.cameraFx.shake(0.3, 0.3); }

  protected act(m: Move, since: number, dt: number): void {
    const { name } = m;
    if (name.startsWith('peck')) this.peck(m, since, dt);
    else if (name === 'sweep') this.whirlAround(m, since, dt);
    else if (name.startsWith('dive')) this.dive(m, since, dt);
    else if (name === 'talon') this.pounce(m, since, dt);
    else if (name === 'fan') { this.push(0, 0, dt, 2); if (this.at(FAN.near)) this.throwFan(1); if (this.at(FAN.second)) this.throwFan(-1); }
    else this.push(0, 0, dt, 3);
    // Kanadın hazırlığı havayı içine çeker.
    if (since < -0.2 && (name === 'gust' || name === 'rain') && pulse(this.time, 0.12, dt)) this.burst.arc(this.tip.copy(this.position).setY(this.position.y + 7), 7, this.time * 5, 2.2, 0.35, { grow: 0.55, fade: 0.3, tilt: 0.4 });
  }
  private peck(m: Move, since: number, dt: number): void {
    const gone = since > -0.13 && since < 0.06, away = this.gap() - 4.4;
    this.ahead(this.aim, 1).sub(this.position);
    const v = gone ? T.MathUtils.clamp(away / 0.19, 0, LUNGE) : since < -0.3 ? Math.sign(away - 1) * 2.4 : 0;
    this.push(this.aim.x * v, this.aim.z * v, dt, gone ? 40 : 8);
    if (!this.at(0)) return;
    this.beak(this.tip);
    this.tip.y = this.ground(this.tip.x, this.tip.z);
    this.blastHit(this.tip, m.radius, m.damage, m.element, 4);
    this.burst.slam(this.tip, m.name === 'peck3' ? 2.6 : 1.3, m.name === 'peck3' ? 0.5 : 0.12);
    this.ctx.cameraFx.shake(m.name === 'peck3' ? 0.45 : 0.18, 0.2);
  }
  private whirlAround(m: Move, since: number, dt: number): void {
    const away = this.gap();
    this.ahead(this.aim, 1).sub(this.position);
    const v = since < -0.15 && away > 5 ? 5 : 0;
    this.push(this.aim.x * v, this.aim.z * v, dt, 6);
    if (since > -0.1 && since < SPIN - 0.1) this.yaw += Math.PI * 2 * dt / SPIN;
    if (since >= 0 && since < SWEEP.last) this.sweepHit(m, SWEEP.reach, Math.PI, HOP);
    if (!this.at(-0.02)) return;
    this.tip.copy(this.position); this.tip.y += 1.5;
    this.burst.arc(this.tip, 6.4, -this.yaw, 5.6, 1.1, { grow: 1.25, draw: 0.24, fade: 0.4, flat: 0.5 });
    this.burst.arc(this.tip, 8.2, 1 - this.yaw, 5, 0.6, { grow: 1.3, draw: 0.28, fade: 0.45, rise: 1 });
    this.burst.dust(this.position, 5, 16, 2.4, 8);
    this.burst.shed(this.tip, 10, 5);
    this.ctx.atmosphere.impulse(this.position.x, this.position.z, 14, 2, 0.6);
    this.ctx.cameraFx.shake(0.3, 0.3);
  }
  /** Yükselir, asılır, kapanıp düşer; gagası ıslık çalarak taşa saplanır. */
  private dive(m: Move, since: number, dt: number): void {
    this.push(0, 0, dt, 6);
    const down = (since + DIVE.fall) / DIVE.fall;
    if (down < 0) {
      this.position.y = T.MathUtils.damp(this.position.y, this.ground() + Math.max(DIVE.height, this.target.y - this.ground() + 8), 3.4, dt);
      this.launch.copy(this.position);
      return;
    }
    if (down < 1) {
      this.landing.copy(this.target);
      const yaw = this.bearing(this.target);
      this.yaw = yaw;
      this.landing.set(this.target.x + Math.sin(yaw) * DIVE.stand, this.sole() + DIVE.sunk, this.target.z + Math.cos(yaw) * DIVE.stand);
      this.position.lerpVectors(this.launch, this.landing, Math.min(1, down * down * (1.6 - 0.6 * down)));
      if (this.at(-0.2)) { this.beak(this.tip); this.burst.streak(this.aim.copy(this.position).setY(this.position.y + 9), this.landing, 0.9, 0.3, 0.45); }
      return;
    }
    if (since > DIVE.stuck) { this.position.y = T.MathUtils.damp(this.position.y, this.ground(), 5, dt); return; }
    // Gaga ucu saplandığı taştan ayrılmasın: kalan pay gövdeden kapanır.
    this.beak(this.tip);
    const k = 1 - Math.exp(-14 * dt);
    this.position.x += (this.target.x - this.tip.x) * k;
    this.position.y += (this.sole() - 0.5 - this.tip.y) * k;
    this.position.z += (this.target.z - this.tip.z) * k;
    if (pulse(this.time, 0.32, dt)) { this.rig.kick('boyun1', 2.4); this.rig.kick('govde', -0.9, 0.5); this.burst.shed(this.tip, 2, 2); }
  }
  /** Dalışın indiği yer: uçan oyuncuya havada, yerdekine taşta. */
  private sole(): number { const g = this.ground(this.target.x, this.target.z); return this.target.y - g > 5 ? this.target.y : g; }
  /** Pençesiyle uçan oyuncunun üstüne atılır. */
  private pounce(m: Move, since: number, dt: number): void {
    const k = (since + 0.32) / 0.32;
    if (k < 0) {
      this.push(0, 0, dt, 3);
      this.position.y = T.MathUtils.damp(this.position.y, Math.max(this.ground(), this.target.y + 1.5), 3, dt);
      this.launch.copy(this.position);
      return;
    }
    const yaw = this.bearing(this.target);
    this.landing.set(this.target.x + Math.sin(yaw) * 2.4, this.target.y - 2.6, this.target.z + Math.cos(yaw) * 2.4);
    if (k < 1) { this.position.lerpVectors(this.launch, this.landing, k * k); this.velocity.subVectors(this.landing, this.launch).setY(0).multiplyScalar(0.9); }
    if (since > -0.06 && since < 0.16 && !this.touched) this.touched = this.blastHit(this.tip.copy(this.target), m.radius, m.damage, m.element);
    if (this.at(0)) { this.burst.arc(this.tip, 3.6, this.time, 4.6, 0.6, { tilt: 0.8, grow: 1.4 }); this.burst.shed(this.tip, 9, 5); this.ctx.cameraFx.shake(0.35, 0.25); }
    this.push(0, 0, dt, 1.4);
  }
  private throwFan(side: number): void {
    const { burst } = this, player = this.foe(+(side < 0)), n = FAN.count[this.phase]!;
    this.onBone(this.tip, side > 0 ? 'bilek_p' : 'bilek_n', 7.4 * side, 11, -0.4);
    this.aim.copy(player?.position ?? this.target).addScaledVector(this.toward, 0.25);
    this.aim.y += 1;
    this.aim.sub(this.tip).normalize();
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) - 0.5) * FAN.spread, x = this.aim.x * Math.cos(u) - this.aim.z * Math.sin(u), z = this.aim.x * Math.sin(u) + this.aim.z * Math.cos(u);
      this.darts.throw(FAN_DART, this.tip, this.landing.set(x, this.aim.y + 0.05 * Math.sin(i * 4.1), z), 0.012 * i);
    }
    this.landing.copy(this.tip).addScaledVector(this.aim, 7);
    burst.arc(this.launch.copy(this.position).setY(this.position.y + 7), 8.5, -this.yaw + (side > 0 ? -0.6 : 2.6), 1.7 * side, 1, { tilt: 0.55, grow: 1.3, draw: 0.12 });
    burst.streak(this.tip, this.landing, 0.5, 0.6, 0.25);
    burst.shed(this.tip, 6, 5, this.aim);
    this.velocity.addScaledVector(this.aim, -4);
    this.ctx.audio.play(`${this.kind}.fan`, { at: this.tip });
  }
  private twister(from: T.Vector3, turn: number): void {
    const a = this.yaw + turn, r = TWISTER.radius;
    this.zones.add('hortum', from.x - Math.sin(a) * 5, from.z - Math.cos(a) * 5, { radius: r, damage: TWISTER.damage, element: 'wind', life: TWISTER.life, warn: 0.8, height: 11, seek: TWISTER.seek, vx: -Math.sin(a) * 7, vz: -Math.cos(a) * 7 });
  }
  protected impact(m: Move): void {
    const { ctx, burst, target: p } = this;
    if (m.name.startsWith('dive')) {
      this.tip.set(p.x, this.sole(), p.z);
      this.blastHit(this.tip, m.radius, m.damage, m.element);
      burst.slam(this.tip, m.radius * 1.15, 1);
      for (let i = 0; i < 3; i++) burst.arc(this.aim.copy(this.tip).setY(this.tip.y + 3 + i * 1.8), 6 + i * 2, i * 2.1, 4.2, 0.8 - i * 0.15, { tilt: 0.25 - 0.3 * i, grow: 1.35, draw: 0.2, fade: 0.55, delay: i * 0.03 });
      burst.shed(this.aim, 16, 6);
      ctx.atmosphere.impulse(p.x, p.z, 13, 2.4, 0.8);
      ctx.cameraFx.shake(0.7, 0.4);
      ctx.cameraFx.punch(-4, 0.25);
    } else if (m.name === 'gust') {
      this.reverse(!this.reversed);
      ctx.atmosphere.impulse(p.x, p.z, 16, 2.7, 1.3);
      this.twister(this.position, this.phase ? -0.6 : 0);
      if (this.phase) this.twister(this.position, 0.6);
      this.tip.copy(this.position).setY(this.position.y + 5);
      burst.arc(this.tip, 7, 0.6 - this.yaw, 2.2, 1.3, { grow: 1.8, fade: 0.5, flat: 0.4 });
      burst.arc(this.tip, 10, 0.9 - this.yaw, 1.6, 0.8, { grow: 1.7, fade: 0.6 });
      burst.dust(this.position, 4, 14, 2.6, 9);
    } else if (m.name === 'rain') this.shower();
  }
  /** Halka halka asılan telekler sırayla iner; ortadaki en son. */
  private shower(): void {
    const n = RAIN.count[+(this.quality !== 'low')]!, { x, y, z } = this.target, high = y + RAIN.high;
    for (let i = 0; i < n; i++) {
      const u = 1 - i / n, a = i * 2.4, r = RAIN.wide * Math.sqrt(u);
      this.tip.set(x + Math.sin(a) * r, high + Math.sin(i * 7) * 1.2, z + Math.cos(a) * r);
      this.darts.throw(RAIN_DART, this.tip, DOWN, 0.045 * i);
      if (i % 5 === 0) this.burst.streak(this.tip, this.landing.copy(this.tip).setY(high - 5), 0.3, 0, 0.4, 0.045 * i);
    }
    this.burst.arc(this.tip.set(x, high, z), RAIN.wide * 0.8, 0, 5.4, 1.2, { grow: 1.15, draw: 0.3, fade: 0.6 });
  }

  protected onPhase(): void {
    this.mood.dark = STORM.dark;
    this.mood.gale = STORM.gale;
    this.reverse(!this.reversed);
    this.burst.dust(this.position, 5, 26, 3.4, 11, 2.6);
    this.burst.shed(this.weakPoints[0]!, 30, 8);
    for (let i = 0; i < 4; i++) this.burst.arc(this.tip.copy(this.position).setY(this.position.y + 2 + i * 2.5), 5 + i, i * 1.7, 5, 1, { grow: 1.8, fade: 0.8, delay: 0.5 + i * 0.05 });
    this.ctx.atmosphere.impulse(this.position.x, this.position.z, 30, 3, 1.6);
    this.ctx.cameraFx.shake(0.8, 0.9);
    this.twister(this.position, 1.4);
    this.twister(this.position, -1.4);
  }
  protected onCollapse(): void {
    this.burst.slam(this.position, 3.6, 0.45);
    this.burst.shed(this.weakPoints[0]!, 22, 6);
  }
  protected recoil(d: Damage, k: number): void {
    const side = Math.sin(this.yaw) * d.dir.z - Math.cos(this.yaw) * d.dir.x;
    this.rig.kick('gogus', 2.2 * k, 0, 2.4 * side * k);
    this.rig.kick('boyun2', 5 * k, 3.5 * side * k, 0);
    this.rig.kick('bas', -4 * k, 5 * side * k, 0);
    this.rig.kick('kanat', 0, 0, 1.8 * k);
  }

  protected place(dt: number): void {
    const driven = !!this.move && (this.move.name.startsWith('dive') || this.move.name === 'talon'), g = this.ground();
    if (!driven && dt > 0) {
      const p = this.player?.position, up = this.flying ? T.MathUtils.clamp(p!.y - g - SKY.under, SKY.low, SKY.high) : SKY.cruise;
      this.position.y = T.MathUtils.damp(this.position.y, g + (this.aloft ? up + 0.5 * Math.sin(this.time * 1.5) : 0), this.aloft ? 2.1 : this.clip === 'stagger' ? 9 : 3.6, dt);
    } else if (dt === 0) this.position.y = Math.max(this.position.y, g);
    this.air = smooth(this.position.y - g, 0.15, 1.6);
  }
  protected animate(dt: number): void {
    const { rig, time: t, air, clip } = this, rest = this.calm, breath = Math.sin(t * (1.7 - 0.6 * rest));
    const busy = clip === 'idle' || clip === 'phase' || clip === 'gust' || (this.move && this.since < -DIVE.fall), climb = this.move ? 1 : 0;
    this.flap += dt * T.MathUtils.lerp(FLAP.idle, FLAP.hard, climb);
    const beat = air * (busy ? 1 : 0.25) * (0.42 + 0.12 * climb), s = Math.sin(this.flap);
    rig.lay('kanat', 0.12 * beat * Math.cos(this.flap), 0, beat * s);
    rig.lay('dirsek', 0, 0, beat * 0.55 * Math.sin(this.flap - 0.7));
    rig.lay('bilek', 0, 0, beat * 0.75 * Math.sin(this.flap - 1.35));
    rig.lay('uc', 0, 0, beat * 0.4 * Math.sin(this.flap - 1.9));
    // Yerdeyken adımla baş ileri geri gider, gövde sallanır.
    const pace = (1 - air) * (1 - rest) * Math.min(1, Math.hypot(this.velocity.x, this.velocity.z) / 4), step = Math.sin(t * 7.4);
    rig.lay('gogus', 0.02 * breath, 0, 0.05 * step * pace);
    rig.lay('boyun1', 0.03 * breath - 0.10 * step * pace);
    rig.lay('boyun2', 0.13 * step * pace);
    const look = clip === 'idle' && this.player ? T.MathUtils.clamp(Math.atan2(this.player.position.y + 1 - this.position.y - 11, Math.max(5, this.gap())), -0.8, 0.5) : 0;
    rig.lay('bas', 0.5 * look + 0.02 * Math.sin(t * 2.3), 0.10 * Math.sin(t * 0.8) * (1 - rest));
    const flow = 0.18 + 0.12 * air;
    rig.lay('serit1', flow * Math.sin(t * 3.1), flow * Math.sin(t * 2.3)); rig.lay('serit2', 1.5 * flow * Math.sin(t * 3.1 - 1.2), 1.4 * flow * Math.sin(t * 2.3 - 1.2));
    rig.lay('kuyruk1', 0.04 * Math.sin(t * 1.9)); rig.lay('kuyruk2', 0.06 * Math.sin(t * 1.9 - 0.8), 0.05 * Math.sin(t * 1.3));
    this.legs!.weight.fill(1 - smooth(air, 0, 0.6));
  }
  private beak(out: T.Vector3): T.Vector3 { return this.onBone(out, 'bas', ...BEAK); }
  protected pose(): void {
    this.point(0, 'gogus', ...CHEST);
    this.energy = Math.max(smooth(this.bell, 0, 0.4), this.opened ? 1 : 0, 0.35 * this.phase);
  }
  dispose(): void {
    this.reverse(false);
    this.mood.release();
    this.darts.dispose();
    this.funnels.dispose();
    super.dispose();
  }
}
const DOWN = new T.Vector3(0.03, -1, 0.02);
