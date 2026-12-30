/** Seçkinlerin gövdesi: sürüdeki modelin oranı değişir, üstüne boynuz, zırh ve yelken dövülür, renkleri kendine göre boyanır. Hepsi tek ağdır. */
import { BufferAttribute, BufferGeometry, Color, MathUtils, Vector3 } from 'three';
import type { Kind } from './encounter';

type V = readonly [number, number, number];
type RGB = [number, number, number];
/** Gölgelendiricinin eklemleri: gövde, baş, kuyruk, sol/sağ kol ya da kanat, kabuk. */
const BODY = 0, HEAD = 1, TAIL = 2, LEFT = 3, RIGHT = 4, SHELL = 7;
/** `uv.y`: 1 kendi ışığıyla parlayan yüzey. */
const LIT = 1;
const { smoothstep, lerp } = MathUtils;
/** Aşağı indikçe artan pay: `top`ta 0, `low`da 1. */
const below = (x: number, top: number, low: number): number => 1 - smoothstep(x, low, top);
const SIDES = 9, STEPS = 9;

interface Blade {
  at: V; dir: V; length: number; /** Yol boyunca dönüş: uca doğru eklenen yön. */ bend?: V;
  /** Gövdenin en geniş yeri ve kalınlığı; `belly` en geniş yerin yoldaki payı, `root` dipteki pay. */ wide: number; thick: number; belly?: number; root?: number; /** Ucun kütlüğü: küçüldükçe sütun, büyüdükçe diken. */ tip?: number;
  /** Enin baktığı yön. */ side?: V;
  from: string; to: string; edge?: string; part?: number; mask?: number;
  /** Boğum sayısı: boynuzun halkaları. */ rings?: number;
}
const p = new Vector3(), way = new Vector3(), bend = new Vector3(), side = new Vector3(), deep = new Vector3(), spot = new Vector3();
const a = new Color(), b = new Color(), c = new Color(), rim = new Color();

class Forge {
  readonly at: number[] = []; readonly uv: number[] = []; readonly color: number[] = []; readonly index: number[] = [];

  /** Boynuz, tüy, dikit, yelken: yolu kıvrılan, kesiti söbe, kenarı aydınlık tek biçim. */
  blade({ at, dir, length, bend: turn = [0, 0, 0], wide, thick, belly = 0.25, root = 0.6, tip = 0.8, side: across = [1, 0, 0], from, to, edge, part = BODY, mask = 0, rings = 0 }: Blade): this {
    const first = this.at.length / 3;
    p.set(...at); way.set(...dir).normalize(); bend.set(...turn).multiplyScalar(1 / STEPS);
    a.set(from); b.set(to); rim.set(edge ?? to);
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS, swell = t < belly ? lerp(root, 1, smoothstep(t, 0, belly)) : Math.pow(1 - (t - belly) / (1 - belly), tip), groove = rings ? 1 - 0.13 * Math.pow(Math.abs(Math.sin(t * rings * Math.PI)), 4) : 1, r = Math.max(0.004, swell * groove);
      side.set(...across).addScaledVector(way, -side.dot(way)).normalize(); deep.crossVectors(way, side);
      c.lerpColors(a, b, t);
      for (let k = 0; k < SIDES; k++) {
        const turned = (k / SIDES) * Math.PI * 2, x = Math.cos(turned), lit = Math.pow(Math.abs(x), 5) * 0.75;
        spot.copy(p).addScaledVector(side, x * wide * r).addScaledVector(deep, Math.sin(turned) * thick * r);
        this.at.push(spot.x, spot.y, spot.z); this.uv.push(part, mask);
        this.color.push(lerp(c.r, rim.r, lit), lerp(c.g, rim.g, lit), lerp(c.b, rim.b, lit));
        if (i < STEPS) { const o = first + i * SIDES, n = (k + 1) % SIDES; this.index.push(o + k, o + SIDES + k, o + n, o + n, o + SIDES + k, o + SIDES + n); }
      }
      p.addScaledVector(way, length / STEPS); way.add(bend).normalize();
    }
    return this;
  }
  /** İki yana aynı parça. */
  pair(o: Blade): this {
    const flip = ([x, y, z]: V): V => [-x, y, z];
    return this.blade({ ...o, part: o.part === RIGHT ? LEFT : o.part, at: flip(o.at), dir: flip(o.dir), bend: flip(o.bend ?? [0, 0, 0]), side: flip(o.side ?? [1, 0, 0]) }).blade(o);
  }
}

