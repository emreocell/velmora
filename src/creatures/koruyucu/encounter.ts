import * as T from 'three';
import type { Combatant, Damage, Element, GameContext, Quality, System } from '../../contracts';
import { heroIn } from '../../core/combat';
import type { Bond, Cue, Lead, Rift } from './bond';
import { ALOFT, Brain, type Move, type Sight } from './brain';
import { Burst, type Matter } from './burst';
import { ERUPTION, Eruption } from './eruption';
import type { Legs } from './legs';
import { Pressure, TEMPO, type Tempo } from './pressure';
import { Rig, beatAt, type Beat, type Pose } from './rig';
import { load, warning } from './view';
import { Zones, type Zone } from './zones';

export type { Move } from './brain';
export const smooth = T.MathUtils.smoothstep;
const { clamp, damp } = T.MathUtils;
/** Bu karede `every` saniyelik vuruşlardan biri geçildi mi. */
export const pulse = (time: number, every: number, dt: number): boolean => Math.floor(time / every) !== Math.floor((time - dt) / every);
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Yürüyüş: koruduğu mesafe, hız (m/s), dönme (rad/s) ve yuvasından uzaklaşabildiği yarıçap. */
export interface Gait { near: number; far: number; speed: number; side: number; turn: number; leash: number }
/** Dayanıklılık: gövdeye vuruşun işleyen payı, zayıf nokta açıkken payı, duruşu dolduran hasar ve çöküş süresi. */
export interface Grit { hide: number; soft: number; tough: number; down: number }

const SEARCH = 60;
/** Dolanış süresinin oynadığı pay. */
const PACE_SPREAD = [0.7, 1.3] as const;
const PHASE_LENGTH = 2.3, CALM_LENGTH = 3.8;
/** Zincir, toparlanmanın bu payında devam eder. */
const CHAIN = 0.42;
/** Yuvasının kenarına itilen koruyucu bu paydan sonra ortaya döner. */
const EDGE = 0.75;
/** Vurulmayan koruyucu duruşunu toplar: bekleme sn, saniyede pay. */
const MEND = { wait: 4, rate: 0.05 };
const FLINCH = { every: 0.16, fade: 7, strong: 30 };
/** Yerden doğuş: tozun ve taşın aralığı sn, genişliği m, taşın kesildiği hız. */
const HEAVE = { dust: 0.07, rubble: 0.1, wide: 4.6, stones: 0.25 };
/** Sürülen beden ev sahibindekine bu hızla yaklaşır, 1/sn; bundan uzaksa atlar, m. */
const PULL = { rate: 7, turn: 10, leap: 7 };
/** Bedenin saati bu kadar geriden gelirse düzelir, sn. */
const CLOCK_SLIP = 0.12;
const STEER = 5, TRACE = 6, CHEST = 1.1, RUSH = 8;
/** Oyuncuya işleyen hasarın ortak payı: dövüşün uzunluğuyla birlikte ayarlanır. */
const MIGHT = 0.64;
/** Alanın bu kadar altı uçurumdur: koruyucu oraya inmez, bu hızla (m/s) geri kayar. */
const BRINK = { drop: 14, back: 9 };
/** Üç aşamalı koruyucunun can eşikleri. */
export const THIRDS: readonly number[] = [0.66, 0.33];
/** Bundan yükseğe zıplayan alçak süpürmeden kurtulur, m. */
export const HOP = 1.1;

const NONE = new Float32Array(0);

