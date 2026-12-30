/** Bütün sayfanın tek görüntüsü: node assets-src/site/tam.mjs <çıktı.jpg> [1920x1080]. Her film kendi yerinde oynarken çekilir; sunucu 4395'te açık olmalı. SAYFA=en İngilizcesi. */
import puppeteer from 'puppeteer-core';
import { free, take } from '../../tools/kilit.mjs';

const [OUT, size = '1920x1080'] = process.argv.slice(2), [width, height] = size.split('x').map(Number), STEP = 0.7, REST = 900, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (!(await take(900000))) { console.error('çekim yeri yok'); process.exit(2); }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(), hand = width < 900; await page.setViewport({ width, height, isMobile: hand, hasTouch: hand }); await page.goto(`${process.env.SITE ?? 'http://127.0.0.1:4395/'}?dil=${process.env.SAYFA ?? 'tr'}`, { waitUntil: 'load' }); await sleep(REST);
  /* svh ekrandan uzun çekimde büyümesin diye bölüm boyları sabitlenir. */
  const tall = await page.evaluate(() => { for (const s of document.querySelectorAll('section')) s.style.height = `${s.offsetHeight}px`; return document.documentElement.scrollHeight; });
  for (let y = 0; y < tall; y += height * STEP) { await page.evaluate((to) => window.scrollTo({ top: to, behavior: 'instant' }), y); await sleep(REST); }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' })); await page.addStyleTag({ content: '.cubuk{position:absolute!important}' }); await sleep(REST);
  await page.screenshot({ path: OUT, type: 'jpeg', quality: 85, fullPage: true, captureBeyondViewport: true }); console.log(OUT, tall);
} finally { await browser.close(); free(); }
