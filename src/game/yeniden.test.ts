import { type Material, type Mesh, type Texture, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../core/loop';
import { flatland } from '../creatures/koruyucu/testkit';
import { FrostStag } from '../creatures/frost-stag';
import { AGAIN, Ledger, termsOf } from './again';
import { GuardianFoe } from './guardian';
import type { Need } from './journey';
import { flatDistance } from './places';
import type { StorySave } from './record';
import { blow, memory, open } from './testing';

vi.setConfig({ testTimeout: 60_000 });
const CRANE = 'cliff-crane', STORM = 'last-guardian-storm', CROWN = 'last-guardian-crown';
type Session = Awaited<ReturnType<typeof open>>;

/** Hikâyeyi olaylarıyla ilerletir; `until` adımında durur, verilmezse gök tamamlanır. */
function tell({ flow, game }: Session, until?: string): void {
  const { events } = game.ctx;
  for (let i = 0; i < 80; i++) {
    const need: Need | undefined = flow.journey.needs[0];
    if (!need || `${need.quest.id}.${need.step}` === until) break;
    const { when } = need;
    if (when.on === 'talk') events.emit('story:talk', { npc: when.npc });
    else if (when.on === 'collect') events.emit('story:collect', { item: when.item });
    else if (when.on === 'region') events.emit('region:enter', { region: when.region });
    else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag });
    else events.emit('combat:death', { target: { kind: when.target, position: flow.player.position } as never });
  }
  flow.journey.talks.length = 0;
}
const rest = (s: Session, seconds: number): void => { for (let t = 0; t < seconds; t += STEP) { s.flow.journey.talks.length = 0; s.player.hp = s.player.maxHp; s.player.immune = 1; s.game.advance(STEP); } };
const placeOf = (s: Session, kind: string): { x: number; z: number } => s.flow.places.anchor(({ [CRANE]: 'windteeth', 'stone-sentinel': 'goldenfield', 'frost-stag': 'froststrait', 'root-mother': 'rootlibrary' } as const)[kind] ?? 'ashcrown', kind)!;
const go = (s: Session, kind: string, away = 24): void => { const { x, z } = placeOf(s, kind); s.player.spawn(x, z + away, 0); };
/** Bitmiş oyunun kaydı; `again` yoksa bu özellikten öncekidir. */
async function finished(again?: StorySave['again']): Promise<Session> {
  const disk = memory(), s = await open(disk.save());
  tell(s); s.flow.store();
  const save = disk.save(), told = save.read<StorySave>('hikaye')!;
  if (again) told.again = again; else delete told.again;
  save.write('hikaye', told); save.flush();
  return open(disk.save());
}
/** Karşısındaki koruyucuyu yener. */
const fell = (s: Session): void => { for (let i = 0; i < 400 && s.flow.encounters.guardian; i++) { s.flow.encounters.guardian.foe.hit(blow(900, 'storm')); rest(s, 0.1); } };

describe('defter', () => {
  it('yeni yatışan bekler, eski kayıttan gelen hazırdır; süre yalnız sayılınca akar', () => {
    const l = new Ledger(); l.learn([CRANE]);
    expect(l.left(CRANE)).toBe(AGAIN.wait);
    l.tick(AGAIN.wait - 1); expect(l.left(CRANE)).toBe(1);
    l.tick(5); expect(l.left(CRANE)).toBe(0);
    l.restore(undefined, [CRANE, 'root-mother']);
    expect([l.left(CRANE), l.left('root-mother'), l.left('frost-stag')]).toEqual([0, 0, Infinity]);
  });
  it('basamak beşte durur, en iyi süre kalır', () => {
    const l = new Ledger(); l.learn([CRANE], true);
    expect([l.won(CRANE, 90), l.won(CRANE, 80), l.won(CRANE, 100)].map(({ tier, best, record }) => [tier, best, record])).toEqual([[1, 90, false], [2, 80, true], [3, 80, false]]);
    for (let i = 0; i < 6; i++) l.won(CRANE, 100);
    expect(l.next(CRANE)).toBe(5);
    expect([termsOf(5).heft, termsOf(5).might].map((v) => v.toFixed(2))).toEqual(['1.60', '1.30']);
  });
  it('kayıt gider gelir, bozuk sayı düzelir', () => {
    const l = new Ledger(); l.learn([CRANE]); l.tick(100); l.told = true;
    const kept = l.save(), next = new Ledger(); next.restore(JSON.parse(JSON.stringify(kept)), [CRANE]);
    expect(next.save()).toEqual(kept);
    next.restore({ told: false, kept: { [CRANE]: { left: NaN, tier: 99, best: -4 }, yabanci: { left: 1, tier: 1, best: 1 } } }, [CRANE]);
    expect(next.save().kept).toEqual({ [CRANE]: { left: 0, tier: 5, best: 0 } });
  });
});

