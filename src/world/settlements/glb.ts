/// <reference types="node" />
/** Yalnız testte çalışır: model dosyalarından parça kataloğunu çıkarır. */
import { readFileSync, readdirSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { type Catalog, isCrafted, NEAR_FILE, type PartInfo, type Slice, type Vec } from './parts';

interface Node { name?: string; mesh?: number; translation?: Vec; scale?: Vec; children?: number[] }
interface Accessor { bufferView: number; byteOffset?: number; componentType: number; count: number }
interface Packed { byteOffset?: number; byteLength: number; byteStride: number; count: number; mode: string; filter?: string }
interface Gltf {
  nodes: Node[]; scenes: { nodes: number[] }[]; accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number; extensions?: { EXT_meshopt_compression?: Packed } }[];
  meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[];
}
interface File { gltf: Gltf; views: { data: DataView; stride: number | undefined }[] }
const MODELS = 'public/models';
const MOVING = /^((cloth|swing|spin)_|(kanat|tabela)_uzak$)/;
const FLOAT = 5126, SHORT = 5123, SHORT_MAX = 65535;
/** Siluet için boy boyunca alınan kesitler ve adım atarken çarpılan yükseklik aralığı. */
const CUTS = [0.02, 0.2, 0.4, 0.55, 0.7, 0.85, 0.98]; const BODY = [0.15, 0.6, 1.2];
const round = (v: number): number => Math.round(v * 100) / 100 + 0;
const list = (v: Vec): Vec => [round(v[0]), round(v[1]), round(v[2])];
type Triangle = [Vec, Vec, Vec];

function read(path: string): File {
  const data = readFileSync(path), length = data.readUInt32LE(12), bin = data.subarray(20 + length + 8), gltf = JSON.parse(data.toString('utf8', 20, 20 + length)) as Gltf;
  const views = gltf.bufferViews.map((v) => {
    const packed = v.extensions?.EXT_meshopt_compression, { byteOffset = 0, byteLength } = packed ?? v; let bytes: Uint8Array = bin.subarray(byteOffset, byteOffset + byteLength);
    if (packed) { const open = new Uint8Array(packed.count * packed.byteStride); MeshoptDecoder.decodeGltfBuffer(open, packed.count, packed.byteStride, bytes, packed.mode, packed.filter); bytes = open; }
    return { data: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), stride: packed?.byteStride ?? v.byteStride };
  });
  return { gltf, views };
}

function triangles({ gltf, views }: File, node: Node, from: Vec): Triangle[] {
  const out: Triangle[] = []; const size = node.scale ?? [1, 1, 1];
  for (const { attributes, indices } of gltf.meshes[node.mesh!]!.primitives) {
    const a = gltf.accessors[attributes.POSITION]!, { data, stride } = views[a.bufferView]!, start = a.byteOffset ?? 0, wide = a.componentType === FLOAT ? 4 : 2;
    const value = (at: number): number => (a.componentType === FLOAT ? data.getFloat32(at, true) : data.getUint16(at, true) / SHORT_MAX);
    const at = (i: number): Vec => [0, 1, 2].map((k) => value(start + i * (stride ?? wide * 3) + k * wide) * size[k]! + from[k]!) as Vec;
    const ib = gltf.accessors[indices]!, ids = views[ib.bufferView]!.data, first = ib.byteOffset ?? 0;
    const id = (i: number): number => (ib.componentType === SHORT ? ids.getUint16(first + i * 2, true) : ids.getUint32(first + i * 4, true));
    for (let i = 0; i < ib.count; i += 3) out.push([0, 1, 2].map((k) => at(id(i + k))) as Triangle);
  }
  return out;
}

/** Ağacı gezer; her düğüme dünyadaki yerini ve hareketli bir atanın altında olup olmadığını verir. */
function* walk(gltf: Gltf, ids: readonly number[], from: Vec = [0, 0, 0], above = ''): Generator<{ node: Node; at: Vec; name: string }> {
  for (const id of ids) {
    const node = gltf.nodes[id]!, own = node.name ?? '', t = node.translation ?? [0, 0, 0], at: Vec = [from[0] + t[0], from[1] + t[1], from[2] + t[2]], name = above && MOVING.test(above) ? above : own;
    yield { node, at, name };
    yield* walk(gltf, node.children ?? [], at, own);
  }
}

