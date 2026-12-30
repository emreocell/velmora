/** Kesit: kahramanı örten ince yapı bir gövdelik, dev dövüşünde merceğin çevresi ve devin göğsü de açılır. Açıklığın kenarı fırça darbesi gibi biter. */
import type { Material } from 'three';
import { Vector3, Vector4 } from 'three';

/** `hero` xyz göğsü, w dev dövüşünün payı 0..1; `giant` xyz göğsü, w göğsünün yarı eni, m; `eye` omuz kamerasının yeri: film ve fotoğraf kamerasında kesit yoktur. Kamera yazar, yapılar okur. */
export const cutaway = { hero: { value: new Vector4() }, giant: { value: new Vector4() }, eye: { value: new Vector3(Infinity, Infinity, Infinity) } };

/** Çizen kamera omuz kamerasıysa 1. Yaprak da bunu okur. */
export const AT_SHOULDER = /* glsl */`
uniform vec3 uCutEye;
float atShoulder(){ return 1. - smoothstep(.3, 1.5, distance(cameraPosition, uCutEye)); }`;

/** Dövüşte çizginin açık yarıçapı, merceğin çevresi ve devin önünde kalan pay; m ve 0..1. Kahramanın bastığı yer hiç açılmaz. */
const CUTAWAY = /* glsl */`
uniform vec4 uCutHero, uCutGiant;${AT_SHOULDER}
/** Yürürken: yanından geçilen duvar dolu kalsın diye yalnız kahramanın gövdesini örten kadar, bir de merceğe değen. */
float bodyCut(vec3 q, vec3 hero, float t, float spread){
  vec3 aside = q - hero * clamp(t, 0., 1.);
  float beside = length(vec2(length(aside.xz), aside.y * .45)) / (spread * mix(.34, .5, clamp(t, 0., 1.)));
  return max((1. - smoothstep(1.1, 1.5, beside)) * (1. - smoothstep(.91, .985, t)), 1. - smoothstep(.35, .9, length(q) / spread));
}
float giantCut(vec3 q, vec3 hero, float t, float walls){
  vec3 giant = uCutGiant.xyz - cameraPosition; float g = dot(q, giant) / dot(giant, giant);
  float line = (1. - smoothstep(1.35, 1.8, distance(q, hero * clamp(t, 0., 1.)))) * (1. - smoothstep(.93, 1., t));
  float lens = 1. - smoothstep(3.7, 4.7, length(q));
  float chest = (1. - smoothstep(.82, 1., distance(q, giant * g) / (uCutGiant.w * max(g, .12)))) * (1. - smoothstep(.78, .92, g)) * walls;
  return max(max(line, lens), chest);
}
float solidLeft(vec3 p, float walls, float spread){
  if (p.y < uCutHero.y - 1.3) return 1.;
  vec3 q = p - cameraPosition, hero = uCutHero.xyz - cameraPosition; float t = dot(q, hero) / dot(hero, hero), cut = 0.;
  if (uCutHero.w < 1. && t < 1.) cut = bodyCut(q, hero, t, spread) * (1. - uCutHero.w);
  if (uCutHero.w > 0.) cut = max(cut, giantCut(q, hero, t, walls) * uCutHero.w);
  return cut > 0. ? 1. - cut * atShoulder() * smoothstep(uCutHero.y - 1.3, uCutHero.y - .8, p.y) : 1.;
}
/** Dünyada duran darbeler; açılma arttıkça önce araları, sonra kendileri silinir. */
float dab(vec3 p){ vec2 at = vec2(p.x + p.z * .8, p.y * 2.2 - p.x * .4 + p.z * .3); return .06 + .88 * (vnoise(at * 7.) * .6 + vnoise(at * 19. + 7.) * .4); }`;

/** Boyalı malzemeye kesiti takar. `walls` devin göğsünü örteni de açar; `spread` açıklığın eninin katı: gövde yarım kalmasın diye bütün kalınlığıyla açılır. */
export function openable<M extends Material>(m: M, walls: boolean, spread = 1): M {
  const own = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}-kesit-${walls}-${spread}`;
  m.onBeforeCompile = (shader, renderer) => {
    own(shader, renderer); Object.assign(shader.uniforms, { uCutHero: cutaway.hero, uCutGiant: cutaway.giant, uCutEye: cutaway.eye });
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${CUTAWAY}\nvoid main() {\n  float left = solidLeft(vPaintWorld, ${walls ? '1.' : '0.'}, ${spread.toFixed(1)}); if (left < 1. && left < dab(vPaintWorld)) discard;`);
  };
  return m;
}
