/** Klibin üstüne binen canlılık: ivmeye yatış, yana adım, iniş çöküşü, yokuşa yaslanış, bakış. */
import { clamp, ease, lerp, smooth, Spring, wrap } from '../maths';
import type { Flight } from './flight';
import type { Skeleton } from './skeleton';

/** Hız takipçisi ile gerçek hızın farkı (m/s) yatışa çevrilir: kalkışta öne, frende geriye, dönüşte içe. */
const CHASE = 5.5, LEAN = 0.046, LEAN_SIDE = 0.034, LEAN_MOST = 0.27, AIR_LEAN = 0.45;
/** Bacaklar gidiş yönüne en çok bu kadar döner; ötesinde geri geri yürünür. */
const STRAFE_MOST = 1.25, BACKWARD = 1.85, STRAFE_RATE = 11, UNTWIST = 0.9;
/** Yana ve geri adım: gidiş yönü bakıştan bu kadar (rad) ayrılınca başlar, bu hızda (m/s) yerini kalçadan dönen koşuya bırakır. */
const FOOTWORK = { from: 0.3, full: 0.85, slow: 3.6, fast: 4.8, rate: 10 };
/** İniş: bu hızdan (m/s) sonra dizler, sonuna doğru sırt da katılır. */
const FALL_FROM = 4, FALL_FULL = 17, SINK = 0.17, BOW = 0.34;
const SLOPE_LEAN = 0.42, SLOPE_MOST = 0.24, SLOPE_RATE = 6;
/** Bakış payları: göğüs, boyun, baş; `most` bakışın sınırı, `lost` arkada kalan hedefin bırakıldığı açı. */
const LOOK = { chest: 0.16, neck: 0.30, head: 0.46, most: 1.25, lost: 2.35, up: 0.55, rate: 5.5, turn: 0.075, turnMost: 0.4 };
/** Uzun duruşta gözün çevrede gezinmesi: iki uyumsuz dalga, tekrarı duyulmaz. */
const WANDER = { after: 3.5, yaw: 0.42, pitch: 0.10, a: 0.43, b: 0.71 };

export interface PostureFacts {
  /** Kahramanın kendi ekseninde hız, m/s: x sağa, z geriye. */ side: number; back: number;
  /** rad/sn */ turn: number; ground: boolean; air: boolean;
  /** İleri yönde zemin eğimi (tanjant). */ grade: number;
  /** Dünyada bakılan yön eksi gövde yönü ve yukarı açı; null ise düz bakar. */ look: { yaw: number; pitch: number } | null;
  /** 0..1 bakışa verilen pay. */ heed: number;
  /** Yerinde durduğu süre, sn. */ still: number;
  time: number;
  /** 0..1 asada hız; havada asılıyken 0, atılırken 1; asada değilse null. */ glide: number | null;
}

export class Posture {
  /** Kökün ayak tabanı çevresinde yatışı, radyan. */ leanX = 0;
  leanZ = 0;
  /** Bacakların gövdeye göre dönüşü; geri adımda klip tersten oynar. */ strafe = 0;
  reversed = false;
  /** 0..1 yana ve geri adım kliplerinin payı; kalça o kadar az döner. */ footwork = 0;
  /** Bütün gövdenin klibi oynuyor (dönüş, takla, kalkış): bacaklar ve bakış ona karışmaz. */ steady = false;
  /** Kalçanın fazladan çöküşü, m. */ sink = 0;
  private vx = 0;
  private vz = 0;
  private braked = 0;
  private grade = 0;
  private yaw = 0;
  private pitch = 0;
  /** Bakılan yerin yükselişi, rad; yay buna kalkar. */ sight = 0;
  private lead = 0;
  private readonly weight = new Spring(0, 2.5, 0.72);
  /** Uçuşun ve ağır vuruşun duruşu; klibin ve yürüyüş eklerinin üstüne yazar. */ flight: Flight | null = null;

  reset(f: PostureFacts): void {
    this.vx = f.side; this.vz = f.back; this.leanX = this.leanZ = this.strafe = this.footwork = this.sink = this.yaw = this.pitch = this.lead = 0;
    this.grade = f.grade; this.weight.set(0); this.reversed = false;
  }
  /** Yere iniş; `speed` düşüş hızı, m/s. */
  land(speed: number): void { this.weight.velocity += 21 * smooth(FALL_FROM, FALL_FULL, speed); }

