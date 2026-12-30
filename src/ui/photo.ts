/** Fotoğraf modu: arayüz çekilir, altta yalnız odak ve ışık kalır. */
import { GAME } from '../config';
import type { Shell } from '.';
import { h } from './ink';
import { TEXT } from './metin';
import { Page } from './page';
import { slider } from './settings';

const FOCUS = 0.5, LIGHT = 0.5;

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob), a = h('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** `ad-parça-2025-06-14.png` */
export const fileName = (part: string, date: Date): string => `${GAME.name.toLowerCase()}-${part}-${date.toISOString().slice(0, 10)}.png`;

export class PhotoScreen extends Page {
  private focus = FOCUS; private light = LIGHT;

  constructor(shell: Shell) {
    super(shell, 'photo');
    const { text, model: { actions } } = shell, bar = this.write(h('div', 'bar', '', this.el), 0.1);
    const send = (): void => actions.photo(this.focus, this.light);
    const control = (key: string, name: string, value: number, set: (v: number) => void): void => {
      const row = h('div', 'row', '', bar); h('span', 'label', name, row); slider(row, key, name, value, (v) => { set(v); send(); });
    };
    control('focus', text(TEXT.focus), FOCUS, (v) => { this.focus = v; });
    control('light', text(TEXT.light), LIGHT, (v) => { this.light = v; });
    const row = h('div', 'row', '', bar), save = h('button', '', text(TEXT.save), row), back = h('button', '', text(TEXT.back), row);
    save.dataset.key = 'save'; back.dataset.key = 'back'; back.onclick = shell.back;
    save.onclick = async () => { shell.ctx.audio.play('ui_photo'); download(await actions.capture(), fileName('foto', new Date())); };
  }
  protected compose(): void {}
  protected override opened(): void { this.shell.model.actions.photo(this.focus, this.light); }
}
