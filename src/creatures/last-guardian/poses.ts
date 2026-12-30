import * as T from 'three';
import type { Beat, Pose } from '../koruyucu/rig';

type Vec = readonly [number, number, number];
/** Sol pençenin hamlesi sağınkinin aynasıdır; adı bununla biter. */
export const MIRROR = '_ters';

/** Zincirdeki kemiklerin dinlenme yönü: sağ kanat ve kuyruk. */
const REST: Readonly<Record<string, Vec>> = {
  kanat: [3.4, 3, 3.6], dirsek: [2, 6.1, -3.8], parmak0: [9.4, -14.3, 11.9], parmak1: [6.2, -15.6, 13.9], parmak2: [2.8, -15.1, 12.6], parmak3: [-0.4, -13.3, 10.2],
  kuyruk1: [-4.6, -3.2, 6.1], kuyruk2: [-8.8, -0.6, -1], kuyruk3: [-2.8, -0.4, -8.4],
};
const FINGERS = ['parmak0', 'parmak1', 'parmak2', 'parmak3'] as const, TAIL = ['kuyruk1', 'kuyruk2', 'kuyruk3'] as const;
const from = new T.Vector3(), to = new T.Vector3(), turn = new T.Quaternion(), inverse = new T.Quaternion(), euler = new T.Euler();
/** Kemiği `goal` yönüne çevirir; `world` ebeveynin dönüşüdür, kemiğinkiyle çarpılıp döner. */
function point(bone: string, goal: Vec, world: T.Quaternion): Vec {
  from.set(...REST[bone]!).normalize();
  to.set(...goal).normalize().applyQuaternion(inverse.copy(world).invert());
  turn.setFromUnitVectors(from, to);
  world.multiply(turn);
  euler.setFromQuaternion(turn, 'YXZ');
  return [euler.x, euler.y, euler.z];
}
/** Kanat: omuz, ön kol ve dört parmağın gövdeye göre yönü. */
function wing(kanat: Vec, dirsek: Vec, ...parmak: Vec[]): Pose {
  const world = new T.Quaternion(), out: Record<string, Vec> = { kanat: point('kanat', kanat, world), dirsek: point('dirsek', dirsek, world) };
  parmak.forEach((goal, i) => { out[FINGERS[i]!] = point(FINGERS[i]!, goal, world.clone()); });
  return out;
}
/** Kuyruk: üç boğumun gövdeye göre yönü. */
function tail(...goals: Vec[]): Pose {
  const world = new T.Quaternion();
  return Object.fromEntries(goals.map((goal, i) => [TAIL[i]!, point(TAIL[i]!, goal, world)]));
}

const FOLDED = wing([3.6, 3.4, 2.6], [3, 5.6, -2.2], [13, -10, 8], [10, -14, 11], [6, -15, 12], [2, -14, 10]);
const OPEN = wing([4.6, 2.6, 1.6], [4.6, 4.4, -1.6], [17, -5, 4], [14, -11, 8], [9, -14, 10], [4, -13.5, 9]);
const HIGH = wing([3, 5, 1], [3, 6.5, -1], [13, 12, 6], [15, 3, 9], [13, -5, 11], [7, -10, 11]);
const LOW = wing([5.2, -0.4, 0.5], [6.4, -1, -2], [13, -14, -2], [11, -15, 3], [7, -14, 7], [3, -12, 9]);
const GLIDE = wing([5, 1.5, 0.8], [6, 2.5, -2.5], [18, -1, 5], [15, -3, 11], [10, -4, 15], [5, -5, 15]);
const TUCK = wing([2.5, 2.5, 4.5], [2.5, 1.5, 5], [6, 1, 17], [5, -1, 17], [4, -2.5, 16], [3, -4, 13]);
const DRAPE = wing([3.4, 4.6, 2], [2.8, 6.4, -1], [10, -15, 5], [9, -16, 8], [6, -15, 11], [2, -14, 10]);
const SLEEP = wing([1.9, 0.5, 4.6], [1, -0.2, -6], [1.35, -1.5, 14], [1.2, -1.75, 13], [1.05, -2, 12], [0.9, -2.3, 10]);

