import { Group, Mesh, PointLight, Scene } from 'three';
import { expect, it } from 'vitest';
import type { GameContext } from '../contracts';
import type { Painter } from '../render';
import type { World } from './world';
import { Stage } from './stage';

it.each(['high', 'ultra'])('%s kalitede serpme öncesi beklemeye büyü eklenmez, arazi bir kez gönderilir', async (quality) => {
  const scene = new Scene(), queue: string[] = [], spells = new Group(), lamp = new PointLight();
  spells.name = 'spells'; spells.add(new PointLight(), new Mesh()); scene.add(spells);
  const homes = { async init() { scene.add(lamp); }, samples: () => new Group() };
  const parts = [
    { id: 'terrain', init() { const land = new Mesh(); land.name = 'arazi'; scene.add(land); } },
    { id: 'scatter', init() { queue.push('serpme'); } },
  ];
  const renderer = {
    extensions: { has: () => true },
    getRenderTarget() {}, setRenderTarget() {},
    compile(root: Group) {
      expect(scene.children).toContain(lamp);
      root.traverse((o) => { if (o.name === 'arazi') queue.push(o.name); if (o === spells.children[1]) queue.push('büyü'); });
    },
  };
  const stage = new Stage({ scene, renderer, quality } as unknown as GameContext, { waitForPrograms: async () => {} } as Painter, { homes, parts } as unknown as World, { gray: () => 0, seal: () => 1, patched: () => false });
  await stage.assemble([], () => {});
  expect(queue).toEqual(quality === 'ultra' ? ['arazi', 'serpme'] : ['arazi', 'büyü', 'serpme']);
});
