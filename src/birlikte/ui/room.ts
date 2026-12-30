/** Hazırlık: kod, koruyucu, donanım ve hazırım. Kahramanlar sağda yan yana durur, arkalarında koruyucu uyur. */
import type { PerspectiveCamera } from 'three';
import type { Weapon } from '../../contracts';
import { DUEL, edgeOf, picks } from '../../duel/ui/front';
import { Tag } from '../../duel/ui/room';
import { WORDS as COMMON } from '../../duel/ui/text';
import { guardianName } from '../../game/foe';
import type { GearTier } from '../../story/rewards';
import type { Shell, View } from '../../ui';
import { ARMS, HABIT, SHELVES, drawingOf, wordsOf } from '../../ui/gear';
import { LANDMARKS } from '../../ui/glyphs';
import { Sheet, h, pen } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { REGION } from '../lair';
import { KINDS, SEATS, type Gear, type Kind } from '../protocol';
import { COOP, CREW, type Front } from './front';
import { WORDS } from './text';

const WASH = 0.32, OUTFITS = ['cirak', 'gokcizer'] as const, COPIED_SECONDS = 2.4;
/** Etiketin yerden yüksekliği, m; dar ekrandaki renk çizgisinin eni, px. */
const OVER = 1.88, DASH_W = 26, DASH_H = 10, GAP = 14;

interface Line { el: HTMLElement; name: HTMLElement; state: HTMLElement }

