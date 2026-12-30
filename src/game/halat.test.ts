/** Ayaz Boğazı'nın buz tutmuş halatları: ateş ve ağır vuruş açar, balık içinden çıkar, fener gemiye döner, eski kayıt doğru yerden sürer. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARGED, SPELLS, TIERS } from '../combat/balance';
import type { Combatant, Damage, Weapon } from '../contracts';
import { MAX_FRAME } from '../core/loop';
import { STUCK } from './nudge';
import { flatDistance } from './places';
import { blow, memory, open, playTo, skipTo } from './testing';
import { ICE_FISH } from './thaw';

type Setup = Awaited<ReturnType<typeof open>>;
const run = (s: Setup, seconds: number, stop = (): boolean => false): void => { for (let t = 0; t < seconds && !stop(); t += MAX_FRAME) { s.flow.journey.talks.length = 0; s.game.advance(MAX_FRAME); } };
const ices = (s: Setup): Combatant[] => [...s.flow.thaw.closed()];
const fish = (s: Setup): Combatant[] => s.flow.encounters.foes.filter((f) => f.kind === ICE_FISH && f.alive);
const fromBlow = ({ damage, element, stagger, weapon }: { damage: number; element: Damage['element']; stagger: number; weapon: Weapon }): Damage => ({ ...blow(damage, element), stagger, weapon });
async function there(save = memory().save()): Promise<Setup> {
  const s = await open(save); skipTo(s, 'root.0');
  for (const e of [['region:enter', { region: 'froststrait' }], ['story:talk', { npc: 'sanna' }]] as const) s.game.ctx.events.emit(e[0] as never, e[1] as never);
  stand(s); run(s, 1);
  return s;
}
/** Üç buzun ortasında, hepsinden uzak. */
const stand = (s: Setup): void => { const { x, z } = s.flow.places.anchor('froststrait', 'ice-hole')!; s.player.spawn(x - 6, z + 4, 0); };
/** En yakın buzu açar, çıkan balığı kovar. */
function clear(s: Setup): void { s.flow.thaw.nearest(s.player.position)!.hit(blow(100, 'fire')); run(s, 9, () => fish(s).length > 0); fish(s)[0]!.hit(blow(999)); run(s, 0.2); }

describe('buz tutmuş halatlar', () => {
  it('balık yalnız açılan buzdan çıkar; hedef ve işaretler buzu gösterir', async () => {
    const s = await there(), { flow, game: { ctx } } = s, need = flow.journey.waiting('defeat', ICE_FISH)!;
    run(s, 2);
    expect(ices(s)).toHaveLength(3); expect(fish(s)).toHaveLength(0);
    const ice = flow.thaw.nearest(s.player.position)!, { x, y, z } = ice.position;
    expect(flow.whereIs(need)).toBe(ice.position);
    expect(flow.view.objective!.goal.tr).toContain('buz');
    expect(ctx.solids.topAt(x, z, y + 5)).toBeGreaterThan(y + 2);
    ice.hit(blow(100, 'fire'));
    expect(ice.alive).toBe(false); expect(ctx.solids.topAt(x, z, y + 5)).toBeLessThan(y + 2);
    run(s, 2);
    expect(ices(s)).toHaveLength(2); expect(fish(s)).toHaveLength(1);
    expect(flatDistance(fish(s)[0]!.position, ice.position)).toBeLessThan(6);
    expect(flow.whereIs(need)).toBe(fish(s)[0]!.position);
  }, 60_000);

  it.each(['sword', 'staff', 'bow'] as const)('%s: ateş tek vuruşta, yüklü vuruş birkaçta açar; düz vuruş da takılı bırakmaz', async (weapon) => {
    const s = await there(), [a, b, c] = ices(s) as [Combatant, Combatant, Combatant], count = (ice: Combatant, d: Damage): number => { let n = 0; while (ice.alive && n < 99) { ice.hit(d); n++; } return n; };
    expect(count(a, fromBlow(SPELLS[`${weapon}-fire`]))).toBe(1);
    expect(count(b, fromBlow(CHARGED[TIERS[weapon][1]]))).toBeLessThanOrEqual(2);
    expect(count(c, fromBlow(ATTACKS[({ sword: 'sword-1', staff: 'staff-shot', bow: 'bow-shot' } as const)[weapon]]))).toBeLessThan(20);
  }, 60_000);

  it('sonuncusunda önce fener gemiye döner, balık ondan sonra çıkar; adım biter', async () => {
    const s = await there(), { flow } = s;
    clear(s); clear(s);
    expect(flow.journey.waiting('defeat', ICE_FISH)).toMatchObject({ have: 2 });
    const last = flow.thaw.nearest(s.player.position)!; last.hit(blow(100, 'fire')); const { x } = flow.whereIs(flow.journey.waiting('defeat', ICE_FISH)!)!; expect(x).toBe(last.position.x); run(s, 2);
    expect(flow.view.hint?.tr).toContain('fener'); expect(fish(s)).toHaveLength(0);
    run(s, 5);
    expect(flow.view.hint).toBeNull(); expect(fish(s)).toHaveLength(1);
    fish(s)[0]!.hit(blow(999)); run(s, 0.2);
    expect(flow.journey.waiting('talk', 'lirre')).toBeDefined();
  }, 60_000);

  it('takılana ipucu gelir, balık çıkınca susar', async () => {
    const s = await there();
    run(s, STUCK + 2); expect(s.flow.view.hint?.tr).toContain('Ateş');
    s.flow.thaw.nearest(s.player.position)!.hit(blow(100, 'fire')); run(s, 2);
    expect(s.flow.view.hint).toBeNull();
  }, 60_000);

  it.each([0, 1, 2])('%i balığı kovulmuş eski kayıt kalan buzlarla sürer ve biter', async (have) => {
    const disk = memory(), s = await there(disk.save());
    for (let i = 0; i < have; i++) s.game.ctx.events.emit('combat:death', { target: { kind: ICE_FISH, position: new Vector3() } as never });
    s.flow.store();
    const next = await open(disk.save()); stand(next); run(next, 1);
    expect(next.flow.journey.waiting('defeat', ICE_FISH)).toMatchObject({ step: 2, have });
    expect(ices(next)).toHaveLength(3 - have);
    for (let i = have; i < 3; i++) clear(next);
    expect(next.flow.journey.waiting('talk', 'lirre')).toBeDefined();
  }, 60_000);

  it('adımı geçmiş kayıtta buz ve balık yoktur', async () => {
    const disk = memory(), s = await there(disk.save());
    for (let i = 0; i < 3; i++) s.game.ctx.events.emit('combat:death', { target: { kind: ICE_FISH, position: new Vector3() } as never });
    s.flow.store();
    const next = await open(disk.save()); stand(next); run(next, 2);
    expect(ices(next)).toHaveLength(0); expect(next.flow.thaw.spent).toBe(true); expect(next.flow.view.hint).toBeNull();
    expect(next.flow.journey.waiting('talk', 'lirre')).toBeDefined();
  }, 60_000);

  it('robot buzları açıp balıkları kovar', async () => {
    const s = await playTo('frost.3', memory().save(), ['frost', 'wind', 'root']);
    expect(s.flow.journey.waiting('talk', 'lirre')).toBeDefined();
    expect(s.flow.thaw.opened).toBe(3);
  }, 300_000);
});
