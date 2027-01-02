import { hash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { defaultRelayUrls } from 'trystero';
import { audit, files, inspect, streaming } from './yayin-denetim.mjs';
import { carry, place, versions } from './yayin-surum.mjs';

function origin(input, protocol = 'https:') {
  const url = new URL(input);
  if (url.protocol !== protocol || url.username || url.password || !url.hostname.includes('.') ||
      (protocol === 'https:' && (url.pathname !== '/' || url.port)) || url.search || url.hash) {
    throw Error('Kök alan adı gerekli (' + protocol + '//…)');
  }
  const errors = [];
  inspect(url.href, 'adres', errors);
  if (errors.length) throw Error(errors.join('\n'));
  return url.origin;
}

/** Sayfadan önce giden 103 yanıtı: betik ve stil, HTML beklenmeden istenir. Düello dünyayı indirmediği için dünya burada yok.
 *  103 içindeki `modulepreload`u Chrome en arka sıraya koyar (u=4), betik dünyanın arkasında kalır; `preload` öndedir (u=1). */
function early(html) {
  const links = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const path = /(?:src|href)="(\/assets\/[^"]+)"/.exec(tag)?.[1];
    if (path) links.push('<' + path + '>; rel=preload; as=' + (path.endsWith('.css') ? 'style' : 'script') + '; crossorigin');
  }
  return links.join(', ');
}

function headers(dir, media, table, site) {
  const scripts = new Set(), cache = new Map();
  const fresh = 'no-cache, must-revalidate', immutable = 'public, max-age=31536000, immutable';
  for (const file of files(dir)) {
    if (file.startsWith('assets/') && !/^assets\/[\w.-]+-[\w-]{8,}\.\w+$/.test(file)) throw Error(file + ' özetsiz, bir yıl saklanamaz');
    if (!file.endsWith('.html')) continue;
    const html = readFileSync(join(dir, file), 'utf8').replace(/\r\n?/g, '\n');
    for (const [, body] of html.matchAll(/<script\b[^>]*>([^]*?)<\/script>/gi)) {
      if (body) scripts.add("'sha256-" + hash('sha256', body, 'base64') + "'");
    }
  }
  for (const path of ['/', '/oyun', '/kaynaklar', '/geri-bildirim', '/haftanin-koruyucusu', '/404', '/robots.txt', '/sitemap.xml', '/llms.txt', '/duello.json',
    '/audio/*', '/models/*', '/film/*', '/site/*', '/world/*', '/img/*', '/ui/*']) cache.set(path, fresh);
  // Tek kural: Pages en çok 100 kural okur. Bulunmayan dosyaya kendisi `no-store` der, 404 bir yıl saklanmaz.
  cache.set('/assets/*', immutable);
  for (const [path, version] of Object.entries(table)) cache.set('/v/' + version + '/' + path + '/*', immutable);
  const { sunucu, takim, birlikte } = JSON.parse(readFileSync(join(dir, 'duello.json'), 'utf8'));
  const sockets = new Set(defaultRelayUrls.map(url => origin(url, 'wss:')));
  for (const address of [sunucu, takim, birlikte]) if (address) sockets.add(origin(address, 'wss:'));
  // 'self' her tarayıcıda wss'i kapsamaz.
  sockets.add(site.replace(/^https/, 'wss'));
  const local = ["'self'", 'blob:', media].filter(Boolean).join(' ');
  const csp = [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
    "script-src 'self' 'wasm-unsafe-eval' " + [...scripts].join(' '), "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    'media-src ' + local, 'connect-src ' + local + ' data: stun: turn: turns: ' + [...sockets].join(' '),
  ].join('; ');
  const lines = ['/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)',
    '  Content-Security-Policy: ' + csp];
  for (const [path, value] of cache) {
    lines.push(path, '  Cache-Control: ' + value);
    if (path === '/oyun') lines.push('  Link: ' + early(readFileSync(join(dir, 'oyun.html'), 'utf8')));
  }
  if (cache.size + 1 > 100 || lines.some(line => line.length > 2000)) throw Error('_headers Pages sınırını aşıyor');
  writeFileSync(join(dir, '_headers'), lines.join('\n') + '\n');
}

async function publish() {
  const { values } = parseArgs({ options: { adres: { type: 'string' }, medya: { type: 'string' }, onceki: { type: 'string' } } });
  if (!values.adres) throw Error('node tools/yayin.mjs --adres https://… [--medya https://…] [--onceki <canlıdaki sürümün site klasörü>]');
  const site = origin(values.adres), media = values.medya ? origin(values.medya) : '';
  if (site === media) throw Error('Aynı kök için --medya seçeneğini kaldırın.');
  const { name } = JSON.parse(readFileSync('game.config.json', 'utf8'));
  const errors = [];
  if (!name?.trim() || /[<>"&%]/.test(name)) throw Error('game.config.json — geçersiz ad');
  inspect(name, 'game.config.json', errors);
  if (errors.length) throw Error(errors.join('\n'));

  const table = versions('public');
  Object.assign(process.env, { SITE_URL: site, SITE_BASE: '/', MEDYA_URL: media, OYUN_SURUM: JSON.stringify(table) });
  const out = resolve('yayin'), stage = mkdtempSync(resolve('.yayin-'));
  const pages = join(stage, 'site'), bucket = join(stage, 'medya');
  try {
    await build({ mode: 'pages', logLevel: 'warn', build: { outDir: pages } });
    mkdirSync(bucket);
    if (media) for (const path of files(pages).filter(streaming)) {
      mkdirSync(dirname(join(bucket, path)), { recursive: true });
      renameSync(join(pages, path), join(bucket, path));
    }
    place(pages, table);
    headers(pages, media, table, site);
    const kept = new Set(values.onceki ? carry(pages, values.onceki).map(path => 'site/' + path) : []);
    const { sizes, unused, errors } = await audit(stage, site, media);
    if (errors.length) throw Error(errors.join('\n'));
    const idle = unused.filter(key => !kept.has(key));
    console.log('İstenmeyen dosyalar (' + idle.length + ')\n' + idle.join('\n'));
    if (values.onceki) console.log('Önceki sürümden taşınan: ' + kept.size);
    writeFileSync(join(stage, '.uretim'), 'tools/yayin.mjs\n');
    const backup = join(stage, 'onceki');
    if (existsSync(out)) {
      const marker = join(out, '.uretim');
      if (!existsSync(marker) || readFileSync(marker, 'utf8') !== 'tools/yayin.mjs\n') throw Error('yayin/ betiğe ait değil. Üzerine yazılmadı.');
      renameSync(out, backup);
    }
    try { renameSync(stage, out); }
    catch (e) { if (existsSync(backup)) renameSync(backup, out); throw e; }
    if (existsSync(join(out, 'onceki'))) rmSync(join(out, 'onceki'), { recursive: true });
    console.table(sizes);
  } finally {
    if (existsSync(stage) && !existsSync(join(stage, 'onceki'))) rmSync(stage, { recursive: true });
  }
}

publish().catch(error => { console.error('Yayın hazırlanamadı.\n' + error.message); process.exitCode = 1; });
