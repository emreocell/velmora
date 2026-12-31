/** Halka Tepesi'nin görüntüsü: çayır tepe, döşeme ve pirinç kakma. */
import { Field } from '../../../world/vegetation/field';
import type { Look } from '../stage';
import { landView } from '../land';
import { floor } from './floor';
import { FLOOR, under } from './ground';
import { inlay } from './inlay';

export const look: Look = {
  shade: 0.38, dust: { sky: '#d9b7e6', ground: '#c98a6a', power: 1.55 },
  bare: (x, z) => Math.hypot(x, z) < FLOOR.stone,
  build: ({ ctx, plan, land }) => [landView(plan.ground, land, Field.range(ctx.quality), under), floor(), inlay()],
};
