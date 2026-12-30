/** Durumsuz tanecikler: konum ekran kartında doğum bilgisinden hesaplanır, işlemci yalnız doğanı yazar. Doğum gelecekte olabilir. */
import * as THREE from 'three';
import { Lifespan, template, type Air, type Part } from '../lanes';
import { ATLAS_COLS, ATLAS_ROWS, dropAtlas, takeAtlas } from './atlas';

export interface ParticleSpec {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Şu andan sonra kaç saniyede doğar */ delay: number; life: number;
  size: number; endSize: number; roll: number; spin: number;
  color: THREE.Color; alpha: number;
  cell: number; gravity: number; drag: number;
  /** Altına inilmeyen yükseklik; duman burada yumuşar. */ floor: number;
  /** 0 örtücü ve ışıklı, 1 kendinden ışıklı; 0,5'e kadarı örtücüdür ve ışığı iki katının altına inmez */ glow: number;
  /** Hıza göre uzama (sn); 0 ise serbest döner. */ stretch: number;
  /** Rüzgârla sürüklenme ve savrulma, m */ drift: number;
  /** Kanat çırpma hızı */ flap: number;
}

export const particleSpec = (o: Partial<ParticleSpec>): ParticleSpec => template({
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, delay: 0, life: 1, size: 1, endSize: 1, roll: 0, spin: 0, color: new THREE.Color(1, 1, 1), alpha: 1,
  cell: 0, gravity: 0, drag: 0, floor: -1e4, glow: 0, stretch: 0, drift: 0, flap: 0, ...o,
});

/** Dönen toz, hızıyla bu kadar uzar (sn). */
const ORBIT_STRETCH = '.06';

