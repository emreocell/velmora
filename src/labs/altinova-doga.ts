/** Kır parçası: buğday denizi, kıvrılan yol, çiçekler, ağaçlar, uzak dağlar, yarım mühür.
 *  Sorgular: cam=genis|yol|yakin|uc|iz|ucus|kosu, hour=0..24, storm=0..1, iz=1 (yürüyen, itme ve izler). */
import { BufferAttribute, BufferGeometry, Mesh, PlaneGeometry, Vector3 } from 'three';
import type { Combatant, GameContext, Lab, Terrain } from '../contracts';
import { Painter } from '../render';
import { createTerrainMaterial } from '../world/terrainMaterial';
import { bakeLand, Field, type LandPoint, pointMaps, type RockPlace, Rocks, type TreePlace, Trees } from '../world/vegetation';

const NEAR_SIZE = 480, NEAR_STEPS = 240, FAR_SIZE = 6400, FAR_INNER = 215, FAR_OUTER = 3500, RINGS = 110, SPOKES = 288;
const CAMERA_Z = 66;
/** Uçuş ve koşu kamerasının hızı (m/sn). */
const FLIGHT = 38, RUN = 7.5;

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, z: number): number => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const noise = (x: number, z: number): number => {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t;
};
const fbm = (x: number, z: number, octaves: number): number => {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(x, z); norm += amp; amp *= 0.5; [x, z] = [x * 1.62 - z * 1.18 + 7.7, x * 1.18 + z * 1.62 + 3.1]; }
  return sum / norm;
};
const ridge = (x: number, z: number, octaves: number): number => {
  let sum = 0, amp = 0.5, norm = 0, keep = 1;
  for (let i = 0; i < octaves; i++) { const r = (1 - Math.abs(noise(x, z) * 2 - 1)) ** 2; sum += amp * r * keep; keep = r; norm += amp; amp *= 0.5; [x, z] = [x * 1.62 - z * 1.18 + 5.3, x * 1.18 + z * 1.62 + 9.1]; }
  return sum / norm;
};

const pathX = (z: number): number => 7.5 * Math.sin(z * 0.036 + 0.35) + 3 * Math.sin(z * 0.081 + 1.1) + 1.5;
const pathGap = (x: number, z: number): number => { const slope = (pathX(z + 0.5) - pathX(z - 0.5)); return Math.abs(x - pathX(z)) / Math.sqrt(1 + slope * slope); };

function heightAt(x: number, z: number): number {
  const r = Math.hypot(x, z), out = smooth(70, 420, r);
  let h = 2.6 * Math.sin(x * 0.024 + 0.9) * Math.cos(z * 0.022 - 0.5) + 1.1 * Math.sin(x * 0.052 + z * 0.041) + 6 * smooth(-70, 85, z) + 3.4 * smooth(12, 60, Math.abs(x - 4));
  h += out * (fbm(x / 260 + 4, z / 260, 4) * 62 - 26);
  h += 74 * Math.exp(-(((x - 60) / 190) ** 2 + ((z + 640) / 150) ** 2));
  const m = smooth(850, 2300, r);
  if (m > 0) h += m * (ridge(x / 1050 + 2.2, z / 1050 + 0.4, 6) * 760 * (0.62 + 0.5 * noise(x / 1500 + 9, z / 1500)) - 60);
  return h - 0.14 * smooth(1.7, 0.7, pathGap(x, z)) * smooth(260, 200, r);
}
const terrain: Terrain = {
  heightAt, waterAt: () => -Infinity, regionAt: () => 'goldenfield',
  normalAt: (x, z, o) => o.set(heightAt(x - 0.6, z) - heightAt(x + 0.6, z), 1.2, heightAt(x, z - 0.6) - heightAt(x, z + 0.6)).normalize(),
  raycast: (o, d, max, out) => { for (let t = 0; t < max; t += 0.25) { out.copy(d).multiplyScalar(t).add(o); if (out.y <= heightAt(out.x, out.z)) return out; } return null; },
};

