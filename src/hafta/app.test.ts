import { PerspectiveCamera, Scene } from 'three';
import { expect, it, vi } from 'vitest';
import { DUMB, forgetful } from '../duel/open';
import { WeeklyApp } from './app';

vi.mock('./ekran', () => ({ DOOR: 'hafta', WeeklyUi: class { async init() {} dispose() {} } }));
it('hafta hikâyeyi okuyabilir ama ayarı ve rekoru yalnız kendi kaydına yazar', async () => {
  vi.stubGlobal('location', { search: '?hafta&dil=en' });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const save = forgetful(), kept = forgetful();
  save.put('hikaye', { story: { flags: ['sky.complete'] } });
  save.put('ayarlar', { lang: 'tr' });
  const renderer = new Proxy(DUMB, { get: (r, k) => k === 'debug' ? {} : Reflect.get(r, k) });
  const stop = Error('kapı sınandı');
  try {
    await expect(WeeklyApp.open({ host: {} as HTMLElement, renderer, scene: new Scene(), camera: new PerspectiveCamera(), save, kept, week: 2 }, app => {
      expect(app.spoiler).toBe(false);
      expect(app.model.settings.lang).toBe('en');
      app.model.actions.settings(app.model.settings);
      app.store();
      expect(save.read('ayarlar')).toEqual({ lang: 'tr' });
      expect(kept.read('ayarlar')).toMatchObject({ lang: 'en' });
      expect(app.game.save).not.toBe(save);
      // Giriş resmi tuvali bütünüyle kapatıyor.
      const render = vi.spyOn(app.game, 'render').mockImplementation(() => {});
      app.model.screen = 'hafta' as typeof app.model.screen;
      app.render();
      expect(render).not.toHaveBeenCalled();
      app.model.screen = 'play';
      app.render();
      expect(render).toHaveBeenCalledOnce();
      app.dispose(); throw stop;
    })).rejects.toBe(stop);
  } finally { vi.unstubAllGlobals(); }
});
