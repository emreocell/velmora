import { Vector3 } from 'three';
import { clamp, ease, lerp, lerpAngle, smooth, Spring, toward, wrap } from './maths';
import { airs, groundAirs } from '../fx/flight/airs';
import { SKY, skyway } from '../world/skyway/skyway';
import { Breath, type Effort } from './breath';
import { BIND, BREATH, CARRY, DASH, DODGE, FLY, GLIDE, GROUND, JUMP, LAND, PLUNGE, SLIDE, WING } from './tuning';

/** Bir sabit adımda oyuncunun isteği. `yaw`/`pitch` kameranın baktığı yöndür. */
export interface Intent {
  moveX: number; moveY: number; yaw: number; pitch: number;
  jump: boolean; jumpHeld: boolean; dash: boolean; dashHeld: boolean; descend: boolean;
  /** Yürüyüş hızı çarpanı; saldırırken ve nişan alırken düşer. */ pace: number;
  /** Yürüdüğü yer yerine buraya bakar. */ face: number | null;
  /** Büyü bedeni ne kadar bağlıyor, 0..1; havada hızı `pace` ile yerdekine iner. */ bind: number;
}
/** Hareketin dünyadan bildiği her şey. */
export interface Footing {
  /** `y` yüksekliğindeki birinin altındaki zemin. */ heightAt(x: number, z: number, y: number): number;
  normalAt(x: number, z: number, out: Vector3): Vector3;
  /** Basılan yer arazi değil, basamaklı bir yapı. */ built?(x: number, z: number): boolean;
  /** Kapsülü katıların dışına iter. */ pushOut(pos: Vector3, vel: Vector3): boolean;
  /** 0..1 suya batma; hızı keser. */ wading(x: number, z: number, y: number): number;
  /** Yüzey bastırmaz; asa üstünde süzülür ama konmaz. */ hollow?(x: number, z: number): boolean;
  /** Hava akımının hızını `out`a yazar, 0..1 gücünü döndürür. */ air?(x: number, y: number, z: number, out: Vector3): number;
}
export type Mode = 'ground' | 'air' | 'slide' | 'ride';
export interface MotionEvents {
  land(speed: number, rolled: boolean): void;
  fly(on: boolean): void;
  jump(): void;
  dash(airborne: boolean): void;
  /** Yere yakın uçuş: iz, toz ve ot için. */ skim(clearance: number, speed: number): void;
  /** Uçarken hız patlaması. */ boost?(): void;
  /** Gökte halka: `combo` ardışık geçiş; yol bitince `done`. */ gate?(combo: number, done: boolean): void;
  /** Dalış saldırısının anları; `land` yere saplanış. */ plunge?(stage: 'start' | 'fall' | 'land'): void;
  /** Dalış tuşu: savaş üstlenirse true, yoksa beden kendi dalar. */ dive?(): boolean;
  /** Dalıştan çekiş hızı sıçrattı; `share` 0..1 biriken yük. */ pull?(share: number): void;
  /** Soluk azaldı, tükendi, geri geldi ya da kalkışa yetmedi. */ breath?(stage: BreathStage): void;
}
export type BreathStage = 'low' | 'out' | 'back' | 'short';
/** Eyerdeyken bedeni at taşır. */
export interface Saddle { carry(dt: number, it: Intent): void }

const wish = new Vector3();
const slope = new Vector3();
const course = new Vector3();
const gust = new Vector3();

/** Kahramanın bedeni: yürüyüş, zıplama, atılma, kayma ve asa uçuşu. Yalnız sabit adımla ilerler, çizimi bilmez. */
export class HeroMotion {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  mode: Mode = 'ground';
  /** Asa ele geçmeden uçulmaz. */ canFly = true;
  /** Uçuş hızı, m/s. */ speed = 0;
  /** 0..1 hava yastığına gömülme. */ cushion = 0;
  readonly lungs = new Breath();
  /** Boşta ya da yorgunken yere yavaşça iniyor. */ settling = false;
  /** Asada, hiçbir tuşa basmadan süzülüyor. */ adrift = false;
  braking = false;
  /** Çekişin kalan payı, 0..1; hız tavanını kısa süre açar. */ pull = 0;
  clearance = 0;
  dashLeft = 0;
  rollLeft = 0;
  mountAge = 1;
  /** Fıçı dönüşünün kalan süresi ve yönü. */ spinLeft = 0;
  spinSide = 1;
  /** Hız patlamasının kalan süresi ve beklemesi. */ burstLeft = 0;
  burstWait = 0;
  /** Beklemeden atılabilecek bir hamle daha var. */ private spare = false;
  /** Yumuşatılmış bağ, 0..1, ve çözülünce hızın çabuk geri geldiği süre. */ private bound = 0;
  private freed = 0;
  private tier = 1;
  private pace = 1;
  /** Dalış saldırısı: `rise` gerilme, `fall` iniş. */ plunging: 'rise' | 'fall' | null = null;
  /** Dalışın başladığı en az yükseklik, m. */ plungeLeast = PLUNGE.least;
  private plungeAge = 0;
  /** Son dalışın başladığı yükseklik ve o zamandan beri düşülen yol, m. */ private plungeFrom = 0;
  fallen = 0;
  private readonly prey = new Vector3();
  private hunting = false;
  /** Alçal tuşu basılı mı ve son basışından beri geçen süre. */ private dropHeld = false;
  private dropAge = Infinity;
  private slipLeft = 0;
  private lean = 0;
  private tapAge = Infinity;
  /** 0..1 içinde bulunulan hava akımının gücü. */ draft = 0;
  /** Binilen at; doluyken yürünmez, uçulmaz. */ saddle: Saddle | null = null;
  /** Rüzgârın sırtında taşınıyor; girdi işlemez. */ carried = false;
  private carryAge = 0;
  private readonly carryFrom = new Vector3();
  private readonly carryTo = new Vector3();
  /** Tükenmişken okunan istek: yükselme ve hız tuşları işlemez. */ private readonly tame: Intent = { moveX: 0, moveY: 0, yaw: 0, pitch: 0, jump: false, jumpHeld: false, dash: false, dashHeld: false, descend: false, pace: 1, face: null, bind: 0 };
  private readonly effort: Effort = { throttle: 0, boost: false, climb: 0, dive: 0, speed: 0, clearance: 0, lift: 0 };

