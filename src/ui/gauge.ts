/** Performans göstergesi: köşede kare hızı, istenirse ayrıntısı. Kapalıyken hiçbir şey ölçmez; açıkken saniyede dört kez yazar. */
import type { Localized } from '../contracts';
import { FrameMeter } from '../core/meter';
import { t } from '../story/types';
import type { Panel, Shell } from '.';
import { h } from './ink';

export type GaugeMode = 'off' | 'fps' | 'full';
/** Oyunun göstergeye söyledikleri. */
export interface Probe { /** İç çözünürlüğün payı, 0..1. */ scale(): number; /** Gidiş dönüş gecikmesi, ms; rakip yoksa null. */ delay(): number | null }
export const gaugeOf = (kept: unknown): GaugeMode => (kept === 'fps' || kept === 'full' ? kept : 'off');

const PERIOD = 250;
/** Döngü sürerken bu kadar adım hiç çizilmediyse (film, çanta) aradaki süre kare sayılmaz. */
const IDLE = 8;
const ROWS = [
  ['ms', t('kare', 'frame')], ['low', t('en yavaş %1', 'slowest 1%')], ['calls', t('çizim', 'draws')], ['tris', t('üçgen', 'triangles')], ['scale', t('çözünürlük', 'resolution')], ['delay', t('gecikme', 'latency')],
] as const satisfies readonly (readonly [string, Localized])[];
type Row = (typeof ROWS)[number][0];

export class Gauge implements Panel {
  private readonly el: HTMLElement; private readonly fps: HTMLElement; private readonly rows = {} as Record<Row, { line: HTMLElement; value: HTMLElement }>;
  private readonly meter = new FrameMeter();
  private mode: GaugeMode = 'off';
  private last = 0; private frame = 0; private idle = 0; private wait = 0; private calls = 0; private tris = 0;

  constructor(private readonly shell: Shell) {
    this.el = h('div', 'gauge', '', shell.root); this.el.hidden = true; this.el.setAttribute('aria-hidden', 'true');
    this.fps = h('b', '', '', this.el);
    for (const [id, name] of ROWS) { const line = h('p', '', '', this.el); h('span', '', shell.text(name), line); this.rows[id] = { line, value: h('span', '', '', line) }; }
  }
  layout(): void {}
  dispose(): void { this.turn('off'); }

  update(dt: number): void {
    const { shell: { model, ctx: { renderer } } } = this, want = gaugeOf(model.settings.gauge);
    if (want !== this.mode) this.turn(want);
    if (want === 'off') return;
    const now = performance.now(), { info } = renderer, drawn = info.render.frame !== this.frame;
    if (dt === 0) this.last = now; // sekme uyandı: uyku kare değildir
    if (drawn) {
      if (this.last && now > this.last && this.idle < IDLE) this.meter.push(now - this.last);
      this.last = now; this.frame = info.render.frame; this.idle = 0;
      if (want === 'full') { this.calls = info.render.calls; this.tris = info.render.triangles; }
    } else this.idle++;
    if (want === 'full') info.reset();
    if (now < this.wait) return;
    this.wait = now + PERIOD; this.show(want === 'full');
  }

  /** Ayrıntıda sayaçlar kare boyunca birikir: gölge, dünya ve son işleme birlikte sayılır. */
  private turn(to: GaugeMode): void {
    const { info } = this.shell.ctx.renderer;
    if (this.mode === 'full') info.autoReset = true;
    if (to === 'full') { info.autoReset = false; info.reset(); }
    this.mode = to; this.meter.clear(); this.last = this.wait = this.idle = 0;
    // İlk ölçüm yazılana dek boş durmaz, hiç durmaz.
    this.el.hidden = true; this.el.classList.toggle('full', to === 'full');
  }
  private show(full: boolean): void {
    const { meter, shell: { model } } = this, { lang } = model.settings, ms = meter.mean(); if (!ms) return;
    if (this.el.hidden) this.el.hidden = false;
    put(this.fps, `${Math.round(1000 / ms)} FPS`); if (!full) return;
    const slow = meter.slowest(), delay = model.probe?.delay() ?? null, { rows } = this;
    put(rows.ms.value, `${ms.toLocaleString(lang, ONE)} ms`); put(rows.low.value, `${Math.round(1000 / slow)} FPS`);
    put(rows.calls.value, String(this.calls)); put(rows.tris.value, this.tris < 1e6 ? `${Math.round(this.tris / 1e3)} ${lang === 'tr' ? 'B' : 'K'}` : `${(this.tris / 1e6).toLocaleString(lang, TWO)} M`);
    put(rows.scale.value, (model.probe?.scale() ?? 1).toLocaleString(lang, PERCENT));
    const quiet = delay === null; if (rows.delay.line.hidden !== quiet) rows.delay.line.hidden = quiet; if (!quiet) put(rows.delay.value, `${Math.round(delay)} ms`);
  }
}
const ONE = { minimumFractionDigits: 1, maximumFractionDigits: 1 }, TWO = { maximumFractionDigits: 2 }, PERCENT = { style: 'percent' } as const;
const put = (el: HTMLElement, text: string): void => { if (el.textContent !== text) el.textContent = text; };
