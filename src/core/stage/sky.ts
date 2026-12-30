import * as THREE from 'three';
import { GLSL, type Shared } from './paint';

const FRAGMENT = /* glsl */ `
varying vec3 vDir;
${GLSL}
uniform vec3 uSeal;
float cloudShape(vec2 p) {
  vec2 w = vec2(fbm(p * 0.9 + 1.7), fbm(p * 0.9 + 8.3)) - 0.5;
  float base = fbm(p * 0.48 + w * 0.62 + uTime * 0.0035 + 2.6);
  return base + 0.24 * (fbm(p * 2.7 + w * 2.0) - 0.5);
}
float ring(float r, float at, float w) { return smoothstep(w, w * 0.25, abs(r - at)); }
// Yarım kalmış mühür: iki ince çember, çentikler ve düğümler; geri kalanı çizilmemiş.
float seal(vec3 d) {
  vec3 x = normalize(cross(vec3(0, 1, 0), uSeal)), y = cross(uSeal, x);
  float z = dot(d, uSeal);
  if (z < 0.7) return 0.0;
  vec2 p = vec2(dot(d, x), dot(d, y)) / z / 0.27;
  float r = length(p), a = atan(p.y, p.x), k = (a + PI) / (2.0 * PI);
  float drawn = smoothstep(0.31, 0.36, k) * (1.0 - smoothstep(0.90, 0.97, k)), w = 0.0045;
  float c = ring(r, 1.0, w * 1.5) + 0.7 * ring(r, 0.94, w) + 0.35 * ring(r, 1.045, w * 0.8);
  c += 0.6 * ring(fract(k * 72.0), 0.5, 0.06) * step(0.945, r) * step(r, 0.995);
  for (int i = 0; i < 5; i++) {
    float n = 2.0 * PI * (0.375 + 0.132 * float(i)) - PI; vec2 q = p - vec2(cos(n), sin(n));
    float l = length(q);
    c += ring(l, 0.062, w * 1.3) + smoothstep(0.018, 0.006, l) + 0.7 * smoothstep(w, 0.0, min(abs(q.x), abs(q.y))) * smoothstep(0.135, 0.03, l);
  }
  return c * drawn + 0.10 * exp(-abs(r - 0.98) * 16.0) * drawn;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyTone(d);
  // Geniş fırça darbeleri: gökyüzünün kendisi de boya.
  vec2 s = vec2(d.x * 5.0 - d.z * 3.4, d.y * 15.0); s.y += 0.28 * s.x;
  c *= 0.955 + 0.09 * noise(s * vec2(1.4, 5.0)) + 0.045 * (noise(s * vec2(5.0, 19.0)) - 0.5);
  float up = max(d.y, 0.0);
  if (d.y > 0.0) {
    vec2 p = d.xz / (up + 0.16) * 1.25, sun = normalize(uSun.xz) * 0.16;
    float dens = cloudShape(p), lit = clamp((dens - cloudShape(p + sun)) * 5.0 + 0.5, 0.0, 1.0);
    float cover = smoothstep(0.53, 0.61, dens) * smoothstep(0.015, 0.10, d.y);
    float side = pow(max(dot(d, uSun), 0.0), 3.0);
    vec3 shade = mix(ink(134., 112., 178.), ink(196., 124., 150.), side), light = mix(ink(255., 214., 190.), ink(255., 206., 140.), side);
    float stroke = noise(p * vec2(9.0, 15.0) + dens * 7.0);
    vec3 cloud = mix(shade, light * 1.06, smoothstep(0.2, 0.85, lit + 0.32 * (stroke - 0.5)));
    cloud = mix(cloud, light, 0.35 * smoothstep(0.62, 0.52, dens));
    c = mix(c, mix(cloud, c, 0.12 + 0.5 * exp(-up * 9.0)), cover * (1.0 - 0.55 * uDark));
  }
  float disc = dot(d, uSun);
  c += ink(255., 214., 150.) * (smoothstep(0.99950, 0.99968, disc) * 2.5 + 0.35 * smoothstep(0.9965, 0.9996, disc));
  c = mix(c, ink(255., 238., 178.) * 1.15, min(1.0, seal(d)));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const createSky = (shared: Shared, seal: THREE.Vector3): THREE.Mesh => {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...shared, uSeal: { value: seal.clone().normalize() } },
    vertexShader: /* glsl */ `varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `#define PI 3.14159265\n${FRAGMENT}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m);
  dome.frustumCulled = false;
  dome.renderOrder = 1;
  return dome;
};
