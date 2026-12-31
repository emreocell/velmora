/** Uyarlama için kare başına tek sorgu, laboratuvarda isteğe bağlı ayrıntılı ölçüm. */
import { type Object3D, type Scene, type WebGLRenderer, Mesh, MeshBasicMaterial, BufferGeometry } from 'three';
import { watchPasses } from './fullscreen';

const TIME_ELAPSED = 0x88bf, GPU_DISJOINT = 0x8fbb, NANO = 1e-6;
const profiling = new WeakSet<WebGL2RenderingContext>();
/** Tek sorguyla çizim süresi. Kuyruk dolunca kare atlanır, GPU hiç beklenmez. */
const IN_FLIGHT = 4;
export class FrameTimer {
  private readonly pool: WebGLQuery[] = [];
  private head = 0;
  private count = 0;
  private active = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    if (!gl.getExtension('EXT_disjoint_timer_query_webgl2')) return;
    for (let i = 0; i < IN_FLIGHT; i++) {
      const query = gl.createQuery();
      if (query) this.pool.push(query);
    }
  }

  get supported(): boolean { return this.pool.length > 0; }

  begin(): void {
    if (this.count === this.pool.length || profiling.has(this.gl)) return;
    this.gl.beginQuery(TIME_ELAPSED, this.pool[(this.head + this.count) % this.pool.length]!);
    this.active = true;
  }

  end(): void {
    if (!this.active) return;
    this.gl.endQuery(TIME_ELAPSED);
    this.active = false; this.count++;
  }

  /** En son hazır sonuç. Kopma bütün bekleyen ölçümleri geçersiz kılar. */
  poll(): number {
    const { gl, pool } = this;
    let ms = 0;
    while (this.count && gl.getQueryParameter(pool[this.head]!, gl.QUERY_RESULT_AVAILABLE)) {
      ms = gl.getQueryParameter(pool[this.head]!, gl.QUERY_RESULT) * NANO;
      this.head = (this.head + 1) % pool.length;
      this.count--;
    }
    if (ms && gl.getParameter(GPU_DISJOINT)) { this.count = 0; return 0; }
    return ms;
  }

  clear(): void { this.head = this.count = 0; }

  dispose(): void {
    this.end();
    for (const q of this.pool) this.gl.deleteQuery(q);
    this.pool.length = this.count = this.head = 0;
  }
}

interface Span { label: string; frame: number; query: WebGLQuery }
export interface Row { label: string; ms: number }

const median = (v: number[]): number => { const s = v.sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : 0; };

export class GpuTimer {
  private readonly gl: WebGL2RenderingContext;
  private readonly free: WebGLQuery[] = [];
  private readonly waiting: Span[] = [];
  private readonly frames = new Map<string, Map<number, number>>();
  private frame = 0;
  private label = '';
  private split = false;
  private readonly last = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ transparent: true, depthWrite: false }));

  constructor(renderer: WebGLRenderer, private readonly scene: Scene) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    if (!this.gl.getExtension('EXT_disjoint_timer_query_webgl2')) throw new Error('süre sorgusu yok');
    // En son çizilen boş nesne: ondan sonrası yalnız kenar yumuşatmanın çözülmesidir.
    this.last.renderOrder = Infinity; this.last.frustumCulled = false; this.last.onBeforeRender = () => this.mark('çözme');
    scene.add(this.last);
  }

  /** Sahnedeki her nesneyi adıyla etiketler; sonradan eklenenler için yeniden çağrılır. */
  tag(): void {
    this.scene.traverse((o: Object3D) => {
      if (o === this.last || !(o as Mesh).isMesh) return;
      const name = o.name || o.parent?.name || 'adsız';
      o.onBeforeRender = () => this.mark(name);
      o.onBeforeShadow = (_r, _o, _c, light) => this.mark(`${light.name} ${name}`);
    });
  }

  /** `split` yoksa bütün kare tek sorgudur: etiket değiştirmenin yükü toplamı şişirmez. */
  begin(split: boolean): void { profiling.add(this.gl); this.frame++; this.split = split; watchPasses(split ? (name) => this.mark(name) : null); this.open(split ? 'hazırlık' : 'toplam'); }
  end(): void { this.close(); profiling.delete(this.gl); watchPasses(null); this.poll(); }
  private mark(label: string): void { if (this.split && this.label && label !== this.label) { this.close(); this.open(label); } }
  private open(label: string): void { const query = this.free.pop() ?? this.gl.createQuery()!; this.label = label; this.gl.beginQuery(TIME_ELAPSED, query); this.waiting.push({ label, frame: this.frame, query }); }
  private close(): void { this.gl.endQuery(TIME_ELAPSED); this.label = ''; }

  /** Sonucu gelen sorguları toplar; bekleyen sorgu sayısını döner. */
  poll(): number {
    const { gl } = this, broken = gl.getParameter(GPU_DISJOINT) as boolean;
    while (this.waiting.length && gl.getQueryParameter(this.waiting[0]!.query, gl.QUERY_RESULT_AVAILABLE)) {
      const { label, frame, query } = this.waiting.shift()!, ms = (gl.getQueryParameter(query, gl.QUERY_RESULT) as number) * NANO;
      this.free.push(query); if (broken) continue;
      const sums = this.frames.get(label) ?? new Map<number, number>(); sums.set(frame, (sums.get(frame) ?? 0) + ms); this.frames.set(label, sums);
    }
    return this.waiting.length;
  }

  /** Etiket başına ortanca kare süresi, pahalıdan ucuza; `samples` ham kareler. Sayaçları sıfırlar. */
  take(): { rows: Row[]; samples: number[] } {
    const count = Math.max(1, ...[...this.frames].filter(([l]) => l !== 'toplam').map(([, s]) => s.size)), samples = [...(this.frames.get('toplam')?.values() ?? [])];
    // Her karede çizilmeyen geçiş (uzak gölge) ortalamayla, her kareninki ortancayla sayılır.
    const rows = [...this.frames].map(([label, s]) => { const v = [...s.values()]; return { label, ms: v.length > count * 0.9 || label === 'toplam' ? median(v) : v.reduce((a, b) => a + b, 0) / count }; }).sort((a, b) => b.ms - a.ms);
    this.frames.clear();
    return { rows, samples };
  }

  dispose(): void { this.scene.remove(this.last); this.free.forEach((q) => this.gl.deleteQuery(q)); }
}