export abstract class Guardian implements Combatant, System {
  readonly team = 'enemy';
  readonly position = new T.Vector3();
  readonly home = new T.Vector3();
  readonly target = new T.Vector3();
  readonly weakPoints: T.Vector3[] = [];
  /** Zayıf nokta kapalıyken nişan alınan gövde. */ readonly core = new T.Vector3();
  readonly group = new T.Group();
  abstract readonly moves: readonly Move[];
  abstract readonly height: number;
  abstract readonly radius: number;
  abstract readonly maxHp: number;
  abstract kind: string;
  abstract readonly model: string;
  protected abstract readonly poses: Readonly<Record<string, Pose>>;
  /** Hamle ve durum başına poz sırası. */ protected abstract readonly beats: Readonly<Record<string, readonly Beat[]>>;
  protected abstract readonly gait: Gait;
  protected abstract readonly grit: Grit;
  protected abstract readonly matter: Matter;
  /** Aşama eşikleri, canın payı. */ protected readonly gates: readonly number[] = [0.5];
  /** Temponun aşamadan ileri ya da geri oluşu: son koruyucu baştan serttir. */ protected readonly fury: number = 0;
  /** Gövdenin eğildiği yükseklik, m. */ protected readonly pivot: number = 0;
  get id(): string { return this.kind; }
  get alive(): boolean { return this.hp > 0; }
  hp = 0;
  /** 0..1: dolunca çöker; çöküşte boşalır. */ poise = 0;
  phase = 0;
  clip = 'idle';
  elapsed = 0;
  time = 0;
  speed = 1;
  /** Oyuncuya işleyen hasarın katı; yeniden doğan koruyucu daha sert vurur. */ might = 1;
  /** Duruşun direnci: kalabalığa karşı kolay devrilmez. */ grip = 1;
  energy = 0;
  yaw = 0;
  quality: Quality = 'high';
  protected ctx!: GameContext;
  protected view!: Awaited<ReturnType<typeof load>>;
  protected rig!: Rig;
  protected brain!: Brain;
  protected burst!: Burst;
  protected zones!: Zones;
  protected move?: Move;
  /** Nişan alınan. */ protected player?: Combatant;
  /** Vuruşların değebildiği: bu ekranın kahramanı. Tek kişide nişan alınandır. */ protected get prey(): Combatant | undefined { return this.bond ? heroIn(this.nearby) : this.player; }
  /** Kalabalık hamlenin ikinci hedefi; tek kişide yoktur. */ protected mate?: Combatant;
  bond: Bond | null = null;
  /** Vuranın yeri; uzaktan gelen vuruş azalır. */ striker: T.Vector3 | null = null;
  /** Bu karede başlayan hamle; bağ okuyunca siler. */ started = false;
  protected readonly velocity = new T.Vector3();
  /** Gidişi, m/s. */ get going(): T.Vector3 { return this.velocity; }
  protected readonly toward = new T.Vector3();
  protected readonly hooks: (() => void)[] = [];
  /** Bu hamle oyuncuya değdi mi: bir hamle bir kez yakar. */ protected touched = false;
  protected circling = 1;
  protected legs?: Legs;
  protected readonly floor = (x: number, z: number): number => this.ground(x, z);
  protected flush = 0;
  protected before = 0;
  private spin = 0;
  private rest = 0;
  private hitAt = -Infinity;
  private flinched = -Infinity;
  private readonly pressure = new Pressure();
  private eruption!: Eruption;
  private ring!: ReturnType<typeof warning>;
  private readonly nearby: Combatant[] = [];
  private readonly trace = new T.Vector3();
  private readonly seen = new T.Vector3();
  private readonly blow: Damage = { amount: 0, weapon: null, element: null, source: 'enemy', point: new T.Vector3(), dir: new T.Vector3(), stagger: 0.46 };

  constructor(origin = new T.Vector3()) {
    this.home.copy(origin);
    this.position.copy(origin);
  }

  /** Gökten gelen, dövüşten önce bu yükseklikte belirir ve süzülür; yerden doğan yerindedir. */
  arrive(_height: number): void {}
  /** Topraktan çıkan gövdenin kendi tozunu ve taşını savurması; `at` çıktığı yer, `k` çıkış hızı 0..1. */
  heave(at: T.Vector3, k: number, dt: number): void {
    if (pulse(this.time, HEAVE.dust, dt)) this.burst.dust(at, HEAVE.wide, 2, 1.4 + 1.6 * k, 3 + 5 * k, 1 + 1.6 * k);
    if (k > HEAVE.stones && pulse(this.time, HEAVE.rubble, dt)) this.burst.rubble.burst(at, 2, HEAVE.wide * 0.8, 0.55, 5, 6);
  }

