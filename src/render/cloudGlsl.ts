/** Uzaktaki boyalı kümenin ve yakındaki hacimli bulutun ortak boyası: aynı ışık ikisinde de aynı renge düşer. */
import { SEAL_RADIUS } from '../core/seal';

export const CLOUD_PAINT = /* glsl */`
uniform vec3 uCloudLit, uCloudDark, uTint, uSealDir; uniform vec4 uSeal, uGather;
/** Gölge mor-mavi, geçiş pembe-leylak, ışık krem, en parlak kenar altın. lit 0..1, open göğe açıklık, back güneşin arkadan sızması. */
vec3 cloudPaint(float lit, float open, float back, vec3 d){
  float side = dot(d, uSunDisc) * .5 + .5;
  vec3 low = uCloudDark * mix(.52, .92, open) + uSkyEdge * vec3(.07, .06, .04) * (.4 + open);
  low = mix(low, uSkyGlow * dot(uCloudDark, vec3(.6)), .3 * pow(side, 6.));
  vec3 mid = mix(uCloudDark, uCloudLit, .45) * vec3(1.2, .9, 1.);
  vec3 high = uCloudLit * vec3(1.3, 1.16, .98), gold = mix(uCloudLit, uSkyGlow, .3) * vec3(1.62, 1.5, 1.08);
  vec3 c = mix(low, mid, smoothstep(.1, .46, lit));
  c = mix(c, high, smoothstep(.4, .82, lit));
  c = mix(c, gold, smoothstep(.8, 1.15, lit) * .9) * mix(.8, 1.08, open);
  return c + (uSkyGlow * .8 + uCloudLit * .35) * back;
}
/** Fırtına ve tonlama; ikisinde de aynı kararır. */
vec3 cloudMood(vec3 c){ return c * mix(vec3(1), uTint * .3, uGather.w); }
/** Mühür bulutu deler: çizginin geçtiği yerde bulut incelir. */
float sealGap(vec3 d){
  float ring = (acos(clamp(dot(d, uSealDir), -1., 1.)) / ${SEAL_RADIUS.toFixed(3)} - .97) * 6.;
  return 1. - .72 * exp(-ring * ring) * step(.01, uSeal.y);
}
`;
