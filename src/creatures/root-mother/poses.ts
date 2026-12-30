import type { Beat, Pose } from '../koruyucu/rig';
import type { Grip, Hold } from './arms';

type Vec = readonly [number, number, number];
/** Sol elin hamlesi, sağınkinin aynasıdır; adı bununla biter. */
export const MIRROR = '_ters';
/** Adı tek yazılan çift kemikler; aynada değişmez. */
const PAIRED = new Set(['kaburga', 'kol']);

const OPEN: Vec = [0, -1.55, 0], AJAR: Vec = [0, -0.25, 0];

/** Sağ el vururken gövde. Baş her pozda oyuncuya döner; yüz okunur kalsın. */
const RIGHT: Readonly<Record<string, Pose>> = {
  vur_kur: { kok: [0.04, -0.1, 0.1], bel: [0.05, -0.12, 0], gogus: [0.08, -0.2, -0.14], boyun: [-0.16, 0.14, 0], bas: [-0.12, 0.16, 0.12] },
  vur_in: { kok: [-0.17, 0.08, -0.7], bel: [-0.16, 0.2, 0.05], gogus: [-0.2, 0.42, 0.1], boyun: [0.12, -0.28, 0], bas: [0.12, -0.3, -0.1], cene: [-0.16, 0, 0] },
  tara_kur: { kok: [-0.06, -0.12, -0.5], bel: [-0.08, -0.22, 0], gogus: [-0.08, -0.32, -0.12], boyun: [0, 0.24, 0], bas: [0.1, 0.28, 0.14] },
  tara_vur: { kok: [-0.12, 0.12, -0.7], bel: [-0.1, 0.26, 0], gogus: [-0.12, 0.38, 0.1], boyun: [0.05, -0.26, 0], bas: [0.1, -0.3, -0.1], cene: [-0.12, 0, 0] },
  kafes_kur: { kok: [-0.05, 0.03, -0.2], bel: [0, 0.12, 0], gogus: [0, 0.25, 0], boyun: [-0.05, -0.15, 0], bas: [-0.05, -0.2, 0.16] },
};
const BOTH: Readonly<Record<string, Pose>> = {
  dur: { kok: [-0.05, 0, -0.2], gogus: [-0.06, 0, 0], boyun: [0.05, 0, 0], bas: [-0.02, 0, 0] },
  cift_kur: { kok: [0.1, 0, 0.3], bel: [0.12, 0, 0], gogus: [0.18, 0, 0], boyun: [-0.22, 0, 0], bas: [-0.2, 0, 0], cene: [-0.1, 0, 0] },
  cift_in: { kok: [-0.26, 0, -1], bel: [-0.2, 0, 0], gogus: [-0.24, 0, 0], boyun: [0.3, 0, 0], bas: [0.3, 0, 0], cene: [-0.3, 0, 0] },
  kok_kur: { kok: [0.02, 0, 0], gogus: [0.12, 0, 0], boyun: [-0.1, 0, 0], bas: [-0.05, 0, 0] },
  kok_dal: { kok: [-0.24, 0, -1.1], bel: [-0.16, 0, 0], gogus: [-0.18, 0, 0], boyun: [0.26, 0, 0], bas: [0.3, 0, 0] },
  at_kur: { kok: [0.08, 0, 0.2], bel: [0.08, 0, 0], gogus: [0.2, 0, 0], boyun: [-0.05, 0, 0], bas: [0.02, 0, 0] },
  at_vur: { kok: [-0.16, 0, -0.5], bel: [-0.12, 0, 0], gogus: [-0.18, 0, 0], boyun: [0.15, 0, 0], bas: [0.15, 0, 0], cene: [-0.2, 0, 0] },
  yakala_kur: { kok: [0.06, 0, 0], gogus: [0.16, 0, 0], boyun: [0.12, 0, 0], bas: [0.18, 0, 0] },
  yakala_vur: { kok: [0.1, 0, 0.5], bel: [0.08, 0, 0], gogus: [0.18, 0, 0], boyun: [0.18, 0, 0], bas: [0.22, 0, 0], cene: [-0.25, 0, 0] },
  nefes_kur: { kok: [0.1, 0, 0.3], bel: [0.1, 0, 0], gogus: [0.24, 0, 0], boyun: [0.16, 0, 0], bas: [0.12, 0, 0], kaburga: AJAR },
  nefes_ver: { kok: [-0.24, 0, -0.9], bel: [-0.24, 0, 0], gogus: [-0.26, 0, 0], boyun: [0.14, 0, 0], bas: [0.24, 0, 0], cene: [-0.55, 0, 0] },
  /** Duruşu kırılınca: eller yere, baş göğse düşer, göğüs açılır. */
  cok: { kok: [-0.08, 0, -1.15], bel: [-0.05, 0, 0], gogus: [0.06, 0, 0], boyun: [-0.2, 0, 0], bas: [-0.2, 0, 0.1], kaburga: OPEN },
  bogur: { kok: [0.12, 0, 0.5], bel: [0.12, 0, 0], gogus: [0.24, 0, 0], boyun: [0.1, 0, 0], bas: [0.16, 0, 0], cene: [-0.6, 0, 0], kaburga: AJAR },
  uyu: { kok: [-0.06, 0, -1], bel: [-0.06, 0, 0], gogus: [-0.06, 0, 0], boyun: [-0.3, 0, 0.06], bas: [-0.34, 0.1, 0.16], kaburga: AJAR },
};

