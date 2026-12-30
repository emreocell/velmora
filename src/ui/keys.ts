/** Metindeki tuş yerleri (`{{key:interact}}`) tebeşirle çevrilmiş tuşa döner. Dokunmatikte tuş yoktur, cümle onsuz da anlaşılır. */
import { namesIn } from '../core/keyNames';
import type { UiModel } from '.';
import { h } from './ink';

const KEY = / ?\{\{key:([a-z ]+)\}\}/;

/** Cümle ve tuş parçaları sırayla; tek sıradakiler işlerin adıdır. */
export const splitKeys = (text: string): string[] => text.split(KEY);
export const withoutKeys = (text: string): string => splitKeys(text).filter((_, i) => i % 2 === 0).join('').trimStart();

export function writeKeys(el: HTMLElement, text: string, { touch, settings: { lang } }: Pick<UiModel, 'touch' | 'settings'>): void {
  if (touch) { el.textContent = withoutKeys(text); return; }
  el.replaceChildren();
  splitKeys(text).forEach((part, i) => {
    if (i % 2 === 0) { if (part) el.append(part); return; }
    for (const name of namesIn(part, lang)) { if (el.firstChild) el.append('\u00A0'); h('kbd', '', name, el); }
  });
}
