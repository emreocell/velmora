/** Her görev ilk bakışta anlaşılır mı: adım adım yıldızı, eşyası, işareti, çevresi ve cümlesi. Yeni eklenen adım da buradan geçer. */
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { goalName } from '../story/goals';
import { QUESTS } from '../story/quests';
import { ANCHORS, BRIDGES, DISCOVERIES, ROAD_LINES } from '../world/layout';
import { guardianName } from './foe';
import type { Need } from './journey';
import { flatDistance } from './places';
import type { SignKind } from './signs';
import { BODIED, SHAPES } from './standin/props';
import { memory, open } from './testing';

type Setup = Awaited<ReturnType<typeof open>>;
const STEPS = QUESTS.flatMap((q) => q.steps.map((step, n) => ({ id: `${q.id}.${n}`, ...step })));
/** Hedefe bakılan uzaklık ve yön sayısı; en az bu kadar yönden görünür ve yanaşılır. */
const SEEN_FROM = 15, SIDES = 16, IN_VIEW = 3, OPEN = 5;
/** Göz ve hedefin bakılan yeri, yanaşılan uzaklık, çıkılabilen fark ve gövde, m. */
const EYE = 2.6, AIMED = 1.2, BESIDE = 2.5, RISE = 1.6, BODY = 0.35, TALL = 1.7, WADE = 0.6;
/** Eşya durağı yerden bu kadar yüksekse uçularak alınır. */
const AFLOAT = 4;
/** Yolun ortasından yürünen pay (enine oran); keşif ile eşya arasında en az ara, m. */
const LANE = 0.3, APART = 8;
const FRAME = 1 / 20, SETTLE = 1.2, /** Koruyucunun ilk işaretine kadar geçebilecek süre, sn. */ PATIENCE = 60;
const KEY = /\{\{key:[a-z ]+\}\}/;
const NEW_SIGN: Partial<Record<Need['when']['on'], readonly SignKind[]>> = { talk: ['talk'], defeat: ['foe', 'strike', 'bell'] };
/** Yer tutucu düşmanın vurulacak yeri yoktur; Nöbetçi'nin halkalarını sentinel.test sınar. */
const TESTED_APART = 'stone-sentinel';

const pass = ({ game, flow }: Setup, { when }: Need): void => {
  const { events } = game.ctx;
  // Yanında durulunca açılan sahne (fener) oynanmadan geçilir.
  if (when.on === 'flag') (flow as unknown as { closeScene(): void }).closeScene();
  if (when.on === 'talk') events.emit('story:talk', { npc: when.npc });
  else if (when.on === 'collect') events.emit('story:collect', { item: when.item });
  else if (when.on === 'region') events.emit('region:enter', { region: when.region });
  else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag });
  else events.emit('combat:death', { target: { kind: when.target, position: new Vector3() } as never });
};
const around = <T>(n: number, take: (x: number, z: number) => T): T[] => Array.from({ length: n }, (_, i) => take(Math.sin((i / n) * Math.PI * 2), Math.cos((i / n) * Math.PI * 2)));

/** Adımın başındaki oyuncunun önündeki dünya. */
interface Report { name: string; starred: boolean; off: number; things: { id: string; seen: number; open: number }[]; need: number; signs: SignKind[]; said: boolean }

