/** Yedi bölgenin bitki örtüsü ve havası, tek sahte 2,4 km haritada. Arazi yalnız deneme içindir.
 *  Sorgular: region=<id>, cam=yol|genis|uc|ucus, hour=0..24, storm=0..1, bak=x,z,yükseklik,x,z,yükseklik (serbest bakış). */
import { BufferAttribute, BufferGeometry, Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { GameContext, Lab, RegionId, Terrain } from '../contracts';
import { Painter, paintUniforms, REGION_IDS } from '../render';
import { BRUSH, FOG, LIGHT, NOISE, WIND } from '../render/glsl';
import { createTerrainMaterial } from '../world/terrainMaterial';
import { bakeLand, Field, LAND_LAYERS, type LandLayer, type LandMaps, type LandPoint, regionSampler, Scatter, type TreePlace } from '../world/vegetation';

const SIZE = 2400, HALF = SIZE / 2, STEP = 3, N = SIZE / STEP + 1, NEAR = 420, NEAR_STEPS = 280, FAR_STEPS = 300, FLIGHT = 38, CORRIDOR = 30;

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const hash = (x: number, z: number): number => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), s), mix(hash(i, j + 1), hash(i + 1, j + 1), s), t);
};
const fbm = (x: number, z: number, octaves: number): number => {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(x, z); norm += amp; amp *= 0.5; [x, z] = [x * 1.62 - z * 1.18 + 7.7, x * 1.18 + z * 1.62 + 3.1]; }
  return sum / norm;
};
const ridge = (x: number, z: number): number => { const a = 1 - Math.abs(noise(x, z) * 2 - 1), b = 1 - Math.abs(noise(x * 2.1 + 5, z * 2.1) * 2 - 1); return a * a * 0.68 + b * b * 0.32; };

const CENTRE: Record<RegionId, readonly [number, number, number]> = {
  observatory: [0, 0, 230], goldenfield: [0, 560, 330], mirrorcove: [800, 650, 350], windteeth: [-780, 120, 380], rootlibrary: [-480, -620, 330], froststrait: [680, -520, 370], ashcrown: [0, -960, 410],
};
const weights = {} as Record<RegionId, number>;
/** Kıyıdan denize doğru artan uzaklık (m). */
const seaward = (x: number, z: number): number => (x - 850) * 0.8 + (z - 680) * 0.6 + (noise(x / 120, z / 120) - 0.5) * 170 + (noise(x / 38, z / 38) - 0.5) * 30;
function weigh(x: number, z: number): void {
  const wx = x + (noise(x / 110, z / 110) - 0.5) * 90, wz = z + (noise(x / 110 + 9, z / 110) - 0.5) * 90;
  let sum = 0;
  for (const id of REGION_IDS) { const [cx, cz, r] = CENTRE[id]; weights[id] = smooth(1.12, 0.74, Math.hypot(wx - cx, wz - cz) / r); sum += weights[id]; }
  if (sum > 1) for (const id of REGION_IDS) weights[id] /= sum;
}
/** Kayalık dişler: seyrek, dik kenarlı, düz tepeli kuleler. */
function teeth(x: number, z: number): number {
  const cell = 104, i = Math.floor(x / cell), j = Math.floor(z / cell);
  let best = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const u = i + a, v = j + b, tall = hash(u, v * 7 + 1);
    if (tall < 0.4) continue;
    const cx = (u + 0.2 + 0.6 * hash(u, v * 7 + 2)) * cell, cz = (v + 0.2 + 0.6 * hash(u, v * 7 + 3)) * cell, r = 15 + 21 * hash(u, v * 7 + 4), d = Math.hypot(x - cx, (z - cz) * 1.25) + (noise(x / 9, z / 9) - 0.5) * 9;
    best = Math.max(best, smooth(r * 1.45, r * 0.72, d) * (30 + 95 * tall) + (d < r ? (x - cx) * 0.12 : 0));
  }
  return best;
}
function shape(x: number, z: number): number {
  weigh(x, z);
  const w = weights, d = (id: RegionId): number => Math.hypot(x - CENTRE[id][0], z - CENTRE[id][1]);
  let h = 26 + 34 * (fbm(x / 330 + 3, z / 330, 4) - 0.42) + 70 * smooth(300, 30, d('observatory')) + 2.4 * (noise(x / 26, z / 26) - 0.5);
  h += 8 * w.goldenfield * (noise(x / 90, z / 90) - 0.5);
  if (w.windteeth > 0) h += w.windteeth * (105 + 40 * (noise(x / 95, z / 95) - 0.4) + teeth(x, z));
  if (w.rootlibrary > 0) h += w.rootlibrary * (34 + 46 * (ridge(x / 150, z / 150) - 0.5) - 26 * smooth(95, 25, Math.hypot(x + 500, z + 600)));
  if (w.froststrait > 0) h = mix(h, mix(-3, 14 + 100 * ridge(x / 170 + 4, z / 170), smooth(62, 150, Math.abs(z + 520 + 60 * Math.sin(x / 150)) + (noise(x / 40, z / 40) - 0.5) * 34)), w.froststrait);
  const crater = d('ashcrown') + (noise(x / 70, z / 70) - 0.5) * 60;
  if (w.ashcrown > 0) h = mix(h, (crater < 215 ? mix(212, 318, smooth(110, 215, crater)) : mix(318, 90, smooth(215, 460, crater))) + 34 * (ridge(x / 85, z / 85) - 0.5) + 9 * (ridge(x / 26, z / 26) - 0.5), w.ashcrown);
  const s = seaward(x, z);
  if (w.mirrorcove > 0) h = mix(h, s > 0 ? -2 - 13 * smooth(0, 90, s) : 48 * (0.55 + 0.7 * noise(x / 80, z / 80)) * smooth(-16, -170, s) + 2.6 * smooth(0, -14, s) - 1.4, w.mirrorcove);
  // Harita kenarı dağlarla kapanır.
  return h + smooth(1010, 1200, Math.max(Math.abs(x), Math.abs(z))) * (s > 60 && w.mirrorcove > 0.2 ? 0 : 150 * ridge(x / 210, z / 210));
}
/** Merkezden bölgeye kıvrılan yol. */
function roadAt(x: number, z: number): number {
  let best = 1e9;
  for (const id of REGION_IDS) {
    const [cx, cz] = CENTRE[id], len = Math.hypot(cx, cz);
    if (!len) continue;
    const t = (x * cx + z * cz) / len, side = (x * cz - z * cx) / len;
    if (t > 40 && t < len + 40) best = Math.min(best, Math.abs(side + 16 * Math.sin(t / 47) + 7 * Math.sin(t / 19)));
  }
  return best;
}

