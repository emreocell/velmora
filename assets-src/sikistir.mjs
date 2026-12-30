/** GLB'leri kayıpsız küçültür: köşe, dizin ve hareket verisi meshopt'a çevrilir, yanındaki boya.jpg ile aynı olan gömülü doku o dosyaya bağlanır.
 *  node assets-src/sikistir.mjs <glb...>  Model yeniden üretildikten sonra çalıştırılır; `meshoptimizer` @types/three ile gelir.
 *  Ortak yükleyici: src/core/modelLoader.ts. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const PACKED = 'EXT_meshopt_compression', ATLAS = 'boya.jpg';
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TRIANGLES = 4, EXTENSION_COST = 140;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

/** Kemik başına yüzlerce küçük çözme isteği yerine her örnek boyu için tek blok. */
function groupTracks(json, slice, dropped, kind) {
  const tracks = new Set(), groups = new Map(), blocks = new Map();
  for (const clip of json.animations ?? []) for (const s of clip.samplers) {
    tracks.add(json.accessors[s.input]);
    tracks.add(json.accessors[s.output]);
    if (s.interpolation === 'LINEAR') delete s.interpolation;
  }
  for (const a of tracks) {
    const view = json.bufferViews[a.bufferView], stride = BYTES[a.componentType] * ITEMS[a.type];
    if (view.byteStride || !stride || stride % 4 || a.sparse) throw new Error('Desteklenmeyen hareket biçimi');
    const start = a.byteOffset ?? 0, data = slice(view).subarray(start, start + stride * a.count);
    if (data.length !== stride * a.count) throw new Error('Eksik hareket örneği');
    dropped.add(a.bufferView);
    if (!groups.has(stride)) groups.set(stride, []);
    groups.get(stride).push({ a, data });
  }
  for (const [stride, group] of groups) {
    const index = json.bufferViews.length;
    let byteLength = 0;
    for (const { a, data } of group) {
      a.bufferView = index; a.byteOffset = byteLength;
      byteLength += data.length;
    }
    json.bufferViews.push({ buffer: 0, byteLength });
    blocks.set(index, Buffer.concat(group.map(({ data }) => data)));
    kind.set(index, { stride, mode: 'ATTRIBUTES' });
  }
  return blocks;
}

