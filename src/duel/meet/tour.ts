/** Turnuva: salonun verdiği maçları sırayla oynar. Odayı açar ya da girer, sonucu bildirir, ağaca döner. Maçı olmayan süren bir maçı izleyebilir. */
import { MOST_PLAYERS, type Assignment, type CupGame, type CupView, type GameId } from '../../salon/protocol';
import type { Gear } from '../protocol';
import type { Desk } from './desk';

/** Kuranın görüldüğü süre, maç duyurusundan maça geçiş ve sonucun ekranda kalışı, sn. */
export const DRAW = 4.2, LEAD = 4, SHOWN = 7;
/** Hazır olmayan bu kadar sonra hazır sayılır: ötekiler boşuna beklemesin, sn. */
const READY = 60;
const SCORE_EVERY = 1;
/** İzlenen maç bitince sonucun ekranda kalışı, sn. */
const STAY = 6;

/** Sekmenin sakladığı koltuk: yenilenen sayfa maça buradan döner. */
export interface Seat { duty: string; code: string; key: string }
/** Maçın bitişinde ne oldu: oynandı, berabere, hat koptu, oda sayfayla gitti, bıraktım, rakibim bıraktı ya da salon karar verdi. */
export type Ending = 'played' | 'draw' | 'line' | 'room' | 'left' | 'walk' | 'ruled';
export interface Duty { key: string; match: Assignment; /** `soon` duyuruldu, `going` odaya gidiliyor, `playing` iki taraf odada, `told` sonuç bildirildi. */ state: 'soon' | 'going' | 'playing' | 'told'; at: number; ending: Ending | null }

export class Tour {
  duty: Duty | null = null;
  /** İzlenen maç; `until` bitince ağaca dönülecek an. */ watching: { game: GameId; code: string; until: number } | null = null;
  /** Son izlenmek istenen maça bağlanılamadı. */ missed = false;
  /** İzlenip bittiği görülen maçın odası: salon sonucu yazana dek yeniden önerilmez. */ private ended = '';
  /** Kuranın çekildiği an; görülmediyse çok eski. */ drawnAt = -Infinity;
  /** Karşılaştıklarımın kılığı, oyuncu sırasıyla; salon kılık taşımaz. */ readonly looks: (Gear | null)[] = Array.from({ length: MOST_PLAYERS }, () => null);
  /** Yenilenen sayfanın bıraktığı koltuk. */ seat: Seat | null = null;
  private was: CupView | null = null; private hosted = ''; private readyBy = 0; private scoredAt = 0; private now = 0;

  constructor(private readonly desk: Desk) {}

  /** Bu odada turnuva maçı oynanıyor. */ get on(): boolean { return this.duty !== null && !this.watching && this.desk.session.client.code !== ''; }
  /** Maça ve kendiliğinden hazır olmaya kalan, sn. */
  get left(): number { return this.duty?.state === 'soon' ? Math.max(0, this.duty.at - this.now) : 0; }
  get readyLeft(): number { return this.readyBy ? Math.max(0, this.readyBy - this.now) : 0; }
  get drawing(): number { return this.now - this.drawnAt; }

  /** Saklanacak koltuk; yalnız konuğun odası sayfayla birlikte gitmez. */
  pack(): Seat | null { const { duty, desk: { session: { client } } } = this; return duty?.match.side === 1 && duty.state !== 'told' && client.code && client.key ? { duty: duty.key, code: client.code, key: client.key } : null; }
  /** Sonuç görüldü: ağaca dön. */
  back(): void { this.unwatch(); if (this.duty?.state === 'told' || this.duty?.state === 'soon') this.desk.session.leave(); }
  /** Şimdi izlenebilecekler: odası açılmış, süren, benim olmayan maçlar. Sıram geldiyse yoktur. */
  get shows(): CupGame[] {
    const { cup, match, status } = this.desk.salon.view; if (!cup || cup.phase !== 'on' || match || status !== 'on') return [];
    return cup.games.filter((g) => g.winner === null && g.code !== '' && g.code !== this.ended && !g.seats.includes(cup.you));
  }
  /** Sıram gelirse izleme, kendi maçıma geçiş süresi dolunca (`go`) biter: sonucun son sahnesi kaçmaz. */
  watch(id: GameId): void {
    const { session, name } = this.desk, game = this.shows.find((g) => g.id === id); if (!game) return;
    this.duty = null; this.missed = false; session.watch(game.code, name()); this.watching = { game: id, code: game.code, until: 0 };
  }
  unwatch(): void { if (!this.watching) return; this.watching = null; this.desk.session.leave(); }
  forget(): void { this.duty = this.was = this.watching = null; this.missed = false; this.ended = ''; this.drawnAt = -Infinity; this.looks.fill(null); }

