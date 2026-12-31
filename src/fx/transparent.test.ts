import { DoubleSide, Mesh, ShaderMaterial } from 'three';
import { expect, it } from 'vitest';
import { Glints } from './brush/glints';
import { AIR, GOLD, Sashes } from './brush/sash';
import { Strokes } from './strokes';

it('şeritler ve yıldızlar katmanlarını korur, çift yüz için program değiştirmez', () => {
  const parts = [new Sashes(GOLD, 2), new Sashes(AIR, 3), new Strokes(2), new Glints(2)];
  const orders: number[] = [], ribbons: ShaderMaterial[] = [];
  for (const part of parts) {
    part.object.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const m = o.material as ShaderMaterial;
      expect(m).toMatchObject({ transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
      orders.push(o.renderOrder);
      if (part instanceof Sashes) ribbons.push(m);
    });
  }
  expect(orders).toEqual([13, 17, 13, 17, 17, 19]);
  for (const m of ribbons) {
    expect(m.vertexShader).toBe(ribbons[0]!.vertexShader);
    expect(m.fragmentShader).toBe(ribbons[0]!.fragmentShader);
    expect(m.defines).toEqual(ribbons[0]!.defines);
  }
  for (const part of parts) part.dispose();
});
