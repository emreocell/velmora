/** Birlikte'nin gerçek uygulaması, betikle. `&ekran=giris|oda|hazirlik|sayim|dovus|dusen|kaldir|dustum|izle|yatis|sonuc|kayip|menu|robot`; `&kisi=2..4`, `&tur=frost-stag|stone-sentinel|cliff-crane|root-mother|last-guardian-storm`, `&konuk=1` odayı öteki kurar, `&dil=en`.
 *  Sayfa açıkken `__birlikte.go('sayim')` başka duruma geçirir. Ağ yoktur: hatlar bellektedir, arkadaşlar aynı sayfada görünmeden oynayan robotlardır. `&bas=8` dövüşün bu kadar sonrasından başlar, `&olc=1` CPU süresini yazar, `&dokun=1` dokunmatik gösterge. */
import type { PerspectiveCamera } from 'three';
import { CoopApp } from '../birlikte/app';
import { Bot } from '../birlikte/bot';
import { CoopClient } from '../birlikte/client';
import { COOP } from '../birlikte/ui/front';
import { KINDS, type ClientMsg, type Kind } from '../birlikte/protocol';
import { openBlind, type Table } from '../birlikte/open';
import { house } from '../birlikte/room';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { createRng } from '../core/rng';
import { forgetful } from '../duel/open';
import { realPlaces } from '../game/places';
import { Host } from '../net/host';
import { Gate } from '../net/hub';
import { MemoryWire } from '../net/memory';
import type { PeerLink } from '../net/queue';

const NAMES = ['Ada', 'Deniz', 'Rüzgâr', 'Ege'] as const, GEARS = [{ weapon: 'staff', outfit: 'gokcizer' }, { weapon: 'sword', outfit: 'cirak' }, { weapon: 'bow', outfit: 'gokcizer' }, { weapon: 'staff', outfit: 'cirak' }] as const;
const WEATHER = { delay: 0.04, jitter: 0.01, loss: 0.01 }, LIMIT = 60 * 60 * 4, SETTLE = 90;
/** Bir vuruşta yıkan darbe. */
const FATAL = 9999;

