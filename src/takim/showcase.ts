/** Takım oyununun sinema kamerası: hazırlıkta iki sıra yan yana, sonuçta kazananlardan biri. Dövüş başlarken omza süzülür. Sol yan hep yazılara kalır. */
import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { lerp } from '../player/maths';
import type { Bout } from './bout';
import { sideOf } from './rules';
import { meetOf } from './spots';

export type Shot = 'meet' | 'end' | 'fight';
/** Hazırlık: iki sıra yazıdan artan boşlukta. `side` en dıştaki kahramanın payı. Metre, radyan. */
const MEET = { near: 7, far: 19, side: 0.9, edge: 0.012, up: 1.5, pitch: 0.04, fov: 37, sway: 0.16, swaySeconds: 23, settle: 0.5 };
/** Sonuç: kazananın önünden yavaş yay. */
const END = { far: 4.6, up: 1.2, pitch: 0.02, fov: 40, from: 0.55, arc: 0.55, arcSeconds: 40, aside: 0.36 };
/** Kamera sahanın kenarına bundan çok yaklaşmaz (m); omza dönüş ve sinemaya geçiş (sn). */
const MARGIN = 0.8, GLIDE = { out: 1.5, into: 1.1, calm: 0.6, lift: 0.5 };
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const euler = new Euler(0, 0, 0, 'YXZ');

export class Showcase {
  /** 0..1 hareket azaltma. */ calm = 0;
  /** Soldan yazının kapladığı pay, 0..1. */ text = 0;
  private shot: Shot = 'meet';
  /** Sinema kamerasının payı: 1 onun, 0 omuzun. */ private share = 1;
  private age = 0;
  private left = 0;
  private facing = 0;
  private fov = MEET.fov;
  private readonly focus = new Vector3();
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();

  constructor(private readonly bout: Bout) {}

  show(shot: Shot): void { if (shot === this.shot) return; this.shot = shot; this.age = 0; if (shot === 'meet') this.share = 1; if (shot === 'end') this.aim(); }
  /** Omuz kamerasından sonra çağrılır. */
  readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    const { shot } = this, on = shot !== 'fight', seconds = lerp(on ? GLIDE.into : GLIDE.out, GLIDE.calm, this.calm); this.age += dt;
    this.share = on ? Math.min(1, this.share + dt / seconds) : Math.max(0, this.share - dt / seconds); if (this.share === 0) return;
    if (shot === 'meet') this.meet(camera.aspect, dt); else if (shot === 'end') this.end(camera.aspect);
    const k = smoother(this.share); camera.position.lerp(this.at, k); camera.position.y += Math.sin(Math.PI * k) * GLIDE.lift * (1 - this.calm);
    camera.quaternion.slerp(this.turn, k); camera.fov = lerp(camera.fov, this.fov, k); camera.updateProjectionMatrix();
  };

  private meet(aspect: number, dt: number): void {
    const { plan } = this.bout.client; let low = Infinity, high = -Infinity, front = -Infinity; for (let s = 0; s < plan.people; s++) { const { x, z } = meetOf(plan.arena, s, plan.people); low = Math.min(low, x); high = Math.max(high, x); front = Math.max(front, z); }
    this.left = lerp(this.left, this.text, this.age > MEET.settle ? 1 - Math.exp(-dt / MEET.settle) : 1);
    const room = 1 - MEET.edge - this.left, half = Math.tan((MEET.fov / 360) * Math.PI) * aspect, far = Math.min(MEET.far, Math.max(MEET.near, (high - low + MEET.side * 2) / (2 * half * room))), sway = Math.sin((this.age / MEET.swaySeconds) * Math.PI * 2) * MEET.sway * (1 - this.calm);
    const x = (low + high) / 2 + (1 - 2 * this.left - room) * half * far + sway, z = front + far; this.at.set(x, this.ground(x, z) + MEET.up, z); this.turn.setFromEuler(euler.set(MEET.pitch, sway * -0.05, 0)); this.fov = MEET.fov;
  }
  /** Kazanan takımdan biri: takımım kazandıysa ya da berabereyse ben, yoksa ayaktaki bir rakip. */
  private aim(): void {
    const { player, figures, client: { view: { winner }, side } } = this.bout, best = winner === null || winner === side ? undefined : figures.find((f) => f.seat >= 0 && sideOf(f.seat) === winner && f.puppet.hp > 0);
    this.facing = best ? best.puppet.view.yaw : player.motion.yaw; this.focus.copy(best ? best.puppet.position : player.position); this.focus.y = this.ground(this.focus.x, this.focus.z);
  }
  private end(aspect: number): void {
    const { focus, at } = this, a = this.facing + Math.PI + END.from + Math.sin((this.age / END.arcSeconds) * Math.PI * 2) * END.arc * (1 - this.calm); at.set(focus.x + Math.sin(a) * END.far, 0, focus.z + Math.cos(a) * END.far);
    const out = Math.hypot(at.x, at.z), inside = this.bout.plan.field.radius - MARGIN; if (out > inside) { at.x *= inside / out; at.z *= inside / out; } at.y = this.ground(at.x, at.z) + END.up;
    this.turn.setFromEuler(euler.set(END.pitch, Math.atan2(at.x - focus.x, at.z - focus.z) + Math.atan(Math.tan((END.fov / 360) * Math.PI) * aspect * END.aside), 0)); this.fov = END.fov;
  }
  private ground(x: number, z: number): number { return this.bout.figures[0]!.puppet.view.ground!(x, z); }
}
