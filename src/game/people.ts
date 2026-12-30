import { Vector3, type Object3D } from 'three';
import type { GameContext, RegionId } from '../contracts';
import { ease, lerpAngle, toward, wrap } from '../player/maths';
import { NPCS } from '../story/npcs';
import type { Npc, Routine } from '../story/types';
import { odaAt, type Journey } from './journey';
import { flatDistance, standOn, type Place, type Places } from './places';
import { CROWD, DETOUR, PEOPLE } from './tuning';

export interface NpcView {
  readonly position: Vector3; yaw: number; /** Yürüme hızı, m/s. */ speed: number; /** 0..1 */ talking: number; time: number;
  /** Günün o saatindeki uğraşı. */ routine: Routine; /** Uğraşının yerine geçen duruş: iki eli havada. */ clip?: 'hold';
}
/** Kişinin görünüşü. Gerçek modeller bunu uygular; `object` ayak tabanındadır. */
export interface NpcBody { readonly object: Object3D; /** Model iniyor. */ readonly loading?: boolean; /** Boyu, m; konuşma kadrajı uzun boyluyu kesmez. */ readonly tall?: number; update(dt: number, v: NpcView): void; /** Ellerinin yeri, dünyada: sol, sağ. */ hands?(out: readonly [Vector3, Vector3]): void; dispose(): void }
export type NpcBodyMaker = (npc: Npc, ctx: GameContext) => NpcBody;

export interface Person { readonly npc: Npc; readonly view: NpcView; /** Dünyada bir yeri var. */ around: boolean; /** Gittiği durak. */ home: Place | null; present: boolean; body: NpcBody | null; goal: Vector3; goalYaw: number; /** Önbellek: hikâye sürümü. */ version: number; /** Engelden dolanış. */ detour: Detour }
interface Detour { /** Yürünen yön ve dolanılan yan (0: yol açık). */ yaw: number; side: number; /** Engele çarpınca hedefe kalan yol. */ from: number; wait: number; /** Dolanarak geçen süre. */ lost: number }

/** Deniz çekilmişken koyun üç kişisi evinde değil, işinin başındadır. */
const TIDE_POSTS: Record<string, string> = { bako: 'sea-bed', vessa: 'whale', ferro: 'lighthouse-top' };

/** Saatin düştüğü dilim; gece son dilim sürer. */
export const routineAt = (npc: Npc, hour: number): Routine => npc.routine.reduce((now, r) => (r.from <= hour ? r : now), npc.routine[npc.routine.length - 1]!);

const SIDES = [1, -1] as const;
/** Dolanırken duvara doğru kıvrılış: köşeyi yoklama boyu kadar açıktan döner. */
const HUG = (PEOPLE.walk * DETOUR.every) / DETOUR.look;
const at = new Vector3(), eye = new Vector3(), ray = new Vector3(), still = new Vector3();

/** Halk: günlük düzen, yürüyüş, konuşurken dönme. Uzaktakiler yalnız veri olarak yaşar. */
export class People {
  readonly list: Person[];
  /** Konuşulan kişi. */ speaker: string | null = null;

  constructor(private readonly host: { ctx: GameContext; places: Places; journey: Journey; body: NpcBodyMaker }) {
    this.list = NPCS.map((npc) => ({ npc, around: false, home: null, present: false, body: null, goal: new Vector3(), goalYaw: 0, version: -1, detour: { yaw: 0, side: 0, from: 0, wait: 0, lost: 0 }, view: { position: new Vector3(Infinity, 0, 0), yaw: 0, speed: 0, talking: 0, time: 0, routine: npc.routine[0]! } }));
  }
  find(id: string): Person | undefined { return this.list.find((p) => p.npc.id === id); }
  /** Kişinin olması gereken yer; ortada yoksa null. */
  placeOf(npc: Npc, routine: Routine): Place | null {
    const { journey } = this.host, away = npc.id === 'oda' ? odaAt(journey.state) : 'home';
    if (!away) return null;
    const [region, spot]: [RegionId, string] = away === 'home' ? [npc.region, (journey.needs.some((n) => n.quest.id === 'tide') && TIDE_POSTS[npc.id]) || routine.spot] : [away.region, away.spot];
    return this.host.places.anchor(region, spot) ?? null;
  }

