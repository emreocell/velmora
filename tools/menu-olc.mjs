// node tools/menu-olc.mjs [--yol oyun,oyun?duello,oyun?birlikte] [--kez 3] [--kalite high] [--size 1600x900] [--kare klasör]
// `npm run build` çıktısını yerelden açar; menünün ne zaman göründüğünü, basılabildiğini ve sahnenin ne zaman geldiğini ölçer. İlk ziyaret boş, sonrakiler dolu önbellekledir.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { alone, free, take } from './kilit.mjs';

const { values: arg } = parseArgs({ options: { yol: { type: 'string', default: 'oyun,oyun?duello,oyun?birlikte' }, kez: { type: 'string', default: '3' }, kalite: { type: 'string', default: 'high' }, size: { type: 'string', default: '1600x900' }, kare: { type: 'string' } } });
const [width, height] = arg.size.split('x').map(Number), SCENE_MS = 90_000, AT = [300, 1000, 2000];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const place = await take(); if (!place) { console.error('sıra dolu'); process.exit(3); }

/** Sayfada her karede bakar; ilk anlar `__an` içinde kalır. */
const watch = () => {
  const at = window.__an = { uzun: 0 }, first = (key) => { at[key] ??= Math.round(performance.now()); };
  new PerformanceObserver((list) => { for (const e of list.getEntries()) at.uzun = Math.max(at.uzun, Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.name === 'first-contentful-paint') at.boya = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true });
  const look = () => {
    const seen = [...document.querySelectorAll('.page:not([hidden]) button[data-key]')].filter((b) => !b.hidden && b.checkVisibility({ opacityProperty: true }));
    if (seen.length) first('menu');
    if (seen.some((b) => !b.disabled && !b.closest('[inert]') && !/^(lang|settings|home|motion)/.test(b.dataset.key))) first('basilir');
    if (document.querySelector('canvas.hazir')) first('sahne'); else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

let server, browser, code = 0;
try {
  server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  const { port } = server.httpServer.address();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${width},${height}`] });
  await alone(async () => {
    for (const path of arg.yol.split(',')) for (let i = 0; i < Number(arg.kez); i++) {
      const page = await browser.newPage(); await page.setViewport({ width, height }); await page.evaluateOnNewDocument(watch);
      page.on('pageerror', (e) => { console.log('hata', String(e)); code = 1; });
      const url = `http://127.0.0.1:${port}/${path}${path.includes('?') ? '&' : '?'}q=${arg.kalite}`, began = Date.now();
      await page.goto(url, { waitUntil: 'commit' }).catch(() => page.goto(url, { waitUntil: 'domcontentloaded' }));
      if (arg.kare && i === 1) { mkdirSync(arg.kare, { recursive: true }); for (const ms of AT) { await wait(Math.max(0, ms - (Date.now() - began))); await page.screenshot({ path: join(arg.kare, `${path.replace(/\W/g, '-')}-${ms}.png`) }); } }
      await page.waitForFunction(() => window.__an?.sahne, { timeout: SCENE_MS });
      console.log(path.padEnd(16), i ? 'dolu' : 'boş ', JSON.stringify(await page.evaluate(() => window.__an))); await page.close();
    }
  });
} catch (e) { console.error(e); code = 1; } finally { await browser?.close(); await server?.close(); free(); }
process.exit(code);