const REAR = tail([-1.5, -2.6, 6.5], [-4, -0.4, 7], [-6, 0.2, 4]), CURL = tail([-3.6, -2.7, 6.4], [-8, -0.4, 3.4], [-7, 0, -4]);
const STREAM = tail([-0.3, 0.6, 7], [-0.6, 1.2, 8], [-1, 1.6, 8]), LASH = tail([-5, -2.4, 4.2], [-8.6, -0.8, 2.6], [-8.6, -0.4, 1]), COCK = tail([5, -2.2, 5.4], [8, 0.6, 4.4], [8, 1.4, -1]);
/** Uçarken bacaklar gövdenin altına toplanır. */
const HANG: Pose = { kol: [-0.85, 0, 0.12], onkol: [1.15, 0, 0], pence: [-0.8, 0, 0], tirnak: [-0.5, 0, 0], but: [-0.7, 0, 0.1], diz: [-0.5, 0, 0], ayak: [-0.2, 0, 0] };
/** Göğüs plakaları iki yana döner. */
const RIBS: Vec = [0, 1.15, 0], AJAR: Vec = [0, 0.3, 0];

/** Sağ pençe vururken gövde. */
const RIGHT: Readonly<Record<string, Pose>> = {
  pence_kur: { ...OPEN, ...CURL, kok: [0.16, -0.12, 0.3], gogus: [0.12, -0.16, -0.16], boyun1: [0.12, 0.12, 0], boyun2: [-0.1, 0.1, 0], bas: [-0.24, 0.1, 0.1], cene: [-0.25, 0, 0], kol_p: [1.5, 0, 0.3], onkol_p: [0.55, 0, 0], pence_p: [-0.5, 0, 0], tirnak_p: [0.4, 0, 0] },
  pence_in: { ...HIGH, ...REAR, kok: [-0.13, 0.08, -1], gogus: [-0.16, 0.26, 0.14], boyun1: [0.02, -0.16, 0], boyun2: [0.02, -0.12, 0], boyun3: [-0.05, 0, 0], bas: [-0.06, -0.12, 0], cene: [-0.4, 0, 0], kol_p: [0.5, 0, 0] },
};
const BOTH: Readonly<Record<string, Pose>> = {
  dur: { ...FOLDED, ...CURL, boyun1: [-0.12, 0, 0], boyun2: [-0.06, 0, 0], bas: [0.02, 0, 0] },
  /** Şaha kalkar: ön pençeler ve göğüs göğe. */
  saha: { ...HIGH, ...REAR, kok: [0.5, 0, 0.7], gogus: [0.28, 0, 0], boyun1: [-0.1, 0, 0], boyun2: [-0.32, 0, 0], boyun3: [-0.3, 0, 0], bas: [-0.35, 0, 0], cene: [-0.45, 0, 0], kol: [1.25, 0, 0.35], onkol: [0.5, 0, 0], pence: [-0.5, 0, 0], tirnak: [0.5, 0, 0] },
  yiksil: { ...LOW, ...REAR, kok: [-0.2, 0, -1.5], gogus: [-0.2, 0, 0], boyun1: [-0.35, 0, 0], boyun2: [-0.1, 0, 0], boyun3: [0.15, 0, 0], bas: [0.2, 0, 0], cene: [-0.6, 0, 0], kol: [0.5, 0, 0] },
  kuyruk_kur: { ...OPEN, ...COCK, kok: [-0.05, 0.1, -0.6], gogus: [0, 0.3, 0], boyun1: [-0.1, 0.3, 0], boyun2: [0, 0.3, 0], bas: [0, 0.4, 0] },
  kuyruk_vur: { ...GLIDE, ...LASH, kok: [-0.08, -0.12, -0.9], gogus: [0, -0.2, 0], boyun1: [-0.4, -0.2, 0], boyun2: [-0.1, -0.2, 0], bas: [0.2, -0.2, 0], cene: [-0.3, 0, 0] },
  nefes_kur: { ...OPEN, ...CURL, kok: [0.12, 0, 0.3], gogus: [0.2, 0, 0], boyun1: [0.24, 0, 0], boyun2: [0.12, 0, 0], boyun3: [-0.4, 0, 0], bas: [-0.55, 0, 0], cene: [-0.2, 0, 0], kaburga: AJAR },
  nefes_ver: { ...HIGH, ...REAR, kok: [-0.1, 0, -0.9], gogus: [-0.12, 0, 0], boyun1: [-0.5, 0, 0], boyun2: [-0.32, 0, 0], boyun3: [0.02, 0, 0], bas: [0.42, 0, 0], cene: [-0.75, 0, 0] },
  ucus: { ...HANG, ...GLIDE, ...STREAM, kok: [0.12, 0, 0], boyun1: [-0.5, 0, 0], boyun2: [-0.3, 0, 0], boyun3: [0.05, 0, 0], bas: [0.45, 0, 0] },
  yuksel: { ...HANG, ...HIGH, ...STREAM, kok: [0.4, 0, 0], gogus: [0.1, 0, 0], boyun1: [-0.4, 0, 0], boyun2: [-0.35, 0, 0], bas: [-0.05, 0, 0], cene: [-0.4, 0, 0] },
  sar: { ...HANG, ...TUCK, ...STREAM, kok: [-0.12, 0, 0], boyun1: [-0.75, 0, 0], boyun2: [-0.45, 0, 0], boyun3: [-0.1, 0, 0], bas: [0.72, 0, 0], cene: [-0.6, 0, 0] },
  uctan: { ...HANG, ...GLIDE, ...STREAM, kok: [-0.05, 0, 0], boyun1: [-0.7, 0, 0], boyun2: [-0.45, 0, 0], boyun3: [-0.1, 0, 0], bas: [0.5, 0, 0], cene: [-0.85, 0, 0] },
  /** Göğe kükrer: şimşeği ya da oku çağırır. */
  cagir: { ...HIGH, ...CURL, kok: [0.2, 0, 0.5], gogus: [0.24, 0, 0], boyun1: [0.2, 0, 0], boyun2: [0.1, 0, 0], boyun3: [0, 0, 0], bas: [0.32, 0, 0], cene: [-0.8, 0, 0], kaburga: AJAR },
  indir: { ...LOW, ...REAR, kok: [-0.1, 0, -0.7], gogus: [-0.1, 0, 0], boyun1: [-0.4, 0, 0], boyun2: [-0.2, 0, 0], bas: [0.1, 0, 0], cene: [-0.35, 0, 0] },
  tukur_kur: { ...OPEN, ...CURL, kok: [0.1, 0, 0.2], gogus: [0.16, 0, 0], boyun1: [0.3, 0, 0], boyun2: [0.2, 0, 0], boyun3: [-0.3, 0, 0], bas: [-0.6, 0, 0], cene: [-0.12, 0, 0] },
  tukur_at: { ...GLIDE, ...REAR, kok: [-0.08, 0, -0.4], gogus: [-0.08, 0, 0], boyun1: [-0.45, 0, 0], boyun2: [-0.24, 0, 0], bas: [0.45, 0, 0], cene: [-0.85, 0, 0] },
  /** Taçlı duruş: dimdik boyun, omuzdan dökülen pelerin gibi kanat. */
  tac: { ...DRAPE, ...CURL, kok: [0.12, 0, 0.3], gogus: [0.12, 0, 0], boyun1: [0.04, 0, 0], boyun2: [-0.1, 0, 0], boyun3: [-0.26, 0, 0], bas: [-0.22, 0, 0] },
  ac: { ...HIGH, ...REAR, kok: [0.3, 0, 0.7], gogus: [0.34, 0, 0], boyun1: [0.16, 0, 0], boyun2: [0.06, 0, 0], boyun3: [-0.2, 0, 0], bas: [-0.1, 0, 0], cene: [-0.7, 0, 0], kaburga: RIBS },
  /** Duruşu kırılınca: çene yerde, kanatlar serili, göğüs açık. */
  cok: { ...LOW, ...CURL, kok: [-0.03, 0.06, -1.6], gogus: [0.05, 0, 0.06], boyun1: [-0.72, 0.16, 0], boyun2: [-0.5, 0.2, 0], boyun3: [-0.3, 0.1, 0], bas: [0.62, 0.1, 0.16], cene: [-0.3, 0, 0], kaburga: RIBS },
  uyu: { ...SLEEP, kok: [0, 0, -3.4], gogus: [-0.157, -0.262, 0.037], boyun1: [-0.828, -0.108, 0.256], boyun2: [-1.018, -0.647, 0.235], boyun3: [-1.081, -1.008, 0.136], bas: [-1.469, -0.861, 0.745] },
};
const flipName = (bone: string): string => (bone.endsWith('_p') ? `${bone.slice(0, -2)}_n` : bone.endsWith('_n') ? `${bone.slice(0, -2)}_p` : bone);
const CENTER = new Set(['gogus', 'boyun1', 'boyun2', 'boyun3', 'bas', 'cene']);
const flip = (p: Pose): Pose => Object.fromEntries(Object.entries(p).map(([b, [x, y, z]]) => [flipName(b), b === 'kok' ? [x, -y, z] : CENTER.has(b) ? [x, -y, -z] : [x, y, z]]));
export const POSES: Readonly<Record<string, Pose>> = { ...BOTH, ...RIGHT, ...Object.fromEntries(Object.entries(RIGHT).map(([k, p]) => [k + MIRROR, flip(p)])) };

