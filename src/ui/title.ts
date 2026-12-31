/** Açılış: oyunun canlı sahnesi üstünde büyük ad ve yarım kalmış çember. Yükleme çubuğu çemberin kendisidir. */
import { GAME, tagline } from '../config';
import type { Shell, View } from '.';
import { SIGNS, glyph } from './glyphs';
import { CHALK, Sheet, TAU, approach, h, hash, mote, pen, smooth } from './ink';
import { LANGUAGE_NAMES, TEXT } from './metin';
import { Page } from './page';

const FROM = (104 / 360) * TAU, SWEEP = (212 / 360) * TAU, DRAW = 0.9, PAD = 90, MOTES = 26, GAP = 0.2;
/** Çemberin merkezi, yüksekliğin oranı; ui.css ile aynı. */ const CENTER = 0.45;
/** Çember üstündeki düğümler: yayın neresinde ve ne büyüklükte. */
const NODES = [[0.09, 8], [0.36, 12], [0.6, 9], [0.785, 17], [0.93, 7]] as const;

export class TitleScreen extends Page {
  private readonly sheet: Sheet; private readonly menu: HTMLElement; private readonly name: HTMLElement;
  private readonly resume: HTMLButtonElement; private readonly begin: HTMLButtonElement; private readonly motion: HTMLButtonElement;
  private phase = 0; private stamp = -1; private drawn = 0; private last = -1; private r = 0;

  private asked = false;
  private saved?: boolean;

