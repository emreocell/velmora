import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Combatant } from '../contracts';
import { cutaway } from '../render/cutaway';
import { CameraRig, type CameraSubject, type CameraWorld } from './camera';
import { Sightline, type Surfaces } from './sightline';
import { CAMERA as C } from './tuning';

const DT = 1 / 60, FAR = C.walk.distance;
/** Kahraman kuzeye bakar; kamera +z'dedir. `solid` katının, `shade` görünen yapının kahramandan uzaklığı. */
const stage = (foe?: Combatant): { solid: number; shade: number; seconds(s: number): number[] } => {
  const surfaces: Surfaces = { narrow: () => {}, reach: (_, __, max) => Math.min(max, it.shade) }, rig = new CameraRig(), camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100);
  const s: CameraSubject = { position: new Vector3(), velocity: new Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 0, riding: false, moving: false };
  const world: CameraWorld = { heightAt: () => 0, sweep: (_, dir, max) => (dir.z > 0.5 ? Math.min(max, it.solid) : max), slope: (_, __, max) => max, line: new Sightline(() => ({ next: () => ({ done: true, value: surfaces }) })) };
  const it = { solid: Infinity, shade: Infinity, seconds: (t: number): number[] => Array.from({ length: Math.round(t / DT) }, () => {
    if (foe) rig.focus(foe);
    rig.update(DT, s, world, camera, 0); expect(cutaway.eye.value.distanceTo(camera.position)).toBeLessThan(1e-6);
    return (rig as unknown as { reach: number }).reach;
  }) };
  rig.snap(s);
  return it;
};
const step = (arms: number[]): number => Math.max(...arms.slice(1).map((v, i) => Math.abs(v - arms[i]!)));

describe('omuz kamerasının kolu', () => {
  it('arkada beliren duvarda ve duvar kalkınca kare başına sınırlı değişir', () => {
    const it = stage(), arms = it.seconds(0.5); it.solid = 0.9; arms.push(...it.seconds(1)); expect(arms.at(-1)).toBeLessThan(1);
    it.solid = Infinity; arms.push(...it.seconds(3)); expect(arms.at(-1)).toBeGreaterThan(FAR - 0.1); expect(step(arms)).toBeLessThanOrEqual(C.haste * DT + 1e-6);
  });
  it('geçip giden direk kolu oynatmaz, örtüp kalan saçağın altına girer', () => {
    const it = stage(); it.seconds(0.5); it.shade = 2.4; expect(Math.min(...it.seconds(C.cover.wait - 0.05))).toBeGreaterThan(FAR - 0.01);
    it.shade = Infinity; expect(Math.min(...it.seconds(0.5))).toBeGreaterThan(FAR - 0.01);
    it.shade = 2.4; expect(it.seconds(1).at(-1)).toBeLessThan(2.4); it.shade = 0.7; expect(it.seconds(1).at(-1)).toBeCloseTo(C.cover.least, 1);
  });
  it('dev dövüşünde tavanın altında kol `low` metreye iner, açılınca uzar', () => {
    const foe = { alive: true, height: 14, radius: 3, position: new Vector3(0, 0, -14) } as unknown as Combatant, it = stage(foe);
    expect(it.seconds(6).at(-1)).toBeGreaterThan(C.giant.hold); it.shade = 1.5; const arms = it.seconds(2); expect(arms.at(-1)).toBeCloseTo(C.giant.low, 1); expect(step(arms)).toBeLessThanOrEqual(C.haste * DT + 1e-6);
    it.shade = Infinity; expect(it.seconds(4).at(-1)).toBeGreaterThan(C.giant.hold);
  });
});
