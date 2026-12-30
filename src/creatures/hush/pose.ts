/** Suskun'un duruşu, saf: durum ve süreden kemik açıları. Baş -z'ye bakar; artı x dönüşü öne kaldırır, eksi x öne eğer. */
export type HushState = 'idle' | 'chase' | 'gather' | 'rest';
export const JOINTS = ['kok', 'bel', 'gogus', 'bas', 'kol_l', 'onkol_l', 'el_l', 'uyluk_l', 'baldir_l', 'ayak_l', 'kol_r', 'onkol_r', 'el_r', 'uyluk_r', 'baldir_r', 'ayak_r'] as const;
export type Joint = (typeof JOINTS)[number];
export type Pose = Record<Joint, [x: number, y: number, z: number]> & { /** Yerden yükselme, m. */ rise: number };

export const smooth = (a: number, b: number, v: number): number => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Saldırının açılışı ve ardından çöküşü; sersemlemenin süresi, sn. */
export const OPEN = 0.5, SAG = 0.9, STAGGER = 0.75;
/** Kâğıtların uçtuğu ve yeniden sarıldığı an, saldırıdan sonra sn. */
export const FLIES = 0.6, WRAPS = 0.62, WRAPPED = 1.65;

export interface Mood { state: HushState; /** Durumun yaşı, sn. */ age: number; gather: number; /** Son dinlenmeye saldırarak mı girdi. */ struck: boolean; /** Yürüyüş hızı 0..1. */ pace: number; hurt: number; parted: number }

const { sin } = Math;
const blank = (): Pose => Object.assign(Object.fromEntries(JOINTS.map((j) => [j, [0, 0, 0]])) as unknown as Pose, { rise: 0 });
export const makePose = blank;

