import { PerspectiveCamera, Scene } from 'three';
import { expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { DUMB, forgetful } from '../duel/open';
import { CoopApp } from './app';

vi.mock('./ui', () => ({ CoopUi: class { async init() {} update() {} dispose() {} } }));
vi.mock('../app/veil', () => ({ Veil: class { dispose() {} } }));
vi.mock('../app/world', () => ({ openWorld: () => new Promise(() => {}) }));
vi.mock('../render', async (base) => ({ ...await base<typeof import('../render')>(), Painter: class { async init() {} } }));
vi.mock('../fx/particles/atlas', async (base) => ({ ...await base<typeof import('../fx/particles/atlas')>(), prepareAtlas: async () => {} }));
vi.mock('../player/hero/body', () => ({ createHeroBody: () => new Promise(() => {}) }));

it('kapı açıldığında dünya yokken oda kodu, ayarlar, kadraj ve bağlantı çalışır', async () => {
  vi.stubGlobal('location', { search: '' });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const stop = Error('kapı sınandı'), renderer = new Proxy(DUMB, { get: (r, k) => k === 'debug' ? {} : Reflect.get(r, k) });
  try {
    await expect(CoopApp.open({
      host: {} as HTMLElement, renderer, camera: new PerspectiveCamera(), scene: new Scene(), save: forgetful(), kept: forgetful(),
      wire: { server: '', rng: createRng(1), peers: async () => ({ connect: () => () => {} }) },
    }, (app) => {
      expect(app.bout).not.toBeNull();
      expect(app.stage).toBeUndefined();
      app.session.open('Ada', 'frost-stag');
      expect(app.session.client.code).not.toBe('');
      app.clear(0.5); app.keep(); app.choose('root-mother');
      app.ui.update(0.04); app.advance(0.04); app.render();
      expect(app.session.client.kind).toBe('root-mother');
      expect(app.bout!.lair.kind).toBeNull();
      app.dispose(); throw stop;
    })).rejects.toBe(stop);
  } finally { vi.unstubAllGlobals(); }
});
