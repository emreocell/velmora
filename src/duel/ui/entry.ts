/** Oda oyunlarının kapısı: adını yaz, oda aç, koda gir ya da robotla dene; salonu olan oyunda önce rakip bul. Oyun arkada kurulurken açılır. */
import type { Localized } from '../../contracts';
import type { Screen, Shell, View } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { LANGUAGE_NAMES } from '../../ui/metin';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { t } from '../../story/types';
import { CODE_LENGTH, NAME_LENGTH, cleanCode, cleanName, isCode } from '../protocol';
import type { Trouble } from '../../net/line';
import type { Status } from '../../net/way';
import { GOLD, edgeOf, field } from './front';
import { SALON } from './salonText';
import { TROUBLE, WORDS } from './text';

const WASH = 0.38, NAME_W = 280, CODE_W = 190, CODE_SMALL_W = 128, BAR_W = 360, BAR_H = 16;
/** Bağlantının tamamı yapıştırılırsa kod içinden alınır. */
const LINKED = /[?&][a-z]+=([a-z]+)/i, SUMMONS = /[?&]turnuva=([a-z]+)/i;
/** Oyun kurulana dek düğmeler soluktur; ad yüzünden sanılmasın. */
const BUILDING = t('Meydan kuruluyor, düğmeler birazdan açılır. Adını boş bırakırsan Gezgin yazılır.', 'The grounds are still being built; the buttons open in a moment. Leave your name empty and you are Wanderer.');
export type Way = 'open' | 'enter' | 'spar';
/** Kapının ardındaki oyun. */
export interface Door {
  readonly session: { readonly direct: boolean; readonly online: boolean; readonly waiting: boolean; readonly stage: Status | null; readonly trouble: Trouble | null };
  /** Oyun kurulana dek boş. */ readonly bout: object | null;
  readonly profile: { name: string }; readonly invited: string;
  keep(): void; clear(text: number): void; home(): void;
}
export type Path = 'find' | 'rooms' | 'cups';
/** Salonun üç yolu. */
export interface Hall { /** Kapalı olma nedeni; açıksa boş. */ shut(): 'connecting' | 'off' | 'version' | null; /** Yolun yanındaki sayı. */ count(path: Path): number; go(path: Path): void; /** Kod alanına turnuva bağlantısı yapıştırıldı. */ summon(code: string): void }
/** Oyunun kendi sözleri ve seçilen yolun işi. */
export interface Sign { screen: Screen; title: Localized; lead: Localized; spar: Localized; sparring: Localized; /** Oyuna özel sorun sözleri. */ trouble?: Partial<Record<Trouble, Localized>>; go(way: Way, name: string, code: string): void; hall?: Hall }

