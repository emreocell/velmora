// Düzlemleri öngörü farkıyla kodlar ve gzip'ler. Çözücüsü: src/world/terrain/packed.ts
import { gzipSync } from 'node:zlib';

/** [ad, n, Uint8Array | Uint16Array] listesi. Biçim: u32 başlık boyu, JSON başlık, gzip gövde. */
export function pack(planes, extra = {}) {
  const head = { ...extra, planes: planes.map(([name, n, d]) => ({ name, n, bits: d.BYTES_PER_ELEMENT * 8 })) }; const parts = [];
  for (const [, n, d] of planes) {
    const wide = d.BYTES_PER_ELEMENT === 2, size = n * n, mask = wide ? 0xffff : 0xff, half = wide ? 0x8000 : 0x80; const lo = new Uint8Array(size), hi = wide ? new Uint8Array(size) : null;
    for (let k = 0; k < size; k++) {
      const i = k % n, left = i ? d[k - 1] : k ? d[k - n] : 0, up = k >= n ? d[k - n] : left, corner = i && k >= n ? d[k - n - 1] : up === left ? left : up;
      const r = (d[k] - (left + up - corner)) & mask; const z = r < half ? r * 2 : (mask + 1 - r) * 2 - 1; lo[k] = z & 255; if (hi) hi[k] = z >> 8;
    }
    if (hi) parts.push(hi); parts.push(lo);
  }
  const json = Buffer.from(JSON.stringify(head)); const size = Buffer.alloc(4); size.writeUInt32LE(json.length);
  return Buffer.concat([size, json, gzipSync(Buffer.concat(parts), { level: 9 })]);
}
