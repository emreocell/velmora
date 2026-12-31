/** Birlikte odasının iletileri ve biçim denetimi. Koruyucu sunucuda ya da odayı kuranın oyununda yaşar; oda bekçi ile kahramanlar arasında söz taşır. */
import { isSaid, readSay, type SaidMsg, type SayMsg } from '../net/chat';
import type { Element, Weapon } from '../contracts';
import { LONG, NAME_LENGTH, cleanName, isCode, num, oneOf, read, stamped, triple, whole, word, type Checks, type Stamp, type Triple } from '../net/check';
import { REFUSALS, type JoinMsg, type Refusal } from '../net/hub';
import type { RoomMsg } from '../net/speaker';
import { ELEMENTS, OUTFITS, WEAPONS, readCast, readPose, type Cast, type Pose } from '../duel/protocol';
import { REACTIONS, type ReactionId } from '../combat/balance';
import { PARTY, PURSE } from './balance';

/** İleti biçimi ya da denge değişince artar. */
export const VERSION = 3;
export const MAX_BYTES = 1600;
export const SEATS = [0, 1, 2, 3] as const;
export type Seat = (typeof SEATS)[number];
/** Odayı kuran ilk koltuktadır; oda onun sekmesindeyse koruyucu da oradadır. */
export const OWNER: Seat = 0;
export const KINDS = ['frost-stag', 'stone-sentinel', 'cliff-crane', 'root-mother', 'last-guardian-storm'] as const;
export type Kind = (typeof KINDS)[number];

export interface Gear { weapon: Weapon; outfit: (typeof OUTFITS)[number] }
export const DEFAULT_GEAR: Gear = { weapon: 'staff', outfit: 'cirak' };
/** `hp` canın payı, `w` eldeki silahın sırası. */
export interface Bearing extends Pose { hp: number; w: number }
/** Kahramanın koruyucuya değen vuruşu, kendi ekranında ölçülmüş. */
export interface Blow { a: number; e: Element | null; w: Weapon | null; s: number; p: Triple; d: Triple }

export interface Member { name: string; gear: Gear; ready: boolean; /** Koruyucunun modeli onun ekranında hazır. */ set: boolean; here: boolean }
export type Standing = 'up' | 'down' | 'out';
/** `left` düşenin kalan süresi, `lift` kaldırılmanın payı 0..1, `by` kaldıran. */
export interface Stand { s: Standing; left: number; lift: number; by: Seat | -1 }
export type Phase = 'lobby' | 'count' | 'fight' | 'won' | 'lost';
export const PHASES: readonly Phase[] = ['lobby', 'count', 'fight', 'won', 'lost'];
export interface Row { seat: Seat; name: string; dealt: number; lifts: number; reacts: number }

/** Koruyucunun ev sahibindeki hâli; `t` oda saati. */
export interface Guard {
  t: number; p: Triple; yaw: number; v: [number, number]; /** Nişan aldığı yer. */ g: Triple;
  clip: string; e: number; hp: number; poise: number; phase: number; /** Son koruyucunun taçlı hâli. */ crown: boolean;
  /** Kırılabilen parçaların canı. */ parts: number[];
  /** Baktığı koltuk ve kalabalık hamlede ikinci hedef. */ who: Seat; mate: Seat | -1;
}
/** Başlayan hamle: hâl, bedenin saati (yağan taşların dizilişi ona bakar) ve hamleye özel dönüşler. */
export interface Act extends Guard { clock: number; turns: number }
/** Yerin yarılması. */
export interface Erupt { t: number; p: Triple; drift: [number, number]; n: number; tall: boolean; turn: number }

export type ClientMsg = (JoinMsg & { /** Açılacak odanın koruyucusu. */ kind?: Kind })
  | { k: 'gear'; gear: Gear; ready: boolean; /** Modeli hazır olan koruyucu. */ set: string }
  /** Yalnız koruyucuyu seçenden (`lead`); sonuçtan sonra hazırlığa döndürür. */ | { k: 'kind'; kind: Kind }
  | ({ k: 'pose' } & Bearing) | ({ k: 'cast' } & Cast) | { k: 'drop'; n: number }
  | ({ k: 'hurt' } & Blow)
  /** Kendi ekranında canı bitti. */ | { k: 'fell' }
  /** Kaldırmaya başladı; -1 bıraktı. */ | { k: 'lift'; seat: Seat | -1 }
  | { k: 'ping'; t: number } | { k: 'again' } | { k: 'bye' } | SayMsg;
