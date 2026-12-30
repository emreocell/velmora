import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildWorld } from '../../../assets-src/dunya/yer.mjs';
import { LORE } from '../../story/lore';
import { NPCS } from '../../story/npcs';
import { QUESTS } from '../../story/quests';
import type { HeightField } from '../terrain/field';
import { unpack } from '../terrain/packed';
import { ANCHORS, BRIDGES, CURRENTS, DISCOVERIES, EBB_ANCHORS, EDGE_WIND, MESAS, PADS, POIS, REGIONS, ROAD_LINES, ROPE_LINKS, SPAWN, WORLD_HALF, anchor, padHeight, regionAt } from './index';
import { currentAt } from './currents';
import generated from './generated.json';
import { FILES, readData, testField } from './testWorld';

const EDGE = WORLD_HALF, STEP = 3, SIDE = (EDGE * 2) / STEP + 1;
/** Dik eğim sınırı (yükseklik/yatay) ve yürürken girilebilen su. */
const STAND = 0.6, CLIMB = 0.75, WADE = 1;
/** Koyun terasları arasında yol merdivene döner. */
const STAIRS = 'cove-descent';
let field: HeightField;
beforeAll(async () => { field = await testField(); });

const steep = (x: number, z: number, y = 0): number => { const n = field.normalAt(x, z, new THREE.Vector3()); return Math.hypot(n.x, n.z) / n.y + y; };
const dry = (x: number, z: number): boolean => field.heightAt(x, z) > field.waterAt(x, z) - 0.15;
/** Yürünemeyen durakların adları; hata iletisi doğrudan neyin bozuk olduğunu söylesin. */
const badSpots = (list: readonly { id: string; x: number; z: number }[]): string[] => list.filter((p) => steep(p.x, p.z) > STAND || !dry(p.x, p.z)).map((p) => `${p.id} eğim ${steep(p.x, p.z).toFixed(2)} ${dry(p.x, p.z) ? '' : 'ıslak'}`);

describe('hikâyenin yerleri', () => {
  it('her kişinin her saatte duracağı yer vardır', () => {
    expect(NPCS.flatMap((n) => n.routine.filter((r) => !anchor(n.region, r.spot)).map((r) => `${n.region}/${r.spot}`))).toEqual([]);
    expect(anchor('ashcrown', 'dragon-side')).toBeDefined();
  });
  it('görev eşyaları ve koruyucular istenen sayıda yerleşmiştir', () => {
    const need = QUESTS.flatMap((q) => q.steps.map((s) => s.when)).flatMap((w) => (w.on === 'collect' ? [{ id: w.item, use: 'item', n: w.count ?? 1 }] : w.on === 'defeat' ? [{ id: w.target, use: 'foe', n: w.count ?? 1 }] : []));
    expect(need.length).toBeGreaterThan(8);
    for (const { id, use, n } of need) expect([id, [...ANCHORS, ...EBB_ANCHORS].filter((a) => a.use === use && (a.id === id || a.id.replace(/-\d+$/, '') === id)).length]).toEqual([id, n]);
  });
  it('24 keşif noktası hikâyedeki kimliklerle eşleşir', () => {
    expect(DISCOVERIES).toHaveLength(24);
    expect(DISCOVERIES.filter((d) => d.kind !== 'view').map((d) => `${d.region}/${d.id}`).sort()).toEqual(LORE.map((l) => `${l.region}/${l.id}`).sort());
  });
});

describe('durulan yerler', () => {
  it('kendi bölgesindedir', () => { for (const p of [...ANCHORS, ...DISCOVERIES, ...PADS]) if (regionAt(p.x, p.z)) expect([p.id, regionAt(p.x, p.z)]).toEqual([p.id, p.region]); });
  it('yürünebilir eğimde ve kurudur', () => { expect(badSpots([...ANCHORS, ...DISCOVERIES, ...POIS, ...MESAS, { id: 'başlangıç', x: SPAWN[0], z: SPAWN[1] }])).toEqual([]); });
  it('yapı alanları düzdür ve yazılan yüksekliktedir', () => {
    expect(new Set(PADS.map((p) => p.region)).size).toBe(REGIONS.length);
    for (const p of PADS) for (let a = 0; a < 12; a++) for (const k of [0, 0.5, 0.85]) { const y = field.heightAt(p.x + Math.cos(a / 1.91) * p.r * k, p.z + Math.sin(a / 1.91) * p.r * k); expect(Math.abs(y - padHeight(p)), `${p.id} ${y.toFixed(2)}`).toBeLessThan(0.8); }
  });
  it('bölge aralarında 120-150 metrede bir ilgi noktası vardır', () => {
    const near = POIS.map((p) => Math.min(...POIS.filter((q) => q !== p).map((q) => Math.hypot(q.x - p.x, q.z - p.z)))); expect(Math.min(...near)).toBeGreaterThan(120);
    expect(near.reduce((a, b) => a + b) / near.length).toBeLessThan(150);
  });
});

