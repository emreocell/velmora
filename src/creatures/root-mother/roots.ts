import * as T from 'three';
import type { GameContext, Solid } from '../../contracts';
import { Instances } from '../koruyucu/effects';

const AROUND = 9, ALONG = 14;
/** Yerden çıkan kökler: [dal başına: yan, eğilme, kalınlık, boy, yön]; büyüğü ortada. */
const TUSKS: readonly (readonly (readonly [number, number, number, number, number])[])[] = [
  [[0, 0.42, 0.105, 1, 0], [0.13, 0.36, 0.06, 0.6, 2.2], [0.12, 0.3, 0.05, 0.45, 4.3]],
  [[0, 0.3, 0.12, 1, 0], [0.12, 0.5, 0.075, 0.76, 0.7]],
  [[0, 0.55, 0.085, 1, 0], [0.1, 0.5, 0.07, 0.82, 1.3], [0.14, 0.45, 0.055, 0.55, 3.4], [0.1, 0.4, 0.045, 0.4, 5]],
];
const THORNS = 7, BARK = { u: 0.125, v: 0.55 };

/** Boyu 1 olan, ucuna doğru kıvrılıp sivrilen dikenli kök kümesi; kabuk dokusu sarılı. */
export function tusk(kind: number): T.BufferGeometry {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [], c = new T.Vector3(), side = new T.Vector3(), out = new T.Vector3(), n = new T.Vector3();
  const spine = (k: number, bend: number, size: number, yaw: number, off: number, to: T.Vector3): T.Vector3 => {
    const lean = bend * k * k * size, wave = 0.03 * Math.sin(k * 7 + kind + yaw) * size;
    return to.set(Math.sin(yaw) * (off + lean) + Math.cos(yaw) * wave, Math.sin(k * 1.35) / Math.sin(1.35) * size, Math.cos(yaw) * (off + lean) - Math.sin(yaw) * wave);
  };
  const tube = (place: (k: number, to: T.Vector3) => T.Vector3, fat: (k: number) => number, rings: number, sides: number, u0: number, dark: number): void => {
    const first = at.length / 3, tan = new T.Vector3();
    for (let j = 0; j <= rings; j++) {
      const k = j / rings;
      place(k, c); place(Math.min(1, k + 0.02), tan).sub(place(Math.max(0, k - 0.02), out)).normalize();
      side.set(1, 0, 0).addScaledVector(tan, -tan.x).normalize(); out.crossVectors(tan, side);
      for (let i = 0; i <= sides; i++) {
        const a = i / sides * Math.PI * 2, ridge = 1 + 0.16 * Math.sin(a * 3 + k * 5 + kind) + 0.08 * Math.sin(a * 5 - k * 9), r = fat(k) * ridge;
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a));
        at.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r); normal.push(n.x, n.y + 0.12, n.z); uv.push(u0 + BARK.u * i / sides, BARK.v * k * 1.6);
        const shade = dark + 0.2 * k ** 0.7; color.push(shade, shade * 0.93, shade * 0.86);
        if (i && j) { const w = sides + 1, p = first + (j - 1) * w + i, q = first + j * w + i; index.push(p - 1, p, q, p - 1, q, q - 1); }
      }
    }
  };
  TUSKS[kind]!.forEach(([off, bend, fat, size, yaw], b) => {
    const at0 = (k: number, to: T.Vector3): T.Vector3 => spine(k, bend, size, yaw, off, to);
    tube(at0, (k) => fat * (1 - k) ** 0.8 * (1 + 0.5 * (1 - k) ** 6), ALONG, AROUND, (b * 0.13 + kind * 0.04) % 0.34, 0.34);
    for (let t = 0; t < (b ? 0 : THORNS); t++) {
      const k = 0.14 + 0.1 * t, a = t * 2.4, base = at0(k, new T.Vector3()), len = 0.115 * (1.1 - k), dir = new T.Vector3(Math.sin(a), 0.65, Math.cos(a)).normalize(), root = fat * (1 - k) ** 0.8 * 0.7;
      tube((u, to) => to.copy(base).addScaledVector(dir, root + len * u), (u) => 0.02 * (1 - u), 3, 5, 0.02, 0.2);
    }
  });
  const g = new T.BufferGeometry().setIndex(index);
  for (const [name, data, size] of [['position', at, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]] as const) g.setAttribute(name, new T.Float32BufferAttribute(data, size));
  g.normalizeNormals();
  return g;
}

/** Atlastaki kitap: deri, sırt, sayfa. [u0, v0, u1, v1] */
const LEATHER = [0.76, 0.695, 0.805, 0.74], PAPER = [0.755, 0.57, 0.805, 0.68], SPINE = [0.5, 0.565, 0.53, 0.62];
/** Fırlatılan kalın cilt; +z yönünde uçar. */
export function book(): T.BufferGeometry {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  const slab = (w: number, h: number, d: number, x: number, y: number, paint: readonly number[], shade: number): void => {
    const g = new T.BoxGeometry(w, h, d, 1, 1, 1), first = at.length / 3, p = g.getAttribute('position'), n = g.getAttribute('normal'), t = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      at.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i)); normal.push(n.getX(i) + p.getX(i) / w * 0.5, n.getY(i) + p.getY(i) / h * 0.3, n.getZ(i) + p.getZ(i) / d * 0.5);
      uv.push(paint[0]! + (paint[2]! - paint[0]!) * t.getX(i), paint[1]! + (paint[3]! - paint[1]!) * t.getY(i)); color.push(shade, shade, shade);
    }
    for (const i of g.index!.array) index.push(first + i);
    g.dispose();
  };
  slab(0.96, 0.2, 1.24, 0.02, 0, PAPER, 0.5);
  slab(1.06, 0.05, 1.34, 0, 0.13, LEATHER, 0.85);
  slab(1.06, 0.05, 1.34, 0, -0.13, LEATHER, 0.85);
  slab(0.07, 0.3, 1.34, -0.53, 0, SPINE, 0.5);
  const g = new T.BufferGeometry().setIndex(index);
  for (const [name, data, size] of [['position', at, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]] as const) g.setAttribute(name, new T.Float32BufferAttribute(data, size));
  g.normalizeNormals();
  return g;
}

