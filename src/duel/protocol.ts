/** İletiler ve biçim denetimi. İki uç da bu dosyayı kullanır; sunucu burada geçmeyen hiçbir şeyi işlemez. */
import { HEALTH, ROWS } from './balance';
import type { Control, End, Phase, Seat } from './rules';
import { MOST_LIFE, isTerms, readTerms, type Terms } from './terms';

/** İleti biçimi ya da denge değişince artar; eski sekme odaya giremez. */
export const VERSION = 4;
/** Rakibin bedeninin görüntüsü en çok bu kadar geriden gelir, sn. */
export const MAX_LAG = 0.32;
export const MAX_BYTES = 640;
/** Karışan harfler yok: I, L, O, Q, U ve rakamlar. */
export const LETTERS = 'ABCDEFGHJKMNPRSTVWXYZ';
export const CODE_LENGTH = 5;
export const NAME_LENGTH = 12;

const WEAPONS = ['sword', 'staff', 'bow'] as const, ELEMENTS = ['fire', 'frost', 'wind', 'storm'] as const, OUTFITS = ['cirak', 'gokcizer'] as const;
/** Sıra `HeroMotion.mode` ile değil, iletiyle sabittir. */
export const MODES = ['ground', 'air', 'ride', 'slide'] as const;
export interface Gear { /** Maça bununla başlanır. */ weapon: (typeof WEAPONS)[number]; /** İki silahlı maçta öteki; ilkinden başkadır. */ spare: (typeof WEAPONS)[number]; /** Baş element. */ element: (typeof ELEMENTS)[number]; outfit: (typeof OUTFITS)[number] }
export type Triple = [number, number, number];
export interface Pose {
  /** Sunucu saatiyle çekildiği an. */ t: number;
  p: Triple; v: Triple;
  /** Yön, eğim, yatış. */ r: Triple;
  mode: number;
  /** Bit: 1 atılıyor, 2 yuvarlanıyor, 4 düştü, 8 nişan alıyor. */ f: number;
  /** Bedenin oynadığı hareket ve sayacı; sayaç değişince yeniden başlar. */ act: string; an: number;
  /** Süren dolum: `''` yok, yoksa `attack` ya da element; ve süresi, sn. */ load: string; lt: number;
}
export interface Cast {
  n: number; id: string; seed: number; o: Triple; a: Triple; d: Triple; pw: number; t: number;
  /** Asa çemberinde görülen bedenin gecikmesi (sn) ve doğrudan bedene kilitlenmeyen nişan. */
  lag?: number; free?: boolean;
}
export type ClientMsg =
  | { k: 'join'; v: number; code: string; name: string; key: string; /** Oda açarken istenen kurallar. */ terms?: Terms }
  /** `rev` görülen kuralların sayısıdır: eskisine hazır olan hazır sayılmaz. */ | { k: 'gear'; gear: Gear; ready: boolean; rev: number }
  /** Yalnız odayı kurandan kabul edilir. */ | { k: 'terms'; terms: Terms }
  | { k: 'swap'; weapon: Gear['weapon']; t: number }
  | ({ k: 'pose' } & Pose)
  | ({ k: 'cast' } & Cast)
  /** `n` atışın bir vuruşu değdi; `share` toplam hasarın payı. */ | { k: 'claim'; n: number; share: number; t: number }
  /** Rakibin `n` atışı bu ekranda `late` sn geriden oynuyor. */ | { k: 'seen'; n: number; late: number }
  | { k: 'dodge'; t: number; roll: boolean }
  /** Kaçış tuşu inmemiş `n` atışını bozdu; manası geri gelir. */ | { k: 'drop'; n: number; t: number }
  | { k: 'ping'; t: number }
  | { k: 'again'; rev: number } | { k: 'bye' };

export type Refusal = 'version' | 'full' | 'missing' | 'busy' | 'format' | 'rate' | 'closed';
export interface MatchView { phase: Phase; /** Evrenin bitişine kalan, sn; sınırsızsa -1. */ left: number; round: number; wins: [number, number]; hp: [number, number]; last: Seat | null; winner: Seat | null; end: End | null }
export type ServerMsg =
  | { k: 'room'; code: string; seat: Seat; seed: number; key: string; now: number }
  | { k: 'peer'; name: string; gear: Gear; ready: boolean; present: boolean }
  /** `reset`: bir hazırlık bu yüzden düştü. */ | { k: 'terms'; terms: Terms; owner: Seat; rev: number; reset: boolean }
  /** Koltuğun elindeki silah: rakip değiştirdi, maça dönüldü ya da değişim kabul edilmedi. */ | { k: 'swap'; seat: Seat; weapon: Gear['weapon'] }
  | ({ k: 'pose' } & Pose)
  | ({ k: 'cast' } & Cast)
  | ({ k: 'match'; now: number } & MatchView)
  | { k: 'struck'; seat: Seat; n: number; id: string; damage: number; hp: number; control: Control; seconds: number; dir: [number, number]; now: number }
  /** Vuruş sayılmadı: rakip kaçındı. */ | { k: 'dodged'; n: number; seat: Seat }
  | { k: 'drop'; n: number }
  | { k: 'deny'; n: number; mana: number }
  | { k: 'pong'; t: number; now: number }
  | { k: 'no'; why: Refusal };

