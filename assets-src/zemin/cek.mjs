// npm script değil: `generate` ya da `node assets-src/zemin/cek.mjs [plan.json]`. Oyunun içinden aynı bakışların eski ve yeni zeminle resmi.
// plan (varsayılan shots/zemin-plan.json): { base, out, duel: karşılıklı ölçüm sayısı, measure: ölçen kod, runs: [{ old, q, size, query, lab, look: [{ name, at: [x, z, yaw, pitch, up] | site, run, keys, t, bench }] }] }
// old: true ise zemin kodu, dosya listesiyse yalnız o dosyalar `base` işlemesinden okunur; geri kalan çalışma ağacındandır.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const plan = JSON.parse(readFileSync(process.argv[2] ?? 'shots/zemin-plan.json', 'utf8')), out = plan.out ?? 'shots', base = plan.base ?? '79984b9';
const lock = join(tmpdir(), 'oyun-gpu.lock'), WAIT_MS = 200000, GL_ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'];
mkdirSync(out, { recursive: true });

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
const changed = new Set(git('diff', '--name-only', base, '--', 'src').split('\n').filter(Boolean));
const past = (only) => ({ name: 'eski-zemin', enforce: 'pre', load(id) {
  const file = relative(process.cwd(), id.split('?')[0]).replaceAll('\\', '/');
  return changed.has(file) && (only === true || only.includes(file)) && !id.includes('?raw') ? git('show', `${base}:${file}`) : null;
} });
const servers = {};
const serve = async (old) => (servers[old] ??= await (async () => {
  const s = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', cacheDir: `node_modules/.vite-zemin-${old ? 'eski' : 'yeni'}`, plugins: old ? [past(old)] : [] });
  await s.listen(); return s;
})());

const alive = () => { try { process.kill(Number(readFileSync(join(lock, 'pid'), 'utf8')), 0); return true; } catch { try { return Date.now() - statSync(lock).mtimeMs < 5000; } catch { return false; } } };
for (const asked = Date.now(); ;) {
  try { mkdirSync(lock); writeFileSync(join(lock, 'pid'), String(process.pid)); break; } catch {
    if (existsSync(lock) && !alive()) { rmSync(lock, { recursive: true, force: true }); continue; }
    if (Date.now() - asked > WAIT_MS) { console.error('ekran kartı kilidi dolu'); process.exit(3); }
    await new Promise((r) => setTimeout(r, 120));
  }
}

/** Sayfada çalışır: oyuna girer, arayüzü gizler, kahramanı istenen yere koyan `__git` işlevini kurar. */
const enter = async () => {
  const app = window.__oyun, { game, player, flow, model } = app, KEYS = ['forward', 'left', 'right', 'jump', 'dash', 'descend'];
  await app.arrivals; window.__lab.seek(0); model.actions.start(); app.ui.go('play'); app.director.cut(); game.ctx.renderer.domElement.id = 'resim';
  const css = document.createElement('style'); css.textContent = 'body *{visibility:hidden!important} #resim{visibility:visible!important}'; document.head.append(css);
  window.__tus = (keys) => { for (const k of KEYS) game.input.set('script', k, keys.includes(k)); };
  window.__git = ({ at, site, turn = 0, pitch = -0.25, up = 0, keys = [], hour }) => {
    if (site) { const s = app.world.homes.sites.map((h) => h.data ?? h).find((h) => h.id === site); at = [s.centre[0] + (at?.[0] ?? 0), s.centre[1] + (at?.[1] ?? 0)]; }
    if (hour !== undefined) game.ctx.atmosphere.hour = hour;
    window.__tus([]); player.spawn(at[0], at[1], turn);
    if (up > 0) { player.motion.pos.y += up; player.motion.mount(); }
    for (let i = 0; i < 40; i++) app.advance(1 / 60);
    player.rig.yaw = turn; player.rig.pitch = pitch; for (let i = 0; i < 40; i++) { player.rig.yaw = turn; player.rig.pitch = pitch; app.advance(1 / 60); }
    app.world.snap(); flow.journey.talks.length = 0; window.__tus(keys);
    return [at, player.position.y].flat().map((v) => Math.round(v));
  };
};
const began = Date.now(), kept = []; let browser, code = 0;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: GL_ARGS });
  for (const r of plan.runs) {
    const page = await browser.newPage(), [width, height] = r.size ?? [1280, 720], logs = [], lab = r.lab ?? 'oyun', tag = r.tag ?? (r.old ? 'eski' : 'yeni');
    await page.setViewport({ width, height });
    page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 1800)}`); }); page.on('pageerror', (e) => logs.push(`pageerror: ${e}`));
    const { port } = (await serve(r.old ?? false)).httpServer.address();
    await page.goto(`http://127.0.0.1:${port}/lab.html?lab=${lab}&q=${r.q ?? 'high'}&${r.query ?? ''}`);
    await page.waitForFunction(() => window.__lab, { timeout: 90000 }).catch(() => logs.push('error: lab hazır olmadı'));
    const err = await page.evaluate(() => window.__lab?.error); if (err) logs.push(`error: ${err}`);
    if (!err && lab === 'oyun') await page.evaluate(enter);
    let t = 0;
    if (!err) for (const l of r.look) {
      if (l.at || l.site) { const at = await page.evaluate((x) => window.__git(x), l); if (plan.verbose) console.log(l.name, at.join(',')); }
      if (l.run) { const v = await page.evaluate(l.run); if (v !== undefined && v !== null) console.log(l.name ?? '', JSON.stringify(v)); }
      t += l.t ?? 0.4; await page.evaluate((x) => window.__lab.seek(x), t);
      if (l.name) await page.screenshot({ path: join(out, `${l.name}-${tag}.jpg`), quality: 92 });
      if (l.bench) { const ms = []; for (let i = 0; i < 4; i++) ms.push(await page.evaluate(() => window.__lab.bench(60))); console.log(`${l.name ?? ''} ${tag} ms ${ms.map((v) => v.toFixed(2)).join(' ')}`); }
    }
    if (logs.length) console.log([...new Set(logs)].slice(0, 10).join('\n')); if (logs.some((l) => /error/.test(l))) code = 1;
    if (plan.duel) kept.push([tag, page, []]); else await page.close();
  }
  // Kart paylaşılırken adil ölçüm: açık sayfalar sırayla koşar, en iyisi ve ortancası yazılır.
  for (let i = 0; i < (plan.duel ?? 0); i++) for (const [, page, ms] of kept) { await page.bringToFront(); ms.push(await page.evaluate(plan.measure ?? 'window.__lab.bench(60)')); }
  for (const [tag, , ms] of kept) { ms.sort((a, b) => a - b); console.log(`${tag} en iyi ${ms.slice(0, 4).map((v) => v.toFixed(2)).join(' ')} ortanca ${ms[ms.length >> 1].toFixed(2)}`); }
} catch (e) { console.error(e); code = 1; } finally { await browser?.close(); rmSync(lock, { recursive: true, force: true }); await Promise.all(Object.values(servers).map((s) => s.close())); }
console.log(`${((Date.now() - began) / 1000).toFixed(0)} sn`);
process.exit(code);
