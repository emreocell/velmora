/** Yerleşimlerin ışığı: her nokta tek çizimde parıldar, en yakın birkaçı gerçekten aydınlatır. */
import { AdditiveBlending, type Camera, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, PointLight, ShaderMaterial, type Scene, Sphere, Vector3 } from 'three';
import type { Atmosphere, Quality } from '../../contracts';
import { paintUniforms } from '../../render';
import { FOG } from '../../render/glsl';
import { makePalette, samplePalette } from '../../render/palette';
import { carried } from '../layout';
import { HALL, ISLE } from './data/rootlibrary';
import type { LampSpot } from './types';

const LIGHTS = 2, LIGHTS_LOW = 1;
/** Gerçek ışığın gücü, menzili ve sönüm hızı. */
const POWER = 26, REACH = 15, FADE = 3.5, PICK_EVERY = 0.25, PICK_RADIUS = 45;
/** En yakın ışık gözün bu kadar metre önünden aranır: arkada kalan lamba görünmeden yanmasın. */
const AHEAD = 9;
const focus = new Vector3();
/** Pencere yakın ışık sayılmaz; gerçek ışığı ocak ve fener alır. */
const RANK = { fire: 0, lantern: 0, beacon: 0, window: 14 } as const;
/** Parıltının yarıçapı; gerçek ışığın gündüz payından aldığı. */
const SIZE = { fire: 2.1, lantern: 1.5, window: 1.05, beacon: 5 } as const, DAY_LIGHT = 0.5;
/** Parıltı merceğe bu uzaklıkta söner ve bundan sonra tamdır, m: yüzüne giren fener ekranı kaplamaz. */
const CLOSE = { gone: 1, full: 3 };
/** Ateş bu fırtına koyuluğunda gece sayılır. */
const STORM = 0.7;

const VERTEX = /* glsl */`
attribute vec3 aAt; attribute vec4 aTone; attribute vec3 aShape; uniform float uNight, uTime; varying vec2 vUv; varying vec3 vTone; varying vec3 vWorld;
void main() {
  vec4 view = viewMatrix * vec4(aAt, 1.); float dist = -view.z, beat = 1. + aShape.z * (.12 * sin(uTime * 7.3 + aAt.x * 3.) + .08 * sin(uTime * 12.7 + aAt.z * 5.));
  view.xyz *= 1. - min(.5, .45 / max(dist, .5));
  view.xy += position.xy * 2. * max(aShape.x * beat, dist * .0032); vUv = position.xy * 2.; vWorld = aAt;
  vTone = aTone.rgb * aTone.a * mix(aShape.y, 1., uNight) * beat * smoothstep(${CLOSE.gone.toFixed(1)}, ${CLOSE.full.toFixed(1)}, dist); gl_Position = projectionMatrix * view;
}`;
const FRAGMENT = /* glsl */`
varying vec2 vUv; varying vec3 vTone; varying vec3 vWorld; ${FOG}
void main() {
  float r = length(vUv); if (r > 1.) discard;
  float halo = pow(1. - r, 2.6) * .55 + smoothstep(.2, 0., r) * .7; vec3 near = vTone * halo;
  float clear = 1. - clamp(distance(paintFog(vec3(0.), vWorld), vec3(0.)) * .5, 0., .75);
  gl_FragColor = vec4(near * clear, 1.);
}`;

