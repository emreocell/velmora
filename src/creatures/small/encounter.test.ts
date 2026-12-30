/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { modelLoader } from '../../core/modelLoader';
import { expect, it, vi } from 'vitest';
import type { Combatant, Damage, GameContext } from '../../contracts';
import { Encounter, kinds, type Spawn } from './encounter';

function fixture(spawns:Spawn[],heightAt=(x:number,z:number)=>0){
  const player={position:new Vector3(),hit:vi.fn()};
  const emit=vi.fn();
  const ctx={
    terrain:{heightAt,waterAt:()=>-Infinity,normalAt:(_x:number,_z:number,out:Vector3)=>out.set(0,1,0)},
    combat:{query:(p:Vector3,r:number,_team:string,out:Combatant[])=>{
      out.length=0;
      if(p.distanceTo(player.position)<=r) out.push(player as unknown as Combatant);
      return out;
    }},
    atmosphere:{impulse:vi.fn()},events:{emit},
  } as unknown as GameContext;
  const fight=new Encounter(ctx,spawns,'test');
  const damage:Damage={amount:10,stagger:0,element:null,source:'player',weapon:'sword',
    point:new Vector3(),dir:new Vector3()};
  return {fight,player,emit,damage};
}

it('altı model boyalı, hareket maskeli ve birer MB altında',async()=>{
  for(const kind of kinds){
    const bytes=readFileSync('public/models/yaratik/'+kind+'.glb');
    expect(bytes.length).toBeLessThan(1_000_000);
    const {scene}=await modelLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
    const node=scene.getObjectByProperty('isMesh',true) as import('three').Mesh;
    const {color,uv,normal,position}=node.geometry.attributes;
    for(const attr of [color,uv,normal]) expect(attr.count).toBe(position.count);
    let core=false;
    for(let i=0;i<uv.count;i++) if(uv.getY(i)===2) core=true;
    expect(core,kind).toBe(true);
  }
});

it('20 yaratıkta hazırlık ve saldırı toplamı ikiyi geçmez, herkes sıra alır',()=>{
  const {fight}=fixture(Array.from({length:20},(_,i)=>({
    kind:kinds[i%6],x:4*Math.sin(i*.314),z:4*Math.cos(i*.314),
  })));
  const starts=new Map<string,number>();
  const attacks=new Set<string>();
  let max=0;
  for(let step=0;step<60*50;step++){
    fight.step(1/60);
    let busy=0;
    for(const u of fight.units){
      if(u.busy) busy++;
      if(u.state==='prepare' && u.elapsed===0) starts.set(u.id,step);
      if(u.state==='attack' && u.elapsed===0){
        attacks.add(u.id);
        expect(step-starts.get(u.id)!).toBeGreaterThanOrEqual(30);
      }
    }
    max=Math.max(busy,max);
  }
  expect(max).toBe(2);
  expect(attacks.size).toBe(20);
});

it('kilitlenen hedeften çıkmak hasarı önler, hazırlıkta sersemleme saldırıyı keser',()=>{
  const {fight,player,damage}=fixture([{kind:'ink-hound',x:0,z:2}]);
  const u=fight.units[0];
  for(let i=0;i<30;i++) fight.step(1/60);
  expect(u.state).toBe('prepare');
  player.position.x=4;
  for(let i=0;i<67;i++) fight.step(1/60);
  expect(u.exposed).toBe(true);
  expect(player.hit).not.toHaveBeenCalled();
  fight.reset();
  player.position.x=0;
  for(let i=0;i<30;i++) fight.step(1/60);
  u.hit({...damage,element:'fire'});
  for(let i=0;i<67;i++) fight.step(1/60);
  expect(player.hit).not.toHaveBeenCalled();
});

it('ayaz zırhı kırar ve ölüm olayı tek defa çıkar',()=>{
  const {fight,damage,emit}=fixture([{kind:'shell-back',x:0,z:2}]);
  const u=fight.units[0];
  u.hit(damage);
  expect(u.hp).toBeCloseTo(u.maxHp-3.4);
  u.hit({...damage,element:'frost'});
  expect(u.broken).toBeGreaterThan(1);
  const before=u.hp;
  u.hit(damage);
  expect(before-u.hp).toBeGreaterThan(10);
  for(let i=0;i<3;i++) u.hit({...damage,amount:999});
  expect(emit.mock.calls.filter(([event])=>event==='combat:death')).toHaveLength(1);
  expect(u.alive).toBe(false);
});

it('koşu ve atılma uçurumun önünde durur',()=>{
  for(const z of [6,2]){
    const {fight}=fixture([{kind:'ink-hound',x:0,z}],(_x,z)=>z<1.5?-9:0);
    for(let i=0;i<80;i++){
      fight.step(.05);
      expect(fight.units[0].position.z).toBeGreaterThanOrEqual(1.5);
    }
  }
});

it('her tür sabit hedefi bir kez vurup zayıf anına geçer',()=>{
  for(const kind of kinds){
    const {fight,player}=fixture([{kind,x:0,z:1.6}]);
    const unit=fight.units[0];
    for(let i=0;i<150 && !unit.exposed;i++) fight.step(1/60);
    expect(unit.exposed,kind).toBe(true);
    expect(player.hit,kind).toHaveBeenCalledTimes(1);
    expect(player.hit.mock.calls[0][0].amount).toBe(unit.spec.power);
  }
});

it('hedefsizken dolaşır ve sıfırlamadan sonra aynı adımları atar',()=>{
  const {fight,player}=fixture([{kind:'ink-hound',x:4,z:4}]);
  player.position.set(100,0,100);
  function snapshot(){
    for(let i=0;i<120;i++) fight.step(1/60);
    return fight.units[0].position.clone();
  }
  const before=snapshot();
  expect(fight.units[0].state).toBe('roam');
  expect(before.z).toBeGreaterThan(4);
  fight.reset();
  expect(snapshot()).toEqual(before);
});

it('donan yaratık çözülene dek yerinden oynamaz, vurmaz; sonra sersemleyip dövüşe döner',()=>{
  for(const kind of kinds){
    const {fight,player}=fixture([{kind,x:0,z:0}] as Spawn[]);
    const [unit]=fight.units, dt=1/60, frost=unit.spec.element==='frost';
    player.position.set(0,0,3);
    for(let t=0;t<.5;t+=dt) fight.step(dt);
    player.hit.mockClear();
    unit.freeze(3);
    expect(unit.frozen>0,kind).toBe(!frost);
    if(frost) continue;
    for(let t=0;t<.7;t+=dt) fight.step(dt); // uçan, önce alçalır
    const still=unit.position.clone();
    for(let t=0;t<2.1;t+=dt) fight.step(dt);
    expect(unit.position.distanceTo(still),kind).toBeLessThan(.02);
    expect(player.hit,kind).not.toHaveBeenCalled();
    for(let t=0;t<12&&!player.hit.mock.calls.length;t+=dt) fight.step(dt);
    expect(unit.frozen,kind).toBe(0);
    expect(player.hit,kind).toHaveBeenCalled();
  }
});
