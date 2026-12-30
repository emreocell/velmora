/** Yabanın seçkini: tek başına gezer, üç hamlesi vardır (hızlı, ağır, kendine has), duruşu kırılır. Canı ve hasarı oyuncunun gücüyle büyür. */
import { MathUtils, Vector3 } from 'three';
import type { Combatant, Damage, Element, GameContext, Localized, Weapon } from '../../contracts';
import { t } from '../../story/types';
import { Creature, speciesByKind, type Kind, type Mark, type Species } from './encounter';

type Role = 'quick' | 'heavy' | 'own';
interface Move {
  /** Hazırlık, vuruş ve ardından açık kalış, sn. */ lead: number; strike: number; open: number;
  /** Vuruşun yarıçapı; hamlenin başladığı uzaklık, m. */ area: number; near: number; far: number;
  power: number; stagger: number;
  /** Gövdenin sıçrayışı, m. `stay`: yerinden kımıldamaz. */ leap?: number; stay?: boolean;
  /** Hazırlıktan önceki kendine has giriş, sn. */ stalk?: number;
}
interface Breed {
  name: Localized; size: number; hp: number; speed: number; hover: number; element: Element | null;
  /** Hamleler arasında hedeften uzak durduğu yer, m. */ keep: number; moves: Record<Role, Move>;
}
const move = (lead: number, strike: number, open: number, area: number, near: number, far: number, power: number, stagger: number, more: Pick<Move, 'leap' | 'stay' | 'stalk'> = {}): Move => ({ lead, strike, open, area, near, far, power, stagger, ...more });

export const BREEDS: Record<Kind, Breed> = {
  'ink-hound': { name: t('Sürübaşı', 'Packlord'), size: 1.55, hp: 800, speed: 6.4, hover: 0, element: null, keep: 4.2, moves: {
    quick: move(0.46, 0.26, 0, 1.35, 0, 5, 11, 0.3), heavy: move(0.95, 0.46, 1.1, 2.7, 2, 9.5, 21, 0.7, { leap: 2.4 }), own: move(0.52, 0.36, 1.2, 1.9, 0, 12, 18, 0.6, { leap: 1.5, stalk: 1.15 }) } },
  'shell-back': { name: t('Dağ Kabuk', 'Mountainback'), size: 1.5, hp: 820, speed: 3.7, hover: 0, element: null, keep: 2.8, moves: {
    quick: move(0.62, 0.3, 0, 1.6, 0, 4.6, 12, 0.5), heavy: move(1.15, 0.34, 1.3, 3.9, 0, 4.4, 23, 0.85, { leap: 1.1, stay: true }), own: move(0.6, 0.6, 1.7, 7.5, 0, 8, 17, 0.6, { stay: true, stalk: 2 }) } },
  whisper: { name: t('Büyük Ağıt', 'Great Lament'), size: 1.6, hp: 760, speed: 4.4, hover: 1.25, element: 'wind', keep: 6.5, moves: {
    quick: move(0.62, 0.2, 0, 1.6, 0, 10, 11, 0.3, { stay: true }), heavy: move(1.25, 0.3, 1.2, 3.7, 0, 11, 21, 0.7, { stay: true }), own: move(0.55, 1.05, 1.4, 1.9, 0, 13, 13, 0.4, { stay: true, stalk: 0.7 }) } },
  'bell-warden': { name: t('Kara Çan', 'Dread Bell'), size: 1.38, hp: 940, speed: 3.1, hover: 0, element: null, keep: 2.6, moves: {
    quick: move(0.7, 0.28, 0, 1.8, 0, 4.4, 14, 0.6), heavy: move(1.2, 0.36, 1.3, 3.3, 0, 5.2, 25, 0.9), own: move(1.05, 1.15, 1.5, 13, 0, 13, 17, 0.7, { stay: true }) } },
  'ice-fish': { name: t('Buzyaran', 'Icebreaker'), size: 1.62, hp: 790, speed: 5.4, hover: 0, element: 'frost', keep: 5, moves: {
    quick: move(0.52, 0.3, 0, 1.5, 0, 6.5, 12, 0.35), heavy: move(1.05, 0.75, 1.1, 1.9, 0, 9, 15, 0.6, { stay: true }), own: move(0.62, 0.42, 1.3, 2.6, 0, 16, 21, 0.8, { leap: 2.6, stalk: 1.5 }) } },
  'ember-crow': { name: t('Külkanat', 'Ashwing'), size: 1.6, hp: 760, speed: 6.6, hover: 1.75, element: 'fire', keep: 6, moves: {
    quick: move(0.5, 0.34, 0, 1.5, 0, 8, 12, 0.35), heavy: move(1.1, 0.3, 1.1, 3.2, 0, 7, 20, 0.7, { stay: true }), own: move(0.85, 0.62, 1.4, 1.5, 3, 14, 15, 0.5, { stalk: 0.45 }) } },
};
/** Seçkinin olaylardaki adı ayrıdır: hikâyenin saydığı düşmanlara karışmaz. */
const SUFFIX = '-seckin';
export const eliteKind = (kind: Kind): string => kind + SUFFIX;
export const eliteOf = (kind: string): Kind | null => { const base = kind.slice(0, -SUFFIX.length); return kind.endsWith(SUFFIX) && base in BREEDS ? (base as Kind) : null; };

