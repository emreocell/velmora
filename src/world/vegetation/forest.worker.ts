import { buffers, growForest } from './forest';

globalThis.onmessage = ({ data }: MessageEvent<number>) => {
  const forest = growForest(data);
  postMessage(forest, { transfer: buffers(forest) });
};
