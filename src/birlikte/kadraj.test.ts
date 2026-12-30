/** Hazırlık kadrajı: iki, üç ya da dört kahraman her pencerede yazının sağında ve karenin içinde kalır. */
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { GameContext } from '../contracts';
import type { Bout } from './bout';
import { plain } from './crew.testkit';
import { Lair } from './lair';
import { SEATS, type Seat } from './protocol';
import { Showcase } from './showcase';

/** Kahramanın silahıyla yarı eni ve boyu, m. */
const HALF = 0.5, TALL = 2.02;
/** En-boy oranı ve yazının kapladığı pay (ölçülen en geniş). */
const WINDOWS = { '16:9': [16 / 9, 0.505], '21:9': [2560 / 1080, 0.38], '4:3': [4 / 3, 0.66], 'yan telefon': [844 / 390, 0.545], 'dik telefon': [390 / 844, 0] } as const;

describe.each([2, 3, 4])('hazırlık kadrajı, %i kişi', (crew) => {
  it.each(Object.entries(WINDOWS))('%s', (_, [aspect, text]) => {
    const { terrain, places } = plain(), world = { terrain, solids: { topAt: (_x: number, _z: number, y: number) => y } } as unknown as GameContext, lair = new Lair(world, places); lair.kind = 'frost-stag'; lair.home.set(0, 0, 0);
    const seats = SEATS.slice(0, crew) as Seat[], showcase = new Showcase({ lair, world, client: { seat: 0, crew: SEATS.map((s) => (s < crew ? {} : null)) } } as unknown as Bout), camera = new PerspectiveCamera(50, aspect, 0.1, 100), p = new Vector3(); showcase.text = text;
    let left = 1, right = 0, top = -1, low = 1;
    for (let t = 0; t < 24; t += 0.25) {
      showcase.direct(camera, 0.25); camera.updateMatrixWorld();
      for (const s of seats) for (const side of [-HALF, HALF]) for (const y of [0, TALL]) { const spot = lair.stand(s, true); p.set(spot.x + side, y, spot.z).project(camera); left = Math.min(left, (p.x + 1) / 2); right = Math.max(right, (p.x + 1) / 2); top = Math.max(top, p.y); low = Math.min(low, p.y); }
    }
    expect(left).toBeGreaterThan(text); expect(right).toBeLessThan(1); expect(top).toBeLessThan(0.8); expect(low).toBeGreaterThan(-1);
  });
});
