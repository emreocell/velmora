import type { Den } from '../creatures/small';
import type { Spawner } from '../game';
import type { Guardians } from './guardians';

export const createSpawner = (den: Den, guardians: Guardians): Spawner => ({
  spawn: (ctx, order) => (order.kind === 'stone-sentinel' ? guardians.sentinel(ctx, order) : guardians.spawn(order) ?? den.spawn(ctx, order)),
});