  readonly prev = { pos: new Vector3(), yaw: 0, pitch: 0, roll: 0 };
  private readonly pitchSpring = new Spring(0, FLY.pitchHertz, FLY.pitchDamping);
  private readonly bankSpring = new Spring(0, FLY.bankHertz, FLY.bankDamping);
  private yawRate = 0;
  private coyote = 0;
  private jumpAge = Infinity;
  private buffer = 0;
  private dashWait = 0;
  private airDash = true;
  private readonly dashDir = new Vector3();
  private slideAge = 0;
  private landAge = 0;
  private skimLeft = 0;
  /** Frenleyerek inen, tuşu bırakana kadar geri geri koşmaz. */ private brakeHeld = false;

  constructor(private readonly footing: Footing, private readonly events: MotionEvents) {}

  /** Başka yere koyar; çizim eski yerden süzülmez. */
  place(x: number, z: number, yaw: number, y = this.footing.heightAt(x, z, Infinity)): void {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = this.roll = this.speed = this.cushion = this.clearance = 0;
    this.mode = 'ground';
    this.dashLeft = this.rollLeft = this.spinLeft = this.yawRate = this.coyote = this.buffer = this.dashWait = this.slideAge = this.landAge = this.skimLeft = 0;
    this.mountAge = 1;
    this.draft = this.burstLeft = this.burstWait = this.slipLeft = this.lean = this.bound = this.freed = 0; this.spare = false;
    this.tapAge = this.dropAge = Infinity;
    this.dropHeld = false;
    this.plunging = null;
    this.carried = false;
    this.lungs.reset(); this.settling = this.adrift = this.braking = false; this.pull = this.effort.lift = 0;
    groundAirs(); skyway.clear();
    this.jumpAge = Infinity;
    this.airDash = true;
    this.pitchSpring.set(0);
    this.bankSpring.set(0);
    this.remember();
  }

