// node assets-src/doga/cek.mjs <plan.json> [çıktı klasörü] : tek Chrome'da çok bakış. Sunucu kilitten önce açılır, kilit kısa tutulur.
// plan: [{ lab, query, q, size: [e, b], bench, look: [{ name, t, run }] }]; run sayfada çalışan ifade, t o bakışta geçirilen saniye.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const plan = JSON.parse(readFileSync(process.argv[2], 'utf8')), out = process.argv[3] ?? 'shots', lock = join(tmpdir(), 'oyun-gpu.lock'), WAIT_MS = 540000;
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
await Promise.all([...new Set(plan.map((p) => p.lab))].map((l) => server.warmupRequest(`/src/labs/${l}.ts`)));
const alive = () => { try { process.kill(Number(readFileSync(join(lock, 'pid'), 'utf8')), 0); return true; } catch { try { return Date.now() - statSync(lock).mtimeMs < 5000; } catch { return false; } } };
const asked = Date.now();
for (;;) {
  try { mkdirSync(lock); writeFileSync(join(lock, 'pid'), String(process.pid)); break; } catch {
    if (!alive()) { rmSync(lock, { recursive: true, force: true }); continue; }
    if (Date.now() - asked > WAIT_MS) { console.error('ekran kartı kilidi dolu'); process.exit(3); }
    await new Promise((r) => setTimeout(r, 120));
  }
}
const began = Date.now(); let browser, code = 0;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  for (const p of plan) {
    const page = await browser.newPage(), [width, height] = p.size ?? [1280, 720], logs = []; await page.setViewport({ width, height });
    page.on('console', (m) => { if (['error', 'warn', 'info'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 3000)}`); }); page.on('pageerror', (e) => logs.push(`pageerror: ${e}`));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/lab.html?lab=${p.lab}&q=${p.q ?? 'high'}&${p.query ?? ''}`);
    await page.waitForFunction(() => window.__lab, { timeout: 90000 }).catch(() => logs.push('error: lab hazır olmadı'));
    const err = await page.evaluate(() => window.__lab?.error); let t = 0;
    if (err) logs.push(`error: ${err}`); else for (const l of p.look ?? []) {
      if (l.run) { const r = await page.evaluate(l.run); if (r !== undefined && r !== null) console.log(l.name, typeof r === 'string' ? r : JSON.stringify(r)); }
      t += l.t ?? 0.1; await page.evaluate((x) => window.__lab.seek(x), t);
      if (l.name && !l.skip) await page.screenshot(l.name.endsWith('.jpg') ? { path: join(out, l.name), quality: 92 } : { path: join(out, `${l.name}.png`) });
      if (l.bench) { const ms = []; for (let i = 0; i < 3; i++) ms.push(await page.evaluate(() => window.__lab.bench(60))); console.log(l.name, 'ms', ms.map((v) => v.toFixed(2)).join(' '), JSON.stringify(await page.evaluate(() => { const { log, ...s } = window.__lab.stats(); return s; }))); }
    }
    if (logs.length) console.log([...new Set(logs)].slice(0, 12).join('\n')); if (logs.some((l) => /error/.test(l))) code = 1;
    await page.close();
  }
} catch (e) { console.error(e); code = 1; } finally { await browser?.close(); rmSync(lock, { recursive: true, force: true }); await server.close(); }
console.log(`bekleme ${((began - asked) / 1000).toFixed(0)} sn, çekim ${((Date.now() - began) / 1000).toFixed(0)} sn`);
process.exit(code);
