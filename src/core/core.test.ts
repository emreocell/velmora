import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Combatant, Damage } from '../contracts';
import { ActionState } from './actions';
import { Bindings } from './bindings';
import { ScreenFx } from './cameraFx';
import { CombatField } from './combat';
import { createEvents } from './events';
import { Grid } from './grid';
import { KeyMapper } from './keys';
import { FixedClock, STEP } from './loop';
import { MarkLog } from './markLog';
import { AutoQuality } from './quality';
import { createRng } from './rng';
import { createSave } from './save';
import { Solids } from './solids';
import { HillTerrain } from './terrain';

const memoryStorage = (): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};
const draw = (n: number, r: { next(): number }): number[] => Array.from({ length: n }, () => r.next());

describe('üreteç', () => {
  it('aynı tohum aynı diziyi, başka tohum başka diziyi verir', () => {
    expect(draw(20, createRng(7))).toEqual(draw(20, createRng(7)));
    expect(draw(20, createRng(7))).not.toEqual(draw(20, createRng(8)));
  });
  it('alt üreteç ana üretecin kullanımından etkilenmez', () => {
    const a = createRng(3), b = createRng(3);
    draw(50, a);
    expect(draw(5, a.fork('ot'))).toEqual(draw(5, b.fork('ot')));
    expect(draw(5, a.fork('ot'))).not.toEqual(draw(5, a.fork('taş')));
  });
  it('0..1 aralığında ve dengelidir', () => {
    const values = draw(20000, createRng(1));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(values.reduce((s, v) => s + v, 0) / values.length).toBeCloseTo(0.5, 1);
  });
});

describe('sabit adım', () => {
  it.each([30, 60, 144])('%i Hz ekranda bir saniyede 60 adım atar', (hz) => {
    const clock = new FixedClock();
    let steps = 0;
    for (let i = 0; i < hz * 10; i++) clock.advance(1 / hz, () => { steps++; });
    expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
  });
  it('uzun donmada dünya en çok üç adım atlar', () => {
    let steps = 0;
    new FixedClock().advance(5, () => { steps++; });
    expect(steps).toBe(3);
  });
});

describe('girdi', () => {
  const setup = (): { state: ActionState; keys: KeyMapper } => { const state = new ActionState(); return { state, keys: new KeyMapper(state, new Bindings().actionOf) }; };
  it('tasarımdaki tuşları eylemlere bağlar', () => {
    const { state, keys } = setup();
    for (const [code, action] of [['Space', 'jump'], ['ShiftLeft', 'dash'], ['KeyC', 'descend'], ['Digit4', 'storm'], ['KeyQ', 'swap'], ['KeyR', 'seal'], ['Mouse2', 'aim']] as const) {
      expect(keys.change(code, true)).toBe(true);
      expect(state.pressed(action)).toBe(true);
    }
    expect(keys.change('KeyZ', true)).toBe(false);
  });
  it('aynı eylemin iki tuşundan biri bırakılınca sürer', () => {
    const { state, keys } = setup();
    keys.change('KeyW', true); keys.change('ArrowUp', true); keys.change('KeyW', false);
    expect(state.move.y).toBe(1);
    keys.change('ArrowUp', false);
    expect(state.move.y).toBe(0);
  });
  it('çapraz yürüyüş hızlanmaz, zıt tuşlar birbirini götürür', () => {
    const { state, keys } = setup();
    keys.change('KeyW', true); keys.change('KeyD', true);
    expect(Math.hypot(state.move.x, state.move.y)).toBeCloseTo(1);
    keys.change('KeyA', true);
    expect(state.move.x).toBe(0);
  });
  it('kare içindeki çok kısa basış kaybolmaz, kare sonunda silinir', () => {
    const { state, keys } = setup();
    keys.change('Space', true); keys.change('Space', false);
    expect([state.pressed('jump'), state.released('jump'), state.down('jump')]).toEqual([true, true, false]);
    state.endFrame();
    expect(state.pressed('jump')).toBe(false);
  });
  it('bir aygıt ötekinin tuşunu bırakamaz', () => {
    const { state, keys } = setup();
    keys.change('Space', true); state.set('pad', 'jump', true); state.releaseAll('pad');
    expect(state.down('jump')).toBe(true);
    keys.clear();
    expect(state.down('jump')).toBe(false);
  });
});

