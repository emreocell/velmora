/** Takım odasının iletileri ve biçim denetimi. İki uç da bu dosyayı kullanır; burada geçmeyen hiçbir şey işlenmez. */
import { isSaid, readSay, type SaidMsg, type SayMsg } from '../net/chat';
import { LONG, NAME_LENGTH, cleanName, isCode, num, oneOf, read, stamped, whole, word, type Checks, type Stamp } from '../net/check';
import { REFUSALS, type JoinMsg, type Refusal } from '../net/hub';
import type { RoomMsg } from '../net/speaker';
import { HEALTH, ROWS } from '../duel/balance';
import { DEFAULT_GEAR, WEAPONS, isGear, readCast, readPose, type Cast, type Gear, type Pose } from '../duel/protocol';
import type { Control } from '../duel/rules';
import type { End, Hold, Kind, People, Phase, Side } from './rules';
import { ARENAS, type TeamArena } from './spots';

export { DEFAULT_GEAR, readGear, type Cast, type Gear, type Pose } from '../duel/protocol';

/** İleti biçimi ya da denge değişince artar; eski sekme odaya giremez. */
export const VERSION = 2;
/** Sunucunun aldığı ve yolladığı en iri ileti, bayt. */
export const MAX_BYTES = 640, MAX_REPLY = 2400;
export const PEOPLE = [4, 6] as const satisfies readonly People[], KINDS = ['dovus', 'muhur'] as const satisfies readonly Kind[], MOST = 6;

/** Odayı kuranın seçtikleri. */
export interface Plan { people: People; kind: Kind; arena: TeamArena; /** Boş koltuklara robot. */ robots: boolean }
export const USUAL_PLAN: Plan = { people: 4, kind: 'dovus', arena: 'ova', robots: true };
export interface Member { /** Robotun adı boştur. */ name: string; gear: Gear; ready: boolean; bot: boolean }
export interface Row { seat: number; name: string; dealt: number; downs: number; falls: number; held: number }

export type ClientMsg = (JoinMsg & { /** Oda açarken istenen düzen. */ plan?: Plan })
  | { k: 'gear'; gear: Gear; ready: boolean }
  /** Hazırlıkta takım değiştirir; yer yoksa sözü geçmez. */ | { k: 'side'; side: Side }
  /** Yalnız odayı kurandan. */ | { k: 'plan'; plan: Plan }
  | { k: 'swap'; weapon: Gear['weapon']; t: number } | ({ k: 'pose' } & Pose) | ({ k: 'cast' } & Cast)
  /** `n` atışımın bir vuruşu `seat`e değdi. */ | { k: 'claim'; n: number; seat: number; share: number; t: number }
  /** `seat`in `n` atışı bu ekranda `late` sn geriden oynuyor. */ | { k: 'seen'; n: number; seat: number; late: number }
  | { k: 'dodge'; t: number; roll: boolean } | { k: 'drop'; n: number; t: number } | { k: 'ping'; t: number } | { k: 'again' } | { k: 'bye' } | SayMsg;

/** Bir bedenin duruşu, yuvarlanmış: koltuk, yaş (ms), yer (cm), hız (cm/sn), açılar (binde bir radyan), kip, bitler, hareket, sayacı, dolum, süresi (cs). */
export type Packed = [number, number, number, number, number, number, number, number, number, number, number, number, number, string, number, string, number];
export interface MatchView { phase: Phase; /** Evrenin bitişine kalan, sn; sınırsızsa -1. */ left: number; score: [number, number]; hold: Hold; winner: Side | null; end: End | null; /** Koltuk sırasıyla can ve düşenin dönüşüne kalan, sn. */ hp: number[]; back: number[] }
export interface Struck { seat: number; from: number; n: number; id: string; damage: number; hp: number; control: Control; seconds: number; dir: [number, number]; now: number }
/** Odanın ilk sözündeki `seat` kişinin biletidir; oturduğu koltuğu `crew.you` söyler. */
export type ServerMsg = RoomMsg
  | { k: 'crew'; plan: Plan; owner: number; you: number; seats: (Member | null)[] }
  | ({ k: 'match'; now: number } & MatchView)
  | { k: 'bodies'; now: number; b: Packed[] }
  /** `to`: çemberin avı; kovalamayan atışta -1. */ | ({ k: 'cast'; seat: number; to: number } & Cast)
  | ({ k: 'struck' } & Struck)
  | { k: 'dodged'; n: number; seat: number; from: number } | { k: 'drop'; n: number; seat: number } | { k: 'deny'; n: number; mana: number }
  | { k: 'swap'; seat: number; weapon: Gear['weapon'] }
  | { k: 'down'; seat: number; by: number; back: number }
  /** Koltuk kendi yerinde doğdu; `safe` sn vurulmaz. */ | { k: 'rise'; seat: number; safe: number }
  | { k: 'tally'; seconds: number; rows: Row[] }
  | { k: 'pong'; t: number; now: number } | SaidMsg | { k: 'no'; why: Refusal };

