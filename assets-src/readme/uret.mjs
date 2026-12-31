/** README'leri ve adı taşıyan resimleri yazar: node assets-src/readme/uret.mjs [--adres https://…] [--metin] [ad ...]
 *  --adres oyunun yayındaki adresidir, `ayar.json`da kalır; boş metin yer tutucuya döner. --metin resimleri atlar. Ad verilirse yalnız o resimler çizilir. */
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { free, take } from '../../tools/kilit.mjs';
import { pages } from './metin.mjs';
import { FLOW } from './sozler.mjs';

const args = process.argv.slice(2), at = args.indexOf('--adres'), setting = 'assets-src/readme/ayar.json', OUT = 'docs/readme';
if (at >= 0) { const [, given = ''] = args.splice(at, 2); if (given && !/^https:\/\/[^\s"<>]+$/.test(given)) { console.error('adres https:// ile başlamalı'); process.exit(2); } writeFileSync(setting, `${JSON.stringify({ ...JSON.parse(readFileSync(setting, 'utf8')), adres: given })}\n`); }
for (const [file, text] of Object.entries(pages())) { writeFileSync(file, text); console.log(file); }
const only = args.filter((a) => !a.startsWith('--')); if (args.includes('--metin')) process.exit(0);

const game = JSON.parse(readFileSync('game.config.json', 'utf8')), plate = (name) => `/assets-src/readme/kare/${name}.webp`, LANGS = ['en', 'tr'];
const INK = { dark: { ink: '#F4EBDA', gold: '#F0BC49' }, light: { ink: '#1D2442', gold: '#C98A12' } };
/** Kapaktaki kahramanın eli ve oradan çıkan yay, 2400 en üstünden. */
const ARC = { x: 2030, y: 362, r: 268, hand: Math.PI * .775, end: Math.PI * 2.42 };
/** `drop` bütün sahneyi aşağı alır; paylaşım resmi kapaktan uzundur, altı boş kalmasın. En çok 78, karenin üst payı kadar. */
const cover = (lang, h, edges, drop = 0) => ({ w: 2400, h, body: `<div id="kapak" style="height:${h}px;--iner:${drop}px"><i class="gok"></i><h1>${game.name}</h1><p>${game.tagline[lang].replace(/([.!?]) /g, '$1<br>')}</p></div>`, script: `const k = document.getElementById('kapak'); m.skyArc(k, ${JSON.stringify({ w: 2400, h, ...ARC, y: ARC.y + drop })}); ${edges ? `m.brushEdges(k, { w: 2400, h: ${h} });` : ''}` });
const strip = (shots, options) => ({ w: 1800, h: options.h, body: '<div id="serit"></div>', script: `await m.panels(document.getElementById('serit'), ${JSON.stringify(shots.map((s) => ({ ...s, src: plate(s.src) })))}, ${JSON.stringify({ w: 1800, ...options })});` });
const flow = (lang, theme, narrow) => { const [w, h] = narrow ? [920, 2040] : [2000, 1010]; return { w, h, body: `<div id="akis" class="${theme}"></div>`, script: `await m.flow(document.getElementById('akis'), ${JSON.stringify(FLOW[lang])}, ${JSON.stringify({ w, h, narrow, ...INK[theme], shots: ['duello-1', 'duello-2'].map(plate) })});` }; };

const JOBS = {
  ...Object.fromEntries(LANGS.map((lang) => [`kapak-${lang}.webp`, { ...cover(lang, 1080, true), quality: 88 }])),
  'sosyal.jpg': { ...cover('en', 1200, false, 78), scale: 1280 / 2400, quality: 90 },
  'elementler.webp': { ...strip([{ src: 'ates', focus: .56, zoom: 1.12, rise: .5 }, { src: 'ayaz', focus: .62, zoom: 1.12, rise: .6 }, { src: 'ruzgar', focus: .6, zoom: 1.05, rise: .4 }, { src: 'simsek', focus: .52, zoom: 1.2, rise: .4 }], { h: 660, lean: 120, gap: 16 }), quality: 86 },
  'filmler.webp': { ...strip([{ src: 'film-acilis', focus: .5 }, { src: 'film-turna', focus: .56 }, { src: 'film-geyik', focus: .48 }, { src: 'film-kapanis', focus: .52 }], { h: 600, lean: -120, gap: 16, seed: 12 }), quality: 86 },
  ...Object.fromEntries(LANGS.flatMap((lang) => ['dark', 'light'].flatMap((theme) => [false, true].map((narrow) => [`akis-${lang}-${theme}${narrow ? '-dar' : ''}.webp`, { ...flow(lang, theme, narrow), quality: 88 }])))),
};

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = createServer((req, res) => {
  const path = normalize(decodeURI(req.url.split('?')[0])); if (path.length < 2) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/assets-src/readme/cizim.css"><body></body>'); return; }
  try { const file = readFileSync(join(process.cwd(), path)); res.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream'); res.end(file); } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const asked = Date.now(); if (!(await take(900000))) { console.error('çekim yeri yok'); process.exit(3); }
const began = Date.now(); const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars'] });
try {
  const page = await browser.newPage(); let name = ''; page.on('pageerror', (e) => { console.error(name, String(e)); process.exitCode = 1; }); page.on('requestfailed', (r) => { console.error(name, r.url()); process.exitCode = 1; });
  for (const [file, { w, h, body, script, scale = 1, quality }] of Object.entries(JOBS)) {
    name = file; if (only.length && !only.some((o) => name.startsWith(o))) continue;
    await page.setViewport({ width: w, height: h, deviceScaleFactor: scale }); await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(async (html, code) => { document.body.innerHTML = html; await Promise.all(['500 40px Logo', '400 40px Baslik', '400 30px Govde', '600 30px Govde'].map((f) => document.fonts.load(f))); const m = await import('/assets-src/readme/cizim.js'); await new Function('m', `return (async () => { ${code} })()`)(m); }, body, script);
    const path = join(OUT, name), jpeg = name.endsWith('.jpg'); await page.screenshot({ path, type: jpeg ? 'jpeg' : 'webp', quality, omitBackground: !jpeg }); console.log(path, Math.round(statSync(path).size / 1000), 'KB');
  }
  console.log(`çizim ${Math.round((Date.now() - began) / 1000)} sn, sırada bekleme ${Math.round((began - asked) / 1000)} sn`);
} finally { await browser.close(); server.close(); free(); }