  // ── Alt sınıfın doldurdukları ─────────────────────────────────────────────────────────────────────────────
  activePoint(_i: number): boolean { return this.opened; }
  /** Zayıf noktanın açık olduğu an. */
  get opened(): boolean { return this.clip === 'stagger'; }
  protected setup(): void {}
  protected restore(): void {}
  /** Her karede, hamle olsun olmasın. */ protected simulate(_dt: number): void {}
  /** Hamle sürerken her karede; `since` vuruş anına göre saniye. Bedeni de bu götürür. */ protected act(_m: Move, _since: number, _dt: number): void {}
  protected impact(_m: Move): void {}
  protected onPhase(_phase: number): void {}
  protected onCollapse(): void {}
  /** Yayın üstüne binen canlılık: nefes, adım, bakış. */ protected animate(_dt: number): void {}
  /** Beden yerleştikten sonra ayağın ya da elin yere basması. */ protected plant(dt: number): void { this.legs?.update(dt, this.group, this.velocity, this.floor); }
  /** Yatay gidişten sonra yükseklik. */ protected place(_dt: number): void {}
  /** Yay sırasının adı; aynı durum ayrı duruşlarla oynanabilsin diye. */ protected stance(): string { return this.clip; }
  protected touch(_z: Zone): void {}
  /** Buzun tutunacağı ayaklar ve dizler; bacaksızda sıfır. */ joints(out: T.Vector4[]): number { return this.legs?.joints(out, this.girth) ?? 0; }
  /** Bacağın kalınlığının yarısı, m. */ protected readonly girth: number = 0.6;

  /** Koşuyor ya da atılıyor. */
  get rushing(): boolean { return this.velocity.lengthSq() > RUSH * RUSH; }
  get calm(): number { return this.clip === 'calm' ? smooth(this.elapsed, 0, CALM_LENGTH) : 0; }
  /** Vuruşa kalan süre, sn; hazırlıkta değilse sonsuz. */
  get impending(): number { const left = this.move ? this.move.lead - this.elapsed : -1; return left > 0 ? left : Infinity; }
  protected get windup(): number { return this.move ? smooth(this.elapsed, 0, this.move.lead) : 0; }
  protected get since(): number { return this.elapsed - (this.move?.lead ?? 0); }
  protected ground(x = this.position.x, z = this.position.z): number { return Math.max(this.ctx.terrain.heightAt(x, z), this.home.y - BRINK.drop); }
  /** Vuruşa göre `t` anı bu karede mi geçildi. */
  protected at(t: number): boolean { const lead = this.move?.lead ?? 0; return this.before < lead + t && this.elapsed >= lead + t; }
  /** Kırılabilen parçaların kalan canı. */ get parts(): Float32Array { return NONE; }
  /** Hamlenin yönü, yerde mi havada mı: başka ekrandaki beden aynısını yapsın diye bit bit. */ get turns(): number { return 0; } set turns(_bits: number) {}
  protected gap(p = this.player): number { return p ? Math.hypot(p.position.x - this.position.x, p.position.z - this.position.z) : 0; }
  /** Kalabalık hamlenin `i`. vuruşu kime: tek sayılar ikinci hedefe gider. */ protected foe(i: number): Combatant | undefined { return i % 2 && this.mate ? this.mate : this.player; }
  protected ahead(out: T.Vector3, distance: number, turn = 0): T.Vector3 { const a = this.yaw + turn; return out.set(this.position.x - Math.sin(a) * distance, this.position.y, this.position.z - Math.cos(a) * distance); }

