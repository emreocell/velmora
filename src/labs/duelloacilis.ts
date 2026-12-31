/** İki robotla kurulum ve ilk 20 saniye. Menü ve geri sayım beklenmeden ilk karede dövüş başlar.
 * shot --lab duelloacilis --t 0 --query "arena=gok" */
import type { Lab } from '../contracts';
import { readTerms } from '../duel/terms';
import duel from './duello';

const FIGHT_MS = 20_000, LONG_MS = 50;

const lab: Lab = {
  duration: 0,
  async start(host) {
    const terms = readTerms({ arena: host.query.get('arena') });
    host.query.set('kural', JSON.stringify(terms));
    host.query.delete('bas');
    const start = performance.now();
    const game = await duel.start(host) as Awaited<ReturnType<Lab['start']>> & { render(): void };
    const built = performance.now();
    game.render();
    let previous = built, frames = 0, long = 0, max = 0;
    await new Promise<void>((resolve, reject) => {
      const next = (): void => {
        const now = performance.now(), delta = now - previous, elapsed = now - built;
        previous = now;
        frames++;
        if (delta > LONG_MS) long++;
        max = Math.max(max, delta);
        if (elapsed >= FIGHT_MS) { resolve(); return; }
        try {
          game.update(delta / 1000, elapsed / 1000);
          game.render();
          requestAnimationFrame(next);
        } catch (error) { reject(error); }
      };
      requestAnimationFrame(next);
    });
    console.warn('Düello ms', JSON.stringify({ arena: terms.arena, setup: built - start, frames, mean: (previous - built) / frames, long, max }));
    // Çekim zamanı sıfır, ölçümün son karesidir.
    return { update() {}, reset() {}, render: game.render };
  },
};
export default lab;
