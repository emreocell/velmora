import { LinearInterpolant, type AnimationClip, type KeyframeTrack } from 'three';
import { GAITS, type Gait, type Stride } from './gait';

const LEG = /^(kurek|kol|onkol|incik|bilek|toynak|uyluk|baldir|artincik|artbilek|arttoynak)(L|R)\./;
const HIND = /^(uyluk|baldir|art)/;
const SOFT = 0.36;

/** GLTFLoader gibi her kanala kendi örnekleyicisini bağla. Klip anahtarları eşit aralıklı, sonuncu ilkinin kopyası. */
export function soften(clip: AnimationClip, stride: Stride): void {
  const gait = GAITS[clip.name as Gait];
  for (const track of clip.tracks) {
    const match = LEG.exec(track.name);
    const leg = match ? Number(match[2] === 'R') + (HIND.test(track.name) ? 2 : 0) : -1;
    const center = leg < 0 ? 0 : gait.hit[leg]! + gait.duty * 0.5;
    Object.assign(track, { createInterpolant: () => new Cycle(track, clip.duration, stride, leg, center) });
  }
}

class Cycle extends LinearInterpolant {
  constructor(track: KeyframeTrack, private readonly duration: number, private readonly stride: Stride,
    private readonly leg: number, private readonly center: number) {
    super(track.times, track.values, track.getValueSize());
  }

  /** Catmull-Rom ile kübik B eğrisi arasında. Dördeylerin işaretini ortadaki anahtara uydur. */
  override evaluate(time: number) {
    const n = this.parameterPositions.length - 1, size = this.valueSize, old = this.sampleValues;
    const phase = this.leg >= 0 && this.stride.aligned ? this.stride.local[this.leg]! + this.center : time / this.duration;
    const key = (phase - Math.floor(phase)) * n, i = Math.floor(key);
    const b = i * size, a = ((i + n - 1) % n) * size, c = ((i + 1) % n) * size, d = ((i + 2) % n) * size;
    const t = key - i, u = 1 - t, sharp = 1 - SOFT;
    const wa = (SOFT * u / 6 - sharp * 0.5 * t) * u * u, wd = (SOFT * t / 6 - sharp * 0.5 * u) * t * t;
    const wb = sharp * (u * u * (1 + 2 * t) + 0.5 * u * t * t) + SOFT * (4 - 6 * t * t + 3 * t * t * t) / 6;
    const left = wa * this.sign(b, a), right = (1 - wa - wb - wd) * this.sign(b, c), end = wd * this.sign(b, d);
    const out = this.resultBuffer;
    let sum = 0;
    for (let j = 0; j < size; j++) {
      const v = left * old[a + j]! + wb * old[b + j]! + right * old[c + j]! + end * old[d + j]!;
      out[j] = v; sum += v * v;
    }
    if (size === 4) {
      const norm = Math.sqrt(sum);
      for (let j = 0; j < size; j++) out[j] /= norm;
    }
    return out;
  }

  private sign(b: number, j: number): number {
    const v = this.sampleValues;
    return this.valueSize === 4 && v[b]! * v[j]! + v[b + 1]! * v[j + 1]! + v[b + 2]! * v[j + 2]! + v[b + 3]! * v[j + 3]! < 0 ? -1 : 1;
  }
}
