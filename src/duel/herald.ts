/** Kendi atışlarımın sözcüsü: tepkimenin tohumu doğduğu anda duyurulur; büyünün eki, büyünün tohumuyla açılır ki her ekranda aynısı olsun. */
import { Vector3 } from 'three';
import { reactionMight } from '../combat/mastery';
import type { Element, GameContext, Rng } from '../contracts';
import { RANK } from './foeSpells';

interface Omen { id: string; point: Vector3; dir: Vector3; power: number }

export class Herald {
  /** Savaşın dünyası: çekilen tohumlar dinlenir. */ readonly ctx: GameContext;
  /** Son vuruşun yönü; tepkime bu yöne doğar. */ readonly blow = new Vector3(0, 0, 1);
  private readonly seeds: Partial<Record<Element, number>> = {};
  private omen: Omen | null = null;
  private readonly off: () => void;

  constructor(world: GameContext, private readonly born: (id: string, seed: number, point: Vector3, dir: Vector3, power: number) => void) {
    this.ctx = Object.create(world, { rng: { value: this.listening(world.rng) } }) as GameContext;
    this.off = world.events.on('reaction', ({ a, b, point }) => this.foresee(`${a}-${b}`, point, this.blow.clone(), reactionMight(RANK, RANK)));
  }
  /** Birazdan doğacak tepkime. */
  foresee(id: string, point: Vector3, dir: Vector3, power: number): void { this.omen = { id, point, dir, power }; }
  learn(element: Element, seed: number): void { this.seeds[element] = seed; }
  clear(): void { this.omen = null; }
  dispose(): void { this.off(); }

  private listening(rng: Rng): Rng {
    return { next: rng.next.bind(rng), range: rng.range.bind(rng), fork: (label) => {
      const [id = '', seed] = label.split(':'), { omen } = this; if (seed === undefined) return rng.fork(label);
      if (id.startsWith('echo-')) return rng.fork(`${id}:${this.seeds[id.slice(5) as Element] ?? seed}`);
      if (omen?.id === id) { this.omen = null; this.born(id, Number(seed), omen.point, omen.dir, omen.power); }
      return rng.fork(label);
    } };
  }
}
