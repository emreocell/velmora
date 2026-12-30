import { BoxGeometry, Color, InstancedBufferAttribute, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Lanes, restoreTemplates, template } from './lanes';
import { GOLD, Sashes, sashSpec } from './brush/sash';

it('bir sonraki büyü kalıbın değerlerini ve özgün nesnelerini geri alır', () => {
  const at = new Vector3(1, 2, 3), tint = new Color(1, 0, 0);
  const a = template({ at, tint, heat: 1 });
  const b = template({ at, width: 2 });
  a.heat = 3;
  Object.assign(a, { at: new Vector3(), heat: 0 });
  b.at.setScalar(0);
  tint.setScalar(0);
  restoreTemplates();
  expect(a.at).toBe(at);
  expect(b.at.toArray()).toEqual([1, 2, 3]);
  expect(a.tint.toArray()).toEqual([1, 0, 0]);
  expect(a.heat).toBe(1);
  a.heat = 4;
  restoreTemplates();
  expect(a.heat).toBe(1);
});

it('şerit gecikmesini, arka katmanı ve havuzdan tekrar alınmayı izler', () => {
  const bands = new Sashes(GOLD, 3);
  const front = sashSpec({ delay: 1, draw: 0.25, hold: 0.5, fade: 0.25 });
  bands.add(front);
  bands.update(0.5);
  expect(bands.object.visible).toBe(false);
  bands.update(0.6);
  expect(bands.object.visible).toBe(true);
  expect(bands.object.children[0]!.visible).toBe(false);
  bands.add(sashSpec({ wrap: true }));
  bands.update(0.1);
  expect(bands.object.children[0]!.visible).toBe(true);
  bands.update(1);
  expect(bands.object.visible).toBe(false);
  bands.clear();
  bands.add(sashSpec({}));
  bands.update(0.1);
  expect(bands.object.visible).toBe(true);
  expect(bands.object.children[0]!.visible).toBe(false);
  bands.dispose();
});

it('halka başa sarınca yalnız yazılan iki ucu yükler', () => {
  const lanes = new Lanes(new BoxGeometry(), ['a'], 100), a = lanes.geometry.getAttribute('a') as InstancedBufferAttribute;
  const write = (n: number) => { for (let i = 0; i < n; i++) lanes.next(); lanes.flush(); return a.updateRanges.map((r) => [r.start / 4, r.count / 4]).sort((x, y) => x[0]! - y[0]!); };
  expect(write(96)).toEqual([[0, 96]]);
  a.clearUpdateRanges();
  expect(write(8)).toEqual([[0, 4], [96, 4]]);
  // Çizilmeden geçen adımın aralıkları yenisiyle birleşir, sayıları ikiyi aşmaz.
  expect(write(3)).toEqual([[0, 7], [96, 4]]);
  lanes.touch(50);
  lanes.flush();
  expect(a.updateRanges.length).toBeLessThanOrEqual(2);
  for (const i of [0, 6, 50, 96, 99]) expect(a.updateRanges.some((r) => i * 4 >= r.start && i * 4 < r.start + r.count)).toBe(true);
});
