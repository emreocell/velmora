/** Kenara uyarlanan uzamsal büyütme. Fırçanın tensörü süzgeci kenar boyunca uzatır. */
export const UPSCALE = /* glsl */`
uniform sampler2D uSource, uTensor;
uniform vec4 uTensorPart;
uniform vec2 uSize;

vec4 tap(ivec2 p){
  return texelFetch(uSource, clamp(p, ivec2(0), ivec2(uSize) - 1), 0);
}

// İki piksel yarıçaplı çekirdek. İlk sıfır bir pikselde, dış halkada küçük bir eksi ağırlık.
vec4 weighted(vec3 color, vec2 d, mat2 metric){
  float r2 = min(4., dot(d, metric * d));
  float w = 1. - .25 * r2;
  w *= w;
  return vec4(color, 1.) * ((1. - r2) * w * w);
}

void main(){
  vec2 p = vUv * uSize - .5, f = fract(p);
  ivec2 b = ivec2(floor(p));
  vec3 g = texture(uTensor, min(vUv * uTensorPart.xy, uTensorPart.zw)).rgb;
  const float STRETCH = .26, NOISE = .0002;
  mat2 metric = mat2(1.) + mat2(g.x - g.y, 2. * g.z, 2. * g.z, g.y - g.x) * (STRETCH / (g.x + g.y + NOISE));
  vec3 c00 = tap(b).rgb, c10 = tap(b + ivec2(1, 0)).rgb;
  vec3 c01 = tap(b + ivec2(0, 1)).rgb, c11 = tap(b + ivec2(1)).rgb;
  vec4 sum = weighted(c00, -f, metric) + weighted(c10, vec2(1, 0) - f, metric)
           + weighted(c01, vec2(0, 1) - f, metric) + weighted(c11, 1. - f, metric);
  for (int i = 0; i <= 1; ++i) {
    sum += weighted(tap(b + ivec2(-1, i)).rgb, vec2(-1, i) - f, metric);
    sum += weighted(tap(b + ivec2(2, i)).rgb, vec2(2, i) - f, metric);
    sum += weighted(tap(b + ivec2(i, -1)).rgb, vec2(i, -1) - f, metric);
    sum += weighted(tap(b + ivec2(i, 2)).rgb, vec2(i, 2) - f, metric);
  }
  // Parlak çizgilerin çevresinde hale bırakma.
  vec3 lo = min(min(c00, c10), min(c01, c11)), hi = max(max(c00, c10), max(c01, c11));
  outColor = vec4(clamp(sum.rgb / sum.a, lo, hi), 1.);
}`;
