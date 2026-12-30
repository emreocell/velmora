import * as T from 'three';
import { Sentinel } from '../creatures/sentinel';
import { attacks, WALK_SPEED, type Attack } from '../creatures/sentinel/encounter';
import type { Combatant, GameContext, Lab } from '../contracts';
import { clips, loadSentinel, type Clip } from '../creatures/sentinel/view';

function valley({ scene, renderer, rng, quality }: GameContext) {
  const { range } = rng.fork('valley');
  const sun = new T.DirectionalLight('#ffdf9e', 3.1);
  sun.position.set(12, 9, -10);
  sun.castShadow = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const resolution = quality === 'high' || quality === 'ultra' ? 2048 : 1024;
  sun.shadow.mapSize.set(resolution, resolution);
  Object.assign(sun.shadow.camera, {left:-14, right:14, top:16, bottom:-14, near:.2, far:55});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = .035;
  sun.shadow.bias = -.00016;
  scene.add(sun, new T.HemisphereLight('#c2ceff','#bc8e90',1.62));
  scene.fog = new T.FogExp2('#f5d6af', .015);
  const sky = new T.Mesh(new T.SphereGeometry(200, 48, 24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(74.1,91.3)))*4582.23);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        vec2 p=d.xy*vec2(5.,11.);
        float n=noise(p)+.47*noise(p*2.7)+.19*noise(p*6.8)+.09*noise(p*19.);
        float a=length(d-vec3(.12,.36,.925));
        vec3 col=mix(vec3(1.,.72,.37),vec3(.19,.31,.62),smoothstep(0.,.68,d.y));
        col=mix(col,mix(vec3(1.,.84,.63),vec3(.63,.51,.57),smoothstep(.98,1.4,n)),smoothstep(.8,1.,n));
        col+=vec3(1.,.64,.22)*(.46*exp(-4.*a)+1.3*exp(-13.*a)+.8*step(a,.047));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);
  const matte = new T.MeshStandardMaterial({roughness:1});
  const dummy = new T.Object3D();
  const color = new T.Color();
  function batch(geometry:T.BufferGeometry, count:number, shadow=true){
    const mesh = new T.InstancedMesh(geometry,matte,count);
    mesh.castShadow=shadow; mesh.receiveShadow=true;
    scene.add(mesh);
    let i=0;
    return (x:number,y:number,z:number,w:number,h:number,d:number,c:number,lean=0) => {
      dummy.position.set(x,y,z);
      dummy.rotation.set(0,range(0,6.28),lean);
      dummy.scale.set(w,h,d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i++,color.setHex(c).multiplyScalar(range(.74,1.15)));
    };
  }
  for (let layer=0;layer<4;layer++){
    const ridge=new T.PlaneGeometry(240,1,190,10);
    const pos=ridge.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), t=pos.getY(i)+.5, a=x*.11+layer*7;
      const h=(28-layer*6.5)*(1+.25*Math.sin(a)+.18*Math.cos(2.53*a)+.08*Math.cos(6*a));
      pos.setXYZ(i,x+range(-.6,.6),t*h+range(-1,1)-2,78-17*layer+(t-1)*17+range(-3,3));
    }
    ridge.computeVertexNormals();
    const slope=new T.Mesh(ridge,new T.MeshStandardMaterial({
      color:[0x8983a1,0x746582,0x655770,0x686738][layer],flatShading:true,side:T.DoubleSide,
    }));
    scene.add(slope);
    const far=slope.clone();
    far.rotation.y=Math.PI;
    far.position.z=-25;
    scene.add(far);
    for(const sign of [-1,1]){
      const flank=slope.clone();
      flank.rotation.y=sign*Math.PI/2;
      flank.position.x=sign*24;
      scene.add(flank);
    }
  }
  const groundMat=new T.MeshStandardMaterial({color:0xb89d68});
  groundMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 loc=(vViewPosition*mat3(viewMatrix)).xz-cameraPosition.xz;
      vec2 tile=floor(loc*2.8);
      float grain=fract(sin(dot(tile,vec2(17.7,61.13)))*315.3);
      float band=sin(loc.x*.7+sin(loc.y*.88))+sin(loc.y*1.36+loc.x*.32);
      diffuseColor.rgb*=.84+.14*grain+.115*floor(band+grain);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.22,.09),smoothstep(10.,24.,length(loc)));
    `);
  };
  const ground = new T.Mesh(new T.PlaneGeometry(180,180),groundMat);
  ground.rotation.x=-Math.PI/2;
  ground.receiveShadow=true;
  scene.add(ground);
  const crag = batch(new T.IcosahedronGeometry(1),640);
  const tree = batch(new T.ConeGeometry(1,1,8),165);
  for(let i=0;i<640;i++){
    const x=range(-32,32), z=range(-24,32);
    const size=Math.abs(x)<8.2 && z<7 ? range(.04,.26) : range(.7,3.4);
    crag(x,-.16*size,z,size,size*range(.3,.88),size*.85,i%3?0x957f70:0x808045);
    if(i<165) tree(x,1,z+32,range(.55,1.6),range(3,9),1,0x314744);
  }
  const count=quality==='low'?8000:32000;
  const blade = batch(new T.ConeGeometry(1,1,3),count,false);
  for(let i=0;i<count;i++){
    const x=range(-16,16), z=range(-21,15);
    const h=range(.13,.71)*(Math.abs(x+.14*z)+range(-1.3,1.3)<3.6 && z> -14?.07:1);
    blade(x,.4*h,z,.043,h,.05,i%4?0xd9a649:0x98a439,range(-.43,.35));
  }
  return sun;
}

function pilgrim(scene:T.Scene) {
  const group=new T.Group();
  scene.add(group);
  function part(g:T.BufferGeometry,c:number,x:number,y:number,z:number){
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:c}));
    mesh.position.set(x,y,z);
    mesh.castShadow=true;
    group.add(mesh);
    return mesh;
  }
  for(const s of [-1,1]){
    part(new T.CapsuleGeometry(.072,.61),0x543d38,.13*s,.38,0).rotation.z=s*.12;
  }
  part(new T.CylinderGeometry(.14,.29,.68,9),0x473043,0,.87,0);
  part(new T.CylinderGeometry(.21,.44,.7,9),0x38633e,0,1.01,-.11).rotation.x=.31;
  part(new T.IcosahedronGeometry(.216,1),0xb77639,0,1.49,0);
  part(new T.TorusGeometry(.204,.048,5,12),0xf3c264,0,1.31,0).rotation.x=1.4;
  part(new T.CapsuleGeometry(.065,.28),0x654631,.25,1.12,0).rotation.z=1.26;
  part(new T.CylinderGeometry(.026,.022,1.77),0x71402a,.41,.89,0).rotation.z=-.09;
  part(new T.TorusGeometry(.118,.025,6,17),0xf7bc4d,.49,1.83,0);
  part(new T.OctahedronGeometry(.073),0x62d7be,.49,1.83,0);
  group.position.set(4,0,-8);
  return group;
}

function rubble(ctx:GameContext){
  const count=ctx.quality==='low'?48:162;
  const mesh=new T.InstancedMesh(new T.DodecahedronGeometry(1),new T.MeshStandardMaterial({color:0xb89568}),count);
  mesh.frustumCulled=false;
  const dummy=new T.Object3D();
  const {range}=ctx.rng.fork('fall');
  const pieces=Array.from({length:count},()=>({
    a:range(0,Math.PI*2), v:range(.3,4),delay:range(0,.36),size:range(.02,.18),h:range(0,1),
  }));
  ctx.scene.add(mesh);
  return (age:number,z:number,high:boolean)=>{
    mesh.visible=age>=0 && age<3;
    if(!mesh.visible) return;
    for(let i=0;i<count;i++){
      const p=pieces[i], t=Math.max(0,age-p.delay);
      const r=1+p.v*(.39+t*.47);
      const y=(high?p.h*7:0)+p.v*t*1.6-5*t*t;
      const size=t>0?p.size*Math.max(0,1-t/2.5):0;
      dummy.position.set(r*Math.cos(p.a),Math.max(y,size),z+r*Math.sin(p.a));
      dummy.rotation.set(t*p.v,p.a+t,0);
      dummy.scale.set(size*1.4,size,size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

const lab: Lab = {
  duration:20,
  async start({ctx,query,setView}){
    const choice=query.get('clip');
    const finalHit=18.14, climbStart=13.07, bellHit=14.8;
    const duel=choice==='dovus';
    const boss=duel?new Sentinel():null;
    await boss?.init(ctx);
    const view=duel?null:await loadSentinel(ctx);
    const sun=valley(ctx);
    const debris=rubble(ctx);
    const figure=pilgrim(ctx.scene);
    const player:Combatant={id:'scale',team:'player',position:figure.position,
      hp:100,maxHp:100,radius:.3,height:1.7,alive:true,hit(d){this.hp-=d.amount;}};
    if(duel) ctx.combat.register(player);
    const bolt=new T.Mesh(new T.CylinderGeometry(.043,.028,1,6),new T.MeshBasicMaterial({color:0xffefad}));
    bolt.visible=false;
    ctx.scene.add(bolt);
    const up=new T.Vector3(0,1,0);
    let lastHit=-1;
    const selected=choice as Clip;
    const clip=clips.includes(selected)?selected:'awaken';
    const camera=ctx.camera as T.PerspectiveCamera;
    const point=new T.Vector3();
    const arrow=new T.Vector3();
    const smooth=T.MathUtils.smoothstep;
    setView([-5,1.48,-19],[0,5.8,0],42);

    function script(dt:number,t:number){
      if(!boss) return;
      const p=figure.position;
      if(t<11.96){
        const dodge=smooth(t,6.25,7.05)-smooth(t,8.28,8.98);
        p.set(4-4*smooth(t,3.7,5.1)+4.9*dodge+5*smooth(t,10,10.77),
          0,-8+2.2*smooth(t,3.5,5)+11.28*smooth(t,10.65,11.96));
      } else if(t<climbStart){
        p.set(5*(1-smooth(t,11.96,climbStart)),0,5.48);
      } else if(!boss.climb((t-climbStart)/(bellHit-climbStart),p)){
        const retreat=smooth(t,bellHit,15.77);
        const approach=smooth(t,17.87,19.69);
        p.set(5*smooth(t,17,17.79)-2*approach,
          7.19*(1-retreat)+1.4*Math.sin(Math.PI*retreat),-1.29-10.46*retreat+4*approach);
      }
      // Fit the full settling gesture into the last beat of the 20 s lab.
      const calmRate=4/(20-finalHit);
      boss.update(boss.fight.state==='calm'?dt*calmRate:dt);
      const f=boss.fight;
      const strike=f.left && t>=7.46?0:f.right && t>=11.02?1:
        (f.climbing && t>=bellHit)||(f.phase===3 && f.hp && t>=finalHit)?2:-1;
      if(strike>=0){
        lastHit=t;
        point.copy(boss.weakPoints[strike]);
        arrow.copy(point).sub(p);
        arrow.y-=1.4;
        bolt.scale.y=arrow.length();
        bolt.position.copy(point).addScaledVector(arrow,-.5);
        bolt.quaternion.setFromUnitVectors(up,arrow.normalize());
        boss.hit({amount:30,weapon:'staff',element:'storm',source:'player',
          stagger:.65,point,dir:arrow.subVectors(point,p).normalize()});
      }
    }

    const wingGeo=new T.BufferGeometry();
    wingGeo.setAttribute('position',new T.Float32BufferAttribute([
      0,0,0, .41,.28,.05, .75,.24,.21, 0,0,.18, .41,.28,.05, 0,0,0,
    ],3));
    const birds=new T.InstancedMesh(wingGeo,new T.MeshBasicMaterial({color:0x59455a,side:T.DoubleSide}),32);
    birds.frustumCulled=false;
    ctx.scene.add(birds);
    const wing=new T.Object3D();
    function frame(dt:number,t:number){
      script(dt,t);
      bolt.visible=t-lastHit<.13;
      const current=boss?.fight.clip??clip;
      const time=boss?.fight.clipTime??t;
      const lit=current==='awaken'?smooth(time,.44,1.42):current==='sleep'?0:
        current==='calm'?1-smooth(time,.5,3.7):1;
      const strike=current==='slam'||current==='throw'||current==='sweep'?attacks[current as Attack]:null;
      if(view){
        view.root.position.z=current==='walk'?-WALK_SPEED*Math.min(t,2):0;
        view.sample(current,current==='idle'?t%5:t,0,lit);
        if(strike) view.telegraph(point.set(0,0,-strike.distance),strike.radius,time<strike.impact?time/strike.impact:-1);
      }
      const wake=current==='awaken'?smooth(time,1.55,4.15):current==='sleep'?0:
        current==='calm'?1-smooth(time,1.5,4):1;
      const impact=strike?time-strike.impact:current==='awaken'?time-1.85:current==='kneel'?time-1.25:10;
      debris(impact,-(strike?.distance??0),current==='awaken');
      const shake=impact>0?Math.exp(-impact*5)*Math.sin(impact*51)*.29:0;
      const wide=current==='slam'||current==='throw'?smooth(time,.3,1.37)*(1-smooth(time,1.78,2.44)):0;
      const orbit=duel?smooth(t,10.94,12.97)-smooth(t,14.23,15.94):0;
      const ranged=current==='throw';
      const warning=strike?smooth(time,0,.64)*(1-smooth(time,strike.impact+.12,strike.impact+.81)):0;
      const angle=.28+orbit*2.33+(ranged?.43:.16)*warning;
      const dist=17.8+wake*1.5+wide*4-orbit*3.1;
      const follow=view?.root.position.z??0;
      camera.position.set(-Math.sin(angle)*dist,1.48+shake+orbit*7+warning*(ranged?6.3:3.85),follow-Math.cos(angle)*dist);
      camera.lookAt(0,4.25+1.55*wake+wide*1.4-orbit*1.8+shake*.38-warning*.95,follow-warning*(ranged?5.5:2));
      camera.fov=42+wide*5+warning*(ranged?16:8);
      camera.updateProjectionMatrix();
      const flight=duel||current==='awaken'?t-1.48:-1;
      birds.visible=flight>=0 && flight<7;
      if(birds.visible){
        for(let i=0;i<32;i++){
          const j=i>>1, side=j%2?1:-1;
          const age=Math.max(0,flight-j*.035);
          wing.position.set(side*(1.6+age*(2.8+j*.21)),6.3+age*(1.31+(j%5)*.59),1+j*.25+age);
          wing.scale.set(i%2?.59:-.59,.61, .67);
          wing.rotation.z=Math.sin(age*12+j)*(i%2?1:-1)*.65;
          wing.updateMatrix();
          birds.setMatrixAt(i,wing.matrix);
        }
        birds.instanceMatrix.needsUpdate=true;
      }
      sun.intensity=2.38+.94*lit+.62*Math.exp(-Math.abs(time-3.85)*4);
    }
    function reset(){
      lastHit=-1;
      boss?.reset();
      player.hp=100;
      frame(0,0);
    }
    reset();
    return {update:frame,reset};
  },
};
export default lab;
