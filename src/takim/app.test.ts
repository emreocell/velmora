import { PerspectiveCamera, Scene } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { DUMB, forgetful } from '../duel/open';
import { TeamApp, readTeams } from './app';
import { USUAL_PLAN } from './protocol';

vi.mock('./ui', () => ({ TeamUi: class { async init() {} update() {} dispose() {} } }));
vi.mock('../app/veil', () => ({ Veil: class { dispose() {} } }));
vi.mock('../render', async (base) => ({ ...await base<typeof import('../render')>(), Painter: class { async init() {} } }));
vi.mock('../fx/particles/atlas', async (base) => ({ ...await base<typeof import('../fx/particles/atlas')>(), prepareAtlas: async () => {} }));
vi.mock('../player/hero/body', () => ({ createHeroBody: () => new Promise(() => {}) }));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('kapı açıldığında arena yokken seçilen oyun saklanır, deneme odası kurulur, hazır denmez', async () => {
  vi.stubGlobal('location', { search: '?takim=' }); vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('removeEventListener', () => {});vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  const stop = Error('kapı sınandı'), kept = forgetful(), renderer = new Proxy(DUMB, { get: (r, k) => k === 'debug' ? {} : Reflect.get(r, k) });
  await expect(TeamApp.open({ host: {} as HTMLElement, renderer, camera: new PerspectiveCamera(), scene: new Scene(), save: forgetful(), kept, wire: { server: '', clock: () => 0, rng: createRng(1) } }, (app) => {
    const { session, session: { client } } = app; app.arrange({ ...USUAL_PLAN, people: 6, kind: 'muhur', arena: 'halka' }); expect(kept.read<{ plan: object }>('kisi')!.plan).toMatchObject({ people: 6, kind: 'muhur' });
    session.spar('Ada', app.profile.plan, 1); const run = (): void => { for (let i = 0; i < 60; i++) { session.step(1 / 60); client.update(session.now(), 1 / 60); } };
    run(); expect(client.inRoom).toBe(true); expect(client.plan.people).toBe(6); expect(app.moving).toBe(true);
    client.wear(client.gear, true); run(); expect(client.view.phase).toBe('lobby');
    app.clear(0.5); app.keep(); app.dispose(); throw stop;
  })).rejects.toBe(stop);
});

it('takım sunucusunun adresi kendi alanından okunur; yoksa ya da bozuksa boştur', async () => {
  const said = (body: unknown): void => { vi.stubGlobal('fetch', async () => ({ json: async () => body })); }, warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  said({ sunucu: 'wss://a', takim: ' wss://b/takim ' }); expect(await readTeams()).toBe('wss://b/takim');
  said({ sunucu: 'wss://a' }); expect(await readTeams()).toBe(''); expect(warned).not.toHaveBeenCalled();
  said(null); expect(await readTeams()).toBe(''); expect(warned).toHaveBeenCalledOnce();
});
