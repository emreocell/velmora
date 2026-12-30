import * as T from 'three';
import type { GameContext } from '../../contracts';
import { Mood } from '../koruyucu/mood';
import { Sky } from './sky';

type Weather = 'storm' | 'crown' | 'calm';
/** Karartma, rüzgâr, yağmur, bulut toplanması ve takımyıldızların payı. */
const LOOK: Record<Weather, { dark: number; gale: number; rain: number; cloud: number; stars: number }> = {
  storm: { dark: 0.34, gale: 0.9, rain: 0.7, cloud: 0.8, stars: 0 },
  crown: { dark: 0.42, gale: 0.35, rain: 0, cloud: 0, stars: 1 },
  calm: { dark: 0, gale: 0, rain: 0, cloud: 0, stars: 0 },
};
const RATE = 1.1;

/** Dövüşün göğü: fırtına toplanır, taç doğunca yıldızlar açılır; bırakılınca eski hâline döner. */
export class Air {
  private look = LOOK.calm;
  private rain = 0;
  private cloud = 0;
  private readonly was = { x: 0, z: 0 };
  private readonly mood: Mood;
  private readonly sky: Sky;
  constructor(private readonly ctx: GameContext) {
    this.mood = new Mood(ctx.atmosphere);
    this.sky = new Sky(ctx.scene);
  }
  set(weather: Weather): void {
    this.look = LOOK[weather];
    this.mood.dark = this.look.dark;
    this.mood.gale = this.look.gale;
    this.sky.target = this.look.stars;
  }
  update(dt: number, at: T.Vector3, clock: number): void {
    const { gather } = this.ctx.atmosphere;
    this.mood.update(dt);
    if (!this.cloud) { this.was.x = gather.x; this.was.z = gather.z; }
    this.lay(T.MathUtils.damp(this.rain, this.look.rain, RATE, dt), T.MathUtils.damp(this.cloud, this.look.cloud, RATE, dt));
    if (this.cloud > 0.01) { gather.x = at.x; gather.z = at.z; }
    this.sky.update(dt, clock);
  }
  release(): void {
    const { gather } = this.ctx.atmosphere;
    this.mood.release();
    if (this.cloud) { gather.x = this.was.x; gather.z = this.was.z; }
    this.lay(0, 0);
    this.sky.clear();
    this.look = LOOK.calm;
  }
  private lay(rain: number, cloud: number): void {
    const { atmosphere: a } = this.ctx;
    a.rain = Math.max(0, a.rain + rain - this.rain);
    a.gather.amount = Math.max(0, a.gather.amount + cloud - this.cloud);
    this.rain = rain; this.cloud = cloud;
  }
  dispose(): void { this.sky.dispose(); }
}
