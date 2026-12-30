/** GLB'nin köşe, üçgen ve hareket verisini EXT_meshopt_compression ile yerinde sıkıştırır. node sikistir.mjs <dosya.glb> */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';

const [, , file] = process.argv, data = readFileSync(file), length = data.readUInt32LE(12), json = JSON.parse(data.subarray(20, 20 + length).toString()), bin = data.subarray(28 + length);
await MeshoptEncoder.ready;
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const chunks = []; let at = 0, plain = 0;
json.bufferViews.forEach((view, i) => {
  const a = json.accessors.find((x) => x.bufferView === i), raw = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), indices = view.target === 34963;
  const stride = indices ? SIZE[a.componentType] : view.byteStride ?? SIZE[a.componentType] * WIDTH[a.type], fits = indices || (stride % 4 === 0 && raw.length % stride === 0);
  let out = raw; plain += -plain & 3; const extension = { buffer: 0, byteOffset: at, byteStride: stride, count: raw.length / stride, mode: indices ? 'TRIANGLES' : 'ATTRIBUTES' };
  if (fits) { const packed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(raw), extension.count, stride, extension.mode); if (packed.length < raw.length) out = packed; }
  if (out === raw) Object.assign(view, { buffer: 0, byteOffset: at });
  else { extension.byteLength = out.length; view.buffer = 1; view.byteOffset = plain; view.extensions = { EXT_meshopt_compression: extension }; plain += raw.length; }
  chunks.push(Buffer.from(out), Buffer.alloc(-out.length & 3)); at += out.length + (-out.length & 3);
});
json.buffers = [{ byteLength: at }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }];
for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = [...new Set([...(json[k] ?? []), 'EXT_meshopt_compression'])];
let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4);
writeFileSync(file, Buffer.concat([head, text, mid, ...chunks]));
