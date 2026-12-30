/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { AnimationClip, AnimationMixer, Vector3, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { Heading } from './heading';
import { Skeleton } from './skeleton';

const LOWER = /^(hips|leg|shin|foot|toe|bag)/, DEG = 180 / Math.PI;
describe('gövdenin yönü', () => {
  let gltf: GLTF, model: Object3D;
  beforeAll(async () => {
    const load = (file: string): Promise<GLTF> => { const b = readFileSync(`public/models/kahraman2/${file}.glb`); return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''); };
    const [body, clips] = await Promise.all([load('bas'), load('klipler')]); gltf = clips; model = body.scene;
  });
  /** Bacaklar `low`, kollar gerili yay: yayın baktığı yön ve yükseliş, derece. */
  const aim = (low: string, pitch: number): { yaw: number; up: number } => {
    const mixer = new AnimationMixer(model), clip = (n: string): AnimationClip => gltf.animations.find((a) => a.name === n)!, draw = clip('bow_draw'), at = draw.duration * 0.9;
    for (const [n, lower] of [[low, true], ['bow_draw', false]] as const) { const c = clip(n), a = mixer.clipAction(new AnimationClip(n + lower, c.duration, c.tracks.filter((t) => LOWER.test(t.name) === lower))); a.play(); a.time = lower ? c.duration * 0.3 : at; }
    mixer.update(0); new Heading(gltf.animations).apply(10, new Skeleton(model), 'bow_draw', at, pitch, true);
    model.updateMatrixWorld(true);
    const v = new Vector3(0, 0, -1).transformDirection(model.getObjectByName('hand_l')!.matrixWorld); mixer.stopAllAction(); mixer.uncacheRoot(model);
    return { yaw: Math.atan2(-v.x, -v.z) * DEG, up: Math.asin(v.y) * DEG };
  };
  it('dururken, yürürken ve koşarken yay nişana bakar', () => { for (const low of ['idle', 'walk', 'run', 'bow_draw']) expect(Math.abs(aim(low, 0).yaw), low).toBeLessThan(6); });
  it('nişan kalkınca yay da kalkar', () => { for (const p of [-0.4, 0.4]) { const a = aim('idle', p); expect(a.up).toBeGreaterThan(p * DEG - 7); expect(a.up).toBeLessThan(p * DEG + 7); expect(Math.abs(a.yaw)).toBeLessThan(8); } });
});
