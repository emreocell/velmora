import type { Group } from 'three';
import type { GameContext } from '../contracts';
import { CliffCrane } from '../creatures/cliff-crane';
import { FrostStag } from '../creatures/frost-stag';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { CROWN, LastGuardian, STORM } from '../creatures/last-guardian';
import { RootMother } from '../creatures/root-mother';
import type { SpawnOrder } from '../game';
import { GuardianFoe } from '../game/guardian';
import { SentinelFoe } from '../game/sentinel';
import { PaintedSentinel } from './sentinel';
import { warmPart } from './warmup';

const FILES = ['cliff-crane.glb', 'frost-stag.glb', 'root-mother.glb', 'last-guardian.glb'];

/** Koruyucular çağrılınca yüklenir, gidince ekran kartından iner; aynı anda biri durur. */
export class Guardians {
  private readonly all: Record<string, GuardianFoe>;
  /** Hikâyenin ilk dövüşü beklemesin diye hazır tutulan nöbetçi. */ private spare: SentinelFoe | null = null;
  private readonly warm: (root: Group) => Promise<void>;

  constructor(ctx: GameContext) {
    this.warm = (root) => warmPart(ctx, root);
    const foe = (model: Guardian): GuardianFoe => new GuardianFoe(ctx, model, this.warm), dragon = foe(new LastGuardian());
    this.all = { 'cliff-crane': foe(new CliffCrane()), 'root-mother': foe(new RootMother()), 'frost-stag': foe(new FrostStag()), [STORM]: dragon, [CROWN]: dragon };
  }
  spawn({ kind, at, yaw, calmed = false, tier }: SpawnOrder): GuardianFoe | null {
    const foe = this.all[kind];
    // Sırası öbür koruyuculara gelmiş: hikâyenin nöbetçisi geride kaldı.
    if (foe) this.keep(null);
    return foe?.wake(kind, at, yaw, calmed, tier) ?? null;
  }
  sentinel(ctx: GameContext, { at, opened, tier }: SpawnOrder): SentinelFoe { return new SentinelFoe(ctx, new PaintedSentinel(at.clone()), opened, this.warm, tier); }
  keep(spare: SentinelFoe | null): void { this.spare?.dispose(); this.spare = spare; }
  /** Dosyalar tarayıcı belleğine iner; model, oyuncu yaklaşınca kurulur. */
  async fetch(stopped: () => boolean): Promise<void> {
    for (const file of FILES) if (!stopped()) await (await fetch(`${import.meta.env.BASE_URL}models/koruyucu/${file}`, { priority: 'low' })).arrayBuffer();
  }
}
