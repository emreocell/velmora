/** Gök yolunun boyası: altın fırça halkaları, aralarında akan yıldızlar, içinden geçilince delinen bulut perdeleri. */
import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, ShaderMaterial, type InstancedBufferAttribute, type Mesh } from 'three';
import { SKY, type Skyway } from '../../world/skyway/skyway';
import { airy, BRISTLE, CORNERS, FINISH, QUAD, seats } from './brush';

/** Dörtgenin halkaya, perdeye ve yıldıza göre yarı boyu, m. */
const RING = SKY.radius * 1.42, VEIL = SKY.radius * 2.1, STAR = 1.5;
/** Geçilen halka ve yıldızın sönme süresi, sn. */
const RING_OUT = 0.6, STAR_OUT = 0.5, VEIL_OUT = 2.6;
/** Yolun baştan sona çizilme gecikmesi, `shown` payı. */
const STAGGER = 0.6;

interface Sheet { shape: InstancedBufferGeometry; paint: ShaderMaterial; at: InstancedBufferAttribute; dir: InstancedBufferAttribute; state: InstancedBufferAttribute; mesh: Mesh }

export class SkyRoad {
  readonly object = new Group();
  private readonly clock = { value: 0 };
  private readonly rings = this.sheet(SKY.gates, FACING, RING_FRAGMENT, 6);
  private readonly veils = this.sheet(SKY.gates, FACING, VEIL_FRAGMENT, 5);
  private readonly stars = this.sheet((SKY.gates - 1) * SKY.stars, BILLBOARD, STAR_FRAGMENT, 7);

  update(dt: number, road: Skyway): void {
    this.clock.value += dt;
    this.object.visible = road.shown > 0.01;
    if (!this.object.visible) return;
    const drawn = (i: number, count: number): number => Math.max(0, Math.min(1, (road.shown * (1 + STAGGER) - (i / count) * STAGGER) * 1.25));
    const next = road.gates.findIndex((g) => g.hit < 0 && !g.missed);
    road.gates.forEach((g, i) => {
      const on = drawn(i, SKY.gates), hit = g.hit < 0 ? 0 : g.hit;
      put(this.rings, i, g.p, g.dir, RING * (1 + 0.5 * Math.min(1, hit / RING_OUT)), on * (g.missed ? 0.25 : 1), Math.min(1, hit / RING_OUT), i === next ? 1 : 0);
      put(this.veils, i, g.p, g.dir, g.veil ? VEIL : 0, on, Math.min(1, hit / VEIL_OUT), i * 0.37);
    });
    road.stars.forEach((s, i) => put(this.stars, i, s.p, UP, STAR, drawn(i, road.stars.length), s.hit < 0 ? 0 : Math.min(1, s.hit / STAR_OUT), (i * 0.618) % 1));
    for (const { at, dir, state } of [this.rings, this.veils, this.stars]) at.needsUpdate = dir.needsUpdate = state.needsUpdate = true;
  }
  dispose(): void { for (const { shape, paint } of [this.rings, this.veils, this.stars]) { shape.dispose(); paint.dispose(); } }

  private sheet(count: number, place: string, fragmentShader: string, order: number): Sheet {
    const shape = new InstancedBufferGeometry(), at = seats(count, 4), dir = seats(count, 3), state = seats(count, 3);
    shape.setAttribute('position', new BufferAttribute(CORNERS, 3)); shape.setIndex(QUAD);
    shape.setAttribute('at', at); shape.setAttribute('dir', dir); shape.setAttribute('state', state);
    shape.instanceCount = count;
    const paint = new ShaderMaterial({ vertexShader: vertex(place), fragmentShader, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { clock: this.clock } }), mesh = airy(shape, paint, order);
    this.object.add(mesh);
    return { shape, paint, at, dir, state, mesh };
  }
}
const UP = { x: 0, y: 1, z: 0 };
const put = (s: Sheet, i: number, p: typeof UP, d: typeof UP, size: number, on: number, hit: number, extra: number): void => {
  s.at.setXYZW(i, p.x, p.y, p.z, size); s.dir.setXYZ(i, d.x, d.y, d.z); s.state.setXYZ(i, on, hit, extra);
};

const FACING = 'vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), dir)), v = cross(dir, u); vec4 mv = viewMatrix * vec4(at.xyz + (u * position.x + v * position.y) * at.w, 1.0);';
const BILLBOARD = 'vec4 mv = viewMatrix * vec4(at.xyz + vec3(0.0, 0.25 * sin(clock * 1.7 + state.z * 40.0), 0.0), 1.0); mv.xy += position.xy * at.w * (1.0 + 1.6 * state.y);';
const vertex = (place: string): string => /* glsl */ `
attribute vec4 at; attribute vec3 dir, state; uniform float clock; varying vec2 vP; varying vec3 vState; varying float vNear, vSeed;
void main() {
  vP = position.xy; vState = state; vSeed = fract(at.x * 0.13 + at.z * 0.07) * 20.0;
  ${place}
  vNear = smoothstep(1.5, 7.0, -mv.z) * smoothstep(420.0, 260.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const HEAD = /* glsl */ `
