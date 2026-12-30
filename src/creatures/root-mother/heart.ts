import * as T from 'three';
import { FOG, NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const AROUND = 48, LAYERS = 14, SIZE = 1.7, DEEP = 0.62;
const DRIP = { wide: 1.5, top: -0.55, tall: 5.6, steps: 16 };

/** Şişkin yürek; önü eksi z'ye bakar. */
function heart(): T.BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (let j = 0; j <= LAYERS; j++) for (let i = 0; i <= AROUND; i++) {
    const t = i / AROUND * Math.PI * 2, b = (j / LAYERS - 0.5) * Math.PI, r = Math.cos(b) ** 0.72, s = Math.sin(t);
    const x = s ** 3, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.12;
    at.push(x * r * SIZE, (y * r - 0.05) * SIZE, Math.sin(b) * DEEP * SIZE * (0.75 + 0.25 * y));
    if (i && j) { const w = AROUND + 1, p = (j - 1) * w + i, q = j * w + i; index.push(p - 1, p, q, p - 1, q, q - 1); }
  }
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(at.length / 3 * 2), 2));
  return g;
}
const VERTEX = /* glsl */ `
  uniform float uClock; varying vec3 own, n, world; varying vec2 at;
  void main() {
    float beat = pow(max(0., sin(uClock * 4.4)), 6.) + .6 * pow(max(0., sin(uClock * 4.4 - .9)), 8.);
    own = position; at = uv;
    vec4 w = modelMatrix * vec4(position * (1. + .055 * beat), 1.); world = w.xyz;
    n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w;
  }`;
/** Erimiş altın: koyu bal, içinde akan sıcak damarlar, kenarda beyaza yakın ışık. */
const GOLD = /* glsl */ `
  uniform float uClock, uShow; varying vec3 own, n, world; varying vec2 at;
  ${NOISE}${FOG}
  void main() {
    vec3 v = normalize(cameraPosition - world); float facing = clamp(abs(dot(normalize(n), v)), 0., 1.);
    vec2 q = own.xy * 1.5; float warp = vnoise(q + vec2(0., uClock * .35)), flow = fbm(q * 1.3 + warp * 1.7 + vec2(uClock * .12, -uClock * .3));
    float vein = smoothstep(.09, .0, abs(flow - .5)), hot = smoothstep(.9, .1, length(own.xy - vec2(0., -.1)) / ${SIZE.toFixed(2)});
    vec3 c = mix(vec3(.95, .42, .05), vec3(1.7, .98, .22), smoothstep(.25, .7, flow));
    c = mix(c, vec3(2.6, 2., .85), hot * .62 + vein * .4);
    c += vec3(1.5, .95, .32) * smoothstep(.62, .28, facing) * .8;
    c = mix(c, c * vec3(.62, .4, .3), smoothstep(.34, .06, facing) * .55);
    gl_FragColor = vec4(paintFog(c, world), uShow);
    #include <colorspace_fragment>
  }`;
/** Çevresine ışıyan hale; kameraya döner. */
const GLOW_VERTEX = /* glsl */ `
  varying vec2 at;
  void main() { at = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy; c.z += 2.2; gl_Position = projectionMatrix * c; }`;
const GLOW = /* glsl */ `
  uniform float uClock, uShow; varying vec2 at;
  void main() {
    float r = length(at), a = atan(at.y, at.x), ray = .75 + .25 * sin(a * 9. + uClock * .4) * sin(a * 5. - uClock * .3);
    gl_FragColor = vec4(vec3(1.15, .62, .16) * pow(clamp(1. - r, 0., 1.), 2.2) * ray * uShow * (.5 + .08 * sin(uClock * 4.4)), 1.);
  }`;
/** Yürekten sızan altın: iplikler uzar, damla damla iner. */
const DRIPS = /* glsl */ `
  uniform float uClock, uShow; varying vec2 at; varying vec3 world;
  ${NOISE}${FOG}
  void main() {
    float x = at.x * 6. + .4 * sin(at.y * 4. + at.x * 3.), cell = floor(x), own = hash12(vec2(cell, 5.)), across = abs(fract(x) - .5) * 2.;
    float down = 1. - at.y, reach = uShow * (.28 + .72 * own), bead = fract(uClock * (.22 + .2 * own) + own * 7.), drop = smoothstep(.06, .0, abs(down - bead * bead)) * step(.3, own);
    float end = clamp((reach - down) / .1, 0., 1.), wide = (mix(1.3, .22 + .3 * own, smoothstep(.0, .16, down)) + .4 * drop) * sqrt(end) + .22 * smoothstep(.05, .0, abs(reach - .04 - down)), line = smoothstep(wide, wide - .22, across) * step(.001, end);
    if (line < .02) discard;
    vec3 c = mix(vec3(1.2, .52, .06), vec3(2.6, 1.9, .7), smoothstep(wide * .8, .0, across));
    gl_FragColor = vec4(paintFog(c, world), line);
    #include <colorspace_fragment>
  }`;

/** Göğüs kabuğunun altındaki altın yürek. `show` 0 gizli, 1 açık. */
export class Heart {
  readonly root = new T.Group();
  show = 0;
  private readonly shared = { uClock: { value: 0 }, uShow: { value: 0 } };

  constructor(chest: T.Object3D, x: number, y: number, z: number) {
    const part = (g: T.BufferGeometry, vertexShader: string, fragmentShader: string, o: T.ShaderMaterialParameters = {}): T.Mesh => {
      const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...paintUniforms, ...this.shared }, side: T.DoubleSide, ...o }));
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    part(heart(), VERTEX, GOLD);
    const drip = part(new T.PlaneGeometry(DRIP.wide, DRIP.tall, 1, DRIP.steps), VERTEX, DRIPS, { transparent: true, depthWrite: false });
    drip.position.set(0, DRIP.top - DRIP.tall / 2, -DEEP * SIZE * 0.6);
    part(new T.PlaneGeometry(11, 11), GLOW_VERTEX, GLOW, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }).renderOrder = 4;
    this.root.position.set(x, y, z);
    chest.add(this.root);
  }
  update(dt: number, clock: number): void {
    const { uShow, uClock } = this.shared;
    uClock.value = clock;
    uShow.value += (this.show - uShow.value) * (dt ? 1 - Math.exp(-6 * dt) : 1);
    this.root.visible = uShow.value > 0.02;
    this.root.scale.setScalar(0.4 + 0.6 * uShow.value);
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.root.children as T.Mesh<T.BufferGeometry, T.Material>[]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