  async init(ctx: GameContext): Promise<void> {
    this.ctx = ctx;
    this.view = await load(ctx, this.model);
    this.rig = new Rig(this.view, this.poses);
    this.brain = new Brain(ctx.rng.fork(this.model));
    this.burst = new Burst(ctx, ctx.scene, this.matter);
    this.zones = new Zones((x, z) => ctx.terrain.heightAt(x, z), (z, p) => { this.deal(p, z.damage, z.element, z.at, 0.2); this.touch(z); });
    this.ring = warning();
    this.eruption = new Eruption(ctx.scene, this.burst, (x, z) => this.ground(x, z), (at, radius, high) => { this.blastHit(at, radius, ERUPTION.damage, null, high, high); ctx.cameraFx.shake(0.2, 0.25); });
    this.group.add(this.view.root);
    ctx.scene.add(this.group, this.ring);
    this.setup();
    this.setQuality(ctx.quality);
    this.reset();
    // Alan büyüsü silindirin eksenine göre ölçer; oynayan hedeflerin kendi ekseni olsun.
    for (let i = 0; i < this.weakPoints.length; i++) this.hooks.push(ctx.combat.register(this.spot(i)));
  }
  private spot(i: number): Combatant {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const owner = this;
    return {
      id: `${this.model}.${i}`, team: this.team, position: this.weakPoints[i]!, height: 0, radius: 0.75,
      get kind() { return owner.kind; }, get hp() { return owner.hp; }, get maxHp() { return owner.maxHp; },
      get alive() { return owner.alive && owner.activePoint(i); },
      hit(d) { if (this.alive) owner.hit(d); },
    };
  }
  setQuality(q: Quality): void { this.quality = q; this.view.uniforms.detail.value = q === 'low' ? 0 : 1; }
  reset(): void {
    this.hp = this.maxHp;
    this.time = this.elapsed = this.before = this.energy = this.poise = this.phase = this.spin = this.flush = 0;
    this.speed = 1;
    this.rest = TEMPO[0]!.pace;
    this.pressure.reset();
    this.eruption.clear();
    this.hitAt = this.flinched = -Infinity;
    this.position.copy(this.home);
    this.velocity.set(0, 0, 0);
    this.player = this.mate = this.move = undefined;
    this.started = false;
    this.clip = 'idle';
    this.group.rotation.set(0, this.yaw, 0);
    this.brain.reset(this.ctx.rng.fork(this.model));
    this.burst.clear();
    this.zones.clear();
    this.restore();
    this.rig.aim(this.beat().pose);
    this.rig.jump();
    this.draw(0);
  }

  // ── Dövüş ─────────────────────────────────────────────────────────────────────────────────────────────────

