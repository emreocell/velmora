import { Color, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { restoreTemplates, template } from './lanes';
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