  step(dt: number, it: Intent): void {
    this.remember();
    this.buffer = it.jump ? JUMP.buffer : Math.max(0, this.buffer - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.dashWait = Math.max(0, this.dashWait - dt);
    this.rollLeft = Math.max(0, this.rollLeft - dt);
    this.spinLeft = Math.max(0, this.spinLeft - dt);
    this.mountAge += dt;
    this.jumpAge += dt;
    this.burstWait = Math.max(0, this.burstWait - dt);
    if (this.carried) { this.lungs.rest(dt); this.float(dt); return; }
    if (this.saddle) { this.ridden(dt, it, this.saddle); return; }
    const { winded } = this, had = this.breath;
    this.tie(dt, it.bind); this.callPlunge(dt, it.descend);
    if (this.plunging) this.fall(dt); else if (this.mode === 'ride') this.ride(dt, winded ? this.calmed(it) : it.bind > 0 ? this.leashed(it) : it); else this.walk(dt, it);
    if (this.grounded) this.lungs.rest(dt);
    if (this.winded !== winded) this.events.breath?.(winded ? 'back' : 'out'); else if (!winded && had >= BREATH.low && this.breath < BREATH.low) this.events.breath?.('low');
    course.copy(this.vel);
    if (this.footing.pushOut(this.pos, this.vel) && this.mode === 'ride') this.glance(course.sub(this.vel).setY(0));
    this.contain(dt);
    if (this.mode === 'ride') this.showAirs(); else { groundAirs(); skyway.rest(dt); }
    airs.plunge = this.plunging;
  }

  private ridden(dt: number, it: Intent, saddle: Saddle): void {
    this.mode = 'ground'; this.pitch = this.roll = this.speed = this.cushion = this.clearance = this.dashLeft = this.buffer = 0;
    this.lungs.rest(dt); saddle.carry(dt, it); this.contain(dt);
    groundAirs(); skyway.rest(dt); airs.plunge = null;
  }

  /** Bağ yumuşak girer ve çıkar: beden birden durmaz. */
  private tie(dt: number, want: number): void {
    this.freed = want > 0 ? BIND.regainSeconds : Math.max(0, this.freed - dt);
    this.bound = lerp(this.bound, want, ease(want > this.bound ? BIND.in : BIND.out, dt));
    if (want === 0 && this.bound < BIND.least) this.bound = 0;
  }

  /** Havadayken alçal tuşuna bir, uçarken art arda iki dokunuş dalış saldırısıdır. */
  private callPlunge(dt: number, held: boolean): void {
    this.dropAge += dt;
    const tapped = held && !this.dropHeld, twice = tapped && this.mode === 'ride' && this.dropAge < FLY.doubleTap;
    if (tapped) this.dropAge = 0;
    if (twice || (held && this.mode === 'air' && this.dropAge < JUMP.buffer)) { if (!this.events.dive?.() && this.bound < BIND.firm) this.plunge(); }
    this.dropHeld = held;
  }
  /** Dalış saldırısı: havada kısa bir gerilme, sonra silahın ucunda dikine iniş. Yere yakınsa ya da yerdeyse başlamaz. */
  plunge(prey: Vector3 | null = null): boolean {
    if (this.grounded || this.saddle || this.carried || this.plunging || this.pos.y - this.footing.heightAt(this.pos.x, this.pos.z, this.pos.y) < this.plungeLeast) return false;
    if (this.mode === 'ride') { this.mode = 'air'; this.events.fly(false); }
    this.plunging = 'rise'; this.plungeAge = this.fallen = 0; this.plungeFrom = this.pos.y; this.hunting = prey !== null; if (prey) this.prey.copy(prey); this.dashLeft = this.burstLeft = this.spinLeft = 0;
    this.vel.multiplyScalar(0.3); this.vel.y = PLUNGE.lift;
    this.events.plunge?.('start');
    return true;
  }
  private fall(dt: number): void {
    const { vel, pos } = this;
    this.plungeAge += dt;
    this.pitch = lerp(this.pitch, 0, ease(12, dt)); this.roll = lerp(this.roll, 0, ease(12, dt));
    if (this.plunging === 'rise') {
      vel.y = lerp(PLUNGE.lift, 0, this.plungeAge / PLUNGE.rise);
      if (this.plungeAge >= PLUNGE.rise) { this.plunging = 'fall'; this.aimFall(); this.events.plunge?.('fall'); }
    }
    pos.addScaledVector(vel, dt);
    const floor = this.footing.heightAt(pos.x, pos.z, pos.y);
    this.clearance = pos.y - floor; airs.level = floor; this.fallen = Math.max(0, this.plungeFrom - Math.max(pos.y, floor));
    if (this.clearance > 0) return;
    pos.y = floor; this.clearance = 0; vel.set(0, 0, 0);
    this.plunging = null; this.mode = 'ground'; this.airDash = true;
    this.events.land(PLUNGE.speed, false); this.events.plunge?.('land');
  }
  /** İnişin yönü: hedef varsa üstüne, yoksa baktığı yöne hafifçe. */
  private aimFall(): void {
    const { vel, pos, prey } = this;
    vel.set(-Math.sin(this.yaw) * PLUNGE.drift, -PLUNGE.speed, -Math.cos(this.yaw) * PLUNGE.drift);
    if (!this.hunting) return;
    const dx = prey.x - pos.x, dz = prey.z - pos.z, far = Math.hypot(dx, dz), seconds = Math.max(0.05, (pos.y - prey.y) / PLUNGE.speed), pace = Math.min(PLUNGE.reach, far / seconds);
    if (far < 0.05) { vel.x = vel.z = 0; return; }
    vel.x = (dx / far) * pace; vel.z = (dz / far) * pace; this.yaw = Math.atan2(-dx, -dz);
  }
  private showAirs(): void {
    airs.flying = true; airs.burst = this.burstLeft / FLY.burst; airs.roll = this.roll;
    airs.spin = this.spinLeft > 0 ? 1 - this.spinLeft / FLY.rollSeconds : 0; airs.spinSide = this.spinSide;
    airs.clearance = this.clearance; airs.level = this.pos.y - this.clearance; airs.cloud = this.footing.hollow?.(this.pos.x, this.pos.z) ?? false;
  }

  /** Bir hava kabarcığı alır, yay çizerek `to`ya bırakır. */
  carry(to: Vector3): void {
    if (this.mode === 'ride') this.dismount();
    this.mode = 'air';
    this.carried = true; this.plunging = airs.plunge = null;
    this.carryAge = this.dashLeft = this.rollLeft = 0;
    this.carryFrom.copy(this.pos);
    this.carryTo.copy(to);
  }
  private float(dt: number): void {
    const { pos, carryFrom: a, carryTo: b } = this, k = smooth(0, 1, (this.carryAge += dt) / CARRY.seconds);
    pos.lerpVectors(a, b, k);
    pos.y += 4 * CARRY.arc * k * (1 - k);
    this.vel.subVectors(pos, this.prev.pos).divideScalar(dt);
    this.pitch = lerp(this.pitch, 0, ease(9, dt));
    this.roll = lerp(this.roll, 0, ease(9, dt));
    if (this.flatSpeed > 1) this.yaw = lerpAngle(this.yaw, Math.atan2(-this.vel.x, -this.vel.z), ease(4, dt));
    if (this.carryAge < CARRY.seconds) return;
    this.carried = false;
    this.vel.set(0, -LAND.event, 0);
  }

  /** Dışarıdan itme: hasar, patlama, rüzgâr. */
  push(x: number, y: number, z: number): void {
    this.vel.x += x; this.vel.y += y; this.vel.z += z;
    if (y > 0 && this.mode !== 'ride') this.leaveGround();
  }

  /** Hamle: bakılan yöne en az `speed` ile atılır. Üst üste gelen hamleler birikmez. */
  surge(x: number, z: number, speed: number): void {
    const along = Math.max(speed, this.vel.x * x + this.vel.z * z);
    this.vel.x = x * along; this.vel.z = z * along;
  }

  viewPosition(alpha: number, out: Vector3): Vector3 { return out.lerpVectors(this.prev.pos, this.pos, alpha); }
  viewYaw(alpha: number): number { return lerpAngle(this.prev.yaw, this.yaw, alpha); }
  viewPitch(alpha: number): number { return lerp(this.prev.pitch, this.pitch, alpha); }
  viewRoll(alpha: number): number { return lerp(this.prev.roll, this.roll, alpha); }
  get flatSpeed(): number { return Math.hypot(this.vel.x, this.vel.z); }
  get grounded(): boolean { return this.mode === 'ground' || this.mode === 'slide'; }
  /** Uçuş soluğu, 0..1; biterse `winded`. */ get breath(): number { return this.lungs.value; }
  get winded(): boolean { return this.lungs.winded; }
  /** Fıçının dokunulmaz anı; `sharp` vuruşun tam başına rastladığı andır. */
  get dodging(): boolean { return this.spinLeft > FLY.rollSeconds - DODGE.safe; }
  get sharp(): boolean { return this.spinLeft > FLY.rollSeconds - DODGE.sharp; }
  /** 0..1 akıma teslim: rüzgârda süzülme biter, gövdeyi akım götürür. */ private get borne(): number { return smooth(0, 0.3, this.draft); }
  private get top(): number { return lerp(FLY.max, GLIDE.top, smooth(0, 0.6, this.pull)) * this.pace; }
  /** Uçuşun basamağı, 1..4: soluğu, hızı ve hünerleri açar. */ get wing(): number { return this.tier; }
  set wing(tier: number) {
    this.tier = tier; this.pace = WING.pace[tier - 1]!;
    this.lungs.depth = WING.depth[tier - 1]!; this.lungs.deep = tier >= WING.dive;
  }

  // ── Yaya ────────────────────────────────────────────────────────────────────────────────────────────────

  private walk(dt: number, it: Intent): void {
    const { pos, vel } = this;
    if (it.moveY > -0.1) this.brakeHeld = false;
    const sin = Math.sin(it.yaw), cos = Math.cos(it.yaw), ahead = this.brakeHeld ? 0 : it.moveY;
    wish.set(cos * it.moveX - sin * ahead, 0, -sin * it.moveX - cos * ahead);
    const want = wish.length();
    this.footing.normalAt(pos.x, pos.z, slope);

    if (it.dash && this.dashWait === 0 && (this.grounded || this.airDash)) this.startDash(want);
    if (this.dashLeft > 0) this.dash(dt);
    else if (this.mode === 'slide') this.slide(dt);
    else this.run(dt, want, it.pace);

    if (this.buffer > 0 && this.tryJump()) this.buffer = 0;
    if (this.mode === 'air' && this.dashLeft === 0) {
      const g = vel.y <= 0 ? JUMP.fall : it.jumpHeld ? JUMP.rise : JUMP.cut;
      vel.y = Math.max(-JUMP.terminal, vel.y - g * dt);
    }

    pos.addScaledVector(vel, dt);
    this.touchGround(dt);
    if (it.face !== null && this.dashLeft === 0 && this.mode !== 'slide') this.yaw = lerpAngle(this.yaw, it.face, ease(GROUND.turnRate, dt));
    else if (this.dashLeft === 0 && want > 0.05 && this.mode !== 'slide') {
      this.yaw = lerpAngle(this.yaw, Math.atan2(-wish.x, -wish.z), ease(GROUND.turnRate * (this.grounded ? 1 : 0.5), dt));
    }
    this.pitch = lerp(this.pitch, 0, ease(9, dt));
    this.roll = lerp(this.roll, 0, ease(9, dt));
    this.cushion = 0;
  }

  private run(dt: number, want: number, pace: number): void {
    const { vel, pos } = this;
    const uphill = this.grounded && want > 0 ? -(slope.x * wish.x + slope.z * wish.z) / want : 0;
    const wet = this.grounded ? this.footing.wading(pos.x, pos.z, pos.y) : 0;
    const top = GROUND.run * pace * (1 - GROUND.uphill * clamp(uphill * 1.6, -0.35, 1)) * (1 - GROUND.waterDrag * wet);
    const tx = wish.x * top, tz = wish.z * top;
    const now = this.flatSpeed;
    let rate: number;
    if (this.mode === 'air') rate = want > 0.05 ? GROUND.airAccel : GROUND.airAccel * 0.3;
    else if (now > top * 1.06) rate = GROUND.overspeedBrake + GROUND.overspeedDrag * (now - top);
    else rate = want > 0.05 ? GROUND.accel * (vel.x * tx + vel.z * tz < 0 ? GROUND.turnBoost : 1) : GROUND.brake;
    if (now > top * 1.06 && want > 0.05) {
      // Fazla hız istenen yöne döner, sonra erir; iniş koşuya akar.
      const speed = toward(now, top, rate * dt), k = ease(5, dt);
      const dx = lerp(vel.x / now, wish.x / want, k), dz = lerp(vel.z / now, wish.z / want, k), n = Math.hypot(dx, dz) || 1;
      vel.x = (dx / n) * speed; vel.z = (dz / n) * speed;
      return;
    }
    const gapX = tx - vel.x, gapZ = tz - vel.z, gap = Math.hypot(gapX, gapZ);
    const k = gap > 0 ? Math.min(1, (rate * dt) / gap) : 0;
    vel.x += gapX * k; vel.z += gapZ * k;
  }

  private startDash(want: number): void {
    if (want > 0.05) this.dashDir.copy(wish).divideScalar(want); else this.dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.yaw = Math.atan2(-this.dashDir.x, -this.dashDir.z);
    this.dashLeft = DASH.seconds;
    this.dashWait = DASH.seconds + DASH.cooldown;
    this.airDash = this.grounded;
    this.events.dash(!this.grounded);
  }
  private dash(dt: number): void {
    const k = this.dashLeft / DASH.seconds, speed = lerp(DASH.exit, DASH.speed, k * k * (3 - 2 * k) * 0.6 + 0.4 * Math.ceil(k));
    this.vel.set(this.dashDir.x * speed, this.mode === 'air' ? Math.max(0, this.vel.y * 0.4) : this.vel.y, this.dashDir.z * speed);
    this.dashLeft = Math.max(0, this.dashLeft - dt);
    if (this.dashLeft === 0) { this.vel.x = this.dashDir.x * DASH.exit; this.vel.z = this.dashDir.z * DASH.exit; }
  }

  private slide(dt: number): void {
    const { vel } = this;
    this.slideAge += dt;
    const pull = SLIDE.gravity * slope.y * dt;
    vel.x += slope.x * pull + wish.x * SLIDE.steer * dt;
    vel.z += slope.z * pull + wish.z * SLIDE.steer * dt;
    const speed = this.flatSpeed, kept = Math.min(SLIDE.max, speed * Math.exp(-SLIDE.drag * dt));
    if (speed > 0.01) {
      vel.x *= kept / speed; vel.z *= kept / speed;
      this.yaw = lerpAngle(this.yaw, Math.atan2(-vel.x, -vel.z), ease(7, dt));
    }
    if (slope.y > SLIDE.leave && this.slideAge > SLIDE.minSeconds) this.mode = 'ground';
  }

  /** Kenar affı varsa zıplar, havadaysa asaya biner; yere değmek üzereyse tuşu saklar. */
  private tryJump(): boolean {
    const { vel, pos } = this;
    if (this.grounded || this.coyote > 0) {
      if (this.mode === 'slide') { vel.x += slope.x * 5; vel.z += slope.z * 5; }
      vel.y = JUMP.speed;
      this.jumpAge = 0;
      this.dashLeft = 0;
      this.leaveGround();
      this.events.jump();
      return true;
    }
    const fallTime = vel.y < 0 ? (pos.y - this.footing.heightAt(pos.x, pos.z, pos.y)) / -vel.y : Infinity;
    if (!this.canFly || (fallTime < JUMP.buffer && this.jumpAge > JUMP.doubleTap)) return false;
    this.mount();
    return true;
  }
  private leaveGround(): void { this.mode = 'air'; this.coyote = 0; }

  private touchGround(dt: number): void {
    const { pos, vel } = this;
    const floor = this.footing.heightAt(pos.x, pos.z, pos.y);
    this.clearance = pos.y - floor;
    if (this.grounded) {
      if (this.clearance > GROUND.snapDown) { this.mode = 'air'; this.coyote = JUMP.coyote; vel.y = Math.min(0, vel.y); return; }
      // Yokuşa uyan dikey hız: tepeden zıplayınca ve kamera için gerekli, birikmez.
      vel.y = 0;
      // Merdiven ve köprü tahtası basamaktır; gövde sıçramaz, süzülür.
      pos.y = this.footing.built?.(pos.x, pos.z) ? lerp(pos.y, floor, ease(GROUND.stairs, dt)) : floor;
      this.footing.normalAt(pos.x, pos.z, slope);
      if (this.mode === 'ground' && slope.y < SLIDE.enter && this.dashLeft === 0) { this.mode = 'slide'; this.slideAge = 0; }
      return;
    }
    if (this.clearance > 0 || vel.y > 0) { if (this.clearance < 0) pos.y = floor; return; }
    const impact = -vel.y, rolls = impact > LAND.hard || this.flatSpeed > LAND.rollSpeed;
    pos.y = floor;
    vel.y = 0;
    this.clearance = 0;
    this.mode = 'ground';
    this.airDash = true;
    if (rolls) {
      this.rollLeft = LAND.rollSeconds;
      if (this.flatSpeed > 1) this.yaw = Math.atan2(-vel.x, -vel.z);
    }
    if (impact > LAND.event) this.events.land(impact, rolls);
  }

  // ── Asa ─────────────────────────────────────────────────────────────────────────────────────────────────

  mount(): void {
    if (this.saddle) return;
    if (!this.lungs.ready) { this.events.breath?.('short'); return; }
    const flat = this.flatSpeed;
    this.settling = false; this.pull = this.effort.lift = 0;
    this.mode = 'ride';
    this.mountAge = 0;
    this.landAge = this.dashLeft = 0;
    this.speed = Math.max(FLY.mountSpeed, flat);
    this.vel.y = Math.max(this.vel.y * 0.5, 0) + FLY.mountPop;
    this.yawRate = 0;
    this.pitchSpring.set(this.pitch);
    this.bankSpring.set(this.roll);
    this.events.fly(true);
  }
  dismount(): void {
    this.mode = 'air';
    this.vel.y = -FLY.dismountDrop;
    this.airDash = true;
    this.events.fly(false);
  }

  private ride(dt: number, it: Intent): void {
    const { pos, vel } = this;
    this.steer(dt, it);
    const floor = this.floorAhead();
    this.clearance = pos.y - floor.here;
    this.cushion = smooth(FLY.cushion, FLY.hover, this.clearance) * smooth(1, FLY.skimSpeed, this.speed);
    const throttle = clamp(it.moveY * FLY.throttle, 0, 1), braking = it.moveY < -0.1, idle = throttle === 0 && !it.dashHeld && !it.jumpHeld && !it.descend;
    this.brakeHeld = this.braking = braking; this.adrift = idle && !braking;
    this.aimPitch(dt, it, floor.climb, throttle);
    this.pullOut(dt);
    this.accelerate(dt, it, throttle, braking);
    this.tire(dt, it, throttle);

    const cp = Math.cos(this.pitch);
    course.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp).multiplyScalar(this.speed);
    // Yavaşken gövde eğimi yükseltmez; dikey istek doğrudan işler.
    const hovering = 1 - smooth(3, 10, this.speed);
    const settle = braking && this.speed < FLY.settleSpeed && this.clearance < FLY.cushion ? 1 : 0;
    course.y += hovering * FLY.hoverRise * (Number(it.jumpHeld) - Math.max(settle * 0.5, Number(it.descend)));
    this.draft = this.footing.air?.(pos.x, pos.y, pos.z, gust) ?? 0;
    const ridden = braking || it.descend ? FLY.draftHeld : 1;
    if (this.draft > 0) course.addScaledVector(gust, ridden);
    this.effort.lift = this.draft > 0 ? gust.y * ridden : 0;
    course.y -= this.settling ? GLIDE.settle : this.lungs.sink(throttle, it.dashHeld, it.jumpHeld, this.speed, smooth(FLY.cushion, FLY.hover, this.clearance), this.effort.lift) * (1 - BIND.float * this.bound);
    if (braking && !it.descend && this.speed > FLY.flareFrom) course.y += FLY.flare * smooth(FLY.flareFrom, FLY.boost, this.speed);
    const pop = 1 - smooth(0, FLY.mountSeconds, this.mountAge);
    this.slipLeft = Math.max(0, this.slipLeft - FLY.slipHold * dt);
    const rate = lerp(lerp(FLY.grip, FLY.slipGrip, smooth(FLY.cruise, FLY.max, this.speed)), 2, this.slipLeft), grip = ease(lerp(rate, BIND.grip, this.slipLeft > 0 ? 0 : this.bound), dt);
    vel.x = lerp(vel.x, course.x, grip);
    vel.z = lerp(vel.z, course.z, grip);
    vel.y = lerp(vel.y, course.y, ease(FLY.grip * (1 - 0.85 * pop), dt));

    pos.addScaledVector(vel, dt);
    this.followSky(dt);
    this.settling = this.lungs.settles(dt, idle, this.clearance < FLY.hover * 1.5);
    this.floatAboveGround(dt, it.descend || settle > 0);
    this.leaveTrail(dt);
  }