/** Yükseklik ve bütün katmanlar 3 m'lik ızgarada; oyundaki haritalar gibi okunur. */
class World implements LandMaps {
  readonly heights = new Float32Array(N * N);
  private readonly planes = new Map<LandLayer, Float32Array>([...LAND_LAYERS, ...REGION_IDS].map((k) => [k, new Float32Array(N * N)]));

  constructor() {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.heights[j * N + i] = shape(i * STEP - HALF, j * STEP - HALF);
    const out = {} as LandPoint;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { this.cover(i * STEP - HALF, j * STEP - HALF, i, j, out); for (const [k, plane] of this.planes) plane[j * N + i] = out[k]; }
  }

  private read(plane: Float32Array, x: number, z: number): number {
    const u = Math.min(N - 1.001, Math.max(0, (x + HALF) / STEP)), v = Math.min(N - 1.001, Math.max(0, (z + HALF) / STEP)), i = u | 0, j = v | 0, k = j * N + i, f = u - i, g = v - j;
    return (plane[k]! * (1 - f) + plane[k + 1]! * f) * (1 - g) + (plane[k + N]! * (1 - f) + plane[k + N + 1]! * f) * g;
  }
  sample(layer: LandLayer, x: number, z: number): number { return this.read(this.planes.get(layer)!, x, z); }
  heightAt = (x: number, z: number): number => this.read(this.heights, x, z);

