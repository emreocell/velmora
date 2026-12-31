/** Oda oyunlarının kapısı: adını yaz, oda aç, koda gir ya da robotla dene; salonu olan oyunda önce rakip bul, koruyucusu olanda önce onu seç. Oyun arkada kurulurken açılır. */
import type { Localized } from '../../contracts';
import type { Screen, Shell, View } from '../../ui';
import { Card, frame } from '../../ui/card';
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

const WASH = 0.42, NAME_W = 190, CODE_W = 132, BAR_W = 360, BAR_H = 16;
/** Salon yollarının resimleri: düellonun kendi arenaları. */
const PICTURE = { find: 'site/anime/duello-hava-kucuk.avif', rooms: 'img/arena/ova.avif', cups: 'img/arena/avlu.avif' } as const;
/** Bağlantının tamamı yapıştırılırsa kod içinden alınır. */
const LINKED = /[?&][a-z]+=([a-z]+)/i, SUMMONS = /[?&]turnuva=([a-z]+)/i;
/** Oyun kurulana dek düğmeler soluktur; ad yüzünden sanılmasın. */
const BUILDING = t('Meydan kuruluyor, düğmeler birazdan açılır. Adını boş bırakırsan Gezgin yazılır.', 'The grounds are still being built; the buttons open in a moment. Leave your name empty and you are Wanderer.');
export type Way = 'open' | 'enter' | 'spar';
/** Kapının ardındaki oyun. */
export interface Door {
  readonly session: { readonly exposed: boolean; readonly online: boolean; readonly waiting: boolean; readonly stage: Status | null; readonly trouble: Trouble | null };
  /** Oyun kurulana dek boş. */ readonly bout: object | null;
  readonly profile: { name: string }; readonly invited: string;
  keep(): void; clear(text: number): void; home(): void;
}
export type Path = 'find' | 'rooms' | 'cups';
/** Salonun üç yolu. */
export interface Hall { /** Kapalı olma nedeni; açıksa boş. */ shut(): 'connecting' | 'off' | 'version' | null; /** Yolun yanındaki sayı. */ count(path: Path): number; go(path: Path): void; /** Kod alanına turnuva bağlantısı yapıştırıldı. */ summon(code: string): void }
/** Oda açmadan önce seçilen koruyucu. */
export interface Choice { label: Localized; note: Localized; options: readonly { id: string; name: string; image: string }[]; value(): string; pick(id: string): void }
/** Oyunun kendi sözleri ve seçilen yolun işi. `picture`: antrenman kartının resmi. */
export interface Sign { screen: Screen; title: Localized; lead: Localized; spar: Localized; sparring: Localized; picture: string; choice?: Choice; /** Oyuna özel sorun sözleri. */ trouble?: Partial<Record<Trouble, Localized>>; go(way: Way, name: string, code: string): void; hall?: Hall }

