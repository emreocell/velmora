/** Alev kuşunun biçimi: tüylerin dizilişi ve başın yuvarlak kabuğu. Birim kanat boyu; z geriye, x sağa, y yukarı. */
import * as THREE from 'three';

const LONG = 16;
const ACROSS = 4;
const HALF = Math.PI;

interface Feather { r: number; angle: number; z: number; length: number; width: number; open: number; bend: number; curl: number; wing: number; heat: number }

/** Sıra sıra: kanatta uçma tüyleri ve iki kat örtü, sonra kuyruk, gövde, tepelik. */
const layout = (): Feather[] => {
  const out: Feather[] = []; let n = 0; const vary = (k: number): number => { const s = Math.sin(++n * 12.9898) * 43758.5453; return (s - Math.floor(s) - 0.5) * k; };
  const WING = [ // adet, boy (dip, uç), en, ısı, yukarı kayma, açıklık
    { n: 17, near: 0.5, far: 0.78, width: 0.15, heat: 0.82, up: 0, open: 1.32 }, { n: 14, near: 0.36, far: 0.5, width: 0.15, heat: 1, up: 0.05, open: 1.25 }, { n: 11, near: 0.22, far: 0.3, width: 0.13, heat: 1.12, up: 0.1, open: 1.15 },
  ] as const;
  for (const hand of [0, HALF]) for (const w of WING) for (let i = 0; i < w.n; i++) {
    const a = (i + 0.5) / w.n, sign = hand ? -1 : 1; out.push({ r: 0.05 + 0.6 * a, angle: hand + sign * (w.up + vary(0.12)), z: 0.44 - 0.2 * Math.sin(a * 2.3) + vary(0.03), length: (w.near + (w.far - w.near) * a) * (1 + vary(0.35)), width: w.width * (1 + vary(0.4)), open: 0.12 + w.open * a ** 1.15, bend: -0.55 * a + vary(0.3), curl: -0.3 + vary(1.5), wing: 1, heat: w.heat + vary(0.2) });
  }
  for (let i = 0; i < 13; i++) { const k = i / 6 - 1; out.push({ r: 0.02 + Math.abs(k) * 0.03, angle: (k < 0 ? HALF : 0) + vary(0.5), z: 0.72 + vary(0.1), length: 1.55 - Math.abs(k) * 0.6 + vary(0.35), width: 0.13 + vary(0.06), open: Math.abs(k) * 0.42, bend: vary(0.5), curl: vary(1.6), wing: 0.25, heat: 0.98 + vary(0.3) }); }
  for (let row = 0; row < 8; row++) for (let i = 0; i < 7; i++) { const z = 0.1 + row * 0.095, girth = 0.05 + 0.06 * Math.sin(Math.min(1, (z - 0.06) / 0.5) * 2.2); out.push({ r: girth * 0.7, angle: (i + (row % 2) * 0.5) * (HALF * 2 / 7), z, length: 0.26 + vary(0.12), width: 0.1 + vary(0.03), open: 0.3 + vary(0.2), bend: -0.35, curl: 0.3 + vary(1), wing: 0, heat: 1.08 + vary(0.25) }); }
  for (let i = 0; i < 9; i++) out.push({ r: 0.05, angle: HALF / 2 + (i - 4) * 0.28, z: 0.06 + 0.012 * i, length: 0.3 + vary(0.2), width: 0.05, open: 0.55 + vary(0.3), bend: -0.5, curl: 1.3 + vary(0.8), wing: 0, heat: 1.05 + vary(0.3) });
  return out;
};

export const plumage = (): THREE.InstancedBufferGeometry => {
  const pos: number[] = [], idx: number[] = [], all = layout(), seat: number[] = [], form: number[] = [], move: number[] = [];
  for (let i = 0; i <= LONG; i++) for (let j = 0; j <= ACROSS; j++) { pos.push(i / LONG, (j / ACROSS) * 2 - 1, 0); if (i < LONG && j < ACROSS) { const o = i * (ACROSS + 1) + j, q = o + ACROSS + 1; idx.push(o, o + 1, q, q, o + 1, q + 1); } }
  all.forEach((f, i) => { seat.push(f.r, f.angle, f.z, 0); form.push(f.length, f.width, f.open, f.bend); move.push(f.curl, f.wing, f.heat, i * 1.37); });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.instanceCount = all.length;
  for (const [name, data] of [['aSeat', seat], ['aForm', form], ['aMove', move]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), 4)); return g;
};

/** Halkalar arkadan öne: z, orta yükseklik, yarı boy, yarı en */
const SKULL = [[0.24, -0.02, 0.07, 0.07], [0.16, 0.005, 0.082, 0.072], [0.1, 0.016, 0.084, 0.07], [0.05, 0.022, 0.074, 0.06], [0.01, 0.022, 0.056, 0.046], [-0.03, 0.016, 0.044, 0.034], [-0.075, 0.008, 0.034, 0.025], [-0.115, -0.006, 0.024, 0.016], [-0.145, -0.028, 0.015, 0.009], [-0.158, -0.058, 0.004, 0.003]] as const;
const JAW = [[0.08, -0.04, 0.034, 0.045], [0.03, -0.056, 0.026, 0.034], [-0.02, -0.074, 0.018, 0.022], [-0.065, -0.092, 0.011, 0.013], [-0.1, -0.104, 0.003, 0.003]] as const;
const AROUND = 14;
const SMOOTH = 5;

export const headGeometry = (): THREE.BufferGeometry => {
  const pos: number[] = [], idx: number[] = [];
  for (const rings of [SKULL, JAW] as const) {
    const start = pos.length / 3, curve = [0, 1, 2, 3].map((k) => new THREE.CatmullRomCurve3(rings.map((r, i) => new THREE.Vector3(i, r[k as 0], 0)), false)), steps = (rings.length - 1) * SMOOTH, v = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const [z, y, h, w] = curve.map((c) => c.getPoint(i / steps, v).y) as [number, number, number, number];
      for (let j = 0; j <= AROUND; j++) { const a = (j / AROUND) * HALF * 2; pos.push(Math.cos(a) * w, y + Math.sin(a) * h, z); if (i < steps && j < AROUND) { const o = start + i * (AROUND + 1) + j, q = o + AROUND + 1; idx.push(o, o + 1, q, q, o + 1, q + 1); } }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
