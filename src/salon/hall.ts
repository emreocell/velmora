/** Salonun mantığı: açık odalar, rakip bulma, turnuva. Soket ve depo bilmez; saat (ms) ve rastgele dışarıdan gelir, `state` düz JSON'dur. */
import { CODE_LENGTH, LETTERS } from '../duel/protocol';
import type { Terms } from '../duel/terms';
import { networkOf } from '../net/signal';
import { advance, draw, full, ranking, type Slot, type Tree } from './bracket';
import { sameText, sha256 } from './hash';
import { GAMES, LEAST_PLAYERS, MOST_PLAYERS, SALON_VERSION, parseClient, type Access, type ClientMsg, type CupView, type Entry, type GameId, type Refusal, type ServerMsg, type Side } from './protocol';

export const HALL = {
  guests: 300, rooms: 200, listedRooms: 50, cups: 40, listedCups: 10,
  /** Tek ağın payı; taşıyıcının ortak adresi arkasındaki oyuncular da sığar. */ guestsEach: 40, roomsEach: 10, cupsEach: 3,
  /** Liste en sık bu aralıkla yollanır, ms. */ listEvery: 500,
  faults: 3, perSecond: 5, burst: 30,
  wrongTries: 5, wrongWait: 60_000,
  arrive: 20_000, report: 8_000, away: 30_000,
  /** Kuran bu sürede oda kodunu bildirmezse maçı kaybeder; sonuç hiç gelmezse maç kuranındır. Turnuva asılı kalmasın diye. */ host: 45_000, cap: 20 * 60_000,
  scoreEvery: 2000,
} as const;

interface Guest { who: string; name: string; key: string; faults: number; cup: string }
interface Lock { salt: string; hash: string; wrong: Record<string, { n: number; until: number }> }
interface Room { owner: string; code: string; terms: Terms; taken: number; lock: Lock | null }
interface Match { host: string; guest: string; code: string; until: number }
interface Player { conn: string; key: string; name: string; ready: boolean; /** Koptuğu an; 0 ise burada. */ away: number }
interface Report { w: Side | null }
interface Game extends Slot { try: number; code: string; reports: [Report | null, Report | null]; hostBy: number; capAt: number; reportAt: number }
interface Cup { who: string; code: string; access: Access; terms: Terms; lock: Lock | null; players: Player[]; games: Partial<Record<GameId, Game>> | null }
export interface State {
  salt: string; seq: number;
  guests: Record<string, Guest>; rooms: Record<string, Room>; cups: Record<string, Cup>;
  queue: string[]; pairs: Match[];
  listAt: number; listDue: boolean;
}
export type Out = { to: string; msg: ServerMsg } | { to: string; shut: true };

const own = <T>(map: Record<string, T>, key: string): T | undefined => (Object.hasOwn(map, key) ? map[key] : undefined);

export class Hall {
  readonly state: State;
  private out: Out[] = [];
  /** Uyuyunca sıfırlanması zararsız sayaçlar depoya yazılmaz. */
  private readonly buckets = new Map<string, { tokens: number; at: number }>();
  private readonly scored = new Map<string, number>();

  constructor(private readonly clock: () => number, private readonly random: () => number, state?: State) {
    this.state = state ?? { salt: this.word(16), seq: 0, guests: {}, rooms: {}, cups: {}, queue: [], pairs: [], listAt: 0, listDue: false };
  }

  /** IP saklanmaz: yalnız bu salonun tuzuyla kısa özeti kullanılır. */
  who(ip: string): string { return sha256(`${this.state.salt}\n${networkOf(ip)}`).slice(0, 16); }
  /** Biriken gönderiler; çağıran soketlere dağıtır. */
  drain(): Out[] { const out = this.out; this.out = []; return out; }

  open(id: string, who: string): void {
    const all = Object.values(this.state.guests);
    if (all.length >= HALL.guests || all.filter((g) => g.who === who).length >= HALL.guestsEach) { this.refuse(id, 'busy'); this.out.push({ to: id, shut: true }); return; }
    this.state.guests[id] = { who, name: '', key: '', faults: 0, cup: '' };
  }

  message(id: string, text: string): void {
    const g = own(this.state.guests, id); if (!g) return;
    const now = this.clock(), b = this.buckets.get(id) ?? { tokens: HALL.burst, at: now };
    b.tokens = Math.min(HALL.burst, b.tokens + (now - b.at) / 1000 * HALL.perSecond) - 1; b.at = now; this.buckets.set(id, b);
    if (b.tokens < 0) { this.kick(id, 'rate'); return; }
    const m = parseClient(text);
    if (!m || (m.k !== 'hi' && !g.key)) { if (++g.faults >= HALL.faults) this.kick(id, 'format'); return; }
    this.handle(id, g, m); this.tick();
  }

