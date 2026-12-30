/** Uçan ve ağır vuran beden: hareketin hâlinden duruş karışımı seçer, gövdeyi uçuş yönüne yatırır, dönüşü gecikmeyle izletir. */
import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import type { BodyView } from '../figure';
import { clamp, ease, lerp, smooth, Spring, wrap } from '../maths';
import { FLIGHT, strikeOf, STRIKES, type StrikeName } from './flightPoses';
import { Puppet } from './puppet';
import type { Skeleton } from './skeleton';

/** Duruşun bedene giriş ve bırakılış hızı, 1/sn. */
const IN = 16, OUT = 8, STRIKE_IN = 24, STRIKE_OUT = 9, ACT_RATE = 14;
/** Asılı duruş, süzülme ve ok gibi hız arasındaki geçiş hızları, m/s. */
const HOVER = [3.5, 10] as const, ARROW = [18, 27] as const;
/** İvme eşikleri, m/s²: fren ve patlama duruşu. */
const BRAKING = [5, 15] as const, SURGING = [7, 18] as const, SENSE = 11;
const LAUNCH = { hold: 0.34, gone: 0.85 } as const, SURGE_SHARE = 0.92;
/** Yatış açısı (rad), dalış ve tırmanış eğimi, akımın kaldırışı (m/s). */
const BANK = [0.16, 0.72] as const, DIVE = [0.38, 0.8] as const, CLIMB = [0.24, 0.6] as const, SOAR = [4, 9] as const;
/** Süzülüş kolları bu hızlar arasında açar, m/s; azalan soluk duruşu en çok bu kadar çökertir. */
const SAILING = [2, 5] as const, SAG_SHARE = 0.6;
/** Gövdenin dönüşü izleyen yayı [sıklık, sönüm], sınırı ve omurgaya yayılan payı. */
const TRAIL = { feel: [1.5, 0.52] as const, most: 0.55, bend: 0.5, legs: 0.7 };
/** Hızla kolların ve bacakların titremesi; havada asılıyken soluk ve salınım. */
const FLUTTER = { arm: 0.045, leg: 0.05, a: 17.3, b: 11.9 }, DRIFT = { arm: 0.09, leg: 0.12, rate: 1.7 };
/** Süzülürken uçurtma gibi dengelenme; tükenince asanın altında sarkaç gibi sallanma (rad ve uzuv payı). */
const BALANCE = { roll: 0.07, nod: 0.035, arm: 0.13, a: 1.15, b: 0.71 }, SWING = { roll: 0.13, nod: 0.09, leg: 0.24, lag: 0.7, rate: 2.5 };
const UPRIGHT_ROLL = 0.35;

export class Flight {
  private puppet: Puppet | null = null;
  private view: BodyView | null = null;
  private weight = 0;
  private upper = 1;
  private strike: StrikeName | null = null;
  private strikeAge = 0;
  private strikeShare = 0;
  /** Son vuruş uçuşun eğimini koruyordu. */ private kept = false;
  private lastSpeed = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private push = 0;
  private fresh = true;
  private readonly lag = new Spring(0, ...TRAIL.feel);
  private readonly dip = new Spring(0, ...TRAIL.feel);

  constructor(private readonly root: Object3D, private readonly armed: () => boolean) {}

  /** Yüklü vuruşun ya da dalışın duruşunu başlatır; yayan da havada da çalışır. */
  begin(name: StrikeName | null): void { this.strike = name; this.strikeAge = 0; if (name) this.kept = strikeOf(name).along ?? false; }
  get striking(): boolean { return this.strike !== null; }
  reset(v: BodyView): void {
    this.view = v; this.fresh = true; this.weight = v.anim.state === 'ride' ? 1 : 0; this.strike = null; this.strikeShare = this.push = 0; this.upper = 1;
    this.lastSpeed = v.speed; this.lastYaw = v.yaw; this.lastPitch = v.pitch; this.lag.set(0); this.dip.set(0);
  }

