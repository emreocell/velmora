/** Açılış: oyunun canlı sahnesi üstünde büyük ad ve yarım kalmış çember. Yükleme çubuğu çemberin kendisidir; seçimler onu beklemez. */
import { PORTRAIT, challenge, weekOf } from '../hafta/kural';
import { GAME, tagline } from '../config';
import type { Shell, View } from '.';
import { Card } from './card';
import { SIGNS, glyph } from './glyphs';
import { CHALK, Sheet, approach, h, hash, mote, pen } from './ink';
import { FROM, SWEEP, clearBehindName, drawRing, setName } from './logo';
import { LANGUAGE_NAMES, TEXT } from './metin';
import { Page } from './page';

const DRAW = 0.9, PAD = 90, MOTES = 26;
/** Çemberin merkezi, yüksekliğin oranı; ui.css ile aynı. */ const CENTER = 0.37;

export class TitleScreen extends Page {
  private readonly sheet: Sheet; private readonly name: HTMLElement;
  private readonly resume: Card; private readonly begin: Card; private readonly over: Card; private readonly cards: readonly Card[];
  private readonly motion: HTMLButtonElement; private readonly settings: HTMLButtonElement;
  private phase = 0; private stamp = -1; private drawn = 0; private last = -1; private r = 0;

  /** Baştan başlamak bir kez soruldu. */ private asked = false;
  private saved?: boolean;
  /** Sahne kurulurken yapılan seçim; hazır olunca bir kez çalışır. */ private pending: (() => void) | null = null;
  private said = '';

