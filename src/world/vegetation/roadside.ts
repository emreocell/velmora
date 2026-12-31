/** Altınova yollarının kenarı: alçak yosunlu taş duvar, ahşap çit, çalı sınırı, yol taşı ve kök. Aralarda geçit kalır; durak, keşif ve meydan çevresi boştur. */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, Matrix4, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng, Solid, Terrain } from '../../contracts';
import { ANCHORS, DISCOVERIES, POIS, ROAD_LINES } from '../layout';
import type { LandMaps } from './land';
import { cutter } from './rockShape';
import type { RockPlace } from './rocks';
import type { TreePlace } from './trees';

type Border = 'wall' | 'fence' | 'hedge' | 'open';
/** Her yolun iki yanı; ilk parçalar yazıldığı gibi, sonrası zarla sürer. */
const LINED: Record<string, readonly [Border, Border]> = {
  'beach-path': ['fence', 'wall'], 'cove-road': ['wall', 'hedge'], 'mill-path': ['fence', 'wall'], 'shepherd-road': ['wall', 'fence'], 'orchard-path': ['hedge', 'fence'], 'ruin-path': ['open', 'wall'],
};
const ODDS: readonly (readonly [Border, number])[] = [['wall', 0.36], ['fence', 0.32], ['hedge', 0.16], ['open', 0.16]];
/** Parça ve geçit boyu, metre. */
const STRETCH = [14, 34] as const, GAP = [4.5, 9] as const;
/** Yol kenarından uzaklık. */
const OFFSET = 1.25;
/** Yol başından metre. Kavşakta duvar çitin arkasından, keskin virajda çit dıştan geçer. */
const BENDS: Record<string, { side: number; start: number; end: number; ease: number; extra: number }> = {
  'ruin-path': { side: 1, start: 18, end: 54, ease: 8, extra: 1 },
  'mill-path': { side: -1, start: 150, end: 166, ease: 6, extra: 1 },
};
/** Duvar, çit ve çalı her yolun kenarından en az bu kadar uzaktadır; yol parçaları FAR_SEGMENT metreden kısadır. */
const ROOM = 0.8, FAR_SEGMENT = 24;
/** Bir örneğin boyu; yerde çarpılan yarı kalınlık ve boy. */
const STEP = 2;
const BODY = { wall: { thick: 0.27, tall: 0.86 }, fence: { thick: 0.1, tall: 1.05 } } as const;
const STEEPEST = 0.42, CLEAR = 8, REGION_SHARE = 0.6;
/** Yol kıyısındaki taş ve kök: metre başına olasılık. */
const PEBBLE = 0.7, ROOT = 0.035;
const TAU = Math.PI * 2;

export interface Roadside { walls: Matrix4[]; fences: Matrix4[]; roots: Matrix4[]; rocks: RockPlace[]; trees: TreePlace[]; solids: Solid[]; /** Duvar ya da çitin durduğu yer mi? */ taken(x: number, z: number): boolean }