describe('kayıt', () => {
  it('yazılan dilim yeni oturumda aynen okunur', () => {
    const disk = memoryStorage(), save = createSave(disk);
    save.write('oyuncu', { x: 1.5, z: -3 });
    expect(save.flush()).toBe(true);
    expect(createSave(disk).read('oyuncu')).toEqual({ x: 1.5, z: -3 });
  });
  it('tek dilim yazılırken başka sekmenin ilerlemesi durur', () => {
    const disk = memoryStorage(), duel = createSave(disk), story = createSave(disk);
    story.write('hikaye', 7); story.flush(); duel.put('ayarlar', { mouse: 1 });
    expect([createSave(disk).read('hikaye'), createSave(disk).read('ayarlar')]).toEqual([7, { mouse: 1 }]);
  });
  it('bozuk, eski ya da dolu depolama oyunu düşürmez', () => {
    const disk = memoryStorage();
    disk.setItem('kayit', '{bozuk');
    expect(createSave(disk).read('oyuncu')).toBeNull();
    disk.setItem('kayit', JSON.stringify({ v: 0, slices: { oyuncu: 1 } }));
    expect(createSave(disk).read('oyuncu')).toBeNull();
    const full = createSave({ ...disk, setItem: () => { throw new Error('dolu'); } });
    full.write('a', 1);
    expect(full.flush()).toBe(false);
  });
  it('izler gidiş dönüşte korunur', () => {
    const log = new MarkLog();
    log.add({ kind: 'scorch', x: 10, z: -20, radius: 4, strength: 1, seed: 9 });
    log.add({ kind: 'cut', x: 0, z: 0, radius: 5, strength: 0.8, seed: 2, angle: 0.5 });
    const back = new MarkLog();
    back.restore(log.serialize());
    expect(back.list).toHaveLength(2);
    expect(back.serialize()).toBe(log.serialize());
    expect(back.sample(10, -20, 'scorch')).toBeCloseTo(1);
    back.restore('çöp');
    expect(back.list).toHaveLength(0);
  });
});

describe('izler', () => {
  it('yalnız kendi türünde ve alanında sayılır; kesik ince ve yönlüdür', () => {
    const log = new MarkLog();
    log.add({ kind: 'cut', x: 0, z: 0, radius: 6, strength: 1, seed: 1, angle: Math.PI / 2 });
    expect(log.sample(0, 3, 'cut')).toBeGreaterThan(0.9);
    expect(log.sample(3, 0, 'cut')).toBe(0);
    expect(log.sample(0, 0, 'frost')).toBe(0);
  });
});

describe('savaş alanı', () => {
  const unit = (id: string, team: Combatant['team'], x: number, z = 0): Combatant & { taken: number } => ({
    id, team, position: new Vector3(x, 0, z), radius: 0.5, height: 2, hp: 100, maxHp: 100, alive: true, taken: 0,
    hit(d: Damage) { this.taken += d.amount; },
  });
  it('yakındakini bulur, uzağı, ölüyü ve öteki takımı saymaz', () => {
    const field = new CombatField(), near = unit('a', 'enemy', 3), far = unit('b', 'enemy', 40), friend = unit('c', 'player', 1), dead = { ...unit('d', 'enemy', 1), alive: false };
    for (const u of [near, far, friend, dead]) field.register(u);
    expect(field.query(new Vector3(), 5, 'enemy', []).map((u) => u.id)).toEqual(['a']);
  });
  it('aynı beden bir kez sayılır, hücre ve kayıt sırası korunur', () => {
    const field = new CombatField(), out: Combatant[] = [], origin = new Vector3();
    const a = unit('a', 'player', 3), b = unit('b', 'player', -4), c = unit('c', 'player', 1, -2), d = unit('d', 'player', 1);
    for (const u of [a, b, c, d, a]) field.register(u);
    const ids = () => field.query(origin, 60, 'player', out).map(u => u.id);
    expect(ids()).toEqual(['b', 'c', 'a', 'd']);
    const leave = field.register(unit('e', 'player', 16));
    b.position.x = 5; field.refresh();
    expect(ids()).toEqual(['c', 'a', 'b', 'd', 'e']);
    leave(); expect(ids()).toEqual(['c', 'a', 'b', 'd']);
    d.position.y = 80; field.refresh(); expect(ids()).toEqual(['c', 'a', 'b']);
  });
  it('kaba aramayla aynı sonucu verir', () => {
    const field = new CombatField(), rng = createRng(5), all = Array.from({ length: 300 }, (_, i) => unit(`${i}`, 'enemy', rng.range(-60, 60), rng.range(-60, 60)));
    for (const u of all) field.register(u);
    const c = new Vector3(7, 0, -4), brute = all.filter((u) => u.position.distanceTo(c) <= 15.5).map((u) => u.id).sort();
    expect(field.query(c, 15, 'enemy', []).map((u) => u.id).sort()).toEqual(brute);
  });
  it('yer değiştireni izler, kaydı silineni unutur', () => {
    const field = new CombatField(), u = unit('a', 'enemy', 0), leave = field.register(u);
    u.position.x = 100;
    field.refresh();
    expect(field.query(new Vector3(100, 0, 0), 2, 'enemy', [])).toHaveLength(1);
    leave();
    expect(field.query(new Vector3(100, 0, 0), 2, 'enemy', [])).toHaveLength(0);
  });
  it('patlama kenara doğru azalır ve atanın takımını vurmaz', () => {
    const field = new CombatField(), near = unit('a', 'enemy', 1), edge = unit('b', 'enemy', 9), self = unit('c', 'player', 0);
    for (const u of [near, edge, self]) field.register(u);
    field.blast(new Vector3(), 10, { amount: 50, element: 'fire', weapon: 'staff', stagger: 1, source: 'player' });
    expect(near.taken).toBeGreaterThan(edge.taken);
    expect(edge.taken).toBeGreaterThan(15);
    expect(self.taken).toBe(0);
  });
});

