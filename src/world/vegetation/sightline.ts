/** Kamera ile binicinin arası: oraya giren yaprak seyrelir, at taçların ardında yitmez. */
import { Vector4 } from 'three';

/** xyz binicinin göğsü, w seyrelmenin payı 0..1. Kamera yazar, yapraklar okur. */
export const sightline = { value: new Vector4() };

/** Kalan yaprak payı: çizginin dibinde azı, `1.9` m ötede tamamı; hedefin arkasındaki yaprak dokunulmaz. */
export const SIGHTLINE = /* glsl */`
uniform vec4 uSight;
float unveiled(vec3 p){
  vec3 line = uSight.xyz - cameraPosition, q = p - cameraPosition; float t = dot(q, line) / max(dot(line, line), .01);
  float beside = distance(q, line * clamp(t, 0., 1.));
  return 1. - uSight.w * (1. - smoothstep(.9, 1.05, t)) * (1. - smoothstep(.7, 1.9, beside)) * .88;
}`;
