/** Turnuva kapısı: bekleyenlerden birine gir, kodla gir ya da kendin kur. */
import type { Localized } from '../../contracts';
import { PASSWORD_LENGTH, type Access, type Entry } from '../../salon/protocol';
import type { Shell, View } from '../../ui';
import { Sheet, h } from '../../ui/ink';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import type { Meetup } from '../meet';
import { NAME_LENGTH, cleanCode, cleanName, isCode } from '../protocol';
import { CHOICES, readTerms, type Terms } from '../terms';
import { ArenaPicker, settles } from './arenas';
import { DUEL, edgeOf, field, picks, type Front } from './front';
import { List, type Stall } from './list';
import { LIST_W, SIDE } from './rooms';
import { SALON, roomTrouble } from './salonText';
import { RULES, WORDS } from './text';

const WASH = 0.42, NAME_W = 220, CODE_W = 150, PASS_W = 170, ACCESS: readonly Access[] = ['open', 'lock', 'code'];

class Cups implements Stall {
  constructor(private readonly meet: Meetup) {}
  get entries(): readonly Entry[] { return this.meet.salon.view.cups; }
  get picked(): string { return this.meet.door.target; }
  get busy(): boolean { const { door } = this.meet; return door.asking || door.why === 'wait'; }
  get asks(): boolean { const { door } = this.meet; return door.locked && !door.asking && (door.why === null || door.why === 'password' || door.why === 'wait'); }
  get warn(): boolean { return this.meet.door.why !== null; }
  get said(): Localized | null { const { door, doorWait } = this.meet; return door.asking ? SALON.entering : door.why ? roomTrouble(door.why, doorWait) : door.locked ? SALON.needsPassword : null; }
  choose(entry: Entry): void { this.meet.choose(entry); }
  give(password: string): void { this.meet.join({ id: this.picked }, password); }
}