/** Hamle sırası; canı yarılanınca kendine has hamle sıklaşır. */
const CALM_ORDER: readonly Role[] = ['quick', 'heavy', 'quick', 'own', 'quick'], FIERCE_ORDER: readonly Role[] = ['own', 'quick', 'heavy', 'quick', 'own', 'heavy'];
const PAUSE = { calm: 0.85, fierce: 0.45 }, PATIENCE = 1.1;
const ALERT = 18, LEASH = 34, ABOVE = 3.4, NOTICE = 0.55;
/** Oyuncu gidince evine döner ve iyileşir: bekleyiş sn, saniyede can payı. */
const MEND = { wait: 3, rate: 0.12 };
/** Duruş: sersemletmenin payı, zayıf elementin katı, dinmesi, kırılınca açık kalışı sn. */
const POISE = { gain: 0.15, weak: 2.8, rate: 0.045, open: 2.6 };
const WEAK = 2, OPENED = 1.3, CHILL = 0.35;
/** Bir elementin ya da silahın bu süre içinde alabileceği can payı: tek üst yetenek, tek büyük mühür dövüşü bitirmez. */
const BURST = { share: 0.35, seconds: 6 };
/** Kabuğun önü, yanı ve arkası; kapalıyken önü. */
const SHELL = { front: 0.5, side: 0.85, back: 1.35, shut: 0.12, facing: 0.3 };
/** Hazırlığın başında nişan hedefi izler, sonra kilitlenir. */
const TRACK = 0.35;
/** Nişanın hedefin gidişinden öne kayışı, sn, ve sayılan en yüksek hız, m/sn. */
const AHEAD = 0.32, FASTEST = 7;
/** Halkanın eni ve üstünden atlanan yüksekliği, m. */
const WAVE = { width: 0.85, over: 0.65 };
/** Alev izi: adım m, ömür ve vuruş aralığı sn, hasar, yarıçap m, karganın hedefi aşması m. */
const TRAIL = { step: 1.5, life: 3.4, beat: 0.55, power: 4, radius: 1.05, past: 5 };
const PULSES = 3, SPREAD = 2.6, BEHIND = 4.6, CIRCLE = 11.5, UNDER = 9, FADE_IN = 0.45, SINK = 1.75, SWELL = 0.4;
const HOPS = 0.32, MARKS = 16;
/** `echo`: tepkimeler ve sahipsiz hasar. */
type Source = Element | Weapon | 'echo';
const SOURCES: readonly Source[] = ['fire', 'frost', 'wind', 'storm', 'sword', 'staff', 'bow', 'echo'];
const { clamp, lerp, smoothstep } = MathUtils;

/** Sahnenin seçkin için saçtıkları; testte boştur. */
export interface Stagecraft {
  slam(who: Elite, at: Vector3, radius: number, force: number): void; ring(who: Elite, radius: number): void; ignite(who: Elite, at: Vector3): void;
  blink(who: Elite, at: Vector3): void; broken(who: Elite): void; dig(who: Elite): void;
}
interface Patch { x: number; z: number; left: number; beat: number }

const specOf = (kind: Kind): Species => {
  const base = speciesByKind[kind], { size, hp, speed, hover, element } = BREEDS[kind];
  return { ...base, hp, speed, hover, element, radius: base.radius * size, height: base.height * size };
};
const flat = new Vector3(), low = new Vector3();

