import { describe, expect, it } from 'vitest';
import { fill } from '../config';
import { DIALOGUE } from '../story/dialogue';
import { WORLD_HALF } from '../world/layout';
import { wrapLines } from './dialogue';
import { bearing, wrapAngle } from './horizon';
import { markVisited, newVisited } from './map';
import { HELD_SPELLS } from '../combat/spells/held';
import { GRAND_NAMES, SPELL_NAMES, TEXT, heldName } from './metin';
import { straighten } from './poster';
import { COMMAND_TEXT, KEY_TEXT, REFUSALS } from './settings/text';
import type { Localized } from '../contracts';
import { Bearings, reachText } from './waymark';

const LINE_CHARS = 52, LANGS = ['tr', 'en'] as const;

describe('konuşma satırları', () => {
  it('bütün hikâye satırları 52 harflik en çok iki satıra sığar', () => {
    for (const [id, lines] of Object.entries(DIALOGUE)) for (const { text } of lines) for (const lang of LANGS) {
      const rows = wrapLines(fill(text[lang]), LINE_CHARS);
      expect(rows.length, `${id} ${lang}`).toBeLessThanOrEqual(2);
      for (const row of rows) expect(row.length, row).toBeLessThanOrEqual(LINE_CHARS);
      expect(rows.join(' ')).toBe(fill(text[lang]));
    }
  });
  it('satır boylarını dengeler', () => {
    const [a, b] = wrapLines('Rüzgâr bugün batıdan esiyor ve değirmen yine dönmüyor', LINE_CHARS);
    expect(Math.abs(a!.length - b!.length)).toBeLessThan(12);
  });
});

describe('yön ve harita', () => {
  it('kuzey 0, doğu çeyrek tur; açı hep -π..π', () => {
    expect(bearing(0, -10)).toBeCloseTo(0);
    expect(bearing(10, 0)).toBeCloseTo(Math.PI / 2);
    expect(wrapAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2);
    expect(wrapAngle(-Math.PI * 7.5)).toBeCloseTo(Math.PI / 2);
  });
  it('yalnız çevreyi görülmüş sayar ve görüleni silmez', () => {
    const cells = newVisited(), seen = (): number => cells.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
    markVisited(cells, 0, 0);
    const first = seen();
    expect(first).toBeGreaterThan(50);
    expect(first).toBeLessThan(cells.length / 10);
    markVisited(cells, WORLD_HALF - 10, 10 - WORLD_HALF);
    expect(seen()).toBeGreaterThan(first);
    expect(cells[32 * 64 + 32]).toBe(255);
  });
});

describe('afiş mührü', () => {
  const line = Array.from({ length: 40 }, (_, i) => ({ x: i * 3, y: Math.sin(i / 5) * 20 }));
  it('çizgi nerede, ne büyüklükte ve hangi yönde çizilirse çizilsin aynı mührü verir', () => {
    const a = straighten(line), b = straighten(line.map(({ x, y }) => ({ x: 500 + (x - y) * 2, y: 90 + (x + y) * 2 })));
    expect(Math.min(...a.map((p) => p.u))).toBeCloseTo(0);
    expect(Math.max(...a.map((p) => p.u))).toBeCloseTo(1);
    a.forEach((p, i) => { expect(b[i]!.u).toBeCloseTo(p.u); expect(b[i]!.v).toBeCloseTo(p.v); });
  });
  it('tek noktada bölme hatası vermez', () => {
    for (const p of straighten([{ x: 4, y: 4 }, { x: 4, y: 4 }])) expect(Number.isFinite(p.u + p.v)).toBe(true);
  });
});

it('arayüz metinleri iki dilde de dolu', () => {
  const all = [...Object.values(TEXT), ...Object.values(GRAND_NAMES), ...Object.values(SPELL_NAMES).flatMap((s) => Object.values(s)), ...Object.values(COMMAND_TEXT).flat(), ...Object.values(KEY_TEXT), ...Object.values(REFUSALS)] as Localized[];
  for (const text of all) for (const lang of LANGS) expect(text[lang].trim()).not.toBe('');
});

it('arayüzdeki kademe adı çıkan büyünün adıdır; on iki üst yetenek ayrı ayrı adlıdır', () => {
  for (const { id, weapon, element, name } of HELD_SPELLS) expect(heldName(weapon, element!, id.endsWith('-2') ? 2 : 1)).toEqual(name);
  for (const lang of LANGS) expect(new Set(HELD_SPELLS.map((s) => s.name[lang])).size).toBe(HELD_SPELLS.length);
});

describe('hedef yıldızı', () => {
  const walk = (b: Bearings, seconds: number, from: number, speed: number, goal = { x: 0, z: 0 }): number => { let on = 0; for (let t = 0; t < seconds; t += 0.1) if (b.step(0.1, goal, from - speed * t, false)) on += 0.1; return on; };
  it('hedefe giden rahat bırakılır, dolanan yıldızı görür, sonra yıldız susar', () => {
    expect(walk(new Bearings(), 30, 400, 5)).toBe(0);
    const b = new Bearings(), first = walk(b, 16, 200, 0);
    expect(first).toBeGreaterThan(4); expect(first).toBeLessThan(8);
    expect(walk(b, 20, 200, 0)).toBe(0);
  });
  it('hedef değişince sayaç baştan başlar', () => { const b = new Bearings(); walk(b, 8, 200, 0); expect(walk(b, 5, 300, 0, { x: 90, z: 0 })).toBe(0); });
  it('uzaklık yakında tek tek, uzakta onar onar yazılır', () => { expect([reachText(42.4), reachText(137)]).toEqual(['42 m', '140 m']); });
});
