/** Dalış saldırısının boyası: düşerken alev kuyruğu, çarpınca yere fırçayla çizilen iç içe halkalar ve ışın yayılması. */
import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, ShaderMaterial, Vector3, type InstancedBufferAttribute, type Mesh } from 'three';
import type { Rng } from '../../contracts';
import { airy, BRISTLE, CORNERS, FINISH, moving, QUAD, seats } from './brush';
import { airs } from './airs';

/** Yere çizilen halkanın son yarıçapı (m), boyanma ve silinme süresi (sn). */
const RADIUS = 5.4, SECONDS = 1.5;
/** Halka zemine bu kadar yukarıdan serilir; örgüsü yamaca uyar. */
const ABOVE = 0.12, RINGS = 10, TURNS = 40;
/** Kuyruğun alev darbesi, boyu ve düşerken doluş hızı. */
const FLAMES = 22, TALL = 5.2, FILL = 9;
/** Çarpınca sıçrayan taş ve kıvılcım. */
const CHIPS = 46, CHIP_SECONDS = 1.1, GRAVITY = 15;

export type Ground = (x: number, z: number) => number;
const level: Ground = () => airs.level;

export class PlungePaint {
  readonly object = new Group();
  private readonly disc = new InstancedBufferGeometry();
  private readonly discPaint = new ShaderMaterial({ vertexShader: DISC_VERTEX, fragmentShader: DISC_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { life: { value: 1 } } });
  private readonly tail = new InstancedBufferGeometry();
  private readonly tailPaint = new ShaderMaterial({ vertexShader: TAIL_VERTEX, fragmentShader: TAIL_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { head: { value: new Vector3() }, clock: { value: 0 }, power: { value: 0 } } });
  private readonly chips = new InstancedBufferGeometry();
  private readonly chipPaint = new ShaderMaterial({ vertexShader: CHIP_VERTEX, fragmentShader: CHIP_FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide });
  private readonly at: InstancedBufferAttribute = seats(CHIPS, 4);
  private readonly bits;
  private readonly parts: Mesh[];
  private age = SECONDS;
  private falling = false;

  constructor(private readonly rng: Rng) {
    const count = (RINGS + 1) * (TURNS + 1), index: number[] = [];
    for (let r = 0; r < RINGS; r++) for (let a = 0; a < TURNS; a++) { const k = r * (TURNS + 1) + a, n = k + TURNS + 1; index.push(k, n, k + 1, k + 1, n, n + 1); }
    this.disc.setAttribute('position', moving(count, 3)); this.disc.setAttribute('polar', moving(count, 2)); this.disc.setIndex(index); this.disc.instanceCount = 1;
    const seat = seats(FLAMES, 4), look = seats(CHIPS, 3);
    for (let i = 0; i < FLAMES; i++) seat.setXYZW(i, (i / FLAMES) * Math.PI * 2, rng.next(), rng.next(), rng.next());
    this.tail.setAttribute('seat', seat); this.tail.instanceCount = FLAMES;
    this.bits = Array.from({ length: CHIPS }, (_, i) => { look.setXYZ(i, rng.next() * 6.28, rng.range(-7, 7), i % 3 === 0 ? 0 : 1); return { p: new Vector3(), v: new Vector3(), size: i % 3 === 0 ? rng.range(0.05, 0.14) : rng.range(0.05, 0.11) }; });
    this.chips.setAttribute('at', this.at); this.chips.setAttribute('look', look); this.chips.instanceCount = CHIPS;
    for (const shape of [this.tail, this.chips]) { shape.setAttribute('position', new BufferAttribute(CORNERS, 3)); shape.setIndex(QUAD); }
    this.parts = [airy(this.disc, this.discPaint, 4), airy(this.tail, this.tailPaint, 8), airy(this.chips, this.chipPaint, 9)];
    this.object.add(...this.parts);
    this.reset();
  }

