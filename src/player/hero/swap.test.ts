import { Group, Mesh, Object3D, Vector2, Vector3, Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GameContext, Weapon } from '../../contracts';
import { STEP } from '../../core/loop';
import { createRng } from '../../core/rng';
import type { ActName } from '../anim';
import type { BodyView } from '../figure';
import { Arms } from './arms';
import type { Arsenal } from './arsenal';
import type { Hero } from './index';
import { OPEN } from './passage';
import { Relic } from './relics';
import { WeaponSet } from './weapons';

/** Basıştan kullanıma en uzun süre ve vuruş gelince silahın tamamlanması, sn. */
const LIMIT = 0.28, AT_ONCE = 0.1;
const ALL: readonly Weapon[] = ['sword', 'staff', 'bow'], PAIRS = ALL.flatMap((from) => ALL.filter((to) => to !== from).map((to) => [from, to] as const));

/** Gerçek silah takımı ve el kararı, kutu modeller; `owned` kazanılmış silahlar. */
async function stage(owned: readonly Weapon[], first: Weapon) {
  const root = new Group(), models = new Map<string, Object3D>(), slits = new Map<string, { value: Vector4 }>();
  for (const name of ['chest', 'hips', 'leg_l', 'head', 'hand_r', 'hand_l']) { const b = new Object3D(); b.name = name; b.position.y = 1.2; root.add(b); }
  const slit = (part: string): { value: Vector4 } => { if (!slits.has(part)) slits.set(part, { value: new Vector4(0, 0, 0, OPEN) }); return slits.get(part)!; };
  const get = (part: string): Promise<Relic> => { const model = new Group().add(new Mesh()), tip = new Object3D(); tip.name = 'uc'; tip.position.y = 0.55; model.add(tip); models.set(part, model); return Promise.resolve(new Relic(model, [], { lag: { value: new Vector3() } })); };
  const weapons = new WeaponSet({ cut: { value: new Vector2() }, slit, get, reveal: vi.fn(), dim: vi.fn() } as unknown as Arsenal, createRng(3) as unknown as GameContext['rng']);
  weapons.attach(root); await Promise.all(ALL.map((w) => weapons.rank(w, 1))); weapons.strap(owned);
  const anim = { act: null as ActName | null, state: 'idle' }, view = { anim, speed: 0, tumble: 0 } as unknown as BodyView, still = new Vector3();
  const hero = {
    weapon: null as Weapon | null, clock: 0, weapons, pluck: { start: vi.fn(), drop: vi.fn() }, play() { this.clock = 0; }, playing: () => 'reach', duration: () => 0.5,
    arm(w: Weapon | null) { this.weapon = w; weapons.pose('idle', 0, w, false); }, setWeapon(w: Weapon | null) { this.arm(w); },
  };
  const arms = new Arms(hero as unknown as Hero), hold = (w: Weapon | null): void => arms.hold(w, weapons.choose(w));
  const run = (seconds: number, each?: () => void): void => { for (let t = 0; t < seconds - 1e-6; t += STEP) { hero.clock += STEP; arms.update(STEP, view, false); weapons.pose('idle', 0, hero.weapon, false); weapons.update(STEP, 'idle', 0, still, 0); root.updateMatrixWorld(true); each?.(); } };
  const shown = (w: string): boolean => { let o: Object3D | null = models.get(w)!; while (o?.visible) o = o.parent; return o === null; }, whole = (w: Weapon): boolean => shown(w) && (w === 'staff' ? !weapons.crown.bare : slits.get(w)!.value.w === OPEN);
  hold(first); arms.reset(); weapons.snap(); run(1);
  const carried = (w: string): boolean => { let o: Object3D | null = models.get(w)!; while (o && o !== root) o = o.parent; return o === root; };
  return { hero, arms, anim, weapons, hold, run, shown, whole, carried };
}

describe('silah değişimi', () => {
  let s: Awaited<ReturnType<typeof stage>>;
  it.each(PAIRS)('%s yerine %s: süre sınırında hazır, eskisi hiç çizilmez', async (from, to) => {
    s = await stage(ALL, from); s.hold(to); s.run(STEP); expect(s.hero.weapon).toBe(to);
    s.run(LIMIT - STEP); expect(s.whole(to)).toBe(true);
    if (from !== 'staff') expect(s.shown(from)).toBe(false);
    expect(s.shown('sheath')).toBe(to === 'sword');
  });
  it.each(ALL)('%s seçiliyken üstünde başka silah yoktur, asanın başı yanında süzülür', async (w) => {
    s = await stage(ALL, w); for (const other of ['sword', 'bow'] as const) expect(s.shown(other)).toBe(other === w);
    expect(s.shown('staff')).toBe(true); expect(s.weapons.crown.floating).toBe(w !== 'staff');
  });
  it('asa kazanılmadıysa halka yoktur', async () => { s = await stage(['sword', 'bow'], 'sword'); expect(s.shown('staff')).toBe(false); s.hold('bow'); s.run(1); expect(s.shown('staff')).toBe(false); });
  it('üst üste değişimde en son seçilen kalır, elde hiçbir an iki silah olmaz', async () => {
    s = await stage(ALL, 'sword');
    for (let i = 1; i <= 12; i++) { const w = ALL[i % ALL.length]!; s.hold(w); s.run(STEP * (1 + (i % 4)), () => expect(s.hero.weapon).toBe(w)); }
    s.run(LIMIT); expect(ALL.filter((w) => w !== 'staff' && s.shown(w))).toEqual(['sword']); expect(s.whole('sword')).toBe(true);
  });
  it('seçilmemiş silah görünmez ama kahramanın altındadır: ısınma onu da derler', async () => { s = await stage(['sword'], 'sword'); for (const w of ['staff', 'bow']) { expect(s.shown(w)).toBe(false); expect(s.carried(w)).toBe(true); } });
  it('dövüş dışında silah yerine gider, seçili kalır', async () => { s = await stage(ALL, 'bow'); s.run(6); expect(s.hero.weapon).toBeNull(); expect(s.shown('bow')).toBe(true); });
});

describe('değişim sırasında vuruş', () => {
  it.each(PAIRS)('%s yerine %s: basılan vuruş yeni silahla çıkar, silah beklemeden tamamlanır', async (from, to) => {
    const act: ActName = to === 'sword' ? 'sword_1' : to === 'bow' ? 'bow_release' : 'cast_light', s = await stage(ALL, from); s.hold(to); s.run(STEP * 2);
    expect(s.arms.strike(act)).toBe(act); s.anim.act = act; expect(s.hero.weapon).toBe(to); s.run(AT_ONCE); expect(s.hero.weapon).toBe(to); if (to !== 'staff') expect(s.whole(to)).toBe(true);
  });
  it('değişimle aynı karede basılan vuruş da yutulmaz', async () => { const s = await stage(ALL, 'staff'); s.hold('sword'); expect(s.arms.strike('sword_1')).toBe('sword_1'); expect(s.hero.weapon).toBe('sword'); });
});
