// node tools/perde.mjs [ad ...] : açılış perdesinin resmini ve kısa filmini canlı sahneden, arayüzsüz çeker.
// Çıktı: public/img/perde/<ad>.avif ve public/film/perde-<ad>.mp4. Sahne ya da kadraj değişince yeniden çalıştırılır. ffmpeg ister.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { free, take } from './kilit.mjs';

const W = 1680, H = 720, FPS = 24, LENGTH = 6, BLEND = 1; // Son saniye başa karışır, film dikişsiz döner.
const SCENES = { baslik: 'oyun&an=acilis', duello: 'duelloekran&ekran=giris' };
for (const kind of ['frost-stag', 'stone-sentinel', 'cliff-crane', 'root-mother', 'last-guardian-storm']) SCENES[`birlikte-${kind}`] = `birlikte&ekran=giris&tur=${kind}`;

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SCENES);
for (const name of names) if (!SCENES[name]) { console.error(`bilinmeyen sahne: ${name}`); process.exit(2); }
for (const dir of ['public/film', 'public/img/perde']) mkdirSync(dir, { recursive: true });
const ffmpeg = (args, stdin = 'ignore') => spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: [stdin, 'inherit', 'inherit'] });
const finish = async (child) => { const [code] = await once(child, 'exit'); if (code) throw new Error(`ffmpeg ${code}`); };

const place = await take(); if (!place) { console.error('çekim sırası dolu'); process.exit(3); }
let server, browser, code = 0;
try {
  server = await createServer({ cacheDir: `node_modules/.vite-${place}`, server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
  browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${W},${H}`] });
  for (const name of names) {
    const from = Date.now(), page = await browser.newPage(); await page.setViewport({ width: W, height: H });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/lab.html?q=high&lab=${SCENES[name]}`);
    await page.waitForFunction(() => window.__lab, { timeout: 60000 });
    const error = await page.evaluate(() => window.__lab.error); if (error) throw new Error(`${name}: ${error}`);
    await page.addStyleTag({ content: '.ui{opacity:0!important}' });
    const film = `public/film/perde-${name}.mp4`, a = LENGTH, b = LENGTH + BLEND;
    const encoder = ffmpeg(['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-filter_complex',
      `[0]split[x][y];[x]trim=${BLEND}:${b},setpts=PTS-STARTPTS[body];[y]trim=0:${BLEND},setpts=PTS-STARTPTS[head];[body][head]xfade=duration=${BLEND}:offset=${a - BLEND},format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-movflags', '+faststart', '-an', film], 'pipe'), ended = finish(encoder);
    for (let i = 0; i < b * FPS; i++) {
      await page.evaluate((t) => window.__lab.seek(t), i / FPS);
      if (!encoder.stdin.write(await page.screenshot({ type: 'jpeg', quality: 94 }))) await once(encoder.stdin, 'drain');
    }
    encoder.stdin.end(); await ended; await page.close();
    await finish(ffmpeg(['-i', film, '-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '32', '-cpu-used', '4', `public/img/perde/${name}.avif`]));
    console.log(name, `${((Date.now() - from) / 1000).toFixed(0)} sn`);
  }
} catch (e) { console.error(e); code = 1; } finally { await browser?.close(); await server?.close(); free(); }
process.exit(code);