  private cover(x: number, z: number, i: number, j: number, o: LandPoint): void {
    const at = (a: number, b: number): number => this.heights[Math.min(N - 1, Math.max(0, j + b)) * N + Math.min(N - 1, Math.max(0, i + a))]!, h = at(0, 0), slope = Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1)) / (2 * STEP);
    weigh(x, z); Object.assign(o, weights);
    const w = weights, a = noise(x / 13, z / 13), b = fbm(x / 60 + 20, z / 60, 3), s = seaward(x, z);
    let rest = 1;
    const take = (layer: LandLayer, amount: number): void => { o[layer] = rest * Math.min(1, Math.max(0, amount)); rest -= o[layer]; };
    take('road', smooth(2.6, 1.1, roadAt(x, z) + (a - 0.5) * 1.5) * smooth(0.9, 0.4, slope) * (1 - w.froststrait));
    take('rock', smooth(0.62, 1.05, slope + (a - 0.5) * 0.35) * (1 - 0.35 * w.rootlibrary));
    take('sand', w.mirrorcove * smooth(-34, -8, s + (a - 0.5) * 16));
    take('snow', w.froststrait * smooth(0.18, 0.4, a * 0.4 + b + 0.12));
    take('ash', w.ashcrown * smooth(0.2, 0.62, b + (a - 0.5) * 0.3));
    take('moss', w.rootlibrary * smooth(0.22, 0.6, b + (a - 0.5) * 0.4) + w.windteeth * smooth(0.55, 0.75, b));
    take('soil', w.ashcrown * 0.75 + (w.rootlibrary * 0.6 + w.mirrorcove * 0.35) * smooth(0.58, 0.72, a * 0.5 + b * 0.5));
    take('wheat', w.goldenfield * smooth(0.6, 0.5, b));
    o.meadow = rest; o.wet = 0; o.ao = 1; o.shore = smooth(0, 6, Math.abs(h)); o.depth = Math.min(1, Math.max(0, -h / 15));
    const grove = smooth(0.4, 0.62, fbm(x / 80 + 40, z / 80, 3)), dense = 0.35 + 0.05 * w.goldenfield - 0.1 * w.observatory + 0.25 * w.mirrorcove + 0.1 * w.windteeth + 0.65 * w.rootlibrary + 0.5 * w.froststrait + 0.2 * w.ashcrown;
    o.tree = Math.min(1, dense * (0.12 + 0.88 * grove)); o.rocks = Math.min(1, smooth(0.5, 0.72, fbm(x / 45 + 70, z / 45, 2)) + smooth(0.35, 0.8, slope) * 0.7 + 0.12); o.flower = smooth(0.3, 0.6, a);
  }
}

function sheet(world: World, cx: number, cz: number, size: number, steps: number, hole?: { x: number; z: number; half: number }): BufferGeometry {
  const g = new PlaneGeometry(size, size, steps, steps).rotateX(-Math.PI / 2).translate(cx, 0, cz), p = g.getAttribute('position'), n = new Float32Array(p.count * 3), v = new Vector3(), H = world.heightAt, e = STEP;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), under = hole && Math.max(Math.abs(x - hole.x), Math.abs(z - hole.z)) < hole.half ? 14 : 0;
    p.setY(i, H(x, z) - under); v.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize().toArray(n, i * 3);
  }
  g.setAttribute('normal', new BufferAttribute(n, 3));
  return g;
}

/** Yalnız bu lab için: göğü yansıtan düz su ve buz. */
const waterMaterial = (shallow: string, deep: string, ice: number, land: ReturnType<typeof bakeLand>): ShaderMaterial => new ShaderMaterial({
  uniforms: { ...paintUniforms, uShallow: { value: new Color(shallow) }, uDeep: { value: new Color(deep) }, uIce: { value: ice }, uLand: { value: land.land }, uLandAt: { value: new Vector3(land.x, land.z, 1 / land.size) } },
  vertexShader: 'varying vec3 vWorld; void main(){ vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }',
  fragmentShader: `varying vec3 vWorld; uniform vec3 uShallow, uDeep, uLandAt; uniform float uIce; uniform sampler2D uLand;
${NOISE}${WIND}${BRUSH}${LIGHT}${FOG}
void main(){
  float dist = length(cameraPosition - vWorld), depth = texture2D(uLand, (vWorld.xz - uLandAt.xy) * uLandAt.z).a; vec3 v = normalize(cameraPosition - vWorld), s = brushAt(vWorld, vec3(0, 1, 0), dist, .7);
  vec2 q = vWorld.xz * .35 + uTime * .12 * (1. - uIce); vec3 n = normalize(vec3((vnoise(q) - .5) * .22 + s.x * .1, 1., (vnoise(q.yx + 7.) - .5) * .22 + s.y * .1));
  vec3 c = mix(uShallow, uDeep, smoothstep(.02, .55, depth)) * (1. + s.y * .5) * (uAmbientSky + uSunColor * .32 * max(0., uSunDir.y));
  float crack = uIce * smoothstep(.02, .0, abs(vnoise(vWorld.xz * .05 + vnoise(vWorld.xz * .3) * .5) - .5)) * .3; c *= 1. - crack;
  c = mix(c, uFogColor * 1.1, (.08 + .7 * pow(1. - max(0., dot(v, n)), 4.)) * (1. - uIce * .4));
  c += uSunColor * smoothstep(.985, .999, dot(reflect(-v, n), uSunDir)) * .6;
  c = mix(c, vec3(.9) * (uAmbientSky + uSunColor * .3), smoothstep(.035, .012, depth + s.x * .012) * (1. - uIce) * .7);
  gl_FragColor = vec4(paintFog(c, vWorld), 1.);
}`,
});

