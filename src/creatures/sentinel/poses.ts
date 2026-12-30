import type { Beat, Pose } from '../koruyucu/rig';
import type { Fist, Hold } from './arms';

/** Sol yumruğun hamlesi sağınkinin aynasıdır; adı bununla biter. */
export const MIRROR = '_ters';
/** Adı tek yazılan çift kemikler; aynada değişmez. */
const PAIRED = new Set(['but', 'diz', 'ayak', 'kafes']);
const FRONT: Fist['pole'] = [1, -0.1, -0.7];

/** Sağ yumruk vururken gövde: ağırlık önce arka bacağa, sonra vuruşun peşinden öne geçer. */
const RIGHT: Readonly<Record<string, Pose>> = {
  vur_kur: { kok: [0.1, 0.1, 0.05], legen: [0.03, -0.12, 0.05], kale: [0.16, -0.36, 0.1], gozcu: [-0.2, 0.36, -0.05] },
  vur_in: { kok: [-0.27, -0.06, -1.25], legen: [-0.12, 0.14, 0], kale: [-0.34, 0.42, -0.06], gozcu: [0.26, -0.4, 0] },
  tara_kur: { kok: [-0.08, -0.1, -0.8], legen: [0, -0.3, 0], kale: [-0.12, -0.62, 0.05], gozcu: [0, 0.7, 0] },
  tara_vur: { kok: [-0.2, 0.08, -1.2], legen: [-0.05, 0.3, 0], kale: [-0.24, 0.66, -0.05], gozcu: [0.16, -0.75, 0] },
  sok: { kok: [-0.2, -0.05, -1.3], legen: [-0.1, 0, 0], kale: [-0.36, 0.22, -0.05], gozcu: [0.2, -0.2, 0] },
  at_kur: { kok: [0.1, 0.05, -0.15], legen: [0, -0.22, 0], kale: [0.14, -0.6, 0.12], gozcu: [-0.12, 0.7, 0] },
  at_vur: { kok: [-0.2, -0.04, -0.7], legen: [-0.08, 0.2, 0], kale: [-0.28, 0.6, -0.08], gozcu: [0.2, -0.62, 0] },
  cal_kur: { kok: [-0.12, -0.04, -1.2], legen: [0, -0.2, 0], kale: [-0.08, -0.4, 0.1], gozcu: [0.4, 0.4, 0] },
  cal_vur: { kok: [0.12, 0.05, 0.25], legen: [0.06, 0.16, 0], kale: [0.2, 0.34, -0.12], gozcu: [0.2, -0.3, 0] },
  bas_kur: { kok: [0.08, 0.13, 0.1], legen: [0, 0, -0.06], kale: [0.1, -0.1, -0.12], gozcu: [-0.12, 0.1, 0], but_p: [1.25, 0, 0.1], diz_p: [-1.2, 0, 0], ayak_p: [0.15, 0, 0] },
  bas_vur: { kok: [-0.12, -0.05, -1], legen: [-0.05, 0, 0], kale: [-0.16, 0.06, 0], gozcu: [0.16, -0.06, 0] },
  kos_kur: { kok: [-0.1, -0.04, -1], legen: [0, -0.2, 0], kale: [0.04, -0.4, 0], gozcu: [0, 0.4, 0] },
  kos: { kok: [-0.3, 0.05, -0.8], legen: [-0.05, 0.25, 0], kale: [-0.26, 0.6, 0], gozcu: [0.3, -0.72, 0] },
};
/** Gövdenin iki yanı eş duruşları. Diz çökünce bacakları yay değil bu pozlar sürer. */
const KNEEL = { but: [0.34, 0, 0.1], diz: [-1.75, 0, 0], ayak: [0.5, 0, 0] } as const satisfies Pose;
const BOTH: Readonly<Record<string, Pose>> = {
  dur: { kok: [-0.05, 0, -0.35], kale: [-0.08, 0, 0], gozcu: [0.1, 0, 0] },
  cift_kur: { kok: [0.14, 0, 0.1], legen: [0.05, 0, 0], kale: [0.22, 0, 0], gozcu: [-0.28, 0, 0] },
  cift_in: { kok: [-0.3, 0, -1.4], legen: [-0.14, 0, 0], kale: [-0.38, 0, 0], gozcu: [0.32, 0, 0] },
  can_kur: { kok: [0.12, 0, -0.4], legen: [0.04, 0, 0], kale: [0.24, 0, 0], gozcu: [0.1, 0, 0], kafes: [0, -0.7, 0] },
  can_vur: { kok: [-0.14, 0, -0.7], legen: [-0.04, 0, 0], kale: [-0.18, 0, 0], gozcu: [0.2, 0, 0], kafes: [0, -1.9, 0] },
  isin_kur: { kok: [0.12, 0, -0.5], legen: [0.04, 0, 0], kale: [0.26, 0, 0], gozcu: [0.12, 0, 0] },
  isin: { kok: [-0.1, 0, -0.9], legen: [-0.04, 0, 0], kale: [-0.1, 0, 0], gozcu: [0.22, 0, 0] },
  sav: { kok: [0.02, 0, 0.1], kale: [0.1, 0, 0], gozcu: [0.05, 0, 0] },
  cok: { kok: [-0.14, 0, -2.15], kale: [-0.34, 0.08, 0.1], gozcu: [-0.4, 0.1, 0.16], kafes: [0, -0.5, 0], ...KNEEL },
  bogur: { kok: [0.14, 0, 0.1], legen: [0.04, 0, 0], kale: [0.26, 0, 0], gozcu: [0.24, 0, 0], kafes: [0, -0.5, 0] },
  uyku: { kok: [-0.16, 0, -2.15], kale: [-0.3, 0, 0], gozcu: [-0.34, 0, 0.05], ...KNEEL },
  uyu: { kok: [-0.1, 0, -2.15], kale: [-0.12, 0, 0], gozcu: [-0.3, 0.12, 0.05], ...KNEEL },
};