describe('yeniden doğuş', () => {
  it('eski kayıtta hepsi hazırdır; uzaktayken hiçbiri çağrılmaz, arenada bir tanesi doğar', async () => {
    const s = await finished(), { encounters, view } = s.flow;
    rest(s, 1);
    expect(view.keepers!.map((k) => k.left)).toEqual([0, 0, 0, 0, 0]);
    expect(encounters.returns.foe).toBeNull();
    go(s, CRANE, 100); rest(s, 6);
    expect(encounters.returns.foe).toBeNull();
    go(s, CRANE); rest(s, 2);
    expect([encounters.returns.foe?.kind, encounters.returns.foe?.alive, encounters.guardian]).toEqual([CRANE, false, null]);
    rest(s, 7);
    expect([encounters.guardian?.kind, encounters.guardian?.memory, encounters.foes.length]).toEqual([CRANE, true, 1]);
    expect(encounters.guardian!.foe.alive).toBe(true);
  });
  it('yenince hikâye değişmez, süre yazılır, olay bir kez yayılır, koruyucu bekler', async () => {
    const s = await finished(), heard: unknown[] = [], flags: string[] = [], { flow } = s;
    s.game.ctx.events.on('guardian.again' as 'guardian:start', (e) => heard.push(e));
    s.game.ctx.events.on('story:flag', ({ flag }) => flags.push(flag));
    go(s, 'root-mother'); rest(s, 9);
    const before = structuredClone(flow.journey.state);
    for (let i = 0; i < 4; i++) flow.encounters.guardian!.foe.hit(blow(30, 'fire'));
    fell(s);
    expect(flow.journey.state).toEqual(before);
    expect(flags).toEqual([]);
    expect(heard).toEqual([expect.objectContaining({ kind: 'root-mother', tier: 1 })]);
    expect(flow.view.again).toMatchObject({ kind: 'root-mother', tier: 1, record: false });
    expect(flow.view.award).toBeNull();
    const kept = flow.encounters.returns.save().kept['root-mother']!;
    expect(kept.best).toBeGreaterThan(0);
    expect(AGAIN.wait - kept.left).toBeLessThan(5);
    s.flow.store();
    rest(s, 8);
    expect(flow.view.again).toBeNull();
  });
  it('ejderhanın iki dövüşü ayrı yazılır; fırtınadan sonra düşen taçtan sürer', async () => {
    const s = await finished(), { encounters } = s.flow;
    go(s, CROWN, 30); rest(s, 10);
    expect(encounters.guardian?.kind).toBe(STORM);
    for (let i = 0; i < 200 && encounters.guardian?.kind === STORM; i++) { encounters.guardian.foe.hit(blow(400)); rest(s, 0.1); }
    expect(encounters.guardian?.kind).toBe(CROWN);
    expect(encounters.returns.save().kept[STORM]!.tier).toBe(1);
    s.player.spawn(0, 0, 0); rest(s, 5);
    expect(encounters.returns.foe).toBeNull();
    go(s, CROWN, 30); rest(s, 10);
    expect(encounters.guardian?.kind).toBe(CROWN);
    fell(s);
    expect(encounters.returns.save().kept[CROWN]!.tier).toBe(1);
  });
  it('bekleme oyunda akar, menüde akmaz; bırakılan koruyucu gider ama hazır kalır', async () => {
    const s = await finished({ told: true, kept: { [CRANE]: { left: 20, tier: 2, best: 70 } } }), { returns } = s.flow.encounters;
    s.flow.idle = true; rest(s, 10);
    expect(returns.save().kept[CRANE]!.left).toBe(20);
    s.flow.idle = false; rest(s, 10);
    expect(returns.save().kept[CRANE]!.left).toBeCloseTo(10, 0);
    go(s, CRANE); rest(s, 6);
    expect(returns.foe).toBeNull();
    rest(s, 14);
    expect(s.flow.encounters.guardian?.memory).toBe(true);
    s.player.spawn(0, 0, 0); rest(s, 5);
    expect([returns.foe?.kind, returns.save().kept[CRANE]!.left, returns.save().kept[CRANE]!.tier]).toEqual([undefined, 0, 2]);
  });
  it('gök tamamlanmadan ejderha uyanmaz; hikâyenin beklediği koruyucu anı sayılmaz', async () => {
    const s = await open(memory().save()); tell(s, 'heart.5');
    const { returns } = s.flow.encounters;
    rest(s, 0.1); returns.ledger.tick(AGAIN.wait);
    expect(returns.retired(CROWN)).toBe(false);
    expect(returns.retired(CRANE)).toBe(true);
    const t = await open(memory().save()); tell(t, 'wind.6'); go(t, CRANE); rest(t, 2);
    expect([t.flow.encounters.guardian?.memory, t.flow.encounters.returns.foe]).toEqual([false, null]);
  });
  it('doğuş yerindeki oyuncu itilmez, koruyucu yana doğar; konuşma sürerken mühür bekler', async () => {
    const s = await finished(), { returns } = s.flow.encounters;
    go(s, 'frost-stag', 0); rest(s, 0.5);
    const from = s.player.position.clone();
    rest(s, 3.4);
    expect(flatDistance(returns.foe!.position, s.player.position)).toBeGreaterThan(returns.foe!.radius + 6);
    expect(flatDistance(from, s.player.position)).toBeLessThan(0.5);
    const t = await finished(); go(t, CRANE); rest(t, 1);
    t.flow.journey.talks.push({ lines: [{ who: 'hero', text: { tr: 'dur', en: 'wait' } }], murmur: false });
    for (let i = 0; i < 600; i++) t.game.advance(STEP);
    expect(t.flow.encounters.returns.foe?.alive).toBe(false);
  });
  it('ilk hazır oluş bir kez söylenir', async () => {
    const s = await finished(), said = (): boolean => s.flow.journey.talks.some((k) => k.reply && k.lines[0]!.who === 'hero');
    for (let i = 0; i < 30 && !said(); i++) s.game.advance(STEP);
    expect(said()).toBe(true);
    expect(s.flow.encounters.returns.save().told).toBe(true);
    s.flow.journey.talks.length = 0; s.game.advance(STEP);
    expect(said()).toBe(false);
  });
});

