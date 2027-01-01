/** İletiler ve biçim denetimi. İki uç da bu dosyayı kullanır; sunucu burada geçmeyen hiçbir şeyi işlemez. */
import { isSaid, readSay, type SaidMsg, type SayMsg } from '../net/chat';
import { LONG, NAME_LENGTH, cleanName, isCode, num, oneOf, read, stamped, triple, whole, word, type Checks, type Stamp, type Triple } from '../net/check';
import { REFUSALS, type Refusal } from '../net/hub';
import { HEALTH, ROWS } from './balance';
import type { Control, End, Phase, Seat } from './rules';
import { MOST_LIFE, isTerms, readTerms, type Terms } from './terms';

export { CODE_LENGTH, LETTERS, NAME_LENGTH, cleanCode, cleanName, isCode, type Stamp, type Triple } from '../net/check';
export type { Refusal } from '../net/hub';

/** İleti biçimi ya da denge değişince artar; eski sekme odaya giremez. */
export const VERSION = 6;
/** Rakibin bedeninin görüntüsü en çok bu kadar geriden gelir, sn. */
export const MAX_LAG = 0.32;
export const MAX_BYTES = 640;
/** Bir maçı en çok bu kadar kişi izler: sekiz kişilik turnuvada oynamayan altı kişi. */
export const MOST_WATCHERS = 6;
export const WEAPONS = ['sword', 'staff', 'bow'] as const; export const ELEMENTS = ['fire', 'frost', 'wind', 'storm'] as const; export const OUTFITS = ['cirak', 'gokcizer'] as const;
/** Sıra `HeroMotion.mode` ile değil, iletiyle sabittir. */
export const MODES = ['ground', 'air', 'ride', 'slide'] as const;
export interface Gear { /** Maça bununla başlanır. */ weapon: (typeof WEAPONS)[number]; /** İki silahlı maçta öteki; ilkinden başkadır. */ spare: (typeof WEAPONS)[number]; /** Baş element. */ element: (typeof ELEMENTS)[number]; outfit: (typeof OUTFITS)[number] }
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
  | { k: 'join'; v: number; code: string; name: string; key: string; /** Oda açarken istenen kurallar. */ terms?: Terms; /** Oynamaya değil izlemeye gelen. */ watch?: true }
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
  | { k: 'again'; rev: number } | { k: 'bye' } | SayMsg;

export interface MatchView { phase: Phase; /** Evrenin bitişine kalan, sn; sınırsızsa -1. */ left: number; round: number; wins: [number, number]; hp: [number, number]; last: Seat | null; winner: Seat | null; end: End | null }
/** İzleyene iki oyuncunun haberi de gider: `seat` kimin olduğunu söyler. Oynayana giden haber rakibinindir, koltuk yazılmaz. */
interface Told { seat?: Seat }
export type ServerMsg =
  /** İzleyenin koltuğu 2'den başlar. */ | { k: 'room'; code: string; seat: number; seed: number; key: string; now: number }
  | { k: 'peer'; seat?: Seat; name: string; gear: Gear; ready: boolean; present: boolean }
  /** `reset`: bir hazırlık bu yüzden düştü. */ | { k: 'terms'; terms: Terms; owner: Seat; rev: number; reset: boolean }
  /** Koltuğun elindeki silah: rakip değiştirdi, maça dönüldü ya da değişim kabul edilmedi. */ | { k: 'swap'; seat: Seat; weapon: Gear['weapon'] }
  | ({ k: 'pose' } & Told & Pose)
  | ({ k: 'cast' } & Told & Cast)
  | ({ k: 'match'; now: number } & MatchView)
  | { k: 'struck'; seat: Seat; n: number; id: string; damage: number; hp: number; control: Control; seconds: number; dir: [number, number]; now: number }
  /** Boşluğa düştü; bulut onu geri taşıyor. */ | { k: 'fell'; seat: Seat; damage: number; hp: number }
  /** Vuruş sayılmadı: rakip kaçındı. */ | { k: 'dodged'; n: number; seat: Seat }
  | { k: 'drop'; seat?: Seat; n: number }
  | { k: 'deny'; n: number; mana: number }
  | { k: 'pong'; t: number; now: number } | SaidMsg
  | { k: 'no'; why: Refusal };