/** Işık kuyusu: kubbe yaprağının deliğinden sarayın avlusuna inen demetler. Boylar m; `gather` demetlerin tepede toplandığı pay, `near` merceğe söndüğü ve tam olduğu uzaklık. */
const WELL = { ...carried('rootlibrary', { x: HALL[0], z: HALL[1] }), foot: ISLE - 1, tall: 46, beams: 11, inner: 5, outer: 19, wide: 2.6, lean: 7, gather: 0.35, near: [5, 14], tone: '#fff0ae', power: 0.5 } as const;
/** Demetler altın açıyla dizilir: hiçbiri ötekinin ardına düşmez. */
const GOLDEN_ANGLE = 2.39996;
const WELL_VERTEX = /* glsl */`
attribute vec3 aFoot; uniform float uTime; varying vec2 vQ; varying float vSeed, vA;
void main() {
  float up = position.y + .5; vec2 out_ = aFoot.xy * mix(1., ${WELL.gather}, up) + vec2(${WELL.lean.toFixed(1)}, 0.) * up;
  vec3 at = vec3(${WELL.x.toFixed(1)}, ${WELL.foot.toFixed(1)}, ${WELL.z.toFixed(1)}) + vec3(out_.x, up * ${WELL.tall.toFixed(1)}, out_.y), eye = cameraPosition - at;
  vec3 side = normalize(cross(vec3(0., 1., 0.), eye)); at += side * position.x * ${WELL.wide.toFixed(1)} * (.5 + aFoot.z) * mix(1.5, .7, up);
  vQ = vec2(position.x * 2., up); vSeed = aFoot.z;
  vA = smoothstep(${WELL.near[0].toFixed(1)}, ${WELL.near[1].toFixed(1)}, length(eye)) * smoothstep(0., .1, up) * smoothstep(1., .6, up) * (.75 + .25 * sin(uTime * .3 + aFoot.z * 40.));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const WELL_FRAGMENT = /* glsl */`