export const DEFAULT_GEAR: Gear = { weapon: 'staff', spare: 'sword', element: 'storm', outfit: 'cirak' };

const FAR = 500, FAST = 120, LONG = 1e7;
const num = (x: unknown, most: number): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= most;
const whole = (x: unknown, most: number): x is number => num(x, most) && Number.isInteger(x) && x >= 0;
const triple = (x: unknown, most: number): x is Triple => Array.isArray(x) && x.length === 3 && x.every((v) => num(v, most));
const word = (x: unknown, most: number): x is string => typeof x === 'string' && x.length <= most && /^[a-z0-9_-]*$/i.test(x);
const oneOf = (x: unknown, list: readonly string[]): boolean => typeof x === 'string' && list.includes(x);

/** Harf, rakam, boşluk, nokta, kesme, tire kalır; ötekiler silinir. Ekrana her zaman metin olarak basılır. */
export const cleanName = (raw: string): string => [...raw.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_LENGTH).join('').trim();
export const cleanCode = (raw: string): string => [...raw.toUpperCase()].filter((c) => LETTERS.includes(c)).slice(0, CODE_LENGTH).join('');
export const isCode = (x: string): boolean => x.length === CODE_LENGTH && cleanCode(x) === x;

const isGear = (g: unknown): g is Gear => { const x = g as Gear | null; return !!x && typeof x === 'object' && oneOf(x.weapon, WEAPONS) && oneOf(x.spare, WEAPONS) && x.spare !== x.weapon && oneOf(x.element, ELEMENTS) && oneOf(x.outfit, OUTFITS); };
/** Saklanan donanım eski bir biçimden kalmış olabilir. */
export const readGear = (x: Partial<Gear> | undefined): Gear => { const g = { ...DEFAULT_GEAR, ...x }; if (g.spare === g.weapon) g.spare = WEAPONS.find((w) => w !== g.weapon)!; return isGear(g) ? g : { ...DEFAULT_GEAR }; };
const CHECK: { [K in ClientMsg['k']]: (m: Record<string, unknown>) => ClientMsg | null } = {
  join: (m) => (whole(m.v, 1e6) && typeof m.code === 'string' && (m.code === '' || isCode(m.code)) && typeof m.name === 'string' && m.name.length <= NAME_LENGTH * 4 && word(m.key, 40) && (m.terms === undefined || isTerms(m.terms)) ? { k: 'join', v: m.v, code: m.code, name: cleanName(m.name), key: m.key, ...(m.terms !== undefined && { terms: readTerms(m.terms) }) } : null),
  gear: (m) => (isGear(m.gear) && typeof m.ready === 'boolean' && whole(m.rev, LONG) ? { k: 'gear', gear: { weapon: m.gear.weapon, spare: m.gear.spare, element: m.gear.element, outfit: m.gear.outfit }, ready: m.ready, rev: m.rev } : null),
  terms: (m) => (isTerms(m.terms) ? { k: 'terms', terms: readTerms(m.terms) } : null),
  swap: (m) => (oneOf(m.weapon, WEAPONS) && num(m.t, LONG) ? { k: 'swap', weapon: m.weapon as Gear['weapon'], t: m.t } : null),
  pose: (m) => (num(m.t, LONG) && triple(m.p, FAR) && triple(m.v, FAST) && triple(m.r, 100) && whole(m.mode, MODES.length - 1) && whole(m.f, 15) && word(m.act, 20) && whole(m.an, 1e9) && (m.load === '' || m.load === 'attack' || oneOf(m.load, ELEMENTS)) && num(m.lt, 60)
    ? { k: 'pose', t: m.t, p: m.p, v: m.v, r: m.r, mode: m.mode, f: m.f, act: m.act, an: m.an, load: m.load as string, lt: m.lt } : null),
  cast: (m) => (whole(m.n, 1e9) && typeof m.id === 'string' && Object.hasOwn(ROWS, m.id) && whole(m.seed, 1e9) && triple(m.o, FAR) && triple(m.a, FAR) && triple(m.d, 1.01) && num(m.pw, 4) && m.pw > 0 && num(m.t, LONG)
    && (m.lag === undefined || (num(m.lag, MAX_LAG) && m.lag >= 0)) && (m.free === undefined || typeof m.free === 'boolean')
    ? { k: 'cast', n: m.n, id: m.id, seed: m.seed, o: m.o, a: m.a, d: m.d, pw: m.pw, t: m.t, ...(m.lag !== undefined && { lag: m.lag }), ...(m.free && { free: true }) } : null),
  claim: (m) => (whole(m.n, 1e9) && num(m.share, 4) && m.share > 0 && num(m.t, LONG) ? { k: 'claim', n: m.n, share: m.share, t: m.t } : null),
  seen: (m) => (whole(m.n, 1e9) && num(m.late, 5) && m.late >= 0 ? { k: 'seen', n: m.n, late: m.late } : null),
  dodge: (m) => (num(m.t, LONG) && typeof m.roll === 'boolean' ? { k: 'dodge', t: m.t, roll: m.roll } : null),
  drop: (m) => (whole(m.n, 1e9) && num(m.t, LONG) ? { k: 'drop', n: m.n, t: m.t } : null),
  ping: (m) => (num(m.t, LONG) ? { k: 'ping', t: m.t } : null),
  again: (m) => (whole(m.rev, LONG) ? { k: 'again', rev: m.rev } : null),
  bye: () => ({ k: 'bye' }),
};