export class EntryScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly bar: Sheet; private readonly name: HTMLInputElement; private readonly code: HTMLInputElement; private readonly note: HTMLElement; private readonly ways: Record<Way, HTMLButtonElement>;
  private readonly paths: { path: Path; b: HTMLButtonElement; count: HTMLElement }[] = []; private readonly shut: HTMLElement;
  private way: Way = 'spar'; private drawn = -1; private offered = false; private said = ''; private readonly column: HTMLElement; private placed = false;

  constructor(shell: Shell, private readonly front: Door, private readonly sign: Sign) {
    super(shell, sign.screen); this.el.classList.add('door'); const { text, model } = shell, column = this.column = h('div', 'column', '', this.el), { profile } = front;
    // Alçak pencerede (yakınlaştırılmış ya da yatay telefon) sütun kırpılmaz, kayar.
    column.style.cssText = 'max-height:100%;overflow:hidden auto;box-sizing:border-box;padding:8px 8px;pointer-events:auto';
    this.write(h('h1', 'display chalky', text(sign.title), column), 0.03); this.write(h('p', 'lead', text(sign.lead), column), 0.1);
    if (front.session.direct) this.write(h('p', 'privacy', text(sign.hall ? SALON.privacy : WORDS.privacy), column), 0.12);
    this.bar = new Sheet(column, 'bar'); this.bar.fit(BAR_W, BAR_H);
    const row = (delay: number, label = ''): HTMLElement => { const el = this.write(h('div', 'row', '', column), delay); el.style.flexWrap = 'wrap'; /* dar ekranda alan alt satıra iner, taşmaz */ if (label) h('span', 'label', label, el); return el; };
    const button = (key: string, label: string, act: () => void, parent: Element, look = ''): HTMLButtonElement => { const b = h('button', look, label, parent); b.dataset.key = key; b.onclick = act; return b; };

    const named = row(0.16, text(WORDS.name)); this.name = field(named, 'name', text(WORDS.name), text(WORDS.nameHint), NAME_W, 'name'); this.name.value = profile.name;
    this.name.oninput = () => { const letters = [...this.name.value]; if (letters.length > NAME_LENGTH) this.name.value = letters.slice(0, NAME_LENGTH).join(''); };
    this.name.onchange = () => this.rename();
    const { hall } = sign, path = (path: Path, parent: Element, look = ''): HTMLButtonElement => { const b = button(path, '', () => { if (this.may()) { this.rename(); hall!.go(path); } }, parent, look); h('span', '', text(SALON[path === 'cups' ? 'cup' : path]), b); this.paths.push({ path, b, count: h('span', 'count', '', b) }); return b; };
    if (hall) { const lead = row(0.2); lead.classList.add('lead-way'); path('find', lead, 'display find'); }
    const coded = hall ? row(0.28, text(SALON.friend)) : null, open = button('open', text(WORDS.open), () => this.go('open'), coded ?? row(0.22), 'display large'), friend = coded ?? row(0.28, text(WORDS.code));
    friend.classList.toggle('friend', !!hall); this.code = field(friend, 'code', text(WORDS.code), hall ? text(SALON.codeHint) : '', hall ? CODE_SMALL_W : CODE_W, 'code'); this.code.value = front.invited;
    this.code.oninput = () => { const said = this.code.value, summoned = hall && SUMMONS.exec(said); this.code.value = summoned ? '' : cleanCode(LINKED.exec(said)?.[1] ?? said); if (summoned) { this.rename(); hall.summon(cleanCode(summoned[1]!)); } };
    const enter = button('enter', text(WORDS.enter), () => this.go('enter'), friend, 'display large'), calm = row(0.34); if (hall) { calm.classList.add('calm'); path('rooms', calm); path('cups', calm); }
    const spar = button('spar', text(sign.spar), () => this.go('spar'), calm, hall ? '' : 'display large');
    this.shut = h('p', 'shut', '', column); this.shut.hidden = true;
    if (hall && isCode(front.invited)) this.way = 'enter';
    this.ways = { open, enter, spar }; this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
    this.name.onkeydown = (e) => { if (e.key === 'Enter') { this.rename(); if (this.can('enter')) this.go('enter'); else (this.may() ? this.paths[0]!.b : front.session.online ? open : spar).focus(); } };
    this.code.onkeydown = (e) => { if (e.key === 'Enter') this.go('enter'); };

    const foot = row(0.42); foot.classList.add('foot');
    for (const lang of ['tr', 'en'] as const) { const b = button(`lang-${lang}`, LANGUAGE_NAMES[lang], () => { model.settings.lang = lang; shell.apply(); }, foot); b.lang = lang; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(model.settings.lang === lang)); }
    button('settings', text(WORDS.settings), () => shell.go('settings'), foot); button('home', text(WORDS.home), () => front.home(), foot);
  }

  protected override opened(): void { this.placed = this.offered = false; }
  protected compose(v: View): void { this.placed = false; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override tick(_dt: number, v: View): void {
    const { front, front: { session }, shell: { model, text } } = this, { loading } = model;
    for (const way of ['open', 'enter', 'spar'] as const) { const b = this.ways[way], off = !this.can(way); if (b.disabled !== off) b.disabled = off; }
    if (this.sign.hall) this.doors(this.sign.hall);
    if (this.code.disabled === session.online) this.code.disabled = !session.online;
    if (front.bout && !this.placed) { this.placed = true; front.clear(edgeOf(this.column, v) / v.w); }
    const word = session.trouble ? this.sign.trouble?.[session.trouble] ?? TROUBLE[session.trouble] : session.waiting ? this.way === 'open' ? WORDS.opening : this.way === 'enter' ? session.stage === 'ev-yok' ? SALON.owner : session.stage ? SALON.linking : WORDS.joining : this.sign.sparring : !front.bout ? BUILDING : session.online ? null : WORDS.offline, said = word ? text(word) : '';
    if (said !== this.said) { this.said = said; this.note.textContent = said; this.note.classList.toggle('warn', session.trouble !== null); }
    if (loading !== this.drawn) { this.drawn = loading; this.draw(loading); }
  }

  /** Yükleme payı tebeşir çizgisi olarak uzar; dolunca süs olarak kalır. */
  private draw(p: number): void {
    const c = this.bar.clear(), w = BAR_W - 8; for (let x = 4 + w * p; x < w; x += 10) pen.line(x, 8, x + 4, 8, 1.5, x | 0, 0); pen.ink(c, CHALK, 0.6);
    if (p > 0.01) { pen.line(4, 8, 4 + w * p, 7, 2.6, 5, 1.6); pen.ink(c, p < 1 ? GOLD : CHALK); }
  }
  private can(way: Way): boolean { const { front: { session, bout } } = this; return bout !== null && !session.waiting && (way === 'spar' || (session.online && (way === 'open' || isCode(this.code.value)))); }
  private may(): boolean { const { sign: { hall }, front: { session, bout } } = this; return !!hall && hall.shut() === null && bout !== null && !session.waiting; }
  /** Salonun yolları: kapalıyken soluk, altında nedeni. Adı yazılı oyuncunun ilk tuşu rakip bulur. */
  private doors(hall: Hall): void {
    const { front: { bout, profile } } = this, may = this.may(), why = bout ? hall.shut() : null, said = why ? this.shell.text(SALON.shut[why]) : '';
    if (this.shut.textContent !== said) { this.shut.textContent = said; this.shut.hidden = !said; }
    for (const { path, b, count } of this.paths) { if (b.disabled === may) b.disabled = !may; const n = may ? hall.count(path) : 0, shown = n ? String(n) : ''; if (count.textContent !== shown) count.textContent = shown; }
    if (may && !this.offered && document.activeElement === this.name) { this.offered = true; if (profile.name && !this.front.invited) this.paths[0]!.b.focus({ preventScroll: true }); }
  }
  private rename(): void { const { profile } = this.front; this.name.value = profile.name = cleanName(this.name.value); this.front.keep(); }
  private go(way: Way): void {
    if (!this.can(way)) { if (way === 'enter' && this.code.value.length < CODE_LENGTH) this.code.focus(); return; }
    this.rename(); this.way = way; this.sign.go(way, this.front.profile.name || this.shell.text(WORDS.someone), this.code.value);
  }
}
