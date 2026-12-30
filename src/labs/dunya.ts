/** Dünya: lab.html?lab=dunya&cam=kus|altinova|koy|disler|kutuphane|bogaz|krater|ucus&saat=17.5&agac=0&bak=x,y,z,x,y,z&gizle=gok,akim,su,arazi,kaya */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Lab, Rng } from '../contracts';
import { makeCurrentsView } from '../world/layout/currentsView';
import { WorldWater } from '../world/water';
import { BRUSH_GLSL } from '../world/terrain/brush';
import { LIGHT_GLSL } from '../world/terrain/light';
import { WorldTerrain } from '../world/terrain';

type View = readonly [pos: [number, number, number], look: [number, number, number], fov: number];
const VIEWS: Record<string, View> = {
  kus: [[-336, 720, 1200], [32, 0, -32], 50],
  altinova: [[96, 62, 788], [-10, 62, 276], 50],
  koy: [[862, 74, 504], [522, 34, 292], 50],
  disler: [[-324, 196, 310], [-594, 176, 154], 55],
  kutuphane: [[-392, 82, -236], [-544, 52, -396], 52],
  bogaz: [[434, 40, -44], [668, 4, -212], 52],
  krater: [[177, 385, -458], [72, 205, -663], 56],
};
/** 60 saniyelik uçuş: gözlemevinden kalkar, yedi bölgenin üstünden geçer, eve döner. */
const FLIGHT: [number, number, number][] = [
  [0, 104, 40], [20, 122, 130], [70, 104, 312], [10, 70, 536], [118, 88, 714], [318, 128, 502], [532, 96, 434], [792, 62, 414], [842, 88, 214], [640, 170, 10], [630, 168, 144], [510, 120, 40], [568, 46, -132], [748, 60, -172],
  [628, 190, -352], [356, 300, -438], [216, 350, -472], [32, 320, -648], [-160, 300, -594], [-402, 190, -496], [-494, 92, -376], [-520, 150, -160], [-424, 210, -42], [-444, 218, 144], [-584, 214, 204], [-604, 220, 334], [-392, 206, 342], [-266, 170, 178], [-90, 128, 90], [-30, 112, 60],
];
const FLIGHT_SECONDS = 60, LOOK_AHEAD = 0.022, BANK = 0.5, GAZE_DROP = 14;