  private calmed(it: Intent): Intent {
    const t = Object.assign(this.tame, it);
    t.jump = t.jumpHeld = t.dash = t.dashHeld = false;
    return t;
  }
  /** Büyüye bağlıyken yükselme, alçalma ve hız tuşu işlemez; kaçış tuşu yerdeki gibi açıktır. */
  private leashed(it: Intent): Intent {
    const t = Object.assign(this.tame, it);
    t.jump = t.jumpHeld = t.dashHeld = t.descend = false;
    return t;
  }
  private tire(dt: number, it: Intent, throttle: number): void {
    const e = this.effort, tilt = Math.sin(this.pitch);
    e.throttle = throttle; e.boost = it.dashHeld; e.speed = this.speed; e.clearance = this.clearance;
    e.climb = clamp(Math.max(tilt / Math.sin(FLY.keyClimb), Number(it.jumpHeld) * (1 - smooth(4, 12, this.speed))), 0, 1);
    e.dive = Math.max(0, -tilt);
    this.lungs.fly(dt, e);
  }
  /** Dalıştan çekiş: biriken yük tek solukta hıza döner. */
  private pullOut(dt: number): void {
    this.pull = Math.max(0, this.pull - dt / GLIDE.pullSeconds);
    if (this.lungs.charge === 0 || this.pitch <= this.prev.pitch || Math.sin(this.pitch) < GLIDE.pullAt) return;
    const share = this.lungs.release();
    if (share === 0 || this.bound > BIND.firm) return;
    this.pull = share;
    this.speed = Math.min(this.top, this.speed + GLIDE.kick * share);
    this.lungs.give(BREATH.pull * (this.tier >= WING.dive ? WING.pull : 1) * share);
    this.events.pull?.(share);
  }

