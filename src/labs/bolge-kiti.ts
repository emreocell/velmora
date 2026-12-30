import * as T from 'three';
import type { GameContext, Lab } from '../contracts';

const aliases: Record<string,string> = {
  'ayna-koyu':'mirrorcove', 'ruzgar-disleri':'windteeth', 'kok-kutuphane':'rootlibrary',
  'ayaz-bogazi':'froststrait', 'kul-taci':'ashcrown', 'eski-gozlemevi':'observatory',
};
const kits: Record<string,string> = {
  observatory: 'yarik-kubbe gok-aleti tas-cember merdiven',
  ashcrown: 'cadir-1 cadir-2 ors ocak bazalt-1 bazalt-2 muhur-1 muhur-2 muhur-3',
  froststrait: 'gemi-1 gemi-2 buz-1 buz-2 buz-kemeri kirik-direk dalgic-kampi',
  rootlibrary: 'sahanlik govde kok-merdiven kok-kopru gotik-kemer yikik-duvar raf okuma-kuyusu kitaplar fener avlu-tasi saray dev-govde kok-gecit dev-kitap cam-fener uzak-kule-1 uzak-kule-2 uzak-kule-3',
  windteeth: 'kopru aski can-1 can-2 serit dis-1 dis-2 dogal-kemer',
  mirrorcove: 'teras merdiven gecit iskele korkuluk tekne-1 tekne-2 tekne-3 ag pazar salkim deniz-feneri',
};
type Point = [number,number,number];
type Put = (name:string,x:number,y:number,z:number,angle?:number,scale?:number,stretch?:Point,roll?:number)=>void;

