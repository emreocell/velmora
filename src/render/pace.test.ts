import { describe, expect, it } from 'vitest';
import { LEAST_SCALE, Pace } from './pace';
import { pickQuality } from './suggest';

/** `cost(scale)` ms süren kareleri `seconds` boyunca çizer; geçilen payları döner. */
const play = (pace: Pace, cost: (scale: number) => number, seconds: number): number[] => {
  const seen = [pace.scale];
  for (let t = 0; t < seconds * 1000;) { const ms = cost(pace.scale); t += ms; pace.sample(ms); if (pace.scale !== seen.at(-1)) seen.push(pace.scale); }
  return seen;
};
/** Piksel başına bedel, 60 Hz ekranda. */
const card = (full: number, fixed = 2) => (scale: number): number => Math.max(1000 / 60, fixed + full * scale * scale);

describe('uyarlanan çözünürlük', () => {
  it('rahat kartta hiç oynamaz', () => { expect(play(new Pace(), card(9), 60)).toEqual([1]); });

  it('ağır yükte hedefi tutan paya iner ve orada nabız gibi atmaz', () => {
    const pace = new Pace(), cost = card(22), seen = play(pace, cost, 120);
    expect(cost(pace.scale)).toBeLessThan(1000 / 60 * 1.12); expect(pace.scale).toBeGreaterThan(LEAST_SCALE);
    expect(seen.length).toBeLessThan(14);
  });

  it('sahne değişimindeki tek ağır pencereyi kalıcı yük saymaz', () => {
    const pace = new Pace();
    for (let i = 0; i < 5; i++) {
      play(pace, () => 30, 0.6);
      play(pace, () => 15, 1.2);
      expect(pace.scale).toBe(1);
    }
    play(pace, () => 30, 1.2);
    expect(pace.scale).toBeLessThan(1);
  });

  it('uykudan önceki yük dönüşteki kısa sıçramayla birleşmez', () => {
    const pace = new Pace();
    play(pace, () => 30, 0.6);
    pace.sample(1000);
    play(pace, () => 30, 0.6);
    expect(pace.scale).toBe(1);
  });

  it('yük geçince basamak basamak tam çözünürlüğe döner', () => {
    const pace = new Pace(); play(pace, card(22), 5);
    const seen = play(pace, card(9), 60);
    expect(pace.scale).toBe(1);
    for (let i = 1; i < seen.length; i++) expect(seen[i]! - seen[i - 1]!).toBeCloseTo(0.05);
  });

  it('sorun çözünürlük değilse resmi bulanık bırakmaz', () => {
    const pace = new Pace(); play(pace, () => 30, 10);
    expect(pace.scale).toBe(1);
  });

  it('sekme uykusu ve tek uzun kare payı değiştirmez', () => {
    const pace = new Pace();
    for (let i = 0; i < 300; i++) pace.sample(i % 40 ? 1000 / 60 : i % 80 ? 90 : 4000);
    expect(pace.scale).toBe(1);
  });

  it.each([60, 120, 144])('%i Hz ekranda 30 kare tavanını aşmaz', (hz) => {
    const pace = new Pace(); pace.cap = 30;
    let drawn = 0;
    for (let i = 0; i < hz * 4; i++) if (pace.due((i * 1000) / hz)) drawn++;
    expect(drawn / 4).toBeGreaterThan(27); expect(drawn / 4).toBeLessThan(31);
  });

  it('kapalıyken pay tam kalır', () => {
    const pace = new Pace();
    for (let i = 0; i < 400; i++) pace.due(i * 40);
    expect(pace.scale).toBe(1);
  });
});

describe('kalite önerisi', () => {
  const HD = 1920 * 1080 / 1e6;
  it('kart yavaşladıkça düzey düşer', () => {
    expect([1, 2.7, 5, 12].map((k) => pickQuality(k, HD, false).quality)).toEqual(['high', 'mid', 'low', 'low']);
  });
  it('yetişemeyen kart 30 kareye çekilir', () => { expect(pickQuality(1, HD, false).fps).toBe(60); expect(pickQuality(12, HD, false).fps).toBe(30); });
  it('telefon ısınacağı için daha tutumlu seçilir', () => {
    expect(pickQuality(1, HD, true).quality).toBe('mid'); expect(pickQuality(3, HD, true).quality).toBe('low');
    expect(pickQuality(5, HD, true).fps).toBe(30);
  });
});

const gpuWindows = (pace: Pace, windows: number, cost: number): void => {
  for (let i = 0; i < windows * 28; i++) pace.sample(20, cost);
};

it('bekleyen sorguların ardından tek GPU örneğiyle inmez', () => {
  const pace = new Pace();
  gpuWindows(pace, 3, 0);
  pace.sample(20, 35);
  expect(pace.scale).toBe(1);
  gpuWindows(pace, 1, 10);
  expect(pace.scale).toBe(1);
});

it('tam çözünürlükte kalıcı başarı sonraki sahnenin yükselişini geciktirmez', () => {
  const pace = new Pace();
  gpuWindows(pace, 1, 17);
  gpuWindows(pace, 10, 10);
  expect(pace.scale).toBe(1);
  gpuWindows(pace, 12, 16.5);
  gpuWindows(pace, 1, 17);
  expect(pace.scale).toBeCloseTo(.95);
  gpuWindows(pace, 10, 10);
  expect(pace.scale).toBe(1);
});

it('başarısız yükselişten sonra rahat sahnede her basamağı yeniden cezalandırmaz', () => {
  const pace = new Pace();
  gpuWindows(pace, 1, 26);
  gpuWindows(pace, 9, 12);
  gpuWindows(pace, 1, 17);
  gpuWindows(pace, 17, 10);
  expect(pace.scale).toBeCloseTo(.85);
  gpuWindows(pace, 20, 10);
  expect(pace.scale).toBe(1);
});
