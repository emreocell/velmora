/** Birlikte'nin sinema kamerası: hazırlıkta yan yana kahramanlar ve arkada uyuyan koruyucu, sonuçta geniş bir yay, düşüp izleyene bir arkadaşının omzu. */
import { Euler, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { lerp } from '../player/maths';
import type { Bout } from './bout';
import { SEATS, type Seat } from './protocol';

export type Shot = 'meet' | 'fight' | 'end' | 'watch';
/** Hazırlık: kahramanlar yazıdan artan boşlukta. `side` en dıştaki kahramanın payı. Metre, radyan. */
const MEET = { near: 5.4, far: 21, side: 0.95, edge: 0.015, up: 1.5, pitch: 0.055, fov: 38, sway: 0.18, swaySeconds: 23, settle: 0.5 };
/** Kahramanların önünü kapatan kaya: kamera bunun üstünden bakar. `tall` metreden yüksek olan aşılmaz, `most` en yüksek bakış; kaç sn'de bir bakılır. */
const SCREEN = { steps: 7, tall: 3.4, foot: 0.3, spare: 0.15, most: 5.2, every: 0.6 };
/** Sonuç: benim ardımdan koruyucuya bakan yavaş yay. */
const END = { far: 8.5, up: 2.6, pitch: 0.05, fov: 46, from: 0.12, arc: 0.14, arcSeconds: 44, aside: 0.34 };
/** İzleme: arkadaşın ardı ve yukarısı, m; geliş hızı, 1/sn. */
const WATCH = { back: 6.5, up: 3.1, look: 0.35, fov: 55, follow: 4 };
/** Kamera zeminin en az bu kadar üstündedir, m. */
const CLEAR = 0.9;
/** Omza dönüş ve sinemaya geçiş, sn. */
const GLIDE = { out: 1.6, into: 1.2, calm: 0.6, lift: 0.5 };
const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const euler = new Euler(0, 0, 0, 'YXZ'), UP = new Vector3(0, 1, 0);

export class Showcase {
  /** 0..1 hareket azaltma. */ calm = 0;
  /** Soldan yazının kapladığı pay, 0..1. */ text = 0;
  /** İzlenen koltuk. */ who: Seat | -1 = -1;
  private shot: Shot = 'meet';
  /** Sinema kamerasının payı: 1 onun, 0 omuzun. */ private share = 1;
  private age = 0;
  private left = 0;
  private mid = 0;
  private span = 0;
  private facing = 0;
  /** Önü açmak için gereken yükseklik ve son bakışın üzerinden geçen süre. */ private rise = 0;
  private high = 0;
  private looked = Infinity;
  private fov = MEET.fov;
  private readonly at = new Vector3();
  private readonly want = new Vector3();
  private readonly aim = new Vector3();
  private readonly turn = new Quaternion();
  private readonly frame = new Matrix4();

  constructor(private readonly bout: Bout) {}

  show(shot: Shot): void {
    if (shot === this.shot) return; this.shot = shot; this.age = 0; const { player, lair } = this.bout;
    if (shot === 'meet') { this.share = 1; this.looked = Infinity; }
    if (shot === 'end') { const { x, z } = player.position, g = lair.pack?.foe.position ?? lair.home; this.facing = Math.atan2(x - g.x, z - g.z); }
  }
  /** Omuz kamerasından sonra çağrılır. */
  readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    const { shot } = this, on = shot !== 'fight', fresh = this.age === 0, seconds = lerp(on ? GLIDE.into : GLIDE.out, GLIDE.calm, this.calm); this.age += dt;
    this.share = on ? Math.min(1, this.share + dt / seconds) : Math.max(0, this.share - dt / seconds); if (this.share === 0) return;
    if (shot === 'meet') this.meet(camera.aspect, dt); else if (shot === 'end') this.end(camera.aspect); else if (shot === 'watch') this.watch(fresh ? 1 : 1 - Math.exp(-WATCH.follow * dt));
    const k = smoother(this.share);
    camera.position.lerp(this.at, k); camera.position.y += Math.sin(Math.PI * k) * GLIDE.lift * (1 - this.calm);
    camera.quaternion.slerp(this.turn, k); camera.fov = lerp(camera.fov, this.fov, k); camera.updateProjectionMatrix();
  };

  private meet(aspect: number, dt: number): void {
    const { bout: { lair, client }, at } = this; if (!lair.kind) return; let low = Infinity, high = -Infinity, floor = -Infinity; const { front, home } = lair, right = { x: Math.cos(front), z: -Math.sin(front) };
    for (const s of SEATS) if (s === client.seat || client.crew[s]) { const spot = lair.stand(s, true), side = (spot.x - home.x) * right.x + (spot.z - home.z) * right.z; low = Math.min(low, side); high = Math.max(high, side); floor = Math.max(floor, this.ground(spot.x, spot.z)); }
    // Yazının eni değişince ya da biri gelince kadraj süzülür.
    const k = this.age > MEET.settle ? 1 - Math.exp(-dt / MEET.settle) : 1; this.left = lerp(this.left, this.text, k); this.mid = lerp(this.mid, (low + high) / 2, k); this.span = lerp(this.span, high - low + MEET.side * 2, k);
    const room = 1 - MEET.edge - this.left, half = Math.tan((MEET.fov / 360) * Math.PI) * aspect, far = Math.min(MEET.far, Math.max(MEET.near, this.span / (2 * half * room))), spot = lair.stand(0), reach = (spot.x - home.x) * Math.sin(front) + (spot.z - home.z) * Math.cos(front) + far;
    const sway = Math.sin((this.age / MEET.swaySeconds) * Math.PI * 2) * MEET.sway * (1 - this.calm), side = this.mid + (1 - 2 * this.left - room) * half * far + sway;
    at.set(home.x + Math.sin(front) * reach + right.x * side, 0, home.z + Math.cos(front) * reach + right.z * side); this.looked += dt; if (this.looked > SCREEN.every) { this.looked = 0; this.high = this.clearing(at.x, at.z, floor); } this.rise = lerp(this.rise, Math.max(0, this.high - MEET.up), k);
    at.y = Math.max(this.ground(at.x, at.z) + CLEAR, floor + MEET.up + this.rise); this.turn.setFromEuler(euler.set(MEET.pitch - Math.atan(this.rise / far), front + sway * -0.04, 0)); this.fov = MEET.fov;
  }
  /** Kameradan kahramanların ayağına inen çizgiyi kesen en yüksek engelin istediği bakış yüksekliği, zeminden m. */
  private clearing(x: number, z: number, floor: number): number {
    const { lair, client, world: { solids } } = this.bout; let need = 0;
    for (const s of SEATS) if (s === client.seat || client.crew[s]) { const spot = lair.stand(s, true); for (let i = 1; i < SCREEN.steps; i++) { const f = i / SCREEN.steps, tall = solids.topAt(lerp(spot.x, x, f), lerp(spot.z, z, f), floor + SCREEN.tall) - floor; if (tall > SCREEN.foot) need = Math.max(need, SCREEN.foot + (tall + SCREEN.spare - SCREEN.foot) / f); } }
    return Math.min(SCREEN.most, need);
  }
  private end(aspect: number): void {
    const { bout: { player: { position: p } }, at } = this, yaw = this.facing + END.from + Math.sin((this.age / END.arcSeconds) * Math.PI * 2) * END.arc * (1 - this.calm);
    at.set(p.x + Math.sin(yaw) * END.far, 0, p.z + Math.cos(yaw) * END.far); at.y = Math.max(this.ground(at.x, at.z) + CLEAR, this.ground(p.x, p.z) + END.up);
    this.turn.setFromEuler(euler.set(END.pitch, yaw + Math.atan(Math.tan((END.fov / 360) * Math.PI) * aspect * END.aside), 0)); this.fov = END.fov;
  }
  private watch(k: number): void {
    const { bout: { lair, mates }, want, aim, at, who } = this; if (who === -1) return; const { position: p } = mates.at(who).puppet, g = lair.pack?.foe.position ?? lair.home, far = Math.max(1, Math.hypot(p.x - g.x, p.z - g.z));
    want.set(p.x + ((p.x - g.x) / far) * WATCH.back, 0, p.z + ((p.z - g.z) / far) * WATCH.back); want.y = Math.max(this.ground(want.x, want.z) + CLEAR, p.y + WATCH.up); at.lerp(want, k);
    aim.lerpVectors(p, g, WATCH.look).y += 1.4; this.turn.slerp(turned.setFromRotationMatrix(this.frame.lookAt(at, aim, UP)), k); this.fov = WATCH.fov;
  }
  private ground(x: number, z: number): number { const { terrain, solids } = this.bout.world, y = terrain.heightAt(x, z); return Math.max(y, terrain.waterAt(x, z), solids.topAt(x, z, y)); }
}
const turned = new Quaternion();
