import * as T from 'three';
import type { Damage } from '../../contracts';
import { Guardian, smooth, wrap } from '../koruyucu/encounter';
import { BREATH, PAW, SWOOP, VOLLEYS } from './moves';
import { BEATS, POSES } from './poses';

/** Dinlenmede uçuş yüksekliği, uçan oyuncunun altındaki pay, sınırlar m. */
const SKY = { cruise: 6.5, under: 7, low: 5, high: 18 };

/** Son Koruyucu'nun bedeni: kanat çırpışı, boyun ve bakış, uçuş yüksekliği, yere oturan pençeler. */
export abstract class DragonBody extends Guardian {
  readonly model = 'last-guardian';
  readonly height = 21;
  readonly radius = 9;
  protected override readonly girth = 1.2;
  protected readonly poses = POSES;
  protected readonly beats = BEATS;
  protected readonly gait = { near: 10, far: 16, speed: 4.4, side: 0.6, turn: 1.7, leash: 26 };
  protected readonly pivot = 6;
  protected left = false;
  protected aloft = false;
  protected lift = 0;
  protected flap = 0;
  /** Süpüren soluğun ve kuyruğun yönü. */ protected swing = 1;
  protected readonly tip = new T.Vector3();
  protected readonly paw = new T.Vector3();