  update(dt: number, v: BodyView): void {
    this.puppet?.release();
    this.view = v;
    const riding = v.anim.state === 'ride', busy = riding && v.anim.act !== null && !this.strike;
    if (this.strike && (this.strikeAge += dt) >= STRIKES[this.strike].length) this.strike = null;
    this.strikeShare = lerp(this.strikeShare, this.strike ? 1 : 0, ease(this.strike ? STRIKE_IN : STRIKE_OUT, dt));
    this.weight = lerp(this.weight, riding ? 1 : 0, ease(riding ? IN : OUT, dt));
    this.upper = lerp(this.upper, busy ? 0 : 1, ease(ACT_RATE, dt));
    if (dt > 0) this.push = lerp(this.push, clamp((v.speed - this.lastSpeed) / dt, -40, 40), ease(SENSE, dt));
    this.lag.value = clamp(this.lag.value - wrap(v.yaw - this.lastYaw), -TRAIL.most, TRAIL.most); this.lag.step(0, dt);
    this.dip.value = clamp(this.dip.value - (v.pitch - this.lastPitch), -TRAIL.most, TRAIL.most); this.dip.step(0, dt);
    this.lastSpeed = v.speed; this.lastYaw = v.yaw; this.lastPitch = v.pitch;
    if (!this.puppet || this.share < 1e-3) return;
    this.choose(v);
    this.liven(v);
    this.puppet.chase(dt, this.strike ? ease(STRIKES[this.strike].snap, dt) : v.spin > 0 ? ease(12, dt) : 0);
    if (this.fresh) { this.puppet.snap(); this.puppet.chase(0); this.fresh = false; }
  }
  private get share(): number { return Math.max(this.weight, this.strikeShare); }

  private choose(v: BodyView): void {
    const { mix } = this.puppet!, { speed, pitch, roll, spin } = v, flying = smooth(...HOVER, speed);
    if (this.strike) {
      const { keys } = STRIKES[this.strike]; let pose = keys[0]!.pose; for (const k of keys) if (this.strikeAge >= k.at) pose = k.pose;
      mix.start(pose);
      return;
    }
    const { sail = 0, sag = 0, weary = 0, flare = 0 } = v, soaring = smooth(...SOAR, v.velocity.y - Math.sin(pitch) * speed) * smooth(0.4, 0.9, v.anim.age);
    mix.start(FLIGHT.hover);
    mix.over(FLIGHT.glide, flying);
    mix.over(FLIGHT.arrow, smooth(...ARROW, speed));
    mix.over(FLIGHT.climb, smooth(...CLIMB, pitch) * flying);
    mix.over(FLIGHT.sail, sail * smooth(...SAILING, speed));
    mix.over(FLIGHT.sag, sag * SAG_SHARE);
    mix.over(roll > 0 ? FLIGHT.left : FLIGHT.right, smooth(...BANK, Math.abs(roll)) * flying);
    mix.over(FLIGHT.dive, smooth(...DIVE, -pitch) * flying);
    mix.over(FLIGHT.surge, smooth(...SURGING, this.push) * SURGE_SHARE * smooth(LAUNCH.gone, LAUNCH.gone + 0.3, v.anim.age));
    mix.over(FLIGHT.soar, soaring);
    mix.over(FLIGHT.brake, smooth(...BRAKING, -this.push) * smooth(0.2, 0.5, v.anim.age));
    mix.over(FLIGHT.weary, weary);
    mix.over(FLIGHT.flare, flare);
    mix.over(FLIGHT.poised, 1 - this.upper);
    mix.over(FLIGHT.launch, 1 - smooth(LAUNCH.hold, LAUNCH.gone, v.anim.age));
    mix.over(FLIGHT.barrel, spin > 0 ? smooth(0, 0.14, spin) * (1 - smooth(0.66, 0.95, spin)) : 0);
  }

  /** Hiçbir uzuv donmaz: rüzgâr titretir, dönüş omurgayı büker, bacaklar geriden gelir. */
  private liven(v: BodyView): void {
    const { goal } = this.puppet!.mix, fast = smooth(8, 30, v.speed), still = 1 - smooth(...HOVER, v.speed), t = v.time;
    const arm = FLUTTER.arm * fast, leg = FLUTTER.leg * fast, calm = DRIFT.arm * still, sway = this.lag.value;
    if (this.strike) { goal.foreL[1] += 0.02 * Math.sin(t * FLUTTER.b); return; }
    goal.foreR[2] += arm * Math.sin(t * FLUTTER.a) + calm * Math.sin(t * DRIFT.rate); goal.armR[1] += calm * Math.sin(t * DRIFT.rate - 0.6);
    goal.foreL[2] += arm * Math.sin(t * FLUTTER.b + 1.4) + calm * Math.sin(t * DRIFT.rate * 0.83 + 2); goal.armL[1] += calm * Math.sin(t * DRIFT.rate * 0.83 + 1.2);
    goal.shinR[2] += leg * Math.sin(t * FLUTTER.b * 0.8) + DRIFT.leg * still * Math.sin(t * DRIFT.rate * 0.7); goal.shinL[2] += leg * Math.sin(t * FLUTTER.b * 0.8 + 2.4) + DRIFT.leg * still * Math.sin(t * DRIFT.rate * 0.7 + 1.9);
    this.hang(v);
    goal.spine[2] -= sway * TRAIL.bend; goal.chest[2] -= sway * TRAIL.bend;
    for (const limb of [goal.legR, goal.legL, goal.shinR, goal.shinL]) { limb[0] += sway * TRAIL.legs; limb[2] += this.dip.value * TRAIL.legs; }
  }

