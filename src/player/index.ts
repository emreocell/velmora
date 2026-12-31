import { Vector3, type PerspectiveCamera } from 'three';
import type { Combatant, Damage, Element, GameContext, Quality, System, Weapon } from '../contracts';
import { AirSense, sweep } from './airsense';
import { AnimMachine, type AnimFacts } from './anim';
import { CameraRig, ghostShare, type CameraSubject, type CameraWorld, type Outlook } from './camera';
import { ChatShot } from './chat';
import { PlaceholderHero, type BodyView, type HeroBody } from './figure';
import { clamp, ease, lerp, smooth } from './maths';
import { HeroMotion, type Intent } from './motion';
import type { Nature } from '../core/nature';
import type { Outfit } from './outfits';
import { Mount } from './steed';
import { listenForCall } from './steed/key';
import { CALL, VIEW } from './steed/tuning';
import { lips } from './steed/voice';
import { surroundings, type Surroundings } from './surroundings';
import type { Scan } from './sightline';
import { BODY, CARRY, FLY, GHOST, HURT, LAND, RUSH } from './tuning';
import { Furrow } from './furrow';
import { Wake } from './wake';

type Button = 'jump' | 'dash' | 'descend';
/** Çekirdeğin sağladığı, sözleşmede olmayan parçalar. Oyuncu bunları içe aktarmaz, yapısını söyler. */
export interface PlayerHost {
  input: { readonly move: { x: number; y: number }; readonly look: { x: number; y: number }; readonly zoom?: number; down(a: Button): boolean; pressed(a: Button): boolean };
  solids: { /** Üstünde yüzen ada var. */ readonly roofs?: boolean; topAt(x: number, z: number, y: number): number; pushOut(p: Vector3, v: Vector3, r: number, h: number): boolean; raycast(o: Vector3, d: Vector3, max: number, r: number): number };
  clock: { readonly alpha: number };
  fx: { readonly fov: number; /** Oyuncunun sarsıntı ayarı, 0..1. */ readonly intensity?: number; apply(camera: PerspectiveCamera): void };
  focus: Vector3;
  readonly nature: Nature;
  readonly walls?: ((centre: Vector3, reach: number) => Outlook) | null;
  readonly scan?: ((centre: Vector3, reach: number) => Scan) | null;
}

const ELEMENTS: readonly Element[] = ['fire', 'frost', 'wind', 'storm'];
/** Adım boyu: yürürken ve koşarken, m. */
const STEP_WALK = 0.57, STEP_RUN = 2.04, STEP_FROM = 0.6;
/** Vurulan düşmana bu kadar süre bakılır, sn; bu uzaklıktan sonra bırakılır, m. */
const WATCH = { seconds: 5, far: 24, chest: 0.6 };
/** Yere yakın uçuşun otu yatırmaya başladığı ileri pay, sn. */
const PRESS_AHEAD = 0.22;
/** Hareket azaltılınca rüzgâr çizgisinden kalan pay. */
const CALM_RUSH = 0.35;
/** `player:skim` olayının en kısa aralığı, sn. */
const SKIM_EVERY = 0.1;
const WIND_SPEED = 5;
/** Asanın açılıp kapanma ve dalış seslerinin payı. */
const WING_GAIN = 0.65, PLUNGE_GAIN = 0.8;
/** Akıma giriş bu güçten sonra duyulur ve görünür. */
const DRAFT = { felt: 0.3, punch: 6, seconds: 0.7, gain: 0.8 };
/** Halka sesi: her ardışık geçişte bir perde yükselir. */
const GATE = { gain: 0.9, step: 0.09, most: 8 };
/** Uçuş basamağı atlanınca saçılan yıldızlar. */
const SOAR = { chest: 1.1, carry: 0.8, stars: 34, spread: 4.2, lift: 3 };
/** Suya bu kadar batan yüzer. */
const AFLOAT = 0.97;
const hitPoint = new Vector3();
const plume = new Vector3();
/** Hızlı sıyırışta tozun, otun ve suyun iki yana açılması (m, m/sn) ve hızdan ileri taşınan pay; toz havada çabuk durduğundan payı büyüktür. */
const PART = { apart: 0.9, out: 5, carry: 0.22, rush: 0.4, dust: 0.3 };
const behind = new Vector3();
const still = new Vector3();

