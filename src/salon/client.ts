/** Salonun tarayıcı ucu: bağlanır, durumu tek bir `view`da toplar, kopunca artan aralıkla döner. Ekran bilmez.
 *  Servis yoksa `status` 'off' olur ve çağrılar sessizce düşer; düello kodla oynanmaya devam eder. */
import type { Terms } from '../duel/terms';
import { PING, PONG, SALON_PATH, SALON_VERSION, parseServer, type Access, type Assignment, type ClientMsg, type CupView, type Entry, type GameId, type Pair, type Refusal, type Score, type ServerMsg, type Side } from './protocol';

export interface SalonView {
  status: 'connecting' | 'on' | 'off';
  rooms: Entry[]; cups: Entry[];
  /** İlan edilen odamın kimliği. */ listed: string | null;
  /** Rakip arama: 'waiting' sırada; 'host' oda aç ve `hosted` de; 'guest' `code` ile gir ve `arrived` de. */
  find: null | 'waiting' | { side: 'host'; foe: string } | { side: 'guest'; foe: string; code: string };
  cup: CupView | null;
  /** Şimdi oynanacak turnuva maçı: side 0 oda açar ve `hosted` der, side 1 `code` dolunca girer. */ match: Assignment | null;
  scores: Partial<Record<GameId, Score>>;
  /** Son ret; yeni istekte silinir. */ error: { why: Refusal; wait?: number } | null;
}
export interface Socket {
  send(text: string): void; close(): void;
  onopen: (() => void) | null; onclose: (() => void) | null; onerror: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null;
}
export interface Options { name: string; /** Sekme boyunca saklanırsa (sessionStorage) yenilenen sayfa turnuvadaki yerine döner. */ key?: string; url?: string; dial?: (url: string) => Socket }
/** `join`in reddi: salonun sözü ya da hat yoksa 'off'. */
export type JoinTrouble = Refusal | 'off';

/** Yeniden arama aralıkları, ms; sonuncusu tekrarlanır. */
const BACKOFF = [1000, 2000, 4000, 8000, 16_000, 30_000];
const DIAL_LIMIT = 8000, BEAT = 45_000, SCORE_EVERY = 2000;
const EMPTY = { rooms: [], cups: [], listed: null, find: null, cup: null, match: null, scores: {}, error: null } satisfies Partial<SalonView>;

