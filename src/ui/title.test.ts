import { expect, it, vi } from 'vitest';
import type { Shell, View } from '.';
import { TitleScreen } from './title';
import { Nav } from './nav';

it('menü yüklenirken de odak alır', () => {
  const model = { screen: 'title', loading: 0 };
  const root = { addEventListener() {}, querySelectorAll: vi.fn(() => []) };
  vi.stubGlobal('addEventListener', vi.fn());
  try {
    const nav = new Nav({ root, model } as unknown as Shell);
    nav.enter();
    nav.update(0);
    expect(root.querySelectorAll).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});

/** Sayfanın dokunduğu kadar DOM: sınıf listesi gerçek, gerisi yutulur. */
const quiet = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : quiet()), apply: () => quiet(), set: () => true });
class Part {
  hidden = false; inert = false; textContent = ''; onclick = (): void => {}; dataset: Record<string, string> = {}; style = { setProperty() {} }; offsetTop = 0; clientHeight = 0; offsetWidth = 0; offsetHeight = 0; alt = ''; src = ''; decoding = '';
  private readonly names = new Set<string>();
  readonly classList = { toggle: (n: string, on: boolean) => void (on ? this.names.add(n) : this.names.delete(n)), add: (...n: string[]) => n.forEach((x) => this.names.add(x)), contains: (n: string) => this.names.has(n) };
  append(): void {} setAttribute(): void {} getContext(): unknown { return quiet(); }
}

/** Ekranı sahte sayfada kurar; `go` geçilen ekranları toplar. */
function open(model: Record<string, unknown>): { title: TitleScreen; view: View; made: Part[]; button(key: string): Part; go: ReturnType<typeof vi.fn> } {
  const made: Part[] = [], go = vi.fn();
  vi.stubGlobal('document', { createElement: () => { const p = new Part(); made.push(p); return p; }, createElementNS: () => ({ setAttribute() {}, getTotalLength: () => 10, getPointAtLength: () => ({ x: 0, y: 0 }) }) });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '10px', paddingTop: '0px' }));
  vi.stubGlobal('Path2D', class { constructor() { return quiet() as object; } });
  const title = new TitleScreen({ model, text: (t: { tr: string }) => t.tr, root: new Part(), go, apply() {} } as unknown as Shell);
  return { title, view: { w: 800, h: 600 } as View, made, go, button: (key) => made.find((p) => p.dataset.key === key)! };
}

it('yüklenirken basılan seçim sahne hazır olunca bir kez çalışır', () => {
  const start = vi.fn(), model = { screen: 'title', hasSave: true, loading: 0.2, settings: { lang: 'tr', reducedMotion: true }, actions: { start } }, { title, view, button, go, made } = open(model);
  try {
    title.update(0.1, view);
    expect(made.some((p) => p.inert)).toBe(false);
    button('resume').onclick();
    title.update(0.1, view);
    expect(go).not.toHaveBeenCalled();
    model.loading = 1;
    title.update(0.1, view); title.update(0.1, view);
    expect(go.mock.calls).toEqual([['play']]);
    expect(start).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it('kayıt varken baştan başlamak bir kez daha sorar, yüklenirken de', () => {
  const start = vi.fn(), model = { screen: 'title', hasSave: true, loading: 0.2, settings: { lang: 'tr', reducedMotion: true }, actions: { start } }, { title, view, button, go } = open(model);
  try {
    title.update(0.1, view);
    button('over').onclick(); model.loading = 1; title.update(0.1, view);
    expect(go).not.toHaveBeenCalled();
    button('over').onclick();
    expect(start).toHaveBeenCalledOnce(); expect(go.mock.calls).toEqual([['play']]);
  } finally { vi.unstubAllGlobals(); }
});

it('kayıt ekran açıldıktan sonra okunsa da sürdürme düğmesi gelir ve öne çıkar', () => {
  const model = { screen: 'title', hasSave: false, loading: 0, settings: { lang: 'tr', reducedMotion: true }, actions: {} }, { title, view, button, made } = open(model);
  title.update(0.1, view);
  expect(['resume', 'start', 'over'].map((key) => button(key).hidden)).toEqual([true, false, true]);
  model.hasSave = true;
  title.update(0.1, view);
  expect(['resume', 'start', 'over'].map((key) => button(key).hidden)).toEqual([false, true, false]);
  model.loading = 1;
  title.update(2, view);
  const name = made.find((p) => p.textContent && !p.dataset.key)!;
  model.screen = 'play';
  title.update(0.1, view);
  expect(name.classList.contains('writing')).toBe(false);
  expect(name.classList.contains('leaving')).toBe(false);
  title.update(1, view);
  expect(title.el.hidden).toBe(true);
  expect(name.classList.contains('writing')).toBe(true);
  model.screen = 'title';
  title.update(2, view);
  expect(name.classList.contains('writing')).toBe(false);
  vi.unstubAllGlobals();
});
