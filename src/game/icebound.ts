/** Ayaz Boğazı'nın buz tutmuş halatları: üç kütle, gemiye uzanan halatlar, kırıklar ve eve dönen fener. Dört çizim çağrısı (biri gölge). */
import { BufferGeometry, CatmullRomCurve3, CustomBlending, Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, TubeGeometry, Vector3, type IUniform } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameContext } from '../contracts';
import { shard } from '../creatures/frost-stag/ice';
import { FOG, LIGHT, NOISE, SHADOW } from '../render/glsl';
import { paintUniforms } from '../render/uniforms';

/** Kütlenin boyu ve gövdesinin yarıçapı, m. */
export const BLOCK = { tall: 3.9, wide: 2 };
/** Yontulmuş yüzler: [yön, yükseliş, uzaklık], radyan ve pay; sırtların yuvarlaklığı ve ışıklı sırtın genişliği. */
const FACES = [[0.4, 1.42, 0.92], [0.1, 0.1, 0.94], [1.25, 0.2, 0.82], [2.2, 0.02, 0.96], [3.35, 0.16, 0.84], [4.3, 0.05, 0.93], [5.3, 0.22, 0.8], [0.75, 0.75, 0.98], [2.9, 0.62, 0.96], [4.9, 0.82, 0.97], [0, -1.57, 0.95]] as const;
const ROUND = 34, SHARP = 9;
/** Gövdenin ortası ve yarı boyu, m. */
const BODY = { mid: 1.45, half: 2.55 };
/** Dibinden çıkan kıymıklar: [yön, uzaklık, boy, yatış, küme]. */
const SPIKES = [[0.4, 1.7, 1.9, 0.42, 0], [1.5, 1.75, 1.3, 0.6, 1], [2.5, 1.65, 2.3, 0.32, 2], [3.6, 1.8, 1.4, 0.55, 1], [4.5, 1.7, 2, 0.4, 0], [5.6, 1.75, 1.5, 0.5, 2]] as const;
/** Halatın kalınlığı, gergin ve gevşek sarkması, buza girdiği yükseklik, m. */
const ROPE = { thick: 0.085, steps: 40, sag: 1.5, ice: 1.9, floor: 0.12 };
const PIECES = 26, PIECE_LIFE = 1.5;
/** Kırık, köz izi, fener. */
const PIECE = { ice: 0, ember: 1, lamp: 2 };
const LAMP = PIECES;
const SOFT = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
const { sin, cos, max, PI } = Math;

/** Yarı gömülü, yontulmuş ve sırtları yuvarlanmış buz kütlesi; çevresinde kıymıklar. */
function block(): BufferGeometry {
  const planes = FACES.map(([a, up, far]) => ({ n: new Vector3(cos(a) * cos(up), sin(up), sin(a) * cos(up)), far }));
  const raw = new IcosahedronGeometry(1, 22); raw.deleteAttribute('uv'); raw.deleteAttribute('normal');
  const body = mergeVertices(raw), p = body.getAttribute('position'), v = new Vector3(), rib = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let sum = 0, first = 0, second = 0;
    for (const { n, far } of planes) { const k = max(0, v.dot(n) / far); sum += k ** ROUND; if (k > first) { second = first; first = k; } else if (k > second) second = k; }
    rib.set([0.5, Math.min(1, (1 - second / first) * SHARP)], i * 2);
    v.multiplyScalar(sum ** (-1 / ROUND));
    p.setXYZ(i, v.x * BLOCK.wide, max(-0.4, BODY.mid + v.y * BODY.half), v.z * BLOCK.wide * 0.88);
  }
  body.computeVertexNormals();
  body.setAttribute('rib', new Float32BufferAttribute(rib, 2));
  const spikes = SPIKES.map(([a, far, tall, lean, kind]) => shard(kind).applyMatrix4(new Matrix4().compose(new Vector3(cos(a) * far, -0.15, sin(a) * far * 0.9), new Quaternion().setFromAxisAngle(new Vector3(sin(a), 0, -cos(a)), -lean), new Vector3(tall * 1.9, tall, tall * 1.9))));
  const all = mergeGeometries([body, ...spikes]);
  for (const g of [raw, body, ...spikes]) g.dispose();
  return all;
}

