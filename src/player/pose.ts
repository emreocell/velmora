import type { ActName, AnimName } from './anim';
import { clamp, lerp, smooth } from './maths';

/** Eklem açıları (radyan) ve kök kayması (metre). Öne eğilme, öne salınma, bükülme ve dışa açılma artıdır; dönüşte sol artı. */
export const JOINTS = [
  'rise', 'tuck', 'lean', 'sway', 'twist', 'chest', 'chestTwist', 'nod', 'turn', 'tilt',
  'armL', 'armLOut', 'elbowL', 'armR', 'armROut', 'elbowR',
  'legL', 'legLOut', 'kneeL', 'footL', 'legR', 'legROut', 'kneeR', 'footR',
] as const;
export type Joint = (typeof JOINTS)[number];
export type Pose = Record<Joint, number>;
export const blankPose = (): Pose => Object.fromEntries(JOINTS.map((j) => [j, 0])) as Pose;

export interface PoseFacts {
  time: number; /** Adım evresi, radyan; yol ile ilerler, ayak kaymaz. */ stride: number;
  speed: number; vy: number; /** Uçuş: -1..1 yatış, 0..1 hız. */ bank: number; rush: number; pitch: number;
  /** 0..1 yuvarlanma ilerlemesi, yoksa 0. */ tumble: number; hover: number;
}
type Draw = (p: Pose, f: PoseFacts, age: number) => void;
/** Üst beden hareketi koşarken ve uçarken yalnız bu eklemlere işler. */
const UPPER: ReadonlySet<Joint> = new Set<Joint>(['chest', 'chestTwist', 'nod', 'turn', 'armL', 'armLOut', 'elbowL', 'armR', 'armROut', 'elbowR']);
const { sin, cos, abs, max, PI } = Math;

const gait = (p: Pose, f: PoseFacts, reach: number, lift: number, arms: number): void => {
  const s = sin(f.stride), c = cos(f.stride);
  p.legL = s * reach + 0.08; p.legR = -s * reach + 0.08;
  // Diz, bacak öne gelirken kapanır; ayak yerde sürünmez.
  p.kneeL = 0.16 + lift * max(0, c) ** 1.4 + 0.12 * max(0, -s); p.kneeR = 0.16 + lift * max(0, -c) ** 1.4 + 0.12 * max(0, s);
  p.footL = -0.35 * max(0, s) + 0.55 * max(0, -s); p.footR = -0.35 * max(0, -s) + 0.55 * max(0, s);
  p.armL = -s * arms; p.armR = s * arms;
  p.twist = s * 0.12; p.chestTwist = -s * 0.26; p.turn = s * 0.12;
};

