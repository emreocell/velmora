/** Bir yerin görünümü: çok geçen parçalar örneklenir, kalanı malzeme başına tek örgüde birleşir. Kurulum adım adım yürür.
 *  Uzak görünümde (`far`) sade örgüler birleşir; yalnız çarklar ve yelkenler ayrı döner. Uzakta ve düşük kalitede gölgeyi siluet düşürür. */
import { BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix3, Matrix4, Mesh, Vector3 } from 'three';
import type { Quality } from '../../contracts';
import { type Kit, type Motion, type Piece, setOf } from './kit';
import { HANG } from './lite';
import { isCrafted } from './parts';
import type { Placed } from './types';

/** Bundan az geçen ya da toplam üçgeni küçük kalan parça örneklenmez, ortak örgüye katılır; düşükte çağrı azalsın diye eşik yüksektir. */
const FEW = 3, WORTH: Record<Quality, number> = { low: 40000, mid: 16000, high: 16000, ultra: 16000 };
/** Birleştirirken bir adımda taşınan köşe ve üçgen köşesi sayısı. */
const STRIDE = 1500, INDEX_STRIDE = 12000;
/** Kendiliğinden dönenlerin açısal hızı ve salınanların genliği. */
const SPIN = { spinX: 0.55, spinY: 0.16, spinZ: -0.42 } as const, SWING = 0.16, SWING_RATE = 1.7;
const BOB_LIFT = 0.07, BOB_ROLL = 0.035, BOB_RATE = 0.9;
const FLOATS = /\/tekne-/;
const WHITE = new Color(1, 1, 1);

/** Deniz çekilince tekneyi kuma oturtan kanca: matrisi yerleştirir, teknenin ne kadar yüzdüğünü (0..1) döner. Takılı değilse su 0'dadır. */
export const moorings: { ground: ((p: Placed, m: Matrix4, spare: Matrix4) => number) | null } = { ground: null };

interface Live { mesh: InstancedMesh; placed: readonly Placed[]; piece: Piece; floats: boolean }
const local = new Matrix4(), base = new Matrix4(), bob = new Matrix4(), tint = new Color(), v = new Vector3(), normalMatrix = new Matrix3();

const spin: Record<Motion, (m: Matrix4, time: number, phase: number, wind: number) => Matrix4> = {
  still: (m) => m.identity(), cloth: (m) => m.identity(),
  swing: (m, t, k, wind) => m.makeRotationZ(SWING * (0.3 + wind) * Math.sin(t * SWING_RATE + k) * (0.7 + 0.3 * Math.sin(t * 0.37 + k * 2))),
  spinX: (m, t, k) => m.makeRotationX(t * SPIN.spinX + k), spinY: (m, t, k) => m.makeRotationY(t * SPIN.spinY + k),
  spinZ: (m, t, k, wind) => m.makeRotationZ(t * SPIN.spinZ * Math.min(1.4, 0.6 + wind * 0.5) + k),
};

/** Teknenin yelkeni tekneyle yatar: asıldığı yerden uzaklığı köşe renginin alfasına yazılır. */
function hung(source: BufferGeometry): BufferGeometry {
  const g = source.clone(), p = g.getAttribute('position'), c = g.getAttribute('color'), color = new Uint8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) color.set([c.getX(i) * 255, c.getY(i) * 255, c.getZ(i) * 255, Math.min(1, Math.hypot(p.getX(i), p.getY(i)) / HANG) * 255], i * 4);
  g.setAttribute('color', new BufferAttribute(color, 4, true)); return g;
}

/** Tekleri bir örgüye katan biriktirici; malzeme başına bir tane. */
class Pool {
  private readonly parts: { geometry: BufferGeometry; matrix: Matrix4; tint: string | undefined; cloth: boolean }[] = [];
  private vertices = 0; private indices = 0;
  add(geometry: BufferGeometry, matrix: Matrix4, color: string | undefined, cloth: boolean): void { this.parts.push({ geometry, matrix, tint: color, cloth }); this.vertices += geometry.getAttribute('position').count; this.indices += geometry.index!.count; }
  /** Her parça en az bir adım; büyük parça bölünür. */
  *join(): Generator<void, BufferGeometry> {
    const at = new Float32Array(this.vertices * 3), normal = new Int8Array(this.vertices * 4), uv = new Uint16Array(this.vertices * 2), color = new Uint8Array(this.vertices * 4), index = new Uint32Array(this.indices); let n = 0, k = 0;
    for (const part of this.parts) {
      const g = part.geometry, p = g.getAttribute('position'), q = g.getAttribute('normal'), t = g.getAttribute('uv'), c = g.getAttribute('color'), ids = g.index!;
      for (let i = 0; i < p.count; i++) {
        if (i % STRIDE === 0) { if (i) yield; tint.set(part.tint ?? '#ffffff'); normalMatrix.getNormalMatrix(part.matrix); }
        const hang = part.cloth ? Math.min(1, Math.hypot(p.getX(i), p.getY(i)) / HANG) : 1;
        v.fromBufferAttribute(p, i).applyMatrix4(part.matrix).toArray(at, (n + i) * 3); v.fromBufferAttribute(q, i).applyMatrix3(normalMatrix).normalize();
        normal[(n + i) * 4] = v.x * 127; normal[(n + i) * 4 + 1] = v.y * 127; normal[(n + i) * 4 + 2] = v.z * 127;
        uv[(n + i) * 2] = t.getX(i) * 65535; uv[(n + i) * 2 + 1] = t.getY(i) * 65535;
        color[(n + i) * 4] = c.getX(i) * 255 * tint.r; color[(n + i) * 4 + 1] = c.getY(i) * 255 * tint.g; color[(n + i) * 4 + 2] = c.getZ(i) * 255 * tint.b; color[(n + i) * 4 + 3] = hang * 255;
      }
      for (let i = 0; i < ids.count; i++) { if (i % INDEX_STRIDE === INDEX_STRIDE - 1) yield; index[k + i] = ids.getX(i) + n; }
      n += p.count; k += ids.count; yield;
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(normal, 4, true)); g.setAttribute('uv', new BufferAttribute(uv, 2, true)); g.setAttribute('color', new BufferAttribute(color, 4, true)); g.setIndex(new BufferAttribute(index, 1));
    return g;
  }
}

