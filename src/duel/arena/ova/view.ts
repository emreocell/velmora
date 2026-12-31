/** Başak Ovası'nın görüntüsü: tarla, anıt taşlar ve kanadı kırık değirmen. */
import { Euler, type Mesh, Quaternion, Vector3 } from 'three';
import type { Rng } from '../../../contracts';
import { noise2 } from '../../../core/noise';
import { createRng } from '../../../core/rng';
import { Field } from '../../../world/vegetation/field';
import { landView } from '../land';
import { Masonry } from '../masonry';
import type { Look } from '../stage';
import { STANDS } from './field';
import { MILL, ovaLand, ovaMaps } from './ground';

const SEED = 733;
/** Kule: taban ve üst yarıçapı, boyu, sıra yüksekliği, duvarın yarı kalınlığı, taş eni. */
const TOWER = { r: 4.1, top: 2.9, tall: 11.5, row: 0.46, thick: 0.32, long: 0.95 };
/** Kapının ve pencerelerin açısı (radyan), alt ve üst sınırı, yarı eni. */
const DOOR = Math.PI * 0.25, HOLES = [[DOOR, -1, 2.5, 0.72], [DOOR + 0.5, 5.2, 6.7, 0.42], [DOOR - 1.7, 4, 5.4, 0.4]] as const;
/** Kanat: mil yüksekliği, boyu, yarı eni ve ayakta kalan payları. */
const SAIL = { high: 9.6, long: 7.6, wide: 0.95, out: 4.15, left: [1, 0.82, 0.32, 0] };
const at = new Vector3(), half = new Vector3(), turn = new Quaternion(), roll = new Quaternion(), e = new Euler();

/** Kulenin `a` yönünde ayakta kalan boyu: arka yanı çökmüştür. */
const standing = (a: number): number => TOWER.tall * (0.72 + 0.28 * Math.cos(a - DOOR)) + noise2(Math.cos(a) * 2.6, Math.sin(a) * 2.6, SEED) * 1.7;
function tower(out: Masonry, rng: Rng, y: number): void {
  const rows = Math.round(TOWER.tall / TOWER.row); for (let j = 0; j < rows + 2; j++) {
    const h = (j + 0.5) * TOWER.row, r = TOWER.r + (TOWER.top - TOWER.r) * Math.min(1, h / TOWER.tall), n = Math.round((r * Math.PI * 2) / TOWER.long), shift = rng.next();
    for (let i = 0; i < n; i++) {
      const a = ((i + shift) / n) * Math.PI * 2; if (h > standing(a) || HOLES.some(([b, low, high, wide]) => h > low && h < high && Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * r < wide)) continue;
      out.block(at.set(MILL.x + Math.cos(a) * r, y + h - 0.4, MILL.z + Math.sin(a) * r), half.set(((r + TOWER.thick * 0.7) * Math.PI) / n, TOWER.row / 2 - 0.008, TOWER.thick + rng.range(-0.03, 0.05)), turn.setFromEuler(e.set(0, Math.PI / 2 - a, 0)), 0.06, 0.045);
    }
  }
}
/** Kapının üstünde duran mil ve kafes kanatlar; biri yere düşmüş. */
function sails(out: Masonry, rng: Rng, y: number): void {
  const c = Math.cos(DOOR), s = Math.sin(DOOR), face = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2 - DOOR, 0)), hub = new Vector3(MILL.x + c * SAIL.out, y + SAIL.high - 0.4, MILL.z + s * SAIL.out);
  out.block(at.set(MILL.x + c * 2.4, hub.y, MILL.z + s * 2.4), half.set(0.2, 0.2, 2.3), face, 0.05, 0.02);
  const arm = (root: Vector3, whole: Quaternion, left: number): void => {
    const put = (u: number, v: number, hu: number, hv: number, thin: number): void => { out.block(at.set(u, v, 0).applyQuaternion(whole).add(root), half.set(hu, hv, thin), whole, 0.02, 0.015); }, long = SAIL.long * left;
    put(0, long / 2, 0.11, long / 2, 0.09); if (left < 0.4) return; put(SAIL.wide * 1.7, long / 2 + 0.6, 0.05, long / 2 - 0.6, 0.05);
    for (let v = 1.3; v < long; v += 0.55) if (rng.next() > 0.12) put(SAIL.wide * 0.85, v, SAIL.wide * 0.88, 0.045, 0.04); put(SAIL.wide * 0.85, long / 2 + 0.6, 0.035, long / 2 - 0.6, 0.04);
  };
  SAIL.left.forEach((left, i) => { if (left > 0) arm(hub, face.clone().multiply(roll.setFromEuler(e.set(0, 0, 0.35 + (i * Math.PI) / 2))), left); });
  arm(new Vector3(MILL.x + c * 7.4 - s * 3.6, y + 0.12, MILL.z + s * 7.4 + c * 3.6), new Quaternion().setFromEuler(new Euler(Math.PI / 2 - 0.05, 0, 2.2)), 0.9);
}

const land = ovaLand();
function stones(): Mesh {
  const rng = createRng(SEED), out = new Masonry(rng, { stone: ['#b9ab98', '#a89c94', '#c4b397', '#9d9496'], moss: 0.85 }, (x, z) => land.heightAt(x, z)); out.stands(STANDS);
  for (const s of STANDS) out.rubble(s.x, s.z, 2.6, 3, [0.1, 0.3]); return out.mesh('anıt taşlar');
}
function mill(): Mesh[] {
  const rng = createRng(SEED + 1), ground = (x: number, z: number): number => land.heightAt(x, z), y = ground(MILL.x, MILL.z), stone = new Masonry(rng, { stone: ['#d3c1a0', '#c2ae90', '#b7a392', '#cbb68b'], moss: 0.55 }, ground), wood = new Masonry(rng, { stone: ['#7b5a3e', '#8c6a48', '#6a4d3a'], moss: 0 }, ground);
  tower(stone, rng, y); stone.rubble(MILL.x - Math.cos(DOOR) * 5, MILL.z - Math.sin(DOOR) * 5, 3.4, 26, [0.18, 0.52]); sails(wood, rng, y); return [stone.mesh('yıkık değirmen'), wood.mesh('değirmen kanatları')];
}

export const look: Look = {
  shade: 0.34, dust: { sky: '#e6b8c8', ground: '#d09a5c', power: 1.45 },
  maps: ({ ground }) => ovaMaps(ground), bare: () => false,
  build: ({ ctx, plan, maps }) => [landView(plan.ground, maps, Field.range(ctx.quality)), stones(), ...mill()],
};