  arrive(height: number): void { this.aloft = true; this.lift = height; }
  protected recoil(d: Damage, k: number): void {
    const side = Math.sin(this.yaw) * d.dir.z - Math.cos(this.yaw) * d.dir.x;
    this.rig.kick('gogus', 0.8 * k, 0.9 * side * k, 0.8 * side * k);
    this.rig.kick('boyun1', 1.4 * k, 1.5 * side * k);
    this.rig.kick('boyun3', 1.5 * k, 1.8 * side * k);
    this.rig.kick('bas', -1.8 * k, 2.6 * side * k, 1.6 * side * k);
    this.rig.kick('kanat', 0, 0, 0.9 * k);
  }
  protected place(dt: number): void {
    const { move: m, since } = this, g = this.ground(), p = this.player?.position;
    let want = this.aloft ? (this.flying && p ? T.MathUtils.clamp(p.y - g - SKY.under, SKY.low, SKY.high) : SKY.cruise) + 0.7 * Math.sin(this.time * 1.4) : 0, rate = this.aloft ? 1.7 : this.clip === 'stagger' ? 7 : 3.2;
    if (m?.name === 'swoop') { const low = Math.max(SWOOP.low, this.target.y - g - 9); want = since < SWOOP.from ? SWOOP.high : since < 0.1 ? low : SKY.cruise; rate = since < SWOOP.from ? 2.6 : since < 0.1 ? 7 : 2.4; }
    const was = this.lift;
    this.lift = dt > 0 ? T.MathUtils.damp(this.lift, want, rate, dt) : this.lift;
    if (was > 0.7 && this.lift <= 0.7 && !this.aloft) { this.burst.slam(this.position, 6, 0.4); this.ctx.cameraFx.shake(0.4, 0.4); }
    this.position.y = g + this.lift;
  }
  protected animate(dt: number): void {
    const { rig, time: t, clip, player: p, move: m, since } = this, rest = this.calm, breath = Math.sin(t * (1.5 - 0.6 * rest)), air = smooth(this.lift, 0.3, 2.4), live = 1 - 0.8 * rest;
    this.flap += dt * (m ? 5.2 : 3.6);
    const glide = m?.name === 'swoop' && since > SWOOP.from ? 0.12 : 1, beat = air * glide * 0.55, s = Math.sin(this.flap);
    rig.lay('kanat', 0.14 * beat * Math.cos(this.flap), 0, beat * s + 0.03 * breath);
    rig.lay('dirsek', 0, 0, beat * 0.5 * Math.sin(this.flap - 0.7) + 0.02 * breath);
    for (let i = 0; i < 4; i++) rig.lay(`parmak${i}`, (0.12 + 0.05 * i) * beat * Math.sin(this.flap - 1.2) + 0.02 * live * Math.sin(t * 1.9 + i), 0, beat * 0.55 * Math.sin(this.flap - 1.3 - 0.12 * i));
    rig.lay('gogus', 0.022 * breath - 0.07 * beat * s);
    rig.lay('govde', 0.05 * beat * s);
    rig.lay('boyun1', 0.02 * breath + 0.05 * beat * s, 0.05 * live * Math.sin(t * 0.55));
    rig.lay('boyun2', 0.02 * Math.sin(t * 1.5 - 0.6) + 0.05 * beat * s, 0.05 * live * Math.sin(t * 0.55 - 0.5));
    rig.lay('kuyruk1', 0.04 * Math.sin(t * 1.1) * live, 0.10 * Math.sin(t * 0.8) * live);
    rig.lay('kuyruk2', 0.05 * Math.sin(t * 1.1 - 0.7) * live, 0.14 * Math.sin(t * 0.8 - 0.7) * live);
    rig.lay('kuyruk3', 0.06 * Math.sin(t * 1.1 - 1.4) * live, 0.18 * Math.sin(t * 0.8 - 1.4) * live);
    if (p && this.alive && (clip === 'idle' || (m && since < 0 && m.name !== 'tail'))) {
      const off = T.MathUtils.clamp(wrap(this.bearing() - this.yaw), -1.1, 1.1) / 3, up = T.MathUtils.clamp(Math.atan2(p.position.y + 1 - this.position.y - 15, Math.max(9, this.gap())) + 0.6, -0.5, 0.7) / 2;
      rig.lay('boyun2', 0.5 * up, off); rig.lay('boyun3', 0.4 * up, off); rig.lay('bas', up, off * 0.8);
    }
    if (m?.name === 'breath' && since > 0 && since < BREATH.time) { const turn = this.swing * BREATH.half * (1 - 2 * smooth(since / BREATH.time, 0.05, 0.95)); for (const b of ['boyun1', 'boyun2', 'boyun3']) rig.lay(b, 0, turn * 0.34); rig.lay('cene', 0.05 * Math.sin(t * 37)); }
    if ((clip === 'phase' && this.elapsed > 0.8 && this.elapsed < 1.9) || (m && VOLLEYS[m.name] && since < 0)) { rig.lay('cene', 0.05 * Math.sin(t * 33)); rig.lay('bas', 0, 0.03 * Math.sin(t * 27)); }
    if (rest) rig.lay('kapak', 0, -0.602 * 0.78 * rest, 0);
    const paws = m && (m.name.startsWith('claw') || m.name === 'stomp'), hooked = paws ? smooth(since, -0.17, -0.02) : 1, raised = paws ? 1 - smooth(this.elapsed, 0.12, 0.4) : clip === 'meteor' && since < -0.1 ? 0 : 1, ground = 1 - smooth(this.lift, 0.4, 1.6), w = this.legs!.weight;
    const both = m?.name === 'stomp', fist = this.left ? 0 : 1, wild = clip === 'tail' && Math.abs(since - 0.25) < 0.4 ? 0.55 : 1;
    for (const i of [0, 1]) w[i] = ground * wild * (paws && !both && i !== fist ? 1 : Math.max(hooked * +(since > -0.17), raised));
    w[2] = w[3] = ground * wild;
  }
  protected plant(dt: number): void {
    const { move: m, since } = this;
    if (m && since > -0.17 && since < PAW.hold && (m.name.startsWith('claw') || m.name === 'stomp')) {
      if (since < 0) this.paw.copy(this.landing(PAW.reach));
      const yaw = this.bearing(this.paw), both = m.name === 'stomp';
      for (const i of [0, 1]) if (both || i === (this.left ? 0 : 1)) {
        const s = both ? (i ? PAW.apart : -PAW.apart) : 0;
        this.tip.set(this.paw.x + Math.sin(yaw) * PAW.back + Math.cos(yaw) * s, this.paw.y, this.paw.z + Math.cos(yaw) * PAW.back - Math.sin(yaw) * s);
        this.legs!.hold(i, this.tip);
      }
    }
    super.plant(dt);
  }
  /** Pençenin inebildiği yer: hedefin kendisi ya da kolun yettiği son nokta. */
  protected landing(reach: number): T.Vector3 {
    const { target, position } = this, d = Math.hypot(target.x - position.x, target.z - position.z), k = Math.min(1, reach / Math.max(d, 0.1));
    return this.tip.set(position.x + (target.x - position.x) * k, 0, position.z + (target.z - position.z) * k).setY(this.ground(position.x + (target.x - position.x) * k, position.z + (target.z - position.z) * k));
  }
}
