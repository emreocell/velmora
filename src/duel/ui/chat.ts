/** Odadaki yazışmanın paneli. Enter açar, Enter yollar; bir süre yazılmazsa kapanır. Kapalıyken gelen söz kısa süre görünür. Hazırlıkta, sonuçta ve dokunmatikte düğmesi de vardır. */
import type { Lang } from '../../contracts';
import { bindings } from '../../core/bindings';
import { keyNames } from '../../core/keyNames';
import { SAY, type Line, type Talk } from '../../net/chat';
import { t } from '../../story/types';
import type { Panel, Screen, Shell, View } from '../../ui';
import { SIGNS, glyph } from '../../ui/glyphs';
import { Sheet, h, pen } from '../../ui/ink';
import { field, typing } from './front';

/** Panelin oyundan gördüğü. */
export interface Party {
  readonly client: { readonly talk: Talk; readonly inRoom: boolean; say(text: string): boolean };
  /** Karşıda robot var. */ readonly practice: boolean;
  /** Odada yazacak başka biri var. */ readonly company: boolean;
  /** Yazışmanın durduğu ekranlar; ötekilerde gizlenir. */ readonly screens: readonly Screen[];
}
export const CHAT = {
  name: t('Sohbet', 'Chat'), hint: t('Mesaj yaz', 'Write a message'), press: t('mesaj yaz', 'write a message'),
  mute: t('Sustur', 'Mute'), muted: t('Susturuldu · geri aç', 'Muted · undo'),
  kept: t('Mesajlar kaydedilmez.', 'Messages are not saved.'), slow: t('Gitmedi, birazdan yeniden dene.', 'Not sent, try again in a moment.'),
} as const;

/** Kapalıyken sözün ekranda kaldığı ve solduğu süre; dövüş başında tuşun anıldığı süre; uyarının süresi; yazılmayınca kapanana dek geçen süre, sn. */
const STAY = 9, FADE = 1, REMIND = 6, WARN = 2.5, IDLE = 10;
/** Kapalıyken en çok bu kadar söz. */
const FEW = 4;
/** Fareyi bırakan Esc bir de tuş ya da mola isteği olarak gelir, ms. */
const ECHO = 200;
const WIDTH = 330, SIGN = 44;
/** Yazmayı açan ve yollayan tuş; oyuncu ona dövüşte bir iş verdiyse o iş önce gelir. */
const OPEN = 'Enter';

export class ChatPanel implements Panel {
  private readonly el: HTMLElement; private readonly log: HTMLElement; private readonly input: HTMLInputElement; private readonly entry: HTMLElement; private readonly foot: HTMLElement; private readonly note: HTMLElement;
  private readonly mute: HTMLButtonElement; private readonly sign: HTMLButtonElement; private readonly tip: HTMLElement;
  private rows: { el: HTMLElement; line: Line }[] = [];
  private version = -1; private open = false; private compact = false; private playing = false; private since = 0; private warned = 0; private idle = 0; /** Menüde son iş yön tuşuydu: Enter seçili düğmenindir. */ private steered = false; private escapedAt = -Infinity; private heard: Line | null = null; private look = '';

  constructor(private readonly shell: Shell, private readonly party: () => Party) {
    const { root, text } = shell, el = this.el = h('section', 'chat', '', root); el.setAttribute('aria-label', text(CHAT.name)); el.hidden = true;
    const sign = this.sign = h('button', 'chat-sign', '', el), sheet = new Sheet(sign, ''); sign.setAttribute('aria-label', text(CHAT.name)); sheet.fit(SIGN, SIGN); pen.glyph(glyph(SIGNS.chat), SIGN / 2, SIGN / 2, 26, 2.4); pen.ink(sheet.clear());
    sign.onclick = () => { if (this.open) this.close(); else this.write(); };
    this.log = h('div', 'chat-log', '', el); this.log.setAttribute('role', 'log');
    this.entry = h('div', 'chat-entry', '', el); const input = this.input = field(this.entry, 'chat', text(CHAT.name), text(CHAT.hint), WIDTH, 'say-field'); delete input.dataset.key; input.maxLength = SAY.most; input.enterKeyHint = 'send';
    input.onkeydown = this.typed; input.oninput = el.onpointermove = () => { this.idle = 0; }; input.onblur = () => { if (this.playing && !this.compact) this.open = false; };
    this.foot = h('p', 'chat-foot', '', el); this.note = h('span', '', text(CHAT.kept), this.foot); this.note.setAttribute('role', 'status'); this.mute = h('button', '', '', this.foot); this.mute.onclick = () => { const { talk } = party().client; talk.mute(!talk.muted); };
    this.tip = h('p', 'chat-tip', '', el);
  }
  /** Yazı alanı seçili: ekran değişse de imleç elinden alınmaz. */ get typing(): boolean { return document.activeElement === this.input; }

