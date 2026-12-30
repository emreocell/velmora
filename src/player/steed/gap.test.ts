import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { STEP } from '../../core/loop';
import { Solids } from '../../core/solids';
import { Gallop } from './gallop';

function passage(gap: number, yaw: number, back = false) {
  const field = new Solids();
  for (const side of [-1, 1]) field.add({ x: side * (1 + gap / 2), z: -3, halfX: 1, halfZ: 3, bottom: -1, top: 6 });
  const horse = new Gallop({
    floorAt: () => 0, waterAt: () => -Infinity,
    pushOut: (p, v, radius = 0.62) => field.pushOut(p, v, radius, 1.7),
    sweep: (p, d, max, radius) => field.raycast(p, d, max, radius),
  }, { leap() {}, glide() {}, land() {} });
  horse.place(0, 0, back ? -3 : 4, yaw);
  const reins = { moveX: 0, moveY: back ? -1 : 1, yaw: 0, hurry: true, jump: false, jumpHeld: false };
  const probe = new Vector3(), zero = new Vector3();
  let deep = 0;
  for (let t = 0; t < 6; t += STEP) {
    horse.step(STEP, reins);
    field.pushOut(probe.copy(horse.pos), zero, 0.34, 1.62);
    deep = Math.max(deep, probe.distanceTo(horse.pos));
  }
  return { deep, x: horse.pos.x, z: horse.pos.z };
}

it.each([0.9, 1.1, 1.23, 1.26, 1.4])('%s m aralıkta biniciyi korur, sıkışınca geri çıkar', (gap) => {
  for (const yaw of [0, 0.25, -0.6, 0.6]) {
    const back = passage(gap, yaw, true);
    expect(back.deep).toBeLessThan(1e-5);
    expect(back.z).toBeGreaterThan(0);
    const forward = passage(gap, yaw);
    expect(forward.deep).toBeLessThan(1e-5);
    expect(forward.z).toBeLessThan(-6);
  }
});
