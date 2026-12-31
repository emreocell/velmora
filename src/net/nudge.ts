/** Odadan haber: oyuncu başka sekmedeyken de çağrılacağı anlar. Ses, ekran ve ağ bilmez. */
import type { Line, Talk } from './chat';

/** `start` maç başladı, `came` odaya biri geldi, `ready` herkes beni bekliyor, `say` biri yazdı. */
export type Nudge = 'start' | 'came' | 'ready' | 'say';
export interface Room {
  /** Maç sürüyor, raunt araları da. */ readonly playing: boolean;
  /** Odadaki başka kişiler; robot sayılmaz. */ readonly mates: number;
  /** Onların hepsi hazır, ben değilim. */ readonly waiting: boolean;
  readonly talk: Talk;
}
interface Seen { playing: boolean; mates: number; waiting: boolean; line: Line | null }

export class Nudges {
  private was: Seen | null = null;
  /** Son bakıştan beri olanların en önemlisi. Odaya ilk bakış haber sayılmaz; oda yoksa `null` verilir. */
  step(room: Room | null): Nudge | null {
    const { was } = this; if (!room) { this.was = null; return null; }
    const { playing, mates, waiting } = room, line = room.talk.lines.at(-1) ?? null; this.was = { playing, mates, waiting, line };
    if (!was) return null;
    if (playing && !was.playing) return 'start';
    if (mates > was.mates) return 'came';
    if (waiting && !was.waiting) return 'ready';
    return line && line !== was.line && !line.mine ? 'say' : null;
  }
}
