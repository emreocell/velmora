/** Dev dövüşünde kesit: kameranın dibindeki, kahramanı ve devin göğsünü örten yapı noktalı saydamlaşır. */
import type { Material } from 'three';
import { Vector4 } from 'three';

/** `hero` xyz göğsü, w açılma payı 0..1; `giant` xyz göğsü, w göğsünün yarı eni, m. Kamera yazar, yapılar okur. */
export const cutaway = { hero: { value: new Vector4() }, giant: { value: new Vector4() } };

/** Kahramana giden çizginin açık yarıçapı, merceğin çevresi ve devin önünde kalan pay; m ve 0..1. Kahramanın bastığı yer hiç açılmaz. */
const CUTAWAY = /* glsl */`
uniform vec4 uCutHero, uCutGiant;
float solidLeft(vec3 p, float walls){
  if (p.y < uCutHero.y - 1.3) return 1.;
  vec3 q = p - cameraPosition, hero = uCutHero.xyz - cameraPosition, giant = uCutGiant.xyz - cameraPosition;
  float t = dot(q, hero) / dot(hero, hero), g = dot(q, giant) / dot(giant, giant);
  // Kahramanın ardı, merceğin dışı ve basılan yer hep dolu: ekranın çoğu burada döner.
  if (dot(q, q) > 30.25) {
    vec3 edge = q - hero * clamp(t, 0., 1.);
    if (t >= 1. || dot(edge, edge) > 2.1 * 2.1) {
      if (walls == 0. || g >= .92) return 1.;
      vec3 side = q - giant * g;
      float radius = 1.1 * uCutGiant.w * max(g, .12);
      if (dot(side, side) > radius * radius) return 1.;
    }
  }
  float line = (1. - smoothstep(1.1, 2.1, distance(q, hero * clamp(t, 0., 1.)))) * (1. - smoothstep(.93, 1., t));
  float lens = 1. - smoothstep(3., 5.5, length(q));
  float chest = (1. - smoothstep(.7, 1.1, distance(q, giant * g) / (uCutGiant.w * max(g, .12)))) * (1. - smoothstep(.78, .92, g)) * .88 * walls;
  float above = smoothstep(uCutHero.y - 1.3, uCutHero.y - .8, p.y);
  return 1. - uCutHero.w * above * max(max(line, lens), chest);
}`;

/** Boyalı malzemeye kesiti takar; pay sıfırken yalnız bir karşılaştırmadır. `walls` devin göğsünü örteni de açar. */
export function openable<M extends Material>(m: M, walls: boolean): M {
  const own = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}-kesit-${walls}`;
  m.onBeforeCompile = (shader, renderer) => {
    own(shader, renderer); shader.uniforms.uCutHero = cutaway.hero; shader.uniforms.uCutGiant = cutaway.giant;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${CUTAWAY}\nvoid main() {\n  if (uCutHero.w > 0.) { float left = solidLeft(vPaintWorld, ${walls ? '1.' : '0.'}); if (left < 1. && hash12(gl_FragCoord.xy) >= left) discard; }`);
  };
  return m;
}