export function planRoadside(terrain: Terrain, maps: LandMaps, keep: (x: number, z: number) => number, rng: Rng): Roadside {
  const out: Omit<Roadside, 'taken'> = { walls: [], fences: [], roots: [], rocks: [], trees: [], solids: [] }, cells = new Set<number>();
  const cell = (x: number, z: number): number => Math.floor(x) * 8192 + Math.floor(z), quiet = [...ANCHORS, ...DISCOVERIES, ...POIS];
  const slope = (x: number, z: number): number => Math.hypot(terrain.heightAt(x + 1, z) - terrain.heightAt(x - 1, z), terrain.heightAt(x, z + 1) - terrain.heightAt(x, z - 1)) / 2;
  const fits = (x: number, z: number): boolean => keep(x, z) >= 1 && maps.sample('goldenfield', x, z) > REGION_SHARE && maps.sample('soil', x, z) < 0.9 && slope(x, z) < STEEPEST && terrain.waterAt(x, z) < terrain.heightAt(x, z) - 0.3 && quiet.every((q) => Math.hypot(q.x - x, q.z - z) > CLEAR);
  /** Hiçbir yolun üstüne taşmaz: keskin virajın içi ve kavşak da sayılır. */
  const segments = ROAD_LINES.flatMap(({ width, pts }) => pts.slice(1).map((b, i) => ({ ax: pts[i]![0]!, az: pts[i]![1]!, dx: b[0]! - pts[i]![0]!, dz: b[1]! - pts[i]![1]!, room: width / 2 + ROOM })));
  const offRoad = (x: number, z: number): boolean => segments.every((g) => { const u = x - g.ax, v = z - g.az; if (Math.abs(u) > FAR_SEGMENT || Math.abs(v) > FAR_SEGMENT) return true; const t = Math.min(1, Math.max(0, (u * g.dx + v * g.dz) / (g.dx * g.dx + g.dz * g.dz || 1))); return Math.hypot(u - g.dx * t, v - g.dz * t) > g.room; });
  const pick = (dice: number): Border => ODDS.find(([, share]) => (dice -= share) < 0)?.[0] ?? 'open';

  for (const road of ROAD_LINES) {
    const first = LINED[road.id]; if (!first) continue;
    const at = tracer(road.pts), half = road.width / 2;
    [-1, 1].forEach((side, n) => {
      const dice = rng.fork(`${road.id}${side}`), spot = (s: number, off: number): { x: number; z: number; yaw: number } => { const p = at.point(s), d = half + off; return { x: p.x - p.dz * side * d, z: p.z + p.dx * side * d, yaw: Math.atan2(-p.dz, p.dx) }; };
      const bend = BENDS[road.id];
      const offset = (s: number): number => bend?.side === side
        ? OFFSET + bend.extra * Math.max(0, Math.min(1, (s - bend.start) / bend.ease, (bend.end - s) / bend.ease))
        : OFFSET;
      const edge = (s: number) => spot(s, offset(s));
      let border = first[n]!, left: number = STRETCH[1], begun = false;
      for (let s = STEP / 2; s < at.length; s += STEP) {
        if (dice.next() < PEBBLE * STEP) { const p = spot(s + dice.range(-1, 1), dice.range(-0.35, 0.95)), r = 0.07 + 0.3 * dice.next() ** 2.2; if (keep(p.x, p.z) >= 1 && maps.sample('goldenfield', p.x, p.z) > 0.3) out.rocks.push({ x: p.x, z: p.z, size: [r * dice.range(1, 1.5), r * 0.75, r], turn: dice.next() * TAU, tilt: dice.range(-0.2, 0.2), sink: 0.36 }); }
        const p = edge(s);
        // Öteki yolun ağzını ve yolun kendi virajını kapatmaz.
        const a = edge(s - STEP / 2), b = edge(s + STEP / 2), ok = fits(p.x, p.z) && [a, p, b].every((q) => offRoad(q.x, q.z));
        if (ok && dice.next() < ROOT * STEP) out.roots.push(new Matrix4().makeRotationY(p.yaw + dice.range(-0.7, 0.7) + (side > 0 ? 0 : Math.PI)).setPosition(p.x + (p.x - spot(s, 0).x) * -0.4, terrain.heightAt(p.x, p.z), p.z + (p.z - spot(s, 0).z) * -0.4));
        begun ||= ok; if (!begun) continue;
        left -= STEP;
        if (left < 0) { if (left > -dice.range(...GAP)) continue; border = pick(dice.next()); left = dice.range(...STRETCH); }
        if (!ok || border === 'open') continue;
        if (border === 'hedge') { for (let k = 0; k < 2; k++) { const q = spot(s + k - 0.5 + dice.range(-0.2, 0.2), offset(s) + dice.range(0, 0.5)); out.trees.push({ kind: dice.next() < 0.16 ? 'lilac' : 'bush', x: q.x, z: q.z, y: terrain.heightAt(q.x, q.z), scale: dice.range(0.5, 0.85), turn: dice.next() * TAU }); } continue; }
        // Ortak uçlardan hem merkezi hem yönü çıkar. Direkler yokuşta dik kalır.
        const dx = b.x - a.x, dz = b.z - a.z, yaw = Math.atan2(-dz, dx), body = BODY[border];
        const ya = terrain.heightAt(a.x, a.z), yb = terrain.heightAt(b.x, b.z);
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, centre = (ya + yb) / 2;
        const flip = dice.next() < 0.5 && border === 'wall' ? -1 : 1, along = flip / STEP;
        const m = new Matrix4().set(dx * along, 0, Math.sin(yaw) * flip, x, (yb - ya) * along, 1, 0, centre, dz * along, 0, Math.cos(yaw) * flip, z, 0, 0, 0, 1);
        (border === 'wall' ? out.walls : out.fences).push(m);
        out.solids.push({ x, z, bottom: centre - 0.6, top: centre + body.tall, halfX: Math.hypot(dx, dz) / 2 + 0.06, halfZ: body.thick, yaw });
        for (const q of [a, p, b]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (border === 'wall' || (i === 0 && j === 0)) cells.add(cell(q.x + i * 0.45, q.z + j * 0.45));
        // Duvarın tarla yüzüne yaslanan çalı.
        if (dice.next() < 0.36) { const q = spot(s, offset(s) + (dice.next() < 0.3 ? -0.55 : 0.7)); out.trees.push({ kind: dice.next() < 0.2 ? 'lilac' : 'bush', x: q.x, z: q.z, y: terrain.heightAt(q.x, q.z), scale: dice.range(0.4, 0.72), turn: dice.next() * TAU }); }
      }
    });
  }
  return { ...out, taken: (x, z) => cells.has(cell(x, z)) };
}

/** Yol çizgisini boyuna göre gezer: nokta ve birim yön. */
function tracer(pts: readonly number[][]): { length: number; point(s: number): { x: number; z: number; dx: number; dz: number } } {
  const far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1]! + Math.hypot(pts[i]![0]! - pts[i - 1]![0]!, pts[i]![1]! - pts[i - 1]![1]!));
  return { length: far[far.length - 1]!, point: (s) => {
    let i = 1; while (i < pts.length - 1 && far[i]! < s) i++;
    const a = pts[i - 1]!, b = pts[i]!, span = far[i]! - far[i - 1]! || 1, t = Math.min(1, Math.max(0, (s - far[i - 1]!) / span)), dx = (b[0]! - a[0]!) / span, dz = (b[1]! - a[1]!) / span;
    return { x: a[0]! + dx * span * t, z: a[1]! + dz * span * t, dx, dz };
  } };
}

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Kuru taş duvar parçası: üst üste oturan yumuşak köşeli taşlar. Rengi köşededir: derz koyu, yüz ılık ya da serin. */
export function wallGeometry(rng: Rng, fine: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [], v = new Vector3(), c = new Color(), warm = new Color('#d8b698'), cool = new Color('#8f88a6');
  const stone = (x: number, y: number, z: number, w: number, h: number, d: number): void => {
    const g = mergeVertices(new IcosahedronGeometry(1, fine ? 2 : 1).deleteAttribute('uv').deleteAttribute('normal')), p = g.getAttribute('position'), color = new Float32Array(p.count * 3), a = rng.next() * 6, b = rng.next() * 6, hue = rng.next(), lean = rng.range(-0.09, 0.09), cut = cutter(rng, 8, 0.6, 0.8);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const r = Math.min(1 / (Math.abs(v.x) ** 5 + Math.abs(v.y) ** 5 + Math.abs(v.z) ** 5) ** 0.2, cut(v) * 1.7) * (1 + 0.05 * Math.sin(v.x * 3.1 + a) * Math.cos(v.z * 2.7 + b));
      const px = v.x * r, py = v.y * r + px * lean, pz = v.z * r;
      p.setXYZ(i, x + px * w, y + py * h, z + pz * d);
      const joint = Math.max(Math.abs(px), Math.abs(py)), k = (1 - 0.66 * smooth(0.6, 0.98, joint) * (1 - smooth(0.4, 0.9, py))) * (0.74 + 0.26 * smooth(0, 0.5, y + py * h));
      c.copy(cool).lerp(warm, hue * 0.75 + 0.25 * (py * 0.5 + 0.5)).multiplyScalar(k * (0.86 + 0.24 * ((hue * 7.3) % 1))).toArray(color, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(color, 3)); g.computeVertexNormals(); parts.push(g);
  };
  let floor = -0.22;
  // Uzakta aynı boyu az ve iri taş tutar.
  const courses = fine ? [0.42, 0.24, 0.21, 0.2] : [0.62, 0.45], broad = fine ? 1 : 2, last = courses.length - 1;
  courses.forEach((tall, row) => {
    let x = -STEP / 2 - rng.range(0, 0.2);
    while (x < STEP / 2 - 0.08) {
      const w = rng.range(0.3, 0.6) * broad * (row === 0 ? 1.2 : row === last ? 0.85 : 1), h = tall * rng.range(0.9, 1.22);
      if (row < last || !fine || rng.next() < 0.72) stone(x + w / 2, floor + h / 2 + rng.range(-0.02, 0.02), rng.range(-0.04, 0.04), w * 0.53, h * 0.56, (0.27 - row * 0.022) * rng.range(0.88, 1.12));
      x += w;
    }
    floor += tall;
  });
  return mergeGeometries(parts);
}

