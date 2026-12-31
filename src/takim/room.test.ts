import { describe, expect, it, vi } from 'vitest';
import { mightOf } from '../combat/mastery';
import { createRng } from '../core/rng';
import { FIELDS } from '../duel/arena/fields';
import { wallsOf } from '../duel/arena/walls';
import { BLOWS, HEALTH } from '../duel/balance';
import type { Triple } from '../duel/protocol';
import { KEEP_SEAT, RETURN, SPREAD, TEAM } from './balance';
import { MAX_BYTES, MAX_REPLY, PEOPLE, USUAL_PLAN, pack, parseClient, parseServer, unpack, type Plan, type Pose } from './protocol';
import { MIGHT } from './bot';
import { sideOf } from './rules';
import { ARENAS, homeOf } from './spots';
import { Crowd } from './testkit';

const HALKA: Plan = { ...USUAL_PLAN, arena: 'halka', robots: false }, ROBOTS: Plan = { ...HALKA, robots: true };
const phases = (c: Crowd): string[] => c.clients.map((x) => x.view.phase);

describe('takım odası: hazırlık', () => {
  it('koltuklar iki takıma sırayla dolar; hepsi hazır olunca dövüş her ekranda başlar', () => {
    const c = new Crowd(1, HALKA); for (let i = 0; i < 4; i++) c.enter(i); expect(c.clients.map((x) => x.seat)).toEqual([0, 1, 2, 3]); expect(c.clients.map((x) => x.owner)).toEqual([true, false, false, false]);
    for (const x of c.clients.slice(0, 3)) x.wear(x.gear, true); c.run(0.3); expect(phases(c)).toEqual(['lobby', 'lobby', 'lobby', 'lobby']);
    c.clients[3]!.wear(c.clients[3]!.gear, true); c.run(0.2); expect(phases(c)).toEqual(['count', 'count', 'count', 'count']); c.run(TEAM.count + 0.2); expect(phases(c)).toEqual(['fight', 'fight', 'fight', 'fight']);
  });
  it('robot kapalıyken eksik oda başlamaz, açıkken boş koltuklara robot oturur', () => {
    const few = new Crowd(1, HALKA); few.fight(2); expect(phases(few)).toEqual(['lobby', 'lobby']);
    const c = new Crowd(1, ROBOTS); c.fight(1); expect(phases(c)).toEqual(['fight']); expect(c.clients[0]!.crew.map((m) => m?.bot)).toEqual([false, true, true, true]);
  });
  it('takım değiştirir; yer yoksa kalır, dolu odaya beşinci giremez', () => {
    const c = new Crowd(1, HALKA); const a = c.enter(0); a.cross(1); c.run(0.2); expect(a.seat).toBe(1); a.cross(0); c.run(0.2); expect(a.seat).toBe(0);
    for (let i = 1; i < 4; i++) c.enter(i); a.cross(1); c.run(0.2); expect(sideOf(a.seat)).toBe(0); c.enter(4); expect(c.refused).toEqual(['full']);
  });
  it('düzeni yalnız kuran değiştirir, hazırlıklar düşer; sığmayan düzen kabul edilmez', () => {
    const c = new Crowd(1, { ...HALKA, people: 6 }); for (let i = 0; i < 5; i++) c.enter(i); const [a, b] = c.clients; b!.wear(b!.gear, true); c.run(0.1);
    b!.propose({ ...HALKA, kind: 'muhur' }); a!.propose({ ...HALKA, people: 4 }); c.run(0.2); expect(a!.plan).toMatchObject({ people: 6, kind: 'dovus' });
    a!.propose({ ...HALKA, people: 6, kind: 'muhur' }); c.run(0.2); expect(b!.plan.kind).toBe('muhur'); expect(b!.ready).toBe(false);
    c.part(4); c.part(2); a!.propose({ ...HALKA, people: 4 }); c.run(0.2); expect(a!.plan.people).toBe(4); expect(new Set([a!, b!, c.clients[3]!].map((x) => x.seat)).size).toBe(3); expect(a!.crew).toHaveLength(4);
  });
  it.each(ARENAS.flatMap((arena) => PEOPLE.map((people) => [arena, people] as const)))('%s, %s kişi: herkes açık yerde, takımından uzaklaşmadan doğar', (arena, people) => {
    const spots = Array.from({ length: people }, (_, s) => homeOf(arena, s, people)), field = FIELDS[arena], walls = wallsOf(arena);
    spots.forEach((p, i) => { expect(Math.hypot(p.x, p.z)).toBeLessThan(field.radius - 1); expect(walls.floor(p.x, p.z, 0)).toBeCloseTo(field.heightAt(p.x, p.z), 1); spots.forEach((q, j) => { if (j > i) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(1.8); }); expect(Math.sign(p.z)).toBe(sideOf(i) === 0 ? 1 : -1); });
  });
});

