/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, it } from 'vitest';
import { Skeleton } from '../hero/skeleton';
import { Hooves } from './hooves';
import { Rider } from './rider';
import { Sway } from './sway';

it('kamera basışta vurur, evre sarınca veya klip değişince çift vurmaz', () => {
  const hooves = new Hooves(), sway = new Sway();
  const local = new Float64Array(4).fill(-0.05);
  let count = 0;
  const tick = (clip: string) => {
    hooves.update(clip, local, b => { count++; sway.strike(b, 1); });
    sway.update(1 / 60, 1, 0, 33);
  };
  tick('dortnal'); local[3] = 0.02; tick('tamhiz');
  expect(sway.y).toBeLessThan(0);
  tick('tamhiz'); local[3] = -0.4; tick('tamhiz');
  expect(count).toBe(1);
  tick('kalkis'); local[3] = 0.01; tick('tamhiz');
  expect(count).toBe(1);
});

it('eyer yükselince kalça darbeyi geriye alır, bilek dizgini takip eder', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(new Uint8Array(readFileSync('public/models/kahraman2/bas.glb')).buffer, '');
  const rider = new Rider(scene), body = new Skeleton(scene);
  const hand = new Vector3(-0.06, 1.02, -0.42);
  rider.saddle = { share: 1, seat: new Vector3(), reins: [hand, new Vector3(0.06, 1.02, -0.42)],
    stirrups: [new Vector3(-0.29, 0.1, -0.14), new Vector3(0.29, 0.1, -0.14)], roll: 0, yaw: 0, pitch: 0, twist: 0, bounce: 0, rush: 1 };
  const wrist = scene.getObjectByName('wrist_l')!;
  body.keep(); rider.apply(body);
  const was = body.bone.hips.position.clone(), before = wrist.getWorldPosition(new Vector3());
  body.release(); hand.x -= 0.025; rider.saddle.bounce = 0.08; rider.apply(body);
  const hips = body.bone.hips.position;
  expect(hips.z - was.z).toBeGreaterThan(0.01);
  expect(hips.y).toBeLessThan(was.y);
  expect(wrist.getWorldPosition(new Vector3()).x - before.x).toBeCloseTo(-0.025, 2);
});
