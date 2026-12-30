/** Kahramanın çevresinde dönen kamera: ödül anı ve Donanım sayfası. Omuz kamerasından yola çıkar, ona geri döner; hiçbir yerde kesme yoktur. */
import { Euler, Vector3, type PerspectiveCamera } from 'three';
import type { GameContext } from '../contracts';
import type { Player } from '../player';
import { ease, lerp, smooth, wrap } from '../player/maths';

export interface Shot {
  /** Omuz kamerasından ne kadar döndü, rad. */ turn: number;
  distance: number;
  /** Bakılan nokta ve kameranın ondan yüksekliği, m. */ height: number; lift: number;
  /** Derece. */ fov: number;
  /** Kahramanın kadrajdaki yeri: 0 orta, 1 sağ kenar; 1 üst kenar. */ side: number; up: number;
}
/** Kamera engele bu kadar yaklaşır; yerden bu kadar yüksekte, başakların üstünde kalır; en çok bu kadar sokulur, m. */
const SKIN = 0.25, CLEARANCE = 1.62, NEAREST = 1.1;
/** Engel çıkınca hızla içeri, sonra ağırca dışarı, 1/sn. */
const PULL = 14, RELEASE = 3;
/** Kahramanın iki yanında bu kadar yer görünür, m; dik ekranda kamera açılır. */
const SPAN = 0.92;
/** Dönüş yönü seçilirken yoklanan açılar, tam turun payı. */
const LOOKOUTS = [0.15, 0.3, 0.45];
/** Payın hedefine varış hızı, 1/sn. */
const RATE = 3.2, NONE = 0.002;
const HALF = Math.PI / 360;

export class Orbit {
  readonly shot: Shot = { turn: 0, distance: 3.4, height: 1.1, lift: 0.1, fov: 42, side: 0, up: 0 };
  /** 0 omuz kamerası, 1 bu kamera. */ share = 0;
  /** Varılacak pay ve hızı. */ wanted = 0; rate = RATE;
  /** Başka bir kamera (fotoğraf) işin başındayken karışmaz. */ away = false;
  private before: Player['direct'] = null;
  /** Kamera zincirinde duruyor: üstüne başka kamera (fener) geçmişken ikinci kez eklenmez. */ private linked = false;
  private reach = Infinity;

  constructor(private readonly ctx: GameContext, private readonly player: Player) {}

  /** Omuz kamerasından sonra söz alır. */
  open(): void { if (this.linked) return; this.linked = true; this.before = this.player.direct; this.player.direct = this.direct; this.reach = Infinity; }
  /** Tur tamamlandıysa geri sarmadan omuza süzülür. */
  release(rate = RATE): void { this.wanted = 0; this.rate = rate; this.shot.turn = wrap(this.shot.turn); }
  close(): void { if (this.player.direct === this.direct) { this.player.direct = this.before; this.linked = false; } this.share = this.wanted = this.shot.turn = 0; }

  /** Kamera kahramanın önüne bu dönüşle gelir; yönü açık olan yan belirler. `right`: hep sağ yanından bakar. */
  front(aside: number, right = false): number { const turn = wrap(this.player.motion.yaw + Math.PI - this.player.rig.yaw); return right ? wrap(turn - aside) : this.around(turn, aside); }
  private around(turn: number, aside: number): number {
    const right = turn > 0 ? turn : turn + Math.PI * 2, left = right - Math.PI * 2;
    if (Math.abs(Math.abs(turn) - Math.PI) > 1) return turn + aside * Math.sign(turn);
    return this.openness(1) >= this.openness(-1) ? right - aside : left + aside;
  }
  private openness(way: number): number {
    const { player: { position, rig }, shot } = this; target.copy(position).y += shot.height;
    return LOOKOUTS.reduce((sum, k) => { const a = rig.yaw + way * k * Math.PI * 2; return sum + this.sweep(ray.set(Math.sin(a), 0, Math.cos(a)), shot.distance); }, 0);
  }
  private sweep(dir: Vector3, far: number): number {
    const { solids, terrain } = this.ctx, open = solids.raycast(target, dir, far, SKIN);
    return terrain.raycast(target, dir, far, hit) ? Math.min(open, target.distanceTo(hit) - SKIN) : open;
  }

  private readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    this.before?.(camera, dt);
    this.share = lerp(this.share, this.wanted, ease(this.rate, dt));
    if (this.share < NONE && this.wanted === 0) { this.share = 0; return; }
    if (this.away) return;
    const { shot, player } = this, { terrain } = this.ctx, k = smooth(0, 1, this.share);
    target.copy(player.position).y += shot.height;
    euler.setFromQuaternion(camera.quaternion);
    ray.subVectors(camera.position, target);
    const from = Math.atan2(ray.x, ray.z), flat = Math.hypot(ray.x, ray.z), around = from + shot.turn;
    const across = Math.tan(shot.fov * HALF) * camera.aspect, wide = Math.atan(across), distance = lerp(flat, Math.max(shot.distance, SPAN / across), k), rise = lerp(ray.y, shot.lift, k);
    ray.set(Math.sin(around) * distance, rise, Math.cos(around) * distance);
    const far = ray.length(), clear = Math.max(Math.min(far, NEAREST), this.sweep(ray.divideScalar(far), far));
    this.reach = Math.min(far, lerp(Math.min(this.reach, far), clear, ease(clear < this.reach ? PULL : RELEASE, dt)));
    camera.position.copy(target).addScaledVector(ray, lerp(far, this.reach, k));
    const floor = Math.max(terrain.heightAt(camera.position.x, camera.position.z), terrain.waterAt(camera.position.x, camera.position.z)) + CLEARANCE;
    camera.position.y = Math.max(camera.position.y, lerp(camera.position.y, floor, k));
    const down = Math.atan2(target.y - camera.position.y, Math.hypot(camera.position.x - target.x, camera.position.z - target.z));
    camera.rotation.set(lerp(euler.x, down - shot.up * shot.fov * HALF, k), around + lerp(wrap(euler.y - from), shot.side * wide, k), lerp(euler.z, 0, k), 'YXZ');
    camera.fov = lerp(camera.fov, shot.fov, k);
    camera.updateProjectionMatrix();
  };
}
const target = new Vector3(), ray = new Vector3(), hit = new Vector3(), euler = new Euler(0, 0, 0, 'YXZ');
