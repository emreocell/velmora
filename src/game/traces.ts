/**
 * Isınan asa: Sehra'nın geçtiği beş yerde asa parlar, üç saniyeliğine altın tozundan bir siluet görünür. Yazı, ses ve işaret yoktur; her biri bir kez.
 *
 * **Sözleşme:** yerler `world/layout` içindeki `trace` çapalarıdır (`yaw` yüzün baktığı yön). Gövde `TraceBody` yüzünü uygular; yer tutucusu `standin/trace.ts`.
 */
import { Vector3, type Object3D } from 'three';
import type { GameContext, RegionId } from '../contracts';
import type { Player } from '../player';
import type { Journey } from './journey';
import { flatDistance, standOn, type Place, type Places } from './places';
import { makeTrace } from './standin/trace';

/** Tepede duvara dokunur, köprüde bekler, kütüphanede yazar, buzda yürür, kraterde durur. */
export type TracePose = 'touch' | 'wait' | 'write' | 'walk' | 'stand';
const POSES: Partial<Record<RegionId, TracePose>> = { goldenfield: 'touch', windteeth: 'wait', rootlibrary: 'write', froststrait: 'walk', ashcrown: 'stand' };
export const TRACE = { /** Göründüğü süre, sn. */ seconds: 3, /** Oyuncu bu kadar yaklaşınca, m. */ near: 15, /** Bakış bu kadar ona dönükken (kosinüs). */ faced: 0.62, /** Aradaki duvar göğsünün önünü kapatmasın, m. */ chest: 1.3, slack: 0.5 } as const;

export interface TraceView { /** Geçen pay, 0..1. */ readonly life: number; /** Asanın iki ucu, dünyada; el boşsa null. */ readonly staff: readonly [Vector3, Vector3] | null }
export interface TraceBody { /** Ayak tabanı 0'da, -z'ye bakar. */ readonly object: Object3D; update(dt: number, view: TraceView): void; dispose(): void }
export type TraceMaker = (ctx: GameContext, pose: TracePose) => TraceBody;

const at = new Vector3(), ahead = new Vector3(), to = new Vector3();

export class Traces {
  /** Görülenler, bölge adıyla; kayda yazılır. */ seen: string[] = [];
  private readonly spots: { region: RegionId; pose: TracePose; place: Place }[];
  private shown: { body: TraceBody; age: number } | null = null;
  private readonly staff: [Vector3, Vector3] = [new Vector3(), new Vector3()];

  constructor(private readonly host: { ctx: GameContext; places: Places; player: Player; journey: Journey; make?: TraceMaker; armed(): boolean }) {
    const { places } = host;
    this.spots = (Object.entries(POSES) as [RegionId, TracePose][]).flatMap(([region, pose]) => { const place = places.anchor(region, 'trace'); return place ? [{ region, pose, place }] : []; });
  }
  /** Şu an görünen. */
  get showing(): boolean { return this.shown !== null; }
  restore(seen: readonly string[] = []): void { this.hide(); this.seen = [...seen]; }

  /** `calm`: oyun oyuncunun elinde ve dövüş yok. */
  update(dt: number, calm: boolean): void {
    const { shown } = this;
    if (shown) {
      shown.age += dt;
      if (shown.age >= TRACE.seconds) { this.hide(); return; }
      const { player, armed } = this.host;
      if (armed()) { player.body.tail(this.staff[0]); player.body.tip(this.staff[1]); }
      shown.body.update(dt, { life: shown.age / TRACE.seconds, staff: armed() ? this.staff : null });
      return;
    }
    if (!calm || !this.host.journey.has('sky.torn') || this.host.journey.has('sky.complete')) return;
    const spot = this.spots.find((s) => !this.seen.includes(s.region) && this.met(s.place)); if (!spot) return;
    const { ctx, make = makeTrace } = this.host, body = make(ctx, spot.pose);
    this.seen.push(spot.region);
    standOn(ctx, spot.place, body.object.position); body.object.rotation.y = spot.place.yaw ?? 0;
    ctx.scene.add(body.object);
    this.shown = { body, age: 0 };
  }
  dispose(): void { this.hide(); }

  private met(place: Place): boolean {
    const { ctx, player } = this.host, { camera, solids } = ctx;
    if (!player.motion.grounded || flatDistance(place, player.position) > TRACE.near) return false;
    // Buz sonradan donar: yer her bakışta yeniden ölçülür.
    standOn(ctx, place, at);
    if (Math.abs(at.y - player.position.y) > TRACE.near / 3) return false;
    const far = to.copy(at).setY(at.y + TRACE.chest).sub(camera.position).length();
    return camera.getWorldDirection(ahead).dot(to.divideScalar(far)) > TRACE.faced && solids.raycast(camera.position, to, far, 0) >= far - TRACE.slack;
  }
  private hide(): void { this.shown?.body.object.removeFromParent(); this.shown?.body.dispose(); this.shown = null; }
}
