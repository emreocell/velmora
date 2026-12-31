/** Atın bedeni: ağırlık, geniş dönüş, eğim, sıçrayış ve süzülme. Yalnız sabit adımla ilerler, çizimi bilmez. */
import { Vector3 } from 'three';
import { clamp, ease, lerp, lerpAngle, smooth, toward, wrap } from '../maths';
import { BODY } from '../tuning';
import { BOLT, FEELER, GALLOP as G, GLIDE_LEAP, POWERS, SKIRT, STAGGER, TIERS, type SteedStage } from './tuning';

export interface Reins { moveX: number; moveY: number; yaw: number; hurry: boolean; jump: boolean; jumpHeld: boolean }
/** Atın dünyadan bildiği her şey. */
export interface Track {
  /** `y` yüksekliğindeki atın altındaki katı zemin; suyu saymaz. */ floorAt(x: number, z: number, y: number): number;
  /** Su yüzeyi; su yoksa -Infinity. Donmuş su zemindir. */ waterAt(x: number, z: number): number;
  pushOut(pos: Vector3, vel: Vector3, radius?: number): boolean;
  /** Işının engele uzaklığı; yoksa `max`. */ sweep(from: Vector3, dir: Vector3, max: number, radius: number): number;
  /** Çizili yol. */ road?(x: number, z: number): boolean;
  /** Yamacın normali; yapının, buzun, suyun ve yolun üstü düzdür. */ slopeAt?(x: number, z: number, y: number, out: Vector3): Vector3;
}
export interface GallopEvents { leap(): void; land(speed: number): void; glide(on: boolean): void }

const wish = new Vector3(), from = new Vector3(), dir = new Vector3(), before = new Vector3(), nose = new Vector3(), slope = new Vector3();
const intended = new Vector3(), probe = new Vector3(), scratch = new Vector3();
const BACK_STEP = 1.8, TOUCH = 0.95, TOLERANCE = 1e-5;

export class Gallop {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  yaw = 0;
  /** Gövdenin eğime uyan yatışı; burun yukarı artı. */ pitch = 0;
  speed = 0;
  /** Dönüş hızı, rad/s; sola artı. */ turn = 0;
  airborne = false;
  /** Süzülmede kalan süre, sn. */ glideLeft = 0;
  gliding = false;
  stage: SteedStage = 1;
  /** 0..1 suya gömülme. */ wet = 0;
  /** Suyun üstünde koşuyor. */ onWater = false;
  /** Sendelemenin kalanı, sn. */ reel = 0;
  /** Işık atılmasının kalanı ve yeniden atılabilmesi için gereken, sn. */ bolt = 0;
  boltWait = 0;
  /** 0..1 yolun verdiği pay. */ private paved = 0;
  readonly prev = { pos: new Vector3(), yaw: 0, pitch: 0 };
  /** Çok dik yamaçta ayağı kaydı; kayış hızı. */ slipping = false;
  private readonly slip = new Vector3();
  /** Engelin dolaşıldığı yan (sola artı), 0 ise yol açık; istenen yönden sapış, rad. */ private aside = 0;
  private astray = 0;
  /** Son dolaştığı yan ve bırakalı geçen süre, sn. */ private lastSide = 0;
  private since = Infinity;
  /** Dolaşırken yerinde saydığı süre, sn. */ private jammed = 0;
  /** Geriden gelen iz: titreyip yerinde sayan atın buna uzaklığı açılmaz. */ private readonly trail = new Vector3();
  private dodge = 0;
  private slowed = 0;

  constructor(private readonly track: Track, private readonly events: GallopEvents) {}

  place(x: number, y: number, z: number, yaw: number): void {
    this.pos.set(x, y, z); this.trail.copy(this.pos); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = this.speed = this.turn = this.wet = this.reel = this.dodge = this.slowed = this.glideLeft = this.bolt = this.boltWait = this.paved = 0;
    this.airborne = this.gliding = this.onWater = this.slipping = false;
    this.slip.set(0, 0, 0); this.aside = this.astray = this.lastSide = this.jammed = 0;
    this.remember();
  }
  remember(): void { this.prev.pos.copy(this.pos); this.prev.yaw = this.yaw; this.prev.pitch = this.pitch; }
  get top(): number { return TIERS.gallop[this.stage - 1]!; }
  /** Hızlanırken gövde geriden gelir. Adım yalnız ileri doğru alınan yolu izler. */
  get strideSpeed(): number { return Math.max(0, -this.vel.x * Math.sin(this.yaw) - this.vel.z * Math.cos(this.yaw)); }