describe('katı cisimler', () => {
  it('arena değişince son katıyla birlikte boş hücreyi de bırakır', () => {
    const grid = new Grid<string>(8);
    grid.insert('kapı', 0, 0, 2); grid.insert('duvar', 1, 1);
    grid.remove('kapı', 0, 0, 2);
    expect(grid.at(1, 1)).toEqual(['duvar']);
    expect(grid.at(-1, -1)).toBeUndefined();
    grid.remove('duvar', 1, 1); expect(grid.at(1, 1)).toBeUndefined();
  });
  it('dönük kutu dışarı iter, içeri doğru hızı siler, üstünde durulur', () => {
    const solids = new Solids();
    solids.add({ x: 0, z: 0, bottom: 0, top: 3, halfX: 4, halfZ: 1, yaw: Math.PI / 2 });
    const pos = new Vector3(0.9, 0, 2), vel = new Vector3(-5, 0, 1);
    expect(solids.pushOut(pos, vel, 0.3, 1.6)).toBe(true);
    expect(pos.x).toBeCloseTo(1.3);
    expect(vel.x).toBeCloseTo(0);
    expect(vel.z).toBeCloseTo(1);
    expect(solids.topAt(0, 3, 3)).toBe(3);
    expect(solids.topAt(3, 0, 3)).toBe(-Infinity);
    expect(solids.raycast(new Vector3(-10, 1, 0), new Vector3(1, 0, 0), 20, 0)).toBeCloseTo(9);
  });
});

describe('arazi', () => {
  const terrain = new HillTerrain(1);
  it('ışın yüzeyde durur', () => {
    const hit = terrain.raycast(new Vector3(10, 200, 5), new Vector3(0.3, -0.9, 0.2).normalize(), 600, new Vector3());
    expect(hit).not.toBeNull();
    expect(hit!.y).toBeCloseTo(terrain.heightAt(hit!.x, hit!.z), 0);
  });
  it('yükseklik süreklidir', () => {
    for (let i = 0; i < 400; i++) {
      const x = -300 + i * 1.37, z = 40 + i * 0.71;
      expect(Math.abs(terrain.heightAt(x, z) - terrain.heightAt(x + 0.01, z))).toBeLessThan(0.05);
    }
  });
});

describe('ekran etkileri', () => {
  it('ağır çekim gerçek sürede biter', () => {
    const fx = new ScreenFx();
    fx.slowmo(0.2, 1);
    fx.tick(0.1);
    expect(fx.timeScale).toBeCloseTo(0.2);
    for (let i = 0; i < 60; i++) fx.tick(STEP);
    expect(fx.timeScale).toBe(1);
  });
});

describe('otomatik kalite', () => {
  const run = (q: AutoQuality, ms: number, seconds: number): void => { for (let t = 0; t < seconds * 1000; t += ms) q.sample(ms); };
  it('yavaş makinede üç saniyede düzey düşer', () => {
    const q = new AutoQuality('high');
    run(q, 45, 4);
    expect(q.quality).toBe('low');
  });
  it('rahat makineye dokunmaz', () => {
    const q = new AutoQuality('high');
    run(q, 16.7, 30);
    expect([q.quality, q.scale]).toEqual(['high', 1]);
  });
  it('sonradan ağırlaşınca yalnız çözünürlük kademeyle iner', () => {
    const q = new AutoQuality('high');
    run(q, 16.7, 5);
    run(q, 24, 4);
    expect(q.quality).toBe('high');
    expect(q.scale).toBeLessThan(1);
    expect(q.scale).toBeGreaterThanOrEqual(0.5);
  });
});

describe('olaylar', () => {
  it('hatalı dinleyici ötekileri susturmaz, abonelik bırakılabilir', () => {
    const bus = createEvents(), seen: boolean[] = [], quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    bus.on('player:fly', () => { throw new Error('bozuk'); });
    const off = bus.on('player:fly', (e) => seen.push(e.on));
    bus.emit('player:fly', { on: true });
    off();
    bus.emit('player:fly', { on: false });
    expect(seen).toEqual([true]);
    quiet.mockRestore();
  });
});
