/** Yüzen adaların görüntüsü: otlu üstü arazinin boyasıyla, altı katman katman kaya; dibinden kökler sarkar. */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, Vector3 } from 'three';
import type { Rng } from '../../../contracts';
import { fbm2, noise2 } from '../../../core/noise';
import { paintMaterial } from '../../../render';
import { createTerrainMaterial } from '../../../world/terrainMaterial';
import { bakeLand, type LandMaps } from '../../../world/vegetation';
import { crest, shore, type Isle } from '../isles';
import { mix, smooth } from '../land';

const SPOKES = 96, TOPS = 14, SIDES = 30;
/** Üst yüzeyin bittiği pay; ötesi kayanındır. */
const BRIM = 1;
const LAND = { half: 42, res: 512 };
const STONE = ['#d8c4a0', '#c2ab8c', '#b79f92', '#a08ea0', '#7f7694'].map((c) => new Color(c)), SOIL = new Color('#6e4d38'), MOSS = new Color('#74803f'), GOLD = new Color('#e7c68b'), ROOT = ['#8a6446', '#a07c54', '#765645'].map((c) => new Color(c)), LEAF = ['#7d9446', '#93a553', '#657f3d'].map((c) => new Color(c));
const tone = new Color(), a3 = new Vector3(), b3 = new Vector3(), n3 = new Vector3(), p3 = new Vector3();

class Skin {
  readonly at: number[] = [];
  readonly normal: number[] = [];
  readonly color: number[] = [];
  readonly index: number[] = [];
  push(x: number, y: number, z: number, c?: Color): number { this.at.push(x, y, z); this.normal.push(0, 0, 0); if (c) this.color.push(c.r, c.g, c.b); return this.at.length / 3 - 1; }
  /** Halka halka dizilmiş `rows`×`cols+1` düğüm; `flip` yüzü çevirir. */
  weave(first: number, rows: number, cols: number, flip = false): void { for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) { const a = first + j * (cols + 1) + i, b = a + cols + 1; if (flip) this.index.push(a, b, a + 1, a + 1, b, b + 1); else this.index.push(a, a + 1, b, a + 1, b + 1, b); } }
  geometry(seam: number): BufferGeometry {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3)); if (this.color.length) g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3)); g.setIndex(this.index); g.computeVertexNormals();
    // Halkanın iki ucu aynı yerdedir; normalleri birleşmezse dikiş görünür.
    const n = g.getAttribute('normal'); for (let k = 0; k + seam < n.count && seam > 0; k += seam + 1) { a3.fromBufferAttribute(n, k).add(b3.fromBufferAttribute(n, k + seam)).normalize(); n.setXYZ(k, a3.x, a3.y, a3.z); n.setXYZ(k + seam, a3.x, a3.y, a3.z); }
    return g;
  }
}

/** Alttaki kayanın kıyıya göre payı; `t` boyunun payı. Katı disklerle aynı biçimdedir. */
const waist = (t: number): number => (1 - t ** 1.6) ** 0.9;
const bodyAt = (s: Isle, a: number, t: number, out: Vector3): Vector3 => {
  const k = s.turned ? -1 : 1, ca = Math.cos(a), sa = Math.sin(a), rough = fbm2(ca * 1.9 + s.seed * 7, sa * 1.9 + t * 1.6, 5, 3), rib = 1 - Math.abs(noise2(ca * 3.4 + s.seed, sa * 3.4 + s.seed, 12)) * 1.7;
  // Katmanlar: kaya boyunca diş diş çıkıp girer.
  const bed = t * s.deep * 0.62, step = bed - Math.floor(bed), shelf = (smooth(0, 0.35, step) - step) * 0.055;
  const r = shore(s, a) * Math.min(BRIM + 0.015, Math.max(0.02, waist(t) * (1 + (rough * 0.34 + rib * 0.09 + shelf) * smooth(0, 0.12, t)))), y = crest(s, 1) - t * s.deep * (1 + 0.16 * rib * t);
  return out.set(s.x + ca * r * k, y, s.z + sa * r * k);
};

