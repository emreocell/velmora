import { hash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { defaultRelayUrls } from 'trystero';
import { audit, files, inspect, streaming } from './yayin-denetim.mjs';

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

function headers(dir, media) {
  const scripts = new Set(), cache = new Map();
  const fresh = 'no-cache, must-revalidate', immutable = 'public, max-age=31536000, immutable';
  for (const file of files(dir)) {
    if (/^assets\/[\w.-]+-[\w-]{8,}\.\w+$/.test(file)) cache.set('/' + file, immutable);
    if (!file.endsWith('.html')) continue;
    const html = readFileSync(join(dir, file), 'utf8').replace(/\r\n?/g, '\n');
    for (const [, body] of html.matchAll(/<script\b[^>]*>([^]*?)<\/script>/gi)) {
      if (body) scripts.add("'sha256-" + hash('sha256', body, 'base64') + "'");
    }
  }
  for (const path of ['/', '/oyun', '/kaynaklar', '/404', '/robots.txt', '/sitemap.xml', '/duello.json',
    '/audio/*', '/models/*', '/film/*', '/site/*', '/world/*', '/img/*', '/ui/*']) cache.set(path, fresh);
  const { sunucu } = JSON.parse(readFileSync(join(dir, 'duello.json'), 'utf8'));
  const sockets = new Set(defaultRelayUrls.map(url => origin(url, 'wss:')));
  if (sunucu) sockets.add(origin(sunucu, 'wss:'));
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
  for (const [path, value] of cache) lines.push(path, '  Cache-Control: ' + value);
  if (cache.size + 1 > 100 || lines.some(line => line.length > 2000)) throw Error('_headers Pages sınırını aşıyor');
  writeFileSync(join(dir, '_headers'), lines.join('\n') + '\n');
}

async function publish() {
  const { values } = parseArgs({ options: { adres: { type: 'string' }, medya: { type: 'string' } } });
  if (!values.adres) throw Error('node tools/yayin.mjs --adres https://… [--medya https://…]');
  const site = origin(values.adres), media = values.medya ? origin(values.medya) : '';
  if (site === media) throw Error('Aynı kök için --medya seçeneğini kaldırın.');
  const { name } = JSON.parse(readFileSync('game.config.json', 'utf8'));
  const errors = [];
  if (!name?.trim() || /[<>"&%]/.test(name)) throw Error('game.config.json — geçersiz ad');
  inspect(name, 'game.config.json', errors);
  if (errors.length) throw Error(errors.join('\n'));

  Object.assign(process.env, { SITE_URL: site, SITE_BASE: '/', MEDYA_URL: media });
  const out = resolve('yayin'), stage = mkdtempSync(resolve('.yayin-'));
  const pages = join(stage, 'site'), bucket = join(stage, 'medya');
  try {
    await build({ mode: 'pages', logLevel: 'warn', build: { outDir: pages } });
    mkdirSync(bucket);
    if (media) for (const path of files(pages).filter(streaming)) {
      mkdirSync(dirname(join(bucket, path)), { recursive: true });
      renameSync(join(pages, path), join(bucket, path));
    }
    headers(pages, media);
    const { sizes, unused, errors } = await audit(stage, site, media);
    if (errors.length) throw Error(errors.join('\n'));
    console.log('İstenmeyen dosyalar (' + unused.length + ')\n' + unused.join('\n'));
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
