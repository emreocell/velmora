/** Turnuvanın içi: bekleme yeri, kura, hep görünen ağaç, süren maçları izleme düğmeleri ve kapanış. */
import type { Localized } from '../../contracts';
import { LEAST_PLAYERS, type CupGame, type CupView } from '../../salon/protocol';
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page, wash } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import type { Duty } from '../meet/tour';
import { DUEL, edgeOf, type Front } from './front';
import { SALON, myPlace, nextIn, watchOf } from './salonText';
import { WORDS, sumOf } from './text';
import { DRAW_OVER, Tree, chairsOf, seal } from './tree';

/** Yandan boya, ağacın arkasındaki boya, koltuk satırı ve sıralama mührü, px. */
const WASH = 0.42, COVER = 0.6, SEAT_H = 74, SEAT_W = 262, SEAL = 46, COPIED = 2.4;
/** Aynı anda izlenebilecek en çok maç: sekiz kişide biri bitince üç çeyrek final sürer. */
const MOST_SHOWS = 4;
/** Bundan alçak pencerede koltuklar sıkışır, px. */
const LOW = 440;
type Face = 'lobby' | 'tree' | 'done';

export class CupScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash'); private readonly tree: Tree;
  private readonly column: HTMLElement; private readonly over: HTMLElement; private readonly code: HTMLElement; private readonly copy: HTMLButtonElement; private readonly rules: HTMLElement; private readonly seats: HTMLElement; private readonly ready: HTMLButtonElement; private readonly note: HTMLElement;
  private readonly head: HTMLElement; private readonly title: HTMLElement; private readonly line: HTMLElement; private readonly foot: HTMLElement; private readonly shows: HTMLButtonElement[]; private readonly leave: HTMLButtonElement; private readonly stay: HTMLButtonElement; private readonly ranks: HTMLButtonElement;
  private readonly end: HTMLElement; private readonly first: HTMLElement; private readonly mine: HTMLElement; private readonly fresh: HTMLButtonElement; private readonly list: HTMLElement; private readonly rows: { el: HTMLElement; sheet: Sheet; name: HTMLElement }[] = [];
  private face: Face | null = null; private looking = false; private stamp = ''; private copied = 0; /** Çekilmek soruldu; sıra önce "Kal"dadır, üst üste basan turnuvadan düşmez. */ private sure = false; private painted = ''; /** Düğmesi duran maçlar. */ private offer = ''; private focusing = false;

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.cup); this.el.classList.add('hall'); const { text } = shell, { meet } = front, button = (parent: Element, key: string, label: Localized, act: () => void, look = ''): HTMLButtonElement => { const b = h('button', look, text(label), parent); b.dataset.key = key; b.onclick = act; return b; };
    this.tree = new Tree(this.el, shell, () => shell.ctx.audio.play('ui_collect'));
    const column = this.column = h('div', 'column lobby', '', this.el); this.over = this.write(h('p', 'over', '', column), 0.03); const head = this.write(h('div', 'row head', '', column), 0.05); this.code = h('h1', 'display chalky letters', '', head); this.copy = button(head, 'copy', WORDS.copy, () => this.send());
    this.rules = this.write(h('p', 'sum', '', column), 0.1); this.seats = h('div', 'chairs', '', column); this.ready = this.write(button(column, 'ready', WORDS.ready, () => { const { cup } = meet.salon.view; if (cup) meet.salon.ready(!cup.players[cup.you]!.ready); }, 'display large'), 0.2);
    this.note = this.write(h('p', 'note', '', column), 0.24); this.note.setAttribute('role', 'status'); this.write(button(column, 'quit', WORDS.leave, () => meet.quitCup()), 0.28);

    this.head = h('div', 'head-line', '', this.el); this.title = this.write(h('h1', 'display chalky', '', this.head), 0.03); this.line = this.write(h('p', 'say', '', this.head), 0.1); this.line.setAttribute('role', 'status');
    this.foot = h('div', 'row foot-line', '', this.el); this.shows = Array.from({ length: MOST_SHOWS }, (_, i) => button(this.foot, `watch-${i}`, SALON.joining, () => { const game = meet.tour.shows[i]; if (game) meet.tour.watch(game.id); }, 'display large')); this.ranks = button(this.foot, 'ranks', SALON.seeRanks, () => { this.looking = false; }, 'display large'); this.stay = button(this.foot, 'stay', SALON.stay, () => this.ask(false), 'display large'); this.leave = button(this.foot, 'quit-cup', SALON.quitCup, () => { if (this.sure || meet.salon.view.cup?.phase === 'done') meet.quitCup(); else this.ask(true); });

    const end = this.end = h('div', 'column end', '', this.el); this.write(h('p', 'over', text(SALON.champion), end), 0.1); this.first = this.write(h('h1', 'display chalky', '', end), 0.2); this.mine = this.write(h('p', 'say', '', end), 0.4); this.mine.setAttribute('role', 'status');
    const list = this.list = h('ol', 'ranks', '', end); SALON.place.forEach((place, i) => { const el = this.write(h('li', '', '', list), 0.7 + i * (i < 4 ? 0.16 : 0.08)), sheet = new Sheet(el, ''), name = h('span', 'display', '', el); sheet.fit(SEAL, SEAL); h('span', 'place', text(place), el); this.rows.push({ el, sheet, name }); });
    const menu = h('nav', 'menu', '', end); this.fresh = this.write(button(menu, 'new', SALON.newCup, () => meet.quitCup(), 'display large'), 1.4); this.write(button(menu, 'tree', SALON.seeTree, () => { this.looking = true; }), 1.48); this.write(button(menu, 'out', WORDS.leave, () => { meet.quitCup(); meet.back(); }), 1.56);
  }
  protected compose(): void { this.stamp = this.painted = ''; }
  protected override opened(): void { this.stamp = ''; this.face = null; this.looking = false; this.sure = false; this.copied = 0; this.tree.reset(); }

  protected override tick(dt: number, v: View): void {
    const { front: { meet }, shell: { text, model: { settings } }, tree } = this, { salon: { view }, tour } = meet, { cup } = view; if (!cup) return;
    const face: Face = cup.phase === 'lobby' ? 'lobby' : cup.phase === 'done' && !this.looking ? 'done' : 'tree', { duty, drawing } = tour, me = cup.players[cup.you]!, shows = face === 'tree' && drawing >= DRAW_OVER && !tour.watching ? tour.shows : [], on = shows.map((g) => `${g.id}${g.seats}`).join(), was = this.copied; this.copied = Math.max(0, this.copied - dt);
    if (face !== this.face) { this.face = face; this.stamp = this.painted = ''; this.column.hidden = face !== 'lobby'; this.head.hidden = this.foot.hidden = face !== 'tree'; this.end.hidden = face !== 'done'; tree.sheet.el.hidden = face === 'done'; if (face === 'done') this.shell.ctx.audio.play('ui_done'); this.focusing = true; this.front.sky(face === 'tree'); }
    // Yeni düğme ağacın yerini daraltır; izlenecek maç belirince sıra ona geçer.
    if (on !== this.offer) { if (!this.offer && on) this.focusing = true; this.offer = on; this.painted = this.stamp = ''; }
    const stamp = `${face}${cup.code}${cup.players.map((p) => `${p.name}${p.ready}${p.here}`).join()}${cup.ranking}${view.status}${was > 0 !== this.copied > 0}${this.sure}${face === 'tree' ? this.news(cup, duty, drawing).tr : ''}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp;
      if (face === 'lobby') {
        this.over.textContent = `${text(SALON.cup)} · ${text(SALON.access[cup.access])}`; this.code.textContent = cup.code; this.copy.textContent = text(this.copied ? WORDS.copied : WORDS.copy); this.rules.textContent = text(sumOf(cup.terms));
        this.ready.textContent = text(me.ready ? WORDS.unready : WORDS.ready); this.note.textContent = text(view.status !== 'on' ? SALON.offHall : cup.players.length < LEAST_PLAYERS ? SALON.gather : me.ready ? SALON.iAmReady : SALON.allReady); this.note.classList.toggle('warn', view.status !== 'on'); this.front.clear(edgeOf(this.column, v) / v.w); this.seatUp(v, cup);
      } else if (face === 'tree') {
        this.title.textContent = text(this.heading(cup, duty, drawing)); const done = cup.phase === 'done', sure = this.sure && !done; this.line.textContent = text(sure ? SALON.quitLead : this.news(cup, duty, drawing)); this.line.classList.toggle('warn', sure || view.status !== 'on'); this.ranks.hidden = !done; this.shows.forEach((b, i) => { const g = shows[i]; b.hidden = !g || sure; if (g) b.textContent = text(watchOf(cup.players[g.seats[0]]!.name, cup.players[g.seats[1]]!.name)); }); this.stay.hidden = !sure; this.leave.textContent = text(done ? WORDS.leave : sure ? SALON.quitSure : SALON.quitCup); this.front.clear(0);
      } else this.finish(cup, v);
    }
    if (this.focusing) this.focus(face, cup.phase === 'done');
    this.paint(face, v); if (face !== 'done') tree.update(dt, cup, view.scores, drawing, settings.reducedMotion);
  }
  private ask(on: boolean): void { this.sure = on; this.stamp = ''; this.focusing = true; }
  /** Yüz değişince sıra ilk işe geçer; henüz yazılmamış düğme odak almaz, belirene dek denenir. */
  private focus(face: Face, over: boolean): void { const to = face === 'lobby' ? this.ready : face === 'done' ? this.fresh : over ? this.ranks : this.sure ? this.stay : this.shows[0]!.hidden ? this.leave : this.shows[0]!; to.focus({ preventScroll: true }); if (document.activeElement === to) this.focusing = false; }
  private paint(face: Face, v: View): void {
    if (this.painted === face) return; this.painted = face; this.back.fit(v.w, v.h); const { tree } = this;
    if (face === 'tree') wash(this.back.clear(), v.w, v.h, 23, () => COVER); else sideWash(this.back, v, WASH);
    if (face !== 'done') tree.fit(v.w, v.h, v.narrow, v.k, this.shell.model.settings.textSize === 'large' ? 1.12 : 1, this.head.offsetTop + this.head.offsetHeight || v.h * 0.22, v.h - (this.foot.offsetTop || v.h * 0.9));
    if (face === 'lobby') this.seatUp(v, this.front.meet.salon.view.cup!);
  }
  /** Koltuklar, sütundaki yerlerine. */
  private seatUp(v: View, cup: CupView): void {
    const { tree, seats, column } = this, many = chairsOf(cup), across = v.narrow && many < 5 ? 1 : v.h < LOW && many > 4 ? 4 : 2, rows = many / across > 2.5 ? Math.ceil(many / across) : 2, tall = v.h < LOW ? 50 : v.narrow ? (many > 4 ? 47 : 54) : SEAT_H * Math.max(0.8, v.k) * (rows > 2 ? 0.86 : 1), wide = v.narrow ? (v.w - 60) / across : SEAT_W * v.k * (across > 2 ? 0.7 : 1); seats.style.width = `${wide * across}px`; seats.style.height = `${tall * Math.ceil(many / across)}px`; tree.chairs = wide;
    const left = column.offsetLeft + seats.offsetLeft + tree.radius, top = column.offsetTop + seats.offsetTop - column.offsetHeight / 2; for (let i = 0; i < many; i++) tree.place(i, left + (i % across) * wide, top + (Math.floor(i / across) + 0.5) * tall);
  }

  // --- sözler ---

  private heading(cup: CupView, duty: Duty | null, drawing: number): Localized {
    if (drawing < DRAW_OVER) return SALON.drawing; if (cup.phase === 'done') return SALON.cup;
    if (duty && duty.state !== 'told') return SALON.game[duty.match.game];
    const at = (['q', 's'] as const).find((round) => cup.games.some((g) => g.id[0] === round && g.winner === null)); return SALON.game[at ? `${at}0` as const : 'f'];
  }
  /** Ağacın üstündeki tek cümle: şimdi ne oluyor ve az önce neden öyle bitti. */
  private news(cup: CupView, duty: Duty | null, drawing: number): Localized {
    const { salon: { view: { status } }, tour } = this.front.meet, { stage } = this.front.session, { you, games } = cup;
    if (drawing < DRAW_OVER) return SALON.drawingLead; if (cup.phase === 'done') return myPlace(cup.ranking!.indexOf(you)); if (status !== 'on') return SALON.offHall; if (tour.watching) return SALON.joining; if (!duty) return tour.missed ? SALON.noWatch : this.idle(cup);
    if (duty.state === 'soon' && duty.at > 0 && tour.left > 0) { const next = nextIn(duty.match.foe, Math.ceil(tour.left)); return duty.match.try ? join(why(duty) ?? SALON.onceMore, next) : next; }
    if (duty.state === 'soon' || (duty.state === 'going' && stage !== 'hat-kuruluyor')) return SALON.ownerShort; if (duty.state !== 'told') return SALON.linking;
    const game = games.find((g) => g.id === duty.match.game)!; if (game.winner === null) return why(duty) ?? SALON.verdict;
    const next = this.idle(cup); return duty.ending === 'walk' && game.winner === you ? join(SALON.walked, next) : duty.ending === 'ruled' ? join(game.winner === you ? SALON.ruledFor : SALON.ruledAgainst, next) : duty.ending === 'left' ? join(SALON.gaveUp, next) : next;
  }
  /** Oynayacak maçım yokken: turnuvadaki yerim. */
  private idle({ games, you }: CupView): Localized {
    const mine: CupGame | undefined = games.find((g) => g.winner === null && g.seats.includes(you)); if (mine && !mine.seats.includes(-1)) return SALON.linking;
    return !mine ? SALON.outMe : mine.id === 'f' ? SALON.finalMe : mine.id === 't' ? SALON.thirdMe : SALON.semiMe;
  }
  private finish(cup: CupView, v: View): void {
    const ranking = cup.ranking!, { text } = this.shell, best = ranking[0]!; this.first.textContent = cup.players[best]!.name; this.mine.textContent = text(best === cup.you ? SALON.champ : myPlace(ranking.indexOf(cup.you)));
    this.list.classList.toggle('many', ranking.length > 4); this.rows.forEach(({ el, sheet, name }, i) => { const p = ranking[i]; el.hidden = p === undefined; if (p === undefined) return; name.textContent = cup.players[p]!.name; el.classList.toggle('me', p === cup.you); seal(sheet.clear(), p, SEAL / 2, SEAL / 2, SEAL * 0.4); }); this.front.clear(edgeOf(this.end, v) / v.w);
  }
  private send(): void { const { cup } = this.front.meet.salon.view; if (cup) void navigator.clipboard?.writeText(this.front.cupLink(cup.code)).then(() => { this.copied = COPIED; this.stamp = ''; }, () => undefined); }
}

const join = (a: Localized, b: Localized): Localized => ({ tr: `${a.tr} ${b.tr}`, en: `${a.en} ${b.en}` });
/** Maçın neden yeniden oynandığı. */
export const why = (duty: Duty): Localized | null => (duty.ending === 'draw' ? SALON.draw : duty.ending === 'line' ? SALON.line : duty.ending === 'room' ? SALON.roomGone : null);
