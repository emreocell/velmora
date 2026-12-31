import { Scene } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameContext } from '../../contracts';
import { loadView } from './view';

it('ilk dokuda içteki darbe bir kez, köşedeki dört parça çizilir', async () => {
  let calls = 0, centres = 0, corners = 0;
  const paint = {
    scale() {}, stroke() {}, fill() {}, translate() {}, fillRect() {}, beginPath() {},
    ellipse(x: number, y: number) {
      if (x === 256 && y === 256) centres++;
      else if ((x === 1 || x === 513) && (y === 1 || y === 513)) corners++;
      else throw new Error('Tuval dışına çizildi');
    },
  };
  const rng = { next: () => 0, range: (min: number, max: number) => max === 512 ? (++calls <= 2 ? 1 : 256) : min };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
  vi.stubGlobal('Path2D', class {});
  try {
    const view = await loadView({ scene: new Scene(), quality: 'high', rng: { fork: () => rng } } as unknown as GameContext, []);
    view.dispose();
    expect(corners).toBe(4);
    expect(centres).toBe(calls / 2 - 1);
  } finally { vi.unstubAllGlobals(); }
});
