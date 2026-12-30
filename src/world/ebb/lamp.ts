/** Fenerin çevrilebilen ışığı: tozlu huzme ve düştüğü yerde gezen leke. Lekeyi kum, su, tekneler ve Camsırt kendi boyasında
 *  alır (`LAMP_GLSL`); bu yüzden dalga izine ve gövdeye oturur, üstüne yapışmış çıkartma gibi durmaz. */
import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, type MeshLambertMaterial, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { GameContext, Terrain } from '../../contracts';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

/** Fenerin camı: kulenin yeri ve zeminden yüksekliği, m. */
export const LENS = { x: 884.4, z: 490, up: 18.85 } as const;
/** Huzmenin yarı açısı ve camdaki yarıçapı; ışığın eriştiği yer, m. */
const HALF = 0.052, MOUTH = 0.55, REACH = 460, STEP = 3;
/** Yer verilmezse ışık koyun ortasına inecek kadar eğilir. */
const TILT = -0.185;
const RINGS = 24, SIDES = 28, SWING = 5, DARK = 0.01;

export const lampUniforms = {
  /** Cam; w güç, 0 kapalı. */ uLampFrom: { value: new Vector4(0, 0, 0, 0) },
  /** Işığın birim yönü; w yarı açının tanjantı. */ uLampWay: { value: new Vector4(0, 0, -1, Math.tan(HALF)) },
};

export const LAMP_GLSL = /* glsl */`
uniform vec4 uLampFrom, uLampWay;
const vec3 LAMP_TONE = vec3(3.1, 2.15, 1.05);
/** Fenerin bu noktaya düşen ışığı: mercek halkaları, yumuşak kenar. */
vec3 lampLight(vec3 p, float grain) {
  if (uLampFrom.w <= 0.) return vec3(0);
  vec3 d = p - uLampFrom.xyz; float t = dot(d, uLampWay.xyz); if (t < 0.) return vec3(0);
  float r = length(d - uLampWay.xyz * t) / (${MOUTH.toFixed(2)} + t * uLampWay.w); if (r > 1.6) return vec3(0);
  float disc = smoothstep(1.02, .78, r + (grain - .5) * .16), ring = smoothstep(.07, .0, abs(r - .8 + (grain - .5) * .05)) * .4 + smoothstep(.05, .0, abs(r - .52)) * .16;
  return LAMP_TONE * uLampFrom.w * (disc * (.62 + .38 * smoothstep(.9, .0, r)) + ring + .16 * exp(-r * r * 1.4)) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.7).toFixed(1)}, t);
}`;

