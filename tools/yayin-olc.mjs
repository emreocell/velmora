// node tools/yayin-olc.mjs --paket önceki,yayin [--kez 5] [--hat 50,10] [--yol oyun] [--bekle 8000]
// Hazır paketi kendi adıyla yerelden sunar, kısıtlı hatta boş ve dolu önbellekle başlığa kadar ölçer. Canlı adrese istek gitmez.
// Hat sunucuda kısılır: bütün yanıtlar tek boruyu paylaşır, tarayıcının `priority` başlığında önde olan önce gider (Cloudflare gibi). `--oncesiz` sırayı kapatır.
import { createHash, X509Certificate } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import { alone, free, take } from './kilit.mjs';
import { listen } from './yayin-sunucu.mjs';

const { values: arg } = parseArgs({ options: { paket: { type: 'string', default: 'yayin' }, kez: { type: 'string', default: '5' }, hat: { type: 'string', default: '50,10' }, yol: { type: 'string', default: 'oyun' }, bekle: { type: 'string', default: '8000' }, liste: { type: 'boolean' }, oncesiz: { type: 'boolean' } } });
/** Hat hızı (Mbit/sn) → gidiş dönüş (ms). */
const LATENCY = { 50: 40, 10: 80 };
const TITLE_MS = 120_000, QUIET_MS = 240_000, QUEUE_MS = 1_800_000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const middle = (list) => list.toSorted((a, b) => a - b)[list.length >> 1];

const PIECE = 16_384, NORMAL = 3;
/** Tek boru: en acil istek önce, aynı aciliyettekiler sırayla birer parça. */
const line = {
  latency: 0, rate: Infinity, waiting: [], timer: null,
  set(mbit) { this.latency = LATENCY[mbit]; this.rate = mbit * 1e6 / 8 / 1000; },
  send(res, body, priority = '') {
    this.waiting.push({ res, body, at: 0, urgency: arg.oncesiz ? 0 : Number(/u=(\d)/.exec(priority)?.[1] ?? NORMAL) });
    if (!this.timer) { this.since = performance.now(); this.credit = 0; this.timer = setInterval(() => this.pump(), 1); }
  },
  pump() {
    const now = performance.now(); this.credit += (now - this.since) * this.rate; this.since = now;
    while (this.waiting.length && this.credit > 0) {
      const top = Math.min(...this.waiting.map((w) => w.urgency)), [next] = this.waiting.splice(this.waiting.findIndex((w) => w.urgency === top), 1), piece = next.body.subarray(next.at, next.at + PIECE);
      if ((next.res.stream ?? next.res).destroyed) continue;
      next.res.write(piece); next.at += piece.length; this.credit -= piece.length;
      if (next.at < next.body.length) this.waiting.push(next); else next.res.end();
    }
    if (!this.waiting.length) { clearInterval(this.timer); this.timer = null; }
  },
};

function certificate(dir) {
  const key = join(dir, 'key.pem'), cert = join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=yerel', '-keyout', key, '-out', cert], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const pem = readFileSync(cert), spki = new X509Certificate(pem).publicKey.export({ type: 'spki', format: 'der' });
  return { tls: { key: readFileSync(key), cert: pem }, pin: createHash('sha256').update(spki).digest('base64') };
}

async function visit(context, url, mbit, log) {
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => performance.setResourceTimingBufferSize(3000));
  line.set(mbit);
  log.length = 0;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas.hazir', { timeout: TITLE_MS });
  const seen = await page.evaluate(() => {
    const list = performance.getEntriesByType('resource'), js = list.find((e) => /\/assets\/oyun-[^/]+\.js/.test(e.name)), world = list.filter((e) => /\/world\//.test(e.name));
    const now = performance.now();
    const order = list.map((e) => `${Math.round(e.startTime)}–${Math.round(e.responseEnd)} ${e.initiatorType} ${(e.encodedBodySize / 1e6).toFixed(2)} ${new URL(e.name).pathname}`);
    return { order, title: now, js: js?.responseEnd ?? 0, world: Math.min(...world.map((e) => e.startTime)), worldEnd: Math.max(...world.map((e) => e.responseEnd)), bytes: list.reduce((sum, e) => sum + e.transferSize, 0) };
  });
  const atTitle = log.length;
  await wait(Number(arg.bekle));
  const all = log.slice(), files = all.filter((r) => r.status === 200).map((r) => r.path.replace(/^\/v\/[^/]+/, ''));
  await page.close();
  return { ...seen, atTitle, requests: all.length, same: all.filter((r) => r.status === 304).length, missing: all.filter((r) => r.status === 404).map((r) => r.path), twice: files.filter((f, i) => files.indexOf(f) !== i), errors };
}

