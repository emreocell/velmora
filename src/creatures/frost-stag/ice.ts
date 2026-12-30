import * as T from 'three';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const SIDES = 6;
/** Kıymığın kesiti: [yükseklik payı, yarıçap payı]; son kat uçtur. */
const PROFILE = [[0, 0.8], [0.2, 1], [0.62, 0.7], [0.86, 0.34], [1, 0]] as const;
/** Kümedeki kıymıklar: [boy, kalınlık, dışa yatış, yön]. Büyük olan ortada, ötekiler dibinden ayrılır. */
const CLUSTERS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[1, 0.105, 0, 0], [0.56, 0.075, 0.5, 0.6], [0.4, 0.06, 0.72, 2.7], [0.48, 0.066, 0.55, 4.6]],
  [[1, 0.125, 0.04, 1], [0.7, 0.085, 0.3, 3.3], [0.34, 0.06, 0.85, 5.2]],
  [[1, 0.085, 0, 0], [0.8, 0.075, 0.2, 2], [0.5, 0.06, 0.45, 4.1], [0.3, 0.05, 0.9, 5.7], [0.36, 0.05, 0.8, 0.9]],
  [[0.78, 0.1, 0, 0], [0.42, 0.1, Math.PI, 0]],
];
/** Fırlatılan iki uçlu mızrak. */
export const LANCE = 3;

const VERTEX = /* glsl */ `
  attribute vec2 rib; varying vec2 face; varying vec3 world, n, own; varying float tall;
  void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    vec4 w = m * vec4(position, 1.); world = w.xyz; face = rib; own = position; tall = position.y;
    n = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w;
  }`;
/** Saydam buz: kalın yeri koyu turkuaz, ucu süt beyazı, sırtları ışık tutar, içinde çatlak damarlar yürür. */
const FRAGMENT = /* glsl */ `
  varying vec2 face; varying vec3 world, n, own; varying float tall;
  ${NOISE}${LIGHT}${SHADOW}${FOG}
  void main() {
    vec3 v = normalize(cameraPosition - world), m = normalize(n);
    float ridge = min(face.x, 1. - face.x) * face.y, line = smoothstep(.16, .02, ridge) , thin = smoothstep(.1, 1., tall), rim = pow(1. - abs(dot(m, v)), 2.);
    vec2 in1 = vec2(own.x * 9. + own.z * 7., own.y * 3.2) - v.xz * .55;
    float vein = vnoise(in1 * 2.1), crack = smoothstep(.05, .0, abs(vnoise(in1 * vec2(1.6, 2.6) + 9.) - .5)) * .6, frost = smoothstep(.55, .85, vnoise(own.xz * 16. + own.y * 11.) + .55 * thin - .1);
    float sun = max(0., dot(m, normalize(uSunDir)) * .6 + .4), shade = sunShadow(world, m, length(cameraPosition - world), vec2(0.), 0.);
    vec3 light = uAmbientSky * 1.05 + uSunColor * sun * shade * .5;
    vec3 c = mix(vec3(.05, .33, .46), vec3(.34, .74, .82), smoothstep(.15, .85, vein * .7 + thin * .6));
    c = mix(c, vec3(.80, .94, .97), max(frost * .8, thin * .35));
    c = (c + crack * vec3(.3, .4, .42)) * light;
    c += (line * vec3(.62, .82, .86) + rim * vec3(.20, .46, .52)) * (.35 + .65 * light);
    float s = pow(max(0., dot(reflect(-v, m), normalize(uSunDir))), 26.) * shade;
    c += s * uSunColor * .55;
    gl_FragColor = vec4(paintFog(c, world), clamp(.70 + .3 * max(line, max(rim, frost)) + .15 * (1. - thin), 0., .97));
    #include <colorspace_fragment>
  }`;

/** Boyu 1 olan sivri kıymık kümesi; dibi sıfırda. */
export function shard(kind: number): T.BufferGeometry {
  const at: number[] = [], rib: number[] = [], normal: number[] = [], index: number[] = [], p = new T.Vector3(), n = new T.Vector3(), lean = new T.Quaternion(), axis = new T.Vector3();
  CLUSTERS[kind]!.forEach(([size, wide, tilt, yaw], c) => {
    lean.setFromAxisAngle(axis.set(Math.cos(yaw), 0, -Math.sin(yaw)), tilt);
    const corner = (s: number): number => ((s % SIDES) + 0.34 * Math.sin((s % SIDES) * 4.3 + c * 2 + kind)) * Math.PI * 2 / SIDES, fat = (s: number): number => 1 + 0.26 * Math.sin((s % SIDES) * 2.9 + c + kind * 5);
    for (let s = 0; s < SIDES; s++) {
      const base = at.length / 3, a0 = corner(s), a1 = corner(s + 1) + (s === SIDES - 1 ? Math.PI * 2 : 0), mid = (a0 + a1) / 2;
      PROFILE.forEach(([h, r], k) => {
        const slope = k < 2 ? -0.05 : 0.22;
        for (const [a, f, e] of [[a0, fat(s), 0], [a1, fat(s + 1), 1]] as const) {
          p.set(Math.sin(a) * r * f * wide + 0.03 * h * Math.sin(c * 3 + kind), h * size, Math.cos(a) * r * f * wide).applyQuaternion(lean);
          // Yüz normali kenara doğru yuvarlanır; sırtlar bıçak gibi kırılmaz.
          n.set(Math.sin(mid + (a - mid) * 0.42), slope, Math.cos(mid + (a - mid) * 0.42)).normalize().applyQuaternion(lean);
          at.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); rib.push(e, Math.max(0.05, r));
        }
        if (k) { const i = base + k * 2; index.push(i - 2, i - 1, i + 1, i - 2, i + 1, i); }
      });
    }
  });
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('rib', new T.Float32BufferAttribute(rib, 2));
  return g;
}
export const iceMaterial = (): T.ShaderMaterial => new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...paintUniforms }, transparent: true, side: T.DoubleSide });
