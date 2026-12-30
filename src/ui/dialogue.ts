/** Konuşma: alt ortada en çok iki satır, kelime kelime. Dünya arkada görünür kalır. */
import { fill } from '../config';
import { bindings } from '../core/bindings';
import { NPCS, VOICES } from '../story/npcs';
import type { Line } from '../story/types';
import type { Panel, Shell, Talk, View } from '.';
import { MARKS, NUMERALS, SIGNS, glyph, type Mark } from './glyphs';
import { CHALK, SMEARS, Sheet, Written, approach, clamp01, h, pen, smear, smooth } from './ink';
import { LetterPage } from './letter';
import { textScale } from './view';

const LINE_CHARS = 52, CHAR_PX = 10.4, WORD_SECONDS = 0.075, WORD_FADE = 0.16, MARK = 40, NEXT = 26;
/** Bütün seçenekler bundan kısaysa yan yana durur. */
const BRIEF = 22;
const MURMUR_BASE = 1.4, MURMUR_PER_CHAR = 0.052, WIDTH = 720, BOX_H = 172, BOX_H_NARROW = 210, SMEAR_OVER = 60;
/** Seçenekler: numaranın boyu, satırın harf payı, belirme süresi ve yanlışlıkla basılmasın diye ilk bekleyiş (sn). */
const NUMERAL = 34, OPTION_CHARS = 56, OPTION_ROOM = 96, ASK = 0.45, READY = 0.3;

/** En çok `max` harfli, boyları dengeli satırlar. */
export function wrapLines(text: string, max: number): string[] {
  const words = text.split(' ');
  const flow = (limit: number): string[] => words.reduce<string[]>((rows, word) => {
    const last = rows[rows.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= limit) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word);
    return rows;
  }, []);
  const best = flow(max);
  for (let limit = Math.ceil(text.length / best.length); limit < max; limit++) {
    const rows = flow(limit);
    if (rows.length === best.length && rows.every((r) => r.length <= max)) return rows;
  }
  return best;
}

/** Konuşanın ekranda yazan adı. */
export const speakerName = (who: string, shell: Shell): string => fill(NPCS.find((n) => n.id === who)?.name ?? shell.text(VOICES[who]!));
export const saidText = ({ who, text }: Line, shell: Shell): string => `${speakerName(who, shell)}: “${fill(shell.text(text))}”`;

