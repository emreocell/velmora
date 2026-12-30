import { Euler, Group, Object3D, Vector2, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP } from '../../core/loop';
import { createRng } from '../../core/rng';
import type { ActName } from '../anim';
import type { BodyView } from '../figure';
import { CAMERA } from '../tuning';
import { Arms } from './arms';
import { Crown, PACE, type CrownView, type Spot } from './crown';
import type { Hero } from './index';

/** Ayaktaki kahramanın baş kemiği ve asanın halkasının ortası, m. */
const HEAD = 1.4, MIDDLE = 0.55, WHOLE = -1;

/** Sırtında asası olan kahraman; `held` asa elde, `chosen` seçili silah asa. */
function stage() {
  const cut = { value: new Vector2() }, crown = new Crown(cut, createRng(3)), root = new Group(), head = new Object3D(), staff = new Object3D(), view: CrownView = { held: true, chosen: true, owned: true };
  head.position.y = HEAD; staff.position.set(-0.2, 1.2, 0.25); root.add(head, staff, crown.float); root.updateMatrixWorld(true); crown.snap(view);
  const run = (seconds: number, each?: () => void): void => { for (let t = 0; t < seconds - 1e-6; t += STEP) { crown.update(STEP, view, staff, head, MIDDLE); if (crown.floating && staff.parent !== crown.seat) { crown.launch(staff, MIDDLE); crown.seat.attach(staff); } root.updateMatrixWorld(true); each?.(); } };
  const until = (done: () => boolean): number => { let t = 0; for (; !done() && t < 20; t += STEP) run(STEP); return t; };
  return { crown, cut: cut.value, root, view, run, until };
}

describe('asanın süzülen başı', () => {
  let s: ReturnType<typeof stage>;
  beforeEach(() => { s = stage(); });

  it('sırtta iki buçuk saniye bütün durur, sonra bir saniyeden kısa sürede çözülür', () => {
    s.view.held = false; s.run(PACE.rest - 0.05); expect(s.cut.x).toBeLessThan(WHOLE); expect(s.crown.floating).toBe(false);
    expect(s.until(() => s.crown.floating)).toBeLessThan(1); expect(s.crown.gone).toBe(false);
  });
  it('sap dipten yukarı çözülür, halka kalır', () => {
    let last = s.cut.x; s.view.held = false; s.run(6, () => { expect(s.cut.x).toBeGreaterThanOrEqual(last); last = s.cut.x; }); expect(s.cut.x).toBeLessThan(MIDDLE - 0.2);
  });
  it('ele çağrılınca sap 0,15 saniyede yeniden çizilir', () => {
    s.view.held = false; s.run(6); s.view.held = true; s.run(0.15); expect(s.cut.x).toBeLessThan(WHOLE); expect(s.crown.floating).toBe(false);
  });
  it('başka silah seçilince halka hemen kopar ve yanında kalır; asa kazanılmadıysa hiçbir şey görünmez', () => {
    s.view.held = s.view.chosen = false; expect(s.until(() => s.cut.x > 0)).toBeLessThan(0.3); s.run(6); expect(s.crown.gone).toBe(false); expect(s.crown.floating).toBe(true);
    s.view.owned = false; s.run(1); expect(s.crown.gone).toBe(true); expect(s.crown.floating).toBe(false);
  });
  it('yedekteki halka daha geride, küçük ve sönüktür', () => {
    s.view.held = false; s.run(6); const near = s.crown.float.position.z, { light } = s.crown, size = s.crown.float.scale.x; s.view.chosen = false; s.run(4);
    expect(s.crown.float.position.z).toBeGreaterThan(near); expect(s.crown.light).toBeLessThan(light * 0.7); expect(s.crown.float.scale.x).toBeLessThan(size);
  });
  it('çantada asa bütün durur', () => { s.view.held = false; s.run(6); s.crown.whole = true; s.crown.snap(s.view); s.run(6); expect(s.cut.x).toBeLessThan(WHOLE); expect(s.crown.floating).toBe(false); });

  it('ağır ağır döner; azaltılmış harekette durur', () => {
    const heading = (): number => new Euler().setFromQuaternion(s.crown.float.quaternion, 'YXZ').y;
    s.view.held = false; s.run(6); const from = heading(); s.run(1.5); expect(Math.abs(heading() - from)).toBeGreaterThan(0.1);
    s.crown.calm = 1; s.run(3); const still = heading(); s.run(1.5); expect(Math.abs(heading() - still)).toBeLessThan(0.02);
  });
  it('koşan kahramanı gecikerek izler, kopmaz; ışınlanınca yanında belirir', () => {
    s.view.held = false; s.run(6); const gap = (): number => Math.hypot(s.crown.float.position.x, s.crown.float.position.z);
    s.run(3, () => { s.root.position.z -= 7 * STEP; expect(gap()).toBeLessThan(0.8); });
    s.root.position.x += 200; s.run(STEP); expect(gap()).toBeLessThan(0.8);
  });

  // Nişangâh, kameranın omza kaymış dönüş noktasından geçer; halka hangi yöne dönülürse dönülsün o noktayı kapatmaz.
  it.each<[Spot, boolean]>([['home', true], ['saddle', true], ['home', false], ['saddle', false]])('%s, asa seçili %s: nişangâhı ve yüzü kapatmaz', (spot, chosen) => {
    const at = new Vector3(), aim = new Vector3(CAMERA.walk.shoulder, CAMERA.walk.height, 0); s.crown.spot = spot; s.view.held = false; s.view.chosen = chosen;
    for (const yaw of spot === 'home' ? [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6] : [0]) { s.root.rotation.y = yaw; s.run(6); s.crown.float.getWorldPosition(at); expect(Math.hypot(at.x - aim.x, at.y - aim.y), `yön ${yaw}`).toBeGreaterThan(0.3); s.root.worldToLocal(at); expect(at.z).toBeGreaterThan(0.1); }
  });
});

describe('asanın elden sırta geçişi', () => {
  const play = vi.fn(), hero = { weapon: 'staff' as string | null, clock: 0, setWeapon(w: string | null) { this.weapon = w; }, arm(w: string | null) { this.weapon = w; }, weapons: { hurry: vi.fn() }, pluck: { start: vi.fn(), drop: vi.fn() }, play, playing: () => 'reach', duration: () => 0.5 };
  const view = { anim: { act: null as ActName | null, state: 'idle' }, speed: 0, tumble: 0 }; let arms: Arms;
  const run = (seconds: number, away = false): void => { for (let t = 0; t < seconds; t += STEP) { hero.clock += STEP; arms.update(STEP, view as unknown as BodyView, away); } };
  beforeEach(() => { hero.weapon = null; view.speed = 0; play.mockImplementation(() => { hero.clock = 0; }); arms = new Arms(hero as unknown as Hero); arms.hold('staff'); arms.reset(); });

  it('dövüş bitince asa sırta konur, koşarken daha erken', () => { run(3.5); expect(hero.weapon).toBe('staff'); run(1); expect(hero.weapon).toBeNull(); arms.reset(); view.speed = 6; run(2.6); expect(hero.weapon).toBeNull(); });
  it('vuruş asayı o an ele verir', () => { run(6); expect(hero.weapon).toBeNull(); arms.strike('cast_light'); expect(hero.weapon).toBe('staff'); });
  it('konuşma bitince asa ele dönmez, yanında süzülür', () => { run(1, true); expect(hero.weapon).toBeNull(); run(1); expect(hero.weapon).toBeNull(); });
});
