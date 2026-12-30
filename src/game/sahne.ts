/** Yalnız testte çalışır: yerleşimlerin diskten okunan görünen üçgenleri. */
import type { Settlements } from '../world/settlements';
import { visible } from '../world/settlements/glb';
import { Sight } from '../world/settlements/sight';

export const sceneryOf = async ({ sites }: Settlements): Promise<Sight> => {
  const parts = [...new Set(sites.flatMap((s) => s.placed.map((p) => p.part)))], meshes = new Map(await Promise.all(parts.map(async (part) => [part, await visible(part)] as const)));
  return new Sight(sites, (part) => meshes.get(part) ?? null);
};