varying vec2 vP; varying vec3 vState; varying float vNear, vSeed; uniform float clock;
${BRISTLE}`;
/** Bir turda dönen üç kıl demeti; sıradaki halkanın çevresinde kıvılcım dolanır. */
const RING_FRAGMENT = /* glsl */ `${HEAD}
void main() {
  float r = length(vP) * 1.42, turn = atan(vP.y, vP.x) / 6.2832 + 0.5, sweep = fract(turn + clock * 0.06 + vSeed);
  // İki turluk fırça: ikinci dolanış birincinin üstüne tam oturmaz.
  float again = fract(sweep + 0.37), drift = 0.035 * sin(turn * 12.566 + vSeed) + 0.02 * sin(turn * 25.13 - vSeed);
  float wide = mix(0.02, 0.12, sin(sweep * 3.1416) * (0.65 + 0.35 * sin(turn * 18.85 + vSeed))) * (1.0 - 0.6 * vState.y), off = (r - 1.0 - drift) / wide;
  float hair = bristle(sweep * 15.0 + vSeed, off * 0.75 + 3.0, mix(0.2, 0.68, smoothstep(0.35, 1.0, sweep)));
  float thin = smoothstep(1.0, 0.4, abs(r - 1.06 + 0.07 * again - drift) / 0.028) * bristle(again * 18.0, r * 9.0, mix(0.25, 0.75, again));
  float body = max(smoothstep(1.0, 0.7, abs(off)) * hair, thin * 0.85), halo = exp(-abs(r - 1.0) * 9.0) * 0.16;
  float spark = vState.z * pow(max(0.0, cos((turn - fract(clock * 0.45)) * 6.2832)), 60.0) * exp(-abs(r - 1.0) * 16.0);
  float a = max(max(body, halo), spark) * step(turn, vState.x * 1.02) * (1.0 - vState.y) * vNear * mix(0.72, 1.0, vState.z);
  if (a < 0.01) discard;
  vec3 gold = mix(vec3(0.70, 0.30, 0.07), vec3(1.0, 0.72, 0.26), smoothstep(-0.8, 0.5, off + (hair - 0.5)));
  gl_FragColor = vec4(mix(gold, vec3(1.0, 0.95, 0.78), clamp(smoothstep(0.55, 0.0, abs(off - 0.25)) * 0.8 + spark + vState.y, 0.0, 1.0)) * (1.0 + 0.5 * vState.z), a);
  ${FINISH}
}`;
/** Dört uzun, dört kısa kollu, elle çizilmiş yıldız. */
const STAR_FRAGMENT = /* glsl */ `${HEAD}
void main() {
  float lean = vState.z * 1.2 + 0.25 * sin(clock * 0.8 + vState.z * 30.0), c = cos(lean), s = sin(lean); vec2 q = mat2(c, s, -s, c) * vP; float r = length(q);
  float cross4 = 0.052 / (abs(q.x * q.y) * 9.0 + 0.045 + r * 0.24) - 0.12, twinkle = 0.75 + 0.25 * sin(clock * 5.0 + vState.z * 50.0);
  float body = smoothstep(0.12, 0.34, cross4 * twinkle * (1.0 - r) + (noise(q * 9.0 + vSeed) - 0.5) * 0.09), glow = exp(-r * 4.2) * 0.42;
  float a = max(body, glow) * smoothstep(1.0, 0.8, r) * vState.x * (1.0 - vState.y) * vNear;
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(vec3(0.98, 0.56, 0.16), vec3(1.0, 0.95, 0.76), smoothstep(0.1, 0.8, body)) * 1.25, a);
  ${FINISH}
}`;
/** Kabarık kenarlı bulut diski; geçilince ortasından açılır, parçaları dışa kaçar. */
const VEIL_FRAGMENT = /* glsl */ `${HEAD}
void main() {
  float r = length(vP), hole = vState.y, turn = atan(vP.y, vP.x);
  vec2 q = vP * (1.0 - 0.35 * hole);
  float n = noise(q * 2.6 + vSeed + clock * 0.05) * 0.55 + noise(q * 6.5 - vSeed) * 0.3 + noise(q * vec2(9.0, 22.0)) * 0.15;
  // Kümelenmiş pamuk: kenarı lop lop biter, altı düzleşir.
  float puffs = r * (1.0 + 0.35 * smoothstep(0.1, -0.6, vP.y)) + (n - 0.5) * 1.15, disc = smoothstep(0.86, 0.6, puffs), open = hole > 0.0 ? smoothstep(-0.06, 0.2, r - sqrt(hole) * 1.15 + (n - 0.5) * 0.35) : 1.0;
  float a = disc * open * vState.x * (1.0 - hole * hole) * vNear * 0.86;
  if (a < 0.01) discard;
  float lit = smoothstep(-0.55, 0.6, vP.y * 0.8 + vP.x * 0.25 + (n - 0.5) * 2.4), rim = hole > 0.0 ? smoothstep(0.3, 0.0, r - sqrt(hole) * 1.15) : 0.0;
  gl_FragColor = vec4(mix(mix(vec3(0.50, 0.54, 0.76), vec3(1.0, 0.93, 0.84), lit), vec3(1.0, 0.84, 0.56), rim * 0.6), a);
  ${FINISH}
}`;
