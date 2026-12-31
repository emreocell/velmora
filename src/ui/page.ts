/** Tam ekran sayfaların ortak davranışı: açılınca sırayla yazılır, kapanınca solar. */
import type { Panel, Screen, Shell, View } from '.';
import { SHADE, Written, approach, h, pen, sequence } from './ink';

const FADE = 0.3;

export abstract class Page implements Panel {
  readonly el: HTMLElement;
  protected age = 0;
  private readonly texts: { text: Written; delay: number }[] = [];
  private fade = 0; private stale = true; private on = false;

  constructor(protected readonly shell: Shell, private readonly screen: Screen) {
    this.el = h('section', `page ${screen}`, '', shell.root);
    this.el.hidden = true;
  }
  /** Boy değişince ya da ilk açılışta. */ protected abstract compose(v: View): void;
  protected opened(): void {}
  protected tick(_dt: number, _v: View): void {}

  /** `delay` saniye sonra yazılmaya başlar. */
  protected write<T extends HTMLElement>(el: T, delay: number): T { this.texts.push({ text: new Written(el), delay }); return el; }

  layout(v: View): void { this.stale = true; if (this.on) this.settle(v); }

  update(dt: number, v: View): void {
    const on = this.shell.model.screen === this.screen;
    if (on !== this.on) {
      this.on = on;
      if (on) { this.age = 0; this.el.hidden = false; this.el.style.opacity = this.fade.toFixed(3); this.settle(v); this.opened(); }
      // İlk karesinde kapanan sayfanın solacak bir şeyi yoktur.
      else if (this.fade === 0) this.el.hidden = true;
    }
    if (!on && this.fade === 0) return;
    this.age += dt;
    const previous = this.fade;
    this.fade = approach(this.fade, on ? 1 : 0, dt, FADE);
    if (!on && !this.fade) this.el.hidden = true;
    if (previous !== this.fade) this.el.style.opacity = this.fade.toFixed(3);
    // Başlık tek katman olarak solar. Büyük harflerin toz maskesini çıkışta yeniden çizme.
    if (!on && this.screen === 'title') {
      if (!this.fade) for (const { text } of this.texts) text.restart();
      return;
    }
    for (const { text, delay } of this.texts) { text.shown = on && this.age >= delay; text.update(dt); }
    if (on) this.tick(dt, v);
  }
  private settle(v: View): void { if (this.stale) { this.stale = false; this.compose(v); } }
}

/** Dünyayı kapatmadan karartan geniş fırça darbeleri. `cover` 0..1 yoğunluk, u ve v 0..1. */
export function wash(c: CanvasRenderingContext2D, w: number, height: number, seed: number, cover: (u: number, v: number) => number): void {
  const next = sequence(seed), rows = 26, thick = height / rows;
  for (let i = 0; i < rows * 14; i++) {
    const v = (i % rows + next()) / rows, u = next() * 1.1 - 0.05, a = cover(u, v);
    if (a <= 0.01) continue;
    const reach = w * (0.1 + next() * 0.16), tilt = (next() - 0.5) * thick;
    pen.line(u * w - reach, v * height, u * w + reach, v * height + tilt, thick * (1.7 + next() * 1.8), i, 5);
    pen.ink(c, SHADE, a * 0.19, 0);
  }
}
