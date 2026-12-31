/** Kahraman: ortak beden, giyilen kıyafet, klipler, eklemler, yüz ve silahlar. İleri -z; `object` ayak tabanının ortasındadır. */
import { AnimationClip, AnimationMixer, Group, LinearSRGBColorSpace, LoopOnce, LoopRepeat, Quaternion, SkinnedMesh, Vector3, type AnimationAction, type Object3D } from 'three';
import { modelLoader } from '../../core/modelLoader';
import type { GameContext, Quality, Weapon } from '../../contracts';
import { Blend } from './blend';
import { FootPlacement, type GroundAt } from './footing';
import { GAIT, STRIDE_SPEED } from './gait';
import { Heading } from './heading';
import type { Posture } from './posture';
import { Skeleton } from './skeleton';
import type { Outfit } from '../outfits';
import { loadWeapons, type Ranks, type WeaponSet } from './weapons';
import { Archery } from './archery';
import { Closet, fetchGarment, type Files } from './closet';
import { Face } from './face';
import { Joints } from './joints';
import { Pluck } from './pluck';
import { Life } from './life';
import { edgeMaterial, heroMaterial, type Skin } from './paint';
import type { Weather } from './sheet';
import { Swing } from './swing';

export type { Outfit } from '../outfits';
export type { Expression } from './face';
export { STRIDE_SPEED };
export type ClipName = 'idle' | (typeof GAIT)[number] | 'jump' | 'fall' | 'land' | 'dash' | 'ride' | 'cast_light' | 'cast_heavy' | 'hit' | 'sword_1' | 'sword_2' | 'sword_3' | 'bow_draw' | 'bow_release' | 'talk'
  | 'stop' | 'stop_r' | 'turn_l' | 'turn_r' | 'roll' | 'tumble' | 'collapse' | 'rise' | 'swim' | 'tread' | 'sheathe' | 'draw' | 'reach' | 'reach_l' | 'sword_1_draw' | 'fidget_shoulders' | 'fidget_look' | 'fidget_hilt';

/** Birlikte dönen klipler: payları `drive` ile verilir. */
const TEAMS = { gait: GAIT, water: ['swim', 'tread'] } as const;
export type TeamName = keyof typeof TEAMS;
export interface PlayOptions {
  /** Geçiş süresi, sn. */ fade?: number; speed?: number;
  /** 'upper' belden yukarısı, 'lower' bacaklar; öteki yarı ne yapıyorsa sürer. */ layer?: 'full' | 'upper' | 'lower';
  /** Döngünün başladığı pay, 0..1. */ phase?: number;
}
export interface HeroMotion { /** Dünya hızı, m/s. */ velocity: Vector3; /** ctx.atmosphere.wind ile aynı biçim. */ wind: { x: number; z: number; strength: number } }

export const ARMS_DIR = 'models/kahraman2/';
const LOOPS: ReadonlySet<string> = new Set(['idle', 'walk', 'jog', 'run', 'step', 'fall', 'ride', 'talk', 'swim', 'tread', ...Object.keys(TEAMS)]);
const baseOf = (clip: string): string => { const i = clip.indexOf('_'); return i < 0 ? clip : clip.slice(0, i); };
const isLoop = (clip: string): boolean => LOOPS.has(baseOf(clip));
const LOWER = /^(hips|leg|shin|foot|toe|bag)/;
/** Tutulan yerin yarıçapı, m. */
const HANDLE: Record<Weapon, number> = { sword: 0.017, staff: 0.0255, bow: 0.022 }, STRING = 0.012, REIN = 0.01;
const LINE_WIDTH = 0.0011, WIND_SPEED = 3.2, FADE = 0.16, TURN_RADIUS = 0.2;

/** Kıyafeti giyili, `arms` silahları hazır gelir; ötekiler `weapons.complete` ile iner. */
export async function createHero(ctx: GameContext, outfit: Outfit = 'cirak', arms: Ranks = { sword: 1, staff: 1, bow: 1 }): Promise<Hero> {
  const loader = modelLoader();
  const files: Files = {
    model: (file) => loader.loadAsync(ARMS_DIR + file),
    skin: async (file): Promise<Skin> => { const [map, share] = await Promise.all([ctx.loadTexture(`${ARMS_DIR}${file}.webp`), ctx.loadTexture(`${ARMS_DIR}${file}.pay.webp`)]); share.colorSpace = LinearSRGBColorSpace; map.needsUpdate = share.needsUpdate = true; return { map, share }; },
  };
  const clothes = fetchGarment(ctx, files, outfit), [body, clips, skin, weapons] = await Promise.all([files.model('bas.glb'), files.model('klipler.glb'), files.skin('bas'), loadWeapons(ctx, ARMS_DIR, arms)]);
  const hero = new Hero(ctx, body.scene, clips.animations, skin, files, weapons); await hero.wardrobe.prepare(outfit, clothes); await hero.wardrobe.dress(outfit, true); return hero;
}

