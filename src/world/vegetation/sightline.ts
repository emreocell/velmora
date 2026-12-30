/** Kamera ile kahramanın arası ve merceğin çevresi: oraya giren yaprak kümeleri küçülüp perde gibi açılır. */
import { Vector4 } from 'three';
import { AT_SHOULDER } from '../../render/cutaway';

/** xyz kahramanın göğsü, w açılmanın payı 0..1. Kamera yazar, yapraklar okur. */
export const sightline = { value: new Vector4() };

/** Kümenin kalan payı: çizginin ve merceğin dibinde hiç, uzağında tamamı; kahramanın arkasındaki yaprak dokunulmaz. */
export const SIGHTLINE = /* glsl */`
uniform vec4 uSight;${AT_SHOULDER}
float unveiled(vec3 p){
  vec3 line = uSight.xyz - cameraPosition, q = p - cameraPosition; float t = dot(q, line) / max(dot(line, line), .01);
  vec3 aside = q - line * clamp(t, 0., 1.); aside.y *= aside.y < 0. ? .5 : 1.; // çizgi göğse gider, açıklık ayağa iner
  float beside = length(aside), before = 1. - smoothstep(.9, 1.05, t);
  return 1. - uSight.w * atShoulder() * before * max(1. - smoothstep(.8, 2., beside), 1. - smoothstep(2.4, 4.6, length(q)));
}`;
