import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js';
import { readFileSync } from 'node:fs';

await simplify.ready;
const data = readFileSync(0);
const vertices = data.readUInt32LE();
const positions = new Float32Array(data.buffer, data.byteOffset + 4, vertices * 3);
const attributes = new Float32Array(data.buffer, data.byteOffset + 4 + positions.byteLength, vertices * 5);
const start = 4 + positions.byteLength + attributes.byteLength;
const src = new Uint16Array(data.buffer, data.byteOffset + start, (data.length - start) / 2);
for (const triangles of [Number(process.argv[2]), 1850]) {
  const [indices] = src.length <= triangles * 3 ? [src] : simplify.simplifyWithAttributes(
    src, positions, 3, attributes, 5, [.04, .04, .04, .07, .07], null, triangles * 3, 1, ['Permissive']);
  const count = Buffer.alloc(4);
  count.writeUInt32LE(indices.length);
  process.stdout.write(count);
  process.stdout.write(Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength));
}