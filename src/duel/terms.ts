/** Oda kuralları: kaç silah, uçuş, can ve raunt. Odayı kuran seçer, sunucu denetler; ekran ve ağ bilmez. */
import { WEAPONS } from '../combat/balance';
import type { Weapon } from '../contracts';
import { HEALTH } from './balance';

export interface Terms {
  /** Bir oyuncunun maçta taşıdığı silah sayısı. */ arms: 1 | 2 | 3;
  fly: boolean;
  /** Canın katı; raundun süresi de bununla uzar. */ life: 1 | 1.5 | 2;
  /** Maçı alan raunt sayısı. */ wins: 1 | 2 | 3;
}
/** Seçenekler ekrandaki sırayla; ilki her zamanki kuraldır. */
export const CHOICES = { arms: [3, 2, 1], fly: [true, false], life: [1, 1.5, 2], wins: [2, 3, 1] } as const satisfies { [K in keyof Terms]: readonly Terms[K][] };
export const USUAL: Terms = { arms: 3, fly: true, life: 1, wins: 2 };
export const MOST_LIFE = 2;
/** Can bir iken bir raundun süresi, sn. */
export const ROUND_SECONDS = 90;

const RULES = Object.keys(CHOICES) as (keyof Terms)[];
const fits = (key: keyof Terms, x: unknown): boolean => (CHOICES[key] as readonly unknown[]).includes(x);
export const isTerms = (x: unknown): x is Terms => !!x && typeof x === 'object' && RULES.every((k) => fits(k, (x as Terms)[k]));
/** Yalnız bilinen kurallar; tanınmayan her biri her zamankidir. */
export const readTerms = (x: unknown): Terms => { const said = (x && typeof x === 'object' ? x : {}) as Partial<Terms>, pick = <K extends keyof Terms>(k: K): Terms[K] => (fits(k, said[k]) ? said[k]! : USUAL[k]); return { arms: pick('arms'), fly: pick('fly'), life: pick('life'), wins: pick('wins') }; };
export const sameTerms = (a: Terms, b: Terms): boolean => RULES.every((k) => a[k] === b[k]);

export const fullHealth = (t: Terms): number => HEALTH * t.life;
export const roundSeconds = (t: Terms): number => ROUND_SECONDS * t.life;
/** Berabere raunt sayılmaz; maç yine de bu kadar rauntta kapanır. */
export const mostRounds = (t: Terms): number => t.wins * 2 + 1;
/** Maça götürülen silahlar, değişim sırasıyla. İlk ele gelen `weapon`dır. */
export const kitOf = (gear: { weapon: Weapon; spare: Weapon }, { arms }: Terms): readonly Weapon[] => (arms === 3 ? WEAPONS : WEAPONS.filter((w) => w === gear.weapon || (arms === 2 && w === gear.spare)));