const FAR = 200, WAIT = 60, SPOTS = { cm: 100, rad: 1000, cs: 100, ms: 1000 } as const, OLD = 5000;
const at = (x: number, k: number): number => Math.round(x * k);
export const pack = (seat: number, { t, p, v, r, mode, f, act, an, load, lt }: Pose, now: number): Packed =>
  [seat, Math.max(-OLD, Math.min(OLD, at(now - t, SPOTS.ms))), at(p[0], SPOTS.cm), at(p[1], SPOTS.cm), at(p[2], SPOTS.cm), at(v[0], SPOTS.cm), at(v[1], SPOTS.cm), at(v[2], SPOTS.cm), at(r[0], SPOTS.rad), at(r[1], SPOTS.rad), at(r[2], SPOTS.rad), mode, f, act, an, load, at(lt, SPOTS.cs)];
export const unpack = ([, age, x, y, z, u, v, w, yaw, pitch, roll, mode, f, act, an, load, lt]: Packed, now: number): Pose =>
  ({ t: now - age / SPOTS.ms, p: [x / SPOTS.cm, y / SPOTS.cm, z / SPOTS.cm], v: [u / SPOTS.cm, v / SPOTS.cm, w / SPOTS.cm], r: [yaw / SPOTS.rad, pitch / SPOTS.rad, roll / SPOTS.rad], mode, f, act, an, load, lt: lt / SPOTS.cs });

const seated = (x: unknown): x is number => whole(x, MOST - 1), maybe = (x: unknown): boolean => x === -1 || seated(x), side = (x: unknown): x is Side => x === 0 || x === 1;
export const isPlan = (x: unknown): x is Plan => { const p = x as Plan | null; return !!p && typeof p === 'object' && (PEOPLE as readonly unknown[]).includes(p.people) && oneOf(p.kind, KINDS) && oneOf(p.arena, ARENAS) && typeof p.robots === 'boolean'; };
/** Yalnız bilinen alanlar; saklanmış eski düzen her zamankine döner. */
export const readPlan = (x: unknown): Plan => { const p = { ...USUAL_PLAN, ...(x && typeof x === 'object' ? x : {}) }; return isPlan(p) ? { people: p.people, kind: p.kind, arena: p.arena, robots: p.robots } : { ...USUAL_PLAN }; };
const dressed = ({ weapon, spare, element, outfit }: Gear): Gear => ({ weapon, spare, element, outfit });

const CHECK: Checks<ClientMsg> = {
  join: (m) => (whole(m.v, 1e6) && typeof m.code === 'string' && (m.code === '' || isCode(m.code)) && typeof m.name === 'string' && m.name.length <= NAME_LENGTH * 4 && word(m.key, 40) && (m.plan === undefined || isPlan(m.plan))
    ? { k: 'join', v: m.v, code: m.code, name: cleanName(m.name), key: m.key, ...(m.plan !== undefined && { plan: readPlan(m.plan) }) } : null),
  gear: (m) => (isGear(m.gear) && typeof m.ready === 'boolean' ? { k: 'gear', gear: dressed(m.gear), ready: m.ready } : null),
  side: (m) => (side(m.side) ? { k: 'side', side: m.side } : null),
  plan: (m) => (isPlan(m.plan) ? { k: 'plan', plan: readPlan(m.plan) } : null),
  swap: (m) => (oneOf(m.weapon, WEAPONS) && num(m.t, LONG) ? { k: 'swap', weapon: m.weapon as Gear['weapon'], t: m.t } : null),
  pose: (m) => { const p = readPose(m, FAR); return p && { k: 'pose', ...p }; },
  cast: (m) => { const c = readCast(m, FAR); return c && { k: 'cast', ...c }; },
  claim: (m) => (whole(m.n, 1e9) && seated(m.seat) && num(m.share, 4) && m.share > 0 && num(m.t, LONG) ? { k: 'claim', n: m.n, seat: m.seat, share: m.share, t: m.t } : null),
  seen: (m) => (whole(m.n, 1e9) && seated(m.seat) && num(m.late, 5) && m.late >= 0 ? { k: 'seen', n: m.n, seat: m.seat, late: m.late } : null),
  dodge: (m) => (num(m.t, LONG) && typeof m.roll === 'boolean' ? { k: 'dodge', t: m.t, roll: m.roll } : null),
  drop: (m) => (whole(m.n, 1e9) && num(m.t, LONG) ? { k: 'drop', n: m.n, t: m.t } : null),
  ping: (m) => (num(m.t, LONG) ? { k: 'ping', t: m.t } : null),
  again: () => ({ k: 'again' }), bye: () => ({ k: 'bye' }), say: readSay,
};
/** Bilinmeyen alanlar atılır; bozuk ya da iri ileti null döner. */
export const parseClient = (text: string): (ClientMsg & Partial<Stamp>) | null => read(text, MAX_BYTES, CHECK);

