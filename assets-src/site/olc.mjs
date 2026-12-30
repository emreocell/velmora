/** Sayfanın hızını ölçer: node assets-src/site/olc.mjs <adres> [mobil]. Derlenmiş sayfada çalıştırılır (npx vite preview). Bölümlerde durup kare süresini, filmler oynarken, seçim değişirken ve bölüme ilk girişte alır. */
import puppeteer from 'puppeteer-core';
import { alone, free, take } from '../../tools/kilit.mjs';

const HOME = process.argv[2] ?? 'http://127.0.0.1:4395/', phone = process.argv[3] === 'mobil', SETTLE = 2600, SPELL = 2200, SLOW = 4, MB = 1e6;
/** [bölüm, ölçüm sürerken basılacak düğme] */
const STOPS = [['bas'], ['oyun'], ['oyun', '.dortlu button:nth-child(2)'], ['icinden'], ['bosslar'], ['bosslar', '.sira [data-boss=turna]'], ['bosslar', '.sira [data-boss=ejder]'], ['bosslar', '#dovus'], ['silahlar'], ['silahlar', '[data-silah=asa]'], ['silahlar', '[data-element=buz]'], ['dunya'], ['dunya', '[data-yer=ayaz] button'], ['at'], ['at', '.haller button:nth-child(2)'], ['duello'], ['kapanis']];
if (!(await take(900000))) { console.error('çekim yeri yok'); process.exit(2); }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const { quiet } = await alone(async () => {
    const page = await browser.newPage(), sizes = new Map(), net = await page.createCDPSession(), urls = new Map(); await net.send('Network.enable'); let where = 'ilk ekran';
    net.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url)); net.on('Network.dataReceived', (e) => { const u = urls.get(e.requestId); if (u?.startsWith('http')) { const s = sizes.get(u) ?? { n: 0, where }; s.n += e.encodedDataLength || e.dataLength; sizes.set(u, s); } });
    await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { width: 1920, height: 1080 }); if (phone) await page.emulateCPUThrottling(SLOW);
    await page.evaluateOnNewDocument(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver((l) => { window.__lcp = l.getEntries().at(-1).startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); });
    await page.goto(HOME, { waitUntil: 'load' }); await sleep(SETTLE); console.log(`en büyük boya ${Math.round(await page.evaluate(() => window.__lcp))} ms`);
    for (const [id, pick] of STOPS) {
      where = `${id} ${pick ?? ''}`; if (pick) await page.evaluate((q) => document.getElementById(q).scrollIntoView({ behavior: 'instant' }), id); if (pick) await sleep(400);
      const d = await page.evaluate((s, q, ms) => new Promise((done) => { if (q) document.getElementById(s).querySelector(q).click(); else document.getElementById(s).scrollIntoView({ behavior: 'instant' }); const times = []; let last = performance.now(); const from = last, step = (now) => { times.push(now - last); last = now; if (now - from < ms) requestAnimationFrame(step); else done(times.slice(1)); }; requestAnimationFrame(step); }), id, pick, SPELL);
      const s = [...d].sort((a, b) => a - b); console.log(where.padEnd(38), `${((1000 * d.length) / d.reduce((a, b) => a + b, 0)).toFixed(1)} kare/sn`, `p95 ${s[Math.floor(s.length * 0.95)].toFixed(1)} ms`, `en uzun ${s.at(-1).toFixed(0)} ms`);
    }
    const all = [...sizes], sum = (l) => (l.reduce((t, [, s]) => t + s.n, 0) / MB).toFixed(2); console.log(`ilk ekran ${sum(all.filter(([, s]) => s.where === 'ilk ekran'))} MB, gezinti sonunda ${sum(all)} MB, kayma ${(await page.evaluate(() => window.__cls)).toFixed(4)}`);
    console.log('en büyükler:', all.sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([u, s]) => `${u.split('/').pop()} ${(s.n / MB).toFixed(2)} (${s.where.trim()})`).join(', '));
  });
  if (!quiet) console.log('başka çekim sürerken ölçüldü, sayılar kötü çıkabilir');
} finally { await browser.close(); free(); }
