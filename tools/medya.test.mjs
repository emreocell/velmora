import { afterEach, expect, it, vi } from 'vitest';
import { Films } from '../src/app/film';
import { drawing, feed } from '../src/site/film';
import { Cinema } from '../src/site/sinema';
import { media, musicStream } from '../src/media';

class Element extends EventTarget {
  style = { setProperty() {} };
  classList = Object.assign(new Set(['dolu']), { remove: Set.prototype.delete });
  focus() {}
  querySelector() { return null; }
  getBoundingClientRect() { return { top: 0, left: 0, width: 1, height: 1 }; }
  animate() { return { finished: Promise.resolve() }; }
  getAnimations() { return []; }
  append() {}
  remove() {}
  removeAttribute() {}
  setAttribute() {}
  load() {}
  pause() {}
  play() { return Promise.resolve(); }
  replaceChildren(...children) {
    this.children = children;
    for (const child of children) child.parentNode = this;
  }
}

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('afiş sitede, iki video biçimi ve akan müzik aynı medya kökünde', () => {
  vi.stubGlobal('document', { createElement: () => new Element() });
  vi.stubGlobal('Audio', Element);
  const v = new Element(), back = vi.fn();
  feed(v, 'anime/test', back);
  const [first, last] = v.children;
  expect(first.src).toBe(media('site/anime/test.av1.mp4'));
  if (import.meta.env.MEDYA_URL) {
    expect(first.src).toMatch(/^https:\/\//);
    expect(v.crossOrigin).toBe('anonymous');
    expect(musicStream('audio/muzik/title.mp3').crossOrigin).toBe('anonymous');
  }
  expect(last.src).toBe(media('site/anime/test.mp4'));
  expect(musicStream('audio/muzik/title.mp3').src).toBe(media('audio/muzik/title.mp3'));
  expect(drawing({}, 'anime/test', '').src).toBe(import.meta.env.BASE_URL + 'site/anime/test.avif');
  expect(v.preload).toBe('auto');
  expect(first.onerror).toBeUndefined();
  last.onerror();
  expect(v.classList.has('dolu')).toBe(false);
  expect(back).toHaveBeenCalledOnce();
});

it('sinema yanıt gelmezse kapanır, sayfanın sesi ve afişi geri gelir', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('window', globalThis);
  const box = new Element(), video = new Element(), changed = vi.fn();
  box.querySelector = tag => tag === 'video' ? video : new Element();
  box.showModal = () => { box.open = true; };
  box.close = () => { box.open = false; };
  const from = Object.assign(new Element(), { src: 'poster.avif' });
  const cinema = new Cinema(box, () => true, changed);
  await cinema.open({ from, title: () => 'film', src: media('film/acilis.mp4') });
  expect(box.open).toBe(true);
  await vi.advanceTimersByTimeAsync(10000);
  expect(box.open).toBe(false);
  expect(video.poster).toBe(from.src);
  expect(changed.mock.calls).toEqual([[true], [false]]);
});

it.each(['error', 'timeout', 'waiting'])('film %s durumunda oyun tam bir kez sürer', (reason) => {
  vi.useFakeTimers();
  const video = new Element(), done = vi.fn(), doc = new EventTarget();
  doc.createElement = (tag) => tag === 'video' ? video : new Element();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('addEventListener', vi.fn());
  const films = new Films(new Element(), { read: () => [], write: vi.fn() }, () => ({ audio: { duck: vi.fn() }, lang: 'tr', volume: 1 }));
  films.opening(done);
  expect(films.playing).toBe(true);
  if (reason === 'waiting') {
    video.dispatchEvent(new Event('playing'));
    vi.advanceTimersByTime(5000);
    expect(done).not.toHaveBeenCalled();
  }
  if (reason !== 'timeout') video.dispatchEvent(new Event(reason));
  vi.advanceTimersByTime(5000);
  video.dispatchEvent(new Event('error'));
  expect(done).toHaveBeenCalledOnce();
  expect(films.playing).toBe(false);
});
