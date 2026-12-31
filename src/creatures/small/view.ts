import {CURTAIN,Curtain} from '../koruyucu/curtain';
import * as T from 'three';
import type { Element, GameContext, Quality } from '../../contracts';
import { regalia } from './regalia';
import { sigils } from './sigils';
import { kinds, type Creature, type Kind } from './encounter';

const hues:Record<Element,number>={fire:0xff5216,frost:0x68eaff,wind:0x67ff96,storm:0xcda0ff};
const up=new T.Vector3(0,1,0);
const transform=new T.Object3D();
const yaw=new T.Quaternion();
const phase=new T.Color();
const particles=23;
const shadowsPerUnit=6; // body, four paws, warning
const marksPerElite=21;
/** Aynı anda en çok ikisi saldırır; biri en çok bu kadar yer işaretler. */
const maxCurtains=16;
/** Yer değiştiren seçkin bütünüyle silinmez: soluk bir iz kalır. */
const VEIL=.96;
const qualityMotes={low:4,mid:6,high:9,ultra:9};

function strokes(ctx:GameContext){
  const rng=ctx.rng.fork('gouache'), size=512;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const g=canvas.getContext('2d')!;
  g.fillStyle='#888';
  g.fillRect(0,0,size,size);
  for(let i=0;i<9200;i++){
    const x=rng.range(0,size), y=rng.range(0,size), r=rng.range(2,25);
    const a=rng.range(-.6,.14);
    g.fillStyle=rng.next()<.5?'#fff3':'#18181832';
    for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++){
      // Sadece kenarı aşabilecek izleri karşı kenarda tekrarla.
      const cx=x+j*size, cy=y+k*size;
      if(cx < -r || cy < -r || cx > size+r || cy > size+r) continue;
      g.beginPath();
      g.ellipse(cx,cy,r,r*.18,a,0,Math.PI*2);
      g.fill();
    }
  }
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  return texture;
}

// Blender UV.x selects a joint, UV.y selects light, weak point or frost fracture.
const vertexShader=`
  attribute vec4 motion, mood;
  attribute vec3 hit;
  varying vec3 paint, local, worldN, eye;
  varying vec4 status;
  varying float mask, fade, ice;
  mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
  void main(){
    vec3 p=position, n=normal;
    float part=uv.x, t=motion.x, stepCycle=motion.y, gait=motion.z;
    float load=mood.x, strike=mood.y, dizzy=mood.z;
    float lift=motion.w+load-strike;
    float side=part==3.||part==5.?-1.:1.;
    float breath=sin(t*3.8);
    if(part==1.||part==7.){
      #ifdef SHELL_BACK
        if(part==7.) p.y+=dizzy*.156+load*.1;
      #else
        float nod=.067*breath+.19*lift-.18*dizzy;
        if(part==7.) nod+=.092*sin(t*7.);
        vec2 pivot=vec2(.73,-.31);
        #ifdef BELL_WARDEN
          pivot=vec2(1.18,0);
          nod+=.33;
        #endif
        p.yz=turn(nod)*(p.yz-pivot)+pivot;
        n.yz=turn(nod)*n.yz;
      #endif
    }
    if(part==2.){
      float swish=(.19+.16*gait)*sin(t*6.-p.z*1.8);
      p.xz=turn(swish)*(p.xz-vec2(0,.36))+vec2(0,.36);
      p.y+=.094*sin(t*5.-p.z)*p.z;
      p.x+=.046*sin(5.*p.z-4.*t)*smoothstep(.1,1.6,p.z);
    }
    if(part>=3.&&part<=6.){
      bool foot=part>=5.;
      #if defined(INK_HOUND) || defined(SHELL_BACK) || defined(BELL_WARDEN)
        #ifdef BELL_WARDEN
          if(!foot){
            float swing=2.46*load+1.05*strike+side*stepCycle*gait*.51;
            vec2 pivot=vec2(1.11,0);
            p.yz=turn(swing)*(p.yz-pivot)+pivot;
            n.yz=turn(swing)*n.yz;
          } else
        #endif
        {
          float weight=1.-smoothstep(.08,.73,p.y);
          float cycle=side*(foot?-1.:1.);
          p.z+=cycle*stepCycle*.27*weight*gait;
          p.y+=max(0.,cycle*cos(mood.w))*.143*weight*gait;
        }
      #else
        float flap=sin(t*8.4)*(.44+.19*gait)+load*.72-strike*.63-dizzy*.46;
        vec2 joint=vec2(side*.215,.54);
        p.xy=turn(side*flap)*(p.xy-joint)+joint;
        n.xy=turn(side*flap)*n.xy;
      #endif
    }
    if(part==9.) p.y*=max(0.,1.-strike-dizzy);
    if(part==8.) p.y*=1.-fract(t*1.52+floor(p.z*15.)*.31);
    float grounded=smoothstep(.05,.79,p.y);
    p.y+=grounded*(.027*breath+.13*motion.w-.226*load+.1*strike-.176*dizzy);
    p.x+=grounded*dizzy*.06*sin(t*15.);
    p.z+=grounded*(load*.177-strike*.191);
    vec4 w=instanceMatrix*vec4(p,1.);
    worldN=normalize(mat3(instanceMatrix)*n);
    paint=color.rgb;
    local=position;
    eye=cameraPosition-w.xyz;
    mask=uv.y;
    fade=hit.z;
    ice=step(1.5,hit.x);
    status=vec4(load,strike,mix(dizzy+hit.x,2.,ice),hit.y);
    gl_Position=projectionMatrix*viewMatrix*w;
  }`;

