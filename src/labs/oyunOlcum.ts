/** `lab=oyun` ölçümleri: açılışa kadar inen yük ve oynarken takılan kareler. Sonuç konsola düşer. */
import { BufferGeometry, Texture, type Object3D, type WebGLRenderer } from 'three';
import type { App } from '../app';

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

/** Yalnız ölçüm boyunca kurulur. Derleme ve ilk çizim ayrı olaylardır. */
function counters(renderer: WebGLRenderer) {
  const { properties, info, renderBufferDirect: draw } = renderer, get = properties.get;
  const gl = renderer.getContext() as WebGL2RenderingContext, { texStorage2D, texStorage3D } = gl;
  const known = new Set(info.programs), seen = new WeakSet<object>(), added = new Set<BufferGeometry>();
  const names: string[] = [], first: string[] = [];
  let texture: Texture | undefined, bytes = 0;
  const label = (o: Object3D): string => o.name || o.parent?.name || o.parent?.parent?.name || o.type;
  properties.get = (o) => {
    if (o instanceof Texture) texture = o;
    return get(o);
  };
  // WebGL2 ayırması, bütün mip katları dahil. Dünyada kullanılan biçimler.
  const sizes = new Map<number, number>([[gl.R8, 1], [gl.RG8, 2], [gl.R16F, 2], [gl.RGBA16F, 8], [gl.RGBA32F, 16], [gl.RGB8, 3]]);
  function storage(levels: number, format: number, w: number, h: number, depth: number): void {
    const source = texture?.image as { src?: string } | undefined;
    names.push('d:' + (texture?.name || source?.src?.split('/').pop() || texture?.id || '?') + '@' + w + 'x' + h);
    for (let i = 0; i < levels; i++) bytes += Math.max(1, w >> i) * Math.max(1, h >> i) * depth * (sizes.get(format) ?? 4);
  }
  gl.texStorage2D = (target, levels, format, w, h) => {
    storage(levels, format, w, h, target === gl.TEXTURE_CUBE_MAP ? 6 : 1);
    texStorage2D.call(gl, target, levels, format, w, h);
  };
  gl.texStorage3D = (target, levels, format, w, h, depth) => {
    storage(levels, format, w, h, depth);
    texStorage3D.call(gl, target, levels, format, w, h, depth);
  };
  // WebGLGeometries ilk aktarımda dispose dinleyicisini bağlar.
  const proto = BufferGeometry.prototype, listen = proto.addEventListener;
  const previous = Object.getOwnPropertyDescriptor(proto, 'addEventListener');
  proto.addEventListener = function (type, listener) {
    if (type === 'dispose') added.add(this);
    Reflect.apply(listen, this, [type, listener]);
  };
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (added.delete(geometry)) names.push('g:' + (geometry.name || label(object)) + '#' + geometry.id + '/' + geometry.attributes.position?.count);
    draw.call(renderer, camera, scene, geometry, material, object, group);
    const p = (get(material) as { currentProgram?: { id: number; name: string } }).currentProgram;
    if (p && !seen.has(p)) {
      seen.add(p);
      first.push(label(object) + '/' + (material.name || p.name || material.type) + '#' + p.id);
    }
  };
  return {
    take(): string {
      for (const p of info.programs ?? []) if (!known.has(p)) {
        known.add(p); names.unshift('p:' + (p.name || p.cacheKey.split(',')[0]) + '#' + p.id);
      }
      for (const g of added) names.push('g:' + (g.name || g.type) + '#' + g.id);
      const line = (bytes ? ' ' + bytes + 'B' : '') + (names.length ? ' ' + names.join(',') : '') + (first.length ? ' ilk:' + first.join(',') : '');
      added.clear(); first.length = names.length = bytes = 0;
      return line;
    },
    close(): void {
      renderer.renderBufferDirect = draw; properties.get = get;
      gl.texStorage2D = texStorage2D; gl.texStorage3D = texStorage3D;
      if (previous) Object.defineProperty(proto, 'addEventListener', previous);
      else Reflect.deleteProperty(proto, 'addEventListener');
    },
  };
}
/** `&takil=<saniye>`: anı kare kare oynatır, ekran kartının bitirmesini de bekler; en uzun kareleri ve dağılımı yazar. */
export async function findStalls({ gl, seconds, step, advance, render, where, budget = BUDGET_MS }: Rehearsal): Promise<void> {
  const frames: { t: number; think: number; /** Adım ve çizimin betiği. */ cpu: number; /** İki kare arasında süren arka iş. */ gap: number; ms: number; at: string }[] = [], pixel = new Uint8Array(4);
  const app = (globalThis as typeof globalThis & { __oyun?: App }).__oyun;
  const meter = app && counters(app.game.ctx.renderer);
  const until = performance.now() + budget;
  let ended = performance.now();
  try {
    for (let t = 0; t < seconds && performance.now() < until; t += step) {
      const from = performance.now(), gap = Math.max(0, from - ended - TIMER_MS), before = where();
      advance(step);
      const think = performance.now() - from;
      render();
      const cpu = performance.now() - from;
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      ended = performance.now();
      frames.push({ t, think, cpu, gap, ms: ended - from + gap, at: `${before}→${where()}${meter?.take() ?? ''}` });
      // Arkada inenler ilerlesin.
      await new Promise((next) => { setTimeout(next); });
    }
  } finally { meter?.close(); }
  const times = frames.map((f) => f.ms).sort((a, b) => a - b), at = (k: number): number => Math.round(times[Math.floor(k * (times.length - 1))]! * 10) / 10;
  console.warn('kareler', JSON.stringify({ adet: times.length, orta: at(0.5), p95: at(0.95), p99: at(0.99), ustu16: times.filter((m) => m > 16.7).length, ustu33: times.filter((m) => m > 33.4).length }));
  console.warn('eşikler', JSON.stringify({ ustu50: times.filter((m) => m > 50).length, ustu100: times.filter((m) => m > 100).length }));
  console.warn('en uzun', frames.slice().sort((a, b) => b.ms - a.ms).slice(0, WORST).map((f) => `${f.t.toFixed(2)}sn ${Math.round(f.ms)}(${Math.round(f.think)}+${Math.round(f.cpu - f.think)}+${Math.round(f.gap)}+${Math.round(f.ms - f.cpu - f.gap)})ms ${f.at.slice(0, 325)}`).join(' | '));
}