/** Başlangıçtan yürünerek varılan ızgara noktaları; köprüler iki ucunu bağlar. */
function walk(): Uint8Array {
  const height = new Float32Array(SIDE * SIDE), open = new Uint8Array(SIDE * SIDE), seen = new Uint8Array(SIDE * SIDE), queue: number[] = []; const id = (x: number, z: number): number => Math.round((z + EDGE) / STEP) * SIDE + Math.round((x + EDGE) / STEP);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const x = i * STEP - EDGE, z = j * STEP - EDGE, k = j * SIDE + i; height[k] = field.heightAt(x, z); open[k] = field.waterAt(x, z) - height[k]! < WADE ? 1 : 0; }
  const links = new Map<number, number[]>(); const around = ([x, , z]: readonly number[]): number[] => [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => id(x! + i * STEP, z! + j * STEP)));
  for (const b of BRIDGES) for (const [from, to] of [[b.a, b.b], [b.b, b.a]] as const) for (const k of around(from).filter((q) => Math.abs(height[q]! - from[1]) < 2)) links.set(k, [...(links.get(k) ?? []), ...around(to).filter((q) => Math.abs(height[q]! - to[1]) < 2)]);
  const visit = (k: number): void => { if (open[k] && !seen[k]) { seen[k] = 1; queue.push(k); } }; visit(id(...SPAWN));
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q]!, i = k % SIDE, j = (k / SIDE) | 0; links.get(k)?.forEach(visit);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (i + di < 0 || j + dj < 0 || i + di >= SIDE || j + dj >= SIDE) continue; const n = k + dj * SIDE + di; if (Math.abs(height[n]! - height[k]!) <= CLIMB * STEP * Math.hypot(di, dj)) visit(n); }
  }
  return seen;
}

describe('yürüyerek ulaşım', () => {
  it('başlangıçtan her bölgeye, her durağa ve her taş kuleye varılır', () => {
    const seen = walk(), arrived = (x: number, z: number): boolean => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (seen[(Math.round((z + EDGE) / STEP) + j) * SIDE + Math.round((x + EDGE) / STEP) + i]) return true; return false; };
    expect([...REGIONS.flatMap((r) => PADS.filter((p) => p.region === r.id)), ...MESAS, ...ANCHORS, ...DISCOVERIES].filter((p) => !arrived(p.x, p.z)).map((p) => `${p.id} ${p.x},${p.z}`)).toEqual([]);
    expect(POIS.filter((p) => p.road && !arrived(p.x, p.z)).map((p) => `${p.id} ${p.x},${p.z}`)).toEqual([]);
  });
  it('yollar araziye oturur ve tırmanılabilir', () => {
    const over = (p: number[]): boolean => BRIDGES.some((b) => Math.min(Math.hypot(p[0]! - b.a[0], p[1]! - b.a[2]), Math.hypot(p[0]! - b.b[0], p[1]! - b.b[2])) < 14); const lost: string[] = [];
    for (const r of ROAD_LINES) r.pts.forEach((p, i) => {
      if (over(p) || !i) return; const q = r.pts[i - 1]!, grade = Math.abs(p[2]! - q[2]!) / Math.max(STEP, Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!));
      if (Math.abs(field.groundAt(p[0]!, p[1]!) - p[2]!) > 0.6 || (grade > (r.id === STAIRS ? 1 : CLIMB) && !over(q))) lost.push(`${r.id} ${p.join(',')} zemin ${field.groundAt(p[0]!, p[1]!).toFixed(1)} eğim ${grade.toFixed(2)}`);
    });
    expect(lost).toEqual([]);
  });
  it('asma köprüler kule kenarlarına değer', () => {
    expect(BRIDGES.filter((b) => b.kind === 'rope').map((b) => b.id)).toEqual(ROPE_LINKS.map(([a, b]) => `${a}__${b}`));
    for (const b of BRIDGES) for (const e of [b.a, b.b]) expect(Math.abs(field.groundAt(e[0], e[2]) - e[1]), b.id).toBeLessThan(1.5);
  });
});

describe('hava akımları', () => {
  const out = { x: 0, y: 0, z: 0 };
  it('dişlerde yoğundur, üç gök yolu bölgeleri bağlar', () => {
    expect(CURRENTS.filter((c) => c.sky)).toHaveLength(3); expect(CURRENTS.filter((c) => c.id.startsWith('teeth')).length).toBeGreaterThanOrEqual(3);
    for (const c of CURRENTS.filter((q) => q.sky)) { const [a, b] = [c.path[0]!, c.path.at(-1)!]; expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(500); }
  });
  it('yol boyunca taşır, arazinin üstünden geçer', () => {
    for (const c of CURRENTS) c.path.slice(1, -1).forEach(([x, y, z], i) => { expect(currentAt(x, y, z, out)).toBeGreaterThan(0.8); const [a, b] = [c.path[i]!, c.path[i + 2]!]; expect(out.x * (b[0] - a[0]) + out.y * (b[1] - a[1]) + out.z * (b[2] - a[2]), c.id).toBeGreaterThan(0); expect(y - field.heightAt(x, z), c.id).toBeGreaterThan(8); });
    expect(currentAt(0, 40, 560, out)).toBe(0);
  });
  it('kenarda içeri iter', () => { for (const s of [-1, 1]) { currentAt(s * EDGE_WIND.outer, 40, 0, out); expect(out.x * s).toBeLessThan(-20); currentAt(0, 40, s * EDGE_WIND.outer, out); expect(out.z * s).toBeLessThan(-20); } });
});

describe('tohum', () => {
  it('aynı tohum aynı dünyayı verir, başka tohum vermez', () => {
    const small = { macro: 257, fine: 513 }, bytes = (seed: number): string => { const w = buildWorld(seed, small); return JSON.stringify([Array.from(w.fine.d), w.roads, w.bridges]); }; const first = bytes(7);
    expect(bytes(7) === first).toBe(true); expect(bytes(8) === first).toBe(false);
  }, 120_000);
  it('dosyalar ve yerleşim aynı tohumdandır', async () => { for (const f of FILES) expect((await unpack(readData(f))).head.seed).toBe(generated.seed); });
});