const LOW: Grip = { at: [4.6, 3, -5.2], to: [0.3, -0.5, -0.8], grip: 0.3 };
const REST: Grip = { at: [8.2, 4.4, -4.6], to: [0, -0.35, -0.95], grip: 0.3 };
const LEAN: Grip = { at: [7.6, 1.5, -4.4], to: [0.25, -0.35, -0.9], grip: 0.05 };
/** Vuran el hedefe `reach` ile gider; buradaki yer yalnız boştaykendir. İkililer [sol, sağ]. */
const RIGHT_HANDS: Readonly<Record<string, Hold>> = {
  vur_kur: { up: [{ at: [-7.6, 2, -5], to: [-0.2, -0.35, -0.9] }, { at: [8.2, 15.6, -4.6], to: [-0.25, 0.75, -0.6], grip: 0.05 }] },
  vur_in: { up: [{ at: [-8.4, 3.2, -2.6], to: [-0.3, -0.3, -0.9] }, { at: [4, 1.3, -10], to: [0, -0.12, -1], grip: 0.02 }] },
  tara_kur: { up: [{ at: [-6.6, 5.4, -4.4], to: [0.2, 0.2, -0.95], grip: 0.4 }, { at: [12.6, 5.2, 0.5], to: [0.75, 0.1, -0.65], grip: 0 }] },
  tara_vur: { up: [{ at: [-8.6, 5, -2.4], to: [-0.3, 0, -0.9], grip: 0.3 }, { at: [-6, 1.2, -9], to: [-0.8, -0.1, -0.6], grip: 0.05 }] },
  kafes_kur: { up: [LEFT(REST), { at: [4.4, 8.6, -9.6], to: [0, 0.75, -0.65], grip: 0.1 }] },
  kafes_vur: { up: [LEFT(REST), { at: [3.6, 6.6, -9.4], to: [0, 0.7, -0.7], grip: 1 }] },
};
const BOTH_HANDS: Readonly<Record<string, Hold>> = {
  dur: { up: REST, low: LOW },
  cift_kur: { up: { at: [6.4, 16.2, -3.6], to: [-0.4, 0.75, -0.5], grip: 0.05 }, low: { at: [6.6, 5.4, -4], to: [0.5, 0.5, -0.7], grip: 0.1 } },
  cift_in: { up: { at: [1.8, 1.3, -10], to: [-0.15, -0.15, -1], grip: 0.05 } },
  kok_kur: { up: { at: [6.4, 11.5, -6], to: [0, -0.85, -0.5], grip: 0.35 }, low: { at: [5, 6, -5.4], to: [0.1, -0.9, -0.4], grip: 0.3 } },
  kok_dal: { up: { at: [4.6, 0.7, -7.4], to: [0.1, -0.95, -0.35], grip: 0 }, low: { at: [3.6, 0.8, -5], to: [0.2, -0.95, -0.2] } },
  at_kur: { up: { at: [10.4, 13, 0.4], to: [0.45, 0.8, -0.3], grip: 0.5 }, low: { at: [7.4, 7.4, -1.6], to: [0.6, 0.6, -0.5], grip: 0.5 } },
  at_vur: { up: { at: [5.4, 7, -10.6], to: [0, -0.05, -1], grip: 0 }, low: { at: [4.2, 4.6, -8], to: [0.1, 0, -1] } },
  yakala_kur: { up: { at: [8.8, 10.6, -7], to: [-0.2, 0.5, -0.85], grip: 0 } },
  yakala_vur: { up: { at: [1.8, 13, -9], to: [-0.45, 0.55, -0.7], grip: 0.65 } },
  nefes_kur: { up: { at: [8.4, 5.6, -3], to: [0.4, -0.2, -0.9], grip: 0.6 } },
  nefes_ver: { up: { at: [7.4, 1.5, -6.2], to: [0.2, -0.3, -0.95], grip: 0.1 } },
  cok: { up: { ...LEAN, at: [7.9, 1.35, -5.2] }, low: { at: [5.4, 1.2, -5.6], to: [0.3, -0.4, -0.9], grip: 0.2 } },
  bogur: { up: { at: [10.8, 14.6, -1.6], to: [0.45, 0.75, -0.5], grip: 0.45 }, low: { at: [7.6, 8, -4], to: [0.6, 0.4, -0.7], grip: 0.3 } },
  uyu: { up: { ...LEAN, at: [6.2, 1.3, -5.4], to: [-0.45, -0.25, -0.85], grip: 0.35 }, low: { at: [3, 2.6, -5.2], to: [-0.6, -0.1, -0.75], grip: 0.4 } },
};
function LEFT(g: Grip): Grip { return { ...g, at: [-g.at[0], g.at[1], g.at[2]], to: [-g.to[0], g.to[1], g.to[2]] }; }
const flipPose = (p: Pose): Pose => Object.fromEntries(Object.entries(p).map(([b, [x, y, z]]) => [b, PAIRED.has(b) ? [x, y, z] : b === 'kok' ? [x, -y, z] : [x, -y, -z]]));
const flipHold = ({ up, low }: Hold): Hold => ({ up: 'to' in up ? up : [LEFT(up[1]), LEFT(up[0])], ...(low ? { low } : {}) });
const withMirror = <V>(all: Readonly<Record<string, V>>, flip: (v: V) => V): Record<string, V> => ({ ...all, ...Object.fromEntries(Object.entries(all).map(([k, v]) => [k + MIRROR, flip(v)])) });

