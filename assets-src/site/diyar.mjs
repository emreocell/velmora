/** Dünya bölümünün altı resmi, oyunun kendisinden: node assets-src/site/diyar.mjs <klasör> [1920x1080] [bakışlar.json]. Bakışlar `src/labs/siteDiyar.ts`deki View biçimindedir. */
import { mkdirSync, readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { free, take } from '../../tools/kilit.mjs';

const [OUT, size = '1920x1080', from = 'assets-src/site/diyar.json'] = process.argv.slice(2), views = JSON.parse(readFileSync(from, 'utf8')), [width, height] = size.split('x').map(Number), place = await take(900000);
if (!place) { console.error('çekim yeri yok'); process.exit(2); }
mkdirSync(OUT, { recursive: true }); let server, browser;
try {
  server = await createServer({ cacheDir: `node_modules/.vite-${place}`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 300000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('hata', String(e).slice(0, 400))); await page.setViewport({ width, height });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/lab.html?lab=siteDiyar&q=high`); await page.waitForFunction(() => window.__lab, { timeout: 240000 });
  const error = await page.evaluate(() => window.__lab.error); if (error) throw new Error(error);
  await page.addStyleTag({ content: 'body > *:not(#app), #app > *:not(canvas) { display: none !important; }' });
  for (const [name, view] of Object.entries(views)) { await page.evaluate((v) => window.__diyar(v), view); await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(name); }
} finally { await browser?.close(); await server?.close(); free(); }
process.exit(0);
