/** Uyarlanan çözünürlük ve kare tavanı. GPU ölçülemiyorsa gerçek kare aralığını kullanır. */

import type { FrameTimer } from './gpuTimer';

/** İç çözünürlüğün en küçük payı ve basamağı. */
export const LEAST_SCALE = 0.65;
const STEP = 0.05, LARGEST_DROP = 0.15;
/** Ortancası alınan süre; sekme uyurken ya da yükleme sırasında gelen dev kare sayılmaz. */
const WINDOW_MS = 600, GPU_WINDOW_MS = 550, PAUSE_MS = 250;
/** GPU süresi yokken bir sahne kesmesi tek pencereyi doldurabilir. İkinci ölçüm doğrulamadan çözünürlük değişmez. */
const CONFIRM = 2, MIN_GPU_SAMPLES = 3;
const TOO_SLOW = 1.12, COMFORTABLE = 1.04, AIM = 0.95;
/** Yükselmeden önce beklenen rahat süre; tutmayan her deneme beklemeyi ikiye katlar. */
const RAISE_MS = 5000, MOST_PATIENCE = 16;
/** En küçük payda bile kare bu kadar kısalmadıysa sorun çözünürlük değildir: resim boşuna bulanmaz. */
const HELPED = 0.9, REST_MS = 30000;
/** Tavan sınırında titreyen kare atlanmasın. */
const SLACK_MS = 5;

const ascending = (a: number, b: number): number => a - b;

export class Pace {
  private timer: FrameTimer | null = null;

  measure(timer: FrameTimer): void { this.timer = timer.supported ? timer : null; }

  /** Açıkken iç çözünürlük kare süresine uyar; ekran görüntüsünde kapalı kalır. */ adaptive = false;
  /** Saniyedeki kare tavanı; 0 sınırsız. */ cap = 0;
  scale = 1;
  private last = -Infinity;
  private readonly times: number[] = [];
  private span = 0;
  private pressure = 0;
  private calm = 0;
  private patience = 1;
  private trial = 0;
  private rest = 0;
  /** İlk inişten önceki kare süresi. */ private before = 0;

  /** Tavana göre bu kare çizilmeli mi? Çizilecekse süresini de işler. */
  due(now: number): boolean {
    const ms = now - this.last;
    if (this.cap && ms < 1000 / this.cap - SLACK_MS) return false;
    this.last = now;
    if (this.adaptive) this.sample(ms, this.timer?.poll()); else this.reset();
    return true;
  }

  reset(): void {
    this.timer?.clear(); this.timer = null;
    this.scale = 1; this.times.length = this.span = this.pressure = this.calm = this.rest = 0;
    this.patience = 1; this.trial = 0;
  }

  sample(ms: number, gpuMs?: number): void {
    if (ms > PAUSE_MS) {
      this.times.length = this.span = this.pressure = this.calm = 0;
      return;
    }
    const gpu = gpuMs !== undefined;
    if (!gpu || gpuMs > 0) this.times.push(gpuMs ?? ms);
    this.span += ms;
    if (this.span < (gpu ? GPU_WINDOW_MS : WINDOW_MS)) return;
    // Boş geçen sorgular tek gecikmeyi pencerenin ortancası yapmasın.
    if (gpu && this.times.length < MIN_GPU_SAMPLES) { this.times.length = this.span = this.calm = 0; return; }
    const load = this.times.sort(ascending)[this.times.length >> 1]! / (1000 / (this.cap || 60)), span = this.span;
    this.times.length = this.span = 0;
    if (this.rest > 0) { this.rest -= span; return; }
    if (load > (gpu ? 1 : TOO_SLOW)) {
      this.calm = 0;
      if (gpu || ++this.pressure >= CONFIRM) { this.pressure = 0; this.lower(load); }
      return;
    }
    this.pressure = 0;
    // Son basamakta da deneme biter. Yeni sahneye eski bekleme cezası taşınmaz.
    if (this.trial > 0 && (this.trial -= span) <= 0) this.patience = 1;
    if (load > (gpu ? AIM : COMFORTABLE) || this.scale === 1) this.calm = 0;
    else if ((this.calm += span) >= RAISE_MS * this.patience) { this.calm = 0; this.trial = RAISE_MS / 2; this.set(this.scale + STEP); }
  }

  private lower(load: number): void {
    if (this.trial > 0) this.patience = Math.min(MOST_PATIENCE, this.patience * 2);
    this.trial = 0; this.calm = 0;
    if (this.scale === 1) this.before = load;
    if (this.scale > LEAST_SCALE) this.set(Math.max(this.scale - LARGEST_DROP, Math.min(this.scale - STEP, this.scale * Math.sqrt(AIM / load))));
    else if (load > this.before * HELPED) { this.set(1); this.rest = REST_MS; }
  }

  private set(scale: number): void { this.scale = Math.min(1, Math.max(LEAST_SCALE, Math.round(scale / STEP) * STEP)); }
}
