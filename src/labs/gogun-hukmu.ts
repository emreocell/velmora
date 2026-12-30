/** Göğün Hükmü sahnesi. Sorgu: cam=omuz|genis|ust|icinde (denetim için yakin|muhur), seed, fx=0 (büyüsüz), olc=<sn> (o andaki ek yükü yazar). */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Combatant, Damage, EventBus, GameContext, Lab, Rng, SpellInstance, Weapon } from '../contracts';
import { STAFF_STORM, warmStorm } from '../combat/spells/staff-storm';
import { extraCost, flow } from '../fx/cost';
import { NOISE2 } from '../fx/particles/glsl';
import { Rain } from '../fx/particles/rain';

const CASTER = new THREE.Vector2(0, 0);
const TARGET = new THREE.Vector2(26, -88);
const SUN_DIR = new THREE.Vector3(-0.72, 0.24, -0.66).normalize();
const IMPULSES = 4;
const TUFTS = { low: 9000, mid: 22000, high: 42000, ultra: 42000 } as const;
const DROPS = { low: 900, mid: 2200, high: 4200, ultra: 4200 } as const;

const height = (x: number, z: number): number => {
  const d = Math.hypot(x - TARGET.x, z - TARGET.y), rise = THREE.MathUtils.smoothstep(Math.hypot(x, z), 6, 40);
  return (5 * Math.sin(x * 0.017 + 0.6) * Math.cos(z * 0.014 + 0.4) + 1.6 * Math.sin(x * 0.043 + z * 0.03)) * rise + 0.35 * Math.sin(x * 0.13) * Math.sin(z * 0.11) + 12 * Math.exp(-(d * d) / 700) - 5 * Math.exp(-((z + 42) ** 2) / 500) * rise;
};

const useHills = (ctx: GameContext): void => {
  const e = 0.5;
  Object.assign(ctx.terrain, {
    heightAt: height,
    normalAt: (x: number, z: number, o: THREE.Vector3) => o.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(),
    raycast: (o: THREE.Vector3, d: THREE.Vector3, max: number, out: THREE.Vector3) => { for (let t = 0; t < max; t += 0.25) if (out.copy(d).multiplyScalar(t).add(o).y <= height(out.x, out.z)) return out; return null; },
  });
};

// --- gökyüzü ---

const SKY_FRAG = /* glsl */ `
uniform float uDarken, uFlash, uTime; uniform vec3 uTint, uSunDir, uFog; varying vec3 vDir;
${NOISE2}
float ridge(vec2 way, float f, float seed) { return fbm2(way * f + seed) * .75 + .25 * (1. - abs(noise2(way * f * 3.1 + seed + 9.) * 2. - 1.)); }
void main() {
  vec3 d = normalize(vDir); float y = d.y, sun = max(dot(d, uSunDir), 0.), side = max(dot(normalize(d.xz), normalize(uSunDir.xz)), 0.);
  vec3 c = mix(vec3(.60, .24, .15), vec3(.27, .13, .24), smoothstep(0., .24, y)); c = mix(c, vec3(.055, .085, .25), smoothstep(.12, .7, y));
  c = mix(c, vec3(.95, .34, .08), pow(side, 4.) * smoothstep(.34, 0., y) * .9);
  vec2 u = d.xz / (max(y, 0.) + .16); u += (vec2(noise2(u * 2.2), noise2(u * 2.2 + 31.)) - .5) * .22;
  float dab = noise2(vec2(u.x * 7. + u.y * 2., u.y * 19.)), fleck = noise2(vec2(u.x * 19. - u.y * 7., u.y * 40. + 5.)), rough = (dab - .5) * .16 + (fleck - .5) * .1;
  vec2 v = vec2(u.x * .8 + uTime * .006, u.y * 1.5); float cloud = fbm2(v), cover = smoothstep(.46, .6, cloud + rough) * smoothstep(.0, .09, y);
  float lit = clamp(.42 + (cloud - fbm2(v + normalize(uSunDir.xz) * .22)) * 3.4 + rough * 1.6, 0., 1.);
  vec3 cc = mix(vec3(.12, .07, .19), mix(vec3(.58, .24, .2), vec3(1.25, .56, .16), pow(sun, 3.)), lit);
  c = mix(c, cc, cover * .85); c *= .9 + .2 * mix(dab, fleck, .4);
  c += vec3(1.6, .9, .4) * pow(sun, 60.) * .7 + vec3(9., 6.5, 3.6) * smoothstep(.99925, .9996, sun);
  vec2 way = normalize(d.xz); float storm = uDarken * mix(1., .5, pow(side, 3.) * smoothstep(.3, .02, y));
  vec3 dark = dot(c, vec3(.3, .5, .2)) * vec3(.42, .3, .85) * .55; c = mix(c, dark, storm * .88) * mix(vec3(1.), uTint, uDarken * .6);
  c += vec3(.22, .13, .5) * uFlash * (.2 + .5 * smoothstep(.6, 0., y)) * (.6 + .8 * dab);
  for (int i = 0; i < 3; i++) {
    float k = float(i), top = mix(.118, .036, k * .5) * (.45 + 1.1 * ridge(way, 4. + k * 3.5, k * 13. + 2.));
    // sırtın güneşe bakan yüzü aydınlık; sınır aşağı indikçe dalgalanır
    vec2 along = vec2(-way.y, way.x), face = way + along * (noise2(way * 26. + y * 70. + k * 7.) - .5) * min(top - y, .05) * 1.6; float f = 4. + k * 3.5, seed = k * 13. + 2., tilt = ridge(face + along * .012, f, seed) - ridge(face - along * .012, f, seed);
    float facet = smoothstep(-.045, .045, tilt * clamp(dot(along, -uSunDir.xz) * 6., -1., 1.)) * .7 + .3 * noise2(way * 60. + y * 150.);
    vec3 rock = mix(vec3(.10, .072, .175), vec3(.022, .026, .07), k * .5) * (.82 + .32 * facet);
    rock = mix(rock, uFog * .55, clamp((1. - k * .3) * .07 + .3 * smoothstep(.03, 0., y) + .6 * smoothstep(.0, -.04, y), 0., 1.)); rock += vec3(.42, .13, .04) * pow(side, 5.) * (1. - k * .35) * (.3 + .5 * facet);
    rock = mix(rock, rock * vec3(.42, .34, .72), uDarken * .8) + vec3(.05, .032, .12) * uFlash * (.7 + .3 * facet);
    c = mix(c, rock, smoothstep(.0022, -.0012, y - top));
  }
  gl_FragColor = vec4(c, 1.);
}`;