const list = (x: unknown, fine: (v: unknown) => boolean, most = MOST): boolean => Array.isArray(x) && x.length <= most && x.every(fine);
const health = (x: unknown): boolean => num(x, HEALTH) && x >= 0, wait = (x: unknown): boolean => num(x, WAIT) && x >= 0, named = (x: unknown): boolean => typeof x === 'string' && cleanName(x) === x;
const pair = (x: unknown, most: number): boolean => Array.isArray(x) && x.length === 2 && x.every((v) => num(v, most));
const member = (x: unknown): boolean => { const m = x as Member | null; return m === null || (typeof m === 'object' && named(m.name) && isGear(m.gear) && typeof m.ready === 'boolean' && typeof m.bot === 'boolean'); };
const packed = (x: unknown): boolean => Array.isArray(x) && x.length === 17 && seated(x[0]) && num(x[1], OLD) && !!readPose({ ...unpack(x as Packed, 0) }, FAR);
const row = (x: unknown): boolean => { const r = x as Row | null; return !!r && typeof r === 'object' && seated(r.seat) && named(r.name) && num(r.dealt, LONG) && whole(r.downs, LONG) && whole(r.falls, LONG) && num(r.held, LONG); };
const validServer = (m: ServerMsg): boolean => {
  switch (m.k) {
    case 'no': return oneOf(m.why, REFUSALS);
    case 'say': return isSaid(m);
    case 'room': return typeof m.code === 'string' && isCode(m.code) && whole(m.seat, LONG) && word(m.key, 40) && !!m.key && whole(m.seed, 1e9) && num(m.now, LONG);
    case 'crew': return isPlan(m.plan) && maybe(m.owner) && seated(m.you) && m.you < m.plan.people && list(m.seats, member) && m.seats.length === m.plan.people;
    case 'match': return num(m.now, LONG) && oneOf(m.phase, ['lobby', 'count', 'fight', 'done']) && num(m.left, LONG) && pair(m.score, LONG) && [-1, 0, 1, 2].includes(m.hold) && (m.winner === null || side(m.winner)) && (m.end === null || oneOf(m.end, ['score', 'time'])) && list(m.hp, health) && list(m.back, wait);
    case 'bodies': return num(m.now, LONG) && list(m.b, packed);
    case 'cast': return seated(m.seat) && maybe(m.to) && !!readCast({ ...m }, FAR);
    case 'struck': return seated(m.seat) && seated(m.from) && whole(m.n, 1e9) && typeof m.id === 'string' && Object.hasOwn(ROWS, m.id) && health(m.hp) && health(m.damage) && oneOf(m.control, ['none', 'freeze', 'stun', 'chill']) && wait(m.seconds) && pair(m.dir, 1.01) && num(m.now, LONG);
    case 'dodged': return whole(m.n, 1e9) && seated(m.seat) && seated(m.from);
    case 'drop': return whole(m.n, 1e9) && seated(m.seat);
    case 'deny': return whole(m.n, 1e9) && num(m.mana, LONG);
    case 'swap': return seated(m.seat) && oneOf(m.weapon, WEAPONS);
    case 'down': return seated(m.seat) && maybe(m.by) && wait(m.back);
    case 'rise': return seated(m.seat) && wait(m.safe);
    case 'tally': return num(m.seconds, LONG) && list(m.rows, row);
    case 'pong': return num(m.t, LONG) && num(m.now, LONG);
    default: return false;
  }
};
export function parseServer(text: string): (ServerMsg & Stamp) | null {
  if (text.length > MAX_REPLY) return null;
  try {
    const m = JSON.parse(text) as ServerMsg & Stamp;
    return m && (m.k === 'no' || stamped(m)) && validServer(m) ? m : null;
  } catch { return null; }
}
/** Boş koltuğun donanımı. */
export const plainGear = (): Gear => ({ ...DEFAULT_GEAR });