  play(name: string): void {
    this.elapsed = this.before = 0;
    this.touched = false;
    this.started = true;
    this.move = this.moves.find((m) => m.name === name);
    this.clip = name;
    if (!this.move) return;
    this.brain.remember(name);
    if (this.player) this.target.copy(this.player.position); else this.ahead(this.target, 12);
    this.ctx.audio.play(`${this.kind}.prepare`, { at: this.position });
  }
  hit(d: Damage): void {
    if (!this.alive || d.amount <= 0 || d.source !== 'player' || this.clip === 'phase') return;
    const open = this.opened, { hide, soft, tough } = this.grit, share = this.pressure.share(this.striker ? Math.hypot(this.striker.x - this.position.x, this.striker.z - this.position.z) : this.player && this.gap());
    this.hitAt = this.time;
    this.flinch(d, open);
    if (!open) this.strain((d.amount * share * this.pressure.strain()) / tough);
    this.hurt(d, d.amount * share * (open ? soft : hide));
    if (this.poise >= 1 && !open) this.collapse();
  }
  /** Duruşu yıpratır. */
  strain(k: number): void { if (this.alive && !this.opened && this.clip !== 'phase') this.poise = Math.min(1, this.poise + k / this.grip); }
  /** Duruş kırılır: çöker, zayıf nokta açılır. */
  collapse(): void {
    if (!this.alive || this.clip === 'phase' || this.clip === 'stagger') return;
    this.poise = 1;
    this.pressure.fell(this.grit.down);
    this.eruption.clear();
    this.play('stagger');
    this.velocity.multiplyScalar(0.2);
    this.zones.hush();
    this.ctx.cameraFx.shake(0.55, 0.5);
    this.ctx.cameraFx.slowmo(0.3, 0.45);
    this.ctx.audio.play(`${this.model.replace('-', '_')}_hurt`, { at: this.position });
    this.onCollapse();
  }
  protected hurt(d: Damage, amount: number): void {
    // Aşama eşiği tek patlamada aşılmaz: koruyucu önce o olayı yaşar.
    const gate = this.phase < this.gates.length ? this.gates[this.phase]! * this.maxHp : 0;
    this.hp = Math.max(gate, this.hp - amount);
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
    if (this.hp === 0) this.subside(); else if (this.hp <= gate) this.advance();
  }
  protected subside(): void {
    this.play('calm');
    this.poise = 0;
    this.zones.hush();
    this.eruption.clear();
    this.ring.visible = false;
    this.ctx.events.emit('combat:death', { target: this });
  }
  /** Dövüşü çoktan bitmiş gibi dinlenir. */
  soothe(): void {
    this.hp = 0;
    this.play('calm');
    this.elapsed = CALM_LENGTH + 1;
    this.rig.aim(this.beat().pose);
    this.rig.jump();
    this.draw(0);
  }
  /** Bir sonraki aşama: kükreme, kamera, alanın değişmesi. */
  protected advance(): void {
    this.phase++;
    this.poise = 0;
    this.play('phase');
    this.zones.hush();
    this.ctx.audio.play(`${this.model.replace('-', '_')}_phase`, { at: this.position });
    this.ctx.cameraFx.slowmo(0.35, 0.5);
    this.ctx.cameraFx.punch(-9, 1.4);
    this.onPhase(this.phase);
  }
  /** Ev sahibinde başlayan hamle bu bedende de başlar. */
  follow(c: Cue): void {
    if (c.clip === 'stagger') { this.poise = 0; this.clip = 'idle'; this.collapse(); }
    else if (c.clip === 'phase') this.rouse(c.phase);
    else if (c.clip === 'calm') { this.hp = 0; this.subside(); }
    else this.play(c.clip);
    this.turns = c.turns;
    if (c.clock > this.time || this.time - c.clock > CLOCK_SLIP) this.time = c.clock;
  }
  protected rouse(phase: number): void { this.phase = phase - 1; this.advance(); }
  /** Ev sahibinden gelen parça canları; biten parça burada da kırılır. */
  mend(parts: readonly number[]): void { for (let i = 0; i < this.parts.length; i++) { const was = this.parts[i]!, now = parts[i] ?? was; this.parts[i] = now; if (was > 0 && now <= 0) this.broke(i); } }
  /** Parçanın kırılışı: ses, kıvılcım. */ protected broke(_i: number): void {}
  /** Vuruşun yalnız görünen yüzü. */ wince(d: Damage): void { if (this.alive && this.clip !== 'phase') this.flinch(d, this.opened); }
  private flinch(d: Damage, open: boolean): void {
    if (this.time - this.flinched < FLINCH.every) return;
    this.flinched = this.time;
    const k = clamp(d.amount / FLINCH.strong, 0.25, 1);
    this.flush = Math.max(this.flush, 0.4 + 0.6 * k);
    this.burst.shed(d.point, Math.round(4 + 9 * k) * (open ? 2 : 1), 2.5 + 3 * k, d.dir);
    this.burst.sparks(d.point, Math.round((open ? 12 : 4) * k), 6);
    this.recoil(d, k * (this.move && this.elapsed > this.move.lead * 0.5 ? 0.35 : 1));
  }
  /** Darbenin geldiği yöne göre irkilir. */
  protected recoil(_d: Damage, _k: number): void {}