/** Tarla parselleri: 0..1 rastgele tür ve parsel kenarına uzaklık (m). */
const plot = { kind: 0, edge: 0 };
function plotAt(x: number, z: number): typeof plot {
  const u = x * 0.93 + z * 0.37 + noise(x / 90, z / 90) * 50, v = z * 0.93 - x * 0.37 + noise(x / 90 + 5, z / 90) * 50, w = 104, d = 78;
  const i = Math.floor(u / w), j = Math.floor(v / d), a = u - i * w, b = v - j * d;
  plot.kind = hash(i, j * 3 + 1); plot.edge = Math.min(a, w - a, b, d - b);
  return plot;
}
function sampleGround(x: number, z: number, g: LandPoint): void {
  const r = Math.hypot(x, z), gap = pathGap(x, z) + (noise(x * 0.9, z * 0.9) - 0.5) * 0.7, inside = smooth(125, 95, r);
  const road = smooth(1.75, 1.05, gap) * smooth(330, 240, r), verge = smooth(3.4, 2, gap) * smooth(330, 240, r), wall = smooth(1.7, 0.9, Math.abs((x - pathX(CAMERA_Z - 8) - 2.35) * 0.6 + (z - CAMERA_Z + 6) * 0.8)) * smooth(0, 3, x - pathX(z)) * smooth(22, 18, x);
  const orchard = smooth(20, 24, x) * smooth(62, 58, x) * smooth(-22, -17, z) * smooth(34, 28, z);
  const p = plotAt(x, z), hedge = smooth(4.5, 2.2, p.edge) * (1 - inside);
  const wild = Math.max(smooth(0.66, 0.74, fbm(x / 34 + 8, z / 34, 2)) * inside, (1 - inside) * (p.kind > 0.6 ? 1 : 0), hedge, orchard, verge, wall, smooth(520, 900, r));
  const fallow = (1 - inside) * (p.kind > 0.9 ? 0.8 : 0) * (1 - hedge) * smooth(900, 600, r);
  g.goldenfield = g.ao = g.flower = 1; g.rock = smooth(130, 240, heightAt(x, z)) * 0.7;
  const open = 1 - g.rock;
  g.road = Math.max(road, fallow) * open; g.meadow = wild * (open - g.road); g.wheat = (1 - wild) * (open - g.road);
}
const maps = pointMaps(sampleGround);

function plantTrees(ctx: GameContext): TreePlace[] {
  const rng = ctx.rng.fork('yerlesim'), out: TreePlace[] = [];
  const add = (kind: TreePlace['kind'], x: number, z: number, scale: number): void => { out.push({ kind, x, z, scale: scale * rng.range(0.86, 1.16), turn: rng.range(0, 6.28) }); };
  // Yol kamerasını çerçeveleyen meşe.
  out.push({ kind: 'oak', x: pathX(CAMERA_Z) - 5.6, z: CAMERA_Z - 7.4, scale: 1.02, turn: 2.1 });
  for (const [x, z, s] of [[-25, 6, 1], [-28.5, 2, 0.84], [-22.5, 0.5, 0.72], [16, -38, 1.06], [19.5, -41, 0.9], [22, -36, 0.75], [-9, -62, 0.95], [-12.5, -65, 0.8], [46, -58, 1], [50, -61, 0.86], [-52, -40, 1.05], [-55, -36, 0.85]] as const) add(rng.next() < 0.5 ? 'cypress' : 'cypressSlim', x, z, s * 1.35);
  for (const [x, z, s] of [[-40, 26, 1.05], [-47, -14, 0.95], [36, -44, 1], [66, 12, 1.1], [-18, -78, 0.9], [8, -96, 1], [70, -30, 0.9]] as const) add(rng.next() < 0.55 ? 'oak' : 'oakTall', x, z, s);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) add('fruit', 26 + i * 6.4 + rng.range(-0.8, 0.8), -15 + j * 7 + rng.range(-0.8, 0.8), 1);
  for (let z = 58; z > -90; z -= rng.range(7, 15)) { const side = rng.next() < 0.5 ? -1 : 1; add('bush', pathX(z) + side * rng.range(3.4, 5), z, rng.range(0.7, 1.15)); }
  for (let i = 0; i < 26000 && out.length < 4200; i++) {
    const a = rng.range(0, 6.283), r = 105 + 1150 * Math.pow(rng.next(), 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r, p = plotAt(x, z);
    const grove = smooth(0.52, 0.6, fbm(x / 150 + 30, z / 150, 3)), hedge = p.edge < 3.5 ? 1 : 0;
    if (rng.next() > Math.max(hedge, grove * smooth(180, 380, r), 0.004)) continue;
    const k = rng.next();
    add(k < 0.16 ? 'cypress' : k < 0.25 ? 'cypressSlim' : k < 0.44 ? 'oak' : k < 0.6 ? 'oakTall' : k < 0.76 ? 'oakLean' : k < 0.9 ? 'poplar' : 'fruit', x, z, rng.range(0.75, 1.35));
  }
  return out;
}

