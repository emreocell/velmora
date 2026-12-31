/** Hazırlık kadrajı ve ikinci oyuncunun rengi: iki ekranda da aynı, her pencerede tam. */
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Bout } from './bout';
import { FIELDS } from './arena/fields';
import { readGear } from './protocol';
import { Showcase } from './showcase';
import { arena } from './testkit';

/** Kahramanın silahlarıyla yarı eni ve boyu, m. */
const HALF = 0.5, TALL = 2.02;
/** En-boy oranı ve yazının kapladığı pay (ölçülen en geniş: İngilizce, kurallar açık). */
const WINDOWS = { '16:9': [16 / 9, 0.576], '16:10': [1.6, 0.522], '16:10 küçük': [1.6, 0.7], '21:9': [2560 / 1080, 0.382], 'yan telefon': [844 / 390, 0.536], 'dik telefon': [390 / 844, 0] } as const;

describe('hazırlık kadrajı', () => {
  it.each(Object.entries(WINDOWS))('%s: salınımın her anında iki kahraman yazının sağında ve kadrajın içindedir', (_, [aspect, text]) => {
    const showcase = new Showcase({ foe: { view: { ground: () => 0 } }, plan: { field: FIELDS.halka } } as unknown as Bout), camera = new PerspectiveCamera(50, aspect, 0.1, 100), p = new Vector3(); showcase.text = text;
    let left = 1, right = 0, top = 0, low = 0;
    for (let t = 0; t < 24; t += 0.25) {
      showcase.direct(camera, 0.25); camera.updateMatrixWorld();
      for (const seat of [0, 1] as const) for (const side of [-HALF, HALF]) for (const y of [0, TALL]) {
        const { x, z } = FIELDS.halka.meet(seat); p.set(x + side, y, z).project(camera); left = Math.min(left, (p.x + 1) / 2); right = Math.max(right, (p.x + 1) / 2); top = Math.max(top, p.y); low = Math.min(low, p.y);
      }
    }
    expect(left).toBeGreaterThan(text); expect(right).toBeLessThan(1); expect(top).toBeLessThan(0.8); expect(low).toBeGreaterThan(-1);
  });

  it('odaya ikinci giren iki ekranda da bordodur, seçtiği kıyafet değişmez', async () => {
    const gear = readGear({ outfit: 'cirak' }), a = await arena(3, { delay: 0.02, jitter: 0, loss: 0 }, [gear, gear]), [first, second] = a.tables; a.run(0.5);
    const dyed = ({ bout }: typeof first): unknown[] => [(bout.player.motionView as { dyed?: boolean }).dyed, bout.foe.view.dyed];
    expect(a.clients.map((c) => c.seat)).toEqual([0, 1]); expect(dyed(first)).toEqual([false, true]); expect(dyed(second)).toEqual([true, false]);
    expect(a.clients.map((c) => [c.gear.outfit, c.rival?.gear.outfit])).toEqual([['cirak', 'cirak'], ['cirak', 'cirak']]); for (const t of a.tables) t.game.dispose();
  });
});