export class EntryScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly bar: Sheet; private readonly name: HTMLInputElement; private readonly code: HTMLInputElement; private readonly note: HTMLElement; private readonly ways: Record<Way, HTMLButtonElement>;
  private readonly paths: { path: Path; card: Card }[] = []; private readonly shut: HTMLElement; private readonly cards: Card[] = []; private readonly panel: Sheet; private readonly friend: HTMLElement;
  private readonly guardians: { id: string; name: string; card: Card }[] = []; private chosen = '';
  private way: Way = 'spar'; private drawn = -1; private offered = false; private said = ''; private readonly column: HTMLElement; private placed = false;

  constructor(shell: Shell, private readonly front: Door, private readonly sign: Sign) {
    super(shell, sign.screen); this.el.classList.add('door'); const { text, model } = shell, column = this.column = h('div', 'column', '', this.el), { profile } = front, { hall, choice } = sign;
    const button = (key: string, label: string, act: () => void, parent: Element, look = ''): HTMLButtonElement => { const b = h('button', look, label, parent); b.dataset.key = key; b.onclick = act; return b; };
    const card = (parent: Element, key: string, name: string, sub: string, image: string, act: () => void, delay: number, look = ''): Card => { const c = new Card(parent, key, name, sub, image, act, 3 + this.cards.length * 6, look); this.cards.push(c); this.write(c.el, delay); return c; };

    const head = h('div', 'head', '', column); this.write(h('h1', 'display chalky', text(sign.title), head), 0.03);
    const named = this.write(h('label', 'named', '', head), 0.08); h('span', 'label', text(WORDS.name), named); this.name = field(named, 'name', text(WORDS.name), text(WORDS.nameHint), NAME_W, 'name'); this.name.value = profile.name;
    this.name.oninput = () => { const letters = [...this.name.value]; if (letters.length > NAME_LENGTH) this.name.value = letters.slice(0, NAME_LENGTH).join(''); };
    this.name.onchange = () => this.rename();
    this.write(h('p', 'lead', text(sign.lead), column), 0.1); this.bar = new Sheet(column, 'bar'); this.bar.fit(BAR_W, BAR_H);

    const path = (path: Path, parent: Element, delay: number, look = ''): void => { this.paths.push({ path, card: card(parent, path, text(SALON[path === 'cups' ? 'cup' : path]), '', PICTURE[path], () => { if (this.may()) { this.rename(); hall!.go(path); } }, delay, look) }); };
    if (hall) path('find', column, 0.14, 'wide');
    if (choice) this.choose(choice, card);
    const open = hall ? null : card(column, 'open', text(WORDS.open), '', '', () => this.go('open'), 0.2, 'wide plain').el;

    const pair = h('div', 'row pair', '', column), friend = this.friend = this.write(h('div', 'friend', '', pair), 0.2); this.panel = new Sheet(friend, 'edge');
    h('b', 'display', text(hall ? SALON.friend : WORDS.code), friend); const opened = open ?? button('open', text(WORDS.open), () => this.go('open'), friend, 'display act'); if (hall) h('span', 'or', text(SALON.or), friend);
    this.code = field(friend, 'code', text(WORDS.code), text(SALON.codeHint), CODE_W, 'code'); this.code.value = front.invited;
    this.code.oninput = () => { const said = this.code.value, summoned = hall && SUMMONS.exec(said); this.code.value = summoned ? '' : cleanCode(LINKED.exec(said)?.[1] ?? said); if (summoned) { this.rename(); hall.summon(cleanCode(summoned[1]!)); } };
    const enter = button('enter', text(WORDS.enter), () => this.go('enter'), friend, 'display act'), calm = hall ? h('div', 'row trio', '', column) : pair;
    if (hall) { path('rooms', calm, 0.26); path('cups', calm, 0.3); }
    const spar = card(calm, 'spar', text(SALON.training), text(sign.spar), sign.picture, () => this.go('spar'), 0.34).el;
    this.shut = h('p', 'shut', '', column); this.shut.hidden = true;
    if (hall && isCode(front.invited)) this.way = 'enter';
    this.ways = { open: opened, enter, spar }; this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
    if (front.session.exposed) this.write(h('p', 'privacy', text(hall ? SALON.privacy : WORDS.privacy), column), 0.38);
    this.name.onkeydown = (e) => { if (e.key === 'Enter') { this.rename(); if (this.can('enter')) this.go('enter'); else (this.may() ? this.paths[0]!.card.el : front.session.online ? opened : spar).focus(); } };
    this.code.onkeydown = (e) => { if (e.key === 'Enter') this.go('enter'); };

    button('home', text(WORDS.back), () => front.home(), h('div', 'row homeward', '', this.el)); const corner = h('div', 'row corner', '', this.el);
    for (const lang of ['tr', 'en'] as const) { const b = button(`lang-${lang}`, LANGUAGE_NAMES[lang], () => { model.settings.lang = lang; shell.apply(); }, corner); b.lang = lang; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(model.settings.lang === lang)); }
    button('settings', text(WORDS.settings), () => shell.go('settings'), corner);
  }

  /** Koruyucular yan yana küçük resimler; seçilenin çerçevesi altındır. */
  private choose({ label, note, options, pick }: Choice, card: (parent: Element, key: string, name: string, sub: string, image: string, act: () => void, delay: number, look: string) => Card): void {
    const { shell: { text }, column } = this; h('p', 'ask', text(label), column); const strip = h('div', 'row strip', '', column); strip.setAttribute('role', 'radiogroup'); strip.setAttribute('aria-label', text(label));
    options.forEach(({ id, name, image }, i) => { const c = card(strip, `guardian-${id}`, name, '', image, () => { pick(id); this.mark(); }, 0.12 + i * 0.03, 'small'); c.el.setAttribute('role', 'radio'); this.guardians.push({ id, name, card: c }); });
    this.write(h('p', 'spoiler', text(note), column), 0.2);
  }
  private mark(): void {
    const { choice } = this.sign; if (!choice) return; const now = choice.value(); if (now === this.chosen) return; this.chosen = now;
    for (const { id, name, card } of this.guardians) { const on = id === now; card.el.setAttribute('aria-checked', String(on)); if (on) this.ways.open.querySelector('.sub')!.textContent = name; }
  }

  protected override opened(): void { this.placed = this.offered = false; }
  protected compose(v: View): void {
    this.placed = false; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH);
    for (const card of this.cards) card.fit(); const { offsetWidth: w, offsetHeight: tall } = this.friend; if (w && this.panel.fit(w, tall)) frame(this.panel, CHALK, 1.8, 41);
  }
  protected override tick(_dt: number, v: View): void {
    const { front, front: { session }, shell: { model, text } } = this, { loading } = model;
    for (const way of ['open', 'enter', 'spar'] as const) { const b = this.ways[way], off = !this.can(way); if (b.disabled !== off) b.disabled = off; }
    if (this.sign.hall) this.doors(this.sign.hall); this.mark();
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
    for (const { path, card: { el, sub } } of this.paths) { if (el.disabled === may) el.disabled = !may; const n = may ? hall.count(path) : 0, shown = this.shell.text(path === 'find' ? SALON.findSaid : path === 'rooms' ? SALON.roomsSaid(n) : SALON.cupsSaid(n)); if (sub.textContent !== shown) sub.textContent = shown; }
    if (may && !this.offered && document.activeElement === this.name) { this.offered = true; if (profile.name && !this.front.invited) this.paths[0]!.card.el.focus({ preventScroll: true }); }
  }
  private rename(): void { const { profile } = this.front; this.name.value = profile.name = cleanName(this.name.value); this.front.keep(); }
  private go(way: Way): void {
    if (!this.can(way)) { if (way === 'enter' && this.code.value.length < CODE_LENGTH) this.code.focus(); return; }
    this.rename(); this.way = way; this.sign.go(way, this.front.profile.name || this.shell.text(WORDS.someone), this.code.value);
  }
}