const VERT = /* glsl */ `
attribute vec4 aBirth, aMotion, aShape, aLook, aForce, aStyle; // konum+doğum | hız+ömür | boy,sonBoy,açı,dönüş | renk+örtü | göz,çekim,sürtünme,zemin | ışıma,uzama,sürüklenme,çırpma
uniform float uTime; uniform vec3 uWind; uniform vec4 uFlash; uniform vec3 uFlashTint;
varying vec2 vUv; varying vec4 vLook, vAxis; varying vec3 vFlash, vMode;
void main() {
  float age = uTime - aBirth.w, k = age / aMotion.w;
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float drag = aForce.z, slow = drag > .01 ? (1. - exp(-drag * age)) / drag : age;
  vec3 p = aBirth.xyz + aMotion.xyz * slow, vel = aMotion.xyz * exp(-drag * age);
  p.y -= aForce.y * (drag > .01 ? (age - slow) / drag : .5 * age * age); vel.y -= aForce.y * slow;
  bool orbit = aStyle.y < 0.; // eksen çevresinde: hız.x yarıçap, hız.y yükselme, hız.z açılma
  if (orbit) { float a = aShape.z - aStyle.y * age, r = max(.05, aMotion.x + aMotion.z * slow); vec2 arm = vec2(cos(a), sin(a)); p = aBirth.xyz + vec3(arm.x * r, aMotion.y * slow, arm.y * r); vel = vec3(arm.y, 0., -arm.x) * aStyle.y * r + vec3(0., aMotion.y, 0.); }
  float own = aBirth.x * 1.7 + aBirth.z * 2.3 + aShape.z;
  p += (uWind * age + vec3(sin(own + age * 1.9), .5 * sin(own * 1.3 + age * 1.4), cos(own * .7 + age * 1.7))) * aStyle.z * min(age, 1.);
  p.y = max(p.y, aForce.w + .03);
  float size = mix(aShape.x, aShape.y, 1. - (1. - k) * (1. - k));
  vec4 mv = viewMatrix * vec4(p, 1.); vec2 q = position.xy; vec2 axis;
  if (aStyle.y > 0. || (orbit && aShape.w == 0.)) {
    vec3 v = (viewMatrix * vec4(vel, 0.)).xyz; float speed = length(v.xy);
    axis = speed > .001 ? v.xy / speed : vec2(1., 0.); q.x *= 1. + speed * (orbit ? ${ORBIT_STRETCH} : aStyle.y) / max(size, .001);
  } else { float a = aShape.z + aShape.w * age; axis = vec2(cos(a), sin(a)); }
  if (aStyle.w > 0.) q *= vec2(.3 + .7 * abs(sin(age * aStyle.w + own)), 1.);
  q = mat2(axis, -axis.y, axis.x) * q * size; mv.xy += q;
  float cell = aForce.x; vUv = (position.xy + .5 + vec2(mod(cell, ${ATLAS_COLS}.), floor(cell / ${ATLAS_COLS}.))) / vec2(${ATLAS_COLS}., ${ATLAS_ROWS}.);
  vec3 corner = p + (vec4(q, 0., 0.) * viewMatrix).xyz, toFlash = uFlash.xyz - p;
  float ground = aStyle.x > .5 ? 1. : smoothstep(0., .1 + size * .32, corner.y - aForce.w);
  float body = aStyle.x > .5 ? 1. - k * k * k : smoothstep(0., .08, k) * (1. - smoothstep(.35, 1., k));
  vLook = vec4(aLook.rgb, aLook.a * body * ground * smoothstep(.4, 2.5, -mv.z));
  vFlash = uFlashTint * uFlash.w / (1. + dot(toFlash, toFlash) * .006);
  vAxis = vec4(axis, normalize((viewMatrix * vec4(toFlash, 0.)).xyz).xy); vMode = vec3(aStyle.x, k, cell < 3.5 ? 1. : cell > 7.5 ? .7 : 0.); // 1: aşınan duman, .7: eğimli katı, 0: düz
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uAtlas; uniform vec3 uSun, uSunView, uAmbient;
varying vec2 vUv; varying vec4 vLook, vAxis; varying vec3 vFlash, vMode;
void main() {
  vec4 t = texture2D(uAtlas, vUv);
  float a = vMode.z > .8 ? smoothstep(vMode.y * .3, vMode.y * .75 + .42, t.r) : t.r;
  a *= vLook.a; if (a < .003) discard;
  if (vMode.x > .5) gl_FragColor = vec4(vLook.rgb * t.a * vLook.a, 0.);
  else {
    vec2 s = (t.gb * 2. - 1.) * vMode.z; s = mat2(vAxis.xy, -vAxis.y, vAxis.x) * s;
    vec3 n = vec3(s, sqrt(max(0., 1. - dot(s, s))));
    float wrap = clamp(dot(n, uSunView) * .65 + .35, 0., 1.), lit = clamp(dot(n.xy, vAxis.zw) * .7 + .5, 0., 1.);
    vec3 air = uAmbient * (.8 + .35 * n.y) + uSun * wrap + vFlash * lit; float lum = dot(air, vec3(.3, .6, .1)), least = vMode.x * 2. * (.8 + .2 * n.y + .25 * s.y); // yarı ışıyan yaprak güneşe karşı kararmaz
    gl_FragColor = vec4(vLook.rgb * mix(air, vec3(least), step(lum, least) * (1. - lum / max(least, .01))) * a, a);
  }
  #include <colorspace_fragment>
}`;

const LANES = { aBirth: 0, aMotion: 1, aShape: 2, aLook: 3, aForce: 4, aStyle: 5 } as const;

export class Particles implements Part {
  readonly object: THREE.Mesh;
  /** Işık alan duman için; büyü her kare günceller. */
  readonly sun = new THREE.Color(1, 0.8, 0.55);
  readonly ambient = new THREE.Color(0.25, 0.22, 0.4);
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly wind = new THREE.Vector3();
  readonly flash = new THREE.Vector4();
  private time = 0;
  private readonly span = new Lifespan();
  private cursor = 0;
  private from = Infinity;
  private to = -1;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly lanes: THREE.InstancedBufferAttribute[];