export const DEFAULT_GEAR: Gear = { weapon: 'staff', spare: 'sword', element: 'storm', outfit: 'cirak' };

const FAR = 500, FAST = 120;

export const isGear = (g: unknown): g is Gear => { const x = g as Gear | null; return !!x && typeof x === 'object' && oneOf(x.weapon, WEAPONS) && oneOf(x.spare, WEAPONS) && x.spare !== x.weapon && oneOf(x.element, ELEMENTS) && oneOf(x.outfit, OUTFITS); };
/** Saklanan donanım eski bir biçimden kalmış olabilir. */
export const readGear = (x: Partial<Gear> | undefined): Gear => { const g = { ...DEFAULT_GEAR, ...x }; if (g.spare === g.weapon) g.spare = WEAPONS.find((w) => w !== g.weapon)!; return isGear(g) ? g : { ...DEFAULT_GEAR }; };
/** Duruşun ve atışın denetimi; `far` konumun tavanıdır, m. */
export const readPose = (m: Record<string, unknown>, far = FAR): Pose | null => (num(m.t, LONG) && triple(m.p, far) && triple(m.v, FAST) && triple(m.r, 100) && whole(m.mode, MODES.length - 1) && whole(m.f, 15) && word(m.act, 20) && whole(m.an, 1e9) && (m.load === '' || m.load === 'attack' || oneOf(m.load, ELEMENTS)) && num(m.lt, 60)
  ? { t: m.t, p: m.p, v: m.v, r: m.r, mode: m.mode, f: m.f, act: m.act, an: m.an, load: m.load as string, lt: m.lt } : null);
export const readCast = (m: Record<string, unknown>, far = FAR): Cast | null => (whole(m.n, 1e9) && typeof m.id === 'string' && Object.hasOwn(ROWS, m.id) && whole(m.seed, 1e9) && triple(m.o, far) && triple(m.a, far) && triple(m.d, 1.01) && num(m.pw, 4) && m.pw > 0 && num(m.t, LONG)
  && (m.lag === undefined || (num(m.lag, MAX_LAG) && m.lag >= 0)) && (m.free === undefined || typeof m.free === 'boolean')
  ? { n: m.n, id: m.id, seed: m.seed, o: m.o, a: m.a, d: m.d, pw: m.pw, t: m.t, ...(m.lag !== undefined && { lag: m.lag }), ...(m.free && { free: true }) } : null);
