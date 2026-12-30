// Arazi pikseli başına doku örneğini sayar (eski/yeni): gölgelendiriciye sayaç takar, yalnız araziyi kayan noktalı hedefe çizer.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Sayfada çalışır. */
const count = async () => {
  const { renderer, scene, camera } = window.__oyun.game.ctx, LAYER = 9, SCALE = 100, W = 960, H = 540;
  const HEAD = `int taps = 0;
vec4 tapS(sampler2D s, vec2 u){ taps++; return texture(s, u); }
float tapS(highp sampler2DShadow s, vec3 u){ taps++; return texture(s, u); }
vec4 tapL(sampler2D s, vec2 u, float l){ taps++; return textureLod(s, u, l); }
vec4 tapL(highp sampler2DArray s, vec3 u, float l){ taps++; return textureLod(s, u, l); }
vec4 tapG(sampler2D s, vec2 u, vec2 a, vec2 b){ taps++; return textureGrad(s, u, a, b); }
vec4 tapG(highp sampler2DArray s, vec3 u, vec2 a, vec2 b){ taps++; return textureGrad(s, u, a, b); }
`, NAMES = { '': 'tapS(', '2D': 'tapS(', Lod: 'tapL(', Grad: 'tapG(' }, seen = [], code = new Map();
  scene.traverse((o) => {
    const m = o.material; if (!m?.fragmentShader?.includes('uLandA')) return;
    seen.push(o); o.layers.enable(LAYER); if (!code.has(m)) code.set(m, m.fragmentShader);
  });
  for (const m of code.keys()) { m.fragmentShader = HEAD + code.get(m).replace(/\btexture(2D|Lod|Grad)?\(/g, (_, k = '') => NAMES[k]).replace(/gl_FragColor = vec4\(paintFog[^;]*;/, `gl_FragColor = vec4(float(taps) / ${SCALE}., 1., 0., 1.);`); m.needsUpdate = true; }
  const { WebGLRenderTarget, FloatType } = await import('/node_modules/three/build/three.module.js'), target = window.__sayac ??= new WebGLRenderTarget(W, H, { type: FloatType });
  const mask = camera.layers.mask, auto = renderer.autoClear; camera.layers.set(LAYER); renderer.setRenderTarget(target); renderer.autoClear = true; renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
  const px = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(target, 0, 0, W, H, px); renderer.setRenderTarget(null); camera.layers.mask = mask; renderer.autoClear = auto;
  for (const [m, was] of code) { m.fragmentShader = was; m.needsUpdate = true; }
  for (const o of seen) o.layers.disable(LAYER);
  const n = []; for (let i = 0; i < px.length; i += 4) if (px[i + 1] > .5) n.push(px[i] * SCALE);
  n.sort((a, b) => a - b); return { ortalama: +(n.reduce((a, b) => a + b, 0) / n.length).toFixed(1), yuzde95: Math.round(n[Math.floor(n.length * .95)]), piksel: n.length };
};
const run = `(${count})()`, look = (name, site, at, turn, pitch) => ({ name: '', site, at, turn, pitch, run });
const looks = [look('koy1', 'altinova', [4, 22], .1, -.42), look('koy3', 'altinova', [6, -30], 3.1, -.3), look('cayir', 'altinova', [-30, 110], .4, -.3), look('ayna', 'rihtim', [0, 4], -1.2, -.35), look('orman', undefined, [-360, -252], .4, -.35), look('kum', undefined, [642, 402], 2.2, -.35), look('kar', undefined, [324, -48], .4, -.35), look('kul', undefined, [36, -636], .4, -.35), look('yol', undefined, [-264, 576], 1.2, -.35)];
writeFileSync('shots/zemin-say.json', JSON.stringify({ runs: [{ old: true, look: looks }, { look: looks }] }));
process.exit(spawnSync('node', [fileURLToPath(new URL('./cek.mjs', import.meta.url)), 'shots/zemin-say.json'], { stdio: 'inherit' }).status ?? 1);