  update(dt: number, head: Vector3, ground: Ground = level): void {
    const u = this.tailPaint.uniforms, falls = airs.plunge === 'fall', [disc, tail, chips] = this.parts as [Mesh, Mesh, Mesh];
    if (this.falling && !falls && airs.plunge === null) this.strike(u.head!.value as Vector3, ground);
    this.falling = falls;
    if (falls) (u.head!.value as Vector3).copy(head);
    u.clock!.value += dt;
    u.power!.value += ((falls ? 1 : 0) - u.power!.value) * (1 - Math.exp(-FILL * dt));
    tail.visible = u.power!.value > 0.03;
    this.age += dt;
    disc.visible = this.age < SECONDS; chips.visible = this.age < CHIP_SECONDS;
    this.discPaint.uniforms.life!.value = this.age / SECONDS;
    if (!chips.visible) return;
    this.bits.forEach((b, i) => { b.v.y -= GRAVITY * dt; b.p.addScaledVector(b.v, dt); this.at.setXYZW(i, b.p.x, b.p.y, b.p.z, b.size * (1 - this.age / CHIP_SECONDS)); });
    this.at.needsUpdate = true;
  }
  reset(): void { this.age = SECONDS; this.falling = false; this.tailPaint.uniforms.power!.value = 0; for (const p of this.parts) p.visible = false; }
  dispose(): void { for (const d of [this.disc, this.discPaint, this.tail, this.tailPaint, this.chips, this.chipPaint]) d.dispose(); }

  private strike(at: Vector3, ground: Ground): void {
    const pos = this.disc.attributes.position as BufferAttribute, polar = this.disc.attributes.polar as BufferAttribute, floor = ground(at.x, at.z);
    this.age = 0;
    for (let r = 0; r <= RINGS; r++) for (let a = 0; a <= TURNS; a++) {
      const n = r * (TURNS + 1) + a, far = (r / RINGS) * RADIUS, turn = (a / TURNS) * Math.PI * 2, x = at.x + Math.cos(turn) * far, z = at.z + Math.sin(turn) * far;
      pos.setXYZ(n, x, ground(x, z) + ABOVE, z); polar.setXY(n, r / RINGS, turn);
    }
    pos.needsUpdate = polar.needsUpdate = true;
    for (const b of this.bits) {
      const turn = this.rng.next() * Math.PI * 2, out = this.rng.range(2, 7.5);
      b.p.set(at.x + Math.cos(turn) * 0.4, floor + 0.15, at.z + Math.sin(turn) * 0.4);
      b.v.set(Math.cos(turn) * out, this.rng.range(3.5, 9), Math.sin(turn) * out);
    }
  }
}