  protected deal(p: Combatant, amount: number, element: Element | null, from: T.Vector3, stagger = 0.46): void {
    const { blow } = this;
    blow.amount = this.pressure.temper(amount * MIGHT * this.might, p.maxHp, this.time);
    if (blow.amount <= 0) return;
    blow.element = element; blow.stagger = stagger;
    blow.point.copy(p.position); blow.point.y += CHEST;
    blow.dir.subVectors(p.position, from); blow.dir.y = 0; blow.dir.normalize();
    p.hit(blow);
  }
  /** Yelpaze: `reach` metreye, yüzden `half` radyana kadar; `high` metreden yukarıdaki kurtulur. */
  protected sweepHit(m: Move, reach: number, half: number, high = Infinity, turn = 0): boolean {
    const p = this.prey;
    if (!p || this.touched) return false;
    const { x, y, z } = p.position, off = wrap(Math.atan2(this.position.x - x, this.position.z - z) - this.yaw - turn);
    if (this.gap(p) > reach + p.radius || Math.abs(off) > half || y - this.ground(x, z) > high || y > this.position.y + this.height) return false;
    this.touched = true;
    this.deal(p, m.damage, m.element, this.position);
    return true;
  }
  /** Küre: vuruşun indiği yer. */
  protected blastHit(center: T.Vector3, radius: number, amount: number, element: Element | null, high = Infinity, reach = radius): boolean {
    const p = this.prey;
    if (!p || p.position.y - center.y > high) return false;
    if (Math.hypot(p.position.x - center.x, p.position.z - center.z) > radius + p.radius || Math.abs(p.position.y - center.y) > reach + p.height) return false;
    this.deal(p, amount, element, center);
    return true;
  }

  update(dt: number): void {
    const { ctx } = this;
    ctx.combat.query(this.home, SEARCH, 'player', this.nearby);
    this.watch(dt);
    const step = dt * this.speed;
    this.time += step;
    this.before = this.elapsed;
    this.elapsed += step;
    if (this.alive) { if (this.bond?.lead) this.replay(step); else this.think(step); }
    this.simulate(step);
    this.press(step);
    this.zones.update(step, this.alive ? this.player : undefined, this.alive ? this.prey : undefined);
    this.carry(step);
    this.burst.update(step);
    this.flush = damp(this.flush, 0, FLINCH.fade, dt);
    this.draw(step);
  }
  /** Oyuncuyu ve gidişini izler; ani ışınlanma hız sayılmaz. */
  private watch(dt: number): void {
    const { bond } = this, next = bond && this.nearby.length ? bond.aim() : this.nearby[0], fresh = this.player !== next;
    this.player = next;
    this.mate = bond?.mate();
    if (!next || dt <= 0) return;
    if (!fresh) { this.trace.subVectors(next.position, this.seen).divideScalar(dt); if (this.trace.lengthSq() < 900) this.toward.lerp(this.trace, 1 - Math.exp(-TRACE * dt)); } else this.toward.set(0, 0, 0);
    this.seen.copy(next.position);
  }
  /** Yer yarılır: ileri aşamada durmadan, havada asılı kalana her aşamada. */
  private press(dt: number): void {
    const { player: p, clip, bond } = this;
    if (bond?.lead) { this.eruption.update(dt); return; }
    bond?.crowd.forEach((c, i) => { if (c && c !== p) this.pressure.linger(i, dt, this.gap(c), this.high(c), this.gait.near); else if (c) this.pressure.attend(i); });
    const n = this.alive ? this.pressure.step(dt, p ? this.gap() : null, this.flying, this.gait.near, this.tempo, clip === 'stagger' || clip === 'phase') : 0;
    if (n && p) { const r = { at: p.position, drift: this.toward, n, tall: this.flying, turn: this.brain.between(0, 6) }; this.quake(r); bond?.rift(r); }
    this.eruption.update(dt);
  }
  /** Yer, hedefin çevresinde yarılır. */ quake(r: Rift): void { this.eruption.open(r.at, r.drift, r.n, r.tall, r.turn); }
  private get tempo(): Tempo { return TEMPO[clamp(this.phase + this.fury, 0, TEMPO.length - 1)]!; }
  private think(dt: number): void {
    const { move: m, clip } = this;
    if (clip === 'stagger') {
      this.poise = Math.max(0, 1 - this.elapsed / this.grit.down);
      if (this.elapsed >= this.grit.down) { this.poise = 0; this.relax(0.5); }
    } else if (clip === 'phase') { if (this.elapsed >= PHASE_LENGTH) this.relax(0.2); }
    else if (m) this.perform(m, dt);
    else {
      if (this.time - this.hitAt > MEND.wait) this.poise = Math.max(0, this.poise - MEND.rate * dt);
      if (this.player && this.elapsed >= this.rest) { const next = this.brain.choose(this.moves, this.sight()); if (next) this.play(next.name); }
    }
  }
  /** Sürülen beden: hedef ve an ev sahibinden gelir, hamlenin kendisi burada oynar. */
  private replay(dt: number): void {
    const { move: m } = this;
    this.target.copy(this.bond!.lead!.target);
    if (!m) return;
    this.act(m, this.since, dt);
    if (this.at(0)) this.deliver(m);
  }
  private deliver(m: Move): void { this.impact(m); this.ctx.audio.play(`${this.kind}.${m.name}`, { at: this.target }); }
  private perform(m: Move, dt: number): void {
    const p = this.player, k = this.elapsed / m.lead;
    if (p && k < (m.lock ?? 0.72)) this.target.copy(p.position).addScaledVector(this.toward, m.foresee ?? 0);
    this.act(m, this.since, dt);
    if (this.move !== m) return;
    if (this.at(0)) this.deliver(m);
    const link = m.chain && this.at(m.recovery * CHAIN) && p && this.brain.chance(this.tempo.chain);
    if (link) this.play(m.chain!); else if (this.elapsed >= m.lead + m.recovery) this.relax(1);
  }
  private relax(k: number): void {
    this.play('idle');
    this.rest = this.tempo.pace * this.brain.between(...PACE_SPREAD) * k * (this.bond?.haste ?? 1);
    this.bond?.turn();
    this.circling = this.brain.side();
  }
  private sight(): Sight {
    const p = this.player!.position;
    return { gap: this.gap(), up: p.y - this.ground(p.x, p.z), off: Math.abs(wrap(this.bearing() - this.yaw)), phase: this.phase, ...this.pressure.mood };
  }
  protected get flying(): boolean { return this.high(this.player); }
  private high(c: Combatant | undefined): boolean { const p = c?.position; return !!p && p.y - this.ground(p.x, p.z) > ALOFT; }
  protected bearing(at = this.player?.position ?? this.target): number { return Math.atan2(this.position.x - at.x, this.position.z - at.z); }

