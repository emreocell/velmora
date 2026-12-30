import * as T from 'three';
import type { Lab, GameContext } from '../contracts';
import { Assets } from '../core/assets';

const kit = [
  'su-degirmeni',
  'kopru', 'kuyu', 'kovanlar', 'camasir',
  'saman-arabasi', 'pazar', 'fener', 'cit', 'fici',
  'sandik', 'firin', 'mabet', 'harabe-kemer', 'merdiven-3',
  'duvar', 'duvar-kose', 'duvar-yikik', 'duvar-kapi', 'merdiven-6',
] as const;
type Piece = typeof kit[number];
const radians = T.MathUtils.degToRad;
/** Meydanın evleri elde kurulmuş yapılardır; kendi dokularıyla durur. */
const houses = [
  ['ev', -8.3, -1.3, 55], ['han', 8.7, -3.4, -32], ['kucuk', -6.7, -10.3, 12], ['atolye', 10.2, 7.1, -66], ['degirmen', -.97, -17.5, 15],
] as const;

function lighting({ scene, renderer, quality }: GameContext, square: boolean) {
  scene.background = new T.Color(square ? '#ffe1b0' : '#d8d4cb');
  const sun = new T.DirectionalLight('#ffe3ad', square ? 3.68 : 3.12);
  sun.position.set(-24, 20, square ? 9 : 16);
  scene.add(sun, new T.HemisphereLight('#b3c7ff', '#ccafc3', 1.68));
  if (!square || quality === 'low') return;
  renderer.shadowMap.enabled = sun.castShadow = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const resolution = quality === 'high' || quality === 'ultra' ? 2048 : 1024;
  sun.shadow.mapSize.set(resolution, resolution);
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 18, bottom: -18, far: 80 });
  sun.shadow.normalBias = .013;
  sun.shadow.bias = -.00079;
  sun.shadow.radius = 2;
}