/** Gergin halat; `drop` çözülünce ineceği yer. */
function rope(ground: (x: number, z: number) => number, ice: Vector3, ship: Vector3, which: number): BufferGeometry {
  const at = (t: number, sag: number): Vector3 => { const p = new Vector3().lerpVectors(ship, ice, t); p.y -= sag * sin(t * PI); return p; };
  const tube = new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8, ROPE.sag))), ROPE.steps, ROPE.thick, 6), uv = tube.getAttribute('uv'), p = tube.getAttribute('position'), more = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = uv.getX(i), x = p.getX(i), z = p.getZ(i), hang = ship.y - (ship.y - ground(x, z)) * Math.min(1, t * 6) ** 0.6;
    more.set([t, max(0, p.getY(i) - max(ground(x, z) + ROPE.floor, hang)), which], i * 3);
  }
  tube.setAttribute('more', new Float32BufferAttribute(more, 3));
  return tube;
}

export class Icebound {
  /** Kütle başına: çatlak 0..1, içindeki fener 0..1, darbe 0..1, kalan 0..1. */ readonly state: InstancedBufferAttribute;
  /** Halatların gevşekliği, 0..1. */ private readonly slack: IUniform<Vector3> = { value: new Vector3() };
  private readonly clock: IUniform<number> = { value: 0 };
  private readonly blocks: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly ropes: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly bits: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly look = new InstancedBufferAttribute(new Float32Array((PIECES + 1) * 3), 3);
  private readonly born = new Float32Array(PIECES).fill(-Infinity); private readonly kind = new Float32Array(PIECES);
  private readonly from: Vector3[]; private readonly speed: Vector3[];
  private readonly m = new Matrix4(); private readonly p = new Vector3(); private readonly turn = new Quaternion(); private readonly size = new Vector3(); private readonly up = new Vector3(0, 1, 0);
  private next = 0;

  /** `spots` kütleler; `rails` gemide halatların bağlandığı yerler. */
  constructor({ scene, terrain }: Pick<GameContext, 'scene' | 'terrain'>, private readonly spots: readonly Vector3[], rails: readonly Vector3[]) {
    const g = block();
    g.setAttribute('state', this.state = new InstancedBufferAttribute(new Float32Array(spots.length * 4), 4));
    this.blocks = new InstancedMesh(g, new ShaderMaterial({ vertexShader: ICE_VERTEX, fragmentShader: ICE, uniforms: { ...paintUniforms, clock: this.clock } }), spots.length);
    this.blocks.castShadow = true;
    const lines = spots.map((p, i) => rope((x, z) => terrain.heightAt(x, z), this.p.copy(p).setY(p.y + ROPE.ice).clone(), rails[i]!, i));
    this.ropes = new Mesh(mergeGeometries(lines), new ShaderMaterial({ vertexShader: ROPE_VERTEX, fragmentShader: ROPE_PAINT, uniforms: { ...paintUniforms, clock: this.clock, slack: this.slack } }));
    lines.forEach((l) => l.dispose());
    const quad = new PlaneGeometry(2, 2); quad.setAttribute('look', this.look);
    this.bits = new InstancedMesh<BufferGeometry, ShaderMaterial>(quad, new ShaderMaterial({ ...SOFT, vertexShader: BIT_VERTEX, fragmentShader: BIT, uniforms: { clock: this.clock } }), PIECES + 1);
    this.bits.frustumCulled = false; this.bits.renderOrder = 6;
    this.from = this.born.reduce<Vector3[]>((a) => [...a, new Vector3()], []); this.speed = this.from.map(() => new Vector3());
    scene.add(this.blocks, this.ropes, this.bits);
    spots.forEach((_, i) => this.set(i, 0, 0, 0, 1));
  }

