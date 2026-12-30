/** Bağımlılıksız GLB okuma ve yazma: iskelet betikleri kullanır. */
import { readFileSync, writeFileSync } from 'node:fs';

const MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const pad = (n) => (n + 3) & ~3;

export function readGlb(path) {
  const file = readFileSync(path);
  let at = 12, json, bin;
  while (at < file.length) {
    const size = file.readUInt32LE(at), kind = file.readUInt32LE(at + 4), body = file.subarray(at + 8, at + 8 + size);
    if (kind === JSON_CHUNK) json = JSON.parse(body.toString('utf8'));
    else if (kind === BIN_CHUNK) bin = body;
    at += 8 + size;
  }
  return { json, bin };
}

const FULL = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
/** Erişimciyi düz sayı dizisine açar; normalize alanlar 0..1 döner. */
export function readAccessor({ json, bin }, index) {
  const a = json.accessors[index], view = json.bufferViews[a.bufferView], A = ARRAYS[a.componentType], n = SIZES[a.type];
  const stride = view.byteStride ?? n * A.BYTES_PER_ELEMENT, out = new Float64Array(a.count * n), max = a.normalized ? FULL[a.componentType] : 1;
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  for (let i = 0; i < a.count; i++) {
    const row = new A(bin.buffer.slice(bin.byteOffset + start + i * stride, bin.byteOffset + start + i * stride + n * A.BYTES_PER_ELEMENT));
    for (let k = 0; k < n; k++) out[i * n + k] = row[k] / max;
  }
  return out;
}

/** Yeni arabelleği baştan kurar; `add` erişimci numarası döndürür. */
export function builder(json) {
  const parts = [];
  let length = 0;
  Object.assign(json, { accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] });
  return {
    /** `wide`: satır dörde tamamlanmışsa dizideki satır boyu. */
    add(array, type, o = {}, wide = SIZES[type]) {
      const kind = Number(Object.entries(ARRAYS).find(([, A]) => array instanceof A)[0]), n = wide;
      const body = Buffer.from(array.buffer, array.byteOffset, array.byteLength), size = pad(body.length);
      json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: body.length, ...(wide === SIZES[type] ? {} : { byteStride: wide * array.BYTES_PER_ELEMENT }) });
      const accessor = { bufferView: json.bufferViews.length - 1, componentType: kind, count: array.length / n, type, ...o };
      json.accessors.push(accessor);
      parts.push(body, Buffer.alloc(size - body.length));
      length += size;
      return json.accessors.length - 1;
    },
    write(path) {
      json.buffers[0].byteLength = length;
      const text = Buffer.from(JSON.stringify(json)), body = Buffer.concat([text, Buffer.alloc(pad(text.length) - text.length, 32)]);
      const head = Buffer.alloc(20), mid = Buffer.alloc(8);
      head.writeUInt32LE(MAGIC, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + body.length + length, 8);
      head.writeUInt32LE(body.length, 12); head.writeUInt32LE(JSON_CHUNK, 16);
      mid.writeUInt32LE(length, 0); mid.writeUInt32LE(BIN_CHUNK, 4);
      writeFileSync(path, Buffer.concat([head, body, mid, ...parts]));
      return 28 + body.length + length;
    },
  };
}
