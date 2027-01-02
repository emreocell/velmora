import { isIP } from 'node:net';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { runnerImport } from 'vite';

const MAX_BYTES = 25_000_000, MAX_FILES = 20_000;
/** Sıkıştırılmış baytlar arasında rastgele `a@b.cd` çıkar; ikili dosyada bilinen bir uzantı aranır. */
const MAIL_IN_BINARY = /[\w.+-]{3,64}@[\w-]{3,}(?:\.[\w-]+)*\.(?:com|net|org|edu|gov|info|tr|io|dev|app|co|me|ai|de|uk|eu)\b/i;
const rules = [
  ['e-posta', /[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i],
  ['yerel yol', /(?:[a-z]:[\\/]+(?:users|documents and settings)\b|\/(?:home|Users)\/[\w.-]+\/|file:\/\/\/[\w])/i],
  ['anahtar', /(?<![\w])(?:-----BEGIN [\w ]*PRIVATE KEY-----|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{35}|gh[pousr]_[\w-]{20,}|github_pat_[\w-]{20,}|sk[-_](?:live_|test_|proj-)?[\w-]{16,}|xox[baprs]-[\w-]{12,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/i],
  ['anahtar', /(?:api[_-]?key|access[_-]?token|secret[_-]?key|password|authorization)["']?\s*[:=]\s*["'][^"' \r\n]{8,}["']|\bBearer\s+[\w.-]{16,}/i],
  ['lab.html', /\blab\.html\b/i],
  ['kaynak haritası', /sourceMappingURL\s*=|\.map$/i],
  ['geçici adres veya yer tutucu', /(?:\blocalhost\b|(?:https?|wss?):\/\/(?:[\w-]+\.)*(?:local|test|invalid|example|example\.(?:com|net|org)|ts\.net|pages\.dev|r2\.dev)\b|%(?:GAME_\w+|BASE_URL|SITE_META|MEDYA_URL|SITE_URL)%|\b(?:YOUR_DOMAIN|YOUR_GAME_NAME|TODO_DOMAIN)\b)/i],
];
export function inspect(content, file, errors, binary = false) {
  // Sıkıştırılmış baytlardaki rastlantısal kısa diziler yerine metin bloklarını tara.
  if (binary) content = content.match(/[\x20-\x7e]{10,}/g)?.join('\n') ?? '';
  const fail = (why, at) => errors.push(file + ' @' + at + ' — ' + why);
  for (const [why, re] of rules) {
    if (why === 'e-posta' && !content.includes('@')) continue;
    const match = (binary && why === 'e-posta' ? MAIL_IN_BINARY : re).exec(content);
    if (match) fail(why, match.index);
  }
  for (const m of content.matchAll(/(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?!\w|\.[\da-f]{2}\b)|(?<![\w:])(?:[\da-f]{0,4}:){2,7}[\da-f]{0,4}(?![\w:])/gi)) {
    const kind = isIP(m[0]);
    if (kind && m[0] !== '::' && (!binary || kind === 4 || content[m.index - 1] === '[')) { fail('IP', m.index); break; }
  }
}

export const streaming = path => /^(?:film\/[^/]+\.mp4|site\/.+\.mp4|audio\/muzik\/.+\.mp3)$/i.test(path);
export function files(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
    .map(e => join(e.parentPath, e.name).slice(root.length + 1).replaceAll('\\', '/')).sort();
}

// Tarayıcıda sonradan birleştirilen yollar.
async function catalogue(html, need) {
  const { module: data } = await runnerImport('./tools/yayin-katalog.ts', { configFile: false });
  const values = key => new Set(Array.from(html.matchAll(new RegExp('data-' + key + '="([^"]+)"', 'g')), m => m[1]));
  const group = (prefix, names, suffixes) => {
    for (const n of names) for (const s of suffixes) need(prefix + n + s);
  };
  const films = new Set(['film/acilis', 'anime/duello-hava', ...values('film')]);
  for (const b of values('boss')) { films.add('anime/boss-' + b); films.add('klip/boss-' + b); }
  for (const arm of values('silah')) for (const element of values('element')) films.add('klip/' + arm + '-' + element);
  for (const { film } of data.SHOTS) films.add(film);
  for (const n of [1, 2, 3]) {
    films.add('klip/at-' + n);
    group('site/anime/at-', [n], ['.avif', '-kucuk.avif']);
  }
  group('site/', films, ['.mp4', '.av1.mp4', '.avif']);
  group('site/', [...films].filter(n => n.startsWith('anime/')), ['-kucuk.avif']);
  group('site/silah/', Object.keys(data.weapons), ['.avif']);
  group('audio/muzik/', values('muzik'), ['.mp3']);
  group('film/', Object.keys(data.FILMS).map(data.fileOf).filter(Boolean), ['.mp4']);
  group('models/', Object.keys(data.parts), ['.glb']);
  group('models/', Object.keys(data.parts).filter(data.isCrafted), [data.NEAR_FILE + '.glb']);
  group('models/halk/', data.NPCS.map(p => p.id), ['.glb']);
  group('models/halk/', ['iplik', 'yuz'], ['.webp']);
  group('models/yaratik/', data.kinds, ['.glb']);
  group('models/koruyucu/', ['stone-sentinel', 'cliff-crane', 'frost-stag', 'root-mother', 'last-guardian'], ['.glb']);
  group('models/camsirt/', ['camsirt.glb', 'boya.webp', 'pay.webp'], ['']);
  group('models/suskun/', ['suskun.glb', 'mektup.webp'], ['']);
  group('models/kahraman2/', ['bas', ...data.OUTFITS], ['.glb', '.webp', '.pay.webp']);
  group('models/kahraman2/', ['kin', ...values('silah')], ['.glb', '2.glb', '3.glb', '4.glb']);
  group('models/kahraman2/', values('silah'), ['.webp', '-pay.webp']);
  need('models/kahraman2/klipler.glb');
  const curtains = ['baslik', 'duello', ...data.KINDS.map(k => 'birlikte-' + k)];
  group('img/perde/', curtains, ['.avif']);
  group('film/perde-', curtains, ['.mp4']);
  group('world/doga/', ['zemin', 'zemin-yukseklik', 'kaya', 'basak', 'cicek'], ['.webp']);
  group('world/', ['yukseklik', 'haritalar'], ['.bin']);
  need('audio/konusma/dizin.json');
}

export function references(file, text, site, media, need) {
  const html = file.endsWith('.html');
  const url = (raw, base = site) => {
    if (!raw || raw.startsWith('#') || /^(?:data|blob|mailto|tel):/.test(raw)) return;
    const dest = new URL(raw.replaceAll('&amp;', '&'), base);
    if (dest.origin !== site && dest.origin !== media) return;
    const path = decodeURIComponent(dest.pathname.slice(1));
    need(path || 'index.html', dest.origin);
  };
  if (html) {
    for (const [, link] of text.matchAll(/\s(?:href|src|poster|imagesrcset|srcset)\s*=\s*["']([^"']+)["']/gi)) {
      if (!link.startsWith('data:')) for (const part of link.split(',')) url(part.trim().split(/\s/)[0]);
    }
    for (const [, link] of text.matchAll(/property="og:(?:image|url|video)" content="([^"]+)"/g)) url(link);
  }
  if (html || file.endsWith('.css')) {
    for (const [, path] of text.matchAll(/(?:url\(\s*|@import\s+)["']?([^"')\s]+)/gi)) url(path, new URL(file, site));
  }
  if (html || file.endsWith('.js')) {
    for (const [, path] of text.matchAll(/\.(?:src|poster|href)\s*=\s*["'\x60]([^$"'\x60\s]+)["'\x60]\s*[,;})]/g)) url(path);
    for (const [, path] of text.matchAll(/(?<!\.endsWith\()["'\x60]((?:(?:https?:\/\/)?[\w./-]*\/)?[\w-]+(?:\.[\w-]+)*\.(?:js|mjs|css|wasm|json|glb|webp|mp4|mp3|avif|png|jpe?g|svg|woff2?|ttf|bin|html)(?:[?#][^"'\x60\s]*)?)["'\x60]/gi)) {
      if (path.startsWith('./') && /\.m?js$/.test(path)) url(path, new URL(file, site));
      else if (path.startsWith('/') || path.includes('://')) url(path);
      else if (path.includes('/') || path === 'duello.json') need(path.replace(/^\.\//, '').split(/[?#]/)[0]);
    }
    for (const [, path] of text.matchAll(/(?:\bfetch|import|loadAsync|loadModel|loadTexture|new Worker|new Audio)\(\s*["'\x60]([^$"'\x60\s]+)["'\x60]\s*[,)]/g)) {
      // KTX2Loader boş transcoderPath ile yalnız Vite'ın özetli URL'lerini kullanır.
      if (/^basis_transcoder\.(js|wasm)$/.test(path) && text.includes('/assets/basis_transcoder-')) continue;
      // Buluşma servisi dosya değildir; `bulut/` karşılar.
      if (path.startsWith('/hat/')) continue;
      url(path, /\.m?js$/.test(path) ? new URL(file, site) : site);
    }
  }
}

export async function audit(root, site, media) {
  const errors = [], all = new Set(), used = new Set(), sizes = {}, dependencies = new Map();
  const queue = [], entries = ['index.html', '404.html', 'oyun.html', 'kaynaklar.html', 'geri-bildirim.html', 'haftanin-koruyucusu.html', 'robots.txt', 'sitemap.xml', 'llms.txt', '_headers'];
  function requireFile(path, from, origin) {
    if (['oyun', 'kaynaklar', 'geri-bildirim', 'haftanin-koruyucusu'].includes(path)) path += '.html';
    const key = (media && (origin ? origin === media : streaming(path)) ? 'medya/' : 'site/') + path;
    if (!all.has(key)) errors.push(from + ' → eksik ' + key);
    else if (!used.has(key)) { used.add(key); queue.push(key); }
  }
  for (const dir of ['site', 'medya']) {
    const list = files(join(root, dir));
    if (dir === 'site' && list.length > MAX_FILES) errors.push('site/ — 20.000 dosya sınırı aşıldı');
    let bytes = 0, largest = 0;
    for (const path of list) {
      const key = posix.join(dir, path), full = join(root, key), size = statSync(full).size;
      bytes += size; largest = Math.max(largest, size); all.add(key);
      if (size > MAX_BYTES) { errors.push(key + ' — 25 MB üstünde'); continue; }
      inspect(key, key, errors);
      const data = readFileSync(full);
      // GLB'nin JSON bölümü yazı içerir. İkinci bölüm sıkıştırılmış geometri ve pikseldir.
      if (path.endsWith('.glb') && data.toString('ascii', 0, 4) === 'glTF') {
        const text = data.toString('utf8', 20, 20 + data.readUInt32LE(12));
        inspect(text, key, errors);
        const { images = [], buffers = [] } = JSON.parse(text);
        dependencies.set(key, [...images, ...buffers].flatMap(({ uri }) =>
          uri && !uri.startsWith('data:') ? [new URL(uri, site + '/' + path).pathname.slice(1)] : []));
      } else inspect(data.toString('latin1'), key, errors, /\.(?:mp[34]|woff2?|ttf|webp|avif|jpe?g|png|bin|wasm)$/i.test(path));
    }
    sizes[dir] = { files: list.length, bytes, largest };
  }
  for (const file of entries) requireFile(file, 'Pages');
  for (const key of queue) {
    for (const path of dependencies.get(key) ?? []) requireFile(path, key, site);
    const file = key.slice('site/'.length);
    if (!/\.(?:html|css|js|json)$/.test(key)) continue;
    const text = readFileSync(join(root, key), 'utf8');
    const need = (path, origin) => requireFile(path, key, origin);
    references(file, text, site, media, need);
    if (file === 'index.html') await catalogue(text, need);
    if (file === 'audio/manifest.json') {
      const { files, music } = JSON.parse(text);
      for (const { src } of [...Object.values(files), ...Object.values(music)]) need('audio/' + src);
    }
    if (file === 'audio/konusma/dizin.json') for (const id of JSON.parse(text)) need('audio/konusma/' + id + '.mp3');
  }
  // Sürümlü kopyayı JS adıyla değil tabloyla ister; sabit adı kullanılıyorsa o da kullanılıyordur.
  const plain = key => key.replace(/^site\/v\/[^/]+\//, 'site/');
  return { sizes, errors: [...new Set(errors)], unused: [...all].filter(key => !used.has(key) && !used.has(plain(key))) };
}
