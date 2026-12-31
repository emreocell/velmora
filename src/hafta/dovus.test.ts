import { expect, it } from 'vitest';
import { Bot } from '../birlikte/bot';
import { plain } from '../birlikte/crew.testkit';
import { openBlind } from '../birlikte/open';
import { createRng } from '../core/rng';
import { challenge } from './kural';
import { Solo } from './dovus';
import { health, minimum, minimumHits } from './sure';

const DT = 1 / 30;
it.each(Array.from({ length: 8 }, (_, i) => i + 8 * Number(process.env.HAFTA_GRUBU ?? 0)))('hafta %i tek robotun tuşlarıyla biter ve başa döner', async week => {
  const c = challenge(week), client = new Solo(c);
  const table = await openBlind({ ...plain(), client, clock: () => client.time, hosting: () => true });
  const { game, bout, player } = table;
  try {
    await bout.arrange(c.kind);
    client.begin(bout);
    expect(client.company).toBe(0);
    expect(bout.keeper.maxHp).toBe(health(c.kind));
    expect(bout.lair.pack!.model.kind).toBe(c.kind);
    expect(player.motion.canFly).toBe(c.rule !== 'ground');
    // Aynı donanımla en çok üç deneme. Çan son darbeyi ancak yıldırımdan alır.
    for (const seed of [17, 5, 6]) {
      const bot = new Bot(table, createRng(seed));
      for (let i = 0; client.playing && i < 300 / DT; i++) {
        bot.step(DT);
        if (c.kind === 'stone-sentinel' && bout.lair.pack!.model.phase && !bout.vitals.cooldowns[3]) {
          game.input.set('script', 'storm', i % 30 < 4);
        }
        client.before(DT); game.advance(DT); client.after();
      }
      if (client.phase !== 'lost' || seed === 6) break;
      game.input.releaseAll('script'); client.begin(bout);
    }
    expect(client.phase, c.kind + '/' + c.rule + ' ' + client.time + ' ' + bout.lair.pack!.model.hp).toBe('won');
    expect(client.hits).toBeGreaterThanOrEqual(minimumHits(c));
    expect(client.ms).toBeGreaterThanOrEqual(minimum(c));
    client.begin(bout);
    expect(client.hits).toBe(0);
    expect(bout.lair.pack!.model.kind).toBe(c.kind);
    expect(bout.lair.pack!.foe.hp).toBe(bout.lair.pack!.foe.maxHp);
    player.hp = 0;
    client.before(5); client.after();
    expect(client.phase).toBe('lost');
  } finally { game.dispose(); }
});