export class Talking implements Panel {
  private readonly el: HTMLElement; private readonly back: Sheet; private readonly mark: Sheet; private readonly next: Sheet; private readonly name: HTMLElement; private readonly body: HTMLElement;
  private readonly box: Written; private view!: View;
  private talk: Talk | null = null; private index = 0; private time = 0; private words: HTMLElement[] = []; private lit = 0; private markDrawn = 0; private nextDrawn = 0;
  private readonly options: HTMLElement; private readonly offered: Written; private open = false; private asked = 0;
  private readonly page: LetterPage;
  private readonly stop = new AbortController();

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'talk', '', shell.root);
    this.back = new Sheet(this.el, 'smear');
    const who = h('div', 'who', '', this.el);
    this.mark = new Sheet(who, ''); this.mark.fit(MARK, MARK);
    this.name = h('h2', 'display', '', who);
    this.body = h('p', '', '', this.el); this.body.setAttribute('aria-live', 'polite');
    this.next = new Sheet(this.el, 'next'); this.next.fit(NEXT, NEXT);
    this.options = h('div', 'options', '', this.el); this.options.hidden = true;
    this.offered = new Written(this.options, ASK);
    this.page = new LetterPage(shell);
    this.box = new Written(this.el, 0.3);
    const o = { signal: this.stop.signal };
    addEventListener('keydown', this.key, o);
    shell.root.addEventListener('advance', () => this.advance(), o);
    addEventListener('pointerdown', () => this.advance(), o);
  }
  dispose(): void { this.stop.abort(); }
  /** Şu an konuşan; konuşma yoksa null. */
  get who(): string | null { return this.talk ? this.line().who : null; }

  /** Seçenekler ekranda. */
  get asking(): boolean { return this.open && this.shell.model.screen === 'play'; }

  get murmuring(): boolean { return this.box.p > 0 && this.el.classList.contains('murmur'); }

  layout(v: View): void {
    this.view = v;
    this.el.style.width = `${Math.min(WIDTH, v.w)}px`;
    this.page.layout(v);
    this.ground();
    if (this.talk && !this.talk.letter) { const { open } = this; this.compose(v); if (open) { this.time = this.words.length; this.reveal(); this.ask(); } }
  }
  /** Yazının altındaki leke; seçenekler açılınca onlarla büyür. */
  private ground(): void {
    const w = Math.min(WIDTH, this.view.w), height = Math.max(this.view.narrow ? BOX_H_NARROW : BOX_H, this.open ? this.el.offsetHeight : 0);
    if (this.back.fit(w + SMEAR_OVER, height + SMEAR_OVER)) smear(this.back.clear(), 8, 8, this.back.w - 16, this.back.h - 16, SMEARS.talk);
  }

  update(dt: number, v: View): void {
    const { talk: wanted, screen, award } = this.shell.model, playing = screen === 'play';
    // Mırıldanma ödül yazısının ve başlığın bitmesini bekler; oyuncuya karşılık başlığı beklemez.
    const talk = wanted?.murmur && (award || (!wanted.reply && wanted !== this.talk && this.shell.titling)) ? null : wanted;
    if (talk !== this.talk) { this.talk = talk; this.index = 0; this.close(); if (talk) this.begin(v); this.speak(); }
    this.box.shown = !!talk && !talk.letter && playing; this.box.update(dt);
    this.page.update(dt, !!talk?.letter && playing);
    this.offered.update(dt);
    if (!talk || !playing || talk.letter) return;
    if (this.open) this.asked += dt;
    this.time += dt;
    this.reveal();
    if (this.markDrawn < 1) {
      this.markDrawn = approach(this.markDrawn, 1, dt, 0.4);
      const c = this.mark.clear(); pen.glyph(glyph(MARKS[this.speaker()]), MARK / 2, MARK / 2, 32, 2.1, smooth(this.markDrawn)); pen.ink(c);
    }
    const written = this.time > this.words.length * WORD_SECONDS + WORD_FADE;
    const asks = !!talk.choice && this.index === talk.lines.length - 1;
    if (written && asks && !this.open) this.ask();
    if (written && !talk.murmur && !asks && this.nextDrawn < 1) {
      this.nextDrawn = approach(this.nextDrawn, 1, dt, 0.25);
      const c = this.next.clear(); pen.glyph(glyph(SIGNS.next), NEXT / 2, NEXT / 2, 18, 2.4, this.nextDrawn); pen.ink(c, CHALK);
    }
    if (talk.murmur && this.time > MURMUR_BASE + this.body.textContent!.length * MURMUR_PER_CHAR && !this.shell.ctx.audio.speaking) this.turn();
  }

  /** Sıradaki satırı seslendirir; konuşma bittiyse susar. */
  private speak(): void { this.shell.ctx.audio.say?.(this.talk?.lines.slice(this.index).map(({ who, text }) => ({ who, text: fill(this.shell.text(text)) })) ?? []); }
  private line(): Line { return this.talk!.lines[this.index]!; }
  private speaker(): Mark { const { who } = this.line(); return who === 'hero' ? 'hero' : NPCS.find((n) => n.id === who)?.people ?? 'guardian'; }

  private begin(v: View): void { const { letter, lines } = this.talk!; if (letter) this.page.write(letter, lines, this.index); else this.compose(v); }

  /** Seçenekler birlikte belirir; hiçbiri seçili ya da farklı değildir. */
  private ask(): void {
    const { options } = this.talk!.choice!, chars = Math.min(OPTION_CHARS, Math.floor((this.view.w - OPTION_ROOM) / CHAR_PX));
    this.options.replaceChildren(); this.options.hidden = false;
    this.options.classList.toggle('brief', options.every((o) => this.shell.text(o.text).length < BRIEF));
    options.forEach((o, i) => {
      const button = h('button', '', '', this.options), sheet = new Sheet(button, ''), words = h('span', '', '', button);
      button.dataset.key = o.id; button.tabIndex = -1;
      sheet.fit(NUMERAL, NUMERAL);
      pen.circle(NUMERAL / 2, NUMERAL / 2, NUMERAL * 0.41, 1.7, i + 3); pen.glyph(glyph(NUMERALS[i]!), NUMERAL / 2, NUMERAL / 2, NUMERAL * 0.42, 2.1); pen.ink(sheet.clear());
      for (const row of wrapLines(fill(this.shell.text(o.text)), chars)) h('span', 'line', row, words);
      button.addEventListener('click', () => this.choose(o.id));
    });
    this.open = true; this.asked = 0; this.offered.restart(); this.offered.shown = true;
    this.ground();
  }
  private close(): void {
    if (!this.open) return;
    this.open = false; this.offered.shown = false; this.offered.restart(); this.options.hidden = true; this.options.replaceChildren();
    this.ground();
  }
  private choose(id: string): void {
    if (!this.asking || this.asked < READY) return;
    this.shell.ctx.audio.play('ui_select');
    this.end(id);
  }
  private readonly key = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1], go = e.code === 'Space' || e.code === 'Enter' || bindings.commandOf(e.code) === 'interact';
    if (!this.asking) { if (go) this.advance(); return; }
    // Rakam seçeneğin numarasıdır; konuşma tuşu bir rakama verilmiş olsa da.
    const picked = n ? this.talk!.choice!.options[Number(n) - 1]?.id : go && (document.activeElement as HTMLElement | null)?.dataset?.key;
    // Tarayıcının kendi tıklaması ikinci kez seçmesin.
    if (go || n) e.preventDefault();
    if (picked) this.choose(picked);
  };

  private compose(v: View): void {
    this.close();
    const { who, text } = this.line();
    this.el.classList.toggle('murmur', this.talk!.murmur);
    this.name.textContent = speakerName(who, this.shell);
    this.time = this.lit = this.markDrawn = this.nextDrawn = 0; this.words = [];
    this.body.replaceChildren();
    this.mark.clear(); this.next.clear();
    for (const row of wrapLines(fill(this.shell.text(text)), Math.min(LINE_CHARS, Math.floor((v.w - 40) / (CHAR_PX * textScale(v.k, this.shell.model.settings.textSize)))))) {
      const el = h('span', 'line', '', this.body);
      for (const word of row.split(' ')) { this.words.push(h('span', '', word, el)); el.append(' '); }
    }
    for (const word of this.words) word.style.opacity = '0';
    if (this.shell.model.settings.reducedMotion) this.time = this.words.length;
    this.reveal();
  }

  /** Yalnız belirmekte olan kelimelere dokunur. */
  private reveal(): void {
    for (let i = this.lit; i < this.words.length; i++) {
      const p = clamp01((this.time - i * WORD_SECONDS) / WORD_FADE);
      this.words[i]!.style.opacity = p.toFixed(2);
      if (p === 1 && i === this.lit) this.lit++;
      if (p === 0) break;
    }
  }

  private advance(): void {
    if (!this.talk || this.talk.murmur || this.open || this.shell.model.screen !== 'play') return;
    if (this.talk.letter) { if (this.page.written) this.turn(); else this.page.finish(); return; }
    if (this.lit < this.words.length) this.time = this.words.length; else this.turn();
  }
  private turn(): void {
    const talk = this.talk!;
    if (this.index === talk.lines.length - 1) { if (!talk.choice) this.end(); return; }
    this.index++; this.begin(this.view); this.speak();
  }
  private end(option?: string): void {
    const talk = this.talk!;
    this.close(); this.talk = null; this.speak();
    this.shell.model.talk = null; this.shell.model.actions.talkDone(talk, option);
  }
}
