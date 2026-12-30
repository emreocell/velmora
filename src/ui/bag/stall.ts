/** Çantanın at yanı: kahraman çözülür, oyundaki atın ta kendisi fırça fırça boyanıp onun yerine geçer. */
import type { Object3D, Scene } from 'three';
import type { Stage, Steed } from '../../creatures/at';
import type { HeroFigure } from '../../player/hero/body';
import { clamp, smooth } from '../../player/maths';
import type { Mount } from '../../player/steed';

/** Yer değiştirme, sn: ilk payında kahraman çözülür, sonrasında at boyanır. */
const SWAP = 0.95, HERO_GONE = 0.36;
/** Kart resmi baş ve göğüstür: baktığı yön, yana kayması, kadrajın ortası ve yarısı (m), duruşun evresi. */
const PORTRAIT = { yaw: Math.PI - 0.36, aside: 0.27, middle: 1.42, half: 1.04, phase: 0.2 };
/** Arada bir eşinir, sn. */
const PAW = { first: 3.5, every: 11 };

type Shoot = (room: Scene, middle: number, half: number) => HTMLCanvasElement;
/** Boyaları bu odanın ışığında derler. */
type Warm = () => Promise<void>;

export class Stall {
  /** Kahramandan ata geçiş, 0..1; kadraj da bununla genişler. */ share = 0;
  private wanted = false;
  private steed: Steed | null = null;
  private look: Stage = 1;
  private rest = PAW.first;
  /** Oyundan alınan at odada ve derlendi. */ private ready: Promise<Steed> | null = null;
  private readonly pictures = new Map<Stage, HTMLCanvasElement>();
  private shooting: Promise<unknown> = Promise.resolve();

  constructor(private readonly room: Scene, private readonly hero: HeroFigure, private readonly mount: Mount, private readonly fetch: () => Promise<void>, private readonly warm: Warm) {}

  /** At sahneye gelir; `look` görünen basamaktır. */
  enter(look: number): void {
    this.look = look as Stage; this.wanted = true; this.rest = PAW.first;
    void this.borrow().then((s) => { if (!this.steed) s.setStage(this.look, true); this.steed = s; }, () => { this.wanted = false; });
  }
  leave(): void { this.wanted = false; }
  /** Çanta kapandı: at ve kahraman hemen oyuna döner. */
  release(): void {
    this.wanted = false; this.share = 0; this.steed = null; this.ready = null;
    const s = this.mount.body, at = s ? this.room.children.indexOf(s.object) : -1;
    if (at >= 0) { this.room.children.splice(at, 1); s!.staged = false; s!.play('dinlenme', 0); this.mount.home(); }
    this.hero.object.visible = true; this.hero.fade(0);
  }
  /** Yeni görünüş atın üstünde boyanarak yayılır. */
  wear(look: number): void {
    const { steed, look: old } = this;
    this.look = look as Stage;
    if (!steed) return;
    steed.setStage(old, true); steed.setStage(this.look); steed.play('esinme'); this.rest = PAW.every;
  }

  update(dt: number, yaw: number, still: boolean): void {
    const { hero, steed } = this, there = this.wanted && steed !== null;
    this.share = still ? Number(there) : clamp(this.share + (there ? dt : -dt) / SWAP, 0, 1);
    hero.object.visible = this.share < HERO_GONE;
    hero.fade(smooth(0, HERO_GONE, this.share));
    if (!steed) return;
    if ((this.rest -= dt) < 0) { this.rest = PAW.every; steed.play('esinme'); } else if (steed.current === 'esinme' && steed.phase >= 1) steed.play('dinlenme');
    this.place(steed, yaw); steed.update(dt);
    steed.object.visible = this.share > HERO_GONE;
    steed.coat.knobs.whole.value = smooth(HERO_GONE, 1, this.share);
  }

  /** Beş görünüşün kart resmi, her biri kendi karesinde bir kez çekilir. */
  picture(look: Stage, shoot: Shoot): Promise<HTMLCanvasElement> {
    const next = this.shooting.then(async () => {
      const made = this.pictures.get(look);
      if (made) return made;
      const steed = await this.borrow();
      await new Promise(requestAnimationFrame);
      if (!this.ready) throw new Error('çanta kapandı');
      return this.sit(steed, look, shoot);
    });
    this.shooting = next.catch(() => undefined);
    return next;
  }
  /** Kahramanın kart resmi çekilirken odada yalnız o durur. */
  aside<R>(draw: () => R): R {
    const { hero } = this, horse = this.mount.body?.object, was = [hero.object.visible, horse?.visible ?? false] as const;
    hero.object.visible = true; hero.fade(0); if (horse && this.ready) horse.visible = false;
    const out = draw();
    hero.object.visible = was[0]; hero.fade(smooth(0, HERO_GONE, this.share)); if (horse && this.ready) horse.visible = was[1];
    return out;
  }

  private sit(steed: Steed, look: Stage, shoot: Shoot): HTMLCanvasElement {
    const { hero, room } = this, { object } = steed, { yaw, aside, middle, half, phase } = PORTRAIT, was = [hero.object.visible, object.visible, object.rotation.y] as const;
    hero.object.visible = false; object.visible = true; this.place(steed, yaw); object.position.x = aside;
    steed.setStage(look, true); steed.hold('dinlenme', phase);
    const picture = shoot(room, middle, half);
    object.position.x = 0;
    this.pictures.set(look, picture);
    steed.setStage(this.look, true);
    [hero.object.visible, object.visible, object.rotation.y] = was;
    return picture;
  }
  private borrow(): Promise<Steed> {
    return this.ready ??= (async () => {
      await this.fetch();
      const steed = this.mount.body;
      if (!steed) throw new Error('at inmedi');
      if (!this.ready) throw new Error('çanta kapandı');
      steed.staged = true; steed.object.visible = false; this.place(steed, PORTRAIT.yaw); steed.hold('dinlenme', 0);
      if (!this.room.children.includes(steed.object)) this.room.children.push(steed.object as Object3D);
      steed.object.visible = true; const compiled = this.warm(); steed.object.visible = false;
      await compiled;
      if (!this.ready) throw new Error('çanta kapandı');
      return steed;
    })().catch((e: unknown) => { this.ready = null; throw e; });
  }
  private place(steed: Steed, yaw: number): void { steed.object.position.set(0, 0, 0); steed.object.rotation.set(0, yaw, 0); }
}
