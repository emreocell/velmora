import type { PerspectiveCamera } from 'three';
import type { CameraFx } from '../contracts';
import { noise1 } from './noise';

const SHAKE_HZ = 17;
const MAX_ANGLE = 0.045;
const MAX_OFFSET = 0.16;
const PUNCH_ATTACK = 0.12;
const SLOWMO_EASE = 0.22;
const SEEDS = [11, 23, 37, 41, 59] as const;

interface Pulse { amount: number; seconds: number; age: number }
const idle = (): Pulse => ({ amount: 0, seconds: 1, age: 1 });
const left = (p: Pulse): number => Math.max(0, 1 - p.age / p.seconds);

/** Ekran etkileri gerçek süreyle akar; ağır çekim kendi süresini uzatmaz. */
export class ScreenFx implements CameraFx {
  /** Dünya zamanı çarpanı. */ timeScale = 1;
  /** Basılı tutmanın yavaşlattığı hız; darbeyle birlikte en yavaşı geçer. */ focus = 1;
  /** Görüş açısına eklenecek derece. */ fov = 0;
  /** 0..1 renksizlik; son işleme okur. */ gray = 0;
  /** Hareket azaltma ayarı: 0..1 */ intensity = 1;
  private clock = 0;
  private readonly shakes = Array.from({ length: 6 }, idle);
  private readonly slow = idle();
  private readonly kick = idle();
  private readonly fade = idle();

  shake(amount: number, seconds: number): void {
    let weakest = this.shakes[0]!;
    for (const s of this.shakes) if (s.amount * left(s) < weakest.amount * left(weakest)) weakest = s;
    set(weakest, amount, seconds);
  }
  slowmo(scale: number, seconds: number): void { set(this.slow, scale, seconds); }
  punch(fovDelta: number, seconds: number): void { set(this.kick, fovDelta, seconds); }
  desaturate(amount: number, seconds: number): void { set(this.fade, amount, seconds); }

  tick(realDt: number): void {
    this.clock += realDt;
    for (const s of this.shakes) s.age += realDt;
    for (const p of [this.slow, this.kick, this.fade]) p.age += realDt;
    const ease = Math.min(SLOWMO_EASE, this.slow.seconds * 0.5);
    const back = Math.min(1, Math.max(0, this.slow.seconds - this.slow.age) / ease);
    this.timeScale = Math.min(this.focus, 1 + (this.slow.amount - 1) * back);
    const k = this.kick.age / this.kick.seconds;
    this.fov = k >= 1 ? 0 : this.kick.amount * (k < PUNCH_ATTACK ? k / PUNCH_ATTACK : (1 - (k - PUNCH_ATTACK) / (1 - PUNCH_ATTACK)) ** 2);
    this.gray = this.fade.amount * Math.min(1, left(this.fade) * 3);
  }

  /** Kamera yerleştirildikten sonra, çizimden önce. */
  apply(camera: PerspectiveCamera): void {
    let trauma = 0;
    for (const s of this.shakes) trauma += s.amount * left(s);
    const power = Math.min(1, trauma) ** 2 * this.intensity;
    if (power < 1e-4) return;
    const at = (i: number): number => noise1(this.clock * SHAKE_HZ, SEEDS[i]!) * power;
    camera.rotateX(at(0) * MAX_ANGLE);
    camera.rotateY(at(1) * MAX_ANGLE);
    camera.rotateZ(at(2) * MAX_ANGLE * 0.7);
    camera.translateX(at(3) * MAX_OFFSET);
    camera.translateY(at(4) * MAX_OFFSET);
  }
  reset(): void {
    this.clock = 0; this.focus = 1;
    for (const p of [...this.shakes, this.slow, this.kick, this.fade]) { p.amount = 0; p.age = p.seconds = 1; }
    this.tick(0);
  }
}
const set = (p: Pulse, amount: number, seconds: number): void => { p.amount = amount; p.seconds = Math.max(1e-3, seconds); p.age = 0; };