/** Kahraman sistemi: niyeti okur, bedeni sabit adımda yürütür, figürü ve kamerayı kare başına çizer. */
export class Player implements System, Combatant {
  readonly id = 'player';
  readonly team = 'player';
  readonly radius = BODY.radius;
  readonly height = BODY.height;
  maxHp = BODY.maxHp;
  hp = BODY.maxHp;
  readonly motion: HeroMotion;
  readonly rig = new CameraRig();
  /** Kameranın dünyayı yoklayışı. */ get sight(): CameraWorld { return this.around.sight; }
  readonly chat = new ChatShot();
  readonly anim = new AnimMachine();
  private readonly facts: AnimFacts = { mode: 'ground', flatSpeed: 0, vy: 0, dashing: false, rolling: false };
  body: HeroBody = new PlaceholderHero();
  /** Konuşma, sahne ve baygınlıkta girdi okunmaz. */ held = false;
  /** Eli bağlıyken basılan çağrı akılda kalır mı; menüde ve filmde kalmaz. */ hears: () => boolean = () => true;
  /** Akılda kalan çağrının kalan ömrü, sn. */ private called = 0;
  /** Yürüyüş hızı çarpanı ve bakılacak yön; savaş kontrolü yazar. */ pace = 1;
  face: number | null = null;
  /** Büyünün havadaki bedeni bağlaması, 0..1. */ bind = 0;
  /** Kalan dokunulmazlık, sn. */ immune = 0;
  /** Ayazın ağırlığı, sn: bitene kadar ağır yürür. */ chill = 0;
  /** Açılış ve fotoğraf kamerası: omuz kamerası yerleştikten sonra son sözü söyler. */ direct: ((camera: PerspectiveCamera, realDt: number) => void) | null = null;

  /** Dalış tuşunu savaş dinler; silah yoksa beden kendi dalar. */ dives: (() => boolean) | null = null;
  /** Savaşın sürdüğü dalan beden. */ readonly plunge = this.plunger();

  private ctx!: GameContext;
  /** Çağrılan at. */ mount!: Mount;
  /** Bu oturumda geçilen gök halkaları. */ gates = 0;
  private readonly around: Surroundings;
  private wake!: Wake;
  private sense!: AirSense;
  private readonly furrow = new Furrow();
  private readonly stops: (() => void)[] = [];
  private readonly intent: Intent = { moveX: 0, moveY: 0, yaw: 0, pitch: 0, jump: false, jumpHeld: false, dash: false, dashHeld: false, descend: false, pace: 1, face: null, bind: 0 };
  private readonly view: BodyView = { anim: this.anim, position: new Vector3(), velocity: new Vector3(), wind: new Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 0, time: 0, tumble: 0, spin: 0, spinSide: 1, gaze: null, saddle: null, ground: (x, z) => this.around.footing.heightAt(x, z, this.motion.pos.y) };
  private readonly gaze = { yaw: 0, pitch: 0 };
  /** Son vurulan düşman: kahraman bir süre gözünü ondan ayırmaz. */ private foe: Combatant | null = null;
  private foeAge = 0;
  private readonly subject: CameraSubject = { position: new Vector3(), velocity: this.view.velocity, yaw: 0, pitch: 0, roll: 0, speed: 0, riding: false, moving: false, saddle: 0 };
  private faded = 0;
  private steps = 0;
  private skimAge = SKIM_EVERY;
  /** Son basılan düz ve kuru yer. */ private readonly firm = new Vector3();
  private firmAge = 0;

