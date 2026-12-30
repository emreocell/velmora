/** Silahların kademeleri: her kademe ayrı dosyadır, ilk kez istenince iner, sonra elde tutulur. */
import { Float32BufferAttribute, Mesh, MeshDepthMaterial, SRGBColorSpace, Vector2, Vector4, type Material, type Object3D, type Texture } from 'three';
import { modelLoader } from '../../core/modelLoader';
import type { GameContext, Weapon } from '../../contracts';
import type { Cut } from './crown';
import { POWER, shine, WHOLE, type Drawn, type Shine, type Slit } from './gear';
import { lineMaterial, paintMaterial } from './material';
import { loadNight } from './night';
import { OPEN } from './passage';
import { Relic } from './relics';

export type Tier = 1 | 2 | 3 | 4;
export const TIERS: readonly Tier[] = [1, 2, 3, 4];
export const TOP: Tier = 4;
export type Part = Weapon | 'sheath';
/** Her silah türünün kendi boyası (ad.webp) ve payı (ad-pay.webp: r metal, g pürüz, b gece) vardır; kın kılıcınkini kullanır. */
const SKINS: Record<Weapon, string> = { sword: 'kilic', staff: 'asa', bow: 'yay' };
const FILES: Record<Part, string> = { sword: 'kilic', staff: 'asa', bow: 'yay', sheath: 'kin' };
/** Kendi boyunca çizilmeye başladığı ve bittiği yükseklik, m. */
const SPAN: Record<Weapon, readonly [number, number]> = { sword: [-0.16, 0.95], staff: [-1.02, 0.98], bow: [-0.72, 0.88] };
const LINE_WIDTH = 0.0011;
/** Bir ipten sarkan süsler: kesim, ipin bağlandığı yere bakar. */
const HUNG = /^(can|tuy|kurdele)\d$/;
/** Kesilmemiş silahın dibi. */
const UNCUT = -1e3;
/** Gece göğü taşıyan ilk kademe. */
const STARRY: Tier = 4;

/** Bir silahın malzemeleri. */
export interface Coat { paint: Material; line: Material; light: Shine; skin: Skin }
type Skin = readonly [map: Texture, share: Texture];
/** Dokusu inmeden de ayarlanabilenler: belirme çizgisi, yarığın düzlemi ve ışığın gücü. */
interface Dial { drawn: Drawn; cut: Cut; slit: Slit; power: { value: number } }

export class Arsenal {
  private readonly coats = new Map<Part, Promise<Coat>>();
  private readonly dials: Record<Part, Dial>;
  private readonly held = new Map<string, Promise<Relic>>();
  private readonly loader = modelLoader();
  /** Kirişi biçim değiştiren modelin gölgesi: ortak derinlik malzemesi öteki silahlarla onun arasında gidip gelmesin. */
  private readonly shade = new MeshDepthMaterial();
  private outlined = true;
  private gone = false;
  constructor(private readonly ctx: GameContext, private readonly dir: string) {
    const dial = (): Dial => ({ drawn: { value: WHOLE }, cut: { value: new Vector2(UNCUT, 0) }, slit: { value: new Vector4(0, 0, 0, OPEN) }, power: { value: POWER } }), sword = dial(); this.dials = { sword, staff: dial(), bow: dial(), sheath: { ...dial(), drawn: sword.drawn } };
  }

  /** Asanın kesildiği yükseklik; altı çizilmez. */ get cut(): Cut { return this.dials.staff.cut; }
  /** Parçanın yarık düzlemi. */ slit(part: Part): Slit { return this.dials[part].slit; }

  /** Parçanın boyası; ilk istenince iner. Kın kılıcın dokusunu paylaşır, kendi düzlemiyle kesilir. */
  coat(w: Part): Promise<Coat> {
    let made = this.coats.get(w);
    if (!made) { made = w === 'sheath' ? this.coat('sword').then((c) => this.dye('sheath', c.skin)) : this.paint(w); made.catch(() => this.coats.delete(w)); this.coats.set(w, made); }
    return made;
  }
  private async paint(w: Weapon): Promise<Coat> {
    const { ctx, dir } = this, [map, share] = await Promise.all([ctx.loadTexture(`${dir}${SKINS[w]}.webp`), ctx.loadTexture(`${dir}${SKINS[w]}-pay.webp`, { srgb: false })]);
    for (const t of [map, share]) { t.flipY = false; t.anisotropy = 8; } map.colorSpace = SRGBColorSpace; map.needsUpdate = share.needsUpdate = true;
    return this.dye(w, [map, share]);
  }
  private dye(part: Part, skin: Skin): Coat {
    const { drawn, cut, slit, power } = this.dials[part], [map, share] = skin;
    return { paint: paintMaterial(map, 'gear', drawn, share, cut, slit), line: lineMaterial(map, LINE_WIDTH, drawn, cut, slit), light: shine(map, drawn, cut, power, slit), skin };
  }

