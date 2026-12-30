// Üst yeteneklerin rapor bantları: dolum, doğuş, vuruş, artçı yan yana. Kareler `shot` aracının saniyeye göre adlandırdığı görüntülerdir; eksik takım atlanır.
import { existsSync } from 'node:fs';
import { readPng, writeJpg } from '../dunya/jpg.mjs';

const GAP = 6;
/** Her yetenek kendi yüzde birliğiyle çekilir, kareler birbirini ezmez. */
const BANDS = {
  'sword-wind': [11.31, 11.81, 12.01, 12.61],
  'staff-wind': [11.32, 13.02, 14.62, 15.62],
  'bow-wind': [11.33, 11.83, 12.23, 12.63],
  'sword-storm': [11.34, 11.84, 12.24, 12.64],
  'staff-storm': [11.35, 13.75, 14.95, 15.75],
  'bow-storm': [11.36, 12.36, 13.56, 13.96],
};

for (const [name, times] of Object.entries(BANDS)) {
  const paths = times.map((t) => `shots/oyun-${t}.png`); if (!paths.every((p) => existsSync(p))) { console.log(name, 'eksik'); continue; }
  const shots = paths.map(readPng), { w, h } = shots[0], wide = w * shots.length + GAP * (shots.length - 1), page = new Uint8Array(wide * h * 3).fill(16);
  shots.forEach(({ rgb }, k) => { for (let y = 0; y < h; y++) page.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), (y * wide + k * (w + GAP)) * 3); });
  writeJpg(`shots/ust-${name}.jpg`, wide, h, page); console.log(name, wide, h);
}
