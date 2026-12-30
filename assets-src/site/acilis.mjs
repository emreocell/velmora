/** Açılışta dönen film: node assets-src/site/acilis.mjs <acilis-kesik.mp4>. Hikâyenin sırrını açan planlar (yüzler, bebek, yama) listeye giremez. */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const FF = process.env.FFMPEG ?? 'ffmpeg', SRC = process.argv[2], OUT = 'public/site/film/acilis';
/** Gündüz planları yazının altında yanmasın diye bir tık kısılır; patlamada yalnız ışık kalır, altındaki iki kişi kadraja girmez. */
const DAY = ',eq=brightness=-0.035:saturation=0.94:gamma=0.9', SPARK = ',crop=iw*0.52:ih*0.52:iw*0.24:0,scale=1920:1080:flags=lanczos';
/** [başlangıç, bitiş, yavaşlatma, süzgeç] sn */
const CUTS = [[0, 1.38, 1.45, ''], [1.46, 4.12, 1.45, ''], [12.15, 12.87, 1.3, ''], [14.3, 14.87, 2.1, SPARK], [36.35, 39.2, 1.12, DAY], [39.4, 42.7, 1.05, DAY]];
/** Son plan ilkine bu sürede karışır; dönüş görünmez. */ const BLEND = 0.7;
const length = CUTS.reduce((s, [a, b, k]) => s + (b - a) * k, 0);
const parts = CUTS.map(([a, b, k, look], i) => `[0:v]trim=${a}:${b},setpts=(PTS-STARTPTS)*${k}${look},fps=24,format=yuv420p,setsar=1[v${i}]`);
const join = `${CUTS.map((_, i) => `[v${i}]`).join('')}concat=n=${CUTS.length}:v=1:a=0,split[x][y];[x]trim=0:${BLEND},setpts=PTS-STARTPTS[bas];[y]trim=${BLEND},setpts=PTS-STARTPTS[govde];[govde][bas]xfade=transition=fade:duration=${BLEND}:offset=${(length - 2 * BLEND).toFixed(3)}`;
mkdirSync('public/site/film', { recursive: true });
const run = (...a) => execFileSync(FF, ['-v', 'error', '-y', ...a], { stdio: 'inherit' });
const MASTER = 'shots/is/acilis-kurgu.mp4'; mkdirSync('shots/is', { recursive: true });
run('-i', SRC, '-filter_complex', `${[...parts, join].join(';')}[v]`, '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', MASTER);
run('-i', MASTER, '-an', '-c:v', 'libsvtav1', '-preset', '2', '-crf', '41', '-g', '300', '-svtav1-params', 'tune=1:lp=4', '-pix_fmt', 'yuv420p10le', '-movflags', '+faststart', `${OUT}.av1.mp4`);
run('-i', MASTER, '-an', '-vf', 'scale=1280:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '31', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}.mp4`);
run('-i', MASTER, '-frames:v', '1', 'shots/is/acilis-ilk.png');