  set(i: number, crack: number, lamp: number, hurt: number, left: number): void {
    const { m, p, turn, size, up } = this, k = 1 - left, shake = hurt * 0.05 * sin(this.clock.value * 70);
    this.state.setXYZW(i, crack, lamp, hurt, left); this.state.needsUpdate = true;
    // Eriyen kütle çöker ve yayılır.
    this.blocks.setMatrixAt(i, m.compose(p.copy(this.spots[i]!).setX(this.spots[i]!.x + shake), turn.setFromAxisAngle(up, i * 2.1), size.set(1 + k * 0.35, max(1e-4, left), 1 + k * 0.35).multiplyScalar(left > 0 ? 1 : 1e-4)));
    this.blocks.instanceMatrix.needsUpdate = true;
  }
  loosen(i: number, amount: number): void { this.slack.value.setComponent(i, amount); }
  /** Kırıklar ya da közler; yönleri sıraya bağlıdır. */
  burst(at: Vector3, count: number, ember = false): void {
    for (let n = 0; n < count; n++) {
      const i = this.next, a = i * 2.399, out = ember ? 0.5 : 2.2 + 1.8 * ((i * 0.618) % 1);
      this.next = (i + 1) % PIECES;
      this.born[i] = this.clock.value; this.kind[i] = ember ? PIECE.ember : PIECE.ice;
      this.from[i]!.set(at.x + cos(a) * (ember ? 0.1 : 0.9), at.y + (ember ? 0 : 0.6 + 1.9 * ((i * 0.37) % 1)), at.z + sin(a) * (ember ? 0.1 : 0.9));
      this.speed[i]!.set(cos(a) * out, ember ? 0.5 : 3 + 2 * ((i * 0.27) % 1), sin(a) * out);
    }
  }
  /** `lamp` fenerin yeri; sönükse null. */
  update(dt: number, lamp: Vector3 | null): void {
    const now = (this.clock.value += dt), { bits, look, m, p } = this; let live = lamp !== null;
    for (let i = 0; i < PIECES; i++) {
      const age = (now - this.born[i]!) / PIECE_LIFE, s = Math.min(1, age) * PIECE_LIFE; look.setXYZ(i, this.kind[i]!, Math.min(1, age), i * 1.7);
      if (age >= 1) continue;
      live = true; p.copy(this.from[i]!).addScaledVector(this.speed[i]!, s); if (this.kind[i] === PIECE.ice) p.y -= 4.4 * s * s;
      bits.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z));
    }
    look.setXYZ(LAMP, PIECE.lamp, lamp ? 0 : 1, 0); if (lamp) bits.setMatrixAt(LAMP, m.makeTranslation(lamp.x, lamp.y, lamp.z));
    bits.visible = live; look.needsUpdate = bits.instanceMatrix.needsUpdate = live;
  }
  dispose(): void { for (const m of [this.blocks, this.ropes, this.bits]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.blocks.dispose(); this.bits.dispose(); }
}

