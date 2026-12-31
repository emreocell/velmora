/** README'yi GitHub'ın kendi çevirisiyle yerelde açar, kırık resim ve bağlantıyı sınar, tam sayfa görüntü alır: node assets-src/readme/bak.mjs [dosya ...]
 *  Çeviri `gh api markdown` ile yapılır; hiçbir şey yayımlanmaz. Görüntüler shots/tanitim altında kalır. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';
import { free, take } from '../../tools/kilit.mjs';
import { PAGES } from './metin.mjs';

const OUT = 'shots/tanitim/sayfa', MOST = 15e6, CSS = 'https://cdn.jsdelivr.net/npm/github-markdown-css@5/github-markdown.css', files = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PAGES).filter((f) => f.endsWith('.md'));
mkdirSync(OUT, { recursive: true }); let bad = 0; const fail = (text) => { console.error('✗', text); bad++; };
const slug = (heading) => heading.replace(/<[^>]+>/g, '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
const css = await (await fetch(CSS)).text(), html = {};
for (const file of files) {
  const text = readFileSync(file, 'utf8'); html[file] = execFileSync('gh', ['api', 'markdown', '--input', '-'], { input: JSON.stringify({ text, mode: 'gfm' }), encoding: 'utf8' });
  const heads = new Set([...text.matchAll(/^#+ (.+)$/gm)].map(([, h]) => slug(h)));
  const links = new Set([...html[file].matchAll(/(?:href|src|srcset)="([^"]+)"/g)].map(([, u]) => u.replaceAll('&amp;', '&'))), outside = [...links].filter((u) => /^https?:/.test(u));
  for (const u of links) if (u.startsWith('#')) { if (!heads.has(decodeURIComponent(u.slice(1)))) fail(`${file}: başlık yok ${u}`); } else if (!/^https?:/.test(u) && !existsSync(decodeURI(u))) fail(`${file}: dosya yok ${u}`);
  await Promise.all(outside.map(async (u) => { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) }); if (r.status >= 400) (r.status === 403 || r.status === 429 ? console.log : fail)(`${file}: ${r.status} ${u}`); } catch (e) { fail(`${file}: ${u} ${e.message}`); } }));
  console.log(file, links.size, 'bağlantı ve resim sınandı');
}
const used = Object.values(html).join(''), total = readdirSync('docs/readme').reduce((sum, f) => { if (!used.includes(`docs/readme/${f}`) && f !== 'sosyal.jpg') console.log('kullanılmıyor:', f); return sum + statSync(join('docs/readme', f)).size; }, 0);
console.log('docs/readme', (total / 1e6).toFixed(1), 'MB'); if (total > MOST) fail('resimler 15 MB üstünde');

const TYPES = { '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = createServer((req, res) => {
  const path = decodeURI(req.url.split('?')[0]).slice(1); if (html[path]) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(`<!doctype html><meta name="viewport" content="width=device-width"><style>${css} body{margin:0;background:var(--bgColor-default)} .markdown-body{max-width:1012px;box-sizing:border-box;margin:0 auto;padding:32px} @media(min-width:1012px){.markdown-body{max-width:900px}} @media(max-width:767px){.markdown-body{padding:16px}} img{max-width:100%}</style><article class="markdown-body">${html[path]}</article>`); return; }
  try { const data = readFileSync(join(process.cwd(), normalize(path))); res.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream'); res.end(data); } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r)); if (!(await take(900000))) { console.error('çekim yeri yok'); process.exit(3); }
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars'] });
try {
  const page = await browser.newPage();
  // Hareketli görüntü sayfadaki <img> içinde gerçekten oynuyor mu: bir saniye arayla iki kare farklı olmalı.
  const first = Object.keys(html)[0]; await page.setViewport({ width: 1280, height: 900 }); await page.goto(`http://127.0.0.1:${server.address().port}/${first}`, { waitUntil: 'load' });
  const reel = await page.$('img[src$="hareket.webp"]'); if (reel) { await reel.scrollIntoView(); const shot = () => reel.screenshot({ encoding: 'base64' }), before = await shot(); await new Promise((r) => setTimeout(r, 1000)); if (before === (await shot())) fail('hareket.webp oynamıyor'); else console.log('hareket.webp oynuyor'); }
  for (const file of Object.keys(html)) for (const theme of ['dark', 'light']) for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900, deviceScaleFactor: width < 500 ? 2 : 1 }); await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]); await page.goto(`http://127.0.0.1:${server.address().port}/${file}`, { waitUntil: 'load' });
    const broken = await page.evaluate(async () => { await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); return [...document.images].filter((i) => !i.naturalWidth).map((i) => i.currentSrc || i.src).concat(document.documentElement.scrollWidth > innerWidth ? [`yana taşma ${document.documentElement.scrollWidth}`] : []); });
    broken.forEach((b) => fail(`${file} ${theme} ${width}: ${b}`)); await page.screenshot({ path: `${OUT}/${file.replace(/\.md$/, '')}-${theme}-${width}.png`, fullPage: true });
  }
} finally { await browser.close(); server.close(); free(); }
console.log(bad ? `✗ ${bad} hata` : '✓ resimler ve bağlantılar sağlam'); process.exit(bad ? 1 : 0);
