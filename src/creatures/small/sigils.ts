import * as T from 'three';
import type { GameContext } from '../../contracts';
import type { Creature } from './encounter';

const marks={
  fire:'M32 8 Q54 27 43 34 L50 28 Q59 49 32 55 Q8 51 14 29 L21 36 Q19 28 32 8 M32 33 Q20 48 32 51 Q43 47 32 33',
  frost:'M29 6H35V26L52 16L55 22L38 32L55 42L52 48L35 38V58H29V38L12 48L9 42L26 32L9 22L12 16L29 26Z',
  wind:'M7 27 Q17 27 32 21 Q53 10 54 24 Q54 35 42 30 Q52 18 36 26 Q22 35 7 27 M9 36 Q50 29 43 47 Q37 55 28 46 Q43 43 32 40Z',
  storm:'M36 6L13 36H28L24 58L51 25H35L44 6Z',
};
const order=Object.keys(marks) as (keyof typeof marks)[];

export function sigils(ctx:GameContext,units:Creature[]){
  const paper=document.createElement('canvas');
  paper.width=512;
  paper.height=128;
  const g=paper.getContext('2d')!;
  g.scale(2,2);
  g.lineWidth=5;
  g.lineJoin='round';
  g.strokeStyle='#302644';
  for(const key of order){
    const line=new Path2D(marks[key]);
    g.fillStyle={fire:'#ffac57',frost:'#99faff',wind:'#92ffac',storm:'#e0baff'}[key];
    g.stroke(line);
    g.fill(line,'evenodd');
    g.translate(64,0);
  }
  const map=new T.CanvasTexture(paper);
  map.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(.54,.54).scale(.55,.55,1);
  const cell=new T.InstancedBufferAttribute(new Float32Array(units.length),1);
  geo.setAttribute('cell',cell);
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  mat.onBeforeCompile=s=>{
    s.vertexShader='attribute float cell;\n'+s.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv.x=(vMapUv.x+cell)*.25;');
  };
  const mesh=new T.InstancedMesh(geo,mat,units.length);
  const p=new T.Vector3(), m=new T.Matrix4();
  mesh.frustumCulled=false;
  ctx.scene.add(mesh);
  return {
    draw(){
      let j=0;
      for(let i=0;i<units.length;i++){
        const u=units[i];
        if(!u.exposed) continue;
        p.copy(u.position);
        p.y+=u.height+.35+.06*Math.sin(u.phase*6);
        m.makeRotationFromQuaternion(ctx.camera.quaternion).setPosition(p);
        cell.setX(j,order.indexOf(u.spec.weak));
        mesh.setMatrixAt(j++,m);
      }
      mesh.count=j;
      mesh.instanceMatrix.needsUpdate=cell.needsUpdate=true;
    },
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();map.dispose();mesh.dispose();},
  };
}