  step(dt: number, it: Reins): void {
    this.remember();
    this.reel = Math.max(0, this.reel - dt); this.bolt = Math.max(0, this.bolt - dt); this.boltWait = Math.max(0, this.boltWait - dt);
    const sin = Math.sin(it.yaw), cos = Math.cos(it.yaw), back = it.moveY < -0.5 && Math.abs(it.moveX) < 0.4;
    wish.set(cos * it.moveX - sin * it.moveY, 0, -sin * it.moveX - cos * it.moveY);
    const want = Math.min(1, wish.length());
    this.skirt(dt, want);
    this.feel(dt);
    this.steer(dt, want, back);
    this.pace(dt, want, back, it.hurry);
    if (it.jump && !this.airborne && !(this.slipping && this.climb() > 0)) this.leap(1);
    this.move(dt, it.jumpHeld, back);
  }

  /** Işık atılması: dörtnalın üstüne bir an çıkar. Beklemesi dolmadıysa olmaz. */
  dart(): boolean {
    if (this.stage < POWERS.bolt || this.boltWait > 0 || this.wet > 0.3) return false;
    this.bolt = BOLT.seconds; this.boltWait = BOLT.seconds + BOLT.wait;
    return true;
  }

  /** Vuruşta hızını yitirir, bir an sendeler. */
  stagger(): void { this.speed *= STAGGER.keep; this.vel.x *= STAGGER.keep; this.vel.z *= STAGGER.keep; this.reel = STAGGER.seconds; }

  leap(share: number): void {
    this.airborne = true; this.onWater = false;
    this.vel.y = TIERS.leap[this.stage - 1]! * share;
    this.glideLeft = this.stage >= POWERS.glide ? GLIDE_LEAP.seconds : 0;
    this.events.leap();
  }

  /** Geniş dönüş: hızlandıkça yay büyür, ağır gövde isteğe geç uyar. */
  private steer(dt: number, want: number, back: boolean): void {
    const most = lerp(G.turnSlow, G.turnFast, smooth(2, G.turnWide, this.speed)) * (this.airborne ? 0.45 : this.aside ? SKIRT.quick : 1);
    const gap = want > 0.05 && !(back && this.speed < 1) ? wrap(Math.atan2(-wish.x, -wish.z) - this.yaw) : 0;
    // Engelden kaçarken dizgin gevşer; yoksa istenen yön atı ağaca geri çeker.
    const free = clamp(gap * G.turnGain, -most, most) * (1 - Math.abs(this.dodge)) + this.dodge * FEELER.swerve;
    this.turn = lerp(this.turn, free, ease(G.turnLag, dt));
    this.yaw = wrap(this.yaw + this.turn * dt);
  }

  private pace(dt: number, want: number, back: boolean, hurry: boolean): void {
    if (this.bolt > 0 && !back && !this.slipping) { this.speed = lerp(this.speed, BOLT.speed * (1 - this.slowed * FEELER.slow), ease(9, dt)); return; }
    if (this.airborne) return;
    this.paved = lerp(this.paved, this.track.road?.(this.pos.x, this.pos.z) ? 1 : 0, ease(G.roadRate, dt));
    const tier = this.stage - 1, slope = this.climb(), sure = this.stage >= POWERS.sureFoot, steep = lerp(G.steep, G.roadSteep, this.paved), stop = lerp(G.stop, G.roadStop, this.paved);
    const facing = want > 0.05 ? Math.cos(wrap(Math.atan2(-wish.x, -wish.z) - this.yaw)) : 1;
    let top = want < 0.05 ? 0 : (hurry ? TIERS.gallop[tier]! : TIERS.canter[tier]!) * want * lerp(0.4, 1, smooth(-0.3, 0.6, facing));
    if (hurry) top *= lerp(1, G.road, this.paved);
    if (slope > 0) top *= (sure ? 1 : 1 - G.uphill * smooth(0.08, steep, slope)) * (1 - smooth(steep, stop, slope));
    top *= (1 - this.wet * (1 - G.swimPace)) * (1 - this.slowed * FEELER.slow) * (1 - G.turnCost * Math.min(1, Math.abs(this.turn)));
    if (this.reel > 0) top *= STAGGER.keep;
    const braking = back && this.speed > 1;
    if (back) top = 0;
    const rate = top > this.speed ? lerp(G.gain, G.gainAtTop, smooth(0.35, 1, this.speed / Math.max(1, top))) : braking || facing < -0.3 ? G.brake : G.coast + this.wet * 5 + (slope > steep ? this.slipping ? G.scrabble : G.brake : 0);
    this.speed = toward(this.speed, top, rate * dt);
  }