export const POSES: Readonly<Record<string, Pose>> = { ...BOTH, ...withMirror({ ...RIGHT, kafes_vur: RIGHT.kafes_kur! }, flipPose) };
export const HANDS: Readonly<Record<string, Hold>> = { ...BOTH_HANDS, ...withMirror(RIGHT_HANDS, flipHold) };

const SIDED: Readonly<Record<string, readonly Beat[]>> = {
  slam: [{ at: -9, pose: 'vur_kur', snap: 5.5 }, { at: -0.2, pose: 'vur_in', snap: 19 }, { at: 0.95, pose: 'dur', snap: 4 }],
  slam2: [{ at: -9, pose: 'vur_kur', snap: 9 }, { at: -0.19, pose: 'vur_in', snap: 20 }, { at: 0.95, pose: 'dur', snap: 4 }],
  sweep: [{ at: -9, pose: 'tara_kur', snap: 6 }, { at: -0.12, pose: 'tara_vur', snap: 9 }, { at: 0.85, pose: 'dur', snap: 4 }],
  sweep2: [{ at: -9, pose: 'tara_kur', snap: 9 }, { at: -0.12, pose: 'tara_vur', snap: 10 }, { at: 0.8, pose: 'dur', snap: 4 }],
  cage: [{ at: -9, pose: 'kafes_kur', snap: 6 }, { at: -0.12, pose: 'kafes_vur', snap: 17 }, { at: 0.8, pose: 'dur', snap: 4 }],
};
export const BEATS: Readonly<Record<string, readonly Beat[]>> = {
  ...withMirror(SIDED, (beats) => beats.map((b) => (b.pose === 'dur' ? b : { ...b, pose: b.pose + MIRROR }))),
  idle: [{ at: 0, pose: 'dur', snap: 4 }],
  clap: [{ at: -9, pose: 'cift_kur', snap: 6 }, { at: -0.18, pose: 'cift_in', snap: 21 }, { at: 1.1, pose: 'dur', snap: 3.6 }],
  roots: [{ at: -9, pose: 'kok_kur', snap: 6 }, { at: -0.22, pose: 'kok_dal', snap: 17 }, { at: 1.3, pose: 'dur', snap: 4 }],
  throw: [{ at: -9, pose: 'at_kur', snap: 5 }, { at: -0.14, pose: 'at_vur', snap: 15 }, { at: 0.8, pose: 'dur', snap: 4 }],
  pluck: [{ at: -9, pose: 'yakala_kur', snap: 7 }, { at: -0.2, pose: 'yakala_vur', snap: 18 }, { at: 0.6, pose: 'dur', snap: 4 }],
  breath: [{ at: -9, pose: 'nefes_kur', snap: 4.5 }, { at: -0.18, pose: 'nefes_ver', snap: 11 }, { at: 1.5, pose: 'dur', snap: 4 }],
  maze: [{ at: -9, pose: 'kok_dal', snap: 8 }, { at: -0.15, pose: 'bogur', snap: 9 }, { at: 0.9, pose: 'dur', snap: 4 }],
  stagger: [{ at: 0, pose: 'cok', snap: 7 }],
  phase: [{ at: 0, pose: 'cok', snap: 8 }, { at: 0.5, pose: 'bogur', snap: 9 }, { at: 1.85, pose: 'kok_dal', snap: 16 }],
  calm: [{ at: 0, pose: 'cok', snap: 4 }, { at: 1.6, pose: 'uyu', snap: 2.2 }],
};
