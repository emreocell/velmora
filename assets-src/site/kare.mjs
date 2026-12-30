/** Siteden kare alır: node assets-src/site/kare.mjs <klasör> <1920x1080,390x844> <adım,adım>. Sunucu 4395'te açık olmalı (npx vite preview --port 4395).
 *  Adım: bölüm[:düğmenin seçicisi][@bekleme sn], ör. bosslar:[data-boss=turna]@2. Telefon ve tablet boyları dokunmatik açılır. SAYFA=en İngilizcesini, SAKIN=1 azaltılmış hareketi, PNG=1 kayıpsız resim çeker. */
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { free, take } from '../../tools/kilit.mjs';

const [OUT, sizes, steps] = process.argv.slice(2), HOME = process.env.SITE ?? 'http://127.0.0.1:4395/', WAIT = 1.6, TOUCH = 900;
if (!(await take(900000))) { console.error('çekim yeri yok'); process.exit(2); }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
mkdirSync(OUT, { recursive: true });
try {
  for (const size of sizes.split(',')) {
    const [width, height] = size.split('x').map(Number), hand = width < TOUCH, page = await browser.newPage(); page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) console.log(size, m.text().slice(0, 600)); }); page.on('pageerror', (e) => console.log(size, String(e))); page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') console.log(size, r.url(), r.failure()?.errorText); });
    await page.setViewport({ width, height, isMobile: hand, hasTouch: hand }); if (process.env.SAKIN) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(`${HOME}?dil=${process.env.SAYFA ?? 'tr'}`, { waitUntil: 'load' }); let shown = '';
    for (const step of steps.split(',')) {
      const [, id, pick, wait] = /^([\w-]+)(?::([^@]+))?(?:@([\d.]+))?$/.exec(step); if (id !== shown) { await page.evaluate((q) => document.getElementById(q).scrollIntoView({ behavior: 'instant' }), id); if (pick) await sleep(1); } shown = id;
      if (pick) await page.evaluate((s, q) => { document.querySelector(`#${s} ${q}`).click(); }, id, pick);
      await sleep(Number(wait ?? WAIT)); const file = `${OUT}/${size}-${id}${pick ? `-${pick.replace(/[^\w-]+/g, '_')}` : ''}${wait ? `-${wait}` : ''}`; await page.screenshot(process.env.PNG ? { path: `${file}.png` } : { path: `${file}.jpg`, type: 'jpeg', quality: 88 });
    }
    await page.close();
  }
} finally { await browser.close(); free(); }
