import { Camera, type InstancedBufferGeometry, type Mesh, Scene, Texture } from 'three';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { GameContext, Quality } from '../../contracts';
import { FILES, readData, testField } from '../layout/testWorld';
import type { HeightField } from '../terrain/field';
import { GroundMaps } from '../terrain/maps';
import { unpack } from '../terrain/packed';
import { Field } from './field';
import { grow, type Order } from './sow';

let terrain: HeightField, maps: GroundMaps;
beforeAll(async () => { terrain = await testField(); maps = new GroundMaps(await unpack(readData(FILES[1]))); });
afterEach(() => { vi.unstubAllGlobals(); });

/** Karo gölgede ekilir, yanıt sonraki dilimde gelir; `broken` olunca işçi düşer. */
class Hand {
  static all: Hand[] = []; static broken = false;
  onmessage: ((e: { data: unknown }) => void) | null = null; onerror: (() => void) | null = null; gone = false;
  constructor() { Hand.all.push(this); }
  postMessage(order: Order): void { setTimeout(() => { if (this.gone) return; if (Hand.broken) this.onerror?.(); else this.onmessage?.({ data: grow(order) }); }); }
  terminate(): void { this.gone = true; }
}
const hire = (broken = false): void => { Hand.all = []; Hand.broken = broken; vi.stubGlobal('Worker', Hand); vi.stubGlobal('navigator', { hardwareConcurrency: 8 }); };

const open = async (quality: Quality): Promise<{ ctx: { quality: Quality; scene: Scene; camera: Camera }; field: Field }> => {
  const camera = new Camera(); camera.position.set(0, terrain.heightAt(0, 520) + 3, 520);
  const ctx = { scene: new Scene(), camera, quality, terrain, loadTexture: async () => new Texture() }, field = new Field(ctx as unknown as GameContext, maps);
  await field.init();
  return { ctx, field };
};
const tiles = (scene: Scene): Mesh<InstancedBufferGeometry>[] => { const out: Mesh<InstancedBufferGeometry>[] = []; scene.traverseVisible((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh<InstancedBufferGeometry>); }); return out; };
/** Görünen her bitkinin yeri; karo sırasından bağımsız. */
const print = (scene: Scene): Map<string, number> => new Map(tiles(scene).map((m) => {
  const g = m.geometry, c = g.boundingSphere!.center; let sum = g.instanceCount;
  for (const name of ['aRoot', 'aLook', 'aSlope']) { const a = g.getAttribute(name), n = g.instanceCount * a.itemSize; for (let i = 0; i < n; i++) sum = (Math.imul(sum, 31) + Math.round((a.array[i] as number) * 64)) | 0; }
  return [`${m.name} ${c.x} ${c.z}`, sum];
}));
const settle = async (field: Field): Promise<void> => { for (let i = 0; !field.grown && i < 4000; i++) { field.update(); await new Promise((d) => setTimeout(d)); } expect(field.grown).toBe(true); };

it('ultra açıldığında tarla doludur; işçinin ektiği ana döngününkiyle aynıdır', async () => {
  const plain = await open('ultra'); await settle(plain.field);
  hire(); const { ctx, field } = await open('ultra');
  expect(field.grown).toBe(true); expect(Hand.all.length).toBe(3);
  const crop = print(ctx.scene); expect(crop.size).toBeGreaterThan(1000); expect(crop).toEqual(print(plain.ctx.scene));
  field.dispose(); plain.field.dispose(); expect(Hand.all.every((h) => h.gone)).toBe(true); expect(ctx.scene.children).toHaveLength(0);
}, 40000);

it('ayardan ultraya geçerken eski tarla yenisi bitene kadar ekranda kalır', async () => {
  hire(); const { ctx, field } = await open('high'); field.update();
  const before = print(ctx.scene); expect(before.size).toBeGreaterThan(100);
  ctx.quality = 'ultra'; field.setQuality('ultra');
  let frames = 0;
  while (!field.grown || frames === 0) { field.update(); if (!field.grown) expect(tiles(ctx.scene)).toHaveLength(before.size); await new Promise((d) => setTimeout(d)); if (++frames > 4000) break; }
  expect(frames).toBeGreaterThan(1); expect(tiles(ctx.scene).some((m) => m.name === 'ot 480 m')).toBe(true); expect(tiles(ctx.scene).some((m) => m.name === 'ot 215 m')).toBe(false);
  // Dönüşte de boşluk olmaz.
  ctx.quality = 'high'; field.setQuality('high'); expect(tiles(ctx.scene).some((m) => m.name === 'ot 480 m')).toBe(true);
  await settle(field); expect(print(ctx.scene)).toEqual(before); field.dispose();
}, 40000);

it('yolda vazgeçilen karonun geç gelen ekini yeni yerine asılmaz', async () => {
  hire(); const { ctx, field } = await open('ultra');
  const go = (x: number, z: number): void => { ctx.camera.position.set(x, terrain.heightAt(x, z) + 3, z); };
  for (let i = 1; i <= 6; i++) { go(i * 90, 520); field.update(); if (i % 2) await new Promise((d) => setTimeout(d)); }
  go(0, 520); field.update(); await settle(field); const back = print(ctx.scene); field.dispose();
  vi.unstubAllGlobals(); const plain = await open('ultra'); await settle(plain.field); expect(back).toEqual(print(plain.ctx.scene)); plain.field.dispose();
}, 40000);

it('işçi düşerse ekim ana döngüde tamamlanır', async () => {
  hire(true); const { ctx, field } = await open('ultra'); await settle(field);
  expect(Hand.all.every((h) => h.gone)).toBe(true); expect(tiles(ctx.scene).length).toBeGreaterThan(1000); field.dispose();
}, 40000);