  /** Yıldız yolundan geçiş hız verir. */
  private followSky(dt: number): void {
    const { combo, finished } = skyway, gift = skyway.fly(dt, this.prev.pos, this.pos, this.speed, this.footing.heightAt);
    if (gift > 0) { this.speed = Math.min(this.top, this.speed + gift); this.lungs.give(BREATH.gate); }
    if (skyway.combo > combo || skyway.finished > finished) this.events.gate?.(Math.max(combo + 1, skyway.combo), skyway.finished > finished);
  }

  /** Yan tuşa art arda iki dokunuş ya da kaçınmayla birlikte yan tuş fıçı attırır; düz kaçınma hız patlatır. */
  private stunt(dt: number, it: Intent): void {
    const side = Math.abs(it.moveX) > 0.5 ? Math.sign(it.moveX) : 0, tapped = side !== 0 && this.lean !== side;
    this.tapAge += dt;
    const twice = tapped && this.tapAge < FLY.doubleTap && side === this.spinSide && this.bound < BIND.firm, slip = FLY.slip * (1 - BIND.dodge * this.bound);
    if (tapped) { this.tapAge = twice ? Infinity : 0; if (this.spinLeft === 0) this.spinSide = side; }
    this.lean = side;
    if ((twice || (it.dash && side !== 0)) && this.spinLeft === 0 && this.lungs.bite(BREATH.roll)) {
      this.spinLeft = FLY.rollSeconds; this.spinSide = side; this.slipLeft = 1;
      this.vel.x += Math.cos(this.yaw) * side * slip; this.vel.z -= Math.sin(this.yaw) * side * slip;
      if (twice) this.events.dash(true);
    }
    if (it.dash && (this.burstWait === 0 || this.spare) && this.lungs.bite(BREATH.burst)) {
      this.spare = this.burstWait === 0 && this.tier >= WING.twice; this.burstLeft = FLY.burst; this.burstWait = FLY.burst + FLY.burstWait * (skyway.glory > 0 ? 0.4 : 1);
      this.speed = Math.min(this.top, this.speed + FLY.burstKick * this.pace * (1 - BIND.dodge * this.bound));
      this.events.dash(true); this.events.boost?.();
    }
    this.burstLeft = Math.max(0, this.burstLeft - dt);
  }

