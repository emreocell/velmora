import { readFileSync, readdirSync } from 'node:fs';
import { parseSync, Visitor } from 'vite';
import { expect, it } from 'vitest';
import type { Quality } from '../contracts';
import { MAX_VOICES } from '../audio/voices';
import { MAX_CLOUDS } from '../render/cloudField';
import { pickQuality } from '../render/suggest';
import { AutoQuality, guessQuality } from './quality';

const levels: Record<Quality, true> = { low: true, mid: true, high: true, ultra: true };

it('Ultra yalnız elle seçilir, yük altında da seviye korunur', () => {
  for (const phone of [true, false]) {
    expect(guessQuality(phone, 128)).not.toBe('ultra');
    expect(pickQuality(0, 1, phone).quality).not.toBe('ultra');
  }
  const auto = new AutoQuality('ultra');
  for (let i = 0; i < 300; i++) auto.sample(70);
  expect(auto.quality).toBe('ultra');
  expect(auto.scale).toBeLessThan(1);
});

// Modül içindeki tabloları da kapsa. main.ts ve laboratuvarları tarayıcı olmadan çalıştırma.
it('dört basamak eksiksiz, Tam ayarının sayıları sabit', () => {
  expect(MAX_CLOUDS).toBe(12);
  expect(MAX_VOICES).toBe(32);
  const high: Record<string, string[]> = {};
  for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue;
    const source = readFileSync('src/' + file, 'utf8');
    if (!/\bmid\s*:/.test(source)) continue;
    const path = file.replaceAll('\\', '/').slice(0, -3);
    const visitor = new Visitor({
      VariableDeclarator(node) {
        if (path === 'render/cloudShafts' && node.id.type === 'Identifier' && node.id.name === 'ACROSS') {
          expect(node.init).toMatchObject({ value: 15 });
        }
      },
      ObjectExpression(node) {
        const props = node.properties.filter((p) => p.type === 'Property');
        const keys = props.map((p) => source.slice(p.key.start, p.key.end));
        if (!keys.includes('mid') || !keys.includes('low')) return;
        expect([...keys].sort(), path).toEqual(Object.keys(levels).sort());
        const value = props[keys.indexOf('high')]!.value;
        (high[path] ??= []).push(source.slice(value.start, value.end).replace(/\s/g, ''));
      },
    });
    visitor.visit(parseSync(file, source).program);
  }
  expect(high).toEqual({
    'audio/engine': ['MAX_VOICES'], 'combat/act': ['1'],
    'combat/spells/held/storm/bow': ['4'], 'combat/spells/held/storm/sword': ['23'],
    'combat/spells/held/wind/bow': ['150'], 'combat/spells/held/wind/staff': ['[120,30]'], 'combat/spells/held/wind/sword': ['156'],
    'core/assets': ['8'], 'core/quality': ['1000/60'], 'core/stage/grass': ['16000', '21000'], 'core/stage/index': ['4096'],
    'creatures/small/view': ['9'], 'game/standin/bloom': ['900'], 'game/standin/trace': ['7600'],
    'labs/gogun-hukmu': ['42000', '4200'], main: ['1.75'], 'olcum/frames': ['newHistogram()', '0'],
    'render/bendField': ['384'], 'render/cloudShafts': ['ACROSS**2'], 'render/cloudVolume': ['42', 'MAX_CLOUDS', '1'],
    'render/motes': ['1'], 'render/post': ['{samples:4,bloom:4,rays:true,brush:true}'], 'render/sky': ['0'], 'render/suggest': ['2.2'],
    'render/sunShadows': ['[20,70,240]', '[2048,2048,1024]'], 'ui/metin': ["t('Tam','Full')"],
    'world/ebb/litter': ['1700'], 'world/layout/currentsView': ['6'], 'world/people/index': ['22'],
    'world/settlements/houses': ['32', '2048'], 'world/settlements/index': ['260', '42'], 'world/settlements/view': ['16000'],
    'world/terrain/ground': ['1024', '4'], 'world/terrain/index': ['210'], 'world/terrain/quadtree': ['2048'],
    'world/vegetation/field': [[
      '[{range:[0,0,11,15],tile:5,perSquare:58,segments:7,look:\'stalk\',width:0.13,turn:1.6},',
      '{range:[10,15,42,54],tile:13,perSquare:10,segments:4,look:\'clump\',width:0.56,turn:1.1},',
      '{range:[40,54,165,215],tile:43,perSquare:1.9,segments:2,look:\'clump\',width:1.05,turn:0.7},',
      '{range:[0,0,48,66],tile:14,perSquare:4.4,segments:6,look:\'flower\',width:0.2,turn:0.9},',
      '{range:[0,0,62,92],tile:16,perSquare:2,segments:4,look:\'wild\',width:1,turn:0.6},]',
    ].join('')],
    'world/vegetation/rocks': ['30', '240'], 'world/vegetation/trees': ['80', '14', '256', '700'],
    'world/water/clouds': ['128', "'3.'"],
  });
});
