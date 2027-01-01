/** Sınama düzeneği: elle ilerleyen saat, tohumlu rastgele; `sleepy` her işten önce salonu JSON'dan yeniden kurar. */
import { USUAL } from '../duel/terms';
import { Hall, type Out, type State } from './hall';
import { GAMES, SALON_VERSION, parseServer, type ClientMsg, type GameId, type ServerMsg } from './protocol';

export const seeded = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
export const keyOf = (id: string): string => `${id}-anahtar`.padEnd(20, '0');
export const TERMS = USUAL;
type Kind<K extends ServerMsg['k']> = Extract<ServerMsg, { k: K }>;

export class World {
  now = 1_000_000;
  private readonly rng: () => number;
  hall: Hall;
  inbox: Record<string, ServerMsg[]> = {};
  readonly shut = new Set<string>();
  /** Gönderilen her şey, sırayla: uyuyan ve uyumayan salon karşılaştırılır. */
  readonly log: Out[] = [];
  constructor(seed = 1, readonly sleepy = false) { this.rng = seeded(seed); this.hall = new Hall(() => this.now, this.rng); }

  private act(work: () => void): void {
    if (this.sleepy) this.hall = new Hall(() => this.now, this.rng, JSON.parse(JSON.stringify(this.hall.state)) as State);
    work();
    for (const o of this.hall.drain()) {
      this.log.push(o);
      if ('shut' in o) { this.shut.add(o.to); continue; }
      const read = parseServer(JSON.stringify(o.msg));
      if (!read) throw new Error(`bozuk sunucu iletisi: ${JSON.stringify(o.msg)}`);
      (this.inbox[o.to] ??= []).push(read);
    }
  }
  connect(id: string, key = keyOf(id), ip = id): void {
    this.act(() => this.hall.open(id, this.hall.who(ip)));
    this.say(id, { k: 'hi', v: SALON_VERSION, name: id, key });
  }
  say(id: string, m: ClientMsg): void { this.raw(id, JSON.stringify(m)); }
  raw(id: string, text: string): void { this.act(() => this.hall.message(id, text)); }
  drop(id: string): void { this.act(() => this.hall.close(id)); }
  /** Alarmlar tam zamanında çalar. */
  pass(ms: number): void {
    const end = this.now + ms;
    for (let due = this.hall.due(), n = 0; due !== null && due <= end; due = this.hall.due()) {
      this.now = Math.max(this.now, due); this.act(() => this.hall.tick());
      if (++n > 1000) throw new Error('alarm döngüsü');
    }
    this.now = end;
  }
  all<K extends ServerMsg['k']>(id: string, k: K): Kind<K>[] { return (this.inbox[id] ?? []).filter((m): m is Kind<K> => m.k === k); }
  last<K extends ServerMsg['k']>(id: string, k: K): Kind<K> | undefined { return this.all(id, k).at(-1); }
  clear(): void { this.inbox = {}; }
}

export const FOUR = ['ali', 'can', 'ece', 'efe'];
export const EIGHT = [...FOUR, 'gul', 'han', 'ida', 'kaan'];
/** İlk `n` kişi oturur ve hazır olur. */
export function cup(w: World, n = 4): void {
  const all = EIGHT.slice(0, n);
  for (const id of all) w.connect(id);
  w.say('ali', { k: 'cup', terms: TERMS, access: 'open' });
  const { id } = w.last('ali', 'cup')!;
  for (const who of all.slice(1)) w.say(who, { k: 'enter', id });
  for (const who of all) w.say(who, { k: 'ready', on: true });
}
const CODES = 'ABCDEFGH';
/** Maçın iki tarafı: [kuran, konuk]. */
export const sides = (w: World, game: GameId): [string, string] => {
  const [a, b] = EIGHT.filter((id) => w.last(id, 'match')?.game === game).sort((x, y) => w.last(x, 'match')!.side - w.last(y, 'match')!.side);
  return [a!, b!];
};
export const host = (w: World, game: GameId): [string, string] => {
  const pair = sides(w, game);
  w.say(pair[0], { k: 'hosted', code: `ABCD${CODES[GAMES.indexOf(game)]}` });
  return pair;
};
export const report = (w: World, id: string, winner: 0 | 1 | null): void => {
  const { game, try: attempt } = w.last(id, 'match')!;
  w.say(id, { k: 'result', game, try: attempt, winner });
};
