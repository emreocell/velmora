// npm run shot -- --lab <ad> --t 0,1.5 [--q high] [--size 1600x900] [--query "a=1&b=2"] [--out shots] [--bench]
// Kendi sunucusunu açar, Chrome'u gerçek ekran kartıyla penceresiz çalıştırır. Sıra kilit.mjs'de: birkaç çekim birlikte, --bench ölçümü yalnız.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { alone, free, take } from './kilit.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const lab = arg('lab'); if (!lab) { console.error('--lab gerekli'); process.exit(2); }
const [w, h] = arg('size', '1600x900').split('x').map(Number);
const out = arg('out', 'shots'); mkdirSync(out, { recursive: true });
const place = await take(); if (!place) { console.error('çekim sırası 4 dakikadır dolu'); process.exit(3); }
let server, browser, code = 0;
try {
  server = await createServer({ cacheDir: `node_modules/.vite-${place}`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  const { port } = server.httpServer.address();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] });
  const page = await browser.newPage(); await page.setViewport({ width: w, height: h });
  const logs = []; page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); }); page.on('pageerror', (e) => logs.push(`pageerror: ${e}`));
  await page.goto(`http://127.0.0.1:${port}/lab.html?lab=${lab}&q=${arg('q', 'high')}&${arg('query', '')}`);
  await page.waitForFunction(() => window.__lab, { timeout: 60000 }).catch(() => logs.push('lab 60 sn içinde hazır olmadı'));
  const err = await page.evaluate(() => window.__lab?.error); if (err) { logs.push(err); code = 1; } else {
    for (const t of arg('t', '0').split(',')) { await page.evaluate((x) => window.__lab.seek(x), Number(t)); const f = join(out, `${lab}-${t}.png`); await page.screenshot({ path: f }); console.log(f); }
    console.log('durum', JSON.stringify(await page.evaluate(() => window.__lab.stats())));
    if (process.argv.includes('--bench')) { const b = await alone(() => page.evaluate(() => window.__lab.bench())); console.log('kare ms (ekran kartı dahil)', b.value.toFixed(2), b.quiet ? '' : '(başka çekim sürerken ölçüldü, sayı yüksek çıkabilir)'); }
  }
  if (logs.length) { console.log([...new Set(logs)].slice(0, 20).join('\n').slice(0, 5000)); if (logs.some((l) => /error/i.test(l))) code = 1; }
} catch (e) { console.error(e); code = 1; } finally { await browser?.close(); await server?.close(); free(); }
process.exit(code);
