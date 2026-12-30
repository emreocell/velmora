import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FixedClock, STEP } from '../core/loop';
import { AnimMachine } from './anim';
import { CameraRig, ghostShare, type CameraSubject } from './camera';
import { Spring } from './maths';
import { HeroMotion, type Footing, type Intent, type MotionEvents } from './motion';
import { CAMERA, DASH, FLY, GROUND, JUMP, SLIDE } from './tuning';

type Height = (x: number, z: number) => number;
const world = (h: Height): Footing => ({
  heightAt: h,
  normalAt: (x, z, out) => out.set(h(x - 0.5, z) - h(x + 0.5, z), 1, h(x, z - 0.5) - h(x, z + 0.5)).normalize(),
  pushOut: () => false, wading: () => 0,
});
const flat: Height = () => 0;
const hills: Height = (x, z) => 6 * Math.sin(x * 0.013) * Math.cos(z * 0.021) + 1.6 * Math.sin(z * 0.06);

const setup = (h: Height = flat, y?: number) => {
  const log: string[] = [];
  const events: MotionEvents = {
    land: (_s, rolled) => log.push(rolled ? 'yuvarlan' : 'kon'), fly: (on) => log.push(on ? 'bin' : 'in'), jump: () => log.push('zıpla'), dash: () => log.push('atıl'), skim: () => log.push('sıyır'),
  };
  const m = new HeroMotion(world(h), events);
  m.place(0, 0, 0, y);
  const it: Intent = { moveX: 0, moveY: 0, yaw: 0, pitch: FLY.lookNeutral, jump: false, jumpHeld: false, dash: false, dashHeld: false, descend: false, pace: 1, face: null, bind: 0 };
  const run = (seconds: number, each?: () => void): void => { for (let i = 0; i < Math.round(seconds / STEP); i++) { m.step(STEP, it); it.jump = it.dash = false; each?.(); } };
  const tap = (): void => { it.jump = true; };
  /** Zıplayıp ikinci basışla asaya biner. */
  const takeOff = (): void => { tap(); run(0.25); tap(); run(0.6); };
  return { m, it, run, tap, takeOff, log };
};
const cliff: Height = (_x, z) => (z < -3 ? -40 : 0);

describe('kenar affı ve erken basış', () => {
  const leaveEdge = (late: number) => {
    const s = setup(cliff);
    s.it.moveY = 1;
    while (s.m.mode !== 'air') s.run(STEP);
    s.run(late);
    s.tap();
    s.run(STEP);
    return s;
  };
  it('kenardan hemen sonra basınca zıplar', () => {
    const { m, log } = leaveEdge(JUMP.coyote * 0.6);
    expect(log).toContain('zıpla');
    expect(m.vel.y).toBeGreaterThan(5);
  });
  it('af süresi geçince aynı tuş asaya bindirir', () => {
    const { m, log } = leaveEdge(JUMP.coyote * 2);
    expect(log).not.toContain('zıpla');
    expect(m.mode).toBe('ride');
  });
  it('yere değmeden az önce basılan tuş, değince zıplatır', () => {
    const { m, run, tap, log } = setup(flat, 1.2);
    m.mode = 'air';
    while (m.pos.y / Math.max(0.1, -m.vel.y) > JUMP.buffer * 0.7) run(STEP);
    tap();
    run(0.2);
    expect(log).toContain('zıpla');
    expect(log).not.toContain('bin');
  });
});