  constructor(private readonly host: PlayerHost) {
    this.around = surroundings(host, () => this.ctx, () => this.motion);
    this.motion = new HeroMotion(this.around.footing, {
      land: (speed, rolled) => this.onLand(speed, rolled),
      fly: (on) => this.onFly(on),
      jump: () => { this.wake.burst('dust', 5, this.motion.pos, 1.6, 0.5, still, 0.8); this.say('jump', 0.7); },
      dash: () => this.onDash(),
      skim: (clearance, speed) => this.onSkim(clearance, speed),
      boost: () => this.say('fly_boost'),
      gate: (combo, done) => { this.gates++; this.say('ui_collect', GATE.gain, 1 + GATE.step * Math.min(combo, GATE.most)); if (done) this.say('fly_start'); },
      plunge: (stage) => { if (stage !== 'land') this.anim.perform(`plunge_${stage}`); this.say(`plunge_${stage}`, PLUNGE_GAIN); },
      dive: () => this.dives?.() ?? false,
      pull: (share) => this.sense.pull(share),
      breath: (stage) => this.sense.breath(stage),
    });
  }
  /** Kıyafetin boyası: 1 bordo, 2 hardal, 3 mor. */ set dyed(on: boolean | number) { this.view.dyed = on; }
  /** Çizilen hız; kahraman gövdesi kumaşı bununla sallar. */ get motionView(): { velocity: Vector3 } { return this.view; }
  get position(): Vector3 { return this.motion.pos; }
  /** Eyerdeki gövdenin yerden yüksekliği, m; nişan ve büyünün çıkışı bununla yükselir. */ get raised(): number { return this.mount.share * VIEW.lift; }
  get alive(): boolean { return this.hp > 0; }

  init(ctx: GameContext): void {
    this.ctx = ctx;
    this.wake = new Wake(ctx.rng.fork('iz'));
    this.sense = new AirSense(this.motion, ctx, this.wake, (id, gain, rate) => this.say(id, gain, rate));
    ctx.scene.add(this.body.object, this.wake.object, this.furrow.mesh, this.sense.tips.mesh);
    this.mount = new Mount(ctx, { host: this.host, motion: this.motion, wake: this.wake, frozen: this.around.frozen, footfall: this.around.footfall, eye: () => this.rig.yaw });
    this.stops.push(
      listenForCall(() => this.call()),
      ctx.combat.register(this),
      ctx.events.on('spell:cast', ({ id }) => { const element = ELEMENTS.find((e) => id.includes(e)); if (element) this.view.element = element; }),
      ctx.events.on('combat:hit', ({ target, damage }) => { if (target !== this) { this.sense.struck(damage); this.rig.focus(target); this.foe = target; this.foeAge = 0; } }),
    );
  }

  /** Gerçek modeli takar. */
  wear(body: HeroBody): void {
    this.body.dispose();
    this.body = body;
    body.carry?.(this.kit); body.hold(this.weapon); if (this.outfit) void body.dress?.(this.outfit, true);
    this.ctx.scene.add(body.object);
    this.body.settle(this.view);
  }

  /** Seçilen kıyafet; seçilene dek gövde kendi giydiğiyle kalır. */ private outfit: Outfit | null = null;
  /** Kıyafet değiştirir. Kısa bir ışıkla geçer; `quiet` (kayıt yüklerken) ışıksızdır. */
  async dress(outfit: Outfit, quiet = false): Promise<void> { this.outfit = outfit; await this.body.dress?.(outfit, quiet); }

  private weapon: Weapon | null = null;
  hold(weapon: Weapon | null): void { this.weapon = weapon; if (weapon && this.learns && !this.kit.includes(weapon)) this.strap([...this.kit, weapon]); this.body.hold(weapon); }
  private kit: readonly Weapon[] = [];
  private learns = true;
  /** Üstünde görünen silahlar: kılıç kınında, ötekiler sırtta. Boş liste gizler; null ise ele alındıkça birikir. */
  carry(owned: readonly Weapon[] | null): void { this.learns = owned === null; this.strap(owned ?? []); }
  private strap(kit: readonly Weapon[]): void { this.kit = kit; this.body.carry?.(kit); }

  spawn(x: number, z: number, yaw: number, y?: number, keepCloth = false): void {
    this.mount.lose(true);
    this.motion.place(x, z, yaw, y);
    if (this.motion.pos.y > this.host.nature.cloudAt(x, z)) this.firm.copy(this.motion.pos);
    this.anim.reset(); this.foe = null;
    this.steps = this.immune = this.chill = 0;
    this.look(0);
    this.rig.snap(this.subject);
    this.chat.reset();
    this.body.settle(this.view, keepCloth);
    this.wake.reset(); this.furrow.reset(); this.sense.reset();
  }