const CHECK: Checks<ClientMsg> = {
  join: (m) => (whole(m.v, 1e6) && typeof m.code === 'string' && (m.code === '' || isCode(m.code)) && typeof m.name === 'string' && m.name.length <= NAME_LENGTH * 4 && word(m.key, 40) && (m.terms === undefined || isTerms(m.terms)) && (m.watch === undefined || m.watch === true) ? { k: 'join', v: m.v, code: m.code, name: cleanName(m.name), key: m.key, ...(m.terms !== undefined && { terms: readTerms(m.terms) }), ...(m.watch && { watch: true as const }) } : null),
  gear: (m) => (isGear(m.gear) && typeof m.ready === 'boolean' && whole(m.rev, LONG) ? { k: 'gear', gear: { weapon: m.gear.weapon, spare: m.gear.spare, element: m.gear.element, outfit: m.gear.outfit }, ready: m.ready, rev: m.rev } : null),
  terms: (m) => (isTerms(m.terms) ? { k: 'terms', terms: readTerms(m.terms) } : null),
  swap: (m) => (oneOf(m.weapon, WEAPONS) && num(m.t, LONG) ? { k: 'swap', weapon: m.weapon as Gear['weapon'], t: m.t } : null),
  pose: (m) => { const p = readPose(m); return p && { k: 'pose', ...p }; },
  cast: (m) => { const c = readCast(m); return c && { k: 'cast', ...c }; },
  claim: (m) => (whole(m.n, 1e9) && num(m.share, 4) && m.share > 0 && num(m.t, LONG) ? { k: 'claim', n: m.n, share: m.share, t: m.t } : null),
  seen: (m) => (whole(m.n, 1e9) && num(m.late, 5) && m.late >= 0 ? { k: 'seen', n: m.n, late: m.late } : null),
  dodge: (m) => (num(m.t, LONG) && typeof m.roll === 'boolean' ? { k: 'dodge', t: m.t, roll: m.roll } : null),
  drop: (m) => (whole(m.n, 1e9) && num(m.t, LONG) ? { k: 'drop', n: m.n, t: m.t } : null),
  ping: (m) => (num(m.t, LONG) ? { k: 'ping', t: m.t } : null),
  again: (m) => (whole(m.rev, LONG) ? { k: 'again', rev: m.rev } : null),
  bye: () => ({ k: 'bye' }), say: readSay,
};

/** Bilinmeyen alanlar atılır; bozuk ya da iri ileti null döner. */
export const parseClient = (text: string): (ClientMsg & Partial<Stamp>) | null => read(text, MAX_BYTES, CHECK);

const seat = (s: unknown): boolean => s === 0 || s === 1, whose = (s: unknown): boolean => s === undefined || seat(s);
const health = (x: unknown): boolean => num(x, HEALTH * MOST_LIFE) && x >= 0;
const pair = (x: unknown, valid: (y: unknown) => boolean): boolean => Array.isArray(x) && x.length === 2 && x.every(valid);
const validServer = (m: ServerMsg): boolean => {
  switch (m.k) {
    case 'no': return oneOf(m.why, REFUSALS);
    case 'say': return isSaid(m);
    case 'room': return typeof m.code === 'string' && isCode(m.code) && whole(m.seat, 1 + MOST_WATCHERS) && word(m.key, 40) && !!m.key && whole(m.seed, 1e9) && num(m.now, LONG);
    case 'peer': return whose(m.seat) && typeof m.name === 'string' && cleanName(m.name) === m.name && isGear(m.gear) && typeof m.ready === 'boolean' && typeof m.present === 'boolean';
    case 'terms': return isTerms(m.terms) && seat(m.owner) && whole(m.rev, LONG) && typeof m.reset === 'boolean';
    case 'swap': return seat(m.seat) && oneOf(m.weapon, WEAPONS);
    case 'cast': case 'pose': return whose(m.seat) && !!CHECK[m.k]({ ...m });
    case 'match': return num(m.now, LONG) && num(m.left, LONG) && whole(m.round, LONG) && pair(m.wins, x => whole(x, LONG)) && pair(m.hp, health)
      && (m.last === null || seat(m.last)) && (m.winner === null || seat(m.winner)) && (m.end === null || oneOf(m.end, ['fall', 'time', 'left']))
      && oneOf(m.phase, ['lobby', 'count', 'fight', 'rest', 'pause', 'done']);
    case 'struck': return seat(m.seat) && whole(m.n, 1e9) && typeof m.id === 'string' && Object.hasOwn(ROWS, m.id) && health(m.hp) && health(m.damage)
      && oneOf(m.control, ['none', 'freeze', 'stun', 'chill']) && num(m.seconds, 60) && pair(m.dir, x => num(x, 1.01)) && num(m.now, LONG);
    case 'fell': return seat(m.seat) && health(m.hp) && health(m.damage);
    case 'pong': return num(m.t, LONG) && num(m.now, LONG);
    case 'deny': return whole(m.n, 1e9) && num(m.mana, LONG);
    case 'drop': return whose(m.seat) && whole(m.n, 1e9);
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