describe('takım odası: vuruş', () => {
  /** Dört kişi ortada: 0 ve 2 bir takım, 1 ve 3 öteki. */
  const near = (): Crowd => { const c = new Crowd(2, HALKA); c.fight(4); const walk = (t: number): void => { const mix = (i: number, to: Triple): void => { const h = homeOf('halka', c.clients[i]!.seat, 4); c.at[i] = [h.x + (to[0] - h.x) * t, 0, h.z + (to[2] - h.z) * t]; }; mix(0, [0, 0, 4]); mix(1, [0, 0, -4]); mix(2, [1.2, 0, -4]); mix(3, [-1.2, 0, -4]); }; for (let k = 1; k <= 20; k++) { walk(k / 20); c.run(0.05); } return c; };

  it('dost ateşi yoktur; rakibin canı bütün ekranlarda aynı iner, ikinci kurban azalan payla yanar', () => {
    const c = near(), [a] = c.clients, n = c.cast(0, 'staff-shot', [0, 0, -4]); c.run(0.2); for (const seat of [2, 1, 3]) a!.claim(n, seat, 1); c.run(1);
    const full = BLOWS['staff-shot']!.damage; for (const x of c.clients) expect(x.view.hp).toEqual([HEALTH, HEALTH - full, HEALTH, expect.closeTo(HEALTH - full * SPREAD, 0)]);
  });
  it('çemberin avını sunucu seçer ve herkese duyurur; uzaktaki rakibe yazılan vuruş sayılmaz', () => {
    const c = near(), told = vi.fn(); c.clients[1]!.events.cast = told; c.at[3] = [-1.2, 0, -4]; const n = c.cast(0, 'staff-fire', [-1.5, 0, -4]); c.run(0.2); expect(told.mock.calls[0]!.slice(0, 2)).toEqual([0, 3]);
    c.run(1.4); c.clients[0]!.claim(n, 3, 1); c.run(1); expect(c.clients[0]!.hp(3)).toBeLessThan(HEALTH);
    const far = new Crowd(3, HALKA); far.fight(4); const m = far.cast(0, 'staff-shot', [0, 0, 0]); far.run(0.2); far.clients[0]!.claim(m, 1, 1); far.run(1); expect(far.clients[0]!.hp(1)).toBe(HEALTH);
  });
  it('kaçınan vurulmaz', () => {
    const c = near(), dodged = vi.fn(); c.clients[0]!.events.dodged = dodged; const n = c.cast(0, 'staff-shot', [0, 0, -4]); c.run(0.15); c.clients[1]!.dodge(false); c.clients[0]!.claim(n, 1, 1); c.run(1); expect(dodged).toHaveBeenCalledWith(1, 0, n); expect(c.clients[0]!.hp(1)).toBe(HEALTH);
  });
  it('düşen bekler, kendi yakasında dolu canla doğar; eski yerinden gelen duruş alınmaz', () => {
    const c = near(), rise = vi.fn(), down = vi.fn(); Object.assign(c.clients[0]!.events, { rise, down }); let k = 0;
    while (c.clients[0]!.up(1) && k++ < 60) { const n = c.cast(0, 'staff-shot', [0, 0, -4]); c.run(0.2); c.clients[0]!.claim(n, 1, 1); c.run(0.3); }
    expect(down).toHaveBeenCalledWith(1, 0, RETURN.dovus); expect(c.clients[3]!.view.score).toEqual([1, 0]);
    c.run(RETURN.dovus); expect(rise).toHaveBeenCalledWith(1, RETURN.safe); expect(c.clients[0]!.hp(1)).toBe(HEALTH);
    const seen = (): Triple | undefined => c.clients[0]!.tracks[1]!.latest?.p; expect(seen()).toBeUndefined(); c.at[1] = undefined; c.run(0.3); expect(seen()![2]).toBeCloseTo(homeOf('halka', 1, 4).z, 1);
  });
});

