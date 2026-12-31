import type { Vector3 } from 'three';
import { mouseHeld } from '../core/bindings';
import type { Player } from '../player';
import type { FightHost } from './fight';
import type { Journey } from './journey';
import type { People } from './people';
import { flatDistance } from './places';
import { CHAT } from './tuning';
import type { Vitals } from './vitals';

export interface GazeHost {
  readonly input: FightHost['input'] & { readonly look: { readonly x: number; readonly y: number } };
  readonly player: Player; readonly journey: Journey; readonly people: People; readonly vitals: Vitals;
  /** Sahnedeki kişinin yeri. */ whoIs(id: string): Vector3 | null;
}

/** Konuşurken kahramanın ve kameranın nereye baktığı. */
export class Gaze {
  private readonly pointer = typeof matchMedia === 'function' ? matchMedia('(pointer: fine)') : null;
  /** Ayaküstü sözde kameranın yana kaymasına kalan süre, sn. */ private left = 0;

  constructor(private readonly host: GazeHost) {}

  glance(): void { this.left = CHAT.glance; }

  update(dt: number, scene: boolean): void {
    const { player, journey, people } = this.host, { position, rig, chat } = player;
    const talks = journey.blocking && !scene && people.speaker, who = talks ? this.host.whoIs(talks) : null;
    const at = who && flatDistance(who, position) < CHAT.reach ? who : null, was = chat.on;
    chat.aim(at, position, talks && at ? people.find(talks)!.body?.tall : undefined);
    // Seçenekler açılınca uygulama fare kilidini bırakır.
    chat.choosing = !!journey.talk?.choice && !!this.pointer?.matches && !mouseHeld();
    chat.crowd.length = 0;
    if (at) {
      for (const { npc, body, view } of people.list) if (body && npc.id !== talks && flatDistance(view.position, position) < CHAT.reach) chat.crowd.push(view.position);
      this.turn(at, CHAT.pitch, dt);
      player.face = chat.heroYaw;
    } else if (was) player.face = null;
    this.aside(dt, rig.pitch);
  }

  /** Ayaküstü sözde kahraman kişinin önünü kapatmasın: kamera biraz yana döner, dizgin oyuncudadır. */
  private aside(dt: number, pitch: number): void {
    const { journey, input, vitals } = this.host, near = journey.talk?.near, at = near && this.host.whoIs(near);
    if (!at || input.look.x || input.look.y || vitals.fighting) this.left = 0;
    if (!at || this.left <= 0) return;
    this.left -= dt;
    this.turn(at, pitch, dt);
  }

  private turn(at: Vector3, pitch: number, dt: number): void {
    const { position, rig } = this.host.player;
    rig.turnTo(Math.atan2(position.x - at.x, position.z - at.z) + CHAT.side, pitch, CHAT.rate, dt);
  }
}