export class Elite extends Creature {
  readonly rank = 'elite';
  readonly name: Localized;
  /** 0..1; dolunca çöker. */ poise = 0;
  /** Hasar katı: bölge ve oyuncunun gücü. */ force = 1;
  craft: Stagecraft | null = null;
  role: Role = 'quick';
  override readonly marks: Mark[] = Array.from({ length: MARKS }, () => ({ x: 0, z: 0, r: 0, k: 0, hue: 'warn' as const }));
  private readonly breed: Breed;
  private turn = 0;
  private stalled = 0;
  private lost = 0;
  private opening = 0;
  private struck = 0;
  private wave = 0;
  private trailed = 0;
  private readonly spots = Array.from({ length: PULSES }, () => new Vector3());
  private readonly trail: Patch[] = [];
  private readonly spent = Object.fromEntries(SOURCES.map((k) => [k, { since: 0, share: 0 }])) as Record<Source, { since: number; share: number }>;
  private readonly was = new Vector3();
  private readonly drift = new Vector3();

  constructor(ctx: GameContext, kind: Kind, id: string, index: number) {
    super(ctx, { kind, x: 0, z: 0 }, id, index, specOf(kind), eliteKind(kind));
    this.breed = BREEDS[kind];
    this.size = this.breed.size;
    this.name = this.breed.name;
  }
  private get act(): Move { return this.breed.moves[this.role]; }
  private get fierce(): boolean { return this.hp < this.maxHp / 2; }
  /** Kapalı kabuk. */
  get shut(): boolean { return this.form === 'shell-back' && (this.state === 'stalk' || (this.state === 'prepare' && this.role === 'own')); }
  override get busy(): boolean { return super.busy || this.state === 'stalk'; }
  override get charge(): number { return this.state === 'prepare' ? this.elapsed / this.act.lead : this.state === 'stalk' && this.form !== 'ice-fish' ? 0.35 : 0; }
  override get thrust(): number { return this.state === 'attack' ? Math.min(1, this.elapsed / this.act.strike) : 0; }

  override reset(): void {
    super.reset();
    if (!this.trail) return;
    this.poise = this.turn = this.stalled = this.lost = this.marked = this.veil = this.trail.length = 0;
    for (const k of SOURCES) this.spent[k].since = -Infinity;
  }

  override hit(d: Damage): void {
    if (!this.alive || d.source === 'enemy' || d.amount <= 0) return;
    const weak = d.element === this.spec.weak, share = (d.amount * (weak ? WEAK : 1) * (this.exposed ? OPENED : this.guard(d))) / this.maxHp, dealt = this.allow(d.element ?? d.weapon ?? 'echo', share);
    this.hp = Math.max(0, this.hp - dealt * this.maxHp);
    this.flash = 0.17;
    this.impact.damage = d;
    if (this.hp === 0) { this.marked = this.trail.length = this.veil = 0; this.enter('scatter'); }
    else if (!this.exposed && !this.shut && (this.poise += d.stagger * POISE.gain * (weak ? POISE.weak : 1)) >= 1) this.crack();
    this.ctx.events.emit('combat:hit', this.impact);
    if (this.hp > 0) return;
    this.ctx.events.emit('combat:death', this.death);
    // Sözleşmede yeri henüz yok; ustalık ve ödül bu adla dinler.
    this.ctx.events.emit('foe.elite' as 'combat:death', this.death);
  }
  /** Buz yavaşlatır, durdurmaz. */
  override freeze(seconds: number): void { super.freeze(seconds * CHILL); if (this.frozen > 0) this.opening = Math.max(this.opening, 0.9); }
  private crack(): void { this.poise = 0; this.marked = 0; this.veil = 0; this.expose(POISE.open); this.craft?.broken(this); }
  private expose(seconds: number): void { this.enter('stun'); this.opening = seconds; }
  private allow(source: Source, share: number): number {
    const kept = this.spent[source];
    if (this.phase - kept.since > BURST.seconds) { kept.since = this.phase; kept.share = 0; }
    const given = Math.min(share, BURST.share - kept.share);
    kept.share += given;
    return given;
  }
  /** Kabuklunun önü taş, arkası yumuşaktır. */
  private guard(d: Damage): number {
    if (this.form !== 'shell-back') return 1;
    const along = -(d.dir.x * Math.sin(this.yaw) + d.dir.z * Math.cos(this.yaw));
    return along > SHELL.facing ? SHELL.back : along < -SHELL.facing ? (this.shut ? SHELL.shut : SHELL.front) : SHELL.side;
  }

