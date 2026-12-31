/** Çantanın ortası: oyundaki kahramanın ta kendisi, kendi ışığında ve bulanan dünyanın önünde durur. Oyun saati bu sırada işlemez. */
import { BackSide, FramebufferTexture, HalfFloatType, LinearFilter, Mesh, PerspectiveCamera, Scene, SkinnedMesh, Vector2, Vector3, WebGLRenderTarget, type Material, type Object3D } from 'three';
import type { GameContext, Weapon } from '../../contracts';
import type { Stage } from '../../creatures/at';
import { AnimMachine } from '../../player/anim';
import type { BodyView } from '../../player/figure';
import { OUTFITS, type Outfit } from '../../player/outfits';
import type { HeroFigure } from '../../player/hero/body';
import { clamp, ease, lerp, smooth, wrap } from '../../player/maths';
import type { Mount } from '../../player/steed';
import { paintUniforms } from '../../render/uniforms';
import type { GearTier, Gift } from '../../story/rewards';
import { ARMS } from '../gear';
import { NARROW } from '../view';
import { makeBlur, makeCover } from './paint';
import { Rig } from './rig';
import { Stall } from './stall';

const FOV = 22, SAMPLES = 4, EYE = 1.32;
/** Görünen boy ve en az en (m), bakılan yükseklik ve bu noktanın ekrandaki yeri, yukarıdan pay. */
const FRAME = { wide: { tall: 2.38, across: 3.6, look: 0.95, at: 0.5 }, /** At: boy, en ve bakılan yükseklik; dar ekranda en. */ horse: { tall: 3.5, across: 5.6, look: 1.12, narrow: 2.7, /** Kartlara değmesin diye sola kayması, ekran enine pay (ui.css `.stabled`). */ aside: 0.04 }, narrow: { across: 1.5, look: 0.93, /** Kahramanın sığdığı boy, m. */ body: 2.12, /** Başlığın altı ve rafların üstü (ui.css), piksel; kartlar ayrıca ekran boyunun payıdır. */ top: 58, bottom: 318, cards: 0.2 } };
/** Fırça hamlelerinin süresi, sn. */
const OPEN = 0.42, CLOSE = 0.26;
/** Bulanıklık: iki geçişin yarıçapı ve ikincideki kıl kayması, ekran yüksekliğine pay. */
const BLUR = { size: 4, first: 0.05, second: 0.014, bristle: 0.05 };
/** Kameraya bakan yön; hepsi üç çeyrek durur. */
const FACE = Math.PI, TURNED: Record<Gift, number> = { sword: FACE + 0.42, staff: FACE - 0.4, bow: FACE + 0.75, cape: FACE - 0.5 };
/** Atın durduğu yön ve sahneye girerken döndüğü pay. */
const HORSE = { yaw: FACE - 0.92, from: 0.9 };
const SETTLE = 5, FRICTION = 3.2, DRAG = 0.0085, KEY_TURN = 1.5;
/** Seçilen silahın çizilme süresi, sn. */
const DRAW = 0.6;
/** İmlecin çektiği bakış ve ona varma hızı. */
const GAZE = { yaw: 0.5, pitch: 0.22, rate: 7 };
/** Ayak altı lekesinin yarıçapları, m. */
const POOL = { x: 0.74, z: 0.4, horse: { x: 1.75, z: 1.9 } };
/** Kıyafet kartındaki duruş ve kadraj, m. */
const PORTRAIT = { yaw: FACE - 0.5, middle: 0.9, half: 0.97 };
const BREEZE = new Vector3(1.5, 0, 0.5), CALM = { mode: 'ground', flatSpeed: 0, vy: 0, dashing: false, rolling: false } as const;
const foot = new Vector3();

/** Dar ekranda başlıkla raflar arasında kalan yer; kahraman oraya sığar. */
function squeezed(height: number): { f: { across: number; look: number }; least: number; at: number } {
  const f = FRAME.narrow, room = height * (1 - f.cards) - f.top - f.bottom;
  return { f, least: (f.body * height) / room, at: (f.top + room / 2) / height };
}

type Phase = 'shut' | 'opening' | 'open' | 'closing';
type Shoot = (room: Scene, middle: number, half: number) => HTMLCanvasElement;
interface Drawing { weapon: Weapon; share: number; ready: boolean }

