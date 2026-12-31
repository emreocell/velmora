/** Afişin gösterildiği sayfa: solda afiş, sağda indirme ve dünyaya dönüş. */
import { GAME, fill } from '../config';
import type { Finale, Shell, View } from '.';
import { Sheet, h } from './ink';
import { TEXT } from './metin';
import { Page, wash } from './page';
import { download, fileName } from './photo';
import { POSTER_H, POSTER_W, type Portrait, drawPoster, stockPortrait } from './poster';

export class PosterScreen extends Page {
  private readonly back = new Sheet(this.el, 'wash');
  private readonly poster = h('canvas', 'sheet', '', this.el);
  private drawn: Finale | null = null;

  constructor(shell: Shell) {
    super(shell, 'poster');
    const { text } = shell, words = h('div', 'words', '', this.el);
    this.write(h('h2', 'display chalky screen-title', text(TEXT.posterTitle), words), 0.35);
    this.write(h('p', '', text(TEXT.posterHint), words), 0.6);
    const menu = this.write(h('nav', 'menu', '', words), 0.8), save = h('button', '', text(TEXT.posterSave), menu), leave = h('button', '', text(TEXT.freeRoam), menu);
    save.dataset.key = 'save'; leave.dataset.key = 'leave'; leave.onclick = shell.back;
    save.onclick = () => this.png((file) => download(file, file.name));
    // Dosya paylaşabilen aygıtta (çoğunlukla telefon) paylaşmak ilk düğmedir.
    if (navigator.canShare?.({ files: [new File([], 'a.png', { type: 'image/png' })] })) {
      const share = h('button', '', text(TEXT.posterShare)); menu.prepend(share); share.dataset.key = 'share';
      share.onclick = () => this.png((file) => { navigator.share({ files: [file] }).catch((e: Error) => { if (e.name !== 'AbortError') download(file, file.name); }); });
    }
    const author = this.write(h('a', 'author', fill('{{author}}'), words), 1);
    author.href = GAME.authorUrl; author.target = '_blank'; author.rel = 'noopener'; author.dataset.key = 'author';
  }

  protected compose(v: View): void {
    if (this.back.fit(v.w, v.h)) wash(this.back.clear(), v.w, v.h, 41, () => 0.72);
    const height = Math.min(v.narrow ? v.h * 0.6 : v.h * 0.92, ((v.narrow ? v.w - 40 : v.w * 0.46) * POSTER_H) / POSTER_W);
    this.poster.style.height = `${height}px`; this.poster.style.width = `${(height * POSTER_W) / POSTER_H}px`;
  }
  protected override opened(): void {
    const { model } = this.shell, { finale, portrait } = model;
    if (!finale || finale === this.drawn) return;
    this.drawn = finale; model.portrait = null;
    const print = (from: Portrait | null): void => drawPoster(this.poster, finale, model.settings.lang, from);
    print(portrait ?? null);
    if (!portrait) void stockPortrait().then((stock) => { if (stock && this.drawn === finale) print(stock); });
  }
  private png(use: (file: File) => void): void {
    this.poster.toBlob((blob) => { if (blob && this.drawn) use(new File([blob], fileName('afis', this.drawn.date), { type: 'image/png' })); }, 'image/png');
  }
}
