/** Üst gövde ile bacaklar ayrı klip oynarken gövdenin yönü: klibin kendi kalça dönüşü bele aktarılır, yoksa yay, kılıç ve asa yana kaçar. Yayda gövde ayrıca nişanın yükselişine eğilir. */
import { Quaternion, Vector3, type AnimationClip } from 'three';
import { ease, lerp } from '../maths';
import type { Skeleton } from './skeleton';

/** Klip değişince yönün oturma hızı, 1/sn. */
const RATE = 16;
/** Nişan yükselişinin başa kalan payı: boyun ve baş kendi bakışını zaten ekler. */
const HEAD = 0.76;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const yawOf = (r: Quaternion): number => { v.set(0, 0, -1).applyQuaternion(r); return Math.atan2(-v.x, -v.z); };

export class Heading {
  private readonly hips = new Map<string, (time: number) => ArrayLike<number>>();
  private turn = 0; private aim = 0;
  constructor(clips: readonly AnimationClip[]) {
    for (const c of clips) {
      const track = c.tracks.find((t) => t.name === 'hips.quaternion'); if (!track) continue;
      const curve = track.InterpolantFactoryMethodLinear(new Float32Array(4)); this.hips.set(c.name, (time) => curve.evaluate(time) as ArrayLike<number>);
    }
  }
  /** `clip`: üst gövdenin tek seferlik klibi, döngüde null. `pitch`: nişanın yükselişi, yay gerili değilse 0. */
  apply(dt: number, body: Skeleton, clip: string | null, time: number, pitch: number, bow: boolean): void {
    const { hips, spine } = body.bone, at = clip === null ? undefined : this.hips.get(clip); let want = 0;
    if (at) { const s = at(time); want = wrap(yawOf(q.set(s[0]!, s[1]!, s[2]!, s[3]!)) - yawOf(hips.quaternion)); }
    const k = ease(RATE, dt); this.turn = lerp(this.turn, want, k); this.aim = lerp(this.aim, bow ? pitch : 0, k);
    if (Math.abs(this.turn) + Math.abs(this.aim) < 1e-4) return;
    // Dönüş kök uzayındadır: bel, kalçanın eğik eksenine değil kahramanın kendi eksenine göre döner.
    q.setFromAxisAngle(SIDE, this.aim).multiply(r.setFromAxisAngle(UP, this.turn)).multiply(hips.quaternion).premultiply(r.copy(hips.quaternion).invert());
    spine.quaternion.premultiply(q); if (this.aim) body.turn('head', -this.aim * HEAD, 0, 0);
  }
}
const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), v = new Vector3(), q = new Quaternion(), r = new Quaternion();