  /** Kademenin modelini verir; aynı dosya bir kez iner. */
  get(part: Part, tier: Tier): Promise<Relic> {
    const file = `${FILES[part]}${tier > 1 ? tier : ''}.glb`; let made = this.held.get(file);
    if (!made) {
      made = Promise.all([this.loader.loadAsync(this.dir + file), this.coat(part), tier >= STARRY ? loadNight(this.ctx) : null]).then(([g, coat]) => this.dressed(g.scene, coat));
      made.catch(() => this.held.delete(file)); this.held.set(file, made);
    }
    return made;
  }
  private dressed(root: Object3D, coat: Coat): Relic {
    const meshes: Mesh[] = [], lines: Mesh[] = [];
    root.traverse((o) => { if (o instanceof Mesh) meshes.push(o); });
    const strung = even(meshes);
    for (const m of meshes) {
      const { position: at } = m.geometry.attributes, high = new Float32Array(at!.count); for (let i = 0; i < high.length; i++) high[i] = m.position.y + (HUNG.test(m.name) ? 0 : at!.getY(i)); m.geometry.setAttribute('aHigh', new Float32BufferAttribute(high, 1));
      const kind = (m.material as Material).name; (m.material as Material).dispose(); m.frustumCulled = false;
      if (kind !== 'silah') { m.material = kind === 'duman' ? coat.light.smoke : coat.light.glow; m.renderOrder = kind === 'duman' ? 1 : 2; continue; }
      m.material = coat.paint; m.castShadow = m.receiveShadow = true; if (strung) m.customDepthMaterial = this.shade;
      const l = m.clone(false) as Mesh; l.material = coat.line; l.castShadow = l.receiveShadow = false; l.name = ''; l.position.set(0, 0, 0); l.visible = this.outlined; m.add(l); lines.push(l);
    }
    const relic = new Relic(root, lines, coat.light); if (this.gone) relic.dispose(); return relic;
  }

  /** Silahın çizilmiş payı: 0 hiç yok, 1 tamam. */
  reveal(w: Weapon, share: number): void { const [from, to] = SPAN[w]; this.dials[w].drawn.value = share >= 1 ? WHOLE : from + (to - from) * share; }
  /** Silahın ışığından kalan pay, 0..1. */
  dim(w: Weapon, share: number): void { this.dials[w].power.value = POWER * share; }
  outline(on: boolean): void { this.outlined = on; for (const r of this.held.values()) void r.then((x) => { for (const l of x.lines) l.visible = on; }, () => undefined); }
  dispose(): void {
    this.gone = true; this.shade.dispose(); for (const r of this.held.values()) void r.then((x) => x.dispose(), () => undefined);
    for (const made of this.coats.values()) void made.then((c) => { for (const x of [c.paint, c.line, c.light.glow, c.light.smoke, ...c.skin]) x.dispose(); }, () => undefined);
  }
}

/** Parçalar aynı boyayı paylaşır: biri biçim değiştiriyorsa ötekilere de sıfır hedef verilir, yoksa boya her karede iki program arasında gidip gelir. */
function even(meshes: readonly Mesh[]): boolean {
  const model = meshes.find((m) => Object.keys(m.geometry.morphAttributes).length)?.geometry; if (!model) return false;
  for (const m of meshes) {
    const g = m.geometry; if (Object.keys(g.morphAttributes).length) continue;
    const count = g.attributes.position!.count;
    for (const [kind, targets] of Object.entries(model.morphAttributes)) g.morphAttributes[kind as 'position'] = targets.map((t) => new Float32BufferAttribute(new Float32Array(count * t.itemSize), t.itemSize));
    g.morphTargetsRelative = model.morphTargetsRelative; m.updateMorphTargets();
  }
  return true;
}
