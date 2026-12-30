import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { STEP } from '../core/loop';
import { groundAirs } from '../fx/flight/airs';
import { SKY, Skyway } from '../world/skyway/skyway';
import { CameraRig, type CameraSubject } from './camera';
import { HeroMotion, type Footing, type Intent } from './motion';
import { CAMERA, FLY, PLUNGE } from './tuning';

const HIGH = 60;
const open: Footing = { heightAt: () => 0, normalAt: (_x, _z, out) => out.set(0, 1, 0), pushOut: () => false, wading: () => 0 };

const soar = (footing: Footing = open, y = HIGH) => {
  const log: string[] = [];
  const m = new HeroMotion(footing, {
    land: () => log.push('kon'), fly: (on) => log.push(on ? 'bin' : 'in'), jump: () => {}, dash: () => {}, skim: () => {},
    boost: () => log.push('patla'), plunge: (stage) => log.push(stage),
  });
  m.place(0, 0, 0, y);
  m.mode = 'air'; m.mount();
  const want: Intent = { moveX: 0, moveY: 1, yaw: 0, pitch: FLY.lookNeutral, jump: false, jumpHeld: false, dash: false, dashHeld: false, descend: false, pace: 1, face: null, bind: 0 };
  const run = (seconds: number): void => { for (let i = 0; i < Math.round(seconds / STEP); i++) { m.step(STEP, want); want.dash = want.jump = false; } };
  run(3);
  return { m, want, run, log };
};

describe('hız patlaması', () => {
  it('ilk adımda sıçrar, beklemesi dolmadan yinelenmez', () => {
    const { m, want, run, log } = soar(), before = m.speed;
    want.dash = true; run(STEP);
    expect(m.speed).toBeGreaterThan(before + FLY.burstKick * 0.8);
    want.dash = true; run(0.5); want.dash = true; run(0.5);
    expect(log.filter((l) => l === 'patla')).toHaveLength(1);
    run(FLY.burstWait); want.dash = true; run(STEP);
    expect(log.filter((l) => l === 'patla')).toHaveLength(2);
  });
});

describe('fıçı ve dönüş', () => {
  it('yan tuşa iki hızlı dokunuş fıçı attırır, tek dokunuş attırmaz', () => {
    const { m, want, run } = soar();
    want.moveX = 1; run(0.05); want.moveX = 0; run(0.05);
    expect(m.spinLeft).toBe(0);
    want.moveX = 1; run(0.05);
    expect(m.spinLeft).toBeGreaterThan(0);
    expect(m.vel.x).toBeGreaterThan(1);
  });
  it('çapraz tuşta hız düşmez', () => {
    const straight = soar(), slant = soar();
    slant.want.moveX = slant.want.moveY = Math.SQRT1_2;
    straight.run(3); slant.run(3);
    expect(slant.m.speed).toBeCloseTo(straight.m.speed, 1);
  });
  it('duvara çarpan durup kalmaz, sıyrılır', () => {
    const wall = -90, { m, run } = soar({ ...open, pushOut: (pos, vel) => { if (pos.z > wall) return false; pos.z = wall; vel.z = Math.max(0, vel.z); return true; } });
    run(8);
    expect(Math.abs(m.pos.x)).toBeGreaterThan(4);
  });
});

describe('dalış saldırısı', () => {
  it('uçarken iki kez alçal: gerilir, düşer, saplanır', () => {
    const { m, want, run, log } = soar();
    want.descend = true; run(0.05);
    expect(m.plunging).toBeNull();
    want.descend = false; run(0.05); want.descend = true; run(0.05);
    expect(m.plunging).toBe('rise');
    run(HIGH / PLUNGE.speed + PLUNGE.rise + 0.4);
    expect(m.mode).toBe('ground');
    expect(m.pos.y).toBe(0);
    expect(log.filter((l) => ['start', 'fall', 'land'].includes(l))).toEqual(['start', 'fall', 'land']);
  });
  it('yerde ve yere çok yakınken başlamaz', () => {
    const m = new HeroMotion(open, { land: () => {}, fly: () => {}, jump: () => {}, dash: () => {}, skim: () => {} });
    m.place(0, 0, 0);
    expect(m.plunge()).toBe(false);
    m.place(0, 0, 0, PLUNGE.least * 0.5); m.mode = 'air';
    expect(m.plunge()).toBe(false);
  });
});