export class BagStage {
  private readonly room = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 40);
  readonly rig = new Rig();
  private readonly blur = makeBlur(); private readonly cover = makeCover();
  private readonly target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: SAMPLES });
  private readonly soft = new WebGLRenderTarget(4, 4); private readonly painted = new WebGLRenderTarget(4, 4);
  private world: FramebufferTexture | null = null;
  private readonly size = new Vector2();
  private readonly view: BodyView = {
    anim: new AnimMachine(), position: new Vector3(), velocity: new Vector3(), wind: BREEZE.clone(), yaw: FACE, pitch: 0, roll: 0, speed: 0, time: 0, tumble: 0, spin: 0, spinSide: 1, ground: () => 0, gaze: { yaw: FACE, pitch: 0 },
  };
  private phase: Phase = 'shut'; private sweep = 0; private still = false; private spin = 0; private free = false; private aim = FACE; private step = 0;
  private readonly glanceAt = new Vector2();
  private drawing: Drawing | null = null; private readonly hushed: Object3D[] = [];

  private readonly stall: Stall;

  /** `fetch` inmemiş atı indirir. */
  constructor(private readonly ctx: GameContext, private readonly hero: HeroFigure, mount: Mount, fetch: () => Promise<void>) {
    this.stall = new Stall(this.room, hero, mount, fetch, () => this.warm());
    // Ebeveyni dünyadır; oda onu yalnız çizerken ödünç alır.
    this.room.children.push(hero.object as Object3D);
    this.room.matrixWorldAutoUpdate = true;
  }

  /** Çizilecek bir şey var: açık, açılıyor ya da kapanıyor. */ get busy(): boolean { return this.phase !== 'shut'; }
  /** Kahraman odada; oyun onu sürmez. */ get holds(): boolean { return this.phase === 'opening' || this.phase === 'open'; }

  /** Kahramanın boyası ışıksız odada başka derlenir; ilk açılış takılmasın. */
  async warm(pause?: () => Promise<void>): Promise<void> {
    const { renderer } = this.ctx;
    const compile = (part: Object3D): Promise<Object3D> => {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(this.target);
      try { return renderer.compileAsync(part, this.camera, this.room); }
      finally { renderer.setRenderTarget(before); }
    };
    if (!pause) { await compile(this.room); return; }
    // Başlıkta bütün kıyafetlerin yeni programları aynı kareye yığılmasın.
    const parts: Mesh[] = [];
    this.room.traverse((o) => {
      if (o instanceof Mesh) parts.push(o.children.length ? Object.create(o, { children: { value: [] } }) as Mesh : o);
    });
    for (const part of parts) {
      const count = renderer.info.programs?.length;
      const ready = compile(part);
      // Oda ışıksız. Dünya bir sonraki çizimde odanın henüz bağlanmamış
      // programını kullanmak yerine önbellekteki kendi programını seçsin.
      for (const m of Array.isArray(part.material) ? part.material : [part.material]) m.needsUpdate = true;
      await ready;
      if (renderer.info.programs?.length !== count) await pause();
    }
  }

  /** `shoot` dünyayı tuvale çizer; açılışta iki kez çağrılır: geçiş için kahramanlı, bulanıklık için kahramansız. */
  open(gift: Gift, still: boolean, shoot: () => void): void {
    const { hero, view } = this;
    this.phase = 'shut'; shoot(); this.keep();
    hero.object.visible = false; shoot(); this.smear(); hero.object.visible = true;
    this.phase = 'opening'; this.sweep = 0; this.still = still; this.spin = 0; this.free = false; this.glanceAt.set(0, 0);
    view.anim.reset(); view.yaw = this.aim = TURNED[gift]; view.gaze!.yaw = FACE; view.gaze!.pitch = 0;
    hero.fade(0); hero.show(true); hero.settle(view);
  }
  /** Kahraman dünyaya döner; son hâli hamleler onu örtene dek ekranda kalır. `play` oyundaki duruşudur. */
  close(play: BodyView): void {
    if (!this.holds) return;
    this.phase = 'closing'; this.sweep = 0;
    this.drawn(); this.stall.release();
    this.hero.show(false); this.hero.settle(play);
  }
  /** Çizim biter: silah bütündür, çizgileri geri gelir. */
  private drawn(): void {
    if (this.drawing) this.hero.reveal(this.drawing.weapon, 1);
    this.drawing = null;
    for (const line of this.hushed.splice(0)) line.visible = true;
  }
  /** Yarım silahın dış çizgisi çizim sınırında uzayıp taşar; silah bitene dek gizlenir. Giysininki iskeletlidir, durur. */
  private hush(): void {
    this.hero.object.traverse((o) => { if (o instanceof Mesh && !(o instanceof SkinnedMesh) && o.visible && (o.material as Material).side === BackSide) { o.visible = false; this.hushed.push(o); } });
  }

  turn(dx: number): void { this.free = true; this.view.yaw = wrap(this.view.yaw + dx * DRAG); this.spin = this.step > 0 ? clamp((dx * DRAG) / this.step, -9, 9) : 0; }
  /** Basılı tuşla döndürme, -1..1. */
  wheel(side: number): void { if (side) { this.free = true; this.spin = side * KEY_TURN; } }
  glance(x: number, y: number): void { this.glanceAt.set(clamp(x, -1, 1), clamp(y, -1, 1)); }
  /** Bakılan parçanın en iyi göründüğü yana döner. */
  pose(gift: Gift): void { this.stall.leave(); this.aim = TURNED[gift]; this.free = false; }
  /** Kahramanın yerine at gelir. */
  stable(look: number): void { this.stall.enter(look); this.aim = HORSE.yaw; this.view.yaw = wrap(HORSE.yaw - HORSE.from); this.free = false; }
  /** At yeni görünüşünü giyer. */
  saddle(look: number): void { this.stall.wear(look); this.aim = HORSE.yaw; this.free = false; }
  steedPicture(look: number, shoot: Shoot): Promise<HTMLCanvasElement> { return this.stall.picture(look as Stage, shoot); }
  /** Seçilen silah uçtan uca çizilir; dosyası inene dek elde eskisi durur. */
  async show(gift: Gift, tier: GearTier): Promise<void> {
    this.pose(gift);
    if (gift === 'cape') return;
    this.drawn();
    const drawing: Drawing = this.drawing = { weapon: gift, share: 0, ready: false };
    await this.hero.prepare(gift, tier).catch(() => undefined);
    if (this.drawing !== drawing) return;
    this.hero.reveal(gift, 0); drawing.ready = true;
  }
  private readonly portraits = new Map<Outfit, HTMLCanvasElement>();
  private posing: Promise<unknown> = Promise.resolve();
  /** Kıyafetin resmi kahramanın üstünde bir kez çekilir; `worn` geri giydirilir. Çekimler sıraya girer. */
  portrait(name: Outfit, worn: () => Outfit, shoot: Shoot): Promise<HTMLCanvasElement> {
    const next = this.posing.then(() => this.sit(name, worn, shoot));
    this.posing = next.catch(() => undefined);
    return next;
  }
  /** Dosya indikten sonrası tek karede biter. */
  private async sit(name: Outfit, worn: () => Outfit, shoot: Shoot): Promise<HTMLCanvasElement> {
    const { hero, view, portraits } = this, made = portraits.get(name);
    if (made) return made;
    await hero.prepare('cape', (OUTFITS.indexOf(name) + 1) as GearTier);
    if (!this.holds) throw new Error('çanta kapandı');
    const { yaw } = view;
    await hero.dress(name, true);
    for (const w of ARMS) hero.reveal(w, 0);
    view.yaw = PORTRAIT.yaw; hero.settle(view);
    const picture = this.stall.aside(() => shoot(this.room, PORTRAIT.middle, PORTRAIT.half));
    portraits.set(name, picture);
    for (const w of ARMS) hero.reveal(w, 1);
    await hero.dress(worn(), true);
    view.yaw = yaw; hero.settle(view);
    return picture;
  }

  update(dt: number): void {
    if (this.phase === 'shut') return;
    this.step = dt;
    this.sweep = Math.min(1, this.sweep + dt / (this.phase === 'closing' ? CLOSE : OPEN));
    if (this.sweep === 1) { if (this.phase === 'closing') { this.phase = 'shut'; this.release(); return; } this.phase = 'open'; }
    if (this.phase === 'closing') return;
    const { view, hero, drawing, glanceAt } = this, gaze = view.gaze!, k = ease(GAZE.rate, dt);
    if (this.free) { view.yaw = wrap(view.yaw + this.spin * dt); this.spin *= Math.exp(-FRICTION * dt); } else view.yaw = wrap(view.yaw + wrap(this.aim - view.yaw) * ease(SETTLE, dt));
    gaze.yaw = lerp(gaze.yaw, FACE + glanceAt.x * GAZE.yaw, k); gaze.pitch = lerp(gaze.pitch, glanceAt.y * GAZE.pitch, k);
    view.time += dt;
    if (drawing?.ready) {
      if (drawing.share === 0) this.hush();
      drawing.share = Math.min(1, drawing.share + dt / DRAW); hero.reveal(drawing.weapon, smooth(0, 1, drawing.share));
      if (drawing.share === 1) this.drawn();
    }
    view.anim.update(dt, CALM); hero.update(dt, view);
    this.stall.update(dt, view.yaw, this.still);
  }

  /** Kapanırken dünyanın canlı karesi önceden tuvalde olmalıdır. */
  render(): void {
    if (this.phase === 'shut') return;
    const { renderer } = this.ctx, { uniforms: u } = this.cover;
    if (this.phase === 'closing') this.keep(); else { this.fit(); this.rig.draw(renderer, this.room, this.camera, this.target, this.view.time, true); }
    u.uWorld.value = this.world; u.uBack.value = this.painted.texture; u.uHero.value = this.target.texture; u.uBrush.value = paintUniforms.uBrush.value;
    u.uSweep.value = this.sweep; u.uAway.value = Number(this.phase === 'closing'); u.uStill.value = Number(this.still);
    this.cover.draw(renderer, null);
  }
  dispose(): void { this.room.children.length = 0; this.release(); this.target.dispose(); this.soft.dispose(); this.painted.dispose(); this.rig.dispose(); this.blur.dispose(); this.cover.dispose(); }

  /** Kadraj ve lekenin yeri; dar ekranda kahraman üst yarıdadır. */
  private fit(): void {
    const { renderer } = this.ctx, { x: w, y: tall } = renderer.getDrawingBufferSize(this.size), narrow = renderer.domElement.clientWidth < NARROW, { camera, cover: { uniforms: u } } = this;
    const { f, least, at } = narrow ? squeezed(renderer.domElement.clientHeight) : { f: FRAME.wide, least: FRAME.wide.tall, at: FRAME.wide.at }, { horse } = FRAME, k = smooth(0, 1, this.stall.share);
    const across = lerp(f.across, narrow ? horse.narrow : horse.across, k), shown = Math.max(lerp(least, narrow ? least : horse.tall, k), (across * tall) / w);
    this.target.setSize(w, tall);
    camera.aspect = w / tall; camera.position.set(0, EYE, shown / 2 / Math.tan((FOV * Math.PI) / 360));
    camera.setViewOffset(w, tall, narrow ? 0 : horse.aside * k * w, (0.5 - at) * tall, w, tall);
    camera.lookAt(0, lerp(f.look, horse.look, k), 0); camera.updateMatrixWorld();
    foot.set(0, 0, 0).project(camera);
    u.uFoot.value.set(foot.x * 0.5 + 0.5, foot.y * 0.5 + 0.5, lerp(POOL.x, POOL.horse.x, k) / shown / camera.aspect, (lerp(POOL.z, POOL.horse.z, k) / shown) * 0.36);
    u.uAspect.value = camera.aspect; u.uNarrow.value = Number(narrow); u.uGlow.value.set(0.5, narrow ? 1 - at : 0.54);
  }
  /** Tuvaldeki kareyi alır. */
  private keep(): void {
    const { renderer } = this.ctx, { x: w, y: tall } = renderer.getDrawingBufferSize(this.size);
    if (this.world?.image.width !== w || this.world.image.height !== tall) { this.world?.dispose(); this.world = new FramebufferTexture(w, tall); this.world.minFilter = this.world.magFilter = LinearFilter; }
    renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(this.world);
  }
  /** Tuvaldeki kareden boyanmış, bulanık arkayı üretir; `keep` ile alınan kareyi bozmaz. */
  private smear(): void {
    const { renderer } = this.ctx, { x: w, y: tall } = renderer.getDrawingBufferSize(this.size), clean = this.world, { uniforms: u } = this.blur;
    this.world = null; this.keep(); const bare = this.world!; this.world = clean;
    for (const t of [this.soft, this.painted]) t.setSize(Math.ceil(w / BLUR.size), Math.ceil(tall / BLUR.size));
    u.uAspect.value = w / tall; u.uBrush.value = paintUniforms.uBrush.value;
    u.uSource.value = bare; u.uReach.value = BLUR.first; u.uBristle.value = 0; this.blur.draw(renderer, this.soft);
    u.uSource.value = this.soft.texture; u.uReach.value = BLUR.second; u.uBristle.value = BLUR.bristle; this.blur.draw(renderer, this.painted);
    bare.dispose(); renderer.setRenderTarget(null);
  }
  /** Kapalıyken ekran boyu bellek tutmaz. */
  private release(): void { this.world?.dispose(); this.world = null; for (const t of [this.target, this.soft, this.painted]) t.setSize(4, 4); }
}
