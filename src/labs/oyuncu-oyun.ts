/** Kahraman oyunun içinde: `oyun` sahnesinin bütün seçenekleri, artı `&giysi=gezgin|gokcizer|pelerinli`, `&sirt=1` öteki silahlar sırtta, `&silah=sword|staff|bow`. */
import type { App } from '../app';
import type { Lab, Weapon } from '../contracts';
import type { Outfit } from '../player/outfits';
import game from './oyun';

const lab: Lab = {
  duration: game.duration,
  async start(stage) {
    const run = await game.start(stage), { player, flow } = (window as unknown as { __oyun: App }).__oyun, { query } = stage, weapon = query.get('silah') as Weapon | null;
    if (query.has('giysi')) await player.dress(query.get('giysi') as Outfit, true);
    if (query.has('sirt')) player.carry(['sword', 'staff', 'bow']);
    if (weapon) { flow.vitals.weapon = weapon; player.hold(weapon); }
    return run;
  },
};
export default lab;