describe('yıldız yolu', () => {
  const lay = (): Skyway => {
    const sky = new Skyway(), from = new Vector3(0, HIGH, 0.2), to = new Vector3(0, HIGH, 0);
    sky.open(createRng(7));
    for (let t = 0; t < SKY.first + 0.2 && !sky.laid; t += STEP) sky.fly(STEP, from, to, 20, () => 0);
    return sky;
  };
  const through = (sky: Skyway, pick: (i: number) => boolean): number => {
    let gift = 0; const from = new Vector3(), to = new Vector3();
    sky.gates.forEach((g, i) => {
      const aside = pick(i) ? 0 : SKY.radius * 2;
      from.copy(g.p).addScaledVector(g.dir, -1); from.y += aside;
      to.copy(g.p).addScaledVector(g.dir, 1); to.y += aside;
      gift += sky.fly(STEP, from, to, 20, () => 0);
    });
    return gift;
  };
  it('halkalar hız verir, yolu bitirene ışık rüzgârı bağışlar', () => {
    const sky = lay();
    expect(sky.laid).toBe(true);
    expect(through(sky, () => true)).toBeGreaterThan(SKY.gates * SKY.gift);
    expect(sky.finished).toBe(1);
    expect(sky.glory).toBeGreaterThan(0.9);
  });
  it('halkaların azı geçilirse ödül yok', () => {
    const sky = lay();
    through(sky, (i) => i < 3);
    expect(sky.finished).toBe(0);
    expect(sky.glory).toBe(0);
  });
  it('yeniden başlayan oyun aynı yolu çizer', () => {
    const at = (sky: Skyway): number[] => sky.gates.flatMap((g) => g.p.toArray());
    expect(at(lay())).toEqual(at(lay()));
  });
});

describe('uçuş kamerası', () => {
  afterEach(groundAirs);
  const tilt = (calm: number): number => {
    const rig = new CameraRig(), camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100), s: CameraSubject = { position: new Vector3(0, HIGH, 0), velocity: new Vector3(0, 0, -30), yaw: 0, pitch: 0, roll: FLY.bankMax, speed: 30, riding: true, moving: true };
    const right = new Vector3(), world = { heightAt: () => 0, sweep: (_a: Vector3, _d: Vector3, max: number) => max };
    rig.snap(s); rig.calm = calm;
    for (let i = 0; i < 180; i++) { s.position.addScaledVector(s.velocity, 1 / 60); rig.update(1 / 60, s, world, camera, 0); }
    camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0);
    return Math.abs(Math.asin(right.y));
  };
  it('en sert dönüşte yatar ama 12 dereceyi aşmaz', () => {
    expect(tilt(0)).toBeGreaterThan(0.1);
    expect(tilt(0)).toBeLessThanOrEqual(CAMERA.flight.rollMost + 1e-3);
  });
  it('kamera hareketi kapalıyken ufuk düz kalır', () => { expect(tilt(1)).toBeLessThan(1e-3); });
});

describe('dalış saldırısı', () => {
  it('uçarken hedefin üstüne iner, düştüğü yolu sayar', () => {
    const { m, want, run, log } = soar(open, 30), prey = new Vector3(m.pos.x + 6, 0, m.pos.z - 5), from = m.pos.y;
    want.moveY = 0; expect(m.plunge(prey)).toBe(true);
    run(2);
    expect(log.filter((l) => ['start', 'fall', 'land'].includes(l))).toEqual(['start', 'fall', 'land']);
    expect(Math.hypot(m.pos.x - prey.x, m.pos.z - prey.z)).toBeLessThan(1.5);
    expect(m.fallen).toBeGreaterThan(from * 0.8);
    expect(m.mode).toBe('ground');
  });
  it('yere yakınken ve rüzgâr taşırken başlamaz', () => {
    const { m } = soar(open, 30);
    m.carry(new Vector3(0, 0, 0)); expect(m.plunge()).toBe(false);
    m.place(0, 0, 0); expect(m.plunge()).toBe(false);
  });
});
