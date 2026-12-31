import type { ArenaId } from '../terms';
import { bake, bakeRow, type Paint } from './paintData';
import { planOf } from './plan';

globalThis.onmessage = ({ data: { id, row } }: MessageEvent<{ id: ArenaId; row?: 0 | 1 }>) => {
  const plan = planOf(id);
  const sheet = ({ a, b, land }: Paint['land']) => [a, b, land].map((t) => t.image.data!);
  const tiles = (row === undefined ? [bake(plan)] : bakeRow(plan, row)).map(({ land, islands }) =>
    islands ? [...sheet(land), ...sheet(islands)] : sheet(land));
  postMessage(tiles, { transfer: tiles.flat().map((layer) => layer.buffer) });
};
