/** Kıyafetler: dördü de aynı iskelete giyilir, dosyası istenince iner. Değişim kısa bir ışığın tepesinde olur. */
import { Mesh, SkinnedMesh, type Material, type Object3D, type Skeleton } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { GameContext, Quality } from '../../contracts';
import { ease, lerp, smooth } from '../maths';
import type { Outfit } from '../outfits';
import { heroFlash, regalGlow } from './material';
import { flowNight, loadNight } from './night';
import { edgeMaterial, heroMaterial, sheetDepth, type Skin } from './paint';
import { Sheet, type SheetKind, type Weather } from './sheet';

/** İç yüzü gece göğü olan kumaşlar. */
const NIGHT_LINED: ReadonlySet<Outfit> = new Set(['pelerinli']);
/** Altın işlemesi büyüyle parlayanlar. */
const GILDED: ReadonlySet<Outfit> = new Set(['gokcizer', 'pelerinli']);
/** Koşuda yükselen omuzluğun arkasında örtüye bırakılan pay, m. */
const SHOULDER_ROOM = 0.095;
const LINE_WIDTH = 0.0013, RISE = 0.22, FADE = 0.75;
const GLOW = { cast: 1, ride: 0.28, dress: 1.6, flow: 7, up: 11, down: 2.6 };

/** Çırak atlasında omuz gölgesinin açık renkli ucu (1055, 745) dışarı taşıyor.
 * Boyuna dokumayı omuzluğun altına al, yan ve etek dikişlerini yerinde bırak. */
export function fitCape(mesh: Mesh): void {
  const size = 2048, centre = 748, half = 150, seam = 830, fold = 980, clear = 1250, tuck = 90;
  const uv = mesh.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i) * size, y = uv.getY(i) * size;
    const weight = smooth(seam, fold, x) * smooth(clear, fold, x) * smooth(half, 0, Math.abs(y - centre));
    if (weight > 0) uv.setX(i, (x + tuck * weight) / size);
  }
}

export interface Files { model(file: string): Promise<GLTF>; skin(file: string): Promise<Skin> }
/** Kıyafetin dosyaları. */
export type Cut = readonly [GLTF, Skin, unknown];
export const fetchGarment = (ctx: GameContext, files: Files, name: Outfit): Promise<Cut> => Promise.all([files.model(`${name}.glb`), files.skin(name), NIGHT_LINED.has(name) ? loadNight(ctx) : null]);

class Garment {
  readonly sheets: Sheet[] = []; readonly lines: Object3D[] = []; private readonly parts: Object3D[] = []; private readonly owned: { dispose(): void }[] = [];
  constructor(name: Outfit, model: Object3D, skin: Skin, root: Object3D, skeleton: Skeleton, uDye: Closet['dye']) {
    const gilded = GILDED.has(name), cloth = heroMaterial(skin, 'cloth', { uDye }, gilded), edge = edgeMaterial(skin, LINE_WIDTH); this.owned.push(cloth, edge, skin.map, skin.share);
    const add = (m: Mesh, line: Mesh): void => { m.castShadow = m.receiveShadow = true; m.frustumCulled = line.frustumCulled = false; root.add(m, line); this.parts.push(m, line); this.lines.push(line); this.owned.push(m.geometry); };
    const worn = (material: Material): SkinnedMesh => { const m = new SkinnedMesh((model.getObjectByName('govde') as Mesh).geometry, material); m.bind(skeleton, root.matrixWorld.clone().identity()); return m; };
    add(worn(cloth), worn(edge));
    for (const mesh of [...model.children[0]!.children].filter((o) => o.name.startsWith('kumas_')) as Mesh[]) {
      const sheet = new Sheet(mesh, root, skeleton);
      if (name === 'cirak' && sheet.kind === 'pelerin') fitCape(mesh);
      const uniforms = { ...sheet.uniforms, uDye, uShoulder: { value: name === 'pelerinli' && sheet.kind === 'omuz' ? SHOULDER_ROOM : 0 } };
      const material = heroMaterial(skin, NIGHT_LINED.has(name) && sheet.kind === 'pelerin' ? 'night' : 'sheet', uniforms, gilded), line = edgeMaterial(skin, LINE_WIDTH, uniforms), shade = sheetDepth(uniforms);
      mesh.material = material; mesh.customDepthMaterial = shade; add(mesh, new Mesh(mesh.geometry, line)); this.sheets.push(sheet); this.owned.push(material, line, shade, sheet);
    }
    this.wear(false);
  }
  wear(on: boolean): void { for (const p of this.parts) p.visible = on; }
  dispose(): void { for (const p of this.parts) p.removeFromParent(); for (const o of this.owned) o.dispose(); }
}