const CLAW = (wind: number): Beat[] => [{ at: -9, pose: 'pence_kur', snap: wind }, { at: -0.18, pose: 'pence_in', snap: 17 }, { at: 0.75, pose: 'dur', snap: 3.6 }];
const mirrored = (beats: Beat[]): Beat[] => beats.map((b) => (b.pose + MIRROR in POSES ? { ...b, pose: b.pose + MIRROR } : b));
export const BEATS: Readonly<Record<string, readonly Beat[]>> = {
  idle: [{ at: 0, pose: 'dur', snap: 3.4 }],
  taht: [{ at: 0, pose: 'tac', snap: 3 }],
  fly: [{ at: 0, pose: 'ucus', snap: 3.4 }],
  claw: CLAW(5), [`claw${MIRROR}`]: mirrored(CLAW(5)), claw2: CLAW(7.5), [`claw2${MIRROR}`]: mirrored(CLAW(7.5)),
  stomp: [{ at: -9, pose: 'saha', snap: 4.6 }, { at: -0.22, pose: 'yiksil', snap: 15 }, { at: 1.1, pose: 'dur', snap: 3.2 }],
  tail: [{ at: -9, pose: 'kuyruk_kur', snap: 5 }, { at: -0.22, pose: 'kuyruk_vur', snap: 11 }, { at: 0.7, pose: 'dur', snap: 3.6 }],
  breath: [{ at: -9, pose: 'nefes_kur', snap: 4 }, { at: -0.16, pose: 'nefes_ver', snap: 10 }, { at: 1.75, pose: 'dur', snap: 3.4 }],
  swoop: [{ at: -9, pose: 'yuksel', snap: 4.6 }, { at: -0.75, pose: 'sar', snap: 8 }, { at: -0.32, pose: 'uctan', snap: 9 }, { at: 0.5, pose: 'yuksel', snap: 5 }],
  ring: [{ at: -9, pose: 'yuksel', snap: 4 }, { at: -0.5, pose: 'uctan', snap: 9 }, { at: 0.8, pose: 'ucus', snap: 4 }],
  thunder: [{ at: -9, pose: 'cagir', snap: 4.4 }, { at: 0, pose: 'indir', snap: 13 }, { at: 1.1, pose: 'dur', snap: 3.4 }],
  arrows: [{ at: -9, pose: 'cagir', snap: 4.4 }, { at: 0, pose: 'indir', snap: 10 }, { at: 1.2, pose: 'tac', snap: 3.2 }],
  comets: [{ at: -9, pose: 'tukur_kur', snap: 5 }, { at: -0.1, pose: 'tukur_at', snap: 16 }, { at: 0.24, pose: 'tukur_kur', snap: 15 }, { at: 0.42, pose: 'tukur_at', snap: 16 }, { at: 0.72, pose: 'tukur_kur', snap: 15 }, { at: 0.9, pose: 'tukur_at', snap: 16 }, { at: 1.3, pose: 'dur', snap: 3.4 }],
  meteor: [{ at: -9, pose: 'saha', snap: 3.4 }, { at: -0.15, pose: 'indir', snap: 11 }, { at: 1.2, pose: 'tac', snap: 3.2 }],
  nova: [{ at: -9, pose: 'ac', snap: 3.6 }, { at: -0.1, pose: 'yiksil', snap: 13 }, { at: 1.2, pose: 'tac', snap: 3 }],
  phase: [{ at: 0, pose: 'cok', snap: 7 }, { at: 0.55, pose: 'ac', snap: 6 }, { at: 1.95, pose: 'indir', snap: 11 }],
  stagger: [{ at: 0, pose: 'cok', snap: 6 }],
  calm: [{ at: 0, pose: 'cok', snap: 3.4 }, { at: 1.6, pose: 'uyu', snap: 1.9 }],
};