/** Hedef duruşu `out`a yazar; yumuşatmayı çağıran yapar. */
export function poseAt(out: Pose, m: Mood, t: number): Pose {
  const set = (j: Joint, x: number, y = 0, z = 0): void => { const v = out[j]; v[0] = x; v[1] = y; v[2] = z; };
  const breath = sin(t * 1.5), slow = sin(t * 0.7 + 1), go = m.pace, hit = m.hurt;
  out.rise = 0;
  set('kok', -0.03 - 0.2 * go, 0.05 * slow, 0.02 * breath); set('bel', -0.02 - 0.08 * go, 0.04 * slow, 0); set('gogus', 0.02 * breath - 0.03 + 0.05 * go, 0, 0.02 * slow); set('bas', -0.12 + 0.2 * go + 0.03 * slow, 0.09 * sin(t * 0.43), 0.05 * slow);
  for (const [d, s] of [['l', -1], ['r', 1]] as const) {
    set(`kol_${d}`, 0.05 * sin(t * 0.9 + s) - 0.42 * go, 0, s * (0.06 + 0.03 * breath + 0.12 * go)); set(`onkol_${d}`, 0.16 + 0.05 * sin(t * 0.8 - s) + 0.1 * go, 0, 0); set(`el_${d}`, 0.1 + 0.08 * sin(t * 1.2 + s * 2) - 0.3 * go, 0, 0);
    set(`uyluk_${d}`, 0.03 * sin(t * 0.9 + s) - (0.16 + s * 0.05) * go, 0, 0); set(`baldir_${d}`, -0.05 - 0.03 * sin(t * 0.9 + s) - (0.3 + 0.12 * s) * go, 0, 0);
  }
  if (m.state === 'gather') {
    // Kollar göğse kapanır, gövde kıvrılır ve yükselir; son anda geriye gerilir.
    const k = smooth(0, 0.5, m.gather), draw = smooth(0.8, 1, m.gather), shake = 0.02 * sin(t * 34) * k;
    out.rise += 0.2 * k + 0.05 * draw; set('kok', 0.04 * k + 0.1 * draw, 0, shake); set('bel', -0.2 * k + 0.32 * draw, 0, 0); set('gogus', -0.28 * k + 0.44 * draw, 0, shake); set('bas', -0.42 * k + 0.62 * draw, 0, 0);
    for (const [d, s] of [['l', -1], ['r', 1]] as const) { set(`kol_${d}`, 0.42 * k - 0.3 * draw, 0, s * (0.72 * k + 0.2 * draw)); set(`onkol_${d}`, 1.05 * k - 0.3 * draw, 0, -s * (1.62 * k - 0.35 * draw)); set(`el_${d}`, 0.25 * k, 0, -s * 0.35 * k); set(`uyluk_${d}`, (0.35 + 0.1 * s) * k - 0.4 * draw, 0, 0); set(`baldir_${d}`, -0.75 * k + 0.2 * draw, 0, 0); }
  } else if (m.state === 'rest' && m.struck) {
    // Açılış: kollar iki yana savrulur, sonra bütün beden sarkar.
    const open = 1 - smooth(OPEN * 0.55, OPEN + SAG * 0.4, m.age), sag = smooth(OPEN, OPEN + SAG, m.age) * (1 - smooth(1.35, 1.75, m.age));
    out.rise += 0.12 * open - 0.05 * sag; set('kok', -0.1 * open - 0.1 * sag, 0, 0); set('bel', -0.12 * open - 0.24 * sag, 0, 0); set('gogus', 0.24 * open - 0.34 * sag, 0, 0.03 * slow); set('bas', 0.2 * open - 0.5 * sag, 0, 0.12 * sag);
    for (const [d, s] of [['l', -1], ['r', 1]] as const) { set(`kol_${d}`, 0.3 * open + 0.42 * sag, 0, s * (1.35 * open + 0.03)); set(`onkol_${d}`, 0.12 * open + 0.12 * sag, 0, s * 0.2 * open); set(`el_${d}`, -0.35 * open + 0.4 * sag, 0, 0); set(`uyluk_${d}`, -0.25 * open + 0.16 * sag, 0, s * 0.08 * open); set(`baldir_${d}`, -0.2 * open - 0.4 * sag, 0, 0); }
  } else if (m.state === 'rest') {
    const k = 1 - smooth(STAGGER, STAGGER + 0.7, m.age), reel = sin(m.age * 13) * Math.exp(-m.age * 3);
    out.rise -= 0.05 * k; set('kok', 0.16 * k + 0.1 * reel, 0, 0.16 * reel); set('bel', 0.2 * k, 0.3 * reel, 0.08 * k); set('gogus', 0.22 * k, 0.24 * reel, 0.1 * k); set('bas', 0.3 * k - 0.4 * smooth(0.3, 0.8, m.age) * k, 0, -0.3 * k);
    for (const [d, s] of [['l', -1], ['r', 1]] as const) { set(`kol_${d}`, 0.7 * k + 0.3 * s * reel, 0, s * 0.55 * k); set(`onkol_${d}`, 0.7 * k, 0, 0); set(`uyluk_${d}`, 0.24 * s * k, 0, 0); set(`baldir_${d}`, -0.4 * k, 0, 0); }
  }
  const { kok, gogus, bas } = out; kok[0] += 0.12 * hit; gogus[0] += 0.2 * hit; gogus[1] += 0.25 * hit; bas[0] += 0.25 * hit; bas[2] -= 0.2 * hit;
  if (m.parted > 0) { const k = smooth(0, 0.3, m.parted); gogus[0] = 0.35 * k; bas[0] = 0.55 * k; for (const [d, s] of [['l', -1], ['r', 1]] as const) set(`kol_${d}`, 0.35 * k, 0, s * 0.75 * k); }
  return stand(out);
}

/** Uyluk ve baldır boyu, m; taban yere yakınken düz durur, bu yükselişte serbest kalır. */
const THIGH = 0.41, SHIN = 0.435, LIFT = 0.16, HANG = -0.35;
/** Bacaklar nasıl bükülürse bükülsün alçaktaki ayak yere değer; `rise` bunun üstüne eklenir. */
function stand(out: Pose): Pose {
  const free = smooth(0.02, LIFT, out.rise); let reach = 0;
  for (const d of ['l', 'r'] as const) {
    const thigh = out.kok[0] + out[`uyluk_${d}`][0], shin = thigh + out[`baldir_${d}`][0];
    reach = Math.max(reach, THIGH * Math.cos(thigh) + SHIN * Math.cos(shin)); out[`ayak_${d}`][0] = -shin * (1 - free) + HANG * free;
  }
  out.rise += reach - THIGH - SHIN; return out;
}