function survey(s: Setup, need: Need): Report {
  const { game, flow, player } = s, { terrain, solids } = game.ctx, from = new Vector3(), dir = new Vector3(), hit = new Vector3();
  const y = (x: number, z: number, top: number): number => Math.max(terrain.heightAt(x, z), solids.topAt(x, z, top));
  const settle = (seconds: number, stop = (): boolean => false): void => { for (let t = 0; t < seconds && !stop(); t += FRAME) { flow.journey.talks.length = 0; player.immune = 1; game.advance(FRAME); } };
  const stand = (away: number): void => { const at = flow.whereIs(need)!; player.spawn(at.x + away, at.z, Math.PI / 2, at.y); };
  const seen = (p: Vector3): number => around(SIDES, (dx, dz) => {
    const x = p.x + dx * SEEN_FROM, z = p.z + dz * SEEN_FROM;
    from.set(x, y(x, z, p.y + 1) + EYE, z); dir.set(p.x, p.y + AIMED, p.z).sub(from); const long = dir.length() - 0.8; dir.normalize();
    return solids.raycast(from, dir, long, 0.05) >= long && !terrain.raycast(from, dir, long, hit);
  }).filter(Boolean).length;
  const walkable = (p: Vector3): number => around(SIDES, (dx, dz) => {
    const x = p.x + dx * BESIDE, z = p.z + dz * BESIDE, foot = y(x, z, p.y + 0.6), at = hit.set(x, foot + 0.05, z);
    return Math.abs(foot - p.y) < RISE && terrain.waterAt(x, z) - foot < WADE && !solids.pushOut(at, from.set(0, 0, 0), BODY, TALL);
  }).filter(Boolean).length;
  const look = (id: string, p: Vector3) => ({ id, seen: seen(p), open: p.y - terrain.heightAt(p.x, p.z) > AFLOAT && need.when.on === 'collect' && !Number.isFinite(solids.topAt(p.x, p.z, p.y)) ? SIDES : walkable(p) });

  settle(FRAME * 2);
  const goal = { ...flow.whereIs(need)! };
  stand(SEEN_FROM);
  settle(SETTLE);
  const { goalAt, said } = flow.view, person = need.when.on === 'talk' ? flow.people.find(need.when.npc)! : null;
  const report: Report = {
    name: goalAt?.name?.tr ?? '', starred: !!goalAt, off: goalAt ? Math.min(...[flow.whereIs(need)!, goal].map((p) => flatDistance(goalAt, p))) : Infinity,
    things: person ? [look(person.npc.id, person.view.position)] : flow.things.left.map((t) => look(t.key, t.position.clone())), need: need.count, signs: [], said: !!said,
  };
  if (!NEW_SIGN[need.when.on]) return report;
  if (person) stand(BESIDE * 2);
  const signs = (flow as unknown as { signs: { list: { kind: SignKind }[]; count: number } }).signs, shown = (): SignKind[] => signs.list.slice(0, signs.count).map((g) => g.kind);
  settle(PATIENCE, () => shown().some((k) => NEW_SIGN[need.when.on]!.includes(k)));
  report.signs = shown();
  return report;
}

