import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, SkinnedMesh, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { GameContext } from '../../contracts';
import { NPCS } from '../../story/npcs';
import { createPerson, type PersonView } from './index';
import { activities, clips, routineClip } from './routines';

const folder = 'public/models/halk/';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function loadModel(path: string) {
  const bytes = readFileSync('public' + path);
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
}

describe('halk', () => {
  it('her günlük uğraşı iki dilde de aynı klibe bağlar', () => {
    const tasks = NPCS.flatMap(npc => npc.routine.map(r => r.doing));
    expect(tasks).toHaveLength(96);
    expect(activities.map(([tr, en]) => [tr, en]).sort()).toEqual(tasks.map(d => [d.tr, d.en]).sort());
    for (const task of tasks) expect(routineClip(task)).toBe(routineClip(task.en));
  });

  it('32 model tek iskelet düzenini ve iki ayrıntı bütçesini korur', async () => {
    const files = readdirSync(folder);
    expect(files.reduce((n,f) => n + statSync(folder + f).size, 0)).toBeLessThanOrEqual(6_000_000);
    const faces = new Set<number>();
    const joints = ['hips', 'spine', 'chest', 'neck', 'head', 'cape', 'hem', 'tail', 'tip', 'hair',
      ...['L', 'R'].flatMap(side => ['ear', 'arm', 'fore', 'hand', 'grip', 'leg', 'shin', 'foot'].map(b => b + side))];
    for (const npc of NPCS) {
      const root = await loadModel('/models/halk/' + npc.id + '.glb');
      for (const [level, limit] of [['near', 9000], ['far', 2000]] as const) {
        const mesh = root.getObjectByName(level) as SkinnedMesh;
        expect(mesh.skeleton.bones.map(b => b.name)).toEqual(joints);
        expect(mesh.geometry.groups).toHaveLength(0);
        expect(Array.isArray(mesh.material)).toBe(false);
        faces.add(mesh.userData.face);
        expect(mesh.geometry.index!.count / 3).toBeLessThanOrEqual(limit);
        expect(mesh.geometry.attributes.skinWeight.count).toBe(mesh.geometry.attributes.position.count);
      }
    }
    expect(faces.size).toBe(32);
  });

  it('erken bırakılan gövde geri gelmez, ortak atlas son kullanıcıya kadar kalır', async () => {
    const textures: Texture[] = [];
    const camera = new PerspectiveCamera();
    const ctx = { camera, quality: 'high', loadModel, loadTexture: async () => {
      const tex = new Texture();
      vi.spyOn(tex, 'dispose');
      textures.push(tex);
      return tex;
    } } as unknown as GameContext;
    const first = createPerson(NPCS[0], ctx), second = createPerson(NPCS[1], ctx);
    first.dispose();
    await Promise.all([first.ready, second.ready]);
    expect(first.object.children).toHaveLength(0);
    expect(textures).toHaveLength(2);
    for (const t of textures) expect(t.dispose).not.toHaveBeenCalled();
    const pose: PersonView = { position: new Vector3(), speed: 0, yaw: 0, talking: .5, time: 0, routine: NPCS[1].routine[0] };
    const near = second.object.getObjectByName('near') as SkinnedMesh;
    const far = second.object.getObjectByName('far') as SkinnedMesh;
    second.object.rotation.y = .78;
    for (const clip of clips) {
      pose.time += .03;
      pose.clip = clip;
      second.update(.03, pose);
      second.object.updateMatrixWorld();
      near.skeleton.update();
      expect(near.skeleton.boneMatrices!.every(Number.isFinite)).toBe(true);
      expect(near.visible && !far.visible).toBe(true);
    }
    camera.position.z = 32;
    second.update(.03, pose);
    expect(!near.visible && far.visible).toBe(true);
    expect(second.object.rotation.y).toBe(.78);
    second.dispose();
    second.dispose();
    await Promise.resolve();
    for (const t of textures) expect(t.dispose).toHaveBeenCalledTimes(1);
  });
});