  protected override think(dt: number, exhibit: boolean): void {
    this.burn(dt);
    this.poise = Math.max(0, this.poise - POISE.rate * dt);
    if (this.state === 'stun') { if (this.elapsed >= this.opening && this.frozen <= 0) { this.enter('run'); this.cooldown = 0; } }
    else if (this.state === 'stalk') this.stalk(dt);
    else if (this.state === 'prepare') this.windUp(dt);
    else if (this.state === 'attack') this.strike(dt);
    else if (!exhibit) this.prowl(dt);
  }

  /** Hedefin gidişini izler: çabuk vuruş biraz önüne iner, düz yana kayan kurtulamaz. */
  private track(prey: Combatant, dt: number): void { this.drift.lerp(flat.subVectors(prey.position, this.was).divideScalar(Math.max(dt, 1e-3)).setY(0).clampLength(0, FASTEST), Math.min(1, dt * 6)); this.was.copy(prey.position); }

  private prowl(dt: number): void {
    const prey = this.seek(ALERT, LEASH, this.spec.hover + ABOVE), p = this.position;
    if (!prey) {
      this.lost += dt;
      if (this.lost > MEND.wait) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * MEND.rate * dt);
      this.wander(dt, this.breed.speed * 0.6);
      return;
    }
    this.lost = 0; this.track(prey, dt);
    const dx = prey.position.x - p.x, dz = prey.position.z - p.z, d = Math.max(0.01, Math.hypot(dx, dz)), { keep, speed } = this.breed;
    this.face(dx, dz, dt, 7);
    if (this.state === 'idle' || this.state === 'roam') this.enter('notice');
    if (this.state === 'notice' && this.elapsed >= NOTICE) this.enter('run');
    if (this.state !== 'run') return;
    const order = this.fierce ? FIERCE_ORDER : CALM_ORDER, next = order[this.turn % order.length]!, fits = (r: Role): boolean => { const m = this.breed.moves[r]; return d >= m.near && d <= m.far + this.radius; };
    if (this.cooldown <= 0) {
      this.stalled += dt;
      const role = fits(next) ? next : this.stalled > PATIENCE ? (['own', 'heavy', 'quick'] as const).find(fits) : undefined;
      if (role) { this.role = role; this.aim.copy(prey.position); this.ready = true; }
    }
    // Vuruş arasında çevresinde döner; uzaksa koşar.
    const gap = d - keep, side = this.index % 2 ? 1 : -1, close = clamp(gap / 1.5, -0.55, 1), step = (speed * dt) / d, round = gap > 3 ? 0.12 : 0.42 * side;
    this.move(dx * close * step - dz * round * step, dz * close * step + dx * round * step);
  }

  override prepare(): void {
    this.turn++; this.stalled = 0; this.struck = 0; this.wave = 0; this.trailed = 0;
    this.start.copy(this.position);
    if (this.role === 'own' && this.act.stalk) { this.enter('stalk'); if (this.form === 'ice-fish') this.craft?.dig(this); }
    else this.lock();
  }
  /** İşaret düşer; hazırlık başlar. */
  private lock(): void {
    this.enter('prepare');
    this.start.copy(this.position);
    const { x, z } = this.position, dx = this.aim.x - x, dz = this.aim.z - z, d = Math.max(0.01, Math.hypot(dx, dz)), own = this.role === 'own';
    if (own && this.form === 'ember-crow') this.aim.set(this.aim.x + (dx / d) * TRAIL.past, this.aim.y, this.aim.z + (dz / d) * TRAIL.past);
    if (this.form === 'whisper' && own) this.spots.forEach((s, i) => this.lay(s.copy(this.aim).addScaledVector(this.drift, i * 0.3).add(low.set(Math.sin(i * 2.6 + this.turn), 0, Math.cos(i * 2.6 + this.turn)).multiplyScalar(i ? SPREAD * 0.55 : 0))));
    if (this.form === 'ice-fish' && this.role === 'heavy') this.spots.forEach((s, i) => this.lay(s.copy(this.position).addScaledVector(low.set(dx / d, 0, dz / d), 2.4 + i * SPREAD)));
    this.yaw = Math.atan2(-dx, -dz);
  }
  private lay(v: Vector3): void { v.y = Math.max(this.ctx.terrain.heightAt(v.x, v.z), this.ctx.terrain.waterAt(v.x, v.z)); }

  /** Kendine has hamlenin girişi: tazı arkaya dolanır, kabuklu kapanır, fısıltı yer değiştirir, balık dalar, karga yükselir. */
  private stalk(dt: number): void {
    const { form, position: p, elapsed } = this, prey = this.seek(ALERT * 1.6, LEASH * 1.3, this.spec.hover + ABOVE * 1.5), long = this.act.stalk!;
    if (!prey) { this.veil = 0; this.enter('run'); return; }
    this.track(prey, dt);
    const { x, z } = prey.position, dx = x - p.x, dz = z - p.z, d = Math.max(0.01, Math.hypot(dx, dz));
    if (form === 'ink-hound') {
      const side = this.turn % 2 ? 1 : -1, pull = clamp((d - BEHIND) / 3, -0.7, 0.8), step = (CIRCLE * dt) / Math.hypot(1, pull) / d;
      const free = this.move((dz * side + dx * pull) * step, (-dx * side + dz * pull) * step);
      this.face(free ? dz * side : dx, free ? -dx * side : dz, dt, 12);
      if (!free && elapsed < long - 0.2) this.elapsed = long - 0.2;
    } else if (form === 'whisper') {
      this.veil = elapsed < long / 2 ? smoothstep(elapsed, 0, long / 2) : 1 - smoothstep(elapsed, long / 2, long);
      if (!this.struck && elapsed >= long / 2) { this.struck = 1; this.craft?.blink(this, p); this.slip(prey); this.craft?.blink(this, p); }
      this.face(dx, dz, dt, 14);
    } else if (form === 'ice-fish') {
      if (elapsed > SWELL && d > 0.6) this.move((dx / d) * Math.min(d, UNDER * dt), (dz / d) * Math.min(d, UNDER * dt));
      this.face(dx, dz, dt, 12);
    } else this.face(dx, dz, dt, form === 'shell-back' ? 1.1 : 9);
    if (elapsed < long) return;
    this.veil = 0; this.aim.copy(prey.position); if (form === 'ink-hound') this.aim.addScaledVector(this.drift, AHEAD); this.lock(); this.struck = 0;
  }
  /** Hedefin arkasında ayak basılır bir yere geçer. */
  private slip(prey: Combatant): void {
    const from = Math.atan2(prey.position.x - this.position.x, prey.position.z - this.position.z);
    for (const turned of [0, 0.8, -0.8, 1.6, -1.6]) {
      const x = prey.position.x + Math.sin(from + turned) * BEHIND, z = prey.position.z + Math.cos(from + turned) * BEHIND, y = this.surface(x, z, this.up);
      if (Math.abs(y - this.ground) > 2 || !this.safe(x, z, y)) continue;
      this.position.set(x, y + this.spec.hover, z); this.ground = y;
      return;
    }
  }

  private windUp(dt: number): void {
    const { act: m, role, form } = this;
    if (this.elapsed < m.lead * TRACK && !(role === 'own' && form !== 'bell-warden') && form !== 'ice-fish') {
      const prey = this.seek(ALERT, LEASH, this.spec.hover + ABOVE);
      if (prey) { this.track(prey, dt); this.aim.copy(prey.position); if (role === 'quick') this.aim.addScaledVector(this.drift, AHEAD); this.face(this.aim.x - this.position.x, this.aim.z - this.position.z, dt, 10); }
    }
    // Ağır yumruk önüne iner: hedef uzaktaysa kolunun yettiği yere.
    if (role === 'heavy' && !m.stay && !m.leap) { const reach = this.radius + 1.6; flat.subVectors(this.aim, this.position).setY(0); if (flat.length() > reach) { flat.setLength(reach); this.aim.set(this.position.x + flat.x, this.aim.y, this.position.z + flat.z); } }
    this.paint(this.charge);
    if (this.elapsed < m.lead) return;
    this.start.copy(this.position);
    this.enter('attack');
  }
  /** Vuruşun yeri: yerinden kımıldamayanın kendisi ya da hedef. */
  private get center(): Vector3 { return this.role !== 'quick' && this.act.stay && (this.form === 'shell-back' || this.form === 'bell-warden') ? this.position : this.aim; }
  private get rings(): boolean { return this.role === 'own' && (this.form === 'bell-warden' || this.form === 'shell-back'); }
  private get pulses(): boolean { return (this.form === 'whisper' && this.role === 'own') || (this.form === 'ice-fish' && this.role === 'heavy'); }
  private get dashes(): boolean { return this.form === 'ember-crow' && this.role === 'own'; }

  private paint(k: number): void {
    const { act: m, center } = this;
    this.marked = 0;
    if (this.pulses) this.spots.forEach((s, i) => { const at = (i + 0.4) / PULSES, now = this.state === 'attack' ? 1 : k * (1 - 0.25 * i); if (this.struck <= i) this.mark(s.x, s.z, m.area, clamp(this.state === 'attack' && this.thrust < at ? 0.75 + 0.25 * (this.thrust / at) : now, 0.01, 1), 'warn'); });
    else if (this.dashes) { const n = 5; for (let i = 1; i <= n; i++) this.mark(lerp(this.start.x, this.aim.x, i / n), lerp(this.start.z, this.aim.z, i / n), m.area, k, 'warn'); }
    else if (this.rings) this.mark(this.position.x, this.position.z, this.state === 'attack' ? Math.max(0.6, this.wave) : this.radius + 1.4 * k, this.state === 'attack' ? 1 : k, this.state === 'attack' ? 'wave' : 'warn');
    else this.mark(center.x, center.z, m.area, k, 'warn');
  }
  private mark(x: number, z: number, r: number, k: number, hue: Mark['hue']): void { const m = this.marks[this.marked]; if (m) { Object.assign(m, { x, z, r, k: Math.max(0.001, k), hue }); this.marked++; } }

  private strike(dt: number): void {
    const { act: m, thrust, position: p } = this;
    if (this.rings) this.spread(dt);
    else if (this.pulses) this.pulse();
    else {
      if (!m.stay) this.rush(thrust);
      if (this.dashes) this.scorch();
    }
    this.paint(1);
    if (thrust < 1) return;
    if (!this.rings && !this.pulses && !this.dashes) {
      const at = this.center;
      this.lay(low.copy(at));
      this.blowAt(low, m.area, m.power, m.stagger);
      if (this.role !== 'quick') { this.craft?.slam(this, low, m.area, this.role === 'heavy' ? 0.7 : 0.5); this.ctx.cameraFx?.shake(0.22, 0.3); }
      else this.ctx.atmosphere.impulse(p.x, p.z, m.area * 1.6, 1, 0.28);
    }
    this.marked = 0;
    this.cooldown = this.fierce ? PAUSE.fierce : PAUSE.calm;
    if (m.open) { this.expose(m.open); this.stunHeight = p.y - this.ground; } else this.enter('run');
  }
  private rush(thrust: number): void {
    const { start, aim, position: p } = this, dash = this.dashes, short = dash ? 1 : Math.max(0, 1 - (this.radius * 0.8) / Math.max(0.01, start.distanceTo(aim))), k = (dash ? thrust : smoothstep(thrust, 0, 1)) * short, dx = lerp(start.x, aim.x, k) - p.x, dz = lerp(start.z, aim.z, k) - p.z, n = Math.ceil(Math.hypot(dx, dz) / HOPS);
    for (let i = 0; i < n; i++) if (!this.move(dx / n, dz / n)) break;
  }
  /** Şok halkası: yayılırken üstünden atlanır. */
  private spread(dt: number): void {
    const { act: m, position: p } = this, was = this.wave;
    this.wave = m.area * smoothstep(this.thrust, -0.35, 1);
    if (was === 0) { this.craft?.ring(this, m.area); this.ctx.cameraFx?.shake(0.25, 0.35); }
    if (this.struck || dt <= 0) return;
    this.ctx.combat.query(p, m.area + WAVE.width, 'player', this.targets);
    for (const prey of this.targets) {
      const d = Math.hypot(prey.position.x - p.x, prey.position.z - p.z);
      if (d > this.wave + WAVE.width || d < was - WAVE.width || prey.position.y - this.ctx.terrain.heightAt(prey.position.x, prey.position.z) > WAVE.over) continue;
      this.struck = 1; this.deal(prey, m.power, m.stagger);
    }
  }
  /** Sırayla inen üç vuruş. */
  private pulse(): void {
    const { act: m } = this;
    while (this.struck < PULSES && this.thrust >= (this.struck + 0.4) / PULSES) { const at = this.spots[this.struck++]!; this.blowAt(at, m.area, m.power, m.stagger); this.craft?.slam(this, at, m.area, 0.35); }
  }
  /** Yaktığı yol: geçtiği yere alev bırakır. */
  private scorch(): void {
    const { position: p, act: m } = this, gone = Math.hypot(p.x - this.start.x, p.z - this.start.z);
    if (!this.struck) { this.ctx.combat.query(low.set(p.x, this.ground, p.z), m.area, 'player', this.targets); if (this.targets.length) { this.struck = 1; for (const prey of this.targets) this.deal(prey, m.power, m.stagger); } }
    while (gone >= this.trailed) { this.trailed += TRAIL.step; const patch = { x: p.x, z: p.z, left: TRAIL.life, beat: TRAIL.beat }; this.trail.push(patch); this.craft?.ignite(this, low.set(p.x, this.ground, p.z)); }
  }
  private burn(dt: number): void {
    const { trail, targets } = this;
    for (let i = trail.length; i--;) {
      const f = trail[i]!; f.left -= dt;
      if (f.left <= 0) { trail.splice(i, 1); continue; }
      if ((f.beat -= dt) > 0) continue;
      f.beat = TRAIL.beat; low.set(f.x, this.ctx.terrain.heightAt(f.x, f.z), f.z);
      this.craft?.ignite(this, low);
      this.ctx.combat.query(low, TRAIL.radius, 'player', targets);
      for (const prey of targets) { this.deal(prey, TRAIL.power, 0.05); for (const other of trail) other.beat = Math.max(other.beat, TRAIL.beat); break; }
    }
  }
  private blowAt(at: Vector3, radius: number, power: number, stagger: number): void {
    this.ctx.combat.query(at, radius, 'player', this.targets);
    for (const prey of this.targets) this.deal(prey, power, stagger);
  }
  private deal(prey: Combatant, power: number, stagger: number): void {
    const { blow } = this;
    blow.amount = power * this.force; blow.stagger = stagger;
    blow.point.copy(prey.position); blow.dir.subVectors(prey.position, this.start).setY(0);
    if (blow.dir.lengthSq() < 1e-4) blow.dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); else blow.dir.normalize();
    prey.hit(blow);
  }

  protected override rise(exhibit: boolean): number {
    const { form, state, thrust, act: m, elapsed } = this, { hover } = this.spec, arc = 4 * thrust * (1 - thrust) * (m.leap ?? 0);
    if (form === 'ice-fish') {
      if (exhibit) return 0;
      const deep = -SINK * 1.5, skim = -SINK * 0.52;
      if (state === 'stalk') return lerp(skim, deep, smoothstep(elapsed, 0, SWELL));
      if (this.exposed) return lerp(0.1, skim, smoothstep(elapsed, this.opening * 0.7, this.opening));
      if (state === 'prepare') return this.role === 'own' ? deep : lerp(skim, 0.15, smoothstep(this.charge, 0, 0.35));
      return state === 'attack' ? (this.role === 'own' ? lerp(deep, 0.1, smoothstep(thrust, 0, 0.4)) : 0.15) + arc : skim;
    }
    if (!hover) return arc;
    const lift = hover + 0.16 * Math.sin(3.1 * this.phase);
    if (this.exposed) return lerp(this.stunHeight, lerp(0.15, lift, smoothstep(elapsed, this.opening * 0.7, this.opening)), smoothstep(elapsed, 0, FADE_IN));
    if (form !== 'ember-crow') return lift + (state === 'prepare' ? 0.35 * this.charge : 0);
    if (state === 'stalk') return lift + 1.1 * smoothstep(elapsed, 0, m.stalk!);
    if (state === 'prepare') return lift + (this.role === 'own' ? 1.1 * (1 - 0.3 * this.charge) : 0.7 * this.charge);
    if (state === 'attack') return this.role === 'heavy' ? lift + 0.7 * (1 - thrust) : lerp(lift + 0.7, 0.35, smoothstep(thrust, 0, this.role === 'own' ? 0.3 : 0.9)) + (this.role === 'own' ? 1.2 * smoothstep(thrust, 0.8, 1) : 0);
    return lift;
  }
}
