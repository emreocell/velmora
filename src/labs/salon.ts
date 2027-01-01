/** Düellonun salon ekranları, gerçek uygulamayla. Salon, hakem ve öteki oyuncular bellektedir.
 *  `&ekran=<sahne>`; sahneler `scenes` içindedir ve sayfa yenilenmeden `__salon.scene(ad, { en, big, calm })` ile değişir. */
import type { PerspectiveCamera } from 'three';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { advance, draw, full, ranking } from '../salon/bracket';
import { GAMES, type GameId } from '../salon/protocol';
import { HEALTH } from '../duel/balance';
import { DuelApp } from '../duel/app';
import { World, type Person } from '../duel/meet/world.testkit';
import { DUEL } from '../duel/ui/front';
import { forgetful, openBlind } from '../duel/open';
import type { Gear } from '../duel/protocol';
import { USUAL, type Terms } from '../duel/terms';

const ME: Gear = { weapon: 'staff', spare: 'bow', element: 'storm', outfit: 'gokcizer' };
const NAMES = ['Deniz', 'Kuzey Yılmaz', 'Mavi', 'Poyraz', 'Elif Naz', 'Toprak', 'Ozan'], HARD: Terms = { arena: 'avlu', arms: 1, fly: false, life: 2, wins: 1 }, LONG: Terms = { arena: 'gok', arms: 2, fly: true, life: 1.5, wins: 3 };
const LIMIT = 60 * 60;

