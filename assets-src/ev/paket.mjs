/** Ham köşe listelerini (konum, normal, uv, renk, ışık, salınım) iki GLB'ye paketler: `yakin` ve `uzak` düğümü. Doku webp, ağ meshopt. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';

const [out, texture, ...lists] = process.argv.slice(2);
const meta = out.endsWith('.json') ? JSON.parse(readFileSync(out)) : null;
const FLOATS = meta?.sway ? 13 : meta ? 12 : 11, pivotOf = (name) => meta?.pivots?.[name.replace('_uzak', '')] ?? meta?.pivot, ORIGIN = meta ? [0, 0] : [-1.2, 2.3], AO_BITS = 255;
await MeshoptEncoder.ready;

/** `ad.glb`: doku ve sade model, açılışta iner. `ad-yakin.glb`: yalnız ayrıntılı ağ, arkadan gelir. */
function pack(target, files, texture) {
  const extensions = [...(texture ? ['EXT_texture_webp'] : []), 'EXT_meshopt_compression', 'KHR_mesh_quantization'];
  const chunks = [], json = {
    asset: { version: '2.0', generator: 'assets-src/ev' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [],
    materials: [{ name: 'ev', doubleSided: true, ...(!meta || meta.alpha ? { alphaMode: 'MASK', alphaCutoff: 0.5 } : {}), pbrMetallicRoughness: { ...(texture && { baseColorTexture: { index: 0 } }), metallicFactor: 0, roughnessFactor: 1 } }],
    ...(texture && {
      textures: [{ sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } }], images: [{ mimeType: 'image/webp', bufferView: 0 }],
      samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    }),
    extensionsUsed: extensions, extensionsRequired: extensions,
  };
  let size = 0, plain = 0;
  const push = (bytes) => { const at = size; chunks.push(Buffer.from(bytes)); size += bytes.byteLength; const pad = -size & 3; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad; } return at; };
  const raw = (bytes) => json.bufferViews.push({ buffer: 0, byteOffset: push(bytes), byteLength: bytes.byteLength }) - 1;
  const packed = (view, count, stride, mode, target) => {
    const bytes = MeshoptEncoder.encodeGltfBuffer(view, count, stride, mode), at = push(bytes), offset = plain;
    plain += count * stride + (-(count * stride) & 3);
    return json.bufferViews.push({ buffer: 1, byteOffset: offset, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: bytes.byteLength, byteStride: stride, count, mode } } }) - 1;
  };
  if (texture) raw(readFileSync(texture));

  files.forEach((file) => {
    const b = readFileSync(file), src = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), corners = src.length / FLOATS;
    // Blender (x, y, z) -> glTF (x, z, -y)
    const pos = new Float32Array(corners * 3);
    for (let i = 0; i < corners; i++) { const o = i * FLOATS; pos[i * 3] = src[o] - ORIGIN[0]; pos[i * 3 + 1] = src[o + 2]; pos[i * 3 + 2] = -(src[o + 1] - ORIGIN[1]); }
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    pos.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
    const span = Math.max(...max.map((v, i) => v - min[i])), q = (v, k) => Math.round(((v - min[k]) / span) * 65535);
    const STRIDE = 20, seen = new Map(), index = [], bytes = Buffer.alloc(corners * STRIDE);
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
    let count = 0;
    for (let i = 0; i < corners; i++) {
      const o = i * FLOATS, v = Buffer.alloc(STRIDE);
      for (let k = 0; k < 3; k++) v.writeUInt16LE(q(pos[i * 3 + k], k), k * 2);
      [src[o + 3], src[o + 5], -src[o + 4]].forEach((n, k) => v.writeInt8(clamp((n * 127) / 8, -15, 15) * 8, 8 + k));
      if (meta?.sway) v.writeUInt8(clamp(src[o + 12] * 255, 0, 255), 11);
      v.writeUInt16LE(clamp(src[o + 6] * 65535, 0, 65535), 12); v.writeUInt16LE(clamp(src[o + 7] * 65535, 0, 65535), 14);
      for (let k = 0; k < 3; k++) v.writeUInt8(clamp(src[o + 8 + k] * AO_BITS / 5, 0, 51) * 5, 16 + k);
      v.writeUInt8(meta ? clamp(src[o + 11] * 255, 0, 255) : 255, 19);
      const key = v.toString('latin1');
      let at = seen.get(key);
      if (at === undefined) { at = count++; seen.set(key, at); v.copy(bytes, at * STRIDE); }
      index.push(at);
    }
    const solid = [];
    for (let i = 0; i < index.length; i += 3) if (index[i] !== index[i + 1] && index[i + 1] !== index[i + 2] && index[i] !== index[i + 2]) solid.push(index[i], index[i + 1], index[i + 2]);
    const tri = new Uint32Array(solid), [remap, unique] = MeshoptEncoder.reorderMesh(tri, true, true), sorted = Buffer.alloc(unique * STRIDE);
    for (let i = 0; i < count; i++) if (remap[i] !== 0xffffffff) bytes.copy(sorted, remap[i] * STRIDE, i * STRIDE, (i + 1) * STRIDE);
    const slice = (at, width) => { const w = (width + 3) & ~3, s = new Uint8Array(unique * w); for (let i = 0; i < unique; i++) s.set(sorted.subarray(i * STRIDE + at, i * STRIDE + at + width), i * w); return [s, w]; };
    const attribute = (at, width, componentType, type, extra = {}) => { const [s, w] = slice(at, width); return json.accessors.push({ bufferView: packed(s, unique, w, 'ATTRIBUTES', 34962), componentType, count: unique, type, ...extra }) - 1; };
    const attributes = {
      POSITION: attribute(0, 6, 5123, 'VEC3', { min: [0, 0, 0], max: max.map((v, k) => q(v, k)), normalized: true }), NORMAL: attribute(8, 3, 5120, 'VEC3', { normalized: true }),
      TEXCOORD_0: attribute(12, 4, 5123, 'VEC2', { normalized: true }), COLOR_0: attribute(16, meta ? 3 : 4, 5121, meta ? 'VEC3' : 'VEC4', { normalized: true }),
    };
    if (meta?.light) attributes._ISIK = attribute(19, 1, 5121, 'SCALAR', { normalized: true });
    if (meta?.sway) attributes._SALIN = attribute(11, 1, 5121, 'SCALAR', { normalized: true });
    const wide = unique > 65535, idx = wide ? tri : new Uint16Array(tri), width = wide ? 4 : 2;
    const indices = json.accessors.push({ bufferView: packed(new Uint8Array(idx.buffer), idx.length, width, 'TRIANGLES', 34963), componentType: wide ? 5125 : 5123, count: idx.length, type: 'SCALAR' }) - 1;
    const name = file.match(/(\w+)\.bin$/)[1];
    json.meshes.push({ name, primitives: [{ attributes, indices, material: 0 }] });
    const node = json.nodes.push({ name, mesh: json.meshes.length - 1, translation: min, scale: [span, span, span] }) - 1;
    if (!meta?.pivot && !meta?.pivots) json.scenes[0].nodes.push(node);
    else if (name === 'yakin' || name === 'uzak') {
      json.nodes[node].name = name + '_govde';
      json.scenes[0].nodes.push(json.nodes.push({ name, children: [node] }) - 1);
    } else {
      const parent = json.nodes.find(n => n.name === (name.endsWith('_uzak') ? 'uzak' : 'yakin'));
      json.nodes[node].name = name + '_ag';
      parent.children.push(json.nodes.push({ name, translation: pivotOf(name), children: [node] }) - 1);
    }
    console.log(name, 'üçgen', idx.length / 3, 'köşe', unique, 'ölçü', max.map((v, k) => (v - min[k]).toFixed(2)).join(' × '));
  });

  json.buffers = [{ byteLength: size }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]), body = Buffer.concat(chunks);
  const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
  const file = Buffer.concat([Buffer.alloc(12), chunk(0x4e4f534a, head), chunk(0x004e4942, body)]);
  file.writeUInt32LE(0x46546c67, 0); file.writeUInt32LE(2, 4); file.writeUInt32LE(file.length, 8);
  writeFileSync(target, file);
  console.log(target, (file.length / 1024).toFixed(0), 'KB');
}

const glb = meta?.out ?? out, isFar = (f) => f.includes('uzak'), found = lists.filter((f) => existsSync(f));
pack(glb, found.filter(isFar), texture);
pack(glb.replace('.glb', '-yakin.glb'), found.filter((f) => !isFar(f)));
