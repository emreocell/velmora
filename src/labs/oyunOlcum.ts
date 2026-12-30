/** `lab=oyun` ölçümleri: açılışa kadar inen yük ve oynarken takılan kareler. Sonuç konsola düşer. */

/** `&yuk=1`: açılışa kadar inen dosyaların ağırlığını klasör klasör yazar; betikler sayılmaz. */
export function weighing(): () => void {
  performance.clearResourceTimings();
  performance.setResourceTimingBufferSize(6000);
  const from = performance.now(), stalls: [at: number, ms: number][] = [];
  new PerformanceObserver((list) => { for (const e of list.getEntries()) stalls.push([Math.round(e.startTime - from), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
  return () => {
    console.warn('takılma', JSON.stringify(stalls));
    const kinds: Record<string, number> = {}, files: [number, string][] = [], seen = new Set<string>();
    for (const r of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
      const path = new URL(r.name).pathname;
      if (/\.(ts|js|mjs|css)$|^\/@/.test(path) || seen.has(path)) continue;
      seen.add(path);
      const folder = path.split('/').slice(1, -1).join('/');
      kinds[folder] = (kinds[folder] ?? 0) + r.encodedBodySize;
      files.push([r.encodedBodySize, path]);
    }
    const mb = (n: number): number => Math.round(n / 1e4) / 100;
    console.warn('yük', JSON.stringify({ toplam: mb(Object.values(kinds).reduce((a, b) => a + b, 0)), saniye: Math.round((performance.now() - from) / 100) / 10, klasor: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, mb(v)])), agir: files.sort((a, b) => b[0] - a[0]).slice(0, 12).map(([n, p]) => [mb(n), p]) }));
  };
}

export interface Rehearsal { gl: WebGL2RenderingContext | WebGLRenderingContext; seconds: number; step: number; /** Kareyi ilerletir. */ advance(dt: number): void; render(): void; /** Karenin geçtiği yer ve o ana dek yüklenenler. */ where(): string; /** En çok süren zaman, ms. */ budget?: number }

const WORST = 14;
/** Tarayıcının iç içe zamanlayıcıya koyduğu en az bekleme. */
const TIMER_MS = 5;
/** Çekim aracı laboratuvarı 60 saniye bekler. */
const BUDGET_MS = 42000;
/** `&takil=<saniye>`: anı kare kare oynatır, ekran kartının bitirmesini de bekler; en uzun kareleri ve dağılımı yazar. */
export async function findStalls({ gl, seconds, step, advance, render, where, budget = BUDGET_MS }: Rehearsal): Promise<void> {
  const frames: { t: number; think: number; /** Adım ve çizimin betiği. */ cpu: number; /** İki kare arasında süren arka iş. */ gap: number; ms: number; at: string }[] = [], pixel = new Uint8Array(4);
  const until = performance.now() + budget;
  let ended = performance.now();
  for (let t = 0; t < seconds && performance.now() < until; t += step) {
    const from = performance.now(), gap = Math.max(0, from - ended - TIMER_MS), before = where();
    advance(step);
    const think = performance.now() - from;
    render();
    const cpu = performance.now() - from;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    ended = performance.now();
    frames.push({ t, think, cpu, gap, ms: ended - from + gap, at: `${before}→${where()}` });
    // Arkada inenler ilerlesin.
    await new Promise((next) => { setTimeout(next); });
  }
  const times = frames.map((f) => f.ms).sort((a, b) => a - b), at = (k: number): number => Math.round(times[Math.floor(k * (times.length - 1))]! * 10) / 10;
  console.warn('kareler', JSON.stringify({ adet: times.length, orta: at(0.5), p95: at(0.95), p99: at(0.99), ustu16: times.filter((m) => m > 16.7).length, ustu33: times.filter((m) => m > 33.4).length }));
  console.warn('en uzun', frames.slice().sort((a, b) => b.ms - a.ms).slice(0, WORST).map((f) => `${f.t.toFixed(1)}sn ${Math.round(f.ms)}(${Math.round(f.think)}+${Math.round(f.cpu - f.think)}+${Math.round(f.gap)})ms ${f.at}`).join(' | '));
}
