import { unpack } from './packed';
import { RoadField } from './roads';

// Dosyalar inerken yol döşenir. Yalnız ham düzlemler ana iş parçacığına döner.
const roads = new RoadField().data;
globalThis.onmessage = async ({ data }: MessageEvent<[ArrayBuffer, ArrayBuffer]>) => {
  const files = await Promise.all(data.map(unpack)).catch(() => undefined);
  if (!files) { postMessage(undefined); return; }
  const layers = files.flatMap((file) => Object.values(file.planes).map((p) => p.data.buffer));
  postMessage({ files, roads }, { transfer: [...layers, roads.buffer] });
};
