import { LOD, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DT, flatland } from '../../../src/creatures/koruyucu/testkit';
import { Sentinel } from '../../../src/creatures/sentinel';

async function arena(candidate: boolean) {
  const { ctx, puppet } = flatland();
  const boss = new Sentinel();
  puppet(new Vector3(0, 0, -11));
  const loadModel = (url: string) => ctx.loadModel(url)
  await boss.init(candidate ? Object.create(ctx, { loadModel: { value: loadModel } }) : ctx);
  return boss;
}

it('iki uzaklıkta aynı iskeletle çizer, tüm hamlelerde bileklerle çanın konumlarını korur', async () => {
  const before = await arena(false), after = await arena(true);
  try {
    const lod = after.group.getObjectByProperty('isLOD', true) as LOD;
    const camera = new PerspectiveCamera();
    for (const [i, distance] of [25, 80, 50].entries()) {
      camera.position.z = distance;
      camera.updateMatrixWorld();
      lod.update(camera);
      expect(lod.getCurrentLevel()).toBe(i % 2);
    }
    for (const move of after.moves) {
      for (const boss of [before, after]) {
        boss.freed = !!move.phase;
        boss.reset();
        boss.play(move.name);
      }
      for (let j = 0; j < (move.lead + move.recovery) / DT; j++) {
        before.update(DT);
        after.update(DT);
        for (let i = 0; i < 3; i++) {
          expect(after.weakPoints[i]!.distanceTo(before.weakPoints[i]!), move.name).toBeLessThan(1e-6);
        }
      }
    }
  } finally {
    before.dispose();
    after.dispose();
  }
});
