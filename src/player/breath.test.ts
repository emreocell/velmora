import { describe, expect, it } from 'vitest';
import { FixedClock, STEP } from '../core/loop';
import { HeroMotion, type Footing, type Intent, type MotionEvents } from './motion';
import { BREATH, FLY, GLIDE } from './tuning';

const HIGH = 300;
const setup = (y = HIGH, over: Partial<Footing> = {}) => {
  const log: string[] = [], events: MotionEvents = { land: (speed) => log.push(`kon ${speed.toFixed(0)}`), fly: () => {}, jump: () => {}, dash: () => log.push('atıl'), skim: () => {}, boost: () => log.push('patla'), pull: () => log.push('çekiş'), breath: (stage) => log.push(stage) };
  const m = new HeroMotion({ heightAt: () => 0, normalAt: (_x, _z, out) => out.set(0, 1, 0), pushOut: () => false, wading: () => 0, ...over }, events);
  m.place(0, 0, 0, y);
  const it: Intent = { moveX: 0, moveY: 0, yaw: 0, pitch: FLY.lookNeutral, jump: false, jumpHeld: false, dash: false, dashHeld: false, descend: false, pace: 1, face: null, bind: 0 };
  const run = (seconds: number, stop: () => boolean = () => false): number => { let t = 0; for (; t < seconds && !stop(); t += STEP) { m.step(STEP, it); it.jump = it.dash = false; } return t; };
  if (y > 0) { m.mode = 'air'; m.mount(); run(1); }
  return { m, it, run, log };
};
/** Dolu soluğun bittiği süre, sn. */
const lasts = (hold: Partial<Intent>): number => { const s = setup(40, { heightAt: () => -1e4 }); Object.assign(s.it, hold); return s.run(120, () => s.m.winded); };

describe('yer çekimi', () => {
  it('boşta bırakılan asa süzülür, kısa bekler, yumuşak konar', () => {
    const { m, run, log } = setup(24), from = m.pos.y;
    run(2);
    expect(from - m.pos.y).toBeGreaterThan(3); expect(from - m.pos.y).toBeLessThan(10);
    expect(run(20, () => m.grounded)).toBeLessThan(12);
    expect(log.filter((l) => l.startsWith('kon'))).toHaveLength(1);
    expect(Number(log.at(-1)!.split(' ')[1])).toBeLessThan(10);
  });
  it('hız bitince daha çabuk alçalır ama düşmez', () => {
    const { m, run } = setup(); let most = 0;
    run(14, () => { most = Math.min(most, m.vel.y); return false; });
    expect(m.speed).toBeLessThan(2);
    expect(m.vel.y).toBeLessThan(-4); expect(most).toBeGreaterThan(-5);
  });
  it('düz uçuş az alçalır, hızlı uçuş tutunur', () => {
    const slow = setup(), fast = setup(); slow.it.moveY = fast.it.moveY = 1; fast.it.dashHeld = true;
    slow.run(4); fast.run(4);
    expect(slow.m.vel.y).toBeLessThan(-0.2); expect(slow.m.vel.y).toBeGreaterThan(-0.8);
    expect(Math.abs(fast.m.vel.y)).toBeLessThan(0.15);
  });
});

