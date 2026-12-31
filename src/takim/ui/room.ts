/** Hazırlık: kod, iki takım, oyun, donanım ve hazırım. Kahramanlar sağda iki sıra durur. */
import type { PerspectiveCamera } from 'three';
import type { Weapon } from '../../contracts';
import { ARENA_SAID, RULES, WORDS as COMMON, swift } from '../../duel/ui/text';
import { DUEL, edgeOf, picks } from '../../duel/ui/front';
import { Tag } from '../../duel/ui/room';
import { ARENAS as ALL_ARENAS } from '../../duel/terms';
import type { GearTier } from '../../story/rewards';
import type { Shell, View } from '../../ui';
import { ARMS, HABIT, SHELVES, drawingOf, wordsOf } from '../../ui/gear';
import { SPELLS } from '../../ui/glyphs';
import { ELEMENTS, Sheet, h } from '../../ui/ink';
import { ELEMENT_NAMES } from '../../ui/metin';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { FALLS, SEAL } from '../balance';
import { KINDS, MOST, PEOPLE, type Gear, type Plan } from '../protocol';
import { sideOf, type Side } from '../rules';
import { ARENAS } from '../spots';
import { TEAM, TEAM_COLOR, nameOf, type Front } from './front';
import { KIND_SAID, PEOPLE_SAID, SIDES, WORDS, ruleOf } from './text';

const WASH = 0.4, OUTFITS = ['cirak', 'gokcizer'] as const, COPIED_SECONDS = 2.4;
/** Etiketin yerden yüksekliği, m; iki etiketin arası, px. */
const OVER = 1.95, GAP = 10;
type Row = ReturnType<typeof picks>;
interface Camp { el: HTMLElement; seats: { el: HTMLElement; name: HTMLElement; state: HTMLElement }[]; join: HTMLButtonElement }

