/** Kuru yatağın kodla örülen küçük biçimleri: yosunlu taş, ayak, deniz çayırı, kırık şişe, cam kıymığı, deniz yıldızı. Renk köşededir. */
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../../contracts';

const tone = new Color(), other = new Color(), v = new Vector3();
/** Köşeyi yerine ve boyuna göre boyar. */
function tint(g: BufferGeometry, paint: (at: Vector3, out: Color) => void): BufferGeometry {
  const p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { paint(v.fromBufferAttribute(p, i), tone); tone.toArray(c, i * 3); }
  g.setAttribute('color', new BufferAttribute(c, 3)); return g;
}
const lumpy = (x: number, y: number, z: number, k: number): number => Math.sin(x * 2.1 + k) * Math.sin(y * 2.7 + k * 1.7) * Math.sin(z * 2.3 - k) + 0.5 * Math.sin(x * 4.7 - k * 2) * Math.sin(z * 5.1 + k) * Math.sin(y * 4.1);

/** Yarısı kuma gömülü taş; üstünde yosun kümesi, dibinde koyu su izi. */
export function stone(kind: number): BufferGeometry {
  const g = mergeVertices(new IcosahedronGeometry(1, 5).deleteAttribute('uv').deleteAttribute('normal')), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.26 * lumpy(v.x, v.y, v.z, kind * 2.3); p.setXYZ(i, v.x * k * (1 + 0.24 * Math.sin(kind * 3)), Math.max(-0.45, v.y * k * 0.66), v.z * k); }
  g.computeVertexNormals();
  return tint(g, (at, out) => { const weed = lumpy(at.x * 1.4, at.y, at.z * 1.4, kind + 4) + at.y * 0.9; out.set('#6d665f').lerp(other.set('#39363c'), Math.max(0, 0.6 - at.y * 1.3)).lerp(other.set('#4d5a26'), Math.min(1, Math.max(0, weed * 1.9 - 0.25))); });
}

/** İskele ayağı: dalgalı kütük; suyun altında kalan yarısı yosunlu, çizgisinde kabuklu. Boy 1, yarıçap 1. */
export function post(): BufferGeometry {
  const rings = 14, sides = 12, at: number[] = [], index: number[] = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2, y = j / rings, grown = 1 + 0.32 * Math.max(0, 1 - y * 1.25) + 0.12 * Math.sin(a * 3 + y * 9) * (1 - y) + 0.07 * Math.sin(a * 5 + y * 23);
    at.push(Math.cos(a) * grown, y, Math.sin(a) * grown); if (j < rings && i < sides) { const k = j * (sides + 1) + i; index.push(k, k + sides + 1, k + 1, k + 1, k + sides + 1, k + sides + 2); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); g.computeVertexNormals();
  return tint(g, (q, out) => {
    const k = q.y + 0.09 * Math.sin(Math.atan2(q.z, q.x) * 4) + 0.05 * Math.sin(Math.atan2(q.z, q.x) * 9 + 2);
    out.set('#7a6553').lerp(other.set('#2f3a1c'), 1 - Math.min(1, Math.max(0, (k - 0.5) * 7))).lerp(other.set('#c9c0ad'), Math.max(0, 1 - Math.abs(k - 0.58) * 16) * 0.75).lerp(other.set('#5c7327'), Math.max(0, 1 - Math.abs(k - 0.34) * 6) * 0.6);
  });
}

/** Suyu çekilince akıntı yönüne yatmış deniz çayırı kümesi; +x'e serilir. */
export function seagrass(rng: Rng): BufferGeometry {
  const at: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [], BLADES = 24, STEPS = 5;
  for (let b = 0; b < BLADES; b++) {
    const x = rng.range(-0.55, 0.45), z = rng.range(-0.42, 0.42), long = rng.range(0.7, 1.5), high = rng.range(0.03, 0.13), swing = rng.range(-0.32, 0.32), wide = rng.range(0.03, 0.055), dry = rng.next();
    for (let i = 0; i <= STEPS; i++) {
      const k = i / STEPS, u = x + long * k * Math.cos(swing * (1 + k)), w = z + long * k * Math.sin(swing * (1 + k)), y = high * Math.sin(Math.min(1, k * 1.25) * Math.PI) * (1 - k * 0.5) + 0.015, half = wide * (1 - k ** 3 * 0.9);
      at.push(u, y, w - half, u, y + 0.012, w + half); normal.push(-0.25, 0.95, -0.2, -0.25, 0.95, 0.2);
      tone.set('#26401f').lerp(other.set('#7c8a35'), k * 0.8).lerp(other.set('#a08a4c'), dry * dry * k); for (let n = 0; n < 2; n++) color.push(tone.r, tone.g, tone.b);
      if (i < STEPS) { const m = (b * (STEPS + 1) + i) * 2; index.push(m, m + 1, m + 2, m + 1, m + 3, m + 2); }
    }
  }
  const g = new BufferGeometry(); for (const [name, data] of [['position', at], ['normal', normal], ['color', color]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3)); g.setIndex(index);
  return g;
}