const makeSky = (scene: THREE.Scene): THREE.ShaderMaterial => {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fragmentShader: SKY_FRAG,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    uniforms: { uDarken: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color() }, uSunDir: { value: SUN_DIR }, uFog: { value: new THREE.Color() } },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); dome.frustumCulled = false; dome.renderOrder = -100; scene.add(dome);
  return m;
};

// --- zemin ve ot ---

const GROUND_TONE = /* glsl */ `
${NOISE2}
vec3 meadow(vec2 p, float dab) {
  float field = smoothstep(.36, .62, fbm2(p * .021 + 3.)), patchy = fbm2(p * .09);
  vec3 wheat = mix(vec3(.40, .23, .062), vec3(.78, .47, .13), dab), green = mix(vec3(.10, .145, .036), vec3(.27, .31, .075), dab);
  return mix(green, wheat, clamp(field + (patchy - .5) * .9, 0., 1.));
}`;

const makeGround = (ctx: GameContext, marks: { value: THREE.Texture }): THREE.Mesh => {
  const N = 260, HALF = 700, g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), p = g.getAttribute('position') as THREE.BufferAttribute;
  const warp = (u: number): number => Math.sign(u) * Math.abs(u) ** 1.8 * HALF;
  for (let i = 0; i < p.count; i++) { const x = warp(p.getX(i)) + 12, z = warp(p.getZ(i)) - 45; p.setXYZ(i, x, height(x, z), z); }
  g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uMarks = marks;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D uMarks;${GROUND_TONE}`).replace('#include <color_fragment>', /* glsl */ `
      vec2 q = vW.xz; q += (vec2(noise2(q * .5), noise2(q * .5 + 8.)) - .5) * 2.;
      float dab = noise2(vec2(q.x * 1.1 + q.y * .5, q.y * 4.2)) * .6 + noise2(q * 6.) * .4;
      vec3 tone = meadow(vW.xz, dab) * .8;
      float worn = smoothstep(3.4, 1.2, length(vW.xz) + (dab - .5) * 2.); tone = mix(tone, mix(vec3(.19, .115, .062), vec3(.36, .235, .13), dab), worn);
      vec4 left = texture2D(uMarks, (vW.xz + (dab - .5) * 1.4) / ${ctx.marks.size.toFixed(1)} + .5); tone = mix(tone, mix(vec3(.030, .021, .036), vec3(.105, .072, .078), dab), left.r * .92);
      tone = mix(tone, mix(vec3(.22, .38, .52), vec3(.78, .88, .96), dab), smoothstep(.1, .7, left.g + (dab - .5) * .5) * .8); tone = mix(tone, mix(vec3(.05, .032, .04), vec3(.24, .15, .09), dab), left.b * .7); tone *= 1. - .45 * left.a;
      diffuseColor.rgb = tone;`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
};

interface GrassUniforms { uTime: { value: number }; uWind: { value: THREE.Vector3 }; uImp: { value: THREE.Vector4[] }; uAge: { value: THREE.Vector2[] }; uMarks: { value: THREE.Texture } }

const makeGrass = (ctx: GameContext, u: GrassUniforms, rng: Rng): THREE.Mesh => {
  const BLADES = 7, pos: number[] = [], idx: number[] = [], tint: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const a = rng.range(0, 6.283), r = rng.range(0.02, 0.3), x = Math.cos(a) * r, z = Math.sin(a) * r, h = rng.range(0.55, 1.1), turn = rng.range(0, 3.14), lean = rng.range(0.1, 0.35), o = pos.length / 3, tone = rng.next();
    for (const [t, w] of [[0, 0.022], [0.45, 0.02], [0.72, 0.034], [1, 0.004]] as const) for (const s of [-1, 1]) {
      pos.push(x + Math.cos(turn) * w * s + Math.cos(a) * lean * t * t * h, t * h, z + Math.sin(turn) * w * s + Math.sin(a) * lean * t * t * h); tint.push(tone);
    }
    for (let k = 0; k < 6; k += 2) idx.push(o + k, o + k + 1, o + k + 2, o + k + 2, o + k + 1, o + k + 3);
  }
  const g = new THREE.InstancedBufferGeometry(), n = TUFTS[ctx.quality], place = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const far = i % 3 === 0, r = (far ? 75 : 170) * rng.next() + 0.4, a = rng.range(0, 6.283), c = far ? TARGET : CASTER, x = c.x + Math.cos(a) * r, z = c.y + Math.sin(a) * r;
    place.set([x, height(x, z) - 0.03, z, (0.62 + r * (far ? 0.012 : 0.013)) * rng.range(0.7, 1.25)], i * 4);
  }
  g.setIndex(idx).setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)).setAttribute('aTone', new THREE.Float32BufferAttribute(tint, 1)).setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.instanceCount = n;
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
      attribute vec4 aPlace; attribute float aTone; uniform float uTime; uniform vec3 uWind; uniform vec4 uImp[${IMPULSES}]; uniform vec2 uAge[${IMPULSES}]; uniform sampler2D uMarks; varying vec4 vTone;
      ${GROUND_TONE}`)
      .replace('#include <begin_vertex>', /* glsl */ `
      vec2 at = aPlace.xz; float spin = aPlace.x * 7.3 + aPlace.z * 3.1, cs = cos(spin), sn = sin(spin);
      float gust = noise2(at * .07 - uWind.xz * uTime * .55) , flutter = sin(uTime * 5. + spin) * .06;
      vec2 bend = uWind.xz * uWind.y * (.08 + .62 * gust * gust + flutter);
      for (int i = 0; i < ${IMPULSES}; i++) {
        vec4 im = uImp[i]; float age = uAge[i].x, len = uAge[i].y; if (age > len * 2.5 || im.w == 0.) continue;
        vec2 out_ = at - im.xy; float r = length(out_) + .01; out_ /= r;
        if (im.w < 0.) bend += (out_ * im.w * .8 + vec2(-out_.y, out_.x) * im.w * .35) * smoothstep(im.z, im.z * .3, r) * smoothstep(0., len * .35, age) * smoothstep(len * 1.15, len * .95, age);
        else { float front = im.z * (1. - exp(-4.65 * age / len)), d = front - r; bend += out_ * im.w * (exp(-d * d * .05) * .8 + step(0., d) * .45 * exp(-age * 1.3 / len)) * smoothstep(im.z * 1.05, im.z * .5, r); }
      }
      vec4 left = texture2D(uMarks, at / ${ctx.marks.size.toFixed(1)} + .5); float burnt = left.r, rime = smoothstep(.15, .6, left.g), size = aPlace.w * (1. - .9 * burnt) * mix(.22, 1., smoothstep(1.7, 3.4, length(at)));
      float up = position.y, lay = length(bend), sheen = smoothstep(.7, 2.2, lay); bend *= min(1., 1.5 / (lay + .001));
      vec3 transformed = vec3(mat2(cs, sn, -sn, cs) * position.xz, up).xzy * size;
      transformed.xz += bend * up * up * size * .85; transformed.y *= 1. / sqrt(1. + dot(bend, bend) * up * .9); transformed += aPlace.xyz;
      vec3 tone = meadow(at, .25 + aTone * .6); float ear = smoothstep(.5, .95, up);
      tone = mix(tone * vec3(.42, .45, .5), tone * 1.12 + vec3(.13, .075, .015) * ear, smoothstep(0., .9, up)); tone *= 1. + sheen * vec3(.9, .75, .5); tone = mix(tone, vec3(.03, .022, .03), burnt); tone = mix(tone, mix(vec3(.24, .40, .52), vec3(.85, .93, 1.), up), rime * .85); // yatan sap ışığı yandan alır
      vTone = vec4(tone, up);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTone;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTone.rgb;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;');
  };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; return mesh;
};

// --- figür, kukla, taş ---

const paint = (color: THREE.ColorRepresentation): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide });
const part = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh => {
  const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
};
const lathe = (...pts: [number, number][]): THREE.LatheGeometry => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(14), 20);

/** Pelerin kumaşı: fırça lifleri, etekte altın dikiş. */
const paintCloth = (rng: Rng): THREE.CanvasTexture => {
  const W = 512, H = 256, canvas = document.createElement('canvas'), g = canvas.getContext('2d')!; canvas.width = W; canvas.height = H;
  g.fillStyle = '#56652f'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 1500; i++) {
    const x = rng.range(-10, W), y = rng.range(-10, H), l = rng.range(8, 40); g.strokeStyle = `hsla(${rng.range(62, 96)}, ${rng.range(28, 48)}%, ${rng.range(18, 44)}%, .35)`; g.lineWidth = rng.range(1, 5);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.range(-4, 4), y + l); g.stroke();
  }
  g.strokeStyle = '#d9a63c'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, H - 7); g.lineTo(W, H - 7); g.stroke();
  g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 64; i++) g.lineTo(i * 8, H - (i % 2 ? 15 : 24)); g.stroke();
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
};

interface Figure { group: THREE.Group; wave(time: number, wind: number): void; hold(weapon: Weapon): void }
const makeFigure = (rng: Rng): Figure => {
  const group = new THREE.Group(), cloth = paint('#5d6b32'), linen = paint('#cfc0a0'), hide = paint('#5f3f28'), boot = paint('#4a2f20'), hair = paint('#cdb07c'), skin = paint('#d9a582'), gold = new THREE.MeshStandardMaterial({ color: '#c79a45', roughness: 0.45, metalness: 0.6 });
  for (const s of [-1, 1]) {
    part(group, lathe([0.075, 0.28], [0.115, 0.5], [0.13, 0.82]), hide, s * 0.105, 0, 0, 0, 0, s * 0.03);
    part(group, lathe([0.001, 0], [0.085, 0.015], [0.075, 0.12], [0.085, 0.32], [0.1, 0.35], [0.08, 0.36]), boot, s * 0.12, 0, 0);
    part(group, new THREE.SphereGeometry(0.085, 10, 8).scale(1, 0.7, 1.5), boot, s * 0.12, 0.05, -0.07);
    part(group, new THREE.ConeGeometry(0.035, 0.2, 8).scale(1, 1, 0.45), skin, s * 0.18, 1.545, 0, 0, 0, s * -1.25);
  }
  part(group, lathe([0.19, 0.68], [0.17, 0.95], [0.15, 1.1], [0.17, 1.3], [0.06, 1.42]), linen);
  part(group, new THREE.TorusGeometry(0.16, 0.022, 6, 20), hide, 0, 0.98, 0, Math.PI / 2);
  part(group, new THREE.SphereGeometry(0.135, 18, 14).scale(1, 1.1, 1), skin, 0, 1.55, 0);
  for (let i = 0; i < 46; i++) { // dağınık tutamlar
    const a = rng.range(0, 6.283), e = rng.range(-0.25, 1.45), lock = part(group, new THREE.ConeGeometry(0.045, rng.range(0.13, 0.2), 5), hair, Math.cos(a) * Math.cos(e) * 0.125, 1.575 + Math.sin(e) * 0.135, Math.sin(a) * Math.cos(e) * 0.125 + 0.015);
    lock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), 0.15 + Math.sin(e) * 0.8 - 0.5 * Math.cos(e), Math.sin(a) + 0.2).normalize());
  }
  part(group, new THREE.TorusGeometry(0.135, 0.06, 8, 20).scale(1.1, 1, 0.8), cloth, 0, 1.4, 0.02, Math.PI / 2 - 0.15);
  part(group, new THREE.SphereGeometry(0.15, 14, 10).scale(1, 0.95, 0.65), cloth, 0, 1.32, 0.13, 0.25);
  const bag = part(group, new THREE.BoxGeometry(0.28, 0.2, 0.1, 2, 2, 2), hide, -0.19, 0.84, 0.14, 0, -0.3, 0.06); part(bag, new THREE.BoxGeometry(0.3, 0.1, 0.12), boot, 0, 0.06, 0.005);
  for (let i = 0; i < 3; i++) part(bag, new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), linen, -0.08 + i * 0.07, 0.14, 0, 0.1, 0, -0.12 + i * 0.1);
  part(group, new THREE.CylinderGeometry(0.05, 0.07, 0.4, 8), linen, 0.26, 1.17, -0.08, 0.9, 0, 0.75); part(group, new THREE.SphereGeometry(0.045, 8, 8), skin, 0.4, 1.08, -0.24);
  const staff = new THREE.Group(); staff.position.set(0.42, 0, -0.26); group.add(staff);
  part(staff, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => new THREE.Vector3(rng.range(-0.025, 0.025), i * 0.225, rng.range(-0.025, 0.025)))), 40, 0.026, 7), paint('#8a6440'));
  part(staff, new THREE.TorusGeometry(0.13, 0.02, 8, 28, 5.1), gold, 0, 1.94, 0, 0, 0.25, 2.2);
  const sword = new THREE.Group(), bow = new THREE.Group(), steel = paint('#a9a6ad'); sword.position.set(0.44, 1.05, -0.3); sword.rotation.set(-0.9, 0, -0.25); bow.position.set(0.44, 1.12, -0.34); group.add(sword, bow);
  part(sword, new THREE.BoxGeometry(0.055, 0.95, 0.014, 1, 4, 1), steel, 0, 0.55); part(sword, new THREE.BoxGeometry(0.2, 0.035, 0.045), gold, 0, 0.06); part(sword, new THREE.CylinderGeometry(0.018, 0.022, 0.2, 8), hide, 0, -0.05);
  part(bow, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(([[0.16, -0.72], [0.02, -0.55], [-0.09, -0.2], [-0.06, 0], [-0.09, 0.2], [0.02, 0.55], [0.16, 0.72]] as const).map(([z, y]) => new THREE.Vector3(0, y, z))), 30, 0.018, 6), paint('#8a6440')); part(bow, new THREE.CylinderGeometry(0.003, 0.003, 1.44, 4), linen, 0, 0, 0.16);
  const hold = (weapon: Weapon): void => { staff.visible = weapon === 'staff'; sword.visible = weapon === 'sword'; bow.visible = weapon === 'bow'; }; hold('staff');
  const cape = new THREE.PlaneGeometry(1, 1, 22, 12), p = cape.getAttribute('position') as THREE.BufferAttribute, weave = paint('#ffffff'); weave.map = paintCloth(rng); part(group, cape, weave);
  const wave = (time: number, wind: number): void => {
    for (let i = 0; i < p.count; i++) {
      const u = (i % 23) / 22, v = Math.floor(i / 23) / 12, a = Math.PI * (-0.12 + 1.24 * u), r = 0.19 + 0.24 * v ** 0.8, lift = wind * v * v, fold = Math.sin(u * 19 + time * 3) * 0.035 * v + Math.sin(time * 7 - v * 5 + u * 6) * 0.05 * lift;
      p.setXYZ(i, Math.cos(a) * (r + fold) - lift * 0.18, 1.4 - 0.72 * v + 0.13 * lift + fold * 0.4, Math.sin(a) * (r * 0.8 + fold) + lift * 0.34 + 0.02);
    }
    p.needsUpdate = true; cape.computeVertexNormals();
  };
  wave(0, 0.2);
  return { group, wave, hold };
};

const CHARRED = new THREE.Color('#33262c');

/** Saman kukla. Canı biterse savrulur, bitmezse sallanıp ayakta kalır ve itildiği yere gider. */
class Dummy implements Combatant {
  readonly team = 'enemy'; readonly radius = 0.45; readonly height = 1.8; hp: number; readonly group = new THREE.Group(); private jolt = 0;
  private readonly fall = new THREE.Vector3(); private age = -1; private readonly home: THREE.Vector3; private readonly hinge = new THREE.Vector3();
  private readonly straw = paint('#c79c4c');
  constructor(readonly id: string, readonly position: THREE.Vector3, turn: number, private readonly events: EventBus, readonly maxHp = 60) {
    this.hp = maxHp; this.home = position.clone(); const wood = paint('#63452e'), sack = paint('#b39a70'), g = new THREE.Group(); g.rotation.y = turn; this.group.add(g); this.group.position.copy(position);
    part(g, new THREE.CylinderGeometry(0.05, 0.07, 1.9, 7), wood, 0, 0.9); part(g, new THREE.CylinderGeometry(0.04, 0.04, 1.3, 7), wood, 0, 1.28, 0, 0, 0, Math.PI / 2 + 0.06);
    part(g, lathe([0.12, 0.6], [0.27, 0.72], [0.23, 1], [0.28, 1.25], [0.08, 1.42]), this.straw); part(g, new THREE.SphereGeometry(0.17, 12, 9).scale(1, 1.15, 1), sack, 0, 1.6);
    part(g, lathe([0.4, 1.64], [0.2, 1.72], [0.16, 1.9], [0.01, 1.98]), this.straw);
  }
  get alive(): boolean { return this.hp > 0; }
  hit(d: Damage): void { this.hp = Math.max(0, this.hp - d.amount); this.fall.copy(d.dir).setY(0).normalize(); this.jolt = Math.min(1, this.jolt + d.stagger); if (this.age < 0 && !this.alive) this.age = 0; this.events.emit('combat:hit', { target: this, damage: d }); }
  update(dt: number): void {
    if (this.alive) { this.jolt *= Math.exp(-dt * 5); this.group.position.copy(this.position); this.group.quaternion.setFromAxisAngle(this.hinge.set(this.fall.z, 0, -this.fall.x), 0.5 * this.jolt); return; }
    if (this.age < 0) return; this.age += dt;
    const k = Math.min(1, this.age * 2.2);
    this.group.quaternion.setFromAxisAngle(this.hinge.set(this.fall.z, 0, -this.fall.x), 1.45 * k * k); this.group.position.copy(this.home).addScaledVector(this.fall, 2.6 * (1 - (1 - k) ** 2)); this.group.position.y = height(this.group.position.x, this.group.position.z) + 1.5 * Math.sin(k * Math.PI) + 0.12 * k; this.straw.color.set('#c79c4c').lerp(CHARRED, k);
  }
  place(x: number, z: number): void { this.home.set(x, height(x, z), z); this.reset(); }
  reset(): void { this.hp = this.maxHp; this.age = -1; this.jolt = 0; this.fall.set(0, 0, 0); this.group.quaternion.identity(); this.position.copy(this.home); this.group.position.copy(this.home); this.straw.color.set('#c79c4c'); }
}

const makeStones = (scene: THREE.Scene, rng: Rng): void => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${NOISE2}`).replace('#include <color_fragment>', /* glsl */ `
      float a = fbm2(vW.xy * 1.6 + vW.z), b = noise2(vec2(vW.x * 5. + vW.y * 9., vW.y * 4. + vW.z * 11.)), e = noise2(vec2(vW.x * 21. - vW.z * 13., vW.y * 30.));
      diffuseColor.rgb = mix(vec3(.16, .125, .115), vec3(.52, .43, .29), smoothstep(.2, .85, a * .45 + b * .4 + e * .25)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.08, .11, .03), vec3(.22, .25, .07), e), smoothstep(.5, .6, a + (b - .5) * .3) * .85);`);
  };
  const block = (x: number, z: number, y: number, sx: number, sy: number, sz: number, tilt: number): void => {
    // rastgele düzlemlerle yontulmuş dışbükey kaya
    const g = new THREE.IcosahedronGeometry(1, 9), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
    const cuts = Array.from({ length: 20 }, (_, i) => ({ n: (i < 6 ? new THREE.Vector3().setComponent(i % 3, i < 3 ? 1 : -1).add(new THREE.Vector3(rng.range(-0.2, 0.2), rng.range(-0.12, 0.12), rng.range(-0.2, 0.2))) : new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1))).normalize(), d: i < 6 ? 0.5 : rng.range(0.56, 0.74) }));
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const c of cuts) { const k = c.n.dot(v); if (k > 0.05) r = Math.min(r, c.d / k); } v.multiplyScalar(r); p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz); }
    g.computeVertexNormals(); part(scene, g, m, x, y + sy / 2, z, tilt, rng.range(-0.3, 0.3), tilt * 0.7);
  };
  for (let i = 0; i < 9; i++) { // tepenin çevresinde eksik taş halka
    const a = 0.5 + i * 0.62, r = 19 + rng.range(-1, 1.5), x = TARGET.x + Math.cos(a) * r, z = TARGET.y + Math.sin(a) * r, h = rng.range(1.6, 5.2);
    block(x, z, height(x, z) - 0.4, rng.range(1.1, 1.6), h, rng.range(0.9, 1.3), rng.range(-0.09, 0.09));
  }
  for (const [x, z, s] of [[-4.6, -3.4, 1.1], [-5.7, -2.5, 0.8], [4.6, -4.8, 0.7], [5.6, -4.4, 1], [-3.7, -4.6, 0.5], [6.6, -5.6, 0.55]] as const) block(x, z, height(x, z) - 0.25, s * 1.5, s, s * 1.2, rng.range(-0.2, 0.2));
};