export class SiteView {
  readonly group = new Group();
  private readonly live: Live[] = [];
  private readonly owned: BufferGeometry[] = [];
  private readonly work: Generator<void, void>;
  /** Birleşik örgü gölge düşürür mü; düşürmezse gölgeyi siluet verir. */
  readonly casts: boolean;
  ready = false;

  constructor(private readonly kit: Kit, private readonly placed: readonly Placed[], far: boolean) { this.casts = !far && kit.quality !== 'low'; this.group.matrixAutoUpdate = false; this.group.visible = false; this.work = this.build(far); }

  /** Verilen süre dolana dek kurar; bitince `ready` olur. */
  step(until: number): void { while (!this.ready && performance.now() < until) this.ready = this.work.next().done === true; }

  private *build(far: boolean): Generator<void, void> {
    const byPart = new Map<string, Placed[]>(), pools = new Map<Material, Pool>();
    for (const p of this.placed) { if (isCrafted(p.part)) continue; const list = byPart.get(p.part); if (list) list.push(p); else byPart.set(p.part, [p]); }
    const show = (mesh: Mesh, cast = true): void => { mesh.castShadow = cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.group.add(mesh); };
    for (const [part, list] of byPart) {
      const look = this.kit.look(setOf(part)), floats = FLOATS.test(part);
      for (const piece of this.kit.get(part)!) {
        const cloth = piece.motion === 'cloth', sail = cloth && floats, turns = piece.motion.startsWith('spin') || (piece.motion === 'swing' && !far), geometry = sail ? hung(piece.geometry) : far ? piece.lite : piece.geometry;
        if (sail) this.owned.push(geometry);
        if ((cloth && !floats) || (!turns && !floats && (far || list.length < FEW || (list.length * geometry.index!.count) / 3 < WORTH[this.kit.quality]))) {
          const paint = cloth ? look.cloth : look.solid; let pool = pools.get(paint); if (!pool) pools.set(paint, pool = new Pool());
          for (const p of list) pool.add(geometry, new Matrix4().copy(p.matrix).multiply(local.makeTranslation(piece.pivot)), p.tint, cloth);
          continue;
        }
        const mesh = new InstancedMesh(geometry, sail ? look.cloth : look.solid, list.length);
        list.forEach((p, i) => { mesh.setMatrixAt(i, base.copy(p.matrix).multiply(local.makeTranslation(piece.pivot))); mesh.setColorAt(i, p.tint ? tint.set(p.tint) : WHITE); });
        mesh.name = part; mesh.computeBoundingSphere(); show(mesh, this.casts || turns || floats);
        if (floats || turns) this.live.push({ mesh, placed: list, piece, floats });
        yield;
      }
    }
    for (const [paint, pool] of pools) { const g = yield* pool.join(); this.owned.push(g); g.computeBoundingSphere(); const mesh = new Mesh(g, paint); mesh.name = 'birleşik'; show(mesh, this.casts); yield; }
  }

  animate(time: number, wind: number): void {
    for (const { mesh, placed, piece, floats } of this.live) {
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i]!, phase = p.x * 1.3 + p.z * 0.7; base.copy(p.matrix);
        const afloat = floats ? (moorings.ground?.(p, base, bob) ?? 1) : 0;
        if (floats) base.multiply(bob.makeRotationZ(afloat * BOB_ROLL * Math.sin(time * BOB_RATE + phase)).setPosition(0, afloat * BOB_LIFT * Math.sin(time * BOB_RATE * 0.8 + phase * 2), 0));
        base.multiply(local.makeTranslation(piece.pivot)); mesh.setMatrixAt(i, base.multiply(spin[piece.motion](local, time, phase, wind)));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void { this.group.removeFromParent(); for (const m of this.group.children) if (m instanceof InstancedMesh) m.dispose(); for (const g of this.owned) g.dispose(); }
}