function pack(path) {
  const file = readFileSync(path), head = file.readUInt32LE(12), json = JSON.parse(file.toString('utf8', 20, 20 + head)), bin = file.subarray(28 + head);
  if (json.extensionsUsed?.includes(PACKED)) return null;
  const atlas = join(dirname(path), ATLAS), shared = existsSync(atlas) ? readFileSync(atlas) : null;
  const slice = (v) => bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);

  const dropped = new Set();
  for (const image of json.images ?? []) {
    if (image.bufferView === undefined || !shared?.equals(slice(json.bufferViews[image.bufferView]))) continue;
    dropped.add(image.bufferView); delete image.bufferView; delete image.mimeType; image.uri = ATLAS;
  }

  // Görünümün ne taşıdığı: dizin ya da köşe (adım baytı ile).
  const kind = new Map(), note = (accessor, index, triangles) => {
    const a = json.accessors[accessor], view = a.bufferView, stride = json.bufferViews[view].byteStride ?? BYTES[a.componentType] * ITEMS[a.type];
    kind.set(view, index ? { stride: BYTES[a.componentType], mode: triangles && kind.get(view)?.mode !== 'INDICES' ? 'TRIANGLES' : 'INDICES' } : { stride, mode: 'ATTRIBUTES' });
  };
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) {
    for (const a of Object.values(p.attributes)) note(a, false);
    if (p.indices !== undefined) note(p.indices, true, (p.mode ?? TRIANGLES) === TRIANGLES && json.accessors[p.indices].count % 3 === 0);
  }

  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) note(skin.inverseBindMatrices, false);
  const blocks = groupTracks(json, slice, dropped, kind);
  const chunks = [], views = [], moved = new Map();
  let size = 0, plain = 0;
  const push = (bytes) => { const at = size, pad = -bytes.byteLength & 3; chunks.push(Buffer.from(bytes), Buffer.alloc(pad)); size += bytes.byteLength + pad; return at; };
  json.bufferViews.forEach((view, i) => {
    if (dropped.has(i)) return;
    moved.set(i, views.length);
    const data = blocks.get(i) ?? slice(view), use = kind.get(i);
    const fits = use && data.byteLength % use.stride === 0 && (use.mode !== 'ATTRIBUTES' || (use.stride % 4 === 0 && use.stride <= 256)) && (use.mode === 'ATTRIBUTES' || use.stride >= 2);
    if (!fits) { views.push({ ...view, byteOffset: push(data) }); return; }
    const count = data.byteLength / use.stride, bytes = MeshoptEncoder.encodeGltfBuffer(data, count, use.stride, use.mode);
    if (bytes.byteLength + EXTENSION_COST >= data.byteLength) { views.push({ ...view, byteOffset: push(data) }); return; }
    check(path, data, bytes, count, use);
    views.push({ ...view, buffer: 1, byteOffset: plain, extensions: { [PACKED]: { buffer: 0, byteOffset: push(bytes), byteLength: bytes.byteLength, byteStride: use.stride, count, mode: use.mode } } });
    plain += data.byteLength + (-data.byteLength & 3);
  });
  if (!plain) return null;
  for (const a of json.accessors) {
    if (!moved.has(a.bufferView)) throw new Error(`${path}: eksik veri bloğu`);
    a.bufferView = moved.get(a.bufferView);
    if (!a.byteOffset) delete a.byteOffset;
  }
  for (const image of json.images ?? []) if (image.bufferView !== undefined) image.bufferView = moved.get(image.bufferView);
  if (json.accessors.some((a) => a.sparse)) throw new Error(`${path}: seyrek erişimci desteklenmiyor`);
  json.bufferViews = views;
  json.buffers = [{ byteLength: size }, { byteLength: plain, extensions: { [PACKED]: { fallback: true } } }];
  for (const list of ['extensionsUsed', 'extensionsRequired']) json[list] = [...(json[list] ?? []), PACKED];

  const text = Buffer.from(JSON.stringify(json)), body = Buffer.concat(chunks);
  const chunk = (type, data, fill) => { const pad = -data.length & 3, h = Buffer.alloc(8); h.writeUInt32LE(data.length + pad, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data, Buffer.alloc(pad, fill)]); };
  const out = Buffer.concat([file.subarray(0, 12), chunk(0x4e4f534a, text, 32), chunk(0x004e4942, body, 0)]);
  out.writeUInt32LE(out.length, 8);
  return { out, before: file.length };
}

/** Çözülen veri kaynakla bayt bayt aynı; üçgen dizininde yalnız köşe sırası dönebilir. */
function check(path, data, bytes, count, { stride, mode }) {
  const back = Buffer.alloc(data.byteLength);
  MeshoptDecoder.decodeGltfBuffer(back, count, stride, bytes, mode);
  if (back.equals(data)) return;
  const at = (b, i) => (stride === 2 ? b.readUInt16LE(i * 2) : b.readUInt32LE(i * 4));
  if (mode === 'TRIANGLES') for (let i = 0; i < count; i += 3) {
    const [a, b] = [data, back].map((s) => [0, 1, 2].map((k) => at(s, i + k)));
    if (![0, 1, 2].some((r) => a.every((v, k) => v === b[(k + r) % 3]))) throw new Error(`${path}: üçgen ${i / 3} değişti`);
  } else throw new Error(`${path}: ${mode} verisi değişti`);
}

let before = 0, after = 0;
for (const path of process.argv.slice(2)) {
  const done = pack(path);
  if (!done || done.out.length >= done.before) continue;
  writeFileSync(path, done.out);
  before += done.before; after += done.out.length;
}
console.log(`${(before / 1e6).toFixed(2)} MB -> ${(after / 1e6).toFixed(2)} MB`);
