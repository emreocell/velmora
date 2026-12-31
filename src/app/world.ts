/** Dünyanın takıldığı tek yer: arazi, su ve bitki `world/realm`den, yerler `world/layout`tan, yapı ve köprüler `world/settlements`ten gelir. */
import type { GameContext, System, Terrain } from '../contracts';
import { realPlaces, type Places } from '../game/places';
import type { Painter } from '../render';
import { makeCurrentsView } from '../world/layout/currentsView';
import { Ebb } from '../world/ebb';
import { openRealm } from '../world/realm';
import { gardenTrees, keepAt, Settlements } from '../world/settlements';
import type { WorldTerrain } from '../world/terrain';
import type { Scatter } from '../world/vegetation/scatter';

export interface World {
  readonly terrain: Terrain;
  readonly places: Places;
  readonly homes: Settlements;
  /** Ayna Koyu'nun gelgiti; `tide` 1 iken deniz yerindedir. */ readonly ebb: Ebb;
  /** Çizilen parçalar; `init` kayıt sırasıyla, `update` kamera yerleştikten sonra çağrılır. */ readonly parts: readonly System[];
  /** Işınlanmadan sonra yakın arazi ve ışıklar beklenmeden kurulur. */ snap(): void;
  /** Kameranın çevresindeki ekin tamam. */ readonly grown: boolean;
}

/** Yerleşimin dışına taşan patikalar da işlensin, metre. */
const PATHS_REACH = 12;

/** `from`: ilk karenin yeri; en önce onun yanı iner. */
export async function openWorld(ctx: GameContext, painter: Painter, from: { x: number; z: number } = realPlaces.start, seed?: number): Promise<World> {
  const { terrain, parts } = await openRealm(ctx, painter, { keep: keepAt, landmarks: gardenTrees, seed }), land = parts[0] as WorldTerrain, plants = parts.find((p) => p.id === 'scatter') as Scatter;
  const homes = new Settlements(terrain), pressed = homes.ground({ sample: () => 0 });
  for (const { data } of homes.sites) land.maps.press((x, z) => pressed.sample('road', x, z), data.centre[0], data.centre[1], data.radius + PATHS_REACH);
  // Açılış yalnız başlangıç köyünü bekler; en yakın yer kameradan seçilir.
  homes.patient = true;
  ctx.camera.position.set(from.x, terrain.heightAt(from.x, from.z), from.z);
  const ebb = new Ebb(land, homes);
  const currents: System = { id: 'akimlar', init: (c) => { c.scene.add(makeCurrentsView(land.uniforms, c.quality)); } };
  // Fenerler derlemeden önce yansın: ışık sayısı değişirse her şey yeniden derlenir. Son çizimi (`warm-up`) oyun kendisi yapar.
  const ahead = parts.findIndex((p) => p.id === 'compile');
  return { terrain, homes, ebb, places: realPlaces, parts: [...parts.slice(0, ahead), homes, currents, ebb, ...parts.slice(ahead + 1, -1)], snap: () => { land.snap(); homes.snap(); }, get grown() { return plants.grown; } };
}
