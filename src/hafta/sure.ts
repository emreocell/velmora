import { PARTY, PURSE, hasteOf } from '../birlikte/balance';
import type { Kind } from '../birlikte/protocol';
import { BELL, WRIST } from '../creatures/sentinel/moves';
import type { Challenge } from './kural';

export const COUNT = PARTY.count * 1000;
export const DOUBLE = 2;
export const LIGHT = hasteOf(PARTY.most);
/** Modelleri Worker'a taşımadan aynı toplam can. Robot sınaması her modeli karşılaştırır. */
const HP: Record<Kind, number> = {
  'stone-sentinel': WRIST.hp * 2 + BELL, 'frost-stag': 7500, 'cliff-crane': 9600,
  'root-mother': 10000, 'last-guardian-storm': 2 * 7600,
};
export const health = (kind: Kind): number => HP[kind];
/** En iyi koşul: her vuruş açık noktaya, Kök Ana'ya ateş. */
function leastDamage({ kind, rule }: Challenge): number {
  const soft = 1.5, fire = kind === 'root-mother' ? 1.7 : 1;
  const bonus = rule === 'bow' || rule === 'blend' ? DOUBLE : rule === 'rush' ? 1 / LIGHT : 1;
  return health(kind) / (soft * fire * bonus);
}
export const minimumHits = (round: Challenge): number => Math.max(3, Math.ceil(leastDamage(round) / PURSE.blow));
/** Sayım hariç, ms. */
export function minimum(round: Challenge): number {
  // Üç aşamada iki kez 2,3 sn dokunulmazlık. Nöbetçi'nin çanına yıldırım her an işler.
  const floor = round.kind === 'stone-sentinel' ? 1 : 4.5;
  return Math.floor(1000 * Math.max(floor, (leastDamage(round) - PURSE.most) / PURSE.perSecond));
}
