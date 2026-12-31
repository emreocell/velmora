import { ReportPanel } from '../../bildir';
/** Oda oyunlarının ekran iskeleti: hikâyenin çizgisi, gezinme ve ayarlar. Hangi ekranın açılacağını maçın evresi söyler. */
import './duel.css';
import type { GameContext, Lang, Localized } from '../../contracts';
import { keysVersion } from '../../core/keyNames';
import { listenNames, loadFonts, type Panel, type Screen, type Shell, type UiModel, type View } from '../../ui';
import { dustMask, grainMask, h, prepareInk } from '../../ui/ink';
import { Nav } from '../../ui/nav';
import { SettingsScreen, type Scope } from '../../ui/settings';
import { preparePaints } from '../../ui/stroke';
import { NARROW } from '../../ui/view';
import { ChatPanel, type Party } from './chat';
import { typing } from './front';

/** Fare kilidini açan Esc bir de tuş olarak gelebilir, ms. */
const ESC_ECHO = 160;
const BASE = { w: 1600, h: 900, least: 0.85, most: 1.5 };

export abstract class Frame implements Shell {
  readonly root: HTMLElement;
  readonly titling = false; readonly murmuring = false; readonly asking = false;
  private panels: Panel[] = [];
  private readonly view: View = { w: 0, h: 0, k: 1, narrow: false, touch: false };
  private readonly nav: Nav;
  private report!: ReportPanel;
  private chat: ChatPanel | null = null;
  private readonly watch = new ResizeObserver(() => this.measure());
  private readonly stop = new AbortController();
  private lang: Lang | null = null;
  private changedAt = 0;
  /** Evrenin istediği ekran. */ protected wanted: Screen;
  /** Ekrana yazılmış tuş adlarının sürümü. */ private spelt = 0;

  constructor(parent: HTMLElement, readonly model: UiModel, readonly ctx: GameContext, first: Screen, look = '', /** Burada olmayan işler ve ayarlar. */ private readonly absent: Omit<Scope, 'note'>) {
    this.root = h('div', `ui duel-ui ${look}`, '', parent); this.model.screen = this.wanted = first;
    const { signal } = this.stop;
    // Yazı yazarken fare başka düğmenin üstünden geçse de imleç metinde kalır.
    this.root.addEventListener('pointerover', (e) => { this.chat?.unsteer(); if (typing(document.activeElement)) e.stopImmediatePropagation(); }, { signal, capture: true });
    this.nav = new Nav(this); addEventListener('keydown', this.key, { signal }); listenNames(signal);
  }
  async init(): Promise<void> {
    await loadFonts(); this.root.style.setProperty('--dust', dustMask()); this.root.style.setProperty('--grain', grainMask()); prepareInk(); preparePaints();
    this.build(); this.watch.observe(this.root);
  }

  /** Dokunma katmanı var; parmakla oynanan ekranda gösterge ona göre dizilir. */ protected get fingers(): boolean { return false; }
  /** Maçın evresine göre ekran. */ protected abstract want(dt: number): Screen;
  /** Çizim sırasıyla paneller; ayarlar hazır verilir. */ protected abstract screens(options: Panel): Panel[];
  /** Ayarların üstündeki uyarı; yoksa boş. */ protected abstract note(): string;
  /** Yazışılacak oda; tek kişilik oyunda yoktur. */ protected party(): Party | null { return null; }

  update(dt: number): void {
    const to = this.want(dt); if (to !== this.wanted) { this.wanted = to; this.go(to); }
    const { model } = this; if (this.root.dataset.screen !== model.screen) { this.root.dataset.screen = model.screen; this.chat?.unsteer(); if (!this.chat?.typing) this.nav.enter(); }
    if (this.spelt !== keysVersion()) this.measure();
    for (const p of this.panels) p.update(dt, this.view); if (!this.report.active) this.nav.update(dt);
  }

  /** Maç yokken oyuna da duraklatmaya da geçilmez. */
  go(s: Screen): void {
    if (s === 'pause' && this.chat?.dismiss()) return;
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

  private clear(): void { for (const p of this.panels) p.dispose?.(); this.root.replaceChildren(); }
  private build(): void {
    this.clear(); const { settings } = this.model; this.root.lang = this.lang = settings.lang; this.root.classList.toggle('still', settings.reducedMotion);
    this.panels = [...this.screens(new SettingsScreen(this, { ...this.absent, note: () => this.note() })), this.report = new ReportPanel(this), this.nav.mark()];
    this.chat = this.party() && new ChatPanel(this, () => this.party()!); if (this.chat) this.panels.push(this.chat); this.measure();
  }
  private measure(): void {
    this.spelt = keysVersion();
    const { root, view } = this, w = root.clientWidth, tall = root.clientHeight; Object.assign(view, { w, h: tall, touch: this.fingers && this.model.touch, narrow: w < NARROW, k: Math.min(BASE.most, Math.max(BASE.least, Math.min(w / BASE.w, tall / BASE.h))) });
    root.classList.toggle('narrow', view.narrow); root.classList.toggle('touch', view.touch); root.style.setProperty('--k', String(view.k)); for (const p of this.panels) p.layout(view);
  }
  private readonly key = (e: KeyboardEvent): void => {
    if (this.chat?.key(e)) return;
    const { screen } = this.model, escape = e.code === 'Escape'; if (escape && (e.repeat || e.timeStamp - this.changedAt < ESC_ECHO)) return;
    if (screen === 'play') { if (escape) this.go('pause'); else if (e.code === 'Tab') e.preventDefault(); return; }
    if (typing(e.target as Element) && e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
    this.nav.key(e);
  };
}
