import * as T from 'three';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

/** Alevin izlediği yolun nokta sayısı, şeridin boyuna dilimi ve üst üste binen katları. */
export const KNOTS = 14;
const SLICES = 56, LAYERS = 3;
/** Koyu kızıldan beyaza: `d` alevin içine doğru büyür. */
const RAMP = /* glsl */ `
  vec3 ramp(float d) {
    vec3 c = mix(vec3(.34, .03, .015), vec3(1.55, .30, .03), smoothstep(.0, .34, d));
    c = mix(c, vec3(2.5, 1.05, .16), smoothstep(.26, .62, d));
    return mix(c, vec3(3.1, 2.35, 1.15), smoothstep(.62, 1.05, d));
  }`;
const VERTEX = /* glsl */ `
  uniform vec3 path[${KNOTS}]; uniform vec2 wide; uniform float clock;
  varying vec2 st; varying float layer, reach;
  vec3 knot(float t) {
    float k = clamp(t, 0., .9999) * ${(KNOTS - 1).toFixed(1)}; int i = int(k); float f = k - float(i);
    vec3 a = path[max(i - 1, 0)], b = path[i], c = path[min(i + 1, ${KNOTS - 1})], d = path[min(i + 2, ${KNOTS - 1})];
    return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
  }
  void main() {
    float t = position.x; layer = position.z; st = vec2(t, position.y);
    vec3 p = knot(t), along = knot(min(t + .02, 1.)) - knot(max(t - .02, 0.)), look = cameraPosition - p;
    float w = mix(wide.x, wide.y, pow(t, .75)) * (1. + .22 * layer);
    vec3 side = normalize(cross(along, look)), wave = vec3(sin(clock * 5. + t * 9. + layer * 2.1), cos(clock * 4.3 + t * 7. + layer * 3.7), sin(clock * 3.7 + t * 8. + layer));
    reach = distance(path[0], path[${KNOTS - 1}]) + 6.;
    p += side * position.y * w + wave * w * .13 * t + normalize(look) * layer * .25;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
/** Yırtık kenarlı alev dilleri akış boyunca koşar; `span` görünen aralıktır. */
const FRAGMENT = /* glsl */ `
  uniform float clock, show, closed; uniform vec2 span; varying vec2 st; varying float layer, reach;
  ${NOISE}${RAMP}
  void main() {
    float t = st.x, run = t * 5.5 - clock * 3.4 + layer * 7.3, s = st.y + .22 * (vnoise(vec2(run * 1.1, layer * 3.)) - .5);
    float broad = fbm(vec2(run, s * 1.3 + layer * 5.)), hair = vnoise(vec2(run * 2.6 + s * 2., s * 5. - clock * .7 + layer * 9.));
    float ends = mix(smoothstep(span.x - .06, span.x + .10, t) * smoothstep(span.y + .02, span.y - .22, t), 1., closed);
    float d = (1. - abs(s)) * 1.35 + (broad - .5) * 1.5 + (hair - .5) * .5 - .62 + .35 * layer * -.4 - (1. - ends) * 1.6 - (1. - show) * 1.5;
    float a = smoothstep(.0, .10, d);
    if (a < .02) discard;
    gl_FragColor = vec4(ramp(d * 1.15 + .16 * (1. - t) * (1. - closed)), a * (1. - .3 * layer * .5));
    #include <colorspace_fragment>
  }`;

/** Bir yol boyunca akan alev: soluk, iz ya da halka. */
export class Flame {
  readonly path = Array.from({ length: KNOTS }, () => new T.Vector3());
  readonly span = new T.Vector2(0, 1);
  show = 0;
  private readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  constructor(parent: T.Object3D, readonly wide: T.Vector2, closed = false) {
    const at: number[] = [], index: number[] = [];
    for (let l = LAYERS - 1; l >= 0; l--) for (let i = 0; i <= SLICES; i++) {
      const v = at.length / 3;
      at.push(i / SLICES, -1, l, i / SLICES, 1, l);
      if (i < SLICES) index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
    const g = new T.BufferGeometry().setIndex(index);
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...paintUniforms, path: { value: this.path }, wide: { value: wide }, span: { value: this.span }, clock: { value: 0 }, show: { value: 0 }, closed: { value: +closed } } }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    parent.add(this.mesh);
  }
  update(clock: number): void {
    const u = this.mesh.material.uniforms;
    u.clock!.value = clock;
    u.show!.value = this.show;
    this.mesh.visible = this.show > 0.01;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const PYRE_VERTEX = /* glsl */ `
  attribute vec4 at; attribute vec3 look; varying vec2 st; varying float seed, life;
  void main() {
    st = vec2(position.x * 2., position.y); seed = look.z; life = look.y;
    vec3 to = cameraPosition - at.xyz; to.y = 0.; to = normalize(to);
    vec3 p = at.xyz + vec3(to.z, 0., -to.x) * position.x * at.w * 2.2 + vec3(0., position.y * look.x * (.35 + .65 * life) - .15, 0.) + to * .2;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
const PYRE = /* glsl */ `
  uniform float clock; varying vec2 st; varying float seed, life;
  ${NOISE}${RAMP}
  void main() {
    float y = st.y, sway = (vnoise(vec2(y * 1.4 - clock * 1.3, seed)) - .5) * y * .9, x = st.x + sway;
    float tongues = vnoise(vec2(x * 3.1 + seed * 3., y * .8 - clock * 1.7)), hair = vnoise(vec2(x * 7. + seed, y * 2.6 - clock * 3.1));
    float foot = .16 * sqrt(max(0., 1. - st.x * st.x)) - .02;
    float d = .62 - y * 1.15 - x * x * 1.25 + (tongues - .45) * 1.5 * (.3 + y) + (hair - .5) * .4 - (1. - life) * 1.1 - 1.3 * smoothstep(.55, 1., y);
    float a = smoothstep(.0, .09, d) * smoothstep(.14 - foot, .30 - foot * .6, y + .06 * tongues) * smoothstep(1., .8, abs(st.x));
    if (a < .02) discard;
    gl_FragColor = vec4(ramp(d * 1.05), a);
    #include <colorspace_fragment>
  }`;

/** Yerde yanan ateşler: kameraya dönen, uçları yırtık alev dilleri. */
export class Pyres {
  private readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly at: T.InstancedBufferAttribute;
  private readonly look: T.InstancedBufferAttribute;
  constructor(parent: T.Object3D, private readonly capacity: number) {
    const plane = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), g = new T.InstancedBufferGeometry();
    g.index = plane.index; g.setAttribute('position', plane.getAttribute('position'));
    this.at = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.look = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    g.setAttribute('at', this.at); g.setAttribute('look', this.look);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: PYRE_VERTEX, fragmentShader: PYRE, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...paintUniforms, clock: { value: 0 } } }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    parent.add(this.mesh);
  }
  begin(): void { this.mesh.geometry.instanceCount = 0; }
  add(x: number, y: number, z: number, radius: number, height: number, life: number, seed: number): void {
    const g = this.mesh.geometry, i = g.instanceCount;
    if (i >= this.capacity || life < 0.02) return;
    this.at.setXYZW(i, x, y, z, radius);
    this.look.setXYZ(i, height, life, seed);
    g.instanceCount = i + 1;
  }
  end(clock: number): void {
    this.at.needsUpdate = this.look.needsUpdate = true;
    this.mesh.visible = this.mesh.geometry.instanceCount > 0;
    this.mesh.material.uniforms.clock!.value = clock;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
