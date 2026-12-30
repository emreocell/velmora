/** Ayna Koyu'nun gelgiti: su düzeyinin tek kuralı. İşlemci (`seaLevel`) ve ekran kartı (`EBB_GLSL`) aynı formülü okur.
 *  Gelgit 1 iken her şey bugünkü gibidir: düzey 0, kum gizli, ek çizim yok. */
import { Vector4 } from 'three';

/** Çekilmenin merkezi ve yarıçapları: içte tam, dışta hiç; m. */
export const HEART = { x: 765, z: 345 } as const, FULL = 215, EDGE = 400;
/** Camsırt'ın yattığı yer: göğsünün altı ve başın yönü. */
export const BERTH = { x: 735, z: 345, yaw: 0.35 } as const;
/** Deniz bu kadar alçalır, m. */
export const DROP = 7.4;
/** Işık lekesinin çevresinde su önden koşar: yükselişi ve yayıldığı yer, m. */
const LURE = 0.95, LURE_REACH = 30;

export const ebbUniforms = {
  /** xz merkez, z alçalma (m; 0 kapalı), w dönüşün hızı 0..1: köpük bununla kabarır. */ uEbb: { value: new Vector4(HEART.x, HEART.z, 0, 0) },
  /** xy ışığın kumdaki yeri, z çevresindeki kabarma, w yayılma. */ uEbbLight: { value: new Vector4(0, 0, 0, LURE_REACH) },
  /** Camsırt kumda yatarken 1: ıslak kum onu yansıtır, altı gölgelenir. */ uLain: { value: 0 },
};

export const EBB_GLSL = /* glsl */ `
uniform vec4 uEbb, uEbbLight; uniform float uLain;
const float EBB_EDGE = ${EDGE.toFixed(1)};
/** Bu noktadaki su yüzeyi, m. */
float seaLevel(vec2 p) {
  vec2 l = (p - uEbbLight.xy) / uEbbLight.w;
  return min(0., -uEbb.z * (1. - smoothstep(${FULL.toFixed(1)}, EBB_EDGE, distance(p, uEbb.xy))) + uEbbLight.z * exp(-dot(l, l)));
}`;

const smooth = (a: number, b: number, v: number): number => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Su yüzeyi, dünya yüksekliği. Çekilmemişken her yerde 0. */
export function seaLevel(x: number, z: number): number {
  const { value: ebb } = ebbUniforms.uEbb; if (ebb.z <= 0) return 0;
  const far = Math.hypot(x - ebb.x, z - ebb.y); if (far >= EDGE) return 0;
  const { value: l } = ebbUniforms.uEbbLight, u = (x - l.x) / l.w, v = (z - l.y) / l.w;
  return Math.min(0, -ebb.z * (1 - smooth(FULL, EDGE, far)) + l.z * Math.exp(-u * u - v * v));
}

/** Gelgiti kurar. `flow` 0..1 dönüşün hızı, `light` lambanın kumdaki yeri. */
export function setTide(tide: number, flow = 0, light: { x: number; z: number } | null = null): void {
  const k = Math.min(1, Math.max(0, tide));
  ebbUniforms.uEbb.value.z = DROP * (1 - k); ebbUniforms.uEbb.value.w = flow;
  // Leke yalnız deniz dönerken suyu çeker; sonda ve başta iz bırakmaz.
  ebbUniforms.uEbbLight.value.set(light?.x ?? 0, light?.z ?? 0, light ? LURE * smooth(0, 0.06, k) * (1 - smooth(0.85, 1, k)) : 0, LURE_REACH);
}