/** Gözlemevinin tek büyük ağacı ve kütüphaneyi saran dev. */
const LANDMARKS: readonly TreePlace[] = [{ kind: 'elder', x: 12, z: 18, scale: 1.3, turn: 0.6 }, { kind: 'giant', x: -505, z: -645, scale: 1.15, turn: 1 }];
/** [x, z, yerden yükseklik] ve bakılan nokta; hour yön resminin saati. */
type Spot = readonly [number, number, number];
const VIEWS: Record<RegionId, { hour: number; wind: number; yol: readonly [Spot, Spot]; genis: readonly [Spot, Spot]; uc: readonly [Spot, Spot] }> = {
  observatory: { hour: 10, wind: 0.6, yol: [[40, 58, 1.8], [8, 14, 6]], genis: [[62, 96, 11], [4, 10, 6]], uc: [[210, 290, 55], [0, 0, 0]] },
  goldenfield: { hour: 17.5, wind: 0.7, yol: [[16, 640, 1.8], [0, 560, 2]], genis: [[60, 700, 12], [0, 540, 0]], uc: [[160, 800, 60], [0, 520, 0]] },
  mirrorcove: { hour: 16.8, wind: 0.6, yol: [[700, 640, 1.8], [850, 700, 0]], genis: [[690, 560, 14], [850, 730, 0]], uc: [[590, 480, 60], [860, 740, 0]] },
  windteeth: { hour: 17, wind: 1.4, yol: [[-700, 150, 1.8], [-780, 90, 8]], genis: [[-690, 176, 15], [-800, 70, 22]], uc: [[-480, 270, 110], [-800, 110, 20]] },
  rootlibrary: { hour: 16.2, wind: 0.3, yol: [[-452, -590, 1.8], [-500, -640, 7]], genis: [[-400, -545, 12], [-505, -650, 10]], uc: [[-260, -420, 70], [-520, -660, 0]] },
  froststrait: { hour: 19.7, wind: 1.1, yol: [[640, -390, 1.8], [690, -520, 3]], genis: [[600, -350, 16], [720, -560, 0]], uc: [[480, -240, 90], [740, -580, 0]] },
  ashcrown: { hour: 18.3, wind: 0.8, yol: [[70, -850, 1.8], [0, -960, 6]], genis: [[120, -760, 10], [-10, -980, 0]], uc: [[190, -770, 34], [-30, -990, 0]] },
};