  close(id: string): void { this.drop(id); this.tick(); }

  /** Süresi dolanları işler. */
  tick(): void {
    const now = this.clock(), s = this.state;
    for (const p of s.pairs.filter((p) => p.until <= now)) {
      s.pairs.splice(s.pairs.indexOf(p), 1);
      // Kod gelmediyse kuran varamamıştır, geldiyse konuk.
      const [late, other] = p.code ? [p.guest, p.host] : [p.host, p.guest];
      this.refuse(late, 'timeout'); this.requeue(other);
    }
    for (const [id, cup] of Object.entries(s.cups)) {
      if (cup.games) { for (const game of GAMES) if (own(s.cups, id)) this.expire(id, cup, game, now); continue; }
      const stay = cup.players.filter((p) => !p.away || p.away + HALL.away > now);
      if (stay.length === cup.players.length) continue;
      cup.players = stay; s.listDue = true;
      if (stay.length) this.gather(id, cup); else delete s.cups[id];
    }
    if (s.listDue && now >= s.listAt + HALL.listEvery) {
      s.listDue = false; s.listAt = now;
      const msg = this.list();
      for (const [to, g] of Object.entries(s.guests)) if (g.key) this.send(to, msg);
    }
  }

  /** Bir sonraki `tick`in gerektiği an; yoksa null. */
  due(): number | null {
    const s = this.state, at: number[] = s.pairs.map((p) => p.until);
    if (s.listDue) at.push(s.listAt + HALL.listEvery);
    for (const { players, games } of Object.values(s.cups)) {
      if (!games) { for (const p of players) if (p.away) at.push(p.away + HALL.away); continue; }
      for (const g of Object.values(games)) {
        if (g.winner !== null || !full(g)) continue;
        at.push(g.capAt);
        if (!g.code) at.push(g.hostBy);
        if (g.reportAt) at.push(g.reportAt);
        for (const seat of g.seats) if (players[seat]!.away) at.push(players[seat]!.away + HALL.away);
      }
    }
    return at.length ? Math.min(...at) : null;
  }

