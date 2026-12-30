// node tools/ses-hazirla.mjs <ham klasör>  → public/audio/{ses,muzik}/*.mp3 ve manifest.json
// Her kaydı Chrome'da açar, ölçer: sessiz baş, sessiz son, yükseklik. Oyun bunlara göre çalar; dosyanın kendisi değişmez.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const from = resolve(process.argv[2] ?? ''), to = 'public/audio', CROWD = 4;
/** Müziğin ortalama yüksekliği, LUFS. */
const MUSIC = -19;
/** Kısık kayıt en çok bu kadar yükseltilir, dB: fazlası dip gürültüsünü duyurur. */
const LIFT = 16;
rmSync(join(to, 'ses'), { recursive: true, force: true }); rmSync(join(to, 'muzik'), { recursive: true, force: true });
mkdirSync(join(to, 'ses'), { recursive: true }); mkdirSync(join(to, 'muzik'), { recursive: true });
const names = readdirSync(from).filter((f) => f.endsWith('.mp3')).sort();
for (const f of names) { const m = f.startsWith('music_'); copyFileSync(join(from, f), join(to, m ? 'muzik' : 'ses', m ? f.slice(6) : f)); }

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const files = {}, music = {}, notes = [];
try {
  const page = await browser.newPage(); await page.goto(`${base}/audio/manifest.json`);
  const measure = (src, song) => page.evaluate(async (src, song) => {
    const { momentary, truePeak } = await import('/src/audio/measure.ts'), { SOUNDS } = await import('/src/audio/sounds/index.ts');
    const ctx = new OfflineAudioContext(2, 48000, 48000), b = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
    const all = [0, 1].slice(0, b.numberOfChannels).map((c) => b.getChannelData(c)), step = 240, level = [];
    for (let i = 0; i < b.length; i += step) { let m = 0; for (const c of all) for (let k = i; k < Math.min(b.length, i + step); k++) m = Math.max(m, Math.abs(c[k])); level.push(m); }
    const top = Math.max(...level), first = level.findIndex((v) => v > top * 0.03), last = level.findLastIndex((v) => v > top * 0.02);
    const start = Math.max(0, first * step / b.sampleRate - 0.004), end = (last + 1) * step / b.sampleRate;
    let loud;
    if (song) { const size = b.sampleRate * 3, parts = []; for (let i = 0; i + size < b.length; i += size * 3) parts.push(10 ** (momentary(all.map((c) => c.subarray(i, i + size)), b.sampleRate) / 10)); loud = 10 * Math.log10(parts.reduce((x, y) => x + y, 0) / parts.length); }
    else loud = momentary(all, b.sampleRate);
    return { loud, start, end, peak: 20 * Math.log10(Math.max(...all.map(song ? (c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0) : truePeak))), aim: song ? null : SOUNDS[src.split('/').pop().replace('.mp3', '')]?.loud ?? null };
  }, `/audio/${src}`, song);
  const round = (v, d) => Number(v.toFixed(d));
  const work = names.map((f) => async () => {
    const song = f.startsWith('music_'), id = f.replace(/^music_/, '').replace('.mp3', ''), src = `${song ? 'muzik' : 'ses'}/${id}.mp3`, r = await measure(src, song);
    if (song) { music[id] = { src, gain: round(MUSIC - r.loud, 1), end: round(r.end, 2) }; notes.push(`${id} ${r.loud.toFixed(1)} LUFS, son ${r.end.toFixed(1)} sn`); return; }
    if (r.aim === null) { notes.push(`! ${id}: oyunda böyle bir ses yok`); return; }
    const gain = Math.min(LIFT, r.aim - r.loud); files[id] = { src, gain: round(gain, 1), from: round(r.start, 3) };
    if (gain === LIFT || r.start > 0.25 || r.peak + gain > 0) notes.push(`? ${id}: ${r.loud.toFixed(1)} → ${r.aim} LUFS, baş ${r.start.toFixed(2)} sn, tepe ${(r.peak + gain).toFixed(1)} dB`);
  });
  await Promise.all(Array.from({ length: CROWD }, async () => { for (let job; (job = work.shift());) await job(); }));
} finally { await browser.close(); await server.close(); }
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(join(to, 'manifest.json'), `${JSON.stringify({ files: sorted(files), music: sorted(music) }, null, 1)}\n`);
console.log(`${Object.keys(files).length} ses, ${Object.keys(music).length} müzik\n${notes.join('\n')}`);
