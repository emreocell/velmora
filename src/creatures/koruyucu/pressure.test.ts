import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Combatant, Damage } from '../../contracts';
import { CliffCrane } from '../cliff-crane';
import { FrostStag } from '../frost-stag';
import { LastGuardian } from '../last-guardian';
import { RootMother } from '../root-mother';
import { Sentinel } from '../sentinel';
import type { Guardian } from './encounter';
import { ERUPTION } from './eruption';
import { HOVER, MERCY, Pressure, RISEN, TEMPO } from './pressure';
import { blow, DT, flatland } from './testkit';

vi.setConfig({ testTimeout: 30_000 });
const ALL: Record<string, () => Guardian> = { turna: () => new CliffCrane(), geyik: () => new FrostStag(), kok: () => new RootMother(), nobetci: () => new Sentinel(), ejder: () => new LastGuardian() };

async function arena(unit: Guardian, at: Vector3) {
  const { ctx, puppet } = flatland(), hits: Damage[] = [], player = puppet(at, hits);
  await unit.init(ctx);
  const step = (seconds: number, each: () => void = () => {}): void => { for (let i = 0; i < Math.round(seconds / DT); i++) { unit.update(DT); each(); } };
  return { player: player as Combatant & { might?: number }, hits, step };
}
const run = (p: Pressure, seconds: number, gap: number | null, high: boolean, phase: number): number => { let n = 0; for (let t = 0; t < seconds; t += DT) n += p.step(DT, gap, high, 6, TEMPO[phase]!, false); return n; };

describe('baskı', () => {
  it('aşama ilerledikçe dolanış kısalır, zincir ve yarılan yer artar', () => {
    for (let i = 1; i < TEMPO.length; i++) { const a = TEMPO[i - 1]!, b = TEMPO[i]!; expect(b.pace).toBeLessThan(a.pace); expect(b.chain).toBeGreaterThan(a.chain); expect(b.every).toBeLessThan(a.every); expect(b.spots).toBeGreaterThan(a.spots); }
    const count = [0, 1, 2].map((phase) => { const p = new Pressure(); p.reset(); return run(p, 30, 10, false, phase); });
    expect(count[0]).toBe(0);
    expect(count[2]).toBeGreaterThan(count[1]!);
  });
  it('uzaktan ve görünmeden atılan az işler', () => {
    const p = new Pressure(); p.reset();
    expect(p.share(12)).toBe(1);
    expect(p.share(50)).toBeLessThan(0.25);
    expect(p.share(undefined)).toBeLessThan(0.25);
  });
  it('havada asılı kalana ilk aşamada da yer yarılır, kısa sıçrayana yarılmaz', () => {
    const p = new Pressure(); p.reset();
    expect(run(p, HOVER.patience - 1, 10, true, 0)).toBe(0);
    expect(run(p, 6, 10, true, 0)).toBeGreaterThan(0);
    expect(p.mood.aloft).toBe(true);
    run(p, 6, 10, false, 0);
    expect(p.mood.aloft).toBe(false);
  });
  it('çöken koruyucu hemen yeniden çöktürülemez, her seferinde sertleşir', () => {
    const p = new Pressure(); p.reset();
    expect(p.strain()).toBe(1);
    p.fell(5); expect(p.strain()).toBe(0);
    run(p, 5 + RISEN.firm + 0.1, 10, false, 0);
    const once = p.strain(); expect(once).toBeLessThan(1);
    for (let i = 0; i < 9; i++) p.fell(0);
    run(p, RISEN.firm + 0.1, 10, false, 0);
    expect(p.strain()).toBeCloseTo(1 / RISEN.most);
  });
  it('üst üste binen vuruşlar da canın üçte birini geçmez', () => {
    const p = new Pressure(); p.reset();
    expect(p.temper(80, 100, 1)).toBe(100 * MERCY.share);
    expect(p.temper(20, 100, 1.2)).toBe(0);
    expect(p.temper(20, 100, 2)).toBe(20);
  });
});

describe.each(Object.keys(ALL))('%s', (kind) => {
  it('en sert hâlinde bile yarım saniyede canın üçte birinden fazlasını almaz', async () => {
    const unit = ALL[kind]!(), { hits, step } = await arena(unit, new Vector3(0, 0, -9));
    unit.might = 2;
    unit.phase = Math.max(unit.phase, 2);
    let from = 0, sum = 0, t = 0;
    step(40, () => { t += DT; if (t - from > MERCY.window) { from = t; sum = 0; } for (const d of hits.splice(0)) { sum += d.amount; expect(d.amount).toBeLessThanOrEqual(35); } expect(sum).toBeLessThanOrEqual(70); });
  });
  it('yarılan yer patlamadan önce işaretini gösterir, işaretten çıkan yanmaz', async () => {
    const unit = ALL[kind]!(), { player, hits, step } = await arena(unit, new Vector3(0, 0, -11));
    const { eruption } = unit as unknown as { eruption: { open(at: Vector3, drift: Vector3, n: number, tall: boolean, turn: number): void; update(dt: number): void } };
    eruption.open(player.position, new Vector3(), 1, false, 0);
    let t = 0; while (t < ERUPTION.warn - 0.05) { eruption.update(DT); t += DT; }
    expect(hits).toHaveLength(0);
    step(0);
    (unit as unknown as { player: Combatant }).player = player;
    eruption.update(0.1);
    expect(hits).toHaveLength(1);
    eruption.open(player.position, new Vector3(), 1, false, 0);
    player.position.x += 5;
    for (let i = 0; i < 120; i++) eruption.update(DT);
    expect(hits).toHaveLength(1);
  });
});
it('kıstırılamaz: uzaktaki oyuncunun oku az işler', async () => {
  const near = new CliffCrane(), far = new CliffCrane(), a = await arena(near, new Vector3(0, 0, -10)), b = await arena(far, new Vector3(0, 0, -50));
  a.step(0.1); b.step(0.1);
  near.hit(blow(50, near.core)); far.hit(blow(50, far.core));
  expect(far.maxHp - far.hp).toBeLessThan(0.3 * (near.maxHp - near.hp));
});
