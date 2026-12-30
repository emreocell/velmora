/** Silahların ışıkları: takımyıldız, ışıktan kiriş ve yelken (`isik`), namluyu saran mürekkep (`duman`), belirme çizgisi. */
import { CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, type IUniform, type Texture, type Vector4 } from 'three';
import { paintUniforms } from '../../render/uniforms';
import type { Cut } from './crown';
import { heroGhost } from './material';

/** Silah bu yüksekliğe dek çizilmiştir (kendi uzayında y, m); tamamı görünürken çok büyüktür. */
export interface Drawn { value: number }
export const WHOLE = 1e3;
/** Yarığın dünyadaki düzlemi: xyz yarığa bakan yön, w ondaki yer; ötesinde kalan çizilmez. */
export interface Slit { value: Vector4 }
/** Düzlemin gerisinde kalan pay; `at` dünya noktası. */
export const SLIT = 'uniform vec4 uSlit; float slitOf(vec3 at) { return uSlit.w - dot(uSlit.xyz, at); }';

const VERTEX = /* glsl */ `
  attribute vec4 color; attribute float aHigh; varying float vHigh; varying vec2 vUv; varying vec4 vTint; varying float vHeight; varying vec3 vPlace;
  #include <morphtarget_pars_vertex>
  uniform float uTime; uniform vec3 uLag;
  void main() {
    vUv = uv; vTint = color; vHigh = aHigh;
    #include <begin_vertex>
    #include <morphtarget_vertex>
    vHeight = transformed.y;
    #ifdef SMOKE
      float t = color.a, loose = sin(3.1416 * t); float a = uTime * 1.3 + color.r * 19.0;
      transformed += loose * vec3(0.014 * sin(a + t * 9.0), 0.012 * sin(a * 0.7 + t * 6.0), 0.018 * cos(a * 0.9 + t * 8.0)) + uLag * loose * (0.4 + color.r);
    #endif
    #include <project_vertex>
    vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
  }`;
const COMMON = /* glsl */ `
  uniform sampler2D map; uniform float uTime, uDrawn, uGhost; uniform vec2 uCut; varying float vHigh; varying vec2 vUv; varying vec4 vTint; varying float vHeight; varying vec3 vPlace; ${SLIT}`;
const GLOW = /* glsl */ `${COMMON}
  uniform float uPower;
  void main() {
    if (vHeight > uDrawn || vHigh < uCut.x || slitOf(vPlace) < 0.0 || uGhost > 0.5) discard;
    bool sail = vUv.x > 0.625 && vUv.x < 0.75 && vUv.y > 0.875;
    if (!sail && !gl_FrontFacing) discard;
    vec3 tex = texture2D(map, vUv).rgb; float run = 0.5 + 0.5 * sin(6.2832 * (vTint.a - uTime * 0.32)), pulse = 0.66 + 0.75 * run * run * run;
    if (sail) {
      vec3 c = tex * vTint.rgb * (0.62 + 0.30 * run); gl_FragColor = vec4(c * 0.62, 0.50);
    } else {
      vec2 cell = abs(fract(vUv * 8.0) - 0.5); float card = vUv.x < 0.5 ? smoothstep(0.48, 0.42, max(cell.x, cell.y)) : 1.0;
      float k = tex.r * card; vec3 c = mix(vTint.rgb * vTint.rgb, vec3(1.0, 0.92, 0.72), smoothstep(0.80, 1.0, k) * 0.7) * k * pulse * uPower;
      gl_FragColor = vec4(c, min(0.95, k * 1.1));
    }
    #include <colorspace_fragment>
  }`;
const SMOKE = /* glsl */ `${COMMON}
  void main() {
    if (vHeight > uDrawn || vHigh < uCut.x || slitOf(vPlace) < 0.0 || uGhost > 0.5) discard;
    float t = vTint.a, across = (vUv.y - 0.9375) * 16.0, span = 0.2, run = fract(t * 0.5 - uTime * 0.07 + vTint.r) , lead = fract(run + 0.5), k = texture2D(map, vec2(0.775 + span * run, vUv.y)).r, l = texture2D(map, vec2(0.775 + span * lead, vUv.y)).r;
    float body = mix(l, k, smoothstep(0.0, 0.2, min(run, 1.0 - run))), ends = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.72, t), rag = smoothstep(1.0, 0.45, abs(across));
    float a = smoothstep(0.10, 0.62, (body + 0.22) * rag) * ends;
    vec3 c = mix(vec3(0.030, 0.018, 0.085), vec3(0.115, 0.070, 0.255), body * body);
    float mote = smoothstep(0.985, 1.0, sin(t * 210.0 + vTint.r * 40.0) * sin(across * 9.0 + t * 60.0 + uTime));
    gl_FragColor = vec4((c + mote * vec3(1.0, 0.7, 0.3)) * a * 0.78, a * 0.78);
    #include <colorspace_fragment>
  }`;

/** Kısılmış alfa ile eklenir: gündüz gökyüzünün önünde de okunur, geceleyin parlar. */
const blend = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
/** Işığın gücü, sahne birimi. */
export const POWER = 1.25;

export interface Shine { lag: IUniform<Vector3>; glow: ShaderMaterial; smoke: ShaderMaterial }
export function shine(map: Texture, drawn: Drawn, cut: Cut, power: IUniform<number>, slit: Slit): Shine {
  const lag = { value: new Vector3() }, uniforms = { map: { value: map }, uTime: paintUniforms.uTime, uDrawn: drawn, uCut: cut, uSlit: slit, uGhost: heroGhost, uPower: power, uLag: lag };
  const make = (fragmentShader: string, defines: Record<string, string>): ShaderMaterial => new ShaderMaterial({ ...blend, uniforms, vertexShader: VERTEX, fragmentShader, defines });
  return { lag, glow: make(GLOW, {}), smoke: make(SMOKE, { SMOKE: '' }) };
}
