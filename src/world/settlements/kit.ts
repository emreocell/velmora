/** Parça modelleri: her biri bir kez iner, kitin tek boyalı malzemesini paylaşır. */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, type MeshLambertMaterial, Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import type { GameContext, Quality } from '../../contracts';
import { paintUniforms, toPaint } from '../../render';
import { openable } from '../../render/cutaway';
import { HANG, lite, ROPE_CELL } from './lite';
import { partUrl } from './parts';
import { unroll } from './sight';

export type Motion = 'still' | 'cloth' | 'swing' | 'spinX' | 'spinY' | 'spinZ';
export interface Piece { geometry: BufferGeometry; /** Uzaktan bakış için sade örgü. */ lite: BufferGeometry; pivot: Vector3; motion: Motion }
export interface SetLook { solid: MeshLambertMaterial; cloth: MeshLambertMaterial }

/** Bölge taşının fırçası: yosun, kar ve kaba darbe. */
const LOOKS: Record<string, { brush: number; moss?: number; snow?: number; rim?: number }> = {
  koy: { brush: 0.75, moss: 0.22 }, mirrorcove: { brush: 0.6 }, windteeth: { brush: 0.8, moss: 0.35 }, rootlibrary: { brush: 1.1, moss: 0.46, rim: 0.61 },
  froststrait: { brush: 0.7, snow: 0.55 }, ashcrown: { brush: 0.85 }, observatory: { brush: 0.8, moss: 0.3 },
};
const CLOTH_THROUGH = 0.55;
const WHITE = new Color(1, 1, 1);
/** Kumaş: asıldığı yerden uzaklaştıkça rüzgârla dalgalanır; dalga dünyadaki yerinden faz alır. */
const FLUTTER = /* glsl */`
  float hang = color.a * ${HANG.toFixed(1)}, phase = position.x * .31 + position.z * .23;
  float gustNow = .35 + .65 * uWind.z * (.6 + .4 * sin(uTime * .7 + phase));
  transformed += objectNormal * hang * gustNow * (.1 * sin(uTime * 2.1 + phase) + .07 * sin(uTime * 4.3 - position.y * 3.1 + (position.x + position.z) * 1.7) + .06);
  transformed.xz += uWind.xy * hang * gustNow * .04 * sin(uTime * 3.1 - position.y * 2.2 + phase);`;