  private steer(dt: number, it: Intent): void {
    this.stunt(dt, it);
    const most = lerp(FLY.yawSlow, FLY.yawFast, smooth(FLY.cruise * 0.6, FLY.max, this.speed)) * (1 - BIND.turn * this.bound);
    this.yawRate = lerp(this.yawRate, clamp(wrap(it.yaw - this.yaw) * FLY.yawGain, -most, most), ease(FLY.yawLag, dt));
    this.yaw = wrap(this.yaw + this.yawRate * dt);
    const lean = Math.atan((this.yawRate * Math.max(6, this.speed) * FLY.bank) / 9.8) - it.moveX * FLY.bankLead;
    this.roll = this.bankSpring.step(clamp(lean, -FLY.bankMax, FLY.bankMax), dt);
  }

  private aimPitch(dt: number, it: Intent, climb: number, throttle: number): void {
    const look = it.pitch - FLY.lookNeutral;
    const moving = Math.max(throttle, smooth(4, 12, this.speed));
    let target = Math.sign(look) * Math.max(0, Math.abs(look) - FLY.lookDead) * FLY.lookGain;
    target += (it.jumpHeld && this.mountAge > FLY.mountSeconds ? FLY.keyClimb : 0) - (it.descend ? FLY.keyDive : 0);
    if (this.lungs.tires && throttle === 0 && !it.jumpHeld && !it.dashHeld && it.moveY > -0.1) target += GLIDE.nose * (1 - this.borne);
    target = clamp(target * moving * (1 - BIND.level * this.bound), FLY.pitchDown, this.winded ? GLIDE.windedNose : FLY.pitchUp);
    // Yastık: yere değmeden toparlanabilecek en dik dalışa izin verir, sonra yamacı izler.
    const room = Math.max(0, this.clearance - (it.descend ? FLY.touch : FLY.hover));
    const steepest = climb - Math.asin(clamp(room / Math.max(4, this.speed * FLY.reach), 0, 1));
    target = Math.max(target, steepest);
    if (this.pos.y > FLY.ceiling) target = Math.min(target, 0);
    this.pitch = this.pitchSpring.step(target, dt);
  }

