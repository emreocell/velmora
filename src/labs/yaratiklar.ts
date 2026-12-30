import * as T from 'three';
import type { Combatant, Damage, GameContext, Lab } from '../contracts';
import { kinds, SmallCreatures, type Kind, type Spawn } from '../creatures/small';

function clearing({scene,rng,terrain}:GameContext, horizon:boolean){
  const {range}=rng.fork('glade');
  const canvas=document.createElement('canvas');
  canvas.width=1600;
  canvas.height=900;
  const g=canvas.getContext('2d')!;
  const sky=g.createLinearGradient(0,0,0,390);
  sky.addColorStop(0,'#879abf');
  sky.addColorStop(.5,'#ffcca2');
  sky.addColorStop(1,'#fff4c7');
  g.fillStyle=sky;
  g.fillRect(0,0,1600,900);
  for(let i=0;i<600;i++){
    g.fillStyle=i%2?'#fff1b328':'#ffccaf2a';
    g.beginPath();
    g.ellipse(range(0,1600),range(0,256),range(10,144),range(3,15),-.06,0,7);
    g.fill();
  }
  for(let j=0;j<4;j++){
    g.fillStyle=['#aa94a7','#797e9a','#536e7c','#384d63'][j];
    let noise=0;
    for(let x=0;x<1600;x++){
      noise=.96*noise+range(-3,3);
      const y=99+57*j+noise+Math.sin(x*.009+j*4)*45+Math.sin(x*.023)*16;
      g.fillRect(x,y,1,900);
      if(j>1 && range(0,1)<.28){
        const h=range(12,88);
        for(let k=0;k<h;k+=2){
          const w=k*range(.06,.16);
          g.fillRect(x-w,y-h+k,w*2,5);
        }
      }
    }
  }
  const sunlight=g.createRadialGradient(288,101,26,288,101,345);
  sunlight.addColorStop(0,'#fff5be');
  sunlight.addColorStop(.17,'#ffc66fb3');
  sunlight.addColorStop(1,'#fff09b00');
  g.fillStyle=sunlight;
  g.fillRect(0,0,700,450);
  const mist=g.createLinearGradient(0,30,0,360);
  mist.addColorStop(0,'#fff5c000');
  mist.addColorStop(1,'#ffdfb9');
  g.fillStyle=mist;
  g.fillRect(0,0,1600,900);
  scene.background=new T.CanvasTexture(canvas);
  scene.background.colorSpace=T.SRGBColorSpace;
  scene.fog=new T.Fog('#ffdfb9',14,66);
  const floor=horizon?new T.PlaneGeometry(144,144,96,96):new T.PlaneGeometry(144,144,72,72);
  floor.rotateX(-Math.PI/2);
  const pos=floor.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setY(i,terrain.heightAt(pos.getX(i),pos.getZ(i)));
  const ground=new T.MeshBasicMaterial({transparent:horizon});
  ground.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 soil;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsoil=position.xz;');
    shader.fragmentShader=`
      varying vec2 soil;
      float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      float noise(vec2 p){
        vec2 b=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+1.),f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      float n=noise(soil*.43)+.47*noise(soil*2.1)+.31*noise(soil*vec2(6.,13.));
      n+=.21*noise(soil*vec2(26.,62.));
      diffuseColor.rgb=mix(vec3(.065,.111,.106),vec3(.592,.402,.106),smoothstep(.47,1.6,n));
    `);
    if(horizon) shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=1.-smoothstep(28.,56.,vFogDepth);\n#include <opaque_fragment>');
  };
  const meadow=new T.Mesh(floor,ground);
  meadow.renderOrder=-1;
  scene.add(meadow);
  const straw=new T.BufferGeometry();
  straw.setAttribute('position',new T.Float32BufferAttribute([-.009,0,0,.009,0,0,.06,1,0],3));
  straw.setAttribute('color',new T.Float32BufferAttribute([.27,.35,.41,.52,.41,.27,1.3,1.22,1.04],3));
  const blades=new T.InstancedMesh(straw,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}),24500);
  const t=new T.Object3D(), c=new T.Color();
  for(let i=0;i<blades.count;){
    const x=range(-16,16), z=range(-7,15);
    const h=range(.063,.21)*(Math.abs(x)>6||z>4?3:1);
    for(let j=0;j<7;j++){
      t.position.set(x+range(-.079,.079),terrain.heightAt(x,z),z+range(-.079,.079));
      t.rotation.set(range(-.32,.32),0,range(-.32,.75));
      t.scale.set(1,h*range(.55,1.2),1);
      t.updateMatrix();
      blades.setMatrixAt(i,t.matrix);
      blades.setColorAt(i++,c.setHex(j%3?0xa4a03d:0xffcd63).multiplyScalar(range(.58,1.25)));
    }
  }
  scene.add(blades);
  const petals=new T.InstancedMesh(new T.CircleGeometry(.031,6),
    new T.MeshBasicMaterial({side:T.DoubleSide}),1200);
  const tip=new T.Vector3();
  for(let i=0;i<petals.count;){
    const tuft=7*Math.floor(range(0,blades.count/7));
    const color=range(0,1)<.5?0xffeda3:0xd99ca7;
    for(let j=0;j<5;j++){
      blades.getMatrixAt(tuft+j,t.matrix);
      tip.set(.06,1,0).applyMatrix4(t.matrix);
      t.position.copy(tip);
      t.rotation.set(range(.16,1.32),0,range(-1,1));
      t.scale.set(1,.67,1);
      t.updateMatrix();
      petals.setMatrixAt(i,t.matrix);
      petals.setColorAt(i++,c.setHex(color).multiplyScalar(range(.43,1.18)));
    }
  }
  scene.add(petals);
}

