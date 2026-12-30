/** Ham oyun çekimlerinden README karelerini ve hareketli görüntüyü çıkarır; içlerinde ad geçmez, bu yüzden ad değişince yeniden gerekmez.
 *  node assets-src/readme/kare.mjs <vitrin/klip klasörü> <ham mkv klasörü> [ad ...]   Ad verilmezse hepsi.
 *  1v1 kareleri oyundan alınır, önce şunlar çalışır (bire bir sahnesinin iki yanı):
 *  node tools/shot.mjs --lab duello --q high --size 2560x1440 --t 6.6 --out shots/tanitim/duello2
 *  node tools/shot.mjs --lab duello2 --q high --size 1920x1080 --t 6.6,15 --out shots/tanitim/duello2 */
import { execFile } from 'node:child_process';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const FF = process.env.FFMPEG ?? 'ffmpeg', run = promisify(execFile), [KLIP, HAM, ...only] = process.argv.slice(2);
const klip = (name) => join(KLIP, `${name}.mp4`), ham = (name) => join(HAM, `${name}.mkv`), film = (name) => `public/film/${name}.mp4`, duel = (shot) => `shots/tanitim/duello2/${shot}.png`;
/** Çizimlere giren kareler: kaynak, an (sn), en (px), varsa kırpma. */
const PLATES = {
  kapak: [ham('ucus'), 1.1, 2560],
  ates: [ham('kombo'), 2.0, 1280], ayaz: [klip('asa-ayaz'), 1.6, 1280], ruzgar: [klip('asa-ruzgar'), 1.6, 1280], simsek: [klip('kilic-simsek'), 1.6, 1280],
  'film-acilis': [film('acilis'), 4, 1280], 'film-turna': [film('turna-once'), 4, 1280], 'film-geyik': [film('geyik-once'), 4, 1280], 'film-kapanis': [film('kapanis-1'), 4, 1280],
  'duello-1': [duel('duello-6.6'), 0, 960], 'duello-2': [duel('duello2-6.6'), 0, 960],
};
/** README'ye olduğu gibi giren kareler. */
const STILLS = {
  kilic: [klip('kilic-ates'), 1.6, 1000], asa: [klip('savas'), 6, 1000], yay: [klip('savas'), 1.75, 1000],
  'ucus-alcak': [ham('ucus'), 8.3, 1200], 'ucus-bulut': [ham('ucus'), 13, 1200], at: [ham('patika'), 6, 2000],
  nobetci: [klip('boss-nobetci'), 3.35, 1000], geyik: [klip('boss-geyik'), 2.35, 1000], ejder: [klip('boss-ejder'), 4.84, 1000],
  duello: [duel('duello2-15'), 0, 1900, 'crop=1900:870:10:130'],
};
/** Hareketli görüntü: üç kesme, dönüş de bir kesme olduğundan başa sarma belli olmaz. [kaynak, baş, süre] */
const REEL = { cuts: [[ham('ucus'), 6.2, 2.7], [ham('kombo'), 4.1, 1.7], [ham('patika'), 4.7, 2.6]], wide: 880, fps: 20, quality: 52 };

const still = ([from, at, wide, crop = 'null'], to, quality) => run(FF, ['-v', 'error', '-y', '-ss', String(at), '-i', from, '-frames:v', '1', '-vf', `${crop},scale=${wide}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(quality), '-compression_level', '6', to]);
async function reel(to) {
  const { cuts, wide, fps, quality } = REEL, inputs = cuts.flatMap(([from, at, long]) => ['-ss', String(at), '-t', String(long), '-i', from]);
  const each = cuts.map((_, i) => `[${i}:v]fps=${fps},scale=${wide}:-2:flags=lanczos,setsar=1,format=yuv420p[v${i}]`).join(';'), all = cuts.map((_, i) => `[v${i}]`).join('');
  await run(FF, ['-v', 'error', '-y', ...inputs, '-filter_complex', `${each};${all}concat=n=${cuts.length}:v=1[o]`, '-map', '[o]', '-an', '-c:v', 'libwebp_anim', '-quality', String(quality), '-compression_level', '5', '-loop', '0', to]);
}
const jobs = [
  ...Object.entries(PLATES).map(([name, cut]) => [name, `assets-src/readme/kare/${name}.webp`, (to) => still(cut, to, 90)]),
  ...Object.entries(STILLS).map(([name, cut]) => [name, `docs/readme/${name}.webp`, (to) => still(cut, to, 84)]),
  ['hareket', 'docs/readme/hareket.webp', reel],
].filter(([name]) => !only.length || only.includes(name));
await Promise.all(jobs.map(async ([, to, make]) => { await make(to); console.log(to, Math.round(statSync(to).size / 1000), 'KB'); }));
