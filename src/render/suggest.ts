/** İlk açılışta kalite önerisi: ekran kartına kısa bir yük verilir, dünyanın ölçülmüş bedeliyle karşılaştırılır. */
import { HalfFloatType, Vector2, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Quality } from '../contracts';
import { Pass } from './fullscreen';

export interface Suggestion { quality: Quality; /** Önerilen kare tavanı; `Painter.pace.cap`. */ fps: 30 | 60; /** Ölçüm kartına göre yavaşlık katı. */ slowness: number }

/** Boyanan milyon piksel başına dünyanın en ağır bakışı (ms), ölçüm kartında (`diyar&olcum=1`). */
const WORLD_MS = { high: 2.2, mid: 1.8, low: 1.1, ultra: null } satisfies Record<Quality, number | null>;
type Automatic = Exclude<Quality, 'ultra'>;
/** Kahraman, köy, halk ve büyü payı; kare süresinin karta kalan kısmı. */
const REST_OF_GAME = 1.8, SHARE = 0.85;
/** Uyarlanan çözünürlük bu kadar açığı göze batmadan kapatır. */
const STRETCH = 1.3;
/** Telefon ısınınca soğuk ölçümün bu katı yavaşlar. */
const HEAT = 1.7;
/** Sıra tercih sırasıdır: önce 60 kare, olmazsa 30. */
const ORDER: readonly Automatic[] = ['high', 'mid', 'low'];

export function pickQuality(slowness: number, megapixels: number, phone: boolean): Suggestion {
  const speed = slowness * (phone ? HEAT : 1), fits = (q: Automatic, fps: number): boolean => WORLD_MS[q] * megapixels * REST_OF_GAME * speed <= (1000 / fps) * SHARE * STRETCH;
  // Telefonda yüksek, pili ve ısıyı boşa harcar.
  const quality = ORDER.find((q) => !(phone && q === 'high') && fits(q, 60)) ?? 'low';
  return { quality, fps: fits(quality, 60) ? 60 : 30, slowness };
}

const LOAD = /* glsl */`
uniform sampler2D uSource; uniform float uTime;
void main(){
  vec3 c = vec3(0); vec2 p = vUv;
  for (int i = 0; i < 32; i++) { vec4 t = texture(uSource, p); c += sin(t.rgb * 7. + p.xyx * 31.) * .5 + .5; p = fract(p * 1.13 + c.xy * .017 + uTime); }
  outColor = vec4(c / 32., 1.);
}`;
const SIDE = 512;
/** Ölçüm kartında tek geçişin süresi (ms). */
const REFERENCE_MS = 0.68;
/** Kart uykudan bu kadar sürede uyanır; ölçüm toplamı da budur. Kısa tur saat hatasına boğulur, sayılmaz; tek tur çok uzunsa kart çok yavaştır. */
const PROBE_MS = 260, SOUND_ROUND_MS = 10, HOPELESS_MS = 60;

/** `phone` verilmezse dokunmatik işaretçiden anlaşılır. */
export async function suggestQuality(renderer: WebGLRenderer, phone = matchMedia('(pointer: coarse)').matches): Promise<Suggestion> {
  const pair = [0, 1].map(() => new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType, depthBuffer: false })), pass = new Pass('deneme', { uSource: { value: pair[0]!.texture }, uTime: { value: 0 } }, LOAD);
  const gl = renderer.getContext(), pixel = new Float32Array(4), target = renderer.getRenderTarget();
  /** Son pikseli okumak kartın bitirmesini bekletir; her tarayıcıda çalışan tek saat budur. */
  const round = (count: number): number => {
    const start = performance.now();
    for (let i = 0; i < count; i++) { pass.uniforms.uSource.value = pair[i % 2]!.texture; pass.uniforms.uTime.value = (i % 7) * 0.13; pass.draw(renderer, pair[(i + 1) % 2]!); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
    return performance.now() - start;
  };
  round(1);
  const began = performance.now();
  let count = 1, best = Infinity;
  while (performance.now() - began < PROBE_MS || best === Infinity) {
    const ms = round(count);
    if (ms < SOUND_ROUND_MS) count *= 2; else best = Math.min(best, ms / count);
    if (ms > HOPELESS_MS) break;
    await new Promise((done) => { setTimeout(done, 0); });
  }
  renderer.setRenderTarget(target); pass.dispose(); pair.forEach((t) => t.dispose());
  const size = renderer.getDrawingBufferSize(new Vector2());
  return pickQuality(best / REFERENCE_MS, (size.x * size.y) / 1e6, phone);
}