const SKY = /* glsl */ `
varying vec3 vDir; ${BRUSH_GLSL}${LIGHT_GLSL}
float puff(float n) { return 1. - abs(n - .5) * 3.4; }
/** Kümülüs yığını: geniş kütle, üstüne kıvrımlı kabarıklıklar. */
float heap(vec2 a) { return textureLod(uNoise, a * vec2(3., 1.5) + vec2(0., .13), 0.).r * .7 + puff(textureLod(uNoise, a * vec2(14., 4.5), 0.).g) * .14 + puff(textureLod(uNoise, a * vec2(37., 12.), 0.).b) * .06; }
void main() {
  vec3 d = normalize(vDir), c = skyTone(d); vec2 a = vec2(atan(d.z, d.x) / 6.28318 + uTime * .0003, d.y); vec4 stroke = textureLod(uBrush, a * vec2(9., 2.6), 0.); c *= .965 + stroke.r * .07;
  a += (stroke.gb - .5) * vec2(.003, .009); float sunward = atan(uSunDir.z, uSunDir.x) / 6.28318 - a.x; sunward -= floor(sunward + .5);
  float here = heap(a), bank = mix(.43, .6, smoothstep(.1, .62, d.y)), body = smoothstep(bank - .015, bank + .07, here + (stroke.r - .5) * .03) * smoothstep(-.01, .05, d.y), lit = here - heap(a + vec2(sin(sunward * 6.28318) * .012, .02));
  vec3 shade = mix(uSkyLight, uAirColor, .55) * vec3(1.02, .98, .96), glow = mix(uAirSun, vec3(1., .98, .95), .5) * (.86 + .24 * stroke.r); vec3 cloud = mix(shade, glow, clamp(smoothstep(-.05, .06, lit + (stroke.r - .5) * .04) + smoothstep(.07, .0, here - bank) * .4, 0., 1.));
  c = mix(c, mix(cloud, c, exp(-max(d.y, 0.) * 9.) * .55), body * .9);
  float disc = dot(d, uSunDir); c += uSunColor * (smoothstep(.99935, .9996, disc) * 1.4 + pow(max(disc, 0.), 260.) * .3);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

/** Serpme yoğunluğunu gösteren yalın vekiller; gerçek bitkiyi `world/vegetation` koyar. */
const PROXY_VERTEX = 'attribute float aTone; varying vec3 vWorld, vNormal; varying float vTone; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vWorld = w.xyz; vNormal = normalize(mat3(instanceMatrix) * normal); vTone = aTone; gl_Position = projectionMatrix * viewMatrix * w; }';
const PROXY = /* glsl */ `
varying vec3 vWorld, vNormal; varying float vTone; uniform sampler2D uRockTint; ${BRUSH_GLSL}${LIGHT_GLSL}
void main() {
  vec3 p = vWorld, n = normalize(vNormal); vec4 stroke = brushAt(p.xy + p.zz, dFdx(p.xy + p.zz), dFdy(p.xy + p.zz), brushScale(distance(cameraPosition, p)) - .6);
  vec3 leaf = tone3(vec3(.025, .075, .045), mix(vec3(.06, .16, .05), vec3(.17, .2, .05), vTone), mix(vec3(.24, .36, .09), vec3(.5, .42, .12), vTone), clamp(stroke.r * .8 + n.y * .3, 0., 1.));
  #ifdef ROCK
  leaf = texture(uRockTint, worldUv(p.xz)).rgb * (.35 + .8 * stroke.r);
  #endif
  gl_FragColor = vec4(applyAir(paintLight(leaf, normalize(n + (stroke.rgb - .5) * .9), sunAt(p + vec3(0., 2., 0.)), .55 + .45 * n.y), p), 1.);
  #include <colorspace_fragment>
}`;
const PROXY_STEP = 8, PROXY_REACH = 1250;

function proxies(terrain: WorldTerrain, rng: Rng): THREE.Object3D {
  const lump = (g: THREE.BufferGeometry, rough: number): THREE.BufferGeometry => { const p = g.getAttribute('position'), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + Math.sin(v.x * 5.1 + v.y * 3.7 + v.z * 4.3) * rough; p.setXYZ(i, v.x * k, v.y, v.z * k); } g.computeVertexNormals(); return g; };
  const blob = (r: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, 1).scale(1.1, 0.85, 1.1).translate(x, y, z);
  const kinds = [lump(mergeGeometries([blob(2.5, 0, 3.6, 0), blob(1.8, 1.9, 2.6, 0.7), blob(1.7, -1.6, 2.8, 1.1), blob(1.6, 0.1, 2.4, -1.9), new THREE.CylinderGeometry(0.25, 0.45, 3, 5).toNonIndexed().translate(0, 1, 0)]), 0.12), lump(new THREE.CylinderGeometry(0.15, 1.15, 11, 8, 4).translate(0, 5, 0), 0.1), lump(new THREE.IcosahedronGeometry(1, 1).scale(1.5, 1, 1.2), 0.22)];
  const spots: number[][][] = [[], [], []], n = new THREE.Vector3(), { maps, field } = terrain;
  for (let z = -PROXY_REACH; z < PROXY_REACH; z += PROXY_STEP) for (let x = -PROXY_REACH; x < PROXY_REACH; x += PROXY_STEP) {
    const px = x + rng.range(0, PROXY_STEP), pz = z + rng.range(0, PROXY_STEP), roll = rng.next(), size = rng.range(0.65, 1.35), y = field.groundAt(px, pz); if (y < 1 || field.normalAt(px, pz, n).y < 0.55) continue;
    if (roll < maps.sample('tree', px, pz) * 0.8) spots[rng.next() < 0.28 + maps.sample('froststrait', px, pz) * 9 ? 1 : 0]!.push([px, y - 0.3, pz, size]); else if (roll > 1 - maps.sample('rocks', px, pz) * 0.16) spots[2]!.push([px, y, pz, size * size * 1.3]);
  }
  const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  kinds.forEach((g, k) => {
    const list = spots[k]!, mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ defines: k === 2 ? { ROCK: 1 } : {}, uniforms: { ...terrain.uniforms, uRockTint: { value: terrain.maps.rockTint } }, vertexShader: PROXY_VERTEX, fragmentShader: PROXY }), list.length), tone = new Float32Array(list.length);
    list.forEach(([x, y, z, s], i) => { tone[i] = rng.next(); mesh.setMatrixAt(i, m.compose(n.set(x!, y!, z!), q.setFromAxisAngle(up, rng.range(0, 6.3)), new THREE.Vector3(s, s! * (k === 1 ? 1.15 : 1), s))); });
    g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 1)); mesh.frustumCulled = false; group.add(mesh);
  });
  return group;
}

const lab: Lab = {
  duration: FLIGHT_SECONDS,
  async start({ ctx, setView, query }) {
    const terrain = new WorldTerrain(); Object.assign(ctx, { terrain: await terrain.load() }); ctx.atmosphere.hour = Number(query.get('saat') ?? ctx.atmosphere.hour);
    const cam = query.get('cam') ?? 'kus', view = VIEWS[cam] ?? VIEWS.kus!, look = query.get('bak')?.split(',').map(Number); if (look?.length === 6) setView([look[0]!, look[1]!, look[2]!], [look[3]!, look[4]!, look[5]!], view[2]); else setView(...view); await terrain.init(ctx);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: terrain.uniforms, side: THREE.BackSide, depthWrite: false, fragmentShader: SKY, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = (projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.)).xyww; }' }));
    sky.frustumCulled = false; sky.renderOrder = 10; ctx.scene.add(sky);
    const water = new WorldWater(terrain); water.init(ctx); const currents = makeCurrentsView(terrain.uniforms, ctx.quality); ctx.scene.add(currents); if (query.get('agac') !== '0') ctx.scene.add(proxies(terrain, ctx.rng.fork('proxies')));

    const parts: Record<string, THREE.Object3D> = { gok: sky, akim: currents, su: water.group, arazi: terrain.group, kaya: terrain.rocks.group }; for (const name of query.get('gizle')?.split(',') ?? []) if (parts[name]) parts[name].visible = false;

    const path = new THREE.CatmullRomCurve3(FLIGHT.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), at = new THREE.Vector3(), ahead = new THREE.Vector3(), turn = new THREE.Vector3();
    const fly = (time: number): void => {
      const k = THREE.MathUtils.clamp(time / FLIGHT_SECONDS, 0, 1), ease = k * k * (3 - 2 * k) * 0.35 + k * 0.65; path.getPointAt(ease, at); path.getPointAt(Math.min(1, ease + LOOK_AHEAD), ahead); path.getTangentAt(Math.min(1, ease + LOOK_AHEAD * 1.6), turn);
      if (ahead.distanceToSquared(at) < 1) ahead.copy(at).add(turn); ahead.y -= GAZE_DROP; const c = ctx.camera as THREE.PerspectiveCamera; c.position.copy(at); c.lookAt(ahead); const e = c.matrix.elements; c.rotateZ(-(turn.x * e[0]! + turn.z * e[2]!) * BANK);
      if (c.fov !== 60) { c.fov = 60; c.updateProjectionMatrix(); }
    };
    return {
      update: (dt, time) => { if (cam === 'ucus') fly(time); terrain.update(dt, time); },
      reset: () => terrain.snap(),
    };
  },
};
export default lab;