const DISC_VERTEX = /* glsl */ `
attribute vec2 polar; varying vec2 vPolar;
void main() { vPolar = polar; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
/** Üç halka art arda açılır; en dıştaki en kuru fırçadır, aralarından ışınlar geçer. */
const DISC_FRAGMENT = /* glsl */ `
varying vec2 vPolar; uniform float life;
${BRISTLE}
void main() {
  float r = vPolar.x, turn = vPolar.y, open = 1.0 - pow(1.0 - min(1.0, life * 2.6), 3.0), a = 0.0, hot = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i), at = open * (0.34 + 0.28 * k) + 0.012 * sin(turn * (3.0 + k) + k * 2.0), wide = (0.052 - 0.011 * k) * (0.65 + 0.35 * sin(turn * 2.0 + k * 1.9));
    float off = (r - at) / wide, ring = smoothstep(1.0, 0.55, abs(off)) * bristle(turn * 5.0 + k * 11.0, off * 0.8 + 3.0, 0.22 + 0.12 * k + life * 0.5);
    a = max(a, ring); hot = max(hot, ring * smoothstep(0.9, 0.0, abs(off - 0.2)));
  }
  float ray = smoothstep(0.62, 0.86, noise(vec2(turn * 5.1, 3.0))) * smoothstep(open, open * 0.35, r) * smoothstep(0.05, 0.2, r) * bristle(r * 9.0, turn * 3.0, 0.4);
  float glow = exp(-r * 5.0) * 0.5 * (1.0 - life);
  a = max(max(a, ray * 0.7), glow) * (1.0 - life * life);
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.86, 0.34, 0.07), vec3(1.0, 0.92, 0.66), clamp(hot + glow, 0.0, 1.0)) * 1.25, a);
  ${FINISH}
}`;
/** Düşenin üstünde yukarı akan alev dilleri; her dil kameraya döner. */
const TAIL_VERTEX = /* glsl */ `
attribute vec4 seat; uniform vec3 head; uniform float clock, power; varying vec3 vRun; varying float vSeed;
void main() {
  float run = fract(clock * (1.6 + seat.y) + seat.z), tall = ${TALL.toFixed(1)} * (0.45 + 0.75 * seat.w), up = run * 1.8 + (position.y * 0.5 + 0.5) * tall * power;
  float reach = (0.16 + 0.5 * seat.y) * (1.0 + up * 0.13), turn = seat.x + up * 0.32;
  vec3 at = head + vec3(cos(turn) * reach, up - 0.5, sin(turn) * reach);
  vec4 mv = viewMatrix * vec4(at, 1.0);
  vec3 climb = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec2 side = normalize(vec2(-climb.y, climb.x) + 1e-4);
  mv.xy += side * position.x * (0.1 + 0.2 * seat.w);
  vRun = vec3(position.xy, sin(run * 3.1416) * power); vSeed = seat.w * 17.0;
  gl_Position = projectionMatrix * mv;
}`;
const TAIL_FRAGMENT = /* glsl */ `
varying vec3 vRun; varying float vSeed;
${BRISTLE}
void main() {
  float along = vRun.y * 0.5 + 0.5, thick = smoothstep(0.0, 0.25, along) * pow(1.0 - along, 0.6), across = abs(vRun.x) / max(0.04, thick);
  if (across > 1.0) discard;
  float a = bristle(along * 6.0 + vSeed, vRun.x * 0.8 + vSeed, mix(0.12, 0.66, along)) * smoothstep(1.0, 0.6, across) * vRun.z;
  if (a < 0.01) discard;
  vec3 c = mix(vec3(1.0, 0.95, 0.72), vec3(1.0, 0.60, 0.16), smoothstep(0.0, 0.45, along + across * 0.2));
  gl_FragColor = vec4(mix(c, vec3(0.66, 0.16, 0.10), smoothstep(0.45, 1.0, along + across * 0.25)) * 1.2, a);
  ${FINISH}
}`;
const CHIP_VERTEX = /* glsl */ `
attribute vec4 at; attribute vec3 look; varying vec2 vP; varying float vStone;
void main() {
  float turn = look.x + look.y * at.w * 9.0, c = cos(turn), s = sin(turn); vP = position.xy; vStone = look.z;
  vec4 mv = viewMatrix * vec4(at.xyz, 1.0); mv.xy += mat2(c, s, -s, c) * (position.xy * vec2(1.0, mix(0.35, 0.8, look.z))) * at.w;
  gl_Position = projectionMatrix * mv;
}`;
const CHIP_FRAGMENT = /* glsl */ `
varying vec2 vP; varying float vStone;
void main() {
  // Taş köşeli bir fırça vuruşu, kıvılcım ince bir dil.
  float shape = mix(abs(vP.x) * 0.6 + abs(vP.y), max(abs(vP.x) + 0.3 * abs(vP.y), abs(vP.y) + 0.35 * vP.x), vStone);
  if (shape > 0.95) discard;
  vec3 stone = mix(vec3(0.24, 0.17, 0.20), vec3(0.78, 0.55, 0.36), smoothstep(-0.4, 0.6, vP.y + vP.x * 0.5));
  gl_FragColor = vec4(mix(vec3(1.0, 0.74, 0.30) * 1.4, stone, vStone), smoothstep(0.95, 0.75, shape));
  ${FINISH}
}`;
