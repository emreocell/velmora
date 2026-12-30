/** Aynı kümenin bütün parçaları aynı boya resmini taşır. Resmi `boya.jpg` olarak dışarı alır; parçalar onu adıyla çağırır ve bir kez iner.
 *  Modeller yeniden üretildikten sonra çalıştırılır; işlenmiş dosyaya dokunmaz. */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const MODELS = 'public/models', SETS = ['koy', ...readdirSync(`${MODELS}/bolge`).map((s) => `bolge/${s}`)], NAME = 'boya.jpg';
const GLTF = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
const align = (n) => (n + 3) & ~3;

function open(path) {
  const data = readFileSync(path), length = data.readUInt32LE(12), start = 28 + length;
  return { gltf: JSON.parse(data.toString('utf8', 20, 20 + length)), bin: data.subarray(start, start + data.readUInt32LE(20 + length)) };
}
function save(path, gltf, bin) {
  const text = Buffer.from(JSON.stringify(gltf)), json = Buffer.alloc(align(text.length), 0x20), body = Buffer.alloc(align(bin.length)), head = Buffer.alloc(20), next = Buffer.alloc(8);
  text.copy(json); bin.copy(body);
  head.writeUInt32LE(GLTF, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + body.length, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(JSON_CHUNK, 16);
  next.writeUInt32LE(body.length, 0); next.writeUInt32LE(BIN_CHUNK, 4);
  writeFileSync(path, Buffer.concat([head, json, next, body]));
}

for (const set of SETS) {
  const files = readdirSync(`${MODELS}/${set}`).filter((f) => f.endsWith('.glb')).map((f) => `${MODELS}/${set}/${f}`);
  let mark = null, saved = 0;
  for (const path of files) {
    const { gltf, bin } = open(path), image = gltf.images?.[0];
    if (gltf.images?.length !== 1 || image.bufferView === undefined) continue;
    const at = (v) => bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), picture = at(gltf.bufferViews[image.bufferView]), print = createHash('md5').update(picture).digest('hex');
    if (mark !== null && mark !== print) throw new Error(`${path}: resmi kümeninkinden başka`);
    if (mark === null) writeFileSync(`${MODELS}/${set}/${NAME}`, picture);
    mark = print;
    // Kalan parçalar sıkışır, numaraları kayar.
    const kept = gltf.bufferViews.map((v, i) => ({ v, i })).filter(({ i }) => i !== image.bufferView), renumber = new Map(kept.map(({ i }, k) => [i, k])), pieces = [];
    let offset = 0;
    gltf.bufferViews = kept.map(({ v }) => { const bytes = Buffer.alloc(align(v.byteLength)); at(v).copy(bytes); pieces.push(bytes); const moved = { ...v, byteOffset: offset }; offset += bytes.length; return moved; });
    for (const a of gltf.accessors) a.bufferView = renumber.get(a.bufferView);
    gltf.images = [{ uri: NAME }];
    gltf.buffers = [{ byteLength: offset }];
    save(path, gltf, Buffer.concat(pieces));
    saved += picture.length;
  }
  console.log(set, files.length, 'dosya', (saved / 1e6).toFixed(2), 'MB çıktı');
}