  step(): void {
    const { salon, session } = this.desk, { cup, match } = salon.view, now = this.now = this.desk.clock();
    if (!cup) { if (this.was) { if (this.on || this.watching) session.leave(); this.forget(); } return; }
    if (this.was?.phase === 'lobby' && cup.phase !== 'lobby') { this.drawnAt = now; this.desk.ring(); }
    const seen = this.was?.phase === 'on'; this.was = cup;
    if (match) { const key = `${match.game}${match.try}`; if (this.duty?.key !== key) { if (seen && this.duty?.match.game !== match.game) this.desk.ring(); this.assign(key, match); } else this.duty.match = match; }
    if (this.watching) this.attend(this.watching, cup);
    const { duty } = this; if (!duty) return;
    // Salon maçı bensiz karara bağladı: hükmen ya da süre doldu.
    if (!match && duty.state !== 'told') { this.watching = null; session.leave(); duty.state = 'told'; duty.ending = 'ruled'; return; }
    if (duty.state === 'soon') this.go(duty);
    else if (duty.state === 'told') { if (now >= duty.at + SHOWN) this.back(); }
    else this.play(duty);
  }

  /** İzlenen maç bitince sonuç biraz görülür, sonra ağaca dönülür. */
  private attend(watching: NonNullable<Tour['watching']>, cup: CupView): void {
    const { session, session: { client, trouble } } = this.desk, game = cup.games.find((g) => g.id === watching.game)!;
    if (client.code === '' && !session.waiting) { this.watching = null; this.missed = trouble !== null && trouble !== 'closed' && game.winner === null; return; }
    // Bağlanırken maç bitti ya da sıram geldi: beklenecek bir şey kalmadı.
    if (!client.inRoom && (game.winner !== null || this.duty?.state === 'soon')) { this.unwatch(); return; }
    [client.first, client.rival].forEach((p, side) => { if (p) this.looks[game.seats[side]!] = p.gear; });
    if (client.view.phase === 'done') this.ended = watching.code;
    if (!watching.until && (client.view.phase === 'done' || game.winner !== null || game.code !== watching.code)) watching.until = this.now + STAY;
    if (watching.until && this.now >= watching.until) this.unwatch();
  }
  private assign(key: string, match: Assignment): void {
    const back = this.seat?.duty === key, again = this.duty?.state === 'told';
    this.duty = { key, match, state: 'soon', at: Math.max(this.now + (back ? 0 : LEAD), this.drawnAt + DRAW), ending: again ? this.duty!.ending : null }; this.readyBy = 0;
    // Açtığım oda yenilenen sayfayla gitti: ilkinde maç baştan oynanır, ikincisinde rakibindir.
    if (match.side === 0 && match.code && this.hosted !== key) this.tell(this.duty, match.try ? false : null, 'room');
  }
  private go(duty: Duty): void {
    if (this.now < duty.at) return;
    this.unwatch();
    const { session, name } = this.desk, { side, code, terms } = duty.match; if (session.client.code) session.leave();
    if (side === 1 && !code) return;
    duty.state = 'going';
    if (side === 0) session.open(name(), terms, true);
    else if (this.seat?.duty === duty.key) session.resume(this.seat.code, this.seat.key, name());
    else session.enter(code, name(), true);
    this.seat = null;
  }
  private play(duty: Duty): void {
    const { salon, session, session: { client } } = this.desk, { view, rival } = client, { now } = this;
    if (client.code === '' && !session.waiting) {
      // 'closed': odayı açan vedalaşıp gitti.
      const { trouble } = session, ending = trouble === 'closed' ? 'walk' : trouble ? 'line' : 'left'; this.tell(duty, ending === 'line' ? null : ending === 'walk', ending); return;
    }
    if (!client.inRoom) return;
    if (duty.match.side === 0 && this.hosted !== duty.key) { this.hosted = duty.key; salon.hosted(client.code); }
    if (rival) { duty.state = 'playing'; const game = salon.view.cup!.games.find((g) => g.id === duty.match.game); if (game) this.looks[game.seats[duty.match.side ? 0 : 1]] = rival.gear; }
    if (view.phase === 'lobby') { this.hurry(rival?.present === true); return; }
    if (now >= this.scoredAt + SCORE_EVERY) { this.scoredAt = now; salon.score(view.wins, view.hp); }
    if (view.phase === 'done') this.tell(duty, view.winner === null ? null : view.winner === client.seat, view.winner === null ? 'draw' : 'played');
  }
  private hurry(met: boolean): void {
    const { session, session: { client } } = this.desk; if (!met || client.ready) { if (!met) this.readyBy = 0; return; }
    this.readyBy ||= this.now + READY; if (this.now >= this.readyBy) session.wear(client.gear, true);
  }
  private tell(duty: Duty, won: boolean | null, ending: Ending): void { this.desk.salon.result(won); duty.state = 'told'; duty.at = this.now; duty.ending = ending; this.readyBy = 0; }
}