export interface Stamp { line: number; seq: number; epoch: number }
const stamped = (m: Partial<Stamp>): m is Stamp => whole(m.line, LONG) && whole(m.seq, LONG) && whole(m.epoch, LONG);

/** Bilinmeyen alanlar atılır; bozuk ya da iri ileti null döner. */
export const parseClient = (text: string): (ClientMsg & Partial<Stamp>) | null => {
  if (text.length > MAX_BYTES) return null;
  let raw: unknown; try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { k } = raw as { k?: unknown };
  const msg = typeof k === 'string' && Object.hasOwn(CHECK, k) ? CHECK[k as ClientMsg['k']](raw as Record<string, unknown>) : null;
  const stamp = raw as Partial<Stamp>;
  if (msg && stamped(stamp)) return Object.assign(msg, { line: stamp.line, seq: stamp.seq, epoch: stamp.epoch });
  return msg;
};

const seat = (s: unknown): boolean => s === 0 || s === 1;
const health = (x: unknown): boolean => num(x, HEALTH * MOST_LIFE) && x >= 0;
const pair = (x: unknown, valid: (y: unknown) => boolean): boolean => Array.isArray(x) && x.length === 2 && x.every(valid);
const validServer = (m: ServerMsg): boolean => {
  switch (m.k) {
    case 'no': return oneOf(m.why, ['version', 'full', 'missing', 'busy', 'format', 'rate', 'closed']);
    case 'room': return typeof m.code === 'string' && isCode(m.code) && seat(m.seat) && word(m.key, 40) && !!m.key && whole(m.seed, 1e9) && num(m.now, LONG);
    case 'peer': return typeof m.name === 'string' && cleanName(m.name) === m.name && isGear(m.gear) && typeof m.ready === 'boolean' && typeof m.present === 'boolean';
    case 'terms': return isTerms(m.terms) && seat(m.owner) && whole(m.rev, LONG) && typeof m.reset === 'boolean';
    case 'swap': return seat(m.seat) && oneOf(m.weapon, WEAPONS);
    case 'cast': case 'pose': return !!CHECK[m.k]({ ...m });
    case 'match': return num(m.now, LONG) && num(m.left, LONG) && whole(m.round, LONG) && pair(m.wins, x => whole(x, LONG)) && pair(m.hp, health)
      && (m.last === null || seat(m.last)) && (m.winner === null || seat(m.winner)) && (m.end === null || oneOf(m.end, ['fall', 'time', 'left']))
      && oneOf(m.phase, ['lobby', 'count', 'fight', 'rest', 'pause', 'done']);
    case 'struck': return seat(m.seat) && whole(m.n, 1e9) && typeof m.id === 'string' && Object.hasOwn(ROWS, m.id) && health(m.hp) && health(m.damage)
      && oneOf(m.control, ['none', 'freeze', 'stun', 'chill']) && num(m.seconds, 60) && pair(m.dir, x => num(x, 1.01)) && num(m.now, LONG);
    case 'pong': return num(m.t, LONG) && num(m.now, LONG);
    case 'deny': return whole(m.n, 1e9) && num(m.mana, LONG);
    case 'drop': return whole(m.n, 1e9);
    case 'dodged': return whole(m.n, 1e9) && seat(m.seat);
    default: return false;
  }
};

export function parseServer(text: string): (ServerMsg & Stamp) | null {
  if (text.length > MAX_BYTES) return null;
  try {
    const m = JSON.parse(text) as ServerMsg & Stamp;
    return m && (m.k === 'no' || stamped(m)) && validServer(m) ? m : null;
  } catch { return null; }
}