  private handle(id: string, g: Guest, m: ClientMsg): void {
    const s = this.state;
    switch (m.k) {
      case 'hi': this.greet(id, g, m); return;
      case 'announce': {
        if (g.cup) { this.refuse(id, 'busy'); return; }
        this.clear(id);
        const open = Object.values(s.rooms);
        if (open.length >= HALL.rooms || open.filter((r) => s.guests[r.owner]!.who === g.who).length >= HALL.roomsEach) { this.refuse(id, 'busy'); return; }
        const room = `r${++s.seq}`;
        s.rooms[room] = { owner: id, code: m.code, terms: m.terms, taken: 1, lock: this.lock(m.password) };
        s.listDue = true; this.send(id, { k: 'listed', id: room }); return;
      }
      case 'seats': for (const room of Object.values(s.rooms)) if (room.owner === id && room.taken !== m.taken) { room.taken = m.taken; s.listDue = true; } return;
      case 'retract': this.unlist(id); return;
      case 'join': {
        const room = own(s.rooms, m.id);
        if (!room) this.refuse(id, 'gone');
        else if (room.taken >= 2) this.refuse(id, 'full');
        else if (this.unlocks(id, g.who, room.lock, m.password)) this.send(id, { k: 'code', id: m.id, code: room.code });
        return;
      }
      case 'find': {
        if (g.cup) { this.refuse(id, 'busy'); return; }
        if (s.queue.includes(id) || s.pairs.some((p) => p.host === id || p.guest === id)) return;
        this.clear(id); s.queue.push(id); this.send(id, { k: 'queued' }); this.matchUp(); return;
      }
      case 'cancel': this.unqueue(id); return;
      case 'hosted': {
        const p = s.pairs.find((p) => p.host === id && !p.code);
        if (p) { p.code = m.code; this.send(p.guest, { k: 'pair', side: 1, foe: g.name, code: m.code }); return; }
        const cup = own(s.cups, g.cup), me = cup ? this.seatOf(cup, id) : -1;
        for (const game of GAMES) {
          const at = cup?.games?.[game];
          if (at && at.winner === null && !at.code && full(at) && at.seats[0] === me) { at.code = m.code; this.assign(cup!, game); this.show(g.cup, cup!); }
        }
        return;
      }
      case 'arrived': s.pairs = s.pairs.filter((p) => !(p.code && (p.host === id || p.guest === id))); return;
      case 'cup': {
        if (g.cup) { this.refuse(id, 'busy'); return; }
        this.clear(id);
        const open = Object.values(s.cups);
        if (open.length >= HALL.cups || open.filter((c) => c.who === g.who).length >= HALL.cupsEach) { this.refuse(id, 'busy'); return; }
        const cupId = `t${++s.seq}`;
        let code: string; do code = this.word(CODE_LENGTH); while (open.some((c) => c.code === code));
        const cup: Cup = s.cups[cupId] = { who: g.who, code, access: m.access, terms: m.terms, lock: this.lock(m.password), players: [], games: null };
        this.sit(id, g, cupId, cup); return;
      }
      case 'enter': {
        if (g.cup) { this.refuse(id, 'busy'); return; }
        const found = m.id !== undefined ? m.id : Object.keys(s.cups).find((k) => s.cups[k]!.code === m.code) ?? '';
        const cup = own(s.cups, found);
        // Yalnız kodla açılan turnuva kimlikle bulunamaz.
        if (!cup || (cup.access === 'code' && m.id !== undefined)) this.refuse(id, 'gone');
        else if (cup.games || cup.players.length >= MOST_PLAYERS) this.refuse(id, 'full');
        else if (this.unlocks(id, g.who, cup.lock, m.password)) { this.clear(id); this.sit(id, g, found, cup); }
        return;
      }
      case 'ready': {
        const cup = own(s.cups, g.cup); if (!cup || cup.games) return;
        cup.players[this.seatOf(cup, id)]!.ready = m.on;
        this.gather(g.cup, cup); return;
      }
      case 'quit': this.quit(id, g); return;
      case 'result': this.report(id, g, m); return;
      case 'score': {
        const cup = own(s.cups, g.cup), game = cup?.games?.[m.game];
        if (!cup || !game || game.winner !== null || game.seats[0] !== this.seatOf(cup, id)) return;
        const key = `${g.cup}/${m.game}`, now = this.clock();
        // Kuran hâlâ skor yolluyorsa maç sürüyordur: konuğun tek başına sonucu bekler.
        if (game.reportAt && !game.reports[0]) game.reportAt = now + HALL.report;
        if (now - (this.scored.get(key) ?? -Infinity) < HALL.scoreEvery) return;
        this.scored.set(key, now);
        cup.players.forEach((p, i) => { if (!game.seats.includes(i)) this.send(p.conn, { k: 'score', game: m.game, wins: m.wins, hp: m.hp }); });
      }
    }
  }

  private greet(id: string, g: Guest, m: Extract<ClientMsg, { k: 'hi' }>): void {
    if (m.v !== SALON_VERSION) { this.kick(id, 'version'); return; }
    if (g.key) { g.name = m.name; this.state.listDue = true; return; }
    g.name = m.name;
    g.key = m.key;
    // Anahtarıyla dönen kendi yerine oturur; aynı anahtarın eski hattı kapanır.
    const found = Object.entries(this.state.cups).find(([, cup]) => cup.players.some((p) => p.key === m.key));
    this.send(id, { k: 'hello', cup: !!found });
    this.send(id, this.list());
    if (!found) return;
    const [cupId, cup] = found, player = cup.players.find((p) => p.key === m.key)!, old = own(this.state.guests, player.conn);
    if (old) { old.cup = ''; this.out.push({ to: player.conn, shut: true }); this.drop(player.conn); }
    player.conn = id; player.away = 0; g.cup = cupId; g.name = player.name;
    this.show(cupId, cup);
    for (const game of GAMES) if (cup.games?.[game]?.seats.includes(cup.players.indexOf(player))) this.assign(cup, game, id);
  }

  private drop(id: string): void {
    const g = own(this.state.guests, id); if (!g) return;
    this.clear(id); this.buckets.delete(id); delete this.state.guests[id];
    const cup = own(this.state.cups, g.cup); if (!cup) return;
    const player = cup.players[this.seatOf(cup, id)]; if (!player) return;
    player.conn = ''; player.away = this.clock();
    if (!cup.games) player.ready = false;
    this.show(g.cup, cup);
  }
  private kick(id: string, why: Refusal): void { this.refuse(id, why); this.out.push({ to: id, shut: true }); this.close(id); }