function layRocks(ctx: GameContext): RockPlace[] {
  const rng = ctx.rng.fork('duvar'), out: RockPlace[] = [];
  // Sağdaki kuru taş duvar: üç sıra, üst sıra seyrek.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 26; i++) {
    const s = (i + (row % 2) * 0.5) * 0.74, x = pathX(CAMERA_Z - 8) + 2.35 + s * 0.8, z = CAMERA_Z - 6 - s * 0.6 + rng.range(-0.06, 0.06);
    if (row === 2 && rng.next() < 0.22) continue;
    const h = [0.29, 0.25, 0.2][row]!;
    out.push({ x, z, y: heightAt(x, z) + [0.16, 0.58, 0.93][row]! + rng.range(-0.03, 0.03), size: [rng.range(0.42, 0.54), h * rng.range(0.95, 1.2), rng.range(0.32, 0.42)], turn: 0.53 + rng.range(-0.2, 0.2), tilt: rng.range(-0.09, 0.09) });
  }
  for (let i = 0; i < 110; i++) {
    const z = rng.range(-95, 72), side = rng.next() < 0.5 ? -1 : 1, s = 0.07 + 0.42 * rng.next() ** 4;
    out.push({ x: pathX(z) + side * rng.range(1.25, 2.3 + s * 2), z, size: [s * rng.range(1, 1.5), s * rng.range(0.6, 0.9), s], turn: rng.range(0, 6.28), tilt: rng.range(-0.2, 0.2), sink: 0.34 });
  }
  return out;
}

function nearGeometry(): BufferGeometry {
  const g = new PlaneGeometry(NEAR_SIZE, NEAR_SIZE, NEAR_STEPS, NEAR_STEPS).rotateX(-Math.PI / 2), p = g.getAttribute('position'), n = g.getAttribute('normal'), v = new Vector3();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, heightAt(x, z)); terrain.normalAt(x, z, v); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/** Halka halka genişleyen uzak arazi; içi yakın parçanın altına gömülür. */
