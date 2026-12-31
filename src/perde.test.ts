import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KINDS } from './birlikte/protocol';
import { raiseCurtain } from './perde';

const page = readFileSync('oyun.html', 'utf8'), script = /<script>\/\* Perde[^]*?\*\/([^]*?)<\/script>/.exec(page)![1]!;
/** Sayfanın kendi betiği hangi resmi koyar? */
function poster(search: string, kept: Record<string, string> | null): string {
  const image = { src: '' }, storage = { getItem: (key: string) => { if (!kept) throw new Error('kapalı'); return kept[key] ?? null; } };
  new Function('document', 'location', 'localStorage', script)({ querySelector: () => image }, { search }, storage);
  return image.src;
}
const slices = (kisi: unknown): string => JSON.stringify({ v: 1, slices: { kisi } });

describe('perde resmi', () => {
  it('sayfaya ve kayıttaki seçime uyar', () => {
    expect(poster('', {})).toBe('img/perde/baslik.avif');
    expect(poster('?duello=ABCD', {})).toBe('img/perde/duello.avif');
    for (const kind of KINDS) expect(poster('?birlikte', { birlikte: slices({ kind }) })).toBe(`img/perde/birlikte-${kind}.avif`);
  });
  it('bozuk, yabancı ya da kapalı kayıtta ilk seçeneğe döner', () => {
    expect(poster('?birlikte', { birlikte: '{' })).toBe('img/perde/birlikte-frost-stag.avif');
    expect(poster('?birlikte', { birlikte: slices({ kind: '../x' }) })).toBe('img/perde/birlikte-frost-stag.avif');
    expect(poster('?birlikte', null)).toBe('img/perde/birlikte-frost-stag.avif');
  });
});

describe('perde filmi', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const stage = (saver = false) => {
    const film = { play: vi.fn(() => Promise.resolve()), pause: vi.fn(), removeAttribute: vi.fn(), load: vi.fn(), classList: { add: vi.fn() }, addEventListener: vi.fn(), src: '' };
    const root = { append: vi.fn(), remove: vi.fn(), querySelector: () => ({ getAttribute: () => 'img/perde/duello.avif' }) };
    vi.stubGlobal('document', { getElementById: () => root, createElement: () => film }); vi.stubGlobal('navigator', { connection: { saveData: saver } });
    return { film, root };
  };
  it('resmin filmini oynatır; sahne belirince ikisini de kaldırır', () => {
    vi.useFakeTimers(); const { film, root } = stage(), drop = raiseCurtain(false);
    expect(film.src).toMatch(/film\/perde-duello\.mp4$/); expect(film.play).toHaveBeenCalledOnce();
    drop(); expect(root.remove).not.toHaveBeenCalled();
    vi.runAllTimers(); expect(root.remove).toHaveBeenCalledOnce(); expect(film.pause).toHaveBeenCalledOnce();
  });
  it('hareket istemeyene ve verisini koruyana film indirmez', () => {
    const still = stage(); raiseCurtain(true); expect(still.root.append).not.toHaveBeenCalled();
    const saver = stage(true); raiseCurtain(false); expect(saver.root.append).not.toHaveBeenCalled();
  });
});
