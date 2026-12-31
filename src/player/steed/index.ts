/** Çağrılan at: çizilerek gelir, binilir, uzaklaşınca çözülür. Bedeni `Gallop`, geliş `Arrival`, biniş `Vault`, vuruş `Trample`, görünüşü `Steed` yürütür. */
import { Group, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three';
import type { Damage, GameContext, Quality } from '../../contracts';
import type { Steed, SteedClip } from '../../creatures/at';
import type { SteedFx } from '../../fx/steed';
import type { SaddleView } from '../figure';
import type { PlayerHost } from '../index';
import { clamp, ease, lerp, smooth, wrap } from '../maths';
import type { HeroMotion, Intent, Saddle } from '../motion';
import type { Wake } from '../wake';
import { Arrival, type Refusal } from './arrival';
import { warmCast } from './cast';
import { Trample } from './charge';
import { Gallop, type Reins, type Track } from './gallop';
import { Mounting } from './mounting';
import { makeTrack } from './track';
import type { Surface } from './footing';
import { Sway } from './sway';
import { Tread } from './tread';
import { BOLT, CALL, REST, STAGGER, SWAY, TRAMPLE, VIEW, WHISTLE, type SteedStage } from './tuning';
import { Voice } from './voice';

export type { Refusal };
export type SteedState = 'away' | 'coming' | 'waiting' | 'mounting' | 'riding' | 'leaving';
export interface MountHost { host: PlayerHost; motion: HeroMotion; wake: Wake; frozen(x: number, z: number): boolean; footfall(at: Vector3, wet: boolean): Surface; /** Kameranın baktığı yön. */ eye(): number }

/** Binicinin öne yatışı bu hızlar arasında artar, m/s, süzülürken doğrulur; nişanda göğüs en çok bu kadar döner, rad. */
const RUSH = { from: 10, to: 24, glide: 0.25 }, TWIST = 1.3, TWIST_RATE = 8;
/** Şahlanan atla binici bu eğimlerden sonra geriye yatar, rad; dörtnalın sallanışı bele kalır. */
const REAR = { from: 0.15, to: 0.5, share: 0.8 };
const IDLE = { from: 5, to: 11, seconds: 2.4 }, SETTLE = 0.28, BRAKE_FROM = 6.5, WET_PACE = 3.4, FALL_KICK = { out: 5, up: 6 };

export class Mount implements Saddle {
  state: SteedState = 'away';
  /** Çağrılamayınca nedeni söylenir. */ refuse: ((why: Refusal) => void) | null = null;
  /** Koruyucu meydanı atı almaz. */ barred: () => boolean = () => false;
  /** Bu oturumda binilen yol, m; gelişme buradan okur. */ ridden = 0;
  readonly gallop: Gallop;
  readonly view: SaddleView = { share: 0, seat: new Vector3(), stirrups: [new Vector3(), new Vector3()], reins: [new Vector3(), new Vector3()], yaw: 0, pitch: 0, roll: 0, rush: 0, bounce: 0, twist: 0, vault: null };
  readonly sway = new Sway();
  private readonly voice: Voice;
  /** Islık çalındı; at bu süre sonra yanıtlar, sn. */ private calling = 0;
  private readonly track: Track;
  private readonly tread: Tread;
  private readonly trample: Trample;
  private readonly arrival: Arrival;
  private readonly boarding: Mounting;
  private readonly rng: () => number;
  private readonly reins: Reins = { moveX: 0, moveY: 0, yaw: 0, hurry: false, jump: false, jumpHeld: false };
  private steed: Steed | null = null;
  private fx: SteedFx | null = null;
  /** Hazırlık sürüyor; ikinci kez başlamaz. */ private loading: Promise<void> | null = null;
  /** Hazırlık bitmeden çağrıldı. */ private wanted = false;
  private over = false;
  private grown: SteedStage = 1;
  /** Görünen basamak; yenisi at gelince belirir. */ private shown: SteedStage = 1;
  /** Oyuncunun seçtiği görünüş; null en yenisidir. Güç hep `grown`dandır. */ private chosen: SteedStage | null = null;
  private drawn = 0;
  private fading = 0;
  private braking = 0;
  private landed = 0;
  /** Son ağır darbeden beri geçen süre; dolunca at bir darbeyi daha üstlenir, sn. */ private guard: number = STAGGER.guard;
  /** At gelirken erken basıldı: yanına varınca biner, sn. */ private eager = 0;
  private tapAge = Infinity;
  private rest: number = IDLE.from;
  private seatRest = 0;
  private readonly stride = { turn: 0, speed: undefined as number | undefined };
  private quality: Quality;
  /** Dururken eyerin dönüşünün tersi; şahlanışın eğimi buna göre ölçülür. */ private readonly level = new Quaternion();

  constructor(private readonly ctx: GameContext, private readonly on: MountHost) {
    const { host, motion, wake, footfall, eye, frozen } = on, rng = ctx.rng.fork('at');
    this.rng = () => rng.next();
    this.track = makeTrack(ctx, host, frozen);
    const gallop = this.gallop = new Gallop(this.track, {
      leap: () => { this.tread.leap(); this.sway.jolt(SWAY.leap); }, land: (speed) => { this.landed = SETTLE; this.tread.land(speed, this.riding); this.sway.jolt(-speed * SWAY.land); },
      glide: (open) => { if (open) { this.say('fly_flap', 0.9, 1.1); this.fx?.burst(this.gallop.pos, 14, this.shown); } },
    });
    this.voice = new Voice(ctx, this.rng);
    this.tread = new Tread({ ctx, wake, footfall, gallop, track: this.track, rng: this.rng, felt: (b, quick) => this.sway.strike(b, quick) });
    this.trample = new Trample(ctx, host.solids, (at) => this.onTrample(at));
    this.arrival = new Arrival({ ctx, host, motion, gallop, track: this.track, eye });
    this.boarding = new Mounting(motion, gallop, this.track);
    this.quality = ctx.quality;
  }
  get riding(): boolean { return this.state === 'mounting' || this.state === 'riding'; }
  /** Beden atın üstünde ya da ona tutunuyor; yürümez. */ get carrying(): boolean { return this.on.motion.saddle === this; }
  /** At çizili ve çağrılmış. */ get here(): boolean { return this.state !== 'away'; }
  /** Yanındaki at binilmeyi bekliyor. */ get near(): boolean { return (this.state === 'waiting' || this.state === 'coming') && this.drawn >= CALL.drawn && this.gap() < CALL.reach; }
  get speed(): number { return this.gallop.speed; }
  get stage(): SteedStage { return this.grown; }
  /** 0 yaya, 1 eyerde; kamera ve nişan bununla yükselir. */ get share(): number { return smooth(0, 1, this.boarding.share); }
  /** Ata koşarken bacakların hızı, m/s. */ get pacing(): number { return this.boarding.pacing; }

  /** Basamak atlar; at buradaysa gözünün önünde, değilse bir sonraki gelişinde başkalaşır. */
  grow(stage: SteedStage, quiet = false): void {
    if (stage > this.grown) this.chosen = null;
    this.grown = this.gallop.stage = stage;
    if (quiet) this.settleLook(); else if (this.here && this.drawn >= CALL.drawn) this.transform();
  }
  /** Görünüşü seçer; null en yeni basamaktır. */
  dress(look: SteedStage | null, quiet = false): void {
    this.chosen = look;
    if (quiet || !this.here) this.settleLook(); else if (this.shown !== this.look) this.transform();
  }
  get look(): SteedStage { return this.chosen === null ? this.grown : Math.min(this.chosen, this.grown) as SteedStage; }
  /** Çantanın ödünç aldığı beden; indirilmediyse null. */ get body(): Steed | null { return this.steed; }
  /** Beden çantadan döndü: oyundaki yerine ve hâline geçer. */
  home(): void { this.settleLook(); if (this.steed) { this.steed.object.visible = this.here || this.fading > 0; this.place(this.steed); } }
  private settleLook(): void { this.shown = this.tread.shown = this.look; this.steed?.setStage(this.shown, true); }

  /** H: uzaktaysa çağırır, yanındaysa bindirir, üstündeyse indirir; düşerken altına getirir. */
  press(): void {
    const { motion } = this.on;
    if (this.state === 'riding') { this.dismount(); return; }
    if (this.near && motion.grounded) { this.climb(this.boarding.kindFor()); return; }
    if (this.state === 'mounting' || this.state === 'leaving' || this.wanted || this.calling > 0 || this.fading > 0) return;
    if (this.state === 'coming' && motion.grounded && this.gap() < CALL.close) { this.eager = CALL.eager; return; }
    const why = this.arrival.refusal(this.barred());
    this.voice.whistle(motion.pos, !why);
    if (why) { this.refuse?.(why); return; }
    if (!this.loading) void this.prepare();
    this.calling = motion.grounded ? WHISTLE.answer : WHISTLE.answerAir;
  }
  /** Islık duyuldu: at ya döner ya belirir; bu arada meydana girildiyse gelmez. */
  private answer(): void {
    if (this.here) { this.state = 'coming'; this.arrival.hail(); return; }
    if (!this.steed) { this.wanted = true; void this.prepare(); return; }
    // Kahraman bu arada zıpladıysa ıslıkta seçilen yer geçerlidir.
    const why = this.arrival.refusal(this.barred());
    if (why === 'arena') this.refuse?.(why); else this.arrive();
  }

  /** Modeli indirir ve `warm` ile sahneye girmeden derletir; çağrılmadan önce arkada yapılırsa ilk gelişte takılma olmaz. */
  prepare(warm?: (root: Object3D) => Promise<void>): Promise<void> { return this.loading ??= this.fetch(warm).catch(() => { this.loading = null; this.wanted = false; }); }

  /** Ağır iş için indirir; havadaysa at önce yere basar. */
  alight(): void { if (this.state === 'riding') this.dismount(); }

  /** At gider: `quiet` ışıksız, yoksa çizgilere dağılarak. Binici yere bırakılır. */
  lose(quiet = false): void {
    this.boarding.letGo(this); this.calling = 0;
    if (quiet) this.boarding.reset();
    if (this.state === 'away') { if (quiet) this.vanish(); return; }
    this.state = 'away'; this.trample.reset();
    if (quiet) { this.vanish(); return; }
    this.fading = CALL.dissolve;
    this.steed?.play('dagilma', 0.2);
    this.fx?.scatter(this.shown, CALL.dissolve, this.gallop.vel);
    this.say('fly_stop', 0.9, 1.2); this.say('seal_chalk', 0.5, 0.8);
  }

  /** Vuruşun biniciye kalan payı: ağırın ilkini at üstlenir. */
  brunt(d: Damage): number { return this.riding && heavy(d) && this.guard >= STAGGER.guard ? STAGGER.lighter : 1; }
  /** Vuruş biniciye geldi: hafifi ve ilk ağırı sendeletir, ardından gelen ağır büyüyü bozar. */
  hit(d: Damage): void {
    if (!this.riding) return;
    const strong = heavy(d);
    if (!strong || this.guard >= STAGGER.guard) {
      this.gallop.stagger(); this.say('poise_break', strong ? 0.9 : 0.5, strong ? 0.9 : 1.2);
      if (strong) { this.guard = 0; this.fx?.burst(this.gallop.pos, 26, this.shown); }
      return;
    }
    this.lose();
    this.on.motion.push(d.dir.x * FALL_KICK.out, FALL_KICK.up, d.dir.z * FALL_KICK.out);
  }

  /** Sabit adım: eyerdeyken `HeroMotion` çağırır. */
  carry(dt: number, it: Intent): void {
    const { motion } = this.on, { gallop: g, reins: r } = this;
    if (this.state !== 'riding') { this.board(dt, it); return; }
    g.pos.x = motion.pos.x; g.pos.z = motion.pos.z;
    if (it.jump && g.airborne && !g.gliding && motion.canFly && motion.lungs.ready) { this.takeOff(); return; }
    this.spur(dt, it);
    r.moveX = it.moveX; r.moveY = it.moveY; r.yaw = it.yaw; r.hurry = it.dashHeld; r.jump = it.jump; r.jumpHeld = it.jumpHeld;
    this.braking = it.moveY < -0.5 && g.speed > BRAKE_FROM ? 0.3 : this.braking;
    motion.lungs.rest(dt * (REST.breath - 1));
    const { x, z } = g.pos;
    g.step(dt, r);
    this.ridden += Math.hypot(g.pos.x - x, g.pos.z - z);
    motion.pos.copy(g.pos); motion.vel.copy(g.vel); motion.yaw = g.yaw;
    motion.prev.pos.copy(g.prev.pos); motion.prev.yaw = g.prev.yaw;
  }

  /** Sabit adım: binilmeyen at yaklaşır ya da bekler; büyüsü uzakta bozulur. */
  fixed(dt: number): void {
    this.braking = Math.max(0, this.braking - dt); this.landed = Math.max(0, this.landed - dt); this.guard += dt;
    if (!this.carrying) this.boarding.loosen(dt);
    this.voice.fixed(dt);
    if (this.calling > 0 && (this.calling -= dt) <= 0) this.answer();
    if ((this.eager = Math.max(0, this.eager - dt)) > 0 && this.near && this.on.motion.grounded) { this.eager = 0; this.climb(this.boarding.kindFor()); return; }
    this.trample.fixed(dt, this.gallop, this.state === 'riding');
    if (this.state === 'away' || this.carrying) { if (this.here && this.barred()) this.lose(); return; }
    if (this.state !== 'coming') this.idle(); else if (this.arrival.approach(dt, this.reins)) { this.state = 'waiting'; this.rest = IDLE.from; }
    this.arrival.shy(this.reins);
    this.gallop.step(dt, this.reins);
    if (this.arrival.below && this.drawn > 0) { this.climb('drop'); return; }
    if (this.gap() > (this.state === 'coming' ? CALL.stray : CALL.farewell) || this.barred() || this.gallop.pos.y < this.on.host.nature.cloudAt(this.gallop.pos.x, this.gallop.pos.z) - 1) this.lose();
  }

  /** Kare başına çizim; `aim` nişan alınan yön. Kahramanın bedeninden önce çağrılır. */
  update(dt: number, aim: number | null, breeze: Vector3): void {
    const { steed, fx, gallop: g } = this;
    if (!steed || !fx) return;
    this.fading = Math.max(0, this.fading - dt);
    const shown = this.here || this.fading > 0;
    if (steed.object.visible && !shown) this.hide();
    if (shown) {
      this.drawn += dt;
      if (this.drawn >= CALL.drawn && this.here && this.shown !== this.look) this.transform();
      this.pose(dt, steed);
      steed.coat.knobs.whole.value = this.here ? smooth(0.34, 1, this.drawn / CALL.drawn) : smooth(0, 0.92, this.fading / CALL.dissolve);
    }
    this.sit(dt, steed, aim);
    if (this.here) this.voice.live(dt, g.pos, g.yaw, g.speed);
    this.sway.update(dt, this.share, this.view.bounce, g.speed);
    fx.update(dt, this.here, this.shown, g.speed, g.vel, breeze, this.ctx.camera.position, g.gliding ? 1 : 0);
  }

  /** Kameranın izlediği yer: yaya bedenden eyere yumuşakça geçer. */
  focus(foot: Vector3, out: Vector3): Vector3 {
    out.copy(foot);
    const { share } = this;
    if (share === 0) return out;
    this.gallop.viewPosition(this.on.host.clock.alpha, seen);
    return out.lerp(seen.setY(seen.y + VIEW.lift), share);
  }

  setQuality(q: Quality): void { this.quality = q; this.steed?.setQuality(q); }
  dispose(): void { this.over = true; this.boarding.letGo(this); this.steed?.dispose(); this.fx?.dispose(); this.steed = this.fx = this.tread.fx = null; }

  // ── Geliş, biniş, iniş ──────────────────────────────────────────────────────────────────────────────────

  private async fetch(warm?: (root: Object3D) => Promise<void>): Promise<void> {
    const [{ createSteed }, { SteedFx }] = await Promise.all([import('../../creatures/at'), import('../../fx/steed')]);
    if (this.over) return;
    const steed = await createSteed(this.ctx);
    let fx: SteedFx | undefined;
    try {
      if (this.over) { steed.dispose(); return; }
      steed.setQuality(this.quality); steed.object.rotation.order = 'YXZ'; steed.object.visible = false;
      steed.setStage(this.shown, true); steed.update(0); saddleTurn(steed, this.level).invert();
      // Ağın örneklenmesi pahalı; modelin kurulduğu turda gölge hazırlığına öncelik ver.
      if (warm) await warmCast(this.ctx, steed.object);
      if (this.over) { steed.dispose(); return; }
      fx = new SteedFx(this.ctx, steed.object, steed.object.getObjectByName('beden') as SkinnedMesh);
      if (warm) await warm(new Group().add(steed.object, fx.object));
    } catch (e) { steed.dispose(); fx?.dispose(); throw e; }
    if (this.over) { steed.dispose(); fx.dispose(); return; }
    this.steed = steed; this.fx = this.tread.fx = fx;
    // Hazırlık sürerken büyümüş olabilir.
    steed.setStage(this.shown, true); steed.setQuality(this.quality);
    this.ctx.scene.add(steed.object, fx.object);
    if (this.wanted && this.arrival.refusal(this.barred()) === null) this.arrive();
    this.wanted = false;
  }
  private arrive(): void {
    const steed = this.steed!;
    this.arrival.enter();
    this.state = 'coming'; this.drawn = this.fading = 0;
    steed.object.visible = true; steed.play('dortnal', 0);
    this.place(steed);
    this.fx!.gather(this.shown, CALL.drawn);
    this.say('fly_start', 0.3, 1.25); this.voice.answer(this.gallop.pos);
  }
  private idle(): void { const r = this.reins; r.moveX = r.moveY = 0; r.hurry = r.jump = r.jumpHeld = false; r.yaw = this.gallop.yaw; }
  private climb(kind: 'mount' | 'hop' | 'drop'): void {
    this.state = 'mounting'; this.arrival.swooping = false; this.on.motion.saddle = this;
    this.boarding.climb(kind);
    this.say('jump', 0.7, 0.9);
  }
  private dismount(): void {
    if (this.gallop.airborne) return;
    this.state = 'leaving';
    this.boarding.descend();
  }
  /** Biniş ve iniş sürerken: beden atın yanındaki yoldan gider; oyuncu yarıda kesebilir. */
  private board(dt: number, it: Intent): void {
    const { gallop: g, reins: r, boarding: b } = this;
    this.idle();
    if (b.kind === 'hop' || b.kind === 'drop') { r.moveY = Math.max(it.moveY, 0.4); r.moveX = it.moveX; r.yaw = b.kind === 'drop' ? it.yaw : g.yaw; r.hurry = b.kind === 'drop' && it.dashHeld; }
    if (b.kind === 'leap') this.arrival.shy(r);
    g.step(dt, r);
    const { kind } = b, end = b.step(dt, it);
    if (end === 'going') return;
    if (end === 'seated') { this.state = 'riding'; if (kind === 'drop') this.tread.land(9, true); else this.say('land', 0.35, 0.8); return; }
    this.state = 'waiting'; this.rest = IDLE.from;
    b.letGo(this);
    if (kind === 'leap') { this.state = 'coming'; this.arrival.rejoin(); }
    if (kind === 'down') this.say('land', 0.45, 1.1);
  }
  /** Eyerden havaya: asa altına gelir, at kendi yoluna koşar. */
  private takeOff(): void {
    const { motion } = this.on;
    this.state = 'waiting';
    this.boarding.letGo(this, VIEW.lift); motion.vel.copy(this.gallop.vel);
    motion.mode = 'air'; motion.mount();
  }
  /** Shift'e iki dokunuş: ışık atılması. */
  private spur(dt: number, it: Intent): void {
    this.tapAge += dt;
    if (!it.dash) return;
    const twice = this.tapAge < BOLT.tap;
    this.tapAge = twice ? Infinity : 0;
    if (!twice || !this.gallop.dart()) return;
    this.fx?.burst(this.gallop.pos, BOLT.sparks, this.shown);
    this.say('fly_boost', 1, 0.95); this.say('dash', 0.8, 0.8);
    this.ctx.cameraFx.punch(BOLT.punch, BOLT.kick);
  }
  private onTrample(at: Vector3): void {
    this.ctx.audio.play('hit_heavy', { at, gain: 0.8, rate: lerp(0.8, 0.95, this.rng()) });
    this.on.wake.burst('dust', 10, at, 2.4, 1.6, drift.copy(this.gallop.vel).multiplyScalar(0.2), 1.1);
    this.ctx.cameraFx.shake(TRAMPLE.shake, 0.18);
  }
  private gap(): number { const { pos } = this.on.motion, at = this.gallop.pos; return this.arrival.swooping ? Math.hypot(pos.x - at.x, pos.z - at.z) : pos.distanceTo(at); }
  private hide(): void { if (this.steed) this.steed.object.visible = false; }
  private vanish(): void { this.fading = 0; this.hide(); this.fx?.clear(); }
  private transform(): void {
    this.shown = this.tread.shown = this.look;
    this.steed?.setStage(this.shown); this.fx?.rise(this.shown);
    if (this.gallop.speed < 1) this.rest = IDLE.to;
    this.say('ui_quest', 0.9); this.say('charge_ready', 0.7, 0.9);
    this.ctx.cameraFx.punch(5, 0.9);
  }

  // ── Çizim ───────────────────────────────────────────────────────────────────────────────────────────────

  private place(steed: Steed): void {
    const { alpha } = this.on.host.clock, g = this.gallop;
    g.viewPosition(alpha, steed.object.position);
    steed.object.position.y += this.boarding.dip;
    steed.object.rotation.set(g.viewPitch(alpha), g.viewYaw(alpha), 0);
  }
  private pose(dt: number, steed: Steed): void {
    const g = this.gallop;
    this.place(steed);
    const clip = this.clip(dt, g);
    if (clip) steed.play(clip, clip === 'havada' ? 0.35 : 0.16);
    this.stride.turn = g.turn; this.stride.speed = clip || !this.here ? undefined : g.wet > 0.6 ? WET_PACE : g.strideSpeed;
    steed.update(dt, this.stride);
    if (this.here) this.tread.update(steed);
  }
  /** Adım dışındaki hareketler; null ise adımı hız seçer. */
  private clip(dt: number, g: Gallop): SteedClip | null {
    if (!this.here) return 'dagilma';
    if (g.airborne) return g.vel.y > 1.5 && !g.gliding ? 'kalkis' : 'havada';
    if (this.landed > 0) return 'inis';
    if (this.braking > 0 && g.speed > 2) return 'fren';
    if (g.speed > 0.2 || this.state === 'mounting' || this.state === 'leaving') return null;
    if ((this.rest -= dt) > IDLE.to - IDLE.seconds) return 'sahlanma';
    if (this.rest > 0) return null;
    if (this.rest < -IDLE.seconds) this.rest = lerp(IDLE.from, IDLE.to - IDLE.seconds, this.rng());
    return 'esinme';
  }

  private sit(dt: number, steed: Steed, aim: number | null): void {
    const v = this.view, g = this.gallop, { boarding } = this;
    if (!this.carrying) { this.seatRest = 0; boarding.trail(v, this.on.host.clock.alpha); return; }
    steed.seat.getWorldPosition(v.seat);
    for (let i = 0; i < steed.stirrups.length; i++) steed.stirrups[i]!.getWorldPosition(v.stirrups[i]!);
    for (let i = 0; i < steed.reins.length; i++) steed.reins[i]!.getWorldPosition(v.reins[i]!);
    const high = v.seat.y - steed.object.position.y;
    this.seatRest = this.seatRest === 0 ? high : lerp(this.seatRest, high, ease(2.5, dt));
    v.bounce = high - this.seatRest;
    saddleTurn(steed, turned).premultiply(this.level);
    const rear = 2 * Math.atan2(turned.x, turned.w);
    v.yaw = steed.object.rotation.y; v.pitch = steed.object.rotation.x + rear * REAR.share * smooth(REAR.from, REAR.to, rear); v.roll = steed.seat.parent ? leanOf(steed) : 0;
    v.rush = lerp(v.rush, smooth(RUSH.from, RUSH.to, g.speed) * (g.gliding ? RUSH.glide : 1), ease(3, dt));
    v.twist = lerp(v.twist, aim === null ? 0 : clamp(wrap(aim - v.yaw), -TWIST, TWIST), ease(TWIST_RATE, dt));
    boarding.pose(dt, v, steed.object);
  }
  private say(id: string, gain = 1, rate = 1): void { this.ctx.audio.play(id, { at: this.gallop.pos.lengthSq() > 0 && this.here ? this.gallop.pos : this.on.motion.pos, gain, rate }); }
}
const heavy = (d: Damage): boolean => d.amount >= STAGGER.heavy || d.stagger >= STAGGER.stagger;
/** Eyerin at uzayındaki dönüşü. */
const saddleTurn = (steed: Steed, out: Quaternion): Quaternion => steed.seat.getWorldQuaternion(out).premultiply(steed.object.getWorldQuaternion(whole).invert());
const turned = new Quaternion(), whole = new Quaternion();
/** Gövdenin dönüşte içe yatışı; eyerle birlikte biniciyi de yatırır. */
const leanOf = (steed: Steed): number => steed.object.children[0]?.rotation.z ?? 0;
const seen = new Vector3(), drift = new Vector3();
