import { expect, it, vi } from 'vitest';
import type { Shell, View } from '.';
import { TitleScreen } from './title';

/** Sayfanın dokunduğu kadar DOM: sınıf listesi gerçek, gerisi yutulur. */
const quiet = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : quiet()), apply: () => quiet(), set: () => true });
class Part {
  hidden = false; inert = false; textContent = ''; onclick = (): void => {}; dataset: Record<string, string> = {}; style = { setProperty() {} }; offsetTop = 0; clientHeight = 0;
  private readonly names = new Set<string>();
  readonly classList = { toggle: (n: string, on: boolean) => void (on ? this.names.add(n) : this.names.delete(n)), add: (...n: string[]) => n.forEach((x) => this.names.add(x)), contains: (n: string) => this.names.has(n) };
  append(): void {} setAttribute(): void {} getContext(): unknown { return quiet(); }
}

it('kayıt ekran açıldıktan sonra okunsa da sürdürme düğmesi gelir ve öne çıkar', () => {
  const made: Part[] = [];
  vi.stubGlobal('document', { createElement: () => { const p = new Part(); made.push(p); return p; }, createElementNS: () => ({ setAttribute() {}, getTotalLength: () => 10, getPointAtLength: () => ({ x: 0, y: 0 }) }) });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '10px', paddingTop: '0px' }));
  vi.stubGlobal('Path2D', class { constructor() { return quiet() as object; } });
  const model = { screen: 'title', hasSave: false, loading: 0, settings: { lang: 'tr', reducedMotion: true }, actions: {} };
  const title = new TitleScreen({ model, text: (t: { tr: string }) => t.tr, root: new Part(), go() {}, apply() {} } as unknown as Shell), view = { w: 800, h: 600 } as View;
  const button = (key: string): Part => made.find((p) => p.dataset.key === key)!, big = (key: string): boolean => button(key).classList.contains('big');
  title.update(0.1, view);
  expect([button('resume').hidden, big('start')]).toEqual([true, true]);
  model.hasSave = true;
  title.update(0.1, view);
  expect([button('resume').hidden, big('resume'), big('start')]).toEqual([false, true, false]);
  vi.unstubAllGlobals();
});