// --- son işleme: oyunda render/ yapar, burada yalnız ekrana çıkarmak için ---

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uGrey: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uGrey; varying vec2 vUv;
    void main() {
      vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.); vec2 v = vUv - .5; c *= 1. - dot(v, v) * .5;
      float l = dot(c, vec3(.25, .6, .15)); c = mix(c, vec3(smoothstep(.015, .62, pow(l, .85)) * 1.15), uGrey);
      c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = mix(vec3(dot(c, vec3(.25, .6, .15))), c, 1.08 - uGrey * .08);
      gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.);
    }`,
};

export type View = readonly [[number, number, number], [number, number, number], number];
type SetView = Parameters<Lab['start']>[0]['setView'];

/** Sahnenin tamamı: çayır, gök, figür, kuklalar, kamera etkileri. `buyuler` de bunu kullanır. */
export interface Meadow {
  readonly figure: Figure; readonly origin: THREE.Vector3;
  dummy(x: number, z: number, hp?: number): Dummy;
  /** `act` dünyayı ilerletir; ardından ışık, ot ve kamera güncellenir. */ update(dt: number, time: number, act: (dt: number) => void): void;
  view(v: View): void; render(): void; reset(): void;
  /** Verilen parçaların bu andaki yükünü konsola yazar. */ measure(time: number, parts: THREE.Object3D[], ahead: (dt: number, time: number) => void): number;
}

export const openMeadow = (ctx: GameContext, setView: SetView): Meadow => {
    const { scene, renderer, atmosphere: air } = ctx, camera = ctx.camera as THREE.PerspectiveCamera, rng = ctx.rng.fork('lab');
    useHills(ctx); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    const sky = makeSky(scene), fog = new THREE.FogExp2('#c98f86', 0.0021); scene.fog = fog;
    const sun = new THREE.DirectionalLight('#ffbf7d', 4), fill = new THREE.HemisphereLight('#9a9cf0', '#7a5640', 1.5), aim = new THREE.Vector3(12, 0, -44);
    sun.position.copy(SUN_DIR).multiplyScalar(160).add(aim); sun.target.position.copy(aim); sun.castShadow = true; sun.shadow.mapSize.setScalar(ctx.quality === 'low' ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 60, bottom: -60, near: 20, far: 330 }); sun.shadow.normalBias = 0.08;
    scene.add(sun, sun.target, fill);
    const marks = { value: ctx.marks.texture };
    const grass: GrassUniforms = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() }, uImp: { value: Array.from({ length: IMPULSES }, () => new THREE.Vector4()) }, uAge: { value: Array.from({ length: IMPULSES }, () => new THREE.Vector2(99, 1)) }, uMarks: marks };
    scene.add(makeGround(ctx, marks), makeGrass(ctx, grass, rng.fork('grass'))); makeStones(scene, rng.fork('stones'));
    const figure = makeFigure(rng.fork('hair')); figure.group.position.set(CASTER.x, height(CASTER.x, CASTER.y), CASTER.y); figure.group.rotation.y = -Math.atan2(TARGET.x, -TARGET.y); scene.add(figure.group);
    const dummies: Dummy[] = [];
    const rain = new Rain(DROPS[ctx.quality], rng.fork('rain')); scene.add(rain.object);
    let view: View = [[0.75, 1.3, 4.3], [19, 25, -88], 60];

    // kamera etkileri ve itme: günlük kaydı korunur
    const fx = { shake: 0, shakeFor: 1, shakeAge: 9, punch: 0, punchFor: 1, punchAge: 9, grey: 0, greyLeft: 0 }, cam = ctx.cameraFx;
    const { shake, punch, desaturate } = cam, { impulse } = air; let slot = 0;
    cam.shake = (a, s) => { shake(a, s); Object.assign(fx, { shake: a, shakeFor: s, shakeAge: 0 }); };
    cam.punch = (f, s) => { punch(f, s); Object.assign(fx, { punch: f, punchFor: s, punchAge: 0 }); };
    cam.desaturate = (a, s) => { desaturate(a, s); Object.assign(fx, { grey: a, greyLeft: s }); };
    air.impulse = (x, z, r, a, s) => { impulse(x, z, r, a, s); grass.uImp.value[slot]!.set(x, z, r, a); grass.uAge.value[slot]!.set(0, s); slot = (slot + 1) % IMPULSES; };

    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: ctx.quality === 'low' ? 0 : 4 }));
    composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.2, 0.6, 1.1));
    const grade = new ShaderPass(GRADE); composer.addPass(grade); addEventListener('resize', () => composer.setSize(innerWidth, innerHeight));

    const calmFog = new THREE.Color('#c98f86'), stormFog = new THREE.Color('#4c3a66');
    const origin = new THREE.Vector3(CASTER.x, height(CASTER.x, CASTER.y), CASTER.y), initialWind = { ...air.wind };

    return {
      figure, origin,
      dummy(x, z, hp) { const d = new Dummy(`kukla-${dummies.length}`, new THREE.Vector3(x, height(x, z), z), rng.range(-0.6, 0.6), ctx.events, hp); ctx.combat.register(d); scene.add(d.group); dummies.push(d); return d; },
      view(v) { view = v; setView([...v[0]], [...v[1]], v[2]); },
      update(dt, time, act) {
        fx.shakeAge += dt; fx.punchAge += dt; fx.greyLeft -= dt;
        air.flash *= Math.exp(-dt * 11); act(dt); for (const d of dummies) d.update(dt);
        const dark = air.darken; sun.intensity = 4 * (1 - 0.9 * dark); fill.intensity = 1.5 * (1 - 0.42 * dark) + air.flash * 0.7; fill.color.set('#9a9cf0').lerp(air.tint, 0.4 * dark);
        fog.color.copy(calmFog).lerp(stormFog, Math.min(1, dark * 1.1)); fog.color.r += air.flash * 0.07; fog.color.g += air.flash * 0.04; fog.color.b += air.flash * 0.15;
        Object.assign(sky.uniforms.uDarken!, { value: dark }); sky.uniforms.uFlash!.value = air.flash; sky.uniforms.uTime!.value = time; sky.uniforms.uTint!.value.copy(air.tint); sky.uniforms.uFog!.value.copy(calmFog);
        grass.uTime.value = time; grass.uWind.value.set(air.wind.x, air.wind.strength, air.wind.z); for (const a of grass.uAge.value) a.x += dt;
        figure.wave(time, 0.35 + 0.35 * air.wind.strength + air.flash); rain.update(dt, air.rain, air.wind);
        grade.uniforms.uGrey!.value = fx.greyLeft > 0 ? fx.grey : 0;
        const s = fx.shake * Math.max(0, 1 - fx.shakeAge / fx.shakeFor) ** 2, p = fx.punch * Math.max(0, 1 - fx.punchAge / fx.punchFor) ** 2;
        setView([...view[0]], [...view[1]], view[2] + p); camera.position.x += Math.sin(time * 83) * s * 0.16; camera.position.y += Math.sin(time * 97 + 1) * s * 0.16; camera.rotation.z += Math.sin(time * 71) * s * 0.012;
      },
      reset() {
        (ctx.marks.texture.image as { data: Uint8Array }).data.fill(0); ctx.marks.texture.needsUpdate = true; Object.assign(air.wind, initialWind); air.flash = 0;
        for (const a of grass.uAge.value) a.set(99, 1); for (const d of dummies) d.reset(); rain.reset(); fx.greyLeft = 0; fx.shakeAge = fx.punchAge = 9; slot = 0; Object.assign(air, { darken: 0, rain: 0 }); air.gather.amount = 0; air.tint.setRGB(1, 1, 1);
      },
      render: () => composer.render(),
      measure(time, parts, ahead) {
        for (const p of parts) console.warn(`parça ${p.name || p.renderOrder}: ${extraCost(renderer, () => composer.render(), [p]).toFixed(2)} ms`);
        const cost = extraCost(renderer, () => composer.render(), parts); console.warn(`ek yük ${time.toFixed(2)} sn: ${cost.toFixed(2)} ms`);
        let now = time; console.warn(flow(renderer, () => ahead(1 / 60, now += 1 / 60), () => composer.render())); return cost;
      },
    };
};

const lab: Lab = {
  duration: 26,
  async start({ ctx, setView, query }) {
    const meadow = openMeadow(ctx, setView), target = new THREE.Vector3(TARGET.x, height(TARGET.x, TARGET.y), TARGET.y), eye = target.y + 60;
    const views: Record<string, View> = {
      omuz: [[0.75, 1.3, 4.3], [19, 25, -88], 60], genis: [[-92, 21, 34], [30, 41, -84], 56], ust: [[60, target.y + 40, -50], [TARGET.x - 3, target.y, TARGET.y - 2], 58],
      icinde: [[TARGET.x + 78, eye + 15, TARGET.y + 58], [TARGET.x, eye + 13, TARGET.y], 66], yakin: [[TARGET.x + 7, target.y + 4.2, TARGET.y + 10], [TARGET.x, target.y - 0.3, TARGET.y], 50], muhur: [[1.6, 3.6, 3.5], [0, 0, -0.1], 50],
    };
    meadow.view(views[query.get('cam') ?? 'omuz'] ?? views.omuz!);
    for (const [dx, dz] of [[5.5, 4], [-7, 5.5], [9.5, -5], [-3.5, 11.5], [13, 9]] as const) meadow.dummy(TARGET.x + dx, TARGET.y + dz);
    const seed = Number(query.get('seed') ?? 1), withFx = query.get('fx') !== '0', { origin } = meadow; let costAt = Number(query.get('olc') ?? Infinity);
    if (withFx) warmStorm(ctx);
    const start = (): SpellInstance | null => (withFx ? STAFF_STORM.cast(ctx, { origin, target, dir: target.clone().sub(origin).normalize(), seed, power: 1 }) : null);
    let spell = start(); const step = (dt: number, time: number): void => meadow.update(dt, time, (d) => spell?.update(d));
    return {
      update(dt, time) {
        step(dt, time);
        if (time >= costAt) { costAt = Infinity; meadow.measure(time, ctx.scene.children.filter((o) => o.userData.spell === STAFF_STORM.id).flatMap((o) => o.children).filter((o) => o.visible), step); }
      },
      reset() { spell?.dispose(); meadow.reset(); spell = start(); },
      render: () => meadow.render(),
    };
  },
};
export default lab;
