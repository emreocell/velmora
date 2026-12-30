import { readFileSync, readdirSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { Plugin } from 'vite';
import { slots } from './silahlar';
import { Bosses } from './bosslar';
import type { Projector } from './film';

const pages = ['index.html', 'kaynaklar.html', '404.html', 'oyun.html'];
const read = (path: string): string => readFileSync(path, 'utf8');

it('ince silahların dokunma alanı dar sahnede bile 44 px kalır', () => {
  for (const wide of [220, 320, 350, 700]) {
    const gap = 12, widths = slots([24, 35, 186, 46], wide, gap);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(44);
    expect(widths.reduce((total, n) => total + n) + 3 * gap).toBeLessThanOrEqual(wide + 1e-6);
  }
});

it('ilk boss resmi çözülüp ekrana çıkmadan video açılmaz', async () => {
  let enter!: IntersectionObserverCallback, decoded!: () => void;
  const frames: FrameRequestCallback[] = [];
  const poster = { isConnected: true, decode: () => new Promise<void>((done) => { decoded = done; }) };
  const box = { append: vi.fn() }, zone = { querySelector: (q: string) => q === 'img' ? poster : box };
  const node = { setAttribute() {}, addEventListener() {}, dataset: {}, querySelectorAll: () => [], querySelector: (q: string) => q === '.zemin' ? zone : node };
  const add = vi.fn();
  vi.stubGlobal('IntersectionObserver', class { constructor(cb: IntersectionObserverCallback) { enter = cb; } observe() {} });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('document', { createElement: () => ({ addEventListener() {}, replaceChildren() {}, load() {} }) });
  try {
    new Bosses(node as unknown as HTMLElement, { add } as unknown as Projector, () => false, () => {});
    enter([{ isIntersecting: true } as IntersectionObserverEntry], { disconnect() {} } as IntersectionObserver);
    expect(add).not.toHaveBeenCalled();
    decoded(); await Promise.resolve(); await Promise.resolve();
    frames.shift()!(0);
    expect(add).not.toHaveBeenCalled();
    frames.shift()!(16);
    expect(add).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});

it.each(pages)('%s tek ana başlıkla başlar, başlık atlamaz, görsellerin alt niteliği vardır', (file) => {
  const page = read(file), heads = [...page.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
  expect(heads.filter((n) => n === 1)).toHaveLength(1);
  let previous = 0;
  for (const n of heads) { expect(n).toBeLessThanOrEqual(previous + 1); previous = n; }
  for (const [image] of page.matchAll(/<img\b[^>]*>/g)) expect(image).toMatch(/\balt="[^"]*"/);
});

it('oyun panelleri ikinci bir ana başlık eklemez', () => {
  for (const file of readdirSync('src/ui', { recursive: true, encoding: 'utf8' })) {
    if (file.endsWith('.ts') && !file.endsWith('.test.ts')) expect(read('src/ui/' + file), file).not.toMatch(/h\('h1'|<h1\b/);
  }
});

it('SITE_URL alt dizininde gerçek sayfa dönüşümü dil ve canonical bağlantılarını korur', async () => {
  const base = 'https://example.org/tanitim';
  vi.stubEnv('SITE_URL', base);
  try {
    const config = (await import('../../vite.config')).default({ mode: 'production', command: 'build' });
    const plugin = (config.plugins as Plugin[]).find((p) => p.name === 'words')!;
    const transform = plugin.transformIndexHtml as { handler(raw: string, ctx: { filename: string }): string };
    for (const [filename, path] of [['index.html', ''], ['kaynaklar.html', 'kaynaklar'], ['oyun.html', 'oyun']] as const) {
      const html = transform.handler(read(filename), { filename }), url = base + '/' + path;
      expect(html).toContain(`rel="canonical" href="${url}"`);
      if (path === 'oyun') continue;
      for (const lang of ['tr', 'en']) expect(html).toContain(`hreflang="${lang}" href="${url}?dil=${lang}"`);
      expect(html).toContain(`hreflang="x-default" href="${url}"`);
    }
  } finally { vi.unstubAllEnvs(); }
});