describe('soluk', () => {
  it('düz uçuş, hız ve tırmanış kendi süresinde bitirir', () => {
    expect(lasts({ moveY: 1 })).toBeGreaterThan(44); expect(lasts({ moveY: 1 })).toBeLessThan(54);
    expect(lasts({ moveY: 1, dashHeld: true })).toBeGreaterThan(15); expect(lasts({ moveY: 1, dashHeld: true })).toBeLessThan(20);
    expect(lasts({ moveY: 1, jumpHeld: true })).toBeGreaterThan(13); expect(lasts({ moveY: 1, jumpHeld: true })).toBeLessThan(20);
  });
  it('dalış, yükselen akım ve isabet geri verir', () => {
    const dive = setup(), draft = setup(HIGH, { air: (_x, _y, _z, out) => { out.set(0, 7, 0); return 1; } });
    for (const s of [dive, draft]) { s.m.lungs.value = 0.4; s.it.moveY = 1; }
    dive.it.pitch = FLY.pitchDown;
    dive.run(3); draft.run(3);
    expect(dive.m.breath).toBeGreaterThan(0.52); expect(draft.m.breath).toBeGreaterThan(0.7);
  });
  it('yerde iki buçuk saniyede dolar; eşiğin altında asa kalkmaz', () => {
    const { m, run, it: want, log } = setup(0);
    m.lungs.value = 0;
    m.step(STEP, want); m.mode = 'air'; m.mount();
    expect(m.mode).toBe('air'); expect(log).toContain('short');
    m.mode = 'ground'; run(BREATH.takeOff * BREATH.rest + 0.1); m.mount();
    expect(m.mode).toBe('ride');
    m.mode = 'ground'; run(BREATH.rest);
    expect(m.breath).toBe(1);
  });
  it('tükenince hız, patlama ve tırmanış kapanır, geniş süzülüşle iner, çeyrekte toparlanır', () => {
    const { m, run, it: want, log } = setup();
    m.lungs.value = 0.001; Object.assign(want, { moveY: 1, dashHeld: true, jumpHeld: true });
    run(3); want.dash = true; run(1);
    expect(m.winded).toBe(true); expect(log).not.toContain('patla');
    expect(m.vel.y).toBeLessThan(-4.8); expect(m.vel.y).toBeGreaterThan(-6.8);
    expect(m.flatSpeed).toBeGreaterThan(8);
    run(12, () => !m.winded);
    expect(m.winded).toBe(false); expect(m.breath).toBeCloseTo(BREATH.recovered, 1);
    expect(log.filter((l) => l === 'out' || l === 'back')).toEqual(['out', 'back']);
  });
  it('tükenmiş iniş yumuşaktır', () => {
    const { m, run, log } = setup(18);
    m.lungs.value = 0.001; run(12, () => m.grounded);
    expect(m.grounded).toBe(true); expect(Number(log.at(-1) === 'back' ? log.at(-2)!.split(' ')[1] : log.at(-1)!.split(' ')[1])).toBeLessThan(10);
  });
  it('ayar kapalıyken asa asılı kalır, soluk hiç azalmaz', () => {
    const { m, run, it: want } = setup();
    m.lungs.tires = false; run(6);
    const y = m.pos.y; run(20);
    expect(m.pos.y).toBeCloseTo(y, 1); expect(m.mode).toBe('ride');
    Object.assign(want, { moveY: 1, dashHeld: true, jumpHeld: true }); run(40);
    expect(m.breath).toBe(1); expect(m.winded).toBe(false);
  });
});

describe('hüner', () => {
  it('dalıştan çekiş hızı sıçratır, düz uçuş sıçratmaz', () => {
    const { m, run, it: want, log } = setup();
    want.moveY = 1; run(3); expect(log).not.toContain('çekiş');
    want.pitch = -0.9; run(1.6);
    const before = m.speed; want.pitch = 0.3; run(1, () => log.includes('çekiş')); run(STEP);
    expect(log).toContain('çekiş'); expect(m.speed).toBeGreaterThan(before + GLIDE.kick * 0.4);
  });
  it('fıçının başı dokunulmazdır, sonu değil; soluktan bir lokma ister', () => {
    const { m, run, it: want } = setup();
    want.moveY = 1; want.moveX = 1; run(0.05); want.moveX = 0; run(0.05); const had = m.breath; want.moveX = 1; run(0.05);
    expect(m.dodging && m.sharp).toBe(true); expect(had - m.breath).toBeGreaterThan(BREATH.roll * 0.9);
    run(0.5); expect(m.spinLeft).toBeGreaterThan(0); expect(m.dodging).toBe(false);
  });
});

it.each([30, 144])('%i Hz ekranda aynı soluk harcanır, aynı yere konulur', (hz) => {
  const fly = (rate: number): number[] => {
    const { m, it: want } = setup(60), clock = new FixedClock();
    for (let i = 1; i <= rate * 16; i++) { const t = i / rate; want.moveY = t < 7 ? 1 : 0; want.dashHeld = t < 3; want.pitch = t > 4 && t < 6 ? -0.7 : FLY.lookNeutral; clock.advance(1 / rate, (dt) => m.step(dt, want)); }
    return [m.breath, m.pos.y, m.pos.z];
  };
  const base = fly(60), other = fly(hz);
  expect(Math.abs(other[0]! - base[0]!)).toBeLessThan(0.03); expect(Math.abs(other[1]! - base[1]!)).toBeLessThan(0.5); expect(Math.abs(other[2]! / base[2]! - 1)).toBeLessThan(0.01);
});
