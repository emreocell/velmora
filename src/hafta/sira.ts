import type { Lang } from '../contracts';
import type { Score } from './hat';
import { duration, WORDS } from './metin';

export function rankings(parent: HTMLElement, lang: Lang, rows?: Score[]): void {
  if (!rows?.length) {
    const p = document.createElement('p');
    p.textContent = (rows ? WORDS.empty : WORDS.offline)[lang];
    parent.replaceChildren(p); return;
  }
  const ol = document.createElement('ol');
  rows.forEach((row, i) => {
    const li = document.createElement('li'), rank = document.createElement('span'), name = document.createElement('bdi');
    rank.textContent = String(i + 1); name.textContent = row.name;
    li.append(rank, name, duration(row.ms)); ol.append(li);
  });
  parent.replaceChildren(ol);
}