  /** Kişiyi bir sahne boyunca yerinden alır; iki eli havada, `yaw` yönüne bakar. */
  hold(id: string, at: Vector3, yaw: number): void {
    const p = this.find(id); if (!p) return;
    p.goal.copy(at); p.view.position.copy(at); p.goalYaw = p.view.yaw = yaw; p.view.speed = 0; p.view.clip = 'hold';
  }
  /** Sahne bitti: kendi durağına döner. */
  release(id: string): void { const p = this.find(id); if (!p) return; delete p.view.clip; p.home = null; p.version = -1; }

  update(dt: number, time: number, player: Vector3): void {
    const { ctx, journey } = this.host;
    for (const p of this.list) {
      const { view: v } = p, routine = routineAt(p.npc, ctx.atmosphere.hour);
      if (p.version !== journey.version || v.routine !== routine) {
        p.version = journey.version; v.routine = routine;
        const home = this.placeOf(p.npc, routine);
        if (!home) { this.leave(p); continue; }
        if (p.home !== home) { p.home = home; this.settle(p, home); }
        p.goalYaw = home.yaw ?? facing(p.npc.id);
        p.around = true;
        p.detour.side = p.detour.wait = p.detour.lost = 0;
      }
      if (!p.around) continue;
      const far = Math.min(flatDistance(v.position, player), flatDistance(p.goal, player));
      // Uzaktayken yerinde belirir; yakındayken yürür. Uzun yolu oyuncu görmezken alır.
      if (!p.present || (flatDistance(v.position, p.goal) > 0.4 && (flatDistance(v.position, player) > PEOPLE.unseen || (this.upstairs(p) && this.unseen(p, player))))) { v.position.copy(p.goal); v.yaw = p.goalYaw; v.speed = 0; p.present = true; }
      if (far > PEOPLE.shown) { this.hide(p); continue; }
      this.walk(p, dt, player);
      if (!p.body) { p.body = this.host.body(p.npc, ctx); ctx.scene.add(p.body.object); }
      v.time = time;
      p.body.update(dt, v);
    }
  }
  /** Görünmesi gereken kişilerden modeli gelmeyen var. */
  get loading(): boolean { return this.list.some((p) => !!p.body?.loading); }
  /** En yakındaki görünen kişinin yeri. */
  closest(to: Vector3): Vector3 | null {
    let best: Vector3 | null = null;
    for (const { body, view } of this.list) if (body && (!best || flatDistance(view.position, to) < flatDistance(best, to))) best = view.position;
    return best;
  }
  /** Yerdeki oyuncuyu kimsenin içine sokmaz. */
  keepApart(pos: Vector3, vel: Vector3): void {
    for (const { body, view } of this.list) {
      if (!body || Math.abs(pos.y - view.position.y) > PEOPLE.tall) continue;
      const dx = pos.x - view.position.x, dz = pos.z - view.position.z, d = Math.hypot(dx, dz);
      if (d >= PEOPLE.room || d === 0) continue;
      const nx = dx / d, nz = dz / d, into = Math.min(0, vel.x * nx + vel.z * nz);
      pos.x += nx * (PEOPLE.room - d); pos.z += nz * (PEOPLE.room - d);
      vel.x -= nx * into; vel.z -= nz * into;
    }
  }
  /** Herkes bir sonraki karede yerinde belirir. */
  reset(): void { for (const p of this.list) { this.leave(p); p.version = -1; } this.speaker = null; }
  dispose(): void { for (const p of this.list) this.hide(p); }