  /** Yeni bir işe başlamadan: ilan, sıra ve bekleyen eşleşme bırakılır. */
  private clear(id: string): void { this.unlist(id); this.unqueue(id); }
  private unlist(id: string): void { for (const [k, room] of Object.entries(this.state.rooms)) if (room.owner === id) { delete this.state.rooms[k]; this.state.listDue = true; } }
  private unqueue(id: string): void {
    const s = this.state, waiting = s.queue.indexOf(id);
    if (waiting >= 0) s.queue.splice(waiting, 1);
    const p = s.pairs.find((p) => p.host === id || p.guest === id); if (!p) return;
    s.pairs.splice(s.pairs.indexOf(p), 1); this.requeue(p.host === id ? p.guest : p.host);
  }
  private requeue(id: string): void { this.state.queue.unshift(id); this.send(id, { k: 'queued' }); this.matchUp(); }
  private matchUp(): void {
    const { queue, pairs, guests } = this.state;
    while (queue.length >= 2) {
      const [host, guest] = queue.splice(0, 2) as [string, string];
      pairs.push({ host, guest, code: '', until: this.clock() + HALL.arrive });
      this.send(host, { k: 'pair', side: 0, foe: guests[guest]!.name, code: '' });
    }
  }

  private lock(password: string | undefined): Lock | null {
    if (password === undefined) return null;
    const salt = this.word(16);
    return { salt, hash: sha256(`${salt}\n${password}`), wrong: {} };
  }
  private unlocks(id: string, who: string, lock: Lock | null, password = ''): boolean {
    if (!lock) return true;
    const now = this.clock(), tried = own(lock.wrong, who) ?? { n: 0, until: 0 };
    if (tried.until > now) { this.send(id, { k: 'no', why: 'wait', wait: Math.ceil((tried.until - now) / 1000) }); return false; }
    if (sameText(sha256(`${lock.salt}\n${password}`), lock.hash)) { delete lock.wrong[who]; return true; }
    if (++tried.n >= HALL.wrongTries) { tried.n = 0; tried.until = now + HALL.wrongWait; }
    lock.wrong[who] = tried; this.refuse(id, 'password'); return false;
  }

  private seatOf(cup: Cup, conn: string): number { return cup.players.findIndex((p) => p.conn === conn); }
  private sit(id: string, g: Guest, cupId: string, cup: Cup): void {
    g.cup = cupId; cup.players.push({ conn: id, key: g.key, name: g.name, ready: false, away: 0 });
    this.state.listDue = true; this.show(cupId, cup);
  }
  private quit(id: string, g: Guest): void {
    const cupId = g.cup, cup = own(this.state.cups, cupId); if (!cup) return;
    const seat = this.seatOf(cup, id), player = cup.players[seat]!;
    g.cup = ''; this.send(id, { k: 'left' });
    if (!cup.games) {
      cup.players.splice(seat, 1); this.state.listDue = true;
      if (cup.players.length) this.gather(cupId, cup); else delete this.state.cups[cupId];
      return;
    }
    // Süren turnuvadan çıkan, kopup dönmeyen gibidir: anahtarı silinir, bekleme süresi dolmuş sayılır.
    player.conn = ''; player.key = ''; player.away = this.clock() - HALL.away;
    this.show(cupId, cup);
  }