function arrange(region:string, put:Put, view:Parameters<Lab['start']>[0]['setView']) {
  if (region === 'windteeth') {
    view([12,22,24],[0,14.83,-3],44);
    const bridgeBase=13.726;
    for (const sign of [-1,1]) {
      put('dis-1',sign*7-1.3,0,0,0,1,[.94,1,.97]);
      put('aski',sign*4.2,14.86,0);
      put('kopru',sign*7,bridgeBase,-7,Math.PI/2);
      put('dis-2',sign*7-2.6,0,-14);
      for(let j=0;j<8;j++){
        const a=j*2.41+sign;
        put(j%2?'dis-1':'dis-2',sign*(19+2*j+5*Math.sin(a)),0,-3-j*5,j,1,
            [.71+.15*Math.cos(a),1.23+.49*Math.sin(5*a),.8]);
      }
    }
    put('kopru',0,bridgeBase,0);
    put('dis-2',6.6,0,15);
    put('kopru',8,bridgeBase,7.54,-1.4,1,[1.28,1,1]);
    put('can-2',7.0,11.2,6.6);
    put('aski',7.09,14.77,2.26,-1.4);
    put('aski',8.9,14.77,12.78,-1.4);
    put('can-1',-.85,12.66,.81);
    put('serit',2.46,14,.84);
    put('serit',-2.46,14,.84);
    put('dogal-kemer',-12,0,-34,.16,1.73);
  }
  if (region === 'rootlibrary') {
    view([1,3.1,41],[-2,10,-6],51);
    put('saray',0,-.4,0);
    put('dev-govde',0,-5.2,0);
    put('kok-gecit',0,-1.6,0);
    put('dev-kitap',3.6,0,21.4,-.42);
    put('cam-fener',2,0,21);
    put('uzak-kule-1',-57,-11,-68);
    put('uzak-kule-2',-37,-11,-75,.35);
    put('uzak-kule-3',-79,-11,-51);
    for (let j=0;j<11;j++) put('avlu-tasi',0,-.4,8+j*2.97);
  }
  if (region === 'froststrait') {
    view([1,4.93,32],[0,5.34,-4],38);
    put('gemi-1',-10,-1.34,-3,.67);
    put('gemi-2',9.88,-1.33,-18,-.57);
    put('buz-kemeri',24,-.6,-28,-.63,1.36);
    put('kirik-direk',10.1,0,13,.71);
    for(let i=0;i<24;i++){
      const phase=i*2.47;
      put('buz-2',i*4-45,-1,-31+Math.sin(phase)*5,phase,1,[1.6,1.34+.84*Math.sin(i),2]);
      put('buz-1',i*1.38-19,-.74+.09*Math.cos(i),16+2*Math.sin(phase),i);
    }
    put('dalgic-kampi',-7.57,.49,14,.63);
    for(let j=0;j<14;j++) put('buz-1',j*2.06-14,-.98,Math.sin(5*j)*6,j,1,[1.3,1,1]);
  }
  if (region === 'ashcrown') {
    view([1.4,3.74,15],[0,4.41,-4],48);
    put('cadir-1',-4.65,0,.16,.19,1.27);
    put('cadir-2',4.89,0,-1,-.24,1.23);
    put('ors',-.39,0,4.53,-.47);
    put('ocak',2.48,0,4);
    put('bazalt-1',0,-.66,-15,.77,1.91);
    for(let i=0;i<24;i++){
      const side = i%2===0 ? 1 : -1;
      put('bazalt-2',side*(11+3*Math.sin(i*4.7)),-.77,-i*1.58,i,1,[1,.98+.59*Math.cos(i),1]);
      if(i<12) put('bazalt-2',side*(15+i*2),-1,-28+Math.sin(i)*9,i,1,[2,1.25+Math.sin(i)*.61,2]);
      put('bazalt-1',side*(9.4+Math.sin(i)),-.44,8-i*.86,i);
    }
    for(let i=0;i<5;i++){
      const a=.13+i*1.26;
      const y=[5.14,4.91,4.56][i%3];
      put('muhur-'+(1+i%3),-y*Math.sin(a),8.74+y*Math.cos(a),-15,0,1,[1,1,1],a);
    }
  }
  if (region === 'observatory') {
    view([-8.8,8.52,30],[0,7.49,0],38);
    put('tas-cember',0,3.48,0);
    put('yarik-kubbe',0,3.97,0,-.12);
    put('gok-aleti',0,4.53,1.87,.31,1.44);
    put('merdiven',0,0,11.13);
  }
  if (region === 'mirrorcove') {
    view([13,11,36], [-1,4.8,0], 34);
    for (let j=0; j<3; j++) {
      for (let i=0; i<3; i++) {
        const x = 6*i-3, z = 1-j*5;
        put('teras',x,-.5,z,0,1,[1,1+j*1.4,1]);
        if (j===0 && i===2) put('korkuluk',x,1.7,3.45);
      }
    }
    put('merdiven',3,1.7,1);
    put('merdiven',3,4.77,-4);
    put('gecit',-8,-.1,1,-.25);
    put('korkuluk',-8,4.15,1,-.25);
    put('teras',3,-.5,6);
    put('teras',9,-.5,6);
    put('merdiven',3,-.12,10,0,.59);
    put('korkuluk',9,1.7,8.51);
    for (let i=0;i<3;i++) {
      put('salkim',7+i*.33,1.65,8.65,0,.74);
      put('salkim',-1.25+i*.28,4.03,3.74);
      put('teras',15,-.4,2-i*5,0,1,[1,2+i,1]);
    }
    put('teras',-12,-.56,-5);
    put('teras',-18,-.42,-14,0,1,[1,1.7,1]);
    put('deniz-feneri',-18,3.31,-14);
    put('pazar',8.91,1.7,7);
    put('iskele',-2,-.32,6);
    put('ag',-2,.5,8);
    put('tekne-1',-15,-.39,3,1.14);
    put('tekne-2',-8,-.38,9,1.67);
    put('tekne-3',-.96,-.39,13,1.15);
    put('iskele',-9,-.33,2.19,-.25);
    put('salkim',-6.2,4.14,2.22);
    put('salkim',-6.8,4.12,2.05);
  }
}

const noise = `
float hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float brush(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float wash(vec2 p) {
  return brush(p)*.53+brush(p*2.47)*.25+brush(p*6.1)*.15+brush(p*15.9)*.07;
}`;