export class Hero {
  readonly object = new Group(); readonly clips: readonly string[]; readonly face: Face; readonly footing: FootPlacement; readonly wardrobe: Closet; readonly joints: Joints; readonly life: Life;
  /** Klibin üstüne binen duruş ve ayakların altındaki zemin; sergide yoktur. */ posture: Posture | null = null;
  ground: GroundAt | null = null; /** Dünya noktasının (x, z) yüksekliği; uzun etek yere batmasın. */ floor: GroundAt | null = null;
  /** 0..1 at üstünde: kumaş atın sırtına serilir, boş eller dizgini kavrar. */ saddled = 0;
  private readonly body: Skeleton; private readonly heading: Heading; private readonly mixer: AnimationMixer; private readonly swing: Swing; private readonly archery: Archery; /** Yarığa uzanan eller. */ readonly pluck: Pluck;
  private readonly actions = new Map<string, { lower: AnimationAction; upper: AnimationAction; duration: number }>();
  private readonly teams = new Map<Weapon | null, Record<TeamName, { name: string; clips: string[] }>>();
  private readonly doing = { still: false, effort: false, speed: 0 };
  private readonly current = { lower: new Blend(), upper: new Blend() };
  private readonly lines: Object3D[] = []; private readonly owned: { dispose(): void }[] = [];
  private readonly lastVel = new Vector3(); private readonly lastQ = new Quaternion();
  private time = 0; private fresh = true; private weaponName: Weapon | null = null;

  constructor(ctx: GameContext, model: Object3D, animations: AnimationClip[], skin: Skin, files: Files, readonly weapons: WeaponSet) {
    this.object.add(model); this.face = new Face(ctx.rng.fork('hero-face'));
    const flesh = model.getObjectByName('ten') as SkinnedMesh, hair = model.getObjectByName('sac') as SkinnedMesh, edge = edgeMaterial(skin, LINE_WIDTH);
    flesh.material = heroMaterial(skin, 'skin', this.face.uniforms); hair.material = heroMaterial(skin, 'hair');
    for (const m of [flesh, hair]) {
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const l = new SkinnedMesh(m.geometry, edge); l.bind(m.skeleton, m.bindMatrix); l.frustumCulled = false; m.parent!.add(l); this.lines.push(l); this.owned.push(m.geometry, m.material as { dispose(): void } & typeof m.material);
    }
    this.lines.push(...weapons.attach(this.object)); this.object.updateMatrixWorld(true);
    this.wardrobe = new Closet(ctx, files, this.object, flesh.skeleton, (work) => { const kept = flesh.skeleton.bones.map((b) => ({ b, p: b.position.clone(), q: b.quaternion.clone() })); flesh.skeleton.pose(); this.object.updateWorldMatrix(true, true); work(); for (const { b, p, q: turn } of kept) { b.position.copy(p); b.quaternion.copy(turn); } this.object.updateWorldMatrix(true, true); }, (cape) => weapons.cloak(cape));
    this.swing = new Swing(this.object); this.joints = new Joints(model); this.archery = new Archery(model); this.pluck = new Pluck(model); this.life = new Life(ctx.rng.fork('hero-life')); this.body = new Skeleton(model); this.footing = new FootPlacement(this.body);
    this.owned.push(edge, skin.map, skin.share, flesh.skeleton, weapons); this.mixer = new AnimationMixer(model);
    for (const c of animations) {
      const half = (lower: boolean): AnimationAction => {
        const clip = new AnimationClip(`${c.name}:${lower ? 'lower' : 'upper'}`, c.duration, c.tracks.filter((t) => LOWER.test(t.name) === lower)), a = this.mixer.clipAction(clip); a.setLoop(isLoop(c.name) ? LoopRepeat : LoopOnce, Infinity); a.clampWhenFinished = true; return a;
      };
      this.actions.set(c.name, { lower: half(true), upper: half(false), duration: c.duration });
    }
    // Koşuda her kare sorulur. Silaha özel klipler yüklemeden sonra değişmez.
    for (const w of [null, 'sword', 'staff', 'bow'] as const) {
      const group = (key: TeamName) => {
        const clips = TEAMS[key].map(c => this.resolve(c, w));
        return { name: clips[0]!.replace(/^[a-z]+/, key), clips };
      };
      this.teams.set(w, { gait: group('gait'), water: group('water') });
    }
    this.clips = animations.map((c) => c.name); this.heading = new Heading(animations); this.setQuality(ctx.quality);
  }