const IDLE: Fist = { at: [5.9, 3.3, -2.6] };
const RIGHT_HOLDS: Readonly<Record<string, Hold>> = {
  vur_kur: [{ at: [-6.6, 3.2, -4.2] }, { at: [8.6, 16.6, -2.2], pole: FRONT }],
  vur_in: [{ at: [-6.8, 4.4, 1] }, { at: [2, 1.2, -9] }],
  tara_kur: [{ at: [-4.6, 5.6, -4] }, { at: [10.2, 3.4, 3.4] }],
  tara_vur: [{ at: [-7.2, 5.4, 1.4] }, { at: [-5, 1.3, -8] }],
  sok: [{ at: [-6.4, 4.4, 0.6] }, { at: [5, 1.1, -7] }],
  at_kur: [{ at: [-4, 9.4, -7] }, { at: [8.4, 14.4, 3.2], pole: FRONT }],
  at_vur: [{ at: [-6.6, 4.4, 1.6] }, { at: [2.6, 7.4, -9.4] }],
  cal_kur: [{ at: [-5.4, 7, -5] }, { at: [6.6, 2, 2.4] }],
  cal_vur: [{ at: [-6.8, 4, 1.4] }, { at: [3.4, 18.4, -4.6], pole: FRONT }],
  bas_kur: { at: [8, 7.4, -1.4] },
  bas_vur: { at: [7.2, 2.8, -1.4] },
  kos_kur: [{ at: [-5, 5.8, -4.2] }, { at: [6.4, 3, 3.6] }],
  kos: [{ at: [-6.4, 4, 3] }, { at: [2.6, 6.6, -5.4], pole: [1, -0.3, -0.4] }],
};
const HOLDS_BOTH: Readonly<Record<string, Hold>> = {
  dur: IDLE,
  cift_kur: { at: [3, 18.2, -2.6], pole: FRONT },
  cift_in: { at: [1.9, 1.2, -8.6] },
  can_kur: { at: [8.6, 8.4, 3], pole: [0.3, -0.6, 0.6] },
  can_vur: { at: [8.8, 9.4, -3.6], pole: [0.4, -0.8, 0.4] },
  isin_kur: { at: [3.6, 8.8, -5.4], pole: [1, 0.2, 0.4] },
  isin: { at: [8.4, 5, 1.6] },
  sav: { at: [8.8, 12.6, -2.4], pole: [0.8, -0.8, 0.1] },
  cok: { at: [5, 1.15, -4.8] },
  bogur: { at: [8.4, 15.6, -0.6], pole: FRONT },
  uyku: { at: [4.6, 1.15, -3.6] },
  uyu: { at: [5.4, 1.15, -3.4] },
};
const flipPose = (p: Pose): Pose => Object.fromEntries(Object.entries(p).map(([b, [x, y, z]]) => {
  if (PAIRED.has(b)) return [b, [x, y, z]];
  if (b.endsWith('_p')) return [`${b.slice(0, -1)}n`, [x, -y, -z]];
  return [b, b === 'kok' ? [x, -y, z] : [x, -y, -z]];
}));
const flip = (f: Fist): Fist => ({ at: [-f.at[0], f.at[1], f.at[2]], ...(f.pole ? { pole: [-f.pole[0], f.pole[1], f.pole[2]] } : {}) });
const flipHold = (h: Hold): Hold => ('at' in h ? h : [flip(h[1]), flip(h[0])]);
const withMirror = <V>(all: Readonly<Record<string, V>>, turn: (v: V) => V): Record<string, V> => ({ ...all, ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k + MIRROR, turn(v)])) });