function tops(isles: readonly Isle[]): BufferGeometry {
  const skin = new Skin(); for (const s of isles) {
    const first = skin.at.length / 3, k = s.turned ? -1 : 1;
    for (let j = 0; j <= TOPS; j++) for (let i = 0; i <= SPOKES; i++) { const a = (i / SPOKES) * Math.PI * 2, d = BRIM * (j / TOPS) ** 0.8, r = shore(s, a) * d; skin.push(s.x + Math.cos(a) * r * k, crest(s, d), s.z + Math.sin(a) * r * k); }
    skin.weave(first, TOPS + 1, SPOKES);
  }
  return skin.geometry(SPOKES);
}
function bodies(isles: readonly Isle[], spokes: number, sides: number): BufferGeometry {
  const skin = new Skin(); for (const s of isles) {
    const first = skin.at.length / 3; for (let j = 0; j <= sides; j++) for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * Math.PI * 2, t = (j / sides) ** 1.25, p = bodyAt(s, a, t, a3), bed = t * s.deep * 0.62 + noise2(Math.cos(a) * 2 + s.seed, Math.sin(a) * 2, 4) * 0.35, u = p.x * 0.4 + p.z * 0.3;
      const c = Math.min(STONE.length - 1.01, Math.max(0, t * 3.6 + noise2(u, p.y * 0.5, 8) * 0.9)); tone.copy(STONE[Math.floor(c)]!).lerp(STONE[Math.floor(c) + 1]!, c % 1).multiplyScalar(0.86 + 0.24 * smooth(0.1, 0.55, bed - Math.floor(bed)));
      tone.lerp(GOLD, Math.max(0, noise2(u * 1.7, p.y * 0.9, 17)) * 0.4).lerp(SOIL, smooth(0.09, 0.02, t + noise2(a * 3, s.seed, 3) * 0.02) * 0.8).lerp(MOSS, smooth(0.42, 0, t) * smooth(0.02, 0.4, noise2(u * 0.9, p.y * 0.35, 23) + 0.12) * 0.85);
      skin.push(p.x, p.y, p.z, tone);
    }
    skin.weave(first, sides + 1, spokes);
  }
  return skin.geometry(spokes);
}

