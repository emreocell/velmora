/** Gök Adaları'nın görüntüsü: adalar, bulut denizi, kırık köprü ve taş kalıntılar. */
import { Color, type Mesh, Quaternion, Vector2, Vector3 } from 'three';
import { createRng } from '../../../core/rng';
import { paintUniforms } from '../../../render';
import { Field } from '../../../world/vegetation/field';
import type { Isle } from '../isles';
import { farView } from '../land';
import { Masonry } from '../masonry';
import { JOINT, Slabs } from '../slabs';
import type { Terrain } from '../../../contracts';
import type { Look } from '../stage';
import { cloudFalls, cloudSea, drafts, type Fall } from './clouds';
import { BRIDGE, SKY, STANDS } from './field';
import { COURT } from './ground';
import { rock, type Rock } from './rock';

const SEED = 611;
/** Denizin eritmeye başladığı düzey, bulutun yüzünden bu kadar aşağıda, m. */
const MELT = 7, WIDE = 6000;
/** Uzakta süzülen adalar: açı (derece), uzaklık, yükseklik, yarıçap. */
const AFAR = ([[8, 96, 24, 9], [41, 150, 40, 15], [78, 108, 9, 8], [112, 190, 52, 20], [150, 118, 30, 10], [183, 230, 24, 18], [214, 104, 14, 7], [240, 170, 58, 13], [268, 128, 22, 11], [303, 210, 34, 22], [334, 116, 44, 8]] as const)
  .map(([a, d, y, r], i): Isle => ({ x: Math.cos((a * Math.PI) / 180) * d, z: Math.sin((a * Math.PI) / 180) * d, y, r, deep: r * 1.5, seed: i * 1.7 }));
const ISLES = SKY.isles, FALLS: Fall[] = [[0, 2.35, 5.5], [0, 2.35 + Math.PI, 5.5], [1, 5.6, 3.2], [2, 5.6, 3.2], [3, 1.9, 3], [4, 1.9, 3], [7, 0.4, 2.4], [8, 0.4, 2.4]].map(([i, angle, wide]) => ({ isle: ISLES[i!]!, angle: angle!, wide: wide! }));

/** Kırık köprünün taşları: tabliye, korkuluk dikmeleri, alttaki yarım kemer. */
function ruin(land: Terrain): Mesh {
  const rng = createRng(SEED), out = new Masonry(rng, { stone: ['#d9c7a2', '#c6b295', '#bba79a', '#cdb88f', '#a99fa6'], moss: 0.75 }, (x, z) => land.heightAt(x, z)), { yaw, half, thick, y, stubs } = BRIDGE, c = Math.cos(yaw), s = Math.sin(yaw), side = new Vector3(s, 0, c);
  out.stands(STANDS);
  for (const way of [1, -1]) for (const [a, b] of stubs) {
    const broken = a < 15 ? b : a, solid = a < 15 ? a : b, point = (u: number, v: number, h: number): Vector3 => new Vector3((c * u + s * v) * way, h, (-s * u + c * v) * way);
    out.courses((c * (a + b)) / 2 * way, y - thick, (-s * (a + b)) / 2 * way, yaw, (b - a) / 2, half, () => thick, thick / 2, 1.05);
    // Alttaki kemer, kırıldığı yere dek.
    const reach = 5.4 * Math.sign(broken - solid), left = Math.abs(broken - solid) / Math.abs(reach); for (const v of [-half * 0.62, half * 0.62]) out.rib(Array.from({ length: 8 }, (_, k) => { const t = (k / 7) * Math.min(1, left * 1.12); return point(solid + reach * t, v, y - thick - 2.6 * (1 - t) ** 2 - 0.25); }), 0.42, 0.34, side);
    for (const v of [-half + 0.16, half - 0.16]) for (let u = Math.min(a, b) + 0.3; u < Math.max(a, b) - 0.2; u += 1.25) if (rng.next() > 0.24) { const p = point(u, v, y); out.turned(p, WHOLE, [[0, 0.17, 0.8], [0.08, 0.17, 0.2], [0.14, 0.1, 0.8], [0.34, 0.14, 0.1], [0.52, 0.09, 0.7], [0.6, 0.15, 0.2], [0.72, 0.16, 0.4], [0.74, 0, 0.4]], 0); }
  }
  for (const [x, z] of [[-9.6, 6.4], [9.6, -6.4], [7.4, 8.2], [-7.4, -8.2]] as const) out.rubble(x, z, 1.4, 6, [0.12, 0.36]);
  return out.mesh('köprü ve kalıntılar');
}
const WHOLE = new Quaternion();
const PALE = ['#cbbd9c', '#d6c8a4', '#b8ab98', '#c0ae8b', '#aaa6a4'].map((c) => new Color(c)), BLUE = ['#6f8fa6', '#86a7ae', '#5f7a98'].map((c) => new Color(c));
/** Döşemenin halkaları: derinlikleri, m. Beşincisi mavi çini kuşaktır; kıyıya doğru taş eksilir. */
const RINGS = [1.1, 0.95, 1.05, 0.9, 0.5, 1.15, 1, 1.1, 1.05], SASH = 4;