const DRAW: Record<AnimName | ActName, Draw> = {
  idle(p, f) {
    const breath = sin(f.time * 1.7);
    p.rise = -0.012 + breath * 0.006;
    p.lean = 0.02; p.chest = 0.03 + breath * 0.02; p.nod = -0.03 - breath * 0.015;
    p.sway = sin(f.time * 0.6) * 0.025; p.turn = sin(f.time * 0.43) * 0.22 * smooth(-0.2, 0.7, sin(f.time * 0.21)); p.tilt = sin(f.time * 0.37) * 0.05;
    p.armLOut = 0.2; p.armROut = 0.2; p.armL = 0.05 + breath * 0.02; p.elbowL = 0.28; p.armR = 0.42 + breath * 0.01; p.elbowR = 0.95;
    p.legLOut = 0.07; p.legROut = 0.07; p.legL = 0.05; p.legR = -0.04; p.kneeL = 0.08; p.kneeR = 0.06;
  },
  walk(p, f) {
    gait(p, f, 0.52, 0.72, 0.42);
    p.rise = -0.02 + abs(cos(f.stride)) * 0.03; p.lean = 0.06; p.chest = 0.04; p.nod = -0.05;
    p.armLOut = 0.16; p.armROut = 0.16; p.elbowL = 0.4; p.elbowR = 0.4; p.sway = cos(f.stride) * 0.04;
  },
  run(p, f) {
    gait(p, f, 0.92, 1.55, 0.85);
    p.rise = -0.05 + abs(cos(f.stride)) * 0.085; p.lean = 0.24; p.chest = 0.12; p.nod = -0.28;
    p.armLOut = 0.24; p.armROut = 0.24; p.elbowL = 1.25; p.elbowR = 1.25; p.sway = cos(f.stride) * 0.05; p.tilt = -p.sway * 0.8;
  },
  jump(p, _f, age) {
    const open = smooth(0, 0.22, age);
    p.rise = lerp(-0.12, 0.03, open); p.lean = 0.12; p.chest = lerp(0.3, -0.1, open); p.nod = -0.18;
    p.armL = lerp(-0.7, 1.9, open); p.armR = lerp(-0.7, 1.5, open); p.armLOut = 0.45; p.armROut = 0.5; p.elbowL = 0.5; p.elbowR = 0.6;
    p.legL = lerp(0.2, 1.15, open); p.kneeL = lerp(0.6, 1.5, open); p.legR = lerp(0.1, -0.35, open); p.kneeR = lerp(0.4, 0.55, open); p.footR = 0.6; p.footL = 0.25;
  },
  fall(p, f, age) {
    const flap = sin(f.time * 13) * 0.09 * smooth(0.25, 0.9, age);
    p.lean = 0.16; p.chest = -0.06; p.nod = 0.16;
    p.armL = 0.55; p.armR = 0.45; p.armLOut = 1.25 + flap; p.armROut = 1.25 - flap; p.elbowL = 0.5; p.elbowR = 0.5;
    p.legL = 0.62; p.kneeL = 0.95; p.legR = 0.12; p.kneeR = 0.5; p.footL = 0.3; p.footR = 0.4; p.legLOut = 0.1; p.legROut = 0.12;
  },
  land(p, f, age) {
    if (f.tumble > 0 && f.tumble < 1) {
      const ball = smooth(0, 0.18, f.tumble) * (1 - smooth(0.68, 1, f.tumble));
      p.tuck = f.tumble < 1 ? smooth(0.02, 0.86, f.tumble) * PI * 2 : 0;
      p.rise = -0.42 * ball - 0.08; p.lean = 0.35; p.chest = 0.85 * ball + 0.1; p.nod = 0.75 * ball;
      p.armL = 1.5 * ball + 0.3; p.armR = 1.6 * ball + 0.3; p.elbowL = p.elbowR = 1.5 * ball + 0.4; p.armLOut = p.armROut = 0.2;
      p.legL = 1.9 * ball + 0.35; p.legR = 1.75 * ball - 0.2; p.kneeL = 2.1 * ball + 0.35; p.kneeR = 2.15 * ball + 0.4;
      return;
    }
    const dip = 1 - smooth(0.04, 0.24, age);
    p.rise = -0.24 * dip; p.lean = 0.3 * dip + 0.05; p.chest = 0.28 * dip; p.nod = -0.2 * dip;
    p.armL = -0.5 * dip; p.armR = 0.7 * dip; p.armLOut = 0.35 + 0.5 * dip; p.armROut = 0.35 + 0.3 * dip; p.elbowL = p.elbowR = 0.5;
    p.legL = 1.0 * dip + 0.05; p.legR = 0.85 * dip; p.kneeL = 1.55 * dip + 0.1; p.kneeR = 1.6 * dip + 0.1; p.legLOut = p.legROut = 0.14; p.footL = p.footR = -0.5 * dip;
  },
  dash(p, _f, age) {
    const k = 1 - smooth(0.12, 0.3, age) * 0.4;
    p.rise = -0.13; p.lean = 0.72 * k; p.chest = 0.18; p.nod = -0.6 * k;
    p.armL = -1.25; p.armR = -1.05; p.armLOut = p.armROut = 0.32; p.elbowL = p.elbowR = 0.2;
    p.legL = 0.95; p.kneeL = 0.95; p.legR = -0.75; p.kneeR = 0.4; p.footR = 0.7;
  },
  ride(p, f, age) {
    const settle = smooth(0, 0.34, age), low = f.rush, drift = sin(f.time * 1.9) * 0.03 * f.hover;
    p.rise = 0.05 + drift; p.lean = lerp(0.12, 0.92, low) * settle; p.chest = lerp(0.12, 0.22, low); p.nod = -lerp(0.1, 0.92, low) - f.pitch * 0.25;
    p.turn = f.bank * 0.4; p.tilt = -f.bank * 0.3; p.chestTwist = f.bank * 0.16; p.sway = -f.bank * 0.12;
    p.armL = lerp(0.74, 1.2, low); p.armR = lerp(0.5, 0.95, low); p.armLOut = 0.06; p.armROut = 0.06; p.elbowL = lerp(0.4, 0.2, low); p.elbowR = lerp(0.62, 0.42, low);
    const trail = sin(f.time * 2.3) * 0.06;
    p.legL = lerp(0.62, 0.25, low) - p.lean * 0.4 + trail; p.legR = lerp(0.36, 0.02, low) - p.lean * 0.4 - trail;
    p.kneeL = lerp(1.05, 0.7, low); p.kneeR = lerp(1.3, 0.95, low); p.legLOut = 0.2; p.legROut = 0.2; p.footL = p.footR = 0.75;
  },
  down(p, f, age) {
    const k = smooth(0, 0.7, age), breath = sin(f.time * 2.6) * 0.02;
    p.rise = -0.36 * k; p.lean = 0.35 * k; p.chest = 0.45 * k + breath; p.nod = 0.6 * k;
    p.armL = 0.75 * k; p.armR = 0.95 * k; p.elbowL = 0.5; p.elbowR = 0.25; p.armLOut = p.armROut = 0.16;
    p.legL = 1.5 * k; p.kneeL = 1.65 * k; p.legR = 0.2 * k; p.kneeR = 1.9 * k; p.footR = 0.9 * k; p.legLOut = p.legROut = 0.1;
  },
  cast_light(p, f, age) {
    DRAW.idle(p, f, age);
    const wind = 1 - smooth(0, 0.1, age), out = smooth(0.05, 0.14, age) * (1 - smooth(0.24, 0.42, age));
    p.chestTwist = 0.5 * wind - 0.45 * out; p.lean = 0.16 * out; p.armR = lerp(0.4, 1.62, out); p.armROut = 0.1; p.elbowR = lerp(1.3, 0.12, out);
    p.armL = -0.45 * out; p.armLOut = 0.4; p.legL = 0.35 * out; p.kneeL = 0.35 * out; p.legR = -0.3 * out; p.rise = -0.05 * out;
  },
  cast_heavy(p, f, age) {
    DRAW.idle(p, f, age);
    const up = smooth(0, 0.4, age) * (1 - smooth(0.5, 0.62, age)), down = smooth(0.5, 0.62, age) * (1 - smooth(0.85, 1.15, age));
    p.armR = 0.3 + 2.5 * up + 0.9 * down; p.armL = 0.3 + 2.1 * up + 0.7 * down; p.armROut = 0.18; p.armLOut = 0.22; p.elbowR = 0.35; p.elbowL = 0.6;
    p.chest = -0.22 * up + 0.4 * down; p.nod = -0.4 * up + 0.1 * down; p.lean = 0.25 * down; p.rise = 0.02 * up - 0.16 * down;
    p.legL = 0.7 * down + 0.1; p.kneeL = 1.0 * down + 0.05; p.legR = -0.2 * down; p.kneeR = 0.7 * down + 0.05; p.legLOut = p.legROut = 0.16;
  },
  hit(p, _f, age) {
    const k = smooth(0, 0.05, age) * (1 - smooth(0.12, 0.34, age));
    p.lean = -0.35 * k; p.chest = 0.4 * k; p.nod = 0.35 * k; p.chestTwist = 0.4 * k; p.rise = -0.08 * k;
    p.armL = 0.6 * k; p.armR = -0.4 * k; p.armLOut = 0.3 + 0.6 * k; p.armROut = 0.3 + 0.5 * k; p.elbowL = p.elbowR = 0.7;
    p.legR = -0.4 * k; p.kneeR = 0.4 * k; p.legL = 0.25 * k; p.kneeL = 0.4 * k;
  },
  sword_1(p, _f, age) { slash(p, smooth(0.06, 0.2, age), 1); },
  sword_2(p, _f, age) { slash(p, smooth(0.05, 0.19, age), -1); },
  sword_3(p, _f, age) {
    const up = smooth(0, 0.16, age), down = smooth(0.17, 0.3, age);
    p.armR = lerp(lerp(0.6, 2.9, up), 0.55, down); p.armL = lerp(lerp(0.4, 2.6, up), 0.4, down); p.armROut = 0.1; p.armLOut = 0.12; p.elbowR = lerp(0.9, 0.1, down); p.elbowL = lerp(1.1, 0.5, down);
    p.chest = lerp(-0.25 * up, 0.55, down); p.nod = -0.3 * down; p.lean = 0.35 * down; p.rise = lerp(0.03 * up, -0.2, down);
    p.legL = 0.85 * down; p.kneeL = 1.0 * down; p.legR = -0.45 * down; p.kneeR = 0.5 * down;
  },
  bow_draw(p, _f, age) {
    const pull = smooth(0.04, 0.24, age);
    p.chestTwist = -0.75; p.turn = 0.7; p.armL = 1.55; p.armLOut = -0.35; p.elbowL = 0.05; p.armR = 1.5; p.armROut = lerp(-0.7, 0.55, pull); p.elbowR = lerp(0.4, 2.3, pull);
    p.legL = 0.28; p.legR = -0.3; p.kneeL = 0.2; p.kneeR = 0.15; p.legLOut = p.legROut = 0.12;
  },
  bow_release(p, _f, age) {
    const free = smooth(0, 0.07, age);
    p.chestTwist = -0.75; p.turn = 0.7; p.armL = 1.55 + 0.12 * free; p.armLOut = -0.35; p.elbowL = 0.05; p.armR = 1.5 - 0.3 * free; p.armROut = lerp(0.55, 1.1, free); p.elbowR = lerp(2.3, 1.2, free);
    p.legL = 0.28; p.legR = -0.3; p.kneeL = 0.2; p.kneeR = 0.15; p.legLOut = p.legROut = 0.12;
  },
};

