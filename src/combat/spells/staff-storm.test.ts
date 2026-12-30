import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Puppet, fingerprint, stubCanvas, testWorld, watchLeaks } from '../testkit';
import { STAFF_STORM, disposeStorm, warmStorm } from './staff-storm';

const STEP = 1 / 30;
const cast = (seed: number) => ({ origin: new Vector3(), target: new Vector3(4, 0, -20), dir: new Vector3(0, 0, -1), seed, power: 1 });

/** Vuruşun biraz sonrasına dek yürütür. */
const run = (seed: number) => {
  const w = testWorld(); w.units.push(new Puppet('k', new Vector3(5, 0, -20)));
  const spell = STAFF_STORM.cast(w.ctx, cast(seed)); for (let t = 0; t < STAFF_STORM.impactAt + 1; t += STEP) spell.update(STEP);
  return { ...w, spell, print: fingerprint(w.ctx.scene) };
};

describe('Göğün Hükmü', () => {
  beforeAll(stubCanvas);
  it('aynı tohum aynı sonucu, başka tohum başka sonucu verir', () => {
    const a = run(5), b = run(5), c = run(6);
    expect(a.log).toEqual(b.log); expect(a.print).toBe(b.print); expect(a.print).not.toBe(c.print);
  });
  it('vuruşta iki ses birlikte çalar ve hedefe hasar verir', () => {
    const { log, units } = run(1);
    expect(log).toContain('ses:bolt_strike'); expect(log).toContain('ses:staff_storm_hit'); expect(units[0]!.taken).toBeGreaterThan(0);
  });
  it('bırakılınca sahnede ve ekran kartında iz kalmaz', () => {
    const { ctx } = testWorld(); warmStorm(ctx); const parts = ctx.scene.children[0]!.children.length;
    for (let i = 0; i < 3; i++) { const s = STAFF_STORM.cast(ctx, cast(i)); s.update(STEP); s.dispose(); }
    expect(ctx.scene.children).toHaveLength(1); expect(ctx.scene.children[0]!.children).toHaveLength(parts); // havuz büyümedi
    const left = watchLeaks(ctx.scene); expect(left()).toBeGreaterThan(10);
    disposeStorm(ctx); expect(left()).toBe(0); expect(ctx.scene.children).toHaveLength(0);
  });
});