  update(dt: number, f: PostureFacts): void {
    const chase = ease(CHASE, dt), share = f.ground ? 1 : f.air ? AIR_LEAN : 0;
    // gövde dönünce takipçi de döner; yoksa keskin dönüş yanlış yöne yatırır
    const c = Math.cos(f.turn * dt), s = Math.sin(f.turn * dt), x = this.vx * c - this.vz * s; this.vz = this.vx * s + this.vz * c; this.vx = x;
    this.vx = lerp(this.vx, f.side, chase); this.vz = lerp(this.vz, f.back, chase);
    this.braked = f.back - this.vz;
    this.grade = lerp(this.grade, f.ground ? clamp(f.grade * SLOPE_LEAN, -SLOPE_MOST, SLOPE_MOST) : 0, ease(SLOPE_RATE, dt));
    this.leanX = clamp((f.back - this.vz) * LEAN, -LEAN_MOST, LEAN_MOST) * share - this.grade * smooth(0.5, 4, Math.hypot(f.side, f.back));
    this.leanZ = clamp((this.vx - f.side) * LEAN_SIDE, -LEAN_MOST, LEAN_MOST) * share;
    this.sink = this.weight.step(0, dt);
    this.steer(dt, f); this.gaze(dt, f);
  }

  private steer(dt: number, f: PostureFacts): void {
    const speed = Math.hypot(f.side, f.back); let want = 0, step = 0;
    if (f.ground && !this.steady && speed > 0.4) {
      want = Math.atan2(-f.side, -f.back); step = smooth(FOOTWORK.from, FOOTWORK.full, Math.abs(want)) * (1 - smooth(FOOTWORK.slow, FOOTWORK.fast, speed));
      this.reversed = step < 0.5 && Math.abs(want) > (this.reversed ? BACKWARD - 0.25 : BACKWARD);
      if (this.reversed) want = wrap(want - Math.PI);
    } else this.reversed = false;
    this.footwork = lerp(this.footwork, step, ease(FOOTWORK.rate, dt));
    this.strafe = lerp(this.strafe, clamp(want, -STRAFE_MOST, STRAFE_MOST) * (1 - step), ease(STRAFE_RATE, dt));
  }

  private gaze(dt: number, f: PostureFacts): void {
    const roam = f.look ? smooth(WANDER.after, WANDER.after + 2, f.still) : 0; let yaw = 0, pitch = 0;
    if (f.look) {
      const heed = f.heed * (1 - smooth(LOOK.most + 0.35, LOOK.lost, Math.abs(f.look.yaw)));
      yaw = clamp(f.look.yaw, -LOOK.most, LOOK.most) * heed; pitch = clamp(f.look.pitch, -LOOK.up, LOOK.up) * heed;
      yaw += roam * f.heed * WANDER.yaw * Math.sin(f.time * WANDER.a) * Math.sin(f.time * WANDER.b + 1.3); pitch += roam * f.heed * WANDER.pitch * Math.sin(f.time * WANDER.b);
    }
    this.sight = f.look ? clamp(f.look.pitch, -LOOK.up, LOOK.up) : 0;
    const k = ease(LOOK.rate, dt);
    this.yaw = lerp(this.yaw, yaw, k); this.pitch = lerp(this.pitch, pitch, k);
    // baş dönüşe gövdeden önce girer
    this.lead = lerp(this.lead, f.ground ? clamp(f.turn * LOOK.turn, -LOOK.turnMost, LOOK.turnMost) : 0, ease(9, dt));
  }

  apply(body: Skeleton): void {
    const { strafe, yaw, pitch, lead } = this, bow = -BOW * Math.max(0, this.sink);
    if (strafe) { body.turn('hips', 0, strafe, 0); body.turn('spine', 0, -strafe * UNTWIST * 0.6, 0); body.turn('chest', 0, -strafe * UNTWIST * 0.4, 0); }
    this.flight?.apply(body);
    // baş, gövdenin yatışını yarıya kadar karşılar: gözler ufukta kalır
    body.turn('spine', bow * 0.5, 0, 0);
    body.turn('chest', bow * 0.5 + pitch * LOOK.chest, yaw * LOOK.chest + lead * 0.3, this.leanZ * 0.25);
    body.turn('neck', pitch * LOOK.neck - bow * 0.4 - this.leanX * 0.3, yaw * LOOK.neck + lead * 0.35, -this.leanZ * 0.4);
    body.turn('head', pitch * LOOK.head - bow * 0.4 - this.leanX * 0.35, yaw * LOOK.head + lead * 0.35, -this.leanZ * 0.4);
  }
  /** Takipçinin ne kadar altına yavaşladı, m/s. */
  get slowing(): number { return this.braked; }
  /** Çöküş metre olarak; yay geri teperken gövde hafifçe uzar. */
  get drop(): number { return clamp(this.sink, -0.12, 1) * SINK; }
}