describe('yaya hareket', () => {
  it('basılı zıplama kısa dokunuştan belirgin yüksektir', () => {
    const peak = (held: boolean): number => {
      const { m, it, run, tap } = setup();
      let top = 0;
      it.jumpHeld = held;
      tap();
      run(0.8, () => { top = Math.max(top, m.pos.y); });
      return top;
    };
    expect(peak(true)).toBeGreaterThan(1.7);
    expect(peak(true)).toBeLessThan(2.2);
    expect(peak(false)).toBeLessThan(peak(true) * 0.6);
  });
  it('koşu hızına çabuk çıkar, bırakınca çabuk durur', () => {
    const { m, it, run } = setup();
    it.moveY = 1;
    run(0.2);
    expect(m.flatSpeed).toBeCloseTo(GROUND.run, 1);
    it.moveY = 0;
    run(0.25);
    expect(m.flatSpeed).toBeLessThan(0.05);
  });
  it('atılma mesafesi sabittir ve bekleme süresi vardır', () => {
    const { m, it, run, log } = setup();
    it.dash = true;
    run(DASH.seconds);
    expect(-m.pos.z).toBeGreaterThan(2.5);
    expect(-m.pos.z).toBeLessThan(4.5);
    it.dash = true;
    run(0.1);
    expect(log.filter((e) => e === 'atıl')).toHaveLength(1);
  });
  it('dik yamaçtan aşağı kayar, düzde durur', () => {
    const steep = Math.tan(Math.acos(SLIDE.enter)) * 1.15;
    const { m, run } = setup((_x, z) => (z > -30 ? z * steep : -30 * steep));
    run(1);
    expect(m.mode).toBe('slide');
    expect(m.pos.z).toBeLessThan(-3);
    run(8);
    expect(m.mode).toBe('ground');
    expect(m.flatSpeed).toBeLessThan(0.1);
  });
  it('tepeden aşağı koşarken yerden kopmaz', () => {
    const { m, it, run } = setup(hills);
    it.moveY = 1;
    run(20, () => expect(m.mode).toBe('ground'));
  });
});

describe('asa uçuşu', () => {
  it('ikinci basışta biner, düz gezintide 14 m/s tutar', () => {
    const { m, it, run, takeOff, log } = setup(flat);
    it.moveY = 1;
    takeOff();
    expect(log.slice(0, 2)).toEqual(['zıpla', 'bin']);
    it.jumpHeld = true; run(2); it.jumpHeld = false;
    run(12);
    expect(m.speed).toBeGreaterThan(FLY.cruise - 0.7);
    expect(m.speed).toBeLessThan(FLY.cruise + FLY.cushionGain);
  });
  it('dalışta 38 m/s sınırına yaklaşır, tırmanışta yavaşlar, hızı bir süre taşır', () => {
    const { m, it, run, takeOff } = setup(flat, 400);
    m.mode = 'air';
    it.moveY = 1;
    takeOff();
    it.pitch = FLY.pitchDown;
    run(5);
    expect(m.speed).toBeGreaterThan(36);
    expect(m.speed).toBeLessThanOrEqual(FLY.max);
    it.pitch = FLY.lookNeutral;
    run(1);
    expect(m.speed).toBeGreaterThan(28);
    it.pitch = FLY.pitchUp;
    run(12);
    expect(m.speed).toBeLessThan(FLY.cruise * 0.6);
  });
  it('dönüşte içe yatar', () => {
    const { m, it, run, takeOff } = setup(flat);
    it.moveY = 1;
    takeOff();
    run(1, () => { it.yaw += FLY.steer * STEP; });
    expect(m.roll).toBeGreaterThan(0.35);
    expect(m.yaw).toBeGreaterThan(0.6);
  });
  it('yere dalınca çakılmaz: yastık toparlar ve iz olayı verir', () => {
    const { m, it, run, takeOff, log } = setup(hills, 90);
    m.mode = 'air';
    it.moveY = 1;
    takeOff();
    it.pitch = FLY.pitchDown;
    run(10, () => expect(m.pos.y - hills(m.pos.x, m.pos.z)).toBeGreaterThanOrEqual(FLY.touch - 1e-6));
    expect(m.mode).toBe('ride');
    expect(m.speed).toBeGreaterThan(FLY.cruise * 0.8);
    expect(log).toContain('sıyır');
  });
  it('alçal tuşuyla iner; hızlı iniş yuvarlanır, can yakmaz', () => {
    const { m, it, run, takeOff, log } = setup(hills);
    it.moveY = 1;
    takeOff();
    it.descend = true;
    run(1.6);
    expect(m.grounded).toBe(true);
    expect(log.slice(-2)).toEqual(['in', 'yuvarlan']);
  });
  it('geri tuşu havada durdurur, yere yakınsa indirir', () => {
    const { m, it, run, takeOff } = setup(flat);
    takeOff();
    it.moveY = -1;
    run(5);
    expect(m.mode).toBe('ground');
    expect(m.flatSpeed).toBeLessThan(0.5);
  });
  it('dünya kenarından çıkamaz', () => {
    const { m, it, run, takeOff } = setup(flat);
    m.place(0, -FLY.edge + 60, 0);
    it.moveY = 1; it.dashHeld = true;
    takeOff();
    run(12);
    expect(Math.abs(m.pos.z)).toBeLessThanOrEqual(FLY.edge);
  });
});

