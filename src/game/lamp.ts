import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { GameContext } from '../contracts';
import type { Player } from '../player';
import { ease, lerp, smooth, toward } from '../player/maths';
import { LENS } from '../world/ebb';
import type { Cove } from './cove';
import type { Scene } from './scenes';

/** Lambanın kolu ağırdır: ışık bakışa bu hızla yetişir (1/sn). Tutma açısı (rad) ve süresi, kopunca dolumun azalma hızı. */
const ARM = 1.5, HOLD = { angle: 0.06, seconds: 2.4, slip: 0.7 };
/** İlk bakış: koyun üstüne, balinanın bu kadar yanına (rad) döner; sonra kol oyuncunundur. */
const FIRST = { seconds: 1.3, aside: 0.42, rate: 3.2 };
/** Işığın düştüğü düzlem balinanın kumudur; ufka bakınca bu uzaklıkta kalır. */
const REACH = 420;
/** Deniz dönerken sahnenin sürdüğü süre, sn. */
const REST = 2.2;
/** Kamera camın ve kubbenin önündedir, ışık alttan soldan çıkıp önünde açılır: camdan ileri, sağa ve yukarı, m; derece, sn. */
const SEAT = { ahead: 5.2, right: 3.4, up: 2.4, fov: 50, seconds: 1.5 };
/** Yürüyen oyuncu kamerayı geri alır, m/sn. */
const WALKS = 0.6;

const gaze = new Vector3(), target = new Vector3(), seat = new Vector3(), euler = new Euler(0, 0, 0, 'YXZ'), turn = new Quaternion();

/** Fener: oyuncu ışığı bakışıyla kumun üstünde gezdirir, deniz ışığı izler. Camsırt'ın üstünde tutulunca biter. */
export class Lamp implements Scene {
  readonly kind = 'lamp';
  private held = 0;
  private age = 0;
  private rest = 0;
  private readonly beam = new Vector3();
  private readonly spot = new Vector3();
  private readonly lens: Vector3;
  /** Kameranın lambaya gelişi, 0 omuz, 1 lamba. */ private share = 0;
  private closed = false;
  private readonly before: Player['direct'];

  constructor(private readonly host: { ctx: GameContext; player: Player; cove: Cove }) {
    const { ctx: { terrain }, player } = host;
    this.lens = new Vector3(LENS.x, terrain.heightAt(LENS.x, LENS.z) + LENS.up, LENS.z);
    this.beam.copy(this.toWhale());
    this.before = player.direct; player.direct = this.direct;
  }
  get done(): boolean { return this.rest >= REST; }
  get progress(): number { return this.held; }
  /** Balinanın kameradan görülen yönü; robot buna bakar. */
  toWhale(): Vector3 { const { cove, ctx } = this.host; return target.subVectors(cove.whale, ctx.camera.position).normalize(); }

  update(dt: number): void {
    const { ctx, player, cove } = this.host, whale = this.toWhale();
    this.age += dt;
    const off = ctx.camera.getWorldDirection(gaze).angleTo(whale), near = 1 - smooth(HOLD.angle, HOLD.angle * 3, this.beam.angleTo(whale));
    this.held = this.held >= 1 ? 1 : near >= 1 && this.share >= 1 ? Math.min(1, this.held + dt / HOLD.seconds) : Math.max(0, this.held - dt * HOLD.slip);
    if (this.held >= 1) this.rest += dt;
    const yaw = Math.atan2(-whale.x, -whale.z), pitch = Math.asin(whale.y);
    if (this.age < FIRST.seconds) player.rig.turnTo(yaw + FIRST.aside, pitch, FIRST.rate, dt);
    // Yaklaşan bakış hafifçe kendisi oturur.
    else if (off < HOLD.angle * 2.5) player.rig.turnTo(yaw, pitch, 1.4, dt);
    this.beam.lerp(this.held >= 1 ? whale : gaze, ease(ARM, dt)).normalize();
    this.cast(this.spot);
    cove.shine(this.spot, this.held);
  }
  /** Işık ve kamera, deniz dönene dek kalır; ışığı koy söndürür. */
  dispose(): void { this.closed = true; }

  /** Omuz kamerasından sonra söz alır; bakışın yönü oyuncunundur. Sahne kapanınca denizin dönüşünü gösterir, sonra omuza süzülür. */
  private readonly direct = (camera: PerspectiveCamera, dt: number): void => {
    this.before?.(camera, dt);
    const { player, cove } = this.host, { motion, rig } = player, top = player.direct === this.direct;
    const stays = top && (!this.closed || (cove.returning && motion.grounded && motion.speed < WALKS));
    this.share = toward(this.share, stays ? 1 : 0, dt / SEAT.seconds);
    if (this.share === 0) { if (this.closed && top) player.direct = this.before; return; }
    const k = smooth(0, 1, this.share), c = Math.cos(rig.yaw), s = Math.sin(rig.yaw);
    seat.set(this.lens.x - s * SEAT.ahead + c * SEAT.right, this.lens.y + SEAT.up, this.lens.z - c * SEAT.ahead - s * SEAT.right);
    camera.position.lerp(seat, k);
    camera.quaternion.slerp(turn.setFromEuler(euler.set(rig.pitch, rig.yaw, 0)), k);
    camera.fov = lerp(camera.fov, SEAT.fov, k);
    camera.updateProjectionMatrix();
  };

  /** Huzmenin kuma değdiği yer. */
  private cast(out: Vector3): void {
    const { ctx: { camera, terrain }, cove } = this.host, { beam } = this, drop = camera.position.y - cove.whale.y, flat = Math.hypot(beam.x, beam.z) || 1;
    const far = Math.min(REACH, beam.y < 0 ? (drop / -beam.y) * flat : REACH);
    out.set(camera.position.x + (beam.x / flat) * far, 0, camera.position.z + (beam.z / flat) * far);
    out.y = Math.max(terrain.heightAt(out.x, out.z), terrain.waterAt(out.x, out.z));
  }
}