function backdrop({scene,camera,rng:ctxRng}:GameContext, region:string, atlas:T.Texture|null) {
  const sky = new T.Mesh(new T.SphereGeometry(210,36,24),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    defines:{ASH:region==='ashcrown'?1:0,POLAR:region==='froststrait'?1:0},
    vertexShader:`varying vec3 ray;
      void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec2 p=vec2(atan(d.x,-d.z), d.y);
        float light=distance(p,vec2(-.72,.088));
        float n=wash(p*vec2(6.,21.)+p.x*3.);
        vec3 sky=mix(vec3(1.,.57,.28),vec3(.13,.31,.59),smoothstep(-.05,.44,p.y+.07*n));
        sky=mix(sky,mix(vec3(.82,.49,.47),vec3(1.,.83,.58),n),smoothstep(.42,.64,n));
        sky+=vec3(1.,.49,.16)*(.14/(light+.09)+1.-smoothstep(.022,.025,light));
        #if ASH
          vec2 v=(p-vec2(-.105,.285))*vec2(1.,1.62);
          float radius=length(v);
          vec2 spiral=vec2(atan(v.y,v.x)+radius*4.,radius*7.);
          float storm=wash(vec2(cos(spiral.x),sin(spiral.x))*spiral.y*2.);
          sky=mix(vec3(1.5,.84,.29),vec3(.031,.035,.079)+n*n*vec3(.51,.32,.3),
            smoothstep(.04,.33,radius+.41*storm-.32*n));
          sky+=vec3(1.,.49,.16)*.09/(radius+.11);
        #endif
        #if POLAR
          float ribbon=.22+.04*sin(8.*p.x)+.026*sin(20.*p.x);
          float f=p.y-ribbon+.07*(n-.5);
          sky=mix(sky,vec3(.026,.058,.18)+n*.06,smoothstep(.01,.27,p.y));
          sky+=mix(vec3(.016,.68,.41),vec3(.45,.17,.46),smoothstep(.0,.11,f))
            *smoothstep(-.036,.019,f)*exp(-abs(f)*9.)*(.22+.63*wash(vec2(p.x*71.+p.y*9.+n,p.y*4.)));
        #endif
        for(int i=0;i<3;i++){
          float t=float(i);
          float ridge=wash(vec2(p.x*7.+t*7.,.6))*.18-.04-t*.036;
          sky=mix(sky,mix(vec3(.62,.38,.38),vec3(.12,.18,.31),.28*t+.44*n),
            smoothstep(0.,.002,ridge-p.y)*.75);
        }
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.position.copy(camera.position);
  sky.renderOrder=-1;
  const water = new T.Mesh(new T.PlaneGeometry(260,260).rotateX(-Math.PI/2),new T.ShaderMaterial({
    defines:{HILL:region==='observatory'?1:0,ASH:region==='ashcrown'?1:0,CLOUDS:region==='windteeth'?1:0},
    uniforms:{base:{value:new T.Color(region==='mirrorcove'?'#178c95':region==='rootlibrary'?'#172e35':'#485c7a')}},
    vertexShader:`varying vec3 p;
      void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:noise+`
      varying vec3 p;
      uniform vec3 base;
      void main(){
        vec3 d=normalize(p-cameraPosition);
        float n=wash(p.xz*vec2(.78,5.5));
        float detail=wash(p.xz*vec2(3.,31.));
        float glint=pow(max(0.,dot(d.xz,vec2(-.66,-.75))),60.);
        vec3 c=mix(base*.41,base*1.57,n*.82+detail*.44);
        c+=smoothstep(.68,.78,n*.62+detail*.38)*vec3(.52,.81,.85);
        c+=vec3(1.,.59,.24)*glint*max(0.,n*3.-1.);
        #if ASH
          float seams=wash(p.xz*.43);
          float crust=wash(p.xz*2.31);
          c=mix(vec3(.042,.034,.069),vec3(.22,.114,.081),seams*crust*1.76);
          c*=.61+.39*smoothstep(.31,1.41,min(length(p.xz-vec2(-.4,5.)),length(p.xz-vec2(2.48,4.))));
          c+=vec3(1.36,.28,.013)*smoothstep(.58,1.3,length(p.xz-vec2(-.4,4.53)))*(1.-smoothstep(.002,.022,abs(seams-.47)))*smoothstep(.37,.69,crust);
        #endif
        #if HILL
          float grass=wash(p.xz*.39)+.4*wash(p.xz*4.);
          c=mix(vec3(.046,.085,.051),vec3(.68,.44,.076),grass*.92);
          c=mix(c,vec3(.45,.27,.148),1.-smoothstep(1.26,2.4,abs(p.x+sin(p.z*.37))+.57*n));
        #endif
        #if CLOUDS
          float clouds=wash(p.xz*.17)+.35*wash(p.xz*.53);
          c=mix(vec3(.29,.31,.47),vec3(1.,.81,.56),smoothstep(.31,.83,clouds));
        #endif
        gl_FragColor=vec4(mix(c,vec3(.79,.62,.57),smoothstep(39.,162.,distance(p,cameraPosition))),1.);
        #include <colorspace_fragment>
      }`,
  }));
  if (region==='windteeth') water.position.y=6;
  scene.add(sky,water);
  if (region==='observatory') {
    const mound=new T.PlaneGeometry(53,53,93,93).rotateX(-Math.PI/2);
    const v=mound.attributes.position;
    const colors:number[]=[], color=new T.Color(), straw=new T.Color('#c8a04b');
    const field=new T.InstancedMesh(new T.ConeGeometry(.061,1,4).translate(0,.5,0),
      new T.MeshLambertMaterial(),v.count*7);
    field.count=0;
    const grass=new T.Object3D();
    const {range:r}=ctxRng;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),z=v.getZ(i);
      const slope=1-T.MathUtils.smoothstep(Math.hypot(x,z),5.7,17);
      const stairs=Math.abs(x)<2.24 && z>7;
      const height=stairs?Math.min(slope*3.52,(14.93-z)*.52):slope*3.64;
      v.setY(i,height+r(-.15,.08)-.07);
      if(height>.1 && height<3.51 && !stairs){
        for(let k=0;k<7;k++){
          grass.position.set(x+r(-.32,.32),height-.19,z+r(-.32,.32));
          grass.rotation.set(.12,r(-1,1),r(-.16,.44));
          grass.scale.y=r(.21,.72)*(.98+.4*Math.sin(x*1.67+z));
          grass.updateMatrix();
          field.setMatrixAt(field.count,grass.matrix);
          field.setColorAt(field.count++,color.set('#778438').lerp(straw,r(.03,1)));
        }
      }
      color.set('#586933').lerp(straw,r(.19,.71)+.16*Math.cos(x*.8+z));
      colors.push(color.r,color.g,color.b);
    }
    mound.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mound.computeVertexNormals();
    const hill=new T.Mesh(mound,new T.MeshLambertMaterial({vertexColors:true}));
    hill.receiveShadow=true;
    field.receiveShadow=true;
    scene.add(hill,field);
    const blades:number[]=[];
    for(let i=0;i<11;i++){
      const a=i*2.4, x=Math.cos(a), z=Math.sin(a), y=r(.41,1.35);
      blades.push(0,-.8,0, x*.61-z*.32,.23,z*.61+x*.32, x,y,z,
                  x,y,z, x*.61+z*.32,.18,z*.61-x*.32, 0,-.8,0);
    }
    const needles=new T.BufferGeometry();
    needles.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    needles.computeVertexNormals();
    const trees=new T.InstancedMesh(needles,new T.MeshLambertMaterial({side:T.DoubleSide}),42*220);
    for(let j=0;j<42;j++){
      const x=r(-32,32), z=r(-24,-12);
      const h=r(4,11);
      for(let k=0;k<220;k++){
        const t=k/220, w=h*.096*(1-.84*t*t);
        grass.position.set(x+w*r(-.56,.56),t*h,z+w*r(-.56,.56));
        grass.rotation.y=k*2.4;
        grass.scale.set(.81*w,h*.073,.81*w);
        grass.updateMatrix();
        trees.setMatrixAt(j*220+k,grass.matrix);
        trees.setColorAt(j*220+k,color.set('#1c3e39').lerp(straw,r(0,.29)*t));
      }
    }
    scene.add(trees);
  }
  if (region==='mirrorcove') {
    const rocks = new T.SphereGeometry(1,11,8);
    const pos=rocks.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      const k=1+.18*Math.sin(9*x+3*y+z*4);
      pos.setXYZ(i,x*k,y*k,z*k);
    }
    rocks.computeVertexNormals();
    const uv=rocks.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,.26+.23*uv.getX(i),.02+.45*uv.getY(i));
    const shore=new T.InstancedMesh(rocks,new T.MeshLambertMaterial({map:atlas}),160);
    const tmp=new T.Object3D(), color=new T.Color(), {range:r}=ctxRng;
    for(let i=0;i<160;i++){
      const far=i<90;
      const x=far?r(-72,34):r(-6,17);
      tmp.position.set(x,-.64,far?r(-39,-21):x<0?3.56:x>12?4.7:8.39);
      const size=far?r(1,4.6):r(.37,1.24);
      tmp.scale.set(size,size*r(.74,1.78),size*r(.72,1.31));
      tmp.rotation.y=r(-1,1);
      tmp.updateMatrix();
      shore.setMatrixAt(i,tmp.matrix);
      shore.setColorAt(i,color.set(far?'#777898':'#dac3ac').multiplyScalar(r(.61,1.34)));
    }
    shore.receiveShadow=shore.castShadow=true;
    scene.add(shore);
  }
}