/** Çoklu örneklemede köşe rengi üçgen dışına taşıp eksiye düşer; boya bunu sonsuz parlak noktaya çevirir. Yerleşimin bütün boyası buradan geçer: kesit de burada takılır. */
const CLAMP = '\n  diffuseColor.rgb = clamp(diffuseColor.rgb, 0., 1.);';
/** Fener camı merceğe üç metreden yakınken kısılır, kahramanı parıltıya boğmaz. */
const NEAR_LAMP = 'painted += mix(.12, 1., smoothstep(1., 3., paintDist)) * vLampMask';
export function clampColor(m: MeshLambertMaterial): MeshLambertMaterial {
  const own = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => { own(shader, renderer); shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>${CLAMP}`).replace('painted += vLampMask', NEAR_LAMP); };
  return openable(m, true);
}

const motionOf = (name: string, village: boolean): Motion => {
  if (name.startsWith('cloth_')) return 'cloth';
  if (name.startsWith('swing_')) return 'swing';
  if (!name.startsWith('spin_')) return 'still';
  return village ? (name === 'spin_x' ? 'spinX' : 'spinZ') : 'spinY';
};
/** İp köprü parçasının kendi sarkması: ucu ucuna eklenince dalga olmasın diye alınır, basılan yüz sıfıra iner. */
const ROPE = { part: 'bolge/windteeth/kopru', reach: 4.2, sag: 0.86, deck: 0.52 } as const;
function straighten(source: BufferGeometry, x0: number): BufferGeometry {
  const g = source.clone(), p = g.getAttribute('position'), flat = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) flat.set([p.getX(i), p.getY(i) - ROPE.deck - ROPE.sag * ((p.getX(i) + x0) / ROPE.reach) ** 2, p.getZ(i)], i * 3);
  g.setAttribute('position', new BufferAttribute(flat, 3)); g.computeBoundingSphere();
  return g;
}
export const setOf = (part: string): string => part.split('/').at(-2)!;

/** Birleşik örgünün (`view.ts`) köşe düzeninde tek üçgen; program bu düzene göre derlenir. */
function pooledTriangle(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(12), 4, true));
  g.setAttribute('uv', new BufferAttribute(new Uint16Array(6), 2, true)); g.setAttribute('color', new BufferAttribute(new Uint8Array(12), 4, true));
  g.setIndex(new BufferAttribute(new Uint32Array([0, 1, 2]), 1));
  return g;
}

export class Kit {
  private readonly pieces = new Map<string, Piece[]>();
  private readonly meshes = new Map<string, Float32Array>();
  private readonly rootlibraryWild = { value: null as MeshLambertMaterial['map'] };
  private readonly looks = new Map<string, SetLook>();
  private readonly probe = pooledTriangle();
  constructor(private readonly ctx: GameContext) {}

  get quality(): Quality { return this.ctx.quality; }
  get(part: string): Piece[] | undefined { return this.pieces.get(part); }
  /** Görünen üçgenler, köşe köşe; parça inmediyse null. */
  mesh(part: string): Float32Array | null {
    const pieces = this.pieces.get(part); let mesh = this.meshes.get(part);
    if (pieces && !mesh) { const out: number[] = []; for (const { geometry, pivot } of pieces) unroll(geometry, pivot, out); this.meshes.set(part, mesh = new Float32Array(out)); }
    return mesh ?? null;
  }
  look(set: string): SetLook { return this.looks.get(set)!; }

  /** Isınma için: inmiş her boyanın birleşik ve örnekli birer örneği; sahneye girmez. */
  samples(): Group {
    const out = new Group();
    for (const [set, { solid, cloth }] of this.looks) {
      const piece = [...this.pieces].find(([part]) => setOf(part) === set)?.[1][0];
      out.add(new Mesh(this.probe, solid), new Mesh(this.probe, cloth));
      if (!piece) continue;
      const many = new InstancedMesh(piece.geometry, solid, 1);
      many.castShadow = true;
      many.setColorAt(0, WHITE); // Yerleşim örnekleri renklidir; program ona göre ayrılır.
      out.add(many);
      if (set === 'mirrorcove') {
        // Yelken, birleşik kumaşın RGBA köşe rengine ek olarak teknenin örnek rengini taşır.
        const sail = new InstancedMesh(this.probe, cloth, 1);
        sail.castShadow = true;
        sail.setColorAt(0, WHITE);
        out.add(sail);
      }
    }
    return out;
  }

  async load(part: string): Promise<void> {
    if (this.pieces.has(part)) return;
    const root = await this.ctx.loadModel(partUrl(part)), set = setOf(part), out: Piece[] = [];
    root.updateMatrixWorld(true);
    const nodes: Mesh[] = []; root.traverse((node) => { if (node instanceof Mesh && !node.name.startsWith('col_') && !node.parent?.name.startsWith('col_')) nodes.push(node); });
    for (const node of nodes) {
      // Oyun sürerken iner: ağır örgüler ayrı karelerde sadeleşir, boya ilk görünüşten önce karta geçer.
      await new Promise((next) => { setTimeout(next); });
      if (!this.looks.has(set)) { const look = this.paint(node.material as MeshStandardMaterial, set); this.looks.set(set, look); if (this.ctx.quality !== 'low' && look.solid.map) this.ctx.renderer.initTexture(look.solid.map); }
      const geometry = part === ROPE.part ? straighten(node.geometry as BufferGeometry, node.matrixWorld.elements[12]!) : (node.geometry as BufferGeometry), motion = motionOf(node.name, set === 'koy');
      out.push({ geometry, lite: motion === 'cloth' ? geometry : lite(geometry, part === ROPE.part ? ROPE_CELL : undefined), motion, pivot: new Vector3().setFromMatrixPosition(node.matrixWorld) });
    }
    if (set === 'rootlibrary' && out.some((p) => p.motion === 'cloth')) {
      const leaves = this.look(set).cloth;
      if (!this.rootlibraryWild.value) {
        leaves.map = await this.ctx.loadTexture('img/doga/yaprak2.webp', { srgb: false });
        this.rootlibraryWild.value = await this.ctx.loadTexture('img/doga/yaban.webp', { srgb: false });
      }
    }
    this.pieces.set(part, out);
  }

  private paint(source: MeshStandardMaterial, set: string): SetLook {
    const look = LOOKS[set]!, solid = toPaint(source, look), cloth = toPaint(source, { ...look, moss: 0, snow: 0, through: CLOTH_THROUGH, side: DoubleSide });
    clampColor(solid); clampColor(cloth);
    const patch = cloth.onBeforeCompile.bind(cloth); solid.customProgramCacheKey = () => 'yerlesim';
    if (set === 'rootlibrary') {
      // Bu kitte rüzgârla oynayan yüzeyler meşenin kartlarıdır. Alfa gölgeye de geçer.
      cloth.alphaTest = 0.41;
      cloth.alphaToCoverage = this.ctx.quality !== 'low';
      cloth.customProgramCacheKey = () => 'yerlesim-kok-yaprak';
      cloth.onBeforeCompile = (shader, renderer) => {
        patch(shader, renderer);
        shader.uniforms.uForestFloor = this.rootlibraryWild;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uWind;')
          .replace('#include <begin_vertex>', /* glsl */`
            #include <begin_vertex>
            float flutter = sin(position.x * .72 + position.z * .48 + uTime * 1.7);
            transformed.xz += uWind.xy * uWind.z * flutter * (uv.x < .5 && uv.y > .5 ? .033 : .16);`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uForestFloor;')
          .replace('#include <map_fragment>', /* glsl */`
            bool fern = vMapUv.x < .5 && vMapUv.y > .5;
            vec4 leaf = fern ? texture2D(uForestFloor, vMapUv) : texture2D(map, vMapUv);
            diffuseColor.rgb *= fern ? leaf.rgb * leaf.rgb * 1.42
                                     : mix(vec3(.43, .57, .62), vec3(1.45, 1.31, 1.04), leaf.r);
            diffuseColor.a *= leaf.a;`)
          // Kartlar üst üste biner. Fırça atlasın içinde, gölgede tek örnek yeterli.
          .replace(/vec3 paintN = [\s\S]*?vec3 outgoingLight = painted/, /* glsl */`
            vec3 n = normalize(vPaintNormal);
            vec3 v = normalize(cameraPosition - vPaintWorld);
            float shade = sunShadowVertex(vPaintWorld + n * .18, length(cameraPosition - vPaintWorld));
            float lit = paintRamp(dot(n, uSunDir), (leaf.r - .5) * .56) * shade;
            float through = pow(max(0., dot(-v, uSunDir)), 3.) * shade;
            vec3 tint = diffuseColor.rgb * (1. - .24 * uWet);
            vec3 outgoingLight = paintLight(tint, n, v, lit, 1., .5, through)
              + tint * uSunColor * .04 + flashLight(tint, n, vPaintWorld)`);
      };
      // Su yüzü ikinci sahne çizmez. Ayna ışınını yerel fenerlere ve kemer hattına uzatır.
      const inlet = /* glsl */`
        float reflection(vec3 ray, vec2 at, vec3 source) {
          vec3 delta = source - vec3(at.x, 0., at.y);
          vec3 d = ray - normalize(delta);
          return exp(-dot(d.xz, d.xz) * 610. - d.y * d.y * 95.);
        }
        vec3 stillWater(vec3 world, vec3 eye, float across) {
          mat2 local = mat2(1., 1., -1., 1.) * .707107;
          vec2 p = local * (world.xz - vec2(-480., -628.));
          vec2 view = -local * eye.xz;
          vec3 ray = vec3(view.x, abs(eye.y), view.y);
          float streak = vnoise(p * vec2(1.7, 22.));
          ray.x += (streak - .5) * .048;
          float columns = vnoise(vec2((p.x + ray.x * 14.) * .72, p.y * .25));
          float openSky = smoothstep(.43, .83, columns + .14 * streak);
          float depth = smoothstep(.04, .47, 1. - abs(across * 2. - 1.) + .13 * (streak - .5));
          vec3 lake = mix(vec3(.012, .023, .032), vec3(.086, .145, .164), openSky * depth);
          lake *= .11 + .52 * uAmbientSky + .076 * uSunColor;
          float amber = reflection(ray, p, vec3(6.58, 4.85, 26.4))
                      + reflection(ray, p, vec3(6.58, .53, 37.34))
                      + reflection(ray, p, vec3(13.7, 2.34, 4.));
          float jade = reflection(ray, p, vec3(2., .89, 21.))
                     + reflection(ray, p, vec3(11., 1.16, 2.3));
          return lake + depth * (.13 + streak) * (vec3(.97, .46, .095) * amber + vec3(.27, .67, .23) * jade);
        }`;
      // Kiremit gözü feneri, saz gözü küreyi işaretler.
      const stone = solid.onBeforeCompile.bind(solid);
      solid.customProgramCacheKey = () => 'yerlesim-kok';
      solid.onBeforeCompile = (shader, renderer) => {
        stone(shader, renderer);
        // MSAA kenarında taşan UV komşu atlas gözünün ışığını yakmasın.
        const tile = 'flat varying vec2 libraryTile;\n';
        shader.vertexShader = tile + shader.vertexShader
          .replace('#include <uv_vertex>', '#include <uv_vertex>\n libraryTile = floor(uv * vec2(4., 2.));');
        shader.fragmentShader = tile + shader.fragmentShader
          .replace('void main() {', inlet + '\nvoid main() {')
          .replace('lampLit = paintRamp', /* glsl */`
            if (libraryTile == vec2(2., 0.)) {
              float range = length(pointLights[i].position + vViewPosition);
              lamp.color *= .52 * (1. - smoothstep(.42, 2.75, range));
            }
            lampLit = paintRamp`)
          .replace('vec3 outgoingLight = painted', /* glsl */`
          bool glass = libraryTile == vec2(0., 1.);
          vec3 bounce = uSunColor * (.021 + .054 * max(0., paintN.x + .4 * paintN.y));
          painted += albedo * bounce;
          if (glass) {
            float eye = clamp(dot(paintV, paintN), 0., 1.);
            float halo = smoothstep(.16, .88, eye) + .68 * pow(1. - eye, 4.);
            painted += vColor.rgb * (.69 + 2.78 * halo);
          }
          if (libraryTile == vec2(3., 0.)) {
            float eye = clamp(dot(paintV, paintN), 0., 1.);
            vec3 ray = reflect(-paintV, paintN);
            float fleck = vnoise(ray.xy * 6. + ray.z) * .6 + stroke.y * .25;
            float core = pow(eye, 29.) * (1.4 + fleck);
            float edge = 1. - smoothstep(.08, .34, eye);
            float glint = smoothstep(.95, .997, dot(ray, normalize(vec3(-.52, .79, .36))));
            vec3 jade = mix(vec3(.012, .055, .046), vec3(.07, .44, .19), eye * eye);
            painted = jade * (.63 + fleck + .42 * ray.y)
                    + vec3(1.7, 2.2, .48) * core + vec3(.74, 1., .51) * edge
                    + vec3(1.35, 1.54, 1.) * glint;
          }
          if (libraryTile == vec2(0.)) painted = stillWater(vPaintWorld, paintV, vMapUv.x * 4.);
          vec3 outgoingLight = painted`);
      };
      return { solid, cloth };
    }
    cloth.onBeforeCompile = (shader, renderer) => {
      patch(shader, renderer);
      shader.uniforms.uTime = paintUniforms.uTime; shader.uniforms.uWind = paintUniforms.uWind;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>${FLUTTER}`);
    };
    cloth.customProgramCacheKey = () => 'yerlesim-kumas';
    return { solid, cloth };
  }

  /** Resimler bellekte durur ama kartta yer tutmaz; yeniden gerekince iner. */
  dispose(): void { this.probe.dispose(); for (const list of this.pieces.values()) for (const p of list) if (p.lite !== p.geometry) p.lite.dispose(); for (const { solid, cloth } of this.looks.values()) for (const m of [solid, cloth]) { for (const t of [m.map, m.normalMap, m.emissiveMap]) t?.dispose(); m.dispose(); } }
}
