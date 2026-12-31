import { grow, type Order } from './sow';

globalThis.onmessage = ({ data }: MessageEvent<Order>) => {
  const crop = grow(data);
  postMessage(crop, { transfer: [crop.root.buffer, crop.look.buffer, crop.slope.buffer] as ArrayBuffer[] });
};
