/** İstemci ve kapı aynı kapalı sözlüğü kullanır. Metin, adres ve istemci saati yok. */
type Check<T> = (x: unknown) => x is T;
const one = <const T extends string[]>(...values: T): Check<T[number]> =>
  (x): x is T[number] => typeof x === 'string' && values.includes(x);
const integer = (max: number, min = 0): Check<number> =>
  (x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

export const MAX_FPS = 1000, MAX_EVENTS = 20, MAX_BYTES = 4095, MAX_MS = 60000;
export const regions = ['observatory','goldenfield','mirrorcove','windteeth','rootlibrary','froststrait','ashcrown','arena','diger'] as const;
export const SCREENS = ['title','play','pause','settings','map','gear','mastery','photo','poster','duel','duel-room','duel-end','duel-vow','duel-find','duel-rooms','duel-cups','duel-cup','birlikte','birlikte-oda','birlikte-son'] as const;
const match = ['duello', 'birlikte', 'turnuva'] as const, mode = one('hikaye', 'hafta', 'takim', ...match);
const lengths = { herbs: 5, spark: 2, sentinel: 3, drawing: 3, wind: 7, root: 5, frost: 5, tide: 8, heart: 6 };
export const steps = Object.entries(lengths).flatMap(([key,n]) => Array.from({ length: n }, (_,i) => key + '.' + i));
export const isStep = (x: unknown): x is `${keyof typeof lengths}.${number}` => typeof x === 'string' && steps.includes(x);
const kart = one('NVIDIA','AMD','Intel','Apple','Mali','Adreno','diger');
export const isQuality = one('low','mid','high','ultra');
const bolge = one(...regions), sure = integer(86400), count = integer(1000000);
const film = one('acilis','nobetci-once','nobetci-sonra','turna-once','turna-sonra','kok-once','kok-sonra',
  'geyik-once','geyik-sonra','kiyi-once','kiyi-sonra','ejder-once','ejder-sonra','kapanis-1','kapanis-2');
export const settings = ['lang','quality','music','effects','ambience','mouse','shake','reducedMotion','tiring','minimap','numbers','slowHold','keys','gauge','textSize'] as const;
export const spells = /^(sword|staff|bow)-((fire|frost|wind|storm)(-[12])?|seal)$/;
export function counter(k: string): boolean {
  return ['baglam','girdi.keys','girdi.pad','girdi.touch'].includes(k) || (k.startsWith('ayar.') && settings.some(v => v === k.slice(5)))
    || spells.test(k) || /^(sword-([123]|arc|rift)|staff-(shot|star|well)|bow-(shot|pierce|gale))$/.test(k);
}
const counters = (x: unknown): x is Record<string,number> =>
  record(x) && Object.entries(x).every(([k,v]) => counter(k) && count(v));
export const campaign = (s: string) => /^[a-z][a-z0-9_-]{0,31}$/.test(s);
export const source = (x: unknown): x is string => typeof x === 'string' && x.length <= 100 &&
  (x === 'dogrudan' || (x.startsWith('utm:') && campaign(x.slice(4))) || /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(x));
const fields = {
  site: { kaynak: source }, kaynak: { kaynak: source }, hamle: {},
  asama: { kod: integer(600000), menu: integer(600000), sahne: integer(600000) },
  sayac: { deger: counters },
  performans: { kart, kalite: isQuality, p50: integer(MAX_FPS), p5: integer(MAX_FPS), kare: count, uyarlanan: count },
  takilma: { bolge, yuz: count, uzun: count },
  gorev: { adim: isStep, ms: integer(MAX_MS) },
  olum: { bolge, x: integer(64,-64), z: integer(64,-64), neden: one('world','enemy','player','fire','wind','frost','storm','diger') },
  boss: { kim: one('stone-sentinel','cliff-crane','root-mother','frost-stag','last-guardian-storm','last-guardian-crown'),
    sure, sonuc: one('kazandi','oldu','birakti'), can: integer(100) },
  ustalik: { element: one('fire','frost','wind','storm'), basamak: integer(5,1) },
  film: { film, sonuc: one('izledi','atladi') },
  karsilasma: { mod: one(...match), sure, bekleme: sure, silah: one('sword','staff','bow'),
    sonuc: one('kazandi','kaybetti','berabere','birakti'), yol: one('robot','p2p','sunucu'),
    gecikme: one('yok','0-49','50-99','100-199','200+') },
  ayrilis: { ekran: one(...SCREENS) },
  acilis: {
    mod: mode, dil: one('tr','en'), cihaz: one('telefon','tablet','masaustu'),
    tarayici: one('Chrome','Edge','Firefox','Safari','Opera','diger'), ekran: one('kucuk','orta','buyuk'),
    kalite: isQuality, kart,
  },
  hazir: { menu: integer(600000), sahne: integer(600000) },
  nabiz: { mod: mode, ekran: one(...SCREENS) },
  mac: { mod: one(...match), durum: one('basladi','bitti'), sure: integer(86400), robot: (x: unknown): x is boolean => typeof x === 'boolean' },
  hikaye: { adim: isStep },
  kare: { p50: integer(MAX_FPS), p5: integer(MAX_FPS) },
  hata: { ad: one('Error','TypeError','RangeError','ReferenceError','SyntaxError','URIError','EvalError','AggregateError','DOMException'), satir: integer(10000000, 1) },
  cikis: {},
};
type Fields = typeof fields;
export type Name = keyof Fields;
export type Props<K extends Name> = { [P in keyof Fields[K]]: Fields[K][P] extends Check<infer T> ? T : never };
export type Sample = { [K in Name]: { tur: K } & Props<K> }[Name];
export interface Batch { kim: string; oturum: string; ms: number; olaylar: Sample[] }

const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
export function valid(x: unknown): x is Sample {
  if (!record(x) || typeof x.tur !== 'string' || !Object.hasOwn(fields, x.tur)) return false;
  const rules: Record<string, Check<unknown>> = fields[x.tur as Name];
  if (Object.keys(x).length !== Object.keys(rules).length + 1) return false;
  for (const k in rules) if (!Object.hasOwn(x, k) || !rules[k](x[k])) return false;
  if (x.tur === 'takilma') return Number(x.uzun) <= Number(x.yuz);
  if (x.tur === 'performans' && (Number(x.uyarlanan) > Number(x.kare) || !x.kare)) return false;
  return (x.tur !== 'kare' && x.tur !== 'performans') || Number(x.p5) <= Number(x.p50);
}
export const isId = (x: unknown): x is string => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x);
export function isBatch(x: unknown): x is Batch {
  return record(x) && Object.keys(x).length === 4 && isId(x.kim) && isId(x.oturum) && integer(MAX_MS)(x.ms)
    && Array.isArray(x.olaylar) && x.olaylar.length > 0 && x.olaylar.length <= MAX_EVENTS && x.olaylar.every(valid)
    && (x.olaylar.length === 1 || !x.olaylar.some(e => e.tur === 'site'));
}
