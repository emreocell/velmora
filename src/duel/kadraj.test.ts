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

describe('izleme kadrajı', () => {
  const R = FIELDS.halka.radius - 0.5;
  /** Köşelere dağılan, yan yana gelen, aynı kenara yaslanan duruşlar: ikisinin yeri, m. */
  const PLACES = [[0, 9, 0, -9], [R, 0, -R, 0], [-R, 0, -R * 0.96, 3], [0, R, 4, R * 0.95], [R * 0.7, R * 0.7, R * 0.3, R * 0.9], [1, 0, -1, 0], [0, -R, 0, R], [R * 0.6, 0, R, 0]] as const;
  it.each([['geniş', 16 / 9], ['21:9', 2560 / 1080], ['yan telefon', 844 / 390], ['dik telefon', 390 / 844]] as const)('%s: dövüş nereye giderse gitsin ikisi de görünür, kamera halkadan çıkmaz ve tepeden bakmaz', (_, aspect) => {
    const first = { position: new Vector3() }, second = { position: new Vector3() }, client = { first: { present: true }, rival: { present: true } }, showcase = new Showcase({ ring: { first, second }, client, world: { terrain: { heightAt: () => 0, waterAt: () => -9 }, solids: { topAt: () => 0 } }, foe: { view: { ground: () => 0 } }, plan: { field: FIELDS.halka } } as unknown as Bout), camera = new PerspectiveCamera(50, aspect, 0.1, 200), p = new Vector3(), look = new Vector3(); showcase.show('watch');
    for (const [ax, az, bx, bz] of PLACES) {
      // Dik telefonda halkanın iki ucu aynı kareye sığmaz.
      if (aspect < 1 && Math.hypot(ax - bx, az - bz) > 24) continue;
      for (let t = 0; t < 7; t += 1 / 30) { first.position.lerp(p.set(ax, 0, az), 0.05); second.position.lerp(p.set(bx, 0, bz), 0.05); showcase.direct(camera, 1 / 30); }
      camera.updateMatrixWorld(); expect(Math.hypot(camera.position.x, camera.position.z)).toBeLessThan(FIELDS.halka.radius); camera.getWorldDirection(look); expect(look.y).toBeGreaterThan(-0.5);
      for (const { position } of [first, second]) for (const y of [0.1, TALL]) { p.copy(position).setY(y).project(camera); expect(Math.max(Math.abs(p.x), Math.abs(p.y)), `${ax},${az} ${bx},${bz}`).toBeLessThan(1); expect(p.z).toBeLessThan(1); }
    }
    // Biri çıkınca kalan, kadrajın ortasına gelir.
    for (const seat of ['first', 'rival'] as const) {
      client.first.present = client.rival.present = true; client[seat].present = false; for (let t = 0; t < 7; t += 1 / 30) showcase.direct(camera, 1 / 30);
      camera.updateMatrixWorld(); expect(Math.abs(p.copy((seat === 'first' ? second : first).position).setY(1).project(camera).x)).toBeLessThan(0.1);
    }
  });
});
