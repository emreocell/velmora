/** Ses labının at sayfası: ıslık, kişneme ve beş adım, müzik ile rüzgârın üstünde. `muzik` yalnız arka planı, `nal` farkı ölçer. */
import { momentary } from '../audio/measure';
import { RATE, renderJourney, type Beat } from '../audio/inspect';
import { RIDE_WIND } from '../audio';
import { lerp, smooth } from '../player/maths';
import { LOUD, PACE } from '../player/steed/tread';
import { BEATS } from '../player/steed/hooves';
import type { Gait } from '../creatures/at/gait';

/** Adımın süresi, hızı ve sayfadaki yeri, sn; süreler oyundaki klip hızıyla ölçülmüştür. */
const PARTS: readonly { gait: Gait; from: number; stride: number; speed: number; on: string }[] = [
  { gait: 'yuruyus', from: 4, stride: 1.1, speed: 1.6, on: 'soil' }, { gait: 'tiris', from: 9, stride: 0.72, speed: 4, on: 'grass' }, { gait: 'eskin', from: 13, stride: 0.6, speed: 8, on: 'grass' },
  { gait: 'dortnal', from: 17, stride: 0.5, speed: 13, on: 'soil' }, { gait: 'tamhiz', from: 21, stride: 0.42, speed: 27, on: 'grass' }, { gait: 'tamhiz', from: 26, stride: 0.42, speed: 27, on: 'stone' },
];
const END = 30, HAND = { x: 0, y: 0, z: -3 };

const journey = (loud: boolean): Beat[] => {
  const beats: Beat[] = loud ? [{ at: 0.5, label: 'ıslık', run: (e) => e.voices.play('whistle_call', { at: HAND }) }, { at: 1.2, label: 'yanıt', run: (e) => e.voices.play('neigh_far', { at: { x: 9, y: 0, z: -12 } }) }] : [];
  PARTS.forEach(({ gait, from, stride, speed, on }, i) => {
    const loudness = lerp(LOUD.walk, LOUD.gallop, smooth(PACE.from, PACE.to, speed)), end = PARTS[i + 1]?.from ?? END;
    beats.push({ at: from, label: `${gait} ${on}`, scene: { speed: speed * RIDE_WIND } });
    if (loud) for (let at = from; at < end - stride; at += stride) for (const b of BEATS[gait]) beats.push({ at: at + b.at * stride, label: '', run: (e) => e.voices.play(`hoof_${on}`, { at: HAND, gain: b.gain * loudness }) });
  });
  return beats.sort((a, b) => a.at - b.at);
};

export const renderHooves = async (): Promise<{ buffer: AudioBuffer; marks: Beat[]; table: string }> => {
  const marks = journey(true), full = (await renderJourney(END, marks)).buffer, bare = (await renderJourney(END, journey(false))).buffer;
  const cut = (from: number, to: number, pick: (c: number) => Float32Array): number => momentary([0, 1].map((c) => pick(c).subarray(from * RATE, to * RATE)), RATE);
  const own = [0, 1].map((c) => { const a = full.getChannelData(c), b = bare.getChannelData(c); return a.map((v, i) => v - b[i]!); });
  const table = PARTS.map(({ gait, from, on }, i) => { const to = PARTS[i + 1]?.from ?? END; return `${gait}/${on}: nal ${cut(from, to, (c) => own[c]!).toFixed(1)}, altındaki ${cut(from, to, (c) => bare.getChannelData(c)).toFixed(1)} LUFS`; });
  return { buffer: full, marks, table: [`ıslık ${cut(0, 1.2, (c) => own[c]!).toFixed(1)}, kişneme ${cut(1.2, 4, (c) => own[c]!).toFixed(1)}`, ...table].join('; ') };
};
