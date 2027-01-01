/** Düellonun sinema kamerası: hazırlıkta iki kahramanı yan yana, sonuçta kazananı gösterir; dövüş başlarken omza süzülür. Sol yan hep yazılara kalır. */
import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { lerp } from '../player/maths';
import type { Bout } from './bout';
import { other } from './rules';

/** `rest` turu alanı ortada, `end` maçı alanı sağda gösterir; `watch` izleyenin gördüğüdür, iki dövüşçüyü yandan tutar. */
export type Shot = 'meet' | 'rest' | 'end' | 'fight' | 'watch';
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
/** İzleme: iki dövüşçü hep kadrajda kalsın diye aralarıyla açılır. `side` kenar payı, `close` yakındakine en az uzaklık, `tilt` uzaklık başına yükseliş; takip ve dönüş hızı, 1/sn. Metre, radyan, derece. */
const WATCH = { near: 7, far: 30, side: 2.8, close: 4.5, up: 1.3, tilt: 0.2, fov: 46, wide: 68, follow: 3.5, turn: 1.1 };
/** İzleme kamerasının yeri bu kadar yönden seçilir. Bedeller: açı büyüse de sığmamanın ve açıyı büyütmenin metresi; yandan bakmamanın ve dönmenin radyanı. */
const ROUND = 32, COST = { tight: 2, zoom: 0.35, aslant: 2.5, turn: 1.6 };
/** Kamera halkanın kenarına bundan çok yaklaşmaz, m. */
const MARGIN = 0.8;
/** Omza dönüş ve sinemaya geçiş, sn. */
const GLIDE = { out: 1.5, into: 1.1, calm: 0.6, lift: 0.5 };
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const euler = new Euler(0, 0, 0, 'YXZ');

export class Showcase {
  /** 0..1 hareket azaltma. */ calm = 0;
  /** Hazırlıkta soldan yazının kapladığı pay, 0..1. */ text = 0;
  /** Bakış gökte. */ sky = false; private rise = 0;
  private left = 0;
  /** İzlenenlerin arası, m; izleme kamerasının açısı, derece. */ private gap = 0; private zoom = WATCH.fov;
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
    if (shot === 'meet' || shot === 'watch') this.share = 1;
    if (shot === 'end') this.aim();
    this.held = shot === 'rest';
  }
  /** Omuz kamerasından sonra çağrılır. */
  readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    const fresh = this.age === 0; this.age += dt; if (this.held && this.age >= REST.hold) { this.held = false; this.age = 0; this.aim(); }
    const on = this.shot !== 'fight' && !this.held, seconds = lerp(on ? GLIDE.into : GLIDE.out, GLIDE.calm, this.calm);
    this.share = on ? Math.min(1, this.share + dt / seconds) : Math.max(0, this.share - dt / seconds);
    if (this.share === 0) return;
    if (this.shot === 'meet') this.meet(camera.aspect, dt); else if (this.shot === 'watch') this.watch(camera.aspect, dt, fresh); else if (on) { this.follow(1 - Math.exp(-dt / FOLLOW)); this.end(camera.aspect, this.shot === 'rest'); }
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
  /** Kenara dayanan dövüşte kamera halkanın içinde yer olan yana geçer; dar ekranda ikisi yan yana sığmadığından birinin arkasına doğru döner. Başlangıçta ilk oyuncu soldadır. */
  private watch(aspect: number, dt: number, fresh: boolean): void {
    const { bout: { ring, plan, client: { first, rival } }, focus, at } = this; if (!ring) return;
    // Biri çıkınca kalana bakılır.
    const right = rival !== null && rival.present, a = (first?.present || !right ? ring.first : ring.second).position, b = (right ? ring.second : ring.first).position, k = fresh ? 1 : 1 - Math.exp(-WATCH.follow * dt), line = Math.atan2(b.x - a.x, b.z - a.z), round = plan.field.radius - MARGIN;
    focus.x += ((a.x + b.x) / 2 - focus.x) * k; focus.y += ((a.y + b.y) / 2 - focus.y) * k; focus.z += ((a.z + b.z) / 2 - focus.z) * k; this.gap += (a.distanceTo(b) - this.gap) * k; if (fresh) this.facing = line - Math.PI / 2;
    const shape = Math.min(aspect, 1.9), open = Math.tan((WATCH.fov / 360) * Math.PI) * shape, most = Math.tan((WATCH.wide / 360) * Math.PI) * shape, half = this.gap / 2, { x, z } = focus;
    // Öndeki, kameraya yakınlığı kadar kenara taşar: eni onun uzaklığında sığmalıdır.
    const wide = (yaw: number): number => half * Math.abs(Math.sin(yaw - line)) + WATCH.side, fore = (yaw: number): number => half * Math.abs(Math.cos(yaw - line)), fits = (yaw: number, angle: number): number => fore(yaw) + Math.max(WATCH.close, wide(yaw) / angle), need = (yaw: number): number => Math.min(WATCH.far, Math.max(WATCH.near, fits(yaw, open)));
    const free = (yaw: number): number => { const along = x * Math.sin(yaw) + z * Math.cos(yaw); return Math.sqrt(Math.max(0, along * along - x * x - z * z + round * round)) - along; }, lack = (m: number): number => Math.max(0, m);
    let best = this.facing, least = Infinity; for (let i = 0; i < ROUND; i++) {
      const yaw = this.facing + (i / ROUND) * Math.PI * 2, room = free(yaw), cost = lack(fits(yaw, most) - room) * COST.tight + lack(fits(yaw, open) - room) * COST.zoom + Math.asin(Math.min(1, Math.abs(Math.cos(yaw - line)))) * COST.aslant + Math.abs(wrap(yaw - this.facing)) * COST.turn;
      if (cost < least) { least = cost; best = yaw; }
    }
    this.facing += wrap(best - this.facing) * (fresh ? 1 : 1 - Math.exp(-WATCH.turn * dt)); const yaw = this.facing, far = Math.max(1, Math.min(need(yaw), free(yaw)));
    at.set(x + Math.sin(yaw) * far, 0, z + Math.cos(yaw) * far); at.y = Math.max(this.ground(at.x, at.z) + END.up, focus.y + WATCH.up + far * WATCH.tilt);
    const fit = (Math.atan(wide(yaw) / (Math.max(1, far - fore(yaw)) * shape)) * 360) / Math.PI, fov = Math.min(WATCH.wide, Math.max(WATCH.fov, fit)); this.zoom = fresh ? fov : this.zoom + (fov - this.zoom) * k;
    this.turn.setFromEuler(euler.set(-Math.atan2(at.y - focus.y - WATCH.up, far), yaw, 0)); this.fov = this.zoom;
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
