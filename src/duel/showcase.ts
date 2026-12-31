/** Düellonun sinema kamerası: hazırlıkta iki kahramanı yan yana, sonuçta kazananı gösterir; dövüş başlarken omza süzülür. Sol yan hep yazılara kalır. */
import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { lerp } from '../player/maths';
import type { Bout } from './bout';
import { other } from './rules';

/** `rest` turu alanı ortada, `end` maçı alanı sağda gösterir. */
export type Shot = 'meet' | 'rest' | 'end' | 'fight';
/** Hazırlık: ikisi yazıdan artan boşluğun ortasında, arkada kubbeli yıkık. `span` salınım ve silahlarla iki kahramanın eni, `edge` ekranın kenarındaki pay. Metre, radyan. */
const MEET = { near: 5.9, far: 17, span: 3.6, edge: 0.012, up: 1.38, pitch: 0.035, fov: 37, sway: 0.16, swaySeconds: 23 };
/** Turnuva ağacı açıkken bakış göğe kalkar: çizgilerin arkası boştur. Eğim, radyan; kalkış, sn. */
const SKY = { pitch: 0.4, seconds: 0.7 };
/** Yazının eni değişince yeni kadraja geliş, sn. */
const RESET = 0.4;
/** Sonuç: kazananın önünden başlayan yavaş yay. */
const END = { far: 4.2, up: 1.15, pitch: 0.02, fov: 38, from: 0.55, arc: 0.55, arcSeconds: 40, aside: 0.36 };
/** Tur sonu: son vuruş omuzdan izlenir, sonra kamera kazanana süzülür. Söz yukarıdadır, kahraman altında kalır. */
const REST = { hold: 0.7, pitch: 0.09, far: 1.4 };
/** Kazananın ardından geliş, sn. */
const FOLLOW = 0.25;
/** Kamera halkanın kenarına bundan çok yaklaşmaz, m. */
const MARGIN = 0.8;
/** Omza dönüş ve sinemaya geçiş, sn. */
const GLIDE = { out: 1.5, into: 1.1, calm: 0.6, lift: 0.5 };
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const euler = new Euler(0, 0, 0, 'YXZ');

export class Showcase {
  /** 0..1 hareket azaltma. */ calm = 0;
  /** Hazırlıkta soldan yazının kapladığı pay, 0..1. */ text = 0;
  /** Bakış gökte. */ sky = false; private rise = 0;
  private left = 0;
  private shot: Shot = 'meet';
  /** Sinema kamerasının payı: 1 onun, 0 omuzun. */ private share = 1;
  private age = 0;
  private held = false;
  /** Gösterilen ben miyim. */ private mine = true;
  private facing = 0;
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private readonly focus = new Vector3();
  private fov = MEET.fov;

  constructor(private readonly bout: Bout) {}

  /** Yeni kadraj; aynı kadraj yeniden istenirse bir şey olmaz. */
  show(shot: Shot): void {
    if (shot === this.shot) return;
    this.shot = shot; this.age = 0;
    if (shot === 'meet') this.share = 1;
    if (shot === 'end') this.aim();
    this.held = shot === 'rest';
  }
  /** Omuz kamerasından sonra çağrılır. */
  readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    this.age += dt; if (this.held && this.age >= REST.hold) { this.held = false; this.age = 0; this.aim(); }
    const on = this.shot !== 'fight' && !this.held, seconds = lerp(on ? GLIDE.into : GLIDE.out, GLIDE.calm, this.calm);
    this.share = on ? Math.min(1, this.share + dt / seconds) : Math.max(0, this.share - dt / seconds);
    if (this.share === 0) return;
    if (this.shot === 'meet') this.meet(camera.aspect, dt); else if (on) { this.follow(1 - Math.exp(-dt / FOLLOW)); this.end(camera.aspect, this.shot === 'rest'); }
    const k = smoother(this.share);
    camera.position.lerp(this.at, k); camera.position.y += Math.sin(Math.PI * k) * GLIDE.lift * (1 - this.calm);
    camera.quaternion.slerp(this.turn, k); camera.fov = lerp(camera.fov, this.fov, k); camera.updateProjectionMatrix();
  };

  private meet(aspect: number, dt: number): void {
    this.left = lerp(this.text, this.left, this.age > RESET ? Math.exp(-dt / RESET) : 0);
    this.rise = lerp(this.sky ? 1 : 0, this.rise, Math.exp(-dt / SKY.seconds)); const { left } = this, room = 1 - MEET.edge - left, half = Math.tan((MEET.fov / 360) * Math.PI) * aspect, far = Math.min(MEET.far, Math.max(MEET.near, MEET.span / (2 * half * room)));
    const x = (1 - 2 * left - room) * half * far, z = this.bout.plan.field.meet(0).z + far, sway = Math.sin((this.age / MEET.swaySeconds) * Math.PI * 2) * MEET.sway * (1 - this.calm);
    this.at.set(x + sway, this.ground(x, z) + MEET.up, z); this.turn.setFromEuler(euler.set(lerp(MEET.pitch, SKY.pitch, this.rise), sway * -0.05, 0)); this.fov = MEET.fov;
  }
  /** Kazananın yüzünün baktığı yan bir kez alınır; düşen rakip kadrajın içinde kalabilir. */
  private aim(): void {
    const { player, foe, client } = this.bout, { view } = client, best = view.phase === 'done' ? view.winner : view.last; this.mine = best === null || best === client.seat;
    this.facing = this.mine ? player.motion.yaw : foe.view.yaw; this.follow(1);
  }
  /** Yürüyeni kadrajda tutar. */
  private follow(k: number): void { const { player, foe } = this.bout; this.focus.lerp(this.mine ? player.position : foe.position, k); this.focus.y = this.ground(this.focus.x, this.focus.z); }
  private end(aspect: number, rest: boolean): void {
    const { focus, at } = this, far = END.far * (rest ? REST.far : 1), a = this.facing + Math.PI + END.from + Math.sin((this.age / END.arcSeconds) * Math.PI * 2) * END.arc * (1 - this.calm);
    at.set(focus.x + Math.sin(a) * far, 0, focus.z + Math.cos(a) * far);
    const out = Math.hypot(at.x, at.z), inside = this.bout.plan.field.radius - MARGIN; if (out > inside) { at.x *= inside / out; at.z *= inside / out; }
    at.y = this.ground(at.x, at.z) + END.up;
    // Maçı alan sağ üçte birde dursun diye bakış sola kaçırılır.
    const yaw = Math.atan2(at.x - focus.x, at.z - focus.z), aside = rest ? 0 : Math.atan(Math.tan((END.fov / 360) * Math.PI) * aspect * END.aside);
    this.turn.setFromEuler(euler.set(rest ? REST.pitch : END.pitch, yaw + aside, 0)); this.fov = END.fov;
  }
  private readonly ground = (x: number, z: number): number => this.bout.foe.view.ground!(x, z);
}

/** Rakip daha gelmediyse duracağı yer. */
export const rivalSpot = (bout: Bout): { x: number; z: number } => bout.plan.field.meet(other(bout.client.seat));
