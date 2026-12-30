/** Düellonun kapısı: adını yaz, oda aç, koda gir ya da robotla dene. Oyun arkada kurulurken açılır. */
import type { Shell, View } from '../../ui';
import { CHALK, Sheet, h, pen } from '../../ui/ink';
import { LANGUAGE_NAMES } from '../../ui/metin';
import { Page } from '../../ui/page';
import { sideWash } from '../../ui/pause';
import { CODE_LENGTH, NAME_LENGTH, cleanCode, cleanName, isCode } from '../protocol';
import { DUEL, GOLD, edgeOf, field, type Front } from './front';
import { TROUBLE, WORDS } from './text';

const WASH = 0.38, NAME_W = 280, CODE_W = 190, BAR_W = 360, BAR_H = 16;
/** Bağlantının tamamı yapıştırılırsa kod içinden alınır. */
const LINKED = /duello=([a-z]+)/i;
type Way = 'open' | 'enter' | 'spar';

export class EntryScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly bar: Sheet; private readonly name: HTMLInputElement; private readonly code: HTMLInputElement; private readonly note: HTMLElement; private readonly ways: Record<Way, HTMLButtonElement>;
  private way: Way = 'spar'; private drawn = -1; private said = ''; private readonly column: HTMLElement; private placed = false;

  constructor(shell: Shell, private readonly front: Front) {
    super(shell, DUEL.entry); const { text, model } = shell, column = this.column = h('div', 'column', '', this.el), { profile } = front;
    this.write(h('h1', 'display chalky', text(WORDS.duel), column), 0.03); this.write(h('p', 'lead', text(WORDS.lead), column), 0.1);
    if (front.session.direct) this.write(h('p', 'privacy', text(WORDS.privacy), column), 0.12);
    this.bar = new Sheet(column, 'bar'); this.bar.fit(BAR_W, BAR_H);
    const row = (delay: number, label = ''): HTMLElement => { const el = this.write(h('div', 'row', '', column), delay); if (label) h('span', 'label', label, el); return el; };
    const button = (key: string, label: string, act: () => void, parent: Element, look = ''): HTMLButtonElement => { const b = h('button', look, label, parent); b.dataset.key = key; b.onclick = act; return b; };

    const named = row(0.16, text(WORDS.name)); this.name = field(named, 'name', text(WORDS.name), text(WORDS.nameHint), NAME_W, 'name'); this.name.value = profile.name;
    this.name.oninput = () => { const letters = [...this.name.value]; if (letters.length > NAME_LENGTH) this.name.value = letters.slice(0, NAME_LENGTH).join(''); };
    this.name.onchange = () => this.rename();
    const open = button('open', text(WORDS.open), () => this.go('open'), row(0.22), 'display large');
    const coded = row(0.28, text(WORDS.code)); this.code = field(coded, 'code', text(WORDS.code), '', CODE_W, 'code'); this.code.value = front.invited;
    this.code.oninput = () => { this.code.value = cleanCode(LINKED.exec(this.code.value)?.[1] ?? this.code.value); };
    const enter = button('enter', text(WORDS.enter), () => this.go('enter'), coded, 'display large'), spar = button('spar', text(WORDS.spar), () => this.go('spar'), row(0.34), 'display large');
    this.ways = { open, enter, spar }; this.note = h('p', 'note', '', column); this.note.setAttribute('role', 'status');
    this.name.onkeydown = (e) => { if (e.key === 'Enter') { this.rename(); if (this.can('enter')) this.go('enter'); else (front.session.online ? open : spar).focus(); } };
    this.code.onkeydown = (e) => { if (e.key === 'Enter') this.go('enter'); };

    const foot = row(0.42); foot.classList.add('foot');
    for (const lang of ['tr', 'en'] as const) { const b = button(`lang-${lang}`, LANGUAGE_NAMES[lang], () => { model.settings.lang = lang; shell.apply(); }, foot); b.lang = lang; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(model.settings.lang === lang)); }
    button('settings', text(WORDS.settings), () => shell.go('settings'), foot); button('home', text(WORDS.home), () => front.home(), foot);
  }

  protected override opened(): void { this.placed = false; }
  protected compose(v: View): void { this.placed = false; if (this.back.fit(v.w, v.h)) sideWash(this.back, v, WASH); }
  protected override tick(_dt: number, v: View): void {
    const { front, front: { session }, shell: { model, text } } = this, { loading } = model;
    for (const way of ['open', 'enter', 'spar'] as const) { const b = this.ways[way], off = !this.can(way); if (b.disabled !== off) b.disabled = off; }
    if (this.code.disabled === session.online) this.code.disabled = !session.online;
    if (front.bout && !this.placed) { this.placed = true; front.clear(edgeOf(this.column, v) / v.w); }
    const word = session.trouble ? TROUBLE[session.trouble] : session.waiting ? WORDS[this.way === 'open' ? 'opening' : this.way === 'enter' ? 'joining' : 'sparring'] : session.online ? null : WORDS.offline, said = word ? text(word) : '';
    if (said !== this.said) { this.said = said; this.note.textContent = said; this.note.classList.toggle('warn', session.trouble !== null); }
    if (loading !== this.drawn) { this.drawn = loading; this.draw(loading); }
  }

  /** Yükleme payı tebeşir çizgisi olarak uzar; dolunca süs olarak kalır. */
  private draw(p: number): void {
    const c = this.bar.clear(), w = BAR_W - 8; for (let x = 4 + w * p; x < w; x += 10) pen.line(x, 8, x + 4, 8, 1.5, x | 0, 0); pen.ink(c, CHALK, 0.6);
    if (p > 0.01) { pen.line(4, 8, 4 + w * p, 7, 2.6, 5, 1.6); pen.ink(c, p < 1 ? GOLD : CHALK); }
  }
  private can(way: Way): boolean { const { front: { session, bout } } = this; return bout !== null && !session.waiting && (way === 'spar' || (session.online && (way === 'open' || isCode(this.code.value)))); }
  private rename(): void { const { profile } = this.front; this.name.value = profile.name = cleanName(this.name.value); this.front.keep(); }
  private go(way: Way): void {
    if (!this.can(way)) { if (way === 'enter' && this.code.value.length < CODE_LENGTH) this.code.focus(); return; }
    this.rename(); this.way = way; const { front: { session, profile }, shell } = this, name = profile.name || shell.text(WORDS.someone);
    if (way === 'open') session.open(name, profile.terms); else if (way === 'enter') session.enter(this.code.value, name); else void session.spar(name, profile.terms);
  }
}