interface Wall { solid: Solid; room: number; y: number; yaw: number; delay: number; age: number; life: number; size: number; tall: number; lean: number }
const ROOMS = 3, PARTS = 4, CLUMPS = 3, AWAY = { from: 7.5, step: 3.66, clump: 1.2 }, SUNK = -1e5;
const TIME = { rise: 0.55, sink: 1.1, wave: 0.07 }, HIGH = 6.1, BODY = 4.6, OVER = 0.06, RATTLE = 0.05;

/** Salonu üç odaya bölen kök duvarlar. Yükselince katıdır, inince iz bırakmaz. */
export class Walls {
  readonly list: Wall[] = [];
  private readonly meshes: Instances<T.Material>[];
  private clock = 0;
  constructor(private readonly ctx: GameContext, shapes: readonly T.BufferGeometry[], paint: () => T.Material, private readonly risen: (x: number, z: number) => void) {
    this.meshes = shapes.map((g) => { const m = new Instances<T.Material>(ctx.scene, g, ROOMS * PARTS * CLUMPS, 1, paint()); m.castShadow = m.receiveShadow = true; return m; });
  }
  /** Yerler bir kez ölçülür; sütuna denk gelen salkım atlanır. */
  build(cx: number, cz: number, facing: number, blocked: (x: number, z: number) => boolean): void {
    if (this.list.length) return;
    for (let room = 0; room < ROOMS; room++) for (let j = 0; j < PARTS; j++) for (let c = 0; c < CLUMPS; c++) {
      const a = facing + room * Math.PI * 2 / ROOMS + Math.PI / 3, r = AWAY.from + j * AWAY.step + (c - 1) * AWAY.clump, off = 0.35 * Math.sin(j * 5 + c * 3 + room), x = cx - Math.sin(a) * r + Math.cos(a) * off, z = cz - Math.cos(a) * r - Math.sin(a) * off;
      if (blocked(x, z)) continue;
      const solid: Solid = { x, z, yaw: a, halfX: 0.96, halfZ: 0.663, bottom: SUNK, top: SUNK };
      this.ctx.solids.add(solid);
      this.list.push({ solid, room, y: this.ctx.terrain.heightAt(x, z), yaw: a + 0.5 * Math.sin(c * 4 + j), delay: (j * CLUMPS + c) * TIME.wave, age: -1, life: 0, size: 0.82 + 0.3 * Math.abs(Math.sin(j * 2.7 + c * 1.9 + room)), tall: 0, lean: 0.12 * Math.sin(j + c * 2.3) });
    }
  }
  raise(room: number, life: number): void { for (const w of this.list) if (w.room === room) { if (w.age < 0) w.age = 0; w.life = w.age + life + w.delay; } }
  hush(): void { for (const w of this.list) if (w.age >= 0) w.life = Math.min(w.life, w.age); }
  update(dt: number): void {
    this.clock += dt;
    for (const m of this.meshes) m.clearInstances();
    this.list.forEach((w, i) => {
      if (w.age < 0) return;
      const before = w.age - w.delay;
      w.age += dt;
      const t = w.age - w.delay;
      if (before < TIME.rise * 0.4 && t >= TIME.rise * 0.4) this.risen(w.solid.x, w.solid.z);
      if (w.age > w.life + TIME.sink) { w.age = -1; w.tall = 0; } else w.tall = T.MathUtils.smoothstep(t, 0, TIME.rise) * (1 + OVER * Math.sin(Math.min(1, Math.max(0, t - TIME.rise) / 0.4) * Math.PI)) * (1 - T.MathUtils.smoothstep(w.age, w.life, w.life + TIME.sink));
      const up = w.tall > 0.45, { solid } = w, s = w.size;
      solid.bottom = up ? w.y - 1 : SUNK; solid.top = up ? w.y + BODY * s : SUNK;
      if (w.tall <= 0) return;
      const shake = w.tall < 1 ? RATTLE * Math.sin(this.clock * 40 + i) : 0;
      this.meshes[i % this.meshes.length]!.addAt(solid.x + shake, w.y - 0.3 - (1 - w.tall) * HIGH * s, solid.z, s, s, s, 0xffffff, w.lean, w.yaw, shake, 'YXZ');
    });
  }
  clear(): void { for (const w of this.list) { w.age = -1; w.tall = 0; w.solid.bottom = w.solid.top = SUNK; } for (const m of this.meshes) m.clearInstances(); }
  dispose(): void { for (const w of this.list) this.ctx.solids.remove(w.solid); this.list.length = 0; for (const m of this.meshes) m.dispose(); }
}