  /** Oyuncuya döner; `rate` 1 olağan hız. */
  protected turnTo(yaw: number, dt: number, rate = 1): void {
    const off = wrap(yaw - this.yaw), most = this.gait.turn * rate;
    this.spin = damp(this.spin, clamp(off * STEER, -most, most), 7, dt);
    this.yaw = wrap(this.yaw + this.spin * dt);
  }
  /** Bedenin düz hızını istenene yaklaştırır. */
  protected push(vx: number, vz: number, dt: number, rate = 3): void { this.velocity.x = damp(this.velocity.x, vx, rate, dt); this.velocity.z = damp(this.velocity.z, vz, rate, dt); }
  /** Hamle yokken: mesafeyi korur, dolanır; hamlede yavaşlar. */
  private carry(dt: number): void {
    if (this.bond?.lead) { this.trail(this.bond.lead, dt); return; }
    const { player: p, gait, move } = this, idle = this.alive && this.clip === 'idle';
    if (idle && p) {
      const yaw = this.bearing(), d = this.gap(), into = d > gait.far ? 1 : d < gait.near ? -0.8 : 0, side = this.circling * gait.side * (into ? 0.5 : 1);
      this.push((-Math.sin(yaw) * into + Math.cos(yaw) * side) * gait.speed, (-Math.cos(yaw) * into - Math.sin(yaw) * side) * gait.speed, dt);
      const { x, z } = this.position, out = Math.hypot(x - this.home.x, z - this.home.z), back = smooth(out / gait.leash, EDGE, 1) * gait.speed * dt;
      if (back) { this.position.x -= ((x - this.home.x) / out) * back; this.position.z -= ((z - this.home.z) / out) * back; }
      this.turnTo(yaw, dt);
    } else if (!move) this.push(0, 0, dt, 5);
    else if (p && this.alive && !move.behind && this.elapsed < move.lead * (move.lock ?? 0.72)) this.turnTo(this.bearing(this.target), dt, 1.5);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    const dx = this.position.x - this.home.x, dz = this.position.z - this.home.z, out = Math.hypot(dx, dz) / gait.leash;
    if (out > 1) { this.position.x = this.home.x + dx / out; this.position.z = this.home.z + dz / out; }
    if (dx || dz) this.shy(dt, dx, dz);
    this.place(dt);
  }
  /** Sürülen beden ev sahibindekinin izinden gider; hamle kendi götürürken yalnız fark kapanır. */
  private trail(lead: Lead, dt: number): void {
    const { position: at, velocity: v } = this;
    if (!this.move) v.set(lead.velocity.x, 0, lead.velocity.z);
    at.x += v.x * dt; at.z += v.z * dt;
    this.place(dt);
    const k = at.distanceTo(lead.position) > PULL.leap ? 1 : 1 - Math.exp(-PULL.rate * dt);
    at.lerp(lead.position, k);
    this.yaw = wrap(this.yaw + wrap(lead.yaw - this.yaw) * (1 - Math.exp(-PULL.turn * dt)));
  }
  /** Uçurumun üstüne taşan gövde yuvasına doğru çekilir. */
  private shy(dt: number, dx: number, dz: number): void {
    const { position: at, home } = this;
    if (this.ctx.terrain.heightAt(at.x, at.z) >= home.y - BRINK.drop) return;
    const k = Math.min(1, (BRINK.back * dt) / Math.hypot(dx, dz));
    at.x -= dx * k; at.z -= dz * k;
  }