  hit(d: Damage): void {
    if (!this.alive || this.immune > 0 || this.motion.dashLeft > 0 || this.motion.rollLeft > 0 || this.sense.dodged()) return;
    this.immune = HURT.immune;
    this.hp = Math.max(0, this.hp - d.amount * this.mount.brunt(d));
    this.motion.push(d.dir.x * HURT.push * d.stagger, 0, d.dir.z * HURT.push * d.stagger);
    if (this.alive) this.mount.hit(d); else this.mount.lose();
    if (d.element === 'frost') this.freeze(HURT.chill); else if (d.element === 'fire') this.chill = 0;
    this.anim.play('hit');
    this.say('player_hurt');
    this.ctx.cameraFx.shake(HURT.shake, 0.25);
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
    if (!this.alive) this.ctx.events.emit('combat:death', { target: this });
  }

  freeze(seconds: number): void { this.chill = Math.max(this.chill, seconds); }

  early(realDt: number): void {
    const { input } = this.host, it = this.intent;
    it.pace = this.pace * (this.chill > 0 ? HURT.chillPace : 1); it.face = this.face; it.bind = this.bind;
    if (this.held) {
      it.moveX = it.moveY = 0;
      it.jump = it.dash = it.jumpHeld = it.dashHeld = it.descend = false;
      it.yaw = this.motion.yaw; it.pitch = FLY.lookNeutral;
      this.called = Math.max(0, this.called - realDt);
      return;
    }
    if (this.called > 0) { this.called = 0; this.call(); }
    this.rig.aim(input.look.x, input.look.y, input.move.x, this.motion.mode === 'ride', realDt);
    if (input.zoom) this.rig.dolly(input.zoom);
    it.moveX = input.move.x; it.moveY = input.move.y;
    it.yaw = this.rig.yaw; it.pitch = this.rig.pitch;
    // Anlık basış, sabit adım gelene kadar bekler: 144 Hz'de tuş kaybolmaz.
    it.jump ||= input.pressed('jump');
    it.dash ||= input.pressed('dash');
    it.jumpHeld = input.down('jump'); it.dashHeld = input.down('dash'); it.descend = input.down('descend');
  }

  fixed(dt: number): void {
    this.immune = Math.max(0, this.immune - dt);
    this.chill = Math.max(0, this.chill - dt);
    this.skimAge += dt;
    const m = this.motion, drafted = m.draft > DRAFT.felt;
    m.step(dt, this.intent);
    this.intent.jump = this.intent.dash = false;
    this.mount.fixed(dt);
    this.saveFromClouds(dt);
    if (!drafted && m.draft > DRAFT.felt) { this.ctx.cameraFx.punch(DRAFT.punch, DRAFT.seconds); this.say('fly_start', DRAFT.gain); }
    const { facts } = this, mounted = this.mount.carrying;
    facts.mode = mounted ? 'ground' : m.mode; facts.flatSpeed = mounted ? this.mount.pacing : m.flatSpeed;
    facts.vy = mounted ? 0 : m.vel.y; facts.dashing = !mounted && m.dashLeft > 0; facts.rolling = !mounted && m.rollLeft > 0; facts.down = !mounted && !this.alive;
    this.anim.update(dt, facts);
    if (mounted) return;
    if (m.mode === 'ground' && m.flatSpeed > STEP_FROM) this.footsteps(dt); else if (m.mode === 'slide') this.wake.burst('dust', 1, m.pos, 1.2, 1, behind.copy(m.vel).multiplyScalar(0.35), 0.9);
  }

  /** Bulut denizine düşeni son bastığı sağlam yere rüzgâr bırakır; orada can yanmaz. */
  private saveFromClouds(dt: number): void {
    const { pos, mode, carried } = this.motion, { terrain } = this.ctx, cloud = this.host.nature.cloudAt(pos.x, pos.z);
    if (carried) { this.wake.burst('mist', 1, pos, 1.6, 0.8, behind.copy(this.motion.vel).multiplyScalar(0.3), 1.4); this.immune = HURT.immune; return; }
    if (mode !== 'ride' && pos.y < cloud - CARRY.sink) {
      this.mount.lose();
      this.motion.carry(this.firm);
      this.wake.burst('mist', 22, pos, 5, 4, still, 1.6);
      this.say('fly_start');
      return;
    }
    if ((this.firmAge += dt) < CARRY.every || mode !== 'ground' || pos.y < cloud + 1 || this.around.overWater(pos) || terrain.normalAt(pos.x, pos.z, hitPoint).y < CARRY.level) return;
    this.firmAge = 0;
    this.firm.copy(pos);
  }