/** Yatay düzlemin modeli kestiği yerin sınırı. */
function cut(all: Triangle[], y: number): Slice | null {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const t of all) for (let i = 0; i < 3; i++) {
    const a = t[i]!; const b = t[(i + 1) % 3]!; if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
    const k = (y - a[1]) / (b[1] - a[1]); const x = a[0] + (b[0] - a[0]) * k; const z = a[2] + (b[2] - a[2]) * k;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  return x0 > x1 ? null : [y, x0, x1, z0, z1].map(round) as Slice;
}

function describe(path: string): PartInfo {
  const file = read(path); const all: Triangle[] = []; const still: Triangle[] = [];
  const info: PartInfo = { min: [0, 0, 0], max: [0, 0, 0], foot: [0, 0, 0, 0], slices: [], walk: [], lights: [], moving: [], triangles: 0, meshes: 0 };
  for (const { node, at, name } of walk(file.gltf, file.gltf.scenes[0]!.nodes)) {
    if (name.startsWith('light_')) info.lights.push(list(at));
    if (MOVING.test(name) && node.name === name) info.moving.push([name, ...list(at)]);
    if (node.mesh === undefined) continue;
    const found = triangles(file, node, at);
    if (!name.startsWith('col_')) { all.push(...found); info.meshes++; if (!MOVING.test(name)) still.push(...found); continue; }
    const p = found.flat(); const lo = [0, 1, 2].map((k) => Math.min(...p.map((v) => v[k]!))); const hi = [0, 1, 2].map((k) => Math.max(...p.map((v) => v[k]!)));
    info.walk.push([lo[0]!, hi[0]!, lo[1]!, hi[1]!, lo[2]!, hi[2]!].map(round) as PartInfo['walk'][number]);
  }
  info.triangles = all.length; info.min = [Infinity, Infinity, Infinity]; info.max = [-Infinity, -Infinity, -Infinity];
  for (const t of all) for (const v of t) for (let k = 0; k < 3; k++) { info.min[k] = Math.min(info.min[k]!, v[k]!); info.max[k] = Math.max(info.max[k]!, v[k]!); }
  info.min = list(info.min); info.max = list(info.max);
  const solid = still.length ? still : all; const [low, high] = [info.min[1], info.max[1]];
  info.slices = CUTS.map((k) => cut(solid, low + (high - low) * k)).filter((s) => s !== null);
  const body = BODY.map((y) => cut(solid, low + y)).filter((s) => s !== null); const feet = body.length ? body : info.slices;
  info.foot = [Math.min(...feet.map((s) => s[1])), Math.max(...feet.map((s) => s[2])), Math.min(...feet.map((s) => s[3])), Math.max(...feet.map((s) => s[4]))];
  return info;
}

const meshes = new Map<string, Float32Array>();
/** Parçanın görünen üçgenleri, kendi ölçüsünde art arda dokuzar sayı. */
export async function visible(part: string): Promise<Float32Array> {
  await MeshoptDecoder.ready;
  let mesh = meshes.get(part);
  if (!mesh) {
    const file = read(`${MODELS}/${part}.glb`), found: Triangle[] = [];
    for (const { node, at, name } of walk(file.gltf, file.gltf.scenes[0]!.nodes)) if (node.mesh !== undefined && !name.startsWith('col_')) found.push(...triangles(file, node, at));
    meshes.set(part, mesh = new Float32Array(found.flat(2)));
  }
  return mesh;
}

export async function catalogue(sets: readonly string[]): Promise<Catalog> {
  await MeshoptDecoder.ready;
  const parts: Catalog = {};
  for (const set of sets) for (const file of readdirSync(`${MODELS}/${set}`).sort()) {
    if (!file.endsWith('.glb') || file.endsWith(`${NEAR_FILE}.glb`)) continue;
    const id = `${set}/${file.slice(0, -4)}`, info = parts[id] = describe(`${MODELS}/${id}.glb`);
    // Elde kurulmuş yapıda ölçü sade modelden alınır; ayrıntılısı yalnız sayılır.
    if (isCrafted(id)) info.triangles = describe(`${MODELS}/${id}${NEAR_FILE}.glb`).triangles;
  }
  return parts;
}

/** Düz ve okunur: her parça bir satır. */
export const printCatalog = (parts: Catalog): string =>
  `{\n${Object.entries(parts).map(([name, info]) => `  ${JSON.stringify(name)}: ${JSON.stringify(info)}`).join(',\n')}\n}\n`;
