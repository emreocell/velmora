/** Göğün Hükmü'nün dışa açılan yüzü; sahnesi `storm/staff.ts` içinde. */
import type { GameContext } from '../../contracts';
import { warmActs } from '../act';
import { disposePools } from '../pool';
import { STAFF_STORM } from './storm/staff';

export { STAFF_STORM };
export default STAFF_STORM;
/** Yükleme ekranında çağır: parçaları doğurur, gölgelendiricileri derler. */
export const warmStorm = (ctx: GameContext, draw = true): void => warmActs(ctx, [STAFF_STORM], draw);
export const disposeStorm = (ctx: GameContext): void => disposePools(ctx);
