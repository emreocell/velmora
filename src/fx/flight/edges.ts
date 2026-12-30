/** Hızın fırçası: ekranın kenarında, uçuş yönünden dışa akan boya darbeleri. Her darbenin aydınlık içi ve gölgeli sırtı vardır; gökte de tarlada da okunur. */
import { BufferAttribute, InstancedBufferGeometry, ShaderMaterial, Vector2, Vector3, type Mesh, type PerspectiveCamera } from 'three';
import type { Rng } from '../../contracts';
import { airy, BRISTLE, CORNERS, FINISH, QUAD, seats } from './brush';

const COUNT = 54;
/** Uçuş noktası kadrajdan en çok bu kadar kayar. */
const VANISH = 0.45;
/** Darbelerin akış hızı: gezinti ve tam hız, 1/sn. */
const SLOW = 0.7, FAST = 2.4;

const point = new Vector3(), look = new Vector3();

export class Edges {
  readonly mesh: Mesh;
  private readonly shape = new InstancedBufferGeometry();
  private readonly paint = new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: false,
    uniforms: { vanish: { value: new Vector2() }, clock: { value: 0 }, power: { value: 0 }, gold: { value: 0 }, aspect: { value: 1.78 } },
  });
  private power = 0;

  constructor(rng: Rng) {
    this.shape.setAttribute('position', new BufferAttribute(CORNERS, 3));
    this.shape.setIndex(QUAD);
    const seat = seats(COUNT, 4);
    for (let i = 0; i < COUNT; i++) seat.setXYZW(i, ((i + rng.next() * 0.8) / COUNT) * Math.PI * 2, rng.next(), rng.next(), rng.next());
    this.shape.setAttribute('seat', seat);
    this.shape.instanceCount = COUNT;
    this.mesh = airy(this.shape, this.paint, 60);
  }

  /** `rush` 0..1 hız, `burst` 0..1 patlama. */
  update(dt: number, flow: Vector3, rush: number, burst: number, gold: number, camera: PerspectiveCamera | null): void {
    const u = this.paint.uniforms, want = Math.max(rush, burst * 0.9);
    this.power += (want - this.power) * (1 - Math.exp(-(want > this.power ? 9 : 3.5) * dt));
    this.mesh.visible = this.power > 0.02;
    u.power!.value = this.power; u.gold!.value = gold;
    u.clock!.value += dt * (SLOW + (FAST - SLOW) * this.power + burst);
    if (!camera || !this.mesh.visible) return;
    u.aspect!.value = camera.aspect;
    camera.getWorldDirection(look);
    if (flow.lengthSq() < 1 || look.dot(flow) <= 0) return;
    point.copy(flow).normalize().multiplyScalar(50).add(camera.position).project(camera);
    const k = 1 - Math.exp(-5 * dt), v = u.vanish!.value as Vector2;
    v.x += (Math.max(-VANISH, Math.min(VANISH, point.x)) - v.x) * k;
    v.y += (Math.max(-VANISH, Math.min(VANISH, point.y)) - v.y) * k;
  }
  reset(): void { this.power = 0; this.mesh.visible = false; }
  dispose(): void { this.shape.dispose(); this.paint.dispose(); }
}

const VERTEX = /* glsl */ `
attribute vec4 seat; uniform vec2 vanish; uniform float clock, power, aspect; varying vec4 vRun; varying float vSeed;
void main() {
  float life = fract(clock * (0.55 + 0.6 * seat.y) + seat.z), turn = floor(clock * (0.55 + 0.6 * seat.y) + seat.z);
  float angle = seat.x + (fract(seat.w * 7.3 + turn * 0.618) - 0.5) * 0.5;
  // Kadrajın dikdörtgenine yaslanan başlangıç: ortası hep açık kalır.
  vec2 way = vec2(cos(angle), sin(angle)), box = way / max(abs(way.x) , abs(way.y));
  float from = mix(1.0, 0.7, power) + 0.16 * seat.w, reach = mix(0.14, 0.34, power) * (0.5 + 0.9 * seat.w);
  vec2 root = box * (from + life * 0.32), dir = normalize((root - vanish) * vec2(aspect, 1.0)), across = vec2(-dir.y, dir.x);
  float wide = mix(0.009, 0.036, seat.y * seat.y) * (0.6 + 0.6 * power);
  vec2 at = root * vec2(aspect, 1.0) + dir * position.x * reach + across * (position.y * wide + (1.0 - position.x * position.x) * 0.012 * (seat.z - 0.5));
  vRun = vec4(position.xy, life, smoothstep(0.0, 0.25, power - seat.z * 0.55));
  vSeed = seat.w * 31.0 + turn * 1.7;
  gl_Position = vec4(at / vec2(aspect, 1.0), 0.0, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec4 vRun; varying float vSeed; uniform float gold;
${BRISTLE}
void main() {
  // İçe bakan baş sivri, gövde dolgun, kadraj dışına giden kuyruk kuru.
  float along = 0.5 - vRun.x * 0.5, thick = smoothstep(0.0, 0.55, along) * smoothstep(1.0, 0.72, along), across = abs(vRun.y) / max(0.05, thick);
  if (across > 1.0) discard;
  float hair = bristle(along * 5.0 + vSeed, vRun.y * 0.7 + vSeed, mix(0.66, 0.16, along));
  float light = smoothstep(-0.7, 0.35, vRun.y / max(0.05, thick) + (noise(vec2(along * 6.0 + vSeed, vRun.y)) - 0.5));
  float a = hair * smoothstep(1.0, 0.6, across) * sin(vRun.z * 3.1416) * vRun.w;
  if (a < 0.01) discard;
  vec3 shade = mix(vec3(0.24, 0.32, 0.50), vec3(0.62, 0.30, 0.10), gold), lit = mix(vec3(1.0, 0.98, 0.93), vec3(1.0, 0.82, 0.42), gold);
  gl_FragColor = vec4(mix(shade, lit, light), a * mix(0.34, 0.66, light));
  ${FINISH}
}`;
