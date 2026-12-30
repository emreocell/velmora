/** Kayalar: bölgeye göre kalıp ve boya; yakında ince, uzakta kaba geometri. */
import { type BufferGeometry, Euler, InstancedMesh, Matrix4, type MeshLambertMaterial, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import { openable } from '../../render/cutaway';
import { paintMaterial, type PaintOptions } from '../../render/paintMaterial';
import { Buckets, ViewGate } from './nearby';
import { CLIFF_GLSL, cliffUniforms } from '../terrain/cliff';
import { cast, type Mould } from './rockShape';

/** Kır taşı, açık kıyı taşı, tabakalı diş, yosun yastığı, yosunlu taş, karlı arduvaz, kar yığını, bazalt sütunu, kömürleşmiş taş. */
export type RockLook = 'stone' | 'pale' | 'crag' | 'cushion' | 'mossy' | 'slate' | 'drift' | 'basalt' | 'char';
/** sink: taşın boyuna göre gömülme payı. y verilirse zemin yerine o yükseklik kullanılır (duvar sırası). */
export interface RockPlace { x: number; z: number; size: readonly [number, number, number]; turn: number; look?: RockLook; tilt?: number; sink?: number; y?: number }

const LOOKS: Record<RockLook, { mould: Mould; variants: number; paint: PaintOptions }> = {
  stone: { mould: 'boulder', variants: 2, paint: { color: '#b8a99b', moss: 0.9 } },
  pale: { mould: 'boulder', variants: 2, paint: { color: '#dcc7a8', moss: 0.25 } },
  crag: { mould: 'crag', variants: 2, paint: { color: '#c3b096', moss: 0.7 } },
  cushion: { mould: 'mound', variants: 2, paint: { color: '#6f8a34', moss: 0.6, brushScale: 1.6 } },
  mossy: { mould: 'boulder', variants: 2, paint: { color: '#6d7560', moss: 1 } },
  slate: { mould: 'crag', variants: 2, paint: { color: '#7486ab', snow: 1 } },
  drift: { mould: 'mound', variants: 2, paint: { color: '#dfe8fb', brush: 0.6, brushScale: 0.5 } },
  basalt: { mould: 'columns', variants: 2, paint: { color: '#574a52', ember: 0.8, grain: 'along' } },
  char: { mould: 'boulder', variants: 2, paint: { color: '#4b4048', ember: 0.55 } },
};
/** Taş, boyunun bu katı uzaklıkta kaba kalıba döner; VANISH katında yere gömülüp kaybolur. */
const COARSE: Record<Quality, number> = { low: 7, mid: 20, high: 30, ultra: 110 }, VANISH: Record<Quality, number> = { low: 80, mid: 180, high: 240, ultra: 800 };
/** Listeler kare başına bu kadar milisaniye yenilenir; kalanı sonraki karede sürer. */
const LIST_MS = 0.4;

/** Kabartma dokusunun taş üstündeki sıklığı: uçurumdaki yüzün küçüğü. */
const FACE_DENSE = 12;
/** Boyalı taş, üstünde uçurumla aynı yontuk yüzler. */
function stoneMaterial(o: PaintOptions, chiselled: boolean): MeshLambertMaterial {
  const m = paintMaterial({ brushScale: 0.8, rim: 0.7, ...o }), paint = m.onBeforeCompile;
  if (!chiselled) return openable(m, false);
  m.onBeforeCompile = (shader, renderer) => {
    paint.call(m, shader, renderer); Object.assign(shader.uniforms, cliffUniforms);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${CLIFF_GLSL}\nvoid main() {`).replace('vec3 albedo = diffuseColor.rgb;', /* glsl */`
      vec4 face = cliffAt(vPaintAt * ${FACE_DENSE.toFixed(1)}, vPaintNormal, paintDist);
      paintN = normalize(paintN + face.xyz * 1.1);
      vec3 albedo = diffuseColor.rgb * mix(vec3(.62, .58, .76), vec3(1.34, 1.27, 1.12), clamp(.5 + face.w * 1.2, 0., 1.));`);
  };
  m.customProgramCacheKey = () => `paint-stone-${o.grain}-${!!o.vertexColors}`;
  return openable(m, false);
}

/** Taşlarla aynı elekten geçen hazır parça: yol duvarı, çit, kök. reach yarıçapı, metre. */
export interface Prop { fine: BufferGeometry; coarse: BufferGeometry; paint: PaintOptions; chiselled: boolean; places: readonly Matrix4[]; reach: number; /** Gölgesi hiç, yalnız yakında ya da uzakta da düşer. */ shade: 'none' | 'near' | 'far' }

interface Batch { fine: InstancedMesh; coarse: InstancedMesh; matrices: Float32Array; spheres: Float32Array; buckets: Buckets }

export class Rocks implements System {
  readonly id = 'rocks';
  private readonly batches: Batch[] = [];
  private readonly materials: MeshLambertMaterial[] = [];
  private readonly gate = new ViewGate();
  /** Yenilenmeyi bekleyen küme sayısı. */ private pending = 0;
  private quality: Quality;

  constructor(private readonly ctx: GameContext, private readonly places: readonly RockPlace[], private readonly props: readonly Prop[] = []) { this.quality = ctx.quality; }

  static samples(q: Quality): MeshLambertMaterial[] {
    return [stoneMaterial(LOOKS.stone.paint, q !== 'low'), stoneMaterial(LOOKS.cushion.paint, false)];
  }

  init(): void {
    const byLook = new Map<RockLook, RockPlace[]>();
    for (const p of this.places) { const k = p.look ?? 'stone', list = byLook.get(k); if (list) list.push(p); else byLook.set(k, [p]); }
    for (const [look, list] of byLook) {
      const { mould, variants, paint } = LOOKS[look], rng = this.ctx.rng.fork(look === 'stone' ? 'tas' : `tas-${look}`), material = stoneMaterial(paint, mould !== 'mound' && this.quality !== 'low');
      this.materials.push(material);
      for (let v = 0; v < variants; v++) {
        const seed = rng.fork(`${v}`), mine = list.filter((_p, i) => i % variants === v);
        if (mine.length) this.batches.push(this.gather(mine, material, cast(mould, seed.fork('a'), true), cast(mould, seed.fork('a'), false)));
      }
    }
    for (const p of this.props) if (p.places.length) {
      const material = stoneMaterial(p.paint, p.chiselled && this.quality !== 'low'), n = p.places.length, matrices = new Float32Array(n * 16), spheres = new Float32Array(n * 4), buckets = new Buckets();
      this.materials.push(material);
      p.places.forEach((m, i) => { m.toArray(matrices, i * 16); const [x, y, z] = [m.elements[12], m.elements[13], m.elements[14]]; spheres.set([x, y, z, p.reach], i * 4); buckets.add(x, z, i, p.reach); });
      const stage = this.stage(p.fine, p.coarse, material, n);
      stage.fine.castShadow = p.shade !== 'none'; stage.coarse.castShadow = p.shade === 'far';
      this.batches.push({ ...stage, matrices, spheres, buckets });
    }
  }

  private stage(fine: BufferGeometry, coarse: BufferGeometry, material: MeshLambertMaterial, n: number): Pick<Batch, 'fine' | 'coarse'> {
    const [a, b] = [fine, coarse].map((g) => { const mesh = new InstancedMesh(g, material, n); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.count = 0; mesh.name = 'taş'; this.ctx.scene.add(mesh); return mesh; });
    return { fine: a!, coarse: b! };
  }

  private gather(places: RockPlace[], material: MeshLambertMaterial, fine: BufferGeometry, coarse: BufferGeometry): Batch {
    const n = places.length, matrices = new Float32Array(n * 16), spheres = new Float32Array(n * 4), buckets = new Buckets(), m = new Matrix4(), q = new Quaternion(), e = new Euler(), s = new Vector3(), at = new Vector3();
    places.sort((a, b) => Math.max(...b.size) - Math.max(...a.size)).forEach((p, i) => {
      s.set(...p.size); at.set(p.x, p.y ?? this.ctx.terrain.heightAt(p.x, p.z) + p.size[1] * (1 - 2 * (p.sink ?? 0.3)), p.z);
      const r = Math.max(...p.size), tilt = p.tilt ?? 0;
      m.compose(at, q.setFromEuler(e.set(tilt, p.turn, tilt * 0.7)), s).toArray(matrices, i * 16);
      spheres.set([at.x, at.y, at.z, r], i * 4); buckets.add(p.x, p.z, i, r);
    });
    return { ...this.stage(fine, coarse, material, n), matrices, spheres, buckets };
  }

  setQuality(q: Quality): void { this.quality = q; this.gate.reset(); this.pending = 0; }

  /** Bu karede liste yenilediyse true. */
  update(): boolean {
    const camera = this.ctx.camera as PerspectiveCamera, cam = camera.position;
    if (!this.pending) { if (!this.gate.moved(camera)) return false; this.pending = this.batches.length; }
    const coarseAt = COARSE[this.quality], vanish = VANISH[this.quality], deadline = this.gate.jumped ? Infinity : performance.now() + LIST_MS;
    do {
      const b = this.batches[--this.pending];
      if (!b) { this.pending = 0; break; }
      let fine = 0, coarse = 0;
      const put = (i: number): void => {
        const r = b.spheres[i * 4 + 3]!, dx = b.spheres[i * 4]! - cam.x, dy = b.spheres[i * 4 + 1]! - cam.y, dz = b.spheres[i * 4 + 2]! - cam.z, far = Math.hypot(dx, dy, dz) / r;
        if (far > vanish || !this.gate.sees(dx, dy, dz, r * 1.6)) return;
        const near = far < coarseAt, out = (near ? b.fine : b.coarse).instanceMatrix.array as Float32Array, at = (near ? fine++ : coarse++) * 16;
        for (let k = 0; k < 16; k++) out[at + k] = b.matrices[i * 16 + k]!;
        out[at + 13]! -= r * 1.6 * Math.max(0, (far / vanish - 0.75) * 4);
      };
      b.buckets.each(cam.x, cam.z, vanish, put);
      this.publish(b.fine, fine);
      this.publish(b.coarse, coarse);
    } while (this.pending && performance.now() < deadline);
    return true;
  }

  /** Yakın liste değişince sınırı yenile. Her gölge kamerası kendi dışındaki kümeyi atlar. */
  private publish(mesh: InstancedMesh, count: number): void {
    mesh.count = count; mesh.visible = count > 0;
    if (!count) return;
    mesh.computeBoundingSphere();
    // Eğime uydurulmuş duvarın iki ekseni dik olmayabilir.
    mesh.boundingSphere!.radius *= Math.SQRT2;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, count * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const b of this.batches) for (const m of [b.fine, b.coarse]) { this.ctx.scene.remove(m); m.geometry.dispose(); m.dispose(); }
    this.materials.forEach((m) => m.dispose());
  }
}
