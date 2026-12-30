import { Group, Mesh, Scene } from 'three';
import { expect, test, vi } from 'vitest';
import { reveal } from '../fx/warm';
import { frame, only } from './warmup';

test('gizli sahne ve at aynı karede ekran kartına yük bindirmez', async () => {
  vi.useFakeTimers();
  const frames: FrameRequestCallback[] = [], done: string[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const draw = async (): Promise<void> => {
    for (const cb of frames.splice(0)) cb(performance.now());
    await vi.advanceTimersByTimeAsync(1);
  };
  try {
    const scene = frame().then(() => done.push('sahne')), mount = frame().then(() => done.push('at'));
    await draw();
    expect(done).toEqual(['sahne']);
    await draw();
    await Promise.all([scene, mount]);
    expect(done).toEqual(['sahne', 'at']);
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

/** Yerleşim örnekleri sahnedeki ağın kendisidir; hazırlık kökü sahneye eklenince ağ iki kez gezilir. */
function twice(): { scene: Scene; house: Mesh; root: Group } {
  const scene = new Scene(), house = new Mesh(), root = new Group();
  scene.add(house); root.children.push(house); scene.add(root);
  return { scene, house, root };
}

test('hazırlıkta iki kez gezilen ağ yine görünür kalır', () => {
  const { scene, house } = twice();
  only(scene, new Set())();
  expect(house.layers.mask).toBe(1);
});

test('gizli duran ağ hazırlıktan sonra yine gizlidir', () => {
  const { scene, house, root } = twice();
  house.visible = false;
  reveal(scene)(); reveal(root)();
  expect(house.visible).toBe(false);
});