  /** Bekleme odasında bir şey değişti: yeterince kişi varsa ve herkes hazırsa turnuva başlar. */
  private gather(id: string, cup: Cup): void {
    if (cup.players.length < LEAST_PLAYERS || !cup.players.every((p) => p.ready && !p.away)) { this.show(id, cup); return; }
    cup.games = {};
    this.state.listDue = true;
    for (const [game, slot] of Object.entries(draw(this.random, cup.players.length)) as [GameId, Slot][]) cup.games[game] = this.fresh(slot);
    this.show(id, cup);
    for (const game of GAMES) this.assign(cup, game);
  }
  private fresh(slot: Slot, attempt = 0): Game {
    const now = this.clock();
    return { seats: slot.seats, winner: null, try: attempt, code: '', reports: [null, null], hostBy: now + HALL.host, capAt: now + HALL.cap, reportAt: 0 };
  }
  /** `only`: yeniden bağlanan hat. */
  private assign(cup: Cup, id: GameId, only?: string): void {
    const g = cup.games?.[id]; if (!g || g.winner !== null || !full(g)) return;
    g.seats.forEach((seat, side) => {
      const to = cup.players[seat]!.conn; if (only !== undefined && to !== only) return;
      this.send(to, { k: 'match', game: id, try: g.try, side: side as Side, foe: cup.players[g.seats[side ? 0 : 1]]!.name, code: g.code, terms: cup.terms });
    });
  }
  private report(id: string, g: Guest, m: Extract<ClientMsg, { k: 'result' }>): void {
    const cup = own(this.state.cups, g.cup), game = cup?.games?.[m.game];
    if (!cup || !game || game.winner !== null || game.try !== m.try || !game.code) return;
    const side = game.seats.indexOf(this.seatOf(cup, id));
    if (side < 0 || game.reports[side]) return;
    game.reports[side] = { w: m.winner };
    const [a, b] = game.reports;
    if (a && b) this.settle(g.cup, cup, m.game, a.w, b.w);
    else game.reportAt = this.clock() + HALL.report;
  }
  /** İki söz uyuşursa geçer; uyuşmazsa bir kez yeniden oynanır, sonra kuranınki. */
  private settle(cupId: string, cup: Cup, id: GameId, host: Side | null, guest: Side | null): void {
    const game = cup.games![id]!;
    if (host !== null && host === guest) this.decide(cupId, cup, id, host);
    else if (game.try === 0) { cup.games![id] = this.fresh(game, 1); this.show(cupId, cup); this.assign(cup, id); }
    else this.decide(cupId, cup, id, host ?? 0);
  }
  private expire(cupId: string, cup: Cup, id: GameId, now: number): void {
    const g = cup.games![id]; if (!g || g.winner !== null || !full(g)) return;
    if (g.reportAt && g.reportAt <= now) { const { w } = (g.reports[0] ?? g.reports[1])!; this.settle(cupId, cup, id, w, w); return; }
    const [a, b] = g.seats.map((seat) => cup.players[seat]!.away) as [number, number];
    if ((a && a + HALL.away <= now) || (b && b + HALL.away <= now)) {
      // İkisi de koptuysa sonradan kopan (eşitse kuran) kazanır.
      this.decide(cupId, cup, id, a && b ? (b > a ? 1 : 0) : a ? 1 : 0);
    } else if (!g.code && g.hostBy <= now) this.decide(cupId, cup, id, 1);
    else if (g.capAt <= now) this.decide(cupId, cup, id, 0);
  }
  private decide(cupId: string, cup: Cup, id: GameId, winner: Side): void {
    const games = cup.games!;
    games[id]!.winner = winner; this.scored.delete(`${cupId}/${id}`);
    const tree: Tree = { ...games }, next = advance(tree);
    for (const game of next) games[game] = this.fresh(tree[game]!);
    this.show(cupId, cup);
    for (const game of next) this.assign(cup, game);
    if (!ranking(games)) return;
    for (const p of cup.players) { const g = own(this.state.guests, p.conn); if (g) g.cup = ''; }
    delete this.state.cups[cupId];
  }

  private show(id: string, cup: Cup): void {
    const games = cup.games ?? {}, ranks = cup.games && ranking(games);
    const view: Omit<CupView, 'you'> = {
      id, code: cup.code, access: cup.access, terms: cup.terms,
      phase: ranks ? 'done' : cup.games ? 'on' : 'lobby',
      players: cup.players.map((p) => ({ name: p.name, ready: p.ready, here: !p.away })),
      games: GAMES.flatMap((game) => { const g = games[game]; return g ? [{ id: game, seats: [...g.seats], winner: g.winner === null ? null : g.seats[g.winner], try: g.try, code: g.code }] : []; }),
      ranking: ranks,
    };
    cup.players.forEach((p, you) => this.send(p.conn, { k: 'cup', ...view, you }));
  }

  private list(): ServerMsg {
    const { rooms, cups, guests } = this.state;
    const open: Entry[] = Object.entries(rooms).filter(([, r]) => r.taken < 2).slice(-HALL.listedRooms)
      .map(([id, r]) => ({ id, name: guests[r.owner]!.name, terms: r.terms, taken: r.taken, seats: 2, locked: !!r.lock }));
    const waiting: Entry[] = Object.entries(cups).filter(([, c]) => c.access !== 'code' && !c.games && c.players.length < MOST_PLAYERS).slice(-HALL.listedCups)
      .map(([id, c]) => ({ id, name: c.players[0]!.name, terms: c.terms, taken: c.players.length, seats: MOST_PLAYERS, locked: !!c.lock }));
    return { k: 'list', rooms: open, cups: waiting };
  }

  private send(to: string, msg: ServerMsg): void { if (Object.hasOwn(this.state.guests, to)) this.out.push({ to, msg }); }
  private refuse(to: string, why: Refusal): void { this.out.push({ to, msg: { k: 'no', why } }); }
  private word(length: number): string { return Array.from({ length }, () => LETTERS[Math.floor(this.random() * LETTERS.length)]!).join(''); }
}
