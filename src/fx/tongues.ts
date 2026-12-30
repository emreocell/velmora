/** Boyalı alev dilleri: ucu kıvrılan, kenarı kopan, üç tonlu şeritler. */
import * as THREE from 'three';
import { Lanes, stripGeometry, template, type Part } from './lanes';
import { NOISE2 } from './particles/glsl';

export interface TongueSpec {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Dilin uzandığı yön; boyu 1 olmalı. */ dx: number; dy: number; dz: number;
  length: number; width: number; delay: number; life: number;
  /** Uçtaki kıvrım, radyan; işareti yönü. */ curl: number;
  drag: number;
  /** 0 koyu kor, 1 olağan alev, 1.5 ak alev */ heat: number;
}
export const tongueSpec = (o: Partial<TongueSpec>): TongueSpec => template({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dx: 0, dy: 1, dz: 0, length: 1, width: 0.5, delay: 0, life: 0.6, curl: 1, drag: 2, heat: 1, ...o });

const VERT = /* glsl */ `
attribute vec4 aRoot, aMove, aWay, aForm; // yer+doğum | hız+sürtünme | yön+boy | en,ömür,kıvrım,ısı
uniform float uTime; varying vec4 vRun; varying vec2 vHeat;
void main() {
  float age = uTime - aRoot.w, k = age / aForm.y;
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float seed = fract(dot(aRoot.xyz, vec3(1.7, 2.9, 4.3)) + aForm.z * .37) * 40., s = position.x;
  float slow = (1. - exp(-aMove.w * age)) / max(aMove.w, .01), grown = 1. - pow(1. - min(1., k * 4.), 2.);
  vec3 root = aRoot.xyz + aMove.xyz * slow, way = normalize(aWay.xyz + vec3(0., k * .7, 0.)); // alev yaşlandıkça yukarı döner
  vec3 toEye = normalize(cameraPosition - root), side = cross(way, toEye); side /= max(length(side), .08);
  float c = aForm.z * (.35 + .9 * k) + .5 * sin(uTime * 7. + seed), a = c * s, len = aWay.w * (.25 + .75 * grown);
  c = abs(c) < .05 ? .05 : c; float lick = sin(s * 6. - uTime * 11. + seed) * .09 * s;
  vec3 p = root + way * len * sin(a) / c + side * len * ((1. - cos(a)) / c + lick);
  vec3 t = way * cos(a) + side * sin(a), across = cross(t, toEye); across /= max(length(across), .1);
  float body = pow(s + .02, .38) * pow(1. - s, .95) * 1.8;
  p += across * position.y * aForm.x * .5 * body * (1.15 - .35 * k);
  vRun = vec4(s, position.y, k, seed); vHeat = vec2(aForm.w, len / max(aForm.x, .05));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uCore, uGold, uFlame, uDeep, uAsh; varying vec4 vRun; varying vec2 vHeat;
${NOISE2}
void main() {
  float s = vRun.x, v = vRun.y, k = vRun.z, seed = vRun.w;
  vec2 q = vec2(v * 1.5 + seed, s * vHeat.y * 1.1 - uTime * 3.2 + seed); q.x += (noise2(q * 1.3 + 7.) - .5) * .7;
  float n = noise2(q) * .6 + noise2(q * vec2(2.6, 1.5) + 3.) * .4, inside = 1. - abs(v);
  float lick = noise2(vec2(v * 4.5 + sin(s * 5. + seed) * .8, s * 2.2 - uTime * 2.4 + seed)); n = mix(n, lick, .25 + .45 * s); // uca doğru lif lif ayrılır
  float eaten = smoothstep(.35, 1., k), f = inside * 1.25 + (n - .5) * (1.25 + .9 * s) - eaten * (1.15 - .35 * s) - smoothstep(.0, .22, .16 - s) * .35;
  float a = smoothstep(.07, .2, f); if (a < .01) discard;
  float t = f * (1. - .5 * s) * mix(1., .34, k) * vHeat.x; // ton: dipte ve gençken ak
  vec3 c = mix(uAsh, uDeep, smoothstep(.02, .14, t)); c = mix(c, uFlame, smoothstep(.16, .27, t)); c = mix(c, uGold, smoothstep(.42, .56, t)); c = mix(c, uCore, smoothstep(.78, .98, t));
  c *= .86 + .28 * noise2(q * vec2(5., 1.2));
  gl_FragColor = vec4(c * a, a * mix(.62, .9, smoothstep(.5, .1, t)));
  #include <colorspace_fragment>
}`;

export interface FlameLook { core: THREE.ColorRepresentation; gold: THREE.ColorRepresentation; flame: THREE.ColorRepresentation; deep: THREE.ColorRepresentation; ash: THREE.ColorRepresentation }
export const FIRE_LOOK: FlameLook = { core: '#fff0b8', gold: '#ffb53a', flame: '#f0661a', deep: '#a8261a', ash: '#3d2038' };
/** Ak ve altın tonlar ekranda parlar, koyu tonlar boya kalır. */
const GAIN = { core: 1.7, gold: 1.05, flame: 0.92, deep: 0.62, ash: 0.5 } as const;

const enum L { root, move, way, form }

export class Tongues implements Part {
  readonly object: THREE.Mesh;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, look: FlameLook = FIRE_LOOK) {
    this.lanes = new Lanes(stripGeometry(24), ['aRoot', 'aMove', 'aWay', 'aForm'], capacity);
    const tone = (k: keyof FlameLook): THREE.IUniform => ({ value: new THREE.Color(look[k]).multiplyScalar(GAIN[k]) });
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uCore: tone('core'), uGold: tone('gold'), uFlame: tone('flame'), uDeep: tone('deep'), uAsh: tone('ash') },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 16;
  }

  add(s: TongueSpec): void {
    const l = this.lanes, i = l.next();
    l.put(L.root, i, s.x, s.y, s.z, this.time + s.delay); l.put(L.move, i, s.vx, s.vy, s.vz, s.drag); l.put(L.way, i, s.dx, s.dy, s.dz, s.length); l.put(L.form, i, s.width, s.life, s.curl, s.heat);
  }

  update(dt: number): void { this.time += dt; this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
