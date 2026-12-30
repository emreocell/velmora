import { expect, it } from 'vitest';
import { REGIONS } from '../world/layout';
import { LAND, relocated, type PlayerSave } from './record';

const at = (x: number, z: number, land?: number): PlayerSave => ({ x, z, yaw: 1, vitals: {} as PlayerSave['vitals'], ...(land ? { land } : {}) });

it('eski haritadaki yer bölgesiyle birlikte taşınır', () => {
  for (const r of REGIONS) { const now = relocated(at(r.home[0] + 20, r.home[1] - 10)); expect([now.x, now.z, now.yaw], r.id).toEqual([r.x + 20, r.z - 10, 1]); }
});
it('bugünkü haritanın kaydı yerinde kalır', () => { const now = at(632, 302, LAND); expect(relocated(now)).toBe(now); });
