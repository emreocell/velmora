// Yalnız arazinin çizim süresi, 1920×1080, sayfalar sırayla koşar: kartı paylaşan öbür işlerin gürültüsü ölçüme az karışır.
// shots/zemin-olc-plan.json: { looks: { ad: bakış }, tries: { ad: [[eski metin, yeni metin], ...] } } tries gölgelendiricide denenecek değişikliktir, "eski" önceki zemindir.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Sayfada çalışır; bir çizimin ms'si. */
const measure = async () => {
  const { renderer, scene, camera } = window.__oyun.game.ctx, LAYER = 9, DRAWS = 40, W = 1920, H = 1080, seen = [];
  const { WebGLRenderTarget } = await import('/node_modules/three/build/three.module.js'), target = window.__olcek ??= new WebGLRenderTarget(W, H), px = new Uint8Array(4);
  scene.traverse((o) => { if (o.material?.fragmentShader?.includes('uLandA')) { o.layers.enable(LAYER); seen.push(o); } });
  const mask = camera.layers.mask, draw = () => { renderer.clear(); renderer.render(scene, camera); }, wait = () => renderer.readRenderTargetPixels(target, 0, 0, 1, 1, px);
  camera.layers.set(LAYER); renderer.setRenderTarget(target); draw(); wait();
  const from = performance.now(); for (let i = 0; i < DRAWS; i++) draw(); wait(); const ms = (performance.now() - from) / DRAWS;
  renderer.setRenderTarget(null); camera.layers.mask = mask; for (const o of seen) o.layers.disable(LAYER);
  return ms;
};
/** Sayfada çalışır; tutan değişiklik sayısını döndürür. */
const alter = (swaps) => {
  const all = new Set(); let hit = 0; window.__oyun.game.ctx.scene.traverse((o) => { if (o.material?.fragmentShader?.includes('uLandA')) all.add(o.material); });
  for (const m of all) { for (const [a, b] of swaps) { if (m.fragmentShader.includes(a)) hit++; m.fragmentShader = m.fragmentShader.replace(a, b); } m.needsUpdate = true; }
  return hit;
};
const { looks, tries } = JSON.parse(readFileSync('shots/zemin-olc-plan.json', 'utf8'));
for (const [name, look] of Object.entries(looks)) {
  console.log(name);
  const runs = Object.entries(tries).map(([tag, swaps]) => ({ tag, old: tag === 'eski', look: [{ ...look, run: swaps.length ? `(${alter})(${JSON.stringify(swaps)})` : undefined }] }));
  writeFileSync('shots/zemin-olc.json', JSON.stringify({ duel: 14, measure: `(${measure})()`, runs }));
  spawnSync('node', [fileURLToPath(new URL('./cek.mjs', import.meta.url)), 'shots/zemin-olc.json'], { stdio: 'inherit' });
}
