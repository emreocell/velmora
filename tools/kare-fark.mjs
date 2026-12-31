// CHROME=... node tools/kare-fark.mjs --lab birlikte --query ekran=giris --t 0 --out shots/once.png
// node tools/kare-fark.mjs shots/once.png shots/sonra.png
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { alone, free, take } from './kilit.mjs';

const options = Object.fromEntries(['lab', 'query', 'q', 'size', 'seed', 't', 'out'].map(k => [k, { type: 'string' }]));
options.gpu = { type: 'boolean' };
const { values: args, positionals: files } = parseArgs({ options, allowPositionals: true });
if (args.lab ? !args.out : files.length !== 2) throw Error('--lab ad --out kare.png veya önce.png sonra.png gerekli');

async function capture(page, port) {
  const { lab, q = 'high', seed = '1', size = '960x540', t = '0', out } = args;
  const [width, height] = size.split('x').map(Number);
  if (!Number.isFinite(Number(t)) || Number(t) < 0) throw Error('Geçersiz zaman');
  const query = new URLSearchParams(args.query);
  for (const [k, v] of Object.entries({ lab, q, seed, tohum: seed })) query.set(k, v);
  await page.setViewport({ width, height });
  await page.setRequestInterception(true);
  page.on('request', r => /^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(r.url()) ? r.continue() : r.abort());
  // İlk otomatik adımın süresi yüklemeye bağlı. Lab yayımlanır yayımlanmaz saati tut.
  await page.evaluateOnNewDocument(time => {
    Object.defineProperty(window, '__lab', { configurable: true, set(run) {
      Object.defineProperty(window, '__lab', { value: run });
      if (!run.error) try { run.seek(time); } catch (e) { run.error = String(e); }
    } });
  }, Number(t));
  await page.goto(`http://127.0.0.1:${port}/lab.html?${query}`, { timeout: 120000 });
  await page.waitForFunction(() => window.__lab, { timeout: 180000 });
  // Arayüzün CSS animasyonlarını ve yazı tipi yükleme süresini dışarıda bırak.
  const { png, stats } = await page.evaluate(() => {
    if (window.__lab.error) throw Error(window.__lab.error);
    return { png: document.querySelector('#app canvas').toDataURL(), stats: window.__lab.stats() };
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
  console.log(out, query.toString(), size, 'seek', t, stats.calls, 'çağrı', stats.triangles, 'üçgen');
  if (args.gpu) {
    const { value, quiet } = await alone(() => page.evaluate(measure, Number(t)));
    console.log('GPU ms', value, quiet ? '' : '(başka çekim sürüyor)');
  }
}

// --gpu ile sabit adımda bütün lab karesi. Sorgular çakışmasın diye uyarlama kapalı kalmalı.
async function measure(start) {
  const gl = document.querySelector('#app canvas').getContext('webgl2'), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) throw Error('GPU süre sorgusu desteklenmiyor');
  const warm = 24, count = 120, queries = [], next = () => new Promise(requestAnimationFrame);
  for (let i = 1; i <= warm; i++) { await next(); window.__lab.seek(start + i / 60); }
  gl.getParameter(ext.GPU_DISJOINT_EXT);
  for (let i = 1; i <= count; i++) {
    await next();
    const q = gl.createQuery(); queries.push(q);
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    window.__lab.seek(start + (warm + i) / 60);
    gl.endQuery(ext.TIME_ELAPSED_EXT);
  }
  while (!gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE)) {
    if (gl.isContextLost()) throw Error('GPU bağlamı kayboldu');
    await next();
  }
  if (gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('GPU saati kesildi');
  const ms = queries.map(q => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b);
  for (const q of queries) gl.deleteQuery(q);
  return { count, p50: (ms[count / 2 - 1] + ms[count / 2]) / 2, p95: ms[Math.ceil(count * .95) - 1] };
}

async function compare(page) {
  return page.evaluate(async urls => {
    const read = async url => {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height);
    };
    const [a, b] = await Promise.all(urls.map(read));
    if (a.width !== b.width || a.height !== b.height) throw Error('Kare boyları farklı');
    let max = 0, sum = 0, over = 0;
    for (let i = 0; i < a.data.length; i++) {
      if (i % 4 === 3) continue;
      const d = Math.abs(a.data[i] - b.data[i]);
      max = Math.max(max, d); sum += d;
      if (d > 1) over++;
    }
    return { max, mean: sum / (a.width * a.height * 3), over };
  }, files.map(f => 'data:image/png;base64,' + readFileSync(f, 'base64')));
}

const place = await take();
if (!place) throw Error('Çekim sırası dolu');
let browser, server;
try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-networking'] });
  const page = await browser.newPage();
  page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  page.on('console', m => { if (m.type() === 'error') {
    console.error(m.location().url, m.text());
    if (!m.location().url?.endsWith('/hat/buz') || !m.text().includes('404')) process.exitCode = 1;
  } });
  if (args.lab) {
    server = await createServer({ cacheDir: `node_modules/.vite-${place}`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
    await server.listen();
    await capture(page, server.httpServer.address().port);
  } else {
    const diff = await compare(page);
    console.log('Mutlak RGB kanal farkı (0–255)', diff);
    if (diff.max > 1) process.exitCode = 1;
  }
} finally { await browser?.close(); await server?.close(); free(); }
