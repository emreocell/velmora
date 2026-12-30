/** Ustalık sayfasının sağı: kamera kahramanın önüne geçer, kahraman ağır ağır döner. */
import type { PerspectiveCamera } from 'three';
import type { GameContext } from '../contracts';
import type { Player } from '../player';
import { ease, lerp } from '../player/maths';
import type { GearView } from './gear';
import type { Orbit, Shot } from './orbit';
import type { GameView } from './view';
import type { Vitals } from './vitals';

export interface MirrorHost { ctx: GameContext; player: Player; vitals: Vitals; view: GameView & GearView; orbit: Orbit }

const SHOT: Omit<Shot, 'turn'> = { distance: 4.1, height: 1.02, lift: 0.12, fov: 36, side: 0.42, up: 0 };
/** Dar ekranda kahraman ortada, yazının üstündedir. */
const NARROW: Omit<Shot, 'turn'> = { distance: 6.3, height: 0.95, lift: 0.3, fov: 44, side: 0, up: 0.56 }, NARROW_BELOW = 1;
/** Kahramanın yönü bu kadar ileriden çağrılır, rad; dönüş hızı bundan doğar. Seçim değişince ilk bakış öne gelir. */
const LEAD = 0.035, ASIDE = 0.3, RATE = 3;

export class Mirror {
  private open = false;
  private yaw = 0;
  private lead = 0;
  constructor(private readonly host: MirrorHost) {}

  update(dt: number): void {
    const { ctx, player, view, orbit } = this.host, looking = view.screen === 'mastery' && player.motion.mode === 'ground' && !view.award?.live;
    orbit.away = view.screen === 'photo';
    if (looking !== this.open) if (looking) this.enter(); else this.leave();
    if (!looking) return;
    Object.assign(orbit.shot, (ctx.camera as PerspectiveCamera).aspect < NARROW_BELOW ? NARROW : SHOT);
    this.lead = lerp(this.lead, player.rig.calm ? 0 : LEAD, ease(RATE, dt));
    player.face = player.motion.yaw + this.lead;
  }
  close(): void { if (this.open) this.leave(); }

  private enter(): void {
    const { player, orbit } = this.host;
    this.open = true; this.yaw = player.motion.yaw; this.lead = 0;
    orbit.open(); orbit.shot.turn = orbit.front(ASIDE); orbit.wanted = 1; orbit.rate = RATE;
  }
  private leave(): void {
    const { player, orbit, vitals } = this.host;
    this.open = false; player.face = null; player.motion.yaw = this.yaw;
    player.hold(vitals.weapon); orbit.release(RATE);
  }
}