  private accelerate(dt: number, it: Intent, throttle: number, braking: boolean): void {
    const tilt = Math.sin(this.pitch), boost = it.dashHeld;
    let target = (boost ? FLY.boost : throttle * FLY.cruise) * this.pace;
    target += tilt < 0 ? -tilt * FLY.diveGain * Math.max(0.35, throttle) : -tilt * FLY.climbLoss;
    target += this.cushion * FLY.cushionGain * throttle;
    if (throttle > 0.1 || boost) target = Math.max(FLY.min, target);
    if (skyway.glory > 0) target += SKY.gloryPush * throttle;
    if (this.winded && !this.settling) target = Math.max(GLIDE.windedSpeed, Math.min(target, GLIDE.windedSpeed - tilt * FLY.diveGain)) * (1 - this.borne);
    if (braking) target = 0;
    target = lerp(clamp(target, 0, FLY.max * this.pace), Math.min(target, GROUND.run * it.pace), this.bound);
    const spare = tilt < 0 ? 1 : smooth(FLY.cruise * 0.8, FLY.boost, this.speed);
    this.speed = clamp(this.speed - tilt * FLY.trade * spare * (1 - this.bound) * dt + (this.burstLeft > 0 ? FLY.burstPush * (1 - BIND.dodge * this.bound) * dt : 0), 0, this.top);
    let rate = braking ? lerp(FLY.brakeSoft, FLY.brake, smooth(FLY.flareFrom, FLY.boost, this.speed)) : target > this.speed ? (boost ? FLY.boostGain : FLY.gain) : throttle > 0.1 ? FLY.bleed : this.lungs.tires && !this.settling ? lerp(GLIDE.coast, FLY.coast, this.borne) : FLY.coast;
    if (this.speed > target) rate = lerp(rate, BIND.brake, this.bound); else if (this.freed > 0) rate = Math.max(rate, BIND.regain);
    this.speed += (target - this.speed) * ease(rate, dt);
  }

