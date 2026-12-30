/** Çekilen deniz: Ayna Koyu'nun gelgiti. `tide` 1 iken bugünkü koy, 0 iken kuru yatak; arası ışığı izleyerek dönen su.
 *  Görev akışı yalnız `tide`i ve `light`ı verir; su düzeyini soran her yer (`terrain.waterAt`) kendiliğinden doğru cevap alır. */
import type { Matrix4, Mesh } from 'three';
import type { GameContext, Quality, System, Terrain } from '../../contracts';
import { type Placed, moorings, type Settlements } from '../settlements';
import type { WorldTerrain } from '../terrain';
import { waterUniforms } from '../water/paint';
import { Litter } from './litter';
import { makeEbbSea } from './sea';
import { BERTH, HEART, seaLevel, setTide } from './tide';

export { type LightBody, type LightView, Lamp, LENS, makeLight } from './lamp';
export { seaLevel } from './tide';
/** Camsırt'ın yattığı yer ve açığa çıkarken döneceği yön. */
export const WHALE_BERTH = { ...BERTH, heading: -Math.PI / 2 } as const;

/** Kamera bu kadar yaklaşınca yatağın eşyası iner, m. */
const APPROACH = 460;
/** Yatağın eşyası görünür kaldığı uzaklık, m. */
const SEEN = 520;
/** Balinanın yatağı ve çevresi boş kalır, m. */
const BERTH_CLEAR = 20;
/** Saniyede bu kadar gelgit, köpüğü bütünüyle kabartır. */
const RUSH = 0.05, FLOW_EASE = 1.5;
/** Tekne: suda duruş derinliği, kumda yatışı (radyan). */
const HULL_DEEP = 0.42, HULL_SUNK = 0.14, HEEL = 0.36, HEEL_FROM = 0.5;

export class Ebb implements System {
  readonly id = 'ebb';
  /** 0 bütünüyle çekilmiş, 1 bugünkü deniz. */ tide = 1;
  /** Lambanın kumdaki yeri; dönen su buraya doğru önden koşar. */ light: { x: number; z: number } | null = null;
  private ctx!: GameContext;
  private sea!: Mesh;
  private litter: Litter | null = null;
  private ready = false;
  private standing = false;
  private last = 1;
  private flow = 0;

  constructor(private readonly land: WorldTerrain, private readonly homes: Pick<Settlements, 'sites'> | null) {}

  init(ctx: GameContext): void { this.ctx = ctx; this.setQuality(ctx.quality); moorings.ground = null; }
  setQuality(q: Quality): void { this.drop(); this.sea = makeEbbSea(waterUniforms(this.land), q); this.ctx.scene.add(this.sea); }
  /** Yatağın eşyası hazır mı; lab ve geçiş ekranı bekler. */
  get settled(): boolean { return this.tide >= 1 || this.ready; }

  update(dt: number, time = 0): void {
    const moved = Math.abs(this.tide - this.last) / Math.max(dt, 1e-3); this.last = this.tide;
    this.flow += (Math.min(1, moved / RUSH) - this.flow) * (1 - Math.exp(-FLOW_EASE * dt)); setTide(this.tide, this.flow, this.light);
    const out = this.tide < 1, { x, z } = this.ctx.camera.position, away = Math.hypot(x - HEART.x, z - HEART.z);
    this.sea.visible = out; moorings.ground = out ? ground(this.land.field) : null;
    if (out && !this.litter && away < APPROACH) void this.bring();
    if (!this.litter) return;
    // Dönen denizde yüzen tekneler, oyuncu koydan uzaklaşana dek kalır.
    const near = away < SEEN, boats = near && (out || this.litter.boats.visible); this.litter.group.visible = out && near; this.litter.boats.visible = boats;
    if (!this.ready) return;
    if (boats) this.litter.float(seaLevel, time);
    if (boats !== this.standing) this.stand(boats);
  }

  /** Yatağın eşyasını indirir; ikinci çağrı aynı sözü döner. */
  bring(): Promise<void> { return (this.coming ??= this.fetch()); }
  private coming: Promise<void> | null = null;
  private async fetch(): Promise<void> {
    const { field } = this.land, jetties = (this.homes?.sites ?? []).flatMap((s) => s.placed.filter((p: Placed) => p.part === 'bolge/mirrorcove/iskele'));
    this.litter = new Litter(this.ctx, (x, z) => field.groundAt(x, z), jetties, [{ x: WHALE_BERTH.x, z: WHALE_BERTH.z, r: BERTH_CLEAR }]);
    await this.litter.load(); this.ctx.scene.add(this.litter.group, this.litter.boats); this.ready = true;
  }
  private stand(on: boolean): void { this.standing = on; for (const s of this.litter!.solids) if (on) this.ctx.solids.add(s); else this.ctx.solids.remove(s); }

  private drop(): void { if (!this.sea) return; this.sea.removeFromParent(); this.sea.geometry.dispose(); (this.sea.material as { dispose(): void }).dispose(); }
  dispose(): void { if (this.standing) this.stand(false); this.litter?.dispose(); this.drop(); setTide(1); moorings.ground = null; }
}

/** Demirli tekneyi suyun ya da kumun üstüne oturtur; dönen değer teknenin ne kadar yüzdüğüdür. */
const ground = (field: Pick<Terrain, 'heightAt'>) => (p: Placed, m: Matrix4, tilt: Matrix4): number => {
  const sea = seaLevel(p.x, p.z), bed = field.heightAt(p.x, p.z), afloat = Math.min(1, Math.max(0, (sea - HULL_DEEP - bed + HULL_SUNK) / HEEL_FROM));
  if (p.y > 0) return 1;
  m.multiply(tilt.makeRotationZ((1 - afloat) * HEEL * (Math.sin(p.x * 3.1 + p.z) > 0 ? 1 : -1))).elements[13] = Math.max(sea - HULL_DEEP, bed - HULL_SUNK);
  return afloat;
};
