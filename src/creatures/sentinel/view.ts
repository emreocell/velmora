import * as T from 'three';
import { modelLoader } from '../../core/modelLoader';
import type { GameContext } from '../../contracts';

export const clips = ['sleep', 'awaken', 'idle', 'walk', 'slam', 'sweep', 'throw', 'kneel', 'calm'] as const;
export type Clip = typeof clips[number];

function limestone(mat: T.MeshStandardMaterial, fire: {value:number}) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.fire = fire;
    shader.vertexShader = 'varying vec3 masonry;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nmasonry = position;');
    shader.fragmentShader = `
      varying vec3 masonry;
      uniform float fire;
      float hashStone(vec3 p) {
        p = fract(p * .1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      float vein(vec3 p) {
        vec3 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec3 d=vec3(1,0,0);
        return mix(mix(mix(hashStone(i),hashStone(i+d),f.x),
                       mix(hashStone(i+d.yxz),hashStone(i+d.xxy),f.x),f.y),
                   mix(mix(hashStone(i+d.yyx),hashStone(i+d.xyx),f.x),
                       mix(hashStone(i+d.yxx),hashStone(i+1.),f.x),f.y),f.z);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p=masonry*vec3(2.8,4.5,2.8);
      float n=.55*vein(p)+.3*vein(p*3.8)+.15*vein(p*13.);
      float ember=step(.96,diffuseColor.r)*step(diffuseColor.g,.16);
      diffuseColor.rgb *= .48+floor(10.*n)*.115;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19,.21,.062), .54*smoothstep(.61,.76,n));
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += ember*fire*vec3(3.,1.12,.16);
    `);
  };
}

export async function loadSentinel(ctx: GameContext) {
  const gltf = await modelLoader().loadAsync(import.meta.env.BASE_URL + 'models/nobetci/sentinel.glb');
  const root = gltf.scene;
  const mixer = new T.AnimationMixer(root);
  const mesh = root.getObjectByName('Citadel') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const fire = {value:1};
  limestone(mesh.material, fire);
  const nodes = ['seam_wrist_l','seam_wrist_r','core_bell'].map(name => root.getObjectByName(name)!);
  const lamp = new T.PointLight(0xff8a21, 3, 4);
  lamp.position.set(0,.19,-1.98);
  nodes[2].add(lamp);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const brush=canvas.getContext('2d')!;
  const glow=brush.createRadialGradient(48,48,0,48,48,48);
  glow.addColorStop(0,'#ffc14c');
  glow.addColorStop(.32,'#ff8e2440');
  glow.addColorStop(1,'#ff771100');
  brush.fillStyle=glow;
  brush.fillRect(0,0,96,96);
  const texture=new T.CanvasTexture(canvas);
  const halo=new T.SpriteMaterial({map:texture,blending:T.AdditiveBlending,depthWrite:false});
  const sprite=new T.Sprite(halo);
  sprite.position.set(0,.73,-1.41);
  sprite.scale.setScalar(2.48);
  nodes[2].add(sprite);
  const column = root.getObjectByName('column')!;
  const warning = new T.Mesh(new T.PlaneGeometry(2,2,16,16),new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{ progress:{value:0} },
    vertexShader:`varying vec2 p;
      void main(){ p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 p; uniform float progress;
      void main(){
        float r=length(p);
        if(r>1.)discard;
        float teeth=step(.7,cos(atan(p.y,p.x)*32.))*step(.85,r);
        float light=step(.97,r)+.6*teeth+(1.-smoothstep(.0,.05,abs(r-progress)));
        gl_FragColor=vec4(1.,.045+light*.32,.012,.34+light*.66);
        #include <colorspace_fragment>
      }`,
  }));
  warning.rotation.x=-Math.PI/2;
  warning.visible=false;
  ctx.scene.add(warning);
  const actions = new Map(gltf.animations.map(a => [a.name, mixer.clipAction(a)]));
  let current: T.AnimationAction | undefined;
  let previous: T.AnimationAction | undefined;
  ctx.scene.add(root);
  return {
    root, nodes,
    telegraph(point:T.Vector3,radius:number,progress:number){
      warning.visible=progress>=0;
      if(!warning.visible) return;
      if (!warning.position.equals(point) || warning.scale.x!==radius) {
        const vertices=warning.geometry.attributes.position;
        for(let i=0;i<vertices.count;i++){
          const x=point.x+vertices.getX(i)*radius;
          const z=point.z-vertices.getY(i)*radius;
          vertices.setZ(i,(ctx.terrain.heightAt(x,z)-point.y+.046)/radius);
        }
        vertices.needsUpdate=true;
      }
      warning.position.copy(point);
      warning.scale.setScalar(radius);
      warning.material.uniforms.progress.value=progress;
    },
    sample(clip: Clip, time: number, broken = 0, power = 1, range=12) {
      const act = actions.get(clip)!;
      if (act !== current) {
        previous?.stop();
        previous = clip==='sleep'||clip==='awaken'?undefined:current;
        if(!previous) current?.stop();
        current = act.reset().play();
      }
      if(previous){
        const weight=T.MathUtils.smoothstep(time,0,.32);
        previous.setEffectiveWeight(1-weight);
        act.setEffectiveWeight(weight);
        if(weight>=1){
          previous.stop();
          previous=undefined;
        }
      } else act.setEffectiveWeight(1);
      act.time = T.MathUtils.clamp(time, 0, act.getClip().duration - .00001);
      mixer.update(0);
      for (let i=0; i<2; i++) nodes[i].scale.setScalar((broken & (1<<i)) ? .001 : 1);
      if(clip==='throw' && time>=2){
        const flight=T.MathUtils.smoothstep(time,2,2.6);
        column.position.z-=(range-12)*flight;
        column.position.y+=3*flight*(1-flight);
      }
      fire.value = power;
      halo.opacity=power*.57;
      lamp.intensity = power*7;
      root.updateMatrixWorld(true);
    },
    dispose() {
      root.removeFromParent();
      warning.removeFromParent();
      warning.geometry.dispose();
      warning.material.dispose();
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.skeleton.dispose();
      lamp.dispose();
      texture.dispose();
      halo.dispose();
    },
  };
}
