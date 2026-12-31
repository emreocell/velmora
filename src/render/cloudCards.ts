/** Uzaktaki dağ gibi kümeler: boyalı resim, pişirilmiş yüzey yönüyle güneşin gerçek yerine göre yeniden ışıklanır.
 *  Dünyada halka halka dururlar; uçarken katmanlar birbirinin önünden kayar. */
import { InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, Mesh, PlaneGeometry, type Scene, ShaderMaterial, type Texture, Vector4 } from 'three';
import { CLOUD_PAINT } from './cloudGlsl';
import { FOG, NOISE } from './glsl';
import { paintUniforms } from './uniforms';

/** Resimdeki altı küme (piksel: sol, üst, sağ, alt): kubbe, kule, üç tepe, yaygın, dağınık, uzun. */
const SHEET = { width: 1536, height: 1024 };
const CELLS = [[24, 14, 768, 412], [806, 34, 1472, 418], [14, 432, 772, 692], [776, 436, 1524, 692], [74, 722, 676, 950], [752, 782, 1488, 920]] as const;
/** Dizilim: azimut (derece, 0 kuzey, + sağ), uzaklık (m), küme, en (m), taban (m), ayna. Uzaktan yakına.
 *  Kahraman kümeler mührün iki yanında durur; ortası alçak kalır. */
const LAYOUT: readonly (readonly [number, number, number, number, number, 1 | -1])[] = [
  [-78, 6400, 5, 4200, 130, 1], [-20, 6400, 3, 3300, 110, -1], [12, 6400, 2, 3000, 90, 1], [52, 6400, 5, 4300, 150, -1], [98, 6400, 2, 3600, 110, 1], [150, 6400, 3, 4000, 120, 1], [196, 6400, 5, 4200, 130, -1], [240, 6400, 2, 3500, 110, -1],
  [-96, 6000, 5, 2300, 330, 1], [-68, 6000, 4, 1500, 440, -1], [-44, 6000, 5, 1900, 380, -1], [-9, 6000, 4, 1300, 420, 1], [24, 6000, 5, 1900, 480, 1], [62, 6000, 4, 1600, 600, -1], [84, 6000, 5, 2500, 260, 1], [104, 6000, 4, 1500, 720, 1], [121, 6000, 5, 2100, 180, -1],
  [142, 6000, 4, 1600, 690, 1], [160, 6000, 5, 2400, 240, 1], [182, 6000, 4, 1500, 700, -1], [206, 6000, 5, 2200, 290, 1], [226, 6000, 4, 1700, 720, 1], [247, 6000, 5, 2300, 210, -1],
  [-31, 5200, 1, 5200, 240, 1], [41, 5200, 0, 6900, 330, 1], [88, 5200, 1, 5200, 420, 1], [128, 5200, 2, 6000, 420, 1], [172, 5200, 0, 6700, 360, -1], [218, 5200, 1, 5400, 380, -1], [262, 5200, 0, 6600, 420, -1], [300, 5200, 2, 5200, 330, -1],
  [-30, 4200, 2, 2300, 360, 1], [48, 4200, 3, 2700, 420, 1], [90, 4200, 2, 2500, 460, -1], [146, 4200, 3, 2600, 420, -1], [200, 4200, 3, 2600, 400, 1], [250, 4200, 3, 2700, 480, -1], [298, 4200, 3, 2300, 380, 1],
  [-12, 3300, 4, 1100, 700, 1], [22, 3300, 5, 1500, 380, 1], [-64, 3300, 5, 1500, 330, -1], [74, 3300, 4, 1300, 900, -1], [118, 3300, 4, 1200, 520, 1], [139, 3300, 5, 1300, 800, -1], [186, 3300, 5, 1500, 560, 1], [232, 3300, 4, 1300, 900, 1], [280, 3300, 5, 1500, 640, -1],
];
const FARTHEST = 6400, HERO_RING = 5200, NEAREST = 3300;

