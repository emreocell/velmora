/** Her arenanın ortak sözü: yarım dönüşte aynıdır, doğuş boştur, siperin arkasına iki yandan varılır, hakem duvarın ardını saymaz. */
import { describe, expect, it } from 'vitest';
import { Judge } from '../judge';
import { MODES, readGear, type Cast, type Pose, type Triple } from '../protocol';
import { HEALTH } from '../balance';
import { MATCH, Match, SEATS } from '../rules';
import { ARENAS, USUAL, alwaysFlies, readTerms } from '../terms';
import { FIELDS } from './fields';
import { Guide } from './guide';
import { refuge } from './isles';
import { EYE, wallsOf } from './walls';

const BODY = 0.6;
const pose = (t: number, p: Triple): Pose => ({ t, p, v: [0, 0, 0], r: [0, 0, 0], mode: MODES.indexOf('ground'), f: 0, act: '', an: 0, load: '', lt: 0 });

describe.each(ARENAS)('%s', (id) => {
  const field = FIELDS[id], walls = wallsOf(id);
  it('iki oyuncu aynı sahayı görür', () => {
    for (let x = -field.radius; x <= field.radius; x += 1.7) for (let z = -field.radius; z <= field.radius; z += 1.7) expect(field.heightAt(-x, -z)).toBeCloseTo(field.heightAt(x, z), 5);
    for (const s of field.solids) expect(field.solids.some((o) => Math.hypot(o.x + s.x, o.z + s.z) < 1e-6 && Math.abs(o.top - s.top) < 1e-6)).toBe(true);
  });
  it('doğuş ve hazırlık yeri sahanın içinde ve boştur', () => {
    for (const spot of [field.spawn, field.meet]) for (const seat of SEATS) {
      const { x, z } = spot(seat), y = walls.floor(x, z, Infinity); expect(Math.hypot(x, z)).toBeLessThan(field.radius - 1);
      for (let a = 0; a < 8; a++) expect(walls.floor(x + Math.cos(a) * BODY, z + Math.sin(a) * BODY, Infinity)).toBeCloseTo(y, 0);
    }
  });
});

describe('siper', () => {
  const field = FIELDS.avlu, walls = wallsOf('avlu'), guide = new Guide(field);
  it('her birinin dibine en az iki ayrı yönden yürünür', () => {
    for (const s of field.solids.filter((o) => o.bottom < 0)) {
      const reach = (s.radius ?? Math.hypot(s.halfX!, s.halfZ!)) + 1.2; let open = 0;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, x = s.x + Math.cos(a) * reach, z = s.z + Math.sin(a) * reach; if (Math.hypot(x, z) < field.radius - 0.5 && guide.free([x, field.heightAt(x, z), z], a, 1.5)) open++; }
      expect(open, `${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBeGreaterThanOrEqual(3);
    }
  });
  const wall = field.solids.find((s) => s.top > 2 && s.halfX === 1)!, side = (off: number): Triple => { const c = Math.cos(wall.yaw!), s = Math.sin(wall.yaw!); return [wall.x + s * off, 0, wall.z + c * off]; };
  const verdict = (id: string, at: number, foeAt: Triple, before: Triple = foeAt): number => {
    const me = side(4), a = new Judge(readGear({ weapon: 'bow' }), { ...USUAL, arena: 'avlu' }), b = new Judge(readGear({}), { ...USUAL, arena: 'avlu' }); for (const j of [a, b]) j.begin(0, true);
    a.place(pose(1, me), 1); for (let t = 0; t <= 20; t++) b.place(pose(1 + t * 0.05, t * 0.05 < 0.2 ? before : foeAt), 1 + t * 0.05);
    const c: Cast = { n: 1, id, seed: 1, o: me, a: [foeAt[0], 1, foeAt[2]], d: [0, 0, 1], pw: 1, t: 1 }; expect(a.cast(c, 1)).not.toBeNull(); return a.claim(1, 1, 1 + at, b, 1 + at);
  };
  it('duvarın ardındaki vurulmaz, açıktaki vurulur, az önce açıkta olan payı kadar vurulur', () => {
    expect(walls.sees([side(4)[0], EYE, side(4)[2]], side(-2))).toBe(false); expect(verdict('bow-pierce', 0.6, side(-2))).toBe(0); expect(verdict('bow-pierce', 0.6, side(1.5))).toBeGreaterThan(0);
    const open = side(1.5); expect(verdict('bow-pierce', 0.3, side(-2), open)).toBeGreaterThan(0); expect(verdict('bow-pierce', 0.9, side(-2), open)).toBe(0);
  });
});

describe('gök', () => {
  const { sky } = FIELDS.gok, terms = readTerms({ arena: 'gok', fly: false }), fresh = (): Judge => { const j = new Judge(readGear({}), terms); j.begin(0, true); return j; };
  it('uçuş yalnız adaların arasında kapatılamaz', () => {
    expect(terms.fly).toBe(true); for (const arena of ARENAS) { expect(alwaysFlies(arena)).toBe(FIELDS[arena].sky !== undefined); expect(readTerms({ arena, fly: false }).fly).toBe(alwaysFlies(arena)); }
  });
  it('buluta düşen bir kez sayılır, üstünde uçan sayılmaz', () => {
    const j = fresh(), low = sky!.cloud - 1, ride = { ...pose(1, [20, low, 20]), mode: MODES.indexOf('ride') }; j.place(ride, 1); expect(j.fell()).toBe(false);
    j.place(pose(1.1, [20, low, 20]), 1.1); expect(j.fell()).toBe(true); j.place(pose(1.2, [20, low, 20]), 1.2); expect(j.fell()).toBe(false); j.place(pose(6, [20, low, 20]), 6); expect(j.fell()).toBe(true);
  });
  it('düşmek can yakar ama öldürmez', () => {
    const m = new Match(); m.start(0, terms); m.tick(MATCH.count); expect(m.tumble(0)).toEqual({ damage: MATCH.fallCost, hp: HEALTH - MATCH.fallCost });
    for (let k = 0; k < 40; k++) m.tumble(0); expect(m.fighters[0].hp).toBe(MATCH.least); expect(m.tumble(0)).toBeNull();
  });
  it('bulut düşeni nereden olursa olsun bir adanın üstüne bırakır', () => {
    const { radius } = FIELDS.gok, walls = wallsOf('gok'); for (let k = 0; k < 200; k++) { const a = k * 2.4, r = radius * Math.sqrt(k / 200), p = refuge(sky!, Math.cos(a) * r, Math.sin(a) * r); expect(walls.floor(p.x, p.z, Infinity)).toBeGreaterThan(sky!.cloud + 5); expect(p.y).toBeGreaterThan(sky!.cloud + 5); }
  });
});
