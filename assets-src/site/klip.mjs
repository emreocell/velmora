/** Sayfanın filmlerini hazırlar: node assets-src/site/klip.mjs <vitrin klasörü> [ad ...]. Ad verilmezse yeni gelmiş olanların hepsi.
 *  Her filmin iki dosyası olur: `.av1.mp4` tam boy ana kopya, `.mp4` AV1 açamayan tarayıcı için 720p H.264.
 *  `klip/` oyundan çekimlerdir (ucus, kombo, patika, boss-turna, kilic-ates ...): ana kopya olduğu gibi alınır, ilk karesi resim olur. `anime/` çizgi filmlerdir (oyun-savas, duello-hava, sahne-boss-turna ...). */
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const FF = process.env.FFMPEG ?? 'ffmpeg', PY = process.env.PYTHON ?? 'python';
const [SRC, ...only] = process.argv.slice(2), run = promisify(execFile), WORK = 'shots/is', MB = 1e6;
/** Çizgi filmin ana kopyası, herkesin H.264 kopyası ve çekimin ilk karesi: en ve kalite (crf). */
const MAIN = { wide: 1920, crf: 28 }, PLAIN = { wide: 1280, crf: 22 }, STILL = 22;
const BOSSES = ['nobetci', 'turna', 'kok', 'geyik', 'ejder'], TALES = ['oyun-savas', 'oyun-ucus', 'oyun-at', 'oyun-buyu', 'duello-hava'], STRIKES = ['kilic', 'asa', 'yay'].flatMap((w) => ['ates', 'buz', 'ruzgar', 'simsek'].map((e) => `${w}-${e}`));
const SHOTS = ['ucus', 'kombo', 'patika', ...BOSSES.map((b) => `boss-${b}`), ...STRIKES, 'at-1', 'at-2', 'at-3'], LOOPS = BOSSES.map((b) => `sahne-boss-${b}`);
/** Çekimi yapan araç buza "ayaz" der. */ const ALIAS = { buz: 'ayaz' };
/** Canlı sahnenin son karesi ilkiyle aynıdır, döngüde iki kez görünmesin. */ const LOOP_FRAMES = 96;
/** Koşusu kendiliğinden kapanmayan sahne önce dongu.py'den geçer. */ const RESTLESS = 'sahne-boss-geyik';
/** Turna kanadını sola, yazının üstüne açar: sahne enin onda biri kadar sağa kayar, soldaki gök aynasıyla uzar (cizim.py çizimi de böyle kaydırır). */ const MOVED = 'sahne-boss-turna', SHIFT = "split[a][b];[a]crop=trunc(iw*0.05)*2:ih:0:0,hflip[c];[b]crop=iw-trunc(iw*0.05)*2:ih:0:0[d];[c][d]hstack,";

const isShot = (job) => SHOTS.includes(job), out = (job) => `public/site/${isShot(job) ? 'klip' : 'anime'}/${job.replace(/^sahne-/, '')}`;
const source = (job, end = '.mp4') => join(SRC, isShot(job) ? 'klip' : 'anime', job.replace(/^sahne-/, '').replace(/-(\w+)$/, (all, last) => (isShot(job) && ALIAS[last] ? `-${ALIAS[last]}` : all)) + end);
const come = (job) => existsSync(source(job)) && (!isShot(job) || existsSync(source(job, '.av1.mp4'))), size = (file) => (existsSync(file) ? statSync(file).size : 0);
/** İki dosyadan biri yoksa ya da çekimin ana kopyası değişmişse yenidir. */
const fresh = (job) => !size(`${out(job)}.av1.mp4`) || !size(`${out(job)}.mp4`) || (isShot(job) && size(source(job, '.av1.mp4')) !== size(`${out(job)}.av1.mp4`));
const bitrate = async (file) => Number((await run(FF.replace(/ffmpeg(\.exe)?$/, 'ffprobe$1'), ['-v', 'error', '-show_entries', 'format=bit_rate', '-of', 'csv=p=0', file])).stdout);

async function encode(job, from, to, { wide }, codec) {
  const sound = TALES.includes(job) ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2'] : ['-an'];
  await run(FF, ['-v', 'error', '-y', '-i', from, ...(LOOPS.includes(job) ? ['-frames:v', String(LOOP_FRAMES)] : []), '-vf', `${job === MOVED ? SHIFT : ''}scale=${wide}:-2:flags=lanczos`, '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', ...codec, ...sound, to]);
}
async function make(job) {
  const to = out(job), again = only.length > 0; let from = source(job);
  if (isShot(job)) {
    copyFileSync(source(job, '.av1.mp4'), `${to}.av1.mp4`);
    await run(FF, ['-v', 'error', '-y', '-i', `${to}.av1.mp4`, '-frames:v', '1', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', String(STILL), '-cpu-used', '4', `${to}.avif`]);
  } else if (job === RESTLESS) { from = join(WORK, 'boss-geyik.mkv'); await run(PY, ['assets-src/site/dongu.py', source(job), from]); }
  if (!isShot(job) && (again || !size(`${to}.av1.mp4`))) await encode(job, from, `${to}.av1.mp4`, MAIN, ['-pix_fmt', 'yuv420p10le', '-c:v', 'libsvtav1', '-preset', '2', '-crf', String(MAIN.crf), '-g', '240', '-svtav1-params', 'tune=0:lp=4']);
  /* Küçültülen kopya kaynağından ağır olmasın. */ const most = await bitrate(from);
  await encode(job, from, `${to}.mp4`, PLAIN, ['-pix_fmt', 'yuv420p', '-threads', '4', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(PLAIN.crf), '-maxrate', String(most), '-bufsize', String(most * 2)]);
  console.log(job.padEnd(20), ...['.av1.mp4', '.mp4'].map((end) => `${(statSync(to + end).size / MB).toFixed(1)} MB`));
}
for (const dir of [WORK, 'public/site/klip', 'public/site/anime']) mkdirSync(dir, { recursive: true });
const wanted = only.length ? only : [...SHOTS, ...TALES, ...LOOPS], missing = wanted.filter((j) => !come(j));
for (const job of wanted) if (come(job) && (only.length || fresh(job))) await make(job);
if (missing.length) console.log('gelmedi:', missing.join(' '));