interface Look {
  /** Gövdenin yeni oranı; yerinde değiştirir. */ shape(v: Vector3, part: number): void;
  /** Koyu, orta ve açık ton; `keep` eski renkten kalan pay. */ tones: readonly [string, string, string]; keep: number;
  /** Uçta beliren renk ve payı. */ tint?: { color: string; share(v: Vector3, part: number): number };
  wear(f: Forge): void;
}
const fan = (n: number, make: (k: number, i: number) => void): void => { for (let i = 0; i < n; i++) make(n > 1 ? i / (n - 1) : 0, i); };
/** Küçük, yalnız sıraya bağlı oynama: eş parçalar kopya durmasın. */
const wob = (i: number, salt = 0): number => Math.sin(i * 12.9898 + salt * 4.1) * 0.5;

const BONE = { from: '#8a7c70', to: '#f3e6c8', edge: '#fff4d8' };
export const LOOKS: Record<Kind, Look> = {
  // Kemik maskeli sürübaşı: iki çift geriye savrulan boynuz, sırtında bıçak bıçak yele.
  'ink-hound': {
    shape: (v) => { const front = smoothstep(-v.z, -0.35, 0.45); v.x *= 1.1 + 0.42 * front * smoothstep(v.y, 0.35, 0.8); v.y *= 1 + 0.13 * front; },
    tones: ['#120d2b', '#3b2f78', '#8d86d8'], keep: 0.18, tint: { color: '#b3264a', share: (v, part) => (part === TAIL ? smoothstep(v.z, 0.9, 2) : 0) },
    wear(f) {
      f.pair({ at: [0.15, 1.54, -0.6], dir: [0.5, 0.75, 0.25], bend: [0.1, -0.5, 1.7], length: 1.25, wide: 0.085, thick: 0.075, belly: 0.08, root: 0.9, rings: 7, part: HEAD, ...BONE });
      f.pair({ at: [0.2, 1.38, -0.64], dir: [0.95, 0.12, 0.1], bend: [-0.5, 0.9, 0.9], length: 0.72, wide: 0.06, thick: 0.055, belly: 0.08, root: 0.9, rings: 5, part: HEAD, ...BONE });
      f.blade({ at: [0, 1.69, -0.5], dir: [0, -0.62, -0.75], bend: [0, -0.25, 0.1], length: 1.12, wide: 0.2, thick: 0.07, belly: 0.3, root: 0.6, rings: 6, part: HEAD, from: '#5a4752', to: '#e2cfae', edge: '#fff0cf' });
      f.blade({ at: [0, 1.75, -0.55], dir: [0, -0.62, -0.75], bend: [0, -0.25, 0.1], length: 0.86, wide: 0.055, thick: 0.05, belly: 0.4, root: 0.4, part: HEAD, from: '#4a1430', to: '#c42e50', edge: '#e8606a' });
      f.pair({ at: [0.12, 1, -1.06], dir: [0.35, -0.6, -0.5], bend: [-0.2, 1.1, -0.3], length: 0.32, wide: 0.032, thick: 0.03, part: HEAD, ...BONE });
      fan(9, (k, i) => f.blade({ at: [wob(i) * 0.08, 1.5 - 0.5 * k * k, -0.42 + 1.35 * k], dir: [wob(i, 1) * 0.3, 1, 0.55], bend: [0, -0.3, 0.9], length: 0.72 - 0.34 * k + wob(i, 2) * 0.12, wide: 0.13, thick: 0.03, side: [0, -0.3, 1], belly: 0.35, from: '#150f36', to: '#8f2148', edge: '#e0606c' }));
      f.pair({ at: [0.3, 1.38, -0.22], dir: [0.75, 0.1, 0.5], bend: [0, -0.9, 0.4], length: 0.6, wide: 0.2, thick: 0.05, side: [0, 0.5, -1], belly: 0.35, ...BONE });
    },
  },
  // Sırtında bazalt sütunlar taşıyan dağ: önü kalkan ve dişler, arkasında soğuk damar açıkta.
  'shell-back': {
    shape: (v, part) => { if (part === SHELL) { v.y *= 1.16; v.z *= 1.08; } else v.y *= 1.05; },
    tones: ['#16242f', '#3f6470', '#a9c7bd'], keep: 0.22, tint: { color: '#c96a35', share: (v) => 0.5 * below(v.y, 0.62, 0.2) },
    wear(f) {
      const spire = { from: '#22343f', to: '#b9d3c6', edge: '#f2b173', part: SHELL };
      fan(9, (_, i) => {
        const turn = i * 2.4, r = 0.18 + 0.62 * Math.sqrt(i / 9), x = Math.sin(turn) * r, z = Math.cos(turn) * r * 0.9 - 0.12;
        f.blade({ at: [x, 1.42 - 0.62 * r * r, z], dir: [x * 0.75, 1, z * 0.6 + 0.12], length: 1.15 - 0.6 * r + wob(i) * 0.34, wide: 0.2 - 0.05 * r, thick: 0.17 - 0.04 * r, belly: 0.1, root: 0.95, tip: 0.36, side: [Math.cos(turn), 0, -Math.sin(turn)], ...spire });
      });
      fan(5, (k, i) => { const x = lerp(-0.72, 0.72, k); f.blade({ at: [x, 0.98 - Math.abs(x) * 0.18, -0.98 + x * x * 0.55], dir: [x * 0.4, -0.75, -0.62], bend: [0, -0.4, 0.5], length: 0.74 + wob(i, 3) * 0.1, wide: 0.23, thick: 0.08, belly: 0.25, root: 0.9, tip: 0.4, from: '#22343f', to: '#6d8f92', edge: '#e0b48a', part: SHELL }); });
      f.pair({ at: [0.42, 0.34, -0.86], dir: [0.35, -0.12, -1], bend: [-0.4, 1.5, 0.2], length: 0.95, wide: 0.1, thick: 0.09, belly: 0.1, root: 0.9, rings: 6, ...BONE });
      fan(7, (k, i) => { const x = lerp(-0.5, 0.5, k); f.blade({ at: [x, 0.34 + 0.26 * (1 - Math.abs(x) * 1.6), 0.96], dir: [x * 0.9, 0.35 + wob(i, 5) * 0.4, 1], length: 0.4 + 0.24 * (1 - Math.abs(x) * 1.6), wide: 0.075, thick: 0.065, belly: 0.4, root: 0.9, from: '#2f8fc0', to: '#c9fbff', edge: '#ffffff', mask: LIT }); });
    },
  },
  // Taçlı fener: çevresinde kırık çiniden hale, iki yanında hilal kanat, altından süzülen yas kumaşları.
  whisper: {
    shape: (v, part) => { if (part === BODY) { v.y = 0.62 + (v.y - 0.62) * 1.22; v.x *= 0.92; v.z *= 0.92; } },
    tones: ['#1c1a48', '#5b58a6', '#e9dcc0'], keep: 0.3, tint: { color: '#e5b55a', share: (v, part) => (part === BODY ? smoothstep(v.y, 1.18, 1.4) : 0.35 * smoothstep(v.z, 1.2, 2.2)) },
    wear(f) {
      fan(9, (_, i) => { const turn = (i / 9) * Math.PI * 2, x = Math.sin(turn), z = Math.cos(turn), tall = z < -0.2 ? 1.35 : 1; f.blade({ at: [x * 0.5, 1.24, z * 0.5], dir: [x * 0.75, 1, z * 0.75], bend: [-x * 0.9, 0, -z * 0.9], length: (0.52 + wob(i) * 0.12) * tall, wide: 0.085, thick: 0.022, side: [z, 0, -x], belly: 0.45, root: 0.35, from: '#6a4a2a', to: '#ffe2a0', edge: '#fff6d2' }); });
      f.pair({ at: [0.42, 0.92, 0.02], dir: [1, 0.55, 0.12], bend: [-0.5, -1.9, 0.5], length: 1.5, wide: 0.2, thick: 0.03, side: [0.2, 0, 1], belly: 0.4, root: 0.5, from: '#2b2763', to: '#cfc4f2', edge: '#ffe9b8', part: RIGHT });
      f.pair({ at: [0.4, 0.66, 0.08], dir: [1, 0.05, 0.3], bend: [-0.5, -1.5, 0.6], length: 1.05, wide: 0.15, thick: 0.025, side: [0.2, 0, 1], belly: 0.4, root: 0.5, from: '#2b2763', to: '#a99fe0', edge: '#ffe9b8', part: RIGHT });
      fan(8, (_, i) => { const turn = (i / 8) * Math.PI * 2 + 0.3, x = Math.sin(turn), z = Math.cos(turn); f.blade({ at: [x * 0.3, 0.12, z * 0.3], dir: [x * 0.35, -1, z * 0.35 + 0.15], bend: [x * 0.5, 0.5, z * 0.5 + 0.5], length: 0.95 + wob(i, 2) * 0.5, wide: 0.1, thick: 0.016, side: [z, 0, -x], belly: 0.3, root: 0.7, from: '#4a458f', to: '#1a1742', edge: '#d9c08a', part: TAIL }); });
    },
  },
  // Dövme demirden kara çan: boğa boynuzları, omuzlarında dikenli levha, ağzında kor.
  'bell-warden': {
    shape: (v, part) => { if (part === HEAD) { const low = 1 - smoothstep(v.y, 0.4, 1.5); v.x *= 1 + 0.12 * low; v.z *= 1.05 + 0.12 * low; } else { const arm = Math.sign(v.x); v.x += arm * 0.1; v.x = arm * (Math.abs(v.x) * 1.08); } },
    tones: ['#15121c', '#3d3a4c', '#a89f9c'], keep: 0.2, tint: { color: '#e2612a', share: (v, part) => (part === HEAD ? 0.75 * below(v.y, 0.72, 0.4) : 0.35 * below(v.y, 0.4, 0.05)) },
    wear(f) {
      const iron = { from: '#2a2632', to: '#8f8a92', edge: '#ffb066' };
      f.pair({ at: [0.26, 1.62, -0.16], dir: [1, 0.15, -0.1], bend: [-1, 1.9, -0.5], length: 1.25, wide: 0.13, thick: 0.12, belly: 0.1, root: 0.95, rings: 8, part: HEAD, from: '#1d1a24', to: '#f0c48a', edge: '#ffd9a0' });
      fan(11, (_, i) => { const turn = (i / 11) * Math.PI * 2 + 0.28, x = Math.sin(turn), z = Math.cos(turn); f.blade({ at: [x * 0.72, 0.5 + 0.18 * z, 0.12 + z * 0.66], dir: [x, -0.5, z], bend: [0, -0.7, 0], length: 0.46 + wob(i) * 0.12, wide: 0.13, thick: 0.05, side: [z, 0, -x], belly: 0.3, root: 0.9, part: HEAD, ...iron }); });
      fan(3, (k) => f.pair({ at: [0.62 + 0.2 * k, 1.5 - 0.22 * k, 0.02], dir: [0.8, 0.5 - 0.35 * k, 0.15], bend: [0, -0.9, 0], length: 0.62 - 0.1 * k, wide: 0.3 - 0.05 * k, thick: 0.05, side: [0, 0.1, 1], belly: 0.3, root: 0.85, part: RIGHT, ...iron }));
      fan(4, (k, i) => f.pair({ at: [0.8 + 0.42 * k, 0.2, -0.46 - 0.12 * Math.sin(k * 3.1)], dir: [wob(i) * 0.3, 0.5, -1], length: 0.3, wide: 0.055, thick: 0.05, belly: 0.1, root: 1, part: RIGHT, from: '#4a3a34', to: '#ffb45e', edge: '#ffe0a8' }));
      f.blade({ at: [0, 1.5, -0.44], dir: [0, 0.7, -0.75], bend: [0, 1.4, 0.4], length: 0.7, wide: 0.13, thick: 0.05, belly: 0.3, part: HEAD, from: '#3a3442', to: '#ff9a4a', edge: '#ffe0a8' });
    },
  },
  // Buzkıran: mızrak gibi gaga, üç kat sırt yelkeni, tırpan yüzgeçler.
  'ice-fish': {
    shape: (v, part) => { if (part === 9) return; const chest = smoothstep(-v.z, -0.5, 0.35) * (1 - smoothstep(-v.z, 0.7, 1.2)); v.x *= 1.15 + 0.5 * chest; v.y = 0.72 + (v.y - 0.72) * (1.05 + 0.25 * chest); },
    tones: ['#0c1f4e', '#2f62ad', '#a8e4f4'], keep: 0.15, tint: { color: '#c75f9e', share: (v, part) => (part === TAIL ? 0.8 * smoothstep(v.z, 1, 1.65) : 0) },
    wear(f) {
      const ice = { from: '#173a86', to: '#bdf2ff', edge: '#ffffff' };
      f.blade({ at: [0, 0.36, -0.9], dir: [0, -0.16, -1], length: 1.6, wide: 0.1, thick: 0.09, belly: 0.12, root: 0.9, rings: 9, from: '#3a78c8', to: '#f4feff', edge: '#ffffff' });
      f.pair({ at: [0.1, 0.42, -0.8], dir: [0.5, 0.2, -1], bend: [0.6, 0.7, 0.5], length: 0.72, wide: 0.07, thick: 0.05, ...ice });
      fan(6, (k, i) => f.blade({ at: [0, 1.1 - 0.16 * Math.abs(k - 0.35), -0.5 + 1.25 * k], dir: [0, 1, 0.5 + 0.35 * k], bend: [0, -0.3, 0.7], length: 0.95 - 0.5 * Math.abs(k - 0.25) + wob(i) * 0.12, wide: 0.17, thick: 0.03, side: [0, -0.3, 1], belly: 0.35, from: '#1b3f92', to: '#f0a6d2', edge: '#e9fdff' }));
      f.pair({ at: [0.3, 0.52, -0.3], dir: [1, -0.1, 0.35], bend: [-0.3, 0.7, 1.3], length: 1.2, wide: 0.17, thick: 0.03, side: [0.3, 0, 1], belly: 0.35, root: 0.6, part: RIGHT, ...ice });
      fan(5, (k) => { const turn = lerp(-1.9, 1.9, k); f.blade({ at: [Math.sin(turn) * 0.22, 0.62 + Math.cos(turn) * 0.24, -0.5], dir: [Math.sin(turn), Math.cos(turn), 0.75], bend: [0, 0, 0.6], length: 0.5, wide: 0.1, thick: 0.04, side: [Math.cos(turn), -Math.sin(turn), 0], ...ice }); });
    },
  },
  // Kül kanat: ak kül tüyler, kor uçlu taç ve boyunluk, arkasında üç uzun kuyruk teli.
  'ember-crow': {
    shape: (v, part) => { if (part === BODY) { v.x *= 1.18; v.z *= 1.06; } if (part === LEFT || part === RIGHT) v.x *= 1.2; },
    tones: ['#3a3444', '#a39aa4', '#f6ecde'], keep: 0.1, tint: { color: '#ff7a22', share: (v, part) => (part === LEFT || part === RIGHT ? 0.85 * smoothstep(Math.abs(v.x), 1.3, 2.1) : part === TAIL ? 0.8 * smoothstep(v.z, 0.9, 1.7) : 0) },
    wear(f) {
      const ash = { from: '#4d4456', to: '#f2dcc0', edge: '#ffb765' };
      fan(7, (k, i) => { const x = lerp(-1, 1, k), mid = 1 - Math.abs(x); f.blade({ at: [x * 0.12, 1.06 + 0.05 * mid, -0.46], dir: [x * 0.5, 0.9, 0.6], bend: [x * 0.3, -0.4, 1.1], length: 0.62 + 0.55 * mid + wob(i) * 0.08, wide: 0.065, thick: 0.02, side: [1, 0, 0], belly: 0.7, root: 0.45, from: '#5a4c5c', to: '#ff8a2a', edge: '#ffe2a0', part: HEAD }); });
      fan(13, (k, i) => { const turn = lerp(-2.5, 2.5, k), x = Math.sin(turn), y = -Math.cos(turn); f.blade({ at: [x * 0.24, 0.9 - y * 0.22, -0.28], dir: [x * 0.9, y * -0.75, 0.75], bend: [0, -0.4, 0.8], length: 0.55 + wob(i, 1) * 0.12, wide: 0.11, thick: 0.022, side: [Math.cos(turn), Math.sin(turn), 0], belly: 0.4, ...ash }); });
      fan(3, (k) => f.blade({ at: [lerp(-0.13, 0.13, k), 0.46, 0.7], dir: [lerp(-0.4, 0.4, k), 0.1, 1], bend: [0, lerp(0.2, 0.5, k), 0], length: k === 0.5 ? 2.2 : 1.75, wide: 0.075, thick: 0.018, belly: 0.86, root: 0.3, from: '#6b5f6e', to: '#ff8a2a', edge: '#ffd98a', part: TAIL }));
      fan(6, (k, i) => f.pair({ at: [0.55 + 1.35 * k, 0.86 + 0.14 * Math.sin(k * 3), -0.2 + 0.1 * k], dir: [0.55 + 0.6 * k, -0.05, 1 - 0.45 * k], bend: [0.2, -0.35, 0.3], length: 1.0 + 0.45 * k + wob(i) * 0.1, wide: 0.13, thick: 0.02, side: [1, 0, -0.4], belly: 0.45, root: 0.5, from: '#62566a', to: k > 0.4 ? '#ff7d25' : '#e6d2ba', edge: '#ffd08a', part: RIGHT }));
      f.blade({ at: [0, 1.04, -0.52], dir: [0, 0.25, -1], bend: [0, -1.5, 0.2], length: 0.52, wide: 0.08, thick: 0.075, belly: 0.12, root: 0.9, part: HEAD, from: '#3a3038', to: '#ffcf8a', edge: '#fff0cf' });
    },
  },
};