export type ServerMsg = RoomMsg
  | { k: 'crew'; seats: (Member | null)[]; kind: Kind; /** Koruyucuyu seçen koltuk. */ lead: Seat }
  | { k: 'match'; now: number; phase: Phase; left: number }
  | { k: 'band'; now: number; stands: (Stand | null)[] }
  | ({ k: 'pose'; seat: Seat } & Bearing) | ({ k: 'cast'; seat: Seat } & Cast) | { k: 'drop'; seat: Seat; n: number }
  | ({ k: 'guard' } & Guard) | ({ k: 'act' } & Act) | ({ k: 'erupt' } & Erupt)
  /** Ortak tepkime: `seat` tamamlayan, `mate` ilk elementi bırakan. */ | { k: 'react'; seat: Seat; mate: Seat; id: ReactionId; p: Triple; d: Triple }
  | { k: 'tally'; seconds: number; rows: Row[] }
  | { k: 'pong'; t: number; now: number } | SaidMsg | { k: 'no'; why: Refusal };

/** Hikâyenin dünyası düellonun halkasından geniştir, m. */
const FAR = 3000, FAST = 200, LIFE = 1e6, MOVE = 24;
type Raw = Record<string, unknown>;
const seated = (x: unknown): x is Seat => whole(x, PARTY.most - 1), maybe = (x: unknown): x is Seat | -1 => x === -1 || seated(x), share = (x: unknown): x is number => num(x, 1) && x >= 0;
const two = (x: unknown, most: number): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every(v => num(v, most));
const list = <T>(x: unknown, most: number, fine: (v: unknown) => v is T): x is T[] => Array.isArray(x) && x.length <= most && x.every(fine);

const isGear = (g: unknown): g is Gear => { const x = g as Gear | null; return !!x && typeof x === 'object' && oneOf(x.weapon, WEAPONS) && oneOf(x.outfit, OUTFITS); };
/** Saklanan donanım eski bir biçimden kalmış olabilir. */
export const readGear = (x: Partial<Gear> | undefined): Gear => { const g = { ...DEFAULT_GEAR, ...x }; return isGear(g) ? { weapon: g.weapon, outfit: g.outfit } : { ...DEFAULT_GEAR }; };
const bearing = (m: Raw): Bearing | null => { const p = readPose(m, FAR); return p && share(m.hp) && whole(m.w, WEAPONS.length - 1) ? { ...p, hp: m.hp, w: m.w } : null; };

const CHECK: Checks<ClientMsg> = {
  join: (m) => (whole(m.v, 1e6) && typeof m.code === 'string' && (m.code === '' || isCode(m.code)) && typeof m.name === 'string' && m.name.length <= NAME_LENGTH * 4 && word(m.key, 40) && (m.kind === undefined || oneOf(m.kind, KINDS)) ? { k: 'join', v: m.v, code: m.code, name: cleanName(m.name), key: m.key, ...(m.kind !== undefined && { kind: m.kind as Kind }) } : null),
  gear: (m) => (isGear(m.gear) && typeof m.ready === 'boolean' && word(m.set, 30) ? { k: 'gear', gear: { weapon: m.gear.weapon, outfit: m.gear.outfit }, ready: m.ready, set: m.set } : null),
  kind: (m) => (oneOf(m.kind, KINDS) ? { k: 'kind', kind: m.kind as Kind } : null),
  pose: (m) => { const p = bearing(m); return p && { k: 'pose', ...p }; },
  cast: (m) => { const c = readCast(m, FAR); return c && { k: 'cast', ...c }; },
  drop: (m) => (whole(m.n, 1e9) ? { k: 'drop', n: m.n } : null),
  hurt: (m) => (num(m.a, PURSE.blow) && m.a > 0 && (m.e === null || oneOf(m.e, ELEMENTS)) && (m.w === null || oneOf(m.w, WEAPONS)) && share(m.s) && triple(m.p, FAR) && triple(m.d, 1.01)
    ? { k: 'hurt', a: m.a, e: m.e as Element | null, w: m.w as Weapon | null, s: m.s, p: m.p, d: m.d } : null),
  fell: () => ({ k: 'fell' }),
  lift: (m) => (maybe(m.seat) ? { k: 'lift', seat: m.seat } : null),
  ping: (m) => (num(m.t, LONG) ? { k: 'ping', t: m.t } : null),
  again: () => ({ k: 'again' }), bye: () => ({ k: 'bye' }), say: readSay,
};
/** Bilinmeyen alanlar atılır; bozuk ya da iri ileti null döner. */
export const parseClient = (text: string): (ClientMsg & Partial<Stamp>) | null => read(text, MAX_BYTES, CHECK);

