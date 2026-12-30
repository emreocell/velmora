/** Rakibin yolu: gelen durumlar arasında hız destekli eğri, gecikince kısa öngörü, yeni haber gelince yumuşak düzeltme. */
import type { Vector3 } from 'three';
import { MAX_LAG, type Pose, type Triple } from './protocol';

const KEEP = 40;
/** Geriden izleme payı: ölçülen gecikmenin üstüne bir durum aralığı, sn. */
const LAG = { least: 0.05, most: MAX_LAG, margin: 0.036, rise: 6, fall: 0.35 };
/** Haber gelmezse en çok bu kadar ileri gidilir; hız bu sırada söner, sn. */
const AHEAD = 0.28;
/** Görülen yer ile yeni bilinen yer arasındaki farkın kapanma hızı, 1/sn. */
const MEND = 11;
/** Kapanma göze hızlanma gibi görünmesin: düzeltme en çok bu hızla yürür, m/s. */
const CATCH = 7;
/** Bundan uzun fark büyüyle yer değiştirmedir: daha çabuk kapanır, m. */
const LEAP = 5, LEAP_MEND = 20;

const turn = (from: number, to: number): number => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const hermite = (a: number, b: number, va: number, vb: number, k: number, dt: number): number => {
  const k2 = k * k, k3 = k2 * k;
  return a * (2 * k3 - 3 * k2 + 1) + va * dt * (k3 - 2 * k2 + k) + b * (3 * k2 - 2 * k3) + vb * dt * (k3 - k2);
};

export class Track {
  /** Son örneklenen durum; aynı nesne her kare yenilenir. */
  readonly seen: Pose = { t: 0, p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 };
  /** Şu an kaç saniye geriden izleniyor. */ lag = 0.1;
  private readonly poses: Pose[] = [];
  private readonly raw: Triple = [0, 0, 0];
  private readonly off: Triple = [0, 0, 0];
  private want = 0.1;
  private fresh = true;
  private at = 0;
  private stale = false;

  get known(): boolean { return this.poses.length > 0; }
  get latest(): Pose | null { return this.poses.at(-1) ?? null; }

  /** Raunt başı: eski yol unutulur, düzeltme yapılmadan yeni yere konur. */
  clear(): void { this.poses.length = 0; this.fresh = true; this.at = 0; this.off.fill(0); }

  push(p: Pose, now: number): void {
    const last = this.latest; if (last && p.t <= last.t) return;
    this.poses.push(p); if (this.poses.length > KEEP) this.poses.shift();
    const late = Math.min(LAG.most, Math.max(LAG.least, now - p.t + LAG.margin));
    this.want = late > this.want ? late : this.want + (late - this.want) * 0.04;
    this.stale = true;
  }

  /** Kendi gönderdiğim yolu, rakibin gördüğü anda örnekler. */
  positionAt(t: number, out: Vector3): void {
    const { poses } = this;
    let i = poses.length - 1; while (i > 0 && poses[i]!.t > t) i--;
    const a = poses[i], b = poses[i + 1]; if (!a) return;
    out.fromArray(a.p); if (!b || t <= a.t) return;
    const span = b.t - a.t, k = (t - a.t) / span;
    for (let c = 0; c < 3; c++) out.setComponent(c, hermite(a.p[c]!, b.p[c]!, a.v[c]!, b.v[c]!, k, span));
  }

  /** `now` sunucu saati. Dönen nesne `seen`dir. */
  sample(now: number, dt: number): Pose {
    const { seen, poses, raw, off } = this; if (!poses.length) return seen;
    this.lag += Math.max(-LAG.fall * dt, Math.min(LAG.rise * dt * 0.1, this.want - this.lag));
    const t = Math.max(this.at, now - this.lag); this.at = t;
    let i = poses.length - 1; while (i > 0 && poses[i]!.t > t) i--;
    const a = poses[i]!, b = poses[i + 1], span = b ? b.t - a.t : 0, k = b ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
    const past = b ? 0 : Math.min(AHEAD, Math.max(0, t - a.t)), glide = past * (1 - past / (2 * AHEAD));
    const wasX = raw[0] + off[0], wasY = raw[1] + off[1], wasZ = raw[2] + off[2], moved = Math.max(this.fresh ? 0 : dt, 0);
    for (let c = 0; c < 3; c++) {
      raw[c] = b ? hermite(a.p[c]!, b.p[c]!, a.v[c]!, b.v[c]!, k, span) : a.p[c]! + a.v[c]! * glide;
      seen.v[c] = b ? a.v[c]! + (b.v[c]! - a.v[c]!) * k : a.v[c]! * (1 - past / AHEAD);
      seen.r[c] = b ? a.r[c]! + turn(a.r[c]!, b.r[c]!) * k : a.r[c]!;
    }
    if (this.fresh) { off.fill(0); this.fresh = false; }
    else if (this.stale) { off[0] = wasX + seen.v[0] * moved - raw[0]; off[1] = wasY + seen.v[1] * moved - raw[1]; off[2] = wasZ + seen.v[2] * moved - raw[2]; }
    this.stale = false;
    const far = Math.hypot(...off), fade = far > LEAP ? Math.exp(-LEAP_MEND * dt) : Math.max(Math.exp(-MEND * dt), 1 - (CATCH * dt) / (far || 1));
    for (let c = 0; c < 3; c++) { off[c] = off[c]! * fade; seen.p[c] = raw[c]! + off[c]!; }
    seen.t = t; seen.mode = a.mode; seen.f = a.f; seen.act = a.act; seen.an = a.an; seen.load = a.load; seen.lt = a.lt + (a.load ? t - a.t : 0);
    return seen;
  }
}
