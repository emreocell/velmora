/** Göğün kanıt levhaları: node assets-src/gok/kanit.mjs. kanit.json'daki (varsa shots/gok-istek.json) kareleri tek tarayıcıda çeker, döşeyip shots/'a yazar.
 *  Çekim aracıyla aynı kilidi tutar. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';

const HERE = dirname(fileURLToPath(import.meta.url)), LOCK = join(tmpdir(), 'oyun-gpu.lock'), LOCK_WAIT = 185000, READY = 60000, WISH = 'shots/gok-istek.json';
const sheets = JSON.parse(readFileSync(existsSync(WISH) ? WISH : join(HERE, 'kanit.json'), 'utf8'));
const holder = () => { try { process.kill(Number(readFileSync(join(LOCK, 'pid'), 'utf8')), 0); return true; } catch { try { return Date.now() - statSync(LOCK).mtimeMs < 5000; } catch { return false; } } };
for (const began = Date.now(); ;) {
  try { mkdirSync(LOCK); writeFileSync(join(LOCK, 'pid'), String(process.pid)); break; } catch {
    if (!holder()) { rmSync(LOCK, { recursive: true, force: true }); continue; }
    if (Date.now() - began > LOCK_WAIT) { console.error('ekran kartı kilidi dolu'); process.exit(3); }
    await new Promise((r) => setTimeout(r, 150));
  }
}
let server, browser;
try {
  mkdirSync('shots/gok', { recursive: true });
  server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const page = await browser.newPage(), logs = new Set();
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) logs.add(m.text().slice(0, 1500)); }); page.on('pageerror', (e) => logs.add(String(e)));
  for (const sheet of sheets) {
    const [width, height] = (sheet.size ?? '1280x720').split('x').map(Number); await page.setViewport({ width, height });
    let open = '';
    for (const [i, cell] of sheet.cells.entries()) {
      if (cell.file) continue;
      const url = `http://127.0.0.1:${server.httpServer.address().port}/lab.html?lab=${cell.lab ?? sheet.lab ?? 'diyar'}&q=${cell.q ?? 'high'}&${cell.query}`;
      if (url !== open) { await page.goto(url); await page.waitForFunction(() => window.__lab, { timeout: READY }); open = url; }
      const error = await page.evaluate(() => window.__lab.error); if (error) logs.add(error);
      await page.evaluate((t) => window.__lab.seek(t), cell.t ?? 1);
      cell.file = `shots/gok/${sheet.out.replace(/\..*/, '')}-${i}.png`; await page.screenshot({ path: cell.file });
    }
  }
  console.log([...logs].slice(0, 12).join('\n').slice(0, 5000));
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser?.close(); await server?.close(); rmSync(LOCK, { recursive: true, force: true }); }
const done = spawnSync(process.env.PYTHON ?? 'python', [join(HERE, 'dose.py')], { input: JSON.stringify(sheets), encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
console.log(done.stdout + done.stderr);
process.exit();
