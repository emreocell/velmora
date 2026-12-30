/** Yabanın gücü: seçkinin canı ve hasarı bölgeye ve oyuncunun geldiği yere göre büyür; oyuncudan yavaş büyür ki güçlenmek hissedilsin. */
import type { RegionId } from '../contracts';

const LAND: Record<RegionId, number> = { goldenfield: 0.86, mirrorcove: 0.9, observatory: 0.94, windteeth: 1, froststrait: 1.04, rootlibrary: 1.04, ashcrown: 1.12 };
/** Yatıştırılan koruyucu ve silah kademesi başına can; can ve hasarın tabanı. */
const HEFT = { base: 0.8, win: 0.075, tier: 0.07 }, FORCE = { base: 0.85, win: 0.04 };
export interface Power { heft: number; force: number }
/** `wins` yatıştırılan koruyucu sayısı, `tier` silahların ortalama kademesi 1..4. */
export const powerOf = (region: RegionId, wins: number, tier: number): Power => ({ heft: LAND[region] * (HEFT.base + HEFT.win * wins + HEFT.tier * (tier - 1)), force: LAND[region] * (FORCE.base + FORCE.win * wins) });