  /** Gövdeye ya da duvara çarpan uçuş durmaz: yitirdiği hızla yüzeyi sıyırıp yanından dolanır. */
  private glance(lost: Vector3): void {
    const hit = lost.length();
    if (hit < FLY.glanceFrom) return;
    const tx = -lost.z / hit, tz = lost.x / hit, slide = this.vel.x * tx + this.vel.z * tz, side = Math.abs(slide) > 0.2 ? Math.sign(slide) : this.spinSide;
    const push = side * Math.min(FLY.glanceMost, hit * FLY.glance);
    this.vel.x += tx * push; this.vel.z += tz * push;
  }

  private readonly ahead = { here: 0, climb: 0 };
  /** Altındaki ve az ilerideki zemin; `climb` uçuş yönündeki eğim açısı. */
  private floorAhead(): { here: number; climb: number } {
    const { pos, vel } = this;
    const flat = this.flatSpeed, reach = Math.max(1.5, flat * FLY.reach);
    const dx = flat > 0.1 ? vel.x / flat : 0, dz = flat > 0.1 ? vel.z / flat : 0;
    this.ahead.here = this.footing.heightAt(pos.x, pos.z, pos.y);
    const near = this.footing.heightAt(pos.x + dx * reach * 0.5, pos.z + dz * reach * 0.5, pos.y + reach);
    const far = this.footing.heightAt(pos.x + dx * reach, pos.z + dz * reach, pos.y + reach);
    this.ahead.climb = flat > 0.1 ? Math.atan(Math.max((far - this.ahead.here) / reach, (near - this.ahead.here) / (reach * 0.5))) : 0;
    return this.ahead;
  }

  private floatAboveGround(dt: number, wantsDown: boolean): void {
    const { pos, vel } = this;
    const floor = this.footing.heightAt(pos.x, pos.z, pos.y);
    const near = pos.y - floor < (this.settling ? GLIDE.landClear : FLY.hover * 1.5);
    // Bulut basılacak yer değildir; yalnız soluğu biten içine iner ve rüzgâr onu alır.
    this.landAge = (wantsDown || this.settling) && near && (this.winded || !this.footing.hollow?.(pos.x, pos.z)) ? this.landAge + dt : 0;
    if (this.landAge > FLY.landHold) { this.dismount(); return; }
    const low = floor + (wantsDown || this.settling ? FLY.touch : FLY.hover);
    if (pos.y < low) {
      pos.y = lerp(pos.y, low, ease(16, dt));
      pos.y = Math.max(pos.y, floor + FLY.touch);
      vel.y = Math.max(vel.y, 0);
    }
  }

  private leaveTrail(dt: number): void {
    const near = this.cushion > 0 && this.speed >= FLY.skimSpeed;
    if (!near && !(this.clearance < FLY.brushHeight && this.speed > FLY.brushSpeed)) { this.skimLeft = 0; return; }
    this.skimLeft -= this.speed * dt;
    if (this.skimLeft <= 0) { this.skimLeft += FLY.skimEvery; this.events.skim(this.clearance, this.speed); }
  }

  /** Dünya kenarı duvar değil: rüzgâr geri çevirir, en uçta yumuşakça durulur. */
  private contain(dt: number): void {
    const { pos } = this;
    if (this.mode !== 'ride') {
      this.draft = 0;
      const out = (Math.max(Math.abs(pos.x), Math.abs(pos.z)) - FLY.windy) / FLY.edgeBand;
      if (out > 0) {
        this.draft = this.footing.air?.(pos.x, pos.y, pos.z, gust) ?? 0;
        pos.addScaledVector(gust.setY(0), Math.min(1, out) * dt);
      }
    }
    for (const axis of ['x', 'z'] as const) {
      const over = Math.abs(this.pos[axis]) - (FLY.edge - FLY.edgeBand);
      if (over <= 0) continue;
      const side = Math.sign(this.pos[axis]);
      if (this.vel[axis] * side > 0) this.pos[axis] -= (this.pos[axis] - this.prev.pos[axis]) * Math.min(1, over / FLY.edgeBand);
      this.pos[axis] = clamp(this.pos[axis], -FLY.edge, FLY.edge);
    }
  }
  private remember(): void {
    this.prev.pos.copy(this.pos);
    this.prev.yaw = this.yaw; this.prev.pitch = this.pitch; this.prev.roll = this.roll;
  }
}
