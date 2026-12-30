/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { AnimationMixer, SkinnedMesh, Vector3 } from 'three';
import { modelLoader } from '../../core/modelLoader';
import { expect, it } from 'vitest';
import { WALK_SPEED, attacks } from './encounter';
import { clips } from './view';

const bytes=readFileSync('public/models/nobetci/sentinel.glb');
const asset=await modelLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
const mesh=asset.scene.getObjectByName('Citadel') as SkinnedMesh;

it('GLB bütçeye uyar ve her üçgeni tek kemiğe bağlar',()=>{
  expect(bytes.length).toBeLessThanOrEqual(3_000_000);
  expect(Array.isArray(mesh.material)).toBe(false);
  expect(mesh.skeleton.bones.length).toBeLessThanOrEqual(60);
  const {index,attributes}=mesh.geometry;
  expect(index!.count/3).toBeLessThanOrEqual(45_000);
  let rigid=true;
  for(let i=0;i<index!.count;i++){
    const j=index!.getX(i);
    const first=index!.getX(i-i%3);
    if(attributes.skinWeight.getX(j)!==1 ||
        attributes.skinIndex.getX(j)!==attributes.skinIndex.getX(first)) rigid=false;
  }
  expect(rigid).toBe(true);
  for(const name of ['seam_wrist_l','seam_wrist_r','core_bell']){
    expect(mesh.skeleton.getBoneByName(name)).toBeDefined();
  }
});

it('dokuz klip ve saldırı süreleri mantıkla eşleşir',()=>{
  expect(asset.animations.map(a=>a.name).sort()).toEqual([...clips].sort());
  for(const [name,seconds] of Object.entries({awaken:5,kneel:2,walk:2,...Object.fromEntries(
    Object.entries(attacks).map(([key,a])=>[key,a.duration]))})){
    expect(asset.animations.find(a=>a.name===name)!.duration).toBeCloseTo(seconds);
  }
});

it('yürürken basılı ayak dünya konumunu korur',()=>{
  const mixer=new AnimationMixer(asset.scene);
  const walk=mixer.clipAction(asset.animations.find(a=>a.name==='walk')!).play();
  for(let side=0;side<2;side++){
    const foot=mesh.skeleton.getBoneByName(side?'foot_r':'foot_l')!;
    const plant=new Vector3();
    for(let i=0;i<60;i++){
      walk.time=side+i/60;
      mixer.update(0);
      const p=foot.getWorldPosition(new Vector3());
      p.z-=walk.time*WALK_SPEED;
      if(!i) plant.copy(p);
      expect(p.distanceTo(plant)).toBeLessThan(.01);
    }
  }
});