const member = (x: unknown): x is Member | null => { const m = x as Member | null; return m === null || (typeof m === 'object' && typeof m.name === 'string' && cleanName(m.name) === m.name && isGear(m.gear) && [m.ready, m.set, m.here].every(b => typeof b === 'boolean')); };
const stand = (x: unknown): x is Stand | null => { const s = x as Stand | null; return s === null || (typeof s === 'object' && oneOf(s.s, ['up', 'down', 'out']) && num(s.left, PARTY.down) && s.left >= 0 && share(s.lift) && maybe(s.by)); };
const row = (x: unknown): x is Row => { const r = x as Row | null; return !!r && typeof r === 'object' && seated(r.seat) && typeof r.name === 'string' && cleanName(r.name) === r.name && share(r.dealt) && whole(r.lifts, LONG) && whole(r.reacts, LONG); };
/** Hamlenin adı tabloda aranır: nesnenin kendi üyeleri (`constructor`) hamle sayılmaz. */
const isMove = (x: unknown): x is string => word(x, MOVE) && !(x in Object.prototype);
const guard = (m: Guard): boolean => num(m.t, LONG) && triple(m.p, FAR) && num(m.yaw, 100) && two(m.v, FAST) && triple(m.g, FAR) && isMove(m.clip) && num(m.e, LONG) && num(m.hp, LIFE) && m.hp >= 0 && share(m.poise) && whole(m.phase, 9) && typeof m.crown === 'boolean'
  && list(m.parts, 8, (v): v is number => num(v, LIFE)) && seated(m.who) && maybe(m.mate);
const validServer = (m: ServerMsg): boolean => {
  switch (m.k) {
    case 'no': return oneOf(m.why, REFUSALS);
    case 'say': return isSaid(m);
    case 'room': return typeof m.code === 'string' && isCode(m.code) && seated(m.seat) && word(m.key, 40) && !!m.key && whole(m.seed, 1e9) && num(m.now, LONG);
    case 'crew': return list(m.seats, PARTY.most, member) && m.seats.length === PARTY.most && oneOf(m.kind, KINDS) && seated(m.lead);
    case 'match': return num(m.now, LONG) && oneOf(m.phase, PHASES) && num(m.left, LONG);
    case 'band': return num(m.now, LONG) && list(m.stands, PARTY.most, stand) && m.stands.length === PARTY.most;
    case 'pose': return seated(m.seat) && !!bearing({ ...m });
    case 'cast': return seated(m.seat) && !!readCast({ ...m }, FAR);
    case 'drop': return seated(m.seat) && whole(m.n, 1e9);
    case 'guard': return guard(m);
    case 'act': return guard(m) && num(m.clock, LONG) && whole(m.turns, 255);
    case 'erupt': return num(m.t, LONG) && triple(m.p, FAR) && two(m.drift, FAST) && whole(m.n, 8) && typeof m.tall === 'boolean' && num(m.turn, 10);
    case 'react': return seated(m.seat) && seated(m.mate) && typeof m.id === 'string' && Object.hasOwn(REACTIONS, m.id) && triple(m.p, FAR) && triple(m.d, 1.01);
    case 'tally': return num(m.seconds, LONG) && list(m.rows, PARTY.most, row);
    case 'pong': return num(m.t, LONG) && num(m.now, LONG);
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
