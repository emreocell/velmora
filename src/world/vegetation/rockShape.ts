/** Kaya kalıpları: düzlemlerle yontulmuş taş, tabakalı diş, bazalt sütunları, yumuşak yığın. Birim yarıçap; tabanı -y. */
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../../contracts';

export type Mould = 'boulder' | 'crag' | 'columns' | 'mound';
const PLANES = 17, CREASE = 0.3;

const ball = (detail: number): BufferGeometry => mergeVertices(new IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'));
/** Küreyi yöne göre yarıçapla biçimler. */
const shape = (g: BufferGeometry, radius: (v: Vector3) => number): BufferGeometry => {
  const p = g.getAttribute('position'), v = new Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const r = radius(v); p.setXYZ(i, v.x * r, v.y * r, v.z * r); }
  return g;
};
/** Rastgele düzlemlerle yontar: yöne göre en yakın düzlemin uzaklığı, en çok 1. */
export const cutter = (rng: Rng, planes: number, near: number, far: number, steep = 1): ((v: Vector3) => number) => {
  const cuts = Array.from({ length: planes }, () => ({ n: new Vector3(rng.range(-1, 1), rng.range(-0.8, 1) * steep, rng.range(-1, 1)).normalize(), d: rng.range(near, far) }));
  return (v) => { let r = 1; for (const q of cuts) { const k = v.dot(q.n); if (k > 0) r = Math.min(r, q.d / k); } return r; };
};

export function carve(rng: Rng, detail = 5): BufferGeometry {
  const cut = cutter(rng, PLANES, 0.5, 0.86);
  return toCreasedNormals(shape(ball(detail), (v) => cut(v) + 0.018 * Math.sin(v.x * 13 + v.y * 9) * Math.sin(v.z * 11 - v.y * 7)), CREASE);
}

/** Dik diş: tabakalar arasında raf bırakır, tepesi eğik kesilir. */
function crag(rng: Rng, detail: number): BufferGeometry {
  const cut = cutter(rng, 13, 0.52, 0.8, 0.35), phase = rng.range(0, 6), lean = rng.range(-0.3, 0.3), g = shape(ball(detail), (v) => cut(v) * (1 + 0.07 * Math.sign(Math.sin(v.y * 9 + phase + v.x * 1.5)))), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) * 1.55; p.setXYZ(i, p.getX(i) * (1 - y * 0.12) + lean * Math.max(0, y) * 0.5, y, p.getZ(i) * (1 - y * 0.12)); }
  return toCreasedNormals(g, CREASE);
}

/** Bazalt: farklı boyda kırılmış altıgen sütunlar; kenarları pahlı. */
function columns(rng: Rng, count: number): BufferGeometry {
  const parts: BufferGeometry[] = [], WIDE = 0.27;
  for (let c = 0; c < count; c++) {
    const a = c * 2.39996, d = WIDE * 0.95 * Math.sqrt(c * 1.02), cx = Math.cos(a) * d, cz = Math.sin(a) * d, top = (1.15 - d * 0.85) * rng.range(0.55, 1.15), tilt = rng.range(-0.12, 0.12), spin = rng.range(0, 1), pos: number[] = [], index: number[] = [], w = WIDE * rng.range(0.52, 0.62);
    // Alt halka, üst halka, pah halkası, tepe.
    const rings = [[-1, 1.05], [top - 0.05, 1], [top, 0.84]] as const;
    for (const [y, k] of rings) for (let i = 0; i < 12; i++) {
      const s = i / 2, side = Math.floor(s), f = s - side, a0 = spin + (side / 6) * Math.PI * 2, a1 = spin + ((side + 1) / 6) * Math.PI * 2, cut = f === 0 ? 0.12 : 0.88;
      const x = (Math.cos(a0) * (1 - cut) + Math.cos(a1) * cut) * w * k, z = (Math.sin(a0) * (1 - cut) + Math.sin(a1) * cut) * w * k;
      pos.push(cx + x, y + (y > 0 ? x * tilt * 2 : 0), cz + z);
    }
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) { const p0 = r * 12 + i, p1 = r * 12 + ((i + 1) % 12); index.push(p0, p0 + 12, p1, p1, p0 + 12, p1 + 12); }
    pos.push(cx, top + 0.012, cz); for (let i = 0; i < 12; i++) index.push(24 + i, 36, 24 + ((i + 1) % 12));
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index); parts.push(g);
  }
  return toCreasedNormals(mergeGeometries(parts), 0.45);
}

/** Kar yığını ve yosun yastığı: tabana yayılan, tepesi yumuşak kütle. */
function mound(rng: Rng, detail: number): BufferGeometry {
  const a = rng.range(0, 6), b = rng.range(0, 6), g = shape(ball(detail), (v) => 0.86 + 0.1 * Math.sin(v.x * 2.6 + a) * Math.cos(v.z * 2.2 + b) + 0.045 * Math.sin(v.x * 6 + v.z * 5 + b)), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.34 * Math.max(0, 0.45 - y); p.setXYZ(i, p.getX(i) * k + 0.18 * Math.max(0, y), y, p.getZ(i) * k); }
  g.computeVertexNormals();
  return g;
}

export const cast = (mould: Mould, rng: Rng, fine: boolean): BufferGeometry =>
  mould === 'boulder' ? carve(rng, fine ? 5 : 2) : mould === 'crag' ? crag(rng, fine ? 6 : 3) : mould === 'columns' ? columns(rng, fine ? 14 : 8) : mound(rng, fine ? 5 : 2);
