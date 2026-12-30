import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { STEP } from '../../core/loop';
import { Solids } from '../../core/solids';
import { CameraRig, type CameraSubject } from '../camera';

const PACE = 30, TRUNK = 0.4, START = 40;

/** Kuzeye dörtnal; at gövdeye çarpmadan yanından geçer. En kısa kol, gövdenin örttüğü kare ve kameranın en büyük yana adımı. */
const pass = (trees: readonly number[], saddle = 1): { arm: number; covered: number; step: number; end: number } => {
  const solids = new Solids(), rig = new CameraRig(), camera = new PerspectiveCamera(50, 16 / 9), to = new Vector3();
  trees.forEach((x, i) => solids.add({ x, z: -START - i * 25, bottom: -1, top: 8, radius: TRUNK }));
  const s: CameraSubject = { position: new Vector3(), velocity: new Vector3(0, 0, -PACE), yaw: 0, pitch: 0, roll: 0, speed: PACE, riding: false, moving: true, saddle };
  const world = { heightAt: () => 0, sweep: (from: Vector3, dir: Vector3, max: number, radius: number) => solids.raycast(from, dir, max, radius) };
  const out = { arm: Infinity, covered: 0, step: 0, end: 0 };
  rig.snap(s);
  let was = 0;
  for (let t = 0; t < 5; t += STEP) {
    s.position.z -= PACE * STEP; rig.update(STEP, s, world, camera, 0);
    to.copy(s.position).setY(1.4).sub(camera.position); const far = to.length();
    if (t > 1) { out.arm = Math.min(out.arm, far); out.step = Math.max(out.step, Math.abs(camera.position.x - was)); }
    if (solids.raycast(camera.position, to.divideScalar(far), far, 0) < far) out.covered++;
    was = camera.position.x;
  }
  out.end = camera.position.x;
  return out;
};

it('yandan geçen gövde kolu kısaltmaz, atı örtmez; kamera yumuşakça kayıp yerine döner', () => {
  const free = pass([]);
  for (const trees of [[1.4], [-1.4], [1.2, -1.2, 1.3], [0.9]]) {
    const seen = pass(trees);
    expect(seen.covered, `${trees}`).toBe(0); expect(seen.arm, `${trees}`).toBeGreaterThan(free.arm - 0.4);
    expect(seen.step, `${trees}`).toBeLessThan(0.12); expect(seen.end).toBeCloseTo(free.end, 1);
  }
});
it('yaya kameraya dokunmaz', () => { expect(pass([3, -3], 0).end).toBeCloseTo(pass([], 0).end, 3); });
