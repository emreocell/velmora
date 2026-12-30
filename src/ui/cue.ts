/** Ekranın altındaki tek satır: E'nin işi, tuş dersi ya da sahnenin yönergesi. Sahnede mühür ilerledikçe çizilir. */
import { keyName } from '../core/keyNames';
import type { Lesson } from '../story/types';
import type { Panel, Shell, View } from '.';
import { SIGNS, glyph } from './glyphs';
import { CHALK, SMEARS, Sheet, TAU, Written, dab, h, label, pen, smear } from './ink';
import { writeKeys } from './keys';
import { CUES, LESSON_TEXT, STEED_TEXT } from './metin';

const RING = 56, RING_SCENE = 96, KEY_FONT = '700 23px "Alegreya Sans"', SMEAR_X = 40, SMEAR_Y = 16;
/** Halkaya sığan tuş adının eni; uzun adda halka yana uzar, altındaki lekeler bu aralıkla dizilir. */
const ROOM = 26, STEP = 30;
/** Kısa istemde de leke yatık kalır; `BLEED` hamle uçlarının tuval kenarında kesilmediği pay. */
const SMEAR_LEAST = 260, BLEED = 18;
/** Yırtılan mührün kalan payı. */ const TORN = 0.5;
const START = -TAU / 4, STEPS = 200;
type Scene = NonNullable<Shell['model']['scene']>['kind'];
type Hint = Lesson | keyof typeof STEED_TEXT;
const HINTS = { ...LESSON_TEXT, ...STEED_TEXT };

export class Cue implements Panel {
  private readonly el: HTMLElement; private readonly back: Sheet; private readonly sheet: Sheet; private readonly words: HTMLElement;
  private readonly box: Written;
  /** Ekrandaki ve istenen içerik; istemin kendisi ya da sahnenin adı. */ private shown: object | string | null = null;
  private drawn = -1; private touch = false;

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'cue', '', shell.root); this.el.setAttribute('role', 'status');
    this.back = new Sheet(this.el, 'smear'); this.sheet = new Sheet(this.el, 'ring'); this.words = h('p', '', '', this.el);
    this.box = new Written(this.el, 0.32, 0.18);
  }
  /** Dokununca E'nin işini yapar. */
  get usable(): boolean { return this.box.shown && this.shown === this.shell.model.prompt; }
  layout(v: View): void { this.touch = v.touch; this.shown = null; this.box.p = 0; }

  update(dt: number): void {
    const { model } = this.shell, free = model.screen === 'play' && !model.quiet && !model.award?.live && !(model.talk && !model.talk.murmur);
    // Yürüme dersi iç sesle birlikte durur, öteki dersler sözü bekler. Dokunmatikte ders üstte durur, başlığa yer verir.
    const lesson = (model.talk && model.lesson !== 'move') || model.award || (this.touch && this.shell.titling) ? null : model.lesson;
    const want = !free ? null : model.scene?.kind ?? model.prompt ?? lesson ?? (model.talk || model.award ? null : model.hint) ?? (model.talk || model.award ? null : model.steed?.hint ?? null);
    if (want !== this.shown && this.box.p === 0) { this.shown = want; if (want) this.compose(want); }
    this.box.shown = want !== null && want === this.shown;
    this.el.classList.toggle('over', this.shell.murmuring);
    this.box.update(dt);
    if (this.box.shown && model.scene) this.progress(model.scene.kind, model.scene.progress);
  }

  private compose(want: object | string): void {
    const { shell: { model, text }, touch } = this, scene = model.scene?.kind, { prompt } = model, tip = want === model.hint ? model.hint : null, lesson = !scene && want !== prompt ? tip ?? HINTS[want as Hint][touch ? 1 : 0] : null, size = scene ? RING_SCENE : RING;
    this.el.classList.toggle('scene', !!scene); this.el.classList.toggle('hint', !!lesson);
    if (lesson) writeKeys(this.words, text(lesson), model);
    else this.words.textContent = scene ? text(CUES[scene][touch ? 1 : 0]) : prompt ? text(prompt.text) + (prompt.name ? ` · ${prompt.name}` : '') : '';
    const key = scene || lesson || touch ? '' : keyName('interact', model.settings.lang), over = Math.max(0, this.widthOf(key) - ROOM);
    this.sheet.fit(size + over, size); this.drawn = -1;
    if (!scene && !lesson) {
      const c = this.sheet.clear(), m = size / 2, x = m + over / 2;
      for (let i = 0, n = Math.ceil(over / STEP); i <= n; i++) dab(c, m + (n ? (over * i) / n : 0), m, m * 0.82, 1, 3 + i);
      if (over) pen.arc(x, m, 21 + over / 2, 21, START, START + TAU * 1.06, 1.9, 6, 0.9); else pen.circle(m, m, 21, 1.9, 6);
      if (touch) pen.glyph(glyph(SIGNS.star), m, m, 27, 2.2); pen.ink(c);
      if (key) label(c, key, x, m + 1.5, KEY_FONT);
    }
    const w = Math.max(SMEAR_LEAST, this.el.offsetWidth + SMEAR_X * 2), height = this.el.offsetHeight + SMEAR_Y * 2;
    this.back.fit(w + BLEED * 2, height + BLEED * 2); smear(this.back.clear(), BLEED, BLEED, w, height, SMEARS.cue);
  }

  private widthOf(key: string): number { const { c } = this.sheet; c.font = KEY_FONT; return c.measureText(key).width; }

  /** Yırtılırken çember eksilir, eşlerken ve fenerde dolar, son çizgide yalnız eksik parça kapanır. */
  private progress(kind: Scene, k: number): void {
    const at = Math.round(k * STEPS);
    if (at === this.drawn) return;
    this.drawn = at;
    const c = this.sheet.clear(), m = RING_SCENE / 2, r = RING_SCENE * 0.36, gap = 0.18, [from, to] = kind === 'tear' ? [0, 1 - TORN * k] : kind === 'match' || kind === 'lamp' ? [0, k] : [0, 1 - gap + gap * k];
    dab(c, m, m, r + 9, 0.9, 1);
    for (let i = 0; i < 24; i++) { const a = START + ((i + 0.5) / 24) * TAU; pen.arc(m, m, r, r, a, a + 0.07, 1.4, i, 0); }
    pen.ink(c, CHALK, 0.5, 0.5);
    if (to > from + 0.005) { pen.arc(m, m, r, r, START + from * TAU, START + to * TAU, 3, 4, 1); pen.arc(m, m, r - 6, r - 6, START + from * TAU + 0.2, START + to * TAU - 0.1, 1.2, 9, 0.8); pen.ink(c); }
    const a = START + to * TAU;
    if (k < 1) { pen.glyph(glyph(SIGNS.star), m + Math.cos(a) * r, m + Math.sin(a) * r, 19, 2.2); pen.ink(c); }
  }
}