function exhibit(ctx: GameContext, models: Map<Piece, T.Object3D>, query: URLSearchParams) {
  const aspect = innerWidth / innerHeight;
  const cols = models.size === 1 ? 1 : 5;
  const zoom = query.has('uzak') ? .48 : 1;
  const cam = new T.OrthographicCamera(-aspect, aspect, 1, -1, .01, 40);
  cam.position.z = 10;
  const angle = radians(Number(query.get('angle') ?? 34));
  const pitch = radians(Number(query.get('pitch') ?? 14));
  const ellipse = new T.PlaneGeometry();
  const shadow = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 coords;
      void main() {
        coords = 2. * uv - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 coords;
      void main() {
        float shade = 1. - smoothstep(.05, 1., length(coords));
        gl_FragColor = vec4(.113,.087,.13,.33 * shade);
        #include <colorspace_fragment>
      }`,
  });
  const shadows = new T.InstancedMesh(ellipse, shadow, models.size);
  ctx.scene.add(shadows);
  const footprint = new T.Matrix4();
  const ground = new T.Vector3();
  let i = 0;
  for (const root of models.values()) {
    const pivot = new T.Group();
    pivot.add(root);
    pivot.rotation.set(pitch, -angle, 0);
    const box = new T.Box3().setFromObject(pivot, true);
    const size = box.getSize(new T.Vector3());
    const scale = zoom * 1.79 / cols / Math.max(size.y, size.x / aspect);
    pivot.scale.setScalar(scale);
    pivot.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
    pivot.position.x += aspect * ((i % cols + .5) * 2 / cols - 1);
    pivot.position.y += 1 - (Math.floor(i / cols) + .5) * 2 / cols;
    const width = size.x * scale;
    const depth = new T.Box3().setFromObject(root, true).getSize(ground).z;
    footprint.makeScale(width * 1.16, Math.max(depth * scale * Math.sin(pitch) * 1.6, width * .1), 1);
    footprint.setPosition(pivot.position.x, pivot.position.y - .008 * zoom, -3);
    shadows.setMatrixAt(i, footprint);
    const glow = root.getObjectByName('hale');
    if (glow) glow.position.set(0, 0, .32).applyQuaternion(pivot.quaternion.clone().invert());
    ctx.scene.add(pivot);
    i++;
  }
  addEventListener('resize', () => {
    const viewport = innerWidth / innerHeight;
    const halfHeight = Math.max(1, aspect / viewport);
    cam.top = halfHeight;
    cam.bottom = -halfHeight;
    cam.right = halfHeight * viewport;
    cam.left = -cam.right;
    cam.updateProjectionMatrix();
  });
  return cam;
}

function landscape(ctx: GameContext) {
  const { scene, quality } = ctx;
  const { range: r, next } = ctx.rng.fork('vadi');
  scene.fog = new T.FogExp2('#f8d4bd', .0165);
  const sky = new T.Mesh(new T.SphereGeometry(150, 40, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      float hash(vec2 p){return fract(sin(dot(p,vec2(72.5,94.1)))*1245.13);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        float h=clamp(d.y*2.4,0.,1.);
        vec3 sky=mix(vec3(1.,.61,.29),vec3(.18,.36,.71),smoothstep(.02,1.,h));
        vec2 uv=vec2(d.x*5.,d.y*13.+d.x*1.9);
        float cloud=.58*noise(uv)+.24*noise(uv*3.)+.12*noise(uv*8.)+.06*noise(uv*19.);
        sky=mix(sky,mix(vec3(.89,.43,.37),vec3(1.,.83,.56),cloud),
                smoothstep(.5,.68,cloud)*.93);
        float glow=max(0.,dot(d,normalize(vec3(-.58,.22,-1.))));
        gl_FragColor=vec4(sky+vec3(.78,.49,.2)*pow(glow,16.),1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const path = (x: number, z: number) => Math.abs(x - Math.sin(z * .38) * 1.16)
    - 2.15 - 4 * Math.exp(-Math.pow((z - 2) / 4, 2));
  const floor = new T.PlaneGeometry(64, 64, 196, 196).rotateX(-Math.PI / 2);
  const colors = [];
  const field = new T.Color('#929642');
  const p = floor.attributes.position;
  const color = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const patch = Math.sin(2.3*x + z) * .22 + Math.cos(3*z - x) * .15;
    const edge = path(x,z) + patch + r(-.37,.37);
    color.set('#dbac77').lerp(field, T.MathUtils.smoothstep(edge, -.5, .58));
    color.multiplyScalar(.92 + patch * .26 + r(-.14,.17));
    colors.push(color.r, color.g, color.b);
    p.setY(i, r(-.035,.009));
  }
  floor.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const land = new T.Mesh(floor, new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  land.receiveShadow = true;
  scene.add(land);

  const stone = new T.SphereGeometry(1, 6, 4);
  const brush = new T.Object3D();
  const matte = new T.MeshLambertMaterial({ side: T.DoubleSide });
  function scatter(geometry: T.BufferGeometry, count: number, shadows = false) {
    const group = new T.InstancedMesh(geometry, matte, count);
    group.count = 0;
    group.castShadow = shadows;
    group.receiveShadow = true;
    scene.add(group);
    return (x: number, y: number, z: number, w: number, h: number, d: number, tint: string) => {
      brush.position.set(x,y,z);
      brush.rotation.set(0, r(0, Math.PI * 2), r(-.08,.08));
      brush.scale.set(w,h,d);
      brush.updateMatrix();
      group.setMatrixAt(group.count, brush.matrix);
      group.setColorAt(group.count++, color.set(tint).multiplyScalar(r(.72,1.18)));
    };
  }
  const ridges = new T.PlaneGeometry(155, 1, 213, 12);
  const positions = ridges.attributes.position;
  const tones: number[] = [];
  const violet = new T.Color('#405589'), amber = new T.Color('#db9d7d');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), f = positions.getY(i) + .5;
    const ridge = 16 + 3.3*Math.sin(x*.15) + 1.6*Math.sin(x*.39) + .8*Math.cos(x*.74);
    positions.setXYZ(i, x + r(-.3,.3), f*ridge - 2 + r(-.51,.51), -46 + 6*(1-f) + r(-1,1));
    color.copy(violet).lerp(amber, Math.max(0,f-.68)*r(0,2.95));
    tones.push(color.r,color.g,color.b);
  }
  ridges.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  ridges.computeVertexNormals();
  scene.add(new T.Mesh(ridges, new T.MeshLambertMaterial({ vertexColors: true })));
  const crown = new T.SphereGeometry(1, 9, 8);
  const tips = crown.attributes.position;
  for (let i = 0; i < tips.count; i++) {
    const radius = r(.68,1.21);
    tips.setXYZ(i,tips.getX(i)*radius,tips.getY(i),tips.getZ(i)*radius);
  }
  const spray = new T.BufferGeometry();
  const blades: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a), h = r(.25,1);
    blades.push(0,-.45,0, x*.56-z*.27,h*.45,z*.56+x*.27, x,h,z,
      0,-.45,0, x,h,z, x*.51+z*.26,h*.55,z*.51-x*.26);
  }
  spray.setAttribute('position', new T.Float32BufferAttribute(blades,3));
  spray.computeVertexNormals();
  const pine = scatter(spray, 70 * 8 * 34);
  const tree = scatter(crown, 560, true);
  for (let i = 0; i < 70; i++) {
    const x = r(-28,28), z = Math.abs(x) > 14 ? r(-20,6) : r(-29,-16);
    const height = r(4,10);
    for (let j = 0; j < 8; j++) {
      const width = (1-j*.091)*height*.114;
      for (let k = 0; k < 34; k++) {
        const phase = k*2.4, reach = r(.25,1)*width;
        pine(x + reach*Math.cos(phase), height*(.09+j*.115+r(-.05,.08)), z+reach*Math.sin(phase),
          width*.69, height*.084, width*.67, k%4 ? '#405837' : '#76813d');
      }
      tree(x + r(-.18,.18), height*(.1+j*.118), z, width, height*.222, width,
           j > 5 ? '#65733c' : '#304c37');
    }
  }
  const paving = scatter(stone, 1300);
  for (let i = 0; i < 1300; i++) {
    const x = r(-8,8), z = r(-8,16);
    if (path(x,z) < .6) paving(x,0,z,r(.064,.31),r(.018,.049),r(.09,.29),next() < .5 ? '#eac38b' : '#c39975');
  }
  const stalk = new T.ConeGeometry(.042, 1, 4, 1, true).translate(0,.5,0);
  const density = quality === 'low' ? 6100 : 25800;
  const grass = scatter(stalk, density);
  const petals = scatter(new T.SphereGeometry(1, 5, 3), density);
  const flowers = ['#de402a','#fff3c1','#fabc2e','#7b78e6'];
  for (let i = 0; i < density; i++) {
    const z = r(-7,16), x = r(-13,13);
    if (path(x,z) < r(-.66,.41)) continue;
    const h = r(.09,.49) * (1 + .32 * Math.cos(2*x+z));
    grass(x,-.02,z,1,h,1,next() < .55 ? '#9eaa3e' : '#c4b34b');
    if (next() < .16) petals(x,h,z,.058,.036,.048,flowers[Math.floor(next()*flowers.length)]);
  }
  const leaves = scatter(spray, 2600, true);
  for (const [x,y,z,w,h] of [
    [-6.1,.43,4.2,1.83,.67], [7.84,.53,3.94,2.09,.74],
    [-5.4,.41,8,1.5,.72], [4.4,.36,8.95,1.45,.58],
    [-4.1,.38,-1.3,1.25,.62], [2.3,.29,-5,1.27,.77],
    [-4.2,1.3,-8,2,2.1], [6.25,1.5,-8,2,2.32],
  ]) {
    for (let i = 0; i < 320; i++) {
      const a = r(0, Math.PI * 2), b = r(-1,1);
      const spread = Math.sqrt(1-b*b)*r(.33,1);
      const u = x + w*spread*Math.cos(a), v = y + h*b, depth = z + spread*Math.sin(a);
      const size = r(.065,.17);
      leaves(u,v,depth,size*1.27,size,size*1.31,
        b > .36 ? '#afad36' : b > -.15 ? '#788136' : '#495a2d');
      if (y < 1 && i%5 === 0) petals(u,v+.07,depth+.14,.089,.078,.068,i%3 ? '#ffca31' : '#e44536');
    }
  }
}

function village(ctx: GameContext, models: Map<Piece, T.Object3D>) {
  landscape(ctx);
  const { scene } = ctx;
  function put(name: Piece, x: number, z: number, angle = 0) {
    const model = models.get(name)!;
    model.position.set(x,0,z);
    model.rotation.y = radians(angle);
    scene.add(model);
  }
  put('su-degirmeni', -15.5, -9, 47);
  put('harabe-kemer', 1.36, -8, -4);
  put('kuyu', -2.87, 2.2, -14);
  put('pazar', 4.63, 3.13, -28);
  put('camasir', -6.87, 4.69, 23);
  put('fener', 2.36, 6.47, -5);
  put('kovanlar', -5.18, 7.52, 12);
  put('duvar-yikik', -3.61, 9.29, 15);
  put('duvar-kose', 3.86, 8.73, -17);
  put('duvar-kapi', -6.59, 10.01, 15);
  put('saman-arabasi', 6.14, 7.12, -63);
  put('firin', -3.64, -4, 26);
  put('sandik', 3.76, 4.49, 12);
  put('fici', -4.5, 2.25);
  put('cit', 3.49, -6.1, -12);
  put('duvar', -3.32, -6.79);
}

function lantern(anchor: T.Object3D, square: boolean) {
  const lamp = new T.PointLight(0xffa141, square ? 6 : .01, square ? 4 : .08);
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const radius = Math.hypot(i % size - 31.5, Math.floor(i / size) - 31.5) / 32;
    const strength = Math.max(0, 1 - radius);
    pixels.set([255, 150, 48, 255 * Math.min(1, 1.5 * strength ** 4)], i * 4);
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const glow = new T.Sprite(new T.SpriteMaterial({
    map, blending: T.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  glow.name = 'hale';
  glow.position.z = .3;
  glow.scale.set(2, 2.25, 1);
  anchor.add(lamp, glow);
  const power = lamp.intensity;
  return (t: number) => {
    const flicker = .93 + .046 * Math.sin(t * Math.PI * 4) + .024 * Math.sin(t * Math.PI * 7);
    glow.material.opacity = flicker;
    lamp.intensity = power * flicker;
  };
}

function disposeScene(scene: T.Scene) {
  const resources = new Set<{ dispose(): void }>();
  scene.traverse(obj => {
    if (obj instanceof T.DirectionalLight || obj instanceof T.InstancedMesh) resources.add(obj);
    if (obj instanceof T.Mesh || obj instanceof T.Sprite) {
      resources.add(obj.geometry);
      resources.add(obj.material);
      if (obj.material.map) resources.add(obj.material.map);
    }
  });
  resources.forEach(resource => resource.dispose());
}

const lab: Lab = {
  duration: 120,
  async start({ ctx, query, setView }) {
    const square = query.get('view') === 'meydan';
    const { scene, renderer } = ctx;
    lighting(ctx, square);
    const names = kit.filter(k => square ? !['mabet', 'merdiven-3', 'merdiven-6', 'kopru'].includes(k)
      : !query.has('model') || query.get('model') === k);
    if (!names.length) throw new Error('Bilinmeyen köy modeli');
    const models = new Map<Piece, T.Object3D>();
    const cloth: T.Object3D[] = [];
    const spin: T.Object3D[] = [];
    let flame: ((t: number) => void) | undefined;
    let shared: T.MeshStandardMaterial | undefined;
    for (const name of names) {
      const root = await ctx.loadModel('./models/koy/' + name + '.glb');
      models.set(name, root);
      const materials = new Set<T.MeshStandardMaterial>();
      root.traverse(obj => {
        if (obj.name.startsWith('cloth_')) cloth.push(obj);
        if (obj.name.startsWith('spin_')) spin.push(obj);
        if (obj.name.startsWith('light_')) flame = lantern(obj, square);
        if (!(obj instanceof T.Mesh)) return;
        if (obj.name.startsWith('col_')) { obj.visible = false; return; }
        obj.castShadow = obj.receiveShadow = true;
        materials.add(obj.material);
        shared ??= obj.material;
        obj.material = shared;
      });
      for (const m of materials) {
        if (m === shared) continue;
        m.map?.dispose();
        m.dispose();
      }
    }
    const camera = square ? ctx.camera : exhibit(ctx, models, query);
    if (square) {
      village(ctx, models);
      // Sıkıştırılmış model: lab yükleyicisinin çözücüsü yok.
      const assets = new Assets(renderer);
      for (const [name, x, z, angle] of houses) {
        const house = await assets.loadModel('./models/koy2/' + name + '.glb');
        house.position.set(x, 0, z);
        house.rotation.y = radians(angle);
        house.traverse(obj => { if (obj.name.startsWith('col_')) obj.visible = false; else obj.castShadow = obj.receiveShadow = true; });
        scene.add(house);
      }
      setView([-.35, 2.28, 18.8], [.31, 3.84, -4], 43);
    }
    const animate = (t: number) => {
      flame?.(t);
      for (let i = 0; i < spin.length; i++) {
        const part = spin[i];
        if (part.name === 'spin_x') part.rotation.x = t * Math.PI / 6;
        else part.rotation.z = -t * Math.PI / 10;
      }
      for (let i = 0; i < cloth.length; i++) {
        cloth[i].rotation.x = -.14 + .19 * Math.sin(t * Math.PI + i) + .09 * Math.sin(t * Math.PI * 1.5 - i);
      }
    };
    animate(0);
    addEventListener('pagehide', event => {
      if (event.persisted) return;
      renderer.setAnimationLoop(null);
      disposeScene(scene);
    });
    return {
      update(_dt, time) { animate(time); },
      reset() { animate(0); },
      render() { renderer.render(scene, camera); },
    };
  },
};
export default lab;
