import { Group, PerspectiveCamera, Scene } from 'three';
import { expect, it, vi } from 'vitest';
import type { Combatant, GameContext } from '../contracts';
import type { HeroBody } from '../player/figure';
import { CoopClient } from './client';
import { Mates } from './mates';

it('gizli yoldaşın iskeletini sahne gezmez, dönüşte kumaş bir kez yerleşir', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(60, 1, .1, 100);
  const ctx = { scene, camera, quality: 'high', combat: { register: () => () => {} }, atmosphere: { wind: { x: 0, z: 1, strength: 1 } } } as unknown as GameContext;
  const mates = new Mates(ctx, new CoopClient(), [], {} as Combatant);
  const puppet = mates.at(1).puppet, object = new Group(), bone = new Group();
  object.add(bone);
  const visit = vi.spyOn(bone, 'updateMatrixWorld'), settle = vi.fn(), update = vi.fn();
  puppet.show(true);
  puppet.wear({ object, settle, update, dispose() {} } as unknown as HeroBody);
  settle.mockClear();
  const draw = (z: number): void => {
    puppet.position.z = z;
    mates.draw(1 / 60, 1);
    scene.updateMatrixWorld();
  };
  draw(12); draw(13);
  expect(object.visible).toBe(false);
  expect(update).not.toHaveBeenCalled();
  expect(visit).not.toHaveBeenCalled();
  draw(-5); draw(-5);
  expect(settle).toHaveBeenCalledOnce();
  expect(visit).toHaveBeenCalledTimes(2);
  expect(update).toHaveBeenCalledTimes(2);
  // Kamera arkasında yakın gölge korunur.
  draw(4);
  expect(object.visible).toBe(true);
  expect(object.parent).toBe(scene);
  mates.dispose();
});