const lab:Lab={
  duration:12,
  async start({ctx,setView,query}){
    const view=query.get('view')??'sergi';
    const solo=kinds.includes(view as Kind), pack=view==='suru', distant=query.get('distance')==='25';
    const gallery=view==='sergi'&&!distant&&!query.has('bare');
    const spawns:Spawn[]=[];
    const elite=query.has('seckin');
    const total=pack?20:solo?1:6;
    for(let i=0;i<total;i++){
      const kind=solo?view as Kind:kinds[i%6];
      const a=i*Math.PI*.1, r=4+(i%3)*1.7;
      const x=gallery?(i-3)*10:solo?0:pack?r*Math.sin(a):distant?(2.5-i)*3.65:(1-i%3)*3.9;
      const z=gallery?0:solo?0:pack?r*Math.cos(a):distant?0:i<3?-2:2;
      spawns.push({kind,x,z,yaw:gallery?[1.28,-.61,-1.07,.36,1.29,-.82][i]:pack?a:solo?.61:i%2?.95:-1.02});
    }
    if(gallery){
      const canvas=document.createElement('canvas');
      canvas.width=1024;
      canvas.height=576;
      const g=canvas.getContext('2d')!;
      const rng=ctx.rng.fork('vellum');
      g.fillStyle='#efd4b4';
      g.fillRect(0,0,1024,576);
      for(let i=0;i<46000;i++){
        g.fillStyle=i%2?'#fff4d412':'#72362608';
        g.beginPath();
        const r=rng.range(.32,14);
        g.ellipse(rng.range(0,1024),rng.range(0,576),r,r*.26,rng.range(-1,.56),0,7);
        g.fill();
      }
      ctx.scene.background=new T.CanvasTexture(canvas);
      ctx.scene.background.colorSpace=T.SRGBColorSpace;
    }else if(!query.has('bare')) clearing(ctx,solo||distant);
    const group=new SmallCreatures(elite?[]:spawns,'small',elite?spawns.map(s=>s.kind):[]);
    group.exhibit=!pack;
    await group.init(ctx);
    if(elite) group.fight.units.forEach((u,i)=>u.settle(spawns[i].x,spawns[i].z,spawns[i].yaw??0));
    const player={
      team:'player',position:new T.Vector3(),id:'target',hp:999,maxHp:999,alive:pack,
      radius:.36,height:1.7,hit(){},
    } satisfies Combatant;
    ctx.combat.register(player);
    const unit=group.fight.units[0];
    const hit:Damage={source:'player',amount:4,element:unit.spec.weak,weapon:'staff',
      stagger:0,dir:new T.Vector3(0,0,1),point:unit.position};
    function camera(){
      if(solo){
        const center=unit.spec.hover+unit.height*.55;
        setView([0,center+(distant?2:.71),distant?-Math.sqrt(25**2-2**2):unit.spec.hover?-4.96:-4.38],[0,center,0],distant?49:36);
      } else if(pack) setView([3,10.4,-13],[0,1,-1.4],52);
      else if(distant) setView([0,3,-Math.sqrt(25**2-2**2)],[0,1,0],39);
      else setView([0,7.43,-10.7],[0,1.24,0],38);
    }
    camera();
    const home=ctx.camera.position.clone();
    let previous=0;
    function reset(){
      group.exhibit=!pack;
      group.reset();
      ctx.camera.position.copy(home);
      previous=0;
      player.alive=pack;
      player.position.set(0,0,0);
    }
    return {
      render:gallery?()=>{
        const {renderer,scene,camera}=ctx;
        const w=renderer.domElement.width/3,h=renderer.domElement.height/2;
        renderer.setScissorTest(true);
        for(let i=0;i<total;i++){
          const u=group.fight.units[i];
          const y=u.position.y+u.height*.49, back=u.size;
          const x=u.position.x+(i===2?-.43:i===0?.22:0);
          camera.position.set(x,y+(i===3?-.68:.47)*back,-5*back*(elite?1.22:1));
          camera.lookAt(x,y,0);
          const lens=camera as T.PerspectiveCamera;
          lens.aspect=w/h;
          lens.fov=i===2?27:i===4?33:i===0?34:31;
          lens.updateProjectionMatrix();
          const left=(i%3)*w,bottom=i<3?h:0;
          renderer.setScissor(left,bottom,w,h);
          renderer.setViewport(left,bottom,w,h);
          renderer.render(scene,camera);
        }
        renderer.setScissorTest(false);
        renderer.setViewport(0,0,w*3,h*2);
      }:undefined,
      reset,
      update(dt,t){
        if(solo){
          player.alive=t>=2 && t<6;
          group.exhibit=!player.alive;
          player.position.set(-.64,ctx.terrain.heightAt(-.64,-.93),-.93);
          if(previous<6 && t>=6){hit.amount=4;unit.hit(hit);}
          if(previous<9 && t>=9){hit.amount=200;unit.hit(hit);}
        } else if(pack){
          const x=2*Math.sin(t), z=1.3*Math.cos(t);
          player.position.set(x,ctx.terrain.heightAt(x,z),z);
        }
        previous=t;
        group.update(dt);
        if(solo){
          ctx.camera.position.copy(home);
          ctx.camera.position.x+=unit.position.x;
          ctx.camera.position.z+=unit.position.z;
          ctx.camera.position.y+=unit.spec.hover
            ?(unit.position.y-unit.spec.hover)*.82
            :unit.ground;
        }
      },
    };
  },
};
export default lab;
