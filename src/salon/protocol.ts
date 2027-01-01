/** Salonla tarayıcı arasındaki iletiler ve biçim denetimi. İki uç da bu dosyayı kullanır. */
import { cleanName, isCode } from '../duel/protocol';
import { isTerms, readTerms, type Terms } from '../duel/terms';

export const SALON_VERSION = 2;
export const SALON_PATH = '/hat/salon';
/** Tarayıcıdan gelen iletinin en çok boyu, bayt. */
export const MOST_BYTES = 1024;
export const PASSWORD_LENGTH = 16;
/** Turnuvayı başlatan en az ve sığan en çok kişi. */
export const LEAST_PLAYERS = 3, MOST_PLAYERS = 8;
/** Canlılık yoklaması: kabuk uyanmadan yanıtlar (setWebSocketAutoResponse). */
export const PING = 'ping', PONG = 'pong';

export type Access = 'open' | 'lock' | 'code';
/** Çeyrek finaller, yarı finaller, final, üçüncülük; oynanış sırasıyla. */
export const GAMES = ['q0', 'q1', 'q2', 'q3', 's0', 's1', 'f', 't'] as const;
export type GameId = typeof GAMES[number];
export type Pair = [number, number];
/** Maçtaki koltuk: 0 odayı kuran, 1 konuk. */
export type Side = 0 | 1;
export type Refusal = 'version' | 'busy' | 'gone' | 'full' | 'password' | 'wait' | 'timeout' | 'format' | 'rate';
const REFUSALS: readonly Refusal[] = ['version', 'busy', 'gone', 'full', 'password', 'wait', 'timeout', 'format', 'rate'];

export interface Entry { id: string; name: string; terms: Terms; taken: number; seats: number; locked: boolean }
export interface CupPlayer { name: string; ready: boolean; here: boolean }
export interface CupGame { id: GameId; /** Oyuncu sıraları; ilki odayı kurar, henüz belli değilse -1. */ seats: Pair; /** Kazanan oyuncunun sırası. */ winner: number | null; try: number; /** Kuranın oda kodu, izlemek için; bildirilene dek boş. */ code: string }
export interface CupView {
  id: string; /** Arkadaşa söylenen turnuva kodu. */ code: string; access: Access; terms: Terms;
  phase: 'lobby' | 'on' | 'done'; /** Bu tarayıcının sırası. */ you: number;
  players: CupPlayer[]; games: CupGame[]; /** Birinciden sonuncuya oyuncu sıraları; turnuva bitince dolar. */ ranking: number[] | null;
}
export interface Assignment { game: GameId; try: number; side: Side; foe: string; /** Kuran henüz bildirmediyse boş. */ code: string; terms: Terms }
export interface Score { game: GameId; wins: Pair; hp: Pair }

export type ClientMsg =
  | { k: 'hi'; v: number; name: string; key: string }
  | { k: 'announce'; code: string; terms: Terms; password?: string } | { k: 'seats'; taken: number } | { k: 'retract' }
  | { k: 'join'; id: string; password?: string }
  | { k: 'find' } | { k: 'cancel' } | { k: 'hosted'; code: string } | { k: 'arrived' }
  | { k: 'cup'; terms: Terms; access: Access; password?: string }
  | { k: 'enter'; id?: string; code?: string; password?: string }
  | { k: 'ready'; on: boolean } | { k: 'quit' }
  | { k: 'result'; game: GameId; try: number; winner: Side | null }
  | ({ k: 'score' } & Score);

export type ServerMsg =
  | { k: 'hello'; /** Bu anahtarın süren turnuvası var; ardından `cup` gelir. */ cup: boolean }
  | { k: 'list'; rooms: Entry[]; cups: Entry[] }
  | { k: 'listed'; id: string } | { k: 'code'; id: string; code: string }
  | { k: 'queued' } | { k: 'pair'; side: Side; foe: string; code: string }
  | ({ k: 'cup' } & CupView) | { k: 'left' }
  | ({ k: 'match' } & Assignment)
  | ({ k: 'score' } & Score)
  | { k: 'no'; why: Refusal; /** `wait` için saniye. */ wait?: number };

type Raw = Record<string, unknown>;
const whole = (x: unknown, most: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= most;
const word = (x: unknown, least: number, most: number): x is string => typeof x === 'string' && x.length >= least && x.length <= most && /^[a-z0-9_-]*$/i.test(x);
const code = (x: unknown): x is string => typeof x === 'string' && isCode(x);
const secret = (x: unknown): boolean => x === undefined || (typeof x === 'string' && x.length >= 1 && x.length <= PASSWORD_LENGTH);
const pair = (x: unknown, most: number): x is Pair => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'number' && v >= 0 && v <= most);
const game = (x: unknown): x is GameId => GAMES.includes(x as GameId);
const player = (x: unknown): x is number => whole(x, MOST_PLAYERS - 1);
const side = (x: unknown): x is Side => x === 0 || x === 1;
const access = (x: unknown): x is Access => x === 'open' || x === 'lock' || x === 'code';
const password = (m: Raw): { password?: string } => (m.password === undefined ? {} : { password: m.password as string });
const score = (m: Raw): Score | null => (game(m.game) && pair(m.wins, 9) && pair(m.hp, 1000) ? { game: m.game, wins: m.wins, hp: m.hp } : null);

