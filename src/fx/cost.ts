/** Aynı kareyi efektli ve efektsiz sırayla çizer; ekran kartını başkası da kullansa fark güvenilir kalır. Yalnız deney sahneleri çağırır. */
import type { Object3D, WebGLRenderer } from 'three';

const PAIRS = 40;
const pixel = new Uint8Array(4);

const median = (v: number[]): number => v.sort((a, b) => a - b)[v.length >> 1]!;

export const extraCost = (renderer: WebGLRenderer, draw: () => void, parts: readonly Object3D[]): number => {
  const gl = renderer.getContext(), shown = parts.map((p) => p.visible), on: number[] = [], off: number[] = [];
  const time = (): number => { const a = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - a; };
  for (let i = 0; i < PAIRS; i++) {
    parts.forEach((p, k) => { p.visible = shown[k]!; }); on.push(time());
    for (const p of parts) p.visible = false; off.push(time());
  }
  parts.forEach((p, k) => { p.visible = shown[k]!; });
  return median(on) - median(off);
};

/** `draw` ve `step` için iki saniyelik gerçek akış: ortalama ve en kötü kare. Derleme takılması burada görünür. */
export const flow = (renderer: WebGLRenderer, step: () => void, draw: () => void, frames = 120): string => {
  const gl = renderer.getContext(), think: number[] = [], paint: number[] = [];
  for (let i = 0; i < frames; i++) {
    const a = performance.now(); step(); const b = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    think.push(b - a); paint.push(performance.now() - b);
  }
  const line = (v: number[]): string => { const at = v.indexOf(Math.max(...v)), worst = v[at]!; return `ort ${(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2)} orta ${median([...v]).toFixed(2)} en kötü ${worst.toFixed(1)} (kare ${at})`; };
  return `işlemci ${line(think)} | çizim ${line(paint)}`;
};