uniform sampler2D uBrush; uniform vec3 uTone; uniform float uTime, uNight; varying vec2 vQ; varying float vSeed, vA;
void main() {
  float b = texture2D(uBrush, vec2(vQ.y * .45 + vSeed + uTime * .004, vQ.x * .16 + vSeed * 7.)).r;
  gl_FragColor = vec4(uTone * (pow(max(0., 1. - abs(vQ.x)), 1.5) * (.55 + .9 * (b - .25)) * vA * (1. - uNight)), 1.);
}`;
function lightWell(night: { value: number }): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry(), strip = new PlaneGeometry(1, 1, 2, 10), foot = new Float32Array(WELL.beams * 3);
  for (let i = 0; i < WELL.beams; i++) { const k = i / (WELL.beams - 1), r = WELL.inner + (WELL.outer - WELL.inner) * Math.sqrt(k), a = i * GOLDEN_ANGLE; foot.set([Math.cos(a) * r, Math.sin(a) * r, (i * 0.618) % 1], i * 3); }
  g.setAttribute('position', strip.getAttribute('position')); g.setIndex(strip.index); g.setAttribute('aFoot', new InstancedBufferAttribute(foot, 3)); g.instanceCount = WELL.beams;
  g.boundingSphere = new Sphere(new Vector3(WELL.x, WELL.foot + WELL.tall / 2, WELL.z), WELL.tall / 2 + WELL.outer);
  const well = new Mesh(g, new ShaderMaterial({ uniforms: { uBrush: paintUniforms.uBrush, uTime: paintUniforms.uTime, uNight: night, uTone: { value: new Color(WELL.tone).multiplyScalar(WELL.power) } }, vertexShader: WELL_VERTEX, fragmentShader: WELL_FRAGMENT, blending: AdditiveBlending, depthWrite: false, transparent: true, side: DoubleSide }));
  well.name = 'isik-kuyusu'; return well;
}

export class Lamps {
  /** Sayısı oyun boyunca sabittir: değişse bütün boyalı malzemeler yeniden derlenir. */
  private readonly points: readonly PointLight[];
  private readonly chosen: (LampSpot | null)[] = Array.from({ length: LIGHTS }, () => null);
  private readonly glow: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly night = { value: 0 };
  /** Yalnız sarayın fenerleri bu yerleşimdeyse kurulur. */ private readonly well: Mesh<InstancedBufferGeometry, ShaderMaterial> | null;
  private readonly palette = makePalette();
  private readonly best: { spot: LampSpot | null; d: number }[] = Array.from({ length: LIGHTS }, () => ({ spot: null, d: 0 }));
  private wait = 0;
  private count = LIGHTS;

  constructor(private readonly scene: Scene, private readonly spots: readonly LampSpot[], quality: Quality) {
    this.points = Array.from({ length: quality === 'low' ? LIGHTS_LOW : LIGHTS }, () => new PointLight('#ffb866', 0, REACH, 2));
    const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1), n = spots.length, at = new Float32Array(n * 3), tone = new Float32Array(n * 4), shape = new Float32Array(n * 3), c = new Color();
    g.setAttribute('position', quad.getAttribute('position')); g.setIndex(quad.index);
    spots.forEach((s, i) => { at.set([s.x, s.y, s.z], i * 3); c.set(s.color); tone.set([c.r, c.g, c.b, s.power], i * 4); shape.set([SIZE[s.kind], s.day, s.kind === 'fire' ? 1 : 0.15], i * 3); });
    g.setAttribute('aAt', new InstancedBufferAttribute(at, 3)); g.setAttribute('aTone', new InstancedBufferAttribute(tone, 4)); g.setAttribute('aShape', new InstancedBufferAttribute(shape, 3)); g.instanceCount = n;
    this.glow = new Mesh(g, new ShaderMaterial({ uniforms: { ...paintUniforms, uNight: this.night }, vertexShader: VERTEX, fragmentShader: FRAGMENT, blending: AdditiveBlending, depthWrite: false, transparent: true }));
    this.glow.frustumCulled = false; this.glow.name = 'pariltilar'; scene.add(this.glow, ...this.points); this.setQuality(quality);
    this.well = spots.some((s) => Math.hypot(s.x - WELL.x, s.z - WELL.z) < WELL.outer) ? lightWell(this.night) : null; if (this.well) scene.add(this.well);
  }

  setQuality(q: Quality): void { this.count = q === 'low' ? LIGHTS_LOW : LIGHTS; }
  /** 0..1: gece ya da fırtına. */
  get level(): number { return this.night.value; }

  update(dt: number, camera: Camera, air: Atmosphere): void {
    this.night.value = Math.max(samplePalette(air.hour, this.palette).stars, Math.min(1, air.darken / STORM));
    if ((this.wait -= dt) <= 0) { this.wait = PICK_EVERY; this.pick(camera.getWorldDirection(focus).multiplyScalar(AHEAD).add(camera.position)); }
    const k = 1 - Math.exp(-FADE * dt);
    this.points.forEach((light, i) => {
      const spot = this.chosen[i], wanted = spot && this.best.some((b) => b.spot === spot) ? POWER * spot.power * Math.max(this.night.value, spot.day * DAY_LIGHT) : 0;
      light.intensity += (wanted - light.intensity) * k;
      if (wanted === 0 && light.intensity < 0.05) this.chosen[i] = null;
    });
    // Sönmüş ışık yeni noktasına taşınır; yanan ışık yer değiştirmez.
    for (const { spot } of this.best) {
      if (!spot || this.chosen.includes(spot)) continue;
      const free = this.chosen.indexOf(null); if (free < 0) break;
      const light = this.points[free]; if (!light) break; this.chosen[free] = spot; light.position.set(spot.x, spot.y, spot.z); light.color.set(spot.color); light.intensity = 0;
    }
  }

  private pick(eye: Vector3): void {
    for (const b of this.best) { b.spot = null; b.d = PICK_RADIUS; }
    for (const spot of this.spots) {
      let d = Math.hypot(spot.x - eye.x, spot.y - eye.y, spot.z - eye.z) + RANK[spot.kind], held: LampSpot | null = spot;
      for (let i = 0; i < this.count; i++) { const b = this.best[i]!; if (d < b.d) { const { spot: s, d: e } = b; b.spot = held; b.d = d; held = s; d = e; if (!held) break; } }
    }
  }

  reset(): void { this.wait = 0; this.chosen.fill(null); for (const l of this.points) l.intensity = 0; }
  dispose(): void { this.scene.remove(this.glow, ...this.points); this.glow.geometry.dispose(); this.glow.material.dispose(); this.well?.removeFromParent(); this.well?.geometry.dispose(); this.well?.material.dispose(); }
}
