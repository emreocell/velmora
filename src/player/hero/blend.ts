/** Bir gövde yarısının klip geçişi. Bir ses bir klip ya da birlikte dönen birkaç kliptir. Geçiş yarıda kesilse de ağırlıklar o anki yerinden akar, duruş sıçramaz. */
import type { AnimationAction } from 'three';

interface Voice { readonly actions: readonly AnimationAction[]; readonly shares: number[]; weight: number }

export class Blend {
  /** Oynayan klibin ya da takımın adı. */ name = '';
  private voice: Voice | null = null;
  private readonly fading: Voice[] = [];
  private left = 0;

  /** Sesin ilk klibi. */ get action(): AnimationAction | null { return this.voice?.actions[0] ?? null; }

  /** Klipler `phase` payından başlar: yürüyüş koşuya aynı ayakla geçer. Aynı kalıptan gelen takım payları devralır. */
  start(name: string, actions: readonly AnimationAction[], fade: number, phase = 0): void {
    const old = this.voice, back = this.fading.findIndex((f) => f.actions[0] === actions[0]), again = old?.actions[0] === actions[0];
    let voice: Voice = again ? old : { actions, shares: old?.actions.length === actions.length ? [...old.shares] : actions.map((_, i) => (i ? 0 : 1)), weight: 0 };
    if (back >= 0) voice = this.fading.splice(back, 1)[0]!;
    if (old && !again) this.fading.push(old);
    if (again || !old || fade <= 0) voice.weight = 1;
    this.voice = voice; this.left = fade; this.name = name;
    for (const a of voice.actions) { a.reset().play(); a.time = phase * a.getClip().duration; }
    if (fade <= 0) this.clear();
    this.write();
  }
  /** Takımdaki kliplerin payı ve hızı. */
  drive(shares: ArrayLike<number>, rates: ArrayLike<number>): void {
    const v = this.voice!;
    for (let i = 0; i < v.actions.length; i++) { v.shares[i] = shares[i]!; v.actions[i]!.setEffectiveTimeScale(rates[i]!); }
    this.write();
  }
  pace(speed: number): void { if (this.voice) for (const a of this.voice.actions) a.setEffectiveTimeScale(speed); }
  /** Öteki yarının adımına girer. */
  follow(other: Blend): void {
    if (!this.voice) return;
    const { actions } = this.voice;
    for (let i = 0; i < actions.length; i++) actions[i]!.time = other.voice!.actions[i]!.time;
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    const step = Math.min(1, dt / this.left), { voice } = this;
    this.left -= dt;
    if (voice) voice.weight += (1 - voice.weight) * step;
    for (const f of this.fading) f.weight *= 1 - step;
    if (step >= 1) this.clear();
    this.write();
  }
  private clear(): void { for (const f of this.fading) for (const a of f.actions) a.stop(); this.fading.length = 0; this.voice!.weight = 1; this.left = 0; }
  private write(): void { put(this.voice!); for (const f of this.fading) put(f); }
}
const put = (v: Voice): void => { for (let i = 0; i < v.actions.length; i++) v.actions[i]!.setEffectiveWeight(v.weight * v.shares[i]!); };