const VERTEX = /* glsl */`
attribute vec4 aCard; attribute vec3 aLook; uniform vec4 uCells[${CELLS.length}], uGather, uWind; uniform float uTime; uniform vec3 uSunDir, uAir;
varying vec2 vCell; varying vec3 vSun, vDir; varying vec2 vSlide; flat varying vec4 vRect; flat varying vec3 vKind;
void main(){
  // keep sıfırken b.g en çok 1: örtme kartın tamamında sıfır.
  if (uAir.x <= aLook.z) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float az = aCard.x + uTime * .00016 * (.4 + uWind.z) * (1.6 - aLook.z), dist = aCard.y; vec4 cell = uCells[int(aLook.x)];
  vec3 at = vec3(sin(az) * dist, aLook.y, -cos(az) * dist), to = at - cameraPosition; to.y = 0.; float range = length(to); to /= range;
  vec3 r = vec3(-to.z, 0., to.x); float side = sign(aCard.w), wide = abs(aCard.w), tall = wide * cell.w / cell.z * ${(SHEET.height / SHEET.width).toFixed(4)};
  vec3 p = at + r * position.x * wide * side + vec3(0., (position.y + .5) * tall, 0.);
  vCell = position.xy + .5; vRect = cell; vKind = vec3(aCard.z, aLook.z, range);
  vSlide = vec2(dot(cameraPosition.xz, r.xz) / dist * side, (cameraPosition.y - 60.) / dist);
  vSun = vec3(dot(uSunDir, r) * side, uSunDir.y, -dot(uSunDir, to)); vDir = p - cameraPosition;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vDir, 1.); gl_Position.z = gl_Position.w * .999999;
}`;
const FRAGMENT = /* glsl */`
varying vec2 vCell; varying vec3 vSun, vDir; varying vec2 vSlide; flat varying vec4 vRect; flat varying vec3 vKind;
uniform sampler2D uSheetA, uSheetB; uniform vec4 uFlash; uniform float uTime, uStars; uniform vec3 uAir; uniform int uCheap;
${NOISE}${FOG}${CLOUD_PAINT}
/** Resmin boyandığı güneş. */
const vec3 PAINTED = normalize(vec3(-.58, .62, .53));
void main(){
  float t = uTime * .018 + vKind.x * 9.; vec2 base = vRect.xy + vCell * vRect.zw;
  // Kabaran yer öne, çöken yer geriye kayar: kütle hem durduğu yerde yavaşça değişir hem kamera yürüyünce hacim verir.
  float relief = texture2D(uSheetB, base).r - .5;
  vec2 roll = uCheap > 1 ? vec2(sin(t + vCell.y * 7.), cos(t * .8 + vCell.x * 9.)) * .3 : vec2(vnoise(vCell * 5. + t), vnoise(vCell * 5. + 40. - t)) - .5, uv = base + (relief * (vSlide * .16 + roll * .05) + roll * .006) * vRect.zw;
  vec2 rim = smoothstep(vec2(0.), vec2(.02), vCell) * smoothstep(vec2(1.), vec2(.98), vCell);
  vec4 a = texture2D(uSheetA, uv); a.a *= rim.x * rim.y; if (a.a < .01) discard;
  vec3 b = texture2D(uSheetB, uv).rgb, n = vec3(a.rg * 2. - 1., 0.); n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
  vec3 s = normalize(vSun), d = normalize(vDir); float same = .5 + .5 * dot(s, PAINTED), rest = a.b - .42 - dot(n, PAINTED) * .55;
  float lit = .4 + dot(n, s) * .47 + rest * (.42 + .58 * same) + (b.b - .5) * .3 * (1. - same) - smoothstep(.45, .0, vCell.y) * .12;
  float toSun = max(0., dot(d, uSunDisc)), behind = max(0., -s.z), rim2 = smoothstep(.72, .3, b.g);
  // Güneş arkadayken gövde kendi boyasını gölgede korur, yalnız ince kenarı yanar.
  lit = mix(lit, a.b * .5 - .04, behind * .85);
  float back = behind * rim2 * (.2 + 1.3 * pow(toSun, 5.)) + pow(toSun, 20.) * (1. - b.g) * .5;
  vec3 c = cloudMood(cloudPaint(lit * mix(1., .8, uStars), .35 + .65 * a.b, back, d));
  float far = (vKind.z - ${NEAREST.toFixed(1)}) / ${(FARTHEST - NEAREST).toFixed(1)}, haze = clamp(.02 + far * .16 + exp(-max(d.y, 0.) * 12.) * .32, 0., .9);
  c = mix(c, skyTone(d, d.y), haze) + uFlash.rgb * uFlash.a * .45;
  // Bölgenin bulut payı azaldıkça kümeler tek tek, inceldiği yerden çözülür.
  float keep = smoothstep(vKind.y, vKind.y + .12, uAir.x);
  gl_FragColor = vec4(c, a.a * smoothstep(1. - keep, 1.4 - keep, b.g + keep) * (1. - uGather.z * .92) * smoothstep(-.055, -.015, d.y) * sealGap(d));
}`;

export class CloudCards {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(private readonly scene: Scene, look: Record<string, IUniform>, sheetA: Texture, sheetB: Texture) {
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1) as unknown as InstancedBufferGeometry), card = new Float32Array(LAYOUT.length * 4), kind = new Float32Array(LAYOUT.length * 3);
    LAYOUT.forEach(([azimuth, distance, cell, width, base, side], i) => {
      card.set([(azimuth * Math.PI) / 180, distance, (i * 0.618) % 1, width * side], i * 4);
      kind.set([cell, base, distance === HERO_RING ? 0.1 : ((i * 7) % 9) / 10], i * 3);
    });
    g.setAttribute('aCard', new InstancedBufferAttribute(card, 4)); g.setAttribute('aLook', new InstancedBufferAttribute(kind, 3)); g.instanceCount = LAYOUT.length;
    const cells = CELLS.map(([x0, y0, x1, y1]) => new Vector4(x0 / SHEET.width, 1 - y1 / SHEET.height, (x1 - x0) / SHEET.width, (y1 - y0) / SHEET.height));
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { ...paintUniforms, ...look, uCells: { value: cells }, uSheetA: { value: sheetA }, uSheetB: { value: sheetB } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: 2,
    }));
    this.mesh.name = 'bulut'; this.mesh.frustumCulled = false; this.mesh.renderOrder = -990;
    scene.add(this.mesh);
  }

  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