  // ── Görünüm ───────────────────────────────────────────────────────────────────────────────────────────────

  private beat(): Beat { return beatAt(this.beats[this.stance()] ?? this.beats.idle!, this.since); }
  protected draw(dt: number): void {
    const { rig, view, move: m, ring } = this, { root } = view;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
    const beat = this.beat();
    rig.aim(beat.pose);
    rig.snap = beat.snap;
    this.animate(dt);
    rig.step(dt);
    root.rotation.set(rig.root[0]!, 0, rig.root[1]!);
    root.position.set(0, -this.pivot, 0).applyEuler(root.rotation);
    root.position.y += this.pivot + rig.root[2]!;
    rig.write();
    this.group.updateMatrixWorld();
    this.plant(dt);
    view.settle();
    this.core.copy(this.position).setY(this.position.y + this.height * 0.4);
    this.pose(dt);
    const u = view.uniforms;
    u.clock.value = this.time;
    u.wind.value = this.ctx.atmosphere.wind.strength;
    u.flush.value = this.flush;
    u.worn.value = 1 - this.hp / this.maxHp;
    u.power.value = this.energy * (1 - this.calm);
    ring.visible = !!m && (m.ring ?? 'target') !== 'none' && this.elapsed < m.lead + 0.1;
    if (!m || !ring.visible) return;
    const at = m.ring === 'self' ? this.position : this.target;
    ring.position.set(at.x, this.ground(at.x, at.z) + 0.09, at.z);
    ring.rotation.y = this.windup * 0.68;
    ring.scale.setScalar(m.radius * (1.25 - 0.25 * this.windup));
    ring.material.opacity = 0.25 + 0.65 * this.windup;
  }
  /** Poz oturduktan sonra: zayıf noktalar ve kemiğe bağlı süsler. */
  protected pose(_dt: number): void {}
  protected point(i: number, bone: string, x: number, y: number, z: number): void { this.onBone(this.weakPoints[i]!, bone, x, y, z); }
  /** Dinlenme uzayındaki noktayı kemiğiyle birlikte dünyaya taşır. */
  protected onBone(out: T.Vector3, bone: string, x: number, y: number, z: number): T.Vector3 { return out.set(x, y, z).applyMatrix4(this.view.joints[this.view.index(bone)]!).applyMatrix4(this.group.matrixWorld); }

  dispose(): void {
    for (const off of this.hooks) off();
    this.hooks.length = 0;
    this.group.removeFromParent();
    this.view.dispose();
    this.burst.dispose();
    this.eruption.dispose();
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.map?.dispose();
    this.ring.material.dispose();
  }
}