  constructor(private readonly renderer: THREE.WebGLRenderer, readonly capacity: number) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geometry.setIndex(quad.index).setAttribute('position', quad.getAttribute('position'));
    this.lanes = Object.keys(LANES).map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      this.geometry.setAttribute(name, a); return a;
    });
    this.geometry.instanceCount = 0;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false,
      uniforms: {
        uAtlas: { value: takeAtlas(renderer) }, uTime: { value: 0 }, uWind: { value: this.wind }, uFlash: { value: this.flash }, uFlashTint: { value: new THREE.Color('#c9b0ff') },
        uSun: { value: this.sun }, uSunView: { value: new THREE.Vector3() }, uAmbient: { value: this.ambient },
      },
    });
    this.object = new THREE.Mesh(this.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 15;
    this.object.onBeforeRender = (_r, _s, camera) => { this.material.uniforms.uSunView!.value.copy(this.sunDir).transformDirection(camera.matrixWorldInverse); };
  }

  /** Değerleri kopyalar; aynı `s` tekrar kullanılabilir. Yer dolunca en eskinin üstüne yazar. */
  emit(s: ParticleSpec): void {
    this.span.add(this.time + s.delay, s.life);
    const i = this.cursor, o = i * 4; this.cursor = (i + 1) % this.capacity; this.from = Math.min(this.from, i); this.to = Math.max(this.to, i);
    this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1);
    const put = (lane: number, a: number, b: number, c: number, d: number): void => { const t = this.lanes[lane]!.array; t[o] = a; t[o + 1] = b; t[o + 2] = c; t[o + 3] = d; };
    put(LANES.aBirth, s.x, s.y, s.z, this.time + s.delay); put(LANES.aMotion, s.vx, s.vy, s.vz, s.life); put(LANES.aShape, s.size, s.endSize, s.roll, s.spin);
    put(LANES.aLook, s.color.r, s.color.g, s.color.b, s.alpha); put(LANES.aForce, s.cell, s.gravity, s.drag, s.floor); put(LANES.aStyle, s.glow, s.stretch, s.drift, s.flap);
  }

  /** Kalıbı verilen yer, hız ve ömürle doğurur; öteki alanlar kalıpta ne ise odur. */
  fling(s: ParticleSpec, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, delay = 0): void {
    s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.life = life; s.delay = delay; this.emit(s);
  }

  /** Dik eksen çevresinde döner: başlangıç açısı, yarıçap, açılma ve yükselme hızı, açısal hız (artı). */
  orbit(s: ParticleSpec, x: number, y: number, z: number, angle: number, radius: number, out: number, rise: number, turn: number, life: number, delay = 0): void {
    const { stretch, roll } = s; s.stretch = -turn; s.roll = angle; this.fling(s, x, y, z, radius, rise, out, life, delay); s.stretch = stretch; s.roll = roll;
  }

  update(dt: number): void {
    this.time += dt; this.material.uniforms.uTime!.value = this.time;
    this.object.visible = this.span.active(this.time);
    if (this.to < 0) return;
    const waiting = this.lanes[0]!.updateRanges[0]; let start = this.from * 4, end = (this.to + 1) * 4; // çizilmeden geçen adımın aralığı kaybolmasın
    if (waiting) { start = Math.min(start, waiting.start); end = Math.max(end, waiting.start + waiting.count); }
    for (const l of this.lanes) { l.clearUpdateRanges(); l.addUpdateRange(start, end - start); l.needsUpdate = true; }
    this.from = Infinity; this.to = -1;
  }

  light(a: Air): void { this.sun.copy(a.sun); this.ambient.setScalar((a.sky.r + a.sky.g + a.sky.b) / 3).lerp(a.sky, 0.3); this.sunDir.copy(a.sunDir); this.wind.copy(a.wind); }

  clear(): void { this.span.clear(); this.flash.w = 0; this.time = this.cursor = 0; this.from = Infinity; this.to = -1; this.geometry.instanceCount = 0; }

  dispose(): void { this.object.removeFromParent(); this.geometry.dispose(); this.material.dispose(); dropAtlas(this.renderer); }
}