const fragmentShader=`
  varying vec3 paint, local, worldN, eye;
  varying vec4 status;
  varying float mask, fade, ice;
  uniform sampler2D paper;
  uniform vec3 weak;
  uniform float detail;
  void main(){
    vec3 n=normalize(worldN);
    vec2 coord=local.xy+local.z*vec2(.28,-.51);
    coord+=.036*sin(local.zy*14.+local.xz*6.);
    float brush=texture2D(paper,coord*.94).r-.5;
    if(detail>.5) brush+=.63*(texture2D(paper,local.zy*1.39+local.x*.64).r-.5);
    float value=dot(n,normalize(vec3(.64,.8,-.41)))+.45*brush;
    float light=.5*smoothstep(-.3,.51,value)+.5*smoothstep(.01,.17,value);
    vec3 base=paint*mix(vec3(.35,.40,.72),vec3(1.51,1.19,.86),light);
    base*=1.+1.51*brush;
    base+=vec3(.037,.023,.017)*smoothstep(.51,.95,value);
    float edge=pow(1.-max(0.,dot(n,normalize(eye))),3.);
    vec3 rim=vec3(1.,.67,.29)*max(0.,dot(n,vec3(.64,.6,.8)));
    base+=edge*(.45*rim+.055*vec3(.41,.74,1.));
    #ifdef SHELL_BACK
      #ifdef ELITE
        base=mix(base,mix(vec3(.052,.050,.046),vec3(.20,.105,.052),smoothstep(.1,.32,brush)),.72*smoothstep(.03,.34,brush+.05*sin(local.y*19.+local.x*7.)));
      #else
        base=mix(base,vec3(.143,.156,.048),smoothstep(.09,.24,brush+.061*sin(local.y*26.)));
      #endif
    #endif
    #ifdef BELL_WARDEN
      base+=vec3(.31,.18,.063)*smoothstep(.145,.251,brush)*step(.44,local.y)*step(abs(local.x),.64);
    #endif
    #ifdef EMBER_CROW
      base+=vec3(1.,.21,.02)*smoothstep(.61,1.,abs(local.x)+.7*local.z)*smoothstep(.145,.27,brush);
    #endif
    if(mask>.5) base=paint*(.84+1.22*light+.41*brush)+rim*.18;
    if(mask>1.5) base=mix(vec3(1.,.83,.55),weak*3.,min(status.z,1.));
    #ifdef WHISPER
      float shine=1.-smoothstep(.08,.52,length(local-vec3(0,.62,0)));
      base+=vec3(.47,.82,1.26)*shine;
      base+=vec3(.13,.27,.42)*(1.-smoothstep(.0,.31,abs(local.y-.61)));
    #endif
    #ifdef ICE_FISH
      vec2 p=vec2(local.z,local.y+local.x)*5.+brush*.13;
      float edge1=4.,edge2=4.;
      for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
        vec2 b=vec2(i,j);
        vec2 site=b+.5+.45*sin(mat2(2.4,4.7,-5.1,1.5)*(floor(p)+b))-fract(p);
        float d=dot(site,site);
        edge2=min(edge2,max(edge1,d));
        edge1=min(edge1,d);
      }
      base+=vec3(.49,.83,1.)*(.08+1.-smoothstep(.006,.065,edge2-edge1));
    #endif
    if(mask>2.5 && status.z<1.5) discard;
    #ifdef ELITE
      base+=pow(edge,2.2)*(status.x+status.y)*vec3(2.4,.62,.12);
    #else
      base+=edge*(status.x+status.y)*vec3(2.8,.44,.055);
    #endif
    base+=min(1.,status.z)*(.077+edge)*weak+status.w*vec3(.85,.58,.33)*clamp(.12+.5*light+1.4*brush+1.1*edge,.06,1.);
    vec3 frost=mix(vec3(.16,.34,.62),vec3(.78,.96,1.06),clamp(light+.5*brush+.3*edge,0.,1.));
    base=mix(base,frost,ice*(.72+.2*smoothstep(-.1,.2,brush)));
    if(fade>0.){
      float edgeLife=1.-fade-clamp(.46*local.y+.45*brush,.03,.9);
      if(edgeLife<0.) discard;
      #ifdef INK_HOUND
        vec3 ink=mix(vec3(.022,.012,.06),vec3(.085,.045,.19),clamp(light*.8+brush*1.4,0.,1.))+edge*vec3(.13,.07,.2)+vec3(.62,.30,.52)*(1.-smoothstep(0.,.07,edgeLife));
        base=mix(base,ink,smoothstep(0.,.22,fade));
      #else
        base+=weak*(1.-smoothstep(0.,.11,edgeLife))*2.;
      #endif
    }
    gl_FragColor=vec4(base,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

async function batch(ctx:GameContext,kind:Kind,units:Creature[],paper:T.Texture,elite:boolean){
  const root=await ctx.loadModel(import.meta.env.BASE_URL+'models/yaratik/'+kind+'.glb');
  const asset=root.getObjectByProperty('isMesh',true) as T.Mesh<T.BufferGeometry,T.Material>;
  const geo=elite?regalia(kind,asset.geometry):asset.geometry.clone();
  const motion=new T.InstancedBufferAttribute(new Float32Array(units.length*4),4);
  const hit=new T.InstancedBufferAttribute(new Float32Array(units.length*3),3);
  geo.setAttribute('hit',hit);
  const mood=new T.InstancedBufferAttribute(new Float32Array(units.length*4),4);
  geo.setAttribute('motion',motion);
  geo.setAttribute('mood',mood);
  const detail={value:1};
  const mat=new T.ShaderMaterial({vertexShader,fragmentShader,vertexColors:true,
    defines:{[kind.toUpperCase().replace('-','_')]:1,...elite&&{ELITE:1}},
    uniforms:{paper:{value:paper},weak:{value:new T.Color(hues[units[0].spec.weak])},detail}});
  const mesh=new T.InstancedMesh(geo,mat,units.length);
  mesh.frustumCulled=false;
  ctx.scene.add(mesh);
  return {
    setQuality(q:Quality){detail.value=q==='low'?0:1;},
    draw(){
      let j=0;
      for(let i=0;i<units.length;i++){
        const u=units[i];
        if(u.fade>=1) continue;
        transform.position.copy(u.position);
        transform.scale.setScalar(u.size*(1-u.fade*.34));
        transform.quaternion.setFromUnitVectors(up,u.spec.hover?up:u.up);
        transform.quaternion.multiply(yaw.setFromAxisAngle(up,u.yaw));
        transform.updateMatrix();
        mesh.setMatrixAt(j,transform.matrix);
        motion.setXYZW(j,u.phase,Math.sin(u.stride),u.gait,u.state==='notice'?Math.sin(u.elapsed*7.4):0);
        hit.setXYZ(j,u.frozen>0?2:+(u.broken>0),u.flash*4,Math.max(u.fade,u.veil*VEIL));
        mood.setXYZW(j,u.state==='attack'?1-Math.min(1,u.thrust*3):u.charge,Math.sin(Math.PI*u.thrust),+u.exposed,u.stride);
        j++;
      }
      mesh.count=j;
      mesh.instanceMatrix.needsUpdate=motion.needsUpdate=mood.needsUpdate=hit.needsUpdate=true;
    },
    dispose(){
      mesh.removeFromParent();
      mesh.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}

function floorPaint(ctx:GameContext,units:Creature[]){
  const geo=new T.PlaneGeometry(2,2);
  geo.rotateX(-Math.PI/2);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:`
      varying vec2 ring;
      varying vec3 tint;
      void main(){
        ring=position.xz;
        tint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 ring;
      varying vec3 tint;
      void main(){
        float d=length(ring);
        if(d>1.) discard;
        float a=.58*(1.-smoothstep(.11,1.,d));
        vec3 c=vec3(.036,.029,.116);
        if(tint.g>0.){
          float s=sin(atan(ring.x,ring.y)*7.+d*12.);
          a=.14+.28*(1.-d)+.43*(1.-smoothstep(.01,.047,abs(d-.85+.04*s)));
          c=mix(vec3(.025,.28,.47),vec3(.55,1.,1.),smoothstep(.55,.89,d));
        }else if(tint.r>0.){
          float ray=cos(atan(ring.x,ring.y)*12.);
          float line=1.-smoothstep(.012,.05,abs(d-.9));
          float wave=1.-smoothstep(.01,.08,abs(d-.9*tint.r));
          c=vec3(1.,.082+.49*wave,.024);
          a=.19+.79*line+.52*wave+.3*step(.88,ray)*step(.72,d);
        }
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.InstancedMesh(geo,mat,units.reduce((n,u)=>n+(u.marks?marksPerElite:shadowsPerUnit),0));
  // Renk alanı ilk derlemeden önce var olmalı; `instanceColor` ancak o zaman bildirilir.
  mesh.setColorAt(0,phase.setScalar(0));
  mesh.frustumCulled=false;
  ctx.scene.add(mesh);
  const curtain=new Curtain(ctx.scene,maxCurtains);
  /** Vuruşun yeri: yere yatan halka, `k` dolunca iner. */
  const ring=(j:number,x:number,z:number,r:number,k:number)=>{
    const ground=ctx.terrain.heightAt(x,z), water=ctx.terrain.waterAt(x,z);
    transform.position.set(x,Math.max(ground,water)+.032,z);
    if(water>ground) phaseNormal.copy(up);
    else ctx.terrain.normalAt(x,z,phaseNormal);
    transform.quaternion.setFromUnitVectors(up,phaseNormal);
    transform.scale.setScalar(r);
    transform.updateMatrix();
    mesh.setMatrixAt(j,transform.matrix);
    mesh.setColorAt(j,phase.setRGB(Math.max(.001,k),0,0));
    transform.position.y-=CURTAIN.sunk;
    transform.scale.y=CURTAIN.high;
    transform.updateMatrix();
    curtain.add(transform.matrix,r,k);
    return j+1;
  };
  return {
    draw(){
      let j=0;
      curtain.begin(units[0].phase);
      for(let i=0;i<units.length;i++){
        const u=units[i];
        if(u.fade>=1) continue;
        transform.position.copy(u.position).setY(u.ground+.015);
        transform.quaternion.setFromUnitVectors(up,u.up);
        transform.scale.setScalar((u.radius+.39)*(1-u.fade)*(1-u.veil));
        transform.updateMatrix();
        mesh.setMatrixAt(j,transform.matrix);
        mesh.setColorAt(j++,phase.setRGB(0,+(u.form==='ice-fish'),0));
        const hound=u.form==='ink-hound', shell=u.form==='shell-back';
        if(hound||shell||u.form==='bell-warden'){
          transform.quaternion.multiply(yaw.setFromAxisAngle(up,u.yaw));
          transform.scale.setScalar((hound?.235:.386)*u.size*(1-u.fade));
          const feet=hound||shell?4:2;
          for(let k=0;k<feet;k++){
            const x=(k%2?1:-1)*(hound?.175:shell?.49:.85);
            const z=hound?(k>=2?.94:-.66)-(k%2?1:-1)*.13:shell?(k>=2?.49:-.49):-.5;
            transform.position.set(x,.021,z).multiplyScalar(u.size).applyQuaternion(transform.quaternion).add(u.position);
            transform.updateMatrix();
            mesh.setMatrixAt(j,transform.matrix);
            mesh.setColorAt(j++,phase.setScalar(0));
          }
        }
        if(u.marks){
          for(let k=0;k<u.marked;k++){ const m=u.marks[k]; if(m.hue!=='wave') j=ring(j,m.x,m.z,m.r,m.k); }
          continue;
        }
        if(u.busy) j=ring(j,u.aim.x,u.aim.z,u.spec.area,u.state==='attack'?1:u.charge);
      }
      curtain.end();
      mesh.count=j;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    },
    dispose(){curtain.dispose();mesh.removeFromParent();geo.dispose();mat.dispose();mesh.dispose();},
  };
}
const phaseNormal=new T.Vector3();

function motes(ctx:GameContext,units:Creature[]){
  let active=qualityMotes[ctx.quality];
  const geo=new T.SphereGeometry(1,6,5),mat=new T.MeshBasicMaterial();
  const mesh=new T.InstancedMesh(geo,mat,particles*units.length);
  mesh.frustumCulled=false;
  ctx.scene.add(mesh);
  return {
    setQuality(q:Quality){active=qualityMotes[q];},
    draw(){
      let j=0;
      for(let i=0;i<units.length;i++){
        const u=units[i], f=u.fade;
        if(f>=1) continue;
        const count=!u.alive?particles:u.exposed||u.busy?active:u.form==='whisper'?5:0;
        const hue=!u.alive && u.form==='ink-hound'?0x4e3479:u.busy?0xffad42:hues[u.spec.weak];
        for(let k=0;k<count;k++){
          const a=k*2.4+u.phase*2;
          const r=u.radius*(1.08+.22*Math.sin(k*7))*(1+1.58*f);
          const y=.5+.5*Math.sin(a*1.5);
          transform.position.copy(u.position);
          transform.position.x+=Math.sin(a)*r;
          transform.position.z+=Math.cos(a)*r;
          transform.position.y+=u.height*(.23+y*.6)+f*(.39+y);
          if(u.thrust && !u.marks && u.form==='whisper') transform.position.lerp(u.aim,u.thrust);
          transform.scale.set(.024,.065,.024).multiplyScalar((1-f)*(u.alive?.68:1.46));
          transform.rotation.set(a,0,a*.4);
          transform.updateMatrix();
          mesh.setMatrixAt(j,transform.matrix);
          mesh.setColorAt(j++,phase.setHex(hue).multiplyScalar(1+y));
        }
      }
      mesh.count=j;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    },
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();mesh.dispose();},
  };
}

export async function loadView(ctx:GameContext,units:Creature[]){
  const paper=strokes(ctx);
  const batches=await Promise.all([false,true].flatMap(elite=>kinds.map(k=>({k,elite,own:units.filter(u=>u.form===k && !!u.marks===elite)})))
    .filter(({own})=>own.length).map(({k,elite,own})=>batch(ctx,k,own,paper,elite)));
  const sparks=motes(ctx,units);
  const layers=[...batches,floorPaint(ctx,units),sparks,sigils(ctx,units)];
  return {
    setQuality(q:Quality){sparks.setQuality(q);for(const b of batches) b.setQuality(q);},
    draw(){for(let i=0;i<layers.length;i++) layers[i].draw();},
    dispose(){for(const layer of layers) layer.dispose();paper.dispose();},
  };
}
