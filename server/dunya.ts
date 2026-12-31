/** Birlikte odalarının dünyası: gerçek zemin, inlerin yeri ve koruyucu modelleri açılışta bir kez diskten okunur, odalar paylaşır. Hiçbir şey çizilmez. */
import { readFile } from 'node:fs/promises';
import type { Object3D } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Den, type Grounds } from '../src/birlikte/den';
import { Lair, type Site } from '../src/birlikte/lair';
import { KINDS, type Kind } from '../src/birlikte/protocol';
import type { GameContext } from '../src/contracts';
import { modelLoader } from '../src/core/modelLoader';
import { createRng } from '../src/core/rng';
import { pictureless, stubCanvas } from '../src/core/screenless';
import { Solids } from '../src/core/solids';
import { realPlaces } from '../src/game/places';
import { Settlements } from '../src/world/settlements';
import { HeightField } from '../src/world/terrain/field';
import { unpack } from '../src/world/terrain/packed';
import { makeOverlay } from '../src/world/water/ice';

/** Oyunun kendi tohumu: buzun levhaları sekmedekiyle aynı yerde olsun. */
const WORLD_SEED = 1;
const FILES = new URL('../public/', import.meta.url);

/** Modeller resimsiz okunur; her oda iskeletin kendi kopyasını alır, köşeler paylaşılır. */
function shelf(): GameContext['loadModel'] {
  const kept = new Map<string, Promise<Object3D>>(), loader = modelLoader();
  const read = async (path: string): Promise<Object3D> => (await loader.parseAsync(pictureless(await readFile(new URL(path, FILES))), '')).scene;
  return async (url) => { const path = url.slice(url.indexOf('models/')); let model = kept.get(path); if (!model) kept.set(path, model = read(path)); return clone(await model); };
}
/** İnlerin yeri, yerleşimlerin katılarıyla sekmedeki aramanın aynısından çıkar. */
function sitesOf(terrain: HeightField): Map<Kind, Site> {
  const solids = new Solids(); for (const s of new Settlements(terrain).solids) solids.add(s);
  const lair = new Lair({ terrain, solids } as unknown as GameContext, realPlaces);
  return new Map(KINDS.map((kind) => { lair.go(kind); return [kind, { home: lair.home.clone(), front: lair.front }]; }));
}

export async function openGrounds(): Promise<Grounds> {
  stubCanvas(); const self = globalThis as { Path2D?: unknown; createImageBitmap?: unknown }; self.Path2D ??= class {}; self.createImageBitmap ??= () => Promise.reject(new Error('sunucuda resim yok'));
  const file = await readFile(new URL('world/yukseklik.bin', FILES)), terrain = new HeightField(await unpack(new Uint8Array(file).buffer));
  terrain.overlay = makeOverlay(terrain, createRng(WORLD_SEED).fork('ice')).overlay;
  return { terrain, places: realPlaces, sites: sitesOf(terrain), loadModel: shelf() };
}
/** Bütün koruyucular bir kez kurulup bırakılır: bozuk ya da eksik dosya açılışta görülür, ilk oda beklemez. */
export async function openDens(): Promise<(seed: number) => Den> {
  const grounds = await openGrounds(), first = new Den(1, grounds);
  try { for (const kind of KINDS) await first.rehearse(kind); } finally { first.dispose(); }
  return (seed) => new Den(seed, grounds);
}
