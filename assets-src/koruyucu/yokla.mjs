/** Bir koruyucunun GLB'sinde bağlı parçaların ölçüsünü döker: hangi parça nerede, hangi doku yerini kullanıyor. */
import { readAccessor, readGlb } from './glb.mjs';

const NAME = 'root-mother', LEAST = 2000;
const g = readGlb(new URL(`../../shots/${NAME}-heykel.glb`, import.meta.url)), { json } = g;
for (const mesh of json.meshes) for (const p of mesh.primitives) {
  const read = (n) => (p.attributes[n] === undefined ? null : readAccessor(g, p.attributes[n])), at = read('POSITION'), index = readAccessor(g, p.indices), n = at.length / 3;
  console.log(mesh.name, n, Object.keys(p.attributes).join(' '), 'malzeme', p.material);
  const up = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, seen = new Map(), parts = new Map();
  for (let i = 0; i < index.length; i += 3) { up[find(index[i])] = find(index[i + 1]); up[find(index[i])] = find(index[i + 2]); }
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((a) => at[i * 3 + a].toFixed(3)).join('|'); if (seen.has(k)) up[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let i = 0; i < n; i++) { const r = find(i); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(i); }
  for (const l of [...parts.values()].filter((v) => v.length > LEAST)) for (const [name, a] of [['POSITION', at], ['TEXCOORD_0', read('TEXCOORD_0')], ['COLOR_0', read('COLOR_0')], ['_AUX', read('_AUX')]]) {
    if (!a) continue;
    const k = a.length / n, range = Array.from({ length: k }, (_, c) => [Math.min(...l.map((i) => a[i * k + c])), Math.max(...l.map((i) => a[i * k + c]))]);
    console.log(' ', l.length, name, range.map((r) => r.map((v) => v.toFixed(2)).join('..')).join('  '));
  }
}