const lab: Lab = {
  duration: 60,
  async start({ ctx: host, setView, query }) {
    const world = new World(), H = world.heightAt, region = (REGION_IDS as readonly string[]).includes(query.get('region') ?? '') ? (query.get('region') as RegionId) : 'mirrorcove', view = VIEWS[region];
    const terrain: Terrain = {
      heightAt: H, waterAt: (x, z) => (H(x, z) < 0 ? 0 : -Infinity), regionAt: (x, z) => REGION_IDS.find((id) => world.sample(id, x, z) > 0.5) ?? null,
      normalAt: (x, z, o) => o.set(H(x - 1, z) - H(x + 1, z), 2, H(x, z - 1) - H(x, z + 1)).normalize(),
      raycast: (o, d, max, out) => { for (let t = 0; t < max; t += 0.5) { out.copy(d).multiplyScalar(t).add(o); if (out.y <= H(out.x, out.z)) return out; } return null; },
    };
    const ctx: GameContext = { ...host, terrain }, air = ctx.atmosphere, storm = Number(query.get('storm') ?? 0), [cx, cz] = CENTRE[region], cam = query.get('cam') ?? 'yol';
    air.hour = Number(query.get('hour') ?? view.hour); air.darken = 0.88 * storm; air.tint.setRGB(1 - 0.28 * storm, 1 - 0.4 * storm, 1 - 0.08 * storm);
    air.gather.x = cx; air.gather.z = cz - 300; air.gather.amount = storm; air.rain = Math.max(0, storm - 0.55) * 1.6;
    air.wind.x = 0.9; air.wind.z = -0.42; air.wind.strength = view.wind + 1.2 * storm;

    const look = (a: Spot, b: Spot, fov: number): void => setView([a[0], H(a[0], a[1]) + a[2], a[1]], [b[0], Math.max(0, H(b[0], b[1])) + b[2], b[1]], fov);
    const free = query.get('bak')?.split(',').map(Number), [from, to] = free ? [free.slice(0, 3) as unknown as Spot, free.slice(3) as unknown as Spot] : view[cam === 'genis' || cam === 'uc' ? cam : 'yol'];
    look(from, to, 54);
    /** Kamera önündeki koridora ağaç ve kaya konmaz. */
    const aim = Math.hypot(to[0] - from[0], to[1] - from[1]), keep = (x: number, z: number): number => { const t = Math.min(CORRIDOR, Math.max(0, ((x - from[0]) * (to[0] - from[0]) + (z - from[1]) * (to[1] - from[1])) / aim)), dx = x - from[0] - ((to[0] - from[0]) / aim) * t, dz = z - from[1] - ((to[1] - from[1]) / aim) * t; return smooth(5, 9, Math.hypot(dx, dz) - t * 0.12); };
    const painter = new Painter(ctx), scatter = new Scatter(ctx, { maps: world, area: { x: -HALF, z: -HALF, size: SIZE }, landmarks: LANDMARKS, keep }), began = performance.now();
    painter.mood.source = regionSampler(world);
    await Promise.all([painter.init(), scatter.init()]);
    const ready = performance.now() - began, plantRange = Field.range(ctx.quality), near = { x: from[0], z: from[1], half: NEAR / 2 - 9 };
    const whole = bakeLand(world, -HALF, -HALF, SIZE, 1024), close = bakeLand(world, near.x - NEAR / 2, near.z - NEAR / 2, NEAR, 512), snowLine = 900;
    const meshes = [
      new Mesh(sheet(world, near.x, near.z, NEAR, NEAR_STEPS), createTerrainMaterial({ land: close, plantRange, snowLine })), new Mesh(sheet(world, 0, 0, SIZE, FAR_STEPS, near), createTerrainMaterial({ land: whole, plantRange, snowLine })),
      new Mesh(new PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2).translate(1300, 0, 1000), waterMaterial('#4fd0c0', '#167a9a', 0, whole)), new Mesh(new PlaneGeometry(900, 700).rotateX(-Math.PI / 2).translate(760, 0, -520), waterMaterial('#d6e2f4', '#9dbbe2', 1, whole)),
    ];
    for (const m of meshes) m.receiveShadow = true;
    ctx.scene.add(...meshes);

    const flight = (t: number): void => { const a = 0.7 + (t * FLIGHT) / 230, x = cx + Math.cos(a) * 230, z = cz + Math.sin(a) * 230, y = Math.max(0, H(x, z)) + 24, bx = cx + Math.cos(a + 0.35) * 200, bz = cz + Math.sin(a + 0.35) * 200; setView([x, y, z], [bx, Math.max(0, H(bx, bz)) + 10, bz], 60); };
    const cost: number[] = [];
    return {
      update(dt, time) {
        if (cam === 'ucus') flight(time);
        air.flash = storm > 0.85 ? Math.max(0, 1 - ((time + 1.4) % 3.4) * 5) : 0;
        painter.update(dt, time);
        const t = performance.now(); scatter.update(); const spent = performance.now() - t;
        // İlk karede bütün halkalar birden kurulur; ölçüye girmez.
        if (time > 0.1) cost.push(spent);
        Object.assign(window, { __olcum: { toJSON: () => { const s = [...cost].sort((a, b) => a - b), at = (k: number): string => (s[Math.floor((s.length - 1) * k)] ?? 0).toFixed(2); return { serpme: `orta ${at(0.5)} yüzde99 ${at(0.99)} en çok ${at(1)} ms`, acilis: `${ready.toFixed(0)} ms` }; } } });
      },
      reset: () => painter.reset(),
      render: () => painter.render(), parts: [painter, scatter],
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