const LUMA: RGB = [0.3, 0.59, 0.11];
/** Yüklenen gövdeden seçkinin ağını döver; kaynak ağ değişmez. */
export function regalia(kind: Kind, base: BufferGeometry): BufferGeometry {
  const look = LOOKS[kind], forge = new Forge(), v = new Vector3(), tone = look.tones.map((t) => new Color(t)), tint = look.tint && new Color(look.tint.color), old = new Color(), fresh = new Color();
  const pos = base.getAttribute('position'), nor = base.getAttribute('normal'), uv = base.getAttribute('uv'), col = base.getAttribute('color'), n = pos.count;
  look.wear(forge);
  const m = forge.at.length / 3, at = new Float32Array((n + m) * 3), normal = new Float32Array((n + m) * 3), way2 = new Float32Array((n + m) * 2), paint = new Float32Array((n + m) * 3);
  let bright = 0;
  for (let i = 0; i < n; i++) bright = Math.max(bright, col.getX(i) * LUMA[0] + col.getY(i) * LUMA[1] + col.getZ(i) * LUMA[2]);
  for (let i = 0; i < n; i++) {
    const part = uv.getX(i), mask = uv.getY(i);
    v.fromBufferAttribute(pos, i); old.setRGB(col.getX(i), col.getY(i), col.getZ(i));
    // Parlayan ve zayıf yüzeyler kendi renginde kalır.
    if (mask < 0.5) {
      const k = Math.sqrt((old.r * LUMA[0] + old.g * LUMA[1] + old.b * LUMA[2]) / bright);
      fresh.lerpColors(k < 0.5 ? tone[0]! : tone[1]!, k < 0.5 ? tone[1]! : tone[2]!, k < 0.5 ? k * 2 : k * 2 - 1);
      if (tint) fresh.lerp(tint, look.tint!.share(v, part));
      old.lerp(fresh, 1 - look.keep);
    }
    look.shape(v, part);
    v.toArray(at, i * 3); normal.set([nor.getX(i), nor.getY(i), nor.getZ(i)], i * 3); way2.set([part, mask], i * 2); old.toArray(paint, i * 3);
  }
  at.set(forge.at, n * 3); way2.set(forge.uv, n * 2); paint.set(forge.color, n * 3);
  const added = new BufferGeometry(); added.setAttribute('position', new BufferAttribute(new Float32Array(forge.at), 3)); added.setIndex(forge.index); added.computeVertexNormals();
  normal.set(added.getAttribute('normal').array, n * 3); added.dispose();
  const g = new BufferGeometry(), from = base.getIndex()!;
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setAttribute('uv', new BufferAttribute(way2, 2)); g.setAttribute('color', new BufferAttribute(paint, 3));
  const index = new Uint32Array(from.count + forge.index.length); index.set(from.array); forge.index.forEach((k, i) => { index[from.count + i] = k + n; });
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}