  constructor(shell: Shell) {
    super(shell, 'title');
    const { model, text } = shell;
    this.sheet = new Sheet(this.el, 'halo');
    this.name = this.write(h('h2', 'display chalky screen-title', GAME.name, this.el), 0.1);
    this.name.lang = 'en';
    this.write(h('p', 'tagline', tagline(model.settings.lang), this.el), 0.3);
    const menu = h('nav', 'menu', '', this.el), leave = (search: string) => (): void => { location.search = search; };
    const play = (): void => { shell.go('play'); }, anew = (): void => { model.actions.start(); shell.go('play'); };
    this.resume = new Card(menu, 'resume', text(TEXT.carryOn), '', '', () => this.when(play), 3, 'prime');
    this.begin = new Card(menu, 'start', text(TEXT.start), '', '', () => this.when(anew), 9, 'prime');
    const row = h('div', 'row ways', '', menu);
    this.over = new Card(row, 'over', text(TEXT.story), text(TEXT.fromStart), 'site/anime/oyun-ucus-kucuk.avif', () => {
      // Baştan başlamak kaydı siler: bir kez daha sorulur.
      if (!this.asked) { this.asked = true; this.over.sub.textContent = text(TEXT.startOver); return; }
      this.asked = false; this.when(anew);
    }, 15);
    const duel = new Card(row, 'duel', text(TEXT.duel), text(TEXT.duelSaid), 'site/anime/duello-hava-kucuk.avif', leave('?duello'), 21);
    const team = new Card(row, 'team', text(TEXT.team), text(TEXT.teamSaid), 'site/anime/oyun-buyu-kucuk.avif', leave('?takim'), 24);
    const coop = new Card(row, 'coop', text(TEXT.coop), text(TEXT.coopSaid), 'site/anime/boss-geyik-kucuk.avif', leave('?birlikte'), 27);
    const weekly = new Card(row, 'weekly', text(TEXT.weekly), text(TEXT.weeklySaid), `site/anime/boss-${PORTRAIT[challenge(weekOf(Date.now())).kind]}-kucuk.avif`, leave('?hafta'), 33);
    this.cards = [this.resume, this.begin, this.over, duel, team, coop, weekly];
    this.cards.forEach(({ el }, i) => this.write(el, 0.15 + i * 0.06));
    const corner = h('div', 'row corner', '', this.el), button = (key: string, label: string, act: () => void, parent: Element): HTMLButtonElement => {
      const b = h('button', '', label, parent); b.dataset.key = key; b.onclick = act; return b;
    };
    // İşletim sisteminin isteğine uyulur, ama oyuncu bunu bilir ve buradan değiştirebilir.
    this.motion = button('motion', text(TEXT.fullMotion), () => { model.settings.reducedMotion = false; shell.apply(); }, this.el);
    this.motion.className = 'motion';
    for (const lang of ['tr', 'en'] as const) {
      const b = button(`lang-${lang}`, LANGUAGE_NAMES[lang], () => { model.settings.lang = lang; shell.apply(); }, corner);
      b.lang = lang; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(model.settings.lang === lang));
    }
    this.settings = button('settings', text(TEXT.settings), () => shell.go('settings'), corner);
  }

  /** Sahne hazırsa hemen, değilse hazır olunca. */
  private when(act: () => void): void { if (this.shell.model.loading < 1) this.pending = act; else act(); }

  protected override opened(): void { this.pending = null; this.asked = false; }
  protected compose(v: View): void {
    this.r = Math.min(v.h * 0.345, v.w * 0.41);
    const s = (this.r + PAD) * 2;
    this.sheet.fit(s, s); this.last = -1;
    for (const card of this.cards) card.fit();
  }

  protected override tick(dt: number): void {
    const { shell: { model: { loading, settings, hasSave }, text } } = this;
    // Ekran yüklenirken açılır; kayıt sonradan da okunabilir.
    if (this.saved !== hasSave) {
      this.saved = hasSave;
      this.resume.el.hidden = this.over.el.hidden = !hasSave; this.begin.el.hidden = hasSave;
      for (const card of this.cards) card.fit();
    }
    if (this.motion.hidden === settings.reducedMotion) this.motion.hidden = !settings.reducedMotion;
    // Ayarlar kurulan sahneye dokunur; dil dokunmaz.
    if (this.settings.disabled !== loading < 1) this.settings.disabled = loading < 1;
    const said = text(loading < 1 ? (this.pending ? TEXT.soon : TEXT.painting) : hasSave ? TEXT.whereLeft : TEXT.firstStep);
    if (said !== this.said) { this.said = said; this.resume.sub.textContent = this.begin.sub.textContent = said; }
    if (this.pending && loading === 1) { const act = this.pending; this.pending = null; act(); }
    this.drawn = settings.reducedMotion ? loading : approach(this.drawn, loading, dt, DRAW);
    const moving = !settings.reducedMotion && loading < 1;
    if (moving) this.phase += dt;
    this.el.classList.toggle('loading', moving);
    const stamp = Math.floor(this.drawn * 60 + this.phase * 12);
    if (stamp !== this.stamp || this.drawn !== this.last) { this.stamp = stamp; this.last = this.drawn; this.draw(this.drawn); }
  }

  private draw(p: number): void {
    const c = this.sheet.clear(), { r } = this, m = r + PAD, end = FROM + SWEEP * p;
    drawRing(c, m, r, p);
    if (p < 1) {
      const x = m + Math.cos(end) * r, y = m + Math.sin(end) * r;
      pen.glyph(glyph(SIGNS.star), x, y, 34, 2.6); pen.ink(c);
      c.beginPath();
      for (let i = 0; i < MOTES; i++) { const back = end - hash(i) * 0.22; mote(c, m + Math.cos(back) * r, m + Math.sin(back) * r, hash(i + 90), i * 4 + this.stamp); }
      c.fillStyle = CHALK; c.fill();
    }
    this.clearName(c);
  }

  private clearName(c: CanvasRenderingContext2D): void {
    const { name, sheet } = this, style = getComputedStyle(name), size = parseFloat(style.fontSize);
    c.save(); setName(c, size);
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = c.measureText(GAME.name); c.restore();
    const top = name.offsetTop - this.el.clientHeight * CENTER + sheet.h / 2 + parseFloat(style.paddingTop);
    clearBehindName(c, size, sheet.w / 2, top + (size - up - down) / 2 + up);
  }
}
