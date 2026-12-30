/** Basılı tutulan büyüler. Bir kademeye kendi sahnesini vermek için dosyasını ekle, `HELD_SCENES` içine satırını yaz; satırı olmayan ortak yoldan gider. */
import type { Localized, SpellDef } from '../../../contracts';
import { spell, type ActDef, type Stage } from '../../act';
import { HELD, SPELLS, SPELL_IDS, heldId, type HeldId, type HeldTier, type SpellId } from '../../balance';
import { BOW_FIRE } from '../fire/bow';
import { STAFF_FIRE } from '../fire/staff';
import { SWORD_FIRE } from '../fire/sword';
import { BOW_FROST } from '../frost/bow';
import { STAFF_FROST } from '../frost/staff';
import { SWORD_FROST } from '../frost/sword';
import { STAFF_STORM } from '../staff-storm';
import { BOW_STORM } from '../storm/bow';
import { SWORD_STORM } from '../storm/sword';
import { BOW_WIND } from '../wind/bow';
import { STAFF_WIND } from '../wind/staff';
import { SWORD_WIND } from '../wind/sword';
import { emberRain } from './fire/bow';
import { highNoon } from './fire/staff';
import { redHarvest } from './fire/sword';
import { bellOfIce } from './frost/bow';
import { longWinter } from './frost/staff';
import { glacierRoad } from './frost/sword';
import { grand } from './grand';
import { GRAND_SPELLS, strong } from './names';
import { stormTier } from './storm';
import { BOW_STORM_HELD } from './storm/bow';
import { lastWord } from './storm/staff';
import { SWORD_STORM_HELD } from './storm/sword';
import { BOW_WIND_HELD } from './wind/bow';
import { STAFF_WIND_HELD } from './wind/staff';
import { SWORD_WIND_HELD } from './wind/sword';

export { GATHERING } from './gather';

/** Örnek: `'sword-fire-2': redHarvest`. Sahne `a.num` içinde kademenin hasarını ve alanını bulur. */
export const HELD_SCENES: Partial<Record<HeldId, Stage>> = {
  'sword-wind-1': SWORD_WIND_HELD[1], 'sword-wind-2': SWORD_WIND_HELD[2], 'bow-wind-1': BOW_WIND_HELD[1], 'bow-wind-2': BOW_WIND_HELD[2],
  'staff-wind-1': STAFF_WIND_HELD[1], 'staff-wind-2': STAFF_WIND_HELD[2],
  'sword-storm-1': SWORD_STORM_HELD[1], 'sword-storm-2': SWORD_STORM_HELD[2], 'bow-storm-1': BOW_STORM_HELD[1], 'bow-storm-2': BOW_STORM_HELD[2], 'staff-storm-2': lastWord,
  'sword-fire-2': redHarvest,
  'sword-frost-2': glacierRoad,
  'staff-fire-2': highNoon,
  'staff-frost-2': longWinter,
  'bow-fire-2': emberRain,
  'bow-frost-2': bellOfIce,
};

const BASES: Record<Exclude<SpellId, 'staff-storm'>, ActDef> = {
  'sword-fire': SWORD_FIRE, 'sword-frost': SWORD_FROST, 'sword-wind': SWORD_WIND, 'sword-storm': SWORD_STORM, 'staff-fire': STAFF_FIRE, 'staff-frost': STAFF_FROST, 'staff-wind': STAFF_WIND,
  'bow-fire': BOW_FIRE, 'bow-frost': BOW_FROST, 'bow-wind': BOW_WIND, 'bow-storm': BOW_STORM,
};
const nameOf = (id: SpellId, tier: HeldTier): Localized => { const { weapon, element } = SPELLS[id]; return tier === 2 ? GRAND_SPELLS[weapon][element] : strong((id === 'staff-storm' ? STAFF_STORM : BASES[id]).name); };
const define = (id: SpellId, tier: HeldTier): SpellDef => {
  const held = heldId(id, tier), own = HELD_SCENES[held], name = nameOf(id, tier); if (own) return spell(held, HELD[held], name, own);
  return id === 'staff-storm' ? stormTier(tier, name) : spell(held, HELD[held], name, grand(id, tier, BASES[id].stage));
};
export const HELD_SPELLS: readonly SpellDef[] = SPELL_IDS.flatMap((id) => [define(id, 1), define(id, 2)]);
