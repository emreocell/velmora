/** Hazırlık: kod, donanım ve hazırım. İki kahraman sağda yan yana durur, adları başlarının üstündedir. */
import type { GearTier } from '../../story/rewards';
import type { PerspectiveCamera } from 'three';
import type { Shell, View } from '../../ui';
import { ARMS, HABIT, SHELVES, drawingOf, wordsOf } from '../../ui/gear';
import { SIGNS, SPELLS, glyph } from '../../ui/glyphs';
import { ELEMENTS, Sheet, h, pen } from '../../ui/ink';
import { ELEMENT_NAMES } from '../../ui/metin';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { project } from '../../ui/project';
import type { Weapon } from '../../contracts';
import { keyName, keysVersion } from '../../core/keyNames';
import type { Bout } from '../bout';
import type { Gear } from '../protocol';
import { rivalSpot } from '../showcase';
import { PASSWORD_LENGTH } from '../../salon/protocol';
import { CHOICES, type Terms } from '../terms';
import { ArenaPicker, settles } from './arenas';
import { DUEL, GOLD, edgeOf, field, picks, type Front } from './front';
import { SALON, readyIn } from './salonText';
import { RULES, WORDS, opening, sumOf, swift } from './text';

const WASH = 0.37, OUTFITS = ['cirak', 'gokcizer'] as const, COPIED_SECONDS = 2.4;
/** Şifre alanının eni, px; yazarken her harf listeye gitmesin diye beklenen, sn. */
const PASS_W = 190, SETTLE = 0.7;
/** Ad etiketinin yerden yüksekliği, m; başın hemen üstü. */
const OVER = 2.02, STAR = 22, /** Etiketin yazıdan, kenardan ve öteki etiketten uzaklığı, px. */ GAP = 14;

