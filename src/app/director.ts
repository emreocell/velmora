import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { Game } from '../core/game';
import { SEAL_DIRECTION } from '../core/seal';
import { clamp, ease, lerp } from '../player/maths';

/** Açılış kadrajı: kahraman solda küçük, ufuk altta, yarım mühür üstte. Metre ve radyan. */
const TITLE = { back: 7.6, right: 2.5, up: 1.55, yaw: 0.02, pitch: 0.135, fov: 46, sway: 0.75, swaySeconds: 46, breathe: 0.16 };
/** Omza süzülüş; ortada yol hafifçe yükselir. */
const GLIDE = { seconds: 4.4, calmSeconds: 1.6, lift: 0.9 };
const PHOTO = { speed: 4.5, fast: 14, reach: 16, floor: 0.35, pitch: 1.45, smooth: 9, radius: 0.3, back: 0.7 };
/** Kahraman bu payın altında elini kolunu oynatabilir. */
const HANDOVER = 0.03;
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const euler = new Euler(0, 0, 0, 'YXZ'), step = new Vector3(), still = new Vector3();

/** Omuz kamerasının üstünde duran iki kamera: açılıştaki sinema kamerası ve fotoğrafın serbest kamerası. Geçişte kesme yoktur. */
export class Director {
  /** 0..1 hareket azaltma. */ calm = 0;
  private mode: 'title' | 'photo' | null = null;
  /** Yönetmen kamerasının payı: 1 onun, 0 omuzun. */ private share = 0;
  private seconds = 1;
  private lift = 0;
  private age = 0;
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private fov = TITLE.fov;
  private yaw = 0;
  private pitch = 0;
  private readonly speed = new Vector3();

  constructor(private readonly game: Game, private readonly hero: Vector3) {}
  /** Kamera daha omza varmadı. */
  get busy(): boolean { return this.share > HANDOVER; }

  title(): void { this.mode = 'title'; this.age = 0; }
  photo(camera: PerspectiveCamera): void {
    this.mode = 'photo';
    this.at.copy(camera.position); this.fov = camera.fov; this.speed.set(0, 0, 0);
    euler.setFromQuaternion(camera.quaternion);
    this.yaw = euler.y; this.pitch = euler.x;
  }
  /** Omuza döner. */
  release(): void {
    if (this.mode === 'title') { this.seconds = lerp(GLIDE.seconds, GLIDE.calmSeconds, this.calm); this.lift = GLIDE.lift; }
    else { this.seconds = PHOTO.back; this.lift = 0; }
    this.mode = null;
  }
  /** Süzülmeden omuzda. */
  cut(): void { this.mode = null; this.share = 0; }

  readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    if (this.mode) this.share = 1; else if (this.share > 0) this.share = Math.max(0, this.share - dt / this.seconds);
    if (this.share === 0) return;
    if (this.mode === 'photo') this.fly(dt); else if (this.lift || this.mode === 'title') this.drift(dt);
    const k = smoother(this.share);
    camera.position.lerp(this.at, k);
    camera.position.y += Math.sin(Math.PI * k) * (this.mode ? 0 : this.lift);
    camera.quaternion.slerp(this.turn, k);
    camera.fov = lerp(camera.fov, this.fov, k);
    camera.updateProjectionMatrix();
    if (this.share === 0) this.lift = 0;
  };

  /** Açılış: mühre bakan, nefes alır gibi salınan yavaş kamera. */
  private drift(dt: number): void {
    this.age += dt;
    const { terrain } = this.game.ctx, a = (this.age / TITLE.swaySeconds) * Math.PI * 2, sway = Math.sin(a) * TITLE.sway * (1 - this.calm), yaw = Math.atan2(-SEAL_DIRECTION.x, -SEAL_DIRECTION.z) + TITLE.yaw;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), right = TITLE.right + sway, back = TITLE.back - Math.cos(a) * sway * 0.6;
    this.at.set(this.hero.x + sin * back + cos * right, 0, this.hero.z + cos * back - sin * right);
    this.at.y = Math.max(this.hero.y + TITLE.up, terrain.heightAt(this.at.x, this.at.z) + TITLE.up * 0.7) + Math.sin(a * 2) * TITLE.breathe * (1 - this.calm);
    this.turn.setFromEuler(euler.set(TITLE.pitch, yaw + sway * 0.012, 0));
    this.fov = TITLE.fov;
  }

  /** Fotoğraf: bakış yönünde serbest uçuş, kahramandan sınırlı uzaklıkta. */
  private fly(dt: number): void {
    const { input, solids, ctx: { terrain } } = this.game;
    this.yaw -= input.look.x;
    this.pitch = clamp(this.pitch - input.look.y, -PHOTO.pitch, PHOTO.pitch);
    this.turn.setFromEuler(euler.set(this.pitch, this.yaw, 0));
    step.set(input.move.x, Number(input.down('jump')) - Number(input.down('descend')), -input.move.y).applyQuaternion(this.turn).multiplyScalar(input.down('dash') ? PHOTO.fast : PHOTO.speed);
    this.speed.lerp(step, ease(PHOTO.smooth, dt));
    this.at.addScaledVector(this.speed, dt);
    solids.pushOut(this.at, still, PHOTO.radius, PHOTO.radius);
    step.subVectors(this.at, this.hero).clampLength(0, PHOTO.reach);
    this.at.addVectors(this.hero, step);
    this.at.y = Math.max(this.at.y, terrain.heightAt(this.at.x, this.at.z) + PHOTO.floor, terrain.waterAt(this.at.x, this.at.z) + PHOTO.floor);
  }
}
