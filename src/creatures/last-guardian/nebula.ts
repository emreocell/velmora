import * as T from 'three';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const SIZE = [2.7, 3.7, 1.1] as const, GLOW = 13;
const VERTEX = /* glsl */ `
  varying vec3 own, n, world;
  void main() { own = position; vec4 w = modelMatrix * vec4(position, 1.); world = w.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
/** İçinde gece taşıyan boşluk: derin mor bulut, yıldızlar, altın akıntı; kenarı ışır. */
const FRAGMENT = /* glsl */ `
  uniform float clock, show; varying vec3 own, n, world;
  ${NOISE}
  void main() {
    vec3 v = normalize(cameraPosition - world); float facing = clamp(abs(dot(normalize(n), v)), 0., 1.), r = length(own.xy), tear = facing - .30 - 1.1 * (fbm(own.xy * 3.4 + 1.7) - .42) * (1. - .6 * facing);   // yırtık kenar
    if (tear < 0.) discard;
    vec2 q = own.xy * 2.1 + v.xy * .35; float a = atan(q.y, q.x) + 1.6 * r - clock * .12; vec2 s = vec2(cos(a), sin(a)) * r * 2.1;
    float cloud = fbm(s * 1.3 + 3.), gold = smoothstep(.5, .78, fbm(s * 1.9 + cloud * 1.5 - clock * .07));
    vec3 c = mix(vec3(.018, .016, .085), vec3(.30, .15, .58), smoothstep(.38, .8, cloud));
    c = mix(c, vec3(.18, .38, .95), smoothstep(.55, .85, vnoise(s * 2.3 + 8.)) * .5) + vec3(1.9, 1.05, .28) * gold * .5;
    for (int i = 0; i < 2; i++) {
      vec2 g = q * (5. + 5. * float(i)) + float(i) * 7.3, id = floor(g), f = fract(g) - .5 - (hash22(id) - .5) * .6; float own2 = hash12(id + 2.);
      c += vec3(2.2, 2., 1.9) * smoothstep(.13 * own2, .0, length(f)) * step(.55, own2) * (.6 + .4 * sin(clock * 3. + own2 * 40.));
    }
    float star = max(0., 1. - length(own.xy - vec2(.05, .12)) * 2.2), rays = max(exp(-abs(own.x - .05) * 34.), exp(-abs(own.y - .12) * 34.)) * star * star;
    c += vec3(3.1, 2.8, 2.5) * (rays + smoothstep(.10, .0, length(own.xy - vec2(.05, .12))));
    c += vec3(2.6, 1.35, .35) * (smoothstep(.09, .0, tear) + .35 * smoothstep(.34, .0, tear));
    gl_FragColor = vec4(c, show);
    #include <colorspace_fragment>
  }`;
const HALO_VERTEX = /* glsl */ `
  varying vec2 at;
  void main() { at = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += position.xy; c.z += 2.6; gl_Position = projectionMatrix * c; }`;
const HALO = /* glsl */ `
  uniform float clock, show; varying vec2 at;
  void main() { float r = length(at), a = atan(at.y, at.x), ray = .7 + .3 * sin(a * 7. + clock * .3) * sin(a * 11. - clock * .24);
    gl_FragColor = vec4((vec3(.95, .5, .14) * pow(clamp(1. - r, 0., 1.), 2.4) * ray + vec3(.06, .04, .22) * pow(clamp(1. - r * 1.7, 0., 1.), 2.)) * show * .42, 1.); }`;

/** Göğüs plakalarının ardındaki yıldızlı öz. */
export class Nebula {
  readonly root = new T.Group();
  show = 0;
  private readonly shared = { clock: { value: 0 }, show: { value: 0 } };
  constructor(chest: T.Object3D, x: number, y: number, z: number) {
    const part = (g: T.BufferGeometry, vertexShader: string, fragmentShader: string, o: T.ShaderMaterialParameters): T.Mesh => {
      const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...paintUniforms, ...this.shared }, ...o }));
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    part(new T.SphereGeometry(1, 40, 28), VERTEX, FRAGMENT, { transparent: true }).scale.set(...SIZE);
    part(new T.PlaneGeometry(GLOW, GLOW), HALO_VERTEX, HALO, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }).renderOrder = 4;
    this.root.position.set(x, y, z);
    chest.add(this.root);
  }
  update(dt: number, clock: number): void {
    const { show } = this.shared;
    this.shared.clock.value = clock;
    show.value += (this.show - show.value) * (dt ? 1 - Math.exp(-6 * dt) : 1);
    this.root.visible = show.value > 0.02;
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.root.children as T.Mesh<T.BufferGeometry, T.Material>[]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
