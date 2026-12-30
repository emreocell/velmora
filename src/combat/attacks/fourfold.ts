/** Bir hamlenin dört kademesi: kimliği, bekleyişi ve anları aynı, sahnesi ayrı. */
import type { Localized } from '../../contracts';
import { spell, type ActDef, type Stage } from '../act';
import type { ArmedRow } from '../balance';
import { RANKS, ranked, type Rank } from './palette';

export type Four<T> = readonly [T, T, T, T];
export const perRank = <T>(make: (r: Rank) => T): Four<T> => RANKS.map(make) as unknown as Four<T>;
export const fourfold = (id: string, row: ArmedRow, name: Localized, stages: Four<Stage>): Four<ActDef> => perRank((r) => spell(id, row, name, ranked(r, stages[r - 1]!)));
