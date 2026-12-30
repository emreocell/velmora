import type { AudioBus } from '../contracts';

/** `audio/` gelene kadar sessiz. */
export const silentAudio: AudioBus = { play: () => {}, duck: () => {} };
