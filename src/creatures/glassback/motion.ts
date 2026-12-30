/** Camsırt'ın hareketi: durum ve süreden kemik açılarına giden saf hesap. Birim metre, saniye, radyan. */
import { clamp, smooth } from './maths';

export type GlassbackState = 'beached' | 'waking' | 'rising' | 'gone';

export interface Pose {
  /** 0 boş, 1 dolu ciğer. */ breath: number;
  /** 0 kapalı, 1 bütünüyle açık göz. */ lid: number;
  /** Bakış: x ileri-geri, y yukarı-aşağı. */ lookX: number; lookY: number;
  head: number; /** Omurganın yukarı-aşağı dalgası, önden arkaya. */ spine: [number, number, number, number];
  /** Yelpazenin çırpışı. */ fluke: number; /** Göğüs yüzgecinin kalkışı ve ucunun gecikmesi. */ arm: number; tip: number;
  /** 0..1: yıldızların ve şişelerin parlaması. */ glow: number;
}
export const makePose = (): Pose => ({ breath: 0, lid: 0, lookX: 0, lookY: 0, head: 0, spine: [0, 0, 0, 0], fluke: 0, arm: 0, tip: 0, glow: 0 });

/** Uyanış bu kadar sürer; sonra gözü açık bekler. */
export const WAKE_TIME = 7;
/** Bir soluk: yatarken, uyanıkken ve yüzerken. */
const BREATH_LYING = 9.5, BREATH_AWAKE = 7, INHALE = 0.32, HOLD = 0.12;
const TWITCH_EVERY = 11, TWITCH_LONG = 1.6, TWITCH_MOST = 0.13;
const BLINK_EVERY = 6.3, BLINK_LONG = 0.5;
const LID_FIRST = 0.34, LID_AWAKE = 0.5, LID_SWIMMING = 0.62;
const STROKE = 5.2, STROKE_MOST = 0.13;

/** Çabuk dolan, bekleyen, uzun boşalan soluk. */
export const breathAt = (t: number, period: number): number => {
  const k = (((t / period) % 1) + 1) % 1;
  return k < INHALE ? smooth(0, INHALE, k) : k < INHALE + HOLD ? 1 : 1 - smooth(INHALE + HOLD, 0.97, k);
};
const bump = (k: number): number => (k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI) ** 2);
const every = (t: number, period: number, long: number): number => bump((((t % period) + period) % period) / long);

/** `since`: durumun başlangıcından beri. `afloat` 0..1: gövdenin ne kadarını suyun taşıdığı. */
export function poseAt(out: Pose, state: GlassbackState, t: number, since: number, afloat: number): Pose {
  const wake = state === 'beached' ? 0 : state === 'waking' ? clamp(since / WAKE_TIME, 0, 1) : 1, awake = smooth(0.35, 1, wake);
  const lying = breathAt(t, BREATH_LYING), full = breathAt(t, BREATH_AWAKE);
  out.breath = lying + (full * 1.15 - lying) * awake;
  // Göz önce titrer, yarım açılır, bir kez kapanır, sonra açık kalır.
  const twitch = every(t + 2.5, TWITCH_EVERY, TWITCH_LONG) * TWITCH_MOST * (1 - awake);
  const opening = smooth(0.12, 0.42, wake) * LID_FIRST * (1 - bump((wake - 0.44) / 0.16)) + smooth(0.55, 0.95, wake) * (LID_AWAKE - LID_FIRST);
  const open = opening + (LID_SWIMMING - LID_AWAKE) * afloat;
  out.lid = Math.max(twitch, open * (1 - 0.95 * every(t, BLINK_EVERY, BLINK_LONG) * smooth(0.96, 1, wake)));
  out.lookX = 0.16 * awake * Math.sin(t * 0.37); out.lookY = 0.1 * awake * Math.sin(t * 0.53 + 1) - 0.12 * (1 - awake);
  const swim = smooth(0.25, 1, afloat), beat = (t / STROKE) * Math.PI * 2;
  out.head = 0.012 * out.breath + awake * (0.035 + 0.012 * Math.sin(t * 0.6)) * (1 - swim) + swim * 0.03 * Math.sin(beat + 0.6);
  for (let i = 0; i < 4; i++) out.spine[i] = swim * STROKE_MOST * (0.35 + 0.3 * i) * Math.sin(beat - i * 0.75) + awake * (1 - swim) * 0.012 * (i + 1) * Math.sin(t * 0.9 - i * 0.6);
  // Uyanırken kuyruk bir kez kuma vurur.
  const slap = bump((since - 4.6) / 1.9) * (state === 'waking' ? 1 : 0);
  out.fluke = swim * 0.34 * Math.sin(beat - 3.2) + slap * 0.3;
  out.arm = awake * 0.02 * (1 - swim) + swim * (0.1 + 0.2 * Math.sin(beat * 0.5));
  out.tip = swim * 0.24 * Math.sin(beat * 0.5 - 0.9);
  out.glow = 0.35 * awake + 0.65 * swim;
  return out;
}

/** Sırtın soluktaki yükselişi: göğüste en çok, başa ve kuyruğa doğru söner. `along` göğüsten uzaklık. */
export const BREATH_LIFT = 0.1;
export const liftAt = (along: number, breath: number): number => BREATH_LIFT * breath * Math.exp(-((along / 9) ** 2));