describe('kare hızından bağımsızlık', () => {
  /** Gerçek oyundaki gibi: ekran hızı değişir, dünya sabit adımla yürür. */
  const travel = (hz: number): { foot: number; fly: number } => {
    const { m, it } = setup(hills), clock = new FixedClock(), view = new Vector3(), last = new Vector3();
    let path = 0, foot = 0;
    for (let i = 1; i <= hz * 12; i++) {
      const t = i / hz;
      it.moveY = 1;
      it.jump ||= (t > 4 && t - 1 / hz <= 4) || (t > 4.3 && t - 1 / hz <= 4.3);
      it.jumpHeld = t > 5 && t < 6.5;
      it.yaw = t > 7 ? Math.min(1.4, (t - 7) * 0.9) : 0;
      it.pitch = t > 9 ? -0.6 : FLY.lookNeutral;
      clock.advance(1 / hz, (dt) => { m.step(dt, it); it.jump = it.dash = false; });
      m.viewPosition(clock.alpha, view);
      path += view.distanceTo(last);
      last.copy(view);
      if (t <= 4) foot = path;
    }
    return { foot, fly: path - foot };
  };
  const base = travel(60);
  it.each([30, 144])('%i Hz ile 60 Hz arasında yol farkı %%1 altında', (hz) => {
    const other = travel(hz);
    expect(Math.abs(other.foot / base.foot - 1)).toBeLessThan(0.01);
    expect(Math.abs(other.fly / base.fly - 1)).toBeLessThan(0.01);
  });
  it('yay çözümü adım sayısından bağımsızdır', () => {
    const at = (steps: number): number => { const s = new Spring(0, 1.3, 0.6); for (let i = 0; i < steps; i++) s.step(1, 0.5 / steps); return s.value; };
    expect(at(15)).toBeCloseTo(at(72), 9);
  });
});

describe('canlandırma durumları', () => {
  const still = { mode: 'ground', flatSpeed: 0, vy: 0, dashing: false, rolling: false } as const;
  it('hıza göre yürür, koşar; havada zıplar, düşer; konar', () => {
    const a = new AnimMachine(), see = (f: Partial<Parameters<AnimMachine['update']>[1]>): string => { a.update(STEP, { ...still, ...f }); return a.state; };
    expect([see({}), see({ flatSpeed: 1.5 }), see({ flatSpeed: 6 }), see({ mode: 'air', vy: 5 }), see({ mode: 'air', vy: -5 }), see({ mode: 'ride' }), see({ dashing: true })])
      .toEqual(['idle', 'walk', 'run', 'jump', 'fall', 'ride', 'dash']);
    a.touchDown();
    expect(see({})).toBe('land');
  });
  it('büyü üst bedene biner, koşu altta sürer', () => {
    const a = new AnimMachine();
    a.play('cast_light');
    for (let i = 0; i < 10; i++) a.update(STEP, { ...still, flatSpeed: 6 });
    expect([a.state, a.act, a.actWeight]).toEqual(['run', 'cast_light', 1]);
    for (let i = 0; i < 30; i++) a.update(STEP, { ...still, flatSpeed: 6 });
    expect(a.act).toBeNull();
  });
});

