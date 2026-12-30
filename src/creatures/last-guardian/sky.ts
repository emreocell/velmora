import * as T from 'three';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const VERTEX = /* glsl */ `
  varying vec3 dir;
  void main() { dir = position; vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 50., 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }`;
/** Takımyıldızlar: yıldız ızgarası, komşular arasında ince çizgiler ve kuşak gibi geçen bulutsu. */
const FRAGMENT = /* glsl */ `
  uniform float clock, show; varying vec3 dir;
  ${NOISE}
  vec2 star(vec2 id) { return id + .5 + (hash22(id + 11.) - .5) * .72; }
  float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; float t = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * t) + step(t, .07) * .02 + step(.93, t) * .02; }
  void main() {
    vec3 d = normalize(dir); float high = smoothstep(.10, .34, d.y);
    if (high <= 0. || show < .01) discard;
    vec2 p = d.xz / (d.y + .55) * 4.2 + vec2(clock * .004, 0.), id = floor(p); float px = fwidth(p.x) + fwidth(p.y);
    vec3 c = vec3(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = id + vec2(x, y), s = star(g); float own = hash12(g + 5.), r = length(p - s), big = step(.35, own);
      c += vec3(1.5, 1.75, 2.4) * big * (smoothstep(.045 * own + px, .0, r) + .22 * exp(-r * 22.)) * (.75 + .25 * sin(clock * 2. + own * 30.));
      if (own > .42) c += vec3(.42, .55, .95) * smoothstep(px * .9 + .003, .0, line(p, s, star(g + (own > .7 ? vec2(1., 0.) : vec2(0., 1.))))) * .75;
    }
    vec2 f = p * 9.; vec2 fi = floor(f); float fine = hash12(fi); c += vec3(.8, .85, 1.1) * step(.86, fine) * smoothstep(.16, .0, length(fract(f) - .5)) * fine;
    float band = exp(-pow(p.x * .55 + p.y * .8 + .5 * (vnoise(p * .9) - .5), 2.) * 1.4), mist = fbm(p * 1.7 + 4.), dark = smoothstep(.45, .7, fbm(p * 2.6 + 9.));
    c += band * mix(vec3(.10, .12, .42), vec3(.50, .26, .62), mist) * smoothstep(.3, .8, mist) * (1. - .7 * dark) * 1.1;
    float night = high * show * smoothstep(.30, .55, fbm(p * .55 + vec2(clock * .01, 2.)) + .16 * d.y);   // bulutların arasından açılan gece
    gl_FragColor = vec4(c + vec3(.022, .040, .115), night * .9);
    #include <colorspace_fragment>
  }`;

/** Tacın açtığı gece: bulutların arasından beliren takımyıldızlar. */
export class Sky {
  target = 0;
  private readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  constructor(parent: T.Object3D) {
    this.mesh = new T.Mesh(new T.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: T.BackSide, uniforms: { ...paintUniforms, clock: { value: 0 }, show: { value: 0 } } }));
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = -1;
    parent.add(this.mesh);
  }
  update(dt: number, clock: number): void {
    const { show, clock: c } = this.mesh.material.uniforms;
    show!.value = T.MathUtils.damp(show!.value as number, this.target, 0.9, dt);
    c!.value = clock;
    this.mesh.visible = show!.value > 0.01;
  }
  clear(): void { this.target = 0; this.mesh.material.uniforms.show!.value = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