const GLASS = '#5b7a6c', GLASS_DARK = '#20352f';
/** Omzundan kırılmış şişe; ağzı dişlidir. Boy 1. */
export function brokenBottle(): BufferGeometry {
  const g = new LatheGeometry([new Vector2(0.001, 0.02), new Vector2(0.17, 0), new Vector2(0.2, 0.05), new Vector2(0.2, 0.3), new Vector2(0.2, 0.52), new Vector2(0.185, 0.53), new Vector2(0.18, 0.3), new Vector2(0.17, 0.07), new Vector2(0.001, 0.06)], 16), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.45) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + 0.13 * Math.abs(Math.sin(a * 3.5)) - 0.1 * Math.abs(Math.sin(a * 2 + 1))); }
  g.deleteAttribute('uv'); g.computeVertexNormals();
  return tint(g, (at, out) => out.set(GLASS_DARK).lerp(other.set(GLASS), Math.min(1, at.y * 1.7)));
}

/** Kuma yatmış birkaç cam kırığı: ortası koyu, kırık kenarı ışıklı, düzensiz levhalar. */
export function shards(rng: Rng): BufferGeometry {
  const at: number[] = [], color: number[] = [], index: number[] = [], PIECES = 7, SIDES = 5;
  for (let b = 0; b < PIECES; b++) {
    const x = rng.range(-0.6, 0.6), z = rng.range(-0.6, 0.6), size = rng.range(0.05, 0.19), a = rng.range(0, 6.28), tilt = rng.range(0.08, 0.5), first = at.length / 3, ring: number[][] = [];
    for (let i = 0; i < SIDES; i++) { const k = a + ((i + rng.range(-0.32, 0.32)) / SIDES) * Math.PI * 2, r = size * rng.range(0.55, 1.25); ring.push([Math.cos(k) * r * 1.4, Math.sin(k) * r]); }
    const put = (u: number, w: number, bulge: number, light: number): void => { at.push(x + u, 0.012 + (u * Math.cos(a) + w * Math.sin(a) + size * 0.7) * tilt + bulge, z + w); tone.set(GLASS_DARK).lerp(other.set('#c4ddcf'), light); color.push(tone.r, tone.g, tone.b); };
    put(0, 0, size * 0.16, 0.25); for (const [u, w] of ring) put(u! * 0.82, w! * 0.82, size * 0.05, 0.35); for (const [u, w] of ring) put(u!, w!, 0, 1);
    for (let i = 0; i < SIDES; i++) { const n = (i + 1) % SIDES, p = first + 1 + i, q = first + 1 + n; index.push(first, q, p, p, q, q + SIDES, p, q + SIDES, p + SIDES); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}

/** Beş kollu yıldız; kolları kuma yumuşak iner. Yarıçap 1. */
export function starfish(): BufferGeometry {
  const at = [0, 0.22, 0], index: number[] = [], N = 40;
  for (const [r, y] of [[0.55, 0.17], [1, 0]] as const) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, arm = 0.38 + 0.62 * Math.max(0, Math.cos(a * 5)) ** 0.8; at.push(Math.cos(a) * r * arm, y * (0.6 + 0.4 * arm), Math.sin(a) * r * arm); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; index.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + N + i, 1 + j, 1 + N + j, 1 + N + i); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); g.computeVertexNormals();
  return tint(g, (p, out) => out.set('#c4552e').lerp(other.set('#e9a25f'), Math.min(1, p.y * 4)));
}
