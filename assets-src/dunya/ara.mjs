// Komşu bölgelerin arası: çizildikleri yer (`home`) ve şimdiki yer için kenar boşluğu ile uçuş süresi. `node assets-src/dunya/ara.mjs`
import { REGIONS, shiftOf } from '../../src/world/layout/plan.ts';
import { FLY } from '../../src/player/tuning.ts';

const RIM = 180;
const NEIGHBOURS = [['observatory', 'goldenfield'], ['observatory', 'mirrorcove'], ['observatory', 'froststrait'], ['observatory', 'ashcrown'], ['observatory', 'rootlibrary'], ['observatory', 'windteeth'],
  ['goldenfield', 'mirrorcove'], ['mirrorcove', 'froststrait'], ['froststrait', 'ashcrown'], ['ashcrown', 'rootlibrary'], ['rootlibrary', 'windteeth'], ['windteeth', 'goldenfield']];
const rim = (r, [x, z]) => Array.from({ length: RIM }, (_, i) => { const a = (i / RIM) * Math.PI * 2; return [x + Math.cos(a) * r.rx, z + Math.sin(a) * r.rz]; });
const inside = (r, [x, z], p) => Math.hypot((p[0] - x) / r.rx, (p[1] - z) / r.rz) < 1;
function gap(a, b, at) {
  const A = rim(a, at(a)), B = rim(b, at(b));
  if (A.some((p) => inside(b, at(b), p))) return 0;
  return Math.min(...A.map((p) => Math.min(...B.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))));
}
const span = (a, b, at) => Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1]), drawn = (r) => r.home, now = (r) => [r.x, r.z];
const seconds = (m) => (m / FLY.cruise).toFixed(0).padStart(3);

for (const r of REGIONS) console.log(r.id.padEnd(12), 'kayma', shiftOf(r.id).join(', '), '| merkeze', Math.hypot(...r.home).toFixed(0), '->', Math.hypot(r.x, r.z).toFixed(0));
console.log(`seyir ${FLY.cruise} m/s, hızlı ${FLY.boost} m/s`);
for (const [p, q] of NEIGHBOURS) {
  const a = REGIONS.find((r) => r.id === p), b = REGIONS.find((r) => r.id === q), [g0, g1, c0, c1] = [gap(a, b, drawn), gap(a, b, now), span(a, b, drawn), span(a, b, now)];
  console.log(`${p}-${q}`.padEnd(26), `kenar ${g0.toFixed(0).padStart(3)} -> ${g1.toFixed(0).padStart(3)} m (${seconds(g0)} -> ${seconds(g1)} sn) | merkez ${c0.toFixed(0)} -> ${c1.toFixed(0)} m (${seconds(c0)} -> ${seconds(c1)} sn, hızlı ${(c1 / FLY.boost).toFixed(0)})`);
}