const lab: Lab = {
  duration: 30,
  async start({ ctx, query }) {
    const crew = Math.min(4, Math.max(1, Number(query.get('kisi') ?? 2))), kind = (KINDS.find((k) => k === query.get('tur')) ?? KINDS[0]) as Kind, guest = query.has('konuk'), rng = createRng(Number(query.get('tohum') ?? 1));
    let now = 50; const clock = (): number => now, wires: MemoryWire[] = [], wire = (): MemoryWire => { const w = new MemoryWire(() => rng.next(), WEATHER); w.now = now; wires.push(w); return w; };
    let knock: ((link: PeerLink) => void) | null = null, far: Host<ClientMsg> | null = null;
    const connect = (code: string, join: (link: PeerLink) => void): (() => void) => { if (far) { const w = wire(); far.accept(w.b as unknown as PeerLink, code); join(w.a as unknown as PeerLink); } else knock = join; return () => { knock = null; }; };
    const kept = forgetful(); kept.write('kisi', { name: 'Ada', gear: GEARS[0], kind }); kept.write('ayarlar', { lang: query.get('dil') === 'en' ? 'en' : 'tr', quality: ctx.quality, music: 0, effects: 0, ambience: 0, mouse: 0.5, shake: true, reducedMotion: false });
    const host = document.querySelector<HTMLElement>('#app') ?? document.body;
    const app = await CoopApp.open({ renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera as PerspectiveCamera, host, save: forgetful(), kept, touch: query.has('dokun'), wire: { server: '', clock, peers: () => Promise.resolve({ connect } as unknown as typeof import('../net/peer')), rng } });
    const { session, session: { client } } = app, bout = app.bout!, tables: Table[] = [], bots: Bot[] = [], self = new Bot({ game: app.game, player: app.player, bout }, rng.fork('ben')); let plays = true, spent = 0, frames = 0;
    const frame = (dt: number): void => { now += dt; for (const w of wires) w.advance(now); far?.step(); if (plays) self.step(dt); for (const [i, t] of tables.entries()) { bots[i]!.step(dt); t.game.advance(dt); } const from = performance.now(); app.advance(dt); spent += performance.now() - from; frames++; };
    const run = (n: number): void => { for (let i = 0; i < n; i++) frame(STEP); }, until = (done: () => boolean, most = LIMIT): void => { for (let i = 0; i < most && !done(); i++) frame(STEP); };
    // Model ve bağlantı sözleri gerçek zamanda çözülür; arada sayfa nefes alır.
    const wait = async (done: () => boolean): Promise<void> => { for (let i = 0; i < 1500 && !done(); i++) { frame(STEP); await new Promise((r) => { setTimeout(r, 4); }); } };
    const friend = async (i: number): Promise<void> => {
      const mate = new CoopClient(); mate.gear = { ...GEARS[i]! }; const t = await openBlind({ client: mate, clock, terrain: app.game.ctx.terrain, places: realPlaces, seed: 7 + i, hosting: () => guest && tables[0] === t, loadModel: app.game.ctx.loadModel }); tables.push(t); bots.push(new Bot(t, rng.fork(`robot${i}`)));
      if (guest && i === 1) { far = new Host(new Gate(() => rng.next(), clock, house(t.bout.keeper, kind)), clock, 3); far.local.now = now; mate.join(far.local.a, '', NAMES[i]!, now); return; }
      const w = wire(); if (far) far.accept(w.b as unknown as PeerLink, tables[0]!.bout.client.code); else knock!(w.b as unknown as PeerLink); mate.join(w.a, guest ? tables[0]!.bout.client.code : client.code, NAMES[i]!, now);
    };
    const gather = async (): Promise<void> => {
      if (guest) { await friend(1); run(5); session.enter(tables[0]!.bout.client.code, 'Ada'); await wait(() => client.inRoom); } else { session.open('Ada', kind); await wait(() => client.inRoom && knock !== null); await friend(1); }
      for (let i = 2; i < crew; i++) await friend(i); await wait(() => client.crew.filter((m) => m?.set).length === crew && bout.mates.all.every((m) => client.crew[m.seat] === null || m.seat === client.seat || m.puppet.body !== null)); run(SETTLE);
    };
    const ready = (): void => { for (const c of [client, ...tables.map((t) => t.bout.client)]) c.wear(c.gear, true); }, fight = async (): Promise<void> => { await gather(); ready(); until(() => client.phase === 'fight'); };
    const fell = ({ player }: Pick<Table, 'player'>): void => { player.immune = 0; player.hit({ amount: FATAL, element: null, weapon: null, stagger: 0, source: 'enemy', point: player.position.clone(), dir: player.position.clone().set(0, 0, 1) }); };
    /** Herkes durmadan vurur; oda kesesi kadarını sayar. */
    const wear = (): void => { const { x, y, z } = bout.lair.pack!.model.core; for (const c of [client, ...tables.map((t) => t.bout.client)]) c.hurt({ a: 90, e: null, w: null, s: 0, p: [x, y, z], d: [0, 0, 1] }); };
    const go = async (want: string, bas = 6): Promise<void> => {
    session.leave(); for (const t of tables.splice(0)) t.game.dispose(); bots.length = wires.length = 0; far = knock = null; plays = true; app.ui.go(COOP.entry); run(SETTLE);
    if (want === 'oda') { session.open('Ada', kind); await wait(() => client.inRoom && !bout.loading); run(SETTLE); }
    if (want === 'robot') { await session.spar('Ada', kind); await wait(() => client.company > 0 && client.crew.every((m) => !m || m.set) && bout.mates.at(1).puppet.body !== null); run(SETTLE); }
    if (want === 'hazirlik') { await gather(); tables[0]!.bout.client.wear(tables[0]!.bout.client.gear, true); run(30); }
    if (want === 'sayim') { await gather(); ready(); until(() => client.phase === 'count' && client.left < 2.4); }
    if (['dovus', 'menu'].includes(want)) { await fight(); run(Math.round(bas / STEP)); if (want === 'menu') app.ui.go('pause'); }
    if (want === 'dusen' || want === 'kaldir') { await fight(); run(200); fell(tables[0]!); until(() => client.stands.some((s) => s?.s === 'down'), 600); if (want === 'kaldir') until(() => client.stands.some((s) => s?.s === 'down' && s.by !== -1), 1200); run(45); }
    if (want === 'dustum' || want === 'izle') { await fight(); run(200); fell(app); if (want === 'izle') { for (const b of bots) b.step = () => undefined; until(() => client.stand === 'out', 60 * 24); } run(70); }
    if (want === 'kayip') { await fight(); run(200); for (const t of [app, ...tables]) fell(t); until(() => client.phase === 'lost', 600); run(60 * 6); }
    if (want === 'yatis' || want === 'sonuc') { await fight(); for (let i = 0; i < LIMIT && client.phase === 'fight'; i++) { if (i > 60 * 6 && i % 20 === 0) wear(); app.player.immune = 1; frame(STEP); } run(want === 'yatis' ? 120 : 60 * 7); }
    await new Promise((r) => { setTimeout(r, 300); }); run(1); spent = frames = 0;
    };
    await go(query.get('ekran') ?? 'giris', Number(query.get('bas') ?? 6)); Object.assign(globalThis, { __birlikte: { go, run: (seconds: number) => run(Math.round(seconds / STEP)), app, cost: () => spent / Math.max(1, frames) } }); let done = 0;
    return { reset() { done = 0; }, update: (_dt, time) => { for (; done < time - STEP / 2; done += STEP) frame(STEP); if (query.has('olc') && frames) document.title = `cpu ${(spent / frames).toFixed(2)}`; }, render: () => app.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
