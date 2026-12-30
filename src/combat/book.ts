/** Büyü kitabı: bütün tanımlar ve tepkime sahneleri tek yerde. */
import * as THREE from 'three';
import type { GameContext, SpellCast, SpellDef, SpellInstance } from '../contracts';
import { Act, type Stage } from './act';
import { REACTIONS, type ReactionId } from './balance';
import { blizzard, glassLightning, stormEye } from './reactions/cold';
import { blazeTwister, meltedGlass, steamBurst } from './reactions/fire';
import { SWORD_SEAL } from './spells/grand/sword';
import { STAFF_SEAL } from './spells/grand/staff';
import { BOW_SEAL } from './spells/grand/bow';
import { BOW_FIRE } from './spells/fire/bow';
import { STAFF_FIRE } from './spells/fire/staff';
import { SWORD_FIRE } from './spells/fire/sword';
import { BOW_FROST } from './spells/frost/bow';
import { STAFF_FROST } from './spells/frost/staff';
import { SWORD_FROST } from './spells/frost/sword';
import { STAFF_STORM } from './spells/staff-storm';
import { BOW_STORM } from './spells/storm/bow';
import { SWORD_STORM } from './spells/storm/sword';
import { BOW_WIND } from './spells/wind/bow';
import { STAFF_WIND } from './spells/wind/staff';
import { SWORD_WIND } from './spells/wind/sword';

export const SEAL_ACTS: readonly SpellDef[] = [SWORD_SEAL, STAFF_SEAL, BOW_SEAL];
/** `Act` tabanlı olanlar; `warmActs` bunları hazırlar. */
export const ACTS: readonly SpellDef[] = [SWORD_FIRE, SWORD_FROST, SWORD_WIND, SWORD_STORM, STAFF_FIRE, STAFF_FROST, STAFF_WIND, BOW_FIRE, BOW_FROST, BOW_WIND, BOW_STORM, ...SEAL_ACTS];
export const ALL: readonly SpellDef[] = [...ACTS, STAFF_STORM];

const STAGES: Record<ReactionId, Stage> = { 'fire-wind': blazeTwister, 'frost-storm': glassLightning, 'fire-frost': steamBurst, 'wind-storm': stormEye, 'frost-wind': blizzard, 'fire-storm': meltedGlass };

/** `dir`: tepkimeyi doğuran vuruşun yönü; hortum ve tipi o yana yürür. */
export const castReaction = (ctx: GameContext, id: ReactionId, point: THREE.Vector3, dir: THREE.Vector3, seed: number, power = 1): SpellInstance => {
  const target = point.clone(); target.y = ctx.terrain.heightAt(target.x, target.z); const cast: SpellCast = { origin: target.clone(), target, dir: dir.clone(), seed, power };
  return new Act(ctx, cast, id, REACTIONS[id], STAGES[id]);
};
export const REACTION_IDS = Object.keys(REACTIONS) as ReactionId[];
export const isReaction = (id: string): id is ReactionId => id in REACTIONS;
/** Tepkimeler de `warmActs` ile hazırlanır. */
export const REACTION_CASTS: readonly Pick<SpellDef, 'cast'>[] = REACTION_IDS.map((id) => ({ cast: (ctx, c) => castReaction(ctx, id, c.target, c.dir, c.seed) }));