async function host(root, tls) {
  const log = [], site = new URL(/rel="canonical" href="([^"]+)"/.exec(readFileSync(join(root, 'site/oyun.html'), 'utf8'))[1]).origin;
  const media = /media-src [^;]*?(https:\/\/[^ ;]+)/.exec(readFileSync(join(root, 'site/_headers'), 'utf8'))?.[1];
  const servers = [await listen(join(root, 'site'), undefined, { tls, line, seen: (path, status) => log.push({ path, status }) })];
  if (media) servers.push(await listen(join(root, 'medya'), site, { tls, line }));
  const rules = [site, media].filter(Boolean).map((origin, i) => `MAP ${new URL(origin).host}:443 127.0.0.1:${servers[i].port}`);
  return { root, log, url: `${site}/${arg.yol}`, rules: [...rules, 'MAP * ~NOTFOUND'].join(', '), runs: {}, close: () => servers.forEach((s) => s.close()) };
}

/** Boş, ardından dolu önbellekle birer giriş. Paketler sırayla açılır: makinenin yükü ikisine de aynı düşer. */
async function round(pack, pin, mbit, profile) {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: profile, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--lang=tr', `--host-resolver-rules=${pack.rules}`, `--ignore-certificate-errors-spki-list=${pin}`] });
  try {
    const context = await browser.createBrowserContext();
    return [await visit(context, pack.url, mbit, pack.log), await visit(context, pack.url, mbit, pack.log)];
  } finally { await browser.close(); }
}

const dir = mkdtempSync(join(tmpdir(), 'yayin-olc-')), packs = [], rows = {};
try {
  const { tls, pin } = certificate(dir), lines = arg.hat.split(',').map(Number), profile = (i) => join(dir, `profil-${i}`);
  for (const root of arg.paket.split(',')) packs.push(await host(root, tls));
  if (!await take(QUEUE_MS)) throw Error('çekim sırası dolu');
  // İlk açılış sürücünün gölgelendirici önbelleğini doldurur, sayılmaz.
  for (const [i, pack] of packs.entries()) await round(pack, pin, lines[0], profile(i));
  for (const mbit of lines) {
    const { quiet } = await alone(async () => {
      for (let n = 0; n < Number(arg.kez); n++) for (const [i, pack] of packs.entries()) {
        const [cold, warm] = await round(pack, pin, mbit, profile(i));
        (pack.runs[`${mbit} boş`] ??= []).push(cold); (pack.runs[`${mbit} dolu`] ??= []).push(warm);
      }
    }, QUIET_MS);
    if (!quiet) console.log(`${mbit} Mbit: ölçüm sırasında başka çekim de çalışıyordu`);
  }
  for (const [i, pack] of packs.entries()) for (const [kind, list] of Object.entries(pack.runs)) {
    const of = (key) => middle(list.map((r) => r[key])), bad = [...new Set(list.flatMap((r) => [...r.twice.map((f) => 'çift ' + f), ...r.missing.map((f) => '404 ' + f), ...r.errors]))];
    if (arg.liste) console.log(`${pack.root} ${kind}\n${list[0].order.join('\n')}`);
    if (bad.length) console.log(`${pack.root} ${kind}\n  ` + bad.slice(0, 20).join('\n  '));
    rows[`${kind} · ${i + 1}`] = { 'başlık sn': (of('title') / 1000).toFixed(2), 'koşular': list.map((r) => (r.title / 1000).toFixed(1)).join(' '), 'JS indi': Math.round(of('js')), 'ilk world': Math.round(of('world')), 'son world': Math.round(of('worldEnd')), MB: (of('bytes') / 1e6).toFixed(1), 'istek başlık': of('atTitle'), 'istek toplam': of('requests'), 304: of('same'), 'çift': middle(list.map((r) => r.twice.length)) };
  }
  packs.forEach((pack, i) => console.log(`${i + 1}: ${pack.root}`));
  console.table(rows);
} finally { packs.forEach((pack) => pack.close()); free(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
process.exit();
