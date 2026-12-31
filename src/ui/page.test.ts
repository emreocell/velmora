import { expect, it, vi } from 'vitest';
import type { Screen, Shell, View } from '.';
import { Page } from './page';

class Blank extends Page { protected compose(): void {} }

it('açıldığı ilk karede kapanan sayfa ekranda kalmaz', () => {
  const el = { hidden: false, className: '', textContent: '', style: { opacity: '' }, append() {} };
  vi.stubGlobal('document', { createElement: () => el });
  try {
    const model = { screen: 'kapi' }, page = new Blank({ model, root: el } as unknown as Shell, 'kapi' as Screen), view = {} as View;
    page.update(0, view);
    expect(el.hidden).toBe(false); expect(Number(el.style.opacity)).toBe(0); expect(el.style.opacity).not.toBe('');
    model.screen = 'play'; page.update(0.02, view);
    expect(el.hidden).toBe(true);
    model.screen = 'kapi'; page.update(1, view);
    expect(el.hidden).toBe(false); expect(Number(el.style.opacity)).toBe(1);
  } finally { vi.unstubAllGlobals(); }
});