  setQuality(q: Quality): void { for (const l of this.lines) l.visible = q !== 'low'; this.wardrobe.setQuality(q); this.weapons.outline(q !== 'low'); }
  /** Şu an elde olan silah. */ get weapon(): Weapon | null { return this.weaponName; }
  duration(clip: ClipName): number { return this.actions.get(clip)?.duration ?? 0; }
  playing(layer: 'lower' | 'upper' = 'lower'): string { return this.current[layer].name; }

  /** Klibi başlatır; döngülü klip zaten oynuyorsa yalnız hızını değiştirir. */
  play(clip: ClipName | TeamName, o: PlayOptions = {}): void {
    const group = clip in TEAMS ? this.teams.get(this.weaponName)![clip as TeamName] : null;
    const team = group?.clips ?? [this.resolve(clip, this.weaponName)], name = group?.name ?? team[0]!;
    if (!this.actions.has(team[0]!)) return;
    if (o.layer !== 'upper') this.start('lower', name, team, o);
    if (o.layer !== 'lower') this.start('upper', name, team, o);
    // Büyü üst gövdede biterken kollar bacakların adımına yeniden girer.
    if (isLoop(name) && this.current.lower.name === this.current.upper.name) this.current.upper.follow(this.current.lower);
    this.pose();
  }
  private pose(): void { this.weapons.pose(this.current.upper.name, this.clock, this.weaponName, this.current.lower.name === 'ride'); }
  /** Üst gövde klibinin kendi zamanı, sn. */ get clock(): number { return this.current.upper.action?.time ?? 0; }
  /** Oynayan klibin hızını değiştirir; 0 dondurur. */
  pace(speed: number): void { this.current.lower.pace(speed); this.current.upper.pace(speed); }
  /** Oynayan takımın paylarını ve hızlarını verir; takım o yarıda oynamıyorsa dokunmaz. */
  drive(team: TeamName, shares: ArrayLike<number>, rates: ArrayLike<number>): void {
    const { lower, upper } = this.current;
    if (baseOf(lower.name) === team) lower.drive(shares, rates);
    if (baseOf(upper.name) === team) upper.drive(shares, rates);
  }
  /** Bacaklardaki döngünün kaldığı pay, 0..1. */
  get phase(): number { const { action } = this.current.lower; return action ? wrapped(action.time / action.getClip().duration) : 0; }

  /** Klibin eldekine özel türü varsa onu seçer (idle_sword, eli boşken idle_free). */
  private resolve(clip: string, weapon: Weapon | null): string { const own = `${clip}_${weapon ?? 'free'}`; return this.actions.has(own) ? own : clip; }
  private start(layer: 'lower' | 'upper', name: string, team: readonly string[], o: PlayOptions): void {
    const now = this.current[layer], old = now.action; if (now.name === name && isLoop(name)) { if (team.length === 1) now.pace(o.speed ?? 1); return; }
    const same = old && isLoop(name) && baseOf(now.name) === baseOf(name);
    now.start(name, team.map((c) => this.actions.get(c)![layer]), old ? o.fade ?? FADE : 0, same ? wrapped(old.time / old.getClip().duration) : o.phase ?? 0);
    if (team.length === 1) now.pace(o.speed ?? 1);
  }
  /** Silahı oynayan klibi bozmadan ele alır ya da bırakır. */
  arm(w: Weapon | null): void { this.weaponName = w; this.pose(); }
  setWeapon(w: Weapon | null): void { this.weaponName = w; this.pose(); const base = baseOf(this.current.lower.name) as ClipName | TeamName; if (isLoop(base)) this.play(base); }
  /** Büyünün çıktığı nokta: asanın halkası, kılıcın ucu, okun ucu. */
  weaponTip(out: Vector3): Vector3 { return this.weapons.tip(this.weaponName, out); }
  staffTail(out: Vector3): Vector3 { return this.weapons.tail(out); }
  /** Işınlanma ya da sahne başı: kumaş ve saç sallanmadan yerine oturur. */
  settle(keepCloth = false): void {
    if (!keepCloth) this.wardrobe.reset();
    this.swing.reset(); this.weapons.snap(); this.footing.reset(); this.archery.reset(); this.pluck.drop(); this.fresh = true;
  }