  /** Açıkta geri tuşu frendir. Duvara dayanmışsa durduktan sonra adımla geri çıkar. */
  private retreat(): boolean {
    const { x, y, z } = this.pos;
    scratch.setScalar(0);
    if (this.track.pushOut(probe.copy(this.pos), scratch, TOUCH)) return true;
    probe.set(x - Math.sin(this.yaw) * SKIRT.nose, y, z - Math.cos(this.yaw) * SKIRT.nose);
    return this.track.pushOut(probe, scratch, TOUCH);
  }

  private move(dt: number, held: boolean, back: boolean): void {
    const { pos, vel, track } = this, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), k = ease(this.airborne ? 1.4 : lerp(G.grip, G.gripFast, smooth(4, G.gripWide, this.speed)), dt);
    const pace = back && !this.airborne && !this.speed && this.retreat() ? -BACK_STEP : this.speed;
    vel.x = lerp(vel.x, -sin * pace, k); vel.z = lerp(vel.z, -cos * pace, k);
    if (this.airborne) this.fall(dt, held);
    this.slide(dt);
    pos.addScaledVector(vel, dt).addScaledVector(this.slip, dt);
    before.copy(vel); intended.copy(pos);
    let hit = track.pushOut(pos, vel);
    nose.set(pos.x - sin * SKIRT.nose, pos.y, pos.z - cos * SKIRT.nose);
    if (track.pushOut(nose, vel)) { hit = true; pos.x = nose.x + sin * SKIRT.nose; pos.z = nose.z + cos * SKIRT.nose; }
    if (hit) {
      // Burnu kurtarmak eyeri öteki duvara itebilir. Önce biniciyi koru, boynu geçide çevir.
      probe.copy(pos);
      if (track.pushOut(probe, scratch.setScalar(0))) {
        pos.copy(probe);
        if (track.pushOut(probe, scratch)) {
          pos.copy(intended);
          track.pushOut(pos, vel, BODY.radius);
        }
        const dx = pos.x - nose.x, dz = pos.z - nose.z;
        if (dx * sin + dz * cos > TOLERANCE) this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), ease(SKIRT.rate, dt));
      }
      const lost = Math.hypot(before.x - vel.x, before.z - vel.z);
      this.speed = Math.max(0, this.speed - lost * 0.8);
      // Engelin yüzünde kalan hız, hangi yana kaydığını söyler.
      if (!this.aside && -sin * (before.x - vel.x) - cos * (before.z - vel.z) > SKIRT.felt * lost) this.aside = (this.since < SKIRT.recall && this.lastSide) || Math.sign(vel.z * before.x - vel.x * before.z) || 1;
    }
    this.stand(dt);
    this.tilt(dt);
  }

  /** 45°'den dik yamaç atı taşımaz: ayağı kayar, dibine dek iner. */
  private slide(dt: number): void {
    const { slip, pos, track } = this, S = G.slip, up = this.airborne || !track.slopeAt ? 1 : track.slopeAt(pos.x, pos.z, pos.y, slope).y;
    this.slipping = up < (this.slipping ? S.leave : S.enter);
    if (this.slipping) { const flat = Math.hypot(slope.x, slope.z); slip.x += (slope.x / flat) * S.pull * dt; slip.z += (slope.z / flat) * S.pull * dt; slip.clampLength(0, S.most); }
    else slip.multiplyScalar(1 - ease(S.fade, dt));
  }

  private fall(dt: number, held: boolean): void {
    const { vel } = this, was = this.gliding;
    this.gliding = held && this.glideLeft > 0 && vel.y < 0.5;
    if (this.gliding) {
      this.glideLeft -= dt;
      vel.y = lerp(vel.y, -GLIDE_LEAP.sink, ease(GLIDE_LEAP.catch, dt));
      this.speed = Math.max(this.speed, Math.min(this.top, this.speed * GLIDE_LEAP.pace));
    } else vel.y = Math.max(-G.terminal, vel.y - (vel.y > 0 ? G.gravity : G.fallGravity) * dt);
    if (was !== this.gliding) this.events.glide(this.gliding);
  }

  /** Bastığı yer: katı zemin, donmuş su ya da 4. basamaktan sonra suyun yüzü. */
  private groundAt(x: number, z: number): number {
    const { track } = this, floor = track.floorAt(x, z, this.pos.y), water = track.waterAt(x, z);
    if (water <= floor) return floor;
    return Math.max(floor, this.stage >= POWERS.waterRun ? water : water - G.swimDepth);
  }
  private stand(dt: number): void {
    const { pos, vel, track } = this, floor = this.groundAt(pos.x, pos.z), water = track.waterAt(pos.x, pos.z);
    this.onWater = !this.airborne && this.stage >= POWERS.waterRun && water > track.floorAt(pos.x, pos.z, pos.y) + 0.05;
    this.wet = this.airborne || this.onWater ? 0 : clamp((water - pos.y - G.wadeFrom) / (G.swimDepth - G.wadeFrom), 0, 1);
    if (this.airborne) {
      if (pos.y > floor || vel.y > 0) { pos.y = Math.max(pos.y, floor); return; }
      const hit = -vel.y;
      pos.y = floor; vel.y = 0; this.airborne = false;
      if (this.gliding) { this.gliding = false; this.events.glide(false); }
      this.events.land(hit);
      return;
    }
    if (pos.y - floor > G.snapDown) { this.airborne = true; this.glideLeft = this.stage >= POWERS.glide ? GLIDE_LEAP.seconds : 0; vel.y = clamp(vel.y, -4, 3); return; }
    // Taş ve basamak gövdeyi zıplatmaz; hızla değişen zemine yine de geç kalmaz.
    pos.y = Math.abs(floor - pos.y) < 0.02 ? floor : lerp(pos.y, floor, ease(G.follow + this.speed * 1.6, dt));
    vel.y = (pos.y - this.prev.pos.y) / dt;
  }
  private climb(): number {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), { x, z } = this.pos;
    return (this.groundAt(x - sin * G.half, z - cos * G.half) - this.groundAt(x + sin * G.half, z + cos * G.half)) / (2 * G.half);
  }
  private tilt(dt: number): void {
    const goal = this.airborne ? clamp(this.vel.y * 0.035, -0.28, 0.34) * (this.gliding ? 0.4 : 1) : clamp(Math.atan(this.climb()), -G.tiltMost, G.tiltMost);
    const reel = this.reel > 0 ? Math.sin((1 - this.reel / STAGGER.seconds) * Math.PI) * -STAGGER.pitch : 0;
    this.pitch = lerp(this.pitch, goal + reel, ease(this.airborne ? G.tiltAir : G.tiltRate, dt));
  }

  /** Engele dayandıysa isteği en az sapan açık yöne çevirir; istenen yön açılınca bırakır. */
  private skirt(dt: number, want: number): void {
    const { jam } = SKIRT;
    this.since += dt; this.trail.lerp(this.pos, ease(jam.trail, dt));
    this.jammed = want > 0.05 && this.pos.distanceTo(this.trail) < jam.still ? this.jammed + dt : Math.max(0, this.jammed - dt * 2);
    if (!this.aside) { this.astray = 0; return; }
    const yaw = Math.atan2(-wish.x, -wish.z);
    if (want < 0.05 || this.airborne || (this.jammed < jam.after && this.open(yaw))) { this.lastSide = this.aside; this.aside = this.since = 0; return; }
    let left = SKIRT.turn + Math.max(0, this.jammed - jam.after) * jam.widen, right = left;
    while (left < SKIRT.most && !this.open(yaw + left)) left += SKIRT.turn;
    while (right < SKIRT.most && !this.open(yaw - right)) right += SKIRT.turn;
    if (Math.min(left, right) >= SKIRT.most) this.jammed = 0;
    // Başladığı yanı ancak orası kapanınca bırakır; yoksa duvarın önünde gidip gelir.
    if ((this.aside > 0 ? left : right) >= SKIRT.most && Math.min(left, right) < SKIRT.most) this.aside = -this.aside;
    const goal = this.aside > 0 ? left : -right;
    this.astray = this.astray === 0 ? goal : lerp(this.astray, goal, ease(SKIRT.rate, dt));
    wish.set(-Math.sin(yaw + this.astray) * want, 0, -Math.cos(yaw + this.astray) * want);
  }
  /** O yönde göğsün ve dizin önü boş. */
  private open(yaw: number): boolean {
    const { radius, thin, low } = SKIRT; dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    // İnce ışın, kalın ışının payı içinde başladığı engeli yakalar.
    return this.clear(low + radius, radius) && this.clear(FEELER.high, radius) && this.clear(low + thin, thin) && this.clear(FEELER.high, thin);
  }
  private clear(high: number, wide: number): boolean { return this.track.sweep(from.copy(this.pos).setY(this.pos.y + high), dir, SKIRT.reach, wide) >= SKIRT.reach; }

  /** Bıyıklar: önünde alçak engel varsa atlar, yüksek varsa boş yana kıvrılır. */
  private feel(dt: number): void {
    let turn = 0, slow = 0;
    if (!this.airborne && !this.aside && this.speed > 1.5) {
      const F = FEELER, reach = Math.max(F.least, this.speed * F.ahead), body = this.ray(0, reach, F.radius), wide = this.ray(0, reach, F.berth);
      if (this.speed > F.from) this.hop();
      // Yanı başındaki duvar geniş ışını hep keser; o zaman yalnız gövdenin önü sayılır.
      // Geniş ışın duvarın payı içinden başlarsa duvarı görmez.
      const here = Math.min(body, wide < F.beside ? body : wide);
      if (!this.airborne && here < reach) {
        // Gövdenin önü açıksa böğürlerine bakar: tek yanı doluysa öbür yana açılır, iki yanı da doluysa geçittir, düz geçer.
        const clear = body >= reach, aside = (F.berth + F.radius) / 2, thick = (F.berth - F.radius) / 2;
        const left = clear ? this.ray(0, reach, thick, aside) : this.ray(F.spread, reach, F.berth);
        const right = clear ? this.ray(0, reach, thick, -aside) : this.ray(-F.spread, reach, F.berth), gate = clear && left < reach && right < reach;
        const side = left === right ? this.ray(F.glance, reach, F.radius) - this.ray(-F.glance, reach, F.radius) : left - right;
        if (!gate) turn = (Math.sign(side) || Math.sign(this.turn) || 1) * (F.firm + (1 - F.firm) * (1 - here / reach));
        slow = 1 - body / reach;
      }
    }
    this.dodge = lerp(this.dodge, turn, ease(turn ? 10 : 4, dt)); this.slowed = lerp(this.slowed, slow, ease(8, dt));
  }
  /** `aside` ışını gövdenin soluna kaydırır. */
  private ray(angle: number, reach: number, radius: number, aside = 0): number {
    const yaw = this.yaw + angle, sin = Math.sin(yaw), cos = Math.cos(yaw), { x, y, z } = this.pos;
    return this.track.sweep(from.set(x - cos * aside, y + FEELER.high, z + sin * aside), dir.set(-sin, 0, -cos), reach, radius);
  }
  private hop(): void {
    const F = FEELER, sin = -Math.sin(this.yaw), cos = -Math.cos(this.yaw), { pos } = this, reach = F.leapAt * this.speed + 0.9;
    const wall = this.track.sweep(from.set(pos.x, pos.y + F.low + 0.12, pos.z), dir.set(sin, 0, cos), reach, 0.1);
    if (wall >= reach) return;
    // Engelin arkası boş ve üstü alçaksa atlanır; yüksekse `feel` yana kıvırır.
    const top = this.track.sweep(from.set(pos.x, pos.y + F.tall, pos.z), dir, reach + 1.2, 0.2);
    if (top < reach + 1.2) return;
    const beyond = this.groundAt(pos.x + sin * (wall + 2.4), pos.z + cos * (wall + 2.4));
    if (pos.y - beyond > F.drop) return;
    this.leap(this.stage === 1 ? 1 : 0.82);
  }

  viewPosition(alpha: number, out: Vector3): Vector3 { return out.lerpVectors(this.prev.pos, this.pos, alpha); }
  viewYaw(alpha: number): number { return lerpAngle(this.prev.yaw, this.yaw, alpha); }
  viewPitch(alpha: number): number { return lerp(this.prev.pitch, this.pitch, alpha); }
}