/** Yol boyunca gezen, kesiti düzensiz çubuk: direk, kiriş, ip ve kök. */
function rod(rng: Rng, path: readonly Vector3[], radius: (t: number) => number, sides: number, dark: Color, light: Color, square = 0): BufferGeometry {
  const pos: number[] = [], color: number[] = [], index: number[] = [], dir = new Vector3(), side = new Vector3(), up = new Vector3(), c = new Color(), n = path.length;
  const grain = Array.from({ length: sides }, () => rng.next()), bump = Array.from({ length: sides }, () => rng.range(0.9, 1.1));
  const ring = (p: Vector3, r: number, tone: number): void => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU, k = r * bump[i]! / Math.max(1 - square, Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * square + 1 - square);
      pos.push(p.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * k, p.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * k, p.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * k);
      c.copy(dark).lerp(light, Math.min(1, grain[i]! * 0.6 + tone)).toArray(color, color.length);
    }
  };
  path.forEach((p, j) => {
    dir.subVectors(path[Math.min(n - 1, j + 1)]!, path[Math.max(0, j - 1)]!).normalize(); side.set(0, 0, 1); if (Math.abs(dir.z) > 0.9) side.set(1, 0, 0); up.crossVectors(dir, side).normalize(); side.crossVectors(up, dir);
    ring(p, radius(j / (n - 1)), 0.12 + 0.28 * rng.next());
    if (j) for (let i = 0; i < sides; i++) { const a = (j - 1) * sides + i, b = (j - 1) * sides + ((i + 1) % sides); index.push(a, b, a + sides, b, b + sides, a + sides); }
  });
  // Kesik uç: açık renk, kendi köşeleriyle.
  const top = pos.length / 3; ring(path[n - 1]!, radius(1), 0.5); const heart = pos.length / 3; pos.push(path[n - 1]!.x, path[n - 1]!.y, path[n - 1]!.z); light.toArray(color, color.length);
  for (let i = 0; i < sides; i++) index.push(top + i, top + ((i + 1) % sides), heart);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

