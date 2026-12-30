/**
 * Ayna Koyu'nun ikinci bölümünün akışa bağlandığı tek yer: gelgit, Camsırt ve fenerin ışığı.
 * Gök yırtılınca deniz çekilir, Camsırt kumda kalır; oyuncu ışığı onun üstünde tutunca deniz döner ve o gider.
 * Balinanın yerini, yönünü ve şişelerini kendi modeli bilir; görev eşyası oradan alır, `plan.ts` çapaları yalnız modelden önceki yerdir.
 */
import { Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { Glassback, WAKE_TIME, type Berth } from '../creatures/glassback';
import type { HushBody } from '../creatures/hush';
import { QUESTS } from '../story/quests';
import { makeLight, seaLevel, WHALE_BERTH, type LightBody } from '../world/ebb';
import type { Journey } from './journey';
import { toward } from '../player/maths';
import type { Spot } from './things';

/** Dünyanın gelgiti (`world.ebb`): akış yalnız bu iki değeri yazar. */
export interface Sea { /** 0 bütünüyle çekik, 1 yerinde. */ tide: number; /** Işığın kuma değdiği yer. */ light: { x: number; z: number } | null }
export interface CoveParts {
  sea?: Sea; whale?(ctx: GameContext, berth: Berth): Glassback | Promise<Glassback>;
  light?(ctx: GameContext): LightBody; hush?(ctx: GameContext): HushBody;
}

export const LETTER = 'oda-letter';
const COLLECT = QUESTS.find((q) => q.id === 'tide')!.steps.findIndex(({ when }) => when.on === 'collect');
/** Gövdenin kurulduğu ve bırakıldığı uzaklık, m; yüklenemezse yeniden denenen süre, sn. */
const SHOWN = 460, DROPPED = 550, RETRY = 5;
/** Gelgitin hızı, saniyede: çekiliş, ışığı izleyiş, dönüş. */
const PACE = { out: 1 / 20, lured: 0.12, home: 1 / 14 };
/** Lamba yanınca ve Camsırt'ın üstünde tutulunca suyun geldiği yer. */
const LURED = { lit: 0.16, held: 0.42 };

export class Cove {
  /** Camsırt'ın yattığı yer: göğsünün altındaki kum. */ readonly whale = new Vector3();
  /** Camsırt; uzaktayken ve deniz yerindeyken null. */ body: Glassback | null = null;
  private readonly sea: Sea;
  private readonly spot = { x: 0, z: 0 };
  private readonly view = { to: new Vector3(), on: false };
  private light: LightBody | null = null;
  /** Lamba sahnesi bu karede ışığı tuttu; ne kadar tuttuğu 0..1. */ private called = false; private held = 0;
  /** Uyanalı geçen süre. */ private awake = 0;
  /** Kayıt yeni açıldı: deniz beklemeden yerini alır. */ private fresh = true;
  private wait = 0;
  /** Süren yüklemenin sırası; geç inen model eskiyse atılır. */ private order = 0;
  private coming = false;

  constructor(private readonly host: { ctx: GameContext; journey: Journey; parts: CoveParts; /** Alınmamış görev eşyaları. */ left(): readonly Spot[] }) {
    const { ctx: { terrain }, parts } = host, { x, z } = WHALE_BERTH;
    this.whale.set(x, terrain.heightAt(x, z), z);
    this.sea = parts.sea ?? { tide: 1, light: null };
  }
  /** Deniz çekik, Camsırt kumda. */
  get ashore(): boolean { const { journey } = this.host; return journey.has('sky.torn') && !journey.has('tide.returned'); }
  /** Işık yanıyor, deniz geri geliyor. */
  get returning(): boolean { return !this.ashore && this.view.on; }
  get loading(): boolean { return this.coming; }
  /** Fener sahnesi her karede ışığın değdiği yeri ve Camsırt'ın üstünde ne kadar tutulduğunu verir. */
  shine(to: Vector3, held: number): void { this.view.to.copy(to); this.called = true; this.held = held; }
  /** Deniz beklemeden hikâyenin yerini alır. */
  settle(): void { this.fresh = true; this.sea.tide = this.ashore ? 0 : 1; }

  /** Görev eşyaları dizildikten sonra çağrılır. `player`: oyuncunun yeri; kalkan balina onu yana iter. */
  update(dt: number, time: number, player: Vector3): void {
    this.flow(dt); this.glow(dt);
    const { ashore, whale } = this, away = whale.distanceTo(player);
    if (this.called && this.held > 0 || this.awake > 0) this.awake += dt;
    if (ashore && !this.body && !this.coming && away < SHOWN && (this.wait -= dt) <= 0) this.fetch();
    this.called = false;
    const { body } = this;
    if (!body) return;
    if (body.state !== 'rising' && this.awake > 0) body.state = 'waking';
    if (!ashore) { if (body.state === 'beached') { body.state = 'waking'; this.awake = Math.max(this.awake, dt); } else if (this.awake > WAKE_TIME && body.state === 'waking') body.state = 'rising'; }
    body.update(dt, time, seaLevel(body.object.position.x, body.object.position.z));
    body.sweep(player, dt);
    if (body.state === 'gone' || away > DROPPED) { this.drop(); return; }
    this.sort(body);
  }
  reset(): void { this.drop(); this.douse(); this.awake = this.held = this.wait = 0; this.called = false; this.fresh = true; }
  dispose(): void { this.drop(); this.douse(); }

  private flow(dt: number): void {
    const { sea, ashore, called, view, spot } = this, goal = !ashore ? 1 : called ? LURED.lit + (LURED.held - LURED.lit) * this.held : 0;
    sea.tide = this.fresh ? goal : toward(sea.tide, goal, dt * (goal < sea.tide ? PACE.out : ashore ? PACE.lured : PACE.home));
    this.fresh = false;
    // Işık, deniz bütünüyle dönene dek yanar.
    view.on = called || (!ashore && this.light !== null && sea.tide < 1);
    if (view.on) { spot.x = view.to.x; spot.z = view.to.z; }
    sea.light = view.on ? spot : null;
  }
  private glow(dt: number): void {
    const { ctx, parts } = this.host, { view } = this;
    if (view.on && !this.light) { this.light = (parts.light ?? makeLight)(ctx); ctx.scene.add(this.light.object); }
    this.light?.update(dt, view);
    if (!view.on && this.light?.dark) this.douse();
  }
  private douse(): void { this.light?.dispose(); this.light = null; this.view.on = false; this.sea.light = null; }

  private fetch(): void {
    const { ctx, parts } = this.host, { x, y, z } = this.whale, order = ++this.order;
    const made = (parts.whale ?? Glassback.load)(ctx, { x, y, z, yaw: WHALE_BERTH.yaw });
    if (!(made instanceof Promise)) { this.settleIn(made); return; }
    this.coming = true;
    made.then((body) => { if (order === this.order && this.ashore) this.settleIn(body); else body.dispose(); }, (error: unknown) => { this.wait = RETRY; console.warn('Camsırt yüklenemedi', error); })
      .finally(() => { if (order === this.order) this.coming = false; });
  }
  private settleIn(body: Glassback): void { body.heading = WHALE_BERTH.heading; this.body = body; }
  private drop(): void { this.order++; this.coming = false; this.body?.dispose(); this.body = null; }

  /** Sırtta kalan şişeler görev eşyasının yeridir; alınanlar sırttan kalkar. */
  private sort(body: Glassback): void {
    const { journey, left } = this.host, step = journey.state.step.tide ?? 0;
    if (step < COLLECT) return;
    const spots = left();
    body.lettersAt.forEach((at, i) => {
      const spot = step === COLLECT ? spots.find((s) => s.key === `${LETTER}-${i + 1}`) : undefined;
      if (spot) spot.position.copy(at); else if (body.has(i)) body.take(i);
    });
  }
}