  update(dt: number, time: number): void {
    const { wind } = this.ctx.atmosphere;
    this.foeAge += dt;
    this.look(time);
    this.view.wind.set(wind.x, 0, wind.z).multiplyScalar(wind.strength * WIND_SPEED);
    this.saddleUp(dt);
    this.sense.update(dt, this.view);
    this.body.update(dt, this.view);
    this.body.tail(behind);
    const m = this.motion, riding = m.mode === 'ride', speed = riding ? this.view.speed : 0;
    const rush = riding ? smooth(RUSH.from, RUSH.to, speed) : this.mount.carrying ? smooth(VIEW.streak.from, VIEW.streak.to, this.mount.speed) * VIEW.streak.most : 0;
    this.sense.tips.update(dt, this.body.object, m, riding);
    this.wake.update(dt, this.view.wind, behind, m.vel, speed, rush * lerp(1, CALM_RUSH, this.rig.calm), this.view.glow);
    this.furrow.update(dt, this.view.position, m.vel, this.ctx.terrain.waterAt(m.pos.x, m.pos.z), riding && this.around.overWater(m.pos) ? m.cushion : 0);
    this.host.focus.copy(this.view.position);
  }

  late(realDt: number): void {
    const camera = this.ctx.camera as PerspectiveCamera;
    this.rig.update(realDt, this.subject, this.around.sight, camera, this.host.fx.fov);
    this.chat.update(realDt, camera, this.around.sight, this.host.input.look.x * this.rig.sense, this.host.input.look.y * this.rig.sense, this.rig.calm, this.host.input.move);
    behind.copy(camera.position);
    this.direct?.(camera, realDt);
    const own = !this.chat.on && behind.equals(camera.position);
    this.host.fx.apply(camera);
    this.ghost(realDt, camera, own);
    camera.updateMatrixWorld();
  }

  /** Sırt duvardayken kamera ensededir: kahraman erir, önü görünür. Konuşmada ve sahnede dolu kalır. */
  private ghost(dt: number, camera: PerspectiveCamera, own: boolean): void {
    const chest = hitPoint.copy(this.view.position).setY(this.view.position.y + GHOST.chest);
    this.faded = lerp(this.faded, own ? ghostShare(camera.position.distanceTo(chest), camera.aspect) : 0, ease(GHOST.rate, dt));
    this.body.fade?.(this.faded < GHOST.gone ? 0 : this.faded);
  }

  setQuality(q: Quality): void { this.body.setQuality?.(q); this.mount.setQuality(q); }
  /** Atı çağırır, biner ya da iner; eli bağlıysa serbest kalınca. */
  call(): void { if (!this.alive) return; if (!this.held) this.mount.press(); else if (this.hears()) this.called = CALL.keep; }
  /** Uçuşun basamağı; sessiz değilse asadan yıldızlar saçılır. */
  soar(tier: number, quiet = false): void {
    this.motion.wing = this.wake.wing = tier;
    if (quiet) return;
    hitPoint.copy(this.motion.pos).setY(this.motion.pos.y + SOAR.chest); behind.copy(this.motion.vel).multiplyScalar(SOAR.carry);
    this.wake.burst('star', SOAR.stars, hitPoint, SOAR.spread, SOAR.lift, behind);
    this.say('ui_quest', 0.9); this.say('fly_boost', 0.7, 1.15);
    this.ctx.cameraFx.punch(5, 0.9);
  }
  /** Dokunmatik tek düğme: yerden de havadan da asaya biner. */
  ride(): void { if (this.motion.canFly && this.motion.mode !== 'ride' && !this.held) this.motion.mount(); }

  dispose(): void { for (const stop of this.stops) stop(); this.mount.dispose(); this.body.dispose(); this.wake.dispose(); this.sense.dispose(); this.furrow.mesh.removeFromParent(); this.furrow.dispose(); }

