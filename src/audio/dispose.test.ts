import { afterEach, expect, it, vi } from 'vitest';
import { testWorld } from '../combat/testkit';
import { GameAudio } from './index';
import { Mixer } from './mixer';
import type { Bank } from './bank';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('görünürlüğe dönünce ve çıkışta bekleyen askıya alma iptal edilir', () => {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: true });
  vi.stubGlobal('document', doc); vi.stubGlobal('addEventListener', vi.fn()); vi.stubGlobal('removeEventListener', vi.fn());
  const audio = new GameAudio(), ctx = { close: vi.fn(), suspend: vi.fn(), resume: vi.fn(async () => {}) };
  audio.init(testWorld().ctx);
  Object.assign(audio, { live: { ctx, engine: { mixer: { hush() {}, dispose() {} } }, speech: { say() {} } } });
  const hide = (on: boolean) => { doc.hidden = on; doc.dispatchEvent(new Event('visibilitychange')); };
  hide(true); expect(vi.getTimerCount()).toBe(1);
  hide(false); expect(vi.getTimerCount()).toBe(0);
  hide(true); audio.dispose(); hide(true);
  expect(vi.getTimerCount()).toBe(0); expect(ctx.close).toHaveBeenCalledOnce();
});

it('haber sesi sekme arkadayken de duyulur, dünya susuk kalır, sonra bağlam yeniden uyur', async () => {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), { hidden: true });
  vi.stubGlobal('document', doc); vi.stubGlobal('addEventListener', vi.fn()); vi.stubGlobal('removeEventListener', vi.fn());
  const audio = new GameAudio(), ctx = { state: 'suspended', close: vi.fn(), suspend: vi.fn(), resume: vi.fn(async () => { ctx.state = 'running'; }) }, hush = vi.fn(), play = vi.fn();
  audio.init(testWorld().ctx); audio.call('ui_call');
  Object.assign(audio, { live: { ctx, engine: { mixer: { hush, dispose() {} }, voices: { play } }, speech: { say() {} } } });
  doc.dispatchEvent(new Event('visibilitychange')); expect(hush).toHaveBeenLastCalledWith(true);
  audio.call('ui_call', { gain: 2 }); await vi.advanceTimersByTimeAsync(10);
  expect(play).toHaveBeenCalledExactlyOnceWith('ui_call', { gain: 2 }); expect(hush).toHaveBeenCalledOnce(); expect(ctx.suspend).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10000); expect(ctx.suspend).toHaveBeenCalledOnce();
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); await vi.advanceTimersByTimeAsync(1); expect(hush).toHaveBeenLastCalledWith(false);
  audio.dispose();
});

it('aynı yankı düzeyi yeniden yazılmaz, kapanışta eski odanın beklemesi biter', () => {
  vi.useFakeTimers();
  const write = vi.fn(), param = { setTargetAtTime: write, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
  const node = () => ({ connect: (to: unknown) => to, disconnect() {}, gain: param, frequency: param, threshold: param, knee: param, ratio: param, attack: param, release: param });
  const ctx = { createGain: node, createBiquadFilter: node, createDynamicsCompressor: node, createWaveShaper: node, createConvolver: node, currentTime: 0 };
  const mixer = new Mixer(ctx as unknown as BaseAudioContext, { impulse() {} } as unknown as Bank);
  mixer.enter('open', .6, 3); mixer.enter('open', .6, 3);
  expect(write).toHaveBeenCalledTimes(2);
  mixer.enter('hall', .7, 3); expect(vi.getTimerCount()).toBe(1);
  mixer.dispose(); expect(vi.getTimerCount()).toBe(0);
});