const lab: Lab = {
  duration: 60,
  async start({ ctx, query }) {
    const world = new World(), host = document.querySelector<HTMLElement>('#app') ?? document.body, kept = forgetful();
    kept.write('kisi', { name: 'Ada', gear: ME, terms: USUAL }); kept.write('ayarlar', { lang: 'tr', quality: ctx.quality, music: 0, effects: 0, ambience: 0, mouse: 0.5, shake: true, reducedMotion: false });
    const app = await DuelApp.open({ renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera as PerspectiveCamera, host, save: forgetful(), kept, touch: false, hall: world.hall.dial, wiring: { server: '', clock: () => world.now, peers: async () => ({ connect: world.connect }), rng: world.rng.fork('ben'), rival: (client, clock) => openBlind({ client, clock }) } });
    const { meet, session, model: { settings } } = app, { salon } = meet, click = (key: string): void => { document.querySelector<HTMLElement>(`.page:not([hidden]) [data-key="${key}"]`)?.click(); };
    const run = async (seconds: number): Promise<void> => { for (let left = seconds; left > 0; left -= 1 / 15) await world.run(1 / 15, () => app.advance(1 / 30)); };
    const until = async (done: () => boolean): Promise<void> => { for (let i = 0; i < LIMIT && !done(); i++) await run(1 / 15); };
    const people = async (n: number): Promise<Person[]> => { const all = NAMES.slice(0, n).map((name) => world.add(name)); await run(0.3); return all; };

    /** Her sahne boş salonla başlar. */
    const clear = async (want: string): Promise<void> => {
      for (const p of world.people.splice(0)) { p.session.leave(); p.meet.salon.close(); }
      for (const k of ['step', 'shows']) delete (meet.tour as unknown as Record<string, unknown>)[k]; if (salon.view.cup) { salon.connect(); await run(0.3); meet.quitCup(); await run(0.2); } meet.hunt.stop(); for (const k of ['open', 'enter']) delete (session as unknown as Record<string, unknown>)[k]; session.leave(); session.stage = null; meet.page = 'entry'; world.blocked = false;
      kept.write('yabanci', want !== 'onay'); salon.close(); world.hall.up = want !== 'kapali'; salon.connect(); await run(0.6);
    };
    const scenes: Record<string, () => Promise<void> | void> = {
      giris: () => shelves(), kapali: () => {}, onay: () => meet.find(),
      ara: async () => { meet.find(); await run(1); (meet.hunt as unknown as { since: number }).since -= 82; },
      isin: async () => { meet.find(); await run(0.5); meet.hunt.warm(); await until(() => session.client.view.phase === 'fight'); await run(1); },
      cagri: async () => { await scenes.isin!(); (await people(1))[0]!.meet.find(); await run(0.6); },
      bagla: async () => { const [a] = await people(1); a!.meet.find(); await run(0.3); Object.assign(session, { askedAt: Infinity, enter: () => { session.waiting = true; session.stage = 'hat-kuruluyor'; }, open: () => { session.waiting = true; } }); meet.find(); await run(1); },
      durdu: async () => { world.blocked = true; const [a] = await people(1); a!.meet.find(); await run(0.3); meet.find(); await run(1); },
      eslesti: async () => { const [a] = await people(1); meet.find(); await run(0.3); a!.meet.find(); await until(() => session.client.rival !== null); },
      ayrildi: async () => { await scenes.eslesti!(); await run(0.5); world.people[0]!.meet.leave(); },
      odalar: async () => { await shelves(); meet.rooms(); await run(0.3); click(`room-${salon.view.rooms[1]!.id}`); },
      yanlis: async () => { await scenes.odalar!(); await run(0.3); meet.shelf.join(salon.view.rooms[1]!.id, 'yok'); },
      bekle: async () => { await scenes.odalar!(); const { id } = salon.view.rooms[1]!; for (let i = 0; i < 6; i++) { void meet.shelf.join(id, `yok${i}`); await run(0.3); } },
      bos: () => meet.rooms(),
      oda: async () => { meet.open(USUAL); await run(0.8); click('share-on'); },
      kilit: async () => { await scenes.oda!(); await run(0.3); meet.shelf.show(true, 'fener'); document.querySelector<HTMLInputElement>('[data-key="secret"]')!.value = 'fener'; },
      turnuva: async () => { await cups(); meet.cups(); },
      turnuvasiz: () => meet.cups(),
      kur: async () => { meet.cups(); await run(0.3); click('make'); await run(0.2); click('access-lock'); },
      koltuk: async () => { meet.setUp(USUAL, 'open', ''); await run(0.4); const all = await people(2); for (const p of all) p.meet.join({ code: salon.view.cup!.code }); await run(0.4); all[0]!.meet.salon.ready(true); },
      dolu: async () => { await seated(); await run(0.4); salon.ready(true); },
      sira: async () => { await seated(); await run(0.4); salon.ready(true); await until(() => session.client.rival !== null); },
      kura: async () => { await seated(); await run(0.6); salon.ready(true); await run(0.2); for (const p of world.people) p.meet.salon.ready(true); },
      agac: () => fake(4, []), yari: () => fake(4, ['s0']), final: () => fake(4, ['s0', 's1']), son: () => fake(4, ['s0', 's1', 't', 'f']),
      uc: () => fake(3, [], 1), ucfinal: () => fake(3, ['s0']), ucson: () => fake(3, ['s0', 'f']),
      bes: () => fake(5, []), alti: () => fake(6, ['q0']), yedi: () => fake(7, ['q0', 'q1']), sekiz: () => fake(8, []), sekizizle: () => fake(8, ['q0']), sekizyari: () => fake(8, ['q0', 'q1', 'q2', 'q3', 's0']), sekizson: () => fake(8, ['q0', 'q1', 'q2', 'q3', 's0', 's1', 't', 'f']),
      koltuk8: async () => { await seated(7); await run(0.4); }, kura8: async () => { await seated(8); await run(0.4); salon.ready(true); await until(() => meet.tour.drawing > 0 && meet.tour.drawing < 100); await run(1); },
      izle: async () => { await seated(3); await run(0.4); salon.ready(true); for (let i = 0; i < LIMIT && !meet.tour.shows.length; i++) { if (session.client.rival && session.client.view.phase === 'lobby') meet.leave(); for (const p of world.people) if (p.session.client.rival && !p.session.client.ready) p.session.wear(p.session.client.gear, true); await run(1 / 15); } meet.tour.watch(meet.tour.shows[0]!.id); for (let i = 0; i < LIMIT && session.client.view.phase !== 'fight'; i++) { for (const p of world.people) if (p.session.client.rival && !p.session.client.ready) p.session.wear(p.session.client.gear, true); await run(1 / 15); } while (!app.bout!.ring?.first.body) await new Promise((r) => { setTimeout(r, 50); }); await run(2); },
      ortakura: async () => { await scenes.kura!(); await until(() => meet.tour.drawing > 0 && meet.tour.drawing < 100); await run(1); },
      sonuc: async () => { await scenes.sira!(); for (const s of [session, ...world.people.map((p) => p.session)]) if (s.client.rival) s.wear(s.client.gear, true); await until(() => session.client.view.phase === 'fight'); world.people.find((p) => p.session.client.rival?.name === 'Ada')!.meet.leave(); await until(() => app.model.screen === DUEL.end); },
      sonagac: async () => { await fake(4, ['s0', 's1', 't', 'f']); await run(1.4); click('tree'); },
    };
    const cups = async (): Promise<void> => { const all = await people(2); all.forEach((p, i) => p.meet.setUp([USUAL, HARD][i]!, i ? 'lock' : 'open', 'gizli')); await run(1.2); };
    const seated = async (n = 4): Promise<void> => { meet.setUp(USUAL, 'open', ''); await run(0.4); for (const p of await people(n - 1)) p.meet.join({ code: salon.view.cup!.code }); await run(0.4); for (const p of world.people) p.meet.salon.ready(true); };
    /** Ağacın hâlleri doğrudan yazılır; maçları beklemek gerekmez. `won` biten maçlar, `shift` benim kuradaki yerim. */
    const fake = async (n: number, won: readonly GameId[], shift = 0): Promise<void> => {
      await seated(n); await run(0.4); salon.ready(true); await until(() => salon.view.cup?.phase === 'on'); for (const p of world.people.splice(0)) p.meet.salon.close(); const cup = structuredClone(salon.view.cup!); salon.close(); meet.tour.step = () => {};
      const tree = draw(() => 0.999, n), live = (Object.keys(tree) as GameId[]).filter((id) => !won.includes(id)), at = (p: number): number => (p < 0 ? p : (p + shift) % n); for (const p of cup.players) p.here = true;
      for (const id of won) { tree[id]!.winner = id === 's1' ? 1 : 0; advance(tree); }
      const order = ranking(tree); cup.games = GAMES.filter((id) => tree[id]).map((id) => { const { seats, winner } = tree[id]!; return { id, seats: [at(seats[0]), at(seats[1])], winner: winner === null ? null : at(seats[winner]), try: 0, code: full(tree[id]!) ? 'KQ7P2M' : '' }; }); cup.ranking = order && order.map(at); cup.phase = order ? 'done' : 'on';
      const scores: typeof salon.view.scores = {}; live.forEach((game, i) => { if (full(tree[game]!)) scores[game] = { game, wins: i % 2 ? [0, 1] : [1, 0], hp: [HEALTH * (0.8 - i * 0.13), HEALTH * (0.35 + i * 0.1)] }; });
      meet.tour.drawnAt = -Infinity; meet.tour.looks[cup.ranking?.[0] ?? 2] = { ...ME, weapon: 'bow', element: 'wind', outfit: 'cirak' }; const mine = cup.games.find((g) => g.winner === null && g.seats.includes(0) && !g.seats.includes(-1));
      meet.tour.duty = mine ? { key: 'f0', state: 'going', at: 0, ending: 'played', match: { game: mine.id, try: 0, side: 0, foe: 'Kuzey Yılmaz', code: '', terms: USUAL } } : null;
      Object.assign(salon, { view: { ...salon.view, status: 'on', cup, match: null, scores } }); if (mine) Object.defineProperty(meet.tour, 'shows', { configurable: true, get: () => [] });
    };
    const shelves = async (): Promise<void> => { const all = await people(3); all.forEach((p, i) => p.meet.open([USUAL, HARD, LONG][i])); await run(0.5); all.forEach((p, i) => p.meet.shelf.show(true, i === 1 ? 'gizli' : '')); await run(1); };
    const scene = async (want: string, o: { en?: boolean; big?: boolean; calm?: boolean } = {}): Promise<void> => {
      Object.assign(settings, { lang: o.en ? 'en' : 'tr', textSize: o.big ? 'large' : 'normal', reducedMotion: !!o.calm }); app.ui.apply(); app.ui.root.classList.toggle('big', !!o.big); app.model.actions.settings(settings);
      await clear(want); await scenes[want]!(); if (want !== 'ortakura') await run(1.6);
    };
    Object.assign(window, { __salon: { scene, scenes, app, world, click, run } }); await scene(query.get('ekran') ?? 'giris');

    const still = query.has('dur'); let done = 0;
    return { reset() { done = 0; }, update: (dt, time) => { if (!still || dt === STEP) for (; done < time - STEP / 2; done += STEP) { world.now += STEP; app.advance(STEP); } }, render: () => app.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
