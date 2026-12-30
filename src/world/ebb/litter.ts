/** Denizin ardında kalanlar: yan yatmış tekneler, yosunlu ayaklar, taşlar, deniz çayırı, kırık şişeler. İlk çekilişte kurulur, deniz dönünce gizlenir. */
import { type BufferGeometry, DoubleSide, Euler, Group, InstancedMesh, type Material, Matrix4, Mesh, type MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { GameContext, Rng, Solid } from '../../contracts';
import { paintMaterial, toPaint } from '../../render/paintMaterial';
import type { Placed } from '../settlements';
import { bedAt, gullyAt } from './bed';
import { lampLit } from './lamp';
import { brokenBottle, post, seagrass, shards, starfish, stone } from './shapes';

type Ground = (x: number, z: number) => number;
/** Kumda kalmış nesneler: model, x, z, yön°, yatma°, öne eğim°, boy, gömülme. */
const LEFT: readonly (readonly [part: string, x: number, z: number, yaw: number, roll: number, pitch: number, size: number, sunk: number])[] = [
  ['bolge/mirrorcove/tekne-3', 681, 291, 205, 27, 4, 1.7, 0.35], ['bolge/mirrorcove/tekne-1', 701, 346, 70, -31, -3, 1.6, 0.3], ['bolge/mirrorcove/tekne-2', 779, 296, 320, 24, 6, 1.75, 0.45], ['bolge/mirrorcove/tekne-3', 742, 402, 150, -25, 3, 1.6, 0.4], ['bolge/mirrorcove/tekne-1', 672, 382, 25, 33, 0, 1.45, 0.3],
  ['koy/sandik', 684.5, 296, 30, 14, 8, 1, 0.25], ['koy/sandik', 686.6, 294.4, 75, -28, 5, 0.85, 0.2], ['koy/sandik', 704.5, 341, 10, 22, -12, 0.95, 0.3], ['koy/sandik', 776, 301, 140, 9, 20, 1, 0.35], ['koy/sandik', 721, 377, 60, -16, 11, 0.9, 0.3], ['koy/sandik', 662, 322, 100, 18, 6, 0.9, 0.2],
  ['koy/fici', 698, 350, 0, 88, 20, 0.95, -0.2], ['koy/fici', 688, 288, 60, 78, 0, 0.9, -0.15], ['koy/fici', 783, 290, 120, 24, 12, 1, 0.3], ['koy/fici', 668, 341, 40, 84, 10, 0.9, -0.15],
  ['bolge/mirrorcove/ag', 685, 299, 60, 72, 0, 1.1, 0.1], ['bolge/mirrorcove/ag', 745, 397, 130, -68, 0, 1.2, 0.1],
];
/** Teknenin gövdesi oyuncuyu durdurur. */
const HULL = { wide: 0.8, long: 1.9, high: 1.05 };
/** Yüzen tekne: su kesimi (boyunun katı), doğrulmanın sürdüğü yükseliş (m), salınım (radyan). */
const DRAUGHT = 0.3, RIGHTED = 0.9, SWAY = 0.05;
interface Afloat { mesh: InstancedMesh; index: number; from: (typeof LEFT)[number]; low: number; local: Matrix4; solid: Solid }
/** İskele parçasının altındaki ayaklar, parçanın kendi ölçüsünde. */
const LEGS = [[-1.02, -2.9], [1.02, -2.9], [-1.02, 0], [1.02, 0], [-1.02, 2.9], [1.02, 2.9]] as const, LEG = 0.2, LEG_TOP = 0.75, LEG_ROOT = 0.5;
const STONES = 74, STONE_SOLID = 0.7, GRASS = { low: 260, mid: 900, high: 1700, ultra: 1700 } as const, BOTTLES = 46, SHARDS = 90, STARS = 26;
/** Serpilenlerin alanı; balinanın yatağı boş kalır. */
const AREA = { x0: 652, x1: 862, z0: 214, z1: 456 }, CLEAR = 21;
const RAD = Math.PI / 180;

export class Litter {
  readonly group = new Group();
  /** Dönen denizin kaldırdığı tekneler; öteki eşyadan ayrı gizlenir. */ readonly boats = new Group();
  private readonly afloat: Afloat[] = [];
  readonly solids: Solid[] = [];
  private readonly owned: (BufferGeometry | Material)[] = [];
  private readonly rng: Rng;

  constructor(private readonly ctx: GameContext, private readonly ground: Ground, private readonly jetties: readonly Placed[], private readonly keep: readonly { x: number; z: number; r: number }[]) { this.group.name = 'kuru yatak'; this.rng = ctx.rng.fork('ebb'); }

  async load(): Promise<void> {
    this.scatter(); this.legs();
    const parts = [...new Set(LEFT.map((l) => l[0]))], base = import.meta.env.BASE_URL, paints = new Map<string, Material>();
    await Promise.all(parts.map(async (part) => {
      const root = await this.ctx.loadModel(`${base}models/${part}.glb`), list = LEFT.filter((l) => l[0] === part), set = part.split('/').at(-2)!, boat = part.includes('tekne'); root.updateMatrixWorld(true);
      const hulls = !boat ? [] : list.map(([, x, z, yaw, , , size]): Solid => { const y = this.ground(x, z); return { x, z, yaw: yaw * RAD, halfX: HULL.wide * size, halfZ: HULL.long * size, bottom: y - 1, top: y + HULL.high * size }; }); this.solids.push(...hulls);
      root.traverse((node) => {
        if (!(node instanceof Mesh) || node.name.startsWith('col_') || node.name.startsWith('cloth_')) return;
        let paint = paints.get(set); if (!paint) { paints.set(set, paint = lampLit(toPaint(node.material as MeshStandardMaterial, { brush: 0.9, moss: 0.42 }))); this.owned.push(paint); }
        const mesh = this.add(node.geometry as BufferGeometry, paint, list.length, true, false); if (boat) { this.boats.add(mesh); mesh.frustumCulled = false; }
        list.forEach((from, i) => {
          const [, x, z, yaw, roll, pitch, size, sunk] = from, low = this.ground(x, z) - sunk; mesh.setMatrixAt(i, matrix(x, low, z, yaw * RAD, size, roll * RAD, pitch * RAD).multiply(node.matrixWorld));
          if (boat) this.afloat.push({ mesh, index: i, from, low, local: node.matrixWorld.clone(), solid: hulls[i]! });
        });
        done(mesh);
      });
    }));
  }

  /** Su yükseldikçe tekneler önce doğrulur, sonra yüzer. */
  float(sea: (x: number, z: number) => number, time: number): void {
    for (const { mesh, index, from: [, x, z, yaw, roll, pitch, size], low, local, solid } of this.afloat) {
      const rise = sea(x, z) - DRAUGHT * size - low, up = Math.min(1, Math.max(0, 1 + rise / RIGHTED)), lean = (1 - up * up * (3 - 2 * up)) * RAD, y = low + Math.max(0, rise), beat = time * 0.9 + x;
      mesh.setMatrixAt(index, matrix(x, y + Math.sin(beat) * 0.06 * up, z, yaw * RAD, size, roll * lean + Math.sin(beat * 0.8) * SWAY * up, pitch * lean + Math.sin(beat * 0.6 + 1) * SWAY * 0.5 * up).multiply(local)); mesh.instanceMatrix.needsUpdate = true;
      solid.bottom = y - 1; solid.top = y + HULL.high * size;
    }
  }

  /** Balinaya, taşınan yola ve teknelere değmeyen bir yer. */
  private spot(want: (x: number, z: number) => number): { x: number; z: number } {
    let x = 0, z = 0;
    for (let i = 0; i < 40; i++) {
      x = this.rng.range(AREA.x0, AREA.x1); z = this.rng.range(AREA.z0, AREA.z1);
      const y = this.ground(x, z); if (y > -0.9 || y < -7.2 || this.keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
      if (this.rng.next() < want(x, z)) break;
    }
    return { x, z };
  }

  private scatter(): void {
    const rng = this.rng, painted = lampLit(paintMaterial({ vertexColors: true, brush: 0.9 })), leaf = lampLit(paintMaterial({ vertexColors: true, side: DoubleSide, brush: 0.4, through: 0.35 })), glass = paintMaterial({ vertexColors: true, side: DoubleSide, brush: 0.2, rim: 1.6, through: 0.25 });
    this.owned.push(painted, leaf, glass);
    // Taşlar kıyıda ve yarığın ağzında kümelenir.
    const rocky = (x: number, z: number): number => { const edge = Math.max(0, this.ground(x, z) + 2.6) + Math.max(0, bedAt(x, z) - this.ground(x, z)); return 0.04 + 0.5 * edge + (Math.sin(x * 0.07) * Math.sin(z * 0.09 + 1) > 0.55 ? 0.5 : 0); };
    for (let kind = 0; kind < 3; kind++) {
      const mesh = this.add(stone(kind), painted, Math.floor(STONES / 3), true);
      for (let i = 0; i < mesh.count; i++) {
        const { x, z } = this.spot(rocky), size = 0.28 + rng.next() ** 2.4 * 1.5, y = this.ground(x, z); mesh.setMatrixAt(i, matrix(x, y - size * 0.12, z, rng.range(0, 6.3), size));
        if (size > STONE_SOLID) this.solids.push({ x, z, radius: size * 0.85, bottom: y - 1, top: y + size * 0.5 });
      }
      done(mesh);
    }
    const meadow = (x: number, z: number): number => { const k = Math.sin(x * 0.06 + Math.sin(z * 0.05) * 2) * Math.sin(z * 0.075 + 2); return k > 0.5 ? 1 : k > 0.36 ? 0.3 : 0.004; }, tufts = [seagrass(rng), seagrass(rng)], each = Math.floor(GRASS[this.ctx.quality] / 2);
    for (const g of tufts) { const mesh = this.add(g, leaf, each, false); for (let i = 0; i < each; i++) { const { x, z } = this.spot(meadow); mesh.setMatrixAt(i, matrix(x, this.ground(x, z), z, rng.range(-0.3, 0.3) + Math.sin(x * 0.05 + z * 0.04) * 0.6, rng.range(0.8, 1.5))); } done(mesh); }
    // Kırık şişeler balinanın çevresinde sıktır.
    const near = (x: number, z: number): number => Math.exp(-(((Math.hypot(x - 730, z - 322) - CLEAR) / 26) ** 2)) + 0.03, bottles = this.add(brokenBottle(), glass, BOTTLES, true), pieces = this.add(shards(rng), glass, SHARDS, false), stars = this.add(starfish(), painted, STARS, false);
    for (let i = 0; i < BOTTLES; i++) { const { x, z } = this.spot(near), size = rng.range(0.34, 0.6); bottles.setMatrixAt(i, matrix(x, this.ground(x, z) + size * 0.06, z, rng.range(0, 6.3), size, rng.range(1.1, 1.75), rng.range(-0.2, 0.2))); }
    for (let i = 0; i < SHARDS; i++) { const { x, z } = this.spot(near); pieces.setMatrixAt(i, matrix(x, this.ground(x, z), z, rng.range(0, 6.3), rng.range(0.6, 1.3))); }
    for (let i = 0; i < STARS; i++) { const { x, z } = this.spot((u, w) => (Math.abs(w - gullyAt(u)) < 9 ? 1 : 0.2)); stars.setMatrixAt(i, matrix(x, this.ground(x, z), z, rng.range(0, 6.3), rng.range(0.12, 0.24))); }
    done(bottles); done(pieces); done(stars);
  }

  private legs(): void {
    const paint = paintMaterial({ vertexColors: true, brush: 1, grain: 'along', moss: 0.2 }), mesh = this.add(post(), paint, this.jetties.length * LEGS.length, true); this.owned.push(paint);
    this.jetties.forEach((p, j) => LEGS.forEach(([u, w], k) => {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), a = u * p.scale[0], b = w * p.scale[2], x = p.x + a * c + b * s, z = p.z - a * s + b * c, low = this.ground(x, z) - LEG_ROOT, top = p.y + LEG_TOP * p.scale[1], r = LEG * (1 + 0.2 * Math.sin(j * 5 + k * 3));
      mesh.setMatrixAt(j * LEGS.length + k, new Matrix4().makeRotationY(j + k * 1.3).scale(new Vector3(r, top - low, r)).setPosition(x, low, z));
      this.solids.push({ x, z, radius: r * 1.2, bottom: low, top });
    }));
    done(mesh);
  }

  private add(g: BufferGeometry, m: Material, count: number, casts: boolean, own = true): InstancedMesh { const mesh = new InstancedMesh(g, m, count); mesh.castShadow = casts; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.group.add(mesh); if (own) this.owned.push(g); return mesh; }
  dispose(): void { for (const g of [this.group, this.boats]) { g.removeFromParent(); for (const o of g.children) (o as InstancedMesh).dispose(); } for (const o of this.owned) o.dispose(); }
}

const turn = new Quaternion(), angles = new Euler(), at = new Vector3(), size3 = new Vector3();
const matrix = (x: number, y: number, z: number, yaw: number, size: number, roll = 0, pitch = 0): Matrix4 => new Matrix4().compose(at.set(x, y, z), turn.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ')), size3.setScalar(size));
const done = (m: InstancedMesh): void => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); };