/** Dibinden sarkan kökler ve kıyıdan dökülen sarmaşık. */
function roots(isles: readonly Isle[], rng: Rng): BufferGeometry {
  const skin = new Skin(), blades: number[] = [], ROUND = 5; const limb = (from: Vector3, long: number, thick: number, sway: number, tint: Color, leaves: boolean): void => {
    const steps = leaves ? 9 : 12, turn = rng.range(0, 7), curl = rng.range(0.5, 1.5), lean = rng.range(0, 7), rows: number[] = [];
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, u = from.x + Math.cos(lean) * sway * t * t + Math.sin(turn + t * 5 * curl) * sway * 0.35 * t, v = from.z + Math.sin(lean) * sway * t * t + Math.cos(turn + t * 4 * curl) * sway * 0.35 * t, y = from.y - long * t, r = thick * (1 - t) ** 0.8 + 0.012; rows.push(skin.at.length / 3);
      for (let i = 0; i <= ROUND; i++) { const a = (i / ROUND) * Math.PI * 2; tone.copy(tint).multiplyScalar(0.8 + 0.35 * noise2(y * 1.4 + turn, a, 2)); skin.push(u + Math.cos(a) * r, y, v + Math.sin(a) * r, tone); }
      if (leaves && j > 0) for (let k = 0; k < 3; k++) {
        const a = rng.range(0, 7), size = rng.range(0.13, 0.26) * (1.1 - t * 0.5), x = u + Math.cos(a) * 0.1, z = v + Math.sin(a) * 0.1, w = y + rng.range(-0.2, 0.2); tone.copy(LEAF[Math.floor(rng.next() * 3)]!);
        const m = [skin.push(x, w, z, tone), skin.push(x + Math.cos(a + 0.7) * size, w - size * 0.5, z + Math.sin(a + 0.7) * size, tone), skin.push(x + Math.cos(a) * size * 1.7, w - size * 1.25, z + Math.sin(a) * size * 1.7, tone), skin.push(x + Math.cos(a - 0.7) * size, w - size * 0.5, z + Math.sin(a - 0.7) * size, tone)] as const; blades.push(m[0], m[1], m[2], m[0], m[2], m[3]);
      }
    }
    for (let j = 0; j < steps; j++) for (let i = 0; i < ROUND; i++) { const a = rows[j]! + i, b = rows[j + 1]! + i; skin.index.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  for (const s of isles) {
    for (let k = 0; k < Math.round(s.r * 2.6); k++) { const t = rng.range(0.28, 0.97); bodyAt(s, rng.range(0, Math.PI * 2), t, n3); n3.lerp(p3.set(s.x, n3.y + 0.9, s.z), 0.14); limb(n3, rng.range(0.14, 0.42) * s.deep * (0.5 + t * 0.7), rng.range(0.05, 0.2), rng.range(0.3, 1.6), ROOT[k % 3]!, false); }
    for (let k = 0; k < Math.round(s.r * 1.7); k++) { bodyAt(s, rng.range(0, Math.PI * 2), 0.02, n3); limb(n3, rng.range(0.9, 3.6), 0.028, rng.range(0.1, 0.5), LEAF[k % 3]!, true); }
  }
  skin.index.push(...blades); return skin.geometry(0);
}

export interface Rock { readonly meshes: readonly Mesh[]; dispose(): void }
/** Oynanan adalar ve uzakta süzülen küçükler. */
export function rock(isles: readonly Isle[], afar: readonly Isle[], maps: LandMaps, plantRange: number, rng: Rng): Rock {
  const land = bakeLand(maps, -LAND.half, -LAND.half, LAND.half * 2, LAND.res), stone = (): ReturnType<typeof paintMaterial> => paintMaterial({ vertexColors: true, brush: 1, brushScale: 1.7, rim: 0.35, moss: 0.25 });
  const top = new Mesh(tops(isles), createTerrainMaterial({ land, plantRange, snowLine: 900 })), body = new Mesh(bodies(isles, SPOKES, SIDES), stone()), hang = new Mesh(roots(isles, rng), paintMaterial({ vertexColors: true, brush: 0.7, rim: 0.4, side: DoubleSide }));
  const far = new Mesh(bodies(afar, 40, 16), stone()), cap = new Mesh(caps(afar), stone());
  [top, body, hang, far, cap].forEach((m, i) => { m.name = ['ada üstü', 'ada kayası', 'kökler', 'uzak adalar', 'uzak ada üstleri'][i]!; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = i < 3; });
  return { meshes: [top, body, hang, far, cap], dispose: () => { land.a.dispose(); land.b.dispose(); land.land.dispose(); } };
}
/** Uzak adanın otu tek boyadır: yanına kimse varmaz. */
function caps(isles: readonly Isle[]): BufferGeometry {
  const skin = new Skin(), GREEN = new Color('#8b9a4e'), STRAW = new Color('#c9b262'); for (const s of isles) {
    const first = skin.at.length / 3; for (let j = 0; j <= 6; j++) for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, d = j / 6, r = shore(s, a) * d; tone.copy(GREEN).lerp(STRAW, mix(0, 0.7, smooth(-0.2, 0.5, noise2(Math.cos(a) * d * 3 + s.seed, Math.sin(a) * d * 3, 6)))); skin.push(s.x + Math.cos(a) * r, crest(s, d) + noise2(Math.cos(a) * d * 4, Math.sin(a) * d * 4 + s.seed, 3) * 0.6 * (1 - d), s.z + Math.sin(a) * r, tone); }
    skin.weave(first, 7, 40);
  }
  return skin.geometry(40);
}
