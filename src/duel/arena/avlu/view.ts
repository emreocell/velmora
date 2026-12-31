/** Yıkık Avlu'nun görüntüsü: aşınmış döşeme, kuru havuz, sütunlar ve çökmüş kubbenin kaburgaları. */
import { Color, type Mesh, Vector2, Vector3 } from 'three';
import { createRng } from '../../../core/rng';
import type { Rng } from '../../../contracts';
import { Field } from '../../../world/vegetation/field';
import { landView } from '../land';
import { Masonry } from '../masonry';
import { JOINT, Slabs } from '../slabs';
import type { Look } from '../stage';
import { AVLU, POOL, STANDS } from './field';
import { avluMaps, broken, COURT, under } from './ground';

const SEED = 907;
const FLAG = ['#b9b09a', '#c6bda4', '#a8a498', '#9f9a92', '#b5a888', '#aeb09c'].map((c) => new Color(c)), DARK = ['#77757f', '#6d7680', '#817b88'].map((c) => new Color(c)), GLAZE = ['#5d8a8c', '#6f9a94', '#4f7488', '#8aa58e', '#b79a5c'].map((c) => new Color(c));
const TILE = { rows: [0.95, 1.2, 0.8, 1.35, 1.05], long: 1.55 }, POOL_ROWS = [0.55, 0.62, 0.5, 0.58];
/** Kubbe: sütunların halkası, omuzu, kaburga sayısı, tepedeki göz. */
const DOME = { r: 29.4, foot: 10.4, crown: 27, eye: 6.5, ribs: 14, steps: 26 };
/** Her kaburganın ayakta kalan payı; kuzey ve güneybatı bütünüyle çökmüştür. */
const LEFT = [0.2, 1, 0.42, 0.66, 0.3, 0.5, 0.14, 1, 0.36, 0.58, 0.12, 0.8, 0.16, 0.45];
const pick = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng.next() * from.length)]!;
const polar = (r: number, a: number): Vector2 => new Vector2(Math.cos(a) * r, Math.sin(a) * r);

/** Havuzun halka halka çinisi, dudağı ve çevresinde kaydırmalı döşeme. */
function floor(): Mesh {
  const rng = createRng(SEED), out = new Slabs(rng, { seed: SEED, damp: (x, z) => 0.05 + Math.max(0, Math.hypot(x, z) - 14) * 0.028, ground: AVLU.heightAt });
  let inner = 0.5; out.slab(Array.from({ length: 10 }, (_, i) => polar(inner, -(i / 10) * Math.PI * 2)).reverse(), GLAZE[4]!);
  for (let k = 0; inner < POOL.out - 0.1; k++) {
    const outer = Math.min(POOL.out, inner + POOL_ROWS[k % POOL_ROWS.length]!), n = Math.max(8, Math.round((outer * Math.PI * 2) / (inner > POOL.slope - 0.4 ? 1.25 : 0.72))), turn = rng.next();
    for (let i = 0; i < n; i++) { if (rng.next() < 0.06 && inner < POOL.floor) continue; const a = ((i + turn) / n) * Math.PI * 2 + JOINT / outer, b = ((i + 1 + turn) / n) * Math.PI * 2 - JOINT / outer, lip = inner > POOL.slope - 0.3; out.slab([polar(inner + JOINT, a), polar(outer - JOINT, a), polar(outer - JOINT, b), polar(inner + JOINT, b)], pick(rng, lip ? FLAG : rng.next() < (k % 3 === 1 ? 0.85 : 0.35) ? GLAZE : DARK)); }
    inner = outer;
  }
  const edge = COURT.stone; for (let z = -edge, j = 0; z < edge; j++) {
    const deep = TILE.rows[j % TILE.rows.length]!; for (let x = -edge - rng.range(0, 1.4); x < edge;) {
      const wide = TILE.long * rng.range(0.6, 1.25), x0 = x + JOINT, x1 = x + wide - JOINT, z0 = z + JOINT, z1 = z + deep - JOINT, u = x + wide / 2, v = z + deep / 2, r = Math.hypot(u, v); x += wide;
      if (r > edge - 0.2 + rng.range(-0.8, 0.4) || broken(u, v)) continue;
      const near = Math.min(...[[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => Math.hypot(a!, b!))); if (r < POOL.out) continue;
      // Havuza değen taş, dudağın yayına göre kesilir.
      const cut = (a: number, b: number): Vector2 => { const d = Math.hypot(a, b), k = d < POOL.out + JOINT ? (POOL.out + JOINT) / d : 1; return new Vector2(a * k, b * k); };
      out.slab(near < POOL.out ? [cut(x0, z0), cut(x0, z1), cut(x1, z1), cut(x1, z0)].reverse() : [new Vector2(x0, z0), new Vector2(x1, z0), new Vector2(x1, z1), new Vector2(x0, z1)], pick(rng, rng.next() < 0.24 ? DARK : FLAG));
    }
    z += deep;
  }
  return out.mesh('avlu döşemesi');
}

function ruin(): Mesh {
  const rng = createRng(SEED + 1), out = new Masonry(rng, { stone: ['#c3b595', '#b3a78f', '#cdbf9d', '#a49b8f', '#b8a27c', '#aeb098'], moss: 0.9 }, AVLU.heightAt), up = new Vector3(), side = new Vector3();
  out.stands(STANDS);
  for (let i = 0; i < DOME.ribs; i++) {
    const a = ((i + 0.5) / DOME.ribs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), left = LEFT[i]!; out.column(c * DOME.r, 0, s * DOME.r, 1.15, left < 0.2 ? DOME.foot * (0.35 + left * 2) : DOME.foot, left >= 0.2);
    if (left >= 0.2) {
      const path: Vector3[] = []; for (let k = 0; k <= DOME.steps * left; k++) { const t = (k / DOME.steps) * (Math.PI / 2) * (1 - DOME.eye / DOME.r * 0.75); path.push(new Vector3(c * DOME.r * Math.cos(t), DOME.foot + (DOME.crown - DOME.foot) * Math.sin(t), s * DOME.r * Math.cos(t))); }
      out.rib(path, 0.78, 0.6, side.set(-s, 0, c));
    }
    out.rubble(c * (DOME.r - 1.6), s * (DOME.r - 1.6), 2.6, left < 0.4 ? 9 : 4, [0.18, 0.62]);
  }
  // Kubbenin gözünden kalan iki yay, ayakta duran iki kaburgayı bağlar.
  for (const at of [1, 7]) { const mid = ((at + 0.5) / DOME.ribs) * Math.PI * 2, t = (Math.PI / 2) * (1 - DOME.eye / DOME.r * 0.75), r = DOME.r * Math.cos(t), y = DOME.foot + (DOME.crown - DOME.foot) * Math.sin(t); out.rib(Array.from({ length: 9 }, (_, k) => { const a = mid + (k / 8 - 0.42) * 1.5; return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r); }), 0.6, 0.62, up.set(0, 1, 0)); }
  for (const [x, z] of [[-13.5, 1.5], [13.5, -1.5], [2.5, 13.6], [-2.5, -13.6]] as const) out.rubble(x, z, 0.9, 3, [0.08, 0.16]);
  return out.mesh('avlu yıkıntısı');
}

export const look: Look = {
  shade: 0.3, dust: { sky: '#b9d3c4', ground: '#9a8a58', power: 1.35 },
  maps: ({ ground }) => avluMaps(ground), bare: (x, z) => Math.hypot(x, z) < COURT.stone && !broken(x, z),
  build: ({ ctx, plan, maps }) => [landView(plan.ground, maps, Field.range(ctx.quality), under), floor(), ruin()],
};