  /** Çizim için iki sabit adımın arası. */
  private look(time: number): void {
    const { view: v, motion: m, subject: s } = this, alpha = this.host.clock.alpha;
    m.viewPosition(alpha, v.position);
    v.velocity.copy(m.vel);
    v.yaw = s.yaw = m.viewYaw(alpha); v.pitch = s.pitch = m.viewPitch(alpha); v.roll = s.roll = m.viewRoll(alpha);
    const riding = m.mode === 'ride';
    v.speed = s.speed = riding ? Math.max(m.speed, m.draft > 0 ? m.vel.length() : 0) : m.flatSpeed;
    v.time = time;
    v.tumble = m.rollLeft > 0 ? clamp(1 - m.rollLeft / LAND.rollSeconds, 0.001, 1) : 0;
    v.spin = m.spinLeft > 0 ? clamp(1 - m.spinLeft / FLY.rollSeconds, 0.001, 1) : 0;
    v.spinSide = m.spinSide;
    v.swim = m.grounded && !m.saddle && this.around.footing.wading(m.pos.x, m.pos.z, m.pos.y) > AFLOAT ? 1 : 0;
    v.polite = this.chat.on && !riding; v.aside = this.held || this.rig.aiming; v.calm = this.rig.calm;
    v.gaze = this.held || !this.alive ? null : this.watch(v.position);
    s.riding = riding;
    s.moving = m.flatSpeed > 1.5;
    this.mount.focus(v.position, s.position);
  }
  /** At çizilir, binici ona uyar; büyü ve ok nişanı göğsü döndürür. */
  private saddleUp(dt: number): void {
    const { mount, view, subject } = this;
    mount.update(dt, this.anim.act ? this.face ?? this.rig.yaw : null, view.wind);
    mount.view.raise = this.anim.holding ? this.weapon : null;
    lips.right = this.weapon === 'bow';
    const { intensity = 1 } = this.host.fx;
    subject.saddle = mount.share; subject.sway = mount.sway.y * intensity; subject.swayRoll = mount.sway.roll * intensity;
    view.saddle = mount.view.share > 0 ? mount.view : null;
    if (view.saddle) mount.focus(view.position, subject.position);
  }

  /** Göz, dövüşte düşmanda, yoksa kameranın baktığı yöndedir. */
  private watch(from: Vector3): { yaw: number; pitch: number } {
    const { gaze, foe, rig } = this; gaze.yaw = rig.yaw; gaze.pitch = rig.pitch - FLY.lookNeutral;
    if (!foe) return gaze;
    const dx = foe.position.x - from.x, dz = foe.position.z - from.z, far = Math.hypot(dx, dz);
    if (!foe.alive || this.foeAge > WATCH.seconds || far > WATCH.far) { this.foe = null; return gaze; }
    gaze.yaw = Math.atan2(-dx, -dz); gaze.pitch = Math.atan2(foe.position.y + foe.height * WATCH.chest - from.y - GHOST.chest, Math.max(far, foe.radius));
    return gaze;
  }

