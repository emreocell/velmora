/** Düellonun buluşma yolları: rakip bul, açık odalar, turnuva ve arkadaş odası. Hangi sayfanın açık olduğunu bilir; sahne ve DOM bilmez. */
import type { Access, Entry, Refusal } from '../../salon/protocol';
import { USUAL, type Terms } from '../terms';
import type { Desk } from './desk';
import { Hunt } from './hunt';
import { Shelf } from './shelf';
import { Tour, type Seat } from './tour';

/** Odada değilken açık sayfa; `vow` yabancıyla oynamadan önceki tek uyarıdır. */
export type Page = 'entry' | 'vow' | 'find' | 'rooms' | 'cups' | 'cup';
/** Odadaki karşılaşmanın türü. */
export type Kind = 'friend' | 'found' | 'cup';
export interface MeetWire extends Desk { /** Uyarı onaylandı mı. */ vowed(): boolean; vow(): void }
/** Turnuva kapısı: dokunulan satır ya da yazılan kod, bekleyiş ve ret. `until` yeniden denenebilecek an, sn. */
export interface CupDoor { target: string; locked: boolean; asking: boolean; why: Refusal | null; until: number }
const shutDoor = (target = '', locked = false, asking = false): CupDoor => ({ target, locked, asking, why: null, until: 0 });

export class Meetup {
  page: Page = 'entry';
  readonly hunt: Hunt; readonly shelf: Shelf; readonly tour: Tour;
  door: CupDoor = shutDoor();
  /** Turnuva sayfasında kurma bölümü açık. */ making = false;
  /** Rakiple tanışıldı; arkadaş odası değil. */ private found = false;
  private pending: (() => void) | null = null; private from: Page = 'entry';

  constructor(private readonly w: MeetWire) { this.hunt = new Hunt(w); this.shelf = new Shelf(w); this.tour = new Tour(w); }

  get salon(): Desk['salon'] { return this.w.salon; }
  get kind(): Kind { return this.tour.on || this.tour.watching ? 'cup' : this.found ? 'found' : 'friend'; }
  /** Oda açılsa da buluşma sürüyor: oda ekranı beklesin. */
  get away(): boolean { const { hunt, w: { session } } = this; return this.page === 'vow' || session.waiting || hunt.settling || hunt.state === 'going' || (hunt.state === 'called' && !session.practice); }
  /** Üç yolun kapalı olma nedeni; açıksa boş. */
  get shut(): 'connecting' | 'off' | 'version' | null { const { status, error } = this.salon.view; return error?.why === 'version' ? 'version' : status === 'on' ? null : status; }

  step(): void {
    const { hunt, shelf, tour, salon, w: { session } } = this, { client } = session;
    if (hunt.step()) this.found = true;
    if (this.found && client.code === '' && !session.waiting) { this.found = false; hunt.trouble = session.trouble; this.page = 'find'; }
    tour.step(); const { cup, error } = salon.view;
    if (cup) { this.door.asking = false; if (this.page !== 'cup' && this.page !== 'vow') this.page = 'cup'; } else if (this.page === 'cup') this.page = 'cups';
    const { door } = this; if (error && door.asking) { door.asking = false; door.why = error.why; door.until = this.w.clock() + (error.wait ?? 0); }
    if (door.why === 'wait' && this.w.clock() >= door.until) door.why = null;
    shelf.step(!session.practice && this.kind === 'friend' && client.inRoom && client.owner);
  }

  // --- sayfaların istediği ---

  /** Yabancıyla buluşturan her yol buradan geçer. */
  sure(act: () => void): void { if (this.w.vowed()) { act(); return; } this.pending = act; this.from = this.page; this.page = 'vow'; }
  agree(): void { const act = this.pending; this.w.vow(); this.pending = null; this.page = this.from; act?.(); }

  find(): void { this.sure(() => { this.found = false; this.page = 'find'; this.hunt.begin(); }); }
  rooms(): void { this.sure(() => { this.page = 'rooms'; this.shelf.pick(null); }); }
  /** Bağlantıyla çağrılan turnuva: kod hazır gelir. */ summoned = '';
  summon(code: string): void { this.summoned = code; this.cups(); }
  cups(): void { this.sure(() => { this.page = 'cups'; this.making = false; this.door = shutDoor(); this.salon.view.error = null; }); }
  /** Yeniden denemeye kalan, sn. */ get doorWait(): number { return Math.ceil(Math.max(0, this.door.until - this.w.clock())); }
  /** Listeden bir turnuva: şifresizse girilir, şifreliyse satırı açılır. */
  choose({ id, locked }: Entry): void { const { door } = this; if (door.asking) return; if (!locked) this.join({ id }); else this.door = shutDoor(door.target === id ? '' : id, true); }
  open(terms: Terms): void { this.w.session.open(this.w.name(), terms); }
  enter(code: string): void { this.w.session.enter(code, this.w.name()); }
  spar(terms: Terms = USUAL): void { void this.w.session.spar(this.w.name(), terms); }
  setUp(terms: Terms, access: Access, password: string): void { this.door = shutDoor('', false, true); this.salon.createCup(terms, access, password); }
  join(target: { id: string } | { code: string }, password?: string): void { this.door = shutDoor('id' in target ? target.id : target.code, password !== undefined, true); this.salon.enterCup(target, password); }
  quitCup(): void { this.w.session.leave(); this.tour.forget(); this.salon.quitCup(); this.page = 'cups'; this.making = false; this.door = shutDoor(); }

  /** Odadan çıkar; turnuvada maçı ya da izlemeyi bırakmaktır, turnuva sürer. */
  leave(): void { const { kind, tour, w: { session } } = this; tour.unwatch(); session.leave(); if (kind === 'found') { this.found = false; this.page = 'entry'; } }
  /** Geri tuşu: açık sayfadan bir önceki. Turnuvadan geri tuşuyla çıkılmaz. */
  back(): void {
    if (this.page === 'vow') { this.pending = null; this.page = this.from; return; }
    if (this.page === 'cups' && this.making) { this.making = false; return; }
    if (this.page === 'find') this.hunt.stop();
    if (this.page === 'rooms') { this.shelf.pick(null); this.w.session.leave(); }
    if (this.page !== 'cup') this.page = 'entry';
  }
  pack(): Seat | null { return this.tour.pack(); }
}
