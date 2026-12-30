/** Açık odalar: listeden birine dokun, gir. Liste boşsa oda açmaya çağırır. */
import type { Localized } from '../../contracts';
import type { Entry } from '../../salon/protocol';
import type { Shell, View } from '../../ui';
import { glyph } from '../../ui/glyphs';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import type { Meetup } from '../meet';
import { DUEL, edgeOf, type Front } from './front';
import { DOOR, List, type Stall } from './list';
import { SALON, roomTrouble } from './salonText';
import { TROUBLE, WORDS } from './text';

const WASH = 0.42;
/** Listenin eni ve boş salonun kapısı, px. */
export const LIST_W = 560, SIDE = 48; const EMPTY = 104;

class Rooms implements Stall {
  constructor(private readonly front: Front) {}
  private get meet(): Meetup { return this.front.meet; }
  get entries(): readonly Entry[] { return this.meet.salon.view.rooms; }
  get picked(): string { return this.meet.shelf.picked?.id ?? ''; }
  get busy(): boolean { const state = this.meet.shelf.picked?.state; return state === 'asking' || state === 'entering' || state === 'wait'; }
  get asks(): boolean { const { picked } = this.meet.shelf; return picked !== null && picked.locked && (picked.state === 'open' || picked.state === 'password' || picked.state === 'wait'); }
  get warn(): boolean { return !['open', 'asking', 'entering'].includes(this.meet.shelf.picked?.state ?? 'open'); }
  get said(): Localized | null {
    const { picked } = this.meet.shelf; if (!picked) return null; const { state } = picked;
    if (state === 'open') return picked.locked ? SALON.needsPassword : null;
    return state === 'asking' ? SALON.asking : state === 'entering' ? (this.front.session.stage === 'ev-yok' ? SALON.ownerShort : SALON.linking) : roomTrouble(state, this.meet.shelf.waitLeft);
  }
  choose({ id, locked }: Entry): void { const { shelf } = this.meet; if (this.busy) return; if (!locked) void shelf.join(id); else if (shelf.picked?.id === id) shelf.pick(null); else shelf.pick(id, true); }
  give(password: string): void { void this.meet.shelf.join(this.picked, password); }
}

export class RoomsScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash'); private readonly column: HTMLElement; private readonly list: List; private readonly door: Sheet;
  private readonly lead: HTMLElement; private readonly none: HTMLElement; private readonly make: HTMLButtonElement; private stamp = '';

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.rooms); this.el.classList.add('hall'); const { text } = shell, { meet } = front, column = this.column = h('div', 'column', '', this.el);
    this.write(h('h1', 'display chalky', text(SALON.rooms), column), 0.03); this.lead = this.write(h('p', 'say', '', column), 0.1); this.lead.setAttribute('role', 'status');
    this.none = this.write(h('div', 'none', '', column), 0.16); this.door = new Sheet(this.none, ''); h('p', 'display', text(SALON.roomsNone), this.none);
    this.list = new List(column, shell, new Rooms(front), 'room'); this.write(this.list.el, 0.16);
    const menu = h('nav', 'menu', '', column), button = (key: string, act: () => void, delay: number): HTMLButtonElement => { const b = this.write(h('button', '', '', menu), delay); b.dataset.key = key; b.onclick = act; return b; };
    this.make = button('open', () => meet.open(front.profile.terms), 0.26); button('back', () => meet.back(), 0.34).textContent = text(SALON.back);
  }
  protected compose(v: View): void {
    this.stamp = '';
    if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); this.list.fit(Math.round(Math.min(LIST_W * v.k * 1.1, v.w - SIDE)));
    if (this.door.fit(EMPTY, EMPTY)) { pen.glyph(glyph(DOOR), EMPTY / 2, EMPTY / 2, EMPTY * 0.86, 3); pen.ink(this.door.clear(), CHALK, 0.85); }
  }
  protected override opened(): void { this.stamp = ''; }
  protected override tick(_dt: number, v: View): void {
    const { front: { meet, session }, list, shell: { text } } = this, why = meet.shut, { waiting, trouble } = session, { picked } = meet.shelf; list.update();
    const stamp = `${why}${waiting}${trouble}${list.empty}${picked === null}`; if (stamp !== this.stamp) {
      this.stamp = stamp; const empty = list.empty, failed = trouble && !picked;
      this.lead.textContent = text(why ? SALON.shut[why] : failed ? TROUBLE[trouble] : waiting && !picked ? WORDS.opening : empty ? SALON.roomsNoneLead : SALON.roomsLead); this.lead.classList.toggle('warn', !!failed);
      this.none.hidden = !empty || why !== null; list.el.hidden = empty; this.make.disabled = waiting;
      this.make.textContent = text(empty ? WORDS.open : SALON.ownRoom); this.make.className = empty ? 'display large' : ''; this.front.clear(edgeOf(this.column, v) / v.w);
    }
  }
}