describe('kamera', () => {
  const subject = (speed: number, riding: boolean): CameraSubject => ({ position: new Vector3(), velocity: new Vector3(0, 0, -speed), yaw: 0, pitch: 0, roll: 0, speed, riding, moving: speed > 1.5 });
  const open = { heightAt: () => 0, sweep: (_f: Vector3, _d: Vector3, max: number) => max };
  const settle = (rig: CameraRig, s: CameraSubject, world = open, hz = 60, seconds = 4): PerspectiveCamera => {
    const camera = new PerspectiveCamera(50, 16 / 9);
    for (let i = 0; i < hz * seconds; i++) { s.position.addScaledVector(s.velocity, 1 / hz); rig.update(1 / hz, s, world, camera, 0); }
    return camera;
  };
  const fresh = (s: CameraSubject): CameraRig => { const rig = new CameraRig(); rig.snap(s); return rig; };
  it('dururken 50, dalışta 68 dereceye açılır', () => {
    const still = subject(0, false), fast = subject(FLY.max, true);
    expect(settle(fresh(still), still).fov).toBeCloseTo(CAMERA.fov, 0);
    expect(settle(fresh(fast), fast).fov).toBeCloseTo(CAMERA.fovFast, 0);
  });
  it('uçarken geride kalır ama kopmaz; ekran hızı mesafeyi değiştirmez', () => {
    const gap = (hz: number): number => { const s = subject(FLY.max, true), c = settle(fresh(s), s, open, hz); return c.position.distanceTo(s.position); };
    expect(gap(60)).toBeGreaterThan(CAMERA.ride.distance);
    expect(gap(60)).toBeLessThan(CAMERA.ride.distance + 5);
    expect(Math.abs(gap(30) - gap(144))).toBeLessThan(0.6);
  });
  it('duvarın önünde kalır, zeminin altına inmez', () => {
    const s = subject(0, false), wall = { heightAt: () => 0, sweep: (_f: Vector3, _d: Vector3, max: number) => Math.min(max, 1.2) }, rig = fresh(s);
    rig.pitch = CAMERA.pitchMax;
    const c = settle(rig, s, wall);
    expect(c.position.y).toBeGreaterThanOrEqual(CAMERA.clearance - 1e-6);
    expect(Math.hypot(c.position.x, c.position.z)).toBeLessThan(2.6);
  });
  const giant = { id: 'dev', team: 'enemy' as const, position: new Vector3(0, 0, -18), radius: 3, height: 13, hp: 1, maxHp: 1, alive: true, hit: () => {} };
  const facing = (aspect: number, world = open): PerspectiveCamera => {
    const s = subject(0, false), rig = fresh(s), camera = new PerspectiveCamera(50, aspect);
    for (let i = 0; i < 360; i++) { rig.focus(giant); rig.update(1 / 60, s, world, camera, 0); }
    camera.updateMatrixWorld(); return camera;
  };
  it.each([16 / 9, 0.46])('devin başı ile kahramanın ayağı birlikte kadrajda (en/boy %f)', (aspect) => {
    const camera = facing(aspect), head = new Vector3(0, 13, -18).project(camera), feet = new Vector3().project(camera);
    expect(head.y).toBeLessThan(0.95); expect(head.y).toBeGreaterThan(0.4);
    expect(feet.y).toBeGreaterThan(-0.95); expect(Math.abs(feet.x)).toBeLessThan(0.9);
  });
  it('dev karşısında sırt duvardayken yere bakmaz', () => {
    const look = facing(0.46, { heightAt: () => 0, sweep: (_f, _d, max) => Math.min(max, 0.5) }).getWorldDirection(new Vector3());
    expect(look.y).toBeGreaterThan(-0.2);
  });
  it('kahraman yalnız kamera ensesindeyken erir, hiç tümden kaybolmaz', () => {
    expect(ghostShare(CAMERA.walk.distance, 16 / 9)).toBe(0); expect(ghostShare(CAMERA.walk.distance, 0.46)).toBe(0);
    expect(ghostShare(0.8, 16 / 9)).toBeGreaterThan(0.6); expect(ghostShare(0, 0.46)).toBeLessThan(0.8);
    expect(ghostShare(1.8, 0.46)).toBeGreaterThan(ghostShare(1.8, 16 / 9));
  });
  it('savaşta kadraj dışındaki hedefe yavaşça döner', () => {
    const s = subject(0, false), rig = fresh(s), camera = new PerspectiveCamera(50, 16 / 9), spot = new Vector3();
    const foe = { id: 'x', team: 'enemy' as const, position: new Vector3(8, 0, 1), radius: 1, height: 2, hp: 1, maxHp: 1, alive: true, hit: () => {} };
    let most = 0, last = rig.yaw;
    for (let i = 0; i < 60 * 6; i++) {
      if (i % 60 === 0) rig.focus(foe);
      rig.aim(0, 0, 0, false, 1 / 60);
      rig.update(1 / 60, s, open, camera, 0);
      most = Math.max(most, Math.abs(rig.yaw - last) * 60);
      last = rig.yaw;
    }
    camera.updateMatrixWorld();
    expect(Math.abs(spot.copy(foe.position).project(camera).x)).toBeLessThan(0.9);
    expect(most).toBeLessThan(2);
  });
});