describe('her adım', () => {
  const reports = new Map<string, Report>();
  beforeAll(async () => {
    const s = await open(memory().save()), { journey } = s.flow;
    for (const { id } of STEPS) for (let left = 0; ; left++) {
      journey.talks.length = 0;
      const need = journey.needs.find((n) => `${n.quest.id}.${n.step}` === id);
      if (!need) break;
      if (!left) reports.set(id, survey(s, need));
      // Bakarken geçilen adım (bölgeye varış) yeniden geçilmez.
      const now = journey.needs.find((n) => `${n.quest.id}.${n.step}` === id);
      if (now) pass(s, now);
    }
  }, 240_000);

  it('sırası gelince bir kez gezildi', () => { expect([...reports.keys()]).toEqual(STEPS.map((s) => s.id)); });
  it('yıldızı vardır, adıyla doğru yeri gösterir', () => {
    for (const { id, when } of STEPS) {
      if (when.on === 'region') continue;
      const r = reports.get(id)!;
      expect(r.starred, id).toBe(true);
      expect(r.name, id).toBe(goalName(when).tr);
      expect(r.off, id).toBeLessThan(6);
    }
  });
  it('eşyası sahnededir ve kendi modeli vardır', () => {
    for (const { id, when } of STEPS) if (when.on === 'collect') { expect(reports.get(id)!.things, id).toHaveLength(when.count ?? 1); expect(when.item in SHAPES || BODIED.has(when.item), id).toBe(true); }
  });
  it('hedefi 15 metreden görünür, çevresinde yürünür', () => {
    const hidden = STEPS.flatMap(({ id }) => reports.get(id)!.things.filter((t) => t.seen < IN_VIEW || t.open < OPEN).map((t) => `${id} ${t.id}: ${t.seen} yönden görünür, ${t.open} yönü açık`));
    expect(hidden).toEqual([]);
  });
  it('konuşulacak kişinin, kovulacak düşmanın ve vurulacak yerin işareti çıkar', () => {
    const bare = STEPS.filter(({ id, when }) => NEW_SIGN[when.on] && !(when.on === 'defeat' && when.target === TESTED_APART) && !reports.get(id)!.signs.some((k) => NEW_SIGN[when.on]!.includes(k))).map((s) => s.id);
    expect(bare).toEqual([]);
  });
  it('son söz ilk konuşmadan sonra hep hatırlatılır', () => { expect(STEPS.slice(1).filter(({ id }) => !reports.get(id)!.said).map((s) => s.id)).toEqual([]); });
  it('cümlesi tuşu söyler', () => {
    // Uçup varmanın, sepeti götürmenin ve göğe çizmenin tuşu yoktur; koruyucuda vurulacak halka da yeter.
    const mute = STEPS.filter(({ when, goal }) => (when.on === 'talk' || when.on === 'collect' || (when.on === 'defeat' && !guardianName(when.target))) && !(KEY.test(goal.tr) && KEY.test(goal.en))).map((s) => s.id);
    expect(mute).toEqual([]);
    for (const { id, when, goal } of STEPS) if (when.on === 'defeat' && guardianName(when.target)) { expect(goal.tr, id).toMatch(/halka/); }
  });
});

it('ilk hedef derenin ötesindeyse yıldız önce köprüyü gösterir', async () => {
  const { game, flow } = await open(memory().save());
  for (let t = 0; t < 1; t += FRAME) game.advance(FRAME);
  const { via } = flow.view.goalAt!;
  expect(via?.name.tr).toBe('Köprü');
  expect(Math.min(...BRIDGES.flatMap((b) => [b.a, b.b]).map(([x, , z]) => Math.hypot(x - via!.x, z - via!.z)))).toBeLessThan(1);
});

it('keşifler yola girmez, toplanacak eşyaya karışmaz', () => {
  const inWay = DISCOVERIES.flatMap((d) => ROAD_LINES.flatMap(({ id, width, pts }) => { const gap = Math.min(...pts.map(([x, z]) => Math.hypot(x - d.x, z - d.z))); return gap < width * LANE + BODY ? [`${d.id} ${id} yolunda, ortasına ${gap.toFixed(1)} m`] : []; }));
  const mixed = DISCOVERIES.flatMap((d) => ANCHORS.filter((a) => a.use === 'item' && flatDistance(a, d) < APART).map((a) => `${d.id} ile ${a.id}`));
  expect([...inWay, ...mixed]).toEqual([]);
});

it('ilk görevin otları Oda\'nın yanında, düz ve açık yerdedir', async () => {
  const { game, flow } = await open(memory().save()), { terrain, solids } = game.ctx, bed = flow.places.anchor('goldenfield', 'herb-bed')!;
  for (const id of ['sunwort-1', 'sunwort-2', 'sunwort-3']) {
    const at = flow.places.anchor('goldenfield', id)!, ground = terrain.heightAt(at.x, at.z);
    expect(Math.hypot(at.x - bed.x, at.z - bed.z), id).toBeLessThan(16);
    expect(Math.abs(ground - terrain.heightAt(bed.x, bed.z)), id).toBeLessThan(1.5);
    expect(solids.topAt(at.x, at.z, ground + 3), id).toBeLessThan(ground + 0.4);
  }
});
