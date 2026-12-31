import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { paintUniforms } from '../../render/uniforms';
import { watchLeaks } from '../../combat/testkit';
import type { Damage } from '../../contracts';
import { CliffCrane } from '../cliff-crane';
import { FrostStag } from '../frost-stag';
import { LastGuardian } from '../last-guardian';
import { RootMother } from '../root-mother';
import { Sentinel } from '../sentinel';
import type { Guardian } from './encounter';
import { blow, DT, flatland } from './testkit';

vi.setConfig({ testTimeout: 30_000 });

const DRAGON = 'last-guardian', STONE = 'stone-sentinel';
const KINDS: Record<string, () => Guardian> = { 'cliff-crane': () => new CliffCrane(), 'frost-stag': () => new FrostStag(), 'root-mother': () => new RootMother(), [STONE]: () => new Sentinel(), [DRAGON]: () => new LastGuardian() };
/** Hepsi üç aşamalıdır, iki kez kükrer; ejderin iki ayrı canı vardır. */
const ROARS = 2, LIVES: Record<string, number> = { [DRAGON]: 2 };

/** Düz zeminde tek koruyucu ve bir kukla. */
async function arena(unit: Guardian, at = new Vector3(0, 0, -11)) {
  const { ctx, scene, sounds, falls, mesh, puppet } = flatland(), hits: Damage[] = [], moves: string[] = [], player = puppet(at, hits), { play } = ctx.audio;
  ctx.audio.play = (id) => { play(id); if (id.endsWith('.prepare')) moves.push(unit.clip); return undefined as never; };
  await unit.init(ctx);
  const step = (seconds: number): void => { for (let i = 0; i < Math.round(seconds / DT); i++) unit.update(DT); };
  const strike = (amount: number, point = unit.core, element: Damage['element'] = null): void => unit.hit(blow(amount, point, element));
  return { ctx, scene, player, hits, moves, sounds, falls, faces: mesh.faces, step, strike };
}

describe.each(Object.keys(KINDS))('%s', (kind) => {
  it('dövüş ortasında kapanınca ağları, dokuları ve savaş kaydını bırakır', async () => {
    const unit = KINDS[kind]!(), { scene, step, ctx } = await arena(unit);
    step(.5);
    const left = watchLeaks(scene, new Set(Object.values(paintUniforms).map(u => u.value)));
    unit.dispose();
    expect(ctx.combat.query(unit.position, 60, 'enemy', [])).not.toContain(unit);
    expect(scene.children).toHaveLength(0);
    expect(left()).toBe(0);
  });
  it('dağarcığı geniş, hazırlığı okunur, modeli bütçede', async () => {
    const unit = KINDS[kind]!(), { faces } = await arena(unit);
    expect(unit.moves.length).toBeGreaterThanOrEqual(6);
    for (const m of unit.moves) expect(m.lead).toBeGreaterThanOrEqual(m.link ? 0.4 : 0.6);
    expect(unit.moves.some((m) => m.chain)).toBe(true);
    expect(unit.moves.some((m) => m.phase)).toBe(true);
    expect(faces).toBeLessThanOrEqual(kind === DRAGON ? 90000 : 62000);
  });
  it('durmaz, hamlesini değiştirir, aynı tohumla aynı dövüşü verir', async () => {
    const fight = async () => { const s = await arena(KINDS[kind]!()); s.step(40); return s; }, a = await fight(), b = await fight();
    expect(a.moves).toEqual(b.moves);
    expect(a.moves.length).toBeGreaterThan(8);
    expect(new Set(a.moves).size).toBeGreaterThan(3);
    for (let i = 2; i < a.moves.length; i++) expect(new Set(a.moves.slice(i - 2, i + 1)).size).toBeGreaterThan(1);
    expect(a.hits.length).toBeGreaterThan(2);
  });
  it('gövdeye vuruş duruşu doldurur; dolunca çöker, zayıf nokta açılır, sonra toparlanır', async () => {
    const unit = KINDS[kind]!(), { step, strike } = await arena(unit);
    step(0.1);
    expect(unit.opened).toBe(false);
    for (let i = 0; i < 60 && !unit.opened; i++) { strike(10); step(DT); }
    expect(unit.opened).toBe(true);
    const before = unit.hp;
    strike(10);
    expect(before - unit.hp).toBeGreaterThan(10);
    step(7);
    expect(unit.poise).toBeLessThan(0.2);
  });
  it('aşama eşiğinde kükrer, sonunda sakinleşir ve sahneyi temiz bırakır', async () => {
    const unit = KINDS[kind]!(), { step, strike, sounds, falls, scene } = await arena(unit), roar = `${kind.replace('-', '_')}_phase`;
    step(0.1);
    for (let i = 0; i < 200 && unit.alive; i++) { strike(400, unit.core, 'storm'); step(0.25); }
    expect(sounds.filter((s) => s === roar)).toHaveLength(ROARS);
    expect(falls.length).toBe(LIVES[kind] ?? 1);
    step(6);
    expect(unit.calm).toBe(1);
    unit.reset();
    expect([unit.alive, unit.hp, unit.poise]).toEqual([true, unit.maxHp, 0]);
    unit.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe('mekanik zayıflıklar', () => {
  it('Kök Ana ateşi yalnız yenildiği denemede kullanıldıysa anar', async () => {
    const unit = new RootMother(), { ctx, step, strike } = await arena(unit), said: string[] = [];
    ctx.events.on('story:flag', ({ flag }) => { said.push(flag); }); ctx.events.on('combat:death', () => { said.push('son'); });
    const finish = (): void => { for (let i = 0; i < 60 && unit.alive; i++) { strike(1e6); step(1); } };
    step(0.1); strike(10, unit.core, 'fire'); expect(said).toEqual([]);
    unit.reset(); finish(); expect(said).toEqual(['son']);
    unit.reset(); step(0.1); strike(10, unit.core, 'fire'); finish(); expect(said).toEqual(['son', 'rootlibrary.burned', 'son']);
  });
  it('çan turnanın duruşunu bir anda kırar, rüzgâr dövüş bitince eski yönüne döner', async () => {
    const unit = new CliffCrane(), { step, strike, ctx } = await arena(unit), wind = ctx.atmosphere.wind.x;
    unit.play('gust');
    step(1.3);
    expect(ctx.atmosphere.wind.x).toBe(-wind);
    ctx.events.emit('story:flag', { flag: 'windteeth.bells' });
    expect(unit.opened).toBe(true);
    for (let i = 0; i < 120 && unit.alive; i++) { strike(300); step(0.1); }
    step(1);
    expect(ctx.atmosphere.wind.x).toBeCloseTo(wind);
  });
  it('uçuruma düşen oyuncunun ardından inmez, yuvasına çekilir', async () => {
    const unit = new CliffCrane(), { step, player, ctx } = await arena(unit);
    ctx.terrain.heightAt = (x) => (x > 8 ? -70 : 0);
    player.position.set(14, -60, 0);
    for (let i = 0; i < 60; i++) { step(1); expect(unit.position.y).toBeGreaterThan(-30); }
    expect(unit.position.x).toBeLessThan(12);
  });
  it('kırılan boynuz düğümü geyiği çökertir', async () => {
    const unit = new FrostStag(), { step, strike, sounds } = await arena(unit);
    step(0.1);
    for (let i = 0; i < 6 && !unit.opened; i++) strike(40, unit.weakPoints[0]!);
    expect(sounds).toContain('stag.knot');
    expect(unit.opened).toBe(true);
  });
});