it('giden koruyucu ekran kartından bütün geometrisini, dokusunu ve malzemesini indirir', async () => {
  const { ctx, scene, puppet } = flatland(), live = new Set<object>(), known = new WeakSet<object>(), before = scene.children.length;
  puppet(new Vector3(0, 0, -20));
  const watch = (o: { addEventListener(type: 'dispose', f: () => void): void }): void => { if (known.has(o)) return; known.add(o); live.add(o); o.addEventListener('dispose', () => live.delete(o)); };
  const count = (): number => { scene.traverse((o) => { const { geometry, material } = o as Mesh; if (!geometry) return; watch(geometry); for (const m of [material].flat() as Material[]) { watch(m); for (const v of Object.values(m)) if ((v as Texture | null)?.isTexture) watch(v as Texture); } }); return live.size; };
  const foe = new GuardianFoe(ctx, new FrostStag());
  for (let round = 0; round < 2; round++) {
    foe.wake('frost-stag', new Vector3(), 0, false, 1);
    await vi.waitFor(() => expect(foe.loading).toBe(false), 20_000);
    foe.arrive();
    for (let t = 0; t < 6; t += STEP) foe.step(STEP, t, true);
    expect(foe.arrived).toBe(true);
    expect(count()).toBeGreaterThan(10);
    foe.dispose();
    expect([live.size, foe.loading, scene.children.length]).toEqual([0, true, before]);
    known.add(foe);
  }
});

it('üst üste üç yenilgiden sonra koruyucu sessizce yumuşar, yatışınca unutur', async () => {
  const s = await open(memory().save()), { flow, player } = s;
  tell(s, 'wind.6');
  const { x, z } = flow.places.anchor('windteeth', CRANE)!, power = (): number => (flow.encounters.guardian!.foe as unknown as { model: { might: number } }).model.might;
  const meet = (): void => { player.spawn(x, z + 14, 0); for (let i = 0; i < 20 && !flow.encounters.guardian; i++) { flow.journey.talks.length = 0; rest(s, 0.5); } };
  const felt: number[] = [];
  for (let i = 0; i < 5; i++) { meet(); felt.push(power()); flow.encounters.standDown(); }
  expect(felt).toEqual([1, 1, 1, 0.88, 0.88]);
});