  private walk(p: Person, dt: number, player: Vector3): void {
    const { view: v } = p, talking = this.speaker === p.npc.id, gap = flatDistance(v.position, p.goal);
    v.talking = toward(v.talking, Number(talking), dt * 4);
    const near = flatDistance(v.position, player) < 3.2, moves = gap > 0.25 && gap < PEOPLE.stroll && !talking && !this.upstairs(p);
    v.speed = toward(v.speed, moves ? PEOPLE.walk : 0, dt * 3);
    if (moves) {
      const { terrain, solids } = this.host.ctx, lift = this.lift(v.position), lost = p.detour.lost > DETOUR.patience;
      this.steer(p, gap, dt);
      at.set(-Math.sin(p.detour.yaw), 0, -Math.cos(p.detour.yaw));
      v.position.addScaledVector(at, Math.min(gap, v.speed * dt));
      if (!lost && gap > DETOUR.near) solids.pushOut(v.position, still.set(0, 0, 0), DETOUR.body, PEOPLE.tall);
      v.position.y = terrain.heightAt(v.position.x, v.position.z) + toward(lift, this.lift(p.goal), dt * DETOUR.climb);
    }
    const yaw = v.clip ? p.goalYaw : moves ? Math.atan2(-at.x, -at.z) : talking || near ? Math.atan2(v.position.x - player.x, v.position.z - player.z) : p.goalYaw;
    if (Math.abs(wrap(yaw - v.yaw)) > 1e-3) v.yaw = lerpAngle(v.yaw, yaw, ease(PEOPLE.turn, dt));
  }
  /** Hedef yönü kapalıysa bir yan seçer; duvarı o yanda tutarak yürür, çarptığı yerden hedefe yakınken yol açılınca ayrılır. */
  private steer({ view: { position }, goal, detour: d }: Person, gap: number, dt: number): void {
    if (d.side) d.lost += dt;
    if ((d.wait -= dt) > 0) return;
    d.wait = DETOUR.every;
    const straight = Math.atan2(position.x - goal.x, position.z - goal.z), look = Math.min(gap, DETOUR.look);
    const free = gap < DETOUR.near || d.lost > DETOUR.patience || ((!d.side || gap < d.from) && this.clear(position, straight, look));
    if (free) { d.side = 0; d.yaw = straight; return; }
    const base = d.side ? d.yaw - d.side * HUG : straight;
    for (let turn = 0; turn < Math.PI * 2; turn += DETOUR.turn) for (const side of d.side ? [d.side] : SIDES) {
      if (!this.clear(position, base + side * turn, look)) continue;
      if (!d.side) d.from = gap;
      d.side = side; d.yaw = base + side * turn;
      return;
    }
  }
  private clear(from: Vector3, yaw: number, reach: number): boolean {
    return this.host.ctx.solids.raycast(eye.copy(from).setY(from.y + DETOUR.eye), ray.set(-Math.sin(yaw), 0, -Math.cos(yaw)), reach, DETOUR.body) >= reach;
  }
  private lift(p: Vector3): number { return p.y - this.host.ctx.terrain.heightAt(p.x, p.z); }
  /** Durağa yerleştirir; durakta başkası varsa çevresindeki açık bir yere, yüzler birbirini örtmesin diye. */
  private settle(p: Person, home: Place): void {
    const { ctx } = this.host, { goal } = p, alone = (): boolean => this.list.every((o) => o === p || !o.around || o.goal.distanceTo(goal) > CROWD.apart);
    standOn(ctx, home, goal);
    if (alone()) return;
    const { y } = goal;
    for (const far of CROWD.rings) for (let i = 0; i < CROWD.turns; i++) {
      const a = (i * Math.PI * 2) / CROWD.turns, spot = { ...home, x: home.x + Math.sin(a) * far, z: home.z + Math.cos(a) * far };
      standOn(ctx, spot, goal); ray.set(spot.x - home.x, 0, spot.z - home.z).normalize();
      if (Math.abs(goal.y - y) < CROWD.step && alone() && !ctx.solids.pushOut(at.copy(goal), still.set(0, 0, 0), CROWD.room, PEOPLE.tall) && ctx.solids.raycast(eye.set(home.x, y + DETOUR.eye, home.z), ray, far, DETOUR.body) >= far) return;
    }
    standOn(ctx, home, goal);
  }
  /** Durağı başka katta: merdiveni görünmeden çıkar. */
  private upstairs({ view, goal }: Person): boolean { return Math.abs(this.lift(view.position) - this.lift(goal)) > DETOUR.floor; }
  private unseen({ view: { position }, goal }: Person, player: Vector3): boolean {
    if (this.speaker) return false;
    const { camera } = this.host.ctx;
    camera.getWorldDirection(ray);
    return [position, goal].every((p) => flatDistance(p, player) > DETOUR.unseen || eye.subVectors(p, camera.position).dot(ray) < 0);
  }
  private hide(p: Person): void { p.body?.object.removeFromParent(); p.body?.dispose(); p.body = null; }
  private leave(p: Person): void { this.hide(p); p.present = p.around = false; p.home = null; p.view.position.set(Infinity, 0, 0); }
}
/** Yönü verilmeyen durakta herkes başka yere bakar, ama hep aynı yere. */
const facing = (id: string): number => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 628; return h / 100; };