  constructor(shell: Shell) {
    super(shell, 'title');
    const { model, text } = shell;
    this.sheet = new Sheet(this.el, 'halo');
    this.name = this.write(h('h2', 'display chalky screen-title', GAME.name, this.el), 0.25);
    this.name.lang = 'en';
    this.write(h('p', 'tagline', tagline(model.settings.lang), this.el), 0.9);
    this.menu = this.write(h('nav', 'menu', '', this.el), 0);
    const button = (key: string, label: string, act: () => void, parent: Element = this.menu): HTMLButtonElement => {
      const b = h('button', '', label, parent); b.dataset.key = key; b.onclick = act; return b;
    };
    this.resume = button('resume', text(TEXT.resumeSave), () => { shell.go('play'); });
    this.begin = button('start', text(TEXT.start), () => {
      // Baştan başlamak kaydı siler: kayıt varken bir kez daha sorulur.
      if (model.hasSave && !this.asked) { this.asked = true; this.begin.textContent = text(TEXT.startOver); return; }
      this.asked = false; model.actions.start(); shell.go('play');
    });
    button('duel', text(TEXT.duel), () => { location.search = '?duello'; });
    button('coop', text(TEXT.coop), () => { location.search = '?birlikte'; });
    // İşletim sisteminin isteğine uyulur, ama oyuncu bunu bilir ve buradan değiştirebilir.
    this.motion = button('motion', text(TEXT.fullMotion), () => { model.settings.reducedMotion = false; shell.apply(); });
    this.motion.className = 'motion';
    const row = h('div', 'row small', '', this.menu);
    for (const lang of ['tr', 'en'] as const) {
      const b = button(`lang-${lang}`, LANGUAGE_NAMES[lang], () => { model.settings.lang = lang; shell.apply(); }, row);
      b.lang = lang; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(model.settings.lang === lang));
    }
    button('settings', text(TEXT.settings), () => shell.go('settings'), row);
  }

  protected compose(v: View): void {
    this.r = Math.min(v.h * 0.385, v.w * 0.41);
    const s = (this.r + PAD) * 2;
    this.sheet.fit(s, s); this.last = -1;
  }

  protected override tick(dt: number): void {
    const { loading, settings, hasSave } = this.shell.model;
    // Ekran yüklenirken açılır; kayıt ancak sonra okunur.
    if (this.saved !== hasSave) {
      this.saved = hasSave;
      this.resume.hidden = !hasSave;
      this.resume.classList.toggle('display', hasSave); this.resume.classList.toggle('big', hasSave);
      this.begin.classList.toggle('display', !hasSave); this.begin.classList.toggle('big', !hasSave);
    }
    if (this.motion.hidden === settings.reducedMotion) this.motion.hidden = !settings.reducedMotion;
    this.drawn = settings.reducedMotion ? loading : approach(this.drawn, loading, dt, DRAW);
    // Çember kapanmadan seçim gelmez.
    const waiting = this.drawn < 1;
    if (this.menu.inert !== waiting) { this.menu.classList.toggle('waiting', waiting); this.menu.inert = waiting; }
    const moving = !settings.reducedMotion && loading < 1;
    if (moving) this.phase += dt;
    this.el.classList.toggle('loading', moving);
    const stamp = Math.floor(this.drawn * 60 + this.phase * 12);
    if (stamp !== this.stamp || this.drawn !== this.last) { this.stamp = stamp; this.last = this.drawn; this.draw(this.drawn); }
  }

  private draw(p: number): void {
    const c = this.sheet.clear(), { r } = this, m = r + PAD, end = FROM + SWEEP * p, thin = r / 350;
    const until = (a0: number, a1: number, radius: number, width: number, seed: number): void => { const to = Math.min(a1, end); if (to > a0 + 0.01) pen.arc(m, m, radius, radius, a0, to, width, seed, 1.6); };
    for (let i = 0; i < 46; i++) { const a = FROM + SWEEP + ((i + 0.5) / 46) * (TAU - SWEEP); pen.arc(m, m, r, r, a, a + 0.012, 1.5, i, 0); }
    pen.ink(c, CHALK, 0.42, 0.5);

    until(FROM, FROM + SWEEP, r, 3.4, 2); until(FROM + 0.02, FROM + SWEEP - 0.06, r - 2.5, 1.4, 12); until(FROM + 0.16, FROM + SWEEP - 0.3, r - 13 * thin, 2, 3);
    until(FROM + 0.5, FROM + SWEEP - 0.9, r + 15 * thin, 1.5, 4); until(FROM + SWEEP * 0.62, FROM + SWEEP + 0.16, r + 30 * thin, 1.2, 5);
    pen.ink(c);
    for (let i = 0; i < 90; i++) {
      const u = 0.17 + (i / 90) * 0.55, a = FROM + SWEEP * u, long = i % 9 === 0 ? 15 : i % 3 === 0 ? 8 : 5;
      if (u < p) pen.line(m + Math.cos(a) * (r + 2), m + Math.sin(a) * (r + 2), m + Math.cos(a) * (r + 2 + long * thin), m + Math.sin(a) * (r + 2 + long * thin), 1.4, i, 0);
    }
    pen.ink(c, CHALK, 0.85, 0.7);
    for (const [u, size] of NODES) if (u < p) this.node(c, FROM + SWEEP * u, size * Math.max(0.7, thin), smooth((p - u) * 9));
    if (p < 1) {
      const x = m + Math.cos(end) * r, y = m + Math.sin(end) * r;
      pen.glyph(glyph(SIGNS.star), x, y, 34, 2.6); pen.ink(c);
      c.beginPath();
      for (let i = 0; i < MOTES; i++) { const back = end - hash(i) * 0.22; mote(c, m + Math.cos(back) * r, m + Math.sin(back) * r, hash(i + 90), i * 4 + this.stamp); }
      c.fillStyle = CHALK; c.fill();
    }
    this.clearBehindName(c);
  }

  /** Çember harflerin arkasından geçerken kesilir; ad temiz okunur. */
  private clearBehindName(c: CanvasRenderingContext2D): void {
    const { name, sheet } = this, style = getComputedStyle(name), size = parseFloat(style.fontSize);
    c.save();
    c.font = `${style.fontWeight} ${size}px "Grenze Gotisch"`; c.letterSpacing = style.letterSpacing; c.textAlign = 'center'; c.lineJoin = 'round';
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = c.measureText(GAME.name);
    const top = name.offsetTop - this.el.clientHeight * CENTER + sheet.h / 2 + parseFloat(style.paddingTop), baseline = top + (size - up - down) / 2 + up;
    c.globalCompositeOperation = 'destination-out'; c.lineWidth = size * GAP; c.strokeText(GAME.name, sheet.w / 2, baseline); c.fillText(GAME.name, sheet.w / 2, baseline);
    c.restore();
  }

  private node(c: CanvasRenderingContext2D, a: number, size: number, grown: number): void {
    const m = this.r + PAD, x = m + Math.cos(a) * this.r, y = m + Math.sin(a) * this.r, cos = Math.cos(a), sin = Math.sin(a), arm = size * 2.7 * grown;
    pen.circle(x, y, size * grown + 0.5, 2, Math.round(size)); pen.circle(x, y, size * 0.45 * grown + 0.5, 1.6, Math.round(size) + 3);
    pen.line(x - cos * arm, y - sin * arm, x + cos * arm, y + sin * arm, 1.8, 3, 0); pen.line(x + sin * arm, y - cos * arm, x - sin * arm, y + cos * arm, 1.8, 4, 0);
    pen.ink(c);
  }
}
