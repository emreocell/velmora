/** Oda kuralları: kaç silah, uçuş, can ve raunt. Odayı kuran seçer, sunucu denetler; ekran ve ağ bilmez. */
import { WEAPONS } from '../combat/balance';
import type { Weapon } from '../contracts';
import { HEALTH } from './balance';

/** Maçın geçtiği yerler, ekrandaki sırayla. */
export const ARENAS = ['halka', 'gok', 'avlu', 'ova'] as const;
export type ArenaId = (typeof ARENAS)[number];

export interface Terms {
  arena: ArenaId;
  /** Bir oyuncunun maçta taşıdığı silah sayısı. */ arms: 1 | 2 | 3;
  fly: boolean;
  /** Canın katı; raundun süresi de bununla uzar. */ life: 1 | 1.5 | 2;
  /** Maçı alan raunt sayısı. */ wins: 1 | 2 | 3;
}
/** Seçenekler ekrandaki sırayla; ilki her zamanki kuraldır. */
export const CHOICES = { arena: ARENAS, arms: [3, 2, 1], fly: [true, false], life: [1, 1.5, 2], wins: [2, 3, 1] } as const satisfies { [K in keyof Terms]: readonly Terms[K][] };
export const USUAL: Terms = { arena: 'halka', arms: 3, fly: true, life: 1, wins: 2 };
export const MOST_LIFE = 2;
/** Can bir iken bir raundun süresi, sn. */
export const ROUND_SECONDS = 90;

const RULES = Object.keys(CHOICES) as (keyof Terms)[];
const fits = (key: keyof Terms, x: unknown): boolean => (CHOICES[key] as readonly unknown[]).includes(x);
/** Adaların arası boşluktur: burada uçuş kapatılamaz. */
export const alwaysFlies = (arena: ArenaId): boolean => arena === 'gok';
/** Arenayı bilmeyen eski istemcinin kuralları da geçerlidir; `readTerms` onları her zamanki yere koyar. */
export const isTerms = (x: unknown): x is Terms => !!x && typeof x === 'object' && RULES.every((k) => fits(k, (x as Terms)[k]) || (k === 'arena' && (x as Partial<Terms>).arena === undefined));
/** Yalnız bilinen kurallar; tanınmayan her biri her zamankidir. */
export const readTerms = (x: unknown): Terms => { const said = (x && typeof x === 'object' ? x : {}) as Partial<Terms>, pick = <K extends keyof Terms>(k: K): Terms[K] => (fits(k, said[k]) ? said[k]! : USUAL[k]); const arena = pick('arena'); return { arena, arms: pick('arms'), fly: alwaysFlies(arena) || pick('fly'), life: pick('life'), wins: pick('wins') }; };
export const sameTerms = (a: Terms, b: Terms): boolean => RULES.every((k) => a[k] === b[k]);

export const fullHealth = (t: Terms): number => HEALTH * t.life;
export const roundSeconds = (t: Terms): number => ROUND_SECONDS * t.life;
/** Berabere raunt sayılmaz; maç yine de bu kadar rauntta kapanır. */
export const mostRounds = (t: Terms): number => t.wins * 2 + 1;
/** Maça götürülen silahlar, değişim sırasıyla. İlk ele gelen `weapon`dır. */
export const kitOf = (gear: { weapon: Weapon; spare: Weapon }, { arms }: Terms): readonly Weapon[] => (arms === 3 ? WEAPONS : WEAPONS.filter((w) => w === gear.weapon || (arms === 2 && w === gear.spare)));
