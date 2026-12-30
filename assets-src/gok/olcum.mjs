/** Göğün ekran kartı süresi: node assets-src/gok/olcum.mjs. `diyar` lab'ının geçiş tablosunu üç kalitede okur, shots/gok-olcum.txt'e yazar.
 *  Çekim aracıyla aynı kilidi tutar: aynı anda tek Chrome. Kare tavanı kapalıdır; yoksa boş kalan kart saatini düşürür, süreler şişer. */
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { hush } from '../../tools/kilit.mjs';

const SIZE = { width: 1920, height: 1080 }, LOCK = join(tmpdir(), 'oyun-gpu.lock'), LOCK_WAIT = 150000, TABLE_WAIT = 70000;
/** Tabloda göğe ait satırlar. */
const SKY = /^(gök|bulut|bulut hacmi|bulut ışığı|bulut huzmesi|bulut teli|huzme|bulut-denizi)\s/;
const holder = () => { try { process.kill(Number(readFileSync(join(LOCK, 'pid'), 'utf8')), 0); return true; } catch { try { return Date.now() - statSync(LOCK).mtimeMs < 5000; } catch { return false; } } };

for (const began = Date.now(); ;) {
  try { mkdirSync(LOCK); writeFileSync(join(LOCK, 'pid'), String(process.pid)); break; } catch {
    if (!holder()) { rmSync(LOCK, { recursive: true, force: true }); continue; }
    if (Date.now() - began > LOCK_WAIT) { console.error('ekran kartı kilidi dolu'); process.exit(3); }
    await new Promise((r) => setTimeout(r, 150));
  }
}
await hush();
const lines = [];
let server, browser;
try {
  server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  for (const quality of ['high', 'mid', 'low']) {
    const page = await browser.newPage(); await page.setViewport(SIZE);
    page.on('pageerror', (e) => lines.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/lab.html?lab=diyar&q=${quality}&olcum=yer`);
    await page.waitForFunction(() => window.__tablo || window.__lab?.error, { timeout: TABLE_WAIT });
    const table = await page.evaluate(() => window.__tablo ?? window.__lab.error), rows = table.split('\n'), sky = rows.filter((r) => SKY.test(r));
    const sums = sky.map((r) => (r.slice(20).match(/.{7}/g) ?? []).map(Number)).reduce((a, b) => b.map((v, i) => v + (a[i] ?? 0)), []);
    lines.push(`== ${quality}`, rows[0], ...sky, 'GÖK TOPLAMI'.padEnd(20) + sums.map((v) => v.toFixed(2).padStart(7)).join(''), ...rows.filter((r) => /^(BÜTÜN|işlemci)/.test(r)));
    if (quality === 'low') lines.unshift(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'kart adı gizli'; }));
    await page.close();
  }
} catch (e) { lines.push(String(e)); process.exitCode = 1; } finally { await browser?.close(); await server?.close(); rmSync(LOCK, { recursive: true, force: true }); }
mkdirSync('shots', { recursive: true }); writeFileSync('shots/gok-olcum.txt', lines.join('\n')); console.log(lines.join('\n'));
process.exit();
