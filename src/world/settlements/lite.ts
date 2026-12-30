/** Uzak görünüm için sadeleştirme: aynı küçük hücreye düşen, aynı yöne bakan köşeler birleşir; ezilen üçgenler atılır. */
import { BufferAttribute, BufferGeometry } from 'three';

/** Kumaşın asıldığı yerden uzaklığı köşe renginin dördüncü kanalında durur; bu kadar metre 1 sayılır. */
export const HANG = 4;
/** Hücre boyu, metre: pah ve taş ek yerleri bunun altında kalır. İpli parçada ip kalınlığının altındadır. */
const CELL = 0.17;
export const ROPE_CELL = 0.03;
const SPAN = 1024, HALF = SPAN / 2;

/** Yüzün en çok baktığı eksen: köşeler yalnız aynı yöne bakıyorsa birleşir, düz yüzler düz kalır. */
const side = (x: number, y: number, z: number): number => { const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); return a > b && a > c ? (x > 0 ? 0 : 1) : b > c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5; };

export function lite(source: BufferGeometry, size = CELL): BufferGeometry {
  const p = source.getAttribute('position'), n = source.getAttribute('normal'), ids = source.index!, first = new Map<number, number>(), to = new Uint32Array(p.count), keep: number[] = [];
  const cell = (v: number): number => Math.max(0, Math.min(SPAN - 1, Math.round(v / size) + HALF));
  for (let i = 0; i < p.count; i++) {
    const key = ((cell(p.getX(i)) * SPAN + cell(p.getY(i))) * SPAN + cell(p.getZ(i))) * 6 + side(n.getX(i), n.getY(i), n.getZ(i)); let at = first.get(key);
    if (at === undefined) { first.set(key, at = keep.length); keep.push(i); }
    to[i] = at;
  }
  const index: number[] = [];
  for (let i = 0; i < ids.count; i += 3) { const a = to[ids.getX(i)]!, b = to[ids.getX(i + 1)]!, c = to[ids.getX(i + 2)]!; if (a !== b && b !== c && a !== c) index.push(a, b, c); }
  const out = new BufferGeometry(); out.setIndex(index);
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const from = source.getAttribute(name), size = from.itemSize, data = new Float32Array(keep.length * size);
    keep.forEach((i, k) => { for (let c = 0; c < size; c++) data[k * size + c] = from.getComponent(i, c); });
    out.setAttribute(name, new BufferAttribute(data, size));
  }
  return out;
}
