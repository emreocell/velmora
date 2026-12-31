/** Birlikte dövüşün bütün sayıları. Bir kişide hepsi hikâyenin aynısıdır. */
import { REACTION_WINDOW } from '../combat/balance';
import type { Kind } from './protocol';

export const PARTY = {
  most: 4, /** Dövüş en az bu kadar kişiyle açılır. */ least: 2,
  /** Sayım; en uzun giriş buna sığar, sn. */ count: 5,
  /** Düşen bu kadar bekler; kaldıran bu kadar basılı tutar, sn. */ down: 20, lift: 2,
  /** Kaldırmak için yakınlık, m; oda gecikmeye pay bırakır. */ reach: 3, slack: 1.6,
  /** Kalkanın canı, payı; dokunulmadığı süre, sn. */ risen: 0.4, safe: 1.5,
  /** Kopan koltuk bu kadar bekler, sn. */ hold: 15,
  /** Sonuçta biri "tekrar" dedikten sonra ötekiler bu kadar beklenir, sn. */ nudge: 12,
} as const;

/** Kişi başına artışlar: can payı, duruşun can payına eklenen direnci, hasar payı ve hamle arasının kısalması. */
const PER = { heft: 0.8, grip: 0.8, might: 0.05, haste: 0.12 } as const;
/** `n` ayakta dövüşen; biri düşünce ya da çıkınca kalanların işi orantılı azalır. */
export const heftOf = (n: number): number => 1 + PER.heft * (Math.max(1, n) - 1);
/** Bekçinin dövüşü kısadır; bir çöküş fazlası süreyi hemen yer. */
const FIRM: Partial<Record<Kind, number>> = { 'stone-sentinel': 1.2 };
export const gripOf = (n: number, kind?: Kind): number => 1 + ((kind && FIRM[kind]) ?? PER.grip) * (Math.max(1, n) - 1);
export const mightOf = (n: number): number => 1 + PER.might * (Math.max(1, n) - 1);
/** Dolanış süresinin katı: vuruşun hazırlığı kısalmaz, yalnız araları. */
export const hasteOf = (n: number): number => 1 - PER.haste * (Math.max(1, n) - 1);

/** İki kişinin elementi bu süre içinde koruyucuda buluşursa tepkime doğar, bu katla vurur; iki ortak tepkime arası, sn. */
export const TOGETHER = { window: REACTION_WINDOW, power: 1.25, rest: 5 } as const;

/** Koruyucuya bildirilen vuruşun sınırı: tek vuruş, saniyede dolan kese ve kesenin boyu. */
export const PURSE = { blow: 900, perSecond: 240, most: 1800 } as const;
/** Sunucu varken yine de doğrudan kurulan odanın kodu bu harfle başlar; sunucununki başlamaz. Giren, nereye soracağını koddan bilir. */
export const ASIDE = 'Z';
/** Koruyucunun hâli saniyede bu kadar yollanır. */
export const GUARD_EVERY = 1 / 15;

/** Koruyucu kime döner: yakınlık, son saniyelerde verdiği hasar, üst üste bakılmanın cezası; `whim` küçük bir kararsızlık. */
export const HEED = { near: 1, reach: 14, heat: 1.1, fade: 6, stale: 0.75, whim: 0.35 } as const;