/** Boyalı malzemeye fener ışığını ekler. */
export function lampLit<M extends MeshLambertMaterial>(m: M): M {
  const base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, lampUniforms);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${LAMP_GLSL}\nvoid main() {`)
      .replace('vec3 outgoingLight = painted', 'painted += albedo * lampLight(vPaintWorld, stroke.x + .5) * (.35 + .65 * clamp(dot(paintN, -uLampWay.xyz) + .25, 0., 1.));\nvec3 outgoingLight = painted');
  };
  m.customProgramCacheKey = () => `${key}-fener`;
  return m;
}

const BEAM = {
  vertex: /* glsl */`
    varying vec3 vWorld, vN; varying float vAlong; uniform vec4 uLampFrom, uLampWay; uniform float uLength;
    void main() {
      vec3 w = uLampWay.xyz, x = normalize(cross(w, vec3(0, 1, 0))), y = cross(x, w); float t = position.z * uLength, r = ${MOUTH.toFixed(2)} + t * uLampWay.w; vec3 side = x * position.x + y * position.y;
      vWorld = uLampFrom.xyz + w * t + side * r; vN = side; vAlong = t; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
    }`,
  fragment: /* glsl */`
    varying vec3 vWorld, vN; varying float vAlong; uniform vec4 uLampFrom, uLampWay; uniform float uLength, uTime, uDim; ${NOISE}
    void main() {
      vec3 v = cameraPosition - vWorld; float dist = length(v); v /= dist;
      // Eksene dik bakışta orta kalın, kenar incedir; içinden bakınca huzme kaybolur.
      vec3 flat_ = v - uLampWay.xyz * dot(v, uLampWay.xyz); float body = abs(dot(normalize(vN), normalize(flat_ + 1e-4))), across = length(flat_);
      float dust = .62 + .38 * vnoise(vec2(vAlong * .11 - uTime * .35, dot(vWorld.xz, vec2(.23, .31)) + vWorld.y * .5)) + .25 * (vnoise(vec2(vAlong * .6 - uTime * .8, vWorld.y * 1.7)) - .5);
      float k = body * body * body * across * dust * mix(.4, .24, smoothstep(0., .8, vAlong / uLength)) * smoothstep(4., 60., dist) * smoothstep(uLength, uLength * .82, vAlong) * uLampFrom.w * uDim;
      gl_FragColor = vec4(vec3(1., .84, .52) * k, k * .18);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
const GLARE = {
  vertex: /* glsl */`varying vec2 vAt; varying float vFace; uniform vec4 uLampFrom, uLampWay;
    void main() { vec4 c = viewMatrix * vec4(uLampFrom.xyz, 1.); vec3 to = normalize(cameraPosition - uLampFrom.xyz); vFace = pow(max(0., dot(to, uLampWay.xyz)), 60.); float far = length(c.xyz); vAt = position.xy * 2.; c.xyz += normalize(-c.xyz) * 1.6; c.xy += position.xy * (3.4 + far * (.02 + .1 * vFace)); gl_Position = projectionMatrix * c; }`,
  fragment: /* glsl */`varying vec2 vAt; varying float vFace; uniform vec4 uLampFrom; uniform float uTime;
    void main() { float r = length(vAt), k = max(0., 1. - r), a = atan(vAt.y, vAt.x); float ray = pow(abs(cos(a * 3. + .3 * sin(uTime * .4))), 24.) * k * k * .5; float g = (k * k * k * .7 + exp(-r * r * 70.) * 1.6 + ray) * (.45 + 1.6 * vFace) * uLampFrom.w;
      gl_FragColor = vec4(vec3(1.4, 1.02, .55) * g, g * .3);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export class Lamp {
  readonly object = new Group();
  /** Fenerin camı. */ readonly from = new Vector3();
  /** Işığın değdiği yer: kum, su ya da kaya. */ readonly spot = new Vector3();
  private readonly way = new Vector3(0, 0, -1);
  private readonly wanted = new Vector3(0, 0, -1);
  private readonly own = { uLength: { value: 1 }, uDim: { value: 1 } };
  private readonly meshes: Mesh<BufferGeometry, ShaderMaterial>[];
  private power = 0;
  /** Yanıyor mu; sönüş ve yanış yumuşaktır. */ on = true;

  constructor(private readonly ctx: Pick<GameContext, 'terrain' | 'atmosphere'>, from?: Vector3) {
    this.from.copy(from ?? new Vector3(LENS.x, ctx.terrain.heightAt(LENS.x, LENS.z) + LENS.up, LENS.z));
    const soft = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const, uniforms = { ...paintUniforms, ...lampUniforms, ...this.own };
    this.meshes = [new Mesh(cone(), new ShaderMaterial({ ...soft, uniforms, vertexShader: BEAM.vertex, fragmentShader: BEAM.fragment })), new Mesh<BufferGeometry, ShaderMaterial>(new PlaneGeometry(1, 1), new ShaderMaterial({ ...soft, uniforms, vertexShader: GLARE.vertex, fragmentShader: GLARE.fragment }))];
    this.object.name = 'fener-isigi'; this.meshes.forEach((m, i) => { m.frustumCulled = false; m.renderOrder = 6 + i; m.matrixAutoUpdate = false; this.object.add(m); });
    this.aim(0); this.way.copy(this.wanted); this.settle();
  }

  /** Sönmüş ve görünmüyor. */ get dark(): boolean { return !this.on && this.power < DARK; }

  /** Işığı çevirir. `yaw` 0 iken -z'ye bakar (oyundaki öteki yönler gibi); `pitch` aşağı eksidir. Işık ağırdır, biraz geriden gelir. */
  aim(yaw: number, pitch = TILT): void { const c = Math.cos(pitch); this.wanted.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); }
  /** Işığı doğrudan bir yere tutar. */
  aimAt(p: { x: number; y: number; z: number }): void { this.wanted.set(p.x - this.from.x, p.y - this.from.y, p.z - this.from.z).normalize(); }
  /** Işık bu noktaya düşüyor mu; `slack` m pay bırakır. */
  lights(p: { x: number; y: number; z: number }, slack = 0): boolean {
    probe.set(p.x, p.y, p.z).sub(this.from); const t = probe.dot(this.way);
    return this.power > 0.5 && t > 0 && t < REACH && probe.addScaledVector(this.way, -t).length() < MOUTH + t * Math.tan(HALF) + slack;
  }

  update(dt: number): void {
    this.way.lerp(this.wanted, 1 - Math.exp(-SWING * dt)).normalize(); this.power += ((this.on ? 1 : 0) - this.power) * (1 - Math.exp(-3 * dt));
    this.object.visible = this.power >= DARK; this.settle();
  }
  private settle(): void {
    const { from, way, spot, own } = this; spot.copy(from);
    let far = 0; while (far < REACH && spot.y > floor(this.ctx.terrain, spot.x, spot.z)) { far += STEP; spot.copy(from).addScaledVector(way, far); }
    // Son adım ikiye bölünür; leke titremeden kayar.
    for (let back = STEP / 2, i = 0; i < 6; i++, back /= 2) { far += spot.y > floor(this.ctx.terrain, spot.x, spot.z) ? back : -back; spot.copy(from).addScaledVector(way, far); }
    // Gündüz huzme incelir, leke yine okunur.
    const { hour } = this.ctx.atmosphere, night = Math.min(1, Math.max(0, Math.abs(hour - 12.5) - 5.2) / 1.8); own.uLength.value = far + 4; own.uDim.value = 0.75 + 0.75 * night;
    lampUniforms.uLampFrom.value.set(from.x, from.y, from.z, this.power * (0.62 + 0.38 * (1 - night))); lampUniforms.uLampWay.value.set(way.x, way.y, way.z, Math.tan(HALF));
  }
  dispose(): void { lampUniforms.uLampFrom.value.w = 0; this.object.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); } }
}

/** Akışın sürdüğü ışık: nereye değeceği ve yanıp yanmadığı; sönüşü yumuşaktır. */
export interface LightView { readonly to: Vector3; readonly on: boolean }
export interface LightBody { readonly object: Group; /** Söndü, kaldırılabilir. */ readonly dark: boolean; update(dt: number, view: LightView): void; dispose(): void }
export const makeLight = (ctx: GameContext): LightBody => {
  const lamp = new Lamp(ctx);
  return { object: lamp.object, get dark() { return lamp.dark; }, update: (dt, { to, on }) => { lamp.on = on; lamp.aimAt(to); lamp.update(dt); }, dispose: () => lamp.dispose() };
};

const probe = new Vector3();
const floor = (t: Terrain, x: number, z: number): number => Math.max(t.heightAt(x, z), t.waterAt(x, z));
/** Yarıçapı ve boyu gölgelendiricide açılan boru. */
function cone(): BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SIDES; i++) { const a = (i / SIDES) * Math.PI * 2; at.push(Math.cos(a), Math.sin(a), (j / RINGS) ** 1.6); if (j < RINGS && i < SIDES) { const k = j * (SIDES + 1) + i; index.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1); } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); return g;
}