/** Orta adanın rüzgâr gülü: halka halka aşınmış taş. */
function floor(land: Terrain): Mesh {
  const rng = createRng(SEED + 2), out = new Slabs(rng, { seed: SEED, damp: () => 0.12, ground: (x, z) => land.heightAt(x, z) + 0.03 }), polar = (r: number, a: number): Vector2 => new Vector2(Math.cos(a) * r, Math.sin(a) * r);
  out.slab(Array.from({ length: 12 }, (_, i) => polar(0.62, (i / 12) * Math.PI * 2)), BLUE[1]!);
  let inner = 0.66; RINGS.forEach((deep, k) => {
    const outer = inner + deep, n = Math.max(8, Math.round((outer * Math.PI * 2) / (k === SASH ? 0.8 : 1.45))), turn = rng.next(); for (let i = 0; i < n; i++) {
      if (rng.next() < Math.max(0.03, (outer - COURT * 0.62) / (COURT * 0.55))) continue; const a = ((i + turn) / n) * Math.PI * 2 + JOINT / outer, b = ((i + 1 + turn) / n) * Math.PI * 2 - JOINT / outer, mid = (a + b) / 2;
      out.slab([polar(inner + JOINT, a), polar(inner + JOINT, b), polar(outer - JOINT, b), polar(outer - JOINT, mid), polar(outer - JOINT, a)].reverse(), (k === SASH || (k < SASH && Math.abs(((mid / (Math.PI / 4)) % 1) - 0.5) > 0.42) ? BLUE : PALE)[Math.floor(rng.next() * 3)]!);
    } inner = outer;
  });
  return out.mesh('rüzgâr gülü döşeme');
}
const seaBefore = { sea: paintUniforms.uCloudSea.value.clone(), top: 0 };
let built: Rock | null = null;

export const look: Look = {
  shade: 0.22, dust: { sky: '#c9d3ea', ground: '#b59a86', power: 1.3 },
  bare: () => false,
  build: ({ ctx, plan, land, islands }) => {
    const { uCloudSea, uCloudTop } = paintUniforms, rng = createRng(SEED + 1), level = SKY.cloud; seaBefore.sea.copy(uCloudSea.value); seaBefore.top = uCloudTop.value; uCloudSea.value.set(0, 0, WIDE, WIDE); uCloudTop.value = level - MELT;
    built = rock(ISLES, AFAR, islands!, Field.range(ctx.quality), rng); return [farView(plan.ground, land), ...built.meshes, cloudSea(level), cloudFalls(FALLS, level, rng), ...drafts(SKY.winds, rng), floor(plan.surface), ruin(plan.surface)];
  },
  dispose: () => { built?.dispose(); built = null; paintUniforms.uCloudSea.value.copy(seaBefore.sea); paintUniforms.uCloudTop.value = seaBefore.top; },
};
