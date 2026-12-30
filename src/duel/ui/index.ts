/** Düellonun arayüzü: hikâyenin göstergesi, ayarları ve çizgisiyle, kendi ekranları. Hangi ekranın açılacağını maçın evresi söyler. */
import './duel.css';
import type { GameContext, Lang, Localized } from '../../contracts';
import { keysVersion } from '../../core/keyNames';
import { listenNames, loadFonts, type Panel, type Screen, type Shell, type UiModel, type View } from '../../ui';
import { Gauge } from '../../ui/gauge';
import { Hud } from '../../ui/hud';
import { dustMask, grainMask, h, prepareInk } from '../../ui/ink';
import { Nav } from '../../ui/nav';
import { SettingsScreen, type Scope } from '../../ui/settings';
import { preparePaints } from '../../ui/stroke';
import { NARROW } from '../../ui/view';
import type { Seat } from '../rules';
import { EntryScreen } from './entry';
import { DUEL, typing, type Front } from './front';
import { MenuScreen } from './menu';
import { ResultScreen } from './result';
import { RoomScreen } from './room';
import { Score } from './score';
import { WORDS } from './text';

/** Fare kilidini açan Esc bir de tuş olarak gelebilir, ms. */
const ESC_ECHO = 160;
const BASE = { w: 1600, h: 900, least: 0.85, most: 1.5 };
/** Son vuruş görülsün diye sonuç bu kadar bekler, sn. */
const SAVOUR = 2;
/** Hikâyeye ait işler ve ayarlar düelloda yoktur. */
const ABSENT: Omit<Scope, 'note'> = { commands: new Set(['interact', 'steed', 'goal', 'bag', 'map', 'photo']), rows: new Set(['tiring', 'slowHold']) };

export class DuelUi implements Shell {
  readonly root: HTMLElement;
  readonly titling = false; readonly murmuring = false; readonly asking = false;
  private panels: Panel[] = [];
  private score!: Score;
  private readonly view: View = { w: 0, h: 0, k: 1, narrow: false, touch: false };
  private readonly nav: Nav;
  private readonly watch = new ResizeObserver(() => this.measure());
  private readonly stop = new AbortController();
  private lang: Lang | null = null;
  private changedAt = 0;
  private wanted: Screen = DUEL.entry;
  private over = 0;
  /** Ekrana yazılmış tuş adlarının sürümü. */ private spelt = 0;

  constructor(parent: HTMLElement, readonly model: UiModel, readonly ctx: GameContext, private readonly front: Front) {
    this.root = h('div', 'ui duel-ui', '', parent); this.model.screen = DUEL.entry;
    const { signal } = this.stop;
    // Yazı yazarken fare başka düğmenin üstünden geçse de imleç metinde kalır.
    this.root.addEventListener('pointerover', (e) => { if (typing(document.activeElement)) e.stopImmediatePropagation(); }, { signal, capture: true });
    this.nav = new Nav(this); addEventListener('keydown', this.key, { signal }); listenNames(signal);
  }
  async init(): Promise<void> {
    await loadFonts(); this.root.style.setProperty('--dust', dustMask()); this.root.style.setProperty('--grain', grainMask()); prepareInk(); preparePaints();
    this.build(); this.watch.observe(this.root);
  }

  update(dt: number): void {
    this.steer(dt); const { model } = this; if (this.root.dataset.screen !== model.screen) { this.root.dataset.screen = model.screen; this.nav.enter(); }
    if (this.spelt !== keysVersion()) this.measure();
    for (const p of this.panels) p.update(dt, this.view); this.nav.update(dt);
  }
  slip(seat: Seat): void { this.score.slip(seat); }
  begin(): void { this.score.begin(); }

  /** Maç yokken oyuna da duraklatmaya da geçilmez. */
  go(s: Screen): void {
    const { model } = this; if (s === model.screen || ((s === 'play' || s === 'pause') && this.wanted !== 'play')) return;
    this.changedAt = performance.now(); this.ctx.audio.play(s === 'play' ? 'ui_close' : 'ui_open'); model.screen = s; model.actions.screen(s);
  }
  back = (): void => this.nav.back();
  text = (l: Localized): string => l[this.model.settings.lang];
  apply(): void {
    const { settings } = this.model; this.model.actions.settings(settings); this.root.classList.toggle('still', settings.reducedMotion);
    if (settings.lang !== this.lang) { const at = this.nav.memory(); this.build(); this.nav.restore(at); }
  }
  dispose(): void { this.stop.abort(); this.watch.disconnect(); this.clear(); this.root.remove(); }

  /** Maçın evresi ekranı seçer; yalnız seçim değişince uygulanır, açık menüye dokunulmaz. */
  private steer(dt: number): void {
    const { front: { session, bout } } = this, { client } = session, { phase } = client.view; this.over = phase === 'done' ? this.over + dt : 0;
    const to = client.code === '' || !bout ? DUEL.entry : bout.meeting ? DUEL.room : phase !== 'done' ? 'play' : this.over > SAVOUR || this.wanted === DUEL.end ? DUEL.end : 'play';
    if (to !== this.wanted) { this.wanted = to; this.go(to); }
  }
  private clear(): void { for (const p of this.panels) p.dispose?.(); this.root.replaceChildren(); }
  private build(): void {
    this.clear(); const { settings } = this.model; this.root.lang = this.lang = settings.lang; this.root.classList.toggle('still', settings.reducedMotion);
    const hud = new Hud(this), options = new SettingsScreen(this, { ...ABSENT, note: () => this.live ? this.text(WORDS.going) : '' });
    this.panels = [hud, this.score = new Score(this, this.front), new EntryScreen(this, this.front), new RoomScreen(this, this.front), new ResultScreen(this, this.front), new MenuScreen(this, this.front), options, new Gauge(this), this.nav.mark()]; this.measure();
  }
  /** Ayarlar açıkken de süren maç; robot bekler. */
  private get live(): boolean { return this.wanted === 'play' && !this.front.session.practice; }
  private measure(): void {
    this.spelt = keysVersion();
    const { root, view } = this, w = root.clientWidth, tall = root.clientHeight; Object.assign(view, { w, h: tall, narrow: w < NARROW, k: Math.min(BASE.most, Math.max(BASE.least, Math.min(w / BASE.w, tall / BASE.h))) });
    root.classList.toggle('narrow', view.narrow); root.style.setProperty('--k', String(view.k)); for (const p of this.panels) p.layout(view);
  }
  private readonly key = (e: KeyboardEvent): void => {
    const { screen } = this.model, escape = e.code === 'Escape'; if (escape && (e.repeat || e.timeStamp - this.changedAt < ESC_ECHO)) return;
    if (screen === 'play') { if (escape) this.go('pause'); else if (e.code === 'Tab') e.preventDefault(); return; }
    if (typing(e.target as Element) && e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
    this.nav.key(e);
  };
}
