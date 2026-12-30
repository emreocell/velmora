import * as T from 'three';
import { FOG, NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

/** Yüzün heykeldeki yeri; başın büyütülmesiyle birlikte (assets-src/koruyucu/mother_rig.mjs). */
const FACE = { at: [0, 11.55, -1.42], pitch: -0.16 }, HEAD = { at: [0, 10.5, -1], size: 2.1 }, BONE = [0, 11.2, -1] as const;
const EYE = { x: 0.25, y: 0.045, z: -0.735, wide: 0.155, tall: 0.078, bow: 0.42 }, MOUTH = { y: -0.5, z: -0.66, wide: 0.17, tall: 0.11 };
const SLICES = 14, HALO = 3.4;

/** Yüz uzayındaki noktayı baş kemiğinin uzayına taşır. */
function unface(x: number, y: number, z: number, out: T.Vector3): T.Vector3 {
  const c = Math.cos(FACE.pitch), s = Math.sin(FACE.pitch), { at, size } = HEAD;
  out.set(x + FACE.at[0]!, y * c - z * s + FACE.at[1]!, y * s + z * c + FACE.at[2]!);
  return out.set((out.x - at[0]!) * size + at[0]! - BONE[0], (out.y - at[1]!) * size + at[1]! - BONE[1], (out.z - at[2]!) * size + at[2]! - BONE[2]);
}

/** Badem yama: uv.x göz boyunca, uv.y alttan üste -1..1. `grow` ışık halesi için büyütür. */
function almond(cx: number, cy: number, cz: number, wide: number, tall: number, bow: number, grow = 1, lift = 0): T.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [], p = new T.Vector3();
  for (let i = 0; i <= SLICES; i++) for (let j = 0; j <= 6; j++) {
    const u = i / SLICES * 2 - 1, v = j / 3 - 1, edge = grow > 1 ? 1 : Math.max(0, 1 - u * u) ** 0.62, x = cx + u * wide * grow, y = v * tall * grow * edge;
    unface(x, cy + y, cz + bow * (Math.abs(x) - Math.abs(cx)) * 0.9 + 1.6 * u * u * wide * wide - lift, p);
    at.push(p.x, p.y, p.z); uv.push(u * grow, v * grow);
    if (i && j) { const a = (i - 1) * 7 + j, b = i * 7 + j; index.push(a - 1, a, b, a - 1, b, b - 1); }
  }
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}
const VERTEX = /* glsl */ `
  varying vec2 at; varying vec3 world;
  void main() { at = uv; vec4 w = modelMatrix * vec4(position, 1.); world = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** Kor göz: koyu oyuk, turuncu iris, içinde ağır ağır dönen damarlar, sarı çekirdek; kapak yukarıdan iner. */
const EYE_PAINT = /* glsl */ `
  uniform float uClock, uOpen, uAnger, uSide; varying vec2 at; varying vec3 world;
  ${NOISE}${FOG}
  void main() {
    float rim = abs(at.y), lid = mix(-1.15, 1.2, uOpen) - uAnger * (.42 - .42 * at.x * uSide), seen = smoothstep(lid + .1, lid - .12, at.y);
    if (seen < .02) discard;
    vec2 q = vec2(at.x * 1.7, at.y * .92); float r = length(q), a = atan(q.y, q.x);
    float vein = vnoise(vec2(a * 3.2, r * 3. - uClock * .45)), iris = smoothstep(1.04, .82, r);
    vec3 c = mix(vec3(.09, .035, .03), mix(vec3(1.25, .30, .03), vec3(2.5, 1.15, .16), smoothstep(.85, .2, r + .3 * (vein - .5))), iris);
    c = mix(c, vec3(3.4, 2.5, 1.05), smoothstep(.42, .1, r));
    c *= (.82 + .25 * sin(uClock * 2.1)) * smoothstep(1.02, .7, rim * .9 + .1) * mix(.35, 1., smoothstep(lid + .02, lid - .5, at.y));
    gl_FragColor = vec4(paintFog(c, world), seen);
    #include <colorspace_fragment>
  }`;
const HALO_PAINT = /* glsl */ `
  uniform float uClock, uOpen, uAnger; varying vec2 at; varying vec3 world;
  void main() {
    float r = length(at * vec2(.8, .62)) / ${(HALO * 0.62).toFixed(2)}, k = pow(clamp(1. - r, 0., 1.), 2.6);
    gl_FragColor = vec4(vec3(1.5, .55, .12) * k * uOpen * (.34 + .42 * uAnger + .06 * sin(uClock * 2.1)), 1.);
  }`;
const MOUTH_PAINT = /* glsl */ `
  uniform float uClock, uGape; varying vec2 at; varying vec3 world;
  ${NOISE}${FOG}
  void main() {
    float r = length(at), fire = vnoise(at * 2.4 + vec2(0., -uClock * 1.6));
    vec3 c = mix(vec3(.10, .03, .03), vec3(2.3, .75, .10), smoothstep(.95, .15, r + .5 * fire) * uGape);
    gl_FragColor = vec4(paintFog(c, world), smoothstep(1., .72, r) * smoothstep(.02, .2, uGape));
    #include <colorspace_fragment>
  }`;

/** Kök Ana'nın bakışı: kapanan kor gözler, haleleri ve kükrerken ağzındaki ateş. */
export class Face {
  /** 0 kapalı, 1 açık. */ open = 1;
  /** 0 dingin, 1 çatık. */ anger = 0;
  /** Ağız açıklığı. */ gape = 0;
  private readonly root = new T.Group();
  private readonly shared = { uClock: { value: 0 }, uOpen: { value: 1 }, uAnger: { value: 0 }, uGape: { value: 0 } };

  constructor(head: T.Object3D) {
    const { shared, root } = this, make = (g: T.BufferGeometry, fragmentShader: string, side: number, additive = false): void => {
      const m = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: { ...paintUniforms, ...shared, uSide: { value: side } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: additive ? T.AdditiveBlending : T.NormalBlending }));
      m.frustumCulled = false;
      m.renderOrder = additive ? 3 : 2;
      root.add(m);
    };
    for (const s of [-1, 1]) {
      make(almond(EYE.x * s, EYE.y, EYE.z, EYE.wide, EYE.tall, EYE.bow), EYE_PAINT, s);
      make(almond(EYE.x * s, EYE.y, EYE.z, EYE.wide, EYE.tall, EYE.bow, HALO, 0.14), HALO_PAINT, s, true);
    }
    make(almond(0, MOUTH.y, MOUTH.z, MOUTH.wide, MOUTH.tall, 0), MOUTH_PAINT, 1);
    head.add(root);
  }
  update(dt: number, clock: number): void {
    const { shared: u } = this, k = dt ? 1 - Math.exp(-14 * dt) : 1;
    u.uClock.value = clock;
    u.uOpen.value += (this.open - u.uOpen.value) * k;
    u.uAnger.value += (this.anger - u.uAnger.value) * k;
    u.uGape.value += (this.gape - u.uGape.value) * k;
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.root.children as T.Mesh<T.BufferGeometry, T.Material>[]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
