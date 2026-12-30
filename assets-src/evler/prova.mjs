/** Ekran kartı beklemeden ham ağa bak: node prova.mjs <ad> ["hedef;açı;açı,eğim,uzaklık,x,y,z;..."] [uzak]  -> shots/<ad>/prova.jpg
 *  Işık kabadır; biçim, doku ve alfa doğrudur. Görünüşler laptaki `kare` ile aynı sayıları alır. */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const [name, list = 'hedef;32;122;212;302', far] = process.argv.slice(2);
const zoom = Number(process.env.ZOOM ?? 1), folder = `shots/${name}/`, W = 960 * zoom, H = 540 * zoom, ATLAS = 2048, CUTOFF = 127;
const { camera, keys, pivot, pivots, sway } = JSON.parse(readFileSync(folder + 'model.json'));
const { sin, cos, PI, floor, min, max } = Math;
const python = (code, input) => spawnSync('python', ['-c', code], { maxBuffer: 32 << 20, input }).stdout;
const atlas = python(`import cv2,sys;a=cv2.imread('${folder}atlas.webp',cv2.IMREAD_UNCHANGED);sys.stdout.buffer.write(a.tobytes())`);
const model = keys.filter((k) => k.includes('uzak') === !!far).map((key) => {
  const data = readFileSync(folder + key + '.bin');
  return { mesh: new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)), origin: /^(yakin|uzak)$/.test(key) ? [0, 0, 0] : pivots?.[key.replace('_uzak', '')] ?? pivot };
});
const [height, distance] = { kucuk: [2.6, 20], atolye: [2.8, 21], han: [4.2, 24], degirmen: [5.6, 27], 'koy-ev': [2.9, 27], 'dis-ev': [4, 30], 'koy-dukkan': [3.6, 28], 'dis-can': [5.6, 36] }[name];
const CORNER = sway ? 13 : 12;

function draw(view) {
  const frame = Buffer.alloc(W * H * 3, 205), depth = new Float32Array(W * H).fill(Infinity);
  const ref = view === 'hedef', [angle = 0, tilt = 17, r = distance, tx = 0, ty = height, tz = 0] = ref ? [] : view.split(',').map(Number);
  const yaw = (ref ? camera.yaw : angle) * PI / 180, pitch = ref ? 0 : tilt * PI / 180, close = view.split(',').length > 3;
  const s = W / camera.width, f = ref ? camera.focal * s : H / 2 / Math.tan((close ? 25 : 16) * PI / 180), horizon = ref ? camera.horizon * s : H / 2;
  const [ex, ey, ez] = ref ? camera.eye : [tx + r * sin(yaw) * cos(pitch), ty + r * sin(pitch), tz + r * cos(yaw) * cos(pitch)];
  for (const { mesh, origin } of model) {
    const point = (k) => {
      const x = mesh[k] + origin[0] - ex, y = mesh[k + 2] + origin[1] - ey, z = -mesh[k + 1] + origin[2] - ez;
      const a = x * cos(yaw) - z * sin(yaw), b = z * cos(yaw) + x * sin(yaw), d = -b * cos(pitch) - y * sin(pitch);
      const facing = (mesh[k + 3] * sin(yaw - .5) - mesh[k + 4] * cos(yaw - .5)) * .8 + mesh[k + 5] * .6;
      return [W / 2 + f * a / d, horizon - f * (y * cos(pitch) - b * sin(pitch)) / d, 1 / d, mesh[k + 6] / d, mesh[k + 7] / d, (.78 + .26 * max(-.4, facing)) * mesh[k + 8] + mesh[k + 11] * 1.2];
    };
    for (let k = 0; k < mesh.length; k += 3 * CORNER) {
      const a = point(k), b = point(k + CORNER), c = point(k + 2 * CORNER);
      if (min(a[2], b[2], c[2]) <= 0 || max(a[2], b[2], c[2]) > 8) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], sx = c[0] - a[0], sy = c[1] - a[1], den = dx * sy - dy * sx;
      if (Math.abs(den) < .001) continue;
      const x1 = min(W - 1, max(a[0], b[0], c[0])), y1 = min(H - 1, max(a[1], b[1], c[1]));
      for (let y = max(0, floor(min(a[1], b[1], c[1]))); y <= y1; y++) for (let x = max(0, floor(min(a[0], b[0], c[0]))); x <= x1; x++) {
        const u = ((x - a[0]) * sy - (y - a[1]) * sx) / den, v = ((y - a[1]) * dx - (x - a[0]) * dy) / den;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const g = (i) => a[i] * (1 - u - v) + b[i] * u + c[i] * v, d = 1 / g(2);
        if (d >= depth[y * W + x]) continue;
        const at = 4 * (min(ATLAS - 1, floor(g(4) * d * ATLAS)) * ATLAS + min(ATLAS - 1, floor(g(3) * d * ATLAS)));
        if (atlas[at + 3] < CUTOFF) continue;
        depth[y * W + x] = d;
        const out = 3 * (y * W + x), shade = g(5);
        for (let ch = 0; ch < 3; ch++) frame[out + ch] = min(255, atlas[at + ch] * shade);
      }
    }
  }
  return frame;
}
const views = list.split(';').filter(Boolean);
if (views.length % 2 && views.length > 1) views.push(views[0]);
const cols = views.length > 1 ? 2 : 1;
writeFileSync(folder + 'prova.bgr', Buffer.concat(views.map(draw)));
python(`import cv2,numpy as np;a=np.fromfile('${folder}prova.bgr',np.uint8).reshape(-1,${cols},${H},${W},3);cv2.imwrite('${folder}prova.jpg',np.vstack([np.hstack(r) for r in a]),[1,90])`);
