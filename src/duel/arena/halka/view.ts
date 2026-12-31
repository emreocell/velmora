/** Halka Tepesi'nin görüntüsü: çayır tepe, döşeme ve pirinç kakma. */
import { Field } from '../../../world/vegetation/field';
import type { Look } from '../stage';
import { landView } from '../land';
import { floor } from './floor';
import { FLOOR, halkaMaps, under } from './ground';
import { inlay } from './inlay';

export const look: Look = {
  shade: 0.38, dust: { sky: '#d9b7e6', ground: '#c98a6a', power: 1.55 },
  maps: ({ ground }) => halkaMaps(ground),
  bare: (x, z) => Math.hypot(x, z) < FLOOR.stone,
  build: ({ ctx, plan, maps }) => [landView(plan.ground, maps, Field.range(ctx.quality), under), floor(), inlay()],
};
