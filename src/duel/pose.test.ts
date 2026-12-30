import { readFileSync } from 'node:fs';
import { Texture, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { stubCanvas } from '../combat/testkit';
import { STEP } from '../core/loop';
import { createHeroBody } from '../player/hero/body';
import { openBlind } from './open';
import { Trial } from './wire.testkit';

/** Kayma basılı kare başına m, askı ve T saniye, geri adım ve konum farkı m. */
const LIMIT = { slip: .025, hover: .18, reverse: .12, arms: .1, error: .6 };
const CONTACT = .055;
function sample(root: Object3D) {
  const point = (name: string) => root.getObjectByName(name)!.getWorldPosition(new Vector3());
  const flat = (side: string) => {
    const arm = point('arm_' + side), hand = point('hand_' + side);
    return Math.abs(arm.y - hand.y) < .08 && Math.abs(arm.x - hand.x) > .42;
  };
  return { z: root.position.z, toes: [point('toe_r'), point('toe_l')], spread: flat('r') && flat('l') };
}
type Frame = ReturnType<typeof sample>;

/** Sabit yönde koşu, sıçrama, iniş ve duruş. Yerel akış, ara değerlenen saate geri sarılır. */
function measure(local: Frame[], remote: Frame[], times: number[]) {
  let slip = 0, hover = 0, arms = 0, contacts = 0;
  const worst = { slip: 0, hover: 0, arms: 0, reverse: 0, error: 0 };
  for (let k = 1; k < remote.length; k++) {
    const a = remote[k - 1]!, b = remote[k]!, ref = local[times[k]!]!;
    worst.error = Math.max(worst.error, Math.abs(b.z - ref.z));
    worst.reverse = Math.max(worst.reverse, b.z - a.z);
    arms = b.spread && !ref.spread ? arms + STEP : 0;
    hover = b.toes.every(p => p.y > CONTACT * 2) && ref.toes.some(p => p.y < CONTACT) ? hover + STEP : 0;
    worst.arms = Math.max(worst.arms, arms); worst.hover = Math.max(worst.hover, hover);
    const planted = b.toes.findIndex((p, i) => p.y < CONTACT && a.toes[i]!.y < CONTACT);
    if (planted >= 0) {
      const p = b.toes[planted]!, q = a.toes[planted]!;
      slip += Math.hypot(p.x - q.x, p.z - q.z); contacts++;
    }
  }
  worst.slip = slip / Math.max(1, contacts);
  return { worst, contacts };
}

it('iki uçtaki gerçek iskeletler • taban, T duruşu, havada kalma, geri sıçrama', async () => {
  stubCanvas();
  const load = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(function (this: GLTFLoader, file) {
    const bytes = readFileSync('public/' + file);
    return this.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
  });
  const t = new Trial(41);
  t.start({ delay: .065, jitter: .012, loss: .01 });
  const [a, b] = await Promise.all(t.clients.map(client => openBlind({ client, clock: () => t.now })));
  try {
    const { player } = a, { foe } = b.bout;
    for (const table of [a, b]) table.game.ctx.loadTexture = async () => new Texture();
    player.wear(await createHeroBody(a.game.ctx, player.motionView, 'cirak', { staff: 1 }));
    foe.wear(await createHeroBody(b.game.ctx, foe.view, 'cirak', { staff: 1 }));
    player.spawn(0, 8, 0);
    const local: Frame[] = [], remote: Frame[] = [], times: number[] = [], start = t.now;
    for (let k = 0; k < 5 / STEP; k++) {
      t.step(STEP);
      a.game.input.set('script', 'forward', k >= 30 && k < 195);
      a.game.input.set('script', 'jump', k === 95);
      a.game.advance(STEP); b.game.advance(STEP);
      local.push(sample(player.body.object));
      const track = b.bout.client.track;
      if (k < 24 || !track.known) continue;
      remote.push(sample(foe.body!.object));
      times.push(Math.max(0, Math.min(k, Math.round((track.seen.t - start) / STEP) - 1)));
    }
    const { worst, contacts } = measure(local, remote, times);
    expect(local.some(f => f.toes.every(p => p.y > .35))).toBe(true);
    expect(contacts).toBeGreaterThan(60); expect(remote.length).toBeGreaterThan(240);
    expect(local[0]!.z - local.at(-1)!.z).toBeGreaterThan(8);
    for (const key of Object.keys(LIMIT) as (keyof typeof LIMIT)[]) expect(worst[key], key).toBeLessThan(LIMIT[key]);
    // Aynı kayıt üzerinde dört bozuk beden de sınırı aşmalı.
    const broken = remote.map((frame, i) => ({
      z: frame.z + (i === 50 ? 1 : 0), spread: true,
      toes: frame.toes.map(p => new Vector3(p.x + i * .12, i < 60 ? 1 : 0, p.z)),
    }));
    const bad = measure(local, broken, times).worst;
    for (const key of Object.keys(LIMIT) as (keyof typeof LIMIT)[]) expect(bad[key], key).toBeGreaterThan(LIMIT[key]);
  } finally { load.mockRestore(); a.game.dispose(); b.game.dispose(); }
}, 30_000);