describe('takım odası: gelen ve giden', () => {
  it('kopanın bedenini robot sürdürür; aynı anahtarla dönen koltuğunu geri alır', () => {
    const c = new Crowd(4, HALKA); c.fight(4); const [a, b] = c.clients; c.wires[1]!.b.close(); c.run(0.3); expect(a!.crew[1]).toMatchObject({ bot: true, name: '' }); expect(a!.view.phase).toBe('fight');
    expect(c.enter(4).inRoom).toBe(false); expect(c.refused).toEqual(['full']);
    c.enter(1); expect(b!.seat).toBe(1); expect(a!.crew[1]).toMatchObject({ bot: false, name: 'Kişi 1' }); expect(b!.up(1)).toBe(false); c.run(RETURN.late + 0.2); expect(b!.up(1)).toBe(true);
  });
  it('vedalaşanın yeri açılır, geç gelen eksik takımdan başlar; saklanan koltuk süresi dolunca açılır', () => {
    const c = new Crowd(5, HALKA); c.fight(4); c.part(1); const late = c.enter(4); expect(late.inRoom).toBe(true); expect(late.seat).toBe(1); expect(late.view.phase).toBe('fight');
    c.wires[2]!.b.close(); c.run(0.2); c.enter(5); expect(c.clients[5]!.inRoom).toBe(false); c.run(KEEP_SEAT + 0.5); c.enter(5); expect(c.clients[5]!.inRoom).toBe(true); expect(c.clients[5]!.seat).toBe(2);
  });
  it('insansız odada saat durur; dönen, kalan süreden sürdürür', () => {
    const c = new Crowd(6, { ...ROBOTS, kind: 'muhur' }); c.fight(1); const [a] = c.clients; c.run(5); const { left } = a!, score = [...a!.view.score]; c.wires[0]!.b.close(); c.run(20); c.enter(0, undefined, a!.code); expect(a!.view.phase).toBe('fight'); expect(Math.abs(a!.left - left)).toBeLessThan(1.5); expect(a!.view.score[0] + a!.view.score[1] - score[0]! - score[1]!).toBeLessThan(5);
  });
  it('oda sınırı dolunca yeni oda açılmaz, yer açılınca açılır', () => {
    const c = new Crowd(7, ROBOTS, 1); c.enter(0); const b = c.enter(1, undefined, ''); expect(b.inRoom).toBe(false); expect(c.refused).toEqual(['busy']); expect(c.hub.size.rooms).toBe(1);
    c.part(0); c.run(42); c.enter(1, undefined, ''); expect(b.inRoom).toBe(true);
  });
});

describe('kötü niyetli istemci', () => {
  it('uydurma vuruş, atış, yer ve takım sözleri odayı bozmaz; can ve skor sınırda kalır', () => {
    const c = new Crowd(8, { ...ROBOTS, kind: 'muhur' }), rng = createRng(3), ids = Object.keys(BLOWS); c.fight(2); const [a, b] = c.clients;
    c.run(20, () => {
      const seat = Math.floor(rng.next() * 6), n = Math.floor(rng.next() * 40), spot: Triple = [rng.range(-150, 150), rng.range(-5, 90), rng.range(-150, 150)];
      if (rng.next() < 0.5) b!.claim(n, seat, rng.range(0.01, 4)); if (rng.next() < 0.2) b!.cast({ id: ids[Math.floor(rng.next() * ids.length)]!, seed: 1, o: spot, a: spot, d: [0, 1, 0], pw: 4 }); if (rng.next() < 0.1) c.at[1] = spot; if (rng.next() < 0.2) b!.seen(seat, n, rng.range(0, 5)); if (rng.next() < 0.05) { b!.cross(rng.next() < 0.5 ? 0 : 1); b!.propose({ ...HALKA, people: 6 }); }
      for (let s = 0; s < 4; s++) { expect(a!.hp(s)).toBeGreaterThanOrEqual(0); expect(a!.hp(s)).toBeLessThanOrEqual(HEALTH); } expect(Math.max(...a!.view.score)).toBeLessThanOrEqual(100);
    });
    expect(b!.inRoom).toBe(true); expect(a!.plan.people).toBe(4); expect(b!.seat).toBe(1);
  });
  it('çemberin dışındaki ya da uçan beden puan aldırmaz', () => {
    const c = new Crowd(9, { ...HALKA, kind: 'muhur' }); c.fight(4); const h = homeOf('halka', 0, 4), a = c.clients[0]!; for (let k = 1; k <= 20; k++) { c.at[0] = [h.x * (1 - k / 20), 4, h.z * (1 - k / 20)]; c.run(0.05); } c.run(1.5); expect(a.view.hold).toBe(-1); expect(a.view.score).toEqual([0, 0]);
    c.at[0] = [0, 0, 0]; c.run(2); expect(a.view.hold).toBe(0); expect(a.view.score[0]).toBeGreaterThan(2);
  });
});