const ICE_VERTEX = /* glsl */ `
attribute vec2 rib; attribute vec4 state; varying vec2 face; varying vec3 world, n, own, heart; varying vec4 vState;
void main() {
  mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.);
  world = w.xyz; own = position; face = rib; vState = state; heart = m[3].xyz + vec3(0., 1.7, 0.);
  n = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** Kalın boyalı buz: içinde kıvrılan balık, sonuncusunda yanan fener, vuruldukça yürüyen çatlak. */
const ICE = /* glsl */ `
varying vec2 face; varying vec3 world, n, own, heart; varying vec4 vState; uniform float clock;
${NOISE}${LIGHT}${SHADOW}${FOG}
float fish(vec2 q) {
  q.y += .13 * sin(q.x * 3.2 + clock * 1.6);
  float body = length(q / vec2(.74, .27)) - 1., tail = max(abs(q.x + .86) - .24, abs(q.y) - .07 - .75 * max(0., -.64 - q.x)), fin = max(abs(q.x - .05) - .2 + (q.y - .2) * .5, abs(q.y - .3) - .16);
  return min(min(body * .27, tail), fin);
}
void main() {
  vec3 m = normalize(n), ray = normalize(world - cameraPosition), v = -ray; float dist = distance(world, cameraPosition);
  // Fırça: yüzün eğimine göre uzanan geniş boya izleri.
  vec2 flat_ = abs(m.y) > .7 ? own.xz : vec2(own.x + own.z, own.y * .55);
  float broad = fbm(flat_ * vec2(1.5, 1.1) + 4.), hair = vnoise(flat_ * vec2(11., 2.6) + broad * 3.), stroke = broad * .7 + hair * .3;
  m = normalize(m + vec3(stroke - .5, hair - .5, broad - .5) * .45);
  float up = n.y, rim = pow(1. - abs(dot(normalize(n), v)), 2.2), ridge = smoothstep(.16, .02, min(face.x, 1. - face.x) * face.y);
  vec3 c = mix(vec3(.035, .19, .36), vec3(.20, .52, .64), smoothstep(.32, .68, stroke + own.y * .03));
  c = mix(c, vec3(.52, .78, .88), smoothstep(.6, .7, hair) * .5);
  // İçerisi: göze dönük düzlemde yüzer.
  vec3 to = heart - cameraPosition, f = normalize(to), right = normalize(cross(f, vec3(0., 1., 0.))), at = ray * (dot(to, f) / max(.2, dot(ray, f))) - to;
  vec2 q = vec2(dot(at, right), dot(at, cross(right, f))); q += (stroke - .5) * .12;
  float deep = exp(-dot(q, q) * .75), clear_ = 1. - smoothstep(.25, .75, up) * .7;
  c = mix(c, vec3(.03, .16, .30), deep * .45 * clear_);
  vec2 swim = q + vec2(.18 * sin(clock * .7 + heart.x), .1 * sin(clock * 1.1)); float d = fish(swim);
  c = mix(c, vec3(.015, .05, .13), smoothstep(.05, -.04, d) * .88 * clear_);
  float eye = smoothstep(.075, .03, length(swim - vec2(.46, .05))) * clear_;
  // Kar üstte ve omuzlarda birikir.
  float drift = own.y - .15 - .75 * vnoise(own.xz * 1.6 + 7.), patch_ = smoothstep(.60, .66, broad + .12 * smoothstep(1., 3.6, own.y)) * smoothstep(-.2, .3, up + .15);
  float snow = max(max(smoothstep(.38, .5, up + (stroke - .5) * .9), smoothstep(.12, -.05, drift + (hair - .5) * .25)), patch_ * .9); c = mix(c, mix(vec3(.66, .77, .95), vec3(.97, .98, 1.), smoothstep(.3, .6, stroke)), snow * .92);
  float shade = sunShadow(world, normalize(n), dist, vec2(0.), 0.);
  vec3 lit = paintLight(c, m, v, paintRamp(dot(m, uSunDir) * 1.2 + .06, 0.) * shade, .75 + .25 * smoothstep(0., 1.2, own.y), 0., 0.);
  lit += (rim * vec3(.16, .40, .50) + ridge * vec3(.42, .60, .66)) * (.25 + .5 * luma(uAmbientSky)) + eye * vec3(.5, 1.3, 1.5);
  // Çatlaklar vuruldukça yayılır, ışıkları içeriden gelir.
  vec2 k = vec2(own.x * 1.3 + own.z * 1.7, own.y * 1.5); k += (fbm(k * 1.7) - .5) * .9;
  float vein = min(abs(vnoise(k * 1.5 + 9.) - .5), abs(vnoise(k * 2.6 + 31.) - .5) * 1.3), split = smoothstep(.055 * vState.x + .004, 0., vein) * smoothstep(0., .15, vState.x) * smoothstep(1.05 - vState.x * 1.1, .75 - vState.x * 1.1, vnoise(k * .5 + 3.));
  lit = mix(lit, vec3(.85, 1.25, 1.4), split * .85) + vec3(.35, .55, .6) * vState.z * (.3 + rim);
  // Sönmemiş fener buzu içeriden ısıtır.
  float flame = .86 + .14 * vnoise(vec2(clock * 3.1, 2.)), core = exp(-dot(q - vec2(-.1, -.55), q - vec2(-.1, -.55)) * 6.);
  lit += vState.y * flame * (vec3(1.25, .56, .14) * deep * .75 + vec3(2.2, 1.35, .5) * core) * (1. - snow * .6);
  gl_FragColor = vec4(paintFog(lit, world), 1.);
  #include <colorspace_fragment>
}`;
const ROPE_VERTEX = /* glsl */ `
attribute vec3 more; varying vec3 world, n; varying vec2 vUv; varying float vSlack; uniform vec3 slack; uniform float clock;
void main() {
  float s = more.z < .5 ? slack.x : more.z < 1.5 ? slack.y : slack.z; vec3 p = position; vUv = uv; vSlack = s;
  p.y -= more.y * s; p.y += (1. - s) * .05 * sin(clock * 2.1 + more.x * 9. + more.z * 2.) * sin(more.x * 3.14159); p.x += s * more.y * .12 * sin(more.x * 23.); 
  vec4 w = modelMatrix * vec4(p, 1.); world = w.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w;
}`;
const ROPE_PAINT = /* glsl */ `
varying vec3 world, n; varying vec2 vUv; varying float vSlack;
${NOISE}${LIGHT}${SHADOW}${FOG}
void main() {
  vec3 m = normalize(n), v = normalize(cameraPosition - world); float twist = smoothstep(.2, .55, abs(fract(vUv.x * 110. + vUv.y * 1.) - .5) * 2.);
  vec3 c = mix(vec3(.16, .09, .06), vec3(.56, .38, .21), twist * .8 + .2 * vnoise(vUv * vec2(260., 7.)));
  // Buza yaklaştıkça kırağı tutar; çözülünce rengi açılır.
  c = mix(c, vec3(.80, .90, 1.), (1. - vSlack) * smoothstep(.45, 1., vUv.x) * .6 + .3 * smoothstep(.3, .9, m.y) * (.4 + .6 * vnoise(vUv * vec2(90., 3.))));
  vec3 lit = paintLight(c, m, v, paintRamp(dot(m, uSunDir) * 1.2 + .06, 0.) * sunShadow(world, m, distance(world, cameraPosition), vec2(0.), 0.), 1., 0., 0.);
  gl_FragColor = vec4(paintFog(lit, world), 1.);
  #include <colorspace_fragment>
}`;
const BIT_VERTEX = /* glsl */ `
attribute vec3 look; varying vec2 vUv; varying vec3 vLook; uniform float clock;
void main() {
  vUv = position.xy; vLook = look;
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
  bool lamp = look.x > 1.5; float a = lamp ? .1 * sin(clock * 1.7) : look.z + clock * 3., size = lamp ? 1.9 : look.x > .5 ? .24 * (1. - look.y) : (.2 + .22 * fract(look.z)) * (1. - look.y * look.y);
  if (look.y >= 1.) size = 0.;
  c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * (position.xy * size); gl_Position = projectionMatrix * c;
}`;
const BIT = /* glsl */ `
varying vec2 vUv; varying vec3 vLook; uniform float clock;
float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
void main() {
  vec2 p = vUv; float r = length(p), out_ = 1. - vLook.y; vec4 c;
  if (vLook.x < .5) {
    float edge = abs(p.x) * (1.5 + .5 * sin(vLook.z * 3.)) + abs(p.y) * 1.1, solid = smoothstep(.95, .85, edge);
    c = vec4(mix(vec3(.25, .62, .82), vec3(.93, 1.05, 1.1), smoothstep(-.3, .5, p.x + p.y * .6)) * solid, solid * .92);
  } else if (vLook.x < 1.5) c = vec4(vec3(1.5, .8, .28) * exp(-r * r * 5.) * out_, 0.);
  else {
    // Küçük gemi feneri: kasnak, cam, alev ve çevresine yayılan ışık.
    p *= 1.9 / .62; float flame = .88 + .12 * sin(clock * 9.) * sin(clock * 5.3);
    float glass = box(p, vec2(.36, .48)) - .06, cap = min(box(p - vec2(0., .68), vec2(.4 - max(0., p.y - .6) * .9, .11)), box(p + vec2(0., .66), vec2(.42, .08))) - .03, ring = abs(length(p - vec2(0., 1.02)) - .19) - .04, bars = min(abs(abs(p.x) - .37) - .035, abs(p.x) - .025), frame = min(min(cap, ring), max(bars, abs(p.y) - .56));
    float tear = length(vec2(p.x * 1.7, p.y + .08 - .1 * smoothstep(0., .5, p.y))) - .24, edge = .04, iron = smoothstep(edge, -edge, frame), pane = smoothstep(edge, -edge, glass);
    vec3 body = mix(mix(vec3(1.2, .55, .16), vec3(2.2, 1.7, .85), smoothstep(.12, -.14, tear)) * flame, vec3(.20, .12, .10) + vec3(.35, .2, .07) * smoothstep(.1, -.4, p.x), iron);
    float solid = max(iron, pane), halo = exp(-r * r * 5.5) * smoothstep(1., .7, r) * flame;
    c = vec4(body * solid + vec3(1., .52, .16) * halo * 1.5 * (1. - solid), solid + halo * .12);
  }
  gl_FragColor = c;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