  private onLand(speed: number, rolled: boolean): void {
    const m = this.motion;
    this.anim.touchDown();
    this.say('land', clamp(speed / LAND.hard, 0.35, 1.2));
    this.wake.burst('dust', rolled ? 22 : 9, m.pos, rolled ? 3.4 : 2.2, 1.1, behind.copy(m.vel).multiplyScalar(0.3), rolled ? 1.3 : 0.9);
    if (rolled) this.wake.burst('grass', 16, m.pos, 3, 3.4, behind);
    this.ctx.atmosphere.impulse(m.pos.x, m.pos.z, rolled ? 4.5 : 2.4, rolled ? 1.2 : 0.7, 0.7);
    if (rolled) this.ctx.cameraFx.shake(0.3, 0.35);
    this.ctx.events.emit('player:land', { point: m.pos.clone(), speed });
  }
  private onFly(on: boolean): void {
    const m = this.motion;
    this.say(on ? 'fly_start' : 'fly_stop', WING_GAIN);
    if (on) {
      this.wake.burst('dust', 10, m.pos, 2.4, -0.4, still, 0.8);
      this.ctx.atmosphere.impulse(m.pos.x, m.pos.z, 4, 1, 0.6);
      this.ctx.cameraFx.punch(5, 0.5);
    }
    this.ctx.events.emit('player:fly', { on });
  }
  private onDash(): void {
    const m = this.motion;
    this.say('dash');
    this.wake.burst('dust', 12, m.pos, 1.5, 0.9, behind.copy(m.vel).multiplyScalar(-0.12));
    this.ctx.cameraFx.punch(4, 0.35);
  }
  private onSkim(clearance: number, speed: number): void {
    const m = this.motion, near = 1 - clamp(clearance / FLY.cushion, 0, 1), swept = sweep(near, speed), more = 1 + Math.round(3 * swept);
    hitPoint.set(m.pos.x, m.pos.y - clearance, m.pos.z);
    const wet = this.around.overWater(hitPoint), pace = 1 / Math.max(1, m.flatSpeed), nx = -m.vel.z * pace, nz = m.vel.x * pace;
    // Hız arttıkça hava yolu ikiye yarar: tüy iki yana açılır ve kahramanla birlikte ileri taşınır.
    for (let hand = -1; hand <= 1; hand += 2) {
      const apart = hand * PART.apart * swept, out = hand * PART.out * swept;
      plume.set(hitPoint.x + nx * apart, hitPoint.y, hitPoint.z + nz * apart);
      behind.copy(m.vel).multiplyScalar(PART.carry + PART.rush * swept);
      behind.x += nx * out; behind.z += nz * out;
      if (wet) { this.wake.burst('spray', (near > 0.35 ? 6 : 2) + more, plume, 2.2, 1.6 + 2.4 * near + 2.4 * swept, behind, 0.2 + 0.15 * near + 0.45 * swept); continue; }
      this.wake.burst('grass', near > 0.35 ? 1 + more : 1, plume, 2.6, 2 + 3 * near + 3 * swept, behind, 1 + 1.1 * swept);
      behind.addScaledVector(m.vel, PART.dust * swept);
      behind.x += nx * out; behind.z += nz * out;
      this.wake.burst('dust', near > 0.5 ? 1 + (more >> 1) : 1, plume, 1.8, 1.3 * near + 3.4 * swept, behind, 0.9 + near * lerp(1, 0.4, swept));
    }
    if (this.skimAge >= SKIM_EVERY) {
      this.skimAge = 0;
      this.ctx.events.emit('player:skim', { point: hitPoint.clone(), speed, water: wet });
      // Ot yay gibi geç yatar: itme biraz ileriden başlar ki yol tam altında açılsın, arkada bir süre açık kalsın.
      this.ctx.atmosphere.impulse(hitPoint.x + m.vel.x * PRESS_AHEAD, hitPoint.z + m.vel.z * PRESS_AHEAD, 2.4 + near + 1.6 * swept, 1 + 1.4 * near + 0.8 * swept, 0.8);
    }
  }
  private footsteps(dt: number): void {
    this.steps += this.motion.flatSpeed * dt;
    const { pos, flatSpeed } = this.motion, running = flatSpeed > 3;
    if (this.steps < (running ? STEP_RUN : STEP_WALK)) return;
    this.steps = 0;
    const wet = this.around.overWater(pos);
    this.ctx.audio.play(`step_${this.around.footfall(pos, wet)}`, { at: pos, gain: running ? 0.75 : 0.45 });
    if (!running) return;
    if (wet) hitPoint.copy(pos).setY(this.ctx.terrain.waterAt(pos.x, pos.z));
    this.wake.burst(wet ? 'spray' : 'dust', wet ? 7 : 2, wet ? hitPoint : pos, wet ? 1.3 : 0.6, wet ? 1.7 : 0.5, behind.copy(this.motion.vel).multiplyScalar(wet ? 0.7 : 0.12), wet ? 0.8 : 0.6);
  }
  private say(id: string, gain = 1, rate = 1): void { this.ctx.audio.play(id, { at: this.motion.pos, gain, rate }); }
  private plunger(): { start(prey: Vector3 | null): boolean; readonly falling: boolean; readonly fallen: number } {
    const body = (): HeroMotion => this.motion;
    return { start: (prey) => body().plunge(prey), get falling() { return body().plunging === 'fall'; }, get fallen() { return body().fallen; } };
  }

}
