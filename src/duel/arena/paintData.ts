import { KeepMap } from '../../world/settlements/keep';
import { bakeLand, type LandTextures } from '../../world/vegetation/land';
import { LAND } from './land';
import type { ArenaPlan } from './plan';

export const ISLANDS = { half: 42, res: 512 };
export interface Paint { land: LandTextures; islands?: LandTextures }

function mapsOf(plan: ArenaPlan) {
  const keep = new KeepMap();
  keep.site(plan.site, plan.placed);
  return keep.over(plan.maps());
}

export function bake(plan: ArenaPlan): Paint {
  const maps = mapsOf(plan);
  const sheet = ({ half, res }: typeof LAND) => bakeLand(maps, -half, -half, half * 2, res);
  return { land: sheet(LAND), ...(plan.field.sky && { islands: sheet(ISLANDS) }) };
}

/** İki işçinin her biri yan yana iki kare boyar. Örnek merkezleri tam haritayla aynıdır. */
export function bakeRow(plan: ArenaPlan, row: 0 | 1): Paint[] {
  const maps = mapsOf(plan);
  return [0, 1].map((col) => {
    const square = ({ half, res }: typeof LAND) => bakeLand(maps, (col - 1) * half, (row - 1) * half, half, res / 2);
    return { land: square(LAND), ...(plan.field.sky && { islands: square(ISLANDS) }) };
  });
}