describe('robotlar', () => {
  it.each(ARENAS)('%s: iki tür de robotlarla sonuna dek oynanır, bedenler sahada kalır', (arena) => {
    for (const kind of ['dovus', 'muhur'] as const) {
      const c = new Crowd(11, { people: 6, kind, arena, robots: true }); c.fight(1); const [a] = c.clients; let out = 0, seen = 0;
      c.run(TEAM.fight + 2, () => { for (const t of a!.tracks) { const p = t.latest?.p; if (p) { seen++; if (Math.hypot(p[0], p[2]) > FIELDS[arena].radius) out++; } } });
      expect(a!.view.phase).toBe('done'); expect(out).toBe(0); expect(seen).toBeGreaterThan(1000); expect(a!.result!.rows).toHaveLength(6); expect(a!.view.score[0] + a!.view.score[1]).toBeGreaterThan(5);
      expect(a!.result!.rows.reduce((n, r) => n + r.dealt, 0)).toBeGreaterThan(300);
    }
  }, 60_000);
  it('büyüsünün gücü ekrandaki ustalıkla aynıdır', () => { expect(MIGHT).toBeCloseTo(mightOf(4), 6); });
  it('aynı tohum aynı maçı verir', () => {
    const play = (): string => { const c = new Crowd(12, { ...ROBOTS, people: 6 }); c.fight(1); c.run(60); return JSON.stringify([c.clients[0]!.view.score, c.clients[0]!.view.hp]); }; expect(play()).toBe(play());
  });
});

describe('iletiler', () => {
  const pose: Pose = { t: 99.5, p: [1.234, 0.5, -30.127], v: [6.8, -1, 0.004], r: [3.1, -0.2, 0], mode: 1, f: 9, act: 'sword_1', an: 41, load: 'fire', lt: 0.62 };
  it('yuvarlanan duruş santimetreye doğru döner', () => { const back = unpack(pack(3, pose, 100), 100); expect(back.t).toBeCloseTo(99.5, 3); back.p.forEach((v, i) => expect(v).toBeCloseTo(pose.p[i]!, 1)); expect(back).toMatchObject({ mode: 1, f: 9, act: 'sword_1', an: 41, load: 'fire', lt: 0.62 }); });
  it('bozuk, iri ve bilinmeyen ileti geçmez', () => {
    const stamp = { line: 1, seq: 1, epoch: 0 }, plan = { ...USUAL_PLAN, people: 5 };
    for (const bad of ['', '[]', '{"k":"side","side":2}', JSON.stringify({ k: 'plan', plan }), JSON.stringify({ k: 'plan', plan: { ...USUAL_PLAN, arena: 'gok' } }), JSON.stringify({ k: 'claim', n: 1, seat: 6, share: 1, t: 1 }), JSON.stringify({ k: 'claim', n: 1, seat: 1, share: -1, t: 1 }), JSON.stringify({ k: 'gear', pad: 'x'.repeat(MAX_BYTES) })]) expect(parseClient(bad)).toBeNull();
    for (const bad of [{ k: 'bodies', now: 1, b: [[0, 1, 2]] }, { k: 'bodies', now: 1, b: [pack(3, { ...pose, p: [1e6, 0, 0] }, 100)] }, { k: 'down', seat: 9, by: 0, back: 1 }, { k: 'yok' }]) expect(parseServer(JSON.stringify({ ...bad, ...stamp }))).toBeNull();
    expect(parseServer(JSON.stringify({ k: 'bodies', now: 100, b: [pack(3, pose, 100)], ...stamp }))).not.toBeNull();
  });
  it('en kalabalık paket sınıra sığar', () => { const member = { name: 'WWWWWWWWWWWW', gear: { weapon: 'sword', spare: 'staff', element: 'frost', outfit: 'gokcizer' }, ready: false, bot: false }; expect(JSON.stringify({ k: 'crew', plan: USUAL_PLAN, owner: 0, you: 0, seats: Array(6).fill(member) }).length + 40).toBeLessThan(MAX_REPLY); expect(JSON.stringify({ k: 'bodies', now: 12345.678, b: Array(5).fill(pack(3, { ...pose, act: 'plunge_start' }, 100)) }).length).toBeLessThan(MAX_REPLY); });
});
