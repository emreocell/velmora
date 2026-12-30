/** Paylaşım resmi: sayfanın kendi kapanış çizimi ve logosu. node assets-src/site/paylasim.mjs (sunucu 4395'te açık olmalı). */
import puppeteer from 'puppeteer-core';
import { free, take } from '../../tools/kilit.mjs';

const URL = process.env.SITE ?? 'http://127.0.0.1:4395/', SETTLE = 2500, ONLY = '.cubuk,.kapanis .oyna,.kapanis::before,.kapanis::after{display:none!important}.kapanis{height:100vh!important;min-height:0!important;margin:0!important}.kapanis .zemin{top:0!important}.kapanis .yazi{top:44%!important}';
if (!(await take(600000))) { console.error('çekim yeri yok'); process.exit(2); }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 1200, height: 630 }); await page.goto(`${URL}?dil=tr`, { waitUntil: 'load' }); await page.addStyleTag({ content: ONLY });
  await page.evaluate(() => document.getElementById('kapanis').scrollIntoView()); await new Promise((r) => setTimeout(r, SETTLE)); await page.screenshot({ path: 'public/site/paylasim.jpg', type: 'jpeg', quality: 88 });
} finally { await browser.close(); free(); }