/** Uzaktan da savrulduğu görülen kumaşlar. */
const SWEEPING = new Set<SheetKind>(['pelerin', 'kuyruk']);

export class Closet {
  /** Beden uzakta: küçük kumaşlar hesaplanmaz, iskelete dikilir ve ayrıca gölge düşürmez. */ far = false;
  /** Soğuk renkli kumaşların boyası: 0 kendi rengi, 1 bordo, 2 hardal, 3 mor. */ readonly dye = { value: 0 };
  private readonly made = new Map<Outfit, Garment>(); private readonly coming = new Map<Outfit, Promise<void>>();
  private worn: Outfit | null = null; private wanted: Outfit | null = null; private age = Infinity; private gone = false; private lined = true;
  /** `rest`: iskeleti bağlanma duruşuna alıp verilen işi yapar. `cloak`: sırta düşen kumaş değişti. */
  constructor(private readonly ctx: GameContext, private readonly files: Files, private readonly root: Object3D, private readonly skeleton: Skeleton, private readonly rest: (work: () => void) => void, private readonly cloak: (cape: Sheet | null) => void) {}
  get wearing(): Outfit | null { return this.worn; }

  /** `cut` dosyalar önceden istendiyse verilir. */
  prepare(name: Outfit, cut?: Promise<Cut>): Promise<void> {
    let job = this.coming.get(name);
    if (!job) this.coming.set(name, job = (cut ?? fetchGarment(this.ctx, this.files, name)).then(([gltf, skin]) => {
      if (this.gone) return; const g = new Garment(name, gltf.scene, skin, this.root, this.skeleton, this.dye); this.rest(() => { for (const s of g.sheets) s.measure(); }); this.made.set(name, g); this.setQuality(this.ctx.quality);
    }, (e: unknown) => { this.coming.delete(name); throw e; }));
    return job;
  }
  /** Giyince biter. `quiet` ışıksız ve anında: kayıttan yükleme, sergi. */
  async dress(name: Outfit, quiet = false): Promise<void> {
    this.wanted = name; await this.prepare(name); if (this.gone || this.wanted !== name || this.worn === name) return;
    if (quiet || !this.worn) this.swap(); else if (this.age > RISE) this.age = 0;
  }
  private swap(): void { if (this.worn) this.made.get(this.worn)!.wear(false); this.worn = this.wanted; const g = this.made.get(this.worn!)!; g.wear(true); for (const s of g.sheets) s.reset(); this.cloak(g.sheets.find((s) => s.kind === 'pelerin') ?? null); this.setQuality(this.lined ? 'high' : 'low'); }
  setQuality(q: Quality): void { this.lined = q !== 'low'; for (const [name, g] of this.made) for (const l of g.lines) l.visible = this.lined && name === this.worn; }
  reset(): void { if (this.worn) for (const s of this.made.get(this.worn)!.sheets) s.reset(); }
  dispose(): void { this.gone = true; for (const g of this.made.values()) g.dispose(); heroFlash.value = 0; }

  update(dt: number, casting: boolean, riding: boolean, w: Weather): void {
    this.age += dt; if (this.age >= RISE && this.worn !== this.wanted && this.age < Infinity) this.swap();
    const flash = heroFlash.value = this.age > RISE + FADE ? 0 : smooth(0, RISE, this.age) * (1 - smooth(RISE, RISE + FADE, this.age)), g = regalGlow.value, glow = casting ? GLOW.cast : Math.max(riding ? GLOW.ride : 0, flash * GLOW.dress);
    g.x = lerp(g.x, glow, ease(glow > g.x ? GLOW.up : GLOW.down, dt)); g.y = (g.y + dt * GLOW.flow) % (Math.PI * 2); flowNight(dt, w.air.length());
    if (this.worn) for (const s of this.made.get(this.worn)!.sheets) { const sewn = this.far && !SWEEPING.has(s.kind); s.mesh.castShadow = !sewn; if (sewn) s.sew(); else s.update(dt, w); }
  }
}
