import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { listen } from './yayin-sunucu.mjs';
import { files, streaming } from './yayin-denetim.mjs';

// Bu alan adlarına ağ isteği yapılmaz. HTTP istemcisi yalnız yerel iki kapıya gider.
const site = 'https://site.yayin-sinama.org', media = 'https://medya.yayin-sinama.org', team = 'wss://takim.yayin-sinama.org/takim', coop = 'wss://birlikte.yayin-sinama.org/birlikte';
const get = (host, path, headers = {}, method = 'GET') => fetch(host.url + '/' + path, { headers, method, redirect: 'manual' });
async function verify(root, split) {
  const pages = join(root, 'site'), bucket = join(root, 'medya');
  const a = await listen(pages);
  let b;
  try {
    b = await listen(bucket, a.url);
    assert.notEqual(a.url, b.url);
    for (const path of ['', 'oyun', 'kaynaklar', 'geri-bildirim', 'haftanin-koruyucusu', 'kayip/bir-sayfa']) {
      const r = await get(a, path), html = await r.text(), csp = r.headers.get('content-security-policy');
      assert.equal(r.status, path.includes('kayip') ? 404 : 200);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(r.headers.has('referrer-policy') && r.headers.has('permissions-policy'));
      assert.ok(csp.includes('wss://') && [team, coop].every(x => csp.includes(x.slice(0, x.lastIndexOf('/')))) && csp.includes("'wasm-unsafe-eval'") && csp.includes("worker-src 'self' blob:"));
      assert.equal(csp.includes(media), split);
      if (r.ok) {
        assert.match(r.headers.get('cache-control'), /no-cache/);
        assert.ok(html.includes('rel="canonical" href="' + site + '/' + path + '"'));
        assert.ok(html.includes('property="og:image" content="' + site + '/site/paylasim.jpg"'));
      }
      for (const [, body] of html.matchAll(/<script>([^]*?)<\/script>/g)) {
        assert.ok(csp.includes('sha256-' + hash('sha256', body.replace(/\r\n?/g, '\n'), 'base64')));
      }
    }
    const early = [...(await get(a, 'oyun', {}, 'HEAD')).headers.get('link').matchAll(/<\/([^>]+)>/g)].map(m => m[1]);
    assert.ok(early.some(path => /^assets\/oyun-.+\.js$/.test(path)) && !early.some(path => path.includes('world/')));
    for (const path of early) assert.equal((await get(a, path, {}, 'HEAD')).status, 200, path);
    for (const path of ['v/0000000000/world/yukseklik.bin', 'assets/oyun-00000000.js']) {
      const gone = await get(a, path, {}, 'HEAD');
      assert.equal(gone.status, 404);
      assert.ok(!/immutable/.test(gone.headers.get('cache-control')));
    }
    assert.ok(readFileSync(join(pages, '_headers'), 'utf8').match(/^\//gm).length < 80);
    assert.equal((await get(a, 'oyun.html?dil=en')).headers.get('location'), '/oyun?dil=en');
    for (const path of ['_headers', 'lab.html']) assert.equal((await get(a, path)).status, 404);
    const all = files(pages).filter(p => p !== '_headers'), moved = files(bucket);
    assert.equal(moved.length > 0, split);
    assert.equal(all.some(streaming), !split);
    assert.ok(moved.every(streaming));
    const scripts = [];
    for (const path of all) {
      const r = await get(a, path, {}, 'HEAD');
      assert.equal(r.status, path.endsWith('.html') ? 308 : 200, path);
      if (/^(?:assets|v)\//.test(path)) assert.match(r.headers.get('cache-control'), /immutable/, path);
      if (path.endsWith('.js')) scripts.push(await (await get(a, path)).text());
    }
    assert.equal(scripts.some(js => js.includes(media)), split);
    assert.ok(all.some(p => /^v\/[\da-f]+\/world\/yukseklik\.bin$/.test(p)));
    assert.ok(all.filter(p => p.startsWith('v/')).every(p => !streaming(p.replace(/^v\/[^/]+\//, '')) && all.includes(p.replace(/^v\/[^/]+\//, ''))));
    for (const path of ['site/film/acilis.avif', 'models/at/at.glb', 'audio/ses/bolt_strike.mp3']) {
      const r = await get(a, path, { Range: 'bytes=0-1' });
      assert.equal(r.status, 200);
      assert.equal((await r.arrayBuffer()).byteLength, statSync(join(pages, path)).size);
      assert.match(r.headers.get('cache-control'), /no-cache/);
      assert.equal((await get(a, path, { 'If-None-Match': r.headers.get('etag') })).status, 304);
    }
    if (!split) {
      const r = await get(a, 'film/acilis.mp4', { Range: 'bytes=0-1' });
      assert.equal(r.status, 200); await r.body.cancel();
      return;
    }
    for (const path of moved) {
      const r = await get(b, path, { Origin: a.url, Range: 'bytes=0-1' });
      assert.equal(r.status, 206, path);
      assert.equal(r.headers.get('access-control-allow-origin'), a.url);
      assert.equal(r.headers.get('content-type'), path.endsWith('.mp3') ? 'audio/mpeg' : 'video/mp4');
      assert.equal(r.headers.get('content-range'), 'bytes 0-1/' + statSync(join(bucket, path)).size);
      assert.deepEqual(Buffer.from(await r.arrayBuffer()), readFileSync(join(bucket, path)).subarray(0, 2));
    }
    const clip = 'film/acilis.mp4';
    assert.equal((await get(a, clip)).status, 404);
    assert.equal((await get(b, clip, { Range: 'bytes=99999999-' })).status, 416);
    assert.equal((await get(b, clip, { Origin: 'https://dis.invalid' }, 'HEAD')).headers.has('access-control-allow-origin'), false);
    const preflight = await get(b, clip, { Origin: a.url, 'Access-Control-Request-Headers': 'range', 'Access-Control-Request-Method': 'GET' }, 'OPTIONS');
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('access-control-allow-headers'), /Range/i);
  } finally { b?.close(); a.close(); }
}

mkdirSync('shots', { recursive: true });
const work = mkdtempSync(resolve('shots', 'http-'));
try {
  for (const path of ['src', 'public', 'index.html', 'oyun.html', 'kaynaklar.html', 'geri-bildirim.html', 'haftanin-koruyucusu.html', '404.html', 'package.json', 'tsconfig.json', 'vite.config.ts', 'tools/yayin-katalog.ts']) {
    cpSync(path, join(work, path), { recursive: true, filter: file => !file.endsWith('.test.ts') });
  }
  const config = JSON.parse(readFileSync('game.config.json', 'utf8'));
  writeFileSync(join(work, 'game.config.json'), JSON.stringify({ ...config, name: 'HTTP-' + process.pid }));
  writeFileSync(join(work, 'public/duello.json'), JSON.stringify({ sunucu: '', takim: team, birlikte: coop }));
  for (const split of [true, false]) {
    const args = [resolve('tools/yayin.mjs'), '--adres', site];
    if (split) args.push('--medya', media);
    execFileSync(process.execPath, args, { cwd: work, stdio: 'inherit' });
    await verify(join(work, 'yayin'), split);
    console.log(split ? '✓ İki kök, Range 200/206 ve CORS' : '✓ Tek kök, medya sitede');
  }
  // Sadece sınama kopyasını boz. Önceki başarılı paket aynen kalmalı.
  const output = join(work, 'yayin/site/index.html'), good = readFileSync(output);
  writeFileSync(join(work, 'public/lab.html'), 'test');
  writeFileSync(join(work, 'public/large.bin'), Buffer.alloc(25_000_001));
  rmSync(join(work, 'public/film/acilis.mp4'));
  const failure = spawnSync(process.execPath, [resolve('tools/yayin.mjs'), '--adres', site, '--medya', media], { cwd: work, encoding: 'utf8' });
  assert.equal(failure.status, 1);
  for (const issue of ['lab.html', 'large.bin', 'eksik medya/film/acilis.mp4']) assert.ok(failure.stderr.includes(issue), issue);
  assert.deepEqual(readFileSync(output), good);
  assert.ok(!files(work).some(path => path.startsWith('.yayin-')));
  console.log('✓ Hatalı paket engellendi, önceki sürüm korundu');
} finally { rmSync(work, { recursive: true, force: true }); }