const freshKey = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const address = (): string => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${SALON_PATH}`;

export class SalonClient {
  view: SalonView = { status: 'connecting', ...EMPTY };
  readonly key: string;
  private name: string;
  private socket: Socket | null = null;
  private readonly watchers = new Set<(view: SalonView) => void>();
  private tries = 0;
  private closed = true;
  private retry?: ReturnType<typeof setTimeout>;
  private beat?: ReturnType<typeof setTimeout>;
  private heard = true;
  /** Hat kopup dönünce yeniden söylenecekler. */
  private room: Extract<ClientMsg, { k: 'announce' }> | null = null;
  private taken = 1;
  private seeking = false;
  private hostedCode: { game: GameId; try: number; code: string } | null = null;
  private said: Extract<ClientMsg, { k: 'result' }> | null = null;
  private joining: { id: string; done(code: string): void; fail(why: JoinTrouble): void } | null = null;
  private scoreNext: Score | null = null;
  private scoreTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly options: Options) { this.name = options.name; this.key = options.key ?? freshKey(); }

  subscribe(watcher: (view: SalonView) => void): () => void { this.watchers.add(watcher); watcher(this.view); return () => this.watchers.delete(watcher); }
  connect(): void { if (!this.closed) return; this.closed = false; this.dial(); }
  close(): void {
    this.closed = true; clearTimeout(this.retry); clearTimeout(this.scoreTimer); this.scoreTimer = undefined;
    this.room = this.hostedCode = this.said = null; this.seeking = false; this.lose();
  }
  rename(name: string): void { this.name = name; this.send({ k: 'hi', v: SALON_VERSION, name, key: this.key }); }

  announce(code: string, terms: Terms, password?: string): void {
    this.room = { k: 'announce', code, terms, ...(password && { password }) }; this.taken = 1; this.seeking = false;
    this.set({ find: null, error: null }); this.send(this.room);
  }
  /** Odamdaki kişi sayısı; dolu oda listeden düşer. */
  seats(taken: 1 | 2): void { this.taken = taken; this.send({ k: 'seats', taken }); }
  retract(): void { this.room = null; this.set({ listed: null }); this.send({ k: 'retract' }); }
  join(id: string, password?: string): Promise<string> {
    this.joining?.fail('gone'); this.set({ error: null });
    return new Promise((done, fail) => {
      if (this.view.status !== 'on') { fail('off'); return; }
      this.joining = { id, done, fail }; this.send({ k: 'join', id, ...(password && { password }) });
    });
  }

  find(): void { this.room = null; this.seeking = true; this.set({ find: 'waiting', listed: null, error: null }); this.send({ k: 'find' }); }
  cancel(): void { this.seeking = false; this.set({ find: null }); this.send({ k: 'cancel' }); }
  /** Rakip bulmada ya da turnuva maçında odayı açtım. */
  hosted(code: string): void {
    const { match } = this.view;
    if (match?.side === 0) this.hostedCode = { game: match.game, try: match.try, code };
    this.send({ k: 'hosted', code });
  }
  /** Rakip bulmada iki taraf odada buluştu. */
  arrived(): void { this.seeking = false; this.set({ find: null }); this.send({ k: 'arrived' }); }

  createCup(terms: Terms, access: Access, password?: string): void { this.fresh(); this.send({ k: 'cup', terms, access, ...(access === 'lock' && { password }) }); }
  enterCup(target: { id: string } | { code: string }, password?: string): void { this.fresh(); this.send({ k: 'enter', ...target, ...(password && { password }) }); }
  ready(on: boolean): void { this.send({ k: 'ready', on }); }
  quitCup(): void { this.send({ k: 'quit' }); this.hostedCode = this.said = null; this.set({ cup: null, match: null, scores: {} }); }
  /** Turnuva maçının sonucu; berabere null. */
  result(won: boolean | null): void {
    const { match } = this.view; if (!match) return;
    const winner: Side | null = won === null ? null : won ? match.side : match.side ? 0 : 1;
    this.said = { k: 'result', game: match.game, try: match.try, winner };
    this.send(this.said);
  }
  /** Maçı kuran çağırır (her karede çağrılabilir); en sık 2 sn'de bir yollanır. */
  score(wins: Pair, hp: Pair): void {
    const { match } = this.view; if (match?.side !== 0) return;
    this.scoreNext = { game: match.game, wins, hp };
    if (this.scoreTimer === undefined) this.flushScore();
  }

  private flushScore(): void {
    this.scoreTimer = undefined; const next = this.scoreNext; if (!next) return;
    this.scoreNext = null; this.send({ k: 'score', ...next }); this.scoreTimer = setTimeout(() => this.flushScore(), SCORE_EVERY);
  }
  private fresh(): void { this.room = null; this.seeking = false; this.set({ find: null, listed: null, error: null }); }
  private set(change: Partial<SalonView>): void { this.view = { ...this.view, ...change }; for (const w of this.watchers) w(this.view); }
  private send(m: ClientMsg): void { if (this.view.status === 'on') this.socket!.send(JSON.stringify(m)); }

  private dial(): void {
    let socket: Socket;
    try { socket = (this.options.dial ?? ((url) => new WebSocket(url) as unknown as Socket))(this.options.url ?? address()); }
    catch { this.again(); return; }
    this.socket = socket;
    const current = (): boolean => this.socket === socket;
    const gone = (): void => { if (current()) { this.lose(); this.again(); } };
    this.beat = setTimeout(gone, DIAL_LIMIT);
    socket.onopen = () => {
      if (!current()) return;
      clearTimeout(this.beat); this.heard = true; this.pulse();
      this.set({ status: 'on' }); this.send({ k: 'hi', v: SALON_VERSION, name: this.name, key: this.key });
    };
    socket.onclose = socket.onerror = gone;
    socket.onmessage = (e) => {
      if (!current() || typeof e.data !== 'string') return;
      this.heard = true;
      const m = e.data === PONG ? null : parseServer(e.data);
      if (m) this.hear(m);
    };
  }
  private pulse(): void {
    this.beat = setTimeout(() => {
      if (!this.heard) { this.lose(); this.again(); return; }
      this.heard = false; this.socket!.send(PING); this.pulse();
    }, BEAT);
  }
  private lose(): void {
    clearTimeout(this.beat);
    const socket = this.socket; this.socket = null; socket?.close();
    this.joining?.fail('off'); this.joining = null;
    // Turnuva ekranı elde kalır: salon hâlâ yerimi tutuyor.
    this.set({ status: 'off', rooms: [], cups: [], listed: null, find: this.seeking ? 'waiting' : null });
  }
  private again(): void {
    if (this.closed) return;
    this.retry = setTimeout(() => this.dial(), BACKOFF[Math.min(this.tries++, BACKOFF.length - 1)]);
  }

  private hear(m: ServerMsg): void {
    switch (m.k) {
      case 'hello':
        // Ancak karşılık veren salon sağlamdır; hemen kapatan salona hızlı hızlı dönülmez.
        this.tries = 0;
        if (!m.cup) { this.hostedCode = this.said = null; this.set({ cup: null, match: null, scores: {} }); }
        if (this.room) { this.send(this.room); if (this.taken > 1) this.send({ k: 'seats', taken: this.taken }); }
        else if (this.seeking) this.send({ k: 'find' });
        return;
      case 'list': this.set({ rooms: m.rooms, cups: m.cups }); return;
      case 'listed': if (this.room) this.set({ listed: m.id }); return;
      case 'code': if (this.joining?.id === m.id) { this.joining.done(m.code); this.joining = null; } return;
      case 'queued': if (this.seeking) this.set({ find: 'waiting' }); return;
      case 'pair': if (this.seeking) this.set({ find: m.side === 0 ? { side: 'host', foe: m.foe } : { side: 'guest', foe: m.foe, code: m.code } }); return;
      case 'cup': {
        const { k: _, ...cup } = m, mine = this.view.match;
        const over = cup.phase === 'done' || (mine && cup.games.some((g) => g.id === mine.game && g.winner !== null));
        this.set({ cup, ...(over && { match: null }), ...(cup.phase === 'lobby' && { scores: {} }) });
        return;
      }
      case 'left': this.set({ cup: null, match: null, scores: {} }); return;
      case 'match': {
        const { k: _, ...match } = m, same = (x: { game: GameId; try: number } | null): boolean => x?.game === match.game && x.try === match.try;
        this.set({ match });
        // Kopukken söylenen kaybolmuş olabilir.
        if (match.side === 0 && !match.code && same(this.hostedCode)) this.send({ k: 'hosted', code: this.hostedCode!.code });
        if (match.code && same(this.said)) this.send(this.said!);
        return;
      }
      case 'score': { const { k: _, ...score } = m; this.set({ scores: { ...this.view.scores, [score.game]: score } }); return; }
      case 'no':
        if (this.joining && ['gone', 'full', 'password', 'wait'].includes(m.why)) { this.joining.fail(m.why); this.joining = null; }
        // Eşleşme düştü ya da salon isteği almadı: bekleyen istek kalmaz.
        if (m.why === 'timeout' || m.why === 'busy') { this.seeking = false; this.room = null; this.set({ find: null, listed: null }); }
        // Eski sürüm: yeniden aramanın anlamı yok.
        if (m.why === 'version') this.closed = true;
        this.set({ error: { why: m.why, ...(m.wait !== undefined && { wait: m.wait }) } });
    }
  }
}