export class RoomScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly column: HTMLElement; private readonly title: HTMLElement; private readonly code: HTMLElement; private readonly copy: HTMLButtonElement; private readonly line: HTMLElement; private readonly note: HTMLElement; private readonly ready: HTMLButtonElement;
  private readonly tags: Tag[]; /** Dar ekranda kahramanlar satır satır yazılır. */ private readonly list: Line[];
  private readonly rows: ReturnType<typeof picks>[];
  private right = 0; private measured = false; private copied = 0; private stamp = ''; private offered = false;

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, COOP.room); this.el.classList.add(DUEL.room); const { text } = shell, column = this.column = h('div', 'column', '', this.el), { profile } = front;
    this.tags = SEATS.map(() => new Tag(this.el));
    this.title = this.write(h('p', 'over', '', column), 0.03); const head = this.write(h('div', 'row head', '', column), 0.05); this.code = h('h1', 'display chalky', '', head);
    this.copy = h('button', 'copy', '', head); this.copy.dataset.key = 'copy'; this.copy.onclick = () => this.send();
    const crew = h('div', 'crew', '', column); this.list = SEATS.map((s) => {
      const el = h('p', '', '', crew), dash = new Sheet(el, ''); dash.fit(DASH_W, DASH_H); pen.line(2, DASH_H / 2, DASH_W - 2, DASH_H / 2, 4, s, 0.8); pen.ink(dash.clear(), CREW[s]); return { el, name: h('b', '', '', el), state: h('span', '', '', el) };
    });
    const guardians = picks<Kind>(column, 'guardian', text(WORDS.guardian), KINDS.map((id) => ({ id, name: text(guardianName(id)!), sign: LANDMARKS[REGION[id]] })), () => (front.session.client.inRoom ? front.session.client.kind : profile.kind), (id) => front.choose(id), () => front.session.client.owner);
    guardians.el.classList.add('guardians'); this.write(guardians.el, 0.1); this.write(h('p', 'spoiler', text(WORDS.spoiler), column), 0.13);
    const name = (id: Weapon): string => text(SHELVES.find((s) => s.id === id)!.name);
    const weapons = picks<Weapon>(column, 'weapon', text(COMMON.weapon), ARMS.map((id) => ({ id, name: name(id), sign: drawingOf(id, 1) })), () => profile.gear.weapon, (id) => this.put({ weapon: id }, text(HABIT[id]))); this.write(weapons.el, 0.17);
    const outfits = picks(column, 'outfit', text(COMMON.outfit), OUTFITS.map((id, i) => ({ id, name: text(wordsOf('cape', (i + 1) as GearTier).name), sign: drawingOf('cape', i + 1) })), () => profile.gear.outfit, (id) => this.put({ outfit: id }, text(wordsOf('cape', (OUTFITS.indexOf(id) + 1) as GearTier).line))); this.write(outfits.el, 0.21);
    this.rows = [guardians, weapons, outfits]; this.line = this.write(h('p', 'line', text(COMMON.equal), column), 0.26);
    this.ready = this.write(h('button', 'display large go', '', column), 0.32); this.ready.dataset.key = 'ready'; this.ready.onclick = () => { const { client } = front.session; if (client.company > 0) client.wear(profile.gear, !client.ready); };
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
    const leave = this.write(h('button', '', text(COMMON.leave), column), 0.38); leave.dataset.key = 'leave'; leave.onclick = () => front.session.leave();
  }

  protected compose(v: View): void { this.measured = false; for (const t of this.tags) t.wide = 0; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.copied = 0; this.stamp = ''; for (const r of this.rows) r.show(); }
  protected override tick(dt: number, v: View): void {
    const { front: { session, bout }, shell: { text } } = this, { client } = session; if (!bout?.meeting) return; // Sayfa silinirken sözleri değişmez.
    const { ready, crew } = client, here = client.company > 0; this.copied = Math.max(0, this.copied - dt);
    const stamp = `${client.code}${client.kind}${client.owner}${here}${ready}${bout.loading}${session.practice}${this.copied > 0}${session.broken}${session.restored}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp; this.measured = false; for (const r of this.rows) r.show();
      this.title.textContent = text(session.practice ? COMMON.practice : COMMON.room); this.code.textContent = session.practice ? text(WORDS.coop) : client.code; this.code.classList.toggle('letters', !session.practice);
      this.copy.hidden = session.practice; this.copy.textContent = text(this.copied > 0 ? COMMON.copied : COMMON.copy);
      this.ready.textContent = text(ready ? COMMON.unready : COMMON.ready); this.ready.disabled = !here;
      this.note.classList.toggle('warn', session.broken); this.note.textContent = text(session.broken ? COMMON.broken : session.restored ? COMMON.restored : bout.loading ? WORDS.coming : !here ? (session.practice ? WORDS.sparring : WORDS.share) : ready ? WORDS.starting : client.owner ? WORDS.toss : WORDS.hostPicks);
    }
    // İlk arkadaş gelince sıra bir kez "Hazırım"a geçer; seçim yapanın imleci yerinden oynamaz.
    if (!here) this.offered = false; else if (!this.offered && this.el.contains(document.activeElement)) { if (document.activeElement === this.copy) this.ready.focus({ preventScroll: true }); this.offered = true; }
    if (!this.measured) { this.measured = true; this.right = edgeOf(this.column, v); this.front.clear(this.right / v.w); }
    for (const s of SEATS) {
      const m = crew[s], line = this.list[s]!, tag = this.tags[s]!, state = m ? text(!m.here ? WORDS.away : !m.set ? WORDS.settling : m.ready ? COMMON.isReady : COMMON.choosing) : '';
      line.el.hidden = !v.narrow || !m; tag.shown = false; if (!m) continue;
      if (v.narrow) { if (line.name.textContent !== m.name) line.name.textContent = m.name; if (line.state.textContent !== state) line.state.textContent = state; continue; }
      const { position: p } = s === client.seat ? bout.player : bout.mates.at(s).puppet; tag.show(m.name, state, m.ready); tag.find(this.shell.ctx.camera as PerspectiveCamera, v, this.right, p.x, p.y + OVER, p.z);
    }
    if (!v.narrow) this.part();
  }
  /** Yan yana gelen uzun adlar basamak basamak yükselir. */
  private part(): void {
    const { front: { session: { client } }, tags } = this;
    for (const s of SEATS) { if (!client.crew[s]) continue; const a = tags[s]!; for (const o of SEATS) { const b = tags[o]!; if (o < s && client.crew[o] && Math.abs(a.x - b.x) < (a.wide + b.wide) / 2 + GAP && Math.abs(a.y - b.y) < a.tall) a.y = b.y - a.tall; } a.move(); }
  }
  private put(change: Partial<Gear>, line: string): void { const { front } = this, { profile } = front; profile.gear = { ...profile.gear, ...change }; this.line.textContent = line; this.measured = false; front.keep(); }
  private send(): void { void navigator.clipboard?.writeText(this.front.link(this.front.session.client.code)).then(() => { this.copied = COPIED_SECONDS; }, () => undefined); }
}
