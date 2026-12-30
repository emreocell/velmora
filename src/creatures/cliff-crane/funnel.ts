import * as T from 'three';
import { FOG, LIGHT, NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const RINGS = 26, SIDES = 40, SHELLS = 2;
/** Dipte dar, tepede çan ağzı gibi açılan hortum; gövdesi yürürken kıvrılır. */
const VERTEX = /* glsl */ `
  attribute vec3 spec; // boy, yarıçap, canlılık
  uniform float clock;
  varying vec3 at, n; varying vec2 st; varying float life, shell;
  void main() {
    float h = position.y, wide = spec.y * (.30 + .5 * h + 1.5 * pow(h, 2.6)) * position.z, phase = instanceMatrix[3].x + instanceMatrix[3].z;
    vec2 sway = spec.y * (1. - .5 * h) * h * vec2(sin(clock * 1.3 + h * 5. + phase), cos(clock * 1.1 + h * 4.2 + phase));
    float ridge = 1. + .10 * sin(position.x * 3. + h * 17. - clock * 5.);
    vec3 dir = vec3(cos(position.x), 0., sin(position.x));
    vec3 p = dir * wide * ridge * (.25 + .75 * spec.z) + vec3(sway.x, h * spec.x * (.3 + .7 * spec.z), sway.y);
    at = (instanceMatrix * vec4(p, 1.)).xyz; n = dir; st = vec2(position.x / 6.2832, h); life = spec.z; shell = position.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
  }`;
/** Eğri fırça izleri yukarı sarmalanır: ışıklı krem, gölgede mavi gri. */
const FRAGMENT = /* glsl */ `
  uniform float clock;
  varying vec3 at, n; varying vec2 st; varying float life, shell;
  ${NOISE}${LIGHT}${FOG}
  float tiled(vec2 p, float n) { float k = fract(p.x); return mix(vnoise(vec2(k * n, p.y)), vnoise(vec2((k - 1.) * n, p.y)), k); }
  void main() {
    float turn = st.x + st.y * 1.5 - clock * (shell > .8 ? .85 : 1.3);
    float broad = tiled(vec2(turn, st.y * 5. - clock * .5), 5.), hair = tiled(vec2(turn, st.y * 26. - st.x * 9.), 11.);
    float body = smoothstep(.30, .72, broad + .3 * (hair - .5));
    vec3 V = normalize(cameraPosition - at);
    float edge = abs(dot(normalize(n), normalize(vec3(V.x, 0., V.z))));
    float sun = smoothstep(-.7, .8, dot(n, uSunDir) + .5 * (broad - .5) + .3 * (hair - .5));
    vec3 c = mix(uAmbientSky * .62 + vec3(.015, .02, .05), uSunColor * .40 + uAmbientSky * .5, sun);
    c = mix(c, vec3(dot(c, vec3(.34))), .35);
    float a = body * (.35 + .65 * hair) * smoothstep(0., .45, edge) * smoothstep(1., .72, st.y) * smoothstep(0., .05, st.y);
    a = min(1., a * (shell > .8 ? 1.0 : 1.4)) * life;
    if (a < .01) discard;
    gl_FragColor = vec4(paintFog(c, at), a * .92);
    #include <colorspace_fragment>
  }`;

/** Alanı gezen hortumlar; örneklenmiş tek ağ. */
export class Funnels {
  readonly object: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly spec: T.InstancedBufferAttribute;
  private readonly m = new T.Matrix4();

  constructor(parent: T.Object3D, private readonly capacity: number) {
    const at: number[] = [], index: number[] = [], g = new T.BufferGeometry();
    for (let s = 0; s < SHELLS; s++) for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SIDES; i++) {
      const v = at.length / 3;
      at.push(i / SIDES * Math.PI * 2, j / RINGS, 1 - s * 0.42);
      if (i < SIDES && j < RINGS) index.push(v, v + 1, v + SIDES + 1, v + 1, v + SIDES + 2, v + SIDES + 1);
    }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    g.setIndex(index.reverse());
    this.spec = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    g.setAttribute('spec', this.spec);
    this.object = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...paintUniforms, clock: { value: 0 } } }), capacity);
    this.object.frustumCulled = false;
    this.object.renderOrder = 2;
    parent.add(this.object);
    this.begin();
  }
  begin(): void { this.object.count = 0; }
  add(at: T.Vector3, height: number, radius: number, life: number): void {
    const { object } = this, i = object.count;
    if (i >= this.capacity || life <= 0.01) return;
    object.setMatrixAt(i, this.m.makeTranslation(at.x, at.y, at.z));
    this.spec.setXYZ(i, height, radius, life);
    object.count = i + 1;
  }
  end(clock: number): void {
    const { object } = this;
    object.visible = object.count > 0;
    object.instanceMatrix.needsUpdate = this.spec.needsUpdate = true;
    object.material.uniforms.clock!.value = clock;
  }
  dispose(): void {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}