export class RoomScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly column: HTMLElement; private readonly title: HTMLElement; private readonly code: HTMLElement; private readonly copy: HTMLButtonElement; private readonly line: HTMLElement; private readonly note: HTMLElement; private readonly ready: HTMLButtonElement;
  /** Düzen ve donanım aynı yeri paylaşır. */ private readonly kit: HTMLElement; private readonly rules: HTMLElement; private readonly sum: HTMLElement; private readonly fold: HTMLButtonElement; private readonly rule: HTMLElement; private readonly host: HTMLElement; private readonly elements: HTMLElement;
  private readonly camps: readonly [Camp, Camp]; private readonly tags: readonly Tag[]; private readonly rows: Row[]; private readonly terms: Row[]; private signs!: Row;
  private open = false; private right = 0; private measured = false; private copied = 0; private stamp = ''; private crew: unknown = null;

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, TEAM.room); this.el.classList.add(DUEL.room, 'duel-form'); const { text } = shell, column = this.column = h('div', 'column', '', this.el), { profile, session } = front;
    this.tags = Array.from({ length: MOST }, () => new Tag(this.el));
    this.title = this.write(h('p', 'over', '', column), 0.03); const head = this.write(h('div', 'row head', '', column), 0.05); this.code = h('h1', 'display chalky', '', head); this.copy = h('button', 'copy', '', head); this.copy.dataset.key = 'copy'; this.copy.onclick = () => this.send();
    const field = this.write(h('div', 'camps', '', column), 0.09); this.camps = [this.camp(field, 0), this.camp(field, 1)];
    const summary = this.write(h('div', 'row rules', '', column), 0.13); h('span', 'label', text(WORDS.kind), summary); this.sum = h('span', 'sum', '', summary); this.fold = h('button', '', '', summary); this.fold.dataset.key = 'rules'; this.fold.onclick = () => this.turn(!this.open);
    this.rules = h('div', 'pane', '', column); this.kit = h('div', 'pane', '', column); const plan = (): Plan => (session.client.inRoom ? session.client.plan : profile.plan), free = (): boolean => session.client.owner, put = (change: Partial<Plan>): void => front.arrange({ ...plan(), ...change });
    this.terms = [
      picks(this.rules, 'people', text(WORDS.people), PEOPLE.map((n) => ({ id: String(n), name: text(PEOPLE_SAID[n]) })), () => String(plan().people), (id) => put({ people: PEOPLE.find((n) => String(n) === id)! }), free),
      picks(this.rules, 'kind', text(WORDS.kind), KINDS.map((id) => ({ id, name: text(KIND_SAID[id]) })), () => plan().kind, (kind) => put({ kind }), free),
      picks(this.rules, 'arena', text(RULES.arena.label), ARENAS.map((id) => ({ id, name: text(RULES.arena.said[ALL_ARENAS.indexOf(id)]![0]) })), () => plan().arena, (arena) => put({ arena }), free),
      picks(this.rules, 'robots', text(WORDS.robots), [{ id: 'on', name: text(WORDS.filled) }, { id: 'off', name: text(WORDS.waited) }], () => (plan().robots ? 'on' : 'off'), (id) => put({ robots: id === 'on' }), () => free() && !session.practice),
    ];
    this.rule = h('p', 'line', '', this.rules); this.host = h('p', 'line', text(WORDS.hostPicks), this.rules);
    const name = (id: Weapon): string => text(SHELVES.find((s) => s.id === id)!.name);
    const weapons = picks<Weapon>(this.kit, 'weapon', text(COMMON.weapon), ARMS.map((id) => ({ id, name: name(id), sign: drawingOf(id, 1) })), () => profile.gear.weapon, (id) => { this.wear({ weapon: id }, text(HABIT[id])); this.sign(); }); this.write(weapons.el, 0.17);
    this.elements = this.write(h('div', '', '', this.kit), 0.2);
    const outfits = picks(this.kit, 'outfit', text(COMMON.outfit), OUTFITS.map((id, i) => ({ id, name: text(wordsOf('cape', (i + 1) as GearTier).name), sign: drawingOf('cape', i + 1) })), () => profile.gear.outfit, (id) => this.wear({ outfit: id }, text(COMMON.equal))); this.write(outfits.el, 0.23);
    this.rows = [weapons, outfits]; this.line = this.write(h('p', 'line', text(COMMON.equal), this.kit), 0.27);
    this.ready = this.write(h('button', 'display large go', '', column), 0.32); this.ready.dataset.key = 'ready'; this.ready.onclick = () => { const { client } = session; client.wear(profile.gear, !client.ready); };
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status'); const leave = this.write(h('button', '', text(COMMON.leave), column), 0.38); leave.dataset.key = 'leave'; leave.onclick = () => session.leave(); this.sign();
  }
  private camp(parent: Element, side: Side): Camp {
    const { text } = this.shell, el = h('div', 'camp', '', parent), title = h('h2', 'display', text(SIDES[side]), el); title.style.color = TEAM_COLOR[side];
    const seats = Array.from({ length: MOST / 2 }, () => { const line = h('p', '', '', el); return { el: line, name: h('b', '', '', line), state: h('span', '', '', line) }; }), join = h('button', '', text(WORDS.cross), el);
    join.dataset.key = `side-${side}`; join.onclick = () => this.front.session.client.cross(side); return { el, seats, join };
  }

  protected compose(v: View): void { this.measured = false; for (const t of this.tags) t.wide = 0; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.copied = 0; this.stamp = ''; this.crew = null; for (const r of this.rows) r.show(); this.turn(false); }
  protected override tick(dt: number, v: View): void {
    const { front: { session, bout, moving }, shell: { text } } = this, { client } = session; if (!bout?.meeting || !client.inRoom && !session.broken) return; // Sayfa silinirken sözleri değişmez.
    const { ready, plan } = client; this.copied = Math.max(0, this.copied - dt); if (this.crew !== client.crew) { this.crew = client.crew; this.fill(); }
    const lacking = !plan.robots && client.crew.some((m) => !m), stamp = `${client.code}${ready}${moving}${session.practice}${this.copied > 0}${session.broken}${session.restored}${lacking}${client.owner}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp; this.measured = false; this.title.textContent = text(session.practice ? COMMON.practice : COMMON.room); this.code.textContent = session.practice ? text(WORDS.team) : client.code; this.code.classList.toggle('letters', !session.practice);
      this.copy.hidden = session.practice; this.copy.textContent = text(this.copied > 0 ? COMMON.copied : COMMON.copy); this.ready.textContent = text(ready ? COMMON.unready : COMMON.ready);
      this.note.classList.toggle('warn', session.broken); this.note.textContent = text(session.broken ? COMMON.broken : moving ? WORDS.raising : session.restored ? COMMON.restored : ready ? (lacking ? WORDS.lacking : WORDS.starting) : session.practice ? WORDS.toss : client.owner && client.crew.filter(Boolean).length < 2 ? WORDS.share : WORDS.toss);
    }
    if (!this.measured) { this.measured = true; this.right = edgeOf(this.column, v); this.front.clear(this.right / v.w); }
    this.label(v);
  }
  /** Oda değişti: iki takımın koltukları ve düzenin özeti. */
  private fill(): void {
    const { front: { session: { client } }, shell: { text }, camps } = this, { plan, crew, seat } = client; this.measured = false; for (const r of this.terms) r.show(); this.host.hidden = client.owner;
    this.sum.textContent = `${text(KIND_SAID[plan.kind])} · ${text(PEOPLE_SAID[plan.people])} · ${text(RULES.arena.said[ALL_ARENAS.indexOf(plan.arena)]![0])}`; this.rule.textContent = `${text(ruleOf(plan.kind, plan.kind === 'muhur' ? SEAL.points : FALLS[plan.people]))} ${text(ARENA_SAID[plan.arena])}`; this.turn(this.open);
    camps.forEach((camp, side) => {
      let room = false; camp.seats.forEach((line, row) => {
        const at = row * 2 + side, m = crew[at]; line.el.hidden = at >= plan.people; if (line.el.hidden) return; room ||= !m; line.el.classList.toggle('me', at === seat); line.el.classList.toggle('faint', !m);
        line.name.textContent = m ? nameOf(m.name, at, text) : ''; line.state.textContent = text(m ? (m.ready ? COMMON.isReady : COMMON.choosing) : plan.robots ? WORDS.robotSeat : WORDS.empty);
      });
      camp.join.hidden = sideOf(seat) === side; camp.join.disabled = !room;
    });
  }
  /** Adlar başların üstünde; üst üste gelenler basamak basamak yükselir. */
  private label(v: View): void {
    const { front: { session: { client }, bout, moving }, tags, shell: { ctx, text } } = this, camera = ctx.camera as PerspectiveCamera;
    for (let s = 0; s < tags.length; s++) {
      const tag = tags[s]!, m = client.crew[s], who = m && bout!.whom(s); tag.shown = false; if (!m || !who || v.narrow || moving) continue; const { x, y, z } = who.position; tag.show(nameOf(m.name, s, text), text(m.ready ? COMMON.isReady : COMMON.choosing), m.ready); tag.find(camera, v, this.right, x, y + OVER, z);
      for (let o = 0; o < s; o++) { const b = tags[o]!; if (client.crew[o] && Math.abs(tag.x - b.x) < (tag.wide + b.wide) / 2 + GAP && Math.abs(tag.y - b.y) < tag.tall) tag.y = b.y - tag.tall; } tag.move();
    }
  }
  private turn(open: boolean): void { const { shell: { text }, front } = this; this.open = open; this.measured = false; this.rules.hidden = !open; this.kit.hidden = open; this.fold.textContent = text(open ? COMMON.agreed : front.session.client.owner ? COMMON.amend : COMMON.look); this.fold.setAttribute('aria-expanded', String(open)); }
  /** Element işaretleri silaha göre değişir. */
  private sign(): void { const { shell: { text }, front: { profile }, elements } = this; elements.replaceChildren(); this.signs = picks(elements, 'element', text(COMMON.element), ELEMENTS.map((id) => ({ id, name: text(ELEMENT_NAMES[id]), sign: SPELLS[profile.gear.weapon][id] })), () => profile.gear.element, (id) => this.wear({ element: id }, text(swift(ELEMENT_NAMES[id])))); this.signs.show(); }
  private wear(change: Partial<Gear>, line: string): void { const { front } = this, { profile } = front; profile.gear = { ...profile.gear, ...change }; this.line.textContent = line; this.measured = false; front.keep(); }
  private send(): void { void navigator.clipboard?.writeText(this.front.link(this.front.session.client.code)).then(() => { this.copied = COPIED_SECONDS; }, (e: unknown) => console.warn('bağlantı kopyalanamadı', e)); }
}
