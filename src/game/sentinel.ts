import type { Group, Vector3 } from 'three';
import type { Combatant, Damage, GameContext } from '../contracts';
import type { Sentinel } from '../creatures/sentinel';
import { GuardianFoe } from './guardian';

const KIND = 'stone-sentinel', SIGHT = 120;

/** Yüzü oyuncuya dönük uyanır; oyuncu görünmüyorsa kameraya. */
function toward(ctx: GameContext, at: Vector3): number {
  const seen: Combatant[] = [];
  ctx.combat.query(at, SIGHT, 'player', seen);
  const eye = seen[0]?.position ?? ctx.camera.position;
  return Math.atan2(at.x - eye.x, at.z - eye.z);
}

/**
 * Taş Nöbetçi'yi hikâyeye bağlar: iki bileği kırılınca bir kez `sentinel.wrists` yayar.
 * Kayıttan dönüşte ve düşüp kalkınca bilekler kırık başlar; her çağrıda yeni bir nesnedir.
 */
export class SentinelFoe extends GuardianFoe {
  readonly ready: Promise<void>;

  constructor(ctx: GameContext, private readonly stone: Sentinel, opened: boolean, warm?: (root: Group) => Promise<void>, tier = 0) {
    super(ctx, stone, warm);
    stone.freed = opened;
    const at = stone.position.clone();
    this.wake(KIND, at, toward(ctx, at), false, tier);
    this.ready = this.prepare();
  }
  wake(kind: string, at: Vector3, yaw: number, calmed: boolean, tier = 0): this {
    if (tier) this.stone.freed = false;
    return super.wake(kind, at, yaw, calmed, tier);
  }
  hit(d: Damage): void {
    const { stone } = this;
    super.hit(d);
    if (stone.freed || !stone.phase) return;
    stone.freed = true;
    this.herald('sentinel.wrists');
  }
}