  layout(): void { this.look = ''; }
  /** Fare oynadı ya da ekran değişti: Enter yeniden yazmayı açar. */
  unsteer(): void { this.steered = false; }
  update(dt: number, v: View): void {
    const { shell: { model } } = this, party = this.party(), { client: { talk } } = party, playing = model.screen === 'play', was = this.playing;
    for (const l of talk.lines) l.age += dt; this.warned = Math.max(0, this.warned - dt); this.playing = playing; this.since = playing && was ? this.since + dt : 0;
    this.compact = v.narrow || model.touch;
    const on = !party.practice && party.screens.includes(model.screen) && (party.company || talk.lines.length > 0); if (this.el.hidden === on) this.el.hidden = !on;
    if (talk.version !== this.version) this.list(talk); if (!on) { if (this.open || this.typing) this.close(); return; }
    this.idle += dt; if (this.open && this.idle > IDLE) this.close();
    const full = this.open, last = this.rows.length - FEW; let fresh = false;
    this.rows.forEach(({ el, line }, i) => {
      const left = full ? 1 : i < last ? 0 : Math.min(1, Math.max(0, (STAY - line.age) / FADE)); if (el.hidden === left > 0) el.hidden = left === 0; const o = left < 1 ? left.toFixed(2) : ''; if (el.style.opacity !== o) el.style.opacity = o; if (left > 0) fresh = true;
    });
    const tip = !full && !this.compact && party.company && (!playing || fresh || this.since < REMIND), unread = !full && this.heard !== null;
    const look = `${full}${playing}${this.compact}${party.company}${talk.muted}${tip}${unread}${this.warned > 0}${model.settings.lang}`; if (look === this.look) return; this.look = look;
    const { classList } = this.el; classList.toggle('full', full); classList.toggle('in-play', playing); classList.toggle('compact', this.compact); classList.toggle('empty', !fresh); classList.toggle('unread', unread);
    this.sign.hidden = playing && !this.compact; this.entry.hidden = !full || !party.company; this.foot.hidden = !full || (playing && !this.compact && this.warned === 0); this.mute.hidden = playing && !this.compact;
    this.mute.textContent = this.shell.text(talk.muted ? CHAT.muted : CHAT.mute); this.note.textContent = this.shell.text(this.warned > 0 ? CHAT.slow : CHAT.kept); this.tip.hidden = !tip; if (tip) this.tip.textContent = this.hint(model.settings.lang);
    if (full) this.log.scrollTop = this.log.scrollHeight;
  }

  /** Yazmayı açan tuş; işlendiyse doğru. Menüde yön tuşları ya da Tab ile gezenin Enter'ı düğmeye basar. */
  key(e: KeyboardEvent): boolean {
    if (!this.playing) { if (e.code.startsWith('Arrow') || e.code === 'Tab') this.steered = true; if (this.steered) return false; }
    if (this.el.hidden || typing(document.activeElement) || this.el.contains(document.activeElement) || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.code !== OPEN || !this.free || !this.party().company) return false;
    e.preventDefault(); this.write(); return true;
  }
  /** Mola istendi: açık yazıyı kapatmak için basılan Esc molayı açmaz. */
  dismiss(): boolean { if (this.playing && this.open) { this.escape(); return true; } return performance.now() - this.escapedAt < ECHO; }

  private get free(): boolean { return !this.playing || !bindings.commandOf(OPEN); }
  private hint(lang: Lang): string { return this.free ? `${keyNames.of(OPEN, lang)}: ${this.shell.text(CHAT.press)}` : ''; }
  private write(): void { this.open = true; this.idle = 0; this.heard = null; this.look = ''; this.entry.hidden = false; this.input.focus({ preventScroll: true }); }
  private close(): void { this.open = false; this.look = ''; this.input.blur(); }
  private escape(): void { this.escapedAt = performance.now(); this.close(); }
  private readonly typed = (e: KeyboardEvent): void => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.escape(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation(); if (e.repeat) return;
    const { client } = this.party(), { input } = this, empty = input.value.trim() === '';
    if (!empty && !client.say(input.value)) { this.warned = WARN; return; }
    input.value = ''; this.idle = 0; if (this.playing || empty) this.close();
  };
  private list(talk: Talk): void {
    this.version = talk.version; this.look = ''; const newest = talk.lines.at(-1) ?? null, fresh = newest !== null && newest !== this.heard && newest.age < STAY && !newest.mine && !this.rows.some((r) => r.line === newest);
    this.rows = talk.lines.map((line) => { const el = h('p', line.mine ? 'mine' : ''); h('b', '', line.name, el); h('span', '', line.text, el); return { el, line }; }); this.log.replaceChildren(...this.rows.map((r) => r.el));
    if (!newest) { this.heard = null; this.input.value = ''; } else if (fresh) { this.idle = 0; if (!this.open) this.heard = newest; this.shell.ctx.audio.play('ui_move'); }
  }
}
