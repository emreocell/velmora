import { describe, expect, it } from 'vitest';
import { HOLD_SPELL } from '../combat/balance';
import { fill, freshLoad, type HoldKey } from '../combat/hold';
import type { Weapon } from '../contracts';
import { ScreenFx } from '../core/cameraFx';
import { Focus } from './focus';
import { FOCUS } from './tuning';

const DT = 1 / 60;
const setup = (on = true) => {
  const fx = new ScreenFx(), focus = new Focus({ fx, on: () => on });
  /** Tuşu `seconds` basılı tutar, sonra bırakıp `after` kadar bekler; geçen dünya süresini verir. */
  const press = (seconds: number, after = 1, key: HoldKey = 'frost', weapon: Weapon = 'staff') => {
    const holding = { key, load: freshLoad() }; let world = 0, slowest = 1, held = 0;
    for (let t = 0; t < seconds + after; t += DT) {
      fx.tick(DT); world += DT * fx.timeScale; slowest = Math.min(slowest, fx.timeScale); if (fx.timeScale < 0.95) held += DT;
      fill(holding.load, t, HOLD_SPELL); focus.update(DT, t < seconds ? holding : null, weapon);
    }
    return { world, slowest, held, share: holding.load.share, end: fx.timeScale };
  };
  return { fx, focus, press };
};

describe('basılı tutma yavaşlaması', () => {
  it('kısa basışta zaman hiç yavaşlamaz', () => { expect(setup().press(FOCUS.from - 0.03).slowest).toBe(1); });
  it('tutunca dünya yavaşlar, dolum gerçek süreyle dolar, dolunca zaman döner', () => {
    const { slowest, share, end, held } = setup().press(HOLD_SPELL[1] + 0.5, 0);
    expect(slowest).toBeCloseTo(FOCUS.spell, 2); expect(share).toBe(1); expect(end).toBe(1); expect(held).toBeLessThan(FOCUS.most + FOCUS.rise + 0.05);
  });
  it('dolmayan tutuşta bile en çok 1,2 saniye sürer', () => {
    const { fx, focus } = setup(), holding = { key: 'fire' as const, load: { ...freshLoad(), time: 0.5, share: 0.4 } }; let slow = 0;
    for (let t = 0; t < 5; t += DT) { fx.tick(DT); if (fx.timeScale < 0.95) slow += DT; focus.update(DT, holding, 'staff'); }
    expect(slow).toBeGreaterThan(1); expect(slow).toBeLessThan(FOCUS.most + FOCUS.rise); expect(fx.timeScale).toBe(1);
  });
  it('bırakınca hemen döner, art arda basış yavaşlatmaz', () => {
    const { press } = setup();
    expect(press(0.7, 0.2).end).toBeGreaterThan(0.99);
    expect(press(0.7, 0.2).slowest).toBe(1);
    press(0, FOCUS.rest);
    expect(press(0.7).slowest).toBeLessThan(0.5);
  });
  it('sol tıkta daha hafiftir, yayın olağan atışına dokunmaz', () => {
    expect(setup().press(1.2, 1, 'attack', 'sword').slowest).toBeCloseTo(FOCUS.strike, 2);
    expect(setup().press(FOCUS.bowFrom - 0.03, 1, 'attack', 'bow').slowest).toBe(1);
  });
  it('vuruş durmasıyla çakışınca yavaşı geçer, ayardan kapanır', () => {
    const { fx, focus } = setup(), holding = { key: 'fire' as const, load: { ...freshLoad(), time: 0.5, share: 0.4 } };
    for (let i = 0; i < 30; i++) focus.update(DT, holding, 'staff');
    fx.slowmo(0.05, 0.3); fx.tick(DT); expect(fx.timeScale).toBeCloseTo(0.05, 3);
    fx.slowmo(0.8, 0.3); fx.tick(DT); expect(fx.timeScale).toBeCloseTo(FOCUS.spell, 3);
    expect(setup(false).press(2).slowest).toBe(1);
  });
});
