/** Kanıt kareleri: node assets-src/evler/kanit.mjs kucuk,han [ek kareler]. Tek tarayıcı oturumu; her yapı için hedef yanı, dört yön ve 4 m'den oyuncu gözü.
 *  Çıktı shots/<ad>-hedef-yan.jpg, <ad>-dort.jpg, <ad>-yakin.jpg. */
import { spawnSync } from 'node:child_process';

const SIDES = ['hedef', '32', '122', '212', '302'];
/** açı, eğim, uzaklık, bakılan nokta; ilk ikisi istenen 4 m kareleri. */
const EYES = {
  ev: ['12,4,4,-4.2,1.5,2.6', '168,4,4,1.6,1.5,-3.2', '75,6,6,3.6,3.4,0', '55,4,5,3.4,1.6,1.2'],
  kucuk: ['20,4,4,3.4,1.4,2.2', '172,4,4,-1.6,1.5,-3.2', '12,4,4,-3.4,1.3,3', '80,6,5,3.6,2,0'],
  atolye: ['14,4,4,1.6,2,0', '8,4,4,-3.2,1.5,2.8', '180,4,5,0,1.6,-2.8', '268,4,5,-3.9,1.6,0'],
  degirmen: ['12,4,4,-1.4,1.4,3.6', '20,-14,4.5,.6,5.2,3.8', '30,-24,6,-.4,7.9,2.6', '196,4,5,0,1.6,-3.7'],
  'koy-ev': ['10,4,4.5,-1.6,1.5,2.6', '78,14,6,1.6,2.6,0', '200,5,5,-1,1.6,-2.8', '300,5,5,-3,1.6,.6'],
  'dis-ev': ['8,4,5.5,1,2.4,2', '300,10,7,-1,5.8,2.6', '100,-8,8,3,6,0', '200,5,6,0,1.8,-3'],
  'koy-dukkan': ['14,4,5.5,-1,1.8,2.6', '62,8,7,3,3.6,-.5', '200,5,7,0,1.8,-4.5', '290,6,7,-4.5,2,0'],
  'dis-can': ['16,2,7,-.4,2.4,2.6', '30,-14,8,0,6.4,0', '205,6,8,0,2,-2.4', '40,8,9,0,11,0'],
  han: ['10,4,4,-2.6,1.4,3.2', '186,2,4.5,.5,1.8,-3.2', '180,-4,8,0,4.4,-3.3', '95,4,7,4.4,2.6,0'],
};
const FRAME_RATE = 4;   // src/labs/ev.ts ile aynı
const [names, extra = ''] = process.argv.slice(2);
const models = names.split(',');
const list = [...models.flatMap((m) => [...SIDES, ...EYES[m]].map((v) => `${m}:${v}`)), ...extra.split(';').filter(Boolean)];
const times = list.map((_, i) => ((i + 0.85) / FRAME_RATE).toFixed(2));
const run = (program, ...args) => { if (spawnSync(program, args, { stdio: 'inherit' }).status) process.exit(1); };
run(process.execPath, 'tools/shot.mjs', '--lab', 'ev', '--size', '1536x864', '--t', times.join(','), '--query', `tabla=1&model=${models[0]}&kare=${list.join(';')}`, ...(process.argv.includes('--bench') ? ['--bench'] : []));
run('python', 'assets-src/evler/kanit.py', times.join(','), String(SIDES.length + 4), ...models);