const CHECK: { [K in ClientMsg['k']]: (m: Raw) => ClientMsg | null } = {
  hi: (m) => (whole(m.v, 1e6) && typeof m.name === 'string' && word(m.key, 16, 40) ? { k: 'hi', v: m.v, name: cleanName(m.name), key: m.key } : null),
  announce: (m) => (code(m.code) && isTerms(m.terms) && secret(m.password) ? { k: 'announce', code: m.code, terms: readTerms(m.terms), ...password(m) } : null),
  seats: (m) => (whole(m.taken, 2) && m.taken > 0 ? { k: 'seats', taken: m.taken } : null),
  retract: () => ({ k: 'retract' }),
  join: (m) => (word(m.id, 1, 16) && secret(m.password) ? { k: 'join', id: m.id, ...password(m) } : null),
  find: () => ({ k: 'find' }),
  cancel: () => ({ k: 'cancel' }),
  hosted: (m) => (code(m.code) ? { k: 'hosted', code: m.code } : null),
  arrived: () => ({ k: 'arrived' }),
  cup: (m) => (isTerms(m.terms) && access(m.access) && secret(m.password) && (m.access === 'lock') === (m.password !== undefined) ? { k: 'cup', terms: readTerms(m.terms), access: m.access, ...password(m) } : null),
  enter: (m) => (secret(m.password) && (word(m.id, 1, 16) ? m.code === undefined : m.id === undefined && code(m.code))
    ? { k: 'enter', ...(m.id !== undefined ? { id: m.id as string } : { code: m.code as string }), ...password(m) } : null),
  ready: (m) => (typeof m.on === 'boolean' ? { k: 'ready', on: m.on } : null),
  quit: () => ({ k: 'quit' }),
  result: (m) => (game(m.game) && whole(m.try, 1) && (m.winner === null || side(m.winner)) ? { k: 'result', game: m.game, try: m.try, winner: m.winner } : null),
  score: (m) => { const s = score(m); return s && { k: 'score', ...s }; },
};

const object = (text: string): Raw | null => {
  let raw: unknown; try { raw = JSON.parse(text); } catch { return null; }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Raw : null;
};

/** Bilinmeyen alanlar atılır; bozuk ya da iri ileti null döner. */
export function parseClient(text: string): ClientMsg | null {
  if (text.length > MOST_BYTES || new TextEncoder().encode(text).length > MOST_BYTES) return null;
  const m = object(text), k = m?.k;
  return m && typeof k === 'string' && Object.hasOwn(CHECK, k) ? CHECK[k as ClientMsg['k']](m) : null;
}

const name = (x: unknown): boolean => typeof x === 'string' && cleanName(x) === x;
const entry = (x: Entry): boolean => !!x && word(x.id, 1, 16) && name(x.name) && isTerms(x.terms) && whole(x.taken, MOST_PLAYERS) && whole(x.seats, MOST_PLAYERS) && typeof x.locked === 'boolean';
const list = <T>(x: unknown, valid: (y: T) => boolean): boolean => Array.isArray(x) && x.every(valid);
const VALID: { [K in ServerMsg['k']]: (m: Raw) => boolean } = {
  hello: (m) => typeof m.cup === 'boolean',
  list: (m) => list(m.rooms, entry) && list(m.cups, entry),
  listed: (m) => word(m.id, 1, 16),
  code: (m) => word(m.id, 1, 16) && code(m.code),
  queued: () => true,
  pair: (m) => side(m.side) && name(m.foe) && (m.code === '' || code(m.code)),
  cup: (m) => word(m.id, 1, 16) && code(m.code) && access(m.access) && isTerms(m.terms) && ['lobby', 'on', 'done'].includes(m.phase as string) && player(m.you)
    && list<CupPlayer>(m.players, (p) => !!p && name(p.name) && typeof p.ready === 'boolean' && typeof p.here === 'boolean')
    && list<CupGame>(m.games, (g) => !!g && game(g.id) && Array.isArray(g.seats) && g.seats.length === 2 && g.seats.every((x) => x === -1 || player(x))
      && (g.winner === null || player(g.winner)) && whole(g.try, 1) && (g.code === '' || code(g.code)))
    && (m.ranking === null || list(m.ranking, player)),
  left: () => true,
  match: (m) => game(m.game) && whole(m.try, 1) && side(m.side) && name(m.foe) && (m.code === '' || code(m.code)) && isTerms(m.terms),
  score: (m) => !!score(m),
  no: (m) => REFUSALS.includes(m.why as Refusal) && (m.wait === undefined || whole(m.wait, 3600)),
};

export function parseServer(text: string): ServerMsg | null {
  const m = object(text), k = m?.k;
  return m && typeof k === 'string' && Object.hasOwn(VALID, k) && VALID[k as ServerMsg['k']](m) ? m as unknown as ServerMsg : null;
}