/** Ad ve hazır yıldızı: başın üstünde, dar ekranda yazının içinde. */
export class Tag {
  x = 0; y = 0; wide = 0; tall = 0;
  private readonly el: HTMLElement; private readonly name: HTMLElement; private readonly state: HTMLElement; private readonly star: Sheet; private stamp = '';
  constructor(parent: Element, className = 'tag') { this.el = h('div', className, '', parent); this.name = h('h2', 'display', '', this.el); const line = h('p', '', '', this.el); this.star = new Sheet(line, ''); this.state = h('span', '', '', line); this.star.fit(STAR, STAR); pen.glyph(glyph(SIGNS.star), STAR / 2, STAR / 2, STAR * 0.8, 2.2); pen.ink(this.star.clear(), GOLD); }
  show(name: string, state: string, ready: boolean): void {
    const stamp = `${name}|${state}`; if (stamp === this.stamp) return; this.stamp = stamp; this.wide = 0; this.name.textContent = name; this.name.hidden = !name; this.state.textContent = state; this.star.el.hidden = !ready;
  }
  set shown(on: boolean) { this.el.hidden = !on; }
  /** Başın üstünü bulur; uzun ad `left` ile sağ kenarın arasında kalır. */
  find(camera: PerspectiveCamera, v: View, left: number, x: number, y: number, z: number): void {
    const p = project(camera, v, x, y, z); this.shown = p.far > 0; if (!this.wide) { this.wide = this.el.offsetWidth; this.tall = this.el.offsetHeight; }
    const half = this.wide / 2 + GAP; this.x = Math.max(left + half, Math.min(v.w - half, p.x)); this.y = p.y;
  }
  move(): void { this.el.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) translate(-50%, -100%)`; }
}

type Row = ReturnType<typeof picks>;

export class RoomScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly column: HTMLElement; private readonly mine: Tag; private readonly his: Tag; /** Dar ekranda rakip. */ private readonly across: Tag; private readonly title: HTMLElement; private readonly code: HTMLElement; private readonly copy: HTMLButtonElement; private readonly line: HTMLElement; private readonly note: HTMLElement; private readonly ready: HTMLButtonElement;
  /** Donanım ve kurallar aynı yeri paylaşır. */ private readonly kit: HTMLElement; private readonly rules: HTMLElement; private readonly sum: HTMLElement; private readonly fold: HTMLButtonElement; private readonly weapons: HTMLElement; private readonly elements: HTMLElement;
  /** Listede göster; yalnız arkadaş odasını açanda. */ private readonly share: Row; private readonly secret: HTMLInputElement; private typed = 0;
  private readonly rows: Partial<Record<'weapon' | 'element' | 'outfit', Row>> = {}; private readonly terms: Row[] = []; private readonly arenas: ArenaPicker;
  private open = false; private settled = '';
  /** Yazının sağ kenarı, px; içeriği ya da ekran değişince yeniden ölçülür. */ private right = 0; private measured = false;
  private copied = 0; private stamp = ''; private offered = false; private readonly another: HTMLButtonElement; private readonly leaving: HTMLButtonElement; /** Turnuva maçını bırakmak iki kez sorulur. */ private sure = false;

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.room); this.el.classList.add('duel-form'); const { text } = shell, column = this.column = h('div', 'column', '', this.el), { profile } = front;
    this.mine = new Tag(this.el); this.his = new Tag(this.el); this.across = new Tag(column, 'across');
    this.title = this.write(h('p', 'over', '', column), 0.03); const head = this.write(h('div', 'row head', '', column), 0.05); this.code = h('h1', 'display chalky', '', head);
    this.copy = h('button', 'copy', '', head); this.copy.dataset.key = 'copy'; this.copy.onclick = () => this.send();
    const summary = this.write(h('div', 'row rules', '', column), 0.1); h('span', 'label', text(WORDS.rules), summary); this.sum = h('span', 'sum', '', summary);
    this.fold = h('button', '', '', summary); this.fold.dataset.key = 'rules'; this.fold.onclick = () => this.turn(!this.open);
    const { meet } = front, { shelf } = meet; this.share = picks(column, 'share', text(SALON.share), [{ id: 'off', name: text(SALON.off) }, { id: 'on', name: text(SALON.on) }], () => (shelf.on ? 'on' : 'off'), (id) => { if (id === 'off') shelf.show(false); else if (!shelf.on) meet.sure(() => shelf.show(true, this.secret.value)); });
    this.share.el.classList.add('share'); this.secret = field(this.share.el, 'secret', text(SALON.password), text(SALON.passwordHint), PASS_W, 'secret'); this.secret.maxLength = PASSWORD_LENGTH; this.secret.oninput = () => { this.typed = SETTLE; }; this.secret.onchange = () => this.lock(); this.secret.onkeydown = (e) => { if (e.key === 'Enter') { this.lock(); this.ready.focus(); } }; this.write(this.share.el, 0.12);
    this.rules = h('div', 'pane', '', column); this.kit = h('div', 'pane', '', column);
    this.arenas = new ArenaPicker(this.rules, shell, 'rule-arena', (arena) => front.rule({ ...front.session.client.terms, arena }), summary);
    for (const key of Object.keys(CHOICES) as (keyof Terms)[]) if (key !== 'arena') this.terms.push(this.choice(key));
    h('p', 'line', text(WORDS.hostRules), this.rules);
    this.weapons = this.write(h('div', '', '', this.kit), 0.14); this.elements = this.write(h('div', '', '', this.kit), 0.18);
    this.rows.outfit = picks(this.kit, 'outfit', text(WORDS.outfit), OUTFITS.map((id, i) => ({ id, name: text(wordsOf('cape', (i + 1) as GearTier).name), sign: drawingOf('cape', i + 1) })), () => profile.gear.outfit, (id) => this.put({ outfit: id }, text(wordsOf('cape', (OUTFITS.indexOf(id) + 1) as GearTier).line))); this.write(this.rows.outfit.el, 0.24);
    this.line = this.write(h('p', 'line', text(WORDS.equal), this.kit), 0.3);
    this.ready = this.write(h('button', 'display large go', '', column), 0.36); this.ready.dataset.key = 'ready'; this.ready.onclick = () => { const { client } = front.session; if (this.full) front.session.wear(profile.gear, !client.ready); };
    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
    const leave = this.leaving = this.write(h('button', '', text(WORDS.leave), column), 0.42); leave.dataset.key = 'leave'; leave.onclick = () => { if (meet.kind !== 'cup' || this.sure) meet.leave(); else { this.sure = true; this.stamp = ''; } }; leave.onblur = () => { if (this.sure) { this.sure = false; this.stamp = ''; } };
    this.another = h('button', 'display large', text(SALON.another), column); this.another.dataset.key = 'another'; this.another.hidden = true; this.another.onclick = () => front.meet.find(); this.ready.after(this.another);
  }
  private lock(): void { const { shelf } = this.front.meet; this.typed = 0; if (shelf.on && shelf.password !== this.secret.value) shelf.show(true, this.secret.value); }
  private get full(): boolean { return this.front.session.client.rival?.present === true; }

  protected compose(v: View): void { this.measured = false; this.mine.wide = this.his.wide = 0; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override opened(): void { this.copied = 0; this.sure = false; this.secret.value = this.front.meet.shelf.password; this.stamp = this.settled = ''; this.arenas.load(); this.turn(false); }
  protected override tick(dt: number, v: View): void {
    if (!this.front.bout?.meeting) return; // Sayfa silinirken sözleri değişmez.
    const { front: { session, bout, meet }, shell: { text } } = this, { client } = session, { rival, ready } = client, here = this.full, cup = meet.kind === 'cup', found = meet.kind === 'found', { tour } = meet, soon = cup && !ready ? Math.ceil(tour.readyLeft) : 0; this.copied = Math.max(0, this.copied - dt);
    if (this.typed && (this.typed = Math.max(0, this.typed - dt)) === 0) this.lock();
    const { shelf, salon: { view: { listed, error } } } = meet, own = meet.kind === 'friend' && client.owner && !session.practice && !here && !meet.shut, crowded = !shelf.on && error?.why === 'busy';
    this.agree(); const stamp = `${soon}${own}${shelf.on}${shelf.password !== ''}${listed}${crowded}${meet.kind}${client.amended}${client.code}${session.practice}${here}${ready}${rival !== null}${this.copied > 0}${session.broken}${session.restored}${this.front.moving}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp; this.measured = false; const plain = session.practice || found || cup; this.leaving.textContent = text(cup ? (this.sure ? SALON.leaveSure : WORDS.giveUp) : WORDS.leave); this.title.textContent = text(session.practice ? WORDS.practice : cup ? SALON.game[tour.duty!.match.game] : found ? here ? SALON.foundOne : WORDS.rivalGone : WORDS.room); this.code.textContent = session.practice ? text(WORDS.duel) : cup ? tour.duty!.match.foe : found ? rival?.name || text(WORDS.someone) : client.code; this.code.classList.toggle('letters', !plain);
      this.copy.hidden = plain; const alone = found && !here; this.ready.hidden = alone; this.another.hidden = !alone; this.copy.textContent = text(this.copied > 0 ? WORDS.copied : WORDS.copy);
      this.ready.textContent = text(ready ? WORDS.unready : WORDS.ready); this.ready.disabled = !here;
      this.share.el.hidden = !own; this.share.show(); (this.secret.parentElement as HTMLElement).hidden = !shelf.on;
      this.note.classList.toggle('warn', client.amended || (own && crowded)); this.note.textContent = text(session.broken ? WORDS.broken : this.front.moving ? WORDS.raising : client.amended ? WORDS.amended : session.restored ? WORDS.restored : ready ? WORDS.starting : soon && here ? readyIn(soon) : here ? WORDS.toss : alone ? SALON.goneNext : rival ? WORDS.rivalGone : session.practice ? WORDS.sparring : cup ? SALON.ownerShort : own && crowded ? SALON.listFull : own && shelf.on ? !listed ? SALON.listing : shelf.password ? SALON.listedLocked : SALON.listed : WORDS.share);
    }
    // Arkadaş gelince sıra bir kez "Hazırım"a geçer; seçim yapanın imleci yerinden oynamaz.
    if (!here) this.offered = false; else if (!this.offered && this.el.contains(document.activeElement)) { const at = document.activeElement; if (at === this.copy || (at === this.fold && meet.kind !== 'friend')) this.ready.focus({ preventScroll: true }); this.offered = document.activeElement === this.ready || (at !== this.copy && at !== this.fold); }
    if (!this.measured) { this.measured = true; this.right = edgeOf(this.column, v); this.front.clear(this.right / v.w); }
    const his = text(!rival ? WORDS.waiting : !rival.present ? WORDS.rivalGone : rival.ready ? WORDS.isReady : WORDS.choosing), name = rival?.name ?? ''; this.across.shown = v.narrow; this.mine.shown = this.his.shown = !v.narrow;
    if (v.narrow) this.across.show(name, his, rival?.ready ?? false);
    else if (this.front.moving) this.mine.shown = this.his.shown = false;
    else this.label(v, bout, name, his);
  }
  /** Adlar iki başın üstünde; sığmazlarsa rakibinki bir sıra yukarı çıkar. */
  private label(v: View, bout: Bout, name: string, state: string): void {
    const { front: { session: { client }, profile }, shell: { ctx, text }, mine, his, right } = this, { rival, ready } = client;
    const camera = ctx.camera as PerspectiveCamera, { player, foe } = bout, spot = rival ? foe.position : rivalSpot(bout), floor = player.position.y;
    mine.show(client.name || profile.name, text(ready ? WORDS.isReady : WORDS.choosing), ready); mine.find(camera, v, right, player.position.x, floor + OVER, player.position.z);
    his.show(name, state, rival?.ready ?? false); his.find(camera, v, right, spot.x, floor + (rival ? OVER : OVER * 0.6), spot.z);
    if (Math.abs(mine.x - his.x) < (mine.wide + his.wide) / 2 + GAP && Math.abs(mine.y - his.y) < his.tall) his.y = mine.y - his.tall;
    mine.move(); his.move();
  }

  private put(change: Partial<Gear>, line: string): void { const { front } = this, { profile } = front; profile.gear = { ...profile.gear, ...change }; this.line.textContent = line; this.measured = false; front.session.client.ready = false; front.keep(); }
  private choice(key: keyof Terms): Row {
    const { shell: { text }, front } = this, { client } = front.session, { label, said } = RULES[key], values: readonly Terms[keyof Terms][] = CHOICES[key];
    return picks(this.rules, `rule-${key}`, text(label), said.map(([name], i) => ({ id: String(i), name: text(name) })), () => String(values.indexOf(client.terms[key])), (i) => front.rule({ ...client.terms, [key]: values[Number(i)] }), () => client.owner && front.meet.kind === 'friend' && settles(key, client.terms));
  }
  /** Kurallar sunucudan gelir; satırlar ve özet ona uyar. Silah satırı kaç silah seçildiğine göre kurulur. */
  private agree(): void {
    const { front: { session: { client } }, shell: { text, model } } = this, { terms } = client, owner = client.owner && this.front.meet.kind === 'friend', now = `${terms.arena}${terms.arms}${terms.fly}${terms.life}${terms.wins}${owner}${keysVersion()}`; if (now === this.settled) return; this.settled = now; this.measured = false;
    this.sum.textContent = text(sumOf(terms));
    this.arenas.show(terms, owner); for (const r of this.terms) r.show(); (this.rules.lastElementChild as HTMLElement).hidden = owner; this.turn(this.open); this.key = keyName('swap', model.settings.lang); this.arms(); this.signs(); this.rows.outfit?.show();
  }
  private key = '';
  private turn(open: boolean): void { const { shell: { text }, front } = this; this.open = open; this.measured = false; this.rules.hidden = !open; this.kit.hidden = open; this.fold.textContent = text(open ? WORDS.agreed : front.session.client.owner && front.meet.kind === 'friend' ? WORDS.amend : WORDS.look); this.fold.setAttribute('aria-expanded', String(open)); }
  private arms(): void {
    const { shell: { text }, front, weapons } = this, { profile } = front, { arms } = front.session.client.terms, name = (id: Weapon) => SHELVES.find((s) => s.id === id)!.name; weapons.replaceChildren();
    const line = (first: Weapon): string => (arms === 1 ? text(HABIT[first]) : `${text(HABIT[first])} ${text(opening(name(first), this.key))}`);
    // İki silahta yeni seçilen, eskilerin ilkini bırakır; seçili olana basmak onu başa alır.
    const pick = (id: Weapon): void => { const { weapon, spare } = profile.gear, first = arms !== 2 || id === weapon || id === spare ? id : spare; this.put(arms === 2 ? { weapon: first, spare: id === first ? (id === weapon ? spare : weapon) : id } : id === spare ? { weapon: id, spare: weapon } : { weapon: id }, line(first)); this.signs(); };
    this.rows.weapon = picks(weapons, 'weapon', text(arms === 2 ? WORDS.weapons : WORDS.weapon), ARMS.map((id) => ({ id, name: text(name(id)), sign: drawingOf(id, 1) })), () => (arms === 2 ? [profile.gear.weapon, profile.gear.spare] : profile.gear.weapon), pick);
  }
  /** Element işaretleri silaha göre değişir. */
  private signs(): void {
    const { shell: { text }, front: { profile }, elements } = this; elements.replaceChildren();
    this.rows.element = picks(elements, 'element', text(WORDS.element), ELEMENTS.map((id) => ({ id, name: text(ELEMENT_NAMES[id]), sign: SPELLS[profile.gear.weapon][id] })), () => profile.gear.element, (id) => this.put({ element: id }, text(swift(ELEMENT_NAMES[id]))));
  }
  private send(): void { void navigator.clipboard?.writeText(this.front.link(this.front.session.client.code)).then(() => { this.copied = COPIED_SECONDS; }, () => undefined); }
}