export class CupsScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash'); private readonly column: HTMLElement; private readonly list: List;
  private readonly lead: HTMLElement; private readonly none: HTMLElement; private readonly note: HTMLElement; private readonly named: HTMLElement; private readonly name: HTMLInputElement; private readonly code: HTMLInputElement; private readonly enter: HTMLButtonElement;
  private readonly join: HTMLElement; private readonly make: HTMLElement; private readonly password: HTMLElement; private readonly secret: HTMLInputElement; private readonly create: HTMLButtonElement;
  private terms: Terms; private readonly rows: ReturnType<typeof picks>[] = []; private readonly arenas: ArenaPicker; private access: Access = 'open'; private stamp = '';

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.cups); this.el.classList.add('hall', 'duel-form'); const { text } = shell, { meet, profile } = front, column = this.column = h('div', 'column', '', this.el); this.terms = { ...profile.terms };
    const button = (parent: Element, key: string, label: string, act: () => void, look = ''): HTMLButtonElement => { const b = h('button', look, label, parent); b.dataset.key = key; b.onclick = act; return b; };
    this.write(h('h1', 'display chalky', text(SALON.cup), column), 0.03); this.lead = this.write(h('p', 'say', '', column), 0.1);
    this.named = this.write(h('div', 'row named', '', column), 0.14); h('span', 'label', text(WORDS.name), this.named); this.name = field(this.named, 'cup-name', text(WORDS.name), text(WORDS.nameHint), NAME_W, 'name'); this.name.maxLength = NAME_LENGTH; this.name.onchange = () => this.rename();

    const join = this.join = this.write(h('div', '', '', column), 0.18); this.none = h('p', 'none display', text(SALON.cupsNone), join); this.list = new List(join, shell, new Cups(meet), 'cup');
    const coded = h('div', 'row coded', '', join); h('span', 'label', text(SALON.haveCode), coded); this.code = field(coded, 'cup-code', text(WORDS.code), text(SALON.codeHint), CODE_W, 'code');
    this.code.oninput = () => { this.code.value = cleanCode(/turnuva=([a-z]+)/i.exec(this.code.value)?.[1] ?? this.code.value); }; this.code.onkeydown = (e) => { if (e.key === 'Enter') this.go(); };
    this.enter = button(coded, 'cup-enter', text(WORDS.enter), () => this.go(), 'display large');
    button(h('nav', 'menu', '', join), 'make', text(SALON.makeCup), () => { this.rename(); meet.making = true; }, 'display large');

    const make = this.make = h('div', 'pane', '', column); this.arenas = new ArenaPicker(make, shell, 'cup-arena', (arena) => this.rule({ arena }));
    for (const key of Object.keys(CHOICES) as (keyof Terms)[]) if (key !== 'arena') this.rows.push(this.choice(make, key));
    picks(make, 'access', text(SALON.door), ACCESS.map((id) => ({ id, name: text(SALON.access[id]) })), () => this.access, (id) => { this.access = id; if (id === 'lock') { this.stamp = ''; this.password.hidden = false; this.secret.focus(); } });
    this.password = h('div', 'row secretly', '', make); h('span', 'label', text(SALON.password), this.password); this.secret = field(this.password, 'cup-secret', text(SALON.password), '', PASS_W, 'secret'); this.secret.maxLength = PASSWORD_LENGTH; this.secret.onkeydown = (e) => { if (e.key === 'Enter') this.set(); };
    this.create = button(h('nav', 'menu', '', make), 'create', text(SALON.create), () => this.set(), 'display large');

    this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status'); this.write(button(column, 'back', text(SALON.back), () => meet.back()), 0.32);
  }
  protected compose(v: View): void { this.stamp = ''; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); this.list.fit(Math.round(Math.min(LIST_W * v.k * 1.1, v.w - SIDE))); }
  protected override opened(): void {
    const { front: { meet, profile } } = this; this.stamp = ''; this.arenas.load(); this.rule(profile.terms); this.named.hidden = profile.name !== '' && !meet.summoned; this.name.value = profile.name;
    if (meet.summoned) { this.code.value = meet.summoned; meet.summoned = ''; }
  }
  protected override tick(_dt: number, v: View): void {
    const { front: { meet }, shell: { text }, list, secret } = this, { door, making } = meet, why = meet.shut; if (!making) list.update();
    const typed = this.code.value, mine = door.target !== '' && door.target === typed, ready = this.access !== 'lock' || secret.value !== '', stamp = `${why}${making}${list.empty}${this.access}${ready}${door.asking}${door.why}${meet.doorWait}${mine}${isCode(typed)}`; if (stamp === this.stamp) return; this.stamp = stamp;
    this.lead.textContent = text(why ? SALON.shut[why] : making ? SALON.makeLead : SALON.cupLead); this.join.hidden = making; this.make.hidden = !making; this.none.hidden = !list.empty; list.el.hidden = list.empty; this.password.hidden = this.access !== 'lock';
    this.enter.disabled = door.asking || why !== null || !isCode(typed); this.create.disabled = door.asking || why !== null || !ready;
    const said = mine && door.why ? (door.why === 'gone' ? SALON.noCup : door.why === 'full' ? SALON.cupFull : roomTrouble(door.why, meet.doorWait)) : door.asking && (making || mine) ? (making ? SALON.creating : SALON.entering) : making && door.why ? roomTrouble(door.why, meet.doorWait) : null;
    this.note.textContent = said ? text(said) : ''; this.note.classList.toggle('warn', !door.asking); this.front.clear(edgeOf(this.column, v) / v.w);
  }
  /** Seçim öteki satırları da değiştirebilir: adalarda uçuş kapanmaz. */
  private rule(change: Partial<Terms>): void { this.terms = readTerms({ ...this.terms, ...change }); this.arenas.show(this.terms, true); for (const r of this.rows) r.show(); }
  private choice(parent: Element, key: keyof Terms): ReturnType<typeof picks> {
    const { text } = this.shell, { label, said } = RULES[key], values: readonly Terms[keyof Terms][] = CHOICES[key];
    return picks(parent, `cup-${key}`, text(label), said.map(([name], i) => ({ id: String(i), name: text(name) })), () => String(values.indexOf(this.terms[key])), (i) => this.rule({ [key]: values[Number(i)] }), () => settles(key, this.terms));
  }
  private rename(): void { const { profile } = this.front; if (this.named.hidden) return; this.name.value = profile.name = cleanName(this.name.value); this.front.keep(); }
  private go(): void { if (this.enter.disabled && !isCode(this.code.value)) { this.code.focus(); return; } this.rename(); this.front.meet.join({ code: this.code.value }); }
  private set(): void { if (this.create.disabled) return; this.rename(); this.front.meet.setUp(this.terms, this.access, this.secret.value); }
}