function farGeometry(): BufferGeometry {
  const pos = new Float32Array((RINGS + 1) * (SPOKES + 1) * 3), index: number[] = [];
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SPOKES; i++) {
    const r = FAR_INNER * (FAR_OUTER / FAR_INNER) ** (j / RINGS), a = (i / SPOKES) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, k = j * (SPOKES + 1) + i;
    pos.set([x, heightAt(x, z) - (Math.max(Math.abs(x), Math.abs(z)) < NEAR_SIZE / 2 - 8 ? 5 : 0), z], k * 3);
    if (j < RINGS && i < SPOKES) index.push(k, k + 1, k + SPOKES + 1, k + 1, k + SPOKES + 2, k + SPOKES + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** İzleri ve aralanmayı göstermek için görünmez yürüyen. */
const walker = (): Combatant => ({ id: 'yuruyen', team: 'neutral', position: new Vector3(), radius: 0.45, height: 1.7, hp: 1, maxHp: 1, alive: true, hit: () => {} });

const lab: Lab = {
  duration: 60,
  async start({ ctx: host, setView, query }) {
    const ctx: GameContext = { ...host, terrain }, air = ctx.atmosphere, storm = Number(query.get('storm') ?? 0), marks = query.get('iz') === '1';
    air.hour = Number(query.get('hour') ?? 17.5);
    air.darken = 0.88 * storm; air.tint.setRGB(1 - 0.28 * storm, 1 - 0.4 * storm, 1 - 0.08 * storm);
    air.gather.x = 150; air.gather.z = -900; air.gather.amount = storm; air.rain = Math.max(0, storm - 0.55) * 1.6;
    air.wind.x = 0.9; air.wind.z = -0.42; air.wind.strength = 0.7 + 1.5 * storm;

    const painter = new Painter(ctx), field = new Field(ctx, maps), trees = new Trees(ctx, plantTrees(ctx)), rocks = new Rocks(ctx, layRocks(ctx));
    rocks.init();
    await Promise.all([painter.init(), field.init(), trees.init()]);
    const range = Field.range(ctx.quality), snowLine = 330;
    const near = new Mesh(nearGeometry(), createTerrainMaterial({ land: bakeLand(maps, -NEAR_SIZE / 2, -NEAR_SIZE / 2, NEAR_SIZE, 1024), plantRange: range, snowLine }));
    const far = new Mesh(farGeometry(), createTerrainMaterial({ land: bakeLand(maps, -FAR_SIZE / 2, -FAR_SIZE / 2, FAR_SIZE, 1024), plantRange: range, snowLine }));
    near.receiveShadow = far.receiveShadow = true;
    ctx.scene.add(near, far);

    const x0 = pathX(CAMERA_Z), y = (x: number, z: number, up: number): number => heightAt(x, z) + up;
    const views: Record<string, () => void> = {
      genis: () => setView([-20, y(-20, 84, 9.5), 84], [6, y(6, -40, 5), -40], 50),
      yol: () => setView([x0 + 0.5, y(x0 + 0.5, CAMERA_Z, 1.75), CAMERA_Z], [x0 - 5.2, y(x0, CAMERA_Z, 2.5), CAMERA_Z - 24], 54),
      yakin: () => setView([pathX(38) - 1.3, y(pathX(38) - 1.3, 38, 1.02), 38], [pathX(38) - 6, y(pathX(38) - 1.3, 38, 1.12), 33.6], 46),
      iz: () => setView([pathX(29) - 6, y(pathX(29) - 6, 29, 3.4), 29], [pathX(21) - 6.5, y(pathX(21) - 6.5, 21, 0.4), 21], 56),
      uc: () => setView([44, y(44, 100, 40), 100], [-14, y(-14, -40, 0), -40], 56),
    };
    (views[query.get('cam') ?? 'yol'] ?? views.yol!)();
    const flight = (t: number): void => { const z = 260 - t * FLIGHT; setView([20, y(20, z - 20, 16), z], [8, y(8, z - 60, 6), z - 60], 60); };
    const run = (t: number): void => { const z = 70 - t * RUN, x = pathX(z); setView([x, y(x, z, 1.7), z], [pathX(z - 12), y(pathX(z - 12), z - 12, 1.6), z - 12], 58); };

    const guide = walker(), systems = [painter, field, trees, rocks], cam = query.get('cam');
    const place = (t: number): void => { const z = 26 - t * 1.6, x = pathX(z) - 4.2; guide.position.set(x, heightAt(x, z), z); };
    let hit = false;
    if (marks) {
      ctx.combat.register(guide); place(0);
      ctx.marks.add({ kind: 'scorch', x: pathX(18) - 13, z: 21, radius: 5, strength: 1, seed: 1 });
      ctx.marks.add({ kind: 'frost', x: pathX(12) - 15, z: 8, radius: 6, strength: 1, seed: 2 });
      for (let i = 0; i < 14; i++) ctx.marks.add({ kind: 'cut', x: pathX(24) - 8.5 + i * 0.3, z: 25.5 - i * 0.55, radius: 1.1, strength: 1, seed: 3 });
    }
    const IMPULSE_AT = 2;
    return {
      update(dt, time) {
        if (marks) {
          place(time);
          if (!hit && time >= IMPULSE_AT) { hit = true; air.impulse(pathX(14) - 9, 14, 20, 1.2, 2.6); }
        }
        if (cam === 'ucus') flight(time); else if (cam === 'kosu') run(time);
        air.flash = storm > 0.85 ? Math.max(0, 1 - ((time + 1.4) % 3.4) * 5) : 0;
        for (const s of systems) s.update(dt, time);
      },
      reset() { painter.reset(); hit = false; },
      render: () => painter.render(),
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