function glints(ctx:GameContext, tint:string) {
  const positions:number[]=[];
  const {range:r}=ctx.rng.fork('spor');
  for(let i=0;i<350;i++) positions.push(r(-18,18),r(.42,17),r(-19,10));
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const time={value:0};
  const points=new T.Points(geo,new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{time,hue:{value:new T.Color(tint)}},
    vertexShader:`uniform float time;
    varying float weight;
    void main(){
      vec3 p=position;
      p.y+=.38*sin(.78*time+p.x);
      p.x+=.31*cos(.64*time+p.y);
      weight=pow(.5+.5*sin(2.*time+p.z*9.),3.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(340./gl_Position.w,4.,32.);
    }`,
    fragmentShader:`uniform vec3 hue;
    varying float weight;
    void main(){
      float a=max(0.,1.-2.*length(gl_PointCoord-.5));
      gl_FragColor=vec4(hue,weight*pow(a,4.));
      #include <colorspace_fragment>
    }`,
  }));
  ctx.scene.add(points);
  return time;
}

const lab:Lab = {
  duration:90,
  async start({ctx,setView,query}) {
    const {scene,renderer,camera} = ctx;
    const id = query.get('region') ?? 'mirrorcove';
    const region = aliases[id] ?? id;
    if (!kits[region]) throw new Error('Bilinmeyen bölge '+region);
    const gallery = query.get('view')==='sergi';
    const names = kits[region].split(' ');
    const sun = new T.DirectionalLight('#ffe2ae',3.55);
    sun.position.set(-22,22,12);
    scene.add(sun,new T.HemisphereLight('#b6d4ff','#cc97b4',1.85));
    const resources = new Set<{dispose():void}>();
    const models = new Map<string,T.Object3D>();
    let shared:T.MeshStandardMaterial|undefined;
    for (const name of names) {
      const model = await ctx.loadModel('./models/bolge/'+region+'/'+name+'.glb');
      models.set(name,model);
      const remove:T.Object3D[]=[];
      model.traverse(o=>{
        if (!(o instanceof T.Mesh)) return;
        resources.add(o.geometry);
        if (o.name.startsWith('col_')) remove.push(o);
        const material = o.material as T.MeshStandardMaterial;
        shared ??= material;
        if (material!==shared) {
          material.map?.dispose();
          material.dispose();
          o.material=shared;
        }
      });
      for (const o of remove) o.removeFromParent();
    }
    const draws = new Map<T.BufferGeometry,T.Matrix4[]>();
    const motion:T.Object3D[]=[];
    const put:Put = (name,x,y,z,angle=0,scale=1,stretch=[1,1,1],roll=0)=>{
      const root=models.get(name)!;
      root.position.set(x,y,z);
      root.scale.set(...stretch).multiplyScalar(scale);
      root.rotation.set(gallery ? .21 : 0,angle,roll);
      root.updateMatrixWorld();
      root.traverse(o=>{
        if (/^(cloth|light|swing|spin)_/.test(o.name)) {
          const pivot = new T.Group();
          pivot.position.setFromMatrixPosition(o.matrixWorld);
          pivot.quaternion.copy(root.quaternion);
          pivot.scale.copy(root.scale);
          const child=o.clone();
          child.position.setScalar(0);
          if (child instanceof T.Mesh) child.receiveShadow=child.castShadow=true;
          child.name=o.name;
          pivot.add(child);
          if (o.name.startsWith('light_')) child.add(new T.PointLight('#ffb342',gallery ? .14 : 24,6));
          scene.add(pivot);
          motion.push(child);
        } else if (o instanceof T.Mesh) {
          const batch=draws.get(o.geometry)??[];
          batch.push(o.matrixWorld.clone());
          draws.set(o.geometry,batch);
        }
      });
    };
    let renderCamera:T.Camera=camera;
    if (gallery) {
      scene.background=new T.Color('#e2dccc');
      const aspect=innerWidth/innerHeight;
      const cols=names.length===4 ? 2 : Math.ceil(Math.sqrt(names.length*aspect));
      const height=Math.max(Math.ceil(names.length/cols),cols/aspect);
      renderCamera=new T.OrthographicCamera(-height*aspect,height*aspect,height,-height,.01,50);
      renderCamera.position.z=10;
      names.forEach((name,i)=>{
        const o=models.get(name)!;
        o.rotation.set(.21,-.47,0);
        const box=new T.Box3().setFromObject(o,true), bounds=box.getSize(new T.Vector3());
        const scale=1.81/Math.max(bounds.x,bounds.y);
        const p=box.getCenter(new T.Vector3()).multiplyScalar(-scale);
        put(name,p.x+(2*(i%cols)+1-cols)*height*aspect/cols,p.y+height-1-2*Math.floor(i/cols),p.z,-.47,scale);
      });
    } else {
      scene.fog=region==='windteeth'?new T.FogExp2('#d0c1ce',.018):new T.FogExp2('#f6d5bc',.013);
      renderer.shadowMap.enabled=sun.castShadow=ctx.quality!=='low';
      renderer.shadowMap.type=T.PCFShadowMap;
      sun.shadow.mapSize.setScalar(ctx.quality==='high' || ctx.quality === 'ultra'?2048:1024);
      Object.assign(sun.shadow.camera,{left:-27,right:27,bottom:-27,top:27,far:90});
      sun.shadow.normalBias=.023;
      sun.shadow.bias=-.00034;
      if(region==='ashcrown'){
        scene.fog=new T.FogExp2('#bd816e',.023);
        sun.color.set('#ffb476');
        sun.position.set(-22,16,5);
      }
      if(region==='froststrait'){
        scene.fog=new T.FogExp2('#a9bbdc',.012);
        sun.color.set('#fff4dc');
        sun.position.set(-29,18,-8);
      }
      if(region==='rootlibrary'){
        scene.fog=new T.FogExp2('#828c78',.026);
        sun.intensity=2.94;
        sun.position.set(10,18,5);
      }
      arrange(region,put,setView);
      backdrop(ctx,region,shared!.map);
    }
    for (const [geo,matrices] of draws) {
      const batch=new T.InstancedMesh(geo,shared,matrices.length);
      matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
      batch.castShadow=batch.receiveShadow=true;
      scene.add(batch);
    }
    const spores = region==='rootlibrary' && !gallery ? glints(ctx,'#dfff70') : region==='ashcrown' && !gallery ? glints(ctx,'#ff8838') : null;
    const animate=(t:number)=>{
      if (spores) spores.value=t;
      for (let i=0;i<motion.length;i++) {
        const o=motion[i];
        if (o.name.startsWith('cloth_')) o.rotation.y=.14*Math.sin(2*t+i);
        if (o.name.startsWith('swing_')) o.rotation.z=.24*Math.sin(2.9*t+i);
        if (o.name.startsWith('spin_')) o.rotation.y=t*.42;
      }
    };
    addEventListener('pagehide',e=>{
      if(e.persisted) return;
      renderer.setAnimationLoop(null);
      scene.traverse(o=>{
        if (o instanceof T.InstancedMesh || o instanceof T.DirectionalLight) resources.add(o);
        if (o instanceof T.Mesh || o instanceof T.Points) {
          resources.add(o.geometry);
          resources.add(o.material);
          if (o.material.map) resources.add(o.material.map);
        }
      });
      resources.forEach(o=>o.dispose());
    });
    return {update(_,t){animate(t);}, reset(){animate(0);}, render(){renderer.render(scene,renderCamera);}};
  },
};
export default lab;
