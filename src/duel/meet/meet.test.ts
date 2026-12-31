import { afterEach, describe, expect, it } from 'vitest';
import { stubCanvas } from '../../combat/testkit';
import type { Person } from './world.testkit';
import { World } from './world.testkit';

const worlds: World[] = [];
const world = (): World => { const w = new World(); worlds.push(w); return w; };
afterEach(() => { for (const w of worlds.splice(0)) for (const p of w.people) { p.session.leave(); p.meet.salon.close(); } });
const inRoom = (p: Person): boolean => p.session.client.rival?.present === true && !p.meet.away;

describe('rakip bul', () => {
  it('iki kişi eşleşir, adlarını görür, her zamanki kurallarla odada buluşur', async () => {
    const w = world(), a = w.add('Ada'), b = w.add('Deniz'); await w.run(0.5); expect(a.meet.shut).toBeNull();
    a.meet.find(); await w.run(3); expect([a.meet.page, a.meet.hunt.state]).toEqual(['find', 'wait']); expect(a.meet.hunt.seconds).toBeGreaterThan(2.5);
    b.meet.find(); await w.until(() => inRoom(a) && inRoom(b)); expect([a.meet.kind, b.meet.kind]).toEqual(['found', 'found']); expect([a.session.client.rival!.name, b.session.client.rival!.name]).toEqual(['Deniz', 'Ada']);
    expect([a.rings, b.rings]).toEqual([1, 1]); expect(w.hall.hall.state.pairs).toEqual([]);
  });
  it('ısınan oyuncuya üç saniye haber verilir, robot maçı bırakılır', async () => {
    stubCanvas(); const w = world(), a = w.add('Ada'), b = w.add('Deniz'); await w.run(0.5); a.meet.find(); await w.run(0.2); a.meet.hunt.warm(); expect(a.meet.away).toBe(true);
    await w.until(() => a.session.client.view.phase === 'count'); expect([a.meet.away, a.session.practice]).toEqual([false, true]);
    b.meet.find(); await w.run(1); expect(a.meet.hunt.state).toBe('called'); expect(a.session.practice).toBe(true); expect(a.meet.hunt.left).toBeGreaterThan(1.5);
    await w.until(() => inRoom(a) && inRoom(b)); expect(a.session.practice).toBe(false);
  });
  it('vazgeçen rakibin yerine beklenir; hat kurulamazsa arama durur ve öteki sıraya döner', async () => {
    const w = world(), a = w.add('Ada'), b = w.add('Deniz'); await w.run(0.5); w.blocked = true; a.meet.find(); await w.run(0.2); b.meet.find();
    await w.until(() => b.meet.hunt.state === 'off' || a.meet.hunt.state === 'off'); const [failed, other] = a.meet.hunt.state === 'off' ? [a, b] : [b, a];
    expect(failed.meet.hunt.trouble).toBe('peer-connect-failed'); await w.run(0.5); expect(other.meet.hunt.state).toBe('wait'); expect(other.session.client.code).toBe('');
    w.blocked = false; other.meet.back(); expect([other.meet.page, other.meet.salon.view.find]).toEqual(['entry', null]);
  });
  it('odayı açan ayrılınca konuk hemen öğrenir ve yeniden arayabilir', async () => {
    const w = world(), a = w.add('Ada'), b = w.add('Deniz'); await w.run(0.5); a.meet.find(); b.meet.find(); await w.until(() => inRoom(a) && inRoom(b));
    const host = a.session.hosting ? a : b, guest = host === a ? b : a; host.meet.leave(); await w.run(0.5);
    expect([guest.meet.page, guest.meet.hunt.state, guest.meet.hunt.trouble]).toEqual(['find', 'off', 'closed']); expect(host.meet.page).toBe('entry');
  });
  it('uyarı bir kez sorulur', async () => {
    const w = world(), a = w.add('Ada'); a.vowed = false; await w.run(0.5); a.meet.find(); expect([a.meet.page, a.meet.hunt.state]).toEqual(['vow', 'off']); a.meet.back(); expect(a.meet.page).toBe('entry');
    a.meet.find(); a.meet.agree(); expect([a.meet.page, a.meet.hunt.state]).toEqual(['find', 'wait']); a.meet.back(); a.meet.find(); expect(a.meet.page).toBe('find');
  });
  it('salon kapalıyken yollar kapalıdır, kodla oda çalışır', async () => {
    const w = world(); w.hall.up = false; const a = w.add('Ada'), b = w.add('Deniz'); await w.run(0.5); expect(a.meet.shut).toBe('off');
    a.meet.open(a.session.client.terms); await w.run(0.3); b.meet.enter(a.session.client.code); await w.until(() => inRoom(a) && inRoom(b)); expect(a.meet.kind).toBe('friend');
  });
});

describe('açık odalar', () => {
  const listed = async (w: World, password = ''): Promise<[Person, Person]> => {
    const a = w.add('Ada'), b = w.add('Deniz'); await w.run(0.5); a.meet.open({ arena: 'halka', arms: 1, fly: false, life: 2, wins: 1 }); await w.run(0.3); expect(b.meet.salon.view.rooms).toEqual([]);
    a.meet.shelf.show(true, password); await w.run(1.5); b.meet.rooms(); return [a, b];
  };
  it('listeye konan odaya kod yazmadan girilir; dolan oda listeden düşer', async () => {
    const w = world(), [a, b] = await listed(w), [room] = b.meet.salon.view.rooms; expect([room!.name, room!.locked, room!.terms.arms]).toEqual(['Ada', false, 1]);
    void b.meet.shelf.join(room!.id); await w.until(() => inRoom(a) && inRoom(b)); expect(b.meet.kind).toBe('friend'); expect(b.meet.shelf.picked).toBeNull();
    await w.run(1.5); expect(b.meet.salon.view.rooms).toEqual([]); b.meet.leave(); await w.run(1.5); expect(b.meet.page).toBe('rooms'); expect(b.meet.salon.view.rooms).toHaveLength(1);
    a.meet.leave(); await w.run(1.5); expect(b.meet.salon.view.rooms).toEqual([]);
  });
  it('şifre yanlışsa satırda kalınır, çok yanlışta beklenir, doğrusu odaya götürür', async () => {
    const w = world(), [a, b] = await listed(w, 'fener'), { id, locked } = b.meet.salon.view.rooms[0]!, state = (): string | undefined => b.meet.shelf.picked?.state; expect(locked).toBe(true);
    void b.meet.shelf.join(id, 'yok'); await w.run(0.3); expect(state()).toBe('password');
    for (let i = 0; i < 8 && state() !== 'wait'; i++) { void b.meet.shelf.join(id, 'yok'); await w.run(0.3); } expect(state()).toBe('wait'); expect(b.meet.shelf.waitLeft).toBeGreaterThan(3);
    await w.until(() => state() === 'open', 90); void b.meet.shelf.join(id, 'fener'); await w.until(() => inRoom(a) && inRoom(b));
  });
  it('kapanan odanın satırı nedenini söyler', async () => {
    const w = world(), [a, b] = await listed(w), { id } = b.meet.salon.view.rooms[0]!; a.meet.leave(); await w.run(0.1); void b.meet.shelf.join(id); await w.run(0.5); expect(b.meet.shelf.picked?.state).toBe('gone'); expect(b.meet.page).toBe('rooms');
  });
});