  /** Tek seferlik üst gövde klibi bacaklardan ayrı oynarken gövde kendi yönünü korur; yay nişanla kalkar. */
  private orient(dt: number): void {
    const { name } = this.current.upper, once = name !== this.current.lower.name && !isLoop(name);
    this.heading.apply(dt, this.body, once ? name : null, this.clock, this.posture?.sight ?? 0, this.weaponName === 'bow' && name.startsWith('bow_'));
  }
  update(dt: number, motion: HeroMotion): void {
    this.time += dt; const upper = this.current.upper.name, lower = this.current.lower.name, busy = !isLoop(upper);
    this.current.lower.update(dt); this.current.upper.update(dt); this.body.release(); this.pluck.release(); this.mixer.update(dt); this.body.keep();
    this.orient(dt); this.posture?.apply(this.body); const { doing } = this;
    doing.still = baseOf(lower) === 'idle' && !busy; doing.effort = busy; doing.speed = motion.velocity.length();
    this.life.update(dt, this.body, this.face, doing);
    this.footing.apply(dt, this.ground); this.grip(upper); this.joints.raise(); this.archery.apply(dt, upper === 'bow_draw' && this.weaponName === 'bow', this.object); this.pluck.apply(dt); this.joints.update(dt, this.time); this.face.update(dt);
    const o = this.object; o.updateWorldMatrix(true, true); o.getWorldQuaternion(q);
    if (this.fresh) { this.lastVel.copy(motion.velocity); this.lastQ.copy(q); this.fresh = false; }
    const safe = Math.max(dt, 1e-3); accel.subVectors(motion.velocity, this.lastVel).divideScalar(safe); this.lastVel.copy(motion.velocity);
    spin.copy(this.lastQ).invert().premultiply(q); this.lastQ.copy(q); if (spin.w < 0) spin.set(-spin.x, -spin.y, -spin.z, -spin.w);
    const s = motion.wind.strength * WIND_SPEED * (1 + 0.25 * Math.sin(this.time * 1.7) + 0.15 * Math.sin(this.time * 4.3));
    air.set(motion.wind.x, 0, motion.wind.z); if (air.lengthSq() > 1) air.normalize(); air.multiplyScalar(s).sub(motion.velocity);
    // dönüş, kumaşın bulunduğu yarıçapta ters yönlü rüzgâr gibi etki eder
    air.addScaledVector(back.set(0, 0, 1).applyQuaternion(q).cross(axis.set(spin.x, spin.y, spin.z)), (2 / safe) * TURN_RADIUS);
    q.invert(); air.applyQuaternion(q); accel.applyQuaternion(q); weather.down.set(0, -1, 0).applyQuaternion(q); weather.time = this.time; weather.saddled = this.saddled;
    at.setFromMatrixPosition(o.matrixWorld); weather.floor = this.floor ? this.floor(at.x, at.z) - at.y : baseOf(lower) === 'ride' ? -Infinity : 0;
    this.swing.update(dt, air, accel, weather.down, this.time); this.wardrobe.update(dt, upper.startsWith('cast'), lower === 'ride', weather);
    this.pose(); this.weapons.update(dt, upper, this.clock, accel, Math.hypot(motion.velocity.x, motion.velocity.z));
  }
  /** Elde sap varken parmaklar onu sarar; yayda sağ el yalnız kirişi tutar. */
  private grip(clip: string): void { const w = this.weaponName, free = this.saddled > 0.5 ? REIN : 0, [right, left] = this.joints.hands; right.radius = w === 'bow' ? (clip === 'bow_draw' ? STRING : free) : w ? HANDLE[w] : free; left.radius = w === 'bow' ? HANDLE.bow : free; }

  dispose(): void { this.wardrobe.dispose(); this.mixer.stopAllAction(); this.object.removeFromParent(); for (const x of this.owned) x.dispose(); this.owned.length = 0; }
}
const wrapped = (share: number): number => share - Math.floor(share);
const q = new Quaternion(), spin = new Quaternion(), air = new Vector3(), accel = new Vector3(), back = new Vector3(), axis = new Vector3(), at = new Vector3();
const weather: Weather = { air, accel, down: new Vector3(0, -1, 0), time: 0, floor: 0, saddled: 0 };
