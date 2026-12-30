import { LOD, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { flatland } from '../koruyucu/testkit';
import { RootMother } from '.';

it('iki uzaklıkta aynı iskeletle çizer', async () => {
  const { ctx, puppet } = flatland(), boss = new RootMother();
  puppet(new Vector3(0, 0, -11));
  await boss.init(ctx);
  try {
    const lod = boss.group.getObjectByProperty('isLOD', true) as LOD, camera = new PerspectiveCamera();
    for (const { object } of lod.levels) {
      expect(object).toBeInstanceOf(SkinnedMesh);
      expect((object as SkinnedMesh).skeleton.bones).toHaveLength(25);
    }
    for (const [i, distance] of [25, 80, 50].entries()) {
      camera.position.z = distance;
      camera.updateMatrixWorld();
      lod.update(camera);
      expect(lod.getCurrentLevel()).toBe(i % 2);
    }
  } finally { boss.dispose(); }
});
