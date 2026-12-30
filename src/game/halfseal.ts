import { BufferGeometry, CustomBlending, Float32BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { Burst, type Matter } from '../creatures/koruyucu/burst';
import { Mood } from '../creatures/koruyucu/mood';
import { CELL } from '../fx/particles/atlas';

/** Yarıçap m; ağın halka ve dilim sayısı; yerden pay. */
const SIZE = 10.5, RINGS = 14, SLICES = 72, LIFT = 0.14;
/** Yarım mühür bu uzaklıkta belirir, bu kadar metrede açılır. */
export const SHOWN = 130;
const FADE = 40;
/** Kiriş sayısı ve sırayla çizildikleri pay: [ilki, aralık, süre]. */
const CHORDS = 8, CHORD_TIME = [0.34, 0.1, 0.12] as const;
const FLASH = 1.5, WARM = 2.4;
/** Mühür çizilirken alanın havası; tamamlanınca söner. */
const AIR = { dark: 0.42, gale: 1 };
/** Kapanıştan sonra saçılanların söneceği süre, sn. */
const SETTLE = 4;
const GOLD: Matter = {
  stone: '#8d7f74', dust: '#d9bd8e', ink: '#fff0c8', edge: '#ffc45a', shed: { cell: CELL.wisp, color: '#ffd98a', size: 0.24, glow: 1 },
  scar: { deep: '#2a1b18', lip: '#b89a72' }, rubble: { flat: 0.7 },
};

const VERTEX = /* glsl */ `
varying vec2 at;
void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = /* glsl */ `
varying vec2 at;
uniform float drawn, warmth, flash, clock, shown;
const float TAU = 6.2831853;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
/** Fırça çizgisi: x eksene uzaklık, w yarı en; s boyunca kuruyan fırça ve titreyen kenar. */
vec2 stroke(float x, float w, float s, float px) {
  float edge = w * (.72 + .5 * noise(vec2(s * 9., w * 700.)));
  float body = smoothstep(edge + px, edge - px, abs(x));
  float dry = .5 + .5 * smoothstep(.22, .55, noise(vec2(s * 46., x / w * 2.2)));
  return vec2(body * dry, exp(-abs(x) / (w * 5.)));
}
/** Çizilen payın kesimi ve ucundaki parlak baş. */
vec2 cut(float s, float done) { return vec2(step(s, done), done > .001 && done < .999 ? exp(-max(0., done - s) * 26.) * step(s, done) : 0.); }
vec3 ink;
void lay(vec2 line, vec2 part, float weight) { ink.x = max(ink.x, line.x * part.x * weight); ink.y = max(ink.y, line.y * part.x * weight); ink.z += line.x * part.y * 1.6 + line.y * part.y * .5; }
void main() {
  vec2 q = at * (1. + .008 * (noise(at * 7.) - .5));
  float rad = length(q), px = fwidth(rad) * .9 + .0006, turn = fract(atan(q.x, q.y) / TAU + .5);
  ink = vec3(0.);
  float outer = mix(.5, 1., smoothstep(0., .42, drawn)), inner = mix(.5, 1., smoothstep(.62, .92, drawn));
  lay(stroke(rad - .93, .0125, turn, px), cut(turn, outer), 1.);
  lay(stroke(rad - .865, .0045, turn + 2., px), cut(turn, outer), .8);
  lay(stroke(rad - .975, .0035, turn + 5., px), cut(turn, outer), .6);
  float tick = abs(fract(turn * 48.) - .5) / 48. * TAU * rad;
  lay(vec2(smoothstep(.0055 + px, .0055 - px, tick) * step(.875, rad) * step(rad, .915), 0.), cut(turn, outer), .7);
  lay(stroke(rad - .40, .009, turn + 7., px), cut(1. - turn, inner), .95);
  lay(stroke(rad - .345, .004, turn + 9., px), cut(1. - turn, inner), .7);
  for (int i = 0; i < ${CHORDS}; i++) {
    float k = float(i), order = mod(k, 2.) * 4. + floor(k / 2.);
    float a = (k + .5) / ${CHORDS}. * TAU, b = a + 3. / ${CHORDS}. * TAU;
    vec2 p = -vec2(sin(a), cos(a)) * .865, d = -vec2(sin(b), cos(b)) * .865 - p; float len = length(d); d /= len;
    float along = dot(q - p, d) / len, off = dot(q - p, vec2(-d.y, d.x));
    float done = order < 4. ? 1. : clamp((drawn - ${CHORD_TIME[0].toFixed(2)} - (order - 4.) * ${CHORD_TIME[1].toFixed(2)}) / ${CHORD_TIME[2].toFixed(2)}, 0., 1.);
    float inside = step(0., along) * step(along, 1.) * smoothstep(.40, .41, rad);
    lay(stroke(off, .0065, along + k, px) * inside, cut(along, done), .85);
    // Düğüm: çemberde küçük halka ve dört kollu yıldız.
    vec2 o = q + vec2(sin(a), cos(a)) * .93; float r = length(o); vec2 t = vec2(dot(o, vec2(cos(a), -sin(a))), dot(o, vec2(sin(a), cos(a))));
    vec2 knot = stroke(r - .052, .006, atan(t.x, t.y) / TAU + k, px) + vec2(smoothstep(.11, .0, abs(t.y)) * smoothstep(.007 + px, .007 - px, abs(t.x)) + smoothstep(.11, .0, abs(t.x)) * smoothstep(.007 + px, .007 - px, abs(t.y)), 0.);
    lay(knot, vec2(step((k + .5) / ${CHORDS}., outer), 0.), 1.);
  }
  // Orta: üç kollu kıvrım, son çizilen.
  float arm = fract(turn * 3. + rad * 1.9), curl = (arm - .5) / 3. * TAU * rad, last = mix(.45, 1., smoothstep(.78, 1., drawn));
  lay(stroke(curl, .010 * smoothstep(.0, .2, rad), rad * 2., px) * step(rad, .33) * step(.05, rad), cut(rad / .33, last), .9);
  float worn = mix(.42 + .58 * smoothstep(.3, .62, noise(at * 5. + 3.)), 1., smoothstep(0., .5, drawn));
  float breath = .72 + .28 * sin(clock * 1.7 - rad * 3.);
  float hot = warmth * breath;
  vec3 dust = vec3(.62, .52, .36), gold = vec3(1., .66, .24), white = vec3(1., .93, .74);
  float line = ink.x * worn;
  vec3 glow = gold * line * hot * 1.15 + white * line * smoothstep(.9, 2.4, hot) * .45 + gold * ink.y * worn * hot * hot * .1 + white * ink.z * 1.9;
  float wave = exp(-pow((rad - flash * 1.15) * 9., 2.)) * (1. - flash) * step(.001, flash);
  glow += white * (line * (1. - flash) * step(.001, flash) * 1.3 + wave * .7);
  float cover = line * mix(.62, .25, min(1., hot));
  float gone = shown * smoothstep(1., .985, rad);
  gl_FragColor = vec4((glow + dust * cover * (.55 + .25 * hot)) * gone, cover * gone);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const uniforms = () => ({ drawn: { value: 0 }, warmth: { value: 0 }, flash: { value: 0 }, clock: { value: 0 }, shown: { value: 0 } });

/** Yatıştırılmış koruyucunun yerdeki yarım mührü. Beklerken soluk bir iz, hazırken ılık; doğuşta çizgi çizgi tamamlanır, alanın havası da döner. */
export class HalfSeal {
  private readonly look = uniforms();
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly mood: Mood;
  private readonly center = new Vector3();
  private readonly out = new Vector3();
  private burst: Burst | null = null;
  private since = Infinity;
  private warm = 0;
  private spark = 0;
  private laid = false;

  constructor(private readonly ctx: GameContext, /** Yarıçap, m. */ private readonly size = SIZE) {
    this.mood = new Mood(ctx.atmosphere, 1.6);
    const g = new BufferGeometry(), index: number[] = [], uv: number[] = [], n = (RINGS + 1) * (SLICES + 1);
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SLICES; i++) {
      const r = j / RINGS, a = (i / SLICES) * Math.PI * 2, k = j * (SLICES + 1) + i;
      uv.push(Math.sin(a) * r, Math.cos(a) * r);
      if (j < RINGS && i < SLICES) index.push(k, k + SLICES + 1, k + 1, k + 1, k + SLICES + 1, k + SLICES + 2);
    }
    g.setIndex(index); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3));
    this.mesh = new Mesh(g, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.look, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
    ctx.scene.add(this.mesh);
  }

  /** Yere serer; `at` durağın kendisi, yükseltisiyle. */
  lay(at: Vector3): void {
    if (this.laid && this.center.equals(at)) return;
    this.laid = true; this.center.copy(at);
    const { ctx: { terrain }, mesh: { geometry } } = this, p = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), raise = at.y - terrain.heightAt(at.x, at.z) + LIFT;
    for (let i = 0; i < p.count; i++) { const x = at.x + uv.getX(i) * this.size, z = at.z + uv.getY(i) * this.size; p.setXYZ(i, x, terrain.heightAt(x, z) + raise, z); }
    p.needsUpdate = true;
  }
  /** `away` oyuncunun uzaklığı; `warm` hazır; `drawn` 0 yarım, 1 tam. */
  show(away: number, warm: boolean, drawn: number): void {
    const { look } = this;
    look.shown.value = Math.min(1, Math.max(0, (SHOWN - away) / FADE));
    look.drawn.value = drawn;
    this.warm = drawn > 0 ? WARM * (0.35 + 0.65 * drawn) : warm ? 0.55 : 0.03;
    this.mesh.visible = look.shown.value > 0;
  }
  hide(): void { this.mesh.visible = false; }

  /** Çizim başladı: hava kararır, rüzgâr döner. */
  open(): void { this.mood.dark = AIR.dark; this.mood.gale = AIR.gale; this.burst ??= new Burst(this.ctx, this.ctx.scene, GOLD); this.since = Infinity; }
  /** Kapandı: ışık dalgası, sarsıntı. */
  close(): void {
    const { ctx, center: { x, z }, burst } = this;
    this.since = 0;
    this.mood.dark = this.mood.gale = 0;
    ctx.atmosphere.impulse(x, z, 26, 2.6, 1.4);
    ctx.cameraFx.shake(0.4, 0.7);
    ctx.audio.play('seal_close', { at: this.center });
    if (!burst) return;
    for (let i = 0; i < 3; i++) burst.arc(this.out.copy(this.center).setY(this.center.y + 0.6 + i * 1.6), SIZE * (0.55 + 0.16 * i), i * 2.1, 5, 0.7 - 0.15 * i, { grow: 1.5, rise: 2, fade: 0.8, draw: 0.24, delay: i * 0.07 });
  }
  /** Yarıda kaldı. */
  drop(): void { this.mood.dark = this.mood.gale = 0; this.since = Math.min(this.since, SETTLE); }

  update(dt: number): void {
    const { look, burst, center } = this;
    look.clock.value += dt;
    look.warmth.value += (this.warm - look.warmth.value) * Math.min(1, dt * 3);
    this.since += dt;
    look.flash.value = this.since < FLASH ? this.since / FLASH : 0;
    this.mood.update(dt);
    if (!burst) return;
    this.spark++;
    const { value: drawn } = look.drawn;
    // Çizginin başı kıvılcım saçar.
    if (this.mesh.visible && this.mood.gale > 0 && this.spark % 3 === 0) {
      const head = (0.5 + 0.5 * Math.min(1, drawn / 0.42)) * Math.PI * 2, r = SIZE * 0.93, y = center.y + 0.3;
      if (drawn < 0.42) burst.sparks(this.out.set(center.x - Math.sin(head) * r, y, center.z - Math.cos(head) * r), 3, 3);
      burst.shed(this.out.set(center.x + Math.sin(this.spark * 2.4) * r * 0.8, y, center.z + Math.cos(this.spark * 2.4) * r * 0.8), 1, 1.6);
    }
    burst.update(dt);
    if (this.mood.gale === 0 && this.since > SETTLE) { burst.dispose(); this.burst = null; }
  }
  clear(): void { this.mood.release(); this.hide(); this.since = Infinity; this.burst?.dispose(); this.burst = null; }
  dispose(): void { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