const WOOD = [new Color('#574642'), new Color('#bda28e')] as const, ROPE = [new Color('#94703f'), new Color('#f0d294')] as const, BARK = [new Color('#5a4038'), new Color('#b08e74')] as const;

/** İki direk, iki kiriş ve bağ ipi. */
export function fenceGeometry(rng: Rng, fine: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [], sides = fine ? 8 : 4, spans = fine ? 7 : 2;
  for (const x of [-STEP / 2, STEP / 2]) {
    const tilt = rng.range(-0.05, 0.05), tall = rng.range(1.02, 1.16);
    parts.push(rod(rng, Array.from({ length: fine ? 6 : 2 }, (_, i, k = i / (fine ? 5 : 1)) => new Vector3(x + tilt * k, -0.35 + (tall + 0.35) * k, tilt * 0.6 * k)), (t) => 0.082 - 0.016 * t, sides, ...WOOD, 0.5));
    if (fine) for (const y of [0.42, 0.8]) parts.push(rod(rng, [-0.05, -0.03, -0.01, 0.01, 0.03, 0.05].map((k) => new Vector3(x, y + k, 0)), (t) => 0.098 + 0.01 * Math.sin(t * 16), sides, ...ROPE, 0.4));
  }
  for (const y of [0.42, 0.8]) {
    const sag = rng.range(0.02, 0.07), from = rng.range(-0.04, 0.04), z = 0.075;
    parts.push(rod(rng, Array.from({ length: spans + 1 }, (_, i, k = i / spans) => new Vector3((k - 0.5) * (STEP + 0.3), y + from * (k - 0.5) * 2 - sag * Math.sin(k * Math.PI), z)), (t) => 0.052 * (1 - 0.22 * t), sides, ...WOOD, 0.3));
  }
  return mergeGeometries(parts);
}

/** Yolun kıyısına uzanıp toprağa dalan kökler. */
export function rootGeometry(rng: Rng, fine: boolean): BufferGeometry {
  return mergeGeometries(Array.from({ length: 4 }, () => {
    const a = rng.range(-0.9, 0.9), long = rng.range(0.9, 1.7), wave = rng.range(0, 6), n = fine ? 10 : 4, x0 = rng.range(-0.3, 0.3);
    return rod(rng, Array.from({ length: n }, (_, i, t = i / (n - 1)) => { const turn = a + 0.5 * Math.sin(t * 5 + wave); return new Vector3(x0 + Math.sin(turn) * long * t, 0.05 * Math.sin(t * Math.PI) + 0.045 * Math.sin(t * 9 + wave) - 0.09 * t * t, -Math.cos(turn) * long * t + 0.4); }), (t) => 0.075 * (1 - t) ** 0.7 + 0.008, fine ? 7 : 4, ...BARK);
  }));
}
