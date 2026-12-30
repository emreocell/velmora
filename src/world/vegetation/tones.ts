/** Bitki ile zeminin ortak renkleri. Uzaktaki tarla zemini, yakındaki başakla aynı işlevden renk alır; geçiş çizgisi bu yüzden görünmez. */
export const TONES = /* glsl */`
uniform sampler2D uMarks, uGrassTint, uRockTint; uniform vec3 uMarksAt, uTintAt;
vec3 wheatTone(vec2 p){
  float a = vnoise(p * .021 + 3.), b = vnoise(p * .09 + 11.), c = vnoise(p * .33);
  vec3 t = mix(vec3(.56, .33, .075), vec3(.9, .69, .25), smoothstep(.15, .85, a * .55 + b * .45));
  t = mix(t, vec3(.47, .42, .09), smoothstep(.58, .85, b * .55 + a * .5) * .6);
  return t * (.86 + .28 * c);
}
/** Bölgenin orta ot tonu çevresinde koyu, açık ve kuru lekeler. */
vec3 meadowTone(vec2 p){
  float a = vnoise(p * .03 + 21.), b = vnoise(p * .13 + 5.);
  vec3 tint = textureLod(uGrassTint, (p - uTintAt.xy) * uTintAt.z, 0.).rgb;
  vec3 t = tint * mix(vec3(.57, .75, .7), vec3(1.43, 1.25, 1.28), a * .6 + b * .4);
  return mix(t, tint * vec3(2.05, 1.24, 1.86), smoothstep(.62, .95, b));
}
/** 0..1 ot sıklığı */
float grassDepth(vec2 p){ return textureLod(uGrassTint, (p - uTintAt.xy) * uTintAt.z, 0.).a; }
/** rgb kaya tonu, a iç kor */
vec4 rockTone(vec2 p){ return textureLod(uRockTint, (p - uTintAt.xy) * uTintAt.z, 0.); }
/** R yanık, G kırağı, B kesik, A ıslak */
vec4 marksAt(vec2 p){
  // Kenar bitkiye göre dişlenir; cetvelle çizilmiş gibi durmaz.
  p += (vec2(vnoise(p * 1.1 + 4.), vnoise(p * 1.1 + 31.)) - .5) * 2.2;
  vec2 uv = (p - uMarksAt.xy) * uMarksAt.z;
  return uMarksAt.z == 0. || uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1. ? vec4(0) : textureLod(uMarks, uv, 0.);
}
`;