/** Yatay kesik: gövde önce, kol arkadan gelir. `side` 1 sağdan sola. */
const slash = (p: Pose, k: number, side: number): void => {
  p.chestTwist = lerp(-0.75, 0.7, k) * side; p.twist = lerp(-0.2, 0.25, k) * side; p.lean = 0.2; p.nod = -0.12; p.turn = -p.chestTwist * 0.6;
  p.armR = lerp(1.05, 1.4, sin(k * PI)); p.armROut = side > 0 ? lerp(1.15, -0.55, k) : lerp(-0.7, 1.1, k); p.elbowR = lerp(0.9, 0.12, sin(k * PI * 0.8));
  p.armL = -0.35 * k; p.armLOut = 0.5; p.elbowL = 0.6;
  p.legL = 0.45 * k; p.kneeL = 0.5 * k; p.legR = -0.35 * k; p.kneeR = 0.25; p.rise = -0.07 * k;
};
const a = blankPose(), b = blankPose();
const clear = (p: Pose): Pose => { for (const j of JOINTS) p[j] = 0; return p; };

/** İki durumun pozunu karıştırır. Yer tutucu bedene özgüdür; gerçek model kendi kliplerini kullanır. */
export const mixPose = (out: Pose, from: AnimName, fromAge: number, to: AnimName, age: number, blend: number, f: PoseFacts): void => {
  DRAW[to](clear(a), f, age);
  const k = smooth(0, 1, clamp(blend, 0, 1));
  if (k < 1) DRAW[from](clear(b), f, fromAge);
  // Takla tam turdur; ara değerleme geri sarmasın diye yeni durumdan alınır.
  for (const j of JOINTS) out[j] = k < 1 && j !== 'tuck' ? lerp(b[j], a[j], k) : a[j];
};

/** Bindirilen hareket. `whole` 1 ise (dururken) bacaklar da katılır. */
export const overlayPose = (out: Pose, act: ActName, age: number, weight: number, whole: number, f: PoseFacts): void => {
  DRAW[act](clear(a), f, age);
  for (const j of JOINTS) if (j !== 'tuck') out[j] = lerp(out[j], a[j], weight * (UPPER.has(j) ? 1 : whole));
};