export const POSES: Readonly<Record<string, Pose>> = { ...BOTH, ...withMirror(RIGHT, flipPose) };
export const HOLDS: Readonly<Record<string, Hold>> = { ...HOLDS_BOTH, ...withMirror(RIGHT_HOLDS, flipHold) };

const REST: Beat = { at: 1.05, pose: 'dur', snap: 3.6 };
const SIDED: Readonly<Record<string, readonly Beat[]>> = {
  fist: [{ at: -9, pose: 'vur_kur', snap: 5 }, { at: -0.19, pose: 'vur_in', snap: 19 }, REST],
  fist2: [{ at: -9, pose: 'vur_kur', snap: 8 }, { at: -0.18, pose: 'vur_in', snap: 20 }, REST],
  sweep: [{ at: -9, pose: 'tara_kur', snap: 5 }, { at: -0.12, pose: 'tara_vur', snap: 9 }, { ...REST, at: 0.8 }],
  backhand: [{ at: -9, pose: 'tara_kur', snap: 8 }, { at: -0.12, pose: 'tara_vur', snap: 10 }, { ...REST, at: 0.8 }],
  throw: [{ at: -9, pose: 'sok', snap: 6.5 }, { at: -0.85, pose: 'at_kur', snap: 6.5 }, { at: -0.13, pose: 'at_vur', snap: 17 }, { ...REST, at: 0.7 }],
  swat: [{ at: -9, pose: 'cal_kur', snap: 7 }, { at: -0.18, pose: 'cal_vur', snap: 17 }, { ...REST, at: 0.6 }],
  stomp: [{ at: -9, pose: 'bas_kur', snap: 5.5 }, { at: -0.13, pose: 'bas_vur', snap: 22 }, { ...REST, at: 0.8 }],
  charge: [{ at: -9, pose: 'kos_kur', snap: 5 }, { at: -0.1, pose: 'kos', snap: 11 }, { ...REST, at: 1 }],
};
export const BEATS: Readonly<Record<string, readonly Beat[]>> = {
  ...withMirror(SIDED, (beats) => beats.map((b) => (b.pose === 'dur' ? b : { ...b, pose: b.pose + MIRROR }))),
  idle: [{ at: 0, pose: 'dur', snap: 3.8 }],
  uyku: [{ at: 0, pose: 'uyku', snap: 3 }],
  rise: [{ at: -9, pose: 'uyku', snap: 3 }, { at: -1.7, pose: 'cok', snap: 3.4 }, { at: -0.95, pose: 'dur', snap: 4 }, { at: -0.3, pose: 'bogur', snap: 7 }, { at: 0.75, pose: 'dur', snap: 4 }],
  clap: [{ at: -9, pose: 'cift_kur', snap: 5.5 }, { at: -0.18, pose: 'cift_in', snap: 21 }, { ...REST, at: 1.2 }],
  toll: [{ at: -9, pose: 'can_kur', snap: 5 }, { at: -0.12, pose: 'can_vur', snap: 15 }, { at: 0.3, pose: 'can_kur', snap: 9 }, { at: 0.5, pose: 'can_vur', snap: 15 }, { at: 0.95, pose: 'can_kur', snap: 9 }, { at: 1.12, pose: 'can_vur', snap: 15 }, { ...REST, at: 1.7 }],
  beam: [{ at: -9, pose: 'isin_kur', snap: 4.6 }, { at: -0.12, pose: 'isin', snap: 12 }, { ...REST, at: 1.9 }],
  hail: [{ at: -9, pose: 'sav', snap: 5 }, { at: 0, pose: 'can_vur', snap: 9 }, { ...REST, at: 1.6 }],
  grind: [{ at: -9, pose: 'cift_kur', snap: 5 }, { at: -0.15, pose: 'bas_vur', snap: 14 }, { at: 0.5, pose: 'sav', snap: 5 }, { ...REST, at: 2 }],
  stagger: [{ at: 0, pose: 'cok', snap: 7 }],
  phase: [{ at: 0, pose: 'cok', snap: 9 }, { at: 0.65, pose: 'bogur', snap: 7 }, { at: 1.95, pose: 'dur', snap: 6 }],
  calm: [{ at: 0, pose: 'cok', snap: 4 }, { at: 1.4, pose: 'uyu', snap: 2 }],
};
