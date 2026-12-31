import { beforeAll, expect, it } from 'vitest';
import { FILES, readData } from '../world/layout/testWorld';
import { scan } from './cakisma';

let report: Awaited<ReturnType<typeof scan>>;
beforeAll(async () => {
  report = await scan(readData(FILES[0]), readData(FILES[1]));
}, 20_000);

it('tam dünya taramasında yüksek güvenli çakışma yoktur', () => {
  for (const count of Object.values(report.counts)) expect(count).toBeGreaterThan(0);
  expect(report.findings.filter((f) => f.confidence === 'yüksek')).toEqual([]);
});

it('yerleşimlerde açıklanmamış orta güvenli çakışma yoktur', () => {
  expect(report.findings.filter((f) => f.confidence === 'orta')).toEqual([]);
});

it('çan kayasındaki ev ve duvar kayalığın dışındadır', () => {
  const hits = report.findings.filter((f) => f.b === 'kayalık' && /^koy3?\//.test(f.a) &&
    Math.hypot(f.x + 604, f.z - 226) < 16);
  expect(hits).toEqual([]);
});

it('bilinen birleşimler gerekçeleriyle ayrı raporlanır', () => {
  expect(report.known).toHaveLength(16);
  for (const f of report.known) {
    expect(f.confidence).toBe('orta');
    expect(f.reason).toBeTruthy();
  }
});