  /** Kanatla denge ve asanın altında salınım: ikisi de iki ayrı sıklıkla yürür, kendini yinelemez. */
  private hang(v: BodyView): void {
    const { goal } = this.puppet!.mix, t = v.time, calm = 1 - (v.flare ?? 0), weary = (v.weary ?? 0) * calm, sail = (v.sail ?? 0) * calm * (1 - weary);
    const tip = Math.sin(t * BALANCE.a) + 0.5 * Math.sin(t * BALANCE.b * 2.7 + 1), swing = Math.sin(t * SWING.rate), late = Math.sin(t * SWING.rate - SWING.lag), kick = Math.sin(t * SWING.rate * 0.62 + 1);
    goal.body[2] += sail * BALANCE.roll * tip + weary * SWING.roll * swing;
    goal.body[0] += sail * BALANCE.nod * Math.sin(t * BALANCE.b * 2) + weary * SWING.nod * kick;
    goal.armR[2] -= sail * BALANCE.arm * tip; goal.foreR[2] -= sail * BALANCE.arm * tip; goal.armL[2] += sail * BALANCE.arm * tip; goal.foreL[2] += sail * BALANCE.arm * tip;
    const side = weary * SWING.leg * 0.6 * late, right = side + weary * SWING.leg * 0.7 * kick, left = side - weary * SWING.leg * 0.7 * kick;
    goal.legR[0] += side; goal.shinR[0] += side; goal.legR[2] += right; goal.shinR[2] += right * 1.3;
    goal.legL[0] += side; goal.shinL[0] += side; goal.legL[2] += left; goal.shinL[2] += left * 1.3;
  }

  apply(body: Skeleton): void {
    const v = this.view, w = this.share; if (!v) return;
    if (!this.puppet) { this.puppet = new Puppet(body); if (this.weight > 0) { this.choose(v); this.puppet.snap(); this.puppet.chase(0); } }
    const flyer = this.root.parent, heading = flyer?.parent; if (!flyer || !heading) return;
    // Asa koltuğu için yana dönen kök geri alınır: kahraman gittiği yöne bakar.
    placed.copy(heading.quaternion).multiply(flyer.quaternion);
    const { hips } = body.bone, seat = wrap(heading.rotation.y - v.yaw);
    inverse.copy(placed).invert();
    if (Math.abs(seat) > 1e-3) hips.quaternion.premultiply(placed).premultiply(turn.setFromAxisAngle(UP, -seat)).premultiply(inverse);
    if (w < 1e-3) return;
    const { now } = this.puppet, still = 1 - smooth(...HOVER, v.speed), spun = v.spin > 0 ? smooth(0, 1, v.spin) * Math.PI * 2 * -v.spinSide : 0, along = this.strikeShare > 0.5 && !(this.strike ? strikeOf(this.strike).along : this.kept) ? 0 : 1;
    want.setFromAxisAngle(UP, v.yaw + this.lag.value * along);
    want.multiply(turn.setFromAxisAngle(SIDE, (v.pitch + this.dip.value * 0.6) * lerp(1, 0.4, still) * along));
    want.multiply(turn.setFromAxisAngle(FRONT, (clamp(v.roll, -Math.PI, Math.PI) * lerp(1, UPRIGHT_ROLL, still) + spun) * along));
    want.multiply(turn.setFromEuler(angles.set(now.body[0], now.body[1], now.body[2], 'YXZ')));
    hips.quaternion.slerp(want.premultiply(inverse), w);
    this.puppet.apply(w, this.strikeShare > 0.5 ? 1 : this.upper, this.armed());
  }
}
const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), FRONT = new Vector3(0, 0, 1);
const placed = new Quaternion(), inverse = new Quaternion(), want = new Quaternion(), turn = new Quaternion(), angles = new Euler();